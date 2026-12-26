import { useMe } from "@/lib/me";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  type CalibrationDecision,
  type CostRate,
  useRecordCalibration,
} from "@workspace/api-client-react";
import {
  adjustments,
  causes,
  comparison,
} from "@workspace/masterformat/calibration";
import { Field, Panel, errMsg } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { type Data, type Pair, diff, money, rollup } from "./model";
export function Source({ row }: { row: CostRate }) {
  const i = row.item;
  return (
    <div className="rounded-lg bg-muted/60 p-3 break-words">
      <strong className="capitalize">
        {i.kind} · {money(i.amount)}/{i.unit}
      </strong>{" "}
      · #{row.revision}
      <p>
        {[
          i.effective,
          i.vendor,
          i.projectType,
          i.gsf && `${i.gsf} GSF`,
          i.delivery,
          i.laborBasis,
          i.maturity,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p>
        Qty {i.quantity ?? "—"} · Hours {i.laborHours ?? "—"} · {i.source} ·{" "}
        {i.document || "No document ID"}
      </p>
      {i.notes}
    </div>
  );
}
function Sign({
  input,
  actions,
}: {
  input: Omit<CalibrationDecision, "actor" | "reason" | "action">;
  actions: CalibrationDecision["action"][];
}) {
  const me = useMe();
  const [actor, who] = useState(me.name),
    [reason, why] = useState("");
  const mutation = useRecordCalibration(),
    qc = useQueryClient();
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] items-end"
      onSubmit={(e) => {
        e.preventDefault();
        const action = (
          (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
        )?.value as CalibrationDecision["action"];
        if (!action) return;
        mutation.mutate(
          { data: { ...input, actor, reason, action } },
          {
            onSuccess: () => {
              void qc.invalidateQueries({
                predicate: (query) => /^\/api\/(calibration|cost-library|audit-log|dashboard)/.test(String(query.queryKey[0])),
              });
              why("");
            },
          },
        );
      }}
    >
      <Field label="Reviewer">
        <Input
          required
          minLength={2}
          maxLength={100}
          value={actor}
          onChange={(e) => who(e.target.value)}
        />
      </Field>
      <Field label="Rationale & evidence">
        <Input
          required
          minLength={5}
          maxLength={750}
          value={reason}
          onChange={(e) => why(e.target.value)}
        />
      </Field>
      <div className="flex gap-1">
        {actions.map((action) => (
          <Button
            key={action}
            type="submit"
            value={action}
            disabled={mutation.isPending}
            variant={action === "reject" ? "outline" : "default"}
          >
            {
              {
                approve: "Approve",
                reject: "Reject",
                rollback: "Roll back",
                review: "Save review",
              }[action]
            }
          </Button>
        ))}
      </div>
      {mutation.error && (
        <p role="alert" className="col-span-full text-destructive">
          {errMsg(mutation.error)}
        </p>
      )}
    </form>
  );
}
function Review({ p }: { p: Pair }) {
  const d = p.review?.decision;
  const [cause, set] = useState(d?.cause ?? ""),
    [values, change] = useState(
      adjustments.map((_, i) => String(d?.factors?.[i] ?? 0)),
    ),
    [ex, exclude] = useState(String(d?.excluded ?? 0));
  const factors = values.map(Number),
    excluded = Number(ex);
  const c = comparison(p.e.item, p.a.item, factors, excluded),
    t = c.total;
  return (
    <div className="space-y-4 py-4">
      <div className="grid gap-2 lg:grid-cols-2">
        <Source row={p.e} />
        <Source row={p.a} />
      </div>
      <p>
        Enter cumulative adjustments (%) from the original estimate to the
        actual pricing basis. Factors multiply; leave at zero when not
        applicable. Cite the source for each change.
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {adjustments.map((label, i) => (
          <Field key={label} label={label}>
            <Input
              type="number"
              required
              min={-50}
              max={100}
              step="any"
              value={values[i]}
              onChange={(e) =>
                change(values.map((v, j) => (i === j ? e.target.value : v)))
              }
            />
          </Field>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Primary cause">
          <NativeSelect
            value={cause}
            onChange={(e) => set(e.target.value)}
            options={["", ...causes].map((value) => ({
              value,
              label: value || "Select a cause",
            }))}
          />
        </Field>
        <Field label="Excluded change orders ($)">
          <Input
            type="number"
            disabled={!t}
            step="0.01"
            value={ex}
            onChange={(e) => exclude(e.target.value)}
          />
        </Field>
      </div>
      <div className="bg-muted rounded-xl p-4 space-y-2">
        <strong>
          {c.factor.toFixed(4)}× normalized estimate · {money(c.base)} vs{" "}
          {money(c.net)} net actual / {p.a.item.unit} · {diff(c.ratio)}
        </strong>
        {t ? (
          <p>
            Gross variance {money(t.delta)} = quantity {money(t.quantity)} +
            adjustments {money(t.normalization)} + excluded {money(excluded)} +
            rate {money(t.rate)}
          </p>
        ) : (
          <p>
            Unit comparison only. Enter both quantities to reconcile extended
            costs.
          </p>
        )}
        {c.productivity !== null && (
          <p>Labor hours per unit: {diff(c.productivity)} vs estimate.</p>
        )}
      </div>
      {d && (
        <p>
          Last saved · {d.actor} · {d.reason} · v{p.review?.revision}
        </p>
      )}
      {cause && values.every((x) => x.trim()) && ex.trim() ? (
        <Sign
          input={{
            target: p.id,
            evidence: p.id,
            previous: p.review?.revision ?? 0,
            cause,
            excluded,
            factors,
          }}
          actions={["review"]}
        />
      ) : (
        <p>Complete all factors and select a cause to sign this review.</p>
      )}
    </div>
  );
}
export function Compare({
  data,
  normalize,
}: {
  data: Data;
  normalize: boolean;
}) {
  const [filter, search] = useState("");
  const pairs = data.pairs.filter((p) =>
    [
      p.e.item.name,
      p.e.item.project,
      p.e.item.market,
      p.e.item.section,
      p.review?.decision.cause,
    ]
      .join(" ")
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  const totals = rollup(pairs);
  return (
    <div className="space-y-4">
      <Panel
        title={normalize ? "Normalize historical costs" : "Estimate vs. actual"}
        actions={
          <Input
            aria-label="Filter pairs"
            placeholder="Project, scope, CSI or cause"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        }
      >
        <p className="text-muted-foreground mb-3">
          Match on project, market, section, description and unit. Open a line
          to review factors and assign a cause.
        </p>
        {!normalize && totals.n > 0 && (
          <>
            <strong>
              Gross cost of {totals.n} quantified pairs ·{" "}
              {money(totals.estimate)} estimate → {money(totals.actual)} actual
              ({totals.delta})
            </strong>
            <div className="divide-y my-3">
              {[...new Set(pairs.map((p) => p.e.item.section.slice(0, 2)))]
                .sort()
                .map((div) => {
                  const r = rollup(
                    pairs.filter((p) => p.e.item.section.startsWith(div)),
                  );
                  return (
                    r.n > 0 && (
                      <div
                        key={div}
                        className="flex flex-wrap justify-between py-2"
                      >
                        <span>
                          Division {div} · {r.n} quantified
                        </span>
                        <span>
                          {money(r.estimate)} → {money(r.actual)} · {r.delta}
                        </span>
                      </div>
                    )
                  );
                })}
            </div>
          </>
        )}
        {!pairs.length && (
          <p className="py-6">
            No matched lines. Import an estimate and final actual for the same
            scope or adjust your search.
          </p>
        )}
        {pairs.map((p) => {
          const i = p.e.item;
          return (
            <details key={p.id} className="border-t py-3">
              <summary className="cursor-pointer">
                <strong>
                  {i.project} · {i.section} {i.name}
                </strong>{" "}
                ·{" "}
                {normalize
                  ? `${money(p.base)} normalized vs ${money(p.net)} net (${diff(p.ratio)})`
                  : `${money(i.amount)} → ${money(p.a.item.amount)} / ${i.unit} (${diff(p.a.item.amount / i.amount)})`}{" "}
                · {p.review?.decision.cause ?? "Unreviewed"}
              </summary>
              <Review key={p.review?.revision ?? 0} p={p} />
            </details>
          );
        })}
      </Panel>
      {data.unmatched.length > 0 && (
        <Panel title="Not matched">
          <p>
            Correct or archive conflicting records in the Cost Library. No
            automatic pairing of multiple estimates or actuals.
          </p>
          {data.unmatched.map((x) => (
            <div className="py-2 border-t" key={x.rows[0].key}>
              {x.rows[0].item.project} · {x.rows[0].item.name} · {x.reason} ·{" "}
              {x.rows.map((r) => `#${r.revision}`).join(", ")}
            </div>
          ))}
        </Panel>
      )}
    </div>
  );
}
function Advice({ r }: { r: Data["recommendations"][number] }) {
  const [base, set] = useState("");
  const approved = r.current?.decision.action === "approve";
  const i = r.items[0].e.item;
  return (
    <Panel
      title={`${i.section} · ${i.name} · ${i.market} · ${r.productivity ? "Hours" : "USD"}/${i.unit}`}
    >
      <div className="space-y-3">
        <p>
          {[i.projectType, i.laborBasis, i.delivery, i.maturity]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <strong>
          {r.n} projects ·{" "}
          {r.n < 3
            ? "Insufficient evidence"
            : r.n < 6
              ? "Limited confidence"
              : "Broader sample"}{" "}
          · Median {diff(r.factor)}
        </strong>
        <p>
          {r.n >= 3
            ? `Leave-one-project-out mean absolute percentage error: ${(100 * r.before).toFixed(2)}% before → ${(100 * r.after).toFixed(2)}% after.`
            : "Three projects required for cross-validation."}{" "}
          {r.current
            ? `Decision: ${r.current.decision.action} · ${r.current.decision.actor} · v${r.current.revision}`
            : r.last
              ? "Evidence changed. Previous version inactive."
              : r.eligible
                ? "Awaiting approval"
                : "Not eligible"}
        </p>
        <details>
          <summary className="cursor-pointer">Supporting reviews</summary>
          {r.items.map((p) => (
            <div className="py-2" key={p.id}>
              {p.e.item.project} · {p.e.item.document} → {p.a.item.document} ·{" "}
              {diff(r.productivity ? p.productivity! : p.ratio)} ·{" "}
              {p.review?.decision.reason} · v{p.review?.revision}
            </div>
          ))}
        </details>
        {approved && (
          <div className="bg-muted p-4">
            <Field
              label={
                r.productivity
                  ? "Baseline hours per unit"
                  : "Baseline USD per unit"
              }
            >
              <Input
                type="number"
                min="0"
                value={base}
                onChange={(e) => set(e.target.value)}
              />
            </Field>
            {Number(base) > 0 && (
              <p>
                Approved scenario:{" "}
                {r.productivity
                  ? (Number(base) * r.factor).toFixed(4)
                  : money(Number(base) * r.factor)}{" "}
                / {i.unit}
              </p>
            )}
          </div>
        )}
        {r.eligible && (
          <Sign
            input={{
              previous: r.last?.revision ?? 0,
              target: r.id,
              evidence: r.evidence,
            }}
            actions={
              approved
                ? ["rollback"]
                : r.current?.decision.action === "reject"
                  ? ["approve"]
                  : ["approve", "reject"]
            }
          />
        )}
      </div>
    </Panel>
  );
}
export function Recommendations({ data }: { data: Data }) {
  return (
    <div className="space-y-4">
      <Panel title="Calibration rules">
        <p>
          Only documented pricing and productivity reviews without excluded
          changes qualify. Productivity requires labor hours and quantities.
          Compare like scopes across at least three projects. The median must
          differ by at least 2%, stay within ±50% and improve cross-validation
          error.
        </p>
        <p className="mt-2">
          Approval enables a scenario calculator only. Rollback returns it to
          the original basis. No pursuit or company rate changes automatically.
        </p>
      </Panel>
      {!data.recommendations.length && (
        <Panel title="No qualifying evidence yet">
          Add document IDs to both records and complete a cause review under
          Normalize.
        </Panel>
      )}
      {data.recommendations.map((r) => (
        <Advice key={r.id + r.evidence + ":" + r.last?.revision} r={r} />
      ))}
    </div>
  );
}
