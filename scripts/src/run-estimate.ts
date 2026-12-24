/**
 * Headless runner for the Cascadia Precon Estimating Agent's deterministic engines.
 *
 * Runs the same code paths the Claude harness calls as tools — A3 parametric generator,
 * A9 circular commercial solver, A14 regulatory rules engine, A10 independent auditor,
 * and the Section 18 workbook builder — against a pursuit JSON file, without Postgres.
 *
 * Usage: pnpm --filter @workspace/scripts run estimate <path/to/pursuit.json> [outDir] [--masterformat [2018|2026]]
 *
 * --masterformat writes a second workbook and Basis of Estimate organised by the MasterFormat
 * edition (default 2018), with a Coding Check sheet, and prints the coding summary.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { type ComputedEstimate } from "../../artifacts/api-server/src/lib/calcEngine";
import { runIndependentAudit } from "../../artifacts/api-server/src/lib/auditorEngine";
import { evaluateRegulatoryDeterminations } from "../../artifacts/api-server/src/lib/regulatoryEngine";
import {
  buildEstimateWorkbookBuffer,
  buildBasisOfEstimateMarkdown,
  type CodingOptions,
  type WorkbookPursuitMeta,
} from "../../artifacts/api-server/src/lib/workbookBuilder";
import { buildMasterFormatRollup, editionInfo, isEditionId, type MasterFormatEditionId } from "@workspace/masterformat";
import { runOnce, type PursuitFile } from "./lib/estimateRun";

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const pct = (n: number) => n.toFixed(1) + "%";

function main() {
  const args = process.argv.slice(2);
  let mfFlag: string | null = null;
  const mfIdx = args.indexOf("--masterformat");
  if (mfIdx >= 0) {
    const next = args[mfIdx + 1];
    if (next && /^\d{4}$/.test(next)) {
      mfFlag = next;
      args.splice(mfIdx, 2);
    } else {
      mfFlag = "2018";
      args.splice(mfIdx, 1);
    }
  }
  const inputPath = resolve(args[0] ?? "");
  if (!args[0]) {
    console.error("Usage: tsx run-estimate.ts <pursuit.json> [outDir] [--masterformat [2018|2026]]");
    process.exit(1);
  }
  const outDir = resolve(args[1] ?? dirname(inputPath));
  mkdirSync(outDir, { recursive: true });
  const p = JSON.parse(readFileSync(inputPath, "utf8")) as PursuitFile;
  p.__dir = dirname(inputPath);

  // Coding standard for the outputs: CLI flag wins over the pursuit file.
  let coding: CodingOptions | null = null;
  const wanted = mfFlag ?? (p.outputFormat?.standard === "masterformat" ? p.outputFormat.edition ?? "2018" : null);
  if (wanted) {
    if (!isEditionId(wanted)) {
      console.error(`Unknown MasterFormat edition ${wanted}; known editions are 2018 and 2026.`);
      process.exit(1);
    }
    const info = editionInfo(wanted as MasterFormatEditionId);
    if (!info.loaded) {
      console.error(`${info.label} is registered but not loaded. ${info.sourceNote}`);
      process.exit(1);
    }
    coding = { standard: "masterformat", edition: wanted as MasterFormatEditionId };
  }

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
    codingEdition: coding?.edition,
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

  // Optional MasterFormat-organised outputs
  let mfRollup: ReturnType<typeof buildMasterFormatRollup> | null = null;
  let mfPaths: string[] = [];
  if (coding) {
    mfRollup = buildMasterFormatRollup(estimate.items, coding.edition, p.estimateClass);
    const mfWb = buildEstimateWorkbookBuffer({ pursuit: pursuitMeta, estimate, auditFindings: audit.findings, gates, coding });
    const mfWbPath = join(outDir, `${p.code}-MasterFormat-${coding.edition}-Workbook.xlsx`);
    writeFileSync(mfWbPath, mfWb);
    const mfBoePath = join(outDir, `${p.code}-MasterFormat-${coding.edition}-Basis-of-Estimate.md`);
    writeFileSync(mfBoePath, buildBasisOfEstimateMarkdown({ pursuit: pursuitMeta, estimate, auditFindings: audit.findings, coding }));
    mfPaths = [mfWbPath, mfBoePath];
  }

  const result = {
    pursuit: p,
    estimate,
    regulatory: reg,
    audit,
    sensitivities: sens,
    boliRateBook: base.boliBook,
    boliDerivations: base.boliDerivations,
    masterformat: mfRollup
      ? {
          edition: mfRollup.edition,
          counts: mfRollup.counts,
          divisions: mfRollup.divisions.map((d) => ({
            number: d.number,
            title: d.title,
            subtotal: d.subtotal,
            sharePct: d.sharePct,
            itemCount: d.itemCount,
            sections: d.sections.map((s) => ({ number: s.number, title: s.title, subtotal: s.subtotal, itemCount: s.itemCount, lines: s.lines.map((l) => ({ id: l.id, allocation: l.allocation, csiCode: l.csiCode, status: l.classification.status, reportsUnder: l.classification.reportsUnder?.number ?? null, extendedCost: l.extendedCost })) })),
          })),
        }
      : null,
    generatedAt: new Date().toISOString(),
  };
  if (base.boliDerivations.length > 0) {
    const csv = ["csiCode,description,laborShare,openShopRate,boliLoadedRate,boliBillingRate,laborFactor,unitCostOpenShop,unitCostBoli,crew",
      ...base.boliDerivations.map((d) => [d.csiCode, JSON.stringify(d.description), d.laborShare, d.openShopRate, d.boliLoadedRate, d.boliBillingRate, d.laborFactor, d.unitCostOpenShop, d.unitCostBoli, JSON.stringify(d.crew)].join(","))].join("\n");
    writeFileSync(join(outDir, `${p.code}-BOLI-labor-derivation.csv`), csv);
  }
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
  if (base.boliDerivations.length > 0) {
    console.log(`\nBOLI LABOR RE-RATE (${base.boliBook?.edition}; checked ${base.boliBook?.checkDate}):`);
    for (const d of base.boliDerivations) {
      console.log(`  ${d.csiCode}  L=${(d.laborShare * 100).toFixed(0)}%  open $${d.openShopRate}/hr -> BOLI $${d.boliLoadedRate}/hr loaded, $${d.boliBillingRate}/hr billing  factor ${d.laborFactor.toFixed(4)}  unit $${d.unitCostOpenShop} -> $${d.unitCostBoli}`);
    }
  }
  console.log(`\nA14 REGULATORY: DB=${reg.davisBaconTriggered} StatePW=${reg.statePrevailingWageTriggered} BABA=${reg.babaTriggered} SubListing=${reg.subListingRequired} Counsel=${reg.counselReviewRequired}`);
  for (const r of reg.applicableRules) console.log(`  - [${r.jurisdiction}] ${r.title}: ${r.requirement} (${r.citation})`);
  for (const w of reg.warnings) console.log(`  ! ${w}`);
  console.log(`\nA10 AUDIT: primary=${usd(audit.primaryTotal)} independent=${usd(audit.independentAuditorTotal)} variance=$${audit.recalculationVariance} releaseBlocked=${audit.releaseBlocked}`);
  for (const f of audit.findings) console.log(`  [${f.status.toUpperCase()}/${f.severity}] ${f.checkName}: ${f.message}`);
  if (mfRollup) {
    console.log(`\n${mfRollup.edition.label.toUpperCase()} STRUCTURE (${mfRollup.edition.sectionCount.toLocaleString()} numbers in list):`);
    for (const d of mfRollup.divisions) {
      console.log(`  Division ${d.number} ${d.title.padEnd(40)} ${usd(d.subtotal).padStart(14)}  ${pct(d.sharePct).padStart(6)}`);
      for (const s of d.sections) console.log(`    ${s.number}  ${s.title.padEnd(46)} ${usd(s.subtotal).padStart(14)}  ${s.itemCount} line${s.itemCount === 1 ? "" : "s"}`);
    }
    const c = mfRollup.counts;
    console.log(`  Reporting codes (including provisional section splits): ${c.exact} exact, ${c.division_placeholder} division-level allowances, ${c.rolled_up} rolled up, ${c.unrecognized} unrecognized, ${c.malformed} malformed`);
  }
  console.log(`\nWrote ${wbPath}\nWrote ${jsonPath}${mfPaths.map((x) => `\nWrote ${x}`).join("")}`);
}

main();
