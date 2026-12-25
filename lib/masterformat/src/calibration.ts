import { historical } from "./history";
export const adjustments = [
  "Time / escalation",
  "Geography",
  "Building size",
  "Labor basis",
  "Complexity",
  "Occupied work",
  "Delivery",
  "Scope completeness",
];
export const causes = [
  "Unit pricing",
  "Productivity",
  "Quantity",
  "Missing scope",
  "Escalation",
  "Design development",
  "Owner change",
  "Unforeseen conditions",
  "Subcontractor market",
  "Mixed / unresolved",
];
type Row = {
  project?: string;
  name: string;
  section: string;
  market: string;
  unit: string;
  kind: string;
  amount: number;
  quantity?: number;
  laborHours?: number;
  document?: string;
  effective: string;
  projectType?: string;
  laborBasis?: string;
  delivery?: string;
  maturity?: string;
};
type Rate = { key: string; revision: number; item: Row; archived: boolean };
type Event = {
  revision: number;
  decision: {
    target: string;
    cause?: string;
    factors?: number[];
    excluded?: number;
    action: string;
    evidence: string;
  };
  factor: number;
};
const key = (...values: (string | undefined)[]) =>
  JSON.stringify(
    values.map((x) => (x ?? "").trim().toLowerCase().replace(/\s+/g, " ")),
  );
export const jobKey = (r: Row) => key(r.project, r.market);
const cents = (x: number) => Math.round(x * 100);
export function comparison(
  e: Row,
  a: Row,
  factors: number[] = [],
  excluded = 0,
) {
  const factor = factors.reduce((v, x) => v * (1 + x / 100), 1),
    base = e.amount * factor;
  const eq = e.quantity,
    aq = a.quantity;
  const net = a.amount - (aq ? excluded / aq : 0);
  const price = eq && aq ? cents(e.amount * eq) : null,
    cost = eq && aq ? cents(a.amount * aq) : null;
  const total =
    price !== null && cost !== null && aq && eq
      ? {
          estimate: price / 100,
          actual: cost / 100,
          delta: (cost - price) / 100,
          quantity: (cents(e.amount * aq) - price) / 100,
          normalization: (cents(base * aq) - cents(e.amount * aq)) / 100,
          rate: (cost - cents(excluded) - cents(base * aq)) / 100,
        }
      : null;
  const productivity =
    eq && aq && e.laborHours && a.laborHours
      ? a.laborHours / aq / (e.laborHours / eq)
      : null;
  return { total, base, factor, net, ratio: net / base, productivity };
}
function median(sorted: number[]) {
  const i = Math.floor(sorted.length / 2);
  return (sorted[i] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
}
export function calibration<R extends Rate, E extends Event>(
  rates: R[],
  events: E[],
) {
  const latest = new Map<string, R>();
  for (const r of rates)
    if ((latest.get(r.key)?.revision ?? -1) < r.revision) latest.set(r.key, r);
  const rows = [...latest.values()].filter(
    (r) => !r.archived && r.item.project && historical(r.item.kind),
  );
  const decisions = new Map(
    events.map((e) => [e.decision.target, e] as const).reverse(),
  );
  const matched = new Map<string, R[]>();
  for (const r of rows) {
    const i = r.item;
    if (!["estimate", "actual"].includes(i.kind)) continue;
    const id = key(i.project, i.market, i.section, i.name, i.unit);
    const list = matched.get(id) ?? [];
    list.push(r);
    matched.set(id, list);
  }
  const unmatched: { rows: R[]; reason: string }[] = [];
  const pairs = [...matched.values()].flatMap((list) => {
    const e = list.find((x) => x.item.kind === "estimate"),
      a = list.find((x) => x.item.kind === "actual");
    if (!e || !a || list.length !== 2 || a.item.effective < e.item.effective) {
      unmatched.push({
        rows: list,
        reason:
          list.length > 2 || (list.length === 2 && (!e || !a))
            ? "Ambiguous records"
            : !e
              ? "Missing estimate"
              : !a
                ? "Missing actual"
                : "Actual predates estimate",
      });
      return [];
    }
    const id = `${e.revision}:${a.revision}`,
      review = decisions.get(id),
      d = review?.decision;
    return [
      {
        id,
        e,
        a,
        review,
        ...comparison(e.item, a.item, d?.factors, d?.excluded),
      },
    ];
  });
  const groups = new Map<string, typeof pairs>();
  for (const p of pairs) {
    const i = p.e.item,
      d = p.review?.decision;
    if (
      !d ||
      !i.document?.trim() ||
      !p.a.item.document?.trim() ||
      d.excluded ||
      !(
        d.cause === "Unit pricing" ||
        (d.cause === "Productivity" && p.productivity)
      )
    )
      continue;
    const id = key(
      d.cause,
      i.market,
      i.section,
      i.name,
      i.unit,
      i.projectType,
      i.laborBasis,
      i.delivery,
      i.maturity,
    );
    const group = groups.get(id) ?? [];
    group.push(p);
    groups.set(id, group);
  }
  const recommendations = [...groups].map(([id, items]) => {
    const productivity = items[0].review!.decision.cause === "Productivity";
    const values = items
        .map((p) => (productivity ? p.productivity! : p.ratio))
        .sort((a, b) => a - b),
      n = values.length;
    const factor = median(values),
      evidence = items
        .map((p) => p.review!.revision)
        .sort((a, b) => a - b)
        .join(",");
    // Each project contributes once per cohort. Predict each held-out ratio from the other projects only.
    const error = (predict: boolean) =>
      values.reduce((v, x, i) => {
        const remaining = n - 1;
        const at = (j: number) => values[j >= i ? j + 1 : j];
        const estimate =
          predict && remaining
            ? (at(Math.floor(remaining / 2)) +
                at(Math.floor((remaining - 1) / 2))) /
              2
            : 1;
        return v + Math.abs(estimate / x - 1) / n;
      }, 0);
    const before = error(false),
      after = error(true),
      last = decisions.get(id),
      current = last?.decision.evidence === evidence ? last : undefined;
    const eligible =
      n >= 3 &&
      factor >= 0.5 &&
      factor <= 1.5 &&
      Math.abs(factor - 1) >= 0.02 &&
      after < before;
    return {
      id,
      items,
      productivity,
      n,
      factor,
      evidence,
      before,
      after,
      last,
      current,
      eligible,
    };
  });
  return { rows, pairs, unmatched, recommendations, decisions };
}
