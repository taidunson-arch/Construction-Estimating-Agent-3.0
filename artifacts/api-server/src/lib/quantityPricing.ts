import { and, eq, inArray } from "drizzle-orm";
import {
  pursuitsTable,
  estimateLineItemsTable as lines,
  reviewGatesTable,
  auditReportsTable,
} from "@workspace/db";
import { divisionLabel } from "@workspace/masterformat";
import { priceSection } from "@workspace/masterformat/pricing";
import type { AllocationInput, AllocationSource } from "@workspace/api-zod";
import { computeFullEstimate } from "./calcEngine";
import { runIndependentAudit } from "./auditorEngine";
import type { AuditTransaction } from "./auditLog";

type Line = typeof lines.$inferSelect;
type Pursuit = typeof pursuitsTable.$inferSelect;
export function sectionInputs(
  source: AllocationSource,
  change: AllocationInput,
) {
  let sum = 0,
    previous = 0;
  const cents = Math.round(source.budget * 100);
  return change.parts.map((part, i) => {
    sum += part.points;
    const bound = Math.round((cents * sum) / 10000),
      baseline = (bound - previous) / 100;
    previous = bound;
    const price = part.pricing ? priceSection(part.pricing) : null;
    if (price?.error) throw new Error(price.error);
    const basis =
      price?.detail ?? "Provisional section allowance (escalation included)";
    return {
      csiCode: part.code,
      csiDivision: divisionLabel(part.code),
      description: source.sections[i]!.scope,
      quantity: price?.quantity ?? 1,
      unit: price?.unit ?? "LS",
      unitCost: price?.unitCost ?? baseline,
      escalationPct: price?.escalationPct ?? 0,
      confidenceGrade: price ? part.grade : "C",
      quoteValidUntil:
        part.pricing?.method === "quote" ? part.pricing.expiry : null,
      isAiUnconfirmed: !price,
      laborRateOpenShop: null,
      laborRatePrevailing: null,
      sourceRef: `Section pricing · ${basis} · ${part.evidence.trim() || "Provisional"} · ${part.pricing?.rateSources?.join("; ") ?? "Manual"} · ${change.actor} · source #${source.parentId}`,
    };
  });
}
// Replace the composite only once; subsequent approvals update one exact section in place.
export async function applyPricing(
  tx: AuditTransaction,
  p: Pursuit,
  rows: Line[],
  source: AllocationSource,
  change: AllocationInput,
) {
  const original = rows.find((r) => r.id === source.parentId)!;
  const inputs = sectionInputs(source, change);
  const [first] = await tx
    .update(lines)
    .set({ ...inputs[0]!, updatedAt: new Date() })
    .where(and(eq(lines.id, original.id), eq(lines.pursuitId, p.id)))
    .returning();
  if (!first) throw new Error("Missing source line");
  const more =
    inputs.length > 1
      ? await tx
          .insert(lines)
          .values(inputs.slice(1).map((i) => ({ ...i, pursuitId: p.id })))
          .returning()
      : [];
  const applied = [first, ...more];
  const updated = [...rows.filter((r) => r.id !== original.id), ...applied];
  return { original, applied, ...(await refreshPricing(tx, p, updated)) };
}
export async function refreshPricing(
  tx: AuditTransaction,
  p: Pursuit,
  updated: Line[],
) {
  const rawItems = updated.map((r) => ({
    ...r,
    confidenceGrade: r.confidenceGrade as "A" | "B" | "C",
  }));
  const version = p.estimateVersion + 1;
  const primaryEstimate = computeFullEstimate(
    p.id,
    version,
    p.estimateClass,
    p.gsf,
    p.unitCount,
    rawItems,
    p,
  );
  const audit = runIndependentAudit({
    pursuitId: p.id,
    estimateClass: p.estimateClass,
    projectType: p.projectType,
    gsf: p.gsf,
    bidDate: p.bidDate,
    fundingSources: p.fundingSources,
    rawItems,
    primaryEstimate,
  });
  await tx.insert(auditReportsTable).values({
    pursuitId: p.id,
    primaryTotal: audit.primaryTotal,
    independentAuditorTotal: audit.independentAuditorTotal,
    recalculationVariance: audit.recalculationVariance,
    releaseBlocked: audit.releaseBlocked,
    findings: audit.findings,
  });
  await tx
    .update(pursuitsTable)
    .set({
      estimateVersion: version,
      updatedAt: new Date(),
      stage: Math.min(p.stage, 4),
    })
    .where(eq(pursuitsTable.id, p.id));
  await tx
    .update(reviewGatesTable)
    .set({
      status: "pending",
      approvedBy: null,
      approvedAt: null,
      estimateVersion: version,
      notes: `Pricing revised in v${version}. Review again before release.`,
    })
    .where(
      and(
        eq(reviewGatesTable.pursuitId, p.id),
        inArray(reviewGatesTable.gateNumber, [2, 3]),
      ),
    );
  if (audit.releaseBlocked)
    await tx
      .update(reviewGatesTable)
      .set({ status: "blocked" })
      .where(
        and(
          eq(reviewGatesTable.pursuitId, p.id),
          eq(reviewGatesTable.gateNumber, 3),
        ),
      );
  return {
    version,
    directCost: primaryEstimate.directCostSubtotal,
    sellingPrice: primaryEstimate.selectedScenario.sellingPrice,
    variance: audit.recalculationVariance,
  };
}
