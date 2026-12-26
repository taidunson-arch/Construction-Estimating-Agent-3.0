import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import {
  db,
  pursuitsTable,
  estimateLineItemsTable as lines,
} from "@workspace/db";
import {
  type DrawingApproval,
  ApproveDrawingTakeoffParams,
  ApproveDrawingTakeoffBody,
  ApproveDrawingTakeoffResponse,
} from "@workspace/api-zod";
import {
  classifyCode,
  divisionLabel,
  normalizeCode,
} from "@workspace/masterformat";
import { quantity, scale, units } from "@workspace/masterformat/takeoff";
import { priceSection } from "@workspace/masterformat/pricing";
import { appendAuditEntry, type AuditTransaction } from "../lib/auditLog";
import { signers } from "../lib/identity";
import { refreshPricing } from "../lib/quantityPricing";
export async function approveDrawing(
  tx: AuditTransaction,
  id: number,
  c: DrawingApproval,
) {
  const [p] = await tx
    .select()
    .from(pursuitsTable)
    .where(eq(pursuitsTable.id, id))
    .for("update");
  if (
    !p ||
    p.estimateVersion !== c.version ||
    p.status !== "active" ||
    p.stage >= 7
  )
    throw new RangeError(
      "Refresh the estimate. Only active, unsubmitted pursuits can be revised.",
    );
  if (
    !c.confirmed ||
    !c.actor.trim() ||
    !signers(p).includes(c.actor) ||
    ![c.drawing, c.sheet, c.assembly, c.reason, c.revision].every((s) =>
      s.trim(),
    )
  )
    throw new ErrorInput(
      "Provide drawing details, assigned reviewer, approval and justification.",
    );
  const code = normalizeCode(c.section);
  if (!code || classifyCode(code).status !== "exact")
    throw new ErrorInput("Choose a listed MasterFormat section.");
  const qty = quantity(c.method, c.traces, scale(c.calibration, c.feet));
  if (
    !qty ||
    qty !== Number(c.pricing.quantity) ||
    units[c.method] !== c.pricing.unit
  )
    throw new ErrorInput("Invalid calibration, measurement or pricing unit.");
  const price = priceSection(c.pricing);
  if (price.error !== undefined) throw new ErrorInput(price.error);
  const rows = await tx
    .select()
    .from(lines)
    .where(eq(lines.pursuitId, id))
    .for("update");
  const existing = rows.find((r) => r.id === c.lineId);
  const label = `${c.sheet.trim()} · ${c.assembly.trim()}`;
  const key = `Drawing takeoff · ${label} · `;
  if (
    rows.some(
      (r) =>
        r.sourceRef.toLowerCase().startsWith(key.toLowerCase()) &&
        r.id !== c.lineId,
    )
  )
    throw new RangeError(
      "This assembly is already carried. Review the existing line instead.",
    );
  if (
    c.lineId &&
    (!existing ||
      normalizeCode(existing.csiCode) !== code ||
      existing.unit.toUpperCase() !== price.unit ||
      existing.confidenceGrade === "A" ||
      existing.quoteValidUntil ||
      existing.sourceRef.startsWith("Section pricing ·") ||
      (existing.sourceRef.startsWith("Drawing takeoff ·") &&
        !existing.sourceRef.toLowerCase().startsWith(key.toLowerCase())))
  )
    throw new RangeError(
      "The selected line cannot be replaced. Check its section, unit and pricing basis.",
    );
  const sourceRef = `${key}Rev ${c.revision} · ${c.drawing} p.${c.page} · ${qty} ${price.unit} · ${price.detail} · ${c.pricing.rateSources?.join("; ") || "Manual rates"} · ${c.actor}: ${c.reason}`;
  if (
    existing?.sourceRef === sourceRef &&
    existing.quantity === qty &&
    existing.unitCost === price.unitCost &&
    existing.escalationPct === price.escalationPct
  )
    throw new RangeError("This takeoff has already been transferred.");
  const values = {
    csiCode: code,
    csiDivision: divisionLabel(code),
    description: label,
    quantity: qty,
    unit: price.unit,
    unitCost: price.unitCost,
    escalationPct: price.escalationPct,
    confidenceGrade: "B",
    sourceRef,
    quoteValidUntil: c.pricing.method === "quote" ? c.pricing.expiry : null,
    isAiUnconfirmed: false,
    laborRateOpenShop: null,
    laborRatePrevailing: null,
    origin: "manual",
    updatedAt: new Date(),
  };
  const [saved] = existing
    ? await tx
        .update(lines)
        .set(values)
        .where(eq(lines.id, existing.id))
        .returning()
    : await tx
        .insert(lines)
        .values({ ...values, pursuitId: id })
        .returning();
  const totals = await refreshPricing(tx, p, [
    ...rows.filter((r) => r.id !== saved.id),
    saved,
  ]);
  await appendAuditEntry(
    {
      pursuitId: id,
      entityType: "drawing_takeoff",
      action: "drawing_quantity_approved",
      actor: c.actor,
      detail: JSON.stringify({
        approval: c,
        previous: existing,
        saved,
        totals,
      }),
    },
    tx,
  );
  return ApproveDrawingTakeoffResponse.parse({
    ...totals,
    lineId: saved.id,
    rate: price.unitCost,
  });
}
class ErrorInput extends Error {}
const router: IRouter = Router();
router.post("/pursuits/:id/takeoff", async (req, res) => {
  const params = ApproveDrawingTakeoffParams.safeParse(req.params),
    body = ApproveDrawingTakeoffBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res
      .status(400)
      .json({ error: "Check drawing details, trace limits and sign-off." });
    return;
  }
  try {
    res.json(
      await db.transaction((tx) =>
        approveDrawing(tx, params.data.id, body.data),
      ),
    );
  } catch (e) {
    if (e instanceof RangeError || e instanceof ErrorInput)
      res
        .status(e instanceof RangeError ? 409 : 400)
        .json({ error: e.message });
    else throw e;
  }
});
export default router;
