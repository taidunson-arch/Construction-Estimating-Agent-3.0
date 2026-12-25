import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {
  headerIndex,
  mapping,
  stage,
  templateBytes,
  readSheetFile,
} from "./history-import";
import {
  historyError,
  historyKey,
  suggestCode,
} from "@workspace/masterformat/history";
import { benchmarks, feedback } from "./history-stats";
import type { RateItem } from "@workspace/api-client-react";
const item: RateItem = {
  project: "A",
  kind: "estimate",
  section: "22 11 16",
  market: "Portland, OR",
  unit: "LF",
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
const target = {
  market: "",
  date: "2026-01-01",
  annual: 0,
  gsf: 0,
  elasticity: 0,
};
test("Excel template imports unit costs, dates and cached formulas from multiple worksheets", async () => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await templateBytes());
  book.worksheets[0].addRow([
    "Job",
    "Portland, OR",
    20000,
    "Award",
    "221116",
    "Water",
    "LF",
    { formula: "200/2", result: 100 },
    "",
    "",
    "2025-02-01",
    "vendor",
    "sheet",
    "doc",
    "",
    "Adaptive reuse",
  ]);
  const other = book.addWorksheet("Actuals");
  other.addRow([
    "Job",
    "Date",
    "Description",
    "Market",
    "Unit",
    "Total",
    "Qty",
  ]);
  other.addRow([
    "Job",
    new Date("2025-02-01"),
    "Domestic water piping",
    "Portland, OR",
    "LF",
    1000,
    5,
  ]);
  const sheets = await readSheetFile(
    "project.xlsx",
    await book.xlsx.writeBuffer(),
  );
  assert.equal(sheets.length, 3);
  const rows = sheets.map((s) =>
    stage(s, 0, mapping(s.grid[0]), { kind: "actual" }, "history"),
  );
  assert.equal(rows[0][0].item.amount, 100);
  assert.equal(rows[0][0].item.projectType, "Adaptive reuse");
  assert.equal(rows[0][0].item.kind, "award");
  assert.equal(historyError(rows[0][0].item), null);
  assert.equal(rows[2][0].item.amount, 200);
  assert.equal(rows[2][0].item.effective, "2025-02-01");
  assert.ok(rows[2][0].auto);
  assert.equal(rows[2][0].item.section, "22 11 16");
});
test("CSV header detection, quotes, row errors and stable duplicate identity", async () => {
  const [s] = await readSheetFile(
    "sample.csv",
    new TextEncoder().encode(
      'Company costs\r\nProject,Market,Type,Description,Unit,Price per unit,Pricing date,Section\r\nA,"Portland, OR",estimate,Domestic water piping,LF,"$1,200.00",1/2/2026,221116\r\nB,Seattle,actual,Missing,EA,0,2026-12-01,22 00 00',
    ).buffer,
  );
  assert.equal(headerIndex(s.grid), 1);
  const rows = stage(s, 1, mapping(s.grid[1]), {}, "sample.csv");
  assert.equal(rows[0].item.amount, 1200);
  assert.equal(rows[0].item.effective, "2026-01-02");
  assert.ok(historyError(rows[1].item));
  assert.equal(
    historyKey(item),
    historyKey({ ...item, source: "other", section: "221116", unit: "lf" }),
  );
  assert.equal(suggestCode("", "Fire alarm and CCTV"), "");
  assert.equal(suggestCode("", "Drywall"), "09 29 00");
});
test("Outliers remain in observed range, prices, trades and units stay separate", () => {
  const r = benchmarks(
    [
      ...Array.from([90, 100, 100, 110, 600], (amount, i) => ({
        ...item,
        amount,
        project: "Job" + i,
      })),
      { ...item, unit: "EA" },
      { ...item, kind: "award" },
      { ...item, section: "26 50 00" },
    ],
    target,
  );
  assert.equal(r.groups.length, 4);
  const group = r.groups.find((g) => g.n === 5)!;
  assert.equal(group.low, 90);
  assert.equal(group.median, 100);
  assert.equal(group.high, 600);
  assert.equal(group.flags, 1);
  assert.equal(group.confidence, 93);
});
test("Normalizes markets, date and size; reports missing factors and inputs", () => {
  const r = benchmarks(
    [
      item,
      { ...item, market: "Sacramento, CA" },
      { ...item, gsf: undefined },
      { ...item, effective: "2027-01-01" },
      {
        ...item,
        kind: "location",
        origin: item.market,
        market: "Seattle, WA",
        amount: 10,
      },
    ],
    {
      ...target,
      market: "Seattle, WA",
      annual: 5,
      gsf: 40000,
      elasticity: -0.5,
    },
  );
  assert.equal(r.excluded.length, 3);
  assert.equal(r.groups[0].median.toFixed(2), "57.75");
});
test("Feedback pairs only unambiguous comparable records", () => {
  const actual = { ...item, kind: "actual" as const, amount: 110 };
  assert.equal(feedback([item, actual])[0].variance?.toFixed(1), "10.0");
  assert.equal(feedback([item, actual, actual])[0].variance, null);
  assert.equal(feedback([item, { ...actual, unit: "EA" }]).length, 2);
});
test("Calibration workbook retains quantities, hours and original estimate context", async () => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await templateBytes());
  const sheet = book.worksheets[0];
  const grid = [sheet.getRow(1).values as string[]];
  const h = grid[0].slice(1);
  const fields = mapping(h);
  const cells = h.map(() => "");
  for (const [key, value] of Object.entries({
    quantity: "1,250",
    total: "$12,500",
    laborHours: "55",
    maturity: "GMP",
    laborBasis: "BOLI",
    delivery: "Negotiated",
  }))
    cells[fields[key as keyof typeof fields]] = value;
  const [result] = stage(
    { name: "cost", grid: [h, cells] },
    0,
    fields,
    {},
    "test.xlsx",
  );
  assert.equal(result.item.quantity, 1250);
  assert.equal(result.item.amount, 10);
  assert.equal(result.item.laborHours, 55);
  assert.equal(result.item.maturity, "GMP");
  assert.equal(result.item.laborBasis, "BOLI");
  assert.equal(result.item.delivery, "Negotiated");
});
