import {
  useGetHistoricalAdvice,
  type BidSheet,
  type BidCell,
  type BidScope,
} from "@workspace/api-client-react";
import { normalizeCode } from "@workspace/masterformat";
import { level, cents } from "@workspace/masterformat/leveling";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { usd } from "@/lib/format";
import { blank, scope } from "./proposals";
export function Matrix({
  s,
  id,
  edit,
}: {
  s: BidSheet;
  id: number;
  edit: (fn: (d: BidSheet) => void) => void;
}) {
  const advice = useGetHistoricalAdvice(id, { query: { staleTime: 0 } });
  const result = level(s);
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 p-4">
        <h3 className="font-display text-xl text-primary">Scope matrix</h3>
        <Button
          size="sm"
          variant="outline"
          disabled={s.scope.length >= 80}
          onClick={() =>
            edit((d) => {
              d.scope.push(scope());
              d.bids.forEach((b) => b.cells.push(blank()));
            })
          }
        >
          + Required scope
        </Button>
      </div>
      <p className="px-4 pb-3 text-xs text-muted-foreground">
        Unknown scope blocks ranking. Renaming a scope item resets its answers;
        editing its units or quantity clears its plugs. Price exclusions with a
        total plug and source. For historical plugs, enter a MasterFormat
        section, quantity and unit.
      </p>
      {advice.isError && (
        <button className="px-4 underline" onClick={() => advice.refetch()}>
          Retry cost history
        </button>
      )}
      {!s.scope.length ? (
        <p className="p-4">
          Add the work each bidder must cover, including items missing from all
          proposals.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-muted">
                <th className="min-w-48 p-3">Required work</th>
                {s.bids.map((b, j) => (
                  <th className="min-w-52 p-3" key={j}>
                    {b.vendor || `Bidder ${j + 1}`}
                    <div className="font-normal">Base {usd(b.amount, 2)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.scope.map((t, i) => {
                const prices =
                  advice.data?.prices.filter(
                    (g) =>
                      g.section === normalizeCode(t.section) &&
                      g.unit === t.unit.trim().toUpperCase() &&
                      t.qty > 0,
                  ) ?? [];
                const patch = (value: Partial<BidScope>) =>
                  edit((d) => {
                    Object.assign(d.scope[i], value);
                    d.bids.forEach((b) => {
                      const c = b.cells[i];
                      if (value.name !== undefined) b.cells[i] = blank();
                      else if (c.status === "excluded") {
                        c.plug = 0;
                        c.basis = "";
                      }
                    });
                  });
                return (
                  <tr key={i} className="border-t align-top">
                    <td className="p-3">
                      <div className="space-y-2">
                        <Input
                          placeholder="Scope item"
                          aria-label="Scope item"
                          value={t.name}
                          maxLength={160}
                          onChange={(e) => patch({ name: e.target.value })}
                        />
                        <Input
                          placeholder="CSI 07 84 00"
                          aria-label="Section"
                          value={t.section}
                          onChange={(e) => patch({ section: e.target.value })}
                        />
                        <div className="flex gap-1">
                          <Input
                            type="number"
                            aria-label="Quantity"
                            min={0}
                            value={t.qty || ""}
                            placeholder="Qty"
                            onChange={(e) => patch({ qty: +e.target.value })}
                          />
                          <Input
                            aria-label="Unit"
                            value={t.unit}
                            placeholder="Unit"
                            onChange={(e) => patch({ unit: e.target.value })}
                          />
                        </div>
                        <button
                          className="underline"
                          onClick={() => {
                            if (
                              confirm(
                                "Remove this requirement and its adjustments from every proposal?",
                              )
                            )
                              edit((d) => {
                                d.scope.splice(i, 1);
                                d.bids.forEach((b) => b.cells.splice(i, 1));
                              });
                          }}
                        >
                          Remove scope
                        </button>
                      </div>
                    </td>
                    {s.bids.map((b, j) => {
                      const cell = b.cells[i];
                      const change = (v: Partial<BidCell>) =>
                        edit((d) => Object.assign(d.bids[j].cells[i], v));
                      return (
                        <td
                          key={j}
                          className={`p-3 ${cell.status === "unknown" ? "bg-amber-50/60" : ""}`}
                        >
                          <div className="space-y-2">
                            <NativeSelect
                              aria-label={`${b.vendor} ${t.name}`}
                              value={cell.status}
                              options={["unknown", "included", "excluded"].map(
                                (value, i) => ({
                                  value,
                                  label: ["Unknown", "Included", "Excluded"][i],
                                }),
                              )}
                              onChange={(e) =>
                                change({
                                  ...blank(),
                                  status: e.target.value as BidCell["status"],
                                })
                              }
                            />
                            {cell.status === "excluded" && (
                              <>
                                <Input
                                  type="number"
                                  min={0}
                                  placeholder="Total plug ($)"
                                  aria-label="Total plug"
                                  value={cell.plug || ""}
                                  onChange={(e) =>
                                    change({ plug: +e.target.value, basis: "" })
                                  }
                                />
                                <Input
                                  value={cell.basis}
                                  placeholder="Pricing basis"
                                  aria-label="Pricing basis"
                                  maxLength={500}
                                  onChange={(e) =>
                                    change({ basis: e.target.value })
                                  }
                                />
                                {prices.map((g) => {
                                  const plug = cents(g.base * t.qty) / 100;
                                  const basis = `${t.qty} ${g.unit} × $${g.base} ${g.kind} median · ${g.scope} · ${advice.data?.targetDate} · ${g.sources.map((r) => "#" + r.revision).join(", ")}`;
                                  return (
                                    <button
                                      key={g.token}
                                      className="block text-left text-primary underline"
                                      title={basis}
                                      onClick={() => change({ plug, basis })}
                                    >
                                      Use {usd(plug, 2)} · {g.scope} · {g.kind}{" "}
                                      ({g.sources.length})
                                    </button>
                                  );
                                })}
                                {!prices.length && (
                                  <p>
                                    No matching historical rate. Enter a
                                    supported price.
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {["Scope plugs", "Leveled total", "Review"].map((label, k) => (
                <tr
                  key={k}
                  className={`border-t ${k === 1 ? "bg-primary text-primary-foreground" : ""}`}
                >
                  <th className="p-3">{label}</th>
                  {result.rows.map((r, j) => (
                    <td key={j} className="p-3">
                      {
                        [
                          usd(r.plugs, 2),
                          r.total === null ? "Pending" : usd(r.total, 2),
                          r.issues.join(" · ") || "Eligible",
                        ][k]
                      }
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
