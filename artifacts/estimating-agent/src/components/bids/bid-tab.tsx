import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetBidLeveling,
  useSaveBidSheet,
  getGetBidLevelingQueryKey,
  type BidSheet,
  type SubBid,
} from "@workspace/api-client-react";
import {
  clean,
  canonical,
  level,
  issue,
} from "@workspace/masterformat/leveling";
import { Field, Rows, ErrorState, errMsg } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { usd } from "@/lib/format";
import { download, empty, proposal } from "./proposals";
import { ImportBids } from "./import-bids";
import { Matrix } from "./matrix";
export function BidTab({ id, people }: { id: number; people: string[] }) {
  const query = useGetBidLeveling(id, {
      query: { staleTime: 0, refetchInterval: 60000 },
    }),
    save = useSaveBidSheet(),
    client = useQueryClient();
  const [key, select] = useState<string>(),
    [draft, set] = useState<BidSheet>(),
    [importing, upload] = useState(false),
    [msg, say] = useState("");
  useEffect(() => {
    if (!draft && !importing) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft, importing]);
  if (!query.data)
    return query.isError ? (
      <ErrorState onRetry={() => query.refetch()} />
    ) : (
      <Rows n={3} h="h-24" />
    );
  const { sheets, memory } = query.data;
  const original =
    key === undefined ? sheets[0] : sheets.find((t) => t.key === key);
  const s = draft ?? original ?? empty();
  const result = level(s);
  function change(k: string) {
    if ((draft || importing) && !confirm("Discard unsaved comparison changes?"))
      return;
    set(undefined);
    select(k);
    upload(false);
    say("");
  }
  function edit(fn: (d: BidSheet) => void, decision = false) {
    if (key === undefined) select(s.key);
    const d = structuredClone(s);
    if (!decision) {
      d.selected = "";
      d.reason = "";
    }
    fn(d);
    set(d);
    say("");
  }
  function submit(decide: boolean) {
    const data = {
      ...s,
      selected: decide ? s.selected : "",
      reason: decide ? s.reason : "",
    };
    const error = issue(data);
    if (error) {
      say(error);
      return;
    }
    if (decide && !data.selected) {
      say("Choose a bidder.");
      return;
    }
    if (
      (decide || original?.selected) &&
      !confirm(
        decide
          ? `Record ${data.selected} as your selection? This does not issue a contract or change the estimate.`
          : "Replace the previous selection with a draft? The prior selection stays in the audit log.",
      )
    )
      return;
    save.mutate(
      { id, data },
      {
        onSuccess: async (saved) => {
          client.setQueryData(getGetBidLevelingQueryKey(id), {
            memory,
            sheets: [saved, ...sheets.filter((t) => t.key !== saved.key)],
          });
          set(undefined);
          select(saved.key);
          say(
            saved.selected
              ? `Selection recorded: ${saved.selected}. No contract issued.`
              : "Comparison saved.",
          );
          await query.refetch();
        },
        onError: (e) => say(errMsg(e)),
      },
    );
  }
  const stale = draft && draft.revision !== (original?.revision ?? 0);
  return (
    <fieldset disabled={save.isPending} className="min-w-0 space-y-4 text-sm">
      <section className="rounded-xl bg-primary p-5 text-primary-foreground">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs tracking-wider text-accent">
              A6 · SUBCONTRACTS
            </p>
            <h2 className="font-display text-2xl">Bid leveling</h2>
          </div>
          <Button
            className="bg-background text-primary hover:bg-background/90"
            onClick={() => upload(true)}
          >
            Import proposals
          </Button>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/20 pt-4">
          {[
            [`${result.qualified} / ${s.bids.length}`, "Prequalified"],
            [result.median ? usd(result.median, 2) : "—", "Median base"],
            [
              result.rows.reduce((n, r) => n + r.missing.length, 0),
              "Open gaps",
            ],
          ].map(([v, label]) => (
            <div key={label}>
              <strong className="block break-words font-display text-lg sm:text-xl">
                {v}
              </strong>
              <span className="text-xs opacity-85">{label}</span>
            </div>
          ))}
        </div>
      </section>
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          className="min-w-40 flex-1"
          aria-label="Bid package"
          value={s.key}
          options={[
            { value: "", label: "New trade package" },
            ...sheets.map((t) => ({
              value: t.key,
              label: t.trade + (t.selected ? " · Selected" : " · Draft"),
            })),
          ]}
          onChange={(e) => change(e.target.value)}
        />
        <Button variant="outline" onClick={() => download()}>
          Template
        </Button>
        <Button
          variant="outline"
          disabled={!s.bids.length || !s.scope.length}
          onClick={() =>
            download(draft ? { ...s, revision: 0, selected: "" } : s)
          }
        >
          Export Excel
        </Button>
      </div>
      <Field label="Trade package">
        <Input
          maxLength={100}
          placeholder="e.g. 09 · Drywall and framing"
          value={s.trade}
          onChange={(e) => edit((d) => (d.trade = e.target.value))}
        />
      </Field>
      {importing && (
        <ImportBids
          sheet={s}
          cancel={() => upload(false)}
          apply={(next) => {
            edit((d) => Object.assign(d, next, { selected: "", reason: "" }));
            upload(false);
          }}
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-xl text-primary">Proposals</h3>
        <Button
          variant="outline"
          size="sm"
          disabled={s.bids.length >= 20}
          onClick={() => edit((d) => d.bids.push(proposal(d.scope.length)))}
        >
          + Add bidder
        </Button>
      </div>
      {!s.bids.length && (
        <p className="rounded-xl border bg-card p-5 leading-relaxed">
          Import an Excel workbook, CSV or text PDF, or enter bids manually.
          Compare one trade at a time. Unanswered scope items stay open until
          reviewed.
        </p>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {s.bids.map((b, j) => {
          const r = result.rows[j];
          const vendor = canonical(b.vendor, memory);
          const history = memory.filter(
            (m) =>
              clean(m.vendor) === clean(vendor) &&
              (!m.trade || clean(m.trade) === clean(s.trade)),
          );
          const update = (patch: Partial<SubBid>) =>
            edit((d) => {
              if (patch.amount !== undefined || patch.vendor !== undefined)
                d.bids.forEach((t) => (t.confirmed = false));
              Object.assign(d.bids[j], patch);
            });
          return (
            <section
              key={j}
              className="space-y-2 rounded-xl border bg-card p-4"
            >
              <div className="flex items-center justify-between">
                <strong>Bid {j + 1}</strong>
                <button
                  className="text-xs underline"
                  onClick={() => {
                    if (
                      confirm(
                        "Remove this proposal and its scope answers from the draft?",
                      )
                    )
                      edit((d) => {
                        d.bids.splice(j, 1);
                        d.bids.forEach((b) => (b.confirmed = false));
                      });
                  }}
                >
                  Remove
                </button>
              </div>
              <Input
                aria-label="Subcontractor"
                maxLength={120}
                value={b.vendor}
                placeholder="Subcontractor"
                onChange={(e) =>
                  update({ vendor: e.target.value, qualified: false })
                }
              />
              <Field label="Base bid ($)">
                <Input
                  type="number"
                  min={0}
                  value={b.amount || ""}
                  onChange={(e) => update({ amount: +e.target.value })}
                />
              </Field>
              <Input
                aria-label="Proposal reference"
                maxLength={300}
                placeholder="Proposal reference / date"
                value={b.source}
                onChange={(e) => update({ source: e.target.value })}
              />
              <Input
                aria-label="Clarifications"
                placeholder="Notes and clarifications"
                maxLength={800}
                value={b.notes}
                onChange={(e) => update({ notes: e.target.value })}
              />
              <label className="flex gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={b.qualified}
                  onChange={(e) => update({ qualified: e.target.checked })}
                />
                License, safety and bonding checked
              </label>
              {r.low && (
                <label className="flex gap-2 text-xs text-amber-800">
                  <input
                    type="checkbox"
                    checked={b.confirmed}
                    onChange={(e) => update({ confirmed: e.target.checked })}
                  />
                  Over 15% below median · Scope confirmed with bidder
                </label>
              )}
              {history.map((h, i) => (
                <p
                  key={i}
                  className="rounded bg-muted p-2 text-xs leading-relaxed"
                >
                  <strong>{h.vendor}</strong> ·{" "}
                  {h.summary ||
                    `${h.count} prior bids · ${h.wins} selections · ${h.trend}`}{" "}
                  {h.exclusions.length > 0 &&
                    `Recurring exclusions: ${h.exclusions.join(", ")}`}
                </p>
              ))}
              <div className="border-t pt-2 text-xs">
                Leveled ·{" "}
                <strong>
                  {r.total !== null && s.scope.length
                    ? usd(r.total, 2)
                    : "Pending"}
                </strong>{" "}
                · {r.gaps} gaps
              </div>
            </section>
          );
        })}
      </div>
      <Matrix s={s} id={id} edit={edit} />
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h3 className="font-display text-xl text-primary">Buyout review</h3>
        {s.scope.length > 0 && result.best ? (
          <p className="rounded-lg bg-primary/10 p-3">
            {result.qualified < 3 ? "Limited competition · " : ""}Recommended:{" "}
            <strong>
              {result.best.vendor} · {usd(result.best.total!, 2)}
            </strong>
            . Lowest eligible leveled cost. Fewer exclusions break price ties.
          </p>
        ) : (
          <p>
            {result.tie
              ? "Equal evaluated bids. Review qualifications before choosing."
              : "A recommendation requires defined scope and at least one fully priced, qualified proposal."}
          </p>
        )}
        {result.qualified < 3 && (
          <Field label="Fewer than three qualified bids · Explain before selection">
            <Input
              value={s.exception}
              maxLength={500}
              placeholder="Outreach and responses"
              onChange={(e) =>
                edit((d) => (d.exception = e.target.value), true)
              }
            />
          </Field>
        )}
        <NativeSelect
          aria-label="Reviewer"
          options={[
            { value: "", label: "Assigned reviewer" },
            ...people.map((value) => ({ value, label: value })),
          ]}
          value={s.actor}
          onChange={(e) => edit((d) => (d.actor = e.target.value), true)}
        />
        <NativeSelect
          aria-label="Selected bidder"
          options={[
            { value: "", label: "No selection" },
            ...result.rows
              .filter((r) => !r.issues.length)
              .map((r) => ({
                value: r.vendor,
                label: `${r.vendor} · ${usd(r.total!, 2)}`,
              })),
          ]}
          value={s.selected}
          onChange={(e) => edit((d) => (d.selected = e.target.value), true)}
        />
        <Input
          placeholder="Decision rationale"
          aria-label="Decision rationale"
          maxLength={500}
          value={s.reason}
          onChange={(e) => edit((d) => (d.reason = e.target.value), true)}
        />
        <p className="text-xs text-muted-foreground">
          {draft
            ? "Unsaved changes"
            : s.revision
              ? `Saved revision #${s.revision} · ${s.selected ? "Selected " + s.selected : "Draft"}`
              : "New comparison"}{" "}
          · Recording a selection does not issue a contract or adjust the
          estimate.
        </p>
        {stale && (
          <p>A newer revision is available. Reopen the saved package.</p>
        )}
        {msg && (
          <p role="status" className="font-semibold">
            {msg}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={!s.selected || stale || !draft || importing}
            onClick={() => submit(true)}
          >
            Record selection
          </Button>
          <Button
            variant="outline"
            disabled={!draft || stale || importing}
            onClick={() => submit(false)}
          >
            Save draft
          </Button>
          {draft && (
            <Button variant="ghost" onClick={() => change(s.key)}>
              Discard changes
            </Button>
          )}
        </div>
      </section>
    </fieldset>
  );
}
