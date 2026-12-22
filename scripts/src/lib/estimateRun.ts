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

export interface PursuitFile extends Omit<WorkbookPursuitMeta, "id"> {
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
  const generated = generateParametricLineItems({
    projectType: p.projectType,
    locationState: p.locationState,
    gsf,
    unitCount,
    floorCount,
    laborMode,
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
  const rawItems: CalcLineItemInput[] = [...kept, ...extra].map((g, i) => ({ ...g, id: i + 1, pursuitId: 1 }));
  const estimate = computeFullEstimate(1, 1, p.estimateClass, gsf, unitCount, rawItems, commercial);
  return { gsf, unitCount, floorCount, laborMode, commercial, rawItems, estimate };
}

