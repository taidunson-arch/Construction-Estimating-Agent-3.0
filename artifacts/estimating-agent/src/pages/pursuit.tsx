import { useState } from "react";
import { Link, useParams, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileSpreadsheet, FileText, AlertTriangle, ChevronRight } from "lucide-react";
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
import { EstimateTab } from "@/components/pursuit/estimate-tab";
import { CommercialTab } from "@/components/pursuit/commercial-tab";
import { AuditorTab } from "@/components/pursuit/auditor-tab";
import { GatesTab } from "@/components/pursuit/gates-tab";
import { usdCompact, num, humanize, classLabel, STAGES, dateShort } from "@/lib/format";
import { downloadFromApi } from "@/lib/download";

export default function PursuitPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const qc = useQueryClient();
  const { toast } = useToast();
  const search = useSearch();
  const [tab, setTab] = useState(() => {
    const requested = new URLSearchParams(search).get("tab");
    return requested && ["commercial", "audit", "gates"].includes(requested) ? requested : "estimate";
  });
  const p = useGetPursuit(id, { query: { enabled: !!id, queryKey: getGetPursuitQueryKey(id) } });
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
    return <EmptyState title="Pursuit not found" body="It may have been deleted or the link is stale." action={<Link href="/" className="text-sm font-semibold text-accent underline" data-testid="link-back-missing">Back to command center</Link>} />;

  const d = p.data;
  const warn = d.profileAClassWarning || ["class_3", "class_2", "class_1"].includes(d.estimateClass);
  const base = import.meta.env.BASE_URL;

  return (
    <div className="space-y-5">
      <div className="reveal">
        <Link href="/" className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-accent" data-testid="link-back"><ArrowLeft className="h-3 w-3" /> Command center</Link>
        <div className="mt-2 flex flex-col gap-4 border-b border-primary/20 pb-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-accent" data-testid="text-pursuit-code">{d.code}</span>
              <Tag>{humanize(d.projectType)}</Tag>
              <Tag>{d.locationState} · {d.jurisdiction}</Tag>
              <Tag tone={warn ? "signal" : "ink"}>{classLabel(d.estimateClass)}</Tag>
              <Tag>{humanize(d.deliveryMethod)}</Tag>
              <Tag>{humanize(d.laborMode)}</Tag>
            </div>
            <h1 className="mt-2 font-display text-3xl font-extrabold leading-none tracking-tight text-primary md:text-4xl" data-testid="text-pursuit-name">{d.name}</h1>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-muted-foreground">
              <span>{d.clientName}</span><span>{num(d.gsf)} GSF</span><span>{d.unitCount} units</span><span>{d.floorCount} floors</span><span>Bid {dateShort(d.bidDate)}</span><span>EOR {d.estimatorOfRecord}</span>
              {d.fundingSources.length > 0 && <span>Funding: {d.fundingSources.join(", ")}</span>}
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 lg:items-end">
            <div className="font-mono text-3xl font-semibold text-primary" data-testid="text-pursuit-total">{usdCompact(d.estimatedTotal)}</div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => downloadFromApi(`${base}api/pursuits/${id}/export/workbook`, `${d.code}_Estimate_Workbook.xlsx`)} data-testid="link-export-workbook"><FileSpreadsheet className="mr-1 h-3.5 w-3.5" />Workbook .xlsx</Button>
              <Button size="sm" variant="outline" onClick={() => downloadFromApi(`${base}api/pursuits/${id}/export/proposal`, `${d.code}_Basis_of_Estimate.md`)} data-testid="link-export-proposal"><FileText className="mr-1 h-3.5 w-3.5" />Basis of Estimate .md</Button>
            </div>
          </div>
        </div>
      </div>

      {warn && (
        <div className="hatch flex items-start gap-3 border-2 border-accent px-4 py-3 reveal" data-testid="banner-profile-a">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div className="text-sm">
            <b className="uppercase tracking-wide text-accent">Profile A class warning.</b> This pursuit is set to {classLabel(d.estimateClass)}. Profile A is validated for Class 5 and Class 4 conceptual estimates only. Treat outputs as unvalidated drafts and route through the estimator of record before any reliance.
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border border-card-border bg-card px-3 py-2 text-xs">
        <span className="label-caps">Stage</span>
        <div className="flex flex-wrap items-center">
          {STAGES.map((s, i) => (
            <button key={s} onClick={() => i !== d.stage && patch({ stage: i }, `Moved to ${s}`)} className={`flex items-center px-1.5 py-1 font-mono text-[10px] uppercase transition-colors ${i === d.stage ? "bg-primary text-primary-foreground" : i < d.stage ? "text-primary" : "text-muted-foreground hover:text-primary"}`} data-testid={`button-stage-${i}`}>
              {s}{i < STAGES.length - 1 && <ChevronRight className="ml-1 h-3 w-3 opacity-40" />}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <NativeSelect className="h-7 w-[130px] text-xs" value={d.goNoGoDecision} onChange={(e) => patch({ goNoGoDecision: e.target.value as PursuitUpdate["goNoGoDecision"] }, "Go/No-Go recorded")} options={[{ value: "pending", label: "Go/No-Go: pending" }, { value: "go", label: "Go" }, { value: "no_go", label: "No-Go" }]} data-testid="select-gonogo" />
          <NativeSelect className="h-7 w-[110px] text-xs" value={d.estimateClass} onChange={(e) => patch({ estimateClass: e.target.value as PursuitUpdate["estimateClass"] }, "Estimate class updated")} options={["class_5", "class_4", "class_3", "class_2", "class_1"].map((v) => ({ value: v, label: classLabel(v) }))} data-testid="select-pursuit-class" />
          <NativeSelect className="h-7 w-[110px] text-xs" value={d.status} onChange={(e) => patch({ status: e.target.value as PursuitUpdate["status"] }, "Status updated")} options={["active", "awarded", "lost", "archived"].map((v) => ({ value: v, label: humanize(v) }))} data-testid="select-pursuit-status" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 2xl:grid-cols-[420px_1fr] xl:grid-cols-[380px_1fr]">
        <div className="xl:sticky xl:top-6 xl:self-start"><ChatPanel pursuitId={id} /></div>
        <Tabs value={tab} onValueChange={setTab} className="min-w-0">
          <TabsList className="h-auto w-full justify-start gap-0 overflow-x-auto rounded-none border-b border-primary/20 bg-transparent p-0">
            {[["estimate", "01 Estimate"], ["commercial", "02 Commercial"], ["audit", "03 A10 Auditor"], ["gates", "04 Review Gates"]].map(([v, l]) => (
              <TabsTrigger key={v} value={v} className="rounded-none border-b-2 border-transparent px-4 py-2 font-mono text-[11px] uppercase tracking-wider data-[state=active]:border-accent data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none" data-testid={`tab-${v}`}>{l}</TabsTrigger>
            ))}
          </TabsList>
          <div className="pt-5">
            {(tab === "estimate" || tab === "commercial") && (est.isLoading ? <Rows n={6} h="h-16" /> : est.isError || !est.data ? <ErrorState onRetry={() => est.refetch()} /> : null)}
            <TabsContent value="estimate" className="mt-0">{est.data && <EstimateTab pursuitId={id} estimate={est.data} />}</TabsContent>
            <TabsContent value="commercial" className="mt-0">{est.data && <CommercialTab pursuitId={id} estimate={est.data} />}</TabsContent>
            <TabsContent value="audit" className="mt-0"><AuditorTab pursuitId={id} defaultApprover={d.principalApprover || d.estimatorOfRecord} /></TabsContent>
            <TabsContent value="gates" className="mt-0"><GatesTab pursuitId={id} eor={d.estimatorOfRecord} principal={d.principalApprover} /></TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  );
}
