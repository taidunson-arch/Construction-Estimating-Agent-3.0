import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { parseGolden, template } from "./golden-workbook";
import type { BacktestSuiteSummary } from "@workspace/api-client-react";
test("Golden templates omit targets, round-trip source inputs, and reject formulas and duplicates", async () => {
  const b = {
    records: [
      { id: 1, projectName: "Sample", referenceValue: 9999999 },
      { id: 2, projectName: "Second" },
    ],
    currentInputs: [],
  } as unknown as BacktestSuiteSummary;
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await template(b));
  const sheet = book.worksheets[0];
  assert.equal(sheet.getRow(2).actualCellCount, 2);
  const parse = async () => parseGolden(await book.xlsx.writeBuffer(), b);
  await assert.rejects(parse(), /No completed/);
  sheet.getRow(2).values = [
    1,
    "Sample",
    "Archive",
    42000,
    50,
    4,
    "both",
    0,
    3,
    10,
    1,
    true,
    1,
    0,
    5,
    5,
    1,
    "private",
  ];
  const [i] = await parse();
  assert.equal(i.gsf, 42000);
  assert.equal(i.bondTiered, true);
  assert.equal(i.escalationMonths, 0);
  sheet.getCell("D2").value = { formula: "40000+2000", result: 42000 };
  await assert.rejects(parse(), /formulas/);
  sheet.getCell("D2").value = 42000;
  sheet.getRow(3).values = sheet.getRow(2).values;
  await assert.rejects(parse(), /duplicate/);
});
