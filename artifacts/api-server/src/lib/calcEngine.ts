export interface CalcLineItemInput {
  id: number;
  pursuitId: number;
  csiDivision: string;
  csiCode: string;
  description: string;
  quantity: number;
  unit: string;
  unitCost: number;
  laborRateOpenShop: number | null;
  laborRatePrevailing: number | null;
  escalationPct: number;
  sourceRef: string;
  confidenceGrade: "A" | "B" | "C";
  quoteValidUntil: string | null;
  isAiUnconfirmed: boolean;
}

export interface CommercialParams {
  overheadPct: number;
  marginPct: number;
  bondRatePct: number;
  bondTiered: boolean;
  insuranceRatePct: number;
  taxRatePct: number;
  designContingencyPct: number;
  constructionContingencyPct: number;
  escalationContingencyPct: number;
  ownerContingencyPct: number;
  gmpMode: boolean;
}

export interface ComputedLineItem extends CalcLineItemInput {
  extendedCost: number;
}

export interface ComputedDivisionRollup {
  csiDivision: string;
  subtotal: number;
  sharePct: number;
  itemCount: number;
}

export interface ComputedScenario {
  marginPct: number;
  equivalentMarkupPct: number;
  costBasis: number;
  bondAmount: number;
  insuranceAmount: number;
  taxAmount: number;
  profitAmount: number;
  sellingPrice: number;
  pricePerGsf: number;
  pricePerUnit: number;
  iterations: number;
}

export interface ComputedEstimate {
  pursuitId: number;
  version: number;
  items: ComputedLineItem[];
  divisionRollups: ComputedDivisionRollup[];
  commercial: CommercialParams;
  directCostSubtotal: number;
  overheadAmount: number;
  designContingencyAmount: number;
  constructionContingencyAmount: number;
  escalationContingencyAmount: number;
  totalCostBasis: number;
  selectedScenario: ComputedScenario;
  scenarios: ComputedScenario[];
  gradeBreakdown: {
    gradeAPct: number;
    gradeBPct: number;
    gradeCPct: number;
  };
  indicativeRange: {
    lowAmount: number;
    highAmount: number;
    lowPct: number;
    highPct: number;
    standard: string;
  };
  ownerContingencyAmount?: number;
  ownerBudgetTotal?: number;
  gmpBreakdown?: {
    costOfWork: number;
    generalRequirements: number;
    contingency: number;
    fee: number;
    bondInsuranceTax: number;
    guaranteedMaximumPrice: number;
  } | null;
  pricingError?: string | null;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Tiered surety bond schedule (standard Class B commercial building tiers):
 * First $100K @ 1.44%, next $400K @ 1.15%, next $2M @ 0.87%, next $2.5M @ 0.72%, next $2.5M @ 0.65%, over $7.5M @ 0.60%.
 */
export function computeTieredBondAmount(contractPrice: number): number {
  if (contractPrice <= 0) return 0;
  const tiers: Array<[number, number]> = [
    [100_000, 0.0144],
    [400_000, 0.0115],
    [2_000_000, 0.0087],
    [2_500_000, 0.0072],
    [2_500_000, 0.0065],
    [Infinity, 0.006],
  ];
  let remaining = contractPrice;
  let total = 0;
  for (const [cap, rate] of tiers) {
    const slice = Math.min(remaining, cap);
    total += slice * rate;
    remaining -= slice;
    if (remaining <= 0) break;
  }
  return round2(total);
}

/**
 * Section 16: Deterministic circular bond, insurance, and tax solver.
 * Direct formula: Price = cost / (1 - margin - bondRate - insuranceRate - taxRate)
 * Tiered bond: iterates until |Price_n - Price_{n-1}| < $1.
 */
export function solveCommercialPrice(
  costBasis: number,
  marginPct: number,
  bondRatePct: number,
  bondTiered: boolean,
  insuranceRatePct: number,
  taxRatePct: number,
  gsf: number,
  unitCount: number
): ComputedScenario {
  const m = marginPct / 100;
  const ins = insuranceRatePct / 100;
  const tax = taxRatePct / 100;
  const equivMarkupPct = m < 1 ? round2((m / (1 - m)) * 100) : 0;

  if (costBasis <= 0) {
    return {
      marginPct,
      equivalentMarkupPct: equivMarkupPct,
      costBasis: 0,
      bondAmount: 0,
      insuranceAmount: 0,
      taxAmount: 0,
      profitAmount: 0,
      sellingPrice: 0,
      pricePerGsf: 0,
      pricePerUnit: 0,
      iterations: 1,
    };
  }

  let sellingPrice = 0;
  let bondAmount = 0;
  let iterations = 1;

  if (!bondTiered) {
    const b = bondRatePct / 100;
    const denom = 1 - m - b - ins - tax;
    if (denom <= 0.05) {
      throw new Error("Combined margin, bond, insurance, and tax rates exceed 95%.");
    }
    sellingPrice = round2(costBasis / denom);
    bondAmount = round2(sellingPrice * b);
  } else {
    const baseDenom = 1 - m - ins - tax;
    if (baseDenom <= 0.05) {
      throw new Error("Combined margin, insurance, and tax rates exceed 95%.");
    }
    sellingPrice = costBasis / baseDenom;
    iterations = 0;
    for (let i = 0; i < 50; i++) {
      iterations += 1;
      const bAmt = computeTieredBondAmount(sellingPrice);
      const nextPrice = (costBasis + bAmt) / baseDenom;
      if (Math.abs(nextPrice - sellingPrice) < 1) {
        sellingPrice = round2(nextPrice);
        bondAmount = computeTieredBondAmount(sellingPrice);
        break;
      }
      sellingPrice = nextPrice;
      bondAmount = bAmt;
    }
  }

  const insuranceAmount = round2(sellingPrice * ins);
  const taxAmount = round2(sellingPrice * tax);
  const profitAmount = round2(sellingPrice * m);

  return {
    marginPct,
    equivalentMarkupPct: equivMarkupPct,
    costBasis: round2(costBasis),
    bondAmount,
    insuranceAmount,
    taxAmount,
    profitAmount,
    sellingPrice,
    pricePerGsf: gsf > 0 ? round2(sellingPrice / gsf) : 0,
    pricePerUnit: unitCount > 0 ? round2(sellingPrice / unitCount) : 0,
    iterations,
  };
}

export function getAaceIndicativeRange(estimateClass: string): {
  lowPct: number;
  highPct: number;
  standard: string;
} {
  switch (estimateClass) {
    case "class_5":
      return { lowPct: -25, highPct: 40, standard: "AACE 56R-08 Class 5 (Indicative)" };
    case "class_4":
      return { lowPct: -15, highPct: 25, standard: "AACE 56R-08 Class 4 (Indicative)" };
    case "class_3":
      return { lowPct: -10, highPct: 15, standard: "AACE 56R-08 Class 3 (Indicative)" };
    case "class_2":
      return { lowPct: -7.5, highPct: 10, standard: "AACE 56R-08 Class 2 (Indicative)" };
    case "class_1":
      return { lowPct: -4, highPct: 7, standard: "AACE 56R-08 Class 1 (Indicative)" };
    default:
      return { lowPct: -15, highPct: 25, standard: "AACE 56R-08 Class 4 (Indicative)" };
  }
}

export function computeLineExtendedCost(
  quantity: number,
  unitCost: number,
  escalationPct: number
): number {
  return round2(quantity * unitCost * (1 + escalationPct / 100));
}

export function computeFullEstimate(
  pursuitId: number,
  version: number,
  estimateClass: string,
  gsf: number,
  unitCount: number,
  rawItems: CalcLineItemInput[],
  commercial: CommercialParams
): ComputedEstimate {
  const items: ComputedLineItem[] = rawItems.map((item) => ({
    ...item,
    extendedCost: computeLineExtendedCost(item.quantity, item.unitCost, item.escalationPct),
  }));

  const directCostSubtotal = round2(items.reduce((acc, i) => acc + i.extendedCost, 0));

  const divMap = new Map<string, { subtotal: number; count: number }>();
  let gradeA = 0;
  let gradeB = 0;
  let gradeC = 0;

  for (const item of items) {
    const cur = divMap.get(item.csiDivision) ?? { subtotal: 0, count: 0 };
    cur.subtotal = round2(cur.subtotal + item.extendedCost);
    cur.count += 1;
    divMap.set(item.csiDivision, cur);

    if (item.confidenceGrade === "A") gradeA += item.extendedCost;
    else if (item.confidenceGrade === "B") gradeB += item.extendedCost;
    else gradeC += item.extendedCost;
  }

  const divisionRollups: ComputedDivisionRollup[] = Array.from(divMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([csiDivision, v]) => ({
      csiDivision,
      subtotal: v.subtotal,
      sharePct: directCostSubtotal > 0 ? round2((v.subtotal / directCostSubtotal) * 100) : 0,
      itemCount: v.count,
    }));

  const overheadAmount = round2(directCostSubtotal * (commercial.overheadPct / 100));
  const designContingencyAmount = round2(directCostSubtotal * (commercial.designContingencyPct / 100));
  const constructionContingencyAmount = round2(
    directCostSubtotal * (commercial.constructionContingencyPct / 100)
  );
  const escalationContingencyAmount = round2(
    directCostSubtotal * (commercial.escalationContingencyPct / 100)
  );

  const totalCostBasis = round2(
    directCostSubtotal +
      overheadAmount +
      designContingencyAmount +
      constructionContingencyAmount +
      escalationContingencyAmount
  );

  // A value saved before validation existed must not take down every page that lists
  // pursuits. Report it instead; the audit blocks release while it stands.
  let pricingError: string | undefined;
  const solve = (margin: number) =>
    solveCommercialPrice(
      totalCostBasis,
      margin,
      commercial.bondRatePct,
      commercial.bondTiered,
      commercial.insuranceRatePct,
      commercial.taxRatePct,
      gsf,
      unitCount
    );
  let selectedScenario: ComputedScenario;
  try {
    selectedScenario = solve(commercial.marginPct);
  } catch (err) {
    pricingError = err instanceof Error ? err.message : "Pricing inputs are invalid.";
    selectedScenario = {
      marginPct: commercial.marginPct,
      equivalentMarkupPct: 0,
      costBasis: totalCostBasis,
      bondAmount: 0,
      insuranceAmount: 0,
      taxAmount: 0,
      profitAmount: 0,
      sellingPrice: 0,
      pricePerGsf: 0,
      pricePerUnit: 0,
      iterations: 0,
    };
  }

  const scenarioMargins = [8, 10, 12, 15];
  if (!scenarioMargins.includes(commercial.marginPct)) {
    scenarioMargins.push(commercial.marginPct);
    scenarioMargins.sort((a, b) => a - b);
  }

  const scenarios = scenarioMargins.flatMap((m) => {
    try {
      return [solve(m)];
    } catch {
      return [];
    }
  });

  // Owner contingency sits outside the contractor's price: it is the owner's own reserve.
  const ownerContingencyAmount = round2(
    selectedScenario.sellingPrice * (commercial.ownerContingencyPct / 100)
  );
  const generalRequirements = round2(
    items
      .filter((i) => i.csiDivision.trim().startsWith("01"))
      .reduce((n, i) => n + i.extendedCost, 0)
  );
  // GMP presentation splits the same price; it never changes the total.
  const contingency = round2(
    designContingencyAmount + constructionContingencyAmount + escalationContingencyAmount
  );
  const gmpBreakdown = commercial.gmpMode
    ? {
        costOfWork: round2(directCostSubtotal - generalRequirements),
        generalRequirements,
        contingency,
        fee: round2(overheadAmount + selectedScenario.profitAmount),
        bondInsuranceTax: round2(
          selectedScenario.sellingPrice -
            directCostSubtotal -
            contingency -
            overheadAmount -
            selectedScenario.profitAmount
        ),
        guaranteedMaximumPrice: selectedScenario.sellingPrice,
      }
    : null;

  const range = getAaceIndicativeRange(estimateClass);
  const indicativeRange = {
    lowAmount: round2(selectedScenario.sellingPrice * (1 + range.lowPct / 100)),
    highAmount: round2(selectedScenario.sellingPrice * (1 + range.highPct / 100)),
    lowPct: range.lowPct,
    highPct: range.highPct,
    standard: range.standard,
  };

  return {
    pursuitId,
    version,
    items,
    divisionRollups,
    commercial,
    directCostSubtotal,
    overheadAmount,
    designContingencyAmount,
    constructionContingencyAmount,
    escalationContingencyAmount,
    totalCostBasis,
    selectedScenario,
    scenarios,
    gradeBreakdown: {
      gradeAPct: directCostSubtotal > 0 ? round2((gradeA / directCostSubtotal) * 100) : 0,
      gradeBPct: directCostSubtotal > 0 ? round2((gradeB / directCostSubtotal) * 100) : 0,
      gradeCPct: directCostSubtotal > 0 ? round2((gradeC / directCostSubtotal) * 100) : 0,
    },
    indicativeRange,
    ownerContingencyAmount,
    ownerBudgetTotal: round2(selectedScenario.sellingPrice + ownerContingencyAmount),
    gmpBreakdown,
    pricingError: pricingError ?? null,
  };
}

/**
 * Deterministic Class 4/5 Parametric Quantity & Cost Generator (Section 10).
 * Uses PNW/CA benchmark ratios by project type, location factor, and labor mode.
 */
export function generateParametricLineItems(params: {
  projectType: string;
  locationState: string;
  gsf: number;
  unitCount: number;
  floorCount: number;
  laborMode: string;
  escalationMonths: number;
}): Array<Omit<CalcLineItemInput, "id" | "pursuitId">> {
  const { projectType, locationState, gsf, unitCount, floorCount, laborMode, escalationMonths } = params;

  const locationMult = locationState === "CA" ? 1.14 : locationState === "WA" ? 1.07 : 1.0;
  const pwMult = laborMode === "prevailing_wage" ? 1.16 : laborMode === "both" ? 1.08 : 1.0;
  const annualEsc = 0.055; // 5.5% annual baseline blended PPI
  const escPct = round2(((escalationMonths ?? 6) / 12) * annualEsc * 100);
  const units = unitCount > 0 ? unitCount : Math.max(1, Math.round(gsf / 850));
  const footprintSf = Math.max(1000, Math.round(gsf / Math.max(1, floorCount)));

  const templates: Array<{
    csiDivision: string;
    csiCode: string;
    description: string;
    quantity: number;
    unit: string;
    baseUnitCost: number;
    openShopRate: number | null;
    pwRate: number | null;
    tradeEscMult: number;
    sourceRef: string;
    grade: "B" | "C";
  }> = [
    {
      csiDivision: "01 - General Requirements",
      csiCode: "01 50 00",
      description: "Temporary facilities, site logistics, staging, final cleaning & closeout",
      quantity: gsf,
      unit: "GSF",
      baseUnitCost: projectType === "adaptive_reuse" ? 16.5 : 13.5,
      openShopRate: 78,
      pwRate: 104,
      tradeEscMult: 0.7,
      sourceRef: "Parametric benchmark: PNW 2026 General Requirements",
      grade: "C",
    },
    {
      csiDivision: "02 - Existing Conditions",
      csiCode: "02 41 00",
      description:
        projectType === "adaptive_reuse" || projectType === "substantial_rehab"
          ? "Selective demolition, hazmat survey & abatement allowance (asbestos/lead)"
          : "Site clearing, erosion control & existing utility disconnect",
      quantity: gsf,
      unit: "GSF",
      baseUnitCost:
        projectType === "adaptive_reuse"
          ? 24.0
          : projectType === "substantial_rehab"
          ? 18.5
          : 6.0,
      openShopRate: 74,
      pwRate: 102,
      tradeEscMult: 0.9,
      sourceRef: "Section 11 Project-Type Checklist & Parametric Model",
      grade: "C",
    },
    {
      csiDivision: "03 - Concrete",
      csiCode: "03 30 00",
      description:
        projectType === "multifamily" || projectType === "mixed_use"
          ? "Foundations, slab-on-grade, and podium transfer slab"
          : "Seismic shear wall footings, floor slab infill & patching",
      quantity: footprintSf,
      unit: "SF",
      baseUnitCost:
        projectType === "multifamily" || projectType === "mixed_use" ? 68.0 : 34.0,
      openShopRate: 84,
      pwRate: 118,
      tradeEscMult: 1.1,
      sourceRef: "Parametric ratio: Footprint SF x Concrete Benchmark",
      grade: "B",
    },
    {
      csiDivision: "05 - Metals",
      csiCode: "05 12 00",
      description:
        projectType === "adaptive_reuse"
          ? "Seismic steel collector beams, stair framing & miscellaneous metals"
          : "Structural steel framing, stairs, guardrails & podium embeds",
      quantity: gsf,
      unit: "GSF",
      baseUnitCost: projectType === "adaptive_reuse" ? 21.0 : 15.5,
      openShopRate: 92,
      pwRate: 129,
      tradeEscMult: 1.6, // Elevated steel volatility (AGC Oct 2026 +32.9%)
      sourceRef: "Parametric ratio + AGC Oct 2026 Steel Volatility Factor",
      grade: "C",
    },
    {
      csiDivision: "06 - Wood & Plastics",
      csiCode: "06 10 00",
      description: "Rough carpentry, framing, sheathing, blocking & finish millwork",
      quantity: gsf,
      unit: "GSF",
      baseUnitCost:
        projectType === "multifamily" || projectType === "mixed_use" ? 32.0 : 19.0,
      openShopRate: 82,
      pwRate: 114,
      tradeEscMult: 0.9,
      sourceRef: "Parametric benchmark: Wood Framing & Millwork",
      grade: "B",
    },
    {
      csiDivision: "07 - Thermal & Moisture",
      csiCode: "07 50 00",
      description: "Roofing, waterproofing, mineral wool insulation & firestopping",
      quantity: Math.round(footprintSf * 1.15 + gsf * 0.25),
      unit: "SF",
      baseUnitCost: 19.5,
      openShopRate: 80,
      pwRate: 112,
      tradeEscMult: 1.15,
      sourceRef: "Parametric ratio: Envelope & Roof Area Benchmark",
      grade: "C",
    },
    {
      csiDivision: "08 - Openings",
      csiCode: "08 50 00",
      description: "Exterior windows, storefront glazing, unit entry & interior doors",
      quantity: units,
      unit: "UNIT",
      baseUnitCost: projectType === "adaptive_reuse" ? 14500 : 11200,
      openShopRate: 85,
      pwRate: 116,
      tradeEscMult: 1.2,
      sourceRef: "Parametric ratio: Openings per Residential Unit",
      grade: "C",
    },
    {
      csiDivision: "09 - Finishes",
      csiCode: "09 29 00",
      description: "Gypsum board assemblies, fire separations, flooring, tile & painting",
      quantity: gsf,
      unit: "GSF",
      baseUnitCost: 29.5,
      openShopRate: 76,
      pwRate: 108,
      tradeEscMult: 0.85,
      sourceRef: "Parametric benchmark: Multifamily Interior Finishes",
      grade: "B",
    },
    {
      csiDivision: "14 - Conveying Equipment",
      csiCode: "14 21 00",
      description:
        projectType === "adaptive_reuse"
          ? "Passenger elevator modernization / shaft addition (long-lead)"
          : "MRL passenger elevators (long-lead procurement tracked by A13)",
      quantity: Math.max(1, Math.ceil(units / 65)),
      unit: "EA",
      baseUnitCost: 185000 + floorCount * 22000,
      openShopRate: 115,
      pwRate: 158,
      tradeEscMult: 1.25,
      sourceRef: "A13 Lead-Time Benchmark: Elevator Count by Unit Load",
      grade: "C",
    },
    {
      csiDivision: "21 - Fire Suppression",
      csiCode: "21 13 00",
      description: "NFPA 13 / 13R automatic fire sprinkler system & standpipes",
      quantity: gsf,
      unit: "GSF",
      baseUnitCost: 7.25,
      openShopRate: 94,
      pwRate: 132,
      tradeEscMult: 1.1,
      sourceRef: "Parametric benchmark: Fire Protection $/GSF",
      grade: "B",
    },
    {
      csiDivision: "22 - Plumbing",
      csiCode: "22 00 00",
      description: "Domestic water, DWV risers, fixtures & central hot water plant",
      quantity: units,
      unit: "UNIT",
      baseUnitCost: 16800,
      openShopRate: 98,
      pwRate: 138,
      tradeEscMult: 1.35, // Copper/brass sensitivity
      sourceRef: "Parametric ratio: Plumbing Cost per Unit + Copper Index",
      grade: "B",
    },
    {
      csiDivision: "23 - HVAC",
      csiCode: "23 00 00",
      description: "Heat-pump / VRF mechanical systems, corridor make-up air & exhaust",
      quantity: gsf,
      unit: "GSF",
      baseUnitCost: 26.5,
      openShopRate: 96,
      pwRate: 135,
      tradeEscMult: 1.3,
      sourceRef: "Parametric benchmark: PNW Energy Code HVAC $/GSF",
      grade: "C",
    },
    {
      csiDivision: "26 - Electrical",
      csiCode: "26 00 00",
      description: "Service switchgear (long-lead), distribution, lighting & fire alarm",
      quantity: gsf,
      unit: "GSF",
      baseUnitCost: 24.0,
      openShopRate: 102,
      pwRate: 142,
      tradeEscMult: 1.45, // Copper & switchgear lead-time exposure
      sourceRef: "Parametric benchmark: Electrical + Switchgear Exposure",
      grade: "C",
    },
  ];

  return templates.map((t) => ({
    csiDivision: t.csiDivision,
    csiCode: t.csiCode,
    description: t.description,
    quantity: t.quantity,
    unit: t.unit,
    unitCost: round2(t.baseUnitCost * locationMult * pwMult),
    laborRateOpenShop: t.openShopRate ? round2(t.openShopRate * locationMult) : null,
    laborRatePrevailing: t.pwRate ? round2(t.pwRate * locationMult) : null,
    escalationPct: round2(escPct * t.tradeEscMult),
    sourceRef: t.sourceRef,
    confidenceGrade: t.grade,
    quoteValidUntil: null,
    isAiUnconfirmed: t.grade === "C",
  }));
}
