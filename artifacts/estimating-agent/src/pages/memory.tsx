import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pencil, Trash2, Brain, AlertTriangle } from "lucide-react";
import {
  useListMemoryPages,
  getListMemoryPagesQueryKey,
  useCreateMemoryPage,
  useUpdateMemoryPage,
  useDeleteMemoryPage,
  type MemoryPage,
  type MemoryPageInput,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Tag, EmptyState, ErrorState, Rows, Field, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { humanize, dateShort } from "@/lib/format";
import { cn } from "@/lib/utils";

const TYPES = ["pursuit", "subcontractor", "supplier", "client", "jurisdiction", "wage_determination"] as const;
type F = { entityType: MemoryPageInput["entityType"]; title: string; aliases: string; summary: string; timeline: string; sourceRef: string; verifiedDate: string; contradictions: string };
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

function PageDialog({ page, open, onOpenChange }: { page: MemoryPage | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateMemoryPage();
  const update = useUpdateMemoryPage();
  const init = (): F => page
    ? { entityType: page.entityType, title: page.title, aliases: page.aliases.join(", "), summary: page.summary, timeline: page.timeline.join("\n"), sourceRef: page.sourceRef, verifiedDate: page.verifiedDate.slice(0, 10), contradictions: page.contradictions.join("\n") }
    : { entityType: "subcontractor", title: "", aliases: "", summary: "", timeline: "", sourceRef: "", verifiedDate: new Date().toISOString().slice(0, 10), contradictions: "" };
  const [f, setF] = useState<F>(init);
  const [key, setKey] = useState<string>("");
  const k = open ? String(page?.id ?? "new") : "";
  if (k !== key) { setKey(k); if (open) setF(init()); }
  const set = <K extends keyof F>(x: K, v: F[K]) => setF((p) => ({ ...p, [x]: v }));

  const submit = () => {
    const body = { title: f.title, aliases: f.aliases.split(",").map((s) => s.trim()).filter(Boolean), summary: f.summary, timeline: lines(f.timeline), sourceRef: f.sourceRef, verifiedDate: f.verifiedDate, contradictions: lines(f.contradictions) };
    const ok = () => { qc.invalidateQueries({ queryKey: getListMemoryPagesQueryKey() }); onOpenChange(false); toast({ title: page ? "Memory page updated" : "Memory page created" }); };
    const onError = (e: unknown) => toast({ title: "Save failed", description: errMsg(e), variant: "destructive" });
    if (page) update.mutate({ id: page.id, data: body }, { onSuccess: ok, onError });
    else create.mutate({ data: { ...body, entityType: f.entityType } }, { onSuccess: ok, onError });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto rounded-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-primary">{page ? "Edit memory page" : "New memory page"}</DialogTitle>
          <DialogDescription>Brain first: the agent reads these before it reaches for the web. Keep sources and verified dates honest.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Entity type"><NativeSelect disabled={!!page} value={f.entityType} onChange={(e) => set("entityType", e.target.value as F["entityType"])} options={TYPES.map((t) => ({ value: t, label: humanize(t) }))} data-testid="select-memory-type" /></Field>
          <Field label="Title"><Input value={f.title} onChange={(e) => set("title", e.target.value)} data-testid="input-memory-title" /></Field>
          <div className="md:col-span-2"><Field label="Aliases" hint="Comma-separated"><Input value={f.aliases} onChange={(e) => set("aliases", e.target.value)} data-testid="input-memory-aliases" /></Field></div>
          <div className="md:col-span-2"><Field label="Summary"><Textarea rows={3} value={f.summary} onChange={(e) => set("summary", e.target.value)} data-testid="input-memory-summary" /></Field></div>
          <Field label="Timeline" hint="One event per line"><Textarea rows={4} value={f.timeline} onChange={(e) => set("timeline", e.target.value)} className="font-mono text-xs" data-testid="input-memory-timeline" /></Field>
          <Field label="Contradictions" hint="One per line"><Textarea rows={4} value={f.contradictions} onChange={(e) => set("contradictions", e.target.value)} className="font-mono text-xs" data-testid="input-memory-contradictions" /></Field>
          <Field label="Source reference"><Input value={f.sourceRef} onChange={(e) => set("sourceRef", e.target.value)} data-testid="input-memory-source" /></Field>
          <Field label="Verified date"><Input type="date" value={f.verifiedDate} onChange={(e) => set("verifiedDate", e.target.value)} data-testid="input-memory-verified" /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} data-testid="button-cancel-memory">Cancel</Button>
          <Button disabled={!f.title.trim() || !f.sourceRef.trim() || !f.verifiedDate || create.isPending || update.isPending} onClick={submit} data-testid="button-save-memory">Save page</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function MemoryPageView() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const params = { ...(type ? { entityType: type } : {}), ...(q.trim() ? { q: q.trim() } : {}) };
  const list = useListMemoryPages(params, { query: { queryKey: getListMemoryPagesQueryKey(params) } });
  const del = useDeleteMemoryPage();
  const [dlg, setDlg] = useState<{ open: boolean; page: MemoryPage | null }>({ open: false, page: null });
  const [toDel, setToDel] = useState<MemoryPage | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader sheet="M-03" title={<>Project Memory <span className="font-serif-i font-normal text-steel">/ brain first</span></>} subtitle="Entity pages for subs, suppliers, clients, jurisdictions and wage determinations. Contradictions are surfaced, never silently resolved." actions={<Button onClick={() => setDlg({ open: true, page: null })} className="bg-accent text-accent-foreground hover:bg-accent/90" data-testid="button-new-memory"><Plus className="mr-1 h-4 w-4" />New page</Button>} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles, aliases, summaries" className="pl-8" data-testid="input-search-memory" />
        </div>
        <div className="flex flex-wrap gap-1">
          {["", ...TYPES].map((t) => (
            <button key={t || "all"} onClick={() => setType(t)} className={cn("border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wide transition-colors", type === t ? "border-primary bg-primary text-primary-foreground" : "border-primary/25 text-primary hover:border-primary")} data-testid={`button-filter-${t || "all"}`}>{t ? humanize(t) : "All"}</button>
          ))}
        </div>
      </div>
      {list.isLoading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Rows key={i} n={1} h="h-48" />)}</div> : list.isError ? <ErrorState onRetry={() => list.refetch()} /> : (list.data?.length ?? 0) === 0 ? (
        <EmptyState icon={<Brain className="h-5 w-5" />} title="Nothing remembered yet" body="Start with the subs you trust and the jurisdictions you bid most." action={<Button size="sm" onClick={() => setDlg({ open: true, page: null })} data-testid="button-empty-memory">Create page</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.data!.map((m) => (
            <article key={m.id} className="tick-corners group flex flex-col border border-card-border bg-card p-4 reveal" data-testid={`card-memory-${m.id}`}>
              <div className="flex items-start justify-between gap-2">
                <Tag tone="ink">{humanize(m.entityType)}</Tag>
                <div className="flex gap-1 opacity-50 transition-opacity group-hover:opacity-100">
                  <button className="p-1 hover:text-primary" onClick={() => setDlg({ open: true, page: m })} data-testid={`button-edit-memory-${m.id}`} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                  <button className="p-1 hover:text-destructive" onClick={() => setToDel(m)} data-testid={`button-delete-memory-${m.id}`} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              <h3 className="mt-2 font-display text-lg font-bold leading-tight text-primary">{m.title}</h3>
              {m.aliases.length > 0 && <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">aka {m.aliases.join(" · ")}</div>}
              <p className="mt-2 line-clamp-4 text-xs text-foreground/80">{m.summary}</p>
              {m.timeline.length > 0 && (
                <ul className="mt-3 space-y-0.5 border-l border-primary/25 pl-2.5 font-mono text-[10.5px] text-muted-foreground">
                  {m.timeline.slice(0, 3).map((t, i) => <li key={i} className="line-clamp-1">{t}</li>)}
                  {m.timeline.length > 3 && <li>+{m.timeline.length - 3} more</li>}
                </ul>
              )}
              {m.contradictions.length > 0 && (
                <div className="mt-3 border border-accent/40 bg-accent/5 px-2 py-1.5 text-[11px]">
                  <div className="flex items-center gap-1 font-semibold text-accent"><AlertTriangle className="h-3 w-3" />{m.contradictions.length} contradiction{m.contradictions.length > 1 ? "s" : ""}</div>
                  <div className="line-clamp-2 text-muted-foreground">{m.contradictions[0]}</div>
                </div>
              )}
              <div className="mt-auto flex justify-between gap-2 border-t border-dashed border-card-border pt-2 font-mono text-[10px] text-muted-foreground">
                <span className="truncate">{m.sourceRef}</span>
                <span className="shrink-0">verified {dateShort(m.verifiedDate)}</span>
              </div>
            </article>
          ))}
        </div>
      )}
      <PageDialog page={dlg.page} open={dlg.open} onOpenChange={(o) => setDlg((d) => ({ ...d, open: o }))} />
      <AlertDialog open={!!toDel} onOpenChange={(o) => !o && setToDel(null)}>
        <AlertDialogContent className="rounded-sm">
          <AlertDialogHeader><AlertDialogTitle>Forget "{toDel?.title}"?</AlertDialogTitle><AlertDialogDescription>The agent will no longer read this page before answering.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete-memory">Keep</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { if (toDel) del.mutate({ id: toDel.id }, { onSuccess: () => { qc.invalidateQueries({ queryKey: getListMemoryPagesQueryKey() }); toast({ title: "Page deleted" }); }, onError: (e) => toast({ title: "Delete failed", description: errMsg(e), variant: "destructive" }) }); setToDel(null); }} data-testid="button-confirm-delete-memory">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
