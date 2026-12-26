import { Basis } from "@/components/calibration/basis";
import { adjustments } from "@workspace/masterformat/calibration";
import { lazy, Suspense, useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowRight,
  FileUp,
  FolderOpen,
  ClipboardCheck,
  Scale,
  Files,
  ChevronRight,
} from "lucide-react";
import {
  useListCostRates,
  getListCostRatesQueryKey,
  useListCalibrationEvents,
  useListBacktests,
  type CostRate,
} from "@workspace/api-client-react";
import { calibration, jobKey } from "@workspace/masterformat/calibration";
import { PageHeader, Panel, errMsg } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GoldenRunner } from "@/components/golden-runner";
import {
  Compare,
  Source,
  Recommendations,
} from "@/components/calibration/review";
import { rollup } from "@/components/calibration/model";
import { dateTime } from "@/lib/format";
const ImportPanel = lazy(() => import("@/components/history/import-panel"));
const tabs = [
  "Overview",
  "Import",
  "Projects",
  "Normalize",
  "Estimate vs. actual",
  "Recommendations",
  "Validation",
];
function Projects({ jobs }: { jobs: Map<string, CostRate[]> }) {
  const [text, search] = useState("");
  const shown = [...jobs.values()].filter((rows) =>
    rows.some((r) =>
      Object.values(r.item)
        .join(" ")
        .toLowerCase()
        .includes(text.toLowerCase()),
    ),
  );
  return (
    <Panel
      title="Historical project library"
      actions={
        <Input
          aria-label="Search project library"
          value={text}
          onChange={(e) => search(e.target.value)}
          placeholder="Search all fields"
        />
      }
    >
      {!shown.length && (
        <p>No projects match. Import project records or change the search.</p>
      )}
      {shown.map((rows) => {
        const i = rows[0].item;
        return (
          <details className="border-t py-3" key={jobKey(i)}>
            <summary className="cursor-pointer">
              <strong>
                {i.project} · {i.market}
              </strong>{" "}
              · {i.projectType} · {rows.length} records
            </summary>
            {rows.map((r) => (
              <div key={r.key} className="mt-3">
                <p>
                  {r.item.section} · {r.item.name}
                </p>
                <Source row={r} />
              </div>
            ))}
          </details>
        );
      })}
      <Link href="/cost-library" className="inline-block underline mt-4">
        Manage source records in Cost Library
      </Link>
    </Panel>
  );
}
export default function Calibration() {
  const [location, navigate] = useLocation();
  const slug = location.split("/")[2];
  const index = Math.max(
    0,
    [
      "overview",
      "import",
      "projects",
      "normalize",
      "variance",
      "recommendations",
      "validation",
    ].indexOf(slug),
  );
  const go = (i: number) =>
    navigate(
      "/calibration/" +
        [
          "overview",
          "import",
          "projects",
          "normalize",
          "variance",
          "recommendations",
          "validation",
        ][i],
    );
  const [notice, tell] = useState("");
  const query = {
    staleTime: 0,
    refetchOnWindowFocus: true,
  };
  const rates = useListCostRates(undefined, { query: { ...query, queryKey: getListCostRatesQueryKey() } }),
    reviews = useListCalibrationEvents({ query }),
    golden = useListBacktests({ query });
  useEffect(() => {
    const old = document.title;
    document.title = "Calibration Center | Cascadia Precon";
    return () => {
      document.title = old;
    };
  }, []);
  if (rates.error || reviews.error)
    return (
      <p role="alert">
        {errMsg(rates.error ?? reviews.error)}{" "}
        <Button
          onClick={() => {
            rates.refetch();
            reviews.refetch();
          }}
        >
          Retry
        </Button>
      </p>
    );
  if (!rates.data || !reviews.data)
    return <p>Loading company cost evidence…</p>;
  const data = calibration(rates.data, reviews.data),
    { rows, pairs, recommendations } = data;
  const jobs = new Map<string, CostRate[]>();
  for (const r of rows) {
    const id = jobKey(r.item);
    const items = jobs.get(id) ?? [];
    items.push(r);
    jobs.set(id, items);
  }
  const reviewed = pairs.filter((p) => p.review).length,
    summary = rollup(pairs),
    ready = recommendations.filter((r) => r.eligible && !r.current).length;
  const stats = [
    {
      icon: FolderOpen,
      value: jobs.size,
      label: "Company projects",
      hint: `${rows.length} historical records`,
      tab: 2,
    },
    {
      icon: Files,
      value: pairs.length,
      label: "Matched pairs",
      hint: `${data.unmatched.length} unmatched groups`,
      tab: 4,
    },
    {
      icon: Scale,
      value: summary.delta,
      label: "Gross cost variance",
      hint: `${summary.n} quantified pairs`,
      tab: 4,
    },
    {
      icon: ClipboardCheck,
      value: ready,
      label: "Pending decisions",
      hint: `${reviewed} scope reviews saved`,
      tab: 5,
    },
  ];
  const steps = [
    [
      "Import cost history",
      "Bring in estimates, bids, awards and actuals from Excel or CSV.",
      1,
    ],
    [
      "Check matched scope",
      "Compare the same project, market, section, description and unit.",
      4,
    ],
    [
      "Explain the variance",
      "Separate pricing and productivity from scope changes.",
      3,
    ],
    [
      "Review recommendations",
      "Test proposed factors against other completed projects.",
      5,
    ],
  ] as const;
  const b = golden.data;
  return (
    <div className="space-y-5 text-sm">
      <PageHeader
        title="Calibration Center"
        sheet="C-10"
        subtitle="Company cost intelligence · Compare original estimates with final costs."
        actions={
          <Button onClick={() => go(index === 1 ? 2 : 1)}>
            {index === 1 ? (
              <>
                <FolderOpen />
                View projects
              </>
            ) : (
              <>
                <FileUp />
                Import history
              </>
            )}
          </Button>
        }
      />
      <nav
        className="flex flex-wrap gap-x-5 border-b"
        aria-label="Calibration views"
      >
        {tabs.map((t, i) => (
          <button
            key={t}
            onClick={() => {
              tell("");
              go(i);
            }}
            aria-current={index === i ? "page" : undefined}
            className={`py-3 border-b-2 text-[13px] ${index === i ? "border-primary text-primary font-bold" : "border-transparent text-muted-foreground hover:text-primary"}`}
          >
            {t}
          </button>
        ))}
      </nav>
      {notice && (
        <p role="status" className="rounded-lg bg-muted p-3">
          {notice}
        </p>
      )}
      {index === 0 && (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {stats.map((s) => (
              <button
                key={s.label}
                onClick={() => go(s.tab)}
                className="rounded-xl border bg-card p-4 text-left hover:border-primary/50"
              >
                <div className="flex justify-between items-center">
                  <span className="bg-primary text-primary-foreground rounded-full p-2">
                    <s.icon size={16} />
                  </span>
                  <ChevronRight size={16} className="text-muted-foreground" />
                </div>
                <div className="font-display text-3xl mt-3 text-primary">
                  {s.value}
                </div>
                <strong className="text-[13px]">{s.label}</strong>
                <p className="text-xs mt-1 text-muted-foreground">{s.hint}</p>
              </button>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
            <Panel
              title={
                rows.length
                  ? "Cost review workflow"
                  : "Start with a completed project"
              }
            >
              <div className="divide-y">
                {steps.map(([title, detail, i], n) => (
                  <button
                    key={title}
                    className="flex items-center gap-4 text-left w-full py-4 hover:bg-muted/50"
                    onClick={() => go(i)}
                  >
                    <span className="font-display text-xl text-primary/60">
                      0{n + 1}
                    </span>
                    <span className="flex-1">
                      <strong>{title}</strong>
                      <span className="block text-muted-foreground text-xs mt-1">
                        {detail}
                      </span>
                    </span>
                    <ArrowRight size={16} />
                  </button>
                ))}
              </div>
            </Panel>
            <section className="bg-primary text-primary-foreground rounded-2xl p-6 flex flex-col">
              <div className="flex justify-between items-center">
                <h2 className="font-display text-xl">Golden Dataset</h2>
                <ClipboardCheck className="text-[#e2ba68]" />
              </div>
              {b ? (
                <>
                  <p className="text-4xl font-display mt-6">
                    {b.replays.length} / {b.totalProjects}
                  </p>
                  <p className="opacity-80 text-xs">
                    Original estimates regenerated
                  </p>
                  <div className="my-5 border-y border-white/20 py-4 flex justify-between">
                    <span>Fresh pass rate</span>
                    <strong className="text-[#efcc82]">
                      {b.replayRate == null ? "Pending" : b.replayRate + "%"}
                    </strong>
                  </div>
                  <p className="text-xs opacity-80 leading-relaxed">
                    Company cost comparisons are separate from the historical
                    accuracy test. The runner needs verified pre-bid
                    assumptions.
                  </p>
                </>
              ) : (
                <p>{golden.error ? "Benchmark unavailable" : "Loading…"}</p>
              )}
              <button
                className="mt-auto pt-6 flex gap-2 items-center font-semibold"
                onClick={() => go(6)}
              >
                Open validation <ArrowRight size={16} />
              </button>
            </section>
          </div>
        </>
      )}
      {index === 1 && (
        <>
          <p>
            Use separate rows for each estimate and actual. Include quantities,
            labor hours and document IDs for calibration. Review one worksheet
            at a time.
          </p>
          <Suspense fallback="Opening importer…">
            <ImportPanel
              existing={rates.data.map((r) => r.item)}
              finish={(msg) => {
                tell(msg);
                rates.refetch();
                go(2);
              }}
            />
          </Suspense>
        </>
      )}
      {index === 2 && <Projects jobs={jobs} />}
      {index === 3 && <Basis rates={rates.data} />}
      {(index === 3 || index === 4) && (
        <Compare data={data} normalize={index === 3} />
      )}
      {index === 5 && <Recommendations data={data} />}
      {index === 6 && (
        <>
          {b ? (
            <GoldenRunner b={b} />
          ) : (
            <p>{golden.error ? errMsg(golden.error) : "Loading…"}</p>
          )}
          <Link className="inline-block underline" href="/audit">
            Open full benchmark and audit history
          </Link>
        </>
      )}
      {[0, 5].includes(index) && (
        <Panel title="Decision history">
          {!reviews.data.length && (
            <p className="text-muted-foreground">
              No signed reviews yet. Saved adjustments and rollbacks will appear
              here.
            </p>
          )}
          {reviews.data.map(({ revision, decision: d, factor, recorded }) => (
            <details className="border-t py-2 break-words" key={revision}>
              <summary className="cursor-pointer">
                v{revision} · {d.action} · {d.cause ?? `${factor.toFixed(4)}×`}{" "}
                · {d.actor} · {dateTime(recorded)}
              </summary>
              <p>{d.reason}</p>
              {d.factors && (
                <p>
                  {d.factors
                    .map((f, i) => `${adjustments[i]}: ${f}%`)
                    .join(" · ")}{" "}
                  · Excluded: ${d.excluded ?? 0}
                </p>
              )}
              {d.action !== "review" && (
                <p>{JSON.parse(d.target).filter(Boolean).join(" · ")}</p>
              )}
              <p>
                Evidence revisions: {d.evidence} · Previous:{" "}
                {d.previous || "None"} · Factor: {factor.toFixed(4)}×
              </p>
            </details>
          ))}
        </Panel>
      )}
    </div>
  );
}
