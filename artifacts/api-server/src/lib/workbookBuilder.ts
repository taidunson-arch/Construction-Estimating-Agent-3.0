import * as XLSX from "xlsx";
import { type ComputedEstimate } from "./calcEngine";
import { evaluateRegulatoryDeterminations } from "./regulatoryEngine";
import { type StoredAuditFinding } from "@workspace/db";
import {
  DEFAULT_EDITION,
  buildMasterFormatRollup,
  classifyCode,
  editionInfo,
  isEditionId,
  type MasterFormatEditionId,
  type MasterFormatRollup,
} from "@workspace/masterformat";

/** Which coding standard the exports are organised by. */
export type CodingStandard = "csi_division" | "masterformat";
export interface CodingOptions {
  standard: CodingStandard;
  edition: MasterFormatEditionId;
}
export const DEFAULT_CODING: CodingOptions = { standard: "csi_division", edition: DEFAULT_EDITION };

/**
 * Parse `?format=masterformat&edition=2018` style query options. Returns an error string when the
 * request names a standard or edition that is not available, so routes can answer 400.
 */
export function parseCodingOptions(query: { format?: unknown; edition?: unknown }): { coding: CodingOptions; error?: undefined } | { coding?: undefined; error: string } {
  const format = typeof query.format === "string" ? query.format.toLowerCase() : "";
  if (!format || format === "csi" || format === "csi_division") return { coding: DEFAULT_CODING };
  if (format !== "masterformat" && format !== "mf") return { error: `Unknown format "${query.format}". Use csi or masterformat.` };
  const edition = typeof query.edition === "string" && query.edition ? query.edition : DEFAULT_EDITION;
  if (!isEditionId(edition)) return { error: `Unknown MasterFormat edition "${edition}". Known editions: 2018, 2026.` };
  const info = editionInfo(edition);
  if (!info.loaded) return { error: `${info.label} is registered but its number list is not loaded. ${info.sourceNote}` };
  return { coding: { standard: "masterformat", edition } };
}

export function codingFileSuffix(coding: CodingOptions): string {
  return coding.standard === "masterformat" ? `_MasterFormat${coding.edition}` : "";
}

const tableText=(s:string)=>s.replace(/[\r\n|<>]/g," ");
const allocationNote = "Default shares are provisional Grade C. Approval covers reporting only, not the bid. These shares replace parent totals only in reporting. Do not add them to Estimate Detail. A10 checks original lines. Cross-division shares retain their original engine code.";
function allocations(mf: MasterFormatRollup) {
  return mf.divisions.flatMap(d => d.sections.flatMap(s => s.lines.flatMap(line =>
    line.allocation ? [{...line.allocation, grade:line.confidenceGrade, code:line.csiCode, scope:line.description, amount:line.extendedCost}] : []
  ))).sort((a,b)=>a.parentCode.localeCompare(b.parentCode) || a.code.localeCompare(b.code));
}

function masterFormatSheets(rollup: MasterFormatRollup): { structure: unknown[][]; check: unknown[][] } {
  const ed = rollup.edition;
  const split = allocations(rollup);
  const structure: unknown[][] = [
    [`${ed.label.toUpperCase()} STRUCTURE (DRAFT ONLY)`],
    ["Edition", ed.label, "Numbers in list", ed.sectionCount],
    ["Source", ed.sourceNote],
    ["Reading", "Division rows carry the division subtotal and share of direct cost. Section rows are the Level 2 titles each line reports under. Line rows show the coding status against the edition."],
    [],
    ["Number", "Title / Description", "Extended Cost ($)", "Share of Direct (%)", "Items", "Grade", "Coding Status", "Engine Code"],
  ];
  if (split.length) structure[4] = ["Section allocations", allocationNote];
  for (const d of rollup.divisions) {
    structure.push([`Division ${d.number}`, d.title, d.subtotal, d.sharePct, d.itemCount, "", "", ""]);
    for (const s of d.sections) {
      structure.push([s.number, s.title, s.subtotal, "", s.itemCount, "", s.level === 1 ? "division-level allowance" : "", ""]);
      for (const l of s.lines) {
        const c = l.classification;
        structure.push([c.code ?? c.input, `    ${l.description}${l.allocation ? ` (${l.allocation.approval ?? "Provisional"} · ${l.allocation.sharePct}%)` : ""}`, l.extendedCost, "", "", l.confidenceGrade ?? "", c.status, l.allocation?.parentCode ?? l.csiCode]);
      }
    }
  }
  structure.push([]);
  structure.push(["DIRECT COST SUBTOTAL", "", rollup.directCostSubtotal, 100, Object.values(rollup.counts).reduce((a,b)=>a+b,0), "", "", ""]);
  if (rollup.unplaced.length > 0) {
    structure.push([]);
    structure.push(["NOT PLACED IN ANY DIVISION"]);
    for (const l of rollup.unplaced) structure.push([l.csiCode, l.description, l.extendedCost, "", "", l.confidenceGrade ?? "", l.classification.status, l.csiCode]);
  }
  structure.push([]);
  structure.push(["CODING STATUS COUNTS", "exact", rollup.counts.exact, "division_placeholder", rollup.counts.division_placeholder, "rolled_up", rollup.counts.rolled_up, `unrecognized ${rollup.counts.unrecognized}, malformed ${rollup.counts.malformed}`]);

  const check: unknown[][] = [
    [`CODING CHECK AGAINST ${ed.label.toUpperCase()}`],
    ["Status meanings", "exact: number is in the list. division_placeholder: NN 00 00 allowance, acceptable at Class 5/4. rolled_up: number not listed, reported under its listed parent. unrecognized: no listed parent below the division. malformed: not a MasterFormat-shaped number."],
    [],
    ["ID", "Engine Code", "Report code", "Status", "Reports Under", "Section Title", "Description", "Extended Cost ($)", "Note"],
  ];
  for (const d of rollup.divisions) for (const s of d.sections) for (const l of s.lines) {
    const c = l.classification;
    check.push([l.id, l.allocation?.parentCode ?? l.csiCode, c.code ?? "", c.status, c.reportsUnder?.number ?? "", c.reportsUnder?.title ?? "", l.description, l.extendedCost, l.allocation ? `${l.allocation.approval ?? "Provisional"} ${l.allocation.sharePct}% of source line ${l.allocation.parentId} (Grade ${l.confidenceGrade})` : c.message]);
  }
  for (const l of rollup.unplaced) {
    const c = l.classification;
    check.push([l.id, l.allocation?.parentCode ?? l.csiCode, c.code ?? "", c.status, "", "", l.description, l.extendedCost, l.allocation ? `${l.allocation.approval ?? "Provisional"} ${l.allocation.sharePct}% of source line ${l.allocation.parentId} (Grade ${l.confidenceGrade})` : c.message]);
  }
  if (split.length) check[2] = ["Reporting codes", allocationNote];
  return { structure, check };
}

export interface WorkbookPursuitMeta {
  id: number;
  code: string;
  name: string;
  clientName: string;
  projectType: string;
  locationState: string;
  jurisdiction: string;
  gsf: number;
  unitCount: number;
  floorCount: number;
  estimateClass: string;
  deliveryMethod: string;
  fundingSources: string[];
  laborMode: string;
  stage: number;
  estimatorOfRecord: string;
  principalApprover: string;
  bidDate: string | null;
  scopeSummary: string | null;
}

/**
 * Section 18: Multi-sheet Excel Estimate Workbook (.xlsx)
 */
export function buildEstimateWorkbookBuffer(params: {
  pursuit: WorkbookPursuitMeta;
  estimate: ComputedEstimate;
  auditFindings: StoredAuditFinding[];
  gates: Array<{
    gateNumber: number;
    title: string;
    status: string;
    approvedBy: string | null;
    approvedAt: Date | null;
    notes: string | null;
  }>;
  coding?: CodingOptions;
}): Buffer {
  const { pursuit, estimate, auditFindings, gates } = params;
  const coding = params.coding ?? DEFAULT_CODING;
  const mf = coding.standard === "masterformat" ? buildMasterFormatRollup(estimate.items, coding.edition, pursuit.estimateClass) : null;
  const wb = XLSX.utils.book_new();

  // 1. Summary
  const summaryRows = [
    ["CONSTRUCTION ESTIMATING AGENT — ESTIMATE SUMMARY (DRAFT ONLY)"],
    ["Notice", "Agent prepares drafts only. Named Estimator of Record is accountable for release."],
    [],
    ["Pursuit Code", pursuit.code, "Estimate Version", `v${estimate.version}`],
    ["Project Name", pursuit.name, "Estimate Class", pursuit.estimateClass.toUpperCase()],
    ["Client", pursuit.clientName, "Delivery Method", pursuit.deliveryMethod.toUpperCase()],
    ["Location", `${pursuit.jurisdiction}, ${pursuit.locationState}`, "Project Type", pursuit.projectType],
    ["Gross SF", pursuit.gsf, "Units / Floors", `${pursuit.unitCount} units / ${pursuit.floorCount} floors`],
    ["Estimator of Record", pursuit.estimatorOfRecord, "Principal Approver", pursuit.principalApprover],
    ["Bid Date", pursuit.bidDate ?? "TBD", "Labor Mode", pursuit.laborMode],
    ["Coding Standard", mf ? mf.edition.label : "CSI division rollup (engine labels)", "", ""],
    [],
    ["COST SUMMARY", "AMOUNT ($)", "$/GSF", "$/UNIT"],
    ["Direct Cost Subtotal", estimate.directCostSubtotal, +(estimate.directCostSubtotal / Math.max(1, pursuit.gsf)).toFixed(2), pursuit.unitCount > 0 ? +(estimate.directCostSubtotal / pursuit.unitCount).toFixed(2) : 0],
    [`Overhead (${estimate.commercial.overheadPct}%)`, estimate.overheadAmount, "", ""],
    [`Design Contingency (${estimate.commercial.designContingencyPct}%)`, estimate.designContingencyAmount, "", ""],
    [`Construction Contingency (${estimate.commercial.constructionContingencyPct}%)`, estimate.constructionContingencyAmount, "", ""],
    [`Escalation Contingency (${estimate.commercial.escalationContingencyPct}%)`, estimate.escalationContingencyAmount, "", ""],
    ["Total Cost Basis", estimate.totalCostBasis, "", ""],
    [`Bond (${estimate.commercial.bondTiered ? "Tiered" : estimate.commercial.bondRatePct + "%"})`, estimate.selectedScenario.bondAmount, "", ""],
    [`General Liability (${estimate.commercial.insuranceRatePct}%)`, estimate.selectedScenario.insuranceAmount, "", ""],
    [`Tax (${estimate.commercial.taxRatePct}%)`, estimate.selectedScenario.taxAmount, "", ""],
    [`Profit (${estimate.commercial.marginPct}% Margin)`, estimate.selectedScenario.profitAmount, "", ""],
    ["SELECTED SELLING PRICE", estimate.selectedScenario.sellingPrice, estimate.selectedScenario.pricePerGsf, estimate.selectedScenario.pricePerUnit],
    ...(estimate.ownerContingencyAmount
      ? [
          [],
          ["OWNER BUDGET (owner contingency is not part of the price)", "AMOUNT ($)"],
          ["Contract price", estimate.selectedScenario.sellingPrice],
          [`Owner contingency (${estimate.commercial.ownerContingencyPct}%)`, estimate.ownerContingencyAmount],
          ["Owner budget", estimate.ownerBudgetTotal],
        ]
      : []),
    ...(estimate.gmpBreakdown
      ? [
          [],
          ["GUARANTEED MAXIMUM PRICE", "AMOUNT ($)"],
          ["Cost of work", estimate.gmpBreakdown.costOfWork],
          ["General requirements (Div 01)", estimate.gmpBreakdown.generalRequirements],
          ["Contingency", estimate.gmpBreakdown.contingency],
          ["Fee (overhead and margin)", estimate.gmpBreakdown.fee],
          ["Bond, insurance and tax", estimate.gmpBreakdown.bondInsuranceTax],
          ["Guaranteed maximum price", estimate.gmpBreakdown.guaranteedMaximumPrice],
        ]
      : []),
    [],
    ["AACE 56R-08 INDICATIVE RANGE", estimate.indicativeRange.standard],
    [`Low (${estimate.indicativeRange.lowPct}%)`, estimate.indicativeRange.lowAmount],
    [`High (+${estimate.indicativeRange.highPct}%)`, estimate.indicativeRange.highAmount],
    [],
    ["DIVISION ROLLUPS", "SUBTOTAL ($)", "SHARE (%)", "LINE ITEMS"],
    ...(mf
      ? mf.divisions.map((d) => [`Division ${d.number} - ${d.title}`, d.subtotal, d.sharePct, d.itemCount])
      : estimate.divisionRollups.map((d) => [d.csiDivision, d.subtotal, d.sharePct, d.itemCount])),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), "Summary");

  // 1b. MasterFormat structure and coding check (only when the export is organised by MasterFormat)
  if (mf) {
    const sheets = masterFormatSheets(mf);
    const addSheet = (name:string, rows:unknown[][], widths:number[]) => {
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      sheet["!cols"] = widths.map(wch => ({wch}));
      XLSX.utils.book_append_sheet(wb,sheet,name);
    };
    addSheet(`MasterFormat ${mf.edition.id}`,sheets.structure,[24,78,21,23,12,14,24,22]);
    addSheet("Coding Check",sheets.check,[18,16,16,24,18,52,68,22,68]);
    const split = allocations(mf);
    for (const [name, divisions] of [
      ["MEP Allocations", ["22", "23", "26"]],
      ["Other Allocations", ["10", "27", "32", "33"]],
    ] as const) {
      const group = split.filter(a => divisions.some(div => a.parentCode.startsWith(div)));
      if (!group.length) continue;
      const rows:unknown[][] = [[`${name.toUpperCase()} · DRAFT · DIVISIONS ${divisions.join(", ")}`],[allocationNote],
        ["Parent ID","Engine code","Parent cost ($)","Reporting code","Provisional scope","Share (%)","Allocated ($)","Grade","Status","Evidence"]];
      for (const parent of estimate.items) {
        const children = group.filter(a=>a.parentId===parent.id);
        if (!children.length) continue;
        children.forEach((a,i)=>rows.push([a.parentId,a.parentCode,i===0?a.parentCost:null,a.code,a.scope,a.sharePct,a.amount,a.grade,a.approval ?? "Provisional",a.evidence ?? ""]));
      }
      addSheet(name,rows,[20,16,21,19,54,15,19,10,42,52]);
    }
  }

  // 2. Inputs
  const inputsRows = [
    ["Parameter", "Value", "Notes"],
    ["Overhead (%)", estimate.commercial.overheadPct, "Applied to Direct Cost Subtotal"],
    ["Target Margin (%)", estimate.commercial.marginPct, "Profit / Selling Price (Section 16)"],
    ["Bond Rate (%)", estimate.commercial.bondRatePct, estimate.commercial.bondTiered ? "Tiered iterative schedule active" : "Flat circular rate"],
    ["General Liability (%)", estimate.commercial.insuranceRatePct, "Solved circularly on contract price"],
    ["Gross Receipts / CAT Tax (%)", estimate.commercial.taxRatePct, "Solved circularly on contract price"],
    ["Design Contingency (%)", estimate.commercial.designContingencyPct, "Separate from construction contingency"],
    ["Construction Contingency (%)", estimate.commercial.constructionContingencyPct, "Contractor contingency"],
    ["Escalation Contingency (%)", estimate.commercial.escalationContingencyPct, "Reserve beyond trade escalation"],
    ["Owner Contingency (%)", estimate.commercial.ownerContingencyPct, "Shown separately for Owner-Side budgets"],
    ["GMP Mode", estimate.commercial.gmpMode ? "Yes" : "No", "Separates GC vs. GR and fee on changes"],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(inputsRows), "Inputs");

  // 3. Scenarios
  const scenarioRows = [
    ["Margin (%)", "Equiv Markup (%)", "Cost Basis ($)", "Bond ($)", "Insurance ($)", "Tax ($)", "Profit ($)", "Selling Price ($)", "$/GSF", "$/Unit", "Solver Iterations"],
    ...estimate.scenarios.map((s) => [
      s.marginPct,
      s.equivalentMarkupPct,
      s.costBasis,
      s.bondAmount,
      s.insuranceAmount,
      s.taxAmount,
      s.profitAmount,
      s.sellingPrice,
      s.pricePerGsf,
      s.pricePerUnit,
      s.iterations,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(scenarioRows), "Scenarios");

  // 4. Estimate Detail
  const detailRows = [
    ["ID", "CSI Division", "CSI Code", ...(mf ? [`${mf.edition.label} Section`, "Coding Status"] : []), "Description", "Quantity", "Unit", "Unit Cost ($)", "Escalation (%)", "Extended Cost ($)", "Confidence Grade", "AI Unconfirmed", "Quote Valid Until", "Source Reference"],
    ...estimate.items.map((i) => [
      i.id,
      i.csiDivision,
      i.csiCode,
      ...(mf
        ? (() => {
            const c = classifyCode(i.csiCode, coding.edition, i.csiDivision);
            return [c.reportsUnder ? `${c.reportsUnder.number} ${c.reportsUnder.title}` : "", c.status];
          })()
        : []),
      i.description,
      i.quantity,
      i.unit,
      i.unitCost,
      i.escalationPct,
      i.extendedCost,
      i.confidenceGrade,
      i.isAiUnconfirmed ? "YES" : "NO",
      i.quoteValidUntil ?? "",
      i.sourceRef,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(detailRows), "Estimate Detail");

  const priced=estimate.items.filter(i=>(i.sourceRef.startsWith('Section pricing ·') || i.sourceRef.startsWith('Historical pricing ·') || i.sourceRef.startsWith('Drawing takeoff ·')));
  if(priced.length){
    const sheet=XLSX.utils.aoa_to_sheet([['Section','Scope','Quantity','Unit','Unit price ($)','Escalation %','Extended ($)','Grade','Valid through','Pricing basis and evidence'],...priced.map(i=>[i.csiCode,i.description,i.quantity,i.unit,i.unitCost,i.escalationPct,i.extendedCost,i.confidenceGrade,i.quoteValidUntil??'',i.sourceRef])]);
    sheet['!cols']=[14,46,14,12,18,18,20,10,18,120].map(wch=>({wch}));
    XLSX.utils.book_append_sheet(wb,sheet,'Section Pricing');
  }

  // 5. Labor (Open Shop vs. Prevailing Wage side by side — Section 12)
  const laborRows = [
    ["CSI Code", "Description", "Open Shop Burdened ($/hr)", "Prevailing Wage Burdened ($/hr)", "Spread (%)"],
    ...estimate.items
      .filter((i) => i.laborRateOpenShop != null || i.laborRatePrevailing != null)
      .map((i) => {
        const os = i.laborRateOpenShop ?? 0;
        const pw = i.laborRatePrevailing ?? 0;
        const spread = os > 0 ? +(((pw - os) / os) * 100).toFixed(1) : 0;
        return [i.csiCode, i.description, os, pw, spread];
      }),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(laborRows), "Labor");

  // 6. Regulatory
  const reg = evaluateRegulatoryDeterminations({
    state: pursuit.locationState as "OR" | "CA" | "WA",
    fundingSources: pursuit.fundingSources,
    contractValue: estimate.selectedScenario.sellingPrice,
    unitCount: pursuit.unitCount,
    isPublicWork: pursuit.deliveryMethod === "hard_bid" || pursuit.fundingSources.includes("state_public"),
  });
  const regRows = [
    ["Rule ID", "Jurisdiction", "Category", "Title", "Citation", "Requirement", "Last Checked", "Counsel Confirm Required"],
    ...reg.applicableRules.map((r) => [
      r.id,
      r.jurisdiction,
      r.category,
      r.title,
      r.citation,
      r.requirement,
      r.lastCheckedDate,
      r.needsCounselConfirm ? "YES" : "NO",
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(regRows), "Regulatory");

  // 7. QA Log
  const qaRows = [
    ["Check ID", "Check Name", "Severity", "Status", "Owner", "Message", "Override By", "Override Reason"],
    ...auditFindings.map((f) => [
      f.id,
      f.checkName,
      f.severity,
      f.status,
      f.owner,
      f.message,
      f.overriddenBy ?? "",
      f.overrideReason ?? "",
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(qaRows), "QA Log");

  // 8. Sign-Offs & Revision Log
  const gateRows = [
    ["Gate #", "Title", "Status", "Approved By", "Approved At", "Notes"],
    ...gates.map((g) => [
      `Gate ${g.gateNumber}`,
      g.title,
      g.status.toUpperCase(),
      g.approvedBy ?? "Pending",
      g.approvedAt ? g.approvedAt.toISOString() : "",
      g.notes ?? "",
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(gateRows), "Revision Log");

  const arrayBuffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return Buffer.from(arrayBuffer);
}

/**
 * Section 18: Basis of Estimate (AACE 34R-05) & Proposal Draft
 */
export function buildBasisOfEstimateMarkdown(params: {
  pursuit: WorkbookPursuitMeta;
  estimate: ComputedEstimate;
  auditFindings: StoredAuditFinding[];
  coding?: CodingOptions;
}): string {
  const { pursuit, estimate, auditFindings } = params;
  const coding = params.coding ?? DEFAULT_CODING;
  const mf = coding.standard === "masterformat" ? buildMasterFormatRollup(estimate.items, coding.edition, pursuit.estimateClass) : null;
  const reg = evaluateRegulatoryDeterminations({
    state: pursuit.locationState as "OR" | "CA" | "WA",
    fundingSources: pursuit.fundingSources,
    contractValue: estimate.selectedScenario.sellingPrice,
    unitCount: pursuit.unitCount,
    isPublicWork: pursuit.deliveryMethod === "hard_bid" || pursuit.fundingSources.includes("state_public"),
  });

  const divLines = estimate.divisionRollups
    .map(
      (d) =>
        `| ${d.csiDivision} | $${d.subtotal.toLocaleString("en-US", { minimumFractionDigits: 2 })} | ${d.sharePct}% | ${d.itemCount} |`
    )
    .join("\n");

  const usd2 = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
  const mfSection = mf
    ? `## 3. ${mf.edition.label} Summary
Organised by ${mf.edition.label} (${mf.edition.sectionCount.toLocaleString()} numbers). Division rows carry the division subtotal; section rows are the Level 2 titles each line reports under.

| Number | Title | Subtotal | Share | Items |
| --- | --- | ---: | ---: | ---: |
${mf.divisions
  .map((d) =>
    [`| **Division ${d.number}** | **${d.title}** | **${usd2(d.subtotal)}** | ${d.sharePct}% | ${d.itemCount} |`]
      .concat(d.sections.map((s) => `| ${s.number} | ${s.title} | ${usd2(s.subtotal)} | | ${s.itemCount} |`))
      .join("\n")
  )
  .join("\n") || "| No line items yet | | $0.00 | 0% | 0 |"}

${allocations(mf).length ? `### Section allocations
${allocationNote}

| Source line | Engine code | Section | Scope | Share | Allocated cost | Grade | Status | Evidence |
| --- | --- | --- | --- | ---: | ---: | --- | --- | --- |
${allocations(mf).map(a=>`| ${a.parentId} | ${a.parentCode} | ${a.code} | ${a.scope} | ${a.sharePct}% | ${usd2(a.amount)} | ${a.grade} | ${tableText(a.approval ?? "Provisional")} | ${tableText(a.evidence ?? "")} |`).join("\n")}
` : ""}
**Reporting code check:** ${mf.counts.exact} exact, ${mf.counts.division_placeholder} division-level allowances, ${mf.counts.rolled_up} reported under a listed parent, ${mf.counts.unrecognized} unrecognized, ${mf.counts.malformed} malformed.${
        mf.counts.unrecognized + mf.counts.malformed > 0
          ? ` Review the unrecognized lines before Gate 3: ${mf.divisions
              .flatMap((d) => d.sections.flatMap((s) => s.lines))
              .concat(mf.unplaced)
              .filter((l) => l.classification.status === "unrecognized" || l.classification.status === "malformed")
              .map((l) => `${l.csiCode} (${l.description.slice(0, 40)})`)
              .join(", ")}.`
          : ""
      }`
    : `## 3. CSI Division Summary
| CSI Division | Subtotal | Share | Items |
| --- | ---: | ---: | ---: |
${divLines || "| No line items yet | $0.00 | 0% | 0 |"}`;

  const scenarioLines = estimate.scenarios
    .map(
      (s) =>
        `| ${s.marginPct}% | ${s.equivalentMarkupPct}% | $${s.bondAmount.toLocaleString()} | $${s.insuranceAmount.toLocaleString()} | $${s.taxAmount.toLocaleString()} | $${s.profitAmount.toLocaleString()} | **$${s.sellingPrice.toLocaleString()}** | $${s.pricePerGsf}/GSF |`
    )
    .join("\n");

  return `# Basis of Estimate & Proposal Draft (AACE 34R-05)

> **DRAFT ONLY — ACCOUNTABILITY NOTICE:** Prepared by the Construction Estimating Agent. The agent cannot release, sign, or submit a bid, GMP, or proposal. **Estimator of Record:** ${pursuit.estimatorOfRecord} | **Principal Approver:** ${pursuit.principalApprover}.

## 1. Project Overview
- **Pursuit Code:** ${pursuit.code}
- **Project:** ${pursuit.name}
- **Client:** ${pursuit.clientName}
- **Location:** ${pursuit.jurisdiction}, ${pursuit.locationState}
- **Program:** ${pursuit.gsf.toLocaleString()} GSF | ${pursuit.unitCount} Units | ${pursuit.floorCount} Floors
- **Project Type:** ${pursuit.projectType.replace("_", " ")}
- **Estimate Class:** ${pursuit.estimateClass.replace("_", " ").toUpperCase()} (${estimate.indicativeRange.standard})
- **Delivery Method:** ${pursuit.deliveryMethod.replace("_", " ").toUpperCase()}
- **Labor Basis:** ${pursuit.laborMode.replace("_", " ")}
- **Bid Date:** ${pursuit.bidDate ?? "TBD"}
- **Coding Standard:** ${mf ? mf.edition.label : "CSI division rollup (engine labels)"}

## 2. Executive Cost Summary
- **Direct Cost Subtotal:** $${estimate.directCostSubtotal.toLocaleString("en-US", { minimumFractionDigits: 2 })}
- **Overhead (${estimate.commercial.overheadPct}%):** $${estimate.overheadAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
- **Design Contingency (${estimate.commercial.designContingencyPct}%):** $${estimate.designContingencyAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
- **Construction Contingency (${estimate.commercial.constructionContingencyPct}%):** $${estimate.constructionContingencyAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
- **Escalation Contingency (${estimate.commercial.escalationContingencyPct}%):** $${estimate.escalationContingencyAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
- **Total Cost Basis:** $${estimate.totalCostBasis.toLocaleString("en-US", { minimumFractionDigits: 2 })}
- **Selected Selling Price (${estimate.commercial.marginPct}% Margin, circular bond/GL/tax solved):** **$${estimate.selectedScenario.sellingPrice.toLocaleString("en-US", { minimumFractionDigits: 2 })}** ($${estimate.selectedScenario.pricePerGsf}/GSF)
- **Indicative AACE 56R-08 Range (${estimate.indicativeRange.lowPct}% to +${estimate.indicativeRange.highPct}%):** $${estimate.indicativeRange.lowAmount.toLocaleString()} – $${estimate.indicativeRange.highAmount.toLocaleString()}
- **Confidence Grade Mix:** Grade A ${estimate.gradeBreakdown.gradeAPct}% | Grade B ${estimate.gradeBreakdown.gradeBPct}% | Grade C ${estimate.gradeBreakdown.gradeCPct}%

${mfSection}
${estimate.items.some(i=>(i.sourceRef.startsWith('Section pricing ·') || i.sourceRef.startsWith('Historical pricing ·') || i.sourceRef.startsWith('Drawing takeoff ·')))?`### Section pricing included in direct cost
| Section | Scope | Quantity | Unit price | Escalation | Extended | Grade | Basis |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
${estimate.items.filter(i=>(i.sourceRef.startsWith('Section pricing ·') || i.sourceRef.startsWith('Historical pricing ·') || i.sourceRef.startsWith('Drawing takeoff ·'))).map(i=>`| ${i.csiCode} | ${tableText(i.description)} | ${i.quantity} ${tableText(i.unit)} | ${usd2(i.unitCost)} | ${i.escalationPct}% | ${usd2(i.extendedCost)} | ${i.confidenceGrade} | ${tableText(i.sourceRef)} |`).join('\n')}`:''}

## 4. Commercial Margin Scenarios (Circular Bond, Insurance & Tax Solved)
| Margin | Equiv Markup | Bond | GL Insurance | Tax | Profit | Selling Price | $/GSF |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${scenarioLines}

## 5. Regulatory & Prevailing Wage Determination (A14)
- **Davis-Bacon Triggered:** ${reg.davisBaconTriggered ? "YES" : "No"}
- **State Prevailing Wage Triggered:** ${reg.statePrevailingWageTriggered ? "YES" : "No"}
- **BABA Triggered:** ${reg.babaTriggered ? "YES" : "No"}
- **Subcontractor Listing Required:** ${reg.subListingRequired ? "YES" : "No"}
- **Counsel Review Required:** ${reg.counselReviewRequired ? "YES — obtain written confirmation prior to Gate 3" : "No"}
${reg.warnings.length > 0 ? "\n### Regulatory Warnings\n" + reg.warnings.map((w) => `- ${w}`).join("\n") : ""}

## 6. Independent A10 Auditor Status
${auditFindings.length === 0 ? "- Audit has not been executed yet. Run A10 Auditor before Gate 3 sign-off." : auditFindings.map((f) => `- **[${f.status.toUpperCase()} / ${f.severity}]** ${f.checkName}: ${f.message}`).join("\n")}

## 7. Qualifications, Inclusions & Exclusions
- Parametric quantities for Class 4/5 budgets are derived from program ratios and benchmarked against Pacific Northwest / California historical ranges.
- Hazardous materials abatement, unforeseen structural conditions, and utility off-site upgrades are carried as allowances unless confirmed by site reports.
- Quote validity dates and SAM.gov / state prevailing wage determinations must be re-verified on bid day (Stage 8).
`;
}
