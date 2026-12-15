import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Lock, Check, Ban, Stamp } from "lucide-react";
import {
  useListPursuitGates,
  getListPursuitGatesQueryKey,
  useApprovePursuitGate,
  getGetPursuitQueryKey,
  getGetDashboardSummaryQueryKey,
  type ReviewGate,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Tag, EmptyState, Rows, ErrorState, Field, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { dateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function GatesTab({ pursuitId, eor, principal }: { pursuitId: number; eor: string; principal: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const gates = useListPursuitGates(pursuitId, { query: { enabled: !!pursuitId, queryKey: getListPursuitGatesQueryKey(pursuitId) } });
  const approve = useApprovePursuitGate();
  const [target, setTarget] = useState<ReviewGate | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("Estimator of Record");
  const [notes, setNotes] = useState("");

  const open = (g: ReviewGate) => {
    setTarget(g);
    const r = g.requiredSignoffs[0] ?? "Estimator of Record";
    setRole(r);
    setName(/principal/i.test(r) ? principal : eor);
    setNotes("");
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 border-2 border-primary bg-primary px-4 py-3 text-primary-foreground">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p className="text-xs leading-relaxed"><b className="uppercase tracking-wider">Governance:</b> The agent prepares drafts only and cannot release a bid. Every gate requires a named human sign-off recorded against a specific estimate version.</p>
      </div>
      {gates.isLoading ? <Rows n={4} h="h-24" /> : gates.isError ? <ErrorState onRetry={() => gates.refetch()} /> : (gates.data?.length ?? 0) === 0 ? <EmptyState title="No gates configured" /> : (
        <ol className="relative grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {gates.data!.sort((a, b) => a.gateNumber - b.gateNumber).map((g) => (
            <li key={g.id} className={cn("tick-corners flex flex-col border bg-card p-4 reveal", g.status === "approved" ? "border-grade-a/50" : g.status === "blocked" ? "border-destructive/50 hatch" : "border-card-border")} data-testid={`gate-${g.gateNumber}`}>
              <div className="flex items-center justify-between">
                <span className="font-display text-4xl font-black text-primary/15">G{g.gateNumber}</span>
                <Tag tone={g.status === "approved" ? "good" : g.status === "blocked" ? "bad" : "warn"}>{g.status === "approved" ? <Check className="h-3 w-3" /> : g.status === "blocked" ? <Ban className="h-3 w-3" /> : null}{g.status}</Tag>
              </div>
              <div className="mt-1 text-sm font-semibold text-primary">{g.title}</div>
              <div className="mt-2 flex flex-wrap gap-1">{g.requiredSignoffs.map((s) => <Tag key={s}>{s}</Tag>)}</div>
              <div className="mt-2 font-mono text-[10px] text-muted-foreground">Estimate v{g.estimateVersion}</div>
              <div className="mt-auto pt-4">
                {g.status === "approved" ? (
                  <div className="border-t border-dashed border-card-border pt-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold"><Stamp className="h-3.5 w-3.5 text-grade-a" />{g.approvedBy}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">{dateTime(g.approvedAt)}</div>
                    {g.notes && <div className="mt-1 text-muted-foreground">{g.notes}</div>}
                  </div>
                ) : (
                  <Button size="sm" className="w-full" variant={g.status === "blocked" ? "outline" : "default"} onClick={() => open(g)} data-testid={`button-approve-gate-${g.gateNumber}`}>Record sign-off</Button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="max-w-md rounded-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-primary">Gate {target?.gateNumber} sign-off</DialogTitle>
            <DialogDescription>{target?.title}. This records a human decision; the agent cannot perform it.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Approver name"><Input value={name} onChange={(e) => setName(e.target.value)} data-testid="input-gate-name" /></Field>
            <Field label="Role">
              <NativeSelect value={role} onChange={(e) => setRole(e.target.value)} options={Array.from(new Set([...(target?.requiredSignoffs ?? []), "Estimator of Record", "Principal"])).map((r) => ({ value: r, label: r }))} data-testid="select-gate-role" />
            </Field>
            <Field label="Notes"><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} data-testid="input-gate-notes" /></Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)} data-testid="button-cancel-gate">Cancel</Button>
            <Button
              disabled={!name.trim() || approve.isPending}
              onClick={() => target && approve.mutate({ id: pursuitId, gateNumber: target.gateNumber, data: { approverName: name, approverRole: role, notes: notes || null } }, {
                onSuccess: () => {
                  qc.invalidateQueries({ queryKey: getListPursuitGatesQueryKey(pursuitId) });
                  qc.invalidateQueries({ queryKey: getGetPursuitQueryKey(pursuitId) });
                  qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
                  setTarget(null);
                  toast({ title: `Gate ${target.gateNumber} signed` });
                },
                onError: (e) => toast({ title: "Sign-off rejected", description: errMsg(e), variant: "destructive" }),
              })}
              data-testid="button-confirm-gate"
            >
              Sign gate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
