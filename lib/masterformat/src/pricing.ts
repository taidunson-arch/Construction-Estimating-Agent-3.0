/** Shared by the live preview and the transactional pricing approval. */
interface Rates {
  method: "build" | "quote";
  quantity: string;
  unit: string;
  material: string;
  hours: string;
  labor: string;
  equipmentHours: string;
  equipmentRate: string;
  quote: string;
  vendor: string;
  expiry: string;
  escalation: string;
}
const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const decimal = (value: string) =>
  /^\d+(\.\d{1,4})?$/.test(value) && Number(value) <= 1e9;
export function priceSection(p: Rates) {
  if (!p.unit.trim() || !decimal(p.quantity) || Number(p.quantity) <= 0)
    return { error: "Enter a positive quantity and its unit." } as const;
  if (!decimal(p.escalation) || Number(p.escalation) > 100)
    return { error: "Enter line escalation from 0 to 100%." } as const;
  const quote = p.method === "quote";
  if (quote) {
    if (!decimal(p.quote) || !Number(p.quote) || !p.vendor.trim())
      return {
        error: "Enter a subcontractor and a positive all-in unit price.",
      } as const;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(p.expiry) ||
      !Number.isFinite(Date.parse(p.expiry)) ||
      new Date(p.expiry).toISOString().slice(0, 10) !== p.expiry
    )
      return { error: "Enter the quote validity date." } as const;
  } else {
    if (
      ![p.material, p.hours, p.labor, p.equipmentHours, p.equipmentRate].every(
        decimal,
      )
    )
      return {
        error: "Use nonnegative rates and hours with up to four decimals.",
      } as const;
    if (
      !!Number(p.hours) !== !!Number(p.labor) ||
      !!Number(p.equipmentHours) !== !!Number(p.equipmentRate)
    )
      return {
        error:
          "Enter both hours per unit and hourly rate for each resource used.",
      } as const;
  }
  const quantity = Number(p.quantity),
    escalationPct = Number(p.escalation);
  const unitCost = money(
    quote
      ? Number(p.quote)
      : Number(p.material) +
          Number(p.hours) * Number(p.labor) +
          Number(p.equipmentHours) * Number(p.equipmentRate),
  );
  const amount = money(quantity * unitCost * (1 + escalationPct / 100));
  if (amount <= 0 || amount > 1e11)
    return {
      error: "Enter a positive cost within the estimate range.",
    } as const;
  const detail = quote
    ? `${p.vendor.trim()} · $${p.quote}/${p.unit} all-in · valid through ${p.expiry}`
    : `Material $${p.material} + labor ${p.hours} h × $${p.labor}/h + equipment ${p.equipmentHours} h × $${p.equipmentRate}/h per ${p.unit}`;
  return {
    amount,
    unitCost,
    quantity,
    unit: p.unit.trim(),
    escalationPct,
    detail,
  };
}
