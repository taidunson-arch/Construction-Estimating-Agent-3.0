import test from "node:test";
import assert from "node:assert/strict";
import { db, pool, pursuitsTable } from "@workspace/db";
import { saveSheet, workspace } from "./bidLeveling";
import type { BidSheet } from "@workspace/api-zod";
test(
  "Bid packages are versioned, scoped and aggregated without prior proposal details",
  { skip: !process.argv.includes("--integration") },
  async () => {
    const rollback = new Error("fixture rollback");
    try {
      await db.transaction(async (tx) => {
        const jobs = await tx.select().from(pursuitsTable).limit(3);
        const input: BidSheet = {
          key: "",
          revision: 0,
          trade: "A6 fixture",
          actor: "Test",
          reason: "Verified",
          exception: "Limited coverage",
          selected: "CDA Drywall",
          scope: [{ name: "Cleanup", section: "", unit: "LS", qty: 1 }],
          bids: [
            {
              vendor: "CDA Drywall",
              source: "Private proposal",
              amount: 90234.56,
              qualified: true,
              confirmed: false,
              notes: "",
              cells: [{ status: "excluded", plug: 503, basis: "Review" }],
            },
          ],
        };
        await assert.rejects(saveSheet(tx, jobs[0].id, input), /assigned/);
        for (const p of jobs.slice(0, 2)) {
          const saved = await saveSheet(tx, p.id, {
            ...input,
            actor: p.estimatorOfRecord,
          });
          assert.ok(saved);
          assert.equal(
            (await workspace(p.id, tx)).sheets[0].selected,
            "CDA Drywall",
          );
          assert.ok(await saveSheet(tx, p.id, saved));
          assert.equal(await saveSheet(tx, p.id, saved), null);
        }
        const other = await workspace(jobs[2].id, tx);
        assert.ok(!other.sheets.some((s) => s.trade === input.trade));
        const stat = other.memory.find((m) => m.trade === input.trade)!;
        assert.equal(stat.count, 2);
        assert.equal(stat.wins, 2);
        assert.deepEqual(stat.exclusions, ["cleanup (2×)"]);
        assert.ok(!JSON.stringify(other).includes("Private proposal"));
        throw rollback;
      });
    } catch (e) {
      if (e !== rollback) throw e;
    } finally {
      await pool.end();
    }
  },
);
