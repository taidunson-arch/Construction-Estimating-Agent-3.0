import { test } from "node:test";
import assert from "node:assert/strict";
import { db, pool, backtestRecordsTable } from "@workspace/db";
import { type GoldenInput, RunBacktestSuiteBody } from "@workspace/api-zod";
import { regenerate, summary, runGolden, goldenState } from "./goldenReplay";
const sample: GoldenInput = {
  id: 1,
  projectName: "Synthetic test",
  source: "Test only",
  gsf: 60000,
  unitCount: 65,
  floorCount: 5,
  laborMode: "both",
  escalationMonths: 6,
  marginPct: 10,
  overheadPct: 2,
  bondTiered: true,
  bondRatePct: 1,
  insuranceRatePct: 1.2,
  taxRatePct: 0.57,
  designContingencyPct: 5,
  constructionContingencyPct: 5,
  escalationContingencyPct: 3,
  fundingSources: "private",
};
const r = {
  ...sample,
  referenceValue: 20000000,
  agentEstimate: 20000000,
  passed: true,
  projectType: "adaptive_reuse",
  locationState: "WA",
  estimateClass: "class_4",
  indicativeLowPct: -15,
  indicativeHighPct: 25,
  datasetVersion: "v1.0",
  datasetSplit: "hillclimb",
  missedCriticalScope: 0,
  criticalErrorTriggered: false,
  notes: null,
  lastRunAt: new Date(),
  variancePct: 0,
} satisfies typeof backtestRecordsTable.$inferSelect;
test("Historical dollars never affect new pricing; A10 and actual inputs drive results", () => {
  const first = regenerate(r, sample);
  assert.ok(first.lineCount >= 10);
  assert.equal(first.auditDelta, 0);
  assert.equal(first.critical, false);
  assert.equal(
    regenerate({ ...r, agentEstimate: 1, referenceValue: 1 }, sample).amount,
    first.amount,
  );
  assert.equal(regenerate({ ...r, referenceValue: 1 }, sample).passed, false);
  assert.equal(
    regenerate({ ...r, referenceValue: first.amount }, sample).passed,
    true,
  );
  assert.ok(
    regenerate(r, { ...sample, escalationMonths: 0 }).amount < first.amount,
  );
  assert.ok(regenerate(r, { ...sample, gsf: 120000 }).amount > first.amount);
  assert.equal(summary([r]).replayRate, null);
  assert.equal(summary([]).meetsPassCriterion, false);
  assert.throws(() => regenerate(r, { ...sample, source: " " }));
  assert.equal(
    RunBacktestSuiteBody.safeParse({
      inputs: [{ ...sample, floorCount: 0 }],
      reviewer: "QA",
    }).success,
    false,
  );
});
test(
  "Isolated partial and complete replays preserve frozen rows and never pass without held-out coverage",
  { skip: !process.argv.includes("--integration") },
  async () => {
    const rollback = new Error("rollback");
    try {
      await db.transaction(async (tx) => {
        const { rows, summary: before } = await goldenState(tx);
        const inputs = rows
          .filter((r) => !before.currentInputs.some((i) => i.id === r.id))
          .map((r) => ({ ...sample, id: r.id, projectName: r.projectName }));
        if (!inputs.length) return;
        const partial = await runGolden(tx, {
          inputs: inputs.slice(0, 1),
          reviewer: "QA",
        });
        if (inputs.length > 1) {
          assert.equal(partial.meetsPassCriterion, false);
          assert.equal(partial.replayRate, null);
        }
        await assert.rejects(
          runGolden(tx, { inputs: [inputs[0]], reviewer: "QA" }),
          /locked/,
        );
        const full = await runGolden(tx, {
          inputs: inputs.slice(1),
          reviewer: "QA",
        });
        assert.equal(full.replays.length, rows.length);
        assert.ok(full.replays.every((r) => r.auditDelta === 0));
        assert.equal(
          full.replayRate,
          (100 * full.replays.filter((r) => r.passed).length) / rows.length,
        );
        assert.equal(
          full.meetsPassCriterion,
          (full.replayRate ?? 0) >= 80 &&
            full.heldRate >= 80 &&
            full.controls.every((c) => c.passed) &&
            full.replays.every((r) => !r.critical),
        );
        const again = await runGolden(tx, { inputs: [], reviewer: "" });
        assert.deepEqual(again.replays, full.replays);
        assert.deepEqual((await goldenState(tx)).rows, rows);
        throw rollback;
      });
    } catch (e) {
      if (e !== rollback) throw e;
    } finally {
      await pool.end();
    }
  },
);
