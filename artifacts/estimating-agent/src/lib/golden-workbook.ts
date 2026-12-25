import ExcelJS from "exceljs";
import type {
  GoldenInput,
  BacktestSuiteSummary,
} from "@workspace/api-client-react";
const fields = [
  "id",
  "projectName",
  "source",
  "gsf",
  "unitCount",
  "floorCount",
  "laborMode",
  "escalationMonths",
  "overheadPct",
  "marginPct",
  "bondRatePct",
  "bondTiered",
  "insuranceRatePct",
  "taxRatePct",
  "designContingencyPct",
  "constructionContingencyPct",
  "escalationContingencyPct",
  "fundingSources",
] as const;
export async function template(b: BacktestSuiteSummary) {
  const book = new ExcelJS.Workbook();
  const ws = book.addWorksheet("Original inputs");
  ws.addRow([...fields]);
  for (const row of b.records)
    if (!b.currentInputs.some((i) => i.id === row.id))
      ws.addRow([row.id, row.projectName]);
  ws.views = [{ state: "frozen", xSplit: 2, ySplit: 1 }];
  ws.columns.forEach(
    (c, i) =>
      (c.width =
        i === 0 ? 8 : i === 1 ? 48 : Math.max(fields[i].length + 4, 20)),
  );
  const info = book.addWorksheet("Instructions");
  info.getColumn(1).width = 122;
  for (const line of [
    "Golden Dataset · source inputs only",
    "Use original pre-bid records. Never derive inputs from the final cost or stored estimate.",
    "Fill one or more rows. Leave other rows untouched. Keep the ID, project name, column order and sheet name.",
    "Source: original document reference and date. Do not enter sensitive information.",
    "GSF = gross square feet. Unit and floor counts are integers. Enter 0 units only for nonresidential projects.",
    "Labor mode: open_shop, prevailing_wage, or both. Enter months to escalation midpoint; zero is permitted.",
    "Enter percentages in points (6 for 6%), without percent formatting. Enter TRUE or FALSE for bondTiered.",
    "Funding sources: comma-separated original identifiers, e.g. private, home, cdbg, state_public.",
    "Enter numbers directly, not formulas. All columns required for submitted rows.",
    "Reviewed input rows are locked for this dataset. Outcomes, reference amounts and dataset splits remain server-side.",
    "The replay evaluates A3 parametric pricing, A9 commercial math and A10, not language-model performance.",
  ])
    info.addRow([line]);
  for (const s of [ws, info]) {
    s.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    s.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF183E32" },
    };
    s.getRow(1).height = 26;
  }
  return book.xlsx.writeBuffer();
}
export async function parseGolden(bytes: ArrayBuffer, b: BacktestSuiteSummary) {
  if (bytes.byteLength > 2_000_000) throw Error("Use a workbook under 2 MB.");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  const ws = book.getWorksheet("Original inputs");
  if (
    !ws ||
    ws.rowCount > 101 ||
    ws.columnCount !== fields.length ||
    fields.some((f, i) => ws.getCell(1, i + 1).text !== f)
  )
    throw Error("Use the original input template without changing headings.");
  const rows: GoldenInput[] = [];
  for (let n = 2; n <= ws.rowCount; n++) {
    const cells = fields.map((_, i) => ws.getCell(n, i + 1));
    if (cells.slice(2).every((c) => !c.text.trim())) continue;
    const item = Object.fromEntries(
      fields.map((key, i) => {
        const cell = cells[i],
          text = cell.text.trim();
        if (
          !text ||
          typeof cell.value === "object" ||
          cell.numFmt?.includes("%")
        )
          throw Error(
            `Row ${n}: enter ${key} directly, without formulas or percentage formatting.`,
          );
        if (
          ["projectName", "source", "laborMode", "fundingSources"].includes(key)
        )
          return [key, text];
        if (key === "bondTiered") {
          if (!/^(true|false)$/i.test(text))
            throw Error(`Row ${n}: use TRUE or FALSE for bondTiered.`);
          return [key, text.toLowerCase() === "true"];
        }
        if (!/^\d+(\.\d+)?$/.test(text))
          throw Error(`Row ${n}: invalid ${key}.`);
        return [key, Number(text)];
      }),
    ) as GoldenInput;
    if (
      !b.records.some(
        (r) => r.id === item.id && r.projectName === item.projectName,
      ) ||
      [...rows, ...b.currentInputs].some((r) => r.id === item.id)
    )
      throw Error(`Row ${n}: unknown, duplicate or already locked project.`);
    rows.push(item);
  }
  if (!rows.length) throw Error("No completed input rows.");
  return rows;
}
