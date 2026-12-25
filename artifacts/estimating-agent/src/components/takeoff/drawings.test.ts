import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { scale, measure, quantity } from "@workspace/masterformat/takeoff";
import { delta, indexPdf, identify, excel, measured } from "./drawings";
import { practice } from "./example";
const line = [
  { x: 60, y: 80 },
  { x: 660, y: 80 },
];
const polygon = [
  { x: 60, y: 110 },
  { x: 660, y: 110 },
  { x: 660, y: 380 },
  { x: 60, y: 380 },
];
test("Calibration, area, path and count stay in drawing coordinates", () => {
  const ratio = scale(line, 100);
  assert.equal(measure("area", polygon, ratio), 4500);
  assert.equal(measure("linear", polygon, ratio), 245);
  assert.equal(
    quantity(
      "count",
      line.map((p) => ({ points: [p] })),
      0,
    ),
    2,
  );
  assert.equal(measure("linear", line, 0), 0);
  assert.equal(scale([line[0], line[0]], 100), 0);
  assert.equal(
    measure("area", [polygon[0], polygon[2], polygon[1], polygon[3]], ratio),
    0,
  );
  assert.equal(measure("count", line, ratio), 0);
});
test("PDF sheet indexing, measured revision differences and Excel source columns", async () => {
  const d = await indexPdf(practice(), 1, true, () => {});
  const s = d.sheets[0];
  assert.equal(s.number, "A101");
  assert.equal(s.discipline, "Architectural");
  assert.equal(s.width, 720);
  assert.equal(identify("M-203", 1).discipline, "Mechanical");
  assert.equal(identify("", 3).number, "Page 3");
  s.feet = 100;
  s.calibration = line;
  s.assemblies.push({
    method: "area",
    name: "Slab",
    section: "03 30 00",
    color: "#222222",
    traces: [{ points: polygon }],
    rates: {
      method: "build",
      material: "4",
      labor: "40",
      hours: "0.5",
      escalation: "0",
      equipmentHours: "0",
      equipmentRate: "0",
      quote: "",
      vendor: "",
      expiry: "",
      quantity: "",
      unit: "SF",
    },
  });
  const old = structuredClone(d);
  old.revision = "00";
  old.sheets[0].feet = 50;
  assert.equal(measured(s, s.assemblies[0]), 4500);
  assert.equal(delta(s, old.sheets[0])[0].change, 3375);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await excel(d, old));
  assert.equal(book.worksheets[0].getCell("C2").value, "A101");
  assert.equal(book.worksheets[0].getCell("J2").value, 4500);
  assert.equal(book.worksheets[0].getCell("N2").value, 108000);
  assert.equal(book.worksheets[2].getCell("K2").value, 3375);
});
