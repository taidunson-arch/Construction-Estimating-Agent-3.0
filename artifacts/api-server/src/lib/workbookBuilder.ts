import * as XLSX from "xlsx";
import { type ComputedEstimate } from "./calcEngine";
import { evaluateRegulatoryDeterminations } from "./regulatoryEngine";
import type { StoredAuditFinding } from "./types";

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
export interface WorkbookBuildParams {
  pursuit: WorkbookPursuitMeta;
  estimate: ComputedEstimate;
  auditFindings: StoredAuditFinding[];
  gates: Array<{
    gateNumber: number;
    title: string;
    status: string;
    approvedBy: string | null;
    approvedAt: Date | string | null;
    notes: string | null;
  }>;
}

/** Node entry point: returns a Buffer for Express `res.send`. */
export function buildEstimateWorkbookBuffer(params: WorkbookBuildParams): Buffer {
  return Buffer.from(buildEstimateWorkbookBytes(params));
}

/** Runtime-agnostic entry point (Node or browser): returns raw .xlsx bytes. */
export function buildEstimateWorkbookBytes(params: WorkbookBuildParams): Uint8Array {
  const { pursuit, estimate, auditFindings, gates } = params;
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
    [],
    ["AACE 56R-08 INDICATIVE RANGE", estimate.indicativeRange.standard],
    [`Low (${estimate.indicativeRange.lowPct}%)`, estimate.indicativeRange.lowAmount],
    [`High (+${estimate.indicativeRange.highPct}%)`, estimate.indicativeRange.highAmount],
    [],
    ["DIVISION ROLLUPS", "SUBTOTAL ($)", "SHARE (%)", "LINE ITEMS"],
    ...estimate.divisionRollups.map((d) => [d.csiDivision, d.subtotal, d.sharePct, d.itemCount]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), "Summary");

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
    ["ID", "CSI Division", "CSI Code", "Description", "Quantity", "Unit", "Unit Cost ($)", "Escalation (%)", "Extended Cost ($)", "Confidence Grade", "AI Unconfirmed", "Quote Valid Until", "Source Reference"],
    ...estimate.items.map((i) => [
      i.id,
      i.csiDivision,
      i.csiCode,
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
      g.approvedAt ? (typeof g.approvedAt === "string" ? g.approvedAt : g.approvedAt.toISOString()) : "",
      g.notes ?? "",
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(gateRows), "Revision Log");

  const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer | Uint8Array;
  return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
}

/**
 * Section 18: Basis of Estimate (AACE 34R-05) & Proposal Draft
 */
export function buildBasisOfEstimateMarkdown(params: {
  pursuit: WorkbookPursuitMeta;
  estimate: ComputedEstimate;
  auditFindings: StoredAuditFinding[];
}): string {
  const { pursuit, estimate, auditFindings } = params;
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

## 3. CSI Division Summary
| CSI Division | Subtotal | Share | Items |
| --- | ---: | ---: | ---: |
${divLines || "| No line items yet | $0.00 | 0% | 0 |"}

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
