import {allocationState,withApprovals} from "../lib/sectionRevisions";
import { goldenState } from "../lib/goldenReplay";
import { Router, type IRouter, type Request, type Response } from "express";
import { eq, desc, and, asc, lt, sql } from "drizzle-orm";
import {
  db,
  pursuitsTable,
  estimateLineItemsTable,
  reviewGatesTable,
  auditReportsTable,
  agentMessagesTable,
  auditLogTable,
  firmSettingsTable,
  appMetaTable,
  type StoredAuditFinding,
} from "@workspace/db";
import {
  CreatePursuitBody,
  UpdatePursuitBody,
  CreateEstimateItemBody,
  UpdateEstimateItemBody,
  GenerateParametricEstimateBody,
  UpdateCommercialInputsBody,
  OverrideAuditFindingBody,
  ApprovePursuitGateBody,
  ListPursuitMessagesQueryParams,
} from "@workspace/api-zod";
import { computeLineExtendedCost } from "../lib/calcEngine";
import { appendAuditEntry, verifyAuditChain } from "../lib/auditLog";
import {
  buildEstimateWorkbookBuffer,
  buildBasisOfEstimateMarkdown,
  parseCodingOptions,
  codingFileSuffix,
} from "../lib/workbookBuilder";
import { currentUser, signers } from "../lib/identity";
import {
  estimateFor,
  gateProblem,
  generateParametric,
  latestAudit,
  linesOf,
  lockPursuit,
  runAudit,
  syncReleaseGate,
  totalsFor,
  touchEstimate,
  type Pursuit,
} from "../lib/pursuitState";

const router: IRouter = Router();
const actorName = (fallback: string) => currentUser()?.name ?? fallback;
const isPrincipal = () => !currentUser() || currentUser()!.role === "principal";
const computeTotal = async (p: Pursuit) => (await totalsFor([p])).get(p.id) ?? 0;

async function findPursuit(req: Request, res: Response) {
  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, Number(req.params.id)));
  if (!pursuit) res.status(404).json({ error: "Pursuit not found" });
  return pursuit;
}

const STAGE_LABELS: Record<number, string> = {
  0: "Go/No-Go",
  1: "Intake",
  2: "Scope & Regulatory",
  3: "Quantities",
  4: "Pricing",
  5: "Risk & Commercial",
  6: "A10 Audit",
  7: "Production",
  8: "Bid Day",
  9: "Buyout Handoff",
  10: "Closeout",
};

function serializePursuit(p: typeof pursuitsTable.$inferSelect, estimatedTotal: number) {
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
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

// GET /dashboard/summary
router.get("/dashboard/summary", async (_req, res) => {
  const active = await db.select().from(pursuitsTable).where(eq(pursuitsTable.status, "active"));
  const [totals, gates, audits, golden, chain, recentAudit] = await Promise.all([
    totalsFor(active),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(reviewGatesTable)
      .innerJoin(pursuitsTable, eq(pursuitsTable.id, reviewGatesTable.pursuitId))
      .where(and(eq(reviewGatesTable.status, "pending"), eq(pursuitsTable.status, "active"))),
    db
      .selectDistinctOn([auditReportsTable.pursuitId], {
        pursuitId: auditReportsTable.pursuitId,
        releaseBlocked: auditReportsTable.releaseBlocked,
      })
      .from(auditReportsTable)
      .orderBy(auditReportsTable.pursuitId, desc(auditReportsTable.id)),
    goldenState(),
    verifyAuditChain(),
    db.select().from(auditLogTable).orderBy(desc(auditLogTable.id)).limit(8),
  ]);
  const activeIds = new Set(active.map((p) => p.id));
  const stageCounts = new Map<number, number>();
  for (const p of active) stageCounts.set(p.stage, (stageCounts.get(p.stage) ?? 0) + 1);
  res.json({
    activePursuitsCount: active.length,
    totalPipelineValue: Math.round([...totals.values()].reduce((a, b) => a + b, 0) * 100) / 100,
    pendingGatesCount: gates[0]?.count ?? 0,
    auditBlockersCount: audits.filter((a) => a.releaseBlocked && activeIds.has(a.pursuitId)).length,
    backtestPassRatePct: golden.summary.replayRate,
    hashChainValid: chain.chainValid,
    recentAuditEntries: recentAudit.map((e) => ({
      ...e,
      pursuitId: e.pursuitId ?? null,
      createdAt: e.createdAt.toISOString(),
    })),
    stageBreakdown: [0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({
      stage: n,
      label: STAGE_LABELS[n] ?? `Stage ${n}`,
      count: stageCounts.get(n) ?? 0,
    })),
  });
});

// GET /pursuits
router.get("/pursuits", async (req, res) => {
  const { status, state } = req.query;
  const rows = await db
    .select()
    .from(pursuitsTable)
    .where(
      and(
        typeof status === "string" ? eq(pursuitsTable.status, status) : undefined,
        typeof state === "string" ? eq(pursuitsTable.locationState, state) : undefined,
      ),
    )
    .orderBy(desc(pursuitsTable.updatedAt));
  const totals = await totalsFor(rows);
  res.json(rows.map((p) => serializePursuit(p, totals.get(p.id) ?? 0)));
});

// POST /pursuits
router.post("/pursuits", async (req, res) => {
  const parsed = CreatePursuitBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const d = parsed.data;
  const created = await db.transaction(async (tx) => {
    // One creator at a time, and a number is never handed out twice, even after a delete.
    await tx.execute(sql`select pg_advisory_xact_lock(593421)`);
    const year = new Date().getFullYear();
    const counter = `pursuit_code_${year}`;
    const [stored] = await tx.select().from(appMetaTable).where(eq(appMetaTable.key, counter));
    const used = await tx.execute<{ n: number }>(
      sql`select coalesce(max(substring(code from 'PRS-[0-9]{4}-([0-9]+)$')::int), 0) as n from pursuits where code like ${`PRS-${year}-%`}`,
    );
    const next = Math.max(16, Number(stored?.value ?? 0), Number(used.rows[0]?.n ?? 0)) + 1;
    await tx
      .insert(appMetaTable)
      .values({ key: counter, value: String(next) })
      .onConflictDoUpdate({ target: appMetaTable.key, set: { value: String(next) } });

    const [settings] = await tx.select().from(firmSettingsTable).limit(1);
    const [pursuit] = await tx
      .insert(pursuitsTable)
      .values({
        ...d,
        code: `PRS-${year}-${String(next).padStart(3, "0")}`,
        unitCount: d.unitCount ?? 0,
        floorCount: d.floorCount ?? 1,
        fundingSources: d.fundingSources ?? [],
        laborMode: d.laborMode ?? "both",
        principalApprover: d.principalApprover ?? settings?.defaultPrincipalApprover ?? "Tai Dunson",
        bidDate: d.bidDate ?? null,
        scopeSummary: d.scopeSummary ?? null,
        overheadPct: settings?.defaultOverheadPct ?? 4.5,
        marginPct: settings?.defaultMarginPct ?? 10.0,
        bondRatePct: settings?.defaultBondRatePct ?? 1.0,
        insuranceRatePct: settings?.defaultInsuranceRatePct ?? 1.2,
        taxRatePct: d.locationState === "OR" ? 0.57 : d.locationState === "WA" ? 0.471 : 0.0,
      })
      .returning();

    await tx.insert(reviewGatesTable).values(
      (
        [
          ["Gate 0: Go / No-Go Decision", ["Principal"]],
          ["Gate 1: Scope, Schedule & Regulatory Basis", ["Estimator of Record"]],
          ["Gate 2: Pricing, Risk & Commercial Scenarios", ["Estimator of Record", "Principal"]],
          ["Gate 3: Production Audit & Release Sign-Off", ["Estimator of Record", "Principal"]],
        ] as [string, string[]][]
      ).map(([title, requiredSignoffs], gateNumber) => ({
        pursuitId: pursuit.id,
        gateNumber,
        title,
        requiredSignoffs,
        status: "pending",
        estimateVersion: 1,
      })),
    );

    const classWarn = ["class_3", "class_2", "class_1"].includes(pursuit.estimateClass)
      ? "\n\n**Profile A Warning:** This pursuit is marked Class 3 or better. Profile A does not include a measured takeoff tool — confirm at Stage 0 Go/No-Go whether human-measured quantities or sub bids will be entered."
      : "";
    await tx.insert(agentMessagesTable).values({
      pursuitId: pursuit.id,
      role: "assistant",
      content: `**A0 Lead Estimator ready** in isolated workspace **${pursuit.code} — ${pursuit.name}** (${pursuit.gsf.toLocaleString()} GSF, ${pursuit.locationState}).${classWarn}\n\nNext step: Run **Stage 0 Go/No-Go** or click **Generate Parametric Estimate** to populate Class 4/5 CSI division quantities via the deterministic engine.`,
      loadedSkills: ["A0: Lead Estimator (Thin Harness)", "SYS: Session Resolver"],
      attachments: [],
    });
    await appendAuditEntry(
      {
        pursuitId: pursuit.id,
        actor: actorName(pursuit.estimatorOfRecord),
        action: "PURSUIT_CREATED",
        entityType: "pursuit",
        detail: `Created isolated pursuit workspace ${pursuit.code} (${pursuit.name}, ${pursuit.estimateClass}).`,
      },
      tx,
    );
    return pursuit;
  });
  res.status(201).json(serializePursuit(created, 0));
});

// GET /pursuits/:id
router.get("/pursuits/:id", async (req, res) => {
  const pursuit = await findPursuit(req, res);
  if (pursuit) res.json(serializePursuit(pursuit, await computeTotal(pursuit)));
});

const PRICED_FIELDS = ["estimateClass", "bidDate", "scopeSummary", "fundingSources", "laborMode"] as const;

// PATCH /pursuits/:id
router.patch("/pursuits/:id", async (req, res) => {
  const id = Number(req.params.id);
  const parsed = UpdatePursuitBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const d = parsed.data;
  const result = await db.transaction(async (tx) => {
    const before = await lockPursuit(tx, id);
    if (!before) return { status: 404, error: "Pursuit not found" };
    if ((d.goNoGoDecision !== undefined || d.status !== undefined) && !isPrincipal())
      return { status: 403, error: "Only a principal can change the go/no-go decision or status." };
    if (d.stage !== undefined && d.stage > before.stage) {
      const gates = await tx.select().from(reviewGatesTable).where(eq(reviewGatesTable.pursuitId, id));
      const approved = (n: number) => gates.some((g) => g.gateNumber === n && g.status === "approved");
      const ceiling = !approved(0) ? 0 : !approved(1) ? 2 : !approved(2) ? 5 : !approved(3) ? 7 : 10;
      if (d.stage > ceiling)
        return { status: 409, error: `Approve the review gates before moving past stage ${ceiling}.` };
    }
    await tx.update(pursuitsTable).set({ ...d, updatedAt: new Date() }).where(eq(pursuitsTable.id, id));
    const changed = PRICED_FIELDS.filter(
      (k) => d[k] !== undefined && JSON.stringify(d[k]) !== JSON.stringify(before[k]),
    );
    if (changed.length) await touchEstimate(tx, id, { scopeChanged: true });
    await appendAuditEntry(
      {
        pursuitId: id,
        actor: actorName(before.estimatorOfRecord),
        action: "PURSUIT_UPDATED",
        entityType: "pursuit",
        detail: `Updated pursuit ${before.code}: ${Object.keys(d).join(", ")}.`,
      },
      tx,
    );
    const [updated] = await tx.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
    return { updated };
  });
  if (!result.updated) {
    res.status(result.status!).json({ error: result.error });
    return;
  }
  res.json(serializePursuit(result.updated, await computeTotal(result.updated)));
});

// DELETE /pursuits/:id
router.delete("/pursuits/:id", async (req, res) => {
  if (!isPrincipal()) {
    res.status(403).json({ error: "Only a principal can delete a pursuit." });
    return;
  }
  const [deleted] = await db
    .delete(pursuitsTable)
    .where(eq(pursuitsTable.id, Number(req.params.id)))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }
  await appendAuditEntry({
    pursuitId: null,
    actor: actorName(deleted.estimatorOfRecord),
    action: "PURSUIT_DELETED",
    entityType: "pursuit",
    detail: `Deleted pursuit workspace ${deleted.code} (${deleted.name}) on user request (Section 5 retention log).`,
  });
  res.status(204).end();
});

// GET /pursuits/:id/messages
router.get("/pursuits/:id/messages", async (req, res) => {
  const query = ListPursuitMessagesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Invalid paging parameters." });
    return;
  }
  const { before, limit = 100 } = query.data;
  const rows = (
    await db
      .select()
      .from(agentMessagesTable)
      .where(
        and(
          eq(agentMessagesTable.pursuitId, Number(req.params.id)),
          before ? lt(agentMessagesTable.id, before) : undefined,
        ),
      )
      .orderBy(desc(agentMessagesTable.id))
      .limit(limit)
  ).reverse();
  res.json(
    rows.map((m) => ({
      ...m,
      loadedSkills: m.loadedSkills ?? [],
      attachments: m.attachments ?? [],
      toolCalls: m.toolCalls ?? [],
      createdAt: m.createdAt.toISOString(),
    })),
  );
});

// GET /pursuits/:id/estimate
router.get("/pursuits/:id/estimate", async (req, res) => {
  const pursuit = await findPursuit(req, res);
  if (pursuit) res.json(estimateFor(pursuit, await linesOf(db, pursuit.id)));
});

const lineCost = (l: typeof estimateLineItemsTable.$inferSelect) =>
  computeLineExtendedCost(l.quantity, l.unitCost, l.escalationPct);

// POST /pursuits/:id/estimate/items
router.post("/pursuits/:id/estimate/items", async (req, res) => {
  const id = Number(req.params.id);
  const parsed = CreateEstimateItemBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const inserted = await db.transaction(async (tx) => {
    const pursuit = await lockPursuit(tx, id);
    if (!pursuit) return null;
    const [line] = await tx
      .insert(estimateLineItemsTable)
      .values({ ...parsed.data, pursuitId: id, origin: "manual" })
      .returning();
    await touchEstimate(tx, id);
    await appendAuditEntry(
      {
        pursuitId: id,
        actor: actorName(pursuit.estimatorOfRecord),
        action: "ESTIMATE_ITEM_ADDED",
        entityType: "estimate_item",
        detail: `Added ${line.csiCode} (${line.description}): ${line.quantity} ${line.unit} @ $${line.unitCost} = $${lineCost(line).toLocaleString()}.`,
      },
      tx,
    );
    return line;
  });
  if (!inserted) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }
  res.status(201).json({ ...inserted, extendedCost: lineCost(inserted) });
});

const lineMatch = (req: Request) =>
  and(
    eq(estimateLineItemsTable.id, Number(req.params.itemId)),
    eq(estimateLineItemsTable.pursuitId, Number(req.params.id)),
  );

// PATCH /pursuits/:id/estimate/items/:itemId
router.patch("/pursuits/:id/estimate/items/:itemId", async (req, res) => {
  const id = Number(req.params.id);
  const parsed = UpdateEstimateItemBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const updated = await db.transaction(async (tx) => {
    await lockPursuit(tx, id);
    const [line] = await tx
      .update(estimateLineItemsTable)
      .set({ ...parsed.data, origin: "manual", updatedAt: new Date() })
      .where(lineMatch(req))
      .returning();
    if (!line) return null;
    await touchEstimate(tx, id);
    await appendAuditEntry(
      {
        pursuitId: id,
        actor: actorName("Estimator"),
        action: "ESTIMATE_ITEM_UPDATED",
        entityType: "estimate_item",
        detail: `Updated line item #${line.id} (${line.csiCode}) -> $${lineCost(line).toLocaleString()}.`,
      },
      tx,
    );
    return line;
  });
  if (!updated) {
    res.status(404).json({ error: "Estimate line item not found" });
    return;
  }
  res.json({ ...updated, extendedCost: lineCost(updated) });
});

// DELETE /pursuits/:id/estimate/items/:itemId
router.delete("/pursuits/:id/estimate/items/:itemId", async (req, res) => {
  const id = Number(req.params.id);
  const deleted = await db.transaction(async (tx) => {
    await lockPursuit(tx, id);
    const [line] = await tx.delete(estimateLineItemsTable).where(lineMatch(req)).returning();
    if (!line) return null;
    await touchEstimate(tx, id);
    await appendAuditEntry(
      {
        pursuitId: id,
        actor: actorName("Estimator"),
        action: "ESTIMATE_ITEM_DELETED",
        entityType: "estimate_item",
        detail: `Removed line item #${line.id} (${line.csiCode} — ${line.description}, $${lineCost(line).toLocaleString()}).`,
      },
      tx,
    );
    return line;
  });
  if (!deleted) {
    res.status(404).json({ error: "Estimate line item not found" });
    return;
  }
  res.status(204).end();
});

// POST /pursuits/:id/estimate/generate-parametric
router.post("/pursuits/:id/estimate/generate-parametric", async (req, res) => {
  const id = Number(req.params.id);
  const parsed = GenerateParametricEstimateBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const estimate = await db.transaction(async (tx) => {
    const pursuit = await lockPursuit(tx, id);
    if (!pursuit) return null;
    const change = await generateParametric(
      tx,
      pursuit,
      parsed.data.escalationMonths ?? 6,
      parsed.data.replaceExisting !== false,
    );
    const current = await touchEstimate(tx, id, { minStage: 4 });
    const result = estimateFor(current, await linesOf(tx, id));
    await appendAuditEntry(
      {
        pursuitId: id,
        actor: actorName("A3 Parametric Engine"),
        action: "PARAMETRIC_GENERATED",
        entityType: "estimate",
        detail: `Generated ${change.added} parametric lines, replaced ${change.replaced}, kept ${change.kept} entered lines (v${current.estimateVersion}); selling price $${result.selectedScenario.sellingPrice.toLocaleString()}.`,
      },
      tx,
    );
    return result;
  });
  if (!estimate) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }
  res.json(estimate);
});

// PATCH /pursuits/:id/estimate/commercial
router.patch("/pursuits/:id/estimate/commercial", async (req, res) => {
  const id = Number(req.params.id);
  const parsed = UpdateCommercialInputsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Commercial inputs are out of range (margin and overhead 0–50%, bond, insurance and tax 0–15%, contingencies 0–100%).",
    });
    return;
  }
  const result = await db.transaction(async (tx) => {
    const existing = await lockPursuit(tx, id);
    if (!existing) return { status: 404, error: "Pursuit not found" };
    // Price with the proposed values before anything is stored.
    const rows = await linesOf(tx, id);
    const trial = estimateFor({ ...existing, ...parsed.data }, rows);
    if (trial.pricingError) return { status: 400, error: trial.pricingError };
    await tx.update(pursuitsTable).set(parsed.data).where(eq(pursuitsTable.id, id));
    const current = await touchEstimate(tx, id);
    const estimate = estimateFor({ ...existing, ...parsed.data, estimateVersion: current.estimateVersion }, rows);
    await appendAuditEntry(
      {
        pursuitId: id,
        actor: actorName(existing.estimatorOfRecord),
        action: "COMMERCIAL_UPDATED",
        entityType: "estimate",
        detail: `Updated commercial parameters (v${current.estimateVersion}): ${JSON.stringify(parsed.data)} -> $${estimate.selectedScenario.sellingPrice.toLocaleString()}.`,
      },
      tx,
    );
    return { estimate };
  });
  if (!result.estimate) {
    res.status(result.status!).json({ error: result.error });
    return;
  }
  res.json(result.estimate);
});

const serializeAudit = (a: typeof auditReportsTable.$inferSelect) => ({
  pursuitId: a.pursuitId,
  runAt: a.runAt.toISOString(),
  primaryTotal: a.primaryTotal,
  independentAuditorTotal: a.independentAuditorTotal,
  recalculationVariance: a.recalculationVariance,
  releaseBlocked: a.releaseBlocked,
  findings: a.findings,
});

// GET /pursuits/:id/audit/latest
router.get("/pursuits/:id/audit/latest", async (req, res) => {
  const id = Number(req.params.id);
  const latest = await latestAudit(db, id);
  res.json(
    latest
      ? serializeAudit(latest)
      : {
          pursuitId: id,
          runAt: new Date().toISOString(),
          primaryTotal: 0,
          independentAuditorTotal: 0,
          recalculationVariance: 0,
          releaseBlocked: false,
          findings: [],
        },
  );
});

// POST /pursuits/:id/audit/run
router.post("/pursuits/:id/audit/run", async (req, res) => {
  const id = Number(req.params.id);
  const saved = await db.transaction(async (tx) => {
    const pursuit = await lockPursuit(tx, id);
    if (!pursuit) return null;
    const audit = await runAudit(tx, pursuit);
    await appendAuditEntry(
      {
        pursuitId: id,
        actor: "A10 Independent Auditor",
        action: "AUDIT_EXECUTED",
        entityType: "audit_report",
        detail: `Separate-path recalculation variance: $${audit.recalculationVariance}. Release blocked: ${audit.releaseBlocked ? "YES" : "NO"}.`,
      },
      tx,
    );
    return audit;
  });
  if (!saved) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }
  res.json(serializeAudit(saved));
});

// POST /pursuits/:id/audit/override
router.post("/pursuits/:id/audit/override", async (req, res) => {
  const id = Number(req.params.id);
  const parsed = OverrideAuditFindingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { findingId, reason, approverName } = parsed.data;
  const result = await db.transaction(async (tx) => {
    const pursuit = await lockPursuit(tx, id);
    if (!pursuit) return { status: 404, error: "Pursuit not found" };
    if (!signers(pursuit).includes(approverName) || reason.trim().length < 5)
      return { status: 403, error: "An override needs an assigned approver and a written reason." };
    const latest = await latestAudit(tx, id);
    if (!latest) return { status: 404, error: "No audit report found for this pursuit" };
    if (latest.estimateVersion !== pursuit.estimateVersion)
      return { status: 409, error: "The estimate changed. Run the audit again first." };
    const target = latest.findings.find((f) => f.id === findingId && f.status === "fail");
    if (!target) return { status: 404, error: "That finding is not open." };
    if (["calc-recheck", "pricing-inputs"].includes(findingId))
      return { status: 400, error: "Calculation failures must be fixed, not overridden." };
    const findings: StoredAuditFinding[] = latest.findings.map((f) =>
      f === target
        ? {
            ...f,
            status: "overridden",
            overrideReason: reason.trim(),
            overriddenBy: approverName,
            overriddenAt: new Date().toISOString(),
          }
        : f,
    );
    const releaseBlocked = findings.some((f) => f.severity === "critical" && f.status === "fail");
    const [saved] = await tx
      .update(auditReportsTable)
      .set({ findings, releaseBlocked })
      .where(eq(auditReportsTable.id, latest.id))
      .returning();
    await syncReleaseGate(tx, id, releaseBlocked);
    await appendAuditEntry(
      {
        pursuitId: id,
        actor: approverName,
        action: "AUDIT_FINDING_OVERRIDDEN",
        entityType: "audit_report",
        detail: `Overrode A10 finding '${findingId}' (${target.message}) with reason: ${reason.trim()}`,
      },
      tx,
    );
    return { saved };
  });
  if (!result.saved) {
    res.status(result.status!).json({ error: result.error });
    return;
  }
  res.json(serializeAudit(result.saved));
});

const serializeGate = (g: typeof reviewGatesTable.$inferSelect) => ({
  ...g,
  approvedAt: g.approvedAt ? g.approvedAt.toISOString() : null,
});

// GET /pursuits/:id/gates
router.get("/pursuits/:id/gates", async (req, res) => {
  const rows = await db
    .select()
    .from(reviewGatesTable)
    .where(eq(reviewGatesTable.pursuitId, Number(req.params.id)))
    .orderBy(asc(reviewGatesTable.gateNumber));
  res.json(rows.map(serializeGate));
});

// POST /pursuits/:id/gates/:gateNumber/approve
router.post("/pursuits/:id/gates/:gateNumber/approve", async (req, res) => {
  const id = Number(req.params.id);
  const gateNumber = Number(req.params.gateNumber);
  const parsed = ApprovePursuitGateBody.safeParse(req.body);
  if (!parsed.success || gateNumber > 3) {
    res.status(400).json({ error: parsed.success ? "Unknown review gate." : parsed.error.message });
    return;
  }
  const { approverName, approverRole, notes } = parsed.data;
  const result = await db.transaction(async (tx) => {
    const pursuit = await lockPursuit(tx, id);
    if (!pursuit) return { status: 404, error: "Pursuit not found" };
    if (!signers(pursuit).includes(approverName) || (gateNumber === 0 && !isPrincipal()))
      return {
        status: 403,
        error: gateNumber === 0 ? "Only a principal can approve Gate 0." : "Only this pursuit's assigned reviewers can approve.",
      };
    const problem = await gateProblem(tx, pursuit, gateNumber);
    if (problem) return { status: 409, error: problem };
    const [updated] = await tx
      .update(reviewGatesTable)
      .set({
        status: "approved",
        approvedBy: `${approverName} (${approverRole})`,
        approvedAt: new Date(),
        notes: notes ?? null,
        estimateVersion: pursuit.estimateVersion,
      })
      .where(and(eq(reviewGatesTable.pursuitId, id), eq(reviewGatesTable.gateNumber, gateNumber)))
      .returning();
    if (!updated) return { status: 404, error: "Review gate not found" };
    const targetStage = [1, 3, 6, 8][gateNumber]!;
    await tx
      .update(pursuitsTable)
      .set({
        stage: Math.max(pursuit.stage, targetStage),
        goNoGoDecision: gateNumber === 0 ? "go" : pursuit.goNoGoDecision,
        updatedAt: new Date(),
      })
      .where(eq(pursuitsTable.id, id));
    await appendAuditEntry(
      {
        pursuitId: id,
        actor: approverName,
        action: `GATE_${gateNumber}_APPROVED`,
        entityType: "review_gate",
        detail: `Approved ${updated.title} as ${approverRole} (v${updated.estimateVersion}). ${notes ?? ""}`,
      },
      tx,
    );
    return { updated };
  });
  if (!result.updated) {
    res.status(result.status!).json({ error: result.error });
    return;
  }
  res.json(serializeGate(result.updated));
});

// GET /pursuits/:id/export/workbook (.xlsx Excel download — Section 18)
router.get("/pursuits/:id/export/workbook", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!pursuit) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }

  const rows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, id))
    .orderBy(asc(estimateLineItemsTable.csiDivision), asc(estimateLineItemsTable.id));

  const estimate = estimateFor(pursuit, rows);

  const [latestAudit] = await db
    .select()
    .from(auditReportsTable)
    .where(eq(auditReportsTable.pursuitId, id))
    .orderBy(desc(auditReportsTable.runAt))
    .limit(1);

  const gates = await db
    .select()
    .from(reviewGatesTable)
    .where(eq(reviewGatesTable.pursuitId, id))
    .orderBy(asc(reviewGatesTable.gateNumber));

  const parsedCoding = parseCodingOptions(req.query as { format?: unknown; edition?: unknown });
  if (parsedCoding.error !== undefined) {
    res.status(400).json({ error: parsedCoding.error });
    return;
  }
  const coding = parsedCoding.coding;
  const fileName = `${pursuit.code}_Estimate_v${estimate.version}${codingFileSuffix(coding)}.xlsx`;

  const buffer = buildEstimateWorkbookBuffer({
    pursuit,
    estimate: parsedCoding.coding.standard === "masterformat" ? withApprovals(estimate,await allocationState(pursuit,rows)) : estimate,
    auditFindings: latestAudit?.findings ?? [],
    gates,
    coding,
  });

  await appendAuditEntry({
    pursuitId: id,
    actor: actorName(pursuit.estimatorOfRecord),
    action: "WORKBOOK_EXPORTED",
    entityType: "deliverable",
    detail: `Exported multi-sheet Excel workbook ${fileName}${coding.standard === "masterformat" ? ` organised by MasterFormat ${coding.edition}` : ""}.`,
  });

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.send(buffer);
});

// GET /pursuits/:id/export/proposal (Basis of Estimate Markdown — Section 18)
router.get("/pursuits/:id/export/proposal", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!pursuit) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }

  const rows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, id))
    .orderBy(asc(estimateLineItemsTable.csiDivision), asc(estimateLineItemsTable.id));

  const estimate = estimateFor(pursuit, rows);

  const [latestAudit] = await db
    .select()
    .from(auditReportsTable)
    .where(eq(auditReportsTable.pursuitId, id))
    .orderBy(desc(auditReportsTable.runAt))
    .limit(1);

  const parsedCoding = parseCodingOptions(req.query as { format?: unknown; edition?: unknown });
  if (parsedCoding.error !== undefined) {
    res.status(400).json({ error: parsedCoding.error });
    return;
  }
  const md = buildBasisOfEstimateMarkdown({
    pursuit,
    estimate: parsedCoding.coding.standard === "masterformat" ? withApprovals(estimate,await allocationState(pursuit,rows)) : estimate,
    auditFindings: latestAudit?.findings ?? [],
    coding: parsedCoding.coding,
  });

  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${pursuit.code}_Basis_of_Estimate_v${estimate.version}${codingFileSuffix(parsedCoding.coding)}.md"`
  );
  res.send(md);
});

export default router;
