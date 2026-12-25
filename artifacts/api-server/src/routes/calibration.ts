import { Router, type IRouter } from "express";
import { db, auditLogTable } from "@workspace/db";
import { desc, eq, sql } from "drizzle-orm";
import {
  calibration,
  causes,
  comparison,
} from "@workspace/masterformat/calibration";
import {
  ListCalibrationEventsResponse,
  RecordCalibrationBody,
  RecordCalibrationResponse,
  type CalibrationDecision,
} from "@workspace/api-zod";
import { appendAuditEntry, type AuditTransaction } from "../lib/auditLog";
import { listRates } from "../lib/costLibrary";
const entity = "cost_calibration";
export async function events(client: typeof db | AuditTransaction = db) {
  const rows = await client
    .select()
    .from(auditLogTable)
    .where(eq(auditLogTable.entityType, entity))
    .orderBy(desc(auditLogTable.id));
  return ListCalibrationEventsResponse.parse(
    rows.map((r) => ({
      ...JSON.parse(r.detail),
      revision: r.id,
      recorded: r.createdAt.toISOString(),
    })),
  );
}
export async function record(tx: AuditTransaction, d: CalibrationDecision) {
  await tx.execute(sql`select pg_advisory_xact_lock(593418)`);
  const state = calibration(await listRates(tx), await events(tx));
  if (d.actor.trim().length < 2 || d.reason.trim().length < 5)
    throw new RangeError("Enter a reviewer name and supporting rationale.");
  if ((state.decisions.get(d.target)?.revision ?? 0) !== d.previous)
    throw new RangeError("Review changed. Refresh and reopen.");
  let factor = 1;
  if (d.action === "review") {
    const p = state.pairs.find((p) => p.id === d.target);
    if (
      !p ||
      !d.factors ||
      !causes.includes(d.cause ?? "") ||
      d.evidence !== p.id
    )
      throw new RangeError(
        "Choose a current matched pair, cause and adjustments.",
      );
    const calc = comparison(p.e.item, p.a.item, d.factors, d.excluded);
    if (
      (d.excluded &&
        (!calc.total || Math.round(d.excluded * 100) / 100 !== d.excluded)) ||
      calc.net <= 0 ||
      calc.factor < 0.25 ||
      calc.factor > 4
    )
      throw new RangeError(
        "Check exclusion and combined factor (0.25–4×). Exclusions require quantities, cents and a positive remaining cost.",
      );
    factor = calc.factor;
  } else {
    const r = state.recommendations.find((x) => x.id === d.target);
    if (
      !r ||
      r.evidence !== d.evidence ||
      !r.eligible ||
      d.cause ||
      d.factors ||
      d.excluded
    )
      throw new RangeError(
        "Evidence changed or validation failed. Reload recommendations.",
      );
    if (
      (d.action === "rollback") !==
        (r.current?.decision.action === "approve") ||
      r.current?.decision.action === d.action
    )
      throw new RangeError("Invalid decision for this version.");
    if (d.action === "approve") factor = r.factor;
  }
  const data = {
    decision: { ...d, actor: d.actor.trim(), reason: d.reason.trim() },
    factor,
  };
  const entry = await appendAuditEntry(
    {
      actor: data.decision.actor,
      action: "calibration_" + d.action,
      entityType: entity,
      detail: JSON.stringify(data),
    },
    tx,
  );
  return RecordCalibrationResponse.parse({
    ...data,
    revision: entry.id,
    recorded: entry.createdAt.toISOString(),
  });
}
const router: IRouter = Router();
router.get("/calibration", async (_req, res): Promise<void> => {
  res.json(await events());
});
router.post("/calibration", async (req, res): Promise<void> => {
  const input = RecordCalibrationBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: input.error.issues[0]?.message });
    return;
  }
  try {
    res.json(await db.transaction((tx) => record(tx, input.data)));
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    res.status(409).json({ error: e.message });
  }
});
export default router;
