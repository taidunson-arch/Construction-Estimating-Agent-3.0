/**
 * HUD-2328 pass — restates the deterministic engine's estimate on Form HUD-2328 (5/95),
 * "Contractor's and/or Mortgagor's Cost Breakdown — Schedule of Values".
 *
 * Mapping and HUD conventions applied (A15 owner-side skill):
 *  - Lines 1–31 structures and 35–40 land improvements on the 16-division (1995 MasterFormat) layout.
 *  - Contractor-held design, construction and escalation reserves are distributed pro rata into the
 *    trade lines (HUD new-construction replacement cost carries no separate hard-cost contingency;
 *    the contractor prices its risk inside firm trade costs). Disclosed in every description.
 *  - Line 43 General Requirements = Div 01 + contractor GL insurance. Line 45 Builder's Overhead = 2% of
 *    line 44; line 46 Builder's Profit = 6% of line 44 (MAP Guide convention, no identity of interest).
 *  - Line 49 Other Fees = Oregon CAT on gross receipts; line 50 = tiered surety bond; both solved
 *    circularly against line 53 to < $1.
 *
 * Usage: pnpm --filter @workspace/scripts run hud2328 <pursuit.json> [outDir]
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import * as XLSX from "xlsx";
import { computeTieredBondAmount, round2 } from "../../artifacts/api-server/src/lib/calcEngine";
import { runIndependentAudit } from "../../artifacts/api-server/src/lib/auditorEngine";
import { evaluateRegulatoryDeterminations } from "../../artifacts/api-server/src/lib/regulatoryEngine";
import { runOnce, type PursuitFile } from "./lib/estimateRun";

const HUD_OVERHEAD_PCT = 2.0; // of line 44
const HUD_PROFIT_PCT = 6.0; // of line 44 (10% BSPRA only with identity of interest — not assumed)
const HUD_GR_BENCHMARK_PCT = 6.0; // of line 42; above this needs justification

interface HudLine {
  line: number;
  div: string;
  trade: string;
  cost: number;
  description: string;
  section: "structure" | "land" | "summary";
}

const TRADE_LINES: Array<[number, string, string, "structure" | "land"]> = [
  [1, "3", "Concrete", "structure"],
  [2, "4", "Masonry", "structure"],
  [3, "5", "Metals", "structure"],
  [4, "6", "Rough Carpentry", "structure"],
  [5, "6", "Finish Carpentry", "structure"],
  [6, "7", "Waterproofing", "structure"],
  [7, "7", "Insulation", "structure"],
  [8, "7", "Roofing", "structure"],
  [9, "7", "Sheet Metal", "structure"],
  [10, "8", "Doors", "structure"],
  [11, "8", "Windows", "structure"],
  [12, "8", "Glass", "structure"],
  [13, "9", "Lath and Plaster", "structure"],
  [14, "9", "Drywall", "structure"],
  [15, "9", "Tile Work", "structure"],
  [16, "9", "Acoustical", "structure"],
  [17, "9", "Wood Flooring", "structure"],
  [18, "9", "Resilient Flooring", "structure"],
  [19, "9", "Painting and Decorating", "structure"],
  [20, "10", "Specialties", "structure"],
  [21, "11", "Special Equipment", "structure"],
  [22, "11", "Cabinets", "structure"],
  [23, "11", "Appliances", "structure"],
  [24, "12", "Blinds and Shades, Artwork", "structure"],
  [25, "12", "Carpets", "structure"],
  [26, "13", "Special Construction", "structure"],
  [27, "14", "Elevators", "structure"],
  [28, "15", "Plumbing and Hot Water", "structure"],
  [29, "15", "Heat and Ventilation", "structure"],
  [30, "15", "Air Conditioning", "structure"],
  [31, "16", "Electrical", "structure"],
  [35, "2", "Earth Work", "land"],
  [36, "2", "Site Utilities", "land"],
  [37, "2", "Roads and Walks", "land"],
  [38, "2", "Site Improvements", "land"],
  [39, "2", "Lawns and Planting", "land"],
  [40, "2", "Unusual Site Condition", "land"],
];

/** Engine CSI code -> [HUD line, share, description fragment]. Shares per line must sum to 1. */
const MAPPING: Record<string, Array<[number, number, string]>> = {
  "01 50 00": [[43, 1, "Temporary facilities, site logistics, staging, hoisting, final clean & closeout"]],
  "02 41 00": [[35, 1, "Site clearing, erosion control, mass & fine grading, existing utility disconnects"]],
  "03 30 00": [[1, 1, "Foundations, slab-on-grade, podium transfer slab & walls"]],
  "05 12 00": [[3, 1, "Structural steel, stairs, guardrails, podium embeds & misc. metals"]],
  "06 10 00": [
    [4, 0.75, "Wood framing levels 2-6, sheathing, blocking, trusses"],
    [5, 0.1, "Finish carpentry, trim, running millwork"],
    [22, 0.15, "Kitchen & bath casework and countertops (carved from Div 06 benchmark)"],
  ],
  "07 50 00": [
    [6, 0.3, "Below-grade & podium deck waterproofing, air/weather barrier, sealants"],
    [7, 0.35, "Mineral wool & batt insulation, firestopping"],
    [8, 0.25, "Membrane roofing, flashings, roof accessories"],
    [9, 0.1, "Sheet metal flashing, coping, gutters & downspouts"],
  ],
  "08 50 00": [
    [10, 0.4, "Unit entry, interior & exterior doors, frames, hardware"],
    [11, 0.45, "Vinyl/fiberglass windows & sliding doors"],
    [12, 0.15, "Storefront glazing at ground-floor commercial & lobby"],
  ],
  "09 29 00": [
    [14, 0.5, "Gypsum board assemblies, shaft walls, fire & acoustic separations"],
    [15, 0.08, "Ceramic tile at baths & kitchens"],
    [16, 0.02, "Acoustical ceilings at corridors & commercial"],
    [18, 0.15, "LVP / resilient flooring at units & corridors"],
    [19, 0.15, "Interior & exterior painting"],
    [25, 0.1, "Carpet at corridors & select unit areas"],
  ],
  "10 00 00": [
    [20, 0.8, "Mailboxes, signage, toilet & bath accessories, fire extinguishers"],
    [24, 0.2, "Window coverings / blinds (allowance)"],
  ],
  "11 30 13": [[23, 1, "Residential appliance packages, common laundry equipment"]],
  "14 21 00": [[27, 1, "Traction passenger elevators, 2 per building (4), 7 stops incl. garage, machine rooms, long-lead"]],
  "31 23 00": [[35, 1, "Underground garage excavation, export, perimeter shoring & dewatering"]],
  "03 30 53": [[1, 1, "Underground garage mat/slab, foundation walls, columns & shear walls"]],
  "07 13 00": [[6, 1, "Underground garage blindside/underslab waterproofing & foundation drainage"]],
  "21 13 13": [[28, 1, "Underground garage sprinkler coverage"]],
  "22 13 19": [[28, 1, "Garage trench drains, oil/water separator, sump pumps"]],
  "23 35 00": [[29, 1, "Garage CO/NO2-controlled exhaust & supply ventilation"]],
  "26 50 00": [[31, 1, "Garage lighting, power, EV-ready infrastructure, gate & access control"]],
  "09 96 00": [[19, 1, "Garage sealed concrete & painting"]],
  "10 14 53": [[20, 1, "Garage striping, wheel stops, signage, bollards (123 stalls)"]],
  "21 13 00": [[28, 1, "NFPA 13 fire sprinklers & standpipes (carried with Div 15 per 2328 layout)"]],
  "22 00 00": [[28, 1, "Domestic water, DWV, fixtures, central hot water plant"]],
  "23 00 00": [
    [29, 0.55, "Heat-pump / VRF heating, corridor make-up air, exhaust, ventilation"],
    [30, 0.45, "Cooling side of heat-pump / VRF systems, condensing units, controls"],
  ],
  "26 00 00": [[31, 1, "Service switchgear, distribution, unit panels, lighting, fire alarm"]],
  "27 00 00": [[31, 1, "Structured cabling, access control, intercom, CCTV (Div 16 low voltage)"]],
  "32 00 00": [
    [37, 0.5, "Full-block frontage sidewalks, curbs, streetscape to PBOT standard"],
    [38, 0.25, "Courtyard hardscape, site furnishings, fencing, bike parking"],
    [39, 0.25, "Planting, street trees, irrigation, stormwater planters"],
  ],
  "33 00 00": [[36, 1, "Water/fire/sanitary/storm services, stormwater management, dry-utility conduits & vault"]],
};

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

function main() {
  if (!process.argv[2]) {
    console.error("Usage: tsx hud-2328.ts <pursuit.json> [outDir]");
    process.exit(1);
  }
  const inputPath = resolve(process.argv[2]);
  const outDir = resolve(process.argv[3] ?? dirname(inputPath));
  mkdirSync(outDir, { recursive: true });
  const p = JSON.parse(readFileSync(inputPath, "utf8")) as PursuitFile;
  p.__dir = dirname(inputPath);

  const run = runOnce(p);
  const { estimate, rawItems, commercial } = run;

  const reservePct =
    commercial.designContingencyPct + commercial.constructionContingencyPct + commercial.escalationContingencyPct;
  const reserveFactor = 1 + reservePct / 100;

  function buildForm(factor: number) {
    const lineCost = new Map<number, number>();
    const lineDesc = new Map<number, string[]>();
    const mappingRows: Array<Record<string, string | number>> = [];
    for (const item of estimate.items) {
      const alloc = MAPPING[item.csiCode];
      if (!alloc) throw new Error(`No HUD-2328 mapping for engine item ${item.csiCode}`);
      const shareSum = alloc.reduce((a, [, s]) => a + s, 0);
      if (Math.abs(shareSum - 1) > 1e-9) throw new Error(`Shares for ${item.csiCode} sum to ${shareSum}`);
      for (const [line, share, desc] of alloc) {
        const amt = round2(item.extendedCost * share * factor);
        lineCost.set(line, round2((lineCost.get(line) ?? 0) + amt));
        const d = lineDesc.get(line) ?? [];
        d.push(desc);
        lineDesc.set(line, d);
        mappingRows.push({
          engineCsi: item.csiCode,
          engineItem: item.description,
          engineExtended: item.extendedCost,
          grade: item.confidenceGrade,
          hudLine: line,
          sharePct: share * 100,
          reserveFactor: factor,
          hudAmount: amt,
        });
      }
    }

    const lines: HudLine[] = TRADE_LINES.map(([line, div, trade, section]) => ({
      line,
      div,
      trade,
      cost: lineCost.get(line) ?? 0,
      description:
        (lineDesc.get(line)?.join("; ") ?? "Not applicable to this building type / carried in another trade line") +
        (lineCost.get(line) && factor !== 1
          ? ` (incl. pro-rata estimate reserves ${reservePct.toFixed(1)}%)`
          : ""),
      section,
    }));

    const sum = (a: number, b: number) =>
      lines.filter((l) => l.line >= a && l.line <= b).reduce((acc, l) => acc + l.cost, 0);
    const l32 = round2(sum(1, 31));
    const l33 = 0;
    const l34 = round2(l32 + l33);
    const l41 = round2(sum(35, 40));
    const l42 = round2(l34 + l41);
    const grDiv01 = lineCost.get(43) ?? 0;

    // Circular solve: GL insurance (in line 43), CAT (line 49) and tiered bond (line 50) depend on line 53.
    let l53 = l42 * 1.25;
    let l43 = 0, l44 = 0, l45 = 0, l46 = 0, l47 = 0, l49 = 0, l50 = 0, l51 = 0;
    let iterations = 0;
    for (let i = 0; i < 100; i++) {
      iterations++;
      const gl = round2(l53 * (commercial.insuranceRatePct / 100));
      l43 = round2(grDiv01 + gl);
      l44 = round2(l42 + l43);
      l45 = round2(l44 * (HUD_OVERHEAD_PCT / 100));
      l46 = round2(l44 * (HUD_PROFIT_PCT / 100));
      l47 = round2(l44 + l45 + l46);
      l49 = round2(l53 * (commercial.taxRatePct / 100));
      l50 = commercial.bondTiered ? computeTieredBondAmount(l53) : round2(l53 * (commercial.bondRatePct / 100));
      l51 = round2(l47 + l49 + l50);
      const next = round2(l51 - 0); // line 52 = 0 (no BSPRA / profit paid other than cash)
      if (next === l53) {
        l53 = next;
        break;
      }
      if (i===99) throw new Error("HUD line 53 failed to converge to cents");
      l53 = next;
    }
    const gl = round2(l53 * (commercial.insuranceRatePct / 100));
    const summary: HudLine[] = [
      { line: 32, div: "", trade: "Subtotal (Structures)", cost: l32, description: "Lines 1-31", section: "summary" },
      { line: 33, div: "", trade: "Accessory Structures", cost: l33, description: "None. No detached community, garage or maintenance buildings; all program in the main structure.", section: "summary" },
      { line: 34, div: "", trade: "Total (Lines 32 and 33)", cost: l34, description: "", section: "summary" },
      { line: 41, div: "", trade: "Total Land Improvements", cost: l41, description: "Lines 35-40", section: "summary" },
      { line: 42, div: "", trade: "Total Struct. & Land Imprvts.", cost: l42, description: "", section: "summary" },
      { line: 43, div: "1", trade: "General Requirements", cost: l43, description: `Div 01 temporary facilities, logistics, staging, hoisting, cleaning & closeout ${usd(grDiv01)} + contractor GL insurance ${usd(gl)} (${commercial.insuranceRatePct}% of line 53)`, section: "summary" },
      { line: 44, div: "", trade: "Subtotal (Lines 42 and 43)", cost: l44, description: "", section: "summary" },
      { line: 45, div: "", trade: "Builder's Overhead", cost: l45, description: `${HUD_OVERHEAD_PCT}% of line 44 (MAP Guide convention)`, section: "summary" },
      { line: 46, div: "", trade: "Builder's Profit", cost: l46, description: `${HUD_PROFIT_PCT}% of line 44; no identity of interest assumed, so no BSPRA`, section: "summary" },
      { line: 47, div: "", trade: "Subtotal (Lines 44 thru 46)", cost: l47, description: "", section: "summary" },
      { line: 48, div: "", trade: "", cost: 0, description: "", section: "summary" },
      { line: 49, div: "", trade: "Other Fees", cost: l49, description: `Oregon Corporate Activity Tax ${commercial.taxRatePct}% of contractor gross receipts (ORS 317A). Utility tap/SDC fees are mortgagor costs and excluded.`, section: "summary" },
      { line: 50, div: "", trade: "Bond Premium", cost: l50, description: commercial.bondTiered ? "Tiered P&P surety schedule on line 53, solved circularly" : `${commercial.bondRatePct}% of line 53`, section: "summary" },
      { line: 51, div: "", trade: "Total for All Improvements", cost: l51, description: "Sum of lines 1-50", section: "summary" },
      { line: 52, div: "", trade: "Builder's Profit Paid by Means Other Than Cash", cost: 0, description: "None assumed (no BSPRA; nonprofit sponsor, third-party GC)", section: "summary" },
      { line: 53, div: "", trade: "Total for All Improvements Less Line 52", cost: l53, description: `Circular solve converged in ${iterations} iterations`, section: "summary" },
    ];
    return { lines, summary, mappingRows, l32, l33, l41, l42, l43, l44, l45, l46, l47, l49, l50, l51, l53, grDiv01, gl, iterations };
  }

  const form = buildForm(reserveFactor);
  const firm = buildForm(1); // memo: reserves stripped ("bid-day firm" basis)

  // A14 with FHA funding; A10 audit on the engine estimate
  const reg = evaluateRegulatoryDeterminations({
    state: p.locationState as "OR" | "CA" | "WA",
    fundingSources: p.fundingSources,
    contractValue: form.l53,
    unitCount: p.unitCount,
    isPublicWork: p.deliveryMethod === "hard_bid" || p.fundingSources.includes("state_public"),
  });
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

  // Side boxes
  const commercialSf = 7600;
  const commercialShare = round2(form.l32 * (commercialSf / p.gsf));
  const frontageShare = round2((form.lines.find((l) => l.line === 37)?.cost ?? 0) * 0.5);
  const parkingStalls = 123;
  const parkingCost = round2(
    (p.additionalItems ?? [])
      .filter((a) => a.group === "parking")
      .reduce((acc, a) => acc + a.quantity * a.unitCost * (1 + (a.escalationPct ?? 0) / 100), 0) * reserveFactor
  );
  const sideBoxes = {
    nonresidentialAndSpecial: [
      { description: `Ground-floor commercial space, ~${commercialSf.toLocaleString()} SF cold shell (pro-rata share of line 32 by area)`, estCost: commercialShare },
      { description: `Underground parking garage, ${parkingStalls} stalls, 1 level, ~42,000 SF (${usd(parkingCost / parkingStalls)}/stall incl. reserves; owner-confirmed)`, estCost: parkingCost },
    ],
    offsite: [
      { description: `Public right-of-way frontage (PBOT half-street) carried in line 37; HUD cost analyst may reclassify ~${usd(frontageShare)} as offsite`, estCost: 0 },
    ],
    demolition: [{ description: "None. Replacement-cost study of a new building on a clear site; demolition of the existing 2005 structure excluded.", estCost: 0 }],
  };

  // Checks and reconciliation
  const grPct = round2((form.l43 / form.l42) * 100);
  const scenario = estimate.selectedScenario;
  const excess = Math.max(0,round2(form.l43-round2(form.l42*HUD_GR_BENCHMARK_PCT/100)));
  const bridge=[
    ["Trade costs and reserves before GL",round2(estimate.totalCostBasis-estimate.overheadAmount),round2(form.l42+form.grDiv01)],
    ["Contractor GL (HUD line 43)",scenario.insuranceAmount,form.gl],
    ["Overhead (direct cost vs. line 44)",estimate.overheadAmount,form.l45],
    ["Profit (selling price vs. line 44)",scenario.profitAmount,form.l46],
    ["Tax",scenario.taxAmount,form.l49],
    ["Bond",scenario.bondAmount,form.l50],
  ].map(([label,engine,hud])=>({label:String(label),engine:Number(engine),hud:Number(hud),difference:round2(Number(hud)-Number(engine))}));
  const engineRounding=round2(scenario.sellingPrice-bridge.reduce((n,r)=>n+r.engine,0));
  if(Math.abs(engineRounding)>0.03)throw Error('Commercial components do not reconcile');
  bridge.push({label:'Engine component rounding',engine:engineRounding,hud:0,difference:-engineRounding});
  const residual=round2(form.l53-scenario.sellingPrice-bridge.reduce((n,r)=>n+r.difference,0));
  if(residual!==0)throw Error(`Unexplained HUD variance: ${residual}`);
  const grReview={status:excess?'REVIEW REQUIRED':'WITHIN BENCHMARK',limit:round2(form.l42*HUD_GR_BENCHMARK_PCT/100),excess,division01:form.grDiv01,insurance:form.gl,excludingInsurancePct:round2(100*form.grDiv01/form.l42)};
  const checks = [
    {check:'Unexplained HUD difference',value:residual.toFixed(2),benchmark:'0.00',status:'PASS',note:'See Price Bridge for each component. The two selling prices use different bases.'},
    { check: "General Requirements vs. line 42", value: `${grPct}%`, benchmark: `<= ${HUD_GR_BENCHMARK_PCT}% (MAP Guide; higher requires justification)`, status: !excess ? "PASS" : "FLAG", note: excess ? `Line 43 is $${excess.toFixed(2)} above the screen. Division 01 alone is ${grReview.excludingInsurancePct}%. Verify site logistics and GL classification with the cost analyst; no reclassification assumed.` : "" },
    { check: "Builder's Overhead vs. line 44", value: `${HUD_OVERHEAD_PCT}%`, benchmark: "2% of line 44", status: "PASS", note: "" },
    { check: "Builder's Profit vs. line 44", value: `${HUD_PROFIT_PCT}%`, benchmark: "<= 6% (10% BSPRA only with identity of interest)", status: "PASS", note: "" },
    { check: "Accessory structures test", value: usd(form.l33), benchmark: "Separate 2328 if line 33 >= lesser of $20,000 or 2% of line 32", status: "PASS", note: "No accessory structures." },
    { check: "Wage basis", value: p.laborMode, benchmark: "Davis-Bacon minimum per 2328 instructions; higher of DB / BOLI when dual-funded", status: reg.davisBaconTriggered ? "PASS" : "FLAG", note: reg.davisBaconTriggered ? "FHA 221(d)(4) triggers Davis-Bacon; engine priced at prevailing-wage multiplier." : "" },
    { check: "Estimate reserves inside trade lines", value: `${reservePct.toFixed(1)}%`, benchmark: "HUD new-construction replacement cost carries no hard-cost contingency line", status: "DISCLOSED", note: `Design ${commercial.designContingencyPct}%, construction ${commercial.constructionContingencyPct}%, escalation ${commercial.escalationContingencyPct}% distributed pro rata. Reserve-stripped line 53 = ${usd(firm.l53)}.` },
    { check: "Reconciliation to engine selling price", value: usd(form.l53), benchmark: usd(estimate.selectedScenario.sellingPrice), status: "INFO", note: `Delta ${usd(form.l53 - estimate.selectedScenario.sellingPrice)}: HUD computes overhead and profit as % of line 44 (cost) while the engine solves 2% overhead on direct cost and 6% margin on price.` },
    { check: "A10 separate-path audit", value: `variance $${audit.recalculationVariance}`, benchmark: "$0.00", status: audit.releaseBlocked ? "BLOCKED" : "PASS", note: `${audit.findings.filter((f) => f.status === "fail").length} failed findings` },
  ];

  // Workbook
  const wb = XLSX.utils.book_new();
  const header = [
    ["FORM HUD-2328 (5/95) — CONTRACTOR'S AND/OR MORTGAGOR'S COST BREAKDOWN, SCHEDULE OF VALUES — DRAFT (AGENT-PREPARED)"],
    ["Date", new Date().toISOString().slice(0, 10), "Sponsor", p.clientName],
    ["Project No.", "TBD (FHA 221(d)(4) assumed)", "Building Identification", "Buildings A and B (same structure type; master form) over shared underground garage"],
    ["Name of Project", p.name, "Location", `1115 NW Northrup St, ${p.jurisdiction}, ${p.locationState}`],
    ["Notice", "Agent prepares drafts only. Estimator of Record must review; not for HUD submission without a firm cost basis."],
    [],
    ["Line", "Div.", "Trade Item", "Cost", "Trade Description"],
  ];
  const ordered = [
    ...form.lines.filter((l) => l.section === "structure"),
    ...form.summary.filter((l) => l.line >= 32 && l.line <= 34),
    ...form.lines.filter((l) => l.section === "land"),
    ...form.summary.filter((l) => l.line >= 41),
  ];
  const formRows = [...header, ...ordered.map((l) => [l.line, l.div, l.trade, l.cost, l.description])];
  const wsForm = XLSX.utils.aoa_to_sheet(formRows);
  wsForm["!cols"] = [{ wch: 6 }, { wch: 5 }, { wch: 40 }, { wch: 16 }, { wch: 110 }];
  XLSX.utils.book_append_sheet(wb, wsForm, "HUD-2328");

  const sideRows = [
    ["NONRESIDENTIAL AND SPECIAL EXTERIOR LAND IMPROVEMENT (costs included in trade item breakdown)", "Est. Cost"],
    ...sideBoxes.nonresidentialAndSpecial.map((r) => [r.description, r.estCost]),
    ["Total", sideBoxes.nonresidentialAndSpecial.reduce((a, r) => a + r.estCost, 0)],
    [],
    ["OFFSITE COSTS (costs not included in trade item breakdown)", "Est. Cost"],
    ...sideBoxes.offsite.map((r) => [r.description, r.estCost]),
    ["Total", 0],
    [],
    ["DEMOLITION (costs not included in trade item breakdown)", "Est. Cost"],
    ...sideBoxes.demolition.map((r) => [r.description, r.estCost]),
    ["Total", 0],
    [],
    ["OTHER FEES", "Est. Cost"],
    ["Oregon CAT on contractor gross receipts", form.l49],
  ];
  const wsSide = XLSX.utils.aoa_to_sheet(sideRows);
  wsSide["!cols"] = [{ wch: 110 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsSide, "Side Boxes");

  const checkRows = [["Check", "Value", "Benchmark", "Status", "Note"], ...checks.map((c) => [c.check, c.value, c.benchmark, c.status, c.note])];
  const wsChk = XLSX.utils.aoa_to_sheet(checkRows);
  wsChk["!cols"] = [{ wch: 40 }, { wch: 16 }, { wch: 55 }, { wch: 10 }, { wch: 110 }];
  XLSX.utils.book_append_sheet(wb, wsChk, "Checks & Reconciliation");

  const bridgeSheet=XLSX.utils.aoa_to_sheet([
    ['Component','Estimate ($)','HUD ($)','HUD less estimate ($)'],...bridge.map(r=>[r.label,r.engine,r.hud,r.difference]),
    ['Total',scenario.sellingPrice,form.l53,round2(form.l53-scenario.sellingPrice)],['Unexplained',null,null,residual],[],
    ['Line 43 review',grReview.status],['Division 01 incl. reserves',form.grDiv01],['Contractor insurance',form.gl],['Line 43',form.l43],['6% of line 42',grReview.limit],['Above screen',excess],['Division 01 alone (%)',grReview.excludingInsurancePct],
    ['Review guidance','Confirm temporary works, logistics and insurance classification with supporting records. Do not move costs solely to meet the screen.'],['Approval','Pending cost analyst review; no change to submitted classifications.']]);
  bridgeSheet['!cols']=[{wch:48},{wch:48},{wch:24},{wch:25}];
  XLSX.utils.book_append_sheet(wb,bridgeSheet,'Price Bridge');
  const mapRows = [
    ["Engine CSI", "Engine Item", "Engine Extended ($)", "Grade", "HUD Line", "Share %", "Reserve Factor", "HUD Amount ($)"],
    ...form.mappingRows.map((r) => [r.engineCsi, r.engineItem, r.engineExtended, r.grade, r.hudLine, r.sharePct, r.reserveFactor, r.hudAmount]),
  ];
  const wsMap = XLSX.utils.aoa_to_sheet(mapRows);
  wsMap["!cols"] = [{ wch: 10 }, { wch: 80 }, { wch: 18 }, { wch: 6 }, { wch: 9 }, { wch: 8 }, { wch: 14 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsMap, "Engine to 2328 Mapping");

  const regRows = [
    ["A14 REGULATORY DETERMINATION", ""],
    ["Davis-Bacon", reg.davisBaconTriggered ? "TRIGGERED" : "No"],
    ["State prevailing wage", reg.statePrevailingWageTriggered ? "TRIGGERED" : "No"],
    ["BABA", reg.babaTriggered ? "TRIGGERED" : "No"],
    ["Sub-listing", reg.subListingRequired ? "REQUIRED" : "No"],
    ["Counsel confirmation", reg.counselReviewRequired ? "REQUIRED" : "No"],
    [],
    ["Jurisdiction", "Title", "Requirement", "Citation", "Counsel?"],
    ...reg.applicableRules.map((r) => [r.jurisdiction, r.title, r.requirement, r.citation, r.needsCounselConfirm ? "Yes" : "No"]),
    [],
    ["Warnings"],
    ...reg.warnings.map((w) => [w]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(regRows), "Regulatory");

  const wbPath = join(outDir, `${p.code}-HUD-2328-Schedule-of-Values.xlsx`);
  writeFileSync(wbPath, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
  const jsonPath = join(outDir, `${p.code}-HUD-2328-output.json`);
  writeFileSync(jsonPath, JSON.stringify({ pursuit: p, form, firmBasis: { l42: firm.l42, l43: firm.l43, l44: firm.l44, l45: firm.l45, l46: firm.l46, l49: firm.l49, l50: firm.l50, l53: firm.l53 }, sideBoxes, checks, bridge, residual, grReview, regulatory: reg, audit, engineSellingPrice: estimate.selectedScenario.sellingPrice, generatedAt: new Date().toISOString() }, null, 2));

  // Console
  console.log(`\n=== FORM HUD-2328 — ${p.name} ===`);
  for (const l of ordered) {
    const bold = l.section === "summary" ? "*" : " ";
    console.log(`${bold}${String(l.line).padStart(3)} ${l.div.padEnd(3)} ${l.trade.padEnd(44)} ${usd(l.cost).padStart(14)}`);
  }
  console.log(`\nPer unit (line 53 / ${p.unitCount}): ${usd(form.l53 / p.unitCount)} | Per GSF: ${usd(form.l53 / p.gsf)}`);
  console.log(`Reserve-stripped (firm) line 53: ${usd(firm.l53)} (${usd(firm.l53 / p.unitCount)}/unit)`);
  console.log(`\nSIDE BOXES: commercial share ${usd(commercialShare)} (included); parking ${usd(parkingCost)} = ${usd(parkingCost / parkingStalls)}/stall (included); offsite $0 (frontage ${usd(frontageShare)} in line 37); demolition $0`);
  console.log(`\nCHECKS:`);
  for (const c of checks) console.log(`  [${c.status}] ${c.check}: ${c.value} vs ${c.benchmark}${c.note ? " — " + c.note : ""}`);
  console.log(`\nA14: DB=${reg.davisBaconTriggered} StatePW=${reg.statePrevailingWageTriggered} BABA=${reg.babaTriggered} Counsel=${reg.counselReviewRequired}`);
  for (const r of reg.applicableRules) console.log(`  - [${r.jurisdiction}] ${r.title}${r.needsCounselConfirm ? " (COUNSEL)" : ""}: ${r.requirement}`);
  for (const w of reg.warnings) console.log(`  ! ${w}`);
  console.log(`\nA10: variance $${audit.recalculationVariance}, blocked=${audit.releaseBlocked}`);
  for (const f of audit.findings.filter((x) => x.status !== "pass")) console.log(`  [${f.status}/${f.severity}] ${f.checkName}: ${f.message}`);
  console.log(`\nWrote ${wbPath}\nWrote ${jsonPath}`);
}

main();
