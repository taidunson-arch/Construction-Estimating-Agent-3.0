/**
 * Shared loader + single-run helper for the headless estimating runner and the HUD-2328 pass.
 */
import {
  computeFullEstimate,
  generateParametricLineItems,
  type CalcLineItemInput,
  type CommercialParams,
} from "../../../artifacts/api-server/src/lib/calcEngine";
import { type WorkbookPursuitMeta } from "../../../artifacts/api-server/src/lib/workbookBuilder";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface Sensitivity {
  label: string;
  laborMode?: string;
  gsf?: number;
  unitCount?: number;
  floorCount?: number;
  overheadPct?: number;
  marginPct?: number;
  designContingencyPct?: number;
  escalationMonths?: number;
  /** Override the rate book's laborMarkupToBillingRate (boli_rate_book mode only). */
  boliMarkup?: number;
}

/** Optional coding standard for the runner's outputs. */
export interface OutputFormat {
  standard: "csi_division" | "masterformat";
  edition?: "2018" | "2026";
}

export interface AdditionalItem {
  csiDivision: string;
  csiCode: string;
  description: string;
  quantity: number;
  unit: string;
  unitCost: number;
  escalationPct?: number;
  sourceRef: string;
  confidenceGrade: "A" | "B" | "C";
  /** Optional grouping tag (e.g. "parking") used by the HUD-2328 side boxes. */
  group?: string;
}

/** A classification row transcribed from the BOLI Prevailing Wage Rate Book. */
export interface BoliClassification {
  title: string;
  area: string;
  base: number;
  fringe: number;
  zoneAdder?: number;
  /** Workers' comp + payroll-tax burden on the base wage, as a percent (fringe assumed paid to plans, unburdened). */
  burdenPct: number;
  notes?: string;
}

export interface BoliRateBook {
  source: string;
  edition: string;
  effectiveDate: string;
  checkDate: string;
  county: string;
  /** Subcontractor labor markup that converts a loaded wage into the billing-rate basis of the engine's rate columns. */
  laborMarkupToBillingRate?: number;
  classifications: Record<string, BoliClassification>;
}

/** How a CSI line's labor is built: labor share of the open-shop unit cost and the BOLI crew mix. */
export interface CrewSpec {
  laborShare: number;
  /** Open-shop loaded rate used as the denominator when the item carries none (additional items). */
  openShopRate: number;
  crew: Record<string, number>; // classification key -> share of labor hours (sums to 1)
}

export interface BoliLaborDerivation {
  csiCode: string;
  description: string;
  laborShare: number;
  openShopRate: number;
  boliLoadedRate: number;
  boliBillingRate: number;
  laborFactor: number;
  unitCostOpenShop: number;
  unitCostBoli: number;
  crew: string;
}

export interface PursuitFile extends Omit<WorkbookPursuitMeta, "id"> {
  /** Organise the workbook and Basis of Estimate by MasterFormat; also settable with --masterformat [edition]. */
  outputFormat?: OutputFormat;
  /** When laborMode is "boli_rate_book", path (relative to the pursuit file) to a BoliRateBook JSON. */
  boliRatesFile?: string;
  /** Crew specs keyed by CSI code; required for every line when laborMode is "boli_rate_book". */
  crewSpecs?: Record<string, CrewSpec>;
  /** Set by the loader: directory of the pursuit file, for resolving boliRatesFile. */
  __dir?: string;
  commercial: CommercialParams;
  escalationMonths?: number;
  sensitivities?: Sensitivity[];
  /** Scope-diarization allowances the parametric template does not carry (mirrors propose_estimate_line_item). */
  additionalItems?: AdditionalItem[];
  /** Template CSI codes to drop before adding additionalItems (e.g. replace MRL elevators with traction). */
  excludeCsiCodes?: string[];
}

export const DEFAULT_COMMERCIAL: CommercialParams = {
  overheadPct: 4.5,
  marginPct: 10,
  bondRatePct: 1.0,
  bondTiered: false,
  insuranceRatePct: 1.2,
  taxRatePct: 0.57,
  designContingencyPct: 7.5,
  constructionContingencyPct: 5.0,
  escalationContingencyPct: 3.5,
  ownerContingencyPct: 0,
  gmpMode: false,
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function boliLoadedRate(c: BoliClassification): number {
  return round2((c.base + (c.zoneAdder ?? 0)) * (1 + c.burdenPct / 100) + c.fringe);
}

/** Engine's own prevailing-wage convention (flat multiplier), used to back additional items out to an open-shop basis. */
const ENGINE_PW_MULT = 1.16;

export function applyBoliRateBook(
  items: Array<Omit<CalcLineItemInput, "id" | "pursuitId">>,
  book: BoliRateBook,
  crewSpecs: Record<string, CrewSpec>,
  additionalCodes: Set<string>,
  markupOverride?: number
): { items: Array<Omit<CalcLineItemInput, "id" | "pursuitId">>; derivations: BoliLaborDerivation[] } {
  const derivations: BoliLaborDerivation[] = [];
  const markup = markupOverride ?? book.laborMarkupToBillingRate ?? 1;
  const out = items.map((it) => {
    const spec = crewSpecs[it.csiCode];
    if (!spec) throw new Error(`No crewSpec for ${it.csiCode} (${it.description}); required in boli_rate_book mode`);
    const shareSum = Object.values(spec.crew).reduce((a, b) => a + b, 0);
    if (Math.abs(shareSum - 1) > 1e-6) throw new Error(`Crew shares for ${it.csiCode} sum to ${shareSum}`);
    let blended = 0;
    const crewDesc: string[] = [];
    for (const [key, share] of Object.entries(spec.crew)) {
      const c = book.classifications[key];
      if (!c) throw new Error(`Rate book has no classification "${key}" (needed by ${it.csiCode})`);
      const lr = boliLoadedRate(c);
      blended += lr * share;
      crewDesc.push(`${Math.round(share * 100)}% ${c.title} (${c.area}) $${c.base}+$${c.fringe}${c.zoneAdder ? "+zone $" + c.zoneAdder : ""} = $${lr}/hr loaded`);
    }
    blended = round2(blended);
    const isAdditional = additionalCodes.has(it.csiCode);
    const unitCostOpen = isAdditional ? round2(it.unitCost / ENGINE_PW_MULT) : it.unitCost;
    const openRate = it.laborRateOpenShop ?? spec.openShopRate;
    const billing = round2(blended * markup);
    const laborFactor = Math.round(((1 - spec.laborShare) + spec.laborShare * (billing / openRate)) * 10000) / 10000;
    const unitCostBoli = round2(unitCostOpen * laborFactor);
    derivations.push({
      csiCode: it.csiCode,
      description: it.description,
      laborShare: spec.laborShare,
      openShopRate: openRate,
      boliLoadedRate: blended,
      boliBillingRate: billing,
      laborFactor,
      unitCostOpenShop: unitCostOpen,
      unitCostBoli,
      crew: crewDesc.join("; "),
    });
    return {
      ...it,
      unitCost: unitCostBoli,
      laborRateOpenShop: openRate,
      laborRatePrevailing: billing,
      sourceRef: `${it.sourceRef} | Labor re-rated to ${book.edition}, checked ${book.checkDate}; crew ${Object.entries(spec.crew).map(([k, v]) => `${Math.round(v * 100)}% ${k}`).join("/")}; BOLI loaded $${blended}/hr x ${markup} markup`,
    };
  });
  return { items: out, derivations };
}

export function runOnce(p: PursuitFile, over: Partial<Sensitivity> = {}) {
  const gsf = over.gsf ?? p.gsf;
  const unitCount = over.unitCount ?? p.unitCount;
  const floorCount = over.floorCount ?? p.floorCount;
  const laborMode = over.laborMode ?? p.laborMode;
  const commercial: CommercialParams = {
    ...DEFAULT_COMMERCIAL,
    ...p.commercial,
    ...(over.overheadPct !== undefined ? { overheadPct: over.overheadPct } : {}),
    ...(over.marginPct !== undefined ? { marginPct: over.marginPct } : {}),
    ...(over.designContingencyPct !== undefined ? { designContingencyPct: over.designContingencyPct } : {}),
  };
  const boliMode = laborMode === "boli_rate_book";
  const generated = generateParametricLineItems({
    projectType: p.projectType,
    locationState: p.locationState,
    gsf,
    unitCount,
    floorCount,
    laborMode: boliMode ? "open_shop" : laborMode,
    escalationMonths: over.escalationMonths ?? p.escalationMonths ?? 6,
  });
  const scale = gsf / p.gsf; // scale GSF-driven allowances in GSF sensitivities
  const extra = (p.additionalItems ?? []).map((a) => ({
    csiDivision: a.csiDivision,
    csiCode: a.csiCode,
    description: a.description,
    quantity: a.unit === "GSF" ? Math.round(a.quantity * scale) : a.quantity,
    unit: a.unit,
    unitCost: a.unitCost,
    laborRateOpenShop: null,
    laborRatePrevailing: null,
    escalationPct: a.escalationPct ?? 0,
    sourceRef: a.sourceRef,
    confidenceGrade: a.confidenceGrade,
    quoteValidUntil: null,
    isAiUnconfirmed: true,
  }));
  const exclude = new Set(p.excludeCsiCodes ?? []);
  const kept = generated.filter((g) => !exclude.has(g.csiCode));
  let merged: Array<Omit<CalcLineItemInput, "id" | "pursuitId">> = [...kept, ...extra];
  let boliDerivations: BoliLaborDerivation[] = [];
  let boliBook: BoliRateBook | null = null;
  if (boliMode) {
    if (!p.boliRatesFile || !p.crewSpecs) throw new Error("boli_rate_book mode needs boliRatesFile and crewSpecs");
    boliBook = JSON.parse(readFileSync(resolve(p.__dir ?? ".", p.boliRatesFile), "utf8")) as BoliRateBook;
    const res = applyBoliRateBook(merged, boliBook, p.crewSpecs, new Set(extra.map((e) => e.csiCode)), over.boliMarkup);
    merged = res.items;
    boliDerivations = res.derivations;
  }
  const rawItems: CalcLineItemInput[] = merged.map((g, i) => ({ ...g, id: i + 1, pursuitId: 1 }));
  const estimate = computeFullEstimate(1, 1, p.estimateClass, gsf, unitCount, rawItems, commercial);
  return { gsf, unitCount, floorCount, laborMode, commercial, rawItems, estimate, boliDerivations, boliBook };
}

