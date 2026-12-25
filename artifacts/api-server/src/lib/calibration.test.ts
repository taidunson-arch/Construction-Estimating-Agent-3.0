import test from "node:test";
import assert from "node:assert/strict";
import { calibration, comparison } from "@workspace/masterformat/calibration";
import {
  type RateItem,
  RecordCalibrationBody,
  ImportCostHistoryBody,
} from "@workspace/api-zod";
import { db, pool } from "@workspace/db";
import { events, record } from "../routes/calibration";
import { listRates, importHistory, saveRate } from "./costLibrary";
const row: RateItem = {
  name: "Calibration QA scope",
  project: "test",
  market: "Test market",
  section: "09 29 00",
  kind: "estimate",
  unit: "SF",
  amount: 10,
  quantity: 100,
  laborHours: 24,
  document: "plan",
  effective: "2025-01-01",
  source: "test only",
  vendor: "",
  origin: "",
  expires: "",
  notes: "",
};
const actual: RateItem = {
  ...row,
  amount: 12,
  quantity: 120,
  laborHours: 36,
  document: "invoice",
  kind: "actual",
};
test("Variance bridge separates quantities, basis, owner changes, rate and hours", () => {
  const c = comparison(row, actual, [10], 60);
  assert.deepEqual(c.total, {
    estimate: 1000,
    actual: 1440,
    delta: 440,
    quantity: 200,
    normalization: 120,
    rate: 60,
  });
  assert.equal(c.productivity, 1.25);
  assert.equal(comparison({ ...row, quantity: undefined }, actual).total, null);
});
test("Exclude unmatched, ambiguous, archived and superseded rows", () => {
  const rows = [row, actual, actual].map((item, i) => ({
    item,
    key: String(i),
    revision: i + 1,
    archived: false,
  }));
  assert.equal(calibration(rows, []).pairs.length, 0);
  assert.equal(
    calibration([...rows, { ...rows[2], revision: 4, archived: true }], [])
      .pairs.length,
    1,
  );
  assert.equal(
    calibration([rows[0], { ...rows[1], item: { ...actual, unit: "LF" } }], [])
      .unmatched.length,
    2,
  );
});
test(
  "Company history review, approval, stale evidence, rollback and version conflicts",
  { skip: !process.argv.includes("--integration") },
  async () => {
    const rollback = new Error("end test");
    try {
      await db.transaction(async (tx) => {
        const items = [1, 2, 3, 4].flatMap((n) =>
          [row, actual].map((i) => ({ ...i, project: "QA synthetic " + n })),
        );
        const actor = "QA test";
        const reason = "Test only; rolled back";
        const input = ImportCostHistoryBody.parse({ items, actor });
        assert.equal((await importHistory(tx, actor, input.items)).saved, 8);
        const state = async () =>
          calibration(await listRates(tx), await events(tx));
        const pairs = (await state()).pairs.filter(
          (p) => p.e.item.name === row.name,
        );
        assert.equal(pairs.length, 4);
        for (const [i, p] of pairs.entries()) {
          await record(
            tx,
            RecordCalibrationBody.parse({
              action: "review",
              target: p.id,
              evidence: p.id,
              actor,
              reason,
              previous: 0,
              cause: i === 3 ? "Owner change" : "Unit pricing",
              factors: Array(8).fill(0),
              excluded: 0,
            }),
          );
        }
        const recommendation = async () =>
          (await state()).recommendations.find(
            (r) => r.items[0].e.item.name === row.name,
          )!;
        const r = await recommendation();
        assert.equal(r.n, 3);
        assert.equal(r.factor, 1.2);
        assert.ok(r.eligible && r.after < r.before);
        const decision = RecordCalibrationBody.parse({
          action: "approve",
          actor,
          reason,
          target: r.id,
          evidence: r.evidence,
          previous: 0,
        });
        await assert.rejects(
          record(tx, { ...decision, evidence: "bad" }),
          /Evidence/,
        );
        const saved = await record(tx, decision);
        assert.equal((await recommendation()).current?.factor, 1.2);
        await assert.rejects(record(tx, decision), /changed/);
        const undone = await record(tx, {
          ...decision,
          previous: saved.revision,
          action: "rollback",
        });
        assert.equal(undone.factor, 1);
        assert.equal(
          (await recommendation()).current?.decision.action,
          "rollback",
        );
        await record(tx, { ...decision, previous: undone.revision });
        const e = r.items[0].e;
        await saveRate(tx, {
          key: e.key,
          revision: e.revision,
          actor,
          item: { ...e.item, amount: 11 },
          archived: false,
        });
        assert.equal((await recommendation()).current, undefined);
        assert.equal((await recommendation()).eligible, false);
        throw rollback;
      });
    } catch (e) {
      if (e !== rollback) throw e;
    } finally {
      await pool.end();
    }
  },
);
