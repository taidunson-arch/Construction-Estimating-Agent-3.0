export interface RegulatoryRuleItem {
  id: string;
  jurisdiction: string;
  category: string;
  title: string;
  triggerCondition: string;
  requirement: string;
  citation: string;
  effectiveDate: string;
  lastCheckedDate: string;
  needsCounselConfirm: boolean;
}

export const REGULATORY_RULES_TABLE: RegulatoryRuleItem[] = [
  // Federal Davis-Bacon & HUD Triggers (Section 12)
  {
    id: "fed-db-direct",
    jurisdiction: "Federal",
    category: "Prevailing Wage",
    title: "Direct Federal Construction Contract",
    triggerCondition: "Direct federal contract over $2,000",
    requirement: "Davis-Bacon prevailing wage rates and certified payroll administration required.",
    citation: "40 U.S.C. 3141 et seq. / 29 CFR Part 1",
    effectiveDate: "2023-10-23",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  {
    id: "fed-db-home",
    jurisdiction: "Federal",
    category: "Prevailing Wage",
    title: "HUD HOME Program Trigger",
    triggerCondition: "12 or more HOME-assisted units under one written agreement",
    requirement: "Davis-Bacon prevailing wages apply to the entire covered project.",
    citation: "42 U.S.C. 12836 / HUD Labor Standards",
    effectiveDate: "2023-10-23",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  {
    id: "fed-db-cdbg",
    jurisdiction: "Federal",
    category: "Prevailing Wage",
    title: "HUD CDBG Residential Trigger",
    triggerCondition: "CDBG-funded residential property with 8 or more units",
    requirement: "Davis-Bacon prevailing wages apply across construction trades.",
    citation: "42 U.S.C. 5310 / HUD Labor Standards",
    effectiveDate: "2023-10-23",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  {
    id: "fed-db-sec8",
    jurisdiction: "Federal",
    category: "Prevailing Wage",
    title: "Section 8 Project-Based Trigger",
    triggerCondition: "9 or more Section 8-assisted units with agreement in place before construction",
    requirement: "Davis-Bacon applies; 90-day construction start rule under 29 CFR 1.6 creates wage-modification exposure.",
    citation: "29 CFR 1.6 / Section 8 HAP",
    effectiveDate: "2023-10-23",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: true,
  },
  {
    id: "fed-db-fha",
    jurisdiction: "Federal",
    category: "Prevailing Wage",
    title: "FHA Multifamily Insurance (e.g. 221(d)(4))",
    triggerCondition: "FHA-insured multifamily mortgage under National Housing Act",
    requirement: "Davis-Bacon applies; Form HUD-2328 cost breakdown required; 90-day initial endorsement timing rule applies.",
    citation: "National Housing Act / 29 CFR 1.6",
    effectiveDate: "2023-10-23",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: true,
  },
  {
    id: "fed-db-vacatur-2026",
    jurisdiction: "Federal",
    category: "Legal Status",
    title: "June 24, 2026 Davis-Bacon Rule Vacatur",
    triggerCondition: "Any project relying on 2023 Davis-Bacon rule provisions",
    requirement: "N.D. Tex. vacated material supplier coverage, delivery truck drivers, and coverage by operation of law nationwide. DOL stated in Aug 2026 no further repeal rulemaking; DOL web page lagged. Counsel must confirm before bid.",
    citation: "N.D. Tex. June 24, 2026; DOL Aug 2026 filing",
    effectiveDate: "2026-06-24",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: true,
  },
  {
    id: "fed-baba",
    jurisdiction: "Federal",
    category: "Buy America",
    title: "Build America, Buy America (BABA)",
    triggerCondition: "Federal financial assistance for covered infrastructure/housing programs",
    requirement: "Log every covered iron, steel, manufactured product, and construction material with compliance status, waiver number, and cost/lead-time premium.",
    citation: "IIJA / 2 CFR Part 184",
    effectiveDate: "2023-10-23",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: true,
  },
  // Oregon State Rules
  {
    id: "or-boli-pw",
    jurisdiction: "OR",
    category: "Prevailing Wage",
    title: "Oregon BOLI Prevailing Wage",
    triggerCondition: "Oregon public works project (alone or alongside Davis-Bacon)",
    requirement: "Apply Oregon BOLI prevailing wage rates; higher of BOLI or Davis-Bacon applies when dual-funded.",
    citation: "ORS 279C.800–870",
    effectiveDate: "2026-07-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  {
    id: "or-pw-bond",
    jurisdiction: "OR",
    category: "Bonding",
    title: "Oregon Public Works Bond",
    triggerCondition: "Oregon public works contracts unless statutorily exempt",
    requirement: "File $30,000 public works bond with CCB before starting work.",
    citation: "ORS 279C.836",
    effectiveDate: "2026-01-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  {
    id: "or-sub-listing",
    jurisdiction: "OR",
    category: "Sub-Listing",
    title: "Oregon First-Tier Subcontractor Disclosure",
    triggerCondition: "Public improvement contracts over $100,000",
    requirement: "Disclose within 2 working hours after bid closing each first-tier sub over 5% of bid or $15,000 (whichever is greater), or over $350,000 regardless of percentage.",
    citation: "ORS 279C.370",
    effectiveDate: "2026-01-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  {
    id: "or-cat-tax",
    jurisdiction: "OR",
    category: "Taxes",
    title: "Oregon Corporate Activity Tax (CAT)",
    triggerCondition: "Taxable Oregon commercial activity exceeding $1,000,000",
    requirement: "$250 plus 0.57% of taxable Oregon commercial activity over $1M. Include in circular tax rate.",
    citation: "ORS 317A / Oregon DOR",
    effectiveDate: "2026-01-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  // Washington State Rules
  {
    id: "wa-li-pw",
    jurisdiction: "WA",
    category: "Prevailing Wage",
    title: "Washington L&I Prevailing Wage",
    triggerCondition: "Washington public works project",
    requirement: "Apply L&I prevailing wage rates; price Intent and Affidavit filing fees as a dedicated line item.",
    citation: "RCW 39.12",
    effectiveDate: "2026-08-31",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  {
    id: "wa-sub-listing",
    jurisdiction: "WA",
    category: "Sub-Listing",
    title: "Washington Subcontractor Listing",
    triggerCondition: "Public works bids of $1,000,000 or more",
    requirement: "List HVAC, plumbing, electrical, structural steel installation, and rebar installation subcontractors with bid.",
    citation: "RCW 39.30.060",
    effectiveDate: "2026-01-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  {
    id: "wa-apprenticeship",
    jurisdiction: "WA",
    category: "Apprenticeship",
    title: "Washington 15% Apprenticeship Utilization",
    triggerCondition: "Public works of $1,000,000 or more for state agencies and covered municipalities",
    requirement: "At least 15% of total labor hours performed by registered apprentices; price compliance administration.",
    citation: "RCW 39.04.320",
    effectiveDate: "2026-01-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  {
    id: "wa-taxes",
    jurisdiction: "WA",
    category: "Taxes",
    title: "Washington B&O Tax and Retail Sales Tax",
    triggerCondition: "All Washington construction contracts",
    requirement: "Confirm B&O gross receipts rate and retail sales tax treatment (private vs. public road/agency rules) per bid.",
    citation: "RCW 82.04 / 82.08",
    effectiveDate: "2026-01-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
  // California State Rules
  {
    id: "ca-dir-pw",
    jurisdiction: "CA",
    category: "Prevailing Wage",
    title: "California DIR Prevailing Wage & Registration",
    triggerCondition: "California public works projects",
    requirement: "DIR prevailing wage rates apply; prime contractor and all listed subs must hold active DIR registration to bid (to confirm statute text per bid).",
    citation: "CA Labor Code 1725.5 (to confirm)",
    effectiveDate: "2026-01-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: true,
  },
  {
    id: "ca-sub-listing",
    jurisdiction: "CA",
    category: "Sub-Listing",
    title: "California Subletting and Subcontracting Fair Practices Act",
    triggerCondition: "California public works bids — any sub over 0.5% of prime bid",
    requirement: "List all subs performing > 0.5% of prime bid (for streets/highways/bridges: 0.5% or $10,000, whichever is greater).",
    citation: "CA Public Contract Code 4104 (to confirm)",
    effectiveDate: "2026-01-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: true,
  },
  {
    id: "ca-apprenticeship",
    jurisdiction: "CA",
    category: "Apprenticeship",
    title: "California Public Works Apprentice Ratios",
    triggerCondition: "California public works projects",
    requirement: "Comply with apprentice-to-journeyman ratio and training fund contribution rules.",
    citation: "CA Labor Code 1777.5 (to confirm)",
    effectiveDate: "2026-01-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: true,
  },
  {
    id: "ca-taxes",
    jurisdiction: "CA",
    category: "Taxes",
    title: "California Local Sales and Use Tax",
    triggerCondition: "All California construction material purchases",
    requirement: "Apply California sales and use tax on materials by local county/city rate.",
    citation: "CDTFA Reg 1521",
    effectiveDate: "2026-01-01",
    lastCheckedDate: "2026-11-19",
    needsCounselConfirm: false,
  },
];

export function evaluateRegulatoryDeterminations(input: {
  state: "OR" | "CA" | "WA";
  fundingSources: string[];
  contractValue: number;
  unitCount: number;
  isPublicWork: boolean;
}) {
  const sources = new Set(input.fundingSources.map((s) => s.toLowerCase()));
  const applicable: RegulatoryRuleItem[] = [];
  const warnings: string[] = [];

  let davisBaconTriggered = false;
  let statePrevailingWageTriggered = false;
  let babaTriggered = false;
  let subListingRequired = false;
  let apprenticeshipRequired = false;

  const byId = (id: string) => REGULATORY_RULES_TABLE.find((r) => r.id === id);

  if (sources.has("direct_federal") && input.contractValue > 2000) {
    davisBaconTriggered = true;
    babaTriggered = true;
    const r = byId("fed-db-direct");
    if (r) applicable.push(r);
  }
  if (sources.has("home") && input.unitCount >= 12) {
    davisBaconTriggered = true;
    babaTriggered = true;
    const r = byId("fed-db-home");
    if (r) applicable.push(r);
  }
  if (sources.has("cdbg") && input.unitCount >= 8) {
    davisBaconTriggered = true;
    babaTriggered = true;
    const r = byId("fed-db-cdbg");
    if (r) applicable.push(r);
  }
  if (sources.has("section_8") && input.unitCount >= 9) {
    davisBaconTriggered = true;
    const r = byId("fed-db-sec8");
    if (r) applicable.push(r);
    warnings.push(
      "29 CFR 1.6 90-Day Rule: If construction does not start within 90 days of HAP agreement, revised wage determinations apply — price as a risk register line."
    );
  }
  if (sources.has("fha_221d4")) {
    davisBaconTriggered = true;
    const r = byId("fed-db-fha");
    if (r) applicable.push(r);
    warnings.push(
      "HUD 221(d)(4): Prepare Form HUD-2328 support (A15) and price 90-day initial endorsement wage-modification risk."
    );
  }

  if (davisBaconTriggered) {
    const vac = byId("fed-db-vacatur-2026");
    if (vac) applicable.push(vac);
    warnings.push(
      "June 24, 2026 Davis-Bacon Vacatur: Confirm current legal status with counsel before relying on supplier/driver exemptions; check SAM.gov modifications on bid day (10-day sealed bid rule)."
    );
  }
  if (babaTriggered) {
    const b = byId("fed-baba");
    if (b) applicable.push(b);
  }

  // State rules
  if (input.state === "OR") {
    if (input.contractValue >= 1_000_000) {
      const cat = byId("or-cat-tax");
      if (cat) applicable.push(cat);
    }
    if (input.isPublicWork || sources.has("state_public")) {
      statePrevailingWageTriggered = true;
      const pw = byId("or-boli-pw");
      const bond = byId("or-pw-bond");
      if (pw) applicable.push(pw);
      if (bond) applicable.push(bond);
      if (input.contractValue > 100_000) {
        subListingRequired = true;
        const sl = byId("or-sub-listing");
        if (sl) applicable.push(sl);
      }
    }
  } else if (input.state === "WA") {
    const tax = byId("wa-taxes");
    if (tax) applicable.push(tax);
    if (input.isPublicWork || sources.has("state_public")) {
      statePrevailingWageTriggered = true;
      const pw = byId("wa-li-pw");
      if (pw) applicable.push(pw);
      if (input.contractValue >= 1_000_000) {
        subListingRequired = true;
        apprenticeshipRequired = true;
        const sl = byId("wa-sub-listing");
        const app = byId("wa-apprenticeship");
        if (sl) applicable.push(sl);
        if (app) applicable.push(app);
      }
    }
  } else if (input.state === "CA") {
    const tax = byId("ca-taxes");
    if (tax) applicable.push(tax);
    if (input.isPublicWork || sources.has("state_public")) {
      statePrevailingWageTriggered = true;
      subListingRequired = true;
      apprenticeshipRequired = true;
      for (const id of ["ca-dir-pw", "ca-sub-listing", "ca-apprenticeship"]) {
        const r = byId(id);
        if (r) applicable.push(r);
      }
      warnings.push(
        "California rules marked 'to confirm' require verification against current Labor Code / PCC text before bid submission."
      );
    }
  }

  const counselReviewRequired = applicable.some((r) => r.needsCounselConfirm);

  return {
    checkedAt: new Date().toISOString(),
    davisBaconTriggered,
    statePrevailingWageTriggered,
    babaTriggered,
    subListingRequired,
    apprenticeshipRequired,
    counselReviewRequired,
    applicableRules: applicable,
    warnings,
  };
}
