import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import {
  auditLogTable,
  db,
  estimateLineItemsTable,
  pursuitsTable,
} from "@workspace/db";
import {
  GetAllocationsResponse,
  type AllocationInput,
  type AllocationState,
} from "@workspace/api-zod";
import { allocateAllowances, classifyCode } from "@workspace/masterformat";
import { computeLineExtendedCost, type ComputedEstimate } from "./calcEngine";
import type { AuditTransaction } from "./auditLog";

type Pursuit = typeof pursuitsTable.$inferSelect;
type Line = typeof estimateLineItemsTable.$inferSelect;
export const allocationEntity = "masterformat_allocation";
// The append-only log is the revision store. Never overwrite approvals with working drafts.
export async function allocationState(
  p: Pursuit,
  rows: Line[],
  client: AuditTransaction | typeof db = db,
): Promise<AllocationState> {
  const events = await client
    .select()
    .from(auditLogTable)
    .where(
      and(
        eq(auditLogTable.pursuitId, p.id),
        eq(auditLogTable.entityType, allocationEntity),
      ),
    )
    .orderBy(desc(auditLogTable.id));
  const history = events.map((e) => ({
    ...JSON.parse(e.detail),
    at: e.createdAt.toISOString(),
    revision: e.id,
  }));
  const sources = ["class_4", "class_5"].includes(p.estimateClass)
    ? rows.flatMap((row) => {
        const budget = computeLineExtendedCost(
          row.quantity,
          row.unitCost,
          row.escalationPct,
        );
        const children = allocateAllowances(
          [{ ...row, extendedCost: budget }],
          (code) => classifyCode(code, "2018").status === "exact",
        );
        if (!children[0]?.allocation) return [];
        const sections = children.map((c) => ({
          code: c.csiCode,
          scope: c.description,
          points: c.allocation!.sharePct * 100,
        }));
        const sourceKey = createHash("sha256")
          .update(
            JSON.stringify([
              p.id,
              p.estimateClass,
              row.id,
              row.description,
              row.sourceRef,
              row.quantity,
              row.unit,
              row.unitCost,
              row.escalationPct,
              row.confidenceGrade,
              sections,
            ]),
          )
          .digest("hex");
        return [
          {
            parentId: row.id,
            sourceKey,
            budget,
            code: row.csiCode,
            title: row.csiDivision,
            sections,
          },
        ];
      })
    : [];
  return GetAllocationsResponse.parse({
    history,
    sources,
    approvers: [
      ...new Set(
        [p.estimatorOfRecord, p.principalApprover]
          .map((n) => n.trim())
          .filter(Boolean),
      ),
    ],
  });
}
export function revisionError(state: AllocationState, c: AllocationInput) {
  const source = state.sources.find(
    (s) => s.parentId === c.parentId && s.sourceKey === c.sourceKey,
  );
  const last = state.history.find((e) => e.change.parentId === c.parentId);
  if (!source || (last?.revision ?? 0) !== c.revision)
    return {
      status: 409,
      error: "Source or revision changed. Reload before editing.",
    };
  const bad = (error: string) => ({ status: 400, error });
  if (!c.actor.trim() || !c.reason.trim())
    return bad("Name and reason are required.");
  if (
    c.parts.length !== source.sections.length ||
    c.parts.some((part, i) => part.code !== source.sections[i]?.code) ||
    c.parts.reduce((sum, p) => sum + p.points, 0) !== 10000
  )
    return bad("Keep all source sections in order and allocate exactly 100%.");
  if (c.parts.some((p) => p.grade !== "C" && !p.evidence.trim()))
    return bad("Grades A and B require a supporting reference.");
  if (c.action === "approve") {
    if (!state.approvers.includes(c.actor))
      return bad("Only a named pursuit approver may sign off.");
    if (
      !last ||
      last.change.action !== "draft" ||
      last.change.sourceKey !== source.sourceKey ||
      JSON.stringify(last.change.parts) !== JSON.stringify(c.parts)
    )
      return bad("Save these exact shares as a draft before approving.");
  }
  return null;
}
export function withApprovals(
  estimate: ComputedEstimate,
  state: AllocationState,
): ComputedEstimate {
  return {
    ...estimate,
    items: estimate.items.map((item) => {
      const source = state.sources.find(
        (s) => s.parentId === item.id && s.budget === item.extendedCost,
      );
      if (!source) return item;
      const event = state.history.find(
        (e) => e.change.parentId === item.id && e.change.action === "approve",
      );
      if (!event || event.change.sourceKey !== source.sourceKey) return item;
      return {
        ...item,
        sectionApproval: {
          revision: event.revision,
          actor: event.change.actor,
          parts: event.change.parts,
        },
      };
    }),
  };
}
