import assert from "node:assert/strict";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import {
  db,
  pool,
  pursuitsTable,
  estimateLineItemsTable as lines,
  reviewGatesTable,
} from "@workspace/db";
import { ApproveDrawingTakeoffBody } from "@workspace/api-zod";
import { approveDrawing } from "../routes/takeoff";
test(
  "Quantity transfer validates traces, reviewer and revisions before repricing and reopening gates",
  { skip: !process.argv.includes("--integration") },
  async () => {
    const rollback = new Error("rollback");
    try {
      await db.transaction(async (tx) => {
        const [p] = await tx
          .select()
          .from(pursuitsTable)
          .where(eq(pursuitsTable.code, "PRS-2026-014"));
        const c = ApproveDrawingTakeoffBody.parse({
          version: p.estimateVersion,
          actor: p.estimatorOfRecord,
          confirmed: true,
          reason: "Measured scope test",
          drawing: "test.pdf",
          sheet: "S101",
          page: 2,
          revision: "1",
          assembly: "Test slab",
          section: "03 30 00",
          method: "area",
          calibration: [
            { x: 0, y: 0 },
            { x: 50, y: 0 },
          ],
          feet: 10,
          traces: [
            {
              points: [
                { x: 0, y: 0 },
                { x: 50, y: 0 },
                { x: 50, y: 50 },
                { x: 0, y: 50 },
              ],
            },
          ],
          pricing: {
            method: "build",
            quantity: "100",
            unit: "SF",
            material: "4",
            hours: "0.5",
            labor: "40",
            equipmentRate: "0",
            equipmentHours: "0",
            quote: "",
            vendor: "",
            expiry: "",
            escalation: "0",
          },
          lineId: 0,
        });
        for (const patch of [
          { feet: 0 },
          { confirmed: false },
          { actor: "Other" },
          { pricing: { ...c.pricing, quantity: "101" } },
          { pricing: { ...c.pricing, unit: "LF" } },
        ])
          await assert.rejects(approveDrawing(tx, p.id, { ...c, ...patch }));
        const a = await approveDrawing(tx, p.id, c);
        assert.equal(a.rate, 24);
        assert.equal(a.variance, 0);
        assert.equal(a.version, p.estimateVersion + 1);
        await assert.rejects(approveDrawing(tx, p.id, c), /Refresh/);
        c.version = a.version;
        await assert.rejects(approveDrawing(tx, p.id, c), /already carried/);
        c.revision = "2";
        c.lineId = a.lineId;
        c.feet = 20;
        c.pricing.quantity = "400";
        const b = await approveDrawing(tx, p.id, c);
        assert.equal(b.lineId, a.lineId);
        assert.equal(b.variance, 0);
        assert.equal(b.directCost - a.directCost, 7200);
        const [item] = await tx
          .select()
          .from(lines)
          .where(eq(lines.id, a.lineId));
        assert.equal(item.quantity, 400);
        assert.match(item.sourceRef, /S101.*Rev 2.*test.pdf p.2/);
        const gates = await tx
          .select()
          .from(reviewGatesTable)
          .where(eq(reviewGatesTable.pursuitId, p.id));
        assert.equal(
          gates.filter(
            (g) =>
              g.gateNumber >= 2 &&
              g.estimateVersion === b.version &&
              g.status !== "approved",
          ).length,
          2,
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
