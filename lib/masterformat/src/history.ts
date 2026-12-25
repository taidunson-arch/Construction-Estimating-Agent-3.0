import { classifyCode, normalizeCode, searchSections } from "./index";
export const historyKinds = ["estimate", "bid", "award", "actual"] as const;
export const historical = (kind: string) =>
  historyKinds.some((k) => k === kind);
interface Observation {
  project?: string;
  projectType?: string;
  section: string;
  name: string;
  market: string;
  unit: string;
  amount: number;
  kind: string;
  vendor: string;
  effective: string;
  quantity?:number; laborHours?:number; laborBasis?:string; delivery?:string; maturity?:string;
  gsf?: number;
  document?: string;
  source: string;
  notes: string;
}
export function historyKey(r: Observation) {
  return JSON.stringify(
    [
      r.project ?? "",
      r.market,
      normalizeCode(r.section) ?? r.section,
      r.kind,
      r.name,
      r.vendor,
      r.effective,
      r.unit,
      String(r.amount),
    ].map((s) => s.trim().replace(/\s+/g, " ").toLowerCase()),
  );
}
export function historyError(r: Observation) {
  if (!historical(r.kind)) return "Select estimate, bid, award or actual.";
  if (
    !r.project?.trim() ||
    !r.market.trim() ||
    !r.name.trim() ||
    !r.source.trim() ||
    !r.unit.trim()
  )
    return "Project, market, description, source and unit are required.";
  if (
    [r.project, r.name].some((v) => v.length > 120) ||
    (r.projectType?.length??0)>80 ||
    r.market.length > 80 ||
    r.unit.length > 16 ||
    r.source.length > 500 ||
    r.notes.length > 800 ||
    r.vendor.length > 100 ||
    (r.document?.length ?? 0) > 300
  )
    return "A field is too long. Shorten the description, source or notes.";
  if (classifyCode(r.section, "2018").status !== "exact")
    return "Choose a listed MasterFormat section.";
  if (["bid", "award"].includes(r.kind) && !r.vendor.trim())
    return "Enter a subcontractor.";
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(r.effective) ||
    !Number.isFinite(Date.parse(r.effective)) ||
    new Date(r.effective).toISOString().slice(0, 10) !== r.effective
  )
    return "Enter a valid date (YYYY-MM-DD).";
  if (
    !(r.amount > 0 && r.amount <= 1e8) ||
    Number(r.amount.toFixed(4)) !== r.amount
  )
    return "Enter a positive unit cost, up to four decimals.";
  if([r.laborBasis,r.delivery,r.maturity].some(v=>v&&v.length>80))return 'Shorten classification fields to 80 characters.';
  if(r.quantity!==undefined&&(!(r.quantity>=.000001&&r.quantity<=1e9)||r.amount*r.quantity>1e11))return 'Check positive quantity and extended cost (maximum $100 billion).';
  if(r.laborHours!==undefined&&!(r.laborHours>=.000001&&r.laborHours<=1e8))return 'Check positive labor hours.';
  if (r.gsf !== undefined && !(r.gsf >= 1 && r.gsf <= 1e9))
    return "Enter positive project GSF or leave blank.";
  return null;
}
const aliases: [RegExp, string][] = [
  [/\b(?:domestic water|copper (?:pipe|piping))\b/i, "22 11 16"],
  [/\b(?:dwv|sanitary waste)\b/i, "22 13 16"],
  [/\b(?:vrf|variable refrigerant flow)\b/i, "23 81 29"],
  [/\bfire alarm\b/i, "28 46 00"],
  [/\b(?:cctv|video surveillance)\b/i, "28 20 00"],
  [/\bdrywall\b/i, "09 29 00"],
  [/\b(?:cast in place concrete|cip concrete)\b/i, "03 30 00"],
  [/\bunit paving\b/i, "32 14 00"],
];
export function suggestCode(raw: string, name: string) {
  const s = raw.trim();
  const code = normalizeCode(/^\d{5}$/.test(s) ? "0" + s : s);
  if (code && classifyCode(code).status === "exact") return code;
  if (s && (!code || !code.endsWith(" 00 00"))) return "";
  const division = code?.slice(0, 2);
  const hits = aliases.filter(
    ([pattern, n]) =>
      pattern.test(name) && (!division || n.startsWith(division)),
  );
  if (hits.length === 1) return hits[0][1];
  const found = searchSections(name, "2018", {
    division,
    limit: 2,
    maxLevel: 4,
  }).filter((n) => n.level > 1);
  return found.length === 1 ||
    found[0]?.title.toLowerCase() === name.toLowerCase()
    ? (found[0]?.number ?? "")
    : "";
}
