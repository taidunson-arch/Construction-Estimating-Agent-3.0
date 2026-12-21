/**
 * Headless runner for the Cascadia Precon Estimating Agent's deterministic engines.
 *
 * Runs the same code paths the Claude harness calls as tools — A3 parametric generator,
 * A9 circular commercial solver, A14 regulatory rules engine, A10 independent auditor,
 * and the Section 18 workbook builder — against a pursuit JSON file, without Postgres.
 *
 * Usage: pnpm --filter @workspace/scripts run estimate <path/to/pursuit.json> [outDir]
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import {
  computeFullEstimate,
  generateParametricLineItems,
  type CalcLineItemInput,
  type CommercialParams,
  type ComputedEstimate,
} from "../../artifacts/api-server/src/lib/calcEngine";
import { runIndependentAudit } from "../../artifacts/api-server/src/lib/auditorEngine";
import { evaluateRegulatoryDeterminations } from "../../artifacts/api-server/src/lib/regulatoryEngine";
import {
  buildEstimateWorkbookBuffer,
  type WorkbookPursuitMeta,
} from "../../artifacts/api-server/src/lib/workbookBuilder";

interface Sensitivity {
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

interface AdditionalItem {
  csiDivision: string;
  csiCode: string;
  description: string;
  quantity: number;
  unit: string;
  unitCost: number;
  escalationPct?: number;
  sourceRef: string;
  confidenceGrade: "A" | "B" | "C";
}

interface PursuitFile extends Omit<WorkbookPursuitMeta, "id"> {
  commercial: CommercialParams;
  escalationMonths?: number;
  sensitivities?: Sensitivity[];
  /** Scope-diarization allowances the parametric template does not carry (mirrors propose_estimate_line_item). */
  additionalItems?: AdditionalItem[];
}

const DEFAULT_COMMERCIAL: CommercialParams = {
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

function runOnce(p: PursuitFile, over: Partial<Sensitivity> = {}) {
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
  const rawItems: CalcLineItemInput[] = [...generated, ...extra].map((g, i) => ({ ...g, id: i + 1, pursuitId: 1 }));
  const estimate = computeFullEstimate(1, 1, p.estimateClass, gsf, unitCount, rawItems, commercial);
  return { gsf, unitCount, floorCount, laborMode, commercial, rawItems, estimate };
}

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const pct = (n: number) => n.toFixed(1) + "%";

function main() {
  const inputPath = resolve(process.argv[2] ?? "");
  if (!process.argv[2]) {
    console.error("Usage: tsx run-estimate.ts <pursuit.json> [outDir]");
    process.exit(1);
  }
  const outDir = resolve(process.argv[3] ?? dirname(inputPath));
  mkdirSync(outDir, { recursive: true });
  const p = JSON.parse(readFileSync(inputPath, "utf8")) as PursuitFile;

  // A3 + A9 — base case
  const base = runOnce(p);
  const { estimate, rawItems } = base;

  // A14 — regulatory determination on the selected selling price
  const isPublicWork = p.deliveryMethod === "hard_bid" || p.fundingSources.includes("state_public");
  const reg = evaluateRegulatoryDeterminations({
    state: p.locationState as "OR" | "CA" | "WA",
    fundingSources: p.fundingSources,
    contractValue: estimate.selectedScenario.sellingPrice,
    unitCount: p.unitCount,
    isPublicWork,
  });

  // A10 — separate-path audit
  const audit = runIndependentAudit({
    pursuitId: 1,
    estimateClass: p.estimateClass,
    projectType: p.projectType,
    gsf: p.gsf,
    bidDate: p.bidDate,
    fundingSources: p.fundingSources,
    rawItems,
    primaryEstimate: estimate,
  });

  // Sensitivities
  const sens = (p.sensitivities ?? []).map((s) => {
    const r = runOnce(p, s);
    return {
      label: s.label,
      laborMode: r.laborMode,
      gsf: r.gsf,
      marginPct: r.commercial.marginPct,
      overheadPct: r.commercial.overheadPct,
      directCostSubtotal: r.estimate.directCostSubtotal,
      sellingPrice: r.estimate.selectedScenario.sellingPrice,
      pricePerGsf: r.estimate.selectedScenario.pricePerGsf,
      pricePerUnit: r.estimate.selectedScenario.pricePerUnit,
      deltaVsBase: r.estimate.selectedScenario.sellingPrice - estimate.selectedScenario.sellingPrice,
    };
  });

  // Section 18 workbook
  const pursuitMeta: WorkbookPursuitMeta = { id: 1, ...p };
  const gates = [
    { gateNumber: 0, title: "Go / No-Go", status: "n/a (cost study)", approvedBy: null, approvedAt: null, notes: "Replacement-cost study, not a pursuit." },
    { gateNumber: 1, title: "Scope & Regulatory", status: "pending", approvedBy: null, approvedAt: null, notes: "A14 determination attached; counsel confirmation items open." },
    { gateNumber: 2, title: "Pricing Review", status: "pending", approvedBy: null, approvedAt: null, notes: "Grade C concentration and GSF inference require Estimator of Record review." },
    { gateNumber: 3, title: "Release", status: "blocked", approvedBy: null, approvedAt: null, notes: "Draft only. Agent cannot release." },
  ];
  const wb = buildEstimateWorkbookBuffer({ pursuit: pursuitMeta, estimate, auditFindings: audit.findings, gates });
  const wbPath = join(outDir, `${p.code}-Estimate-Workbook.xlsx`);
  writeFileSync(wbPath, wb);

  const result = { pursuit: p, estimate, regulatory: reg, audit, sensitivities: sens, generatedAt: new Date().toISOString() };
  const jsonPath = join(outDir, `${p.code}-engine-output.json`);
  writeFileSync(jsonPath, JSON.stringify(result, null, 2));

  // Console summary
  const s = estimate.selectedScenario;
  console.log(`\n=== ${p.code} — ${p.name} ===`);
  console.log(`Program: ${p.gsf.toLocaleString()} GSF | ${p.unitCount} units | ${p.floorCount} floors | ${p.projectType} | ${p.locationState} | labor=${p.laborMode}`);
  console.log(`Class: ${p.estimateClass} (${estimate.indicativeRange.standard})`);
  console.log(`\nDIVISION ROLLUPS (direct cost, escalated to buyout):`);
  for (const d of estimate.divisionRollups) {
    console.log(`  ${d.csiDivision.padEnd(28)} ${usd(d.subtotal).padStart(14)}  ${pct(d.sharePct).padStart(6)}  ${usd(d.subtotal / p.gsf).padStart(6)}/GSF`);
  }
  console.log(`\nDirect cost subtotal           ${usd(estimate.directCostSubtotal).padStart(14)}  ${usd(estimate.directCostSubtotal / p.gsf)}/GSF`);
  console.log(`Overhead (${estimate.commercial.overheadPct}%)                 ${usd(estimate.overheadAmount).padStart(14)}`);
  console.log(`Design contingency (${estimate.commercial.designContingencyPct}%)       ${usd(estimate.designContingencyAmount).padStart(14)}`);
  console.log(`Construction contingency (${estimate.commercial.constructionContingencyPct}%) ${usd(estimate.constructionContingencyAmount).padStart(14)}`);
  console.log(`Escalation contingency (${estimate.commercial.escalationContingencyPct}%)   ${usd(estimate.escalationContingencyAmount).padStart(14)}`);
  console.log(`Total cost basis               ${usd(estimate.totalCostBasis).padStart(14)}`);
  console.log(`Bond (${estimate.commercial.bondTiered ? "tiered" : estimate.commercial.bondRatePct + "%"})                  ${usd(s.bondAmount).padStart(14)}`);
  console.log(`GL insurance (${estimate.commercial.insuranceRatePct}%)            ${usd(s.insuranceAmount).padStart(14)}`);
  console.log(`OR CAT tax (${estimate.commercial.taxRatePct}%)             ${usd(s.taxAmount).padStart(14)}`);
  console.log(`Profit (${s.marginPct}% margin)             ${usd(s.profitAmount).padStart(14)}`);
  console.log(`SELLING PRICE                  ${usd(s.sellingPrice).padStart(14)}  ${usd(s.pricePerGsf)}/GSF  ${usd(s.pricePerUnit)}/unit  (${s.iterations} solver iterations)`);
  console.log(`Indicative range (${estimate.indicativeRange.lowPct}% / +${estimate.indicativeRange.highPct}%): ${usd(estimate.indicativeRange.lowAmount)} to ${usd(estimate.indicativeRange.highAmount)}`);
  console.log(`Grades: A=${estimate.gradeBreakdown.gradeAPct}% B=${estimate.gradeBreakdown.gradeBPct}% C=${estimate.gradeBreakdown.gradeCPct}%`);
  console.log(`\nMARGIN SCENARIOS:`);
  for (const sc of estimate.scenarios) {
    console.log(`  ${pct(sc.marginPct).padStart(6)} margin (${pct(sc.equivalentMarkupPct)} markup) -> ${usd(sc.sellingPrice).padStart(13)}  ${usd(sc.pricePerGsf)}/GSF`);
  }
  console.log(`\nSENSITIVITIES:`);
  for (const x of sens) {
    console.log(`  ${x.label.padEnd(52)} ${usd(x.sellingPrice).padStart(13)}  ${usd(x.pricePerGsf)}/GSF  (${x.deltaVsBase >= 0 ? "+" : ""}${usd(x.deltaVsBase)})`);
  }
  console.log(`\nA14 REGULATORY: DB=${reg.davisBaconTriggered} StatePW=${reg.statePrevailingWageTriggered} BABA=${reg.babaTriggered} SubListing=${reg.subListingRequired} Counsel=${reg.counselReviewRequired}`);
  for (const r of reg.applicableRules) console.log(`  - [${r.jurisdiction}] ${r.title}: ${r.requirement} (${r.citation})`);
  for (const w of reg.warnings) console.log(`  ! ${w}`);
  console.log(`\nA10 AUDIT: primary=${usd(audit.primaryTotal)} independent=${usd(audit.independentAuditorTotal)} variance=$${audit.recalculationVariance} releaseBlocked=${audit.releaseBlocked}`);
  for (const f of audit.findings) console.log(`  [${f.status.toUpperCase()}/${f.severity}] ${f.checkName}: ${f.message}`);
  console.log(`\nWrote ${wbPath}\nWrote ${jsonPath}`);
}

main();
