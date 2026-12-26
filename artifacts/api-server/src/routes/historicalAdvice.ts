import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import {
  db,
  pursuitsTable,
  estimateLineItemsTable as lines,
} from "@workspace/db";
import {
  GetHistoricalAdviceParams,
  GetHistoricalAdviceResponse,
  ApproveHistoricalPriceBody,
  ApproveHistoricalPriceResponse,
  type HistoricalSignoff,
} from "@workspace/api-zod";
import { divisionLabel } from "@workspace/masterformat";
import { historicalAdvice, compareHistory } from "../lib/historicalAdvice";
import { listRates } from "../lib/costLibrary";
import { appendAuditEntry, type AuditTransaction } from "../lib/auditLog";
import { refreshPricing } from "../lib/quantityPricing";

const router: IRouter = Router(),
  path = "/pursuits/:id/historical-advice";
router.get(path, async (req, res): Promise<void> => {
  const parsed = GetHistoricalAdviceParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(404).json({ error: "Invalid pursuit" });
    return;
  }
  const [p] = await db
    .select()
    .from(pursuitsTable)
    .where(eq(pursuitsTable.id, parsed.data.id));
  if (!p) {
    res.status(404).json({ error: "Unknown pursuit" });
    return;
  }
  res.json(GetHistoricalAdviceResponse.parse(await historicalAdvice(p)));
});
export async function signOff(
  tx: AuditTransaction,
  id: number,
  change: HistoricalSignoff,
) {
  const [p] = await tx
    .select()
    .from(pursuitsTable)
    .where(eq(pursuitsTable.id, id))
    .for("update");
  if (!p) return { status: 404, error: "Unknown pursuit" };
  const rows = await tx
    .select()
    .from(lines)
    .where(eq(lines.pursuitId, id))
    .for("update");
  await tx.execute(sql`select pg_advisory_xact_lock(593418)`);
  const advice = compareHistory(p, rows, await listRates(tx));
  const price = advice.prices.find((g) => g.token === change.token);
  if (!advice.editable || !price)
    return {
      status: 409,
      error: "Pursuit or pricing changed. Refresh and review again.",
    };
  if (
    !change.confirmed ||
    !advice.approvers.includes(change.approver) ||
    !change.reason.trim()
  )
    return {
      status: 400,
      error: "Named approval, scope confirmation and reason are required.",
    };
  const match = price.matches.find((m) => m.id === change.itemId);
  if (
    change.itemId
      ? !match || match.protectedLine || change.quantity !== match.quantity
      : price.coverage !== "absent"
  )
    return {
      status: 409,
      error: "Choose a matching unprotected line or check existing coverage.",
    };
  const rate = price[change.scenario];
  if (rate * change.quantity > 1e11 || rate * change.quantity < 0.005)
    return {
      status: 400,
      error: "Extended cost is outside the estimate range.",
    };
  const previous = rows.find((r) => r.id === change.itemId);
  const references = price.sources
    .map(
      (s) =>
        `#${s.revision} ${s.project} (${s.market}, ${s.effective}): $${s.amount} to $${s.adjusted} [${s.adjustments}] ${s.source} ${s.document}`,
    )
    .join("; ");
  const sourceRef = `Historical pricing · ${change.scenario} ${price.kind} as of ${advice.targetDate} · ${price.scope} · ${references} · ${change.approver}: ${change.reason.trim()}`;
  const fields = {
    unitCost: rate,
    escalationPct: 0,
    sourceRef,
    confidenceGrade: price.sources.length > 1 ? "B" : "C",
    isAiUnconfirmed: false,
    origin: "manual",
    updatedAt: new Date(),
  };
  const [saved] = previous
    ? await tx
        .update(lines)
        .set(fields)
        .where(eq(lines.id, previous.id))
        .returning()
    : await tx
        .insert(lines)
        .values({
          ...fields,
          pursuitId: id,
          csiCode: price.section,
          csiDivision: divisionLabel(price.section),
          description: price.scope,
          quantity: change.quantity,
          unit: price.unit,
        })
        .returning();
  const totals = await refreshPricing(tx, p, [
    ...rows.filter((r) => r.id !== saved.id),
    saved,
  ]);
  await appendAuditEntry(
    {
      pursuitId: id,
      actor: change.approver,
      entityType: "historical_price",
      action: "historical_price_approved",
      detail: JSON.stringify({ change, previous, saved, totals }),
    },
    tx,
  );
  return {
    receipt: ApproveHistoricalPriceResponse.parse({
      ...totals,
      lineId: saved.id,
      rate,
    }),
  };
}
router.post(path, async (req, res): Promise<void> => {
  const parsed = GetHistoricalAdviceParams.safeParse(req.params),
    body = ApproveHistoricalPriceBody.safeParse(req.body);
  if (!parsed.success || !body.success) {
    res.status(400).json({ error: "Check quantity and sign-off fields." });
    return;
  }
  const result = await db.transaction((tx) =>
    signOff(tx, parsed.data.id, body.data),
  );
  if (result.error) {
    res.status(result.status!).json({ error: result.error });
    return;
  }
  res.json(result.receipt);
});
export default router;
