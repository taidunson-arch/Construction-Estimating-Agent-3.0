import { createHash } from "node:crypto";
import { asc, desc, eq, sql } from "drizzle-orm";
import {
  auditLogTable,
  backtestRecordsTable,
  db,
  pursuitsTable,
  estimateLineItemsTable,
} from "@workspace/db";
import {
  type GoldenBatch,
  type GoldenInput,
  type GoldenReplay,
  type GoldenControl,
} from "@workspace/api-zod";
import { appendAuditEntry, type AuditTransaction } from "./auditLog";
import {
  computeFullEstimate,
  generateParametricLineItems,
  solveCommercialPrice,
  round2,
} from "./calcEngine";
import { runIndependentAudit } from "./auditorEngine";

type RecordRow = typeof backtestRecordsTable.$inferSelect;
const entity = "golden_replay";
const fingerprint = (rows: RecordRow[]) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        rows.map((r) => [
          r.id,
          r.projectName,
          r.locationState,
          r.projectType,
          r.estimateClass,
          r.datasetSplit,
          r.datasetVersion,
          r.referenceValue,
          r.indicativeLowPct,
          r.indicativeHighPct,
        ]),
        ...[
          generateParametricLineItems,
          computeFullEstimate,
          solveCommercialPrice,
          runIndependentAudit,
        ].map((f) => f.toString()),
      ]),
    )
    .digest("hex");
interface Snapshot {
  signature: string;
  inputs: GoldenInput[];
  results: GoldenReplay[];
  controls: GoldenControl[];
}
export function regenerate(r: RecordRow, i: GoldenInput): GoldenReplay {
  if (
    i.id !== r.id ||
    i.projectName !== r.projectName ||
    !i.source.trim() ||
    !i.fundingSources.trim() ||
    !(r.referenceValue > 0) ||
    i.marginPct + i.bondRatePct + i.insuranceRatePct + i.taxRatePct >= 95
  )
    throw new RangeError(
      `Check project identity, source and terms for #${i.id}.`,
    );
  // Neither historical dollars nor outcomes are inputs to A3, A9 or A10.
  const { projectType, locationState, estimateClass, id } = r;
  const rawItems = generateParametricLineItems({
    ...i,
    projectType,
    locationState,
  }).map((item, n) => ({ ...item, id: n + 1, pursuitId: id }));
  const primaryEstimate = computeFullEstimate(
    id,
    1,
    estimateClass,
    i.gsf,
    i.unitCount,
    rawItems,
    { ...i, ownerContingencyPct: 0, gmpMode: false },
  );
  const audit = runIndependentAudit({
    pursuitId: id,
    projectType,
    estimateClass,
    gsf: i.gsf,
    bidDate: null,
    fundingSources: i.fundingSources.split(",").map((s) => s.trim()),
    rawItems,
    primaryEstimate,
  });
  const amount = primaryEstimate.selectedScenario.sellingPrice,
    ref = Math.round(r.referenceValue * 100),
    diff = Math.round(amount * 100) - ref;
  if (!Number.isFinite(amount) || amount <= 0)
    throw new RangeError(`Invalid price for #${id}.`);
  const critical = audit.releaseBlocked || audit.recalculationVariance !== 0;
  return {
    id,
    source: i.source,
    amount,
    variance: round2((100 * diff) / ref),
    auditDelta: audit.recalculationVariance,
    lineCount: rawItems.length,
    critical,
    passed:
      !critical &&
      diff * 100 >= ref * r.indicativeLowPct &&
      diff * 100 <= ref * r.indicativeHighPct,
  };
}
export function summary(rows: RecordRow[], snapshot?: Snapshot, time?: Date) {
  const current = snapshot?.signature === fingerprint(rows);
  const replays = current ? snapshot.results : [],
    controls = current ? snapshot.controls : [];
  const currentInputs = (snapshot?.inputs ?? []).filter((i) =>
    rows.some((r) => r.id === i.id && r.projectName === i.projectName),
  );
  const complete =
    rows.length > 0 && rows.every((r) => replays.some((g) => g.id === r.id));
  const rate = (a: { passed: boolean }[]) =>
    a.length ? round2((100 * a.filter((x) => x.passed).length) / a.length) : 0;
  const held = rows.filter((r) => r.datasetSplit === "held_out"),
    tuning = rows.filter((r) => r.datasetSplit === "hillclimb");
  const replayRate = complete ? rate(replays) : null;
  const heldRate = rate(replays.filter((g) => held.some((r) => r.id === g.id)));
  const meetsPassCriterion =
    complete &&
    held.length > 0 &&
    tuning.length > 0 &&
    heldRate >= 80 &&
    (replayRate ?? 0) >= 80 &&
    !replays.some((g) => g.critical) &&
    controls.every((c) => c.passed) &&
    !rows.some((r) => r.criticalErrorTriggered) &&
    rows.filter((r) => r.missedCriticalScope > 0).length <= 1;
  return {
    currentInputs,
    replays,
    controls,
    replayAt: current && time ? time.toISOString() : null,
    replayRate,
    meetsPassCriterion,
    heldRate,
    // Legacy fields describe only the frozen, original benchmark; never replace it on rerun.
    totalProjects: rows.length,
    passedCount: rows.filter((r) => r.passed).length,
    passRatePct: rate(rows),
    hillclimbPassRatePct: rate(tuning),
    heldOutPassRatePct: rate(held),
    datasetVersion: rows[0]?.datasetVersion ?? "v1.0",
    lastRunAt: rows[0]?.lastRunAt.toISOString() ?? "",
    records: rows.map((r) => ({ ...r, lastRunAt: r.lastRunAt.toISOString() })),
  };
}
export async function goldenState(client: typeof db | AuditTransaction = db) {
  const rows = await client
    .select()
    .from(backtestRecordsTable)
    .where(eq(backtestRecordsTable.datasetVersion, "v1.0"))
    .orderBy(asc(backtestRecordsTable.id));
  const [last] = await client
    .select()
    .from(auditLogTable)
    .where(eq(auditLogTable.entityType, entity))
    .orderBy(desc(auditLogTable.id))
    .limit(1);
  return {
    rows,
    summary: summary(
      rows,
      last ? JSON.parse(last.detail) : undefined,
      last?.createdAt,
    ),
  };
}
export async function runGolden(tx: AuditTransaction, batch: GoldenBatch) {
  await tx.execute(sql`select pg_advisory_xact_lock(593419)`);
  const { rows, summary: previous } = await goldenState(tx);
  if (batch.inputs.length && !batch.reviewer.trim())
    throw new RangeError("Name the reviewer for imported inputs.");
  const byId = new Map(previous.currentInputs.map((i) => [i.id, i]));
  for (const input of batch.inputs) {
    if (!rows.some((r) => r.id === input.id) || byId.has(input.id))
      throw new RangeError(
        `Unknown, duplicate or already locked project #${input.id}.`,
      );
    byId.set(input.id, input);
  }
  const results = rows.flatMap((r) => {
    const i = byId.get(r.id);
    return i ? [regenerate(r, i)] : [];
  });
  // Live jobs are independent arithmetic controls, not historical accuracy examples.
  const jobs = await tx
    .select()
    .from(pursuitsTable)
    .where(eq(pursuitsTable.status, "active"));
  const controls: GoldenControl[] = [];
  for (const p of jobs) {
    const lines = await tx
      .select()
      .from(estimateLineItemsTable)
      .where(eq(estimateLineItemsTable.pursuitId, p.id));
    if (!lines.length) continue;
    const rawItems = lines.map((l) => ({
      ...l,
      confidenceGrade: l.confidenceGrade as "A" | "B" | "C",
    }));
    const primaryEstimate = computeFullEstimate(
      p.id,
      p.estimateVersion,
      p.estimateClass,
      p.gsf,
      p.unitCount,
      rawItems,
      p,
    );
    const audit = runIndependentAudit({
      ...p,
      pursuitId: p.id,
      rawItems,
      primaryEstimate,
    });
    controls.push({
      code: p.code,
      amount: primaryEstimate.selectedScenario.sellingPrice,
      auditDelta: audit.recalculationVariance,
      passed: !audit.releaseBlocked && audit.recalculationVariance === 0,
    });
  }
  const snapshot: Snapshot = {
    signature: fingerprint(rows),
    inputs: [...byId.values()],
    results,
    controls,
  };
  const entry = await appendAuditEntry(
    {
      actor: batch.reviewer.trim() || "Validation runner",
      entityType: entity,
      action:
        results.length === rows.length && rows.length
          ? "GOLDEN_REPLAY_COMPLETED"
          : "GOLDEN_REPLAY_INCOMPLETE",
      detail: JSON.stringify(snapshot),
    },
    tx,
  );
  return summary(rows, snapshot, entry.createdAt);
}
