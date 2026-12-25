import type { SectionPricing } from "@workspace/api-client-react";
import {
  type Point,
  type Method,
  quantity,
  scale,
  units,
} from "@workspace/masterformat/takeoff";
import { priceSection } from "@workspace/masterformat/pricing";
export type Assembly = {
  name: string;
  section: string;
  method: Method;
  color: string;
  traces: { points: Point[] }[];
  rates: SectionPricing;
};
export type Sheet = {
  number: string;
  title: string;
  discipline: string;
  page: number;
  width: number;
  height: number;
  feet: number;
  calibration: Point[];
  assemblies: Assembly[];
};
export type Drawing = {
  id: string;
  pursuit: number;
  file: string;
  revision: string;
  version: number;
  sheets: Sheet[];
  sample: boolean;
};
export const disciplines: Record<string, string> = {
  A: "Architectural",
  S: "Structural",
  M: "Mechanical",
  P: "Plumbing",
  E: "Electrical",
  C: "Civil",
  L: "Landscape",
  G: "General",
  F: "Fire protection",
  T: "Technology",
  I: "Interiors",
  D: "Demolition",
  U: "Unclassified",
};
export function identify(text: string, page: number) {
  const ids = text
    .toUpperCase()
    .match(/\b[ASMECPGLFTID]{1,2}[-.]?\d{1,3}(?:\.\d{1,2})?\b/g);
  const number = ids?.at(-1) ?? `Page ${page}`;
  return { number, discipline: ids ? disciplines[number[0]] : disciplines.U };
}
export const measured = (s: Sheet, a: Assembly) =>
  quantity(a.method, a.traces, scale(s.calibration, s.feet));
export const prices = (s: Sheet, a: Assembly) => ({
  ...a.rates,
  quantity: String(measured(s, a)),
  unit: units[a.method],
});
export const matching = (s: Sheet, d?: Drawing) =>
  d?.sheets.find(
    (p) => p.number.trim().toUpperCase() === s.number.trim().toUpperCase(),
  );
export function delta(s: Sheet, prior: Sheet) {
  const all = new Map<
    string,
    {
      section: string;
      name: string;
      unit: string;
      before: number;
      after: number;
    }
  >();
  for (const page of [prior, s])
    for (const a of page.assemblies) {
      const key = JSON.stringify([
        a.section.replace(/\s/g, ""),
        a.name.trim().toLowerCase(),
        a.method,
      ]);
      const row = all.get(key) ?? {
        name: a.name,
        section: a.section,
        unit: units[a.method],
        before: 0,
        after: 0,
      };
      row[page === s ? "after" : "before"] += measured(page, a);
      all.set(key, row);
    }
  return Array.from(all.values()).map((r) => ({
    ...r,
    change: Number((r.after - r.before).toFixed(4)),
  }));
}
export async function openPdf(file: Blob) {
  const pdf =
    typeof window === "undefined"
      ? await import("pdfjs-dist/legacy/build/pdf.mjs")
      : await import("pdfjs-dist");
  if (typeof window !== "undefined")
    pdf.GlobalWorkerOptions.workerSrc = (
      await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
    ).default;
  return pdf.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  }).promise;
}
export async function indexPdf(
  file: File,
  pursuit: number,
  sample: boolean,
  progress: (s: string) => void,
): Promise<Drawing> {
  if (file.size > 150 * 1024 * 1024) throw Error("Choose a PDF under 150 MB.");
  const doc = await openPdf(file);
  const sheets: Sheet[] = [];
  try {
    if (doc.numPages > 300) throw Error("Split sets larger than 300 sheets.");
    const labels = await doc.getPageLabels();
    for (let page = 1; page <= doc.numPages; page++) {
      progress(`Indexing sheet ${page} of ${doc.numPages}`);
      const p = await doc.getPage(page);
      const { width, height } = p.getViewport({ scale: 1 });
      const text = (await p.getTextContent()).items
        .flatMap((t) => ("str" in t ? [t.str.trim()] : []))
        .filter(Boolean);
      const inferred = identify(
        [...text, labels?.[page - 1] ?? ""].join(" "),
        page,
      );
      const title =
        text.find(
          (t) =>
            /floor plan|site plan|roof plan|elevations|reflected ceiling|framing plan|sections|details|schedule|foundation plan/i.test(
              t,
            ) && t.length < 90,
        ) ?? "";
      sheets.push({
        ...inferred,
        title,
        page,
        width,
        height,
        calibration: [],
        feet: 0,
        assemblies: [],
      });
      p.cleanup();
    }
    return {
      id: crypto.randomUUID(),
      pursuit,
      file: file.name,
      revision: "01",
      version: 0,
      sheets,
      sample,
    };
  } finally {
    await doc.destroy();
  }
}
export async function excel(d: Drawing, prior?: Drawing) {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const ws = book.addWorksheet("Quantities"),
    index = book.addWorksheet("Sheet index"),
    diff = book.addWorksheet("Revision changes");
  ws.addRow([
    "Drawing",
    "Revision",
    "Sheet",
    "Page",
    "Discipline",
    "MasterFormat",
    "Assembly",
    "Measure",
    "Traces",
    "Quantity",
    "Unit",
    "Unit cost",
    "Escalation %",
    "Extended USD",
    "Rate references",
    "Pricing basis",
  ]);
  index.addRow([
    "Drawing",
    "Revision",
    "Page",
    "Sheet",
    "Title",
    "Discipline",
    "Known distance ft",
    "Feet per PDF point",
  ]);
  diff.addRow([
    "Prior drawing",
    "Prior revision",
    "New drawing",
    "New revision",
    "Sheet",
    "Section",
    "Assembly",
    "Unit",
    "Before",
    "After",
    "Delta",
  ]);
  for (const s of d.sheets) {
    index.addRow([
      d.file,
      d.revision,
      s.page,
      s.number,
      s.title,
      s.discipline,
      s.feet || null,
      scale(s.calibration, s.feet) || null,
    ]);
    for (const a of s.assemblies) {
      const p = prices(s, a),
        r = priceSection(p);
      ws.addRow([
        d.file,
        d.revision,
        s.number,
        s.page,
        s.discipline,
        a.section,
        a.name,
        a.method,
        a.traces.length,
        Number(p.quantity),
        p.unit,
        r.unitCost ?? "Unpriced",
        Number(p.escalation),
        r.amount ?? null,
        p.rateSources?.join("; ") || "Manual",
        r.detail ?? r.error,
      ]);
    }
    const old = matching(s, prior);
    if (old && prior)
      for (const r of delta(s, old))
        diff.addRow([
          prior.file,
          prior.revision,
          d.file,
          d.revision,
          s.number,
          r.section,
          r.name,
          r.unit,
          r.before,
          r.after,
          r.change,
        ]);
  }
  for (const w of book.worksheets) {
    w.views = [{ state: "frozen", ySplit: 1 }];
    w.columns.forEach((c) => {
      c.width = 23;
      c.alignment = { wrapText: true };
    });
    w.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    w.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF173E32" },
    };
    w.getRow(1).height = 28;
  }
  return book.xlsx.writeBuffer();
}
