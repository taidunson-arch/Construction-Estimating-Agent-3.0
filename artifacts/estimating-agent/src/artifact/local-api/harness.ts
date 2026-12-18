/**
 * Thin Harness pieces ported from the server's claudeHarness.ts: the
 * deterministic skill resolver, the six tool definitions, their executors,
 * and the system-prompt builder. The model call itself goes through the
 * ClaudeBridge (the artifact's `sample` capability).
 */
import {
  computeFullEstimate,
  generateParametricLineItems,
  solveCommercialPrice,
  type ComputedEstimate,
} from "../../../../api-server/src/lib/calcEngine";
import { runIndependentAudit } from "../../../../api-server/src/lib/auditorEngine";
import { evaluateRegulatoryDeterminations } from "../../../../api-server/src/lib/regulatoryEngine";
import type { WorkbookPursuitMeta } from "../../../../api-server/src/lib/workbookBuilder";
import { Store, nowIso } from "./store";
import { appendAuditEntry } from "./auditLog";
import {
  extractCommercial,
  mapRawItems,
  type PursuitRow,
  type LineItemRow,
  type MemoryPageRow,
  type SkillFileRow,
} from "./model";
import type { AgentToolSpec, StoredToolCall } from "./types";

export const CLAUDE_MODEL = "claude-sonnet-5-5";

/** Section 8.2: Deterministic Resolver */
export function resolveSkillsForPrompt(message: string, skillHint?: string | null): string[] {
  const loaded = new Set<string>(["a0-lead-estimator"]);
  if (skillHint && skillHint.trim()) loaded.add(skillHint.trim());
  const lower = message.toLowerCase();
  if (/go\/no-go|go no go|score|pursue|bid this|stage 0/.test(lower)) loaded.add("go-no-go");
  if (/scope|diariz|sketch|drawing|narrative|existing condition|checklist|exclusion|inclusion|missing/.test(lower)) loaded.add("diarize-scope");
  if (/quantit|takeoff|parametric|gsf|unit count|ratio|class 4|class 5/.test(lower)) loaded.add("parametric-quantities");
  if (/sub|bid|level|plug|quote|trade|coverage|prequal/.test(lower)) loaded.add("level-sub-bids");
  if (/wage|davis|bacon|boli|dir|l&i|baba|tax|cat|b&o|regulat|listing|apprentice|funding|hud|home|cdbg|221/.test(lower)) loaded.add("regulatory");
  if (/risk|contingenc|monte carlo|range|tariff|steel|copper|escalat|lead time|schedule/.test(lower)) loaded.add("risk-contingency");
  if (/margin|markup|bond|insurance|gmp|scenario|commercial|fee|selling price|ocip|ccip|sdi/.test(lower)) loaded.add("commercial-pricing");
  if (/audit|qa|recalc|variance|gap report|block|override|a10/.test(lower)) loaded.add("auditor");
  if (/proposal|basis of estimate|boe|workbook|excel|export|deliverable|qualif/.test(lower)) loaded.add("proposal");
  if (/lost bid|won bid|back-?test|correction|improve|learn|skill change/.test(lower)) loaded.add("improve");
  return Array.from(loaded);
}

const TOOL_DEFS: Array<Pick<AgentToolSpec, "name" | "description" | "inputSchema">> = [
  {
    name: "lookup_project_memory",
    description:
      "Brain-First lookup in firm Project Memory for subcontractors, suppliers, clients, jurisdictions, or wage determinations. Always call this before stating assumptions about a sub, client, or local jurisdiction.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Company name, city/state, trade, or keyword to search in Project Memory" },
        entityType: { type: "string", enum: ["all", "pursuit", "subcontractor", "supplier", "client", "jurisdiction", "wage_determination"] },
      },
      required: ["query"],
    },
  },
  {
    name: "evaluate_regulatory_rules",
    description:
      "Run the A14 deterministic Regulatory Rules Engine for Federal Davis-Bacon/HUD/BABA triggers and OR/CA/WA state rules (prevailing wage, sub-listing, apprenticeship, taxes, June 24, 2026 vacatur).",
    inputSchema: {
      type: "object",
      properties: {
        state: { type: "string", enum: ["OR", "CA", "WA"] },
        fundingSources: { type: "array", items: { type: "string" }, description: "Funding sources such as private, state_public, direct_federal, home, cdbg, section_8, fha_221d4" },
        contractValue: { type: "number" },
        unitCount: { type: "integer" },
        isPublicWork: { type: "boolean" },
      },
      required: ["state", "fundingSources", "contractValue", "unitCount", "isPublicWork"],
    },
  },
  {
    name: "solve_commercial_scenarios",
    description:
      "Run the A9 deterministic circular bond, GL insurance, and tax solver (Price = Cost / (1 - margin - bond - insurance - tax), or iterative tiered bond solver to < $1) for a target margin.",
    inputSchema: {
      type: "object",
      properties: {
        marginPct: { type: "number", description: "Target margin percentage (e.g. 10 for 10%)" },
        bondTiered: { type: "boolean", description: "Use tiered surety bond iterative solver if true" },
      },
      required: ["marginPct"],
    },
  },
  {
    name: "propose_estimate_line_item",
    description:
      "Add a schema-validated, sourced CSI line item to this pursuit's estimate (e.g. a subcontractor bid plug, hazmat allowance, or missing checklist item). The deterministic engine computes the extended cost.",
    inputSchema: {
      type: "object",
      properties: {
        csiDivision: { type: "string", description: "e.g. '07 - Thermal & Moisture' or '02 - Existing Conditions'" },
        csiCode: { type: "string", description: "e.g. '07 84 00'" },
        description: { type: "string" },
        quantity: { type: "number" },
        unit: { type: "string", description: "Standard unit: GSF, SF, LF, EA, UNIT, LS, CY, TON, HR, MO" },
        unitCost: { type: "number" },
        escalationPct: { type: "number" },
        sourceRef: { type: "string", description: "Document, quote, memory page, or stated allowance basis" },
        confidenceGrade: { type: "string", enum: ["A", "B", "C"] },
      },
      required: ["csiDivision", "csiCode", "description", "quantity", "unit", "unitCost", "sourceRef", "confidenceGrade"],
    },
  },
  {
    name: "run_parametric_generator",
    description:
      "Run the A3 deterministic Class 4/5 parametric quantity & cost generator for this pursuit based on GSF, unit count, floor count, project type, state, and labor mode.",
    inputSchema: {
      type: "object",
      properties: { escalationMonths: { type: "integer", description: "Months to buyout for trade PPI escalation (default 6)" } },
    },
  },
  {
    name: "run_independent_audit",
    description:
      "Execute the A10 Independent Auditor separate-path recalculation (integer cents) and Section 19 QA checks (duplicates, expired Grade A quotes, units, $/GSF benchmark, Profile A class guardrail).",
    inputSchema: { type: "object", properties: {} },
  },
];

function itemsFor(store: Store, pursuitId: number): LineItemRow[] {
  return store.where<LineItemRow>("estimate_line_items", (r) => r.pursuitId === pursuitId);
}

export async function executeDeterministicTool(
  store: Store,
  pursuitId: number,
  name: string,
  rawInput: Record<string, unknown>,
): Promise<{ resultJson: string; outputSummary: string; status: "ok" | "error" }> {
  try {
    const pursuit = store.get<PursuitRow>("pursuits", pursuitId);
    if (!pursuit) {
      return { resultJson: JSON.stringify({ error: "Pursuit not found" }), outputSummary: "Pursuit not found", status: "error" };
    }

    if (name === "lookup_project_memory") {
      const q = String(rawInput.query ?? "").trim().toLowerCase();
      const entityType = typeof rawInput.entityType === "string" ? rawInput.entityType : "all";
      let pages = store.all<MemoryPageRow>("memory_pages");
      if (entityType !== "all") pages = pages.filter((p) => p.entityType === entityType);
      if (q) {
        pages = pages.filter(
          (p) => p.title.toLowerCase().includes(q) || p.summary.toLowerCase().includes(q) || (p.aliases ?? []).some((a) => a.toLowerCase().includes(q)),
        );
      }
      const matches = pages.slice(0, 5).map((m) => ({
        entityType: m.entityType,
        title: m.title,
        aliases: m.aliases,
        summary: m.summary,
        sourceRef: m.sourceRef,
        verifiedDate: m.verifiedDate,
        contradictions: m.contradictions,
      }));
      return {
        resultJson: JSON.stringify({ count: matches.length, matches }),
        outputSummary: `Found ${matches.length} memory page(s) for "${rawInput.query}"`,
        status: "ok",
      };
    }

    if (name === "evaluate_regulatory_rules") {
      const state = (rawInput.state as "OR" | "CA" | "WA") || (pursuit.locationState as "OR" | "CA" | "WA");
      const fundingSources = Array.isArray(rawInput.fundingSources) ? rawInput.fundingSources.map(String) : pursuit.fundingSources;
      const det = evaluateRegulatoryDeterminations({
        state,
        fundingSources,
        contractValue: Number(rawInput.contractValue ?? 10_000_000),
        unitCount: Number(rawInput.unitCount ?? pursuit.unitCount),
        isPublicWork: Boolean(rawInput.isPublicWork),
      });
      return {
        resultJson: JSON.stringify(det),
        outputSummary: `${det.applicableRules.length} rules triggered (${state}; DB=${det.davisBaconTriggered ? "YES" : "No"}, Counsel=${det.counselReviewRequired ? "REQ" : "No"})`,
        status: "ok",
      };
    }

    if (name === "solve_commercial_scenarios") {
      const est = computeFullEstimate(
        pursuit.id, pursuit.estimateVersion, pursuit.estimateClass, pursuit.gsf, pursuit.unitCount,
        mapRawItems(itemsFor(store, pursuitId)), extractCommercial(pursuit),
      );
      const marginPct = Number(rawInput.marginPct ?? pursuit.marginPct);
      const bondTiered = typeof rawInput.bondTiered === "boolean" ? rawInput.bondTiered : pursuit.bondTiered;
      const scenario = solveCommercialPrice(
        est.totalCostBasis, marginPct, pursuit.bondRatePct, bondTiered, pursuit.insuranceRatePct, pursuit.taxRatePct, pursuit.gsf, pursuit.unitCount,
      );
      return {
        resultJson: JSON.stringify(scenario),
        outputSummary: `${marginPct}% margin -> $${scenario.sellingPrice.toLocaleString()} ($${scenario.pricePerGsf}/GSF, ${scenario.iterations} iter)`,
        status: "ok",
      };
    }

    if (name === "propose_estimate_line_item") {
      const quantity = Number(rawInput.quantity);
      const unitCost = Number(rawInput.unitCost);
      const escalationPct = Number(rawInput.escalationPct ?? 0);
      if (Number.isNaN(quantity) || quantity <= 0 || Number.isNaN(unitCost) || unitCost < 0) {
        return { resultJson: JSON.stringify({ error: "Invalid quantity or unitCost" }), outputSummary: "Rejected invalid numeric input", status: "error" };
      }
      const grade = ["A", "B", "C"].includes(String(rawInput.confidenceGrade)) ? String(rawInput.confidenceGrade) : "C";
      const now = nowIso();
      const inserted = store.insert<LineItemRow>("estimate_line_items", {
        pursuitId,
        csiDivision: String(rawInput.csiDivision),
        csiCode: String(rawInput.csiCode),
        description: String(rawInput.description),
        quantity,
        unit: String(rawInput.unit).toUpperCase(),
        unitCost,
        laborRateOpenShop: null,
        laborRatePrevailing: null,
        escalationPct,
        sourceRef: String(rawInput.sourceRef),
        confidenceGrade: grade,
        quoteValidUntil: null,
        isAiUnconfirmed: true,
        createdAt: now,
        updatedAt: now,
      });
      store.update("pursuits", pursuitId, { estimateVersion: pursuit.estimateVersion + 1, updatedAt: now });
      const extendedCost = Math.round(quantity * unitCost * (1 + escalationPct / 100) * 100) / 100;
      await appendAuditEntry(store, {
        pursuitId,
        actor: "A0 Lead Estimator (Tool)",
        action: "TOOL_PROPOSED_ITEM",
        entityType: "estimate_item",
        detail: `Proposed draft item ${inserted.csiCode} (${inserted.description}): $${extendedCost.toLocaleString()} [Grade ${grade}, AI-unconfirmed].`,
      });
      return {
        resultJson: JSON.stringify({ id: inserted.id, extendedCost, confidenceGrade: grade, isAiUnconfirmed: true }),
        outputSummary: `Added ${inserted.csiCode}: $${extendedCost.toLocaleString()} (Grade ${grade}, AI-unconfirmed)`,
        status: "ok",
      };
    }

    if (name === "run_parametric_generator") {
      const escalationMonths = Number(rawInput.escalationMonths ?? 6);
      store.deleteWhere("estimate_line_items", (r) => r.pursuitId === pursuitId);
      const generated = generateParametricLineItems({
        projectType: pursuit.projectType,
        locationState: pursuit.locationState,
        gsf: pursuit.gsf,
        unitCount: pursuit.unitCount,
        floorCount: pursuit.floorCount,
        laborMode: pursuit.laborMode,
        escalationMonths,
      });
      const now = nowIso();
      for (const g of generated) store.insert("estimate_line_items", { ...g, pursuitId, createdAt: now, updatedAt: now });
      const nextVersion = pursuit.estimateVersion + 1;
      store.update("pursuits", pursuitId, { estimateVersion: nextVersion, stage: Math.max(pursuit.stage, 4), updatedAt: now });
      const est = computeFullEstimate(
        pursuit.id, nextVersion, pursuit.estimateClass, pursuit.gsf, pursuit.unitCount,
        mapRawItems(itemsFor(store, pursuitId)), extractCommercial(pursuit),
      );
      await appendAuditEntry(store, {
        pursuitId,
        actor: "A3 Parametric Tool",
        action: "PARAMETRIC_GENERATED",
        entityType: "estimate",
        detail: `Agent invoked A3 parametric generator (${generated.length} items, v${nextVersion}) -> $${est.selectedScenario.sellingPrice.toLocaleString()}.`,
      });
      return {
        resultJson: JSON.stringify({
          itemCount: generated.length,
          directCostSubtotal: est.directCostSubtotal,
          sellingPrice: est.selectedScenario.sellingPrice,
          pricePerGsf: est.selectedScenario.pricePerGsf,
        }),
        outputSummary: `Generated ${generated.length} items -> $${est.selectedScenario.sellingPrice.toLocaleString()} ($${est.selectedScenario.pricePerGsf}/GSF)`,
        status: "ok",
      };
    }

    if (name === "run_independent_audit") {
      const rawItems = mapRawItems(itemsFor(store, pursuitId));
      const primaryEstimate = computeFullEstimate(
        pursuit.id, pursuit.estimateVersion, pursuit.estimateClass, pursuit.gsf, pursuit.unitCount, rawItems, extractCommercial(pursuit),
      );
      const audit = runIndependentAudit({
        pursuitId,
        estimateClass: pursuit.estimateClass,
        projectType: pursuit.projectType,
        gsf: pursuit.gsf,
        bidDate: pursuit.bidDate,
        fundingSources: pursuit.fundingSources,
        rawItems,
        primaryEstimate,
      });
      store.insert("audit_reports", {
        pursuitId,
        runAt: nowIso(),
        primaryTotal: audit.primaryTotal,
        independentAuditorTotal: audit.independentAuditorTotal,
        recalculationVariance: audit.recalculationVariance,
        releaseBlocked: audit.releaseBlocked,
        findings: audit.findings,
      });
      await appendAuditEntry(store, {
        pursuitId,
        actor: "A10 Auditor (Tool)",
        action: "AUDIT_EXECUTED",
        entityType: "audit_report",
        detail: `Agent ran A10 audit: variance $${audit.recalculationVariance}, releaseBlocked=${audit.releaseBlocked}.`,
      });
      return {
        resultJson: JSON.stringify(audit),
        outputSummary: `Variance $${audit.recalculationVariance} | Blocked: ${audit.releaseBlocked ? "YES" : "NO"} (${audit.findings.filter((f) => f.status === "fail").length} failed)`,
        status: "ok",
      };
    }

    return { resultJson: JSON.stringify({ error: `Unknown tool: ${name}` }), outputSummary: `Unknown tool ${name}`, status: "error" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Tool execution failed";
    return { resultJson: JSON.stringify({ error: msg }), outputSummary: `Error: ${msg}`, status: "error" };
  }
}

/** Builds the tool list handed to Claude, recording a trace of every call. */
export function buildAgentTools(
  store: Store,
  pursuitId: number,
  trace: {
    onToolCall: (call: { id: string; name: string; inputSummary: string }) => void;
    onToolResult: (call: StoredToolCall) => void;
  },
): { tools: AgentToolSpec[]; recorded: StoredToolCall[] } {
  const recorded: StoredToolCall[] = [];
  let seq = 0;
  const tools = TOOL_DEFS.map((def) => ({
    ...def,
    execute: async (input: Record<string, unknown>) => {
      const id = `tool_${Date.now().toString(36)}_${++seq}`;
      const inputSummary = JSON.stringify(input ?? {}).slice(0, 140);
      trace.onToolCall({ id, name: def.name, inputSummary });
      const t0 = Date.now();
      const exec = await executeDeterministicTool(store, pursuitId, def.name, input ?? {});
      const item: StoredToolCall = {
        id,
        name: def.name,
        inputSummary,
        outputSummary: exec.outputSummary,
        durationMs: Date.now() - t0,
        status: exec.status,
      };
      recorded.push(item);
      trace.onToolResult(item);
      if (exec.status === "error") throw new Error(exec.outputSummary);
      return JSON.parse(exec.resultJson);
    },
  }));
  return { tools, recorded };
}

export function buildClaudeSystemPrompt(
  store: Store,
  params: { pursuit: WorkbookPursuitMeta; estimate: ComputedEstimate; loadedSkillSlugs: string[]; auditSummary: string },
): { systemPrompt: string; loadedSkillTitles: string[] } {
  const { pursuit, estimate, loadedSkillSlugs, auditSummary } = params;
  const allSkills = store.all<SkillFileRow>("skill_files");
  const selectedSkills = allSkills.filter((s) => loadedSkillSlugs.includes(s.slug));

  const client = pursuit.clientName.toLowerCase();
  const juris = pursuit.jurisdiction.toLowerCase();
  const state = pursuit.locationState.toLowerCase();
  const memoryMatches = store
    .all<MemoryPageRow>("memory_pages")
    .filter(
      (m) =>
        m.title.toLowerCase().includes(client) ||
        m.title.toLowerCase().includes(juris) ||
        m.summary.toLowerCase().includes(state) ||
        m.entityType === "subcontractor",
    )
    .slice(0, 6);

  const reg = evaluateRegulatoryDeterminations({
    state: pursuit.locationState as "OR" | "CA" | "WA",
    fundingSources: pursuit.fundingSources,
    contractValue: estimate.selectedScenario.sellingPrice,
    unitCount: pursuit.unitCount,
    isPublicWork: pursuit.deliveryMethod === "hard_bid" || pursuit.fundingSources.includes("state_public"),
  });

  const thinHarnessRules = `# THIN HARNESS — NON-NEGOTIABLE RULES (Draft 4 Spec + Anthropic FDE Playbook)
1. **Human Accountability:** You are the Construction Estimating Agent assisting the Estimator of Record (${pursuit.estimatorOfRecord}). You prepare drafts ONLY. You can NEVER submit, sign, approve a gate, or release a bid, GMP, or proposal.
2. **Deterministic Tools First (Zero Math in the Model):** You have deterministic tools (\`lookup_project_memory\`, \`evaluate_regulatory_rules\`, \`solve_commercial_scenarios\`, \`propose_estimate_line_item\`, \`run_parametric_generator\`, \`run_independent_audit\`). Call them whenever you need to look up memory, evaluate OR/CA/WA/federal rules, test a margin scenario, add a sourced allowance/plug, or run an A10 audit. Never invent arithmetic.
3. **Source Traceability:** Every cost, ratio, or regulatory rule you cite must name its source.
4. **Pursuit Separation:** Strictly isolated to Pursuit ${pursuit.code} (${pursuit.name}).
5. **Profile A Guardrail:** Profile A has no measured takeoff tool and is limited to AACE 56R-08 Class 4 & 5 estimates. Flag Class 3–1 requests explicitly.
6. **Diarization Style:** Contrast "DOCUMENTS / NARRATIVE SAY:" vs. "CONDITIONS / MEMORY SHOW:" -> "USE:" with open RFI questions.`;

  const pursuitSnapshot = `# CURRENT PURSUIT WORKSPACE (ISOLATED)
- Code: ${pursuit.code} | Name: ${pursuit.name}
- Client: ${pursuit.clientName} | Location: ${pursuit.jurisdiction}, ${pursuit.locationState}
- Type: ${pursuit.projectType} | Program: ${pursuit.gsf.toLocaleString()} GSF, ${pursuit.unitCount} units, ${pursuit.floorCount} floors
- Estimate Class: ${pursuit.estimateClass} (${estimate.indicativeRange.standard}) | Stage: ${pursuit.stage}
- Delivery: ${pursuit.deliveryMethod} | Labor Mode: ${pursuit.laborMode} | Bid Date: ${pursuit.bidDate ?? "TBD"}
- Funding Sources: ${pursuit.fundingSources.length > 0 ? pursuit.fundingSources.join(", ") : "Private / Unspecified"}
- Scope Summary: ${pursuit.scopeSummary ?? "Not yet diarized"}

## DETERMINISTIC CALCULATION ENGINE SNAPSHOT (v${estimate.version})
- Line Items: ${estimate.items.length} | Direct Cost Subtotal: $${estimate.directCostSubtotal.toLocaleString()}
- Total Cost Basis: $${estimate.totalCostBasis.toLocaleString()}
- Selected Scenario (${estimate.commercial.marginPct}% margin, ${estimate.commercial.bondTiered ? "tiered bond" : estimate.commercial.bondRatePct + "% bond"}, ${estimate.commercial.insuranceRatePct}% GL, ${estimate.commercial.taxRatePct}% tax):
  - Selling Price: $${estimate.selectedScenario.sellingPrice.toLocaleString()} ($${estimate.selectedScenario.pricePerGsf}/GSF, $${estimate.selectedScenario.pricePerUnit}/unit)
- Indicative AACE 56R-08 Range: $${estimate.indicativeRange.lowAmount.toLocaleString()} to $${estimate.indicativeRange.highAmount.toLocaleString()}
- Confidence Grades: A=${estimate.gradeBreakdown.gradeAPct}%, B=${estimate.gradeBreakdown.gradeBPct}%, C=${estimate.gradeBreakdown.gradeCPct}%

## A14 REGULATORY SNAPSHOT
- Davis-Bacon: ${reg.davisBaconTriggered ? "TRIGGERED" : "No"} | State PW: ${reg.statePrevailingWageTriggered ? "TRIGGERED" : "No"} | BABA: ${reg.babaTriggered ? "TRIGGERED" : "No"} | Sub-Listing: ${reg.subListingRequired ? "REQUIRED" : "No"} | Counsel Confirm: ${reg.counselReviewRequired ? "REQUIRED" : "No"}

## A10 AUDITOR SNAPSHOT
${auditSummary}`;

  const memoryBlock =
    memoryMatches.length > 0
      ? `# PROJECT MEMORY (PRELOADED)\n` +
        memoryMatches.map((m) => `### [${m.entityType.toUpperCase()}] ${m.title} (Verified: ${m.verifiedDate})\n${m.summary}`).join("\n\n")
      : "# PROJECT MEMORY\nUse lookup_project_memory to search firm records.";

  const skillsBlock =
    `# LOADED FAT SKILLS\n` + selectedSkills.map((s) => `## ${s.agentCode} — ${s.title} (v${s.version})\n${s.content}`).join("\n\n---\n\n");

  return {
    systemPrompt: [thinHarnessRules, pursuitSnapshot, memoryBlock, skillsBlock].join("\n\n"),
    loadedSkillTitles: selectedSkills.map((s) => `${s.agentCode}: ${s.title}`),
  };
}
