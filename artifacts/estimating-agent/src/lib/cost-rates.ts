import type {
  CostRate,
  RateItem,
  SectionPricing,
} from "@workspace/api-client-react";
export const kinds: Record<RateItem["kind"], string> = {
  material: "Material",
  productivity: "Labor productivity",
  labor: "Loaded labor",
  reference: "Wage reference",
  equipment: "Equipment",
  quote: "Subcontractor quote",
  award: "Awarded contract",
  bid: "Historical bid",
  estimate: "Historical estimate",
  actual: "Actual cost",
  location: "Geographic adjustment",
  escalation: "Annual escalation",
};
export function installationHours(laborHours: string, quantity: string) {
  const result = Number(laborHours) / Number(quantity);
  return Number(laborHours) > 0 &&
    Number(quantity) > 0 &&
    Number.isFinite(result) &&
    result >= 0.00005
    ? Number(result.toFixed(4))
    : null;
}
export const markets = ["Portland, OR", "Seattle, WA", "Sacramento, CA"];
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Los_Angeles" }).format(
    new Date(),
  );
export function latest(rows: CostRate[]) {
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(r.key) && seen.add(r.key));
}
export function status(rate: CostRate, date = today()) {
  const r = rate.item;
  if (rate.archived) return "Archived";
  if (date < r.effective) return "Upcoming";
  if (r.expires && date > r.expires) return "Expired";
  if (r.kind === "reference") return "Reference only";
  if (!r.expires && Date.parse(date) - Date.parse(r.effective) > 180 * 86400000)
    return "Review age";
  return "In date";
}
export function rateText(r: RateItem) {
  const a = r.amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
  return r.kind === "productivity"
    ? `${a} h/${r.unit}`
    : r.kind === "escalation"
      ? `${a}% / yr`
      : r.kind === "location"
        ? `${a}%`
        : `$${a} / ${r.unit}`;
}
export const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();
export function matches(
  rate: CostRate,
  code: string,
  market: string,
  method: string,
  unit: string,
) {
  const r = rate.item;
  return (
    !rate.archived &&
    same(r.market, market) &&
    (!r.section || r.section === code) &&
    (method === "quote"
      ? r.kind === "quote"
      : [
          "labor",
          "equipment",
          "productivity",
          "material",
          "escalation",
        ].includes(r.kind)) &&
    (!unit.trim() ||
      ["labor", "equipment", "escalation"].includes(r.kind) ||
      same(unit, r.unit))
  );
}
export function projectRate(
  rate: CostRate,
  modifier: CostRate | undefined,
  from: string,
  to: string,
) {
  const r = rate.item;
  if (r.kind === "escalation") {
    const days = (Date.parse(to) - Date.parse(from)) / 86400000;
    if (!(days >= 0)) return null;
    const pct = ((1 + r.amount / 100) ** (days / 365) - 1) * 100;
    return pct <= 100 ? Number(pct.toFixed(4)) : null;
  }
  const amount = r.amount * (1 + (modifier?.item.amount ?? 0) / 100);
  return Number(amount.toFixed(4));
}
export function copyRate(
  p: SectionPricing,
  rate: CostRate,
  amount: number,
  modifier?: CostRate,
  period?: string,
): SectionPricing {
  const r = rate.item,
    kind = r.kind;
  const fields: Partial<Record<RateItem["kind"], keyof SectionPricing>> = {
    material: "material",
    labor: "labor",
    equipment: "equipmentRate",
    productivity: "hours",
    quote: "quote",
    escalation: "escalation",
  };
  const field = fields[kind];
  if (!field) throw new Error("Reference is not a pricing input");
  const describe = (e: CostRate) =>
    `${e.item.name} · ${e.item.market} · ${e.item.effective} · ${e.revision ? "revision #" + e.revision : e.actor} · ${e.item.source}`;
  const source = `${kind}: ${describe(rate)}${modifier ? ` · ${modifier.item.amount}% adjustment #${modifier.revision} to ${modifier.item.market}` : ""}${period ? " · " + period : ""} → ${amount}`;
  return {
    ...p,
    [field]: String(amount),
    ...(["productivity", "material", "quote"].includes(kind)
      ? { unit: r.unit }
      : {}),
    ...(kind === "quote" ? { expiry: r.expires, vendor: r.vendor } : {}),
    rateSources: [
      ...(p.rateSources ?? []).filter((s) => !s.startsWith(kind + ":")),
      source,
    ],
  };
}
