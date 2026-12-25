import assert from "node:assert/strict";
import test from "node:test";
import { db, pool } from "@workspace/db";
import { ImportCostHistoryBody } from "@workspace/api-zod";
import { listRates, importHistory } from "./costLibrary";
test(
  "Batch save validates before writing and safely deduplicates replays",
  { skip: !process.argv.includes("--integration") },
  async () => {
    const rollback = new Error("test rollback");
    try {
      await db.transaction(async (tx) => {
        const input = {
          project: "Example history test",
          kind: "estimate",
          section: "221116",
          market: "Portland, OR",
          unit: "lf",
          amount: 100,
          effective: "2025-01-01",
          name: "Domestic water piping",
          source: "book",
          vendor: "",
          origin: "",
          expires: "",
          notes: "",
          document: "contract",
          gsf: 10000,
        };
        const { actor, items } = ImportCostHistoryBody.parse({
          actor: "Isolated test",
          items: [input, input, { ...input, kind: "actual", amount: 96 }],
        });
        const before = await listRates(tx);
        await assert.rejects(
          importHistory(tx, actor, [
            items[0],
            { ...items[0], section: "22 00 00" },
          ]),
          /section/,
        );
        assert.equal((await listRates(tx)).length, before.length);
        assert.deepEqual(await importHistory(tx, actor, items), {
          saved: 2,
          duplicates: 1,
        });
        assert.deepEqual(await importHistory(tx, actor, items), {
          saved: 0,
          duplicates: 3,
        });
        const after = await listRates(tx);
        assert.equal(after.length, before.length + 2);
        assert.equal(after[0].item.section, "22 11 16");
        assert.equal(after[0].item.kind, "actual");
        assert.equal(after[0].item.document, "contract");
        throw rollback;
      });
    } catch (e) {
      if (e !== rollback) throw e;
    } finally {
      await pool.end();
    }
  },
);
