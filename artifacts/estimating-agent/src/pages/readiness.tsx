import { useMe } from "@/lib/me";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Lock, Unlock, Save, Plus, ShieldAlert, Rocket, OctagonX } from "lucide-react";
import {
  useGetProductionReadiness, useListBacktests,
  getGetProductionReadinessQueryKey,
  useUpdateAcceptanceCriteria,
  useCreateShadowRun,
  useListPursuits,
  type AcceptanceCriteriaUpdate,
  type ShadowRunInput,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Kpi, Tag, EmptyState, ErrorState, Rows, Field, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { usd, pct, dateTime, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";

const PHASES = ["prototype", "shadow_mode", "phased_pilot", "live_sustain"] as const;
type Crit = { techOwner: string; smeOwner: string; accuracyTargetClass45Pct: string; maxCriticalErrorsAllowed: string; maxCostPerCaseUsd: string; rollbackTrigger: string; rolloutPhase: (typeof PHASES)[number] };

function ShadowDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const pursuits = useListPursuits();
  const create = useCreateShadowRun();
  const blank = { pursuitId: "", pursuitCode: "", pursuitName: "", humanEstimate: "", agentEstimate: "", smeRubricGrade: "pass" as ShadowRunInput["smeRubricGrade"], smeNotes: "" };
  const [f, setF] = useState(blank);
  const set = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setF((p) => ({ ...p, [k]: v }));
  const pick = (id: string) => {
    const p = pursuits.data?.find((x) => String(x.id) === id);
    setF((o) => ({ ...o, pursuitId: id, pursuitCode: p?.code ?? o.pursuitCode, pursuitName: p?.name ?? o.pursuitName, agentEstimate: p ? String(Math.round(p.estimatedTotal)) : o.agentEstimate }));
  };
  const h = Number(f.humanEstimate), a = Number(f.agentEstimate);
  const variance = h ? ((a - h) / h) * 100 : 0;
  const valid = f.pursuitCode.trim() && f.pursuitName.trim() && h > 0 && a > 0 && f.smeNotes.trim();

  const submit = () => create.mutate({ data: { pursuitId: f.pursuitId ? Number(f.pursuitId) : null, pursuitCode: f.pursuitCode, pursuitName: f.pursuitName, humanEstimate: h, agentEstimate: a, smeRubricGrade: f.smeRubricGrade, smeNotes: f.smeNotes } }, {
    onSuccess: () => { qc.invalidateQueries({ queryKey: getGetProductionReadinessQueryKey() }); onOpenChange(false); setF(blank); toast({ title: "Shadow run logged" }); },
    onError: (e) => toast({ title: "Could not log run", description: errMsg(e), variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-primary">Log shadow run</DialogTitle>
          <DialogDescription>Agent and human estimate the same pursuit independently. The SME grades the agent against the rubric.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Field label="Linked pursuit (optional)"><NativeSelect value={f.pursuitId} onChange={(e) => pick(e.target.value)} options={[{ value: "", label: "Not linked" }, ...(pursuits.data ?? []).map((p) => ({ value: String(p.id), label: `${p.code} ${p.name}` }))]} data-testid="select-shadow-pursuit" /></Field></div>
          <Field label="Code"><Input value={f.pursuitCode} onChange={(e) => set("pursuitCode", e.target.value)} data-testid="input-shadow-code" /></Field>
          <Field label="Name"><Input value={f.pursuitName} onChange={(e) => set("pursuitName", e.target.value)} data-testid="input-shadow-name" /></Field>
          <Field label="Human estimate ($)"><Input type="number" className="font-mono" value={f.humanEstimate} onChange={(e) => set("humanEstimate", e.target.value)} data-testid="input-shadow-human" /></Field>
          <Field label="Agent estimate ($)"><Input type="number" className="font-mono" value={f.agentEstimate} onChange={(e) => set("agentEstimate", e.target.value)} data-testid="input-shadow-agent" /></Field>
          <Field label="SME rubric grade"><NativeSelect value={f.smeRubricGrade} onChange={(e) => set("smeRubricGrade", e.target.value as ShadowRunInput["smeRubricGrade"])} options={["pass", "needs_revision", "fail"].map((g) => ({ value: g, label: humanize(g) }))} data-testid="select-shadow-grade" /></Field>
          <div className="flex flex-col justify-end"><span className="label-caps">Variance (preview)</span><span className={cn("font-mono text-lg font-semibold", Math.abs(variance) > 15 ? "text-destructive" : "text-primary")}>{h ? `${variance > 0 ? "+" : ""}${variance.toFixed(2)}%` : "—"}</span></div>
          <div className="col-span-2"><Field label="SME notes"><Textarea rows={3} value={f.smeNotes} onChange={(e) => set("smeNotes", e.target.value)} data-testid="input-shadow-notes" /></Field></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} data-testid="button-cancel-shadow">Cancel</Button>
          <Button disabled={!valid || create.isPending} onClick={submit} data-testid="button-submit-shadow">Log run</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ReadinessPage() {
  const replay = useListBacktests({query:{staleTime:0}});
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useGetProductionReadiness();
  const upd = useUpdateAcceptanceCriteria();
  const [c, setC] = useState<Crit | null>(null);
  const me = useMe();
  const [locker] = useState(me.name);
  const [shadowOpen, setShadowOpen] = useState(false);
  const r = q.data;

  useEffect(() => {
    if (r) setC({ techOwner: r.techOwner, smeOwner: r.smeOwner, accuracyTargetClass45Pct: String(r.accuracyTargetClass45Pct), maxCriticalErrorsAllowed: String(r.maxCriticalErrorsAllowed), maxCostPerCaseUsd: String(r.maxCostPerCaseUsd), rollbackTrigger: r.rollbackTrigger, rolloutPhase: r.rolloutPhase });
  }, [r]);

  const mutate = (data: AcceptanceCriteriaUpdate, msg: string) => upd.mutate({ data }, {
    onSuccess: (n) => { qc.setQueryData(getGetProductionReadinessQueryKey(), n); toast({ title: msg }); },
    onError: (e) => toast({ title: "Update rejected", description: errMsg(e), variant: "destructive" }),
  });

  if (q.isLoading || (!c && !q.isError)) return <div className="space-y-4"><Rows n={1} h="h-20" /><Rows n={5} h="h-24" /></div>;
  if (q.isError || !r || !c) return <ErrorState onRetry={() => q.refetch()} />;

  const locked = r.criteriaLocked;
  const set = <K extends keyof Crit>(k: K, v: Crit[K]) => setC((p) => (p ? { ...p, [k]: v } : p));
  const body = (): AcceptanceCriteriaUpdate => ({ techOwner: c.techOwner, smeOwner: c.smeOwner, accuracyTargetClass45Pct: Number(c.accuracyTargetClass45Pct), maxCriticalErrorsAllowed: Number(c.maxCriticalErrorsAllowed), maxCostPerCaseUsd: Number(c.maxCostPerCaseUsd), rollbackTrigger: c.rollbackTrigger, rolloutPhase: c.rolloutPhase });
  const phaseIdx = PHASES.indexOf(r.rolloutPhase);
  const costs = r.shadowRuns.flatMap((x) => (x.estimatedCostUsd == null ? [] : [x.estimatedCostUsd]));
  const avgCost = costs.length ? costs.reduce((s, x) => s + x, 0) / costs.length : null;
  const levelTone = { read: "default", draft_write: "signal", human_only: "bad" } as const;

  return (
    <div className="space-y-6">
      <PageHeader sheet="P-07" title={<>Readiness <span className="font-serif-i font-normal text-steel">/ shadow mode</span></>} subtitle="Acceptance criteria are written and locked before the agent earns any trust. Shadow runs prove it against named humans on live pursuits." />

      <div className={cn("flex flex-wrap items-center justify-between gap-4 border-2 px-5 py-4 reveal", r.goLiveReady ? "border-grade-a bg-grade-a/5" : "hatch border-accent")} data-testid="status-go-live">
        <div className="flex items-center gap-3">
          {r.goLiveReady ? <Rocket className="h-6 w-6 text-grade-a" /> : <ShieldAlert className="h-6 w-6 text-accent" />}
          <div>
            <div className={cn("font-display text-xl font-extrabold uppercase tracking-tight", r.goLiveReady ? "text-grade-a" : "text-accent")}>{r.goLiveReady ? "Go-live ready" : "Not ready for go-live"}</div>
            <div className="text-xs text-muted-foreground">Golden replay: {replay.data?.replayRate==null?"incomplete — verified project inputs required":pct(replay.data.replayRate)} · See Audit & Back-Test</div>
            <div className="text-xs text-muted-foreground">Shadow pass {pct(r.shadowPassRatePct)} vs target {pct(r.accuracyTargetClass45Pct)} · {r.shadowRuns.length} runs · criteria {locked ? "locked" : "unlocked"}</div>
          </div>
        </div>
        <div className="flex items-center">
          {PHASES.map((p, i) => (
            <div key={p} className="flex items-center">
              <span className={cn("px-2 py-1 font-mono text-[10px] uppercase", i === phaseIdx ? "bg-primary text-primary-foreground" : i < phaseIdx ? "text-primary" : "text-muted-foreground")}>{humanize(p)}</span>
              {i < PHASES.length - 1 && <span className={cn("h-px w-4", i < phaseIdx ? "bg-primary" : "bg-primary/20")} />}
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_420px]">
        <Panel
          code="P-07.1"
          title="Acceptance criteria"
          actions={<Tag tone={locked ? "ink" : "signal"}>{locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}{locked ? "locked" : "unlocked"}</Tag>}
        >
          {locked && <div className="mb-3 border-l-2 border-primary pl-3 text-xs text-muted-foreground">Locked by <b className="text-primary">{r.lockedBy}</b> on {dateTime(r.lockedAt)}. Unlock to edit; the change is logged.</div>}
          <fieldset disabled={locked} className="grid gap-3 disabled:opacity-70 md:grid-cols-3">
            <Field label="Rollout phase"><NativeSelect value={c.rolloutPhase} onChange={(e) => set("rolloutPhase", e.target.value as Crit["rolloutPhase"])} options={PHASES.map((p) => ({ value: p, label: humanize(p) }))} data-testid="select-rollout-phase" /></Field>
            <Field label="Tech owner"><Input value={c.techOwner} onChange={(e) => set("techOwner", e.target.value)} data-testid="input-tech-owner" /></Field>
            <Field label="SME owner"><Input value={c.smeOwner} onChange={(e) => set("smeOwner", e.target.value)} data-testid="input-sme-owner" /></Field>
            <Field label="Class 4/5 accuracy target %"><Input type="number" step="0.1" className="font-mono" value={c.accuracyTargetClass45Pct} onChange={(e) => set("accuracyTargetClass45Pct", e.target.value)} data-testid="input-accuracy-target" /></Field>
            <Field label="Max critical errors"><Input type="number" className="font-mono" value={c.maxCriticalErrorsAllowed} onChange={(e) => set("maxCriticalErrorsAllowed", e.target.value)} data-testid="input-max-critical" /></Field>
            <Field label="Max cost per case ($)"><Input type="number" step="0.01" className="font-mono" value={c.maxCostPerCaseUsd} onChange={(e) => set("maxCostPerCaseUsd", e.target.value)} data-testid="input-max-cost" /></Field>
            <div className="md:col-span-3"><Field label="Rollback trigger"><Textarea rows={2} value={c.rollbackTrigger} onChange={(e) => set("rollbackTrigger", e.target.value)} data-testid="input-rollback" /></Field></div>
          </fieldset>
          <div className="mt-4 flex flex-wrap items-end justify-end gap-2 border-t border-card-border pt-3">
            {locked ? (
              <Button variant="outline" disabled={upd.isPending} onClick={() => mutate({ criteriaLocked: false, lockedBy: null }, "Criteria unlocked")} data-testid="button-unlock-criteria"><Unlock className="mr-1.5 h-4 w-4" />Unlock</Button>
            ) : (
              <>
                <Button variant="outline" disabled={upd.isPending} onClick={() => mutate(body(), "Criteria saved")} data-testid="button-save-criteria"><Save className="mr-1.5 h-4 w-4" />Save draft</Button>
                <Input className="h-9 w-[180px]" readOnly value={locker} aria-label="Locked by" data-testid="input-locked-by" />
                <Button disabled={!locker.trim() || upd.isPending} onClick={() => mutate({ ...body(), criteriaLocked: true, lockedBy: locker }, "Criteria locked")} data-testid="button-lock-criteria"><Lock className="mr-1.5 h-4 w-4" />Save & lock</Button>
              </>
            )}
          </div>
        </Panel>

        <Panel code="P-07.2" title="Zero-tolerance critical errors">
          {r.criticalErrorsList.length === 0 ? <EmptyState title="No critical errors defined" /> : (
            <ol className="space-y-1.5">
              {r.criticalErrorsList.map((e, i) => (
                <li key={i} className="flex items-start gap-2 border border-destructive/25 bg-destructive/[0.04] px-2.5 py-1.5 text-xs" data-testid={`critical-${i}`}>
                  <OctagonX className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" /><span className="font-mono text-[10px] text-destructive">CE-{String(i + 1).padStart(2, "0")}</span><span>{e}</span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-2 font-mono text-[10px] text-muted-foreground">Allowed in shadow: {r.maxCriticalErrorsAllowed}</div>
        </Panel>
      </div>

      <Panel code="P-07.3" title="Entitlements matrix" bodyClass="p-0">
        <div className="grid grid-cols-1 divide-y divide-card-border md:grid-cols-3 md:divide-x md:divide-y-0">
          {(["read", "draft_write", "human_only"] as const).map((lvl) => {
            const items = r.entitlements.filter((e) => e.accessLevel === lvl);
            return (
              <div key={lvl} className="p-4" data-testid={`entitlements-${lvl}`}>
                <div className="mb-2 flex items-center justify-between"><Tag tone={levelTone[lvl]}>{lvl === "draft_write" ? "Draft-Write" : lvl === "human_only" ? "Human-Only" : "Read"}</Tag><span className="font-mono text-[10px] text-muted-foreground">{items.length}</span></div>
                {items.length === 0 ? <div className="text-xs text-muted-foreground">None</div> : (
                  <ul className="space-y-2">{items.map((e) => <li key={e.system} className="text-xs"><div className="font-semibold text-primary">{e.system}</div><div className="text-muted-foreground">{e.scope}</div></li>)}</ul>
                )}
              </div>
            );
          })}
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Shadow runs" value={r.shadowRuns.length} testId="kpi-shadow-count" />
        <Kpi label="Shadow pass rate" value={pct(r.shadowPassRatePct)} tone={r.shadowPassRatePct >= r.accuracyTargetClass45Pct ? "good" : "bad"} hint={`Target ${pct(r.accuracyTargetClass45Pct)}`} testId="kpi-shadow-pass" />
        <Kpi label="Avg cost / case" value={avgCost == null ? "Not measured" : `$${avgCost.toFixed(3)}`} tone={avgCost == null ? "warn" : avgCost <= r.maxCostPerCaseUsd ? "good" : "bad"} hint={`Ceiling $${r.maxCostPerCaseUsd.toFixed(2)}`} testId="kpi-shadow-cost" />
        <Kpi label="Rollback trigger" value={<span className="line-clamp-2 font-sans text-xs font-normal text-foreground">{r.rollbackTrigger || "—"}</span>} testId="kpi-rollback" />
      </div>

      <Panel code="P-07.4" title="Shadow mode tracker · agent vs human" bodyClass="p-0" actions={<Button size="sm" onClick={() => setShadowOpen(true)} data-testid="button-log-shadow"><Plus className="mr-1 h-3.5 w-3.5" />Log shadow run</Button>}>
        {r.shadowRuns.length === 0 ? <div className="p-4"><EmptyState title="No shadow runs yet" body="Run the agent alongside a human estimator on a live pursuit and log the comparison." action={<Button size="sm" onClick={() => setShadowOpen(true)} data-testid="button-empty-shadow">Log first run</Button>} /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-card-border bg-secondary/40 text-left">{["Pursuit", "Human", "Agent", "Variance", "SME grade", "Latency", "Cost", "Notes", "Logged"].map((h) => <th key={h} className="label-caps px-3 py-2 font-normal">{h}</th>)}</tr></thead>
              <tbody>
                {r.shadowRuns.map((s) => (
                  <tr key={s.id} className="border-b border-card-border/60 align-top hover:bg-primary/[0.03]" data-testid={`row-shadow-${s.id}`}>
                    <td className="px-3 py-2"><span className="font-mono text-accent">{s.pursuitCode}</span><div className="font-medium">{s.pursuitName}</div></td>
                    <td className="px-3 py-2 text-right font-mono">{usd(s.humanEstimate)}</td>
                    <td className="px-3 py-2 text-right font-mono">{usd(s.agentEstimate)}</td>
                    <td className={cn("px-3 py-2 text-right font-mono font-semibold", Math.abs(s.variancePct) > 15 ? "text-destructive" : "text-primary")}>{s.variancePct > 0 ? "+" : ""}{pct(s.variancePct, 2)}</td>
                    <td className="px-3 py-2"><Tag tone={s.smeRubricGrade === "pass" ? "good" : s.smeRubricGrade === "fail" ? "bad" : "warn"}>{humanize(s.smeRubricGrade)}</Tag></td>
                    <td className="px-3 py-2 text-right font-mono">{s.latencyMs == null ? "Not measured" : `${(s.latencyMs / 1000).toFixed(1)}s`}</td>
                    <td className="px-3 py-2 text-right font-mono">{s.estimatedCostUsd == null ? "Not measured" : `$${s.estimatedCostUsd.toFixed(3)}`}</td>
                    <td className="max-w-[260px] px-3 py-2 text-muted-foreground">{s.smeNotes}</td>
                    <td className="px-3 py-2 font-mono text-[10px] whitespace-nowrap text-muted-foreground">{dateTime(s.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <ShadowDialog open={shadowOpen} onOpenChange={setShadowOpen} />
    </div>
  );
}
