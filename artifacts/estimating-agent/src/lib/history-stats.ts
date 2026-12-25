import type { RateItem } from "@workspace/api-client-react";
import { historical } from "@workspace/masterformat/history";
export interface Target {
  market: string;
  date: string;
  annual: number;
  gsf: number;
  elasticity: number;
}
const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const group = (r: RateItem) =>
  [r.section, clean(r.unit), r.kind, clean(r.market)].join("|");
export const pairKey = (r: RateItem) =>
  [r.project ?? "", r.market, r.name, r.section, r.unit].map(clean).join("|");
function quantile(a: number[], q: number) {
  const i = (a.length - 1) * q;
  const j = Math.floor(i);
  return a[j] + (a[Math.ceil(i)] - a[j]) * (i - j);
}
export function benchmarks(rows: RateItem[], target: Target) {
  const groups = new Map<
    string,
    {
      item: RateItem;
      amount: number;
      geo: number;
      time: number;
      size: number;
      age: number;
    }[]
  >();
  const excluded: { item: RateItem; reason: string }[] = [];
  const factors = rows
    .filter(
      (r) =>
        r.kind === "location" &&
        r.effective <= target.date &&
        (!r.expires || r.expires >= target.date),
    )
    .sort(
      (a, b) =>
        Number(!!b.section) - Number(!!a.section) ||
        b.effective.localeCompare(a.effective),
    );
  for (const r of rows.filter((i) => historical(i.kind))) {
    const omit = (reason: string) => excluded.push({ item: r, reason });
    if (r.effective > target.date) {
      omit("After target date");
      continue;
    }
    const cross = target.market && clean(r.market) !== clean(target.market);
    const factor = cross
      ? factors.find(
          (f) =>
            clean(f.market) === clean(target.market) &&
            clean(f.origin) === clean(r.market) &&
            (!f.section || f.section === r.section),
        )
      : undefined;
    if (cross && !factor) {
      omit("No geographic factor");
      continue;
    }
    if (target.elasticity && !r.gsf) {
      omit("Missing project GSF");
      continue;
    }
    const age = (Date.parse(target.date) - Date.parse(r.effective)) / 86400000;
    const geo = 1 + (factor?.amount ?? 0) / 100,
      time = (1 + target.annual / 100) ** (age / 365),
      size = target.elasticity ? (target.gsf / r.gsf!) ** target.elasticity : 1;
    const amount = r.amount * geo * time * size;
    if (!Number.isFinite(amount) || amount <= 0) {
      omit("Invalid adjustment");
      continue;
    }
    const key = group({ ...r, market: target.market || r.market });
    const g = groups.get(key) ?? [];
    g.push({ item: r, amount, geo, time, size, age });
    groups.set(key, g);
  }
  return {
    excluded,
    groups: Array.from(groups.entries())
      .map(([key, g]) => {
        const values = g.map((i) => i.amount).sort((a, b) => a - b),
          n = g.length;
        const q1 = quantile(values, 0.25),
          q3 = quantile(values, 0.75),
          iqr = q3 - q1;
        const projects = new Set(
          g.map((r) => clean(r.item.project ?? "")).filter(Boolean),
        ).size;
        const details = g.map((row) => {
          const outlier =
            n >= 4 &&
            (row.amount < q1 - 1.5 * iqr || row.amount > q3 + 1.5 * iqr);
          const score = Math.round(
            35 * Math.max(0, 1 - row.age / 1825) +
              35 * Math.min(projects / 5, 1) +
              (row.item.document?.trim() ? 30 : 0),
          );
          return { ...row, outlier, score };
        });
        const item = g[0].item;
        return {
          key,
          market: target.market || item.market,
          section: item.section,
          unit: item.unit,
          kind: item.kind,
          n,
          projects,
          low: values[0],
          median: quantile(values, 0.5),
          high: values[n - 1],
          details,
          flags: details.filter((i) => i.outlier).length,
          confidence: Math.round(details.reduce((a, d) => a + d.score, 0) / n),
        };
      })
      .sort(
        (a, b) =>
          a.section.localeCompare(b.section) || a.kind.localeCompare(b.kind),
      ),
  };
}
export function feedback(rows: RateItem[]) {
  const pairs = new Map<string, { estimate: RateItem[]; actual: RateItem[] }>();
  for (const i of rows) {
    if (!i.project || !(i.kind === "actual" || i.kind === "estimate")) continue;
    const key = pairKey(i);
    const pair = pairs.get(key) ?? { estimate: [], actual: [] };
    pair[i.kind].push(i);
    pairs.set(key, pair);
  }
  return [...pairs.entries()].map(([key, p]) => {
    const estimate = p.estimate[0],
      actual = p.actual[0],
      ambiguous = p.estimate.length > 1 || p.actual.length > 1;
    return {
      key,
      estimate,
      actual,
      ambiguous,
      variance:
        !ambiguous && actual && estimate
          ? (actual.amount / estimate.amount - 1) * 100
          : null,
    };
  });
}
