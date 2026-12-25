import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileSpreadsheet, FileText, AlertTriangle } from "lucide-react";
import {
  useGetPursuit,
  getGetPursuitQueryKey,
  useUpdatePursuit,
  useGetPursuitEstimate,
  getGetPursuitEstimateQueryKey,
  getListPursuitsQueryKey,
  getGetDashboardSummaryQueryKey,
  type PursuitUpdate,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Tag, Rows, ErrorState, EmptyState, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { ChatPanel } from "@/components/pursuit/chat-panel";
import { codingQuery, fetchEditions, loadCodingChoice, saveCodingChoice, type CodingStandardChoice, type MfEditionInfo } from "@/lib/masterformat";
import { AllocationsTab } from "@/components/pursuit/allocations-tab";
import { HistoryAssistant } from "@/components/pursuit/history-assistant";
import { EstimateTab } from "@/components/pursuit/estimate-tab";
import { CommercialTab } from "@/components/pursuit/commercial-tab";
import { AuditorTab } from "@/components/pursuit/auditor-tab";
import { GatesTab } from "@/components/pursuit/gates-tab";
import { usdCompact, num, humanize, classLabel, STAGES, dateShort } from "@/lib/format";

const Takeoff=lazy(()=>import("@/components/takeoff/takeoff"));
const BidTab=lazy(()=>import("@/components/bids/bid-tab").then(m=>({default:m.BidTab})));
export default function PursuitPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    return requested && ["takeoff", "bids", "history", "allocations", "commercial", "audit", "gates"].includes(requested) ? requested : "estimate";
  });
  const [drawingOpened, openDrawing] = useState(tab === "takeoff");
  const [bidsOpened, openBids] = useState(tab === "bids");
  const [allocationsOpened, openAllocations] = useState(tab === "allocations");
  const p = useGetPursuit(id, { query: { enabled: !!id, queryKey: getGetPursuitQueryKey(id) } });
  const [coding, setCoding] = useState<CodingStandardChoice>(() => loadCodingChoice());
  const [editions, setEditions] = useState<MfEditionInfo[]>([]);
  useEffect(() => { fetchEditions().then(setEditions).catch(() => setEditions([])); }, []);
  const est = useGetPursuitEstimate(id, { query: { enabled: !!id, queryKey: getGetPursuitEstimateQueryKey(id) } });
  const upd = useUpdatePursuit();

  const patch = (data: PursuitUpdate, msg: string) =>
    upd.mutate({ id, data }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetPursuitQueryKey(id) });
        qc.invalidateQueries({ queryKey: getListPursuitsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        toast({ title: msg });
      },
      onError: (e) => toast({ title: "Update failed", description: errMsg(e), variant: "destructive" }),
    });

  if (p.isLoading) return <div className="space-y-4"><Rows n={1} h="h-24" /><Rows n={6} h="h-16" /></div>;
  if (p.isError || !p.data)
    return <EmptyState title="Pursuit not found" body="It may have been deleted or the link is stale." action={<Link href="/" className="text-sm font-semibold text-primary underline decoration-accent/60 underline-offset-2" data-testid="link-back-missing">Back to the overview</Link>} />;

  const d = p.data;
  const warn = d.profileAClassWarning || ["class_3", "class_2", "class_1"].includes(d.estimateClass);
  const base = import.meta.env.BASE_URL;
  const codingOptions = [{ value: "csi", label: "Coded by CSI division" }, ...editions.map((e) => ({ value: `masterformat:${e.id}`, label: e.loaded ? `Coded by ${e.label}` : `${e.label} (list not loaded)` }))];
  const chooseCoding = (v: string) => { const c = v as CodingStandardChoice; setCoding(c); saveCodingChoice(c); };
  const codingLoaded = coding === "csi" || editions.some((e) => `masterformat:${e.id}` === coding && e.loaded);
  const exportQs = codingLoaded ? codingQuery(coding) : "";

  return (
    <div className="space-y-5">
      <div className="reveal">
        <Link href="/" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-primary" data-testid="link-back"><ArrowLeft className="h-3.5 w-3.5" /> Overview</Link>
        <div className="mt-3 flex flex-col gap-5 border-b border-primary/20 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[70ch]">
            <div className="font-mono text-[12px] text-muted-foreground" data-testid="text-pursuit-code">{d.code}</div>
            <h1 className="mt-1 font-display text-[2rem] leading-[1.05] tracking-tight text-primary md:text-[2.5rem]" data-testid="text-pursuit-name">{d.name}</h1>
            <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
              {d.clientName}. {d.jurisdiction}, {d.locationState}. {num(d.gsf)} GSF, {num(d.unitCount)} units, {d.floorCount} floors. Bid {dateShort(d.bidDate)}. Estimator of Record {d.estimatorOfRecord}.
              {d.fundingSources.length > 0 && <> Funded by {d.fundingSources.join(", ")}.</>}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Tag tone={warn ? "signal" : "ink"}>{classLabel(d.estimateClass)}</Tag>
              <Tag>{humanize(d.projectType)}</Tag>
              <Tag>{humanize(d.deliveryMethod)}</Tag>
              <Tag>{humanize(d.laborMode)}</Tag>
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 lg:items-end">
            <div className="font-display text-[2.25rem] leading-none tabular-nums text-primary" data-testid="text-pursuit-total">{usdCompact(d.estimatedTotal)}</div>
            <div className="text-[12px] text-muted-foreground">selected scenario selling price</div>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline"><a href={`${base}api/pursuits/${id}/export/workbook${exportQs}`} download data-testid="link-export-workbook"><FileSpreadsheet className="mr-1 h-3.5 w-3.5" />Workbook .xlsx</a></Button>
              <Button asChild size="sm" variant="outline"><a href={`${base}api/pursuits/${id}/export/proposal${exportQs}`} download data-testid="link-export-proposal"><FileText className="mr-1 h-3.5 w-3.5" />Basis of Estimate .md</a></Button>
              <NativeSelect className="h-8 w-auto text-xs" value={coding} onChange={(e) => chooseCoding(e.target.value)} options={codingOptions} aria-label="Coding standard for exports" data-testid="select-coding-standard" />
            </div>
          </div>
        </div>
      </div>

      {warn && (
        <div className="hatch flex items-start gap-3 rounded-xl border border-accent px-4 py-3 reveal" data-testid="banner-profile-a">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div className="text-sm">
            <b className="font-semibold text-accent">Outside Profile A.</b> This pursuit is set to {classLabel(d.estimateClass)}. Profile A is validated for Class 5 and Class 4 conceptual estimates only. Treat outputs as unvalidated drafts and route through the estimator of record before any reliance.
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-card-border bg-card px-3 py-2 text-xs">
        <span className="label-caps">Stage</span>
        <ol className="flex flex-wrap items-center gap-1">
          {STAGES.map((s, i) => (
            <li key={s}>
              <button onClick={() => i !== d.stage && patch({ stage: i }, `Moved to ${s}`)} aria-current={i === d.stage ? "step" : undefined} className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] transition-colors ${i === d.stage ? "bg-primary font-semibold text-primary-foreground" : i < d.stage ? "text-primary hover:bg-secondary" : "text-muted-foreground hover:bg-secondary hover:text-primary"}`} data-testid={`button-stage-${i}`}>
                <span className={`tabular-nums ${i === d.stage ? "text-sidebar-primary" : "text-muted-foreground/70"}`}>{i}</span>{s}
              </button>
            </li>
          ))}
        </ol>
        <div className="ml-auto flex flex-wrap gap-2">
          <NativeSelect className="h-7 w-[130px] text-xs" value={d.goNoGoDecision} onChange={(e) => patch({ goNoGoDecision: e.target.value as PursuitUpdate["goNoGoDecision"] }, "Go/No-Go recorded")} options={[{ value: "pending", label: "Go/No-Go: pending" }, { value: "go", label: "Go" }, { value: "no_go", label: "No-Go" }]} data-testid="select-gonogo" />
          <NativeSelect className="h-7 w-[110px] text-xs" value={d.estimateClass} onChange={(e) => patch({ estimateClass: e.target.value as PursuitUpdate["estimateClass"] }, "Estimate class updated")} options={["class_5", "class_4", "class_3", "class_2", "class_1"].map((v) => ({ value: v, label: classLabel(v) }))} data-testid="select-pursuit-class" />
          <NativeSelect className="h-7 w-[110px] text-xs" value={d.status} onChange={(e) => patch({ status: e.target.value as PursuitUpdate["status"] }, "Status updated")} options={["active", "awarded", "lost", "archived"].map((v) => ({ value: v, label: humanize(v) }))} data-testid="select-pursuit-status" />
        </div>
      </div>

      <div className={tab==="takeoff"?"block":"grid grid-cols-1 gap-5 2xl:grid-cols-[420px_1fr] xl:grid-cols-[380px_1fr]"}>
        <div hidden={tab==="takeoff"} className="xl:sticky xl:top-6 xl:self-start"><ChatPanel pursuitId={id} /></div>
        <Tabs value={tab} onValueChange={v=>{ if(v==="takeoff")openDrawing(true); if(v==="bids") openBids(true); if(v==="allocations") openAllocations(true); setTab(v); }} className="min-w-0">
          <TabsList className="h-auto w-full justify-start gap-0 overflow-x-auto rounded-none border-b border-primary/20 bg-transparent p-0">
            {[["estimate", "Estimate"], ["takeoff", "Takeoff"], ["bids", "Bid leveling"], ["history", "History assistant"], ["allocations", "Allocations"], ["commercial", "Commercial"], ["audit", "A10 audit"], ["gates", "Review gates"]].map(([v, l]) => (
              <TabsTrigger key={v} value={v} className="rounded-none border-b-2 border-transparent px-2.5 py-2.5 text-[13px] font-medium text-muted-foreground data-[state=active]:border-accent data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-none" data-testid={`tab-${v}`}>{l}</TabsTrigger>
            ))}
          </TabsList>
          <div className="pt-5">
            {(tab === "estimate" || tab === "commercial") && (est.isLoading ? <Rows n={6} h="h-16" /> : est.isError || !est.data ? <ErrorState onRetry={() => est.refetch()} /> : null)}
            <TabsContent value="estimate" className="mt-0">{est.data && <EstimateTab pursuitId={id} estimate={est.data} />}</TabsContent>
            {drawingOpened && <TabsContent forceMount value="takeoff" className="mt-0 data-[state=inactive]:hidden"><Suspense fallback={<Rows n={4} h="h-24"/>}>{est.data?<Takeoff key={id} p={d} estimate={est.data}/>:est.isError?<ErrorState onRetry={()=>est.refetch()}/>:<Rows n={4} h="h-24"/>}</Suspense></TabsContent>}
            {bidsOpened && <TabsContent forceMount value="bids" className="mt-0 data-[state=inactive]:hidden"><Suspense fallback={<Rows n={3} h="h-24"/>}><BidTab id={id} key={id} people={Array.from(new Set([d.estimatorOfRecord,d.principalApprover].filter(Boolean)))}/></Suspense></TabsContent>}
            <TabsContent value="history" className="mt-0"><HistoryAssistant key={id} id={id} type={humanize(d.projectType)} area={d.gsf} showEstimate={()=>setTab("estimate")}/></TabsContent>
            {allocationsOpened && <TabsContent forceMount value="allocations" className="mt-0 data-[state=inactive]:hidden"><AllocationsTab key={id} id={id} /></TabsContent>}
            <TabsContent value="commercial" className="mt-0">{est.data && <CommercialTab pursuitId={id} estimate={est.data} />}</TabsContent>
            <TabsContent value="audit" className="mt-0"><AuditorTab pursuitId={id} defaultApprover={d.principalApprover || d.estimatorOfRecord} /></TabsContent>
            <TabsContent value="gates" className="mt-0"><GatesTab pursuitId={id} eor={d.estimatorOfRecord} principal={d.principalApprover} /></TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  );
}
