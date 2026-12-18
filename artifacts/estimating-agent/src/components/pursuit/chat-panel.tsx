import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Send, FileSpreadsheet, FileText, Download, Sparkles, Square } from "lucide-react";
import {
  useListPursuitMessages,
  getListPursuitMessagesQueryKey,
  getGetPursuitEstimateQueryKey,
  getGetPursuitQueryKey,
  type ChatAttachment,
  type AgentMessage,
} from "@workspace/api-client-react";
import { TraceBar, SmeReview, LiveTrace, type LiveTool } from "@/components/pursuit/agent-trace";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tag, Rows, ErrorState } from "@/components/kit";
import { cn } from "@/lib/utils";
import { downloadFromApi } from "@/lib/download";
import { dateTime } from "@/lib/format";

const QUICK = [
  { label: "Go / No-Go", hint: "go-no-go", prompt: "Run a Go/No-Go assessment for this pursuit and give me a scored recommendation." },
  { label: "Diarize scope", hint: "diarize-scope", prompt: "Diarize the scope: list inclusions, exclusions, and open RFIs by CSI division." },
  { label: "Parametric qty", hint: "parametric-quantities", prompt: "Generate parametric quantities for the building based on GSF, units and floors." },
  { label: "Level sub bids", hint: "level-sub-bids", prompt: "Level the subcontractor bids we have and flag scope gaps." },
  { label: "Regulatory", hint: "regulatory", prompt: "Evaluate Davis-Bacon, state prevailing wage, and BABA exposure for this pursuit." },
  { label: "Risk register", hint: "risk", prompt: "Build a risk register with probability, impact, and recommended contingency." },
  { label: "Draft proposal", hint: "proposal", prompt: "Draft the Basis of Estimate proposal and attach the workbook." },
];

function Attachment({ a }: { a: ChatAttachment }) {
  const isX = a.fileType.includes("xls") || a.url.includes("workbook");
  const href = a.url.startsWith("http") ? a.url : `${import.meta.env.BASE_URL.replace(/\/$/, "")}${a.url.startsWith("/") ? "" : "/"}${a.url}`;
  return (
    <button type="button" onClick={() => downloadFromApi(href, a.label)} className="group flex w-full items-center gap-3 border border-primary/30 bg-background/60 px-3 py-2 text-left transition-colors hover:border-accent hover:bg-accent/5" data-testid={`link-attachment-${a.label}`}>
      <div className="flex h-8 w-8 items-center justify-center bg-primary text-primary-foreground">{isX ? <FileSpreadsheet className="h-4 w-4" /> : <FileText className="h-4 w-4" />}</div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold text-primary">{a.label}</div>
        <div className="font-mono text-[10px] uppercase text-muted-foreground">{a.fileType}</div>
      </div>
      <Download className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-y-0.5 group-hover:text-accent" />
    </button>
  );
}

function Bubble({ role, content, skills, attachments, at, streaming, msg, pursuitId, live }: { role: string; content: string; skills: string[]; attachments: ChatAttachment[]; at?: string; streaming?: boolean; msg?: AgentMessage; pursuitId?: number; live?: LiveTool[] }) {
  const user = role === "user";
  return (
    <div className={cn("reveal flex flex-col gap-1.5", user ? "items-end" : "items-start")}>
      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
        <span className={user ? "text-steel" : "text-accent"}>{user ? "Estimator" : "A0 Lead Estimator"}</span>
        {at && <span>{dateTime(at)}</span>}
      </div>
      {!user && skills.length > 0 && (
        <div className="flex flex-wrap gap-1">{skills.map((s) => <Tag key={s} tone="ink">{s}</Tag>)}</div>
      )}
      <div className={cn("max-w-[92%] whitespace-pre-wrap px-3 py-2 text-[13px] leading-relaxed", user ? "bg-primary text-primary-foreground" : "border border-card-border bg-background/70", streaming && "caret-blink")}>
        {content || (streaming ? "" : "(empty)")}
      </div>
      {live && <LiveTrace tools={live} />}
      {attachments.length > 0 && <div className="grid w-full max-w-[92%] gap-1.5">{attachments.map((a) => <Attachment key={a.url + a.label} a={a} />)}</div>}
      {!user && msg && <TraceBar m={msg} />}
      {!user && msg && pursuitId && <SmeReview m={msg} pursuitId={pursuitId} />}
    </div>
  );
}

export function ChatPanel({ pursuitId }: { pursuitId: number }) {
  const qc = useQueryClient();
  const msgs = useListPursuitMessages(pursuitId, { query: { enabled: !!pursuitId, queryKey: getListPursuitMessagesQueryKey(pursuitId) } });
  const [input, setInput] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [atts, setAtts] = useState<ChatAttachment[]>([]);
  const [tools, setTools] = useState<LiveTool[]>([]);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs.data?.length, draft, pendingUser]);

  const send = async (content: string, skillHint: string | null) => {
    if (!content.trim() || streaming) return;
    setError(null);
    setPendingUser(content);
    setDraft("");
    setSkills([]);
    setAtts([]);
    setTools([]);
    setInput("");
    setHint(null);
    setStreaming(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/pursuits/${pursuitId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content, skillHint }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) throw new Error(`Agent responded ${res.status}`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let finished = false;
      while (!finished) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.split("\n").find((l) => l.startsWith("data:"));
          if (!line) continue;
          let evt: { type: string; skills?: string[]; content?: string; attachments?: ChatAttachment[]; error?: string; toolCall?: LiveTool };
          try { evt = JSON.parse(line.slice(5).trim()); } catch { continue; }
          if (evt.type === "skills") setSkills(evt.skills ?? []);
          else if (evt.type === "delta") setDraft((d) => d + (evt.content ?? ""));
          else if (evt.type === "tool_call" && evt.toolCall) { const tc = { id: evt.toolCall.id, name: evt.toolCall.name, inputSummary: evt.toolCall.inputSummary }; setTools((t) => [...t.filter((x) => x.id !== tc.id), tc]); }
          else if (evt.type === "tool_result" && evt.toolCall) { const tc = evt.toolCall; setTools((t) => (t.some((x) => x.id === tc.id) ? t.map((x) => (x.id === tc.id ? tc : x)) : [...t, tc])); }
          else if (evt.type === "attachments") setAtts(evt.attachments ?? []);
          else if (evt.type === "error") setError(evt.error ?? "Agent error");
          else if (evt.type === "done") finished = true;
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setStreaming(false);
      abortRef.current = null;
      await Promise.all([
        qc.invalidateQueries({ queryKey: getListPursuitMessagesQueryKey(pursuitId) }),
        qc.invalidateQueries({ queryKey: getGetPursuitEstimateQueryKey(pursuitId) }),
        qc.invalidateQueries({ queryKey: getGetPursuitQueryKey(pursuitId) }),
      ]);
      setPendingUser(null);
      setDraft("");
      setTools([]);
    }
  };

  const list = msgs.data ?? [];

  return (
    <div className="flex h-[calc(100dvh-220px)] min-h-[520px] flex-col border border-card-border bg-card">
      <header className="flex items-center justify-between border-b border-card-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] font-semibold text-accent">A0</span>
          <h2 className="text-[13px] font-semibold uppercase tracking-wide text-primary">Claude Lead Estimator</h2>
        </div>
        <span className="font-mono text-[10px] text-muted-foreground">{streaming ? "streaming" : "drafts only"}</span>
      </header>
      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4" data-testid="chat-scroll">
        {msgs.isLoading ? <Rows n={4} h="h-14" /> : msgs.isError ? <ErrorState onRetry={() => msgs.refetch()} /> : list.length === 0 && !pendingUser ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <Sparkles className="mb-3 h-6 w-6 text-accent" strokeWidth={1.5} />
            <div className="font-display text-lg font-semibold text-primary">The desk is set.</div>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">Ask A0 to diarize scope, run quantities, or draft a basis of estimate. The Resolver loads only the skills each turn needs.</p>
          </div>
        ) : (
          <>
            {list.map((m) => <Bubble key={m.id} role={m.role} content={m.content} skills={m.loadedSkills} attachments={m.attachments} at={m.createdAt} msg={m.role === "assistant" ? m : undefined} pursuitId={pursuitId} />)}
            {pendingUser && <Bubble role="user" content={pendingUser} skills={[]} attachments={[]} />}
            {pendingUser && <Bubble role="assistant" content={draft} skills={skills} attachments={atts} streaming={streaming} live={tools} />}
          </>
        )}
        {error && <div className="border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive" data-testid="text-chat-error">{error}</div>}
      </div>
      <div className="border-t border-card-border p-3">
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
          {QUICK.map((q) => (
            <button
              key={q.hint}
              disabled={streaming}
              onClick={() => { setInput(q.prompt); setHint(q.hint); }}
              className={cn("shrink-0 border px-2 py-1 font-mono text-[10px] uppercase tracking-wide transition-colors disabled:opacity-40", hint === q.hint ? "border-accent bg-accent text-accent-foreground" : "border-primary/25 text-primary hover:border-primary")}
              data-testid={`button-quick-${q.hint}`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input, hint); } }}
            rows={2}
            placeholder="Instruct the lead estimator. Enter to send."
            className="min-h-[56px] resize-none text-sm"
            data-testid="input-chat"
          />
          {streaming ? (
            <Button variant="outline" className="h-auto" onClick={() => abortRef.current?.abort()} data-testid="button-stop-chat"><Square className="h-4 w-4" /></Button>
          ) : (
            <Button className="h-auto" disabled={!input.trim()} onClick={() => send(input, hint)} data-testid="button-send-chat"><Send className="h-4 w-4" /></Button>
          )}
        </div>
      </div>
    </div>
  );
}
