export type Point = { x: number; y: number };
export const units = { area: "SF", linear: "LF", count: "EA" };
export type Method = keyof typeof units;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function scale(calibration: Point[], feet: number) {
  const span =
    calibration.length === 2 ? distance(calibration[0], calibration[1]) : 0;
  return span >= 1 && feet > 0 && Number.isFinite(feet) ? feet / span : 0;
}
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function intersects(a: Point, b: Point, c: Point, d: Point) {
  return (
    Math.max(a.x, b.x) >= Math.min(c.x, d.x) &&
    Math.max(c.x, d.x) >= Math.min(a.x, b.x) &&
    Math.max(a.y, b.y) >= Math.min(c.y, d.y) &&
    Math.max(c.y, d.y) >= Math.min(a.y, b.y) &&
    cross(a, b, c) * cross(a, b, d) <= 0 &&
    cross(c, d, a) * cross(c, d, b) <= 0
  );
}
export function measure(method: Method, points: Point[], ratio: number) {
  if (method === "count") return points.length === 1 ? 1 : 0;
  if (!ratio || points.length < (method === "area" ? 3 : 2)) return 0;
  let n = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    if (method === "linear" && i === points.length - 1) break;
    if (distance(a, b) < 0.001) return 0;
    if (method === "linear") {
      n += distance(a, b);
      continue;
    }
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      if (intersects(a, b, points[j], points[(j + 1) % points.length]))
        return 0;
    }
    n += a.x * b.y - b.x * a.y;
  }
  return method === "area" ? (Math.abs(n) * ratio * ratio) / 2 : n * ratio;
}
export function quantity(
  method: Method,
  traces: { points: Point[] }[],
  ratio: number,
) {
  const values = traces.map((t) => measure(method, t.points, ratio));
  return values.every((v) => v > 0)
    ? Number(values.reduce((a, b) => a + b, 0).toFixed(4))
    : 0;
}
