import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Link2, Link2Off, ArrowUpRight, FolderOpen, Trash2 } from "lucide-react";
import {
  useGetDashboardSummary,
  getGetDashboardSummaryQueryKey,
  useListPursuits,
  getListPursuitsQueryKey,
  useCreatePursuit,
  useDeletePursuit,
  type PursuitInput,
  type Pursuit,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Kpi, Tag, EmptyState, ErrorState, Rows, Field, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { usdCompact, num, pct, humanize, classLabel, stageLabel, dateTime, dateShort } from "@/lib/format";

const blank: PursuitInput = {
  name: "",
  clientName: "",
  projectType: "multifamily",
  locationState: "OR",
  jurisdiction: "",
  gsf: 120000,
  unitCount: 140,
  floorCount: 5,
  estimateClass: "class_4",
  deliveryMethod: "hard_bid",
  fundingSources: [],
  laborMode: "open_shop",
  estimatorOfRecord: "",
  principalApprover: "",
  bidDate: null,
  scopeSummary: "",
};

function NewPursuitDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [f, setF] = useState<PursuitInput>(blank);
  const [funding, setFunding] = useState("");
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const create = useCreatePursuit();
  const set = <K extends keyof PursuitInput>(k: K, v: PursuitInput[K]) => setF((p) => ({ ...p, [k]: v }));
  const valid = f.name.trim() && f.clientName.trim() && f.estimatorOfRecord.trim() && f.gsf >= 1000;

  const submit = () => {
    create.mutate(
      {
        data: {
          ...f,
          fundingSources: funding.split(",").map((s) => s.trim()).filter(Boolean),
          bidDate: f.bidDate || null,
          scopeSummary: f.scopeSummary || null,
          principalApprover: f.principalApprover || undefined,
        },
      },
      {
        onSuccess: (p) => {
          qc.invalidateQueries({ queryKey: getListPursuitsQueryKey() });
          qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
          toast({ title: "Pursuit workspace opened", description: `${p.code} — ${p.name}` });
          onOpenChange(false);
          setF(blank);
          setFunding("");
          setLocation(`/pursuits/${p.id}`);
        },
        onError: (e) => toast({ title: "Could not create pursuit", description: errMsg(e), variant: "destructive" }),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto rounded-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-primary">Open a new pursuit</DialogTitle>
          <DialogDescription>Each pursuit is an isolated workspace: its own estimate, audit trail, and gates.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Project name"><Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Alder & Fifth Apartments" data-testid="input-pursuit-name" /></Field>
          <Field label="Client"><Input value={f.clientName} onChange={(e) => set("clientName", e.target.value)} placeholder="Willamette Housing Partners" data-testid="input-pursuit-client" /></Field>
          <Field label="Project type">
            <NativeSelect value={f.projectType} onChange={(e) => set("projectType", e.target.value as PursuitInput["projectType"])} options={["multifamily", "mixed_use", "adaptive_reuse", "substantial_rehab"].map((v) => ({ value: v, label: humanize(v) }))} data-testid="select-project-type" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="State">
              <NativeSelect value={f.locationState} onChange={(e) => set("locationState", e.target.value as PursuitInput["locationState"])} options={["OR", "WA", "CA"].map((v) => ({ value: v, label: v }))} data-testid="select-state" />
            </Field>
            <Field label="Jurisdiction"><Input value={f.jurisdiction} onChange={(e) => set("jurisdiction", e.target.value)} placeholder="Portland" data-testid="input-jurisdiction" /></Field>
          </div>
          <div className="grid grid-cols-3 gap-3 md:col-span-2">
            <Field label="GSF"><Input type="number" value={f.gsf} onChange={(e) => set("gsf", Number(e.target.value))} data-testid="input-gsf" /></Field>
            <Field label="Units"><Input type="number" value={f.unitCount} onChange={(e) => set("unitCount", Number(e.target.value))} data-testid="input-units" /></Field>
            <Field label="Floors"><Input type="number" value={f.floorCount} onChange={(e) => set("floorCount", Number(e.target.value))} data-testid="input-floors" /></Field>
          </div>
          <Field label="Estimate class" hint="Profile A supports Class 5 / Class 4 only.">
            <NativeSelect value={f.estimateClass} onChange={(e) => set("estimateClass", e.target.value as PursuitInput["estimateClass"])} options={["class_5", "class_4", "class_3", "class_2", "class_1"].map((v) => ({ value: v, label: classLabel(v) }))} data-testid="select-class" />
          </Field>
          <Field label="Delivery method">
            <NativeSelect value={f.deliveryMethod} onChange={(e) => set("deliveryMethod", e.target.value as PursuitInput["deliveryMethod"])} options={["hard_bid", "gmp", "negotiated", "budget"].map((v) => ({ value: v, label: humanize(v) }))} data-testid="select-delivery" />
          </Field>
          <Field label="Labor mode">
            <NativeSelect value={f.laborMode} onChange={(e) => set("laborMode", e.target.value as PursuitInput["laborMode"])} options={["open_shop", "prevailing_wage", "both"].map((v) => ({ value: v, label: humanize(v) }))} data-testid="select-labor" />
          </Field>
          <Field label="Bid date"><Input type="date" value={f.bidDate ?? ""} onChange={(e) => set("bidDate", e.target.value)} data-testid="input-bid-date" /></Field>
          <Field label="Estimator of record"><Input value={f.estimatorOfRecord} onChange={(e) => set("estimatorOfRecord", e.target.value)} placeholder="Marisol Okafor" data-testid="input-eor" /></Field>
          <Field label="Principal approver"><Input value={f.principalApprover} onChange={(e) => set("principalApprover", e.target.value)} placeholder="Dale Tanaka" data-testid="input-principal" /></Field>
          <div className="md:col-span-2">
            <Field label="Funding sources" hint="Comma-separated, e.g. LIHTC, HOME, HUD 221(d)(4)">
              <Input value={funding} onChange={(e) => setFunding(e.target.value)} data-testid="input-funding" />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Scope summary"><Textarea rows={3} value={f.scopeSummary ?? ""} onChange={(e) => set("scopeSummary", e.target.value)} data-testid="input-scope" /></Field>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} data-testid="button-cancel-pursuit">Cancel</Button>
          <Button disabled={!valid || create.isPending} onClick={submit} data-testid="button-submit-pursuit">
            {create.isPending ? "Opening..." : "Open workspace"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StageBar({ stage }: { stage: number }) {
  return (
    <div className="flex gap-[2px]" title={stageLabel(stage)}>
      {Array.from({ length: 8 }).map((_, i) => (
        <span key={i} className={i <= stage ? "h-2 w-2.5 bg-primary" : "h-2 w-2.5 bg-primary/12"} />
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("active");
  const [state, setState] = useState("");
  const [toDelete, setToDelete] = useState<Pursuit | null>(null);
  const qc = useQueryClient();
  const { toast } = useToast();
  const params = { ...(status ? { status } : {}), ...(state ? { state } : {}) };
  const summary = useGetDashboardSummary();
  const pursuits = useListPursuits(params, { query: { queryKey: getListPursuitsQueryKey(params) } });
  const del = useDeletePursuit();

  const filtered = useMemo(() => {
    const list = pursuits.data ?? [];
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((p) => [p.name, p.code, p.clientName, p.jurisdiction].some((x) => x.toLowerCase().includes(s)));
  }, [pursuits.data, q]);

  const s = summary.data;
  const maxStage = Math.max(1, ...(s?.stageBreakdown.map((x) => x.count) ?? [1]));

  return (
    <div className="space-y-6">
      <PageHeader
        sheet="A-01"
        title={<>Command Center <span className="font-serif-i font-normal text-steel">/ preconstruction desk</span></>}
        subtitle="Live pursuits across Oregon, Washington and California. Every number below is produced by the deterministic engine and verified by A10."
        actions={<Button onClick={() => setOpen(true)} className="bg-accent text-accent-foreground hover:bg-accent/90" data-testid="button-new-pursuit"><Plus className="mr-1.5 h-4 w-4" /> New pursuit</Button>}
      />

      {summary.isError ? (
        <ErrorState onRetry={() => summary.refetch()} />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {summary.isLoading || !s ? (
            Array.from({ length: 6 }).map((_, i) => <Rows key={i} n={1} h="h-[88px]" />)
          ) : (
            <>
              <Kpi label="Active pursuits" value={num(s.activePursuitsCount)} testId="kpi-active" />
              <Kpi label="Pipeline value" value={usdCompact(s.totalPipelineValue)} hint="Selected scenario totals" testId="kpi-pipeline" />
              <Kpi label="Pending gates" value={num(s.pendingGatesCount)} tone={s.pendingGatesCount ? "warn" : "default"} hint="Awaiting named sign-off" testId="kpi-gates" />
              <Kpi label="Audit blockers" value={num(s.auditBlockersCount)} tone={s.auditBlockersCount ? "bad" : "good"} hint="Release-blocking findings" testId="kpi-blockers" />
              <Kpi label="Back-test pass" value={pct(s.backtestPassRatePct)} tone={s.backtestPassRatePct >= 80 ? "good" : "bad"} hint="Threshold 80.0%" testId="kpi-backtest" />
              <Kpi
                label="Hash chain"
                value={<span className="flex items-center gap-2 text-lg">{s.hashChainValid ? <Link2 className="h-5 w-5" /> : <Link2Off className="h-5 w-5" />}{s.hashChainValid ? "Intact" : "Broken"}</span>}
                tone={s.hashChainValid ? "good" : "bad"}
                hint="Append-only audit log"
                testId="kpi-chain"
              />
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
        <Panel
          code="A-01.1"
          title="Pursuit register"
          bodyClass="p-0"
          actions={<span className="font-mono text-[10px] text-muted-foreground">{filtered.length} shown</span>}
        >
          <div className="flex flex-wrap items-center gap-2 border-b border-card-border px-4 py-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code, name, client, jurisdiction" className="h-8 pl-8 text-sm" data-testid="input-search-pursuits" />
            </div>
            <NativeSelect className="h-8 w-[130px]" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: "", label: "All status" }, ...["active", "awarded", "lost", "archived"].map((v) => ({ value: v, label: humanize(v) }))]} data-testid="select-filter-status" />
            <NativeSelect className="h-8 w-[110px]" value={state} onChange={(e) => setState(e.target.value)} options={[{ value: "", label: "All states" }, ...["OR", "WA", "CA"].map((v) => ({ value: v, label: v }))]} data-testid="select-filter-state" />
          </div>
          {pursuits.isLoading ? (
            <div className="p-4"><Rows n={6} h="h-12" /></div>
          ) : pursuits.isError ? (
            <div className="p-4"><ErrorState onRetry={() => pursuits.refetch()} /></div>
          ) : filtered.length === 0 ? (
            <div className="p-4">
              <EmptyState icon={<FolderOpen className="h-5 w-5" />} title="No pursuits on the desk" body={q ? "Nothing matches that search. Try a code or client name." : "Open a pursuit to start a Class 5 or Class 4 draft."} action={<Button size="sm" onClick={() => setOpen(true)} data-testid="button-empty-new">Open pursuit</Button>} />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-card-border bg-secondary/40 text-left">
                    {["Code", "Project", "Loc", "GSF / Units", "Class", "Stage", "Total", ""].map((h) => (
                      <th key={h} className="label-caps px-3 py-2 font-normal">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id} className="group border-b border-card-border/70 transition-colors hover:bg-primary/[0.035]" data-testid={`row-pursuit-${p.id}`}>
                      <td className="px-3 py-2.5 font-mono text-xs text-accent">{p.code}</td>
                      <td className="px-3 py-2.5">
                        <Link href={`/pursuits/${p.id}`} className="font-semibold text-primary hover:underline" data-testid={`link-pursuit-${p.id}`}>{p.name}</Link>
                        <div className="text-[11px] text-muted-foreground">{p.clientName} · {humanize(p.projectType)} · bid {dateShort(p.bidDate)}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs">{p.locationState}<div className="text-[10px] text-muted-foreground">{p.jurisdiction}</div></td>
                      <td className="px-3 py-2.5 font-mono text-xs tabular-nums">{num(p.gsf)}<div className="text-[10px] text-muted-foreground">{p.unitCount} u / {p.floorCount} fl</div></td>
                      <td className="px-3 py-2.5">{p.profileAClassWarning ? <Tag tone="signal">{classLabel(p.estimateClass)}</Tag> : <Tag>{classLabel(p.estimateClass)}</Tag>}</td>
                      <td className="px-3 py-2.5"><StageBar stage={p.stage} /><div className="mt-1 text-[10px] text-muted-foreground">{stageLabel(p.stage)}</div></td>
                      <td className="px-3 py-2.5 text-right font-mono text-sm font-semibold tabular-nums">{usdCompact(p.estimatedTotal)}</td>
                      <td className="px-2 py-2.5">
                        <div className="flex justify-end gap-1 opacity-60 transition-opacity group-hover:opacity-100">
                          <button onClick={() => setToDelete(p)} className="p-1.5 text-muted-foreground hover:text-destructive" data-testid={`button-delete-pursuit-${p.id}`} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                          <Link href={`/pursuits/${p.id}`} className="p-1.5 text-primary" data-testid={`link-open-${p.id}`}><ArrowUpRight className="h-4 w-4" /></Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel code="A-01.2" title="Stage breakdown">
            {summary.isLoading ? <Rows n={5} h="h-5" /> : (s?.stageBreakdown.length ?? 0) === 0 ? (
              <EmptyState title="No stages yet" />
            ) : (
              <div className="space-y-2">
                {s!.stageBreakdown.map((st) => (
                  <div key={st.stage} className="grid grid-cols-[22px_1fr_28px] items-center gap-2 text-xs" data-testid={`stage-${st.stage}`}>
                    <span className="font-mono text-muted-foreground">{String(st.stage).padStart(2, "0")}</span>
                    <div>
                      <div className="mb-0.5 text-[11px]">{st.label}</div>
                      <div className="h-1.5 bg-primary/10"><div className="h-full origin-left bg-primary transition-transform duration-700" style={{ transform: `scaleX(${st.count / maxStage})` }} /></div>
                    </div>
                    <span className="text-right font-mono font-semibold">{st.count}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
          <Panel code="A-01.3" title="Recent audit activity" actions={<Link href="/audit" className="font-mono text-[10px] text-accent hover:underline" data-testid="link-audit-all">Full log</Link>}>
            {summary.isLoading ? <Rows n={5} h="h-10" /> : (s?.recentAuditEntries.length ?? 0) === 0 ? (
              <EmptyState title="Log is quiet" body="Actions taken in any pursuit will be chained here." />
            ) : (
              <ol className="relative space-y-3 border-l border-primary/20 pl-4">
                {s!.recentAuditEntries.slice(0, 8).map((e) => (
                  <li key={e.id} className="relative" data-testid={`audit-entry-${e.id}`}>
                    <span className="absolute -left-[19.5px] top-1.5 h-2 w-2 border border-primary bg-card" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-primary">{humanize(e.action)}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">{dateTime(e.createdAt)}</span>
                    </div>
                    <div className="line-clamp-2 text-[11px] text-muted-foreground">{e.actor} — {e.detail}</div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>

      <NewPursuitDialog open={open} onOpenChange={setOpen} />
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent className="rounded-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {toDelete?.code}?</AlertDialogTitle>
            <AlertDialogDescription>This removes the pursuit workspace. The deletion itself is recorded in the hash-chained audit log.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Keep</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete"
              onClick={() => {
                if (!toDelete) return;
                del.mutate({ id: toDelete.id }, {
                  onSuccess: () => {
                    qc.invalidateQueries({ queryKey: getListPursuitsQueryKey() });
                    qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
                    toast({ title: "Pursuit deleted" });
                  },
                  onError: (e) => toast({ title: "Delete failed", description: errMsg(e), variant: "destructive" }),
                });
                setToDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
