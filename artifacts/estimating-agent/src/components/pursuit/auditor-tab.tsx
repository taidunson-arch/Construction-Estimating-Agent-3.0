import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, ShieldAlert, Play, UserCheck } from "lucide-react";
import {
  useGetLatestAuditReport,
  getGetLatestAuditReportQueryKey,
  useRunPursuitAudit,
  useOverrideAuditFinding,
  getListPursuitGatesQueryKey,
  getGetDashboardSummaryQueryKey,
  type AuditFinding,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Panel, Tag, EmptyState, Rows, Field, Kpi, errMsg } from "@/components/kit";
import { usd, dateTime } from "@/lib/format";

export function AuditorTab({ pursuitId, defaultApprover }: { pursuitId: number; defaultApprover: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const report = useGetLatestAuditReport(pursuitId, { query: { enabled: !!pursuitId, queryKey: getGetLatestAuditReportQueryKey(pursuitId), retry: false } });
  const run = useRunPursuitAudit();
  const ov = useOverrideAuditFinding();
  const [target, setTarget] = useState<AuditFinding | null>(null);
  const [name, setName] = useState(defaultApprover);
  const [reason, setReason] = useState("");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: getGetLatestAuditReportQueryKey(pursuitId) });
    qc.invalidateQueries({ queryKey: getListPursuitGatesQueryKey(pursuitId) });
    qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
  };
  const runAudit = () => run.mutate({ id: pursuitId }, { onSuccess: () => { refresh(); toast({ title: "A10 recalculation complete" }); }, onError: (e) => toast({ title: "Audit failed", description: errMsg(e), variant: "destructive" }) });

  const r = report.data;
  const runBtn = <Button size="sm" onClick={runAudit} disabled={run.isPending} data-testid="button-run-audit"><Play className="mr-1 h-3.5 w-3.5" />{run.isPending ? "Recalculating..." : "Run A10 audit"}</Button>;

  if (report.isLoading) return <Rows n={5} h="h-14" />;
  if (!r) return <EmptyState icon={<ShieldCheck className="h-5 w-5" />} title="No independent audit on file" body="A10 recalculates every total along a separate code path, then compares to the primary engine. Release stays blocked until it passes." action={runBtn} />;

  const variancePct = r.primaryTotal ? (r.recalculationVariance / r.primaryTotal) * 100 : 0;
  const sorted = [...r.findings].sort((a, b) => ({ fail: 0, overridden: 1, pass: 2 }[a.status] - { fail: 0, overridden: 1, pass: 2 }[b.status]));

  return (
    <div className="space-y-5">
      <div className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 ${r.releaseBlocked ? "hatch border-destructive/50" : "border-grade-a/40 bg-grade-a/5"}`} data-testid="status-release">
        <div className="flex items-center gap-3">
          {r.releaseBlocked ? <ShieldAlert className="h-5 w-5 text-destructive" /> : <ShieldCheck className="h-5 w-5 text-grade-a" />}
          <div>
            <div className={`text-sm font-bold uppercase tracking-wide ${r.releaseBlocked ? "text-destructive" : "text-grade-a"}`}>{r.releaseBlocked ? "Release blocked" : "Audit clear"}</div>
            <div className="font-mono text-[11px] text-muted-foreground">Last run {dateTime(r.runAt)}</div>
          </div>
        </div>
        {runBtn}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi label="Primary engine" value={usd(r.primaryTotal)} testId="text-primary-total" />
        <Kpi label="A10 independent path" value={usd(r.independentAuditorTotal)} testId="text-auditor-total" />
        <Kpi label="Variance" value={usd(r.recalculationVariance, 2)} hint={`${variancePct.toFixed(4)}% of primary`} tone={Math.abs(r.recalculationVariance) > 1 ? "bad" : "good"} testId="text-variance" />
      </div>
      <Panel code="V.1" title="Gap report findings" bodyClass="p-0">
        {sorted.length === 0 ? <div className="p-4"><EmptyState title="No findings recorded" /></div> : (
          <ul className="divide-y divide-card-border">
            {sorted.map((f) => (
              <li key={f.id} className="grid grid-cols-1 gap-2 px-4 py-3 md:grid-cols-[110px_1fr_auto] md:items-start" data-testid={`finding-${f.id}`}>
                <div className="flex gap-1.5 md:flex-col md:items-start">
                  <Tag tone={f.status === "pass" ? "good" : f.status === "fail" ? "bad" : "warn"}>{f.status}</Tag>
                  <Tag tone={f.severity === "critical" ? "bad" : f.severity === "warning" ? "signal" : "default"}>{f.severity}</Tag>
                </div>
                <div>
                  <div className="text-sm font-semibold text-primary">{f.checkName}</div>
                  <div className="text-xs text-muted-foreground">{f.message}</div>
                  <div className="mt-1 font-mono text-[10px] text-muted-foreground">Owner: {f.owner}</div>
                  {f.status === "overridden" && (
                    <div className="mt-2 border-l-2 border-grade-b pl-2 text-xs">
                      <span className="font-semibold">{f.overriddenBy}</span> <span className="font-mono text-[10px] text-muted-foreground">{dateTime(f.overriddenAt)}</span>
                      <div className="font-serif-i text-sm">"{f.overrideReason}"</div>
                    </div>
                  )}
                </div>
                {f.status === "fail" && <Button size="sm" variant="outline" onClick={() => { setTarget(f); setReason(""); }} data-testid={`button-override-${f.id}`}><UserCheck className="mr-1 h-3.5 w-3.5" />Override</Button>}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="max-w-md rounded-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-primary">Named human override</DialogTitle>
            <DialogDescription>{target?.checkName}. Overrides are permanent, attributed, and written to the hash-chained log.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Approver name"><Input value={name} onChange={(e) => setName(e.target.value)} data-testid="input-override-name" /></Field>
            <Field label="Written reason" hint="Minimum 5 characters. Be specific enough for a future auditor."><Textarea rows={4} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="input-override-reason" /></Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)} data-testid="button-cancel-override">Cancel</Button>
            <Button disabled={!name.trim() || reason.trim().length < 5 || ov.isPending} onClick={() => target && ov.mutate({ id: pursuitId, data: { findingId: target.id, approverName: name, reason } }, { onSuccess: () => { refresh(); setTarget(null); toast({ title: "Override logged" }); }, onError: (e) => toast({ title: "Override failed", description: errMsg(e), variant: "destructive" }) })} data-testid="button-confirm-override">Log override</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
