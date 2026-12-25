import type { BidSheet, BidCell, SubBid } from "@workspace/api-client-react";
import { clean, level } from "@workspace/masterformat/leveling";
import { suggestCode } from "@workspace/masterformat/history";
import ExcelJS from "exceljs";
import { readSheetFile } from "../../lib/history-import";
export const blank = (): BidCell => ({ status: "unknown", basis: "", plug: 0 });
export const proposal = (n: number): SubBid => ({
  vendor: "",
  amount: 0,
  qualified: false,
  confirmed: false,
  notes: "",
  source: "",
  cells: Array.from({ length: n }, blank),
});
export const scope = (name = "") => ({
  name,
  section: name ? suggestCode("", name) : "",
  qty: 1,
  unit: "LS",
});
export const empty = (): BidSheet => ({
  key: "",
  revision: 0,
  trade: "",
  scope: [],
  bids: [],
  actor: "",
  selected: "",
  reason: "",
  exception: "",
});
const split = (s: string) =>
  s
    .split(/[;\n•|]+/)
    .map((n) => n.trim())
    .filter(Boolean);
const money = (s: string) => {
  const m = s
    .trim()
    .match(/^\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?:\s*USD)?$/i);
  return m ? Number(m[1].replaceAll(",", "")) : 0;
};
export type ImportRow = {
  vendor: string;
  amount: number;
  included: string;
  excluded: string;
  source: string;
  notes: string;
};
const labels = [
  ["Subcontractor", "bidder", "vendor", "company", "contractor"],
  [
    "Base bid",
    "amount",
    "bid",
    "total",
    "base price",
    "bid amount",
    "proposal total",
  ],
  ["Inclusions", "included", "includes", "scope included"],
  ["Exclusions", "excluded", "excludes", "scope excluded"],
  ["Source", "reference", "document"],
  ["Notes", "clarifications"],
];
export function parseRows(grid: string[][], name: string): ImportRow[] {
  for (const [i, head] of grid.slice(0, 25).entries()) {
    const map = labels.map((names) =>
      head.findIndex((cell) => names.some((n) => clean(n) === clean(cell))),
    );
    if (map[0] < 0 || map[1] < 0) continue;
    return grid.slice(i + 1).flatMap((r, j) => {
      if (!r.some((v) => v.trim())) return [];
      const [vendor, price, included, excluded, ref, notes] = map.map(
        (k) => r[k]?.trim() || "",
      );
      return [
        {
          vendor,
          amount: money(price),
          included,
          excluded,
          source: ref || `${name} row ${i + j + 2}`,
          notes,
        },
      ];
    });
  }
  return [];
}
export function parseText(text: string, source: string): ImportRow {
  const lines = text
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const field = (re: RegExp) =>
    lines.map((s) => s.match(re)?.[1]).filter(Boolean) as string[];
  const base = field(
    /^(?:base (?:bid|price|proposal)|proposal total|total bid|bid amount|total price|total)\s*[:–-]?\s*(\$?\s*[\d,.]+(?: USD)?)$/i,
  );
  const vendor = field(
    /^(?:subcontractor|bidder|vendor|company|contractor)\s*:\s*(.+)$/i,
  );
  let category = "",
    included: string[] = [],
    excluded: string[] = [];
  for (const line of lines) {
    const h = line.match(
      /^(inclusions?|includes?|included|exclusions?|excludes?|excluded)\s*(?::|$)\s*(.*)/i,
    );
    if (h) category = h[1].toLowerCase().startsWith("in") ? "in" : "out";
    else if (
      /^\w[\w ]{1,28}:|^(?:total|base bid|alternates?|terms|clarifications?|signature|page \d)/i.test(
        line,
      )
    )
      category = "";
    const value = (h ? h[2] : line).replace(/^[-•]\s*/, "");
    if (category && value && !/^(none|n\/a)$/i.test(value))
      (category === "in" ? included : excluded).push(value);
  }
  return {
    vendor: vendor.length === 1 ? vendor[0] : "",
    amount: base.length === 1 ? money(base[0]) : 0,
    included: included.join("; "),
    excluded: excluded.join("; "),
    source,
    notes: "",
  };
}
export async function parseFile(file: File) {
  if (file.size > 5 * 1024 * 1024) throw Error("Use a file under 5 MB.");
  const bytes = await file.arrayBuffer();
  if (!/\.pdf$/i.test(file.name)) {
    const sheets = await readSheetFile(file.name, bytes);
    const sets = sheets
      .map((s) => ({
        sheet: s.name,
        rows: parseRows(s.grid, `${file.name} · ${s.name}`),
        text: "",
      }))
      .filter((s) => s.rows.length);
    if (!sets.length)
      throw Error(
        "No bidder and base bid columns found. Use the import template.",
      );
    return sets;
  }
  const pdf =
    typeof window === "undefined"
      ? await import("pdfjs-dist/legacy/build/pdf.mjs")
      : await import("pdfjs-dist");
  if (typeof window !== "undefined")
    pdf.GlobalWorkerOptions.workerSrc = (
      await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
    ).default;
  const doc = await pdf.getDocument({ data: bytes, isEvalSupported: false })
    .promise;
  try {
    if (doc.numPages > 50) throw Error("Use at most 50 pages per proposal.");
    let text = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let last = 0;
      for (const t of content.items) {
        if (!("str" in t)) continue;
        if (last && Math.abs(last - t.transform[5]) > 3) text += "\n";
        text += t.str + (t.hasEOL ? "\n" : " ");
        last = t.transform[5];
      }
      text += "\n";
    }
    if (!text.trim())
      throw Error(
        "This PDF has no selectable text. Use OCR first or enter manually.",
      );
    return [{ sheet: file.name, rows: [parseText(text, file.name)], text }];
  } finally {
    await doc.destroy();
  }
}
export function merge(sheet: BidSheet, rows: ImportRow[]) {
  const s = structuredClone(sheet);
  s.bids.forEach((b) => (b.confirmed = false));
  for (const row of rows) {
    const yes = split(row.included),
      no = split(row.excluded);
    if (!row.vendor.trim() || !row.amount || row.amount < 0 || row.amount > 1e9)
      throw Error("Verify bidder and base price for each row.");
    if (s.bids.some((b) => clean(b.vendor) === clean(row.vendor)))
      throw Error(
        `Duplicate bidder: ${row.vendor}. Edit the existing bid instead.`,
      );
    for (const n of [...yes, ...no]) {
      if (n.length > 160)
        throw Error(
          "Split long scope descriptions using semicolons (160 characters each).",
        );
      if (!s.scope.some((t) => clean(t.name) === clean(n))) {
        s.scope.push(scope(n));
        s.bids.forEach((b) => b.cells.push(blank()));
      }
    }
    const bid = {
      ...proposal(s.scope.length),
      vendor: row.vendor.trim(),
      source: row.source,
      amount: row.amount,
      notes: row.notes,
    };
    s.scope.forEach((t, i) => {
      const a = yes.map(clean).includes(clean(t.name)),
        b = no.map(clean).includes(clean(t.name));
      if (a && b)
        throw Error(`Conflicting scope: ${t.name}. Verify the proposal.`);
      bid.cells[i].status = a ? "included" : b ? "excluded" : "unknown";
    });
    s.bids.push(bid);
  }
  if (s.scope.length > 80 || s.bids.length > 20)
    throw Error(
      "Split this trade into smaller packages (20 proposals, 80 scope items).",
    );
  return s;
}
export async function workbook(s?: BidSheet) {
  const book = new ExcelJS.Workbook();
  if (!s) {
    const ws = book.addWorksheet("Proposals");
    ws.addRow(labels.map((l) => l[0]));
    const guide = book.addWorksheet("Instructions");
    for (const line of [
      "One trade per worksheet. One row per bidder.",
      "Enter base bid in USD before plugs. Do not enter a grand total row.",
      "Separate scope items with semicolons. Match names across bidders.",
      "Example inclusions: Framing; Gypsum board; Cleanup",
      "Example exclusions: Hoisting; Firestopping",
      "Leave unknown items blank. Review qualifications and every scope answer in the app.",
    ])
      guide.addRow([line]);
    guide.getColumn(1).width = 105;
  } else {
    const result = level(s),
      ws = book.addWorksheet("Bid leveling");
    ws.addRow(["Trade", s.trade, "Revision", s.revision || "Draft"]);
    ws.addRow([
      "Bidder",
      "Base bid",
      "Scope plugs",
      "Leveled total",
      "Qualified",
      "Flags",
      "Source",
      "Notes",
    ]);
    result.rows.forEach((r, i) =>
      ws.addRow([
        r.vendor,
        r.base,
        r.plugs,
        r.total ?? "Unresolved",
        s.bids[i].qualified ? "Yes" : "No",
        [...r.issues, ...(r.low ? ["Low bid"] : [])].join("; "),
        s.bids[i].source,
        s.bids[i].notes,
      ]),
    );
    for (const row of [
      ["Median base", result.median],
      ["Recommended", result.best?.vendor ?? (result.tie ? "Tie" : "None")],
      ["Selection", s.selected || "Pending"],
      ["Reviewer", s.actor],
      ["Reason", s.reason],
      ["Limited competition", s.exception],
    ])
      ws.addRow(row);
    const matrix = book.addWorksheet("Scope matrix");
    matrix.addRow([
      "Required scope",
      "MasterFormat",
      "Quantity",
      "Unit",
      ...s.bids.map((b) => b.vendor),
    ]);
    const plugs = book.addWorksheet("Plug evidence");
    plugs.addRow(["Bidder", "Scope", "Status", "Plug USD", "Pricing basis"]);
    s.scope.forEach((t, i) => {
      matrix.addRow([
        t.name,
        t.section,
        t.qty,
        t.unit,
        ...s.bids.map((b) => b.cells[i].status),
      ]);
      s.bids.forEach((b) => {
        const c = b.cells[i];
        if (c.status !== "included")
          plugs.addRow([
            b.vendor,
            t.name,
            c.status,
            c.plug || "Unpriced",
            c.basis,
          ]);
      });
    });
  }
  for (const ws of book.worksheets) {
    ws.views = [
      { state: "frozen", ySplit: ws.name === "Bid leveling" ? 2 : 1 },
    ];
    ws.columns.forEach((c) => {
      c.width = Math.max(c.width || 0, 30);
      c.alignment = { wrapText: true, vertical: "top" };
    });
    for (const i of ws.name === "Bid leveling" ? [1, 2] : [1]) {
      const h = ws.getRow(i);
      h.font = { bold: true, color: { argb: "FFFFFFFF" } };
      h.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF183E32" },
      };
      h.height = 25;
    }
  }
  return book.xlsx.writeBuffer();
}
export async function download(s?: BidSheet) {
  const data = await workbook(s);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([new Uint8Array(data)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  a.download = s ? `A6-${s.trade}.xlsx` : "A6-Proposals.xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
