import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import {
  db,
  pool,
  estimateLineItemsTable as lines,
  pursuitsTable,
  reviewGatesTable,
} from "@workspace/db";
import { type CostRate, GetHistoricalAdviceResponse } from "@workspace/api-zod";
import {
  compareHistory,
  type TargetLine,
  type TargetPursuit,
} from "./historicalAdvice";
import { signOff } from "../routes/historicalAdvice";
import { listRates, importHistory } from "./costLibrary";
import { computeFullEstimate } from "./calcEngine";
import {
  buildBasisOfEstimateMarkdown,
  buildEstimateWorkbookBuffer,
} from "./workbookBuilder";
const p = {
  id: 9,
  name: "Current job",
  code: "ABC",
  jurisdiction: "City of Portland",
  locationState: "OR",
  gsf: 58000,
  projectType: "adaptive_reuse",
  estimatorOfRecord: "Estimator",
  principalApprover: "Principal",
  bidDate: "2026-01-01",
  status: "active",
  stage: 4,
} as TargetPursuit;
function rate(
  revision: number,
  patch: Partial<CostRate["item"]> = {},
): CostRate {
  return {
    revision,
    key: "r" + revision,
    archived: false,
    recorded: "",
    actor: "Fixture",
    item: {
      project: `Fixture ${revision}`,
      name: "Fencing",
      market: "Portland, OR",
      section: "32 31 13",
      projectType: "Adaptive reuse",
      gsf: 58000,
      unit: "LF",
      amount: 100,
      effective: "2025-01-01",
      vendor: "",
      document: "sample",
      source: "Fixture workbook",
      kind: "actual",
      notes: "",
      expires: "",
      origin: "",
      ...patch,
    },
  };
}
test("Ranking, distinct projects, regional adjustments and scope coverage", () => {
  const records = [
    rate(1),
    rate(2, { amount: 150 }),
    rate(3, { market: "Seattle, WA" }),
    rate(4, { project: p.code }),
    rate(5, { kind: "escalation", amount: 10 }),
    rate(6, { project: "Fixture 2", amount: 150 }),
    rate(7, { effective: "2030-01-01" }),
    rate(8),
    { ...rate(9), key: "r8", archived: true },
  ];
  const compare = (rows: TargetLine[] = []) =>
    GetHistoricalAdviceResponse.parse(
      compareHistory(p, rows, records, "2026-01-01"),
    );
  const g = compare().prices[0];
  assert.equal(g.gap, true);
  assert.deepEqual([g.low, g.base, g.high], [110, 137.5, 165]);
  assert.equal(g.sources.length, 2);
  const line = {
    id: 123,
    csiCode: "32 31 13",
    quantity: 2,
    unit: "lf",
    description: "Fence",
    unitCost: 170,
    escalationPct: 5,
    sourceRef: "Quote",
    confidenceGrade: "A",
  } as TargetLine;
  const m = compare([line]).prices[0];
  assert.equal(m.gap, false);
  assert.equal(m.matches[0].protectedLine, true);
  assert.equal(m.matches[0].outside, true);
  assert.equal(m.matches[0].rate, 178.5);
  assert.equal(
    compare([{ ...line, unit: "EA" }]).prices[0].coverage,
    "different_unit",
  );
  assert.equal(
    compare([{ ...line, csiCode: "32 00 00" }]).prices[0].coverage,
    "allowance",
  );
  records.push(
    rate(10, { kind: "location", origin: "Seattle, WA", amount: 20 }),
    rate(11, { gsf: 10000, projectType: "mixed_use" }),
  );
  const next = compare().prices[0];
  assert.equal(next.sources.find((s) => s.revision === 3)?.adjusted, 132);
  assert.equal(next.sources.at(-1)?.revision, 11);
});
test(
  "Approved add, reprice, A10, gates and both exports in rollback transaction",
  { skip: !process.argv.includes("--integration") },
  async () => {
    const rollback = new Error("fixture rollback");
    try {
      await db.transaction(async (tx) => {
        const [job] = await tx
          .select()
          .from(pursuitsTable)
          .where(eq(pursuitsTable.code, "PRS-2026-014"));
        const get = () =>
          tx.select().from(lines).where(eq(lines.pursuitId, job.id));
        await importHistory(tx, "Test", [
          rate(1).item,
          rate(2, { amount: 150 }).item,
        ]);
        const rates = await listRates(tx);
        const advice = compareHistory(job, await get(), rates);
        const g = advice.prices.find((g) => g.scope === "Fencing")!;
        const change = {
          token: g.token,
          quantity: 30,
          scenario: "base" as const,
          approver: job.estimatorOfRecord,
          confirmed: true,
          reason: "Fixture validation",
          itemId: 0,
        };
        for (const patch of [
          { approver: "Not assigned" },
          { confirmed: false },
          { reason: " " },
        ])
          assert.equal(
            (await signOff(tx, job.id, { ...change, ...patch })).status,
            400,
          );
        const added = await signOff(tx, job.id, change);
        assert.equal(added.receipt?.variance, 0);
        assert.equal(added.receipt?.rate, 125);
        assert.equal((await signOff(tx, job.id, change)).status, 409);
        const [updated] = await tx
          .select()
          .from(pursuitsTable)
          .where(eq(pursuitsTable.id, job.id));
        const reprice = compareHistory(updated, await get(), rates).prices.find(
          (g) => g.scope === "Fencing",
        )!;
        const result = await signOff(tx, job.id, {
          ...change,
          token: reprice.token,
          itemId: added.receipt!.lineId,
          scenario: "high",
        });
        assert.equal(result.receipt?.rate, 150);
        assert.equal(result.receipt?.version, job.estimateVersion + 2);
        assert.equal(result.receipt?.variance, 0);
        const gates = await tx
          .select()
          .from(reviewGatesTable)
          .where(eq(reviewGatesTable.pursuitId, job.id));
        assert.equal(
          gates.filter(
            (g) =>
              [2, 3].includes(g.gateNumber) &&
              g.status !== "approved" &&
              g.estimateVersion === result.receipt?.version,
          ).length,
          2,
        );
        const estimate = computeFullEstimate(
          job.id,
          result.receipt!.version,
          job.estimateClass,
          job.gsf,
          job.unitCount,
          (await get()).map((r) => ({
            ...r,
            confidenceGrade: r.confidenceGrade as "A" | "B" | "C",
          })),
          job,
        );
        const params = { estimate, pursuit: job, gates, auditFindings: [] };
        assert.match(
          buildBasisOfEstimateMarkdown(params),
          /Historical pricing · high actual/,
        );
        assert.ok(buildEstimateWorkbookBuffer(params).length > 1000);
        throw rollback;
      });
    } catch (e) {
      if (e !== rollback) throw e;
    } finally {
      await pool.end();
    }
  },
);
