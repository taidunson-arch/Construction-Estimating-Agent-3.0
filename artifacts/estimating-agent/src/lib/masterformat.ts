/**
 * MasterFormat helpers for the app. Division titles are a static copy of the 2018 list's
 * divisions so rollups can show official names without a request; lookups and searches go to
 * the API, which holds the full number list.
 */
export const MASTERFORMAT_DIVISIONS: Record<string, string> = {
  "00": "Procurement and Contracting Requirements", "01": "General Requirements", "02": "Existing Conditions", "03": "Concrete", "04": "Masonry", "05": "Metals",
  "06": "Wood, Plastics, and Composites", "07": "Thermal and Moisture Protection", "08": "Openings", "09": "Finishes", "10": "Specialties", "11": "Equipment",
  "12": "Furnishings", "13": "Special Construction", "14": "Conveying Equipment", "21": "Fire Suppression", "22": "Plumbing", "23": "Heating, Ventilating, and Air Conditioning (HVAC)",
  "25": "Integrated Automation", "26": "Electrical", "27": "Communications", "28": "Electronic Safety and Security", "31": "Earthwork", "32": "Exterior Improvements",
  "33": "Utilities", "34": "Transportation", "35": "Waterway and Marine Construction", "40": "Process Interconnections", "41": "Material Processing and Handling Equipment",
  "42": "Process Heating, Cooling, and Drying Equipment", "43": "Process Gas and Liquid Handling, Purification, and Storage Equipment", "44": "Pollution and Waste Control Equipment",
  "45": "Industry-Specific Manufacturing Equipment", "46": "Water and Wastewater Equipment", "48": "Electrical Power Generation",
};

/** "07 - Thermal & Moisture" or "07" -> { number: "07", title: "Thermal and Moisture Protection" }. */
export function divisionFromLabel(label: string): { number: string; title: string | null } {
  const number = String(label).trim().slice(0, 2);
  return { number, title: MASTERFORMAT_DIVISIONS[number] ?? null };
}

export function officialDivisionLabel(number: string): string {
  const t = MASTERFORMAT_DIVISIONS[number];
  return t ? `${number} - ${t}` : number;
}

export type CodingStandardChoice = "csi" | `masterformat:${string}`;
const STORAGE_KEY = "cascadia.coding-standard";

export function loadCodingChoice(): CodingStandardChoice {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v && (v === "csi" || v.startsWith("masterformat:")) ? (v as CodingStandardChoice) : "csi";
  } catch {
    return "csi";
  }
}
export function saveCodingChoice(v: CodingStandardChoice) {
  try { localStorage.setItem(STORAGE_KEY, v); } catch { /* storage unavailable */ }
}
/** Query string for the export endpoints. */
export function codingQuery(v: CodingStandardChoice): string {
  if (v === "csi") return "";
  return `?format=masterformat&edition=${v.split(":")[1]}`;
}

const base = () => import.meta.env.BASE_URL;

export interface MfEditionInfo { id: string; label: string; loaded: boolean; sourceNote: string; sectionCount: number; divisionCount: number }
export interface MfSection { number: string; title: string; level: 1 | 2 | 3 | 4; division: string; parent: string | null }
export interface MfClassification {
  edition: string; input: string; code: string | null;
  status: "exact" | "division_placeholder" | "rolled_up" | "unrecognized" | "malformed";
  section: MfSection | null; reportsUnder: MfSection | null; division: { number: string; title: string } | null; message: string; ancestors: MfSection[];
}

export async function fetchEditions(): Promise<MfEditionInfo[]> {
  const r = await fetch(`${base()}api/masterformat/editions`, { credentials: "include" });
  if (!r.ok) throw new Error(`editions ${r.status}`);
  return r.json();
}
export async function lookupCode(code: string, edition = "2018", signal?: AbortSignal): Promise<MfClassification> {
  const r = await fetch(`${base()}api/masterformat/lookup?code=${encodeURIComponent(code)}&edition=${edition}`, { credentials: "include", signal });
  if (!r.ok) throw new Error(`lookup ${r.status}`);
  return r.json();
}
export async function searchSections(q: string, edition = "2018", limit = 8, signal?: AbortSignal): Promise<MfSection[]> {
  const r = await fetch(`${base()}api/masterformat/sections?q=${encodeURIComponent(q)}&edition=${edition}&limit=${limit}`, { credentials: "include", signal });
  if (!r.ok) throw new Error(`search ${r.status}`);
  return (await r.json()).results as MfSection[];
}
