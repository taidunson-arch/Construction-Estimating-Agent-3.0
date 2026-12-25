import { useEffect, useRef, useState } from "react";
import { type Point } from "@workspace/masterformat/takeoff";
import { type Sheet, openPdf } from "./drawings";
import { read } from "./storage";
import { practice } from "./example";
export function Plan({
  id,
  sheet: s,
  zoom,
  points,
  color,
  tool,
  add,
  prior,
}: {
  id: string;
  sheet: Sheet;
  zoom: number;
  points: Point[];
  color: string;
  tool: string;
  add: (p: Point) => void;
  prior?: Sheet;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, status] = useState("Rendering…");
  useEffect(() => {
    let disposed = false;
    let doc: Awaited<ReturnType<typeof openPdf>> | undefined;
    let cancel: (() => void) | undefined;
    status("Rendering…");
    (async () => {
      const pdf = await openPdf(
        id === "practice" ? practice() : await read(id),
      );
      if (disposed) {
        await pdf.destroy();
        return;
      }
      doc = pdf;
      const page = await doc.getPage(s.page);
      if (disposed) return;
      const viewport = page.getViewport({
        scale: Math.min(
          4200 / Math.max(s.width, s.height),
          Math.max(1600, 1100 * zoom) / s.width,
        ),
      });
      const el = canvas.current!;
      el.width = viewport.width;
      el.height = viewport.height;
      const task = page.render({ canvas: el, viewport });
      cancel = () => task.cancel();
      await task.promise;
      if (!disposed) status("");
    })().catch((e) => {
      if (!disposed) status("Cannot render sheet: " + e.message);
    });
    return () => {
      disposed = true;
      cancel?.();
      void doc?.destroy();
    };
  }, [id, s.page, s.width, s.height, zoom]);
  const radius = s.width / 150 / zoom;
  function draw(
    ps: Point[],
    kind: string,
    c: string,
    idx: string,
    dashed = false,
  ) {
    return (
      <g
        key={idx}
        fill={c}
        stroke={c}
        strokeWidth={2.5}
        strokeDasharray={dashed ? "6 4" : undefined}
      >
        {kind === "area" ? (
          <polygon
            vectorEffect="non-scaling-stroke"
            points={ps.map((p) => `${p.x},${p.y}`).join(" ")}
            fillOpacity={0.24}
          />
        ) : (
          <polyline
            vectorEffect="non-scaling-stroke"
            points={ps.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
          />
        )}
        {ps.map((p, i) => (
          <circle
            vectorEffect="non-scaling-stroke"
            key={i}
            cx={p.x}
            cy={p.y}
            r={kind === "count" ? radius * 1.65 : radius * 0.7}
            stroke="white"
            strokeWidth={1}
          />
        ))}
      </g>
    );
  }
  return (
    <div className="max-h-[72vh] overflow-auto rounded-b-xl bg-[#deded4] p-2 sm:p-4">
      <div
        className="relative mx-auto bg-white shadow-sm"
        style={{
          width: `${zoom * 100}%`,
          aspectRatio: `${s.width}/${s.height}`,
        }}
      >
        <canvas ref={canvas} className="absolute inset-0 size-full" />
        <svg
          aria-label="Drawing measurement surface"
          role="img"
          viewBox={`0 0 ${s.width} ${s.height}`}
          className="absolute inset-0 size-full cursor-crosshair select-none"
          onClick={(e) => {
            if (state) return;
            const r = e.currentTarget.getBoundingClientRect();
            add({
              x: +(((e.clientX - r.left) * s.width) / r.width).toFixed(4),
              y: +(((e.clientY - r.top) * s.height) / r.height).toFixed(4),
            });
          }}
        >
          {prior && prior.width === s.width && prior.height === s.height && (
            <g opacity={0.45}>
              {prior.assemblies.flatMap((a, i) =>
                a.traces.map((t, j) =>
                  draw(t.points, a.method, "#667085", `p${i}-${j}`, true),
                ),
              )}
            </g>
          )}
          {s.assemblies.flatMap((a, i) =>
            a.traces.map((t, j) =>
              draw(t.points, a.method, a.color, `${i}-${j}`),
            ),
          )}
          {s.calibration.length === 2 &&
            draw(s.calibration, "linear", "#995700", "scale", true)}
          {draw(
            points,
            tool,
            tool === "calibrate" ? "#995700" : color,
            "pending",
            true,
          )}
        </svg>
        {state && (
          <div className="absolute inset-0 grid place-items-center bg-card text-sm">
            {state}
          </div>
        )}
      </div>
    </div>
  );
}
