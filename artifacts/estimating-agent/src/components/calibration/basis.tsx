import { useState } from "react";
import type { CostRate } from "@workspace/api-client-react";
import { benchmarks } from "@/lib/history-stats";
import { latest, today } from "@/lib/cost-rates";
import { Field, Panel } from "@/components/kit";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { money } from "./model";
export function Basis({ rates }: { rates: CostRate[] }) {
  const items = latest(rates)
    .filter(
      (r) => !r.archived && (r.item.project || r.item.kind === "location"),
    )
    .map((r) => r.item);
  const [date, asOf] = useState(today()),
    [market, place] = useState(""),
    [annual, setAnnual] = useState("0"),
    [size, gsf] = useState(""),
    [scale, setScale] = useState("0");
  const valid =
    date &&
    annual !== "" &&
    +annual >= 0 &&
    +annual <= 100 &&
    scale !== "" &&
    Math.abs(+scale) <= 1 &&
    (!+scale || +size > 0);
  const result = valid
    ? benchmarks(items, {
        date,
        market,
        annual: +annual,
        gsf: +size,
        elasticity: +scale,
      })
    : null;
  return (
    <Panel title="Common pricing basis">
      <p className="text-muted-foreground mb-3">
        Preview unit costs at a target date, market and building size without
        altering the source. Geographic adjustments use dated Cost Library
        factors. Size multiplier = (target GSF / original GSF) raised to the
        exponent. Zero disables scaling.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Field label="Target date">
          <Input
            type="date"
            value={date}
            onChange={(e) => asOf(e.target.value)}
          />
        </Field>
        <Field label="Market">
          <NativeSelect
            value={market}
            onChange={(e) => place(e.target.value)}
            options={["", ...new Set(items.map((i) => i.market))].map(
              (value) => ({ value, label: value || "As recorded" }),
            )}
          />
        </Field>
        <Field label="Annual escalation %">
          <Input
            type="number"
            step="any"
            value={annual}
            onChange={(e) => setAnnual(e.target.value)}
          />
        </Field>
        <Field label="Target GSF">
          <Input
            type="number"
            value={size}
            onChange={(e) => gsf(e.target.value)}
          />
        </Field>
        <Field label="Size exponent">
          <Input
            type="number"
            step="any"
            value={scale}
            onChange={(e) => setScale(e.target.value)}
          />
        </Field>
      </div>
      <div className="max-h-72 overflow-auto mt-4 divide-y">
        {!result
          ? "Enter a date, annual rate from 0–100%, exponent from −1 to 1 and positive GSF when scaling."
          : !result.groups.length && !result.excluded.length
            ? "Import historical rates to preview adjustments."
            : null}
        {result?.groups.flatMap((g) =>
          g.details.map(({ item: i, time, geo, size, amount }, n) => (
            <details className="py-2" key={g.key + ":" + n}>
              <summary className="cursor-pointer">
                {i.project} · {i.section} {i.name} · {i.kind} ·{" "}
                {money(i.amount)} → {money(amount)} / {i.unit}
              </summary>
              {i.market} · {i.effective} · {i.source} · Time ×{time.toFixed(4)}{" "}
              · Location ×{geo.toFixed(4)} · Size ×{size.toFixed(4)}
            </details>
          )),
        )}
        {result?.excluded.map(({ item, reason }, n) => (
          <p key={n}>
            {item.project} · {item.name} — excluded: {reason}
          </p>
        ))}
      </div>
    </Panel>
  );
}
