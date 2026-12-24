import test from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { db, pursuitsTable, estimateLineItemsTable } from "@workspace/db";
import { ReviseAllocationBody } from "@workspace/api-zod";
import * as XLSX from "xlsx";
import {
  allocationState,
  allocationEntity,
  revisionError,
  withApprovals,
} from "./sectionRevisions";
import { appendAuditEntry } from "./auditLog";
import { computeFullEstimate } from "./calcEngine";
import {
  buildBasisOfEstimateMarkdown,
  buildEstimateWorkbookBuffer,
} from "./workbookBuilder";

// Opt-in integration check against a seeded development pursuit. Never commit test approvals.
test(
  "Draft, approval, audit replay and both exports",
  { skip: !process.argv.includes("--integration") },
  async () => {
    const rollback = new Error("rollback test");
    await assert.rejects(
      db.transaction(async (tx) => {
        const [p] = await tx
          .select()
          .from(pursuitsTable)
          .where(eq(pursuitsTable.id, 1))
          .for("update");
        assert.ok(p);
        const rows = await tx
          .select()
          .from(estimateLineItemsTable)
          .where(eq(estimateLineItemsTable.pursuitId, p.id));
        const load = () => allocationState(p, rows, tx);
        let state = await load();
        const source = state.sources.find((s) => s.code === "22 00 00")!;
        assert.ok(source);
        const estimate = computeFullEstimate(
          p.id,
          p.estimateVersion,
          p.estimateClass,
          p.gsf,
          p.unitCount,
          rows.map((r) => ({ ...r, confidenceGrade: "C" as const })),
          p,
        );
        const params = () => ({
          pursuit: p,
          estimate: withApprovals(estimate, state),
          auditFindings: [],
          gates: [],
          coding: {
            standard: "masterformat" as const,
            edition: "2018" as const,
          },
        });
        const parts = source.sections.map((s, i) => ({
          code: s.code,
          points: s.points + (i === 0 ? 123 : i === 1 ? -123 : 0),
          grade: i === 0 ? "A" : "C",
          evidence: i === 0 ? "Test pricing reference" : "",
        }));
        const draft = ReviseAllocationBody.parse({
          parts,
          actor: "Test preparer",
          reason: "Test only",
          parentId: source.parentId,
          sourceKey: source.sourceKey,
          action: "draft",
          revision:
            state.history.find((e) => e.change.parentId === source.parentId)
              ?.revision ?? 0,
        });
        const record = async (change: typeof draft) => {
          assert.equal(revisionError(state, change), null);
          await appendAuditEntry(
            {
              pursuitId: p.id,
              actor: change.actor,
              entityType: allocationEntity,
              action: `allocation_${change.action}`,
              detail: JSON.stringify({ budget: source.budget, change }),
            },
            tx,
          );
          state = await load();
        };
        const before = buildBasisOfEstimateMarkdown(params());
        assert.equal(
          revisionError(state, { ...draft, parts: draft.parts.slice(1) })
            ?.status,
          400,
        );
        assert.equal(
          revisionError(state, {
            ...draft,
            parts: draft.parts.map((r) => ({ ...r, evidence: "" })),
          })?.status,
          400,
        );
        await record(draft);
        assert.equal(revisionError(state, draft)?.status, 409);
        assert.equal(buildBasisOfEstimateMarkdown(params()), before);
        const approval = {
          ...draft,
          revision: state.history[0]!.revision,
          action: "approve" as const,
          actor: state.approvers[0]!,
        };
        assert.equal(
          revisionError(state, { ...approval, actor: "Not assigned" })?.status,
          400,
        );
        assert.equal(
          revisionError(state, {
            ...approval,
            parts: approval.parts.map((r) => ({ ...r, evidence: "changed" })),
          })?.status,
          400,
        );
        await record(approval);
        const approved = buildBasisOfEstimateMarkdown(params());
        assert.match(
          approved,
          /31\.23%.*Grade|31\.23%.*Approved #.*Test pricing reference/,
        );
        const wb = XLSX.read(buildEstimateWorkbookBuffer(params()), {
          type: "buffer",
        });
        const sheet = XLSX.utils
          .sheet_to_json<unknown[]>(wb.Sheets["MEP Allocations"]!, {
            header: 1,
          })
          .slice(3)
          .filter((r) => r[0] === source.parentId);
        const entry = sheet.find((r) => r[3] === "22 11 16")!;
        assert.equal(entry[5], 31.23);
        assert.equal(entry[7], "A");
        assert.equal(entry[9], "Test pricing reference");
        assert.equal(
          sheet.reduce((n, r) => n + Math.round(Number(r[6]) * 100), 0),
          Math.round(source.budget * 100),
        );
        await record({
          ...draft,
          revision: state.history[0]!.revision,
          parts: draft.parts.map((part) => ({
            ...part,
            grade: "C",
            evidence: "",
          })),
        });
        assert.equal(buildBasisOfEstimateMarkdown(params()), approved);
        state = await allocationState(
          p,
          rows.map((r) => ({ ...r, unitCost: r.unitCost + 1 })),
          tx,
        );
        assert.ok(
          !buildBasisOfEstimateMarkdown(params()).includes(
            "Test pricing reference",
          ),
        );
        throw rollback;
      }),
      (e) => e === rollback,
    );
  },
);
