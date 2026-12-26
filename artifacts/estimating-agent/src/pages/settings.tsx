import { TeamAccess } from "@/components/team-access";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useGetFirmSettings, getGetFirmSettingsQueryKey, useUpdateFirmSettings, type FirmSettings, type FirmSettingsUpdate } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, ErrorState, Rows, Field, Tag, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";

type S = Omit<FirmSettings, "id">;

export default function SettingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useGetFirmSettings();
  const upd = useUpdateFirmSettings();
  const [f, setF] = useState<S | null>(null);

  useEffect(() => { if (q.data) { const { id: _id, ...rest } = q.data; setF(rest); } }, [q.data]);

  if (q.isLoading || (!f && !q.isError)) return <div className="space-y-4"><Rows n={1} h="h-20" /><Rows n={6} h="h-14" /></div>;
  if (q.isError || !f) return <ErrorState onRetry={() => q.refetch()} />;

  const set = <K extends keyof S>(k: K, v: S[K]) => setF((p) => (p ? { ...p, [k]: v } : p));
  const n = (k: keyof S, label: string, hint?: string) => (
    <Field label={label} hint={hint}><Input type="number" step="0.01" value={String(f[k])} onChange={(e) => set(k, Number(e.target.value) as never)} className="font-mono" data-testid={`input-${k}`} /></Field>
  );
  const t = (k: keyof S, label: string) => (
    <Field label={label}><Input value={String(f[k])} onChange={(e) => set(k, e.target.value as never)} data-testid={`input-${k}`} /></Field>
  );
  const dirty = q.data && (Object.keys(f) as (keyof S)[]).some((k) => f[k] !== q.data![k]);

  const save = () => upd.mutate({ data: f as FirmSettingsUpdate }, {
    onSuccess: (s) => { qc.setQueryData(getGetFirmSettingsQueryKey(), s); toast({ title: "Firm defaults saved" }); },
    onError: (e) => toast({ title: "Save failed", description: errMsg(e), variant: "destructive" }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        sheet="F-06"
        title={<>Firm Settings <span className="font-serif-i font-normal text-steel">/ section 23 answers</span></>}
        subtitle="Profile A defaults applied to every new pursuit. Changes here do not retroactively reprice existing estimates."
        actions={<Button disabled={!dirty || upd.isPending} onClick={save} data-testid="button-save-settings"><Save className="mr-1.5 h-4 w-4" />{upd.isPending ? "Saving..." : dirty ? "Save changes" : "Saved"}</Button>}
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel code="F.1" title="Firm identity">
          <div className="grid gap-3 md:grid-cols-2">
            {t("firmName", "Firm name")}
            <Field label="Default profile"><NativeSelect value={f.defaultProfile} onChange={(e) => set("defaultProfile", e.target.value as S["defaultProfile"])} options={[{ value: "profile_a", label: "Profile A — conceptual (Class 5/4)" }, { value: "profile_b", label: "Profile B — detailed" }]} data-testid="select-defaultProfile" /></Field>
            {t("counselContact", "Counsel contact")}
            <label className="flex items-end justify-between gap-3 border border-card-border px-3 py-2 text-sm">
              <span><span className="label-caps block">Scheduled jobs</span>Nightly quote-expiry and rule re-checks</span>
              <Switch checked={f.scheduledJobsEnabled} onCheckedChange={(v) => set("scheduledJobsEnabled", v)} data-testid="switch-scheduled" />
            </label>
          </div>
        </Panel>
        <Panel code="F.2" title="Pricing defaults" actions={<Tag tone="ink">{f.pricingDisplayMode}</Tag>}>
          <div className="grid gap-3 md:grid-cols-3">
            {n("defaultOverheadPct", "Overhead %")}
            {n("defaultMarginPct", "Margin target %")}
            <Field label="Display mode"><NativeSelect value={f.pricingDisplayMode} onChange={(e) => set("pricingDisplayMode", e.target.value as S["pricingDisplayMode"])} options={[{ value: "margin", label: "Margin (on price)" }, { value: "markup", label: "Markup (on cost)" }]} data-testid="select-pricingDisplayMode" /></Field>
            {n("defaultBondRatePct", "Bond rate %")}
            {n("defaultInsuranceRatePct", "GL insurance %")}
            {n("defaultTaxRatePct", "Tax rate %")}
          </div>
        </Panel>
        <Panel code="F.3" title="Sign-off authority" className="lg:col-span-2">
          <div className="grid gap-3 md:grid-cols-4">
            {t("defaultEstimatorOfRecord", "Default estimator of record")}
            {t("defaultPrincipalApprover", "Default principal approver")}
            {n("budgetPrincipalThreshold", "Principal sign-off above ($)", "Budgets above this need the principal.")}
            {n("hardBidSecondReviewerThreshold", "Second reviewer above ($)", "Hard bids above this need a second reviewer.")}
          </div>
          <p className="mt-4 border-l-2 border-accent pl-3 text-xs text-muted-foreground">These names are assigned to new pursuits. Sign-offs record the signed-in person. The agent never signs on anyone's behalf.</p>
        </Panel>
        <TeamAccess />
      </div>
    </div>
  );
}
