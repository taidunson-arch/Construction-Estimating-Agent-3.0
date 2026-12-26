import { useMe } from "@/lib/me";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Wrench, CircleCheck, CircleX, Loader2, ClipboardCheck } from "lucide-react";
import {
  useReviewAgentMessage,
  getListPursuitMessagesQueryKey,
  getGetHillclimbSummaryQueryKey,
  type AgentMessage,
  type AgentToolCall,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { Tag, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { humanize, num } from "@/lib/format";
import { cn } from "@/lib/utils";

export const FAILURE_MODES = ["missed_scope_item", "wrong_tool_choice", "unverified_regulatory_claim", "skipped_memory_lookup", "grade_c_not_flagged", "other"];

export type LiveTool = { id: string; name: string; inputSummary: string; outputSummary?: string; durationMs?: number; status?: string };

export function ToolRow({ t }: { t: LiveTool | AgentToolCall }) {
  const running = t.status === undefined;
  const err = t.status === "error";
  return (
    <li className="grid grid-cols-[14px_1fr_auto] items-start gap-2 py-1" data-testid={`tool-${t.id}`}>
      {running ? <Loader2 className="mt-0.5 h-3 w-3 animate-spin text-accent" /> : err ? <CircleX className="mt-0.5 h-3 w-3 text-destructive" /> : <CircleCheck className="mt-0.5 h-3 w-3 text-grade-a" />}
      <div className="min-w-0">
        <div className="font-mono text-[10.5px] font-semibold text-primary">{t.name}</div>
        <div className="truncate font-mono text-[10px] text-muted-foreground" title={t.inputSummary}>in: {t.inputSummary}</div>
        {t.outputSummary && <div className="line-clamp-2 font-mono text-[10px] text-foreground/70" title={t.outputSummary}>out: {t.outputSummary}</div>}
      </div>
      <span className="font-mono text-[10px] text-muted-foreground">{running ? "running" : `${num(t.durationMs)}ms`}</span>
    </li>
  );
}

export function LiveTrace({ tools }: { tools: LiveTool[] }) {
  if (!tools.length) return null;
  return (
    <div className="w-full max-w-[92%] rounded-lg border border-accent/50 bg-accent/[0.04] px-2.5 py-1.5" data-testid="live-trace">
      <div className="label-caps flex items-center gap-1.5"><Wrench className="h-3 w-3" />Deterministic tools, running</div>
      <ul className="divide-y divide-card-border/60">{tools.map((t) => <ToolRow key={t.id} t={t} />)}</ul>
    </div>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return <span className="rounded-md border border-card-border bg-background/60 px-1.5 py-0.5 text-[11px] tabular-nums"><span className="text-muted-foreground">{label}</span> {value}</span>;
}

export function TraceBar({ m }: { m: AgentMessage }) {
  const [open, setOpen] = useState(false);
  const tools = m.toolCalls ?? [];
  const chips: [string, string][] = [];
  if (m.latencyMs != null) chips.push(["latency", `${(m.latencyMs / 1000).toFixed(2)}s`]);
  if (m.inputTokens != null || m.outputTokens != null) chips.push(["tokens in/out", `${num(m.inputTokens ?? 0)}/${num(m.outputTokens ?? 0)}`]);
  if (m.estimatedCostUsd != null) chips.push(["cost", `$${m.estimatedCostUsd.toFixed(4)}`]);
  if (!tools.length && !chips.length) return null;
  return (
    <div className="w-full max-w-[92%]">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full flex-wrap items-center gap-1.5 text-left" data-testid={`button-trace-${m.id}`}>
        <ChevronRight className={cn("h-3 w-3 text-muted-foreground transition-transform", open && "rotate-90")} />
        <span className="label-caps">Agent trace</span>
        <span className="text-[11.5px] text-primary">{tools.length} tool{tools.length === 1 ? "" : "s"}</span>
        {tools.some((t) => t.status === "error") && <Tag tone="bad">error</Tag>}
        {chips.map(([l, v]) => <Chip key={l} label={l} value={v} />)}
      </button>
      {open && tools.length > 0 && <ul className="mt-1 divide-y divide-card-border/60 border-l-2 border-primary/25 pl-2.5 reveal">{tools.map((t) => <ToolRow key={t.id} t={t} />)}</ul>}
    </div>
  );
}

export function SmeReview({ m, pursuitId }: { m: AgentMessage; pursuitId: number }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const review = useReviewAgentMessage();
  const [open, setOpen] = useState(false);
  const [grade, setGrade] = useState<"pass" | "fail">("pass");
  const [mode, setMode] = useState(FAILURE_MODES[0]);
  const me = useMe();
  const [name, setName] = useState(me.name);
  const [why, setWhy] = useState("");
  const [promote, setPromote] = useState(false);

  if (m.smeGrade && !open) {
    return (
      <div className="flex w-full max-w-[92%] flex-wrap items-center gap-1.5 text-[11px]" data-testid={`sme-${m.id}`}>
        <span className="label-caps">SME</span>
        <Tag tone={m.smeGrade === "pass" ? "good" : "bad"}>{m.smeGrade}</Tag>
        {m.smeFailureMode && <Tag tone="signal">{humanize(m.smeFailureMode)}</Tag>}
        {m.smeRationale && <span className="font-serif-i text-[13px] text-muted-foreground">"{m.smeRationale}"</span>}
        <button onClick={() => setOpen(true)} className="text-[11.5px] text-primary underline decoration-accent/60 underline-offset-2" data-testid={`button-rereview-${m.id}`}>Grade again</button>
      </div>
    );
  }
  if (!open) {
    return <button onClick={() => setOpen(true)} className="flex items-center gap-1 text-[11.5px] text-muted-foreground hover:text-primary" data-testid={`button-review-${m.id}`}><ClipboardCheck className="h-3 w-3" />Grade this answer</button>;
  }
  const valid = name.trim() && why.trim().length >= 3;
  const submit = () =>
    review.mutate({ id: pursuitId, messageId: m.id, data: { grade, reviewerName: name, failureMode: grade === "fail" ? mode : null, rationale: why, promoteToEval: promote } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListPursuitMessagesQueryKey(pursuitId) });
        qc.invalidateQueries({ queryKey: getGetHillclimbSummaryQueryKey() });
        setOpen(false);
        toast({ title: `Trace graded ${grade}`, description: promote ? "Logged as an evaluation candidate, not a scored project" : undefined });
      },
      onError: (e) => toast({ title: "Review failed", description: errMsg(e), variant: "destructive" }),
    });
  return (
    <div className="w-full max-w-[92%] space-y-2 rounded-lg border border-primary/30 bg-background/70 p-2.5 reveal" data-testid={`form-review-${m.id}`}>
      <div className="flex items-center gap-1">
        <span className="label-caps mr-auto">SME trace review</span>
        {(["pass", "fail"] as const).map((g) => (
          <button key={g} onClick={() => setGrade(g)} className={cn("rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium capitalize", grade === g ? (g === "pass" ? "border-grade-a bg-grade-a text-primary-foreground" : "border-destructive bg-destructive text-destructive-foreground") : "border-card-border text-muted-foreground")} data-testid={`button-grade-${g}-${m.id}`}>{g}</button>
        ))}
      </div>
      {grade === "fail" && <NativeSelect className="h-8 text-xs" value={mode} onChange={(e) => setMode(e.target.value)} options={FAILURE_MODES.map((f) => ({ value: f, label: humanize(f) }))} data-testid={`select-failure-mode-${m.id}`} />}
      <Input className="h-8 text-xs" readOnly value={name} onChange={(e) => setName(e.target.value)} placeholder="Reviewer name" data-testid={`input-reviewer-${m.id}`} />
      <Textarea rows={2} className="min-h-0 text-xs" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Rationale in plain language" data-testid={`input-rationale-${m.id}`} />
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-[11px]"><Checkbox checked={promote} onCheckedChange={(v) => setPromote(v === true)} data-testid={`checkbox-promote-${m.id}`} />Log as an evaluation candidate</label>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setOpen(false)} data-testid={`button-cancel-review-${m.id}`}>Cancel</Button>
          <Button size="sm" className="h-7 text-xs" disabled={!valid || review.isPending} onClick={submit} data-testid={`button-submit-review-${m.id}`}>Record</Button>
        </div>
      </div>
    </div>
  );
}
