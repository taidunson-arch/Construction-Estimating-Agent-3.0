import test from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import {
  db,
  pool,
  pursuitsTable,
  estimateLineItemsTable as items,
  reviewGatesTable,
} from "@workspace/db";
import { ReviseAllocationBody, type SectionPricing } from "@workspace/api-zod";
import { priceSection } from "@workspace/masterformat/pricing";
import {
  allocationState,
  allocationEntity,
  revisionError,
} from "./sectionRevisions";
import { applyPricing } from "./quantityPricing";
import { appendAuditEntry } from "./auditLog";
import { computeFullEstimate } from "./calcEngine";
import {
  buildBasisOfEstimateMarkdown,
  buildEstimateWorkbookBuffer,
} from "./workbookBuilder";
import * as XLSX from "xlsx";
const build: SectionPricing = {
  method: "build",
  quantity: "1200",
  unit: "LF",
  material: "80",
  labor: "88",
  hours: "0.5",
  equipmentRate: "40",
  equipmentHours: "0.25",
  escalation: "3",
  quote: "",
  vendor: "",
  expiry: "",
};
const quote: SectionPricing = {
  ...build,
  method: "quote",
  vendor: "Test vendor",
  quote: "200",
  expiry: "2030-12-01",
  escalation: "0",
};
test("Pricing applies line escalation once and never stacks a quote on labor", () => {
  assert.equal(priceSection(build).amount, 165624);
  assert.equal(priceSection(quote).amount, 240000);
  for (const invalid of [
    { ...build, hours: "-1" },
    { ...build, quantity: "0" },
    { ...quote, expiry: "2026-02-30" },
    { ...build, equipmentRate: "0" },
    { ...quote, vendor: "" },
  ])
    assert.ok(priceSection(invalid).error);
});
test(
  "Measured pricing replaces only selected shares, preserves cents and reopens review",
  { skip: !process.argv.includes("--integration") },
  async () => {
    const rollback = new Error("test rollback");
    try {
      await db.transaction(async (tx) => {
        const [p] = await tx
          .select()
          .from(pursuitsTable)
          .where(eq(pursuitsTable.id, 1))
          .for("update");
        assert.ok(p);
        const read = () =>
          tx.select().from(items).where(eq(items.pursuitId, p.id));
        const rows = await read();
        const calc = (rs: typeof rows) =>
          computeFullEstimate(
            p.id,
            p.estimateVersion,
            p.estimateClass,
            p.gsf,
            p.unitCount,
            rs.map((r) => ({
              ...r,
              confidenceGrade: r.confidenceGrade as "A" | "B" | "C",
            })),
            p,
          );
        const state = await allocationState(p, rows, tx);
        const source = state.sources.find((s) => s.code === "22 00 00")!;
        const parts = source.sections.map((s, i) => ({
          code: s.code,
          points: s.points,
          evidence: i < 2 ? "Test reference" : "",
          grade: i === 0 ? "B" : i === 1 ? "A" : "C",
          pricing: [
            { ...build, rateSources: ["material: Sample revision #123"] },
            quote,
          ][i],
        }));
        const draft = ReviseAllocationBody.parse({
          actor: "Test",
          reason: "isolated test",
          parts,
          action: "draft",
          parentId: source.parentId,
          sourceKey: source.sourceKey,
          revision:
            state.history.find((e) => e.change.parentId === source.parentId)
              ?.revision ?? 0,
        });
        assert.equal(revisionError(state, draft), null);
        const record = async (change: typeof draft, result?: unknown) =>
          appendAuditEntry(
            {
              pursuitId: p.id,
              actor: change.actor,
              action: change.action,
              entityType: allocationEntity,
              detail: JSON.stringify({ budget: source.budget, change, result }),
            },
            tx,
          );
        const draftEvent = await record(draft);
        const review = await allocationState(p, rows, tx);
        const approval = ReviseAllocationBody.parse({
          ...draft,
          action: "approve",
          actor: state.approvers[0],
          applyPricing: true,
          revision: draftEvent.id,
        });
        assert.equal(
          revisionError(review, { ...approval, applyPricing: false })?.status,
          400,
        );
        assert.equal(revisionError(review, approval), null);
        const result = await applyPricing(tx, p, rows, source, approval);
        await record(approval, result);
        const next = await read();
        const after = await allocationState(p, next, tx);
        assert.equal(after.sources.filter((s) => s.applied).length, 4);
        assert.equal(
          after.sources.find((s) => s.parentId === source.parentId)?.applied
            ?.pricing?.hours,
          "0.5",
        );
        assert.equal(revisionError(after, approval)?.status, 409);
        assert.equal(next.length, rows.length + 3);
        assert.ok(!next.some((r) => r.csiCode === source.code));
        const before = calc(rows),
          estimate = calc(next);
        assert.equal(
          Math.round(result.directCost * 100),
          Math.round(before.directCostSubtotal * 100) -
            Math.round(Math.round(source.budget * 100) * 0.55) +
            40562400,
        );
        assert.equal(result.variance, 0);
        assert.equal(result.version, p.estimateVersion + 1);
        const gates = await tx
          .select()
          .from(reviewGatesTable)
          .where(eq(reviewGatesTable.pursuitId, p.id));
        assert.ok(
          gates
            .filter((g) => g.gateNumber >= 2)
            .every((g) => !g.approvedBy && g.status !== "approved"),
        );
        const args = {
          pursuit: p,
          estimate,
          auditFindings: [],
          gates: [],
          coding: {
            standard: "masterformat" as const,
            edition: "2018" as const,
          },
        };
        const boe = buildBasisOfEstimateMarkdown(args);
        assert.match(boe, /Test vendor/);
        assert.match(boe, /Sample revision #123/);
        assert.match(boe, /165,624.00/);
        const wb = XLSX.read(buildEstimateWorkbookBuffer(args), {
          type: "buffer",
        });
        assert.match(
          XLSX.utils.sheet_to_csv(wb.Sheets["Section Pricing"]!),
          /Sample revision #123/,
        );
        assert.equal(
          XLSX.utils.sheet_to_json(wb.Sheets["Section Pricing"]!).length,
          4,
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
