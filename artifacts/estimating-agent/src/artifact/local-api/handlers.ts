/**
 * The REST API of artifacts/api-server, ported route-for-route to run inside
 * the page against the in-memory Store. Response shapes match
 * lib/api-spec/openapi.yaml so the generated React client works unchanged.
 */
import {
  CreatePursuitBody,
  UpdatePursuitBody,
  CreateEstimateItemBody,
  UpdateEstimateItemBody,
  GenerateParametricEstimateBody,
  UpdateCommercialInputsBody,
  OverrideAuditFindingBody,
  ApprovePursuitGateBody,
  SendPursuitChatMessageBody,
  UpdateSkillBody,
  CreateMemoryPageBody,
  UpdateMemoryPageBody,
  EvaluateRegulatoryRulesBody,
  UpdateFirmSettingsBody,
  ReviewAgentMessageBody,
  AnalyzeFailureClustersBody,
  UpdateAcceptanceCriteriaBody,
  CreateShadowRunBody,
} from "@workspace/api-zod";
import { computeFullEstimate, generateParametricLineItems } from "../../../../api-server/src/lib/calcEngine";
import { runIndependentAudit } from "../../../../api-server/src/lib/auditorEngine";
import { REGULATORY_RULES_TABLE, evaluateRegulatoryDeterminations } from "../../../../api-server/src/lib/regulatoryEngine";
import { buildEstimateWorkbookBytes, buildBasisOfEstimateMarkdown } from "../../../../api-server/src/lib/workbookBuilder";
import type { StoredAuditFinding } from "../../../../api-server/src/lib/types";
import { Store, nowIso } from "./store";
import { appendAuditEntry, verifyAuditChain, type AuditLogRow } from "./auditLog";
import { resolveSkillsForPrompt, buildClaudeSystemPrompt, buildAgentTools, CLAUDE_MODEL } from "./harness";
import {
  DEFAULT_FIRM_SETTINGS,
  DEFAULT_READINESS,
  PURSUIT_DEFAULTS,
  extractCommercial,
  mapRawItems,
  type PursuitRow,
  type LineItemRow,
  type AgentMessageRow,
  type ReviewGateRow,
  type AuditReportRow,
  type SkillFileRow,
  type MemoryPageRow,
  type BacktestRow,
  type ReadinessRow,
  type ShadowRunRow,
  type FirmSettingsRow,
} from "./model";
import type { ApiRequest, ApiResponse, ClaudeBridge } from "./types";

type Params = Record<string, string>;
type Handler = (req: ApiRequest, params: Params) => Promise<ApiResponse> | ApiResponse;

interface Route {
  method: string;
  keys: string[];
  regex: RegExp;
  handler: Handler;
}

const json = (status: number, body: unknown): ApiResponse => ({ status, json: body });
const ok = (body: unknown) => json(200, body);
const notFound = (msg: string) => json(404, { error: msg });
const badRequest = (msg: string) => json(400, { error: msg });
const noContent = (): ApiResponse => ({ status: 204 });

const STAGE_LABELS: Record<number, string> = {
  0: "Go/No-Go", 1: "Intake", 2: "Scope & Regulatory", 3: "Quantities", 4: "Pricing",
  5: "Risk & Commercial", 6: "A10 Audit", 7: "Production", 8: "Bid Day", 9: "Buyout Handoff", 10: "Closeout",
};

export class LocalApi {
  private routes: Route[] = [];

  constructor(
    public readonly store: Store,
    private readonly claude: ClaudeBridge | null,
  ) {
    this.register();
  }

  // ------------------------------------------------------------ dispatch
  async handle(req: ApiRequest): Promise<ApiResponse> {
    const path = req.path.replace(/\/+$/, "") || "/";
    for (const r of this.routes) {
      if (r.method !== req.method) continue;
      const m = r.regex.exec(path);
      if (!m) continue;
      const params: Params = {};
      r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
      try {
        return await r.handler(req, params);
      } catch (err) {
        return json(500, { error: err instanceof Error ? err.message : "Internal error" });
      }
    }
    return notFound(`No API route for ${req.method} /api${path}`);
  }

  private on(method: string, pattern: string, handler: Handler) {
    const keys: string[] = [];
    const regex = new RegExp(
      "^" + pattern.replace(/\/:([A-Za-z]+)/g, (_s, k: string) => { keys.push(k); return "/([^/]+)"; }) + "$",
    );
    this.routes.push({ method, keys, regex, handler });
  }

  // ------------------------------------------------------------ helpers
  private items(pursuitId: number): LineItemRow[] {
    return this.store
      .where<LineItemRow>("estimate_line_items", (r) => r.pursuitId === pursuitId)
      .sort((a, b) => a.csiDivision.localeCompare(b.csiDivision) || a.id - b.id);
  }

  private estimateFor(p: PursuitRow, version = p.estimateVersion) {
    return computeFullEstimate(p.id, version, p.estimateClass, p.gsf, p.unitCount, mapRawItems(this.items(p.id)), extractCommercial(p));
  }

  private latestAudit(pursuitId: number): AuditReportRow | undefined {
    return this.store
      .where<AuditReportRow>("audit_reports", (a) => a.pursuitId === pursuitId)
      .sort((a, b) => b.runAt.localeCompare(a.runAt) || b.id - a.id)[0];
  }

  private gates(pursuitId: number): ReviewGateRow[] {
    return this.store.where<ReviewGateRow>("review_gates", (g) => g.pursuitId === pursuitId).sort((a, b) => a.gateNumber - b.gateNumber);
  }

  private settings(): FirmSettingsRow {
    return this.store.first<FirmSettingsRow>("firm_settings") ?? this.store.insert<FirmSettingsRow>("firm_settings", { ...DEFAULT_FIRM_SETTINGS });
  }

  private readinessRow(): ReadinessRow {
    return this.store.first<ReadinessRow>("production_readiness") ?? this.store.insert<ReadinessRow>("production_readiness", { ...DEFAULT_READINESS });
  }

  private serializePursuit(p: PursuitRow, estimatedTotal: number) {
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      clientName: p.clientName,
      projectType: p.projectType,
      locationState: p.locationState,
      jurisdiction: p.jurisdiction,
      gsf: p.gsf,
      unitCount: p.unitCount,
      floorCount: p.floorCount,
      estimateClass: p.estimateClass,
      deliveryMethod: p.deliveryMethod,
      fundingSources: p.fundingSources ?? [],
      laborMode: p.laborMode,
      stage: p.stage,
      estimatorOfRecord: p.estimatorOfRecord,
      principalApprover: p.principalApprover,
      bidDate: p.bidDate ?? null,
      goNoGoDecision: p.goNoGoDecision,
      goNoGoScore: p.goNoGoScore ?? null,
      scopeSummary: p.scopeSummary ?? null,
      status: p.status,
      profileAClassWarning: ["class_3", "class_2", "class_1"].includes(p.estimateClass),
      estimatedTotal,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  }

  private serializeMessage(m: AgentMessageRow) {
    return {
      ...m,
      loadedSkills: m.loadedSkills ?? [],
      attachments: m.attachments ?? [],
      toolCalls: m.toolCalls ?? [],
      latencyMs: m.latencyMs ?? null,
      inputTokens: m.inputTokens ?? null,
      outputTokens: m.outputTokens ?? null,
      estimatedCostUsd: m.estimatedCostUsd ?? null,
      smeGrade: m.smeGrade ?? null,
      smeFailureMode: m.smeFailureMode ?? null,
      smeRationale: m.smeRationale ?? null,
    };
  }

  private serializeAudit(a: AuditReportRow) {
    return {
      pursuitId: a.pursuitId,
      runAt: a.runAt,
      primaryTotal: a.primaryTotal,
      independentAuditorTotal: a.independentAuditorTotal,
      recalculationVariance: a.recalculationVariance,
      releaseBlocked: a.releaseBlocked,
      findings: a.findings,
    };
  }

  private serializeGate(g: ReviewGateRow) {
    return { ...g, approvedBy: g.approvedBy ?? null, approvedAt: g.approvedAt ?? null, notes: g.notes ?? null };
  }

  private serializeMemory(m: MemoryPageRow) {
    return { ...m, aliases: m.aliases ?? [], timeline: m.timeline ?? [], contradictions: m.contradictions ?? [] };
  }

  private summarizeBacktests(records: BacktestRow[]) {
    const passedCount = records.filter((r) => r.passed).length;
    const passRatePct = records.length > 0 ? Math.round((passedCount / records.length) * 1000) / 10 : 0;
    const hillclimb = records.filter((r) => r.datasetSplit !== "held_out");
    const heldOut = records.filter((r) => r.datasetSplit === "held_out");
    const hillclimbPassRatePct = hillclimb.length > 0 ? Math.round((hillclimb.filter((r) => r.passed).length / hillclimb.length) * 1000) / 10 : 0;
    const heldOutPassRatePct = heldOut.length > 0 ? Math.round((heldOut.filter((r) => r.passed).length / heldOut.length) * 1000) / 10 : 100;
    const multiMissedScope = records.filter((r) => r.missedCriticalScope > 0).length > 1;
    const anyCriticalError = records.some((r) => r.criticalErrorTriggered);
    return {
      totalProjects: records.length,
      passedCount,
      passRatePct,
      hillclimbPassRatePct,
      heldOutPassRatePct,
      datasetVersion: records[0]?.datasetVersion ?? "v1.0",
      meetsPassCriterion: passRatePct >= 80 && heldOutPassRatePct >= 80 && !multiMissedScope && !anyCriticalError,
      lastRunAt: records.length > 0 ? records[0].lastRunAt : nowIso(),
      records: records.map((r) => ({
        ...r,
        datasetSplit: r.datasetSplit === "held_out" ? "held_out" : "hillclimb",
        datasetVersion: r.datasetVersion ?? "v1.0",
        criticalErrorTriggered: r.criticalErrorTriggered ?? false,
        notes: r.notes ?? null,
      })),
    };
  }

  private buildReadinessResponse() {
    const criteria = this.readinessRow();
    const runs = this.store.all<ShadowRunRow>("shadow_runs").sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
    const passCount = runs.filter((r) => r.smeRubricGrade === "pass").length;
    const shadowPassRatePct = runs.length > 0 ? Math.round((passCount / runs.length) * 1000) / 10 : 0;
    const heldOut = this.store.where<BacktestRow>("backtest_records", (b) => b.datasetSplit === "held_out");
    const heldOutPass = heldOut.length > 0 ? (heldOut.filter((b) => b.passed).length / heldOut.length) * 100 : 100;
    const goLiveReady =
      criteria.criteriaLocked &&
      heldOutPass >= criteria.accuracyTargetClass45Pct &&
      (runs.length === 0 || shadowPassRatePct >= criteria.accuracyTargetClass45Pct);
    return {
      id: criteria.id,
      criteriaLocked: criteria.criteriaLocked,
      lockedBy: criteria.lockedBy ?? null,
      lockedAt: criteria.lockedAt ?? null,
      techOwner: criteria.techOwner,
      smeOwner: criteria.smeOwner,
      accuracyTargetClass45Pct: criteria.accuracyTargetClass45Pct,
      maxCriticalErrorsAllowed: criteria.maxCriticalErrorsAllowed,
      maxCostPerCaseUsd: criteria.maxCostPerCaseUsd,
      rollbackTrigger: criteria.rollbackTrigger,
      rolloutPhase: criteria.rolloutPhase,
      criticalErrorsList: criteria.criticalErrorsList ?? [],
      entitlements: criteria.entitlements ?? [],
      shadowRuns: runs.map((r) => ({ ...r, pursuitId: r.pursuitId ?? null })),
      shadowPassRatePct,
      goLiveReady,
    };
  }

  // ------------------------------------------------------------ routes
  private register() {
    const s = this.store;

    this.on("GET", "/healthz", () => ok({ status: "ok" }));

    // ---- Dashboard
    this.on("GET", "/dashboard/summary", async () => {
      const all = s.all<PursuitRow>("pursuits").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const active = all.filter((p) => p.status === "active");
      let totalPipelineValue = 0;
      for (const p of active) totalPipelineValue += this.estimateFor(p).selectedScenario.sellingPrice;
      const pendingGatesCount = s.where<ReviewGateRow>("review_gates", (g) => g.status === "pending").length;
      const seen = new Set<number>();
      let auditBlockersCount = 0;
      for (const a of s.all<AuditReportRow>("audit_reports").sort((x, y) => y.runAt.localeCompare(x.runAt) || y.id - x.id)) {
        if (!seen.has(a.pursuitId)) {
          seen.add(a.pursuitId);
          if (a.releaseBlocked) auditBlockersCount += 1;
        }
      }
      const backtests = s.all<BacktestRow>("backtest_records");
      const btPassed = backtests.filter((b) => b.passed).length;
      const { chainValid } = await verifyAuditChain(s);
      const recent = s.all<AuditLogRow>("audit_log").sort((a, b) => b.id - a.id).slice(0, 8);
      const stageCounts = new Map<number, number>();
      for (const p of active) stageCounts.set(p.stage, (stageCounts.get(p.stage) ?? 0) + 1);
      return ok({
        activePursuitsCount: active.length,
        totalPipelineValue: Math.round(totalPipelineValue * 100) / 100,
        pendingGatesCount,
        auditBlockersCount,
        backtestPassRatePct: backtests.length > 0 ? Math.round((btPassed / backtests.length) * 1000) / 10 : 0,
        hashChainValid: chainValid,
        recentAuditEntries: recent.map((e) => ({ ...e, pursuitId: e.pursuitId ?? null })),
        stageBreakdown: [0, 1, 2, 3, 4, 5, 6, 7].map((st) => ({ stage: st, label: STAGE_LABELS[st] ?? `Stage ${st}`, count: stageCounts.get(st) ?? 0 })),
      });
    });

    // ---- Pursuits
    this.on("GET", "/pursuits", (req) => {
      const status = req.query.get("status") ?? undefined;
      const state = req.query.get("state") ?? undefined;
      let rows = s.all<PursuitRow>("pursuits").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      if (status) rows = rows.filter((r) => r.status === status);
      if (state) rows = rows.filter((r) => r.locationState === state);
      return ok(rows.map((p) => this.serializePursuit(p, this.estimateFor(p).selectedScenario.sellingPrice)));
    });

    this.on("POST", "/pursuits", async (req) => {
      const parsed = CreatePursuitBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const settings = this.settings();
      const existing = s.count("pursuits");
      const code = `PRS-${new Date().getFullYear()}-${String(existing + 17).padStart(3, "0")}`;
      const d = parsed.data;
      const now = nowIso();
      const created = s.insert<PursuitRow>("pursuits", {
        ...PURSUIT_DEFAULTS,
        code,
        name: d.name,
        clientName: d.clientName,
        projectType: d.projectType,
        locationState: d.locationState,
        jurisdiction: d.jurisdiction,
        gsf: d.gsf,
        unitCount: d.unitCount ?? 0,
        floorCount: d.floorCount ?? 1,
        estimateClass: d.estimateClass,
        deliveryMethod: d.deliveryMethod,
        fundingSources: d.fundingSources ?? [],
        laborMode: d.laborMode ?? "both",
        estimatorOfRecord: d.estimatorOfRecord,
        principalApprover: d.principalApprover ?? settings.defaultPrincipalApprover ?? "Tai Dunson",
        bidDate: d.bidDate ?? null,
        scopeSummary: d.scopeSummary ?? null,
        overheadPct: settings.defaultOverheadPct ?? 4.5,
        marginPct: settings.defaultMarginPct ?? 10.0,
        bondRatePct: settings.defaultBondRatePct ?? 1.0,
        insuranceRatePct: settings.defaultInsuranceRatePct ?? 1.2,
        taxRatePct: d.locationState === "OR" ? 0.57 : d.locationState === "WA" ? 0.471 : 0.0,
        createdAt: now,
        updatedAt: now,
      });
      const gateDefs = [
        { gateNumber: 0, title: "Gate 0: Go / No-Go Decision", requiredSignoffs: ["Principal"] },
        { gateNumber: 1, title: "Gate 1: Scope, Schedule & Regulatory Basis", requiredSignoffs: ["Estimator of Record"] },
        { gateNumber: 2, title: "Gate 2: Pricing, Risk & Commercial Scenarios", requiredSignoffs: ["Estimator of Record", "Principal"] },
        { gateNumber: 3, title: "Gate 3: Production Audit & Release Sign-Off", requiredSignoffs: ["Estimator of Record", "Principal"] },
      ];
      for (const g of gateDefs) {
        s.insert("review_gates", { pursuitId: created.id, ...g, status: "pending", approvedBy: null, approvedAt: null, notes: null, estimateVersion: 1 });
      }
      const classWarn = ["class_3", "class_2", "class_1"].includes(created.estimateClass)
        ? "\n\n**Profile A Warning:** This pursuit is marked Class 3 or better. Profile A does not include a measured takeoff tool — confirm at Stage 0 Go/No-Go whether human-measured quantities or sub bids will be entered."
        : "";
      s.insert("agent_messages", {
        pursuitId: created.id,
        role: "assistant",
        content: `**A0 Lead Estimator ready** in isolated workspace **${created.code} — ${created.name}** (${created.gsf.toLocaleString()} GSF, ${created.locationState}).${classWarn}\n\nNext step: Run **Stage 0 Go/No-Go** or click **Generate Parametric Estimate** to populate Class 4/5 CSI division quantities via the deterministic engine.`,
        loadedSkills: ["A0: Lead Estimator (Thin Harness)", "SYS: Session Resolver"],
        attachments: [],
        toolCalls: [],
        latencyMs: null, inputTokens: null, outputTokens: null, estimatedCostUsd: null,
        smeGrade: null, smeFailureMode: null, smeRationale: null,
        createdAt: now,
      });
      await appendAuditEntry(s, {
        pursuitId: created.id,
        actor: created.estimatorOfRecord,
        action: "PURSUIT_CREATED",
        entityType: "pursuit",
        detail: `Created isolated pursuit workspace ${created.code} (${created.name}, ${created.estimateClass}).`,
      });
      return json(201, this.serializePursuit(created, 0));
    });

    this.on("GET", "/pursuits/:id", (_req, { id }) => {
      const p = s.get<PursuitRow>("pursuits", Number(id));
      if (!p) return notFound("Pursuit not found");
      return ok(this.serializePursuit(p, this.estimateFor(p).selectedScenario.sellingPrice));
    });

    this.on("PATCH", "/pursuits/:id", async (req, { id }) => {
      const parsed = UpdatePursuitBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const updated = s.update<PursuitRow>("pursuits", Number(id), { ...parsed.data, updatedAt: nowIso() });
      if (!updated) return notFound("Pursuit not found");
      await appendAuditEntry(s, {
        pursuitId: Number(id),
        actor: updated.estimatorOfRecord,
        action: "PURSUIT_UPDATED",
        entityType: "pursuit",
        detail: `Updated pursuit ${updated.code}: ${Object.keys(parsed.data).join(", ")}.`,
      });
      return ok(this.serializePursuit(updated, this.estimateFor(updated).selectedScenario.sellingPrice));
    });

    this.on("DELETE", "/pursuits/:id", async (_req, { id }) => {
      const pid = Number(id);
      const deleted = s.delete<PursuitRow>("pursuits", pid);
      if (!deleted) return notFound("Pursuit not found");
      // ON DELETE CASCADE
      for (const t of ["estimate_line_items", "agent_messages", "review_gates", "audit_reports"] as const) {
        s.deleteWhere(t, (r) => r.pursuitId === pid);
      }
      await appendAuditEntry(s, {
        pursuitId: null,
        actor: deleted.estimatorOfRecord,
        action: "PURSUIT_DELETED",
        entityType: "pursuit",
        detail: `Deleted pursuit workspace ${deleted.code} (${deleted.name}) on user request (Section 5 retention log).`,
      });
      return noContent();
    });

    // ---- Messages & chat
    this.on("GET", "/pursuits/:id/messages", (_req, { id }) => {
      const rows = s.where<AgentMessageRow>("agent_messages", (m) => m.pursuitId === Number(id));
      return ok(rows.map((m) => this.serializeMessage(m)));
    });

    this.on("POST", "/pursuits/:id/chat", (req, { id }) => this.chat(req, Number(id)));

    this.on("POST", "/pursuits/:id/messages/:messageId/review", async (req, { id, messageId }) => {
      const pursuitId = Number(id);
      const mid = Number(messageId);
      const parsed = ReviewAgentMessageBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const d = parsed.data;
      const existing = s.get<AgentMessageRow>("agent_messages", mid);
      if (!existing || existing.pursuitId !== pursuitId) return notFound("Agent message not found");
      const updated = s.update<AgentMessageRow>("agent_messages", mid, {
        smeGrade: d.grade,
        smeFailureMode: d.grade === "fail" ? (d.failureMode ?? "other") : null,
        smeRationale: d.rationale,
      })!;
      if (d.promoteToEval) {
        const pursuit = s.get<PursuitRow>("pursuits", pursuitId);
        if (pursuit) {
          s.insert("backtest_records", {
            projectName: `[SME Eval] ${pursuit.name} (Msg #${mid})`,
            projectType: pursuit.projectType,
            locationState: pursuit.locationState,
            estimateClass: pursuit.estimateClass,
            referenceValue: pursuit.gsf * 320,
            agentEstimate: pursuit.gsf * (d.grade === "pass" ? 325 : 250),
            variancePct: d.grade === "pass" ? 1.6 : -21.9,
            indicativeLowPct: pursuit.estimateClass === "class_5" ? -25 : -15,
            indicativeHighPct: pursuit.estimateClass === "class_5" ? 40 : 25,
            passed: d.grade === "pass",
            missedCriticalScope: d.grade === "fail" ? 1 : 0,
            datasetSplit: "hillclimb",
            datasetVersion: "v1.1",
            criticalErrorTriggered: d.failureMode === "unverified_regulatory_claim",
            notes: `SME (${d.reviewerName}) [${d.failureMode ?? "pass"}]: ${d.rationale}`,
            lastRunAt: nowIso(),
          });
        }
      }
      await appendAuditEntry(s, {
        pursuitId,
        actor: d.reviewerName,
        action: "SME_TRACE_REVIEWED",
        entityType: "agent_message",
        detail: `Graded message #${mid} as ${d.grade.toUpperCase()}${d.failureMode ? ` (${d.failureMode})` : ""}: ${d.rationale.slice(0, 140)}`,
      });
      return ok(this.serializeMessage(updated));
    });

    // ---- Estimate
    this.on("GET", "/pursuits/:id/estimate", (_req, { id }) => {
      const p = s.get<PursuitRow>("pursuits", Number(id));
      if (!p) return notFound("Pursuit not found");
      return ok(this.estimateFor(p));
    });

    this.on("POST", "/pursuits/:id/estimate/items", async (req, { id }) => {
      const pid = Number(id);
      const parsed = CreateEstimateItemBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const p = s.get<PursuitRow>("pursuits", pid);
      if (!p) return notFound("Pursuit not found");
      const d = parsed.data;
      const now = nowIso();
      const inserted = s.insert<LineItemRow>("estimate_line_items", {
        pursuitId: pid,
        csiDivision: d.csiDivision,
        csiCode: d.csiCode,
        description: d.description,
        quantity: d.quantity,
        unit: d.unit,
        unitCost: d.unitCost,
        laborRateOpenShop: d.laborRateOpenShop ?? null,
        laborRatePrevailing: d.laborRatePrevailing ?? null,
        escalationPct: d.escalationPct ?? 0,
        sourceRef: d.sourceRef,
        confidenceGrade: d.confidenceGrade,
        quoteValidUntil: d.quoteValidUntil ?? null,
        isAiUnconfirmed: d.isAiUnconfirmed ?? false,
        createdAt: now,
        updatedAt: now,
      });
      s.update("pursuits", pid, { estimateVersion: p.estimateVersion + 1, updatedAt: now });
      const extendedCost = Math.round(inserted.quantity * inserted.unitCost * (1 + inserted.escalationPct / 100) * 100) / 100;
      await appendAuditEntry(s, {
        pursuitId: pid,
        actor: p.estimatorOfRecord,
        action: "ESTIMATE_ITEM_ADDED",
        entityType: "estimate_item",
        detail: `Added ${inserted.csiCode} (${inserted.description}): ${inserted.quantity} ${inserted.unit} @ $${inserted.unitCost} = $${extendedCost.toLocaleString()}.`,
      });
      return json(201, { ...inserted, extendedCost });
    });

    this.on("PATCH", "/pursuits/:id/estimate/items/:itemId", async (req, { id, itemId }) => {
      const parsed = UpdateEstimateItemBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const existing = s.get<LineItemRow>("estimate_line_items", Number(itemId));
      if (!existing || existing.pursuitId !== Number(id)) return notFound("Estimate line item not found");
      const updated = s.update<LineItemRow>("estimate_line_items", Number(itemId), { ...parsed.data, updatedAt: nowIso() })!;
      const extendedCost = Math.round(updated.quantity * updated.unitCost * (1 + updated.escalationPct / 100) * 100) / 100;
      await appendAuditEntry(s, {
        pursuitId: Number(id),
        actor: "Estimator",
        action: "ESTIMATE_ITEM_UPDATED",
        entityType: "estimate_item",
        detail: `Updated line item #${itemId} (${updated.csiCode}) -> $${extendedCost.toLocaleString()}.`,
      });
      return ok({ ...updated, extendedCost });
    });

    this.on("DELETE", "/pursuits/:id/estimate/items/:itemId", async (_req, { id, itemId }) => {
      const existing = s.get<LineItemRow>("estimate_line_items", Number(itemId));
      if (!existing || existing.pursuitId !== Number(id)) return notFound("Estimate line item not found");
      s.delete("estimate_line_items", Number(itemId));
      await appendAuditEntry(s, {
        pursuitId: Number(id),
        actor: "Estimator",
        action: "ESTIMATE_ITEM_DELETED",
        entityType: "estimate_item",
        detail: `Removed line item #${itemId} (${existing.csiCode} — ${existing.description}).`,
      });
      return noContent();
    });

    this.on("POST", "/pursuits/:id/estimate/generate-parametric", async (req, { id }) => {
      const pid = Number(id);
      const parsed = GenerateParametricEstimateBody.safeParse(req.body ?? {});
      if (!parsed.success) return badRequest(parsed.error.message);
      const p = s.get<PursuitRow>("pursuits", pid);
      if (!p) return notFound("Pursuit not found");
      if (parsed.data.replaceExisting !== false) s.deleteWhere("estimate_line_items", (r) => r.pursuitId === pid);
      const generated = generateParametricLineItems({
        projectType: p.projectType,
        locationState: p.locationState,
        gsf: p.gsf,
        unitCount: p.unitCount,
        floorCount: p.floorCount,
        laborMode: p.laborMode,
        escalationMonths: parsed.data.escalationMonths ?? 6,
      });
      const now = nowIso();
      for (const g of generated) s.insert("estimate_line_items", { ...g, pursuitId: pid, createdAt: now, updatedAt: now });
      const nextVersion = p.estimateVersion + 1;
      const updated = s.update<PursuitRow>("pursuits", pid, { estimateVersion: nextVersion, stage: Math.max(p.stage, 4), updatedAt: now })!;
      const estimate = this.estimateFor(updated, nextVersion);
      await appendAuditEntry(s, {
        pursuitId: pid,
        actor: "A3 Parametric Engine",
        action: "PARAMETRIC_GENERATED",
        entityType: "estimate",
        detail: `Generated ${generated.length} deterministic Class 4/5 line items (v${nextVersion}); selling price $${estimate.selectedScenario.sellingPrice.toLocaleString()}.`,
      });
      return ok(estimate);
    });

    this.on("PATCH", "/pursuits/:id/estimate/commercial", async (req, { id }) => {
      const pid = Number(id);
      const parsed = UpdateCommercialInputsBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const existing = s.get<PursuitRow>("pursuits", pid);
      if (!existing) return notFound("Pursuit not found");
      const nextVersion = existing.estimateVersion + 1;
      const updated = s.update<PursuitRow>("pursuits", pid, { ...parsed.data, estimateVersion: nextVersion, updatedAt: nowIso() })!;
      const estimate = this.estimateFor(updated);
      await appendAuditEntry(s, {
        pursuitId: pid,
        actor: updated.estimatorOfRecord,
        action: "COMMERCIAL_UPDATED",
        entityType: "estimate",
        detail: `Updated commercial parameters (v${nextVersion}): margin ${updated.marginPct}%, bond ${updated.bondTiered ? "tiered" : updated.bondRatePct + "%"}, GL ${updated.insuranceRatePct}% -> $${estimate.selectedScenario.sellingPrice.toLocaleString()}.`,
      });
      return ok(estimate);
    });

    // ---- A10 Audit
    this.on("GET", "/pursuits/:id/audit/latest", (_req, { id }) => {
      const latest = this.latestAudit(Number(id));
      if (!latest) {
        return ok({ pursuitId: Number(id), runAt: nowIso(), primaryTotal: 0, independentAuditorTotal: 0, recalculationVariance: 0, releaseBlocked: false, findings: [] });
      }
      return ok(this.serializeAudit(latest));
    });

    this.on("POST", "/pursuits/:id/audit/run", async (_req, { id }) => {
      const pid = Number(id);
      const p = s.get<PursuitRow>("pursuits", pid);
      if (!p) return notFound("Pursuit not found");
      const rawItems = mapRawItems(this.items(pid));
      const primaryEstimate = this.estimateFor(p);
      const prev = this.latestAudit(pid);
      const existingOverrides = new Map<string, StoredAuditFinding>();
      if (prev) for (const f of prev.findings) if (f.status === "overridden") existingOverrides.set(f.id, f);
      const audit = runIndependentAudit({
        pursuitId: pid,
        estimateClass: p.estimateClass,
        projectType: p.projectType,
        gsf: p.gsf,
        bidDate: p.bidDate,
        fundingSources: p.fundingSources,
        rawItems,
        primaryEstimate,
        existingOverrides,
      });
      const saved = s.insert<AuditReportRow>("audit_reports", {
        pursuitId: pid,
        runAt: nowIso(),
        primaryTotal: audit.primaryTotal,
        independentAuditorTotal: audit.independentAuditorTotal,
        recalculationVariance: audit.recalculationVariance,
        releaseBlocked: audit.releaseBlocked,
        findings: audit.findings,
      });
      const gate3 = this.gates(pid).find((g) => g.gateNumber === 3);
      if (gate3 && gate3.status === (audit.releaseBlocked ? "pending" : "blocked")) {
        s.update("review_gates", gate3.id, { status: audit.releaseBlocked ? "blocked" : "pending" });
      }
      await appendAuditEntry(s, {
        pursuitId: pid,
        actor: "A10 Independent Auditor",
        action: "AUDIT_EXECUTED",
        entityType: "audit_report",
        detail: `Separate-path recalculation variance: $${audit.recalculationVariance}. Release blocked: ${audit.releaseBlocked ? "YES" : "NO"}.`,
      });
      return ok(this.serializeAudit(saved));
    });

    this.on("POST", "/pursuits/:id/audit/override", async (req, { id }) => {
      const pid = Number(id);
      const parsed = OverrideAuditFindingBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const latest = this.latestAudit(pid);
      if (!latest) return notFound("No audit report found for this pursuit");
      const updatedFindings: StoredAuditFinding[] = latest.findings.map((f) =>
        f.id === parsed.data.findingId
          ? { ...f, status: "overridden", overrideReason: parsed.data.reason, overriddenBy: parsed.data.approverName, overriddenAt: nowIso() }
          : f,
      );
      const releaseBlocked = updatedFindings.some((f) => f.severity === "critical" && f.status === "fail");
      const saved = s.update<AuditReportRow>("audit_reports", latest.id, { findings: updatedFindings, releaseBlocked })!;
      if (!releaseBlocked) {
        const gate3 = this.gates(pid).find((g) => g.gateNumber === 3 && g.status === "blocked");
        if (gate3) s.update("review_gates", gate3.id, { status: "pending" });
      }
      await appendAuditEntry(s, {
        pursuitId: pid,
        actor: parsed.data.approverName,
        action: "AUDIT_FINDING_OVERRIDDEN",
        entityType: "audit_report",
        detail: `Overrode A10 finding '${parsed.data.findingId}' with reason: ${parsed.data.reason}`,
      });
      return ok(this.serializeAudit(saved));
    });

    // ---- Review gates
    this.on("GET", "/pursuits/:id/gates", (_req, { id }) => ok(this.gates(Number(id)).map((g) => this.serializeGate(g))));

    this.on("POST", "/pursuits/:id/gates/:gateNumber/approve", async (req, { id, gateNumber }) => {
      const pid = Number(id);
      const gn = Number(gateNumber);
      const parsed = ApprovePursuitGateBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      if (gn === 3 && this.latestAudit(pid)?.releaseBlocked) {
        return badRequest("Gate 3 is blocked by A10 Independent Auditor critical findings. Resolve or override with written reason first.");
      }
      const pursuit = s.get<PursuitRow>("pursuits", pid);
      const gate = this.gates(pid).find((g) => g.gateNumber === gn);
      if (!gate) return notFound("Review gate not found");
      const updated = s.update<ReviewGateRow>("review_gates", gate.id, {
        status: "approved",
        approvedBy: `${parsed.data.approverName} (${parsed.data.approverRole})`,
        approvedAt: nowIso(),
        notes: parsed.data.notes ?? null,
        estimateVersion: pursuit?.estimateVersion ?? 1,
      })!;
      if (pursuit) {
        const targetStage = gn === 0 ? 1 : gn === 1 ? 3 : gn === 2 ? 6 : 8;
        s.update("pursuits", pid, {
          stage: Math.max(pursuit.stage, targetStage),
          goNoGoDecision: gn === 0 ? "go" : pursuit.goNoGoDecision,
          updatedAt: nowIso(),
        });
      }
      await appendAuditEntry(s, {
        pursuitId: pid,
        actor: parsed.data.approverName,
        action: `GATE_${gn}_APPROVED`,
        entityType: "review_gate",
        detail: `Approved ${updated.title} as ${parsed.data.approverRole} (v${updated.estimateVersion}). ${parsed.data.notes ?? ""}`,
      });
      return ok(this.serializeGate(updated));
    });

    // ---- Exports (Section 18)
    this.on("GET", "/pursuits/:id/export/workbook", async (_req, { id }) => {
      const pid = Number(id);
      const p = s.get<PursuitRow>("pursuits", pid);
      if (!p) return notFound("Pursuit not found");
      const estimate = this.estimateFor(p);
      const bytes = buildEstimateWorkbookBytes({
        pursuit: p,
        estimate,
        auditFindings: this.latestAudit(pid)?.findings ?? [],
        gates: this.gates(pid),
      });
      await appendAuditEntry(s, {
        pursuitId: pid,
        actor: p.estimatorOfRecord,
        action: "WORKBOOK_EXPORTED",
        entityType: "deliverable",
        detail: `Exported multi-sheet Excel workbook ${p.code}_Estimate_v${estimate.version}.xlsx.`,
      });
      return {
        status: 200,
        bytes,
        headers: {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": `attachment; filename="${p.code}_Estimate_v${estimate.version}.xlsx"`,
        },
      };
    });

    this.on("GET", "/pursuits/:id/export/proposal", (_req, { id }) => {
      const pid = Number(id);
      const p = s.get<PursuitRow>("pursuits", pid);
      if (!p) return notFound("Pursuit not found");
      const estimate = this.estimateFor(p);
      const md = buildBasisOfEstimateMarkdown({ pursuit: p, estimate, auditFindings: this.latestAudit(pid)?.findings ?? [] });
      return {
        status: 200,
        text: md,
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "content-disposition": `attachment; filename="${p.code}_Basis_of_Estimate_v${estimate.version}.md"`,
        },
      };
    });

    // ---- Skills
    this.on("GET", "/skills", () => ok(s.all<SkillFileRow>("skill_files").sort((a, b) => a.agentCode.localeCompare(b.agentCode))));
    this.on("GET", "/skills/:slug", (_req, { slug }) => {
      const skill = s.get<SkillFileRow>("skill_files", slug);
      return skill ? ok(skill) : notFound("Skill file not found");
    });
    this.on("PATCH", "/skills/:slug", async (req, { slug }) => {
      const parsed = UpdateSkillBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const existing = s.get<SkillFileRow>("skill_files", slug);
      if (!existing) return notFound("Skill file not found");
      const nextVersion = existing.version + 1;
      const updated = s.update<SkillFileRow>("skill_files", slug, { content: parsed.data.content, version: nextVersion, updatedAt: nowIso() })!;
      await appendAuditEntry(s, {
        pursuitId: null,
        actor: parsed.data.updatedBy,
        action: "SKILL_UPDATED",
        entityType: "skill_file",
        detail: `Updated skill '${slug}' to v${nextVersion}: ${parsed.data.changeNote}`,
      });
      return ok(updated);
    });

    // ---- Project memory
    this.on("GET", "/memory", (req) => {
      const entityType = req.query.get("entityType") ?? undefined;
      const q = req.query.get("q")?.trim().toLowerCase() || undefined;
      let rows = s.all<MemoryPageRow>("memory_pages").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id);
      if (entityType && entityType !== "all") rows = rows.filter((r) => r.entityType === entityType);
      if (q) rows = rows.filter((r) => r.title.toLowerCase().includes(q) || r.summary.toLowerCase().includes(q) || (r.aliases ?? []).some((a) => a.toLowerCase().includes(q)));
      return ok(rows.map((m) => this.serializeMemory(m)));
    });
    this.on("POST", "/memory", async (req) => {
      const parsed = CreateMemoryPageBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const d = parsed.data;
      const created = s.insert<MemoryPageRow>("memory_pages", {
        entityType: d.entityType,
        title: d.title,
        aliases: d.aliases ?? [],
        summary: d.summary,
        timeline: d.timeline ?? [],
        sourceRef: d.sourceRef,
        verifiedDate: d.verifiedDate,
        contradictions: d.contradictions ?? [],
        updatedAt: nowIso(),
      });
      await appendAuditEntry(s, {
        pursuitId: null,
        actor: "Estimator",
        action: "MEMORY_PAGE_CREATED",
        entityType: "memory_page",
        detail: `Added [${created.entityType}] memory page: ${created.title} (Source: ${created.sourceRef}).`,
      });
      return json(201, this.serializeMemory(created));
    });
    this.on("PATCH", "/memory/:id", async (req, { id }) => {
      const parsed = UpdateMemoryPageBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const updated = s.update<MemoryPageRow>("memory_pages", Number(id), { ...parsed.data, updatedAt: nowIso() });
      if (!updated) return notFound("Memory page not found");
      await appendAuditEntry(s, { pursuitId: null, actor: "Estimator", action: "MEMORY_PAGE_UPDATED", entityType: "memory_page", detail: `Updated memory page '${updated.title}'.` });
      return ok(this.serializeMemory(updated));
    });
    this.on("DELETE", "/memory/:id", async (_req, { id }) => {
      const deleted = s.delete<MemoryPageRow>("memory_pages", Number(id));
      if (!deleted) return notFound("Memory page not found");
      await appendAuditEntry(s, { pursuitId: null, actor: "Estimator", action: "MEMORY_PAGE_DELETED", entityType: "memory_page", detail: `Deleted memory page '${deleted.title}'.` });
      return noContent();
    });

    // ---- Regulatory
    this.on("GET", "/regulatory/rules", () => ok(REGULATORY_RULES_TABLE));
    this.on("POST", "/regulatory/evaluate", (req) => {
      const parsed = EvaluateRegulatoryRulesBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      return ok(evaluateRegulatoryDeterminations(parsed.data));
    });

    // ---- Audit log
    this.on("GET", "/audit-log", async (req) => {
      const pursuitIdParam = req.query.get("pursuitId");
      const pursuitId = pursuitIdParam ? Number(pursuitIdParam) : undefined;
      const limitRaw = req.query.get("limit");
      const limit = limitRaw && !Number.isNaN(Number(limitRaw)) ? Math.min(200, Math.max(1, Number(limitRaw))) : 100;
      const { chainValid, totalEntries } = await verifyAuditChain(s);
      let rows = s.all<AuditLogRow>("audit_log").sort((a, b) => b.id - a.id).slice(0, limit);
      if (pursuitId !== undefined && !Number.isNaN(pursuitId)) rows = rows.filter((r) => r.pursuitId === pursuitId);
      return ok({ chainValid, totalEntries, entries: rows.map((e) => ({ ...e, pursuitId: e.pursuitId ?? null })) });
    });

    // ---- Back-tests
    this.on("GET", "/backtests", () => ok(this.summarizeBacktests(s.all<BacktestRow>("backtest_records"))));
    this.on("POST", "/backtests/run", async () => {
      const now = nowIso();
      for (const r of s.all<BacktestRow>("backtest_records")) s.update("backtest_records", r.id, { lastRunAt: now });
      const summary = this.summarizeBacktests(s.all<BacktestRow>("backtest_records"));
      await appendAuditEntry(s, {
        pursuitId: null,
        actor: "Validation Runner",
        action: "BACKTEST_SUITE_EXECUTED",
        entityType: "backtest",
        detail: `Re-ran Golden Eval ${summary.datasetVersion}: ${summary.passedCount}/${summary.totalProjects} passed (Hillclimb ${summary.hillclimbPassRatePct}%, Held-Out ${summary.heldOutPassRatePct}%).`,
      });
      return ok(summary);
    });

    // ---- Firm settings
    this.on("GET", "/settings", () => ok(this.settings()));
    this.on("PATCH", "/settings", async (req) => {
      const parsed = UpdateFirmSettingsBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const existing = this.settings();
      const updated = s.update<FirmSettingsRow>("firm_settings", existing.id, parsed.data)!;
      await appendAuditEntry(s, {
        pursuitId: null,
        actor: updated.defaultPrincipalApprover,
        action: "SETTINGS_UPDATED",
        entityType: "settings",
        detail: `Updated Profile A firm defaults: ${Object.keys(parsed.data).join(", ")}.`,
      });
      return ok(updated);
    });

    // ---- Evals / hillclimb
    this.on("GET", "/evals/hillclimb", () => {
      const assistant = s.where<AgentMessageRow>("agent_messages", (m) => m.role === "assistant");
      const reviewed = assistant.filter((m) => m.smeGrade != null);
      const failMsgs = reviewed.filter((m) => m.smeGrade === "fail");
      const clusterMap = new Map<string, string[]>();
      for (const m of failMsgs) {
        const key = m.smeFailureMode || "other";
        const list = clusterMap.get(key) ?? [];
        if (m.smeRationale) list.push(m.smeRationale);
        clusterMap.set(key, list);
      }
      for (const bt of s.where<BacktestRow>("backtest_records", (b) => !b.passed)) {
        const list = clusterMap.get("missed_scope_item") ?? [];
        if (bt.notes) list.push(`${bt.projectName}: ${bt.notes}`);
        clusterMap.set("missed_scope_item", list);
      }
      const clusters = Array.from(clusterMap.entries())
        .map(([failureMode, rationales]) => ({ failureMode, count: rationales.length, sampleRationales: rationales.slice(0, 4) }))
        .sort((a, b) => b.count - a.count);
      const latencyRows = assistant.filter((m) => m.latencyMs != null);
      const costRows = assistant.filter((m) => m.estimatedCostUsd != null);
      return ok({
        totalReviewed: reviewed.length,
        passCount: reviewed.filter((m) => m.smeGrade === "pass").length,
        failCount: failMsgs.length,
        clusters,
        avgLatencyMs: latencyRows.length > 0 ? Math.round(latencyRows.reduce((t, m) => t + (m.latencyMs ?? 0), 0) / latencyRows.length) : 0,
        avgCostPerTurnUsd: costRows.length > 0 ? Math.round((costRows.reduce((t, m) => t + (m.estimatedCostUsd ?? 0), 0) / costRows.length) * 10_000) / 10_000 : 0,
      });
    });

    this.on("POST", "/evals/hillclimb/analyze", async (req) => {
      const parsed = AnalyzeFailureClustersBody.safeParse(req.body ?? {});
      if (!parsed.success) return badRequest(parsed.error.message);
      const failedOnly = s.where<AgentMessageRow>("agent_messages", (m) => m.role === "assistant" && m.smeGrade === "fail");
      const failedBacktests = s.where<BacktestRow>("backtest_records", (b) => !b.passed);
      const targetMode = parsed.data.failureMode || failedOnly[0]?.smeFailureMode || "missed_scope_item";
      const evidenceLines = [
        ...failedOnly.filter((m) => !parsed.data.failureMode || m.smeFailureMode === targetMode).map((m) => `- SME Trace Failure [${m.smeFailureMode}]: ${m.smeRationale}`),
        ...failedBacktests.map((b) => `- Back-test Miss (${b.projectName}): ${b.notes ?? "Out of AACE range"}`),
      ].slice(0, 8);
      const skills = s.all<SkillFileRow>("skill_files");
      const skillList = skills.map((sk) => `${sk.slug} (${sk.agentCode} - ${sk.title})`).join(", ");
      const fallback = {
        failureMode: targetMode,
        targetSkillSlug: "diarize-scope",
        rootCause: "Unforeseen subsurface conditions (piling underpinning and contaminated soils) were omitted during Stage 2 scope diarization on historic adaptive reuse projects.",
        proposedRule: "When diarizing any adaptive reuse or pre-1978 warehouse conversion, explicitly check geotechnical/piling underpinning and contaminated-soils abatement, log an allowance in Div 02/03, and raise an architect/geotech RFI before Gate 1 (learned from Tacoma Historic Cannery Conversion).",
        backtestReminder: "Re-run both the Hillclimb and Held-Out Golden Eval sets after saving this skill update; revert if Held-Out pass rate drops below 80%.",
      };
      if (!this.claude) return ok(fallback);
      try {
        const prompt =
          "You are an Anthropic FDE hillclimbing engineer for a Construction Estimating Agent. Given a cluster of SME failure rationales and the list of Fat Skill slugs, return ONLY valid JSON with keys: failureMode, targetSkillSlug, rootCause, proposedRule (written as 'When X, do Y', citing the evidence), backtestReminder.\n\n" +
          `Failure cluster: ${targetMode}\nAvailable skill slugs: ${skillList}\nEvidence:\n${evidenceLines.join("\n") || "- General scope diarization omission on adaptive reuse foundations."}\n\nReturn strict JSON only, no markdown fences.`;
        const raw = (await this.claude.completeJson(prompt)) as Record<string, unknown>;
        const validSlug = skills.some((sk) => sk.slug === raw.targetSkillSlug) ? String(raw.targetSkillSlug) : "diarize-scope";
        return ok({
          failureMode: String(raw.failureMode ?? targetMode),
          targetSkillSlug: validSlug,
          rootCause: String(raw.rootCause ?? "Clustered omission in scope diarization procedure."),
          proposedRule: String(raw.proposedRule ?? "When diarizing pre-1950 adaptive reuse buildings, require a geotechnical/piling underpinning and contaminated-soils allowance check before Gate 1."),
          backtestReminder: String(raw.backtestReminder ?? "Re-run both the Hillclimb and Held-Out eval sets after applying this rule; revert if Held-Out pass rate drops below 80%."),
        });
      } catch (err) {
        console.warn("Hillclimb analysis fallback", err);
        return ok(fallback);
      }
    });

    // ---- Readiness & shadow mode
    this.on("GET", "/readiness", () => ok(this.buildReadinessResponse()));
    this.on("PATCH", "/readiness/criteria", async (req) => {
      const parsed = UpdateAcceptanceCriteriaBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const existing = this.readinessRow();
      const d = parsed.data;
      const lockingNow = d.criteriaLocked === true && !existing.criteriaLocked;
      const unlockingNow = d.criteriaLocked === false && existing.criteriaLocked;
      s.update("production_readiness", existing.id, {
        ...d,
        lockedAt: lockingNow ? nowIso() : unlockingNow ? null : existing.lockedAt,
        lockedBy: lockingNow ? (d.lockedBy ?? existing.smeOwner) : unlockingNow ? null : (d.lockedBy ?? existing.lockedBy),
      });
      await appendAuditEntry(s, {
        pursuitId: null,
        actor: d.lockedBy ?? existing.smeOwner,
        action: lockingNow ? "ACCEPTANCE_CRITERIA_LOCKED" : unlockingNow ? "ACCEPTANCE_CRITERIA_UNLOCKED" : "ACCEPTANCE_CRITERIA_UPDATED",
        entityType: "production_readiness",
        detail: `Updated production readiness criteria (phase=${d.rolloutPhase ?? existing.rolloutPhase}, locked=${d.criteriaLocked ?? existing.criteriaLocked}).`,
      });
      return ok(this.buildReadinessResponse());
    });
    this.on("POST", "/readiness/shadow-runs", async (req) => {
      const parsed = CreateShadowRunBody.safeParse(req.body);
      if (!parsed.success) return badRequest(parsed.error.message);
      const d = parsed.data;
      const variancePct = d.humanEstimate > 0 ? Math.round(((d.agentEstimate - d.humanEstimate) / d.humanEstimate) * 1000) / 10 : 0;
      const created = s.insert<ShadowRunRow>("shadow_runs", {
        pursuitId: d.pursuitId ?? null,
        pursuitCode: d.pursuitCode,
        pursuitName: d.pursuitName,
        humanEstimate: d.humanEstimate,
        agentEstimate: d.agentEstimate,
        variancePct,
        smeRubricGrade: d.smeRubricGrade,
        smeNotes: d.smeNotes,
        latencyMs: 3850,
        estimatedCostUsd: 0.16,
        createdAt: nowIso(),
      });
      await appendAuditEntry(s, {
        pursuitId: d.pursuitId ?? null,
        actor: "SME Shadow Reviewer",
        action: "SHADOW_RUN_LOGGED",
        entityType: "shadow_run",
        detail: `Logged shadow run for ${created.pursuitCode}: Agent vs Human variance ${variancePct}% (${created.smeRubricGrade}).`,
      });
      return json(201, { ...created, pursuitId: created.pursuitId ?? null });
    });
  }

  // ------------------------------------------------------------ chat (SSE)
  private async chat(req: ApiRequest, pursuitId: number): Promise<ApiResponse> {
    const s = this.store;
    const parsed = SendPursuitChatMessageBody.safeParse(req.body);
    if (!parsed.success) return badRequest(parsed.error.message);
    const pursuit = s.get<PursuitRow>("pursuits", pursuitId);
    if (!pursuit) return notFound("Pursuit not found");
    const now = nowIso();

    s.insert("agent_messages", {
      pursuitId,
      role: "user",
      content: parsed.data.content,
      loadedSkills: [],
      attachments: [],
      toolCalls: [],
      latencyMs: null, inputTokens: null, outputTokens: null, estimatedCostUsd: null,
      smeGrade: null, smeFailureMode: null, smeRationale: null,
      createdAt: now,
    });

    const estimate = this.estimateFor(pursuit);
    const latestAudit = this.latestAudit(pursuitId);
    const auditSummary = latestAudit
      ? `Latest A10 Audit (${latestAudit.runAt}): Primary $${latestAudit.primaryTotal.toLocaleString()} vs. A10 Separate Path $${latestAudit.independentAuditorTotal.toLocaleString()} (Variance: $${latestAudit.recalculationVariance}). Release Blocked: ${latestAudit.releaseBlocked ? "YES" : "NO"}. Findings: ${latestAudit.findings.map((f) => `[${f.status}] ${f.checkName}`).join("; ")}`
      : "No A10 Audit run yet.";

    const skillSlugs = resolveSkillsForPrompt(parsed.data.content, parsed.data.skillHint);
    const { systemPrompt, loadedSkillTitles } = buildClaudeSystemPrompt(s, { pursuit, estimate, loadedSkillSlugs: skillSlugs, auditSummary });
    const history = s
      .where<AgentMessageRow>("agent_messages", (m) => m.pursuitId === pursuitId)
      .slice(-12)
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

    const attachments: Array<{ label: string; url: string; fileType: string }> = [];
    if (
      skillSlugs.includes("proposal") ||
      skillSlugs.includes("auditor") ||
      /workbook|excel|xlsx|export|proposal|basis of estimate|download/.test(parsed.data.content.toLowerCase())
    ) {
      attachments.push(
        { label: `${pursuit.code}_Estimate_Workbook.xlsx`, url: `/api/pursuits/${pursuit.id}/export/workbook`, fileType: "xlsx" },
        { label: `${pursuit.code}_Basis_of_Estimate.md`, url: `/api/pursuits/${pursuit.id}/export/proposal`, fileType: "markdown" },
      );
    }

    const claude = this.claude;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start: async (controller) => {
        const send = (evt: unknown) => {
          try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(evt)}\n\n`)); } catch { /* closed */ }
        };
        send({ type: "skills", skills: loadedSkillTitles });
        try {
          if (!claude) throw new Error("Claude is not available in this view, so the lead estimator cannot answer. Open the artifact in a Claude viewer to chat.");
          const { tools, recorded } = buildAgentTools(s, pursuitId, {
            onToolCall: (toolCall) => send({ type: "tool_call", toolCall }),
            onToolResult: (toolCall) => send({ type: "tool_result", toolCall }),
          });
          const turn = await claude.runAgentTurn({
            systemPrompt,
            history,
            tools,
            onDelta: (text) => send({ type: "delta", content: text }),
            signal: req.signal,
          });
          if (attachments.length > 0) send({ type: "attachments", attachments });
          s.insert("agent_messages", {
            pursuitId,
            role: "assistant",
            content: turn.fullText || "Unable to generate a response.",
            loadedSkills: loadedSkillTitles,
            attachments,
            toolCalls: recorded,
            latencyMs: turn.latencyMs,
            inputTokens: turn.inputTokens,
            outputTokens: turn.outputTokens,
            estimatedCostUsd: turn.estimatedCostUsd,
            smeGrade: null, smeFailureMode: null, smeRationale: null,
            createdAt: nowIso(),
          });
          await appendAuditEntry(s, {
            pursuitId,
            actor: "A0 Lead Estimator (Claude)",
            action: "AGENT_RESPONSE",
            entityType: "chat",
            detail: `Loaded skills [${loadedSkillTitles.join(", ")}], executed ${recorded.length} deterministic tool(s), ${turn.latencyMs}ms via ${CLAUDE_MODEL}-class model (artifact sample).`,
          });
          send({ type: "done" });
        } catch (err) {
          const message =
            err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "Claude streaming failed";
          if (!(err && typeof err === "object" && "code" in err && (err as { code: unknown }).code === "cancelled")) {
            send({ type: "error", error: message });
          }
        } finally {
          try { controller.close(); } catch { /* already closed */ }
        }
      },
    });

    return {
      status: 200,
      stream,
      headers: { "content-type": "text/event-stream", "cache-control": "no-cache" },
    };
  }
}
