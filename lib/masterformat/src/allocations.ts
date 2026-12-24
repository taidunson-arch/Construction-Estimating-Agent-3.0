import type { RollupLineInput } from "./types";

// Provisional cost weights for recognized composite scopes. Not crew or wage shares.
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
  // Preserve the Sitka HUD 80/20 specialties and 50/25/25 site-work groupings.
  "10 00 00": {
    description:
      "Mailboxes, signage, toilet accessories, fire extinguishers & cabinets, corridor/unit specialties",
    source:
      "Section 11 New Multifamily checklist — commonly omitted; per-unit allowance (PNW 2026)",
    parts: [
      ["10 55 13", 15, "Central mailboxes"],
      ["10 14 00", 10, "Building and unit signage"],
      ["10 28 00", 30, "Toilet and bath accessories"],
      ["10 44 13", 5, "Fire extinguisher cabinets"],
      ["10 44 16", 5, "Portable fire extinguishers"],
      ["10 26 00", 15, "Corridor and unit protection (assumed)"],
      ["12 21 00", 20, "Window blinds (HUD mapping allowance)"],
    ],
  },
  "27 00 00": {
    description:
      "Structured cabling, access control, intercom/entry, CCTV, Wi-Fi backbone (not in Div 26 template)",
    source:
      "Section 11 All-Projects checklist — low-voltage carve-out from Div 26 benchmark",
    parts: [
      ["27 10 00", 35, "Structured cabling excluding Wi-Fi backbone"],
      ["27 13 00", 15, "Wi-Fi backbone cabling"],
      ["27 51 23", 10, "Entry intercom"],
      ["28 10 00", 25, "Access control"],
      ["28 20 00", 15, "CCTV surveillance"],
    ],
  },
  "32 00 00": {
    description:
      "Full-block frontage & streetscape (Portland PBOT standards, 4 frontages ~800 LF), interior courtyard hardscape, planting & irrigation",
    source:
      "Section 11 New Multifamily checklist — site-work gap in A3 template; Pearl District 200x200 block, Grade C allowance",
    parts: [
      ["32 16 00", 50, "Frontage sidewalks, curbs and streetscape"],
      ["32 14 00", 25, "Courtyard hardscape (assumed unit paving)"],
      ["32 93 00", 17, "Planting and street trees"],
      ["32 84 00", 8, "Planting irrigation"],
    ],
  },
  "33 00 00": {
    description:
      "New water/fire/sanitary/storm services & stormwater management (Portland SWMM), dry utility conduits & transformer vault",
    source:
      "Section 11 All-Projects checklist — utility service upgrades commonly missed; LS allowance",
    parts: [
      ["33 14 17", 25, "Domestic and fire water service laterals"],
      ["33 31 00", 15, "Sanitary service piping"],
      ["33 42 00", 15, "Storm service conveyance"],
      ["33 46 00", 20, "Stormwater management"],
      ["33 71 19", 15, "Dry utility conduits"],
      ["33 05 63", 10, "Transformer vault (assumed concrete)"],
    ],
  },
};

export function allocateAllowances(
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
    const approval = line.sectionApproval;
    if (
      approval &&
      (approval.parts.length !== plan.parts.length ||
        approval.parts.some(
          (part, i) =>
            part.code !== plan.parts[i]?.[0] ||
            !Number.isInteger(part.points) ||
            part.points < 0,
        ) ||
        approval.parts.reduce((sum, p) => sum + p.points, 0) !== 10000)
    )
      throw new Error("Invalid approved section allocation");
    const cents = Math.round(line.extendedCost * 100);
    if (
      !Number.isSafeInteger(cents * 10000) ||
      plan.parts.reduce((n, [, pct]) => n + pct, 0) !== 100
    )
      throw new Error(`Invalid MasterFormat allocation for ${line.id}`);
    // Round cumulative boundaries, not individual shares, to conserve every cent.
    let pct = 0,
      prior = 0;
    return plan.parts.map(([code, share, scope], i) => {
      const part = approval?.parts[i];
      const points = part?.points ?? share * 100;
      pct += points;
      const boundary = Math.round((cents * pct) / 10000);
      const extendedCost = (boundary - prior) / 100;
      prior = boundary;
      return {
        id: `${line.id}:${code}`,
        csiCode: code,
        csiDivision: code.slice(0, 2),
        description: scope,
        extendedCost,
        confidenceGrade: part?.grade ?? "C",
        sourceRef: line.sourceRef,
        allocation: {
          parentId: line.id,
          parentCode: line.csiCode,
          parentCost: line.extendedCost,
          sharePct: points / 100,
          evidence: part?.evidence,
          approval: approval
            ? `Approved #${approval.revision} · ${approval.actor}`
            : undefined,
        },
      };
    });
  });
}
