import { refreshPursuit } from "@/lib/refresh";
import { useMe } from "@/lib/me";
import { priceSection } from "@workspace/masterformat/pricing";
import { PricingFields } from "./section-pricing";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetAllocations,
  useGetPursuit,
  getGetAllocationsQueryKey,
  useReviseAllocation,
  type AllocationEvent,
  type AllocationPart,
  type AllocationSource,
  type AllocationState,
} from "@workspace/api-client-react";
import { CheckCircle2, History, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { Rows, ErrorState, errMsg } from "@/components/kit";
import { useToast } from "@/hooks/use-toast";
const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const usd = (v: number) => dollars.format(v);
const defaults = (source: AllocationSource): AllocationPart[] =>
  source.applied
    ? [source.applied]
    : source.sections.map((s) => ({
        code: s.code,
        points: s.points,
        grade: "C",
        evidence: "",
      }));
const editRows = (parts: AllocationPart[]) =>
  parts.map((p) => ({ ...p, value: String(p.points / 100) }));
function PricingRecord({ part }: { part: AllocationPart }) {
  if (!part.pricing) return null;
  const r = priceSection(part.pricing);
  return (
    <span className="block text-muted-foreground">
      {r.detail} · {r.quantity} {r.unit} × {usd(r.unitCost!)} +{" "}
      {r.escalationPct}% = {usd(r.amount!)}
    </span>
  );
}
function HistoryList({ events }: { events: AllocationEvent[] }) {
  return (
    <section className="rounded-xl border bg-card p-4 text-sm">
      <h3 className="flex items-center gap-2 font-display text-xl">
        <History size={17} />
        Revision history
      </h3>
      {!events.length && (
        <p className="mt-2 text-muted-foreground">
          Saved drafts and approvals will appear here.
        </p>
      )}
      {events.map((e) => (
        <details key={e.revision} className="mt-3 border-t pt-3">
          <summary className="cursor-pointer break-words">
            #{e.revision} ·{" "}
            {e.change.action === "draft"
              ? "Draft"
              : e.change.applyPricing
                ? "Pricing applied"
                : "Approved"}{" "}
            · {e.change.actor} · {new Date(e.at).toLocaleString()}
          </summary>
          <p className="my-2 break-words">
            Source #{e.change.parentId} · {usd(e.budget)} — {e.change.reason}
          </p>
          {e.change.parts.map((p) => (
            <p key={p.code} className="break-words text-xs leading-6">
              {p.code} · {p.points / 100}% · Grade {p.grade}{" "}
              {p.evidence && `· ${p.evidence}`}
              <PricingRecord part={p} />
            </p>
          ))}
        </details>
      ))}
    </section>
  );
}
export function AllocationsTab({ id }: { id: number }) {
  const key = getGetAllocationsQueryKey(id);
  const query = useGetAllocations(id, {
    query: { queryKey: key, refetchOnWindowFocus: true, staleTime: 0 },
  });
  const { toast } = useToast();
  const [selected, select] = useState<number>();
  const [dirty, setDirty] = useState(false);
  if (!query.data)
    return query.isError ? (
      <ErrorState onRetry={() => query.refetch()} />
    ) : (
      <Rows n={4} h="h-16" />
    );
  const data = query.data;
  const source =
    data.sources.find((s) => s.parentId === selected) ?? data.sources[0];
  return (
    <div className="space-y-4 text-sm">
      <div>
        <h2 className="font-display text-2xl text-primary">
          MasterFormat allocations
        </h2>
        <p className="mt-1 text-muted-foreground">
          Adjust reporting shares or replace them with measured quantities and
          subcontractor quotes. Save a draft before approving changes.
        </p>
      </div>
      {query.isError && (
        <p role="alert">
          Unable to refresh.{" "}
          <button className="underline" onClick={() => query.refetch()}>
            Retry
          </button>
        </p>
      )}
      {source ? (
        <>
          <label className="block font-medium">
            Source allowance
            <NativeSelect
              className="mt-1"
              value={source.parentId}
              options={data.sources.map((s) => ({
                value: String(s.parentId),
                label: `${s.title} · ${usd(s.budget)} · #${s.parentId}`,
              }))}
              onChange={(e) => {
                if (
                  !dirty ||
                  window.confirm("Discard unsaved changes to this allowance?")
                ) {
                  setDirty(false);
                  select(Number(e.target.value));
                }
              }}
            />
          </label>
          <Editor
            key={source.parentId}
            id={id}
            source={source}
            data={data}
            setDirty={setDirty}
            onApplied={(parentId) => {
              setDirty(false);
              select(parentId);
              toast({
                title: "Section pricing applied",
                description:
                  "Estimate and A10 refreshed. Pricing and release need review.",
              });
            }}
          />
        </>
      ) : (
        <div className="rounded-xl border bg-card p-5">
          No eligible allowances. Matching Class 4 and 5 benchmark lines support
          allocation. Quotes and custom scopes stay as priced.
        </div>
      )}
      <HistoryList events={data.history} />
    </div>
  );
}
function Editor({
  source,
  id,
  data,
  setDirty,
  onApplied,
}: {
  source: AllocationSource;
  id: number;
  data: AllocationState;
  setDirty: (v: boolean) => void;
  onApplied: (parentId: number) => void;
}) {
  const qc = useQueryClient(),
    save = useReviseAllocation(),
    { toast } = useToast();
  const pursuit = useGetPursuit(id).data;
  const market = pursuit
    ? `${pursuit.jurisdiction
        .replace(/^City of /i, "")
        .split(",")[0]
        .trim()}, ${pursuit.locationState}`
    : "";
  const events = data.history.filter(
    (e) => e.change.parentId === source.parentId,
  );
  const last = events[0],
    rev = last?.revision ?? 0;
  const current =
    last?.change.sourceKey === source.sourceKey ? last : undefined;
  const approval = events.find((e) => e.change.action === "approve");
  const active =
    approval?.change.sourceKey === source.sourceKey ? approval : undefined;
  const saved = current?.change.parts ?? defaults(source);
  const [edit, setEdit] = useState<{
    rows: ReturnType<typeof editRows>;
    revision: number;
    key: string;
  }>();
  const me = useMe();
  const [actor, name] = useState(me.name),
    [reason, note] = useState(""),
    [signedRevision, confirm] = useState<number>();
  const signing = signedRevision !== undefined;
  const rows = edit?.rows ?? editRows(saved);
  const stale =
    (signing && (signedRevision !== rev || !current)) ||
    (edit && (edit.revision !== rev || edit.key !== source.sourceKey));
  const change = (r: typeof rows) => {
    if (signing) {
      name(me.name);
      note("");
    }
    setEdit({ rows: r, revision: rev, key: source.sourceKey });
    setDirty(true);
    confirm(undefined);
  };
  const reset = () => {
    setEdit(undefined);
    setDirty(false);
    note("");
    name(me.name);
    confirm(undefined);
    save.reset();
  };
  const parts = rows.map(({ code, value, grade, evidence, pricing }) => ({
    pricing,
    code,
    points: Math.round(Number(value) * 100),
    grade,
    evidence,
  }));
  const valid = rows.every(
    (r) => /^\d{1,3}(\.\d{0,2})?$/.test(r.value) && Number(r.value) <= 100,
  );
  const total = parts.reduce((n, p) => n + p.points, 0);
  const measured = parts.some((p) => p.pricing);
  const prices = parts.map((p) => (p.pricing ? priceSection(p.pricing) : null));
  const invalidPricing = prices.some((r) => r?.error);
  const missing = parts.some(
    (p) => (p.pricing || p.grade !== "C") && !p.evidence.trim(),
  );
  const ready =
    valid &&
    total === 10000 &&
    !missing &&
    !invalidPricing &&
    (!source.applied || measured) &&
    !!actor.trim() &&
    !!reason.trim() &&
    !save.isPending &&
    !stale;
  const cents = Math.round(source.budget * 100);
  let running = 0,
    prior = 0;
  const amounts = parts.map((p) => {
    running += p.points;
    const bound = Math.round((cents * running) / 10000);
    const amount = bound - prior;
    prior = bound;
    return amount / 100;
  });
  const proposed =
    amounts.reduce(
      (sum, n, i) => sum + Math.round((prices[i]?.amount ?? n) * 100),
      0,
    ) / 100;
  const submit = (action: "draft" | "approve") =>
    save.mutate(
      {
        id,
        data: {
          action,
          applyPricing: action === "approve" && measured,
          parts,
          reason,
          actor,
          revision: rev,
          sourceKey: source.sourceKey,
          parentId: source.parentId,
        },
      },
      {
        onSuccess: async (state) => {
          await qc.cancelQueries({ queryKey: getGetAllocationsQueryKey(id) });
          qc.setQueryData(getGetAllocationsQueryKey(id), state);
          reset();
          if (action === "approve" && measured) {
            onApplied(source.parentId);
            void refreshPursuit(qc, id);
            return;
          }
          toast({
            title:
              action === "draft"
                ? "Draft saved for review"
                : "Approved for MasterFormat exports",
          });
        },
        onError: () => {
          void qc.invalidateQueries({
            queryKey: getGetAllocationsQueryKey(id),
          });
        },
      },
    );
  const review = current?.change.action === "draft" && !edit;
  const base = `${import.meta.env.BASE_URL}api/pursuits/${id}/export/`;
  return (
    <>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap justify-between gap-3 bg-primary px-5 py-4 text-primary-foreground">
          <div>
            <p className="text-xs opacity-80">
              {measured || source.applied ? "Current cost" : "Fixed budget"} ·{" "}
              {source.code}
            </p>
            <p className="mt-1 font-display text-2xl tabular-nums">
              {usd(source.budget)}
            </p>
          </div>
          <div className="text-right" aria-live="polite">
            <p className="text-xs opacity-80">
              {edit
                ? "Unsaved edits"
                : current
                  ? `${review ? "Draft" : current.change.applyPricing ? "Pricing applied" : "Approved"} #${rev}`
                  : source.applied
                    ? "Current section"
                    : "Provisional shares"}
            </p>
            <p className="mt-1 flex items-center justify-end gap-2 font-medium">
              {!valid ? (
                "Check shares"
              ) : total === 10000 ? (
                <>
                  <CheckCircle2 size={16} />
                  100% allocated
                </>
              ) : (
                `${(total / 100).toFixed(2)}% · ${usd(Math.abs(cents - prior) / 100)} ${total > 10000 ? "over" : "left"}`
              )}
            </p>
          </div>
        </div>
        {measured && (
          <div
            className="border-b bg-accent/10 px-5 py-3 text-sm"
            aria-live="polite"
          >
            <p className="font-semibold">
              {invalidPricing || !valid || total !== 10000
                ? "Complete the rates and balance the original shares to preview pricing."
                : `Proposed direct cost ${usd(proposed)} · Change ${usd(proposed - source.budget)}`}
            </p>
            <p className="mt-1 text-xs leading-5">
              {source.applied
                ? "Approval replaces this estimate line."
                : "Approval replaces the original allowance with individual section lines. Unpriced shares become Grade C lump sums at their allocated amounts."}{" "}
              Enter base prices and line escalation once. Approval reruns A10
              and reopens pricing and release review.
            </p>
          </div>
        )}
        {stale ? (
          <div role="alert" className="p-4">
            The allowance or revision changed.{" "}
            <button onClick={reset} className="underline">
              Load latest values
            </button>
          </div>
        ) : (
          <fieldset disabled={save.isPending}>
            <div className="divide-y px-4">
              {rows.map((r, i) => {
                const update = (patch: Partial<typeof r>) =>
                  change(
                    rows.map((p, n) => (n === i ? { ...p, ...patch } : p)),
                  );
                return (
                  <div key={r.code} className="py-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="min-w-[128px] flex-1">
                        <span className="font-mono text-xs text-muted-foreground">
                          {r.code}
                        </span>
                        <p className="font-medium leading-snug">
                          {source.sections[i]?.scope}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="relative">
                          <Input
                            className="w-[86px] pr-6 text-right tabular-nums"
                            inputMode="decimal"
                            disabled={!!source.applied}
                            value={r.value}
                            maxLength={6}
                            aria-label={`${r.code} share percentage`}
                            onChange={(e) => update({ value: e.target.value })}
                          />
                          <span className="absolute right-2 top-2 text-muted-foreground">
                            %
                          </span>
                        </label>
                        <NativeSelect
                          className="w-16"
                          aria-label={`${r.code} confidence grade`}
                          disabled={measured && !r.pricing}
                          value={measured && !r.pricing ? "C" : r.grade}
                          options={["A", "B", "C"].map((value) => ({
                            value,
                            label: value,
                          }))}
                          onChange={(e) =>
                            update({
                              grade: e.target.value as AllocationPart["grade"],
                            })
                          }
                        />
                        <span className="min-w-[108px] text-right font-medium tabular-nums">
                          {valid && !prices[i]?.error
                            ? usd(prices[i]?.amount ?? amounts[i]!)
                            : "—"}
                        </span>
                      </div>
                    </div>
                    <PricingFields
                      market={market}
                      bidDate={pursuit?.bidDate}
                      code={r.code}
                      pricing={r.pricing}
                      converted={!!source.applied}
                      baseline={valid ? amounts[i]! : 0}
                      update={(pricing) => update({ pricing })}
                    />
                    {(r.pricing || r.grade !== "C" || r.evidence) && (
                      <Input
                        className="mt-2"
                        value={r.evidence}
                        aria-label={`${r.code} evidence`}
                        placeholder="Required: quote, takeoff or verification reference"
                        maxLength={300}
                        onChange={(e) => update({ evidence: e.target.value })}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <div className="space-y-3 border-t bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground">
                A · Verified pricing &nbsp; B · Supported estimate &nbsp; C ·
                Assumption. Provide evidence for measured pricing, quotes and
                grades A or B. Percentage-only changes affect reporting only.
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
                <button
                  className="flex items-center gap-1"
                  onClick={() => change(editRows(defaults(source)))}
                >
                  <RotateCcw size={13} />{" "}
                  {source.applied
                    ? "Restore current line"
                    : "Restore default shares"}
                </button>
                {edit && (
                  <button className="underline" onClick={reset}>
                    Discard edits
                  </button>
                )}
              </div>
              {!valid ? (
                <p role="alert">
                  Enter 0–100 with up to two decimal places per share.
                </p>
              ) : total !== 10000 ? (
                <p role="alert">
                  Shares must total exactly 100% before saving.
                </p>
              ) : missing ? (
                <p role="alert">
                  Add a reference to priced sections and grades A or B.
                </p>
              ) : null}
              {review && (
                <p className="break-words text-sm">
                  Draft by {current.change.actor} · {current.change.reason}
                </p>
              )}
              {review && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={signing}
                    onChange={(e) => {
                      confirm(e.target.checked ? rev : undefined);
                      name(me.name);
                      note("");
                    }}
                  />{" "}
                  {measured
                    ? "I reviewed the cost change and approve replacing the source in the estimate."
                    : "I reviewed this draft and am signing off for reporting."}
                </label>
              )}
              <div className="flex flex-wrap gap-3">
                <label className="min-w-40 flex-1">
                  {signing ? "Named approver" : "Prepared by"}
                  {signing ? (
                    <NativeSelect
                      className="mt-1"
                      options={[
                        { label: "Choose approver", value: "" },
                        ...data.approvers.map((value) => ({
                          label: value,
                          value,
                        })),
                      ]}
                      value={actor}
                      onChange={(e) => name(e.target.value)}
                    />
                  ) : (
                    <Input
                      className="mt-1"
                      value={actor}
                      placeholder="Your name"
                      maxLength={100}
                      onChange={(e) => name(e.target.value)}
                    />
                  )}
                </label>
                <label className="min-w-48 flex-[2]">
                  Reason
                  <Input
                    className="mt-1"
                    value={reason}
                    placeholder={
                      signing ? "Basis for approval" : "What changed and why?"
                    }
                    maxLength={500}
                    onChange={(e) => note(e.target.value)}
                  />
                </label>
              </div>
              {save.isError && (
                <p role="alert" className="text-destructive">
                  {errMsg(save.error)}
                </p>
              )}
              <Button
                disabled={!ready || (signing && !review)}
                onClick={() => submit(signing ? "approve" : "draft")}
              >
                {save.isPending
                  ? "Saving…"
                  : signing
                    ? measured
                      ? "Apply pricing to estimate"
                      : "Approve for exports"
                    : "Save draft"}
              </Button>
            </div>
          </fieldset>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-xs">
        <span>
          MasterFormat 2018 ·{" "}
          {source.applied
            ? "Current estimate line"
            : active
              ? `Approved #${active.revision} by ${active.change.actor}`
              : "Provisional defaults in exports"}
        </span>
        <div className="flex gap-4 font-medium underline">
          <a href={`${base}workbook?format=masterformat&edition=2018`} download>
            Workbook
          </a>
          <a href={`${base}proposal?format=masterformat&edition=2018`} download>
            Basis of Estimate
          </a>
        </div>
      </div>
    </>
  );
}
