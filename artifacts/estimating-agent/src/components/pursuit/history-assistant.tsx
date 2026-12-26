import { refreshPursuit } from "@/lib/refresh";
import { useMe } from "@/lib/me";
import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpenCheck, FileSpreadsheet } from "lucide-react";
import {
  useGetHistoricalAdvice,
  useApproveHistoricalPrice,
  type HistoricalReceipt,
  type PriceAdvice,
  type PursuitAdvice,
  type HistoricalSignoffScenario,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { Field, Rows, ErrorState, errMsg } from "@/components/kit";
import { usd } from "@/lib/format";
const choices = ["low", "base", "high"] as const;
const outside = (g: PriceAdvice) => g.matches.some((m) => m.outside);
const uniqueSections = (groups: PriceAdvice[]) =>
  new Set(groups.map((g) => g.section)).size;
export function HistoryAssistant({
  id,
  type,
  area,
  showEstimate,
}: {
  id: number;
  type: string;
  area: number;
  showEstimate: () => void;
}) {
  const query = useGetHistoricalAdvice(id, {
    query: { staleTime: 0, refetchOnWindowFocus: true },
  });
  const [receipt, saved] = useState<HistoricalReceipt>();
  const [text, search] = useState("");
  const [filter, select] = useState("all");
  const data = query.data;
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  if (!data) return <Rows n={4} h="h-20" />;
  const shown = data.prices.filter(
    (g) =>
      (filter === "all" ||
        (filter === "gap"
          ? g.gap
          : filter === "variance"
            ? outside(g)
            : g.kind === filter)) &&
      [g.section, g.scope, g.unit, ...g.sources.map((s) => s.project)]
        .join(" ")
        .toLowerCase()
        .includes(text.toLowerCase().trim()),
  );
  return (
    <div className="space-y-4 text-sm">
      <section className="rounded-xl bg-primary p-5 text-primary-foreground">
        <div className="flex items-center gap-3">
          <BookOpenCheck className="size-6 shrink-0 text-accent" />
          <h2 className="font-display text-2xl">
            Historical estimate assistant
          </h2>
        </div>
        <p className="mt-2 text-xs opacity-85">
          {data.market} · {type} · {area.toLocaleString()} GSF · Pricing date{" "}
          {data.targetDate}
        </p>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/20 pt-4">
          {[
            [data.projects, "Projects"],
            [
              uniqueSections(data.prices.filter(outside)),
              "Sections outside range",
            ],
            [uniqueSections(data.prices.filter((g) => g.gap)), "Possible gaps"],
          ].map(([v, label]) => (
            <div key={label}>
              <strong className="block font-display text-2xl">
                {data.eligible ? v : "—"}
              </strong>
              <span className="text-xs opacity-85">{label}</span>
            </div>
          ))}
        </div>
      </section>
      {receipt && (
        <div
          ref={(node) => {
            if (node && !node.dataset.seen) {
              node.dataset.seen = "1";
              node.scrollIntoView({ block: "nearest" });
            }
          }}
          key={receipt.version}
          role="status"
          className="rounded-xl border bg-card p-4"
        >
          Saved line #{receipt.lineId} in v{receipt.version} · Direct cost{" "}
          {usd(receipt.directCost)} · Selling price {usd(receipt.sellingPrice)}{" "}
          · A10 difference {usd(receipt.variance, 2)}. Pricing and release need
          review.{" "}
          <button className="underline" onClick={showEstimate}>
            View estimate
          </button>
        </div>
      )}
      {!data.prices.length ? (
        <div className="rounded-xl border bg-card p-6 text-center">
          <h3 className="font-display text-xl text-primary">
            {data.total
              ? "No comparable costs yet"
              : "Start with your project history"}
          </h3>
          <p className="mx-auto my-3 max-w-md leading-relaxed text-muted-foreground">
            {data.total
              ? "Check pricing dates, section codes and market factors. Records from this pursuit are excluded."
              : `Import past estimates, bids, awards or actual costs. Include project type and GSF to find closer matches for ${data.market}.`}
          </p>
          <Link
            href="/cost-library/history?import"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground"
          >
            <FileSpreadsheet size={16} />
            Import Excel or CSV
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Input
              className="min-w-44 flex-1"
              aria-label="Search comparisons"
              placeholder="Section, scope or project"
              value={text}
              onChange={(e) => search(e.target.value)}
            />
            <NativeSelect
              aria-label="Filter comparisons"
              className="w-auto"
              value={filter}
              onChange={(e) => select(e.target.value)}
              options={[
                "all",
                "variance",
                "gap",
                "actual",
                "award",
                "bid",
                "estimate",
              ].map((value, i) => ({
                value,
                label: [
                  "All comparisons",
                  "Outside range",
                  "Possible gaps",
                  "Actual costs",
                  "Awards",
                  "Bids",
                  "Estimates",
                ][i],
              }))}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {shown.length} of {data.prices.length} groups · {data.eligible} of{" "}
            {data.total} records eligible.{" "}
            <Link className="underline" href="/cost-library/history">
              Cost history
            </Link>
          </p>
          {!data.editable && (
            <p>Read only. This pursuit is inactive or past audit.</p>
          )}
          {!shown.length && <p>No comparisons match these filters.</p>}
          {shown.map((g) => (
            <Proposal
              key={g.token}
              g={g}
              id={id}
              data={data}
              saved={(r) => {
                saved(r);
                search("");
                select("all");
              }}
            />
          ))}
        </>
      )}
      <details className="rounded-xl border bg-card p-4 text-xs leading-relaxed">
        <summary className="cursor-pointer font-semibold text-primary">
          How comparisons work
        </summary>
        <p className="mt-2">
          Each range uses up to five distinct projects per scope, section, unit
          and record type. Fit points: market 30, type 25, relative size 20,
          section overlap 15 and recency 10. Missing attributes earn no points.
          Size affects rank, not price. Other markets need a direct location
          factor.
        </p>
        <p className="mt-2">
          Low, base and high are the minimum, median and maximum after available
          market and annual adjustments. Check scope and specifications before
          relying on a section match. A gap means a section appears in at least
          two comparable projects without a matching section or division
          allowance here. These checks cannot establish completeness.
        </p>
      </details>
    </div>
  );
}
function Proposal({
  id,
  g,
  data,
  saved,
}: {
  id: number;
  g: PriceAdvice;
  data: PursuitAdvice;
  saved: (r: HistoricalReceipt) => void;
}) {
  const [open, review] = useState(false);
  const [scenario, pick] = useState<HistoricalSignoffScenario>("base");
  const [qty, quantity] = useState("");
  const me = useMe();
  const [actor, sign] = useState(me.name);
  const [reason, explain] = useState("");
  const [confirmed, check] = useState(false);
  const options = g.matches.filter((m) => !m.protectedLine);
  const [itemId, choose] = useState(options.length === 1 ? options[0].id : 0);
  const match = options.find((m) => m.id === itemId);
  const count = match?.quantity ?? Number(qty);
  const ext = g[scenario] * count;
  const mutation = useApproveHistoricalPrice();
  const client = useQueryClient();
  const mayApply =
    data.editable && (g.coverage === "absent" || options.length > 0);
  return (
    <article className="rounded-xl border bg-card p-4 space-y-3 [overflow-wrap:anywhere]">
      <div className="text-xs text-muted-foreground">
        {g.section} · {g.kind} ·{" "}
        {g.sources.length === 1
          ? "Single project — limited evidence"
          : `${g.sources.length} projects`}{" "}
        · USD/{g.unit}
      </div>
      <h3 className="font-display text-xl text-primary">{g.scope}</h3>
      {g.gap && (
        <p className="font-medium text-amber-800">
          Possible scope gap · Check exclusions and bundled work first.
        </p>
      )}
      <div className="grid grid-cols-3 gap-2">
        {choices.map((c) => (
          <div
            key={c}
            className={`rounded-lg p-2 ${c === "base" ? "bg-primary/10" : "bg-muted"}`}
          >
            <div className="text-xs capitalize">
              {c === "base" ? "Base · median" : c}
            </div>
            <strong>{usd(g[c], 2)}</strong>
          </div>
        ))}
      </div>
      {g.matches.map((m) => (
        <p
          key={m.id}
          className={`text-xs ${m.outside ? "font-semibold text-amber-800" : ""}`}
        >
          #{m.id} {m.description} · {usd(m.rate, 2)}/{g.unit} incl. escalation ·{" "}
          {m.variance > 0 ? "+" : ""}
          {m.variance}% vs. base {m.outside ? "· Outside range" : ""}{" "}
          {m.protectedLine ? "· Protected quote or section pricing" : ""}
        </p>
      ))}
      {g.coverage === "allowance" && (
        <p>
          Check the division allowance in Allocations before pricing separately.
        </p>
      )}
      {g.coverage === "different_unit" && (
        <p>
          Section already included in another unit. No automatic conversion.
        </p>
      )}
      <details open={open || undefined}>
        <summary className="cursor-pointer font-medium text-primary">
          Source records ({g.sources.length})
        </summary>
        {g.sources.map((s) => (
          <div
            key={s.revision}
            className="mt-2 border-t pt-2 text-xs leading-relaxed"
          >
            <strong>
              #{s.revision} · {s.project} · Fit {s.score}/100
            </strong>
            <p>
              {s.market} · {s.projectType || "Type unknown"} ·{" "}
              {s.gsf ? `${s.gsf.toLocaleString()} GSF` : "Size unknown"} ·{" "}
              {s.effective}
            </p>
            <p>
              {usd(s.amount, 4)} → {usd(s.adjusted, 2)} · {s.adjustments}
            </p>
            {s.source} {s.document}
          </div>
        ))}
      </details>
      {mayApply && !open && (
        <Button variant="outline" onClick={() => review(true)}>
          Review {options.length ? "price change" : "new line"}
        </Button>
      )}
      {mayApply && open && (
        <fieldset
          disabled={mutation.isPending}
          className="space-y-3 border-t pt-3"
        >
          {options.length > 0 ? (
            <NativeSelect
              aria-label="Line to update"
              value={String(itemId)}
              options={[
                { label: "Select line", value: "0" },
                ...options.map((o) => ({
                  label: `#${o.id} ${o.description}`,
                  value: String(o.id),
                })),
              ]}
              onChange={(e) => {
                choose(+e.target.value);
                check(false);
              }}
            />
          ) : (
            <Field label={`Measured quantity (${g.unit})`}>
              <Input
                type="number"
                min="0.0001"
                value={qty}
                onChange={(e) => {
                  quantity(e.target.value);
                  check(false);
                }}
              />
            </Field>
          )}
          <NativeSelect
            aria-label="Pricing scenario"
            value={scenario}
            onChange={(e) => {
              pick(e.target.value as HistoricalSignoffScenario);
              check(false);
            }}
            options={choices.map((value) => ({
              value,
              label: `${value} · ${usd(g[value], 2)}/${g.unit}`,
            }))}
          />
          <p>
            {count > 0
              ? `${count} ${g.unit} · ${usd(ext, 2)} extended`
              : "Enter quantity or select a line."}{" "}
            {match && `Change: ${usd(ext - match.rate * count, 2)}.`} Grade{" "}
            {g.sources.length > 1 ? "B" : "C"}. Replaces escalation with the
            cited rate. A10 reruns and gates 2–3 reopen.
          </p>
          <NativeSelect
            aria-label="Approver"
            value={actor}
            options={[
              { value: "", label: "Select assigned approver" },
              ...data.approvers.map((value) => ({ value, label: value })),
            ]}
            onChange={(e) => {
              sign(e.target.value);
              check(false);
            }}
          />
          <Input
            aria-label="Reason for approval"
            value={reason}
            maxLength={500}
            placeholder="Why is this price appropriate?"
            onChange={(e) => {
              explain(e.target.value);
              check(false);
            }}
          />
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => check(e.target.checked)}
            />
            I am the named approver and verified scope, units, sources and no
            duplicate costs.
          </label>
          {mutation.error && (
            <p role="alert" className="text-destructive">
              {errMsg(mutation.error)} Refresh and review before trying again.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={
                !confirmed ||
                !actor ||
                !reason.trim() ||
                count <= 0 ||
                (!!options.length && !itemId) ||
                mutation.isPending
              }
              onClick={() =>
                mutation.mutate(
                  {
                    id,
                    data: {
                      token: g.token,
                      quantity: count,
                      scenario,
                      approver: actor,
                      reason,
                      confirmed,
                      itemId,
                    },
                  },
                  {
                    onSuccess: (r) => {
                      review(false);
                      check(false);
                      saved(r);
                      void refreshPursuit(client, id);
                    },
                  },
                )
              }
            >
              Approve and {match ? "update" : "add"} line
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                review(false);
                check(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </fieldset>
      )}
    </article>
  );
}
