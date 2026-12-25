import type { CalibrationEvent, CostRate } from "@workspace/api-client-react";
import { calibration } from "@workspace/masterformat/calibration";
export type Data = ReturnType<typeof calibration<CostRate, CalibrationEvent>>;
export type Pair = Data["pairs"][number];
export const money = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 4,
  });
export const diff = (ratio: number) =>
  `${ratio > 1 ? "+" : ""}${((ratio - 1) * 100).toFixed(2)}%`;
export function rollup(pairs: Pair[]) {
  const rows = pairs.flatMap((p) => (p.total ? [p.total] : []));
  const estimate = rows.reduce((n, r) => n + r.estimate, 0),
    actual = rows.reduce((n, r) => n + r.actual, 0);
  return {
    estimate,
    actual,
    n: rows.length,
    delta: estimate ? diff(actual / estimate) : "—",
  };
}
