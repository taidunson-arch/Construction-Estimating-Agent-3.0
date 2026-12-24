/**
 * @workspace/masterformat
 *
 * Deterministic MasterFormat number and title reference for the estimating engines. Pure
 * functions over a static list: no AI, no network. Editions are registered in EDITIONS; each is
 * a generated data module. The 2018 list is loaded; 2026 is registered and awaits import.
 */
export { allocateAllowances } from "./allocations";
import { allocateAllowances } from "./allocations";
import { edition as mf2018 } from "./data/masterformat-2018";
import { edition as mf2026 } from "./data/masterformat-2026";
import type {
  CodeClassification,
  CodingStatus,
  MasterFormatEditionId,
  MasterFormatEditionInfo,
  MasterFormatEditionSource,
  MasterFormatLevel,
  MasterFormatRollup,
  MasterFormatSection,
  RollupDivisionNode,
  RollupLine,
  RollupLineInput,
  RollupSectionNode,
} from "./types";

export type * from "./types";

const EDITIONS: Record<MasterFormatEditionId, MasterFormatEditionSource> = { "2018": mf2018, "2026": mf2026 };
export const DEFAULT_EDITION: MasterFormatEditionId = "2018";
export const EDITION_IDS: MasterFormatEditionId[] = ["2018", "2026"];

interface LoadedEdition {
  info: MasterFormatEditionInfo;
  source: MasterFormatEditionSource;
  sections: Map<string, MasterFormatSection>;
  ordered: MasterFormatSection[];
}

const cache = new Map<MasterFormatEditionId, LoadedEdition>();

export function isEditionId(x: unknown): x is MasterFormatEditionId {
  return typeof x === "string" && (EDITION_IDS as string[]).includes(x);
}

export function levelOf(code: string): MasterFormatLevel {
  if (code.includes(".")) return 4;
  if (code.endsWith(" 00 00")) return 1;
  if (code.endsWith(" 00")) return 2;
  return 3;
}

/** Accepts "03 30 53", "033053", "03-30-53", "03.30.53", "03 30 53.13"; returns canonical form or null. */
export function normalizeCode(raw: string): string | null {
  const s = String(raw ?? "").trim().toUpperCase();
  const m = s.match(/^(\d{2})[\s.\-]?(\d{2})[\s.\-]?(\d{2})(?:[\s.\-]?(\d{2}))?$/);
  if (!m) return null;
  return `${m[1]} ${m[2]} ${m[3]}${m[4] ? `.${m[4]}` : ""}`;
}

/** The next number up the hierarchy: 03 30 53.13 -> 03 30 53 -> 03 30 00 -> 03 00 00 -> null. */
export function parentCode(code: string): string | null {
  const lvl = levelOf(code);
  if (lvl === 4) return code.slice(0, 8);
  if (lvl === 3) return `${code.slice(0, 5)} 00`;
  if (lvl === 2) return `${code.slice(0, 2)} 00 00`;
  return null;
}

function load(id: MasterFormatEditionId): LoadedEdition {
  const hit = cache.get(id);
  if (hit) return hit;
  const source = EDITIONS[id];
  const sections = new Map<string, MasterFormatSection>();
  const ordered: MasterFormatSection[] = [];
  if (source.loaded && source.tsv) {
    for (const line of source.tsv.split("\n")) {
      const tab = line.indexOf("\t");
      if (tab < 0) continue;
      const number = line.slice(0, tab);
      const title = line.slice(tab + 1);
      const sec: MasterFormatSection = { number, title, level: levelOf(number), division: number.slice(0, 2), parent: parentCode(number) };
      sections.set(number, sec);
      ordered.push(sec);
    }
  }
  const info: MasterFormatEditionInfo = {
    id,
    label: source.label,
    loaded: source.loaded && sections.size > 0,
    sourceNote: source.sourceNote,
    sectionCount: sections.size,
    divisionCount: Object.keys(source.divisions).length,
    counts: source.counts,
  };
  const loaded = { info, source, sections, ordered };
  cache.set(id, loaded);
  return loaded;
}

export function listEditions(): MasterFormatEditionInfo[] {
  return EDITION_IDS.map((id) => load(id).info);
}

export function editionInfo(id: MasterFormatEditionId = DEFAULT_EDITION): MasterFormatEditionInfo {
  return load(id).info;
}

/** Division number to title for the edition, as an ordered list. */
export function listDivisions(id: MasterFormatEditionId = DEFAULT_EDITION): Array<{ number: string; title: string }> {
  const { source } = load(id);
  return Object.keys(source.divisions)
    .sort()
    .map((number) => ({ number, title: source.divisions[number] }));
}

export function divisionTitle(division: string, id: MasterFormatEditionId = DEFAULT_EDITION): string | null {
  const nn = String(division).trim().slice(0, 2);
  return load(id).source.divisions[nn] ?? null;
}

export function lookup(raw: string, id: MasterFormatEditionId = DEFAULT_EDITION): MasterFormatSection | null {
  const code = normalizeCode(raw);
  if (!code) return null;
  return load(id).sections.get(code) ?? null;
}

/** Ancestors from the nearest parent up to the division, listed sections only. */
export function ancestors(raw: string, id: MasterFormatEditionId = DEFAULT_EDITION): MasterFormatSection[] {
  const out: MasterFormatSection[] = [];
  let code = normalizeCode(raw);
  const { sections } = load(id);
  while (code) {
    const p = parentCode(code);
    if (!p) break;
    const sec = sections.get(p);
    if (sec) out.push(sec);
    code = p;
  }
  return out;
}

/** Division number for a line: from its code, else from the leading digits of its csiDivision label. */
export function divisionOf(csiCode: string, csiDivision?: string): string | null {
  const code = normalizeCode(csiCode);
  if (code) return code.slice(0, 2);
  const m = String(csiDivision ?? "").trim().match(/^(\d{2})/);
  return m ? m[1] : null;
}

export function classifyCode(raw: string, id: MasterFormatEditionId = DEFAULT_EDITION, csiDivision?: string): CodeClassification {
  const ed = load(id);
  const code = normalizeCode(raw);
  const divNumber = divisionOf(raw, csiDivision);
  const division = divNumber && ed.source.divisions[divNumber] ? { number: divNumber, title: ed.source.divisions[divNumber] } : null;
  const base = { input: String(raw ?? ""), code, division };
  if (!code) {
    return { ...base, status: "malformed", section: null, reportsUnder: null, message: `"${raw}" is not a MasterFormat-shaped number (expected NN NN NN or NN NN NN.NN).` };
  }
  if (!ed.info.loaded) {
    return { ...base, status: "unrecognized", section: null, reportsUnder: null, message: `${ed.info.label} is not loaded, so ${code} cannot be checked.` };
  }
  const sec = ed.sections.get(code) ?? null;
  if (sec && sec.level === 1) {
    return { ...base, status: "division_placeholder", section: sec, reportsUnder: sec, message: `${code} is the Division ${sec.division} heading (${sec.title}); the line is a division-level allowance.` };
  }
  if (sec) {
    return { ...base, status: "exact", section: sec, reportsUnder: sec, message: `${code} ${sec.title}` };
  }
  const anc = ancestors(code, id).find((a) => a.level > 1) ?? null;
  if (anc) {
    return { ...base, status: "rolled_up", section: null, reportsUnder: anc, message: `${code} is not in ${ed.info.label}; reported under ${anc.number} ${anc.title}.` };
  }
  const divSec = divNumber ? ed.sections.get(`${divNumber} 00 00`) ?? null : null;
  return {
    ...base,
    status: "unrecognized",
    section: null,
    reportsUnder: divSec,
    message: divSec
      ? `${code} is not in ${ed.info.label} and no Level 2 or 3 parent is listed; carried under Division ${divNumber} only.`
      : `${code} is not in ${ed.info.label} and Division ${divNumber ?? "??"} is not in the list.`,
  };
}

export interface SearchOptions {
  division?: string;
  limit?: number;
  /** Deepest level to include; default 3 (Level 4 numbers are rarely useful at estimate level). */
  maxLevel?: MasterFormatLevel;
}

/** Number-prefix or title search. Title search requires every token to appear; results are ranked. */
export function searchSections(query: string, id: MasterFormatEditionId = DEFAULT_EDITION, opts: SearchOptions = {}): MasterFormatSection[] {
  const ed = load(id);
  const q = String(query ?? "").trim();
  const limit = Math.max(1, Math.min(50, opts.limit ?? 10));
  const maxLevel = opts.maxLevel ?? 3;
  const division = opts.division ? String(opts.division).slice(0, 2) : null;
  if (!q || !ed.info.loaded) return [];
  const pool = ed.ordered.filter((s) => s.level <= maxLevel && (!division || s.division === division));
  if (/^\d/.test(q)) {
    const digits = q.replace(/\D/g, "");
    return pool.filter((s) => s.number.replace(/\D/g, "").startsWith(digits)).slice(0, limit);
  }
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  const scored: Array<{ s: MasterFormatSection; score: number }> = [];
  for (const s of pool) {
    const t = s.title.toLowerCase();
    if (!tokens.every((tok) => t.includes(tok))) continue;
    let score = 0;
    if (t.startsWith(tokens[0])) score += 3;
    if (t === tokens.join(" ")) score += 5;
    score += s.level === 2 ? 2 : s.level === 3 ? 1 : 0;
    score -= Math.min(2, t.length / 40);
    scored.push({ s, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.s.number.localeCompare(b.s.number))
    .slice(0, limit)
    .map((x) => x.s);
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Division -> Level 2 section -> lines, with every line classified against the edition. */
export function buildMasterFormatRollup(source: RollupLineInput[], id: MasterFormatEditionId = DEFAULT_EDITION, estimateClass?: string): MasterFormatRollup {
  const ed = load(id);
  const items = estimateClass === "class_4" || estimateClass === "class_5"
    ? allocateAllowances(source, code => ed.sections.has(code)) : source;
  const counts: Record<CodingStatus, number> = { exact: 0, division_placeholder: 0, rolled_up: 0, unrecognized: 0, malformed: 0 };
  const divisions = new Map<string, RollupDivisionNode>();
  const unplaced: RollupLine[] = [];
  const directCostSubtotal = round2(items.reduce((a, i) => a + i.extendedCost, 0));

  for (const item of items) {
    const classification = classifyCode(item.csiCode, id, item.csiDivision);
    counts[classification.status] += 1;
    const line: RollupLine = { ...item, classification };
    const divNumber = classification.division?.number ?? null;
    if (!divNumber) {
      unplaced.push(line);
      continue;
    }
    let div = divisions.get(divNumber);
    if (!div) {
      div = { number: divNumber, title: ed.source.divisions[divNumber] ?? "Unknown division", subtotal: 0, sharePct: 0, itemCount: 0, sections: [] };
      divisions.set(divNumber, div);
    }
    // Level 2 grouping key: the line's own Level 2 number when it has one, else the division heading.
    const under = classification.reportsUnder;
    let l2Number: string;
    let l2Title: string;
    let l2Level: MasterFormatLevel;
    if (under && under.level >= 2) {
      l2Number = under.level === 2 ? under.number : `${under.number.slice(0, 5)} 00`;
      const l2 = ed.sections.get(l2Number);
      l2Title = l2 ? l2.title : under.title;
      l2Level = 2;
    } else if (classification.code && classification.status === "unrecognized") {
      l2Number = `${classification.code.slice(0, 5)} 00`;
      l2Title = `Unlisted section ${l2Number}`;
      l2Level = 2;
    } else {
      l2Number = `${divNumber} 00 00`;
      l2Title = "Division-level allowance";
      l2Level = 1;
    }
    let node = div.sections.find((s) => s.number === l2Number);
    if (!node) {
      node = { number: l2Number, title: l2Title, level: l2Level, subtotal: 0, itemCount: 0, lines: [] };
      div.sections.push(node);
    }
    node.lines.push(line);
    node.subtotal = round2(node.subtotal + item.extendedCost);
    node.itemCount += 1;
    div.subtotal = round2(div.subtotal + item.extendedCost);
    div.itemCount += 1;
  }

  const ordered = Array.from(divisions.values()).sort((a, b) => a.number.localeCompare(b.number));
  for (const d of ordered) {
    d.sharePct = directCostSubtotal > 0 ? round2((d.subtotal / directCostSubtotal) * 100) : 0;
    d.sections.sort((a, b) => a.number.localeCompare(b.number));
    for (const s of d.sections) s.lines.sort((a, b) => (a.classification.code ?? "").localeCompare(b.classification.code ?? ""));
  }
  return { edition: ed.info, directCostSubtotal, divisions: ordered, counts, unplaced };
}

/** "03 - Concrete" style label used by the engines' division rollups, from the official title. */
export function divisionLabel(division: string, id: MasterFormatEditionId = DEFAULT_EDITION): string {
  const nn = String(division).trim().slice(0, 2);
  const t = divisionTitle(nn, id);
  return t ? `${nn} - ${t}` : String(division);
}
