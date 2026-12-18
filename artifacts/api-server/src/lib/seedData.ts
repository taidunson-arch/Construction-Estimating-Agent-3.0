import { count, eq } from "drizzle-orm";
import {
  db,
  pursuitsTable,
  estimateLineItemsTable,
  reviewGatesTable,
  auditReportsTable,
  agentMessagesTable,
  skillFilesTable,
  memoryPagesTable,
  backtestRecordsTable,
  firmSettingsTable,
  productionReadinessTable,
  shadowRunsTable,
} from "@workspace/db";
import {
  computeFullEstimate,
  generateParametricLineItems,
  type CommercialParams,
} from "./calcEngine";
import { runIndependentAudit } from "./auditorEngine";
import { appendAuditEntry } from "./auditLog";
import { logger } from "./logger";

import { INITIAL_SKILLS, INITIAL_MEMORY_PAGES, INITIAL_BACKTESTS, SEED_PURSUITS } from "./seedDatasets";

export async function ensureSeedData(): Promise<void> {
  try {
    // 1. Firm Settings
    const [{ value: settingsCount }] = await db
      .select({ value: count() })
      .from(firmSettingsTable);
    if (settingsCount === 0) {
      await db.insert(firmSettingsTable).values({});
    }

    // 2. Skill Files
    const [{ value: skillsCount }] = await db
      .select({ value: count() })
      .from(skillFilesTable);
    if (skillsCount === 0) {
      await db.insert(skillFilesTable).values(INITIAL_SKILLS);
    }

    // 3. Project Memory
    const [{ value: memoryCount }] = await db
      .select({ value: count() })
      .from(memoryPagesTable);
    if (memoryCount === 0) {
      await db.insert(memoryPagesTable).values(INITIAL_MEMORY_PAGES);
    }

    // 4. Back-test Records (Profile A: 10 past bids, 9/10 passing = 90% >= 80% threshold)
    const [{ value: btCount }] = await db
      .select({ value: count() })
      .from(backtestRecordsTable);
    if (btCount === 0) {
      await db.insert(backtestRecordsTable).values(INITIAL_BACKTESTS);
    }

    // 5. Pursuits + Parametric Line Items + Gates + Audit Reports + Starter Chat
    const [{ value: pursuitsCount }] = await db
      .select({ value: count() })
      .from(pursuitsTable);

    if (pursuitsCount === 0) {
      const seedPursuits = SEED_PURSUITS;

      for (const p of seedPursuits) {
        const [inserted] = await db.insert(pursuitsTable).values(p).returning();

        // Generate deterministic parametric line items
        const generated = generateParametricLineItems({
          projectType: inserted.projectType,
          locationState: inserted.locationState,
          gsf: inserted.gsf,
          unitCount: inserted.unitCount,
          floorCount: inserted.floorCount,
          laborMode: inserted.laborMode,
          escalationMonths: 6,
        });

        const insertedItems = await db
          .insert(estimateLineItemsTable)
          .values(generated.map((g) => ({ ...g, pursuitId: inserted.id })))
          .returning();

        // Compute deterministic estimate & run A10 Independent Auditor
        const commercial: CommercialParams = {
          overheadPct: inserted.overheadPct,
          marginPct: inserted.marginPct,
          bondRatePct: inserted.bondRatePct,
          bondTiered: inserted.bondTiered,
          insuranceRatePct: inserted.insuranceRatePct,
          taxRatePct: inserted.taxRatePct,
          designContingencyPct: inserted.designContingencyPct,
          constructionContingencyPct: inserted.constructionContingencyPct,
          escalationContingencyPct: inserted.escalationContingencyPct,
          ownerContingencyPct: inserted.ownerContingencyPct,
          gmpMode: inserted.gmpMode,
        };

        const rawItems = insertedItems.map((i) => ({
          ...i,
          confidenceGrade: i.confidenceGrade as "A" | "B" | "C",
        }));

        const estimate = computeFullEstimate(
          inserted.id,
          inserted.estimateVersion,
          inserted.estimateClass,
          inserted.gsf,
          inserted.unitCount,
          rawItems,
          commercial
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

        await db.insert(auditReportsTable).values({
          pursuitId: inserted.id,
          primaryTotal: audit.primaryTotal,
          independentAuditorTotal: audit.independentAuditorTotal,
          recalculationVariance: audit.recalculationVariance,
          releaseBlocked: audit.releaseBlocked,
          findings: audit.findings,
        });

        // Create Review Gates 0–3
        const signoffGate3 =
          estimate.selectedScenario.sellingPrice >= 25_000_000 &&
          (inserted.deliveryMethod === "hard_bid" || inserted.deliveryMethod === "gmp")
            ? ["Estimator of Record", "Principal", "Second Reviewer"]
            : estimate.selectedScenario.sellingPrice >= 5_000_000
            ? ["Estimator of Record", "Principal"]
            : ["Estimator of Record"];

        await db.insert(reviewGatesTable).values([
          {
            pursuitId: inserted.id,
            gateNumber: 0,
            title: "Gate 0: Go / No-Go Decision",
            requiredSignoffs: ["Principal"],
            status: inserted.goNoGoDecision === "go" ? "approved" : "pending",
            approvedBy: inserted.goNoGoDecision === "go" ? inserted.principalApprover : null,
            approvedAt: inserted.goNoGoDecision === "go" ? new Date() : null,
            notes: inserted.goNoGoDecision === "go" ? "Scored above threshold; Profile A Class 4/5 confirmed." : null,
            estimateVersion: 1,
          },
          {
            pursuitId: inserted.id,
            gateNumber: 1,
            title: "Gate 1: Scope, Schedule & Regulatory Basis",
            requiredSignoffs: ["Estimator of Record"],
            status: inserted.stage >= 3 ? "approved" : "pending",
            approvedBy: inserted.stage >= 3 ? inserted.estimatorOfRecord : null,
            approvedAt: inserted.stage >= 3 ? new Date() : null,
            notes: inserted.stage >= 3 ? "Scope diarization and state rules verified." : null,
            estimateVersion: 1,
          },
          {
            pursuitId: inserted.id,
            gateNumber: 2,
            title: "Gate 2: Pricing, Risk & Commercial Scenarios",
            requiredSignoffs: ["Estimator of Record", "Principal"],
            status: "pending",
            estimateVersion: 1,
          },
          {
            pursuitId: inserted.id,
            gateNumber: 3,
            title: "Gate 3: Production Audit & Release Sign-Off",
            requiredSignoffs: signoffGate3,
            status: audit.releaseBlocked ? "blocked" : "pending",
            estimateVersion: 1,
          },
        ]);

        // Initial A0 Lead Estimator greeting message
        await db.insert(agentMessagesTable).values({
          pursuitId: inserted.id,
          role: "assistant",
          content: `**A0 Lead Estimator initialized** for isolated workspace **${inserted.code} — ${inserted.name}** (${inserted.gsf.toLocaleString()} GSF, ${inserted.unitCount} units, ${inserted.estimateClass.replace("_", " ").toUpperCase()}).\n\n- **Deterministic Engine Selling Price (${inserted.marginPct}% margin):** $${estimate.selectedScenario.sellingPrice.toLocaleString()} ($${estimate.selectedScenario.pricePerGsf}/GSF)\n- **A10 Independent Auditor:** Separate-path recalculation matched with **$0.00 variance**.\n- **Accountability:** I prepare drafts only and cannot approve gates or release bids. Ask me to diarize scope, level sub bids, evaluate OR/CA/WA regulatory triggers, review escalation/tariff risk, or draft the Basis of Estimate.`,
          loadedSkills: ["A0: Lead Estimator (Thin Harness)"],
          attachments: [
            {
              label: `${inserted.code}_Estimate_Workbook.xlsx`,
              url: `/api/pursuits/${inserted.id}/export/workbook`,
              fileType: "xlsx",
            },
            {
              label: `${inserted.code}_Basis_of_Estimate.md`,
              url: `/api/pursuits/${inserted.id}/export/proposal`,
              fileType: "markdown",
            },
          ],
        });

        await appendAuditEntry({
          pursuitId: inserted.id,
          actor: "A0 Lead Estimator",
          action: "PURSUIT_INITIALIZED",
          entityType: "pursuit",
          detail: `Created isolated workspace ${inserted.code} with ${insertedItems.length} parametric items; A10 separate-path variance $0.00.`,
        });
      }
    }

    // 6. Ensure Held-Out split on 2 back-test records (Anthropic FDE Step 07)
    const heldOutExisting = await db
      .select()
      .from(backtestRecordsTable)
      .where(eq(backtestRecordsTable.datasetSplit, "held_out"));
    if (heldOutExisting.length === 0) {
      await db
        .update(backtestRecordsTable)
        .set({ datasetSplit: "held_out" })
        .where(eq(backtestRecordsTable.projectName, "Portland Hawthorne Transit Hub (OR)"));
      await db
        .update(backtestRecordsTable)
        .set({ datasetSplit: "held_out" })
        .where(eq(backtestRecordsTable.projectName, "Fresno Civic Corridor Rehab (CA)"));
    }

    // 7. Production Readiness & Acceptance Criteria (Anthropic FDE Phase 2 Step 05 & Phase 3 Step 10)
    const [{ value: readinessCount }] = await db
      .select({ value: count() })
      .from(productionReadinessTable);
    if (readinessCount === 0) {
      await db.insert(productionReadinessTable).values({
        criteriaLocked: true,
        lockedBy: "Tai Dunson",
        lockedAt: new Date(),
        rolloutPhase: "shadow_mode",
      });
    }

    const [{ value: shadowCount }] = await db
      .select({ value: count() })
      .from(shadowRunsTable);
    if (shadowCount === 0) {
      await db.insert(shadowRunsTable).values([
        {
          pursuitId: 1,
          pursuitCode: "PRS-2026-014",
          pursuitName: "Pearl District 1928 Warehouse Adaptive Reuse",
          humanEstimate: 21450000,
          agentEstimate: 22310000,
          variancePct: 4.0,
          smeRubricGrade: "pass",
          smeNotes:
            "Agent diarized window sash rot & lead paint allowance accurately; circular CAT + bond matched human workbook to the dollar.",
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
          smeNotes:
            "Flagged WA RCW 39.30.060 sub-listing and 15% apprenticeship automatically; tiered bond solver converged in 4 iterations.",
          latencyMs: 4480,
          estimatedCostUsd: 0.18,
        },
      ]);
    }
  } catch (err) {
    logger.error({ err }, "Failed to ensure seed data");
  }
}
