import type { RateItem } from "@workspace/api-client-react";
import { suggestCode } from "@workspace/masterformat/history";
import { normalizeCode } from "@workspace/masterformat";
import Papa from "papaparse";
import ExcelJS from "exceljs";
export const columns = {
  project: [
    "Project",
    "projectname",
    "job",
    "jobname",
    "projectid",
    "projectcode",
  ],
  market: ["Market", "city", "location", "region", "jurisdiction"],
  gsf: [
    "Project GSF",
    "gsf",
    "projectsize",
    "buildingsf",
    "grossarea",
    "grosssf",
  ],
  kind: ["Record type", "type", "kind", "category", "costtype", "recordkind"],
  section: [
    "MasterFormat",
    "csicode",
    "section",
    "masterformatcode",
    "code",
    "sectionnumber",
    "mfcode",
    "csisection",
  ],
  name: ["Description", "scope", "item", "name", "itemdescription"],
  unit: ["Unit", "uom", "unitofmeasure", "units"],
  amount: [
    "Unit cost",
    "rate",
    "unitprice",
    "amount",
    "unitcostusd",
    "unitrate",
    "priceperunit",
  ],
  quantity: ["Quantity", "qty", "installedquantity"],
  total: ["Total cost", "extendedcost", "total", "linetotal", "extendedprice"],
  effective: [
    "Pricing date",
    "date",
    "biddate",
    "effective",
    "effectivedate",
    "costdate",
  ],
  vendor: ["Subcontractor", "vendor", "contractor", "bidder"],
  source: ["Source", "reference", "sourcereference", "sourceref"],
  document: [
    "Document ID",
    "document",
    "evidence",
    "invoice",
    "quoteid",
    "supportingdocument",
  ],
  notes: ["Notes", "comments", "remarks"],
  projectType: ["Project type", "buildingtype", "constructiontype", "jobtype"],
  laborHours: ["Labor hours", "hours", "installedhours"],
  laborBasis: ["Labor basis", "laborclassification", "labormode"],
  delivery: ["Delivery method", "delivery"],
  maturity: ["Estimate maturity", "stage", "estimateclass"],
};
export type Key = keyof typeof columns;
export const keys = Object.keys(columns) as Key[];
export type Sheet = { name: string; grid: string[][] };
export type Staged = {
  row: number;
  item: RateItem;
  auto: boolean;
  skip: boolean;
  original: string;
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export function mapping(header: string[]) {
  return Object.fromEntries(
    keys.map((k) => [
      k,
      header.findIndex((s) => columns[k].some((n) => norm(n) === norm(s))),
    ]),
  ) as Record<Key, number>;
}
export function headerIndex(grid: string[][]) {
  const scores = grid
    .slice(0, 25)
    .map((row) => Object.values(mapping(row)).filter((i) => i !== -1).length);
  return scores.indexOf(Math.max(...scores));
}
function money(s: string) {
  const n = s.trim().replace(/^\$\s*/, "");
  return /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(n)
    ? Number(n.replaceAll(",", ""))
    : NaN;
}
function date(s: string) {
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : s;
}
const types: Record<string, RateItem["kind"]> = {
  estimate: "estimate",
  estimated: "estimate",
  budget: "estimate",
  historicalestimate: "estimate",
  bid: "bid",
  subcontractorbid: "bid",
  quote: "bid",
  award: "award",
  awarded: "award",
  awardedcontract: "award",
  contract: "award",
  actual: "actual",
  actualcost: "actual",
  invoice: "actual",
};
export function stage(
  sheet: Sheet,
  index: number,
  map: Record<Key, number>,
  defaults: Partial<Record<Key, string>>,
  filename: string,
): Staged[] {
  return sheet.grid.slice(index + 1).flatMap((row, n) => {
    if (!row.some((v) => v.trim())) return [];
    const get = (k: Key) => row[map[k]]?.trim() || defaults[k]?.trim() || "";
    const original = get("section"),
      name = get("name"),
      section = suggestCode(original, name) || original;
    const qty = money(get("quantity")),
      total = money(get("total"));
    const amount = get("amount")
      ? money(get("amount"))
      : qty > 0
        ? Number((total / qty).toFixed(4))
        : NaN;
    const item: RateItem = {
      name,
      section,
      project: get("project"),
      quantity: get("quantity") ? qty : undefined,
      laborHours: get("laborHours") ? money(get("laborHours")) : undefined,
      laborBasis: get("laborBasis"),
      delivery: get("delivery"),
      maturity: get("maturity"),
      projectType: get("projectType"),
      market: get("market"),
      unit: get("unit").toUpperCase(),
      amount,
      gsf: get("gsf") ? money(get("gsf")) : undefined,
      kind: Object.hasOwn(types, norm(get("kind")))
        ? types[norm(get("kind"))]
        : ("" as RateItem["kind"]),
      effective: date(get("effective")),
      vendor: get("vendor"),
      source:
        get("source") || `${filename} · ${sheet.name} · row ${n + index + 2}`,
      document: get("document"),
      notes: get("notes"),
      origin: "",
      expires: "",
    };
    return [
      {
        row: index + n + 2,
        item,
        auto:
          !!section &&
          section !== original &&
          normalizeCode(original) !== section,
        skip: false,
        original,
      },
    ];
  });
}
export async function readSheetFile(
  name: string,
  bytes: ArrayBuffer,
): Promise<Sheet[]> {
  if (bytes.byteLength > 5 * 1024 * 1024)
    throw new Error("Choose a workbook or CSV under 5 MB.");
  if (/\.csv$/i.test(name)) {
    const parsed = Papa.parse<string[]>(new TextDecoder().decode(bytes), {
      preview: 1027,
      delimitersToGuess: [",", ";", "\t"],
    });
    if (parsed.errors.length)
      throw new Error("Check the CSV delimiter and quoted cells.");
    if (
      parsed.data.length > 1026 ||
      parsed.data.some((row) => row.length > 100)
    )
      throw new Error("Use at most 1,000 data rows and 100 columns.");
    return [{ name: "CSV", grid: parsed.data }];
  }
  if (!/\.xlsx$/i.test(name))
    throw new Error("Save the file as .xlsx or .csv.");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  const sheets: Sheet[] = [];
  for (const ws of book.worksheets) {
    if (ws.state !== "visible" || !ws.actualRowCount) continue;
    if (ws.rowCount > 1025 || ws.columnCount > 100 || sheets.length >= 20)
      throw new Error(
        "Use up to 20 sheets, 1,000 data rows and 100 columns per sheet.",
      );
    const grid = Array.from({ length: ws.rowCount }, (_, i) =>
      Array.from({ length: ws.columnCount }, (_, j) => {
        const cell = ws.getRow(i + 1).getCell(j + 1);
        const v = cell.value;
        if (v == null) return "";
        const raw = typeof v === "object" && "result" in v ? v.result : v;
        if (raw instanceof Date) return raw.toISOString().slice(0, 10);
        if (
          cell.type === ExcelJS.ValueType.Formula &&
          (raw == null || raw === v)
        )
          return "#NO CACHED VALUE";
        return typeof raw === "object" ? cell.text : String(raw);
      }),
    );
    sheets.push({ name: ws.name, grid });
  }
  if (!sheets.length) throw new Error("No visible worksheets with data.");
  return sheets;
}
export async function templateBytes() {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Cost history", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = keys.map((k) => ({
    header: columns[k][0],
    key: k,
    width: ["name", "project", "source", "notes"].includes(k) ? 32 : 19,
  }));
  const head = sheet.getRow(1);
  head.height = 24;
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF193B30" },
  };
  for (const key of ["section", "effective", "document"])
    sheet.getColumn(key).numFmt = "@";
  sheet.getCell("D2").dataValidation = {
    type: "list",
    allowBlank: true,
    formulae: ['"estimate,bid,award,actual"'],
  };
  const guide = book.addWorksheet("Instructions");
  guide.getColumn(1).width = 118;
  for (const s of [
    "Cascadia Precon | Cost history",
    "One observation per row. Use USD direct costs without selling-price markups.",
    "Record type: estimate, bid, award or actual. Bids and awards require a subcontractor.",
    "Include project ID or name, market (City, ST), description, unit and pricing date YYYY-MM-DD.",
    "Enter a six-digit MasterFormat section, or review suggestions based on description.",
    "Use unit cost OR total cost with positive quantity. Unit cost takes priority. For lump sums enter 1 LS.",
    "Project GSF supports size normalization. Source and Document ID identify the evidence.",
    "Project type improves comparisons: multifamily, mixed use, adaptive reuse or substantial rehab.",
    "Pair estimates and actuals using the same project, market, section, description and unit.",
    "For calibration: enter Document IDs on both rows. Include original quantities and total labor hours per line.",
    "Use maturity for conceptual, DD or GMP. Record owner changes separately in Notes and review before comparison.",
    "Import approved company history only. The file itself is not saved.",
  ])
    guide.addRow([s]);
  return book.xlsx.writeBuffer();
}
