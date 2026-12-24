import { useMemo, useState } from "react";
import { Scale, AlertTriangle, Gavel, Check, Minus } from "lucide-react";
import { useListRegulatoryRules, useEvaluateRegulatoryRules, type RegulatoryEvalInput } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Tag, EmptyState, ErrorState, Rows, Field, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { dateShort, dateTime, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function RegulatoryPage() {
  const { toast } = useToast();
  const rules = useListRegulatoryRules();
  const evalM = useEvaluateRegulatoryRules();
  const [jur, setJur] = useState("");
  const [state, setState] = useState<RegulatoryEvalInput["state"]>("OR");
  const [funding, setFunding] = useState("HOME, LIHTC");
  const [value, setValue] = useState("38500000");
  const [units, setUnits] = useState("142");
  const [pub, setPub] = useState(false);

  const jurs = useMemo(() => Array.from(new Set((rules.data ?? []).map((r) => r.jurisdiction))), [rules.data]);
  const shown = (rules.data ?? []).filter((r) => !jur || r.jurisdiction === jur);
  const res = evalM.data;

  const run = () => evalM.mutate({ data: { state, fundingSources: funding.split(",").map((s) => s.trim()).filter(Boolean), contractValue: Number(value), unitCount: Number(units), isPublicWork: pub } }, { onError: (e) => toast({ title: "Evaluation failed", description: errMsg(e), variant: "destructive" }) });

  const flags: [string, boolean | undefined][] = res ? [["Davis-Bacon", res.davisBaconTriggered], ["State prevailing wage", res.statePrevailingWageTriggered], ["BABA", res.babaTriggered], ["Sub listing", res.subListingRequired], ["Apprenticeship", res.apprenticeshipRequired], ["Counsel review", res.counselReviewRequired]] : [];

  return (
    <div className="space-y-6">
      <PageHeader sheet="R-04" title="Regulatory triggers" subtitle="Federal Davis-Bacon, HUD and BABA overlays with Oregon, California and Washington state rules. The evaluation is deterministic, and anything ambiguous is flagged for counsel." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[380px_1fr]">
        <div className="space-y-6">
          <Panel code="R-04.1" title="Pursuit evaluator">
            <div className="space-y-3">
              <Field label="State"><NativeSelect value={state} onChange={(e) => setState(e.target.value as RegulatoryEvalInput["state"])} options={["OR", "WA", "CA"].map((v) => ({ value: v, label: v }))} data-testid="select-eval-state" /></Field>
              <Field label="Funding sources" hint="Comma-separated: HUD 221(d)(4), HOME, CDBG, LIHTC, ARPA..."><Input value={funding} onChange={(e) => setFunding(e.target.value)} data-testid="input-eval-funding" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Contract value ($)"><Input type="number" value={value} onChange={(e) => setValue(e.target.value)} className="font-mono" data-testid="input-eval-value" /></Field>
                <Field label="Units"><Input type="number" value={units} onChange={(e) => setUnits(e.target.value)} className="font-mono" data-testid="input-eval-units" /></Field>
              </div>
              <label className="flex items-center justify-between text-sm">Public work <Switch checked={pub} onCheckedChange={setPub} data-testid="switch-eval-public" /></label>
              <Button className="w-full" onClick={run} disabled={evalM.isPending} data-testid="button-evaluate"><Scale className="mr-1.5 h-4 w-4" />{evalM.isPending ? "Evaluating..." : "Evaluate"}</Button>
            </div>
          </Panel>
          {res && (
            <Panel code="R-04.2" title="Determination" actions={<span className="text-[11.5px] text-muted-foreground">Checked {dateTime(res.checkedAt)}</span>}>
              <div className="grid grid-cols-2 gap-1.5">
                {flags.map(([l, v]) => (
                  <div key={l} className={cn("flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs", v ? "border-accent/50 bg-accent/10 font-semibold text-accent" : "border-card-border text-muted-foreground")} data-testid={`flag-${l}`}>
                    {v ? <Check className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}{l}
                  </div>
                ))}
              </div>
              {res.warnings.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {res.warnings.map((w, i) => <li key={i} className="hatch flex gap-2 rounded-md border border-accent/40 px-2 py-1.5 text-xs"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />{w}</li>)}
                </ul>
              )}
              <div className="mt-4 text-[13px] font-semibold text-primary">{res.applicableRules.length} applicable {res.applicableRules.length === 1 ? "rule" : "rules"}</div>
              <ul className="mt-1 space-y-1">{res.applicableRules.map((r) => <li key={r.id} className="flex items-center justify-between gap-2 text-xs"><span>{r.title}</span>{r.needsCounselConfirm && <Tag tone="signal">counsel</Tag>}</li>)}</ul>
            </Panel>
          )}
        </div>
        <Panel code="R-04.3" title="Rules register" bodyClass="p-0" actions={<NativeSelect className="h-7 w-[150px] text-xs" value={jur} onChange={(e) => setJur(e.target.value)} options={[{ value: "", label: "All jurisdictions" }, ...jurs.map((j) => ({ value: j, label: j }))]} data-testid="select-rule-jurisdiction" />}>
          {rules.isLoading ? <div className="p-4"><Rows n={8} h="h-12" /></div> : rules.isError ? <div className="p-4"><ErrorState onRetry={() => rules.refetch()} /></div> : shown.length === 0 ? <div className="p-4"><EmptyState icon={<Gavel className="h-5 w-5" />} title="No rules for this filter" /></div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-card-border text-left">{["Jurisdiction", "Rule", "Trigger", "Requirement", "Citation", "Effective"].map((h) => <th key={h} className="label-caps px-3 py-2">{h}</th>)}</tr></thead>
                <tbody>
                  {shown.map((r) => {
                    const hit = res?.applicableRules.some((a) => a.id === r.id);
                    return (
                      <tr key={r.id} className={cn("border-b border-card-border/60 align-top", hit && "bg-accent/[0.07]")} data-testid={`row-rule-${r.id}`}>
                        <td className="whitespace-nowrap px-3 py-2"><Tag tone={hit ? "signal" : "default"}>{r.jurisdiction}</Tag></td>
                        <td className="min-w-[150px] px-3 py-2"><div className="font-semibold text-primary">{r.title}</div><div className="text-[11px] text-muted-foreground">{humanize(r.category)}</div>{r.needsCounselConfirm && <Tag tone="signal" className="mt-1.5">counsel to confirm</Tag>}</td>
                        <td className="max-w-[200px] px-3 py-2 text-muted-foreground">{r.triggerCondition}</td>
                        <td className="max-w-[260px] px-3 py-2">{r.requirement}</td>
                        <td className="px-3 py-2 text-[11.5px]">{r.citation}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-[11.5px] tabular-nums">{dateShort(r.effectiveDate)}<div className="text-muted-foreground">checked {dateShort(r.lastCheckedDate)}</div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
