import {normalizeCode} from "@workspace/masterformat";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Cpu, Layers } from "lucide-react";
import {
  useGetHistoricalAdvice,
  useCreateEstimateItem,
  useUpdateEstimateItem,
  useDeleteEstimateItem,
  useGenerateParametricEstimate,
  getGetPursuitEstimateQueryKey,
  getGetPursuitQueryKey,
  type PursuitEstimate,
  type EstimateLineItem,
  type EstimateItemInput,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Panel, GradeChip, Tag, EmptyState, Field, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { usd, usdCompact, num, pct, dateShort } from "@/lib/format";
import { divisionFromLabel, lookupCode, officialDivisionLabel, searchSections, type MfClassification, type MfSection } from "@/lib/masterformat";
import { cn } from "@/lib/utils";

/** Live MasterFormat check for the code field: a status line for a number, or matching sections for words. */
function CodeAssist({ code, onPick }: { code: string; onPick: (s: MfSection) => void }) {
  const [cls, setCls] = useState<MfClassification | null>(null);
  const [hits, setHits] = useState<MfSection[]>([]);
  const [busy, setBusy] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => {
    ctrl.current?.abort();
    const q = code.trim();
    setCls(null); setHits([]);
    if (q.length < 2) return;
    const c = new AbortController(); ctrl.current = c;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        if (/^\d/.test(q)) {
          const digits = q.replace(/\D/g, "");
          if (digits.length >= 6) setCls(await lookupCode(q, "2018", c.signal));
          else setHits(await searchSections(q, "2018", 8, c.signal));
        } else {
          setHits(await searchSections(q, "2018", 8, c.signal));
        }
      } catch { /* aborted or offline: the field still works without the assist */ } finally { if (!c.signal.aborted) setBusy(false); }
    }, 220);
    return () => { clearTimeout(t); c.abort(); };
  }, [code]);
  if (busy && !cls && hits.length === 0) return <div className="mt-1 text-[11.5px] text-muted-foreground">Checking MasterFormat 2018…</div>;
  if (cls) {
    const tone = cls.status === "exact" ? "text-grade-a" : cls.status === "division_placeholder" || cls.status === "rolled_up" ? "text-grade-b" : "text-destructive";
    return <div className={cn("mt-1 text-[11.5px] leading-snug", tone)} data-testid="text-code-assist">{cls.message}</div>;
  }
  if (hits.length > 0) {
    return (
      <ul className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-card-border bg-card text-xs" data-testid="list-code-assist">
        {hits.map((s) => (
          <li key={s.number}>
            <button type="button" onClick={() => onPick(s)} className="flex w-full items-baseline gap-2 px-2.5 py-1.5 text-left hover:bg-secondary" data-testid={`button-pick-${s.number}`}>
              <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-muted-foreground">{s.number}</span>
              <span className={cn(s.level === 2 ? "font-semibold text-primary" : "")}>{s.title}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  }
  return null;
}

type Form = { csiDivision: string; csiCode: string; description: string; quantity: string; unit: string; unitCost: string; escalationPct: string; sourceRef: string; confidenceGrade: "A" | "B" | "C"; quoteValidUntil: string; isAiUnconfirmed: boolean };
const emptyForm: Form = { csiDivision: "03", csiCode: "03 30 00", description: "", quantity: "", unit: "SF", unitCost: "", escalationPct: "0", sourceRef: "", confidenceGrade: "B", quoteValidUntil: "", isAiUnconfirmed: false };

function ItemDialog({ pursuitId, item, open, onOpenChange }: { pursuitId: number; item: EstimateLineItem | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [f, setF] = useState<Form>(emptyForm);
  const [initFor, setInitFor] = useState<number | "new" | null>(null);
  const key = item ? item.id : "new";
  if (open && initFor !== key) {
    setInitFor(key);
    setF(item ? { csiDivision: item.csiDivision, csiCode: item.csiCode, description: item.description, quantity: String(item.quantity), unit: item.unit, unitCost: String(item.unitCost), escalationPct: String(item.escalationPct), sourceRef: item.sourceRef, confidenceGrade: item.confidenceGrade, quoteValidUntil: item.quoteValidUntil ?? "", isAiUnconfirmed: item.isAiUnconfirmed } : emptyForm);
  }
  if (!open && initFor !== null) setInitFor(null);

  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateEstimateItem();
  const update = useUpdateEstimateItem();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const advice = useGetHistoricalAdvice(pursuitId, {query:{enabled:open,staleTime:0}});
  const comparisons=advice.data?.prices.filter(g=>g.section===normalizeCode(f.csiCode)&&g.unit===f.unit.trim().toUpperCase())??[];
  const proposed=Number(f.unitCost)*(1+Number(f.escalationPct)/100);
  const valid = f.description.trim() && f.sourceRef.trim() && f.quantity !== "" && f.unitCost !== "";
  const ext = Number(f.quantity || 0) * Number(f.unitCost || 0) * (1 + Number(f.escalationPct || 0) / 100);

  const done = (msg: string) => {
    qc.invalidateQueries({ queryKey: getGetPursuitEstimateQueryKey(pursuitId) });
    qc.invalidateQueries({ queryKey: getGetPursuitQueryKey(pursuitId) });
    toast({ title: msg });
    onOpenChange(false);
  };
  const submit = () => {
    const data: EstimateItemInput = {
      csiDivision: f.csiDivision, csiCode: f.csiCode, description: f.description, quantity: Number(f.quantity), unit: f.unit, unitCost: Number(f.unitCost),
      escalationPct: Number(f.escalationPct || 0), sourceRef: f.sourceRef, confidenceGrade: f.confidenceGrade, quoteValidUntil: f.quoteValidUntil || null, isAiUnconfirmed: f.isAiUnconfirmed,
    };
    const onError = (e: unknown) => toast({ title: "Save failed", description: errMsg(e), variant: "destructive" });
    if (item) update.mutate({ id: pursuitId, itemId: item.id, data }, { onSuccess: () => done("Line item updated"), onError });
    else create.mutate({ id: pursuitId, data }, { onSuccess: () => done("Line item added"), onError });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto rounded-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-primary">{item ? "Edit line item" : "Add line item"}</DialogTitle>
          <DialogDescription>Every line must cite a source and carry an A/B/C confidence grade.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="CSI division"><Input value={f.csiDivision} onChange={(e) => set("csiDivision", e.target.value)} data-testid="input-item-division" /></Field>
          <Field label="MasterFormat number" hint="Type a number, or words to search the 2018 list.">
            <Input value={f.csiCode} onChange={(e) => set("csiCode", e.target.value)} placeholder="03 30 53 or waterproofing" data-testid="input-item-code" />
            <CodeAssist code={f.csiCode} onPick={(s) => { setF((p) => ({ ...p, csiCode: s.number, csiDivision: officialDivisionLabel(s.division), description: p.description || s.title })); }} />
          </Field>
          <div className="col-span-2"><Field label="Description"><Input value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Post-tensioned podium slab" data-testid="input-item-description" /></Field></div>
          <Field label="Quantity"><Input type="number" value={f.quantity} onChange={(e) => set("quantity", e.target.value)} data-testid="input-item-qty" /></Field>
          <Field label="Unit"><Input value={f.unit} onChange={(e) => set("unit", e.target.value)} data-testid="input-item-unit" /></Field>
          <Field label="Unit cost ($)"><Input type="number" value={f.unitCost} onChange={(e) => set("unitCost", e.target.value)} data-testid="input-item-unitcost" /></Field>
          <Field label="Escalation %"><Input type="number" value={f.escalationPct} onChange={(e) => set("escalationPct", e.target.value)} data-testid="input-item-escalation" /></Field>
          {comparisons.length>0&&<section className="col-span-2 rounded-lg border bg-muted p-3 text-xs leading-relaxed">
            <strong>Historical prices · {f.unit.toUpperCase()} · {advice.data?.targetDate}</strong>
            <div className="max-h-32 overflow-auto">{comparisons.map(g=><details key={g.token} className="py-1">
              <summary className="cursor-pointer">{g.scope} · {g.kind} · Base {usd(g.base,2)} ({usd(g.low,2)}–{usd(g.high,2)}) {f.unitCost!==''&&(proposed<g.low||proposed>g.high)&&<strong className="text-amber-800">Outside range incl. escalation</strong>}</summary>
              {g.sources.map(r=><p key={r.revision}>#{r.revision} · {r.project} · {r.effective} · {usd(r.adjusted,2)} · {r.adjustments}</p>)}</details>)}</div>
            Check the scope before comparing. Use History assistant to approve a recommendation.
          </section>}
          <div className="col-span-2"><Field label="Source reference"><Input value={f.sourceRef} onChange={(e) => set("sourceRef", e.target.value)} placeholder="Sub quote — Rose City Concrete 2025-03-14" data-testid="input-item-source" /></Field></div>
          <Field label="Confidence">
            <NativeSelect value={f.confidenceGrade} onChange={(e) => set("confidenceGrade", e.target.value as Form["confidenceGrade"])} options={[{ value: "A", label: "A — firm quote" }, { value: "B", label: "B — historical / adjusted" }, { value: "C", label: "C — parametric / assumed" }]} data-testid="select-item-grade" />
          </Field>
          <Field label="Quote valid until"><Input type="date" value={f.quoteValidUntil} onChange={(e) => set("quoteValidUntil", e.target.value)} data-testid="input-item-valid" /></Field>
          <label className="col-span-2 flex items-center gap-2 text-sm"><Checkbox checked={f.isAiUnconfirmed} onCheckedChange={(v) => set("isAiUnconfirmed", v === true)} data-testid="checkbox-item-ai" /> AI-generated, not yet confirmed by an estimator</label>
        </div>
        <div className="flex items-center justify-between border-t border-card-border pt-3">
          <span className="label-caps">Extended (preview)</span>
          <span className="font-mono text-lg font-semibold text-primary">{usd(ext)}</span>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} data-testid="button-cancel-item">Cancel</Button>
          <Button disabled={!valid || create.isPending || update.isPending} onClick={submit} data-testid="button-save-item">{item ? "Save changes" : "Add line"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EstimateTab({ pursuitId, estimate }: { pursuitId: number; estimate: PursuitEstimate }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [dlg, setDlg] = useState<{ open: boolean; item: EstimateLineItem | null }>({ open: false, item: null });
  const [genOpen, setGenOpen] = useState(false);
  const [replace, setReplace] = useState(true);
  const [months, setMonths] = useState("12");
  const [divFilter, setDivFilter] = useState("");
  const del = useDeleteEstimateItem();
  const gen = useGenerateParametricEstimate();

  const refresh = () => {
    qc.invalidateQueries({ queryKey: getGetPursuitEstimateQueryKey(pursuitId) });
    qc.invalidateQueries({ queryKey: getGetPursuitQueryKey(pursuitId) });
  };
  const items = divFilter ? estimate.items.filter((i) => i.csiDivision === divFilter) : estimate.items;
  const g = estimate.gradeBreakdown;
  const r = estimate.indicativeRange;
  const mid = estimate.selectedScenario.sellingPrice;
  const span = Math.max(1, r.highAmount - r.lowAmount);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel code="E.1" title="AACE indicative range" className="lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="font-display text-[1.9rem] leading-none tabular-nums text-primary" data-testid="text-selected-price">{usd(mid)}</div>
              <div className="mt-1 text-[12px] text-muted-foreground">selected scenario selling price</div>
            </div>
            <Tag tone="ink">{r.standard}</Tag>
          </div>
          <div className="relative mt-6 h-9">
            <div className="absolute inset-x-0 top-4 h-px bg-primary/30" />
            <div className="absolute top-4 h-1.5 -translate-y-[2.5px] rounded-sm bg-primary/15" style={{ left: 0, right: 0 }} />
            <div className="absolute top-2 h-5 w-px bg-primary/50" style={{ left: 0 }} />
            <div className="absolute top-2 h-5 w-px bg-primary/50" style={{ right: 0 }} />
            <div className="absolute top-0 h-9 w-[2px] bg-accent" style={{ left: `${Math.min(100, Math.max(0, ((mid - r.lowAmount) / span) * 100))}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[12px] tabular-nums">
            <span><b className="font-semibold text-primary">{usdCompact(r.lowAmount)}</b> <span className="text-muted-foreground">low, {pct(r.lowPct, 0)}</span></span>
            <span><span className="text-muted-foreground">high, +{pct(r.highPct, 0)}</span> <b className="font-semibold text-primary">{usdCompact(r.highAmount)}</b></span>
          </div>
        </Panel>
        <Panel code="E.2" title="Confidence grades">
          <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-sm">
            <div className="bg-grade-a" style={{ width: `${g.gradeAPct}%` }} />
            <div className="bg-grade-b" style={{ width: `${g.gradeBPct}%` }} />
            <div className="bg-grade-c" style={{ width: `${g.gradeCPct}%` }} />
          </div>
          <div className="mt-3 space-y-1.5 text-xs">
            {[["A", "Firm quotes", g.gradeAPct], ["B", "Historical / adjusted", g.gradeBPct], ["C", "Parametric / assumed", g.gradeCPct]].map(([k, l, v]) => (
              <div key={k as string} className="flex items-center gap-2"><GradeChip grade={k as string} /><span className="flex-1">{l}</span><span className="font-semibold tabular-nums">{pct(v as number)}</span></div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel code="E.3" title="CSI division rollup" bodyClass="p-0">
        {estimate.divisionRollups.length === 0 ? <div className="p-4"><EmptyState title="No divisions yet" body="Add line items or run the parametric generator." /></div> : (
          <div className="divide-y divide-card-border">
            {estimate.divisionRollups.map((d) => (
              <button key={d.csiDivision} onClick={() => setDivFilter(divFilter === d.csiDivision ? "" : d.csiDivision)} className={`grid w-full grid-cols-[minmax(150px,220px)_1fr_110px_60px] items-center gap-3 px-4 py-2 text-left text-xs transition-colors hover:bg-primary/[0.04] ${divFilter === d.csiDivision ? "bg-accent/10" : ""}`} data-testid={`row-division-${d.csiDivision}`}>
                <span className="truncate text-[12px]"><span className="font-mono text-[11.5px] text-muted-foreground">{divisionFromLabel(d.csiDivision).number}</span> <span className="text-foreground/85">{divisionFromLabel(d.csiDivision).title ?? d.csiDivision}</span></span>
                <div className="h-[7px] rounded-[2px] bg-primary/8"><div className="h-full rounded-[2px] bg-primary/70" style={{ width: `${Math.min(100, d.sharePct)}%` }} /></div>
                <span className="text-right font-semibold tabular-nums">{usd(d.subtotal)}</span>
                <span className="text-right tabular-nums text-muted-foreground">{pct(d.sharePct)}</span>
              </button>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        code="E.4"
        title={<>Line items{divFilter && <span className="ml-2 font-sans text-[13px] font-normal text-muted-foreground">in division {divFilter}</span>}</>}
        bodyClass="p-0"
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => setGenOpen(true)} data-testid="button-open-parametric"><Cpu className="mr-1 h-3.5 w-3.5" /> Parametric</Button>
            <Button size="sm" onClick={() => setDlg({ open: true, item: null })} data-testid="button-add-item"><Plus className="mr-1 h-3.5 w-3.5" /> Line</Button>
          </>
        }
      >
        {items.length === 0 ? (
          <div className="p-4"><EmptyState icon={<Layers className="h-5 w-5" />} title="Estimate is blank" body="Run the Class 4/5 parametric generator to seed quantities from GSF, units and floors." action={<Button size="sm" onClick={() => setGenOpen(true)} data-testid="button-empty-parametric">Run generator</Button>} /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-card-border text-left">{["Code", "Description", "Quantity", "Unit cost", "Escalation", "Extended", "Grade", "Source", ""].map((h, i) => <th key={h} className={`label-caps px-3 py-2 ${[2, 3, 4, 5].includes(i) ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="group border-b border-card-border/60 hover:bg-primary/[0.03]" data-testid={`row-item-${i.id}`}>
                    <td className="px-3 py-2 font-mono text-muted-foreground whitespace-nowrap">{i.csiCode}</td>
                    <td className="px-3 py-2"><span className="font-medium">{i.description}</span>{i.isAiUnconfirmed && <Tag tone="signal" className="ml-2">AI unconfirmed</Tag>}</td>
                    <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{num(i.quantity)} {i.unit}</td>
                    <td className="px-3 py-2 text-right font-mono">{usd(i.unitCost, 2)}</td>
                    <td className="px-3 py-2 text-right font-mono text-muted-foreground">{pct(i.escalationPct)}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">{usd(i.extendedCost)}</td>
                    <td className="px-3 py-2"><GradeChip grade={i.confidenceGrade} /></td>
                    <td className="max-w-[200px] truncate px-3 py-2 text-muted-foreground" title={i.sourceRef}>{i.sourceRef}{i.quoteValidUntil && <div className="font-mono text-[10px]">valid {dateShort(i.quoteValidUntil)}</div>}</td>
                    <td className="px-2 py-2">
                      <div className="flex gap-0.5 opacity-50 group-hover:opacity-100">
                        <button className="p-1 hover:text-primary" onClick={() => setDlg({ open: true, item: i })} data-testid={`button-edit-item-${i.id}`} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                        <button className="p-1 hover:text-destructive" onClick={() => del.mutate({ id: pursuitId, itemId: i.id }, { onSuccess: () => { refresh(); toast({ title: "Line removed" }); }, onError: (e) => toast({ title: "Delete failed", description: errMsg(e), variant: "destructive" }) })} data-testid={`button-delete-item-${i.id}`} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="border-t-2 border-primary"><td colSpan={5} className="px-3 py-2.5 text-[12.5px] font-semibold text-primary">Direct cost subtotal</td><td className="px-3 py-2.5 text-right font-mono font-semibold text-primary">{usd(estimate.directCostSubtotal)}</td><td colSpan={3} /></tr></tfoot>
            </table>
          </div>
        )}
      </Panel>

      <ItemDialog pursuitId={pursuitId} item={dlg.item} open={dlg.open} onOpenChange={(o) => setDlg((d) => ({ ...d, open: o }))} />
      <Dialog open={genOpen} onOpenChange={setGenOpen}>
        <DialogContent className="max-w-md rounded-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-primary">Parametric generator</DialogTitle>
            <DialogDescription>Deterministic Class 4/5 quantities from building geometry. Generated lines are graded C and flagged AI-unconfirmed until reviewed.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Escalation horizon (months)"><Input type="number" value={months} onChange={(e) => setMonths(e.target.value)} data-testid="input-escalation-months" /></Field>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={replace} onCheckedChange={(v) => setReplace(v === true)} data-testid="checkbox-replace" /> Replace previously generated lines (your entries are kept)</label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGenOpen(false)} data-testid="button-cancel-parametric">Cancel</Button>
            <Button disabled={gen.isPending} onClick={() => gen.mutate({ id: pursuitId, data: { replaceExisting: replace, escalationMonths: Number(months) || 0 } }, { onSuccess: () => { refresh(); setGenOpen(false); toast({ title: "Parametric estimate generated" }); }, onError: (e) => toast({ title: "Generator failed", description: errMsg(e), variant: "destructive" }) })} data-testid="button-run-parametric">
              {gen.isPending ? "Calculating..." : "Generate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
