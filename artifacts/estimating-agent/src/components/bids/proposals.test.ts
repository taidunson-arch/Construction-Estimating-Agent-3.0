import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { level, issue } from "@workspace/masterformat/leveling";
import {
  parseFile,
  parseText,
  parseRows,
  workbook,
  merge,
  empty,
} from "./proposals";
const fixture = () =>
  merge(
    { ...empty(), trade: "Drywall", actor: "Reviewer" },
    parseRows(
      [
        ["Vendor", "Bid", "Inclusions", "Exclusions"],
        ["A", "$90,000.10", "Board", "Cleanup"],
        ["B", "100000", "Board; Cleanup", ""],
        ["C", "110000", "Board", ""],
      ],
      "fixture",
    ),
  );
test("Unresolved scope and unqualified bidders cannot win; plugs change the raw order", async () => {
  const s = fixture();
  assert.equal(level(s).best, undefined);
  s.bids.forEach((b) => (b.qualified = true));
  const a = s.bids[0].cells[1];
  a.plug = 15000.23;
  assert.equal(level(s).rows[0].total, null);
  a.basis = "Vendor quote";
  const r = level(s);
  assert.equal(r.best?.vendor, "B");
  assert.equal(r.rows[0].total, 105000.33);
  assert.equal(r.rows[2].total, null);
  s.selected = "C";
  s.reason = "test";
  assert.ok(issue(s));
  s.selected = "B";
  assert.equal(issue(s), "");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await workbook(s));
  assert.equal(wb.worksheets[0].getCell("D3").value, 105000.33);
  assert.equal(wb.worksheets[1].getCell("E3").value, "excluded");
  assert.equal(wb.worksheets[2].getCell("E2").value, "Vendor quote");
});
test("Threshold, scope confirmations, exception and competing bids", () => {
  const s = fixture();
  s.bids[0].amount = 85000;
  s.bids[0].qualified = true;
  s.bids[0].cells[1].status = "included";
  assert.equal(level(s).rows[0].low, false);
  s.bids[0].amount = 84999.99;
  assert.equal(level(s).best, undefined);
  s.bids[0].confirmed = true;
  s.selected = "A";
  s.reason = "Confirmed";
  assert.ok(issue(s));
  s.exception = "Only one response";
  assert.equal(issue(s), "");
  assert.throws(() =>
    merge(s, [
      parseText(
        "Vendor: D\nTotal: 500\nIncludes: Cleanup\nExcludes: Cleanup",
        "x",
      ),
    ]),
  );
});
test("XLSX and CSV import keep review fields, ambiguous PDF totals are not guessed", async () => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await workbook());
  book.worksheets[0].addRow(["Vendor A", 200, "Cleanup", "Only bid"]);
  const [data] = await parseFile(
    new File([new Uint8Array(await book.xlsx.writeBuffer())], "bids.xlsx"),
  );
  assert.equal(data.rows[0].amount, 200);
  const [csv] = await parseFile(
    new File(["Vendor,Amount,Exclusions\nJones,234,Testing"], "bids.csv"),
  );
  assert.equal(csv.rows[0].excluded, "Testing");
  assert.equal(parseText("Total: $120\nTotal: $300", "file").amount, 0);
});
test("Extracts a text-based PDF proposal", async () => {
  const stream =
    "BT /F1 12 Tf 50 730 Td (Vendor: Fixture) Tj 0 -24 Td (Base bid: $85,000.00) Tj 0 -24 Td (Includes: Board) Tj 0 -24 Td (Excludes: Cleanup) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => {
    const n = pdf.length;
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return n;
  });
  const index = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${index}\n%%EOF`;
  const [out] = await parseFile(new File([pdf], "bid.pdf"));
  assert.equal(out.rows[0].amount, 85000);
  assert.equal(out.rows[0].vendor, "Fixture");
  assert.equal(out.rows[0].excluded, "Cleanup");
});
