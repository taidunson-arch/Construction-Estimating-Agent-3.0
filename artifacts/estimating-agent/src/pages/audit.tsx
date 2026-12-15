import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link2, Link2Off, Play, ScrollText } from "lucide-react";
import {
  useListAuditLog,
  getListAuditLogQueryKey,
  useListBacktests,
  getListBacktestsQueryKey,
  useRunBacktestSuite,
  useListPursuits,
  getGetDashboardSummaryQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Tag, Kpi, EmptyState, ErrorState, Rows, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { HillclimbPanel } from "@/components/hillclimb-panel";
import { dateTime, humanize, pct, usdCompact, classLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function AuditPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [pid, setPid] = useState("");
  const params = { limit: 200, ...(pid ? { pursuitId: Number(pid) } : {}) };
  const log = useListAuditLog(params, { query: { queryKey: getListAuditLogQueryKey(params) } });
  const pursuits = useListPursuits();
  const bt = useListBacktests();
  const run = useRunBacktestSuite();

  const b = bt.data;

  return (
    <div className="space-y-6">
      <PageHeader sheet="V-05" title={<>Audit &amp; Back-Test <span className="font-serif-i font-normal text-steel">/ verification</span></>} subtitle="Every action is appended to a SHA-linked chain. Profile A is held to an 80% back-test pass rate against completed projects." />
      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
        <Panel
          code="V-05.1"
          title="Hash-chained audit log"
          bodyClass="p-0"
          actions={
            <>
              {log.data && (
                <span className={cn("flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px] uppercase", log.data.chainValid ? "border-grade-a/50 text-grade-a" : "border-destructive/50 text-destructive")} data-testid="status-chain">
                  {log.data.chainValid ? <Link2 className="h-3 w-3" /> : <Link2Off className="h-3 w-3" />}{log.data.chainValid ? "chain intact" : "chain broken"}
                </span>
              )}
              <NativeSelect className="h-7 w-[170px] text-xs" value={pid} onChange={(e) => setPid(e.target.value)} options={[{ value: "", label: "All pursuits" }, ...(pursuits.data ?? []).map((p) => ({ value: String(p.id), label: `${p.code} ${p.name}` }))]} data-testid="select-log-pursuit" />
            </>
          }
        >
          {log.isLoading ? <div className="p-4"><Rows n={10} h="h-10" /></div> : log.isError ? <div className="p-4"><ErrorState onRetry={() => log.refetch()} /></div> : (log.data?.entries.length ?? 0) === 0 ? <div className="p-4"><EmptyState icon={<ScrollText className="h-5 w-5" />} title="No entries for this filter" /></div> : (
            <>
              <div className="border-b border-card-border px-4 py-1.5 font-mono text-[10px] text-muted-foreground">{log.data!.totalEntries.toLocaleString()} total entries</div>
              <ol className="max-h-[680px] overflow-y-auto">
                {log.data!.entries.map((e) => (
                  <li key={e.id} className="grid grid-cols-[52px_1fr] gap-3 border-b border-card-border/60 px-4 py-2.5 text-xs hover:bg-primary/[0.03]" data-testid={`log-${e.id}`}>
                    <span className="font-mono text-[10px] text-accent">#{e.id}</span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-primary">{humanize(e.action)} <span className="font-normal text-muted-foreground">· {e.entityType}</span></span>
                        <span className="font-mono text-[10px] text-muted-foreground">{dateTime(e.createdAt)}</span>
                      </div>
                      <div className="text-muted-foreground">{e.actor} — {e.detail}</div>
                      <div className="mt-1 truncate font-mono text-[9.5px] text-steel/80" title={`${e.prevHash} -> ${e.entryHash}`}>{e.prevHash.slice(0, 12)} &rarr; {e.entryHash.slice(0, 16)}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
        </Panel>

        <div className="space-y-6">
          {bt.isError ? <ErrorState onRetry={() => bt.refetch()} /> : bt.isLoading || !b ? <Rows n={3} h="h-24" /> : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="label-caps">Golden dataset</span>
                <Tag tone="ink" className="gap-1.5">locked {b.datasetVersion}</Tag>
                <span className="text-[11px] text-muted-foreground">Hillclimb set tunes skills; held-out set is never shown to the hillclimber.</span>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Kpi label="Overall pass" value={pct(b.passRatePct)} tone={b.meetsPassCriterion ? "good" : "bad"} hint={`${b.passedCount} / ${b.totalProjects} · threshold 80%`} testId="kpi-bt-rate" />
                <Kpi label="Hillclimb set" value={pct(b.hillclimbPassRatePct)} tone={b.hillclimbPassRatePct >= 80 ? "good" : "bad"} testId="kpi-bt-hillclimb" />
                <Kpi label="Held-out set" value={pct(b.heldOutPassRatePct)} tone={b.heldOutPassRatePct >= 80 ? "good" : "bad"} hint={b.hillclimbPassRatePct - b.heldOutPassRatePct > 10 ? "Overfit gap > 10 pts" : "Generalizing"} testId="kpi-bt-heldout" />
                <Kpi label="Criterion" value={b.meetsPassCriterion ? "Met" : "Not met"} tone={b.meetsPassCriterion ? "good" : "bad"} hint={`Last run ${dateTime(b.lastRunAt)}`} testId="kpi-bt-criterion" />
              </div>
              <div className="relative h-3 bg-primary/10">
                <div className="absolute inset-y-0 left-0 bg-primary transition-[width] duration-700" style={{ width: `${Math.min(100, b.passRatePct)}%` }} />
                <div className="absolute -top-1 bottom-[-4px] w-[2px] bg-accent" style={{ left: "80%" }} />
                <span className="absolute -bottom-5 font-mono text-[10px] text-accent" style={{ left: "calc(80% - 10px)" }}>80%</span>
              </div>
            </>
          )}
          <Panel
            code="V-05.2"
            title="Profile A back-test suite"
            bodyClass="p-0"
            className="mt-4"
            actions={<Button size="sm" disabled={run.isPending} onClick={() => run.mutate(undefined, { onSuccess: () => { qc.invalidateQueries({ queryKey: getListBacktestsQueryKey() }); qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }); qc.invalidateQueries({ queryKey: getListAuditLogQueryKey() }); toast({ title: "Back-test suite re-run" }); }, onError: (e) => toast({ title: "Run failed", description: errMsg(e), variant: "destructive" }) })} data-testid="button-run-backtests"><Play className="mr-1 h-3.5 w-3.5" />{run.isPending ? "Running..." : "Re-run"}</Button>}
          >
            {!b ? <div className="p-4"><Rows n={6} /></div> : b.records.length === 0 ? <div className="p-4"><EmptyState title="No reference projects loaded" /></div> : (
              <div className="divide-y divide-card-border">
                {b.records.map((r) => {
                  const lo = r.indicativeLowPct, hi = r.indicativeHighPct;
                  const min = Math.min(lo, r.variancePct, -50), max = Math.max(hi, r.variancePct, 50);
                  const x = (v: number) => ((v - min) / (max - min)) * 100;
                  return (
                    <div key={r.id} className="px-4 py-3" data-testid={`backtest-${r.id}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-semibold text-primary">{r.projectName}</span>
                          <span className="ml-2 font-mono text-[10px] text-muted-foreground">{humanize(r.projectType)} · {r.locationState} · {classLabel(r.estimateClass)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Tag tone={r.datasetSplit === "held_out" ? "ink" : "default"}>{r.datasetSplit === "held_out" ? "Held-Out" : "Hillclimb"}</Tag>
                          {r.criticalErrorTriggered && <Tag tone="bad">critical error</Tag>}
                          {r.missedCriticalScope > 0 && <Tag tone="bad">{r.missedCriticalScope} missed scope</Tag>}
                          <Tag tone={r.passed ? "good" : "bad"}>{r.passed ? "pass" : "fail"}</Tag>
                        </div>
                      </div>
                      <div className="mt-2 grid grid-cols-[1fr_150px] items-center gap-3">
                        <div className="relative h-4">
                          <div className="absolute top-1.5 h-1 w-full bg-primary/10" />
                          <div className="absolute top-1 h-2 bg-cyan/40" style={{ left: `${x(lo)}%`, width: `${x(hi) - x(lo)}%` }} />
                          <div className="absolute top-0 h-4 w-px bg-primary/40" style={{ left: `${x(0)}%` }} />
                          <div className={cn("absolute top-0.5 h-3 w-3 -translate-x-1/2 rotate-45", r.passed ? "bg-grade-a" : "bg-destructive")} style={{ left: `${x(r.variancePct)}%` }} />
                        </div>
                        <div className="text-right font-mono text-[11px]">
                          <span className={r.passed ? "text-grade-a" : "text-destructive"}>{r.variancePct > 0 ? "+" : ""}{pct(r.variancePct)}</span>
                          <span className="text-muted-foreground"> [{pct(lo, 0)}, +{pct(hi, 0)}]</span>
                        </div>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-muted-foreground">ref {usdCompact(r.referenceValue)} · agent {usdCompact(r.agentEstimate)}{r.notes ? ` · ${r.notes}` : ""}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>
      </div>
      <HillclimbPanel />
    </div>
  );
}
