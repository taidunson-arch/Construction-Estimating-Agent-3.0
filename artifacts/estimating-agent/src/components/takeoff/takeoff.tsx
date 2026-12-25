import { useEffect, useRef, useState } from "react";
import {
  type Pursuit,
  type PursuitEstimate,
} from "@workspace/api-client-react";
import {
  FileUp,
  Download,
  Minus,
  Plus,
  Undo2,
  Trash2,
  Ruler,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { Field } from "@/components/kit";
import { searchSections, lookup, normalizeCode } from "@workspace/masterformat";
import {
  type Point,
  type Method,
  scale,
  units,
  measure,
} from "@workspace/masterformat/takeoff";
import { blank } from "../pursuit/section-pricing";
import {
  type Drawing,
  type Sheet,
  type Assembly,
  disciplines,
  indexPdf,
  excel,
  matching,
  delta,
  measured,
} from "./drawings";
import { list, put, remove } from "./storage";
import { practice } from "./example";
import { Approval } from "./approval";
import { Plan } from "./plan";
const palette = ["#157f6c", "#3366cf", "#b74b20", "#802ba2", "#b82159"];
const create = (n: number, method: Method = "area"): Assembly => ({
  name: "",
  section: "",
  method,
  color: palette[n % palette.length],
  traces: [],
  rates: { ...blank, unit: units[method] },
});
const opt = (value: string) => ({ value, label: value });
export default function Takeoff({
  p,
  estimate,
}: {
  p: Pursuit;
  estimate: PursuitEstimate;
}) {
  const [sets, load] = useState<Drawing[]>([]),
    [idx, choose] = useState(0),
    [busy, wait] = useState("Opening local drawings…"),
    [error, warn] = useState(""),
    [pending, persist] = useState(0),
    [failed, fail] = useState(false),
    [page, go] = useState(0),
    [compare, against] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const d = sets[idx],
    s = d?.sheets[page],
    prior = sets.find((x) => x.id === compare);
  useEffect(() => {
    let closed = false;
    (async () => {
      try {
        const existing = await list(p.id);
        if (closed) return;
        const sample = await indexPdf(practice(), p.id, true, () => {});
        sample.id = "practice";
        sample.revision = "Practice";
        load([...existing, sample]);
      } catch (e) {
        warn((e as Error).message);
      } finally {
        wait("");
      }
    })();
    return () => {
      closed = true;
    };
  }, [p.id]);
  async function add(f: File) {
    wait("Reading PDF…");
    warn("");
    try {
      const next = await indexPdf(f, p.id, false, wait);
      next.version = 1;
      next.revision = String(sets.filter((t) => !t.sample).length + 1).padStart(
        2,
        "0",
      );
      await put(next, f);
      load((old) => [next, ...old]);
      choose(0);
      go(0);
      against(d && !d.sample ? d.id : "");
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait("");
    }
  }
  function save(patch: Partial<Drawing>) {
    const next = { ...d, ...patch, version: d.version + 1 };
    load((all) => all.map((t) => (t.id === next.id ? next : t)));
    if (d.sample) return;
    persist((n) => n + 1);
    put(next)
      .catch((e) => {
        fail(true);
        warn(
          `Changes not saved: ${e.message}. Export quantities before reloading.`,
        );
      })
      .finally(() => persist((n) => n - 1));
  }
  function sheet(patch: Partial<Sheet>) {
    save({
      sheets: d.sheets.map((x, i) => (i === page ? { ...x, ...patch } : x)),
    });
  }
  async function download() {
    try {
      const data = await excel(d, prior);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([new Uint8Array(data)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      a.download = `Takeoff-${p.code}-${d.revision}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      warn((e as Error).message);
    }
  }
  return (
    <div className="min-w-0 space-y-3 text-sm">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary px-5 py-4 text-primary-foreground">
        <div>
          <div className="text-xs text-accent">A3 · QUANTITIES</div>
          <h2 className="font-display text-2xl">Drawing takeoff</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={file}
            type="file"
            hidden
            accept="application/pdf,.pdf"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) add(f);
              e.target.value = "";
            }}
          />
          <Button
            disabled={!!busy}
            className="bg-background text-primary hover:bg-background/90"
            onClick={() => file.current?.click()}
          >
            <FileUp size={16} />
            Open PDF set
          </Button>
          <Button
            variant="outline"
            className="border-white/40 bg-transparent"
            disabled={!d}
            onClick={download}
          >
            <Download size={16} />
            Excel
          </Button>
        </div>
      </section>
      <p className="text-xs text-muted-foreground">
        Project PDFs and markups stay in this browser. Clearing site data
        removes them. Only approved measurements and pricing are shared.{" "}
        {pending
          ? "Saving…"
          : d && !d.sample && !failed
            ? "Saved locally."
            : ""}
      </p>
      {busy && <p role="status">{busy}</p>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {s && d && (
        <fieldset disabled={!!busy} className="min-w-0 space-y-3">
          <div className="grid gap-2 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.4fr_0.55fr_1fr_auto]">
            <Field label="Drawing set">
              <NativeSelect
                value={idx}
                options={sets.map((t, i) => ({
                  value: String(i),
                  label: t.file + " · " + t.revision,
                }))}
                onChange={(e) => {
                  choose(+e.target.value);
                  against("");
                  go(0);
                }}
              />
            </Field>
            <Field label={`Sheet index · ${d.sheets.length}`}>
              <NativeSelect
                value={page}
                options={d.sheets.map((t, i) => ({
                  value: String(i),
                  label: `${t.page} · ${t.number} · ${t.title || t.discipline}`,
                }))}
                onChange={(e) => go(+e.target.value)}
              />
            </Field>
            <Field label="Revision">
              <Input
                maxLength={60}
                value={d.revision}
                onChange={(e) => save({ revision: e.target.value })}
              />
            </Field>
            <Field label="Compare with">
              <NativeSelect
                value={compare}
                onChange={(e) => against(e.target.value)}
                options={[
                  { value: "", label: "No comparison" },
                  ...sets
                    .filter((t) => t.id !== d.id && !t.sample)
                    .map((t) => ({
                      value: t.id,
                      label: t.file + " · " + t.revision,
                    })),
                ]}
              />
            </Field>
            <Button
              variant="ghost"
              disabled={d.sample || !!pending}
              aria-label="Remove local drawing set"
              className="self-end"
              onClick={async () => {
                if (
                  !confirm(
                    "Delete this PDF and all its local markups? Approved estimate lines will remain.",
                  )
                )
                  return;
                try {
                  await remove(d.id);
                  load(sets.filter((t) => t.id !== d.id));
                  choose(0);
                  go(0);
                  against("");
                } catch (e) {
                  warn((e as Error).message);
                }
              }}
            >
              <Trash2 size={16} />
            </Button>
          </div>
          <details className="rounded-xl border bg-card p-3">
            <summary className="cursor-pointer text-xs font-medium">
              {s.number} · {s.discipline} · {s.title || "Untitled sheet"} —
              Verify sheet details
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Field label="Sheet number">
                <Input
                  value={s.number}
                  maxLength={60}
                  onChange={(e) => sheet({ number: e.target.value })}
                />
              </Field>
              <Field label="Sheet title">
                <Input
                  value={s.title}
                  onChange={(e) => sheet({ title: e.target.value })}
                />
              </Field>
              <Field label="Discipline">
                <NativeSelect
                  value={s.discipline}
                  options={Object.values(disciplines).map(opt)}
                  onChange={(e) => sheet({ discipline: e.target.value })}
                />
              </Field>
            </div>
          </details>
          <Editor
            key={`${d.id}:${page}`}
            {...{ d, s, p, estimate, sheet, prior }}
            disabled={failed || !!pending}
          />
        </fieldset>
      )}
    </div>
  );
}
function Editor({
  d,
  s,
  p,
  estimate,
  sheet,
  prior,
  disabled,
}: {
  d: Drawing;
  s: Sheet;
  p: Pursuit;
  estimate: PursuitEstimate;
  sheet: (v: Partial<Sheet>) => void;
  prior?: Drawing;
  disabled: boolean;
}) {
  const [zoom, magnify] = useState(1),
    [idx, focus] = useState(0),
    [points, trace] = useState<Point[]>([]),
    [calibrating, calibrate] = useState(!s.feet),
    [feet, length] = useState(s.feet ? String(s.feet) : d.sample ? "100" : ""),
    [warning, warn] = useState("");
  const a = s.assemblies[idx] ?? create(idx);
  const ratio = scale(s.calibration, s.feet),
    old = matching(s, prior);
  const code = normalizeCode(a.section);
  const section = code ? lookup(code) : null;
  const update = (next: Assembly) => {
    const assemblies = [...s.assemblies];
    assemblies[idx] = next;
    sheet({ assemblies });
  };
  function reset() {
    trace([]);
    warn("");
  }
  function add(point: Point) {
    warn("");
    if (calibrating) {
      trace(points.length === 2 ? [point] : [...points, point]);
      return;
    }
    if (!ratio && a.method !== "count") {
      warn("Set the scale before tracing lengths or areas.");
      return;
    }
    if (a.traces.length >= 1000 || points.length >= 500) {
      warn("Trace limit reached. Start another assembly.");
      return;
    }
    if (a.method === "count") {
      if (
        a.traces.some(
          (t) => t.points[0].x === point.x && t.points[0].y === point.y,
        )
      ) {
        warn("Already counted at this location.");
        return;
      }
      update({ ...a, traces: [...a.traces, { points: [point] }] });
      return;
    }
    if (
      a.method === "area" &&
      points.length >= 3 &&
      Math.hypot(points[0].x - point.x, points[0].y - point.y) <
        s.width / (120 * zoom)
    ) {
      finish();
      return;
    }
    trace([...points, point]);
  }
  function finish() {
    if (calibrating) {
      if (!scale(points, +feet) || +feet > 1e6) {
        warn(
          "Choose two distinct points and enter their known distance in feet.",
        );
        return;
      }
      if (
        s.calibration.length &&
        s.assemblies.some((g) => g.method !== "count" && g.traces.length) &&
        !confirm(
          "Changing scale recalculates all traced lengths and areas on this sheet. Continue?",
        )
      )
        return;
      sheet({ calibration: points, feet: +feet });
      calibrate(false);
    } else {
      if (!measure(a.method, points, ratio)) {
        warn(
          "Choose distinct points without crossing edges. The polygon closes automatically.",
        );
        return;
      }
      update({ ...a, traces: [...a.traces, { points }] });
    }
    reset();
  }
  function undo() {
    if (points.length) trace(points.slice(0, -1));
    else if (!calibrating) update({ ...a, traces: a.traces.slice(0, -1) });
    warn("");
  }
  const qty = measured(s, a);
  return (
    <div className="space-y-3">
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 rounded-xl border bg-card">
          <div className="flex flex-wrap items-center gap-2 p-3">
            <Button
              size="sm"
              variant={calibrating ? "default" : "outline"}
              onClick={() => {
                calibrate(true);
                reset();
              }}
            >
              <Ruler size={15} />
              Calibrate
            </Button>
            {(["area", "linear", "count"] as const).map((method) => (
              <Button
                key={method}
                size="sm"
                variant={
                  !calibrating && a.method === method ? "default" : "outline"
                }
                onClick={() => {
                  if (method !== a.method) {
                    if (a.traces.length) {
                      focus(s.assemblies.length);
                      sheet({
                        assemblies: [
                          ...s.assemblies,
                          create(s.assemblies.length, method),
                        ],
                      });
                    } else
                      update({
                        ...create(idx, method),
                        name: a.name,
                        section: a.section,
                        color: a.color,
                      });
                  }
                  reset();
                  calibrate(false);
                }}
              >
                {method[0].toUpperCase() + method.slice(1)}
              </Button>
            ))}
            <div className="ml-auto flex items-center">
              <Button
                size="sm"
                variant="ghost"
                aria-label="Zoom out"
                disabled={zoom === 1}
                onClick={() => magnify(zoom - 0.5)}
              >
                <Minus size={14} />
              </Button>
              {zoom * 100}%
              <Button
                size="sm"
                variant="ghost"
                aria-label="Zoom in"
                disabled={zoom >= 6}
                onClick={() => magnify(zoom + 0.5)}
              >
                <Plus size={14} />
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t bg-muted p-3 text-xs">
            <span className="min-w-36 flex-1">
              {calibrating
                ? `${d.sample ? "Practice: use the 100 ft dimension above the plan. " : ""}Tap both ends of a known distance (${points.length}/2).`
                : a.method === "count"
                  ? "Tap each item once."
                  : `Tap ${a.method === "area" ? "polygon corners" : "path points"}, then finish. ${points.length} points.`}
            </span>
            {calibrating && (
              <>
                <Input
                  className="w-20 bg-card"
                  aria-label="Known feet"
                  type="number"
                  min={0}
                  placeholder="Feet"
                  value={feet}
                  onChange={(e) => length(e.target.value)}
                />
                ft
              </>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={!points.length && (calibrating || !a.traces.length)}
              onClick={undo}
            >
              <Undo2 size={14} />
              Undo
            </Button>
            {(calibrating || a.method !== "count") && (
              <Button size="sm" onClick={finish}>
                {calibrating ? "Set scale" : "Finish"}
              </Button>
            )}
          </div>
          {warning && (
            <p role="alert" className="px-3 py-2 text-amber-800">
              {warning}
            </p>
          )}
          <Plan
            id={d.id}
            sheet={s}
            zoom={zoom}
            points={points}
            color={a.color}
            tool={calibrating ? "calibrate" : a.method}
            add={add}
            prior={old}
          />
        </section>
        <section className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl text-primary">Assemblies</h3>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const i = s.assemblies.length;
                sheet({ assemblies: [...s.assemblies, create(i)] });
                focus(i);
                reset();
                calibrate(!ratio);
              }}
            >
              + New
            </Button>
          </div>
          <div className="max-h-48 space-y-1 overflow-auto">
            {s.assemblies.map((g, i) => (
              <button
                key={i}
                className={`flex w-full items-center gap-2 rounded-lg p-2 text-left text-xs ${idx === i ? "bg-muted" : ""}`}
                onClick={() => {
                  focus(i);
                  reset();
                  calibrate(false);
                }}
              >
                <span
                  className="size-3 shrink-0 rounded-full"
                  style={{ background: g.color }}
                />
                <span className="flex-1 truncate">
                  {g.name || `Assembly ${i + 1}`}
                </span>
                <b>
                  {measured(s, g)} {units[g.method]}
                </b>
              </button>
            ))}
          </div>
          <div className="rounded-lg bg-primary p-3 text-primary-foreground">
            <strong className="font-display text-2xl">
              {qty} {units[a.method]}
            </strong>
            <p className="text-xs opacity-85">
              {a.traces.length} marks ·{" "}
              {ratio ? `${ratio.toFixed(5)} ft / pt` : "Sheet not calibrated"}
            </p>
          </div>
          <Field label="Assembly name">
            <div className="flex gap-2">
              <Input
                type="color"
                className="w-12 p-1"
                aria-label="Overlay color"
                value={a.color}
                onChange={(e) => update({ ...a, color: e.target.value })}
              />
              <Input
                value={a.name}
                maxLength={120}
                placeholder="e.g. Level 1 flooring"
                onChange={(e) => update({ ...a, name: e.target.value })}
              />
            </div>
          </Field>
          <Field label="MasterFormat section">
            <Input
              value={a.section}
              placeholder="Code or search by name"
              onChange={(e) =>
                update({ ...a, section: e.target.value, rates: { ...blank } })
              }
            />
          </Field>
          {section ? (
            <p className="text-xs">{section.title}</p>
          ) : (
            a.section.trim() &&
            searchSections(a.section, "2018", { limit: 5, maxLevel: 4 })
              .filter((t) => t.level > 1)
              .map((t) => (
                <button
                  key={t.number}
                  className="block text-left text-xs underline"
                  onClick={() =>
                    update({ ...a, section: t.number, name: a.name || t.title })
                  }
                >
                  {t.number} · {t.title}
                </button>
              ))
          )}
          {a.traces.length > 0 && (
            <details>
              <summary className="cursor-pointer text-xs">
                Review individual marks
              </summary>
              <div className="max-h-40 overflow-auto">
                {a.traces.map((t, i) => (
                  <div className="flex justify-between p-1 text-xs" key={i}>
                    <span>
                      #{i + 1} ·{" "}
                      {+measure(a.method, t.points, ratio).toFixed(4)}{" "}
                      {units[a.method]}
                    </span>
                    <button
                      className="underline"
                      onClick={() =>
                        update({
                          ...a,
                          traces: a.traces.filter((_, j) => j !== i),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </details>
          )}
          {!!s.assemblies.length && (
            <button
              className="text-xs underline"
              onClick={() => {
                if (
                  confirm(
                    "Remove this assembly and its local measurements? Approved lines will remain.",
                  )
                ) {
                  sheet({
                    assemblies: s.assemblies.filter((_, i) => i !== idx),
                  });
                  focus(0);
                  reset();
                }
              }}
            >
              Remove assembly
            </button>
          )}
        </section>
      </div>
      {prior && (
        <section className="rounded-xl border bg-card p-4">
          <h3 className="font-display text-lg">
            Revision {prior.revision} → {d.revision}
          </h3>
          {old ? (
            <>
              <p className="text-xs">
                {old.width === s.width && old.height === s.height
                  ? "Prior marks shown in gray. Verify drawing alignment."
                  : "Page sizes differ. Comparing quantities only."}{" "}
                Match by sheet, section, assembly name and unit. Untraced scope
                counts as zero.
              </p>
              {delta(s, old).map((r, i) => (
                <p key={i} className="mt-2 border-t pt-2">
                  {r.section} · {r.name} · {r.before} → {r.after} {r.unit} · Δ{" "}
                  {r.change > 0 ? "+" : ""}
                  {r.change}
                </p>
              ))}
            </>
          ) : (
            <p>No matching sheet number in the prior set.</p>
          )}
        </section>
      )}
      {!!qty && (
        <Approval
          key={idx}
          {...{ p, estimate, d, s, a, update }}
          disabled={disabled || !!points.length || calibrating}
        />
      )}
    </div>
  );
}
