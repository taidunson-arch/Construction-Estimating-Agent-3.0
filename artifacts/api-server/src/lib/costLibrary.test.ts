import assert from "node:assert/strict";
import test from "node:test";
import { db, pool } from "@workspace/db";
import { SaveCostRateBody } from "@workspace/api-zod";
import { listRates, saveRate, rateError, referenceRates } from "./costLibrary";
const input = () =>
  SaveCostRateBody.parse({
    key: "",
    actor: "Test",
    revision: 0,
    archived: false,
    item: {
      ...referenceRates[0].item,
      kind: "material",
      section: "22 11 16",
      amount: 7.5,
      unit: "LF",
      source: "Test only",
      name: "Copper pipe",
    },
  });
test("30 dated wage records with reference-only determinations and valid scope checks", () => {
  assert.equal(referenceRates.length, 30);
  assert.equal(
    referenceRates.filter((r) => r.item.kind === "reference").length,
    6,
  );
  assert.equal(
    referenceRates.find((r) => r.key === "boli-plumber")?.item.amount,
    109.56,
  );
  for (const invalid of [
    { section: "22 00 00" },
    { amount: 0 },
    { expires: "2026-02-30" },
    { kind: "quote", vendor: "test", expires: "" },
    { kind: "reference" },
    { kind: "location", origin: "Portland, OR" },
  ])
    assert.ok(
      rateError(
        SaveCostRateBody.parse({
          ...input(),
          item: { ...input().item, ...invalid },
        }),
      ),
    );
});
test(
  "Create, edit, reject stale edit, archive, restore and replay history",
  { skip: !process.argv.includes("--integration") },
  async () => {
    const rollback = new Error("rollback");
    try {
      await db.transaction(async (tx) => {
        const added = await saveRate(tx, input());
        assert.ok(added.rate);
        const edited = await saveRate(tx, {
          ...added.rate,
          item: { ...added.rate.item, amount: 12 },
        });
        assert.ok(edited.rate);
        assert.equal((await saveRate(tx, added.rate)).status, 409);
        const archived = await saveRate(tx, { ...edited.rate, archived: true });
        assert.ok(archived.rate?.archived);
        const restored = await saveRate(tx, {
          ...archived.rate,
          archived: false,
        });
        assert.equal(restored.rate?.archived, false);
        // The library lists current revisions; a key returns that record's history.
        const current = (await listRates(tx)).filter((r) => r.key === added.rate?.key);
        assert.equal(current.length, 1);
        const rows = await listRates(tx, { key: added.rate.key });
        assert.deepEqual(
          rows.map((r) => r.item.amount),
          [12, 12, 12, 7.5],
        );
        throw rollback;
      });
    } catch (e) {
      if (e !== rollback) throw e;
    } finally {
      await pool.end();
    }
  },
);
