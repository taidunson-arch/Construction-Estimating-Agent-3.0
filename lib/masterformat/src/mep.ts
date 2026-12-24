import type { RollupLineInput } from "./types";

// Provisional cost weights for the three A3 composite scopes. Not crew or wage shares.
const templates: Record<
  string,
  { description: string; source: string; parts: [string, number, string][] }
> = {
  "22 00 00": {
    description:
      "Domestic water, DWV risers, fixtures & central hot water plant",
    source: "Parametric ratio: Plumbing Cost per Unit + Copper Index",
    parts: [
      ["22 11 16", 30, "Domestic water distribution"],
      ["22 13 16", 25, "Drain, waste and vent risers"],
      ["22 40 00", 30, "Plumbing fixtures"],
      ["22 30 00", 15, "Central hot water plant (fuel not specified)"],
    ],
  },
  "23 00 00": {
    description:
      "Heat-pump / VRF mechanical systems, corridor make-up air & exhaust",
    source: "Parametric benchmark: PNW Energy Code HVAC $/GSF",
    parts: [
      ["23 81 29", 70, "Heat pump / VRF system"],
      ["23 74 33", 20, "Corridor make-up air (assumed dedicated unit)"],
      ["23 34 23", 10, "Exhaust ventilation"],
    ],
  },
  "26 00 00": {
    description:
      "Service switchgear (long-lead), distribution, lighting & fire alarm",
    source: "Parametric benchmark: Electrical + Switchgear Exposure",
    parts: [
      ["26 23 00", 20, "Service switchgear (assumed low voltage)"],
      ["26 24 00", 20, "Switchboards and unit panels"],
      ["26 05 19", 30, "Distribution wiring"],
      ["26 50 00", 22, "Lighting"],
      ["28 46 00", 8, "Fire alarm carried in electrical budget"],
    ],
  },
};

export function allocateMep(
  items: RollupLineInput[],
  listed: (code: string) => boolean,
): RollupLineInput[] {
  return items.flatMap((line): RollupLineInput[] => {
    const plan = templates[line.csiCode];
    if (
      !plan ||
      line.description !== plan.description ||
      line.sourceRef?.split(" | Labor re-rated to ")[0] !== plan.source ||
      line.confidenceGrade === "A" ||
      !line.csiDivision?.startsWith(line.csiCode.slice(0, 2)) ||
      !plan.parts.every(([code]) => listed(code))
    )
      return [line];
    const cents = Math.round(line.extendedCost * 100);
    if (
      !Number.isSafeInteger(cents * 100) ||
      plan.parts.reduce((n, [, pct]) => n + pct, 0) !== 100
    )
      throw new Error(`Invalid MEP allocation for ${line.id}`);
    // Round cumulative boundaries, not individual shares, to conserve every cent.
    let pct = 0,
      prior = 0;
    return plan.parts.map(([code, share, scope]) => {
      pct += share;
      const boundary = Math.round((cents * pct) / 100);
      const extendedCost = (boundary - prior) / 100;
      prior = boundary;
      return {
        id: `${line.id}:${code}`,
        csiCode: code,
        csiDivision: code.slice(0, 2),
        description: scope,
        extendedCost,
        confidenceGrade: "C",
        sourceRef: line.sourceRef,
        allocation: {
          parentId: line.id,
          parentCode: line.csiCode,
          parentCost: line.extendedCost,
          sharePct: share,
        },
      };
    });
  });
}
