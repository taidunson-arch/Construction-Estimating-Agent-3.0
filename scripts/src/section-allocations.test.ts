import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMasterFormatRollup,
  type RollupLineInput,
} from "@workspace/masterformat";

const file = new URL(
  "../../estimates/sitka-apartments-2026/pursuit-boli.json",
  import.meta.url,
);
const fixture: { additionalItems: RollupLineInput[] } = JSON.parse(
  readFileSync(file, "utf8"),
);
const parents = fixture.additionalItems
  .filter((i) => i.csiCode.endsWith("00 00"))
  .map((item, id) => ({ ...item, id, extendedCost: 1000.03 + id }));

test("Sitka specialties, communications, exterior and utilities reconcile across reporting divisions", () => {
  for (const cls of ["class_4", "class_5"]) {
    const report = buildMasterFormatRollup(parents, "2018", cls);
    assert.equal(report.counts.exact, 22);
    const lines = report.divisions.flatMap((d) =>
      d.sections.flatMap((s) => s.lines),
    );
    for (const parent of parents) {
      const group = lines.filter((l) => l.allocation?.parentId === parent.id);
      assert.equal(
        group.reduce((s, l) => s + Math.round(l.extendedCost * 100), 0),
        Math.round(parent.extendedCost * 100),
      );
      assert.equal(
        group.reduce((s, l) => s + l.allocation!.sharePct, 0),
        100,
      );
      assert.ok(group.every((l) => l.confidenceGrade === "C"));
    }
    for (const [code, parent, pct] of [
      ["12 21 00", "10 00 00", 20],
      ["28 10 00", "27 00 00", 25],
      ["28 20 00", "27 00 00", 15],
      ["32 16 00", "32 00 00", 50],
    ] as const) {
      const split = lines.find((l) => l.csiCode === code)?.allocation;
      assert.equal(split?.parentCode, parent);
      assert.equal(split?.sharePct, pct);
    }
  }
  assert.equal(
    buildMasterFormatRollup(parents, "2018", "class_3").counts
      .division_placeholder,
    4,
  );
  for (const edit of [
    { description: "Different scope" },
    { sourceRef: "Vendor quote" },
    { confidenceGrade: "A" },
  ]) {
    assert.equal(
      buildMasterFormatRollup(
        parents.map((p) => ({ ...p, ...edit })),
        "2018",
        "class_4",
      ).counts.division_placeholder,
      4,
    );
  }
});
