import { classifyCode } from "./index";
export const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export const cents = (x: number) => Math.round(x * 100);
type Sheet = {
  trade: string;
  scope: { name: string; section: string; qty: number; unit: string }[];
  bids: {
    vendor: string;
    amount: number;
    source: string;
    qualified: boolean;
    confirmed: boolean;
    cells: { status: string; plug: number; basis: string }[];
  }[];
  actor: string;
  exception: string;
  selected: string;
  reason: string;
};
export function level(sheet: Sheet) {
  const values = sheet.bids
      .map((b) => cents(b.amount))
      .filter((v) => v > 0)
      .sort((a, b) => a - b),
    mid = Math.floor(values.length / 2);
  const median = values.length
    ? (values[mid] + values[Math.floor((values.length - 1) / 2)]) / 200
    : 0;
  const qualified = sheet.bids.filter(
    (b) => b.qualified && b.amount > 0,
  ).length;
  const rows = sheet.bids.map((b) => {
    const gaps = sheet.scope.filter(
      (_, i) => b.cells[i]?.status !== "included",
    ).length;
    const missing = sheet.scope
      .filter((_, i) => {
        const c = b.cells[i];
        return (
          !c ||
          c.status === "unknown" ||
          (c.status === "excluded" &&
            (cents(c.plug) <= 0 ||
              cents(c.plug) / 100 !== c.plug ||
              !c.basis.trim()))
        );
      })
      .map((s) => s.name);
    const add = b.cells.reduce(
      (n, c) => n + (c.status === "excluded" ? cents(c.plug) : 0),
      0,
    );
    const low =
      b.amount > 0 && cents(b.amount) * 200 < Math.round(median * 200) * 85;
    const issues = [
      ...(!b.vendor.trim() ||
      !b.source.trim() ||
      cents(b.amount) <= 0 ||
      cents(b.amount) / 100 !== b.amount
        ? ["Check bidder, price and source"]
        : []),
      ...(!b.qualified ? ["Not prequalified"] : []),
      ...(low && !b.confirmed ? ["Confirm low bid"] : []),
      ...(missing.length ? [`${missing.length} unresolved`] : []),
    ];
    return {
      vendor: b.vendor,
      base: b.amount,
      plugs: add / 100,
      total:
        missing.length || cents(b.amount) <= 0
          ? null
          : (cents(b.amount) + add) / 100,
      issues,
      low,
      gaps,
      missing,
    };
  });
  const ranked = rows
    .filter((r) => !r.issues.length)
    .sort((a, b) => a.total! - b.total! || a.gaps - b.gaps);
  const best = ranked[0];
  const tie =
    !!best && best.total === ranked[1]?.total && best.gaps === ranked[1]?.gaps;
  return { rows, median, qualified, best: tie ? undefined : best, tie };
}
export function issue(s: Sheet) {
  if (!s.trade.trim() || !s.actor.trim()) return "Enter a trade and reviewer.";
  if (!s.scope.length || !s.bids.length) return "Add scope and a bidder.";
  for (const names of [
    s.bids.map((b) => clean(b.vendor)),
    s.scope.map((c) => clean(c.name)),
  ])
    if (names.includes("") || new Set(names).size !== names.length)
      return "Give each bidder and scope item a unique name.";
  for (const r of s.scope)
    if (r.section && classifyCode(r.section).status !== "exact")
      return "Use listed MasterFormat sections or leave the code blank.";
  for (const b of s.bids) {
    if (!b.source.trim() || b.amount <= 0 || b.cells.length !== s.scope.length)
      return "Every proposal needs a base price, source and complete matrix.";
    if (
      [b.amount, ...b.cells.map((c) => c.plug)].some(
        (n) => n < 0 || !Number.isFinite(n) || cents(n) / 100 !== n,
      )
    )
      return "Use positive dollar amounts with at most two decimal places.";
    if (b.cells.some((c) => c.status !== "excluded" && (c.plug || c.basis)))
      return "Only exclusions may carry a plug.";
  }
  if (s.selected) {
    const result = level(s);
    const choice = result.rows.find((r) => r.vendor === s.selected);
    if (!choice || choice.issues.length)
      return "Resolve qualification, pricing and scope for the selected bidder.";
    if (!s.reason.trim()) return "Explain the buyout decision.";
    if (result.qualified < 3 && !s.exception.trim())
      return "Document why fewer than three qualified bids are available.";
  }
  return "";
}
export function canonical(
  name: string,
  pages: { vendor: string; aliases: string[] }[],
) {
  return (
    pages.find((m) =>
      [m.vendor, ...m.aliases].some((n) => clean(n) === clean(name)),
    )?.vendor ?? name.trim()
  );
}
