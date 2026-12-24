import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical, Wand2, GitCommitHorizontal } from "lucide-react";
import {
  useGetHillclimbSummary,
  useAnalyzeFailureClusters,
  useGetSkill,
  getGetSkillQueryKey,
  useUpdateSkill,
  getListSkillsQueryKey,
  type ProposedSkillPatch,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Panel, Kpi, Tag, EmptyState, ErrorState, Rows, Field, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { humanize, pct } from "@/lib/format";

function PatchCard({ patch }: { patch: ProposedSkillPatch }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const slug = patch.targetSkillSlug;
  const skill = useGetSkill(slug, { query: { enabled: !!slug, queryKey: getGetSkillQueryKey(slug) } });
  const upd = useUpdateSkill();
  const [by, setBy] = useState("");
  const [applied, setApplied] = useState(false);

  const apply = () => {
    if (!skill.data) return;
    const content = `${skill.data.content.trimEnd()}\n\n## Hillclimb rule (${humanize(patch.failureMode)})\n${patch.proposedRule}\n`;
    upd.mutate({ slug, data: { content, updatedBy: by, changeNote: `Hillclimb patch: ${humanize(patch.failureMode)}` } }, {
      onSuccess: (s) => {
        qc.setQueryData(getGetSkillQueryKey(slug), s);
        qc.invalidateQueries({ queryKey: getListSkillsQueryKey() });
        setApplied(true);
        toast({ title: `${s.title} patched to v${s.version}`, description: "Re-run the back-test suite before relying on it." });
      },
      onError: (e) => toast({ title: "Patch failed", description: errMsg(e), variant: "destructive" }),
    });
  };

  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-primary bg-background/60 reveal" data-testid="card-proposed-patch">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-sidebar px-3 py-2 text-sidebar-foreground">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-sidebar-accent-foreground"><GitCommitHorizontal className="h-3.5 w-3.5 text-sidebar-primary" />Proposed skill patch</span>
        <Link href="/skills" className="font-mono text-[11px] text-sidebar-primary hover:underline" data-testid="link-patch-skill">{slug}{skill.data ? `, version ${skill.data.version}` : ""}</Link>
      </div>
      <div className="space-y-3 p-3 text-sm">
        <div><div className="label-caps">Failure mode</div><Tag tone="bad">{humanize(patch.failureMode)}</Tag></div>
        <div><div className="label-caps">Root cause</div><p className="text-xs">{patch.rootCause}</p></div>
        <div><div className="label-caps">Proposed rule</div><pre className="whitespace-pre-wrap border-l-2 border-accent bg-accent/5 px-2.5 py-2 font-mono text-[11.5px] leading-relaxed">{patch.proposedRule}</pre></div>
        <div className="hatch border border-accent/40 px-2.5 py-1.5 text-xs"><b className="text-accent">Back-test reminder:</b> {patch.backtestReminder}</div>
        <div className="flex flex-wrap items-end gap-2 border-t border-card-border pt-3">
          <div className="min-w-[180px] flex-1"><Field label="Applied by"><Input className="h-8" value={by} onChange={(e) => setBy(e.target.value)} placeholder="Your name" data-testid="input-patch-by" /></Field></div>
          <Button size="sm" disabled={!by.trim() || !skill.data || upd.isPending || applied} onClick={apply} data-testid="button-apply-patch">{applied ? "Applied" : upd.isPending ? "Applying..." : "Append rule to skill"}</Button>
        </div>
      </div>
    </div>
  );
}

export function HillclimbPanel() {
  const { toast } = useToast();
  const hc = useGetHillclimbSummary();
  const analyze = useAnalyzeFailureClusters();
  const [mode, setMode] = useState("");
  const d = hc.data;
  const maxC = Math.max(1, ...(d?.clusters.map((c) => c.count) ?? [1]));

  return (
    <Panel code="V-05.3" title="Failure clusters and hillclimbing">
      {hc.isLoading ? <Rows n={4} h="h-12" /> : hc.isError || !d ? <ErrorState onRetry={() => hc.refetch()} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="Reviewed traces" value={d.totalReviewed} testId="kpi-hc-reviewed" />
            <Kpi label="Passed and failed" value={<><span className="text-grade-a">{d.passCount}</span><span className="text-muted-foreground"> / </span><span className="text-destructive">{d.failCount}</span></>} hint={d.totalReviewed ? `${pct((d.passCount / d.totalReviewed) * 100)} pass` : undefined} testId="kpi-hc-passfail" />
            <Kpi label="Average latency" value={`${(d.avgLatencyMs / 1000).toFixed(2)}s`} testId="kpi-hc-latency" />
            <Kpi label="Average cost per turn" value={`$${d.avgCostPerTurnUsd.toFixed(4)}`} testId="kpi-hc-cost" />
          </div>
          <div className="mt-4">
            {d.clusters.length === 0 ? <EmptyState icon={<FlaskConical className="h-5 w-5" />} title="No failures clustered yet" body="Grade assistant traces in any pursuit chat. Failures group here by mode." /> : (
              <ul className="divide-y divide-card-border overflow-hidden rounded-xl border border-card-border">
                {[...d.clusters].sort((a, b) => b.count - a.count).map((c) => (
                  <li key={c.failureMode} className="px-3 py-2.5" data-testid={`cluster-${c.failureMode}`}>
                    <div className="grid grid-cols-[180px_1fr_32px] items-center gap-3 text-xs">
                      <span className="font-semibold text-primary">{humanize(c.failureMode)}</span>
                      <div className="h-[7px] rounded-[2px] bg-destructive/10"><div className="h-full rounded-[2px] bg-destructive/70" style={{ width: `${(c.count / maxC) * 100}%` }} /></div>
                      <span className="text-right font-semibold tabular-nums">{c.count}</span>
                    </div>
                    {c.sampleRationales.slice(0, 2).map((r, i) => <div key={i} className="mt-1 line-clamp-1 font-serif-i text-[13px] text-muted-foreground">"{r}"</div>)}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <NativeSelect className="h-9 w-[240px]" value={mode} onChange={(e) => setMode(e.target.value)} options={[{ value: "", label: "Top cluster (auto)" }, ...d.clusters.map((c) => ({ value: c.failureMode, label: humanize(c.failureMode) }))]} data-testid="select-analyze-mode" />
            <Button disabled={analyze.isPending} onClick={() => analyze.mutate({ data: { failureMode: mode || null } }, { onError: (e) => toast({ title: "Analysis failed", description: errMsg(e), variant: "destructive" }) })} className="bg-accent text-accent-foreground hover:bg-accent/90" data-testid="button-analyze-clusters">
              <Wand2 className="mr-1.5 h-4 w-4" />{analyze.isPending ? "Analyzing..." : "Analyze & propose skill patch"}
            </Button>
          </div>
          {analyze.data && <PatchCard key={analyze.data.targetSkillSlug + analyze.data.failureMode} patch={analyze.data} />}
        </>
      )}
    </Panel>
  );
}
