import { lazy, Suspense, useState } from "react";
import { Link, useSearch } from "wouter";
import { ArrowLeft, FileUp, Plus, ChevronDown } from "lucide-react";
import {
  useListCostRates,
  getListCostRatesQueryKey,
  type RateItem,
} from "@workspace/api-client-react";
import { historical, historyKinds } from "@workspace/masterformat/history";
import { lookup, divisionTitle } from "@workspace/masterformat";
import {
  PageHeader,
  Panel,
  Rows,
  ErrorState,
  Field,
  Tag,
} from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { CostEditor } from "@/components/cost-editor";
import { benchmarks, feedback } from "@/lib/history-stats";
import { today, kinds, latest, markets } from "@/lib/cost-rates";
import { usd } from "@/lib/format";
const ImportPanel = lazy(() => import("@/components/history/import-panel"));
export default function HistoryPage() {
  const q = useListCostRates({
    query: {
      queryKey: getListCostRatesQueryKey(),
      refetchInterval: 60000,
      refetchOnWindowFocus: true,
    },
  });
  const search = useSearch();
  const [tab, view] = useState(
      search.includes("import") ? "Import" : "Benchmarks",
    ),
    [message, notify] = useState("");
  const [editor, edit] = useState<Partial<RateItem>>();
  const [trade, chooseTrade] = useState("");
  const [market, choose] = useState(""),
    [date, asOf] = useState(today()),
    [annual, escalate] = useState("0"),
    [size, gsf] = useState(""),
    [exponent, scale] = useState("0"),
    [text, find] = useState(""),
    [kind, select] = useState("");
  const rates = latest(q.data ?? [])
    .filter((r) => !r.archived)
    .map((r) => r.item);
  const areas = Array.from(
    new Set([...markets, ...rates.map((i) => i.market)]),
  );
  const history = rates.filter((i) => historical(i.kind));
  const trades = Array.from(
    new Set(history.map((i) => i.section.slice(0, 2))),
  ).sort();
  const shown = history.filter(
    (i) =>
      (!trade || i.section.startsWith(trade)) &&
      [
        i.project,
        i.section,
        i.section.replaceAll(" ", ""),
        i.name,
        i.market,
        i.vendor,
        lookup(i.section)?.title,
      ]
        .join(" ")
        .toLowerCase()
        .includes(text.trim().toLowerCase()),
  );
  const target = {
    market,
    date,
    gsf: Number(size),
    annual: Number(annual),
    elasticity: Number(exponent),
  };
  const valid =
    date &&
    annual !== "" &&
    exponent !== "" &&
    target.annual >= 0 &&
    target.annual <= 100 &&
    Math.abs(target.elasticity) <= 1 &&
    (!target.elasticity || target.gsf > 0);
  const { groups, excluded } = valid
    ? benchmarks(
        [
          ...shown.filter((i) => !kind || kind === i.kind),
          ...rates.filter((i) => i.kind === "location"),
        ],
        target,
      )
    : { groups: [], excluded: [] };
  const pairs = feedback(shown);
  const matched = pairs
    .flatMap((p) => (p.variance === null ? [] : [p.variance]))
    .sort((a, b) => a - b);
  const middle = Math.floor(matched.length / 2);
  const medianDelta = matched.length
    ? (matched[middle] + matched[Math.floor((matched.length - 1) / 2)]) / 2
    : 0;
  const saved = (msg: string) => {
    chooseTrade("");
    notify(msg);
    view("Benchmarks");
    edit(undefined);
    find("");
    select("");
    choose("");
    asOf(today());
    scale("0");
    gsf("");
    escalate("0");
  };
  return (
    <div className="space-y-5">
      <Link
        href="/cost-library"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground"
      >
        <ArrowLeft size={15} />
        Cost Library
      </Link>
      <PageHeader
        sheet="C-10"
        title="Historical cost intelligence"
        subtitle="Compare unit costs by trade, section and market. Check estimates against completed work."
        actions={
          <Button variant="outline" onClick={() => edit({ kind: "estimate" })}>
            <Plus className="mr-1 size-4" />
            Add record
          </Button>
        }
      />
      <div className="flex gap-1 overflow-auto border-b">
        {["Benchmarks", "Estimate vs. actual", "Import"].map((t) => (
          <button
            key={t}
            onClick={() => {
              if (
                tab === "Import" &&
                t !== "Import" &&
                !window.confirm("Leave import and clear the unsaved preview?")
              )
                return;
              view(t);
              notify("");
            }}
            className={`flex shrink-0 items-center gap-1 border-b-2 px-2 py-3 text-xs sm:px-4 sm:text-sm ${tab === t ? "border-accent font-semibold text-primary" : "border-transparent text-muted-foreground"}`}
          >
            {t === "Import" && <FileUp size={15} />}
            {t}
          </button>
        ))}
      </div>
      {message && (
        <div
          role="status"
          className="rounded-lg bg-primary p-3 text-sm text-primary-foreground"
        >
          {message}
        </div>
      )}
      {q.isLoading ? (
        <Rows n={4} h="h-20" />
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : tab === "Import" ? (
        <Suspense fallback={<Rows n={2} h="h-16" />}>
          <ImportPanel
            existing={(q.data ?? [])
              .map((r) => r.item)
              .filter((i) => historical(i.kind))}
            finish={saved}
          />
        </Suspense>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {historyKinds.map((k) => (
              <div key={k} className="rounded-xl border bg-card px-4 py-3">
                <p className="text-xs text-muted-foreground">{kinds[k]}</p>
                <p className="font-display text-3xl text-primary">
                  {history.filter((i) => i.kind === k).length}
                </p>
              </div>
            ))}
          </div>
          {!history.length ? (
            <section className="rounded-xl border bg-card p-7 text-center">
              <h2 className="font-display text-2xl">
                Start with your project history
              </h2>
              <p className="mx-auto my-3 max-w-xl text-sm text-muted-foreground">
                Add company cost records or import a workbook to calculate
                benchmarks. Wage references and live pursuit estimates aren’t
                included.
              </p>
              <Button onClick={() => view("Import")}>
                <FileUp className="mr-2 size-4" />
                Import Excel or CSV
              </Button>
            </section>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <NativeSelect
                  className="w-auto max-w-full"
                  aria-label="Trade division"
                  value={trade}
                  onChange={(e) => chooseTrade(e.target.value)}
                  options={[
                    { label: "All trades", value: "" },
                    ...trades.map((value) => ({
                      value,
                      label: `${value} · ${divisionTitle(value)}`,
                    })),
                  ]}
                />
                <Input
                  className="min-w-44 flex-1"
                  value={text}
                  onChange={(e) => find(e.target.value)}
                  placeholder="Search project, section, scope, market or vendor"
                  aria-label="Search history"
                />
              </div>
              {tab === "Benchmarks" ? (
                <>
                  <Panel title="Comparison basis">
                    <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
                      <Field label="Target market">
                        <NativeSelect
                          value={market}
                          onChange={(e) => choose(e.target.value)}
                          options={[
                            { value: "", label: "Separate markets" },
                            ...areas.map((value) => ({ value, label: value })),
                          ]}
                        />
                      </Field>
                      <Field label="Record type">
                        <NativeSelect
                          value={kind}
                          onChange={(e) => select(e.target.value)}
                          options={[
                            { label: "All types", value: "" },
                            ...historyKinds.map((value) => ({
                              value,
                              label: kinds[value],
                            })),
                          ]}
                        />
                      </Field>
                      <Field label="Target pricing date">
                        <Input
                          type="date"
                          value={date}
                          onChange={(e) => asOf(e.target.value)}
                        />
                      </Field>
                      <Field label="Annual escalation %">
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          step="any"
                          value={annual}
                          onChange={(e) => escalate(e.target.value)}
                        />
                      </Field>
                      <Field label="Target project GSF">
                        <Input
                          type="number"
                          min={1}
                          placeholder="Optional"
                          value={size}
                          onChange={(e) => gsf(e.target.value)}
                        />
                      </Field>
                      <Field label="Size exponent">
                        <Input
                          type="number"
                          step={0.01}
                          value={exponent}
                          onChange={(e) => scale(e.target.value)}
                        />
                      </Field>
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">
                      Zero escalation and size exponent leave those costs
                      unchanged. Cross-market comparisons use the latest
                      applicable geographic adjustment from Cost Library.
                    </p>
                    {!valid && (
                      <p role="alert" className="mt-2 text-sm text-destructive">
                        Choose a date, 0–100% escalation and an exponent from −1
                        to 1. Nonzero size adjustments need positive target GSF.
                      </p>
                    )}
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer">
                        Calculation and confidence rules
                      </summary>
                      <div className="mt-2 space-y-1 text-xs leading-5">
                        <p>
                          Unit price × market factor × (1 + annual rate)^(days /
                          365) × (target GSF / source GSF)^exponent. A negative
                          exponent models lower unit costs on larger projects.
                          Choose an exponent supported by your data.
                        </p>
                        <p>
                          Low and high are observed extremes. With at least four
                          records, prices beyond 1.5× the interquartile range
                          from either quartile are flagged but retained. Review
                          scope before relying on a median.
                        </p>
                        <p>
                          Confidence is a heuristic, not a probability: up to 35
                          points for recency (declines over five years), 35 for
                          sample breadth (7 per distinct project, up to five)
                          and 30 for a document ID. The group score averages the
                          individual scores. Document references aren’t
                          independently verified.
                        </p>
                      </div>
                    </details>
                  </Panel>
                  {!!excluded.length && (
                    <details className="rounded-lg border bg-card p-4 text-sm">
                      <summary className="cursor-pointer">
                        {excluded.length} excluded records
                      </summary>
                      {excluded.map(({ item, reason }, n) => (
                        <p className="mt-2" key={n}>
                          {item.project} · {item.section} · {item.market} —{" "}
                          {reason}
                        </p>
                      ))}
                    </details>
                  )}
                  <section className="overflow-hidden rounded-xl border bg-card">
                    <h2 className="p-5 font-display text-xl">
                      Section benchmarks{" "}
                      <span className="text-sm">· USD per unit</span>
                    </h2>
                    {!groups.length && (
                      <p className="p-5 text-sm">
                        No comparable records for this selection.
                      </p>
                    )}
                    {groups.map((g) => (
                      <details key={g.key} className="group border-t">
                        <summary className="grid cursor-pointer list-none items-center gap-3 p-4 text-sm hover:bg-muted/30 lg:grid-cols-[1.5fr_2fr_1fr]">
                          <div>
                            <strong>
                              {g.section} · {lookup(g.section)?.title}
                            </strong>
                            <p className="text-xs text-muted-foreground">
                              {g.market} · {kinds[g.kind]} · {g.unit} · n ={" "}
                              {g.n}
                            </p>
                          </div>
                          <div className="grid grid-cols-3 gap-2 tabular-nums">
                            {[
                              ["Low", g.low],
                              ["Median", g.median],
                              ["High", g.high],
                            ].map(([l, n]) => (
                              <div key={l}>
                                <small className="block text-muted-foreground">
                                  {l}
                                </small>
                                {usd(Number(n), 2)}
                              </div>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Tag tone="ink">Score {g.confidence}/100</Tag>
                            {g.flags > 0 && (
                              <Tag tone="warn">{g.flags} flagged</Tag>
                            )}
                            <ChevronDown
                              size={15}
                              className="ml-auto group-open:rotate-180"
                            />
                          </div>
                        </summary>
                        {g.details.map((d, i) => (
                          <div
                            key={i}
                            className="space-y-1 break-words border-t bg-muted/30 p-4 text-xs"
                          >
                            <p className="text-sm">
                              {d.item.project} · {d.item.name} · {d.item.vendor}{" "}
                              {d.outlier && <Tag tone="warn">Outlier</Tag>}
                            </p>
                            <p>
                              {d.item.market} · {d.item.effective} ·{" "}
                              {d.item.gsf
                                ? `${d.item.gsf} GSF`
                                : "GSF not provided"}{" "}
                              · Score {d.score}/100
                            </p>
                            <p>
                              {usd(d.item.amount, 4)} × market{" "}
                              {d.geo.toFixed(4)} × time {d.time.toFixed(4)} ×
                              size {d.size.toFixed(4)} ={" "}
                              <strong>{usd(d.amount, 2)}</strong>
                            </p>
                            <p>
                              {d.item.source} ·{" "}
                              {d.item.document || "No document ID"} ·{" "}
                              {d.item.notes}
                            </p>
                          </div>
                        ))}
                      </details>
                    ))}
                  </section>
                </>
              ) : (
                <Panel title="Estimate vs. actual">
                  <p className="my-3 text-sm">
                    Original unit costs matched by project, market, section,
                    description and unit. Positive variance means actual cost
                    exceeded the estimate. Multiple matches require review.
                  </p>
                  {!!matched.length && (
                    <div className="mb-4 flex flex-wrap gap-4 rounded-lg bg-muted p-4 text-sm">
                      <strong>{matched.length} matched</strong>
                      <span>Median variance {medianDelta.toFixed(1)}%</span>
                      <span>
                        {matched.filter((n) => n > 0).length} over estimate
                      </span>
                      <span>
                        {matched.filter((n) => n < 0).length} under estimate
                      </span>
                    </div>
                  )}
                  {!pairs.length && (
                    <p>No estimates or actuals match this search.</p>
                  )}
                  {pairs.map((p) => {
                    const i = p.estimate ?? p.actual;
                    return (
                      <div
                        key={p.key}
                        className="flex flex-wrap items-center justify-between gap-3 border-t py-4 text-sm"
                      >
                        <span>
                          {i.project} · {i.section} · {i.name}
                          <small className="block">
                            {i.market} · USD / {i.unit}
                          </small>
                        </span>
                        {p.ambiguous ? (
                          <Tag tone="warn">Multiple matches</Tag>
                        ) : (
                          <>
                            <span>
                              Estimate{" "}
                              {p.estimate ? usd(p.estimate.amount, 2) : "—"} ·
                              Actual {p.actual ? usd(p.actual.amount, 2) : "—"}
                            </span>
                            {p.variance !== null ? (
                              <Tag tone={p.variance > 0 ? "warn" : "good"}>
                                {usd(p.actual.amount - p.estimate.amount, 2)} ·{" "}
                                {p.variance.toFixed(1)}%
                              </Tag>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  edit({
                                    kind: p.estimate ? "actual" : "estimate",
                                    project: i.project,
                                    name: i.name,
                                    section: i.section,
                                    market: i.market,
                                    unit: i.unit,
                                    gsf: i.gsf,
                                  })
                                }
                              >
                                Add {p.estimate ? "actual" : "estimate"}
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </Panel>
              )}
            </>
          )}
        </>
      )}
      {editor && (
        <CostEditor
          initial={editor}
          markets={areas}
          close={() => edit(undefined)}
          done={() => {
            edit(undefined);
            notify("Record saved to Cost Library.");
          }}
        />
      )}
    </div>
  );
}
