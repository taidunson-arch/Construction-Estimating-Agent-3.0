import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useUpdateCommercialInputs, getGetPursuitEstimateQueryKey, getGetPursuitQueryKey, type PursuitEstimate, type CommercialInputs } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { Panel, Tag, Field, errMsg } from "@/components/kit";
import { usd, pct, num } from "@/lib/format";
import { cn } from "@/lib/utils";

const NUM_FIELDS: { k: keyof CommercialInputs; label: string }[] = [
  { k: "overheadPct", label: "Overhead %" },
  { k: "marginPct", label: "Margin %" },
  { k: "bondRatePct", label: "Bond rate %" },
  { k: "insuranceRatePct", label: "GL insurance %" },
  { k: "taxRatePct", label: "Tax (B&O / gross receipts) %" },
  { k: "designContingencyPct", label: "Design contingency %" },
  { k: "constructionContingencyPct", label: "Construction contingency %" },
  { k: "escalationContingencyPct", label: "Escalation contingency %" },
  { k: "ownerContingencyPct", label: "Owner contingency %" },
];

export function CommercialTab({ pursuitId, estimate }: { pursuitId: number; estimate: PursuitEstimate }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const upd = useUpdateCommercialInputs();
  const c = estimate.commercial;
  const [vals, setVals] = useState<Record<string, string>>({});
  const [bondTiered, setBondTiered] = useState(c.bondTiered);
  const [gmp, setGmp] = useState(c.gmpMode);

  useEffect(() => {
    setVals(Object.fromEntries(NUM_FIELDS.map((f) => [f.k, String(c[f.k])])));
    setBondTiered(c.bondTiered);
    setGmp(c.gmpMode);
  }, [pursuitId, estimate.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = NUM_FIELDS.some((f) => vals[f.k] !== undefined && Number(vals[f.k]) !== c[f.k]) || bondTiered !== c.bondTiered || gmp !== c.gmpMode;

  const save = () => {
    const data: Record<string, number | boolean> = { bondTiered, gmpMode: gmp };
    NUM_FIELDS.forEach((f) => { data[f.k] = Number(vals[f.k]); });
    upd.mutate({ id: pursuitId, data }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetPursuitEstimateQueryKey(pursuitId) });
        qc.invalidateQueries({ queryKey: getGetPursuitQueryKey(pursuitId) });
        toast({ title: "Commercial structure re-solved" });
      },
      onError: (e) => toast({ title: "Update failed", description: errMsg(e), variant: "destructive" }),
    });
  };

  const stack: [string, number][] = [
    ["Direct cost", estimate.directCostSubtotal],
    ["Overhead", estimate.overheadAmount],
    ["Design contingency", estimate.designContingencyAmount],
    ["Construction contingency", estimate.constructionContingencyAmount],
    ["Escalation contingency", estimate.escalationContingencyAmount],
  ];

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[380px_1fr]">
      <Panel code="C.1" title="Commercial inputs" actions={<Button size="sm" disabled={!dirty || upd.isPending} onClick={save} data-testid="button-save-commercial"><Save className="mr-1 h-3.5 w-3.5" />{upd.isPending ? "Solving..." : "Save"}</Button>}>
        <div className="grid grid-cols-2 gap-3">
          {NUM_FIELDS.map((f) => (
            <Field key={f.k} label={f.label}>
              <Input type="number" step="0.1" value={vals[f.k] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [f.k]: e.target.value }))} className={cn("font-mono", vals[f.k] !== undefined && Number(vals[f.k]) !== c[f.k] && "border-accent")} data-testid={`input-${f.k}`} />
            </Field>
          ))}
        </div>
        <div className="mt-4 space-y-2 border-t border-card-border pt-3 text-sm">
          <label className="flex items-center justify-between">Tiered bond schedule <Switch checked={bondTiered} onCheckedChange={setBondTiered} data-testid="switch-bond-tiered" /></label>
          <label className="flex items-center justify-between">GMP mode <Switch checked={gmp} onCheckedChange={setGmp} data-testid="switch-gmp" /></label>
        </div>
      </Panel>

      <div className="space-y-5">
        {estimate.pricingError && (
          <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            No selling price can be calculated: {estimate.pricingError}
          </div>
        )}
        <Panel code="C.2" title="Cost basis build-up">
          <div className="text-[13px] tabular-nums">
            {stack.map(([l, v]) => <div key={l} className="flex justify-between border-b border-card-border py-1.5"><span className="text-muted-foreground">{l}</span><span className="font-mono">{usd(v)}</span></div>)}
            <div className="flex justify-between border-t-2 border-primary pt-2 text-sm font-semibold text-primary"><span>Total cost basis</span><span className="font-mono">{usd(estimate.totalCostBasis)}</span></div>
          </div>
        </Panel>
        {!!estimate.ownerContingencyAmount && (
          <Panel code="C.2a" title="Owner budget">
            <MoneyRows rows={[["Contract price", estimate.selectedScenario.sellingPrice], ["Owner contingency (owner held, not in price)", estimate.ownerContingencyAmount]]} total={["Owner budget", estimate.ownerBudgetTotal ?? 0]} />
          </Panel>
        )}
        {estimate.gmpBreakdown && (
          <Panel code="C.2b" title="Guaranteed maximum price">
            <MoneyRows
              rows={[
                ["Cost of work", estimate.gmpBreakdown.costOfWork],
                ["General requirements (Div 01)", estimate.gmpBreakdown.generalRequirements],
                ["Contingency", estimate.gmpBreakdown.contingency],
                ["Fee (overhead and margin)", estimate.gmpBreakdown.fee],
                ["Bond, insurance and tax", estimate.gmpBreakdown.bondInsuranceTax],
              ]}
              total={["Guaranteed maximum price", estimate.gmpBreakdown.guaranteedMaximumPrice]}
            />
          </Panel>
        )}
        <Panel code="C.3" title="Circular-solved margin scenarios" bodyClass="p-0" actions={<span className="text-[11.5px] text-muted-foreground">bond, insurance and tax solved on the selling price</span>}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-card-border bg-secondary/40 text-left">{["Margin", "Equivalent markup", "Bond", "Insurance", "Tax", "Profit", "Selling price", "Per GSF", "Per unit", "Iterations"].map((h) => <th key={h} className="label-caps px-3 py-2 text-right first:text-left">{h}</th>)}</tr></thead>
              <tbody>
                {estimate.scenarios.map((s) => {
                  const sel = Math.abs(s.marginPct - estimate.selectedScenario.marginPct) < 0.001;
                  return (
                    <tr key={s.marginPct} className={cn("border-b border-card-border/60 font-mono", sel ? "bg-accent/10" : "hover:bg-primary/[0.03]")} data-testid={`row-scenario-${s.marginPct}`}>
                      <td className="whitespace-nowrap px-3 py-2 font-semibold">{sel && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle" />}{pct(s.marginPct)}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">{pct(s.equivalentMarkupPct, 2)}</td>
                      <td className="px-3 py-2 text-right">{usd(s.bondAmount)}</td>
                      <td className="px-3 py-2 text-right">{usd(s.insuranceAmount)}</td>
                      <td className="px-3 py-2 text-right">{usd(s.taxAmount)}</td>
                      <td className="px-3 py-2 text-right">{usd(s.profitAmount)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-primary">{usd(s.sellingPrice)}</td>
                      <td className="px-3 py-2 text-right">{usd(s.pricePerGsf, 2)}</td>
                      <td className="px-3 py-2 text-right">{usd(s.pricePerUnit)}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">{num(s.iterations)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function MoneyRows({ rows, total }: { rows: [string, number][]; total: [string, number] }) {
  return (
    <div className="text-[13px] tabular-nums">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3 border-b border-card-border py-1.5">
          <span className="text-muted-foreground">{label}</span>
          <span className="font-mono">{usd(value)}</span>
        </div>
      ))}
      <div className="flex justify-between gap-3 border-t-2 border-primary pt-2 text-sm font-semibold text-primary">
        <span>{total[0]}</span>
        <span className="font-mono">{usd(total[1])}</span>
      </div>
    </div>
  );
}
