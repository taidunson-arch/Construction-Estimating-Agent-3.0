import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Plus, Search, Link2, Link2Off, ArrowUpRight, FolderOpen, Trash2, Wallet, Layers, Target, ShieldCheck, CalendarClock, Sparkles, MessageSquareText } from "lucide-react";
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
import { Panel, Tag, EmptyState, ErrorState, Rows, Field, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { cn } from "@/lib/utils";
import { usdCompact, usd, num, pct, humanize, classLabel, stageLabel, dateTime, dateShort } from "@/lib/format";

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
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto rounded-lg">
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
    <div className="flex gap-[3px]" title={stageLabel(stage)}>
      {Array.from({ length: 8 }).map((_, i) => (
        <span key={i} className={cn("h-1.5 w-2 rounded-full", i <= stage ? "bg-chart-2" : "bg-primary/10")} />
      ))}
    </div>
  );
}

function KpiCard({ icon, label, value, hint, chip, tone = "good", testId, delay }: { icon: ReactNode; label: string; value: ReactNode; hint: ReactNode; chip?: string; tone?: "good" | "warn" | "bad"; testId: string; delay: number }) {
  const chipCls = { good: "bg-chart-2/15 text-grade-a", warn: "bg-accent/15 text-grade-b", bad: "bg-destructive/10 text-destructive" }[tone];
  return (
    <div className="group reveal rounded-2xl border border-card-border bg-card p-3 sm:p-5 shadow-sm transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-md" style={{ animationDelay: `${delay}ms` }} data-testid={testId}>
      <div className="flex items-start justify-between">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sidebar-primary transition-transform duration-300 group-hover:rotate-[-8deg]">{icon}</span>
        {chip && <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-semibold", chipCls)}>{chip}</span>}
      </div>
      <div className="mt-3 font-display text-[1.55rem] sm:text-[2rem] leading-none tabular-nums text-primary">{value}</div>
      <div className="mt-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-primary/80">{label}</div>
      <div className="mt-0.5 text-[11.5px] text-muted-foreground">{hint}</div>
    </div>
  );
}

const TYPE_ORDER = ["multifamily", "mixed_use", "adaptive_reuse", "substantial_rehab"];
const BAR_COLORS = ["hsl(40 62% 58%)", "hsl(140 22% 52%)", "hsl(140 16% 40%)", "hsl(60 14% 70%)"];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function Dashboard() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("active");
  const [state, setState] = useState("");
  const [toDelete, setToDelete] = useState<Pursuit | null>(null);
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const params = { ...(status ? { status } : {}), ...(state ? { state } : {}) };
  const summary = useGetDashboardSummary();
  const pursuits = useListPursuits(params, { query: { queryKey: getListPursuitsQueryKey(params) } });
  const allActive = useListPursuits({ status: "active" }, { query: { queryKey: getListPursuitsQueryKey({ status: "active" }) } });
  const del = useDeletePursuit();

  const filtered = useMemo(() => {
    const list = pursuits.data ?? [];
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((p) => [p.name, p.code, p.clientName, p.jurisdiction].some((x) => x.toLowerCase().includes(s)));
  }, [pursuits.data, q]);

  const active = useMemo(() => allActive.data ?? [], [allActive.data]);
  const trend = useMemo(() => {
    const m = new Map<string, number>();
    active.forEach((p) => { if (p.bidDate) { const k = p.bidDate.slice(0, 10); m.set(k, (m.get(k) ?? 0) + p.estimatedTotal); } });
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, v]) => ({ d, label: dateShort(d).replace(/, \d{4}$/, ""), v }));
  }, [active]);
  const unscheduled = active.filter((p) => !p.bidDate).length;
  const byType = useMemo(() => TYPE_ORDER.map((t) => {
    const ps = active.filter((p) => p.projectType === t);
    return { t, label: humanize(t), v: ps.reduce((a, p) => a + p.estimatedTotal, 0), n: ps.length };
  }).sort((a,b) => b.v - a.v), [active]);
  const maxType = Math.max(1, ...byType.map((b) => b.v));
  const localDay = new Date().toLocaleDateString("sv-SE");
  const upcoming = useMemo(() => {
    return active.filter((p) => p.bidDate && p.bidDate.slice(0, 10) >= localDay).sort((a, b) => a.bidDate!.localeCompare(b.bidDate!)).slice(0, 5);
  }, [active, localDay]);
  const daysTo = (d: string) => (Date.parse(d.slice(0, 10)) - Date.parse(localDay)) / 86400000;

  const s = summary.data;
  const maxStage = Math.max(1, ...(s?.stageBreakdown.map((x) => x.count) ?? [1]));
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  return (
    <div className="space-y-5">
      <div className="reveal flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground" data-testid="text-today">{today}</div>
          <h1 className="font-display text-[1.9rem] leading-tight text-primary md:text-[2.2rem]">{greeting()}, <span className="font-serif-i text-accent">Cascadia</span></h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:w-[300px] md:flex-none">
            <Search className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pursuits" className="h-10 rounded-full border-card-border bg-card pl-9 text-sm shadow-sm" data-testid="input-search-pursuits" />
          </div>
          <Button onClick={() => setOpen(true)} className="h-10 rounded-full px-4 shadow-sm" data-testid="button-new-pursuit"><Plus className="mr-1 h-4 w-4" /> New pursuit</Button>
        </div>
      </div>

      {summary.isError ? (
        <ErrorState onRetry={() => summary.refetch()} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {summary.isLoading || !s ? (
            Array.from({ length: 4 }).map((_, i) => <Rows key={i} n={1} h="h-[150px] rounded-2xl" />)
          ) : (
            <>
              <KpiCard delay={0} icon={<Wallet className="h-4 w-4" />} label="Active pipeline value" value={usdCompact(s.totalPipelineValue)} hint="Selected scenario totals" chip={`${num(s.activePursuitsCount)} live`} testId="kpi-pipeline" />
              <KpiCard delay={60} icon={<Layers className="h-4 w-4" />} label="Active pursuits" value={num(s.activePursuitsCount)} hint={`${num(s.auditBlockersCount)} release-blocking audit findings`} chip={s.auditBlockersCount ? `${s.auditBlockersCount} blocked` : "Clear"} tone={s.auditBlockersCount ? "bad" : "good"} testId="kpi-active" />
              <KpiCard delay={120} icon={<Target className="h-4 w-4" />} label="Back-test accuracy" value={pct(s.backtestPassRatePct)} hint="Pass threshold 80.0%" chip={s.backtestPassRatePct >= 80 ? "Meets" : "Below"} tone={s.backtestPassRatePct >= 80 ? "good" : "bad"} testId="kpi-backtest" />
              <KpiCard delay={180} icon={<ShieldCheck className="h-4 w-4" />} label="Pending review gates" value={num(s.pendingGatesCount)} hint={<span className="inline-flex items-center gap-1" data-testid="kpi-chain">{s.hashChainValid ? <Link2 className="h-3 w-3" /> : <Link2Off className="h-3 w-3" />}Audit chain {s.hashChainValid ? "intact" : "broken"}</span>} chip={s.pendingGatesCount ? "Awaiting" : "None"} tone={s.pendingGatesCount ? "warn" : "good"} testId="kpi-gates" />
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_340px]">
        <Panel title="Estimating pipeline trends" actions={<span className="text-[11px] text-muted-foreground">{trend.length} bid dates</span>}>
          <p className="-mt-1 mb-3 text-[11.5px] text-muted-foreground">Current value of active pursuits by scheduled bid date.{unscheduled ? ` ${unscheduled} unscheduled pursuit${unscheduled > 1 ? "s" : ""} excluded.` : ""}</p>
          {allActive.isLoading ? <Rows n={1} h="h-[240px]" /> : allActive.isError ? <ErrorState onRetry={() => allActive.refetch()} /> : trend.length === 0 ? (
            <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="No bid dates scheduled" body="Set a bid date on a pursuit to see the pipeline laid out over time." />
          ) : (
            <div className="h-[240px]" data-testid="chart-pipeline-trend">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 8, right: 18, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(156 38% 22%)" stopOpacity={0.18} />
                      <stop offset="100%" stopColor="hsl(156 38% 22%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="hsl(40 22% 86%)" strokeDasharray="3 4" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10.5, fill: "hsl(150 8% 46%)" }} />
                  <YAxis tickLine={false} axisLine={false} width={64} tick={{ fontSize: 10.5, fill: "hsl(150 8% 46%)" }} tickFormatter={(v: number) => usdCompact(v)} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid hsl(40 26% 87%)", background: "hsl(44 50% 98%)", fontSize: 12 }} formatter={(v: number) => [usd(v), "Estimate total"]} labelFormatter={(_, p) => (p?.[0] ? dateShort(p[0].payload.d) : "")} />
                  <Area isAnimationActive={false} type="monotone" dataKey="v" stroke="hsl(156 38% 20%)" strokeWidth={2} fill="url(#trendFill)" dot={{ r: 3, fill: "hsl(156 38% 20%)" }} activeDot={{ r: 5, fill: "hsl(40 62% 58%)" }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <section className="reveal rounded-2xl bg-sidebar p-5 text-sidebar-foreground shadow-md" data-testid="card-by-type">
          <h2 className="font-display text-[17px] text-sidebar-accent-foreground">Pipeline by project type</h2>
          <p className="text-[11.5px] text-sidebar-foreground/60">Active pursuits, current estimate totals</p>
          {allActive.isLoading ? <div className="mt-4 h-[150px] animate-pulse rounded-xl bg-sidebar-accent" /> : (
            <div className="mt-3 h-[150px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byType} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="label" hide />
                  <YAxis hide domain={[0, maxType]} />
                  <Tooltip cursor={{ fill: "hsl(156 30% 20%)" }} contentStyle={{ borderRadius: 12, border: "none", background: "hsl(44 50% 98%)", fontSize: 12 }} formatter={(v: number) => [usd(v), "Pipeline"]} />
                  <Bar isAnimationActive={false} dataKey="v" radius={[6, 6, 2, 2]} maxBarSize={30}>
                    {byType.map((b, i) => <Cell key={b.t} fill={BAR_COLORS[i]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <ul className="mt-4 space-y-2">
            {byType.map((b, i) => (
              <li key={b.t} className="flex items-center gap-2 text-[12px]" data-testid={`type-${b.t}`}>
                <span className="h-2 w-2 rounded-sm" style={{ background: BAR_COLORS[i] }} />
                <span className="flex-1">{b.label} <span className="text-sidebar-foreground/50">({b.n})</span></span>
                <span className="font-mono font-semibold text-sidebar-accent-foreground">{usdCompact(b.v)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_340px]">
        <Panel title="Recent pursuits" bodyClass="p-0" actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex flex-wrap rounded-2xl bg-secondary p-0.5">
              {[["", "All"], ["active", "Active"], ["awarded", "Awarded"], ["lost", "Lost"], ["archived", "Archived"]].map(([v, l]) => (
                <button key={l} onClick={() => setStatus(v)} className={cn("rounded-full px-1.5 sm:px-2.5 py-1 text-[11px] font-semibold transition-colors", status === v ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-primary")} data-testid={`filter-status-${l.toLowerCase()}`}>{l}</button>
              ))}
            </div>
            <NativeSelect className="h-8 w-[104px] rounded-full text-xs" value={state} onChange={(e) => setState(e.target.value)} options={[{ value: "", label: "All states" }, ...["OR", "WA", "CA"].map((v) => ({ value: v, label: v }))]} data-testid="select-filter-state" />
          </div>
        }>
          <div className="px-5 pb-2 text-[11.5px] text-muted-foreground">{filtered.length} shown{q ? ` matching "${q}"` : ""}</div>
          {pursuits.isLoading ? (
            <div className="p-5"><Rows n={6} h="h-12" /></div>
          ) : pursuits.isError ? (
            <div className="p-5"><ErrorState onRetry={() => pursuits.refetch()} /></div>
          ) : filtered.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={<FolderOpen className="h-5 w-5" />} title="No pursuits on the desk" body={q ? "Nothing matches that search. Try a code or client name." : "Open a pursuit to start a Class 5 or Class 4 draft."} action={<Button size="sm" className="rounded-full" onClick={() => setOpen(true)} data-testid="button-empty-new">Open pursuit</Button>} />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-y border-card-border bg-secondary/50 text-left">
                    {["Project", "Size", "Stage", "Total", ""].map((h) => (
                      <th key={h} className="px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground first:pl-5">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id} onClick={() => setLocation(`/pursuits/${p.id}`)} className="group cursor-pointer border-b border-card-border/70 transition-colors hover:bg-secondary/40" data-testid={`row-pursuit-${p.id}`}>
                      <td className="py-3 pl-5 pr-2">
                        <div className="font-mono text-[10px] text-grade-b">{p.code} · {p.locationState} · {p.jurisdiction}</div>
                        <Link href={`/pursuits/${p.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-primary hover:underline" data-testid={`link-pursuit-${p.id}`}>{p.name}</Link>
                        <div className="text-[11px] text-muted-foreground">{p.clientName} · {humanize(p.projectType)} · bid {dateShort(p.bidDate)}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs tabular-nums">
                        {num(p.gsf)} GSF<div className="mb-1 text-[10px] text-muted-foreground">{p.unitCount} units / {p.floorCount} fl</div>
                        {p.profileAClassWarning ? <Tag tone="signal">{classLabel(p.estimateClass)}</Tag> : <Tag>{classLabel(p.estimateClass)}</Tag>}
                      </td>
                      <td className="px-3 py-3"><StageBar stage={p.stage} /><div className="mt-1 text-[10px] text-muted-foreground">{s?.stageBreakdown.find((entry) => entry.stage === p.stage)?.label ?? stageLabel(p.stage)}</div></td>
                      <td className="px-3 py-3 text-right font-mono text-sm font-semibold tabular-nums text-primary">{usdCompact(p.estimatedTotal)}</td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-1 opacity-50 transition-opacity group-hover:opacity-100">
                          <button onClick={(e) => { e.stopPropagation(); setToDelete(p); }} className="rounded-full p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" data-testid={`button-delete-pursuit-${p.id}`} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                          <Link href={`/pursuits/${p.id}`} onClick={(e) => e.stopPropagation()} aria-label={`Open ${p.name}`} className="rounded-full p-1.5 text-primary transition-transform group-hover:translate-x-0.5" data-testid={`link-open-${p.id}`}><ArrowUpRight className="h-4 w-4" /></Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Upcoming bid deadlines" actions={<span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10.5px] font-semibold text-grade-b">{upcoming.length} ahead</span>}>
          {allActive.isLoading ? <Rows n={4} h="h-12" /> : upcoming.length === 0 ? (
            <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="Calendar is clear" body="No active pursuits have a future bid date." />
          ) : (
            <ul className="divide-y divide-card-border">
              {upcoming.map((p) => {
                const d = daysTo(p.bidDate!);
                return (
                  <li key={p.id}>
                    <Link href={`/pursuits/${p.id}`} className="group flex items-center gap-3 py-2.5" data-testid={`deadline-${p.id}`}>
                      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-secondary text-primary">
                        <span className="text-[9px] font-semibold uppercase">{new Date(p.bidDate!).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}</span>
                        <span className="font-display text-base leading-none">{new Date(p.bidDate!).getUTCDate()}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold text-primary group-hover:underline">{p.name}</div>
                        <div className="text-[11px] text-muted-foreground">{p.code} · {usdCompact(p.estimatedTotal)}</div>
                      </div>
                      <span className={cn("text-[11px] font-semibold", d <= 7 ? "text-destructive" : d <= 21 ? "text-grade-b" : "text-grade-a")}>{d === 0 ? "Today" : `${d}d`}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-[1fr_1fr_340px]">
        <Panel title="Stage breakdown">
          {summary.isLoading ? <Rows n={5} h="h-5" /> : (s?.stageBreakdown.length ?? 0) === 0 ? (
            <EmptyState title="No stages yet" />
          ) : (
            <div className="space-y-2.5">
              {s!.stageBreakdown.map((st) => (
                <div key={st.stage} className="grid grid-cols-[22px_1fr_28px] items-center gap-2 text-xs" data-testid={`stage-${st.stage}`}>
                  <span className="font-mono text-muted-foreground">{String(st.stage).padStart(2, "0")}</span>
                  <div>
                    <div className="mb-1 text-[11.5px]">{st.label}</div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-primary/8"><div className="h-full origin-left rounded-full bg-chart-2 transition-transform duration-700" style={{ transform: `scaleX(${st.count / maxStage})` }} /></div>
                  </div>
                  <span className="text-right font-mono font-semibold">{st.count}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
        <Panel title="Recent audit activity" actions={<Link href="/audit" className="text-[11px] font-semibold text-accent hover:underline" data-testid="link-audit-all">Full log</Link>}>
          {summary.isLoading ? <Rows n={5} h="h-10" /> : (s?.recentAuditEntries.length ?? 0) === 0 ? (
            <EmptyState title="Log is quiet" body="Actions taken in any pursuit will be chained here." />
          ) : (
            <ol className="relative space-y-3 border-l border-primary/15 pl-4">
              {s!.recentAuditEntries.slice(0, 6).map((e) => (
                <li key={e.id} className="relative" data-testid={`audit-entry-${e.id}`}>
                  <span className="absolute -left-[20.5px] top-1.5 h-2 w-2 rounded-full border-2 border-card bg-accent" />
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
        <section className="reveal flex flex-col rounded-2xl border border-accent/30 bg-[hsl(42_60%_92%)] p-5 shadow-sm lg:col-span-2 xl:col-span-1" data-testid="card-assistant">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sidebar-primary"><Sparkles className="h-4 w-4" /></span>
            <h2 className="font-display text-[17px] text-primary">Claude estimating assistant</h2>
          </div>
          <p className="mt-3 flex-1 text-[12.5px] leading-relaxed text-primary/75">Drafts Class 5 and Class 4 estimates, loads skills, and cites every number. Open a pursuit to brief it; nothing releases without named sign-off.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button className="rounded-full" size="sm" disabled={!upcoming[0] && !active[0]} onClick={() => { const t = upcoming[0] ?? active[0]; if (t) setLocation(`/pursuits/${t.id}`); }} data-testid="button-open-assistant">
              <MessageSquareText className="mr-1 h-3.5 w-3.5" /> {upcoming[0] ? `Brief on ${upcoming[0].code}` : "Open assistant"}
            </Button>
            <Button variant="outline" size="sm" className="rounded-full border-primary/25 bg-transparent" onClick={() => setOpen(true)} data-testid="button-new-pursuit-secondary"><Plus className="mr-1 h-3.5 w-3.5" /> New pursuit</Button>
          </div>
        </section>
      </div>

      <NewPursuitDialog open={open} onOpenChange={setOpen} />
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent className="rounded-lg">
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
