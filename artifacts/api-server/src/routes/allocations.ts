import { applyPricing } from "../lib/quantityPricing";
import { Router, type IRouter } from "express";
import { asc, eq } from "drizzle-orm";
import { db, pursuitsTable, estimateLineItemsTable } from "@workspace/db";
import {
  GetAllocationsParams,
  ReviseAllocationBody,
  ReviseAllocationResponse,
} from "@workspace/api-zod";
import {
  allocationState,
  allocationEntity,
  revisionError,
} from "../lib/sectionRevisions";
import { appendAuditEntry } from "../lib/auditLog";

const router: IRouter = Router();
const path = "/pursuits/:id/allocations";
router.get(path, async (req, res): Promise<void> => {
  const params = GetAllocationsParams.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Invalid pursuit" });
    return;
  }
  const { id } = params.data;
  const [p] = await db
    .select()
    .from(pursuitsTable)
    .where(eq(pursuitsTable.id, id));
  if (!p) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }
  const rows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, id))
    .orderBy(asc(estimateLineItemsTable.csiCode));
  res.json(await allocationState(p, rows));
});
router.post(path, async (req, res): Promise<void> => {
  const params = GetAllocationsParams.safeParse(req.params),
    parsed = ReviseAllocationBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({
      error:
        "Invalid revision. Use shares from 0 to 100% with up to two decimals.",
    });
    return;
  }
  const { id } = params.data,
    change = parsed.data;
  change.actor = change.actor.trim();
  change.reason = change.reason.trim();
  const result = await db.transaction(async (tx) => {
    const [p] = await tx
      .select()
      .from(pursuitsTable)
      .where(eq(pursuitsTable.id, id))
      .for("update");
    if (!p) return { status: 404, error: "Pursuit not found" };
    const rows = await tx
      .select()
      .from(estimateLineItemsTable)
      .where(eq(estimateLineItemsTable.pursuitId, id))
      .orderBy(asc(estimateLineItemsTable.csiCode))
      .for("update");
    const state = await allocationState(p, rows, tx);
    const error = revisionError(state, change);
    if (error) return error;
    if (
      change.parts.some((part) => part.pricing) &&
      (p.status !== "active" || p.stage >= 7)
    )
      return {
        status: 409,
        error: "Only active, unsubmitted pursuits can be repriced.",
      };
    const source = state.sources.find((s) => s.parentId === change.parentId)!;
    const budget = source.budget;
    const result = change.applyPricing
      ? await applyPricing(tx, p, rows, source, change)
      : undefined;
    await appendAuditEntry(
      {
        pursuitId: id,
        actor: change.actor,
        action: `allocation_${change.action}`,
        entityType: allocationEntity,
        detail: JSON.stringify({ budget, change, result }),
      },
      tx,
    );
    const refreshed = result
      ? await tx
          .select()
          .from(estimateLineItemsTable)
          .where(eq(estimateLineItemsTable.pursuitId, id))
          .orderBy(asc(estimateLineItemsTable.csiCode))
      : rows;
    return {
      state: ReviseAllocationResponse.parse(
        await allocationState(p, refreshed, tx),
      ),
    };
  });
  if ("error" in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result.state);
});
export default router;
