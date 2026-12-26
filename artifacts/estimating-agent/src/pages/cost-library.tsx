import { Link } from "wouter";
import { FileUp, History } from "lucide-react";
import { useState } from "react";
import { Plus, Search, ChevronDown, MapPin } from "lucide-react";
import {
  type CostRate,
  useListCostRates,
  getListCostRatesQueryKey,
} from "@workspace/api-client-react";
import { PageHeader, Tag, Rows, ErrorState } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { CostEditor } from "@/components/cost-editor";
import {
  markets,
  kinds,
  status,
  latest,
  rateText,
  same,
} from "@/lib/cost-rates";
export default function CostLibrary() {
  const q = useListCostRates(undefined, {
    query: {
      queryKey: getListCostRatesQueryKey(),
            refetchOnWindowFocus: true,
    },
  });
  const [market, choose] = useState(""),
    [kind, category] = useState(""),
    [search, find] = useState(""),
    [view, filter] = useState("current"),
    [open, expand] = useState("");
  const [editor, edit] = useState<{ base?: CostRate; copy?: boolean }>();
  const list = q.data ?? [],
    all = latest(list),
    areas = Array.from(new Set([...markets, ...all.map((r) => r.item.market)]));
  const active = all.filter((r) => !r.archived);
  const shown = all.filter((r) => {
    const i = r.item;
    return (
      (view === "archive"
        ? r.archived
        : !r.archived &&
          (view === "current" ||
            (view === "company"
              ? !!r.revision
              : ["Expired", "Review age", "Upcoming"].includes(status(r))))) &&
      (!market || same(i.market, market)) &&
      (!kind || i.kind === kind) &&
      [
        i.name,
        i.project,
        i.projectType,
        i.document,
        i.market,
        i.section,
        i.section.replaceAll(" ", ""),
        kinds[i.kind],
        i.vendor,
        i.source,
        i.notes,
        r.actor,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase().trim())
    );
  });
  function reset() {
    find("");
    choose("");
    category("");
    filter("current");
  }
  return (
    <div className="space-y-6">
      <PageHeader
        sheet="C-09"
        title="Cost & productivity library"
        subtitle="Maintain regional rates and installation hours for MasterFormat section pricing."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/cost-library/history">
                <History className="mr-2 size-4" />
                Cost history
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/cost-library/history?import">
                <FileUp className="mr-2 size-4" />
                Import
              </Link>
            </Button>
            <Button onClick={() => edit({})}>
              <Plus className="mr-2 h-4 w-4" />
              Add rate
            </Button>
          </>
        }
      />
      {q.isLoading ? (
        <Rows n={6} h="h-16" />
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {["", ...markets].map((m) => {
              const records = active.filter(
                (r) => !m || same(m, r.item.market),
              );
              return (
                <button
                  key={m}
                  aria-pressed={m === market}
                  onClick={() => choose(m)}
                  className={`rounded-xl border px-4 py-4 text-left shadow-sm ${market === m ? "bg-primary text-primary-foreground" : "bg-card text-primary hover:border-primary/50"}`}
                >
                  <div className="flex items-center justify-between text-sm font-medium">
                    {m || "All markets"}
                    <MapPin
                      size={16}
                      className={
                        market === m ? "text-sidebar-primary" : "opacity-50"
                      }
                    />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-display text-3xl">
                      {records.length}
                    </span>
                    <span className="text-xs opacity-80">records</span>
                  </div>
                  <div className="mt-1 text-xs opacity-75">
                    {records.filter((r) => r.revision).length} company ·{" "}
                    {records.filter((r) => !r.revision).length} sourced
                  </div>
                </button>
              );
            })}
          </div>
          <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
            <div className="flex flex-wrap gap-2 p-4">
              <div className="relative min-w-44 flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search rates, sections, sources…"
                  aria-label="Search rates"
                  value={search}
                  onChange={(e) => find(e.target.value)}
                  className="pl-9"
                />
              </div>
              <NativeSelect
                aria-label="Market"
                className="w-auto max-w-full"
                value={market}
                onChange={(e) => choose(e.target.value)}
                options={[
                  { label: "All markets", value: "" },
                  ...areas.map((value) => ({ value, label: value })),
                ]}
              />
              <NativeSelect
                aria-label="Category"
                className="w-auto max-w-full"
                value={kind}
                onChange={(e) => category(e.target.value)}
                options={[
                  { label: "All categories", value: "" },
                  ...Object.entries(kinds).map(([value, label]) => ({
                    label,
                    value,
                  })),
                ]}
              />
              <NativeSelect
                aria-label="Rate list"
                className="w-auto"
                value={view}
                onChange={(e) => filter(e.target.value)}
                options={[
                  { label: "All active", value: "current" },
                  { label: "Company only", value: "company" },
                  { label: "Check dates", value: "dates" },
                  { label: "Archived", value: "archive" },
                ]}
              />
            </div>
            <div className="flex flex-wrap justify-between gap-1 border-y bg-muted/40 px-5 py-3 text-xs text-muted-foreground">
              <span>{shown.length} records · USD</span>
              <span>
                Wage references exclude employer burden. Check the applicable
                decision before bidding.
              </span>
            </div>
            {shown.map((r) => {
              const i = r.item,
                state = status(r);
              return (
                <div key={r.key} className="border-b last:border-b-0">
                  <button
                    className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-5 py-4 text-left text-sm hover:bg-muted/30 lg:grid-cols-[minmax(0,1.7fr)_1fr_1fr_1fr_1fr_18px]"
                    aria-expanded={r.key === open}
                    onClick={() => expand(r.key === open ? "" : r.key)}
                  >
                    <span className="break-words font-medium text-primary">
                      {i.name}
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                        {i.section || r.actor} · {kinds[i.kind]}
                      </span>
                    </span>
                    <span className="tabular-nums font-semibold">
                      {rateText(i)}
                    </span>
                    <span className="text-xs">{i.market}</span>
                    <span className="text-xs text-muted-foreground">
                      {i.effective}
                    </span>
                    <span>
                      <Tag
                        tone={
                          state === "In date"
                            ? "good"
                            : state === "Reference only"
                              ? "ink"
                              : "warn"
                        }
                      >
                        {state}
                      </Tag>
                    </span>
                    <ChevronDown
                      className={open === r.key ? "rotate-180" : ""}
                      size={16}
                    />
                  </button>
                  {open === r.key && (
                    <div className="space-y-2 break-words bg-muted/30 px-5 py-4 text-sm">
                      <p>{i.notes}</p>
                      {i.project && (
                        <p>
                          {i.project} · {i.projectType || "Type not set"} ·{" "}
                          {i.gsf ? `${i.gsf} GSF` : "GSF not provided"} ·{" "}
                          {i.document}
                        </p>
                      )}
                      <p>
                        {i.origin && `${i.origin} → `}
                        {i.market} · {i.vendor && `${i.vendor} · `}
                        {i.effective} through {i.expires || "open date"} ·{" "}
                        {r.actor}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Source: {i.source}
                      </p>
                      {!!r.revision && <RevisionHistory recordKey={r.key} />}
                      <div className="flex gap-2">
                        {!!r.revision && (
                          <Button size="sm" onClick={() => edit({ base: r })}>
                            {r.archived ? "Restore" : "Edit rate"}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => edit({ base: r, copy: true })}
                        >
                          Copy to company library
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {!shown.length && (
              <div className="p-9 text-center text-sm">
                No matching rates.{" "}
                <button className="underline" onClick={reset}>
                  Clear filters
                </button>
              </div>
            )}
          </section>
          <p className="text-xs text-muted-foreground">
            In Allocations, choose Measured quantity or Subcontractor quote to
            load a rate. Rates without expiry dates are flagged after 180 days.
            Award history is for comparison only.
          </p>
        </>
      )}
      {editor && (
        <CostEditor
          {...editor}
          markets={areas}
          initial={{
            market: market || markets[0],
            ...(kind && kind !== "reference"
              ? { kind: kind as CostRate["item"]["kind"] }
              : {}),
          }}
          close={() => edit(undefined)}
          done={(r) => {
            reset();
            filter(r.archived ? "archive" : "current");
            expand(r.key);
            edit(undefined);
          }}
        />
      )}
    </div>
  );
}

function RevisionHistory({ recordKey }: { recordKey: string }) {
  const [shown, show] = useState(false);
  const params = { key: recordKey };
  const history = useListCostRates(params, {
    query: { queryKey: getListCostRatesQueryKey(params), enabled: shown },
  });
  return (
    <details onToggle={(e) => show(e.currentTarget.open)}>
      <summary className="cursor-pointer">Revision history</summary>
      {history.isError && <p className="mt-2 text-xs">History could not be loaded.</p>}
      {history.data?.map((x) => (
        <p className="mt-2 text-xs" key={x.revision}>
          #{x.revision} · {x.recorded.slice(0, 10)} · {x.actor} ·{" "}
          {x.archived ? "Archived" : rateText(x.item)} · {x.item.market} · {x.item.source}
        </p>
      ))}
    </details>
  );
}
