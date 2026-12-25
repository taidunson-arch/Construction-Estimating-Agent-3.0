import {auditDescription} from "@/lib/validation-summary";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search, ArrowUpRight, FolderOpen, Trash2, MessageSquareText } from "lucide-react";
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
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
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


// ---------- Desk helpers ----------

const HORIZON_DAYS = 90;
const DAY_MS = 86_400_000;
const TYPE_ORDER = ["multifamily", "mixed_use", "adaptive_reuse", "substantial_rehab"];
const TYPE_FILL = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4"];

function todayKey() {
  return new Date().toLocaleDateString("sv-SE");
}
function daysBetween(fromKey: string, toKey: string) {
  return Math.round((Date.parse(toKey.slice(0, 10)) - Date.parse(fromKey)) / DAY_MS);
}
function plural(n: number, one: string, many = `${one}s`) {
  return `${num(n)} ${n === 1 ? one : many}`;
}
function dueTone(days: number): "soon" | "near" | "later" {
  return days <= 7 ? "soon" : days <= 21 ? "near" : "later";
}

// ---------- Bid calendar ----------

type Marker = { p: Pursuit; day: number; x: number; lane: number; tone: ReturnType<typeof dueTone> };

function layoutMarkers(active: Pursuit[], today: string): Marker[] {
  const dated = active
    .filter((p) => p.bidDate)
    .map((p) => ({ p, day: daysBetween(today, p.bidDate!) }))
    .filter((m) => m.day >= 0 && m.day <= HORIZON_DAYS)
    .sort((a, b) => a.day - b.day || b.p.estimatedTotal - a.p.estimatedTotal);
  const laneLastX: number[] = [];
  return dated.map((m) => {
    const x = (m.day / HORIZON_DAYS) * 100;
    let lane = laneLastX.findIndex((lx) => Math.min(x, 69) - Math.min(lx, 69) >= 32);
    if (lane === -1) lane = laneLastX.length;
    laneLastX[lane] = x;
    return { ...m, x, lane, tone: dueTone(m.day) };
  });
}

function BidCalendar({ active, today }: { active: Pursuit[]; today: string }) {
  const markers = useMemo(() => layoutMarkers(active, today), [active, today]);
  const lanes = Math.max(1, ...markers.map((m) => m.lane + 1));
  const unscheduled = active.filter((p) => !p.bidDate).length;
  const past = active.filter((p) => p.bidDate && daysBetween(today, p.bidDate) < 0).length;
  const beyond = active.filter((p) => p.bidDate && daysBetween(today, p.bidDate) > HORIZON_DAYS).length;

  const start = new Date(`${today}T12:00:00`);
  const monthStarts: { x: number; label: string }[] = [];
  for (let d = 0; d <= HORIZON_DAYS; d++) {
    const dt = new Date(start.getTime() + d * DAY_MS);
    if (d === 0 || dt.getDate() === 1) monthStarts.push({ x: (d / HORIZON_DAYS) * 100, label: dt.toLocaleDateString("en-US", { month: "long" }) });
  }
  // Drop a month label that would sit on top of the next one.
  const months = monthStarts.filter((m, i) => i === monthStarts.length - 1 || monthStarts[i + 1].x - m.x >= 12);
  const weeks = Array.from({ length: Math.floor(HORIZON_DAYS / 7) + 1 }, (_, i) => (i * 7 / HORIZON_DAYS) * 100);
  const laneH = 58;
  const toneDot = { soon: "bg-destructive", near: "bg-accent", later: "bg-primary" };
  const toneText = { soon: "text-destructive", near: "text-accent", later: "text-primary" };

  return (
    <div data-testid="chart-pipeline-trend">
      {/* Narrow screens: the same bids as a list */}
      <ol className="divide-y divide-card-border sm:hidden">
        {markers.length === 0 && <li className="py-2 text-[13px] text-muted-foreground">No active pursuit bids in the next {HORIZON_DAYS} days.</li>}
        {markers.map((m) => (
          <li key={m.p.id}>
            <Link href={`/pursuits/${m.p.id}`} className="flex items-center gap-3 py-2.5">
              <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", toneDot[m.tone])} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-primary">{m.p.name}</span>
                <span className="block text-[11.5px] text-muted-foreground">{m.p.code}, {usdCompact(m.p.estimatedTotal)}</span>
              </span>
              <span className={cn("whitespace-nowrap text-[12px] tabular-nums", toneText[m.tone])}>{m.day === 0 ? "today" : m.day === 1 ? "tomorrow" : `${m.day} days`}</span>
            </Link>
          </li>
        ))}
      </ol>
      <div className="relative hidden sm:block" style={{ height: lanes * laneH + 44 }}>
        {/* month labels */}
        {months.map((m, i) => (
          <div key={i} className="absolute top-0 border-l border-primary/30 pl-1.5 font-display text-[13px] leading-none text-primary" style={{ left: `${m.x}%` }}>{m.label}</div>
        ))}
        {/* ruled baseline with week ticks */}
        <div className="absolute inset-x-0 top-[22px] h-px bg-primary/30" />
        {weeks.map((x, i) => (
          <div key={i} className="absolute top-[22px] h-1.5 w-px bg-primary/30" style={{ left: `${x}%` }} />
        ))}
        <div className="absolute right-0 top-[30px] text-[10.5px] text-muted-foreground">{HORIZON_DAYS} days</div>
        <div className="absolute left-0 top-[30px] text-[10.5px] text-muted-foreground">Today</div>
        {/* markers */}
        {markers.map((m) => (
          <Tooltip key={m.p.id}>
            <TooltipTrigger asChild>
              <Link
                href={`/pursuits/${m.p.id}`}
                data-testid={`deadline-${m.p.id}`}
                className="group absolute flex flex-col items-start focus-visible:outline-none"
                style={{ left: `${Math.min(m.x,69)}%`, width: "31%", top: 46 + m.lane * laneH }}
              >
                <span className="flex items-center gap-1.5">
                  <span style={{left:`${(m.x-Math.min(m.x,69))*100/31}%`}} className={cn("absolute -top-2 h-2 w-2 -translate-x-1/2 rounded-full ring-2 ring-card", toneDot[m.tone])} />
                  <span className="font-mono text-[11px] font-semibold text-primary group-hover:underline group-focus-visible:underline">{m.p.code}</span>
                </span>
                <span className="mt-0.5 max-w-full truncate text-[11.5px] leading-tight text-foreground">{m.p.name}</span>
                <span className={cn("max-w-full truncate text-[11px] tabular-nums", toneText[m.tone])}>
                  {m.day === 0 ? "Bids today" : m.day === 1 ? "Bids tomorrow" : `Bids in ${m.day} days`} <span className="text-muted-foreground">{usdCompact(m.p.estimatedTotal)}</span>
                </span>
              </Link>
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-[260px] text-[12px] leading-snug">
              <div className="font-semibold">{m.p.name}</div>
              <div>{m.p.clientName}, {m.p.jurisdiction} {m.p.locationState}</div>
              <div>Bid {dateShort(m.p.bidDate)}. {classLabel(m.p.estimateClass)} at {usd(m.p.estimatedTotal)}. Stage {m.p.stage}, {stageLabel(m.p.stage)}.</div>
            </TooltipContent>
          </Tooltip>
        ))}
        {markers.length === 0 && (
          <div className="absolute inset-x-0 top-[46px] text-[13px] text-muted-foreground">No active pursuit bids in the next {HORIZON_DAYS} days.</div>
        )}
      </div>
      <p className="mt-3 text-[11.5px] text-muted-foreground">
        {[
          beyond ? `${plural(beyond, "pursuit")} bid${beyond === 1 ? "s" : ""} beyond ${HORIZON_DAYS} days` : "",
          unscheduled ? `${plural(unscheduled, "pursuit")} without a bid date` : "",
          past ? `${plural(past, "pursuit")} past the bid date and still active` : "",
        ].filter(Boolean).join(". ") || "Every active pursuit bids inside this window."}{(beyond || unscheduled || past) ? "." : ""}
        {" "}Red inside a week, gold inside three.
      </p>
    </div>
  );
}

// ---------- Pipeline by type (segmented bar) ----------

function TypeBar({ active }: { active: Pursuit[] }) {
  const rows = TYPE_ORDER.map((t, i) => {
    const ps = active.filter((p) => p.projectType === t);
    return { t, i, label: humanize(t), v: ps.reduce((a, p) => a + p.estimatedTotal, 0), n: ps.length };
  }).filter((r) => r.n > 0);
  const total = rows.reduce((a, r) => a + r.v, 0);
  if (!rows.length) return null;
  return (
    <div data-testid="card-by-type">
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-sm">
        {rows.map((r) => (
          <Tooltip key={r.t}>
            <TooltipTrigger asChild>
              <span className={cn("block h-full", TYPE_FILL[r.i])} style={{ width: `${total ? (r.v / total) * 100 : 0}%` }} data-testid={`type-${r.t}`} />
            </TooltipTrigger>
            <TooltipContent className="text-[12px]">{r.label}: {usd(r.v)} across {plural(r.n, "pursuit")}</TooltipContent>
          </Tooltip>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12px]">
        {rows.map((r) => (
          <li key={r.t} className="flex items-center gap-1.5">
            <span className={cn("h-2 w-3 rounded-sm", TYPE_FILL[r.i])} />
            <span>{r.label}</span>
            <span className="tabular-nums text-muted-foreground">{usdCompact(r.v)}, {r.n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Stage track ----------

const STAGE_COUNT = 10;
function StageTrack({ stage }: { stage: number }) {
  return (
    <div className="flex gap-[2px]" aria-label={`Stage ${stage}, ${stageLabel(stage)}`}>
      {Array.from({ length: STAGE_COUNT }).map((_, i) => (
        <span key={i} className={cn("h-[7px] w-[7px] rounded-[1.5px]", i < stage ? "bg-primary/55" : i === stage ? "bg-accent" : "bg-primary/10")} />
      ))}
    </div>
  );
}

// ---------- Page ----------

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
  const today = todayKey();

  const filtered = useMemo(() => {
    const list = pursuits.data ?? [];
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((p) => [p.name, p.code, p.clientName, p.jurisdiction].some((x) => x.toLowerCase().includes(s)));
  }, [pursuits.data, q]);
  const shownTotal = filtered.reduce((a, p) => a + p.estimatedTotal, 0);

  const active = useMemo(() => allActive.data ?? [], [allActive.data]);
  const upcoming = useMemo(
    () => active.filter((p) => p.bidDate && daysBetween(today, p.bidDate) >= 0).sort((a, b) => a.bidDate!.localeCompare(b.bidDate!)),
    [active, today],
  );
  const next = upcoming[0];
  const nextDays = next ? daysBetween(today, next.bidDate!) : null;

  const s = summary.data;
  const waiting = s ? s.pendingGatesCount + s.auditBlockersCount : 0;
  const maxStage = Math.max(1, ...(s?.stageBreakdown.map((x) => x.count) ?? [1]));
  const todayLong = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

  return (
    <div className="space-y-7">
      {/* Desk header: date, a written status line, actions */}
      <header className="reveal grid gap-5 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-start">
        <div className="max-w-[62ch]">
          <div className="text-[13px] text-muted-foreground" data-testid="text-today">{todayLong}</div>
          <h1 className="mt-1 font-display text-[2rem] leading-[1.05] tracking-tight text-primary md:text-[2.5rem]">On the desk</h1>
          {summary.isError ? (
            <div className="mt-4"><ErrorState onRetry={() => summary.refetch()} /></div>
          ) : summary.isLoading || !s ? (
            <div className="mt-4"><Rows n={2} h="h-6" /></div>
          ) : (
            <p className="mt-3 text-[17px] leading-relaxed text-foreground/90">
              <strong className="font-semibold text-primary" data-testid="kpi-active">{plural(s.activePursuitsCount, "active pursuit")}</strong>
              {" "}worth{" "}
              <strong className="font-semibold text-primary tabular-nums" data-testid="kpi-pipeline">{usdCompact(s.totalPipelineValue)}</strong>
              {s.activePursuitsCount === 1 ? " is" : " are"} in progress.{" "}
              {waiting ? (
                <>
                  <strong className="font-semibold text-accent" data-testid="kpi-gates">{plural(waiting, "item")}</strong>
                  {" "}{waiting === 1 ? "waits" : "wait"} on a named human: {plural(s.pendingGatesCount, "review gate")} and {plural(s.auditBlockersCount, "release-blocking audit finding")}.
                </>
              ) : (
                <span data-testid="kpi-gates">Nothing waits on a human sign-off.</span>
              )}
              {" "}
              {next ? (
                <>Next bid is <Link href={`/pursuits/${next.id}`} className="font-semibold text-primary underline decoration-accent/60 underline-offset-2">{next.code}</Link>{nextDays === 0 ? " today" : nextDays === 1 ? " tomorrow" : ` in ${nextDays} days`}.</>
              ) : (
                <>No active pursuit has a bid date.</>
              )}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 xl:pt-7">
          <div className="relative flex-1 md:w-[280px] md:flex-none">
            <Search className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a pursuit" className="h-10 rounded-full border-card-border bg-card pl-9 text-sm shadow-sm" data-testid="input-search-pursuits" />
          </div>
          <Button onClick={() => setOpen(true)} className="h-10 rounded-full px-4 shadow-sm" data-testid="button-new-pursuit"><Plus className="mr-1 h-4 w-4" /> New pursuit</Button>
        </div>
      </header>

      {/* Calendar and the decision queue */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Panel title="Bid calendar" actions={<span className="text-[11.5px] text-muted-foreground">{plural(upcoming.length, "bid")} ahead</span>}>
          {allActive.isLoading ? <Rows n={1} h="h-[180px]" /> : allActive.isError ? <ErrorState onRetry={() => allActive.refetch()} /> : (
            <>
              <BidCalendar active={active} today={today} />
              <div className="mt-5 border-t border-card-border pt-4">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h3 className="text-[13px] font-semibold text-primary">Active pipeline by project type</h3>
                  <span className="text-[11.5px] text-muted-foreground">current estimate totals</span>
                </div>
                {active.length ? <TypeBar active={active} /> : <p className="text-[12.5px] text-muted-foreground">Open a pursuit and the pipeline fills in here.</p>}
              </div>
            </>
          )}
        </Panel>

        <section className="reveal flex flex-col rounded-2xl bg-sidebar p-6 text-sidebar-foreground shadow-md" aria-labelledby="decision-heading">
          <h2 id="decision-heading" className="font-display text-[19px] leading-tight text-sidebar-accent-foreground">Waiting on a named human</h2>
          <p className="mt-1 text-[12px] text-sidebar-foreground/60">The agent drafts. Only these sign-offs move a bid.</p>
          {summary.isLoading || !s ? (
            <div className="mt-5 h-[150px] animate-pulse rounded-xl bg-sidebar-accent" />
          ) : summary.isError ? (
            <p className="mt-5 text-[13px]">Summary did not load.</p>
          ) : (
            <>
              <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4">
                <div>
                  <dd className={cn("font-display text-[2.6rem] leading-none tabular-nums", s.pendingGatesCount ? "text-sidebar-primary" : "text-sidebar-accent-foreground")}>{num(s.pendingGatesCount)}</dd>
                  <dt className="mt-1.5 text-[12.5px] leading-snug text-sidebar-foreground/80">review {s.pendingGatesCount === 1 ? "gate" : "gates"} pending approval</dt>
                </div>
                <div>
                  <dd className={cn("font-display text-[2.6rem] leading-none tabular-nums", s.auditBlockersCount ? "text-[hsl(14_70%_70%)]" : "text-sidebar-accent-foreground")}>{num(s.auditBlockersCount)}</dd>
                  <dt className="mt-1.5 text-[12.5px] leading-snug text-sidebar-foreground/80">audit {s.auditBlockersCount === 1 ? "finding blocks" : "findings block"} release</dt>
                </div>
              </dl>
              <ul className="mt-5 space-y-2 border-t border-sidebar-border pt-4 text-[13px]">
                <li className="flex items-center justify-between gap-3" data-testid="kpi-chain">
                  <span className="text-sidebar-foreground/80">Audit hash chain</span>
                  <span className={cn("font-semibold", s.hashChainValid ? "text-sidebar-accent-foreground" : "text-[hsl(14_70%_70%)]")}>{s.hashChainValid ? "Intact" : "Broken"}</span>
                </li>
                <li className="flex items-center justify-between gap-3" data-testid="kpi-backtest">
                  <span className="text-sidebar-foreground/80">Golden replay · 80% required</span>
                  <span className={cn("font-semibold tabular-nums", (s.backtestPassRatePct??0) >= 80 ? "text-sidebar-accent-foreground" : "text-[hsl(14_70%_70%)]")}>{s.backtestPassRatePct==null?"Incomplete":pct(s.backtestPassRatePct)}</span>
                </li>
              </ul>
            </>
          )}
          <div className="mt-auto flex flex-wrap gap-2 pt-6">
            <Button
              size="sm"
              className="rounded-full bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90"
              disabled={!next && !active[0]}
              onClick={() => { const t = next ?? active[0]; if (t) setLocation(`/pursuits/${t.id}`); }}
              data-testid="button-open-assistant"
            >
              <MessageSquareText className="mr-1 h-3.5 w-3.5" /> {next ? `Open ${next.code}` : "Open a pursuit"}
            </Button>
            <Link href="/audit" className="inline-flex h-8 items-center rounded-full border border-sidebar-border px-3 text-[12px] font-semibold text-sidebar-accent-foreground hover:bg-sidebar-accent" data-testid="link-audit-all">Audit log</Link>
          </div>
        </section>
      </div>

      {/* Pursuit ledger */}
      <Panel title="Pursuit ledger" bodyClass="p-0" actions={
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex flex-wrap rounded-full bg-secondary p-0.5">
            {[["", "All"], ["active", "Active"], ["awarded", "Awarded"], ["lost", "Lost"], ["archived", "Archived"]].map(([v, l]) => (
              <button key={l} onClick={() => setStatus(v)} className={cn("rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors", status === v ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-primary")} data-testid={`filter-status-${l.toLowerCase()}`}>{l}</button>
            ))}
          </div>
          <NativeSelect className="h-8 w-[108px] rounded-full text-xs" value={state} onChange={(e) => setState(e.target.value)} options={[{ value: "", label: "All states" }, ...["OR", "WA", "CA"].map((v) => ({ value: v, label: v }))]} data-testid="select-filter-state" />
        </div>
      }>
        {pursuits.isLoading ? (
          <div className="p-5"><Rows n={6} h="h-12" /></div>
        ) : pursuits.isError ? (
          <div className="p-5"><ErrorState onRetry={() => pursuits.refetch()} /></div>
        ) : filtered.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={<FolderOpen className="h-5 w-5" />} title={q ? "Nothing matches that search" : "No pursuits in this view"} body={q ? "Try a pursuit code, client, or jurisdiction." : "Open a pursuit to start a Class 5 or Class 4 draft."} action={<Button size="sm" className="rounded-full" onClick={() => setOpen(true)} data-testid="button-empty-new">Open pursuit</Button>} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-y border-card-border text-left text-[12px] font-semibold text-muted-foreground">
                  <th className="min-w-[240px] py-2 pl-5 pr-3 font-semibold">Pursuit</th>
                  <th className="px-3 py-2 font-semibold">Class</th>
                  <th className="px-3 py-2 font-semibold">Size</th>
                  <th className="px-3 py-2 font-semibold">Stage</th>
                  <th className="px-3 py-2 font-semibold">Bid date</th>
                  <th className="px-3 py-2 text-right font-semibold">Estimate</th>
                  <th className="w-20 px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const d = p.bidDate ? daysBetween(today, p.bidDate) : null;
                  return (
                    <tr key={p.id} onClick={() => setLocation(`/pursuits/${p.id}`)} className="group cursor-pointer border-b border-card-border/70 align-top transition-colors hover:bg-secondary/40" data-testid={`row-pursuit-${p.id}`}>
                      <td className="py-3 pl-5 pr-3">
                        <div className="font-mono text-[11px] text-muted-foreground">{p.code}</div>
                        <Link href={`/pursuits/${p.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-primary hover:underline" data-testid={`link-pursuit-${p.id}`}>{p.name}</Link>
                        <div className="text-[11.5px] text-muted-foreground">{p.clientName}. {p.jurisdiction}, {p.locationState}. {humanize(p.projectType)}.</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        {p.profileAClassWarning ? <Tag tone="signal">{classLabel(p.estimateClass)}</Tag> : <Tag>{classLabel(p.estimateClass)}</Tag>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-[12.5px] tabular-nums">
                        <div>{num(p.gsf)} GSF</div>
                        <div className="text-[11px] text-muted-foreground">{num(p.unitCount)} units, {p.floorCount} floors</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <StageTrack stage={p.stage} />
                        <div className="mt-1 text-[11px] text-muted-foreground">{p.stage}. {s?.stageBreakdown.find((e) => e.stage === p.stage)?.label ?? stageLabel(p.stage)}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-[12.5px] tabular-nums">
                        <div>{dateShort(p.bidDate)}</div>
                        {d != null && (
                          <div className={cn("text-[11px]", d < 0 ? "text-muted-foreground" : dueTone(d) === "soon" ? "text-destructive" : dueTone(d) === "near" ? "text-accent" : "text-muted-foreground")}>
                            {d < 0 ? `${Math.abs(d)} days ago` : d === 0 ? "today" : `in ${d} days`}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[13px] font-semibold tabular-nums text-primary">{usdCompact(p.estimatedTotal)}</td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-1 opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                          <button onClick={(e) => { e.stopPropagation(); setToDelete(p); }} className="rounded-full p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" data-testid={`button-delete-pursuit-${p.id}`} aria-label={`Delete ${p.code}`}><Trash2 className="h-3.5 w-3.5" /></button>
                          <Link href={`/pursuits/${p.id}`} onClick={(e) => e.stopPropagation()} aria-label={`Open ${p.name}`} className="rounded-full p-1.5 text-primary" data-testid={`link-open-${p.id}`}><ArrowUpRight className="h-4 w-4" /></Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="text-[12.5px]">
                  <td className="py-3 pl-5 pr-3 text-muted-foreground" colSpan={5}>{plural(filtered.length, "pursuit")} shown{q ? ` matching "${q}"` : ""}{status ? `, ${status}` : ""}{state ? `, ${state}` : ""}</td>
                  <td className="px-3 py-3 text-right font-mono text-[13px] font-semibold tabular-nums text-primary">{usdCompact(shownTotal)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      {/* Stages and the audit ledger */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel title="Where active pursuits sit">
          {summary.isLoading ? <Rows n={5} h="h-5" /> : (s?.stageBreakdown.length ?? 0) === 0 ? (
            <EmptyState title="No stages yet" />
          ) : (
            <ol className="space-y-2">
              {s!.stageBreakdown.map((st) => (
                <li key={st.stage} className="grid grid-cols-[20px_1fr_28px] items-center gap-3 text-[12.5px]" data-testid={`stage-${st.stage}`}>
                  <span className="tabular-nums text-muted-foreground">{st.stage}</span>
                  <div>
                    <div className="mb-1 flex items-baseline justify-between"><span>{st.label}</span></div>
                    <div className="h-[7px] overflow-hidden rounded-[2px] bg-primary/8"><div className="h-full rounded-[2px] bg-primary/70" style={{ width: `${(st.count / maxStage) * 100}%` }} /></div>
                  </div>
                  <span className="text-right font-semibold tabular-nums">{st.count}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Audit ledger" actions={<Link href="/audit" className="text-[12px] font-semibold text-primary underline decoration-accent/60 underline-offset-2">Full log</Link>}>
          {summary.isLoading ? <Rows n={5} h="h-10" /> : (s?.recentAuditEntries.length ?? 0) === 0 ? (
            <EmptyState title="The ledger is empty" body="Every action taken in a pursuit is chained here with its hash." />
          ) : (
            <ol className="divide-y divide-card-border">
              {s!.recentAuditEntries.slice(0, 7).map((e) => (
                <li key={e.id} className="grid grid-cols-[112px_minmax(0,1fr)] gap-3 py-2 text-[12.5px]" data-testid={`audit-entry-${e.id}`}>
                  <span className="tabular-nums text-muted-foreground">{dateTime(e.createdAt)}</span>
                  <span className="min-w-0">
                    <span className="font-semibold text-primary">{humanize(e.action)}</span>
                    <span className="text-muted-foreground"> by {e.actor}. </span>
                    <span className="line-clamp-2 text-foreground/85">{auditDescription(e)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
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
