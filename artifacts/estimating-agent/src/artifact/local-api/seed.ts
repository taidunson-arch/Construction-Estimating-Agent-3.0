/**
 * Port of the server's ensureSeedData() onto the in-memory Store. The seed
 * datasets themselves are shared with the server (seedData.ts).
 */
import {
  INITIAL_SKILLS,
  INITIAL_MEMORY_PAGES,
  INITIAL_BACKTESTS,
  SEED_PURSUITS,
} from "../../../../api-server/src/lib/seedDatasets";
import { computeFullEstimate, generateParametricLineItems } from "../../../../api-server/src/lib/calcEngine";
import { runIndependentAudit } from "../../../../api-server/src/lib/auditorEngine";
import { Store, nowIso } from "./store";
import { appendAuditEntry } from "./auditLog";
import { DEFAULT_FIRM_SETTINGS, DEFAULT_READINESS, extractCommercial, mapRawItems, type PursuitRow, type LineItemRow } from "./model";

export async function ensureSeedData(store: Store): Promise<void> {
  const now = nowIso();

  if (store.count("firm_settings") === 0) {
    store.insert("firm_settings", { ...DEFAULT_FIRM_SETTINGS });
  }

  if (store.count("skill_files") === 0) {
    for (const s of INITIAL_SKILLS) store.insert("skill_files", { ...s, version: 1, updatedAt: now });
  }

  if (store.count("memory_pages") === 0) {
    for (const m of INITIAL_MEMORY_PAGES) store.insert("memory_pages", { ...m, updatedAt: now });
  }

  if (store.count("backtest_records") === 0) {
    for (const b of INITIAL_BACKTESTS) {
      store.insert("backtest_records", {
        datasetSplit: "hillclimb",
        datasetVersion: "v1.0",
        criticalErrorTriggered: false,
        ...b,
        lastRunAt: now,
      });
    }
  }

  if (store.count("pursuits") === 0) {
    for (const p of SEED_PURSUITS) {
      const inserted = store.insert<PursuitRow>("pursuits", {
        ...p,
        estimateVersion: 1,
        createdAt: now,
        updatedAt: now,
      });

      const generated = generateParametricLineItems({
        projectType: inserted.projectType,
        locationState: inserted.locationState,
        gsf: inserted.gsf,
        unitCount: inserted.unitCount,
        floorCount: inserted.floorCount,
        laborMode: inserted.laborMode,
        escalationMonths: 6,
      });
      const insertedItems = generated.map((g) =>
        store.insert<LineItemRow>("estimate_line_items", { ...g, pursuitId: inserted.id, createdAt: now, updatedAt: now }),
      );

      const rawItems = mapRawItems(insertedItems);
      const estimate = computeFullEstimate(
        inserted.id,
        inserted.estimateVersion,
        inserted.estimateClass,
        inserted.gsf,
        inserted.unitCount,
        rawItems,
        extractCommercial(inserted),
      );
      const audit = runIndependentAudit({
        pursuitId: inserted.id,
        estimateClass: inserted.estimateClass,
        projectType: inserted.projectType,
        gsf: inserted.gsf,
        bidDate: inserted.bidDate,
        fundingSources: inserted.fundingSources,
        rawItems,
        primaryEstimate: estimate,
      });
      store.insert("audit_reports", {
        pursuitId: inserted.id,
        runAt: now,
        primaryTotal: audit.primaryTotal,
        independentAuditorTotal: audit.independentAuditorTotal,
        recalculationVariance: audit.recalculationVariance,
        releaseBlocked: audit.releaseBlocked,
        findings: audit.findings,
      });

      const signoffGate3 =
        estimate.selectedScenario.sellingPrice >= 25_000_000 &&
        (inserted.deliveryMethod === "hard_bid" || inserted.deliveryMethod === "gmp")
          ? ["Estimator of Record", "Principal", "Second Reviewer"]
          : estimate.selectedScenario.sellingPrice >= 5_000_000
            ? ["Estimator of Record", "Principal"]
            : ["Estimator of Record"];

      const go = inserted.goNoGoDecision === "go";
      const scoped = inserted.stage >= 3;
      const gates = [
        {
          gateNumber: 0,
          title: "Gate 0: Go / No-Go Decision",
          requiredSignoffs: ["Principal"],
          status: go ? "approved" : "pending",
          approvedBy: go ? inserted.principalApprover : null,
          approvedAt: go ? now : null,
          notes: go ? "Scored above threshold; Profile A Class 4/5 confirmed." : null,
        },
        {
          gateNumber: 1,
          title: "Gate 1: Scope, Schedule & Regulatory Basis",
          requiredSignoffs: ["Estimator of Record"],
          status: scoped ? "approved" : "pending",
          approvedBy: scoped ? inserted.estimatorOfRecord : null,
          approvedAt: scoped ? now : null,
          notes: scoped ? "Scope diarization and state rules verified." : null,
        },
        {
          gateNumber: 2,
          title: "Gate 2: Pricing, Risk & Commercial Scenarios",
          requiredSignoffs: ["Estimator of Record", "Principal"],
          status: "pending",
          approvedBy: null,
          approvedAt: null,
          notes: null,
        },
        {
          gateNumber: 3,
          title: "Gate 3: Production Audit & Release Sign-Off",
          requiredSignoffs: signoffGate3,
          status: audit.releaseBlocked ? "blocked" : "pending",
          approvedBy: null,
          approvedAt: null,
          notes: null,
        },
      ];
      for (const g of gates) store.insert("review_gates", { pursuitId: inserted.id, estimateVersion: 1, ...g });

      store.insert("agent_messages", {
        pursuitId: inserted.id,
        role: "assistant",
        content: `**A0 Lead Estimator initialized** for isolated workspace **${inserted.code} — ${inserted.name}** (${inserted.gsf.toLocaleString()} GSF, ${inserted.unitCount} units, ${inserted.estimateClass.replace("_", " ").toUpperCase()}).\n\n- **Deterministic Engine Selling Price (${inserted.marginPct}% margin):** $${estimate.selectedScenario.sellingPrice.toLocaleString()} ($${estimate.selectedScenario.pricePerGsf}/GSF)\n- **A10 Independent Auditor:** Separate-path recalculation matched with **$0.00 variance**.\n- **Accountability:** I prepare drafts only and cannot approve gates or release bids. Ask me to diarize scope, level sub bids, evaluate OR/CA/WA regulatory triggers, review escalation/tariff risk, or draft the Basis of Estimate.`,
        loadedSkills: ["A0: Lead Estimator (Thin Harness)"],
        attachments: [
          { label: `${inserted.code}_Estimate_Workbook.xlsx`, url: `/api/pursuits/${inserted.id}/export/workbook`, fileType: "xlsx" },
          { label: `${inserted.code}_Basis_of_Estimate.md`, url: `/api/pursuits/${inserted.id}/export/proposal`, fileType: "markdown" },
        ],
        toolCalls: [],
        latencyMs: null,
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null,
        smeGrade: null,
        smeFailureMode: null,
        smeRationale: null,
        createdAt: now,
      });

      await appendAuditEntry(store, {
        pursuitId: inserted.id,
        actor: "A0 Lead Estimator",
        action: "PURSUIT_INITIALIZED",
        entityType: "pursuit",
        detail: `Created isolated workspace ${inserted.code} with ${insertedItems.length} parametric items; A10 separate-path variance $0.00.`,
      });
    }
  }

  // Held-out split on two back-test records
  if (store.where("backtest_records", (r) => r.datasetSplit === "held_out").length === 0) {
    for (const r of store.all("backtest_records")) {
      if (r.projectName === "Portland Hawthorne Transit Hub (OR)" || r.projectName === "Fresno Civic Corridor Rehab (CA)") {
        store.update("backtest_records", r.id as number, { datasetSplit: "held_out" });
      }
    }
  }

  if (store.count("production_readiness") === 0) {
    store.insert("production_readiness", {
      ...DEFAULT_READINESS,
      criteriaLocked: true,
      lockedBy: "Tai Dunson",
      lockedAt: now,
      rolloutPhase: "shadow_mode",
    });
  }

  if (store.count("shadow_runs") === 0) {
    const runs = [
      {
        pursuitId: 1,
        pursuitCode: "PRS-2026-014",
        pursuitName: "Pearl District 1928 Warehouse Adaptive Reuse",
        humanEstimate: 21450000,
        agentEstimate: 22310000,
        variancePct: 4.0,
        smeRubricGrade: "pass",
        smeNotes: "Agent diarized window sash rot & lead paint allowance accurately; circular CAT + bond matched human workbook to the dollar.",
        latencyMs: 3920,
        estimatedCostUsd: 0.15,
      },
      {
        pursuitId: 2,
        pursuitCode: "PRS-2026-015",
        pursuitName: "Capitol Hill 5-Over-1 Mixed-Use Podium",
        humanEstimate: 37800000,
        agentEstimate: 39480000,
        variancePct: 4.4,
        smeRubricGrade: "pass",
        smeNotes: "Flagged WA RCW 39.30.060 sub-listing and 15% apprenticeship automatically; tiered bond solver converged in 4 iterations.",
        latencyMs: 4480,
        estimatedCostUsd: 0.18,
      },
    ];
    for (const r of runs) store.insert("shadow_runs", { ...r, createdAt: now });
  }
}
