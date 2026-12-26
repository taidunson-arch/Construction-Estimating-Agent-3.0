import { refreshPursuit } from "@/lib/refresh";
import { useMe } from "@/lib/me";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  type Pursuit,
  type PursuitEstimate,
  useApproveDrawingTakeoff,
} from "@workspace/api-client-react";
import { normalizeCode, classifyCode } from "@workspace/masterformat";
import { priceSection } from "@workspace/masterformat/pricing";
import { PricingFields } from "../pursuit/section-pricing";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/native-select";
import { errMsg } from "@/components/kit";
import { usd } from "@/lib/format";
import { type Assembly, type Drawing, type Sheet, prices } from "./drawings";
export function Approval({
  p,
  estimate,
  d,
  s,
  a,
  update,
  disabled,
}: {
  p: Pursuit;
  estimate: PursuitEstimate;
  d: Drawing;
  s: Sheet;
  a: Assembly;
  update: (a: Assembly) => void;
  disabled: boolean;
}) {
  const mutation = useApproveDrawingTakeoff(),
    client = useQueryClient();
  const me = useMe();
  const [actor, sign] = useState(me.name),
    [reason, explain] = useState(""),
    [target, choose] = useState(""),
    [approved, check] = useState("");
  const pricing = prices(s, a),
    price = priceSection(pricing);
  const code = normalizeCode(a.section) ?? "";
  const matching = estimate.items.filter(
    (i) =>
      normalizeCode(i.csiCode) === code ||
      normalizeCode(i.csiCode) === `${code.slice(0, 2)} 00 00`,
  );
  const possible = matching.filter(
    (i) =>
      normalizeCode(i.csiCode) === code &&
      i.unit.toUpperCase() === pricing.unit &&
      i.confidenceGrade !== "A" &&
      !i.quoteValidUntil &&
      !i.sourceRef.startsWith("Section pricing ·") &&
      (!i.sourceRef.startsWith("Drawing takeoff ·") ||
        i.sourceRef
          .toLowerCase()
          .startsWith(
            `Drawing takeoff · ${s.number.trim()} · ${a.name.trim()} · `.toLowerCase(),
          )),
  );
  const current = possible.find((i) => String(i.id) === target);
  const stamp = JSON.stringify([
    d.version,
    estimate.version,
    actor,
    reason,
    target,
  ]);
  const error = d.sample
    ? "Practice only. Import a project drawing to transfer quantities."
    : p.status !== "active" || p.stage >= 7
      ? "Only active, unsubmitted pursuits accept transfers."
      : !a.name.trim() || classifyCode(code).status !== "exact"
        ? "Name the assembly and choose a listed section."
        : !s.number.trim() || !d.revision.trim()
          ? "Enter a sheet and revision."
          : price.error;
  return (
    <section className="rounded-xl border bg-card p-4 text-sm">
      <h3 className="font-display text-xl text-primary">
        Assembly pricing & approval
      </h3>
      <PricingFields
        measured
        converted={false}
        baseline={current?.extendedCost ?? 0}
        code={code}
        market={`${p.jurisdiction
          .replace(/^city of /i, "")
          .split(",")[0]
          .trim()}, ${p.locationState}`}
        bidDate={p.bidDate}
        pricing={pricing}
        update={(rates) => {
          if (rates)
            update({
              ...a,
              rates: {
                ...rates,
                unit: pricing.unit,
                quantity: pricing.quantity,
              },
            });
        }}
      />
      {error ? (
        <p className="mt-3 text-muted-foreground">{error}</p>
      ) : (
        <div className="mt-3 space-y-3">
          {!!matching.length && (
            <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-950">
              Check for overlapping scope before adding a line.{" "}
              {matching.map((i) => (
                <p key={i.id}>
                  #{i.id} · {i.description} · {usd(i.extendedCost, 2)}
                </p>
              ))}
            </div>
          )}
          <NativeSelect
            aria-label="Transfer target"
            options={[
              { value: "", label: "Select estimate destination" },
              { value: "0", label: "New line · distinct scope only" },
              ...possible.map((i) => ({
                value: String(i.id),
                label: `Replace #${i.id} · ${i.description}`,
              })),
            ]}
            value={target}
            onChange={(e) => choose(e.target.value)}
          />
          <NativeSelect
            aria-label="Assigned approver"
            options={[
              { value: "", label: "Select assigned reviewer" },
              ...Array.from(new Set([p.estimatorOfRecord, p.principalApprover]))
                .filter(Boolean)
                .map((value) => ({ value, label: value })),
            ]}
            value={actor}
            onChange={(e) => sign(e.target.value)}
          />
          <Input
            value={reason}
            maxLength={500}
            placeholder="Source and justification"
            aria-label="Source and justification"
            onChange={(e) => explain(e.target.value)}
          />
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={approved === stamp}
              onChange={(e) => check(e.target.checked ? stamp : "")}
            />
            I am the named reviewer. I verified scale, scope, quantities and
            pricing, and checked for double counting. This reruns A10 and
            reopens pricing and release review.
          </label>
          <Button
            disabled={
              disabled ||
              !actor ||
              !reason.trim() ||
              approved !== stamp ||
              (!current && target !== "0") ||
              mutation.isPending
            }
            onClick={() =>
              mutation.mutate(
                {
                  id: p.id,
                  data: {
                    version: estimate.version,
                    actor,
                    reason,
                    confirmed: true,
                    drawing: d.file,
                    sheet: s.number,
                    page: s.page,
                    revision: d.revision,
                    assembly: a.name,
                    section: code,
                    method: a.method,
                    calibration: s.calibration,
                    feet: s.feet,
                    traces: a.traces,
                    pricing,
                    lineId: Number(target),
                  },
                },
                {
                  onSuccess: () => {
                    check("");
                    choose("");
                    void refreshPursuit(client, p.id);
                  },
                },
              )
            }
          >
            Approve {pricing.quantity} {pricing.unit} · {usd(price.amount!, 2)}
          </Button>
        </div>
      )}
      {mutation.error && (
        <p role="alert" className="mt-2 text-destructive">
          {errMsg(mutation.error)}
        </p>
      )}
      {mutation.data && (
        <p className="mt-3 rounded-lg bg-muted p-3" role="status">
          Saved line #{mutation.data.lineId} · Estimate v{mutation.data.version}{" "}
          · Direct cost {usd(mutation.data.directCost)} · A10 difference{" "}
          {usd(mutation.data.variance, 2)}
        </p>
      )}
    </section>
  );
}
