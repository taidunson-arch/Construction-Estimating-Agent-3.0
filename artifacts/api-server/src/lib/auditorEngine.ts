import { createHash } from "node:crypto";
import { type StoredAuditFinding } from "@workspace/db";
import { DEFAULT_EDITION, classifyCode, editionInfo, type MasterFormatEditionId } from "@workspace/masterformat";
import {
  type CalcLineItemInput,
  type CommercialParams,
  type ComputedEstimate,
} from "./calcEngine";

/**
 * A10 Independent Auditor — Separate Code Path Recalculation (Section 6 & Section 19).
 * Uses integer-cent arithmetic and an independent tiered-bond solver so any formula
 * drift or rounding divergence in the primary calculation engine is caught and blocks release.
 */
function independentRecalculateTotal(
  rawItems: CalcLineItemInput[],
  commercial: CommercialParams
): number {
  let directCents = 0;
  for (let i = 0; i < rawItems.length; i++) {
    const row = rawItems[i];
    const lineDollars = row.quantity * row.unitCost * (1 + row.escalationPct / 100);
    directCents += Math.round((lineDollars + Number.EPSILON) * 100);
  }

  const direct = directCents / 100;
  const overheadCents = Math.round((direct * (commercial.overheadPct / 100) + Number.EPSILON) * 100);
  const designCents = Math.round((direct * (commercial.designContingencyPct / 100) + Number.EPSILON) * 100);
  const constCents = Math.round((direct * (commercial.constructionContingencyPct / 100) + Number.EPSILON) * 100);
  const escCents = Math.round((direct * (commercial.escalationContingencyPct / 100) + Number.EPSILON) * 100);

  const costBasis = (directCents + overheadCents + designCents + constCents + escCents) / 100;
  if (costBasis <= 0) return 0;

  const m = commercial.marginPct / 100;
  const ins = commercial.insuranceRatePct / 100;
  const tax = commercial.taxRatePct / 100;

  if (!commercial.bondTiered) {
    const b = commercial.bondRatePct / 100;
    const price = costBasis / (1 - m - b - ins - tax);
    return Math.round((price + Number.EPSILON) * 100) / 100;
  }

  const baseDenom = 1 - m - ins - tax;
  let price = costBasis / baseDenom;
  const brackets = [
    { limit: 100_000, rate: 0.0144 },
    { limit: 400_000, rate: 0.0115 },
    { limit: 2_000_000, rate: 0.0087 },
    { limit: 2_500_000, rate: 0.0072 },
    { limit: 2_500_000, rate: 0.0065 },
    { limit: Number.MAX_SAFE_INTEGER, rate: 0.006 },
  ];

  for (let step = 0; step < 50; step++) {
    let rem = price;
    let bond = 0;
    for (const br of brackets) {
      const part = rem > br.limit ? br.limit : rem;
      bond += part * br.rate;
      rem -= part;
      if (rem <= 0) break;
    }
    bond = Math.round((bond + Number.EPSILON) * 100) / 100;
    const candidate = (costBasis + bond) / baseDenom;
    if (Math.abs(candidate - price) < 1) {
      return Math.round((candidate + Number.EPSILON) * 100) / 100;
    }
    price = candidate;
  }
  return Math.round((price + Number.EPSILON) * 100) / 100;
}

const VALID_UNITS = new Set([
  "GSF",
  "SF",
  "LF",
  "EA",
  "UNIT",
  "LS",
  "CY",
  "TON",
  "HR",
  "MO",
  "WK",
  "DAY",
  "GAL",
  "LB",
]);

export function runIndependentAudit(params: {
  pursuitId: number;
  estimateClass: string;
  projectType: string;
  gsf: number;
  bidDate: string | null;
  fundingSources: string[];
  rawItems: CalcLineItemInput[];
  primaryEstimate: ComputedEstimate;
  existingOverrides?: Map<string, StoredAuditFinding>;
  omittedSections?: string[];
  /** MasterFormat edition the coding-integrity check runs against. Defaults to the loaded 2018 list. */
  codingEdition?: MasterFormatEditionId;
}): {
  primaryTotal: number;
  independentAuditorTotal: number;
  recalculationVariance: number;
  releaseBlocked: boolean;
  findings: StoredAuditFinding[];
} {
  const {
    estimateClass,
    gsf,
    bidDate,
    fundingSources,
    rawItems,
    primaryEstimate,
    existingOverrides,
  } = params;
  const codingEdition = params.codingEdition ?? DEFAULT_EDITION;

  const primaryTotal = primaryEstimate.selectedScenario.sellingPrice;
  const independentAuditorTotal = primaryEstimate.pricingError
    ? 0
    : independentRecalculateTotal(rawItems, primaryEstimate.commercial);
  const recalculationVariance = Math.round((primaryTotal - independentAuditorTotal) * 100) / 100;

  const findings: StoredAuditFinding[] = [];

  // An override covers one finding about specific content. Any change to what was
  // flagged needs a new decision.
  const applyExistingOverride = (
    finding: StoredAuditFinding,
    detail: unknown = null
  ): StoredAuditFinding => {
    const fingerprint = createHash("sha256")
      .update(JSON.stringify([finding.id, finding.message, detail]))
      .digest("hex");
    const prev = existingOverrides?.get(finding.id);
    const same = prev?.fingerprint ? prev.fingerprint === fingerprint : prev?.message === finding.message;
    if (prev && same && prev.status === "overridden" && finding.status === "fail") {
      return {
        ...finding,
        fingerprint,
        status: "overridden",
        overrideReason: prev.overrideReason,
        overriddenBy: prev.overriddenBy,
        overriddenAt: prev.overriddenAt,
      };
    }
    return { ...finding, fingerprint };
  };
  const content = (items: CalcLineItemInput[]) =>
    items
      .map((i) => [i.csiCode, i.description, i.quantity, i.unit, i.unitCost, i.escalationPct, i.quoteValidUntil])
      .map((v) => JSON.stringify(v))
      .sort();

  // 1. Separate-path recalculation check (exact match required)
  findings.push(
    applyExistingOverride({
      id: "calc-recheck",
      checkName: "Independent Recalculation (Separate Path)",
      severity: "critical",
      status: Math.abs(recalculationVariance) < 0.01 ? "pass" : "fail",
      message:
        Math.abs(recalculationVariance) < 0.01
          ? `Exact match: Primary engine ($${primaryTotal.toLocaleString()}) matches A10 separate-path recalculation ($${independentAuditorTotal.toLocaleString()}).`
          : `Variance of $${recalculationVariance.toLocaleString()} detected between primary engine and A10 separate path. Release blocked.`,
      owner: "A10 Auditor",
      overrideReason: null,
      overriddenBy: null,
      overriddenAt: null,
    })
  );

  // 2. Profile A Class 4/5 Guardrail (Section 10)
  const isClass3OrBetter = ["class_3", "class_2", "class_1"].includes(estimateClass);
  findings.push(
    applyExistingOverride({
      id: "profile-a-class",
      checkName: "Profile A Estimate Class Guardrail",
      severity: "critical",
      status: isClass3OrBetter ? "fail" : "pass",
      message: isClass3OrBetter
        ? `Pursuit is classified as ${estimateClass.replace("_", " ").toUpperCase()}, which requires measured takeoff. Profile A is limited to Class 4 & 5 unless approved by Principal.`
        : `Estimate class (${estimateClass.replace("_", " ").toUpperCase()}) complies with Profile A parametric scope.`,
      owner: "A3 / A10",
      overrideReason: null,
      overriddenBy: null,
      overriddenAt: null,
    })
  );

  // 3. Duplicate scope check
  const seen = new Map<string, number>();
  const duplicates: string[] = [];
  const dupKey = (i: CalcLineItemInput) =>
    `${i.csiCode.trim().toLowerCase()}::${i.description.trim().toLowerCase()}`;
  for (const item of rawItems) {
    const key = dupKey(item);
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 2) duplicates.push(`${item.csiCode} (${item.description.slice(0, 40)})`);
  }
  findings.push(
    applyExistingOverride({
      id: "duplicate-scope",
      checkName: "Duplicate Scope Detection",
      severity: "critical",
      status: duplicates.length === 0 ? "pass" : "fail",
      message:
        duplicates.length === 0
          ? "No duplicate CSI line items detected."
          : `Potential duplicate scope items found: ${duplicates.join(", ")}.`,
      owner: "A10 Auditor",
      overrideReason: null,
      overriddenBy: null,
      overriddenAt: null,
    }, content(rawItems.filter((i) => (seen.get(dupKey(i)) ?? 0) > 1)))
  );

  // 4. Unit validation check
  const invalidUnits = rawItems.filter((i) => !VALID_UNITS.has(i.unit.toUpperCase()));
  findings.push(
    applyExistingOverride({
      id: "unit-check",
      checkName: "Unit of Measure Validation",
      severity: "warning",
      status: invalidUnits.length === 0 ? "pass" : "fail",
      message:
        invalidUnits.length === 0
          ? `All ${rawItems.length} line items carry valid standard estimating units.`
          : `${invalidUnits.length} line item(s) have non-standard units: ${invalidUnits.map((u) => u.unit).join(", ")}.`,
      owner: "A10 Auditor",
      overrideReason: null,
      overriddenBy: null,
      overriddenAt: null,
    }, content(invalidUnits))
  );

  // 5. Quote validity check (no expired Grade A quotes)
  const refDate = bidDate ? new Date(bidDate) : new Date();
  const expiredGradeA = rawItems.filter(
    (i) => i.confidenceGrade === "A" && i.quoteValidUntil && new Date(i.quoteValidUntil) < refDate
  );
  findings.push(
    applyExistingOverride({
      id: "quote-validity",
      checkName: "Grade A Quote Validity",
      severity: "critical",
      status: expiredGradeA.length === 0 ? "pass" : "fail",
      message:
        expiredGradeA.length === 0
          ? "No expired Grade A firm quotes detected before bid date."
          : `${expiredGradeA.length} Grade A quote(s) expire before bid date and must be refreshed or downgraded to Grade B/C.`,
      owner: "A5 / A13",
      overrideReason: null,
      overriddenBy: null,
      overriddenAt: null,
    }, content(expiredGradeA))
  );

  // 6. Benchmark $/GSF range check
  const pricePerGsf = gsf > 0 ? primaryTotal / gsf : 0;
  const benchmarkOk = rawItems.length === 0 || (pricePerGsf >= 140 && pricePerGsf <= 650);
  findings.push(
    applyExistingOverride({
      id: "benchmark-gsf",
      checkName: "PNW $/GSF Benchmark Range",
      severity: "warning",
      status: rawItems.length === 0 ? "fail" : benchmarkOk ? "pass" : "fail",
      message:
        rawItems.length === 0
          ? "Estimate contains no line items yet. Generate parametric quantities or add line items."
          : benchmarkOk
          ? `Selling price of $${Math.round(pricePerGsf)}/GSF falls within PNW/CA multifamily & rehab benchmark band ($140–$650/GSF).`
          : `Selling price of $${Math.round(pricePerGsf)}/GSF is outside typical PNW/CA benchmark band ($140–$650/GSF) — verify quantities and scope.`,
      owner: "A10 Auditor",
      overrideReason: null,
      overriddenBy: null,
      overriddenAt: null,
    })
  );

  // 7. Source traceability & Grade C share
  const missingSource = rawItems.filter((i) => !i.sourceRef || i.sourceRef.trim().length < 3);
  findings.push(
    applyExistingOverride({
      id: "source-traceability",
      checkName: "Source Traceability & Confidence Grades",
      severity: "warning",
      status: missingSource.length === 0 ? "pass" : "fail",
      message:
        missingSource.length === 0
          ? `100% of line items trace to a documented source. Grade mix: A ${primaryEstimate.gradeBreakdown.gradeAPct}% / B ${primaryEstimate.gradeBreakdown.gradeBPct}% / C ${primaryEstimate.gradeBreakdown.gradeCPct}%.`
          : `${missingSource.length} line item(s) lack a documented source reference.`,
      owner: "A0 / A10",
      overrideReason: null,
      overriddenBy: null,
      overriddenAt: null,
    }, content(missingSource))
  );

  // 8. Regulatory counsel flag check
  const hasFederalFunding = fundingSources.some((f) =>
    ["federal", "home", "cdbg", "section_8", "fha_221d4", "hud"].includes(f.toLowerCase())
  );
  findings.push(
    applyExistingOverride({
      id: "regulatory-confirm",
      checkName: "Regulatory & Prevailing Wage Confirmation",
      severity: hasFederalFunding ? "warning" : "info",
      status: "pass",
      message: hasFederalFunding
        ? "Federal/HUD funding detected — Davis-Bacon / 29 CFR 1.6 timing and June 24, 2026 vacatur status flagged for counsel review before Gate 3."
        : "No federal funding sources listed; state tax & public-work rules verified via A14 rules table.",
      owner: "A14 Regulatory",
      overrideReason: null,
      overriddenBy: null,
      overriddenAt: null,
    })
  );

  // 9. MasterFormat coding integrity: every line's number should exist in the edition's list.
  //    Division-level "NN 00 00" allowances are acceptable for Class 5/4 parametric work but not
  //    once the estimate claims Class 3 or better.
  const ed = editionInfo(codingEdition);
  const classified = rawItems.map((i) => ({ item: i, c: classifyCode(i.csiCode, codingEdition, i.csiDivision) }));
  const badCodes = classified.filter((x) => x.c.status === "unrecognized" || x.c.status === "malformed");
  const placeholders = classified.filter((x) => x.c.status === "division_placeholder");
  const rolledUp = classified.filter((x) => x.c.status === "rolled_up");
  const classRequiresSections = ["class_1", "class_2", "class_3"].includes(estimateClass);
  const codingFails = ed.loaded && (badCodes.length > 0 || (classRequiresSections && placeholders.length > 0));
  const fmt = (xs: typeof classified) => xs.map((x) => `${x.item.csiCode} (${x.item.description.slice(0, 32)})`).join(", ");
  findings.push(
    applyExistingOverride({
      id: "masterformat-coding",
      checkName: `MasterFormat Coding Integrity (${ed.label})`,
      severity: "warning",
      status: !ed.loaded ? "pass" : codingFails ? "fail" : "pass",
      message: !ed.loaded
        ? `${ed.label} list is not loaded; coding not checked.`
        : [
            `${classified.length - badCodes.length - placeholders.length - rolledUp.length} of ${classified.length} lines carry an exact ${ed.label} number.`,
            placeholders.length > 0 ? `${placeholders.length} division-level allowance${placeholders.length === 1 ? "" : "s"} (NN 00 00)${classRequiresSections ? ", not acceptable at Class 3 or better" : ", acceptable at Class 5/4"}: ${fmt(placeholders)}.` : "",
            rolledUp.length > 0 ? `${rolledUp.length} reported under a listed parent: ${fmt(rolledUp)}.` : "",
            badCodes.length > 0 ? `${badCodes.length} unrecognized or malformed, recode before Gate 3: ${fmt(badCodes)}.` : "",
          ]
            .filter(Boolean)
            .join(" "),
      owner: "A10 Auditor",
      overrideReason: null,
      overriddenBy: null,
      overriddenAt: null,
    })
  );

  if (primaryEstimate.pricingError) {
    findings.push(
      applyExistingOverride({
        id: "pricing-inputs",
        checkName: "Commercial Pricing Inputs",
        severity: "critical",
        status: "fail",
        message: `No selling price can be calculated: ${primaryEstimate.pricingError}`,
        owner: "A9 Commercial",
        overrideReason: null,
        overriddenBy: null,
        overriddenAt: null,
      })
    );
  }
  if (params.omittedSections?.length) {
    findings.push(
      applyExistingOverride({
        id: "parametric-coverage",
        checkName: "Entered Lines Replacing Parametric Allowances",
        severity: "warning",
        status: "fail",
        message: `No parametric allowance is carried for ${params.omittedSections.join(", ")} because entered lines use these sections. Confirm those lines cover the full scope.`,
        owner: "A10 Auditor",
        overrideReason: null,
        overriddenBy: null,
        overriddenAt: null,
      })
    );
  }

  const releaseBlocked = findings.some((f) => f.severity === "critical" && f.status === "fail");

  return {
    primaryTotal,
    independentAuditorTotal,
    recalculationVariance,
    releaseBlocked,
    findings,
  };
}
