import { useMe } from "@/lib/me";
import { historical } from "@workspace/masterformat/history";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  type CostRate,
  type RateItem,
  useSaveCostRate,
  getListCostRatesQueryKey,
} from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { Field, errMsg } from "@/components/kit";
import { installationHours, kinds, today } from "@/lib/cost-rates";
import { useToast } from "@/hooks/use-toast";
export function CostEditor({
  base,
  copy,
  initial,
  markets,
  close,
  done,
}: {
  base?: CostRate;
  copy?: boolean;
  initial?: Partial<RateItem>;
  markets: string[];
  close: () => void;
  done: (r: CostRate) => void;
}) {
  const current = copy ? undefined : base;
  const [f, set] = useState<RateItem>(() =>
    base
      ? {
          ...base.item,
          ...(copy
            ? {
                kind: base.item.kind === "reference" ? "labor" : base.item.kind,
                source: base.item.source,
                amount: base.item.kind === "reference" ? 0 : base.item.amount,
              }
            : {}),
        }
      : {
          market: markets[0],
          name: "",
          kind: "material",
          unit: "",
          amount: 0,
          section: "",
          source: "",
          vendor: "",
          origin: "",
          effective: today(),
          expires: "",
          notes: "",
          ...initial,
        },
  );
  const me = useMe();
  const [actor, by] = useState(me.name),
    [amount, value] = useState(f.amount || current ? String(f.amount) : "");
  const [hours, setHours] = useState(""),
    [quantity, setQuantity] = useState("");
  const result = installationHours(hours, quantity);
  const qc = useQueryClient(),
    mutation = useSaveCostRate(),
    { toast } = useToast();
  const field = (
    k: Exclude<keyof RateItem, "kind" | "amount" | "gsf" | "quantity" | "laborHours">,
    label: string,
    placeholder = "",
    required = true,
  ) => (
    <Field label={label}>
      <Input
        required={required}
        placeholder={placeholder}
        list={["market", "origin"].includes(k) ? "rate-markets" : undefined}
        type={["effective", "expires"].includes(k) ? "date" : "text"}
        value={f[k] ?? ""}
        maxLength={
          k === "document"
            ? 300
            : k === "project"
              ? 120
              : k === "notes"
                ? 800
                : k === "source"
                  ? 500
                  : k === "name"
                    ? 120
                    : k === "vendor"
                      ? 100
                      : ["unit", "section"].includes(k)
                        ? 16
                        : 80
        }
        onChange={(e) => set({ ...f, [k]: e.target.value })}
      />
    </Field>
  );
  const fixed = ["labor", "equipment", "location", "escalation"].includes(
      f.kind,
    ),
    vendor = ["quote", "award", "bid"].includes(f.kind),
    section =
      historical(f.kind) ||
      vendor ||
      ["material", "productivity"].includes(f.kind);
  const submit = (archive: boolean) =>
    mutation.mutate(
      {
        data: {
          key: current?.key ?? "",
          revision: current?.revision ?? 0,
          actor,
          archived: archive,
          item:
            archive && current
              ? current.item
              : {
                  ...f,
                  amount: Number(amount),
                  projectType: historical(f.kind)
                    ? f.projectType?.trim()
                    : undefined,
                  project: historical(f.kind) ? f.project?.trim() : undefined,
                  gsf: historical(f.kind) ? f.gsf : undefined,
                  document: historical(f.kind) ? f.document : undefined,
                  vendor: vendor ? f.vendor : "",
                  origin: f.kind === "location" ? f.origin : "",
                },
        },
      },
      {
        onSuccess: (r) => {
          void qc.invalidateQueries({ queryKey: getListCostRatesQueryKey() });
          done(r);
          toast({
            title: archive ? "Rate archived" : "Rate saved to the library",
          });
        },
      },
    );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogTitle className="font-display text-2xl">
          {current?.archived ? "Restore" : current ? "Revise" : "Add"} company
          rate
        </DialogTitle>
        <DialogDescription>
          Shared across pursuits. Use approved company sources, not confidential
          pursuit data. Saved estimates do not change.
        </DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
        >
          <datalist id="rate-markets">
            {markets.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Cost category">
              <NativeSelect
                value={f.kind}
                onChange={(e) => {
                  set({
                    ...f,
                    kind: e.target.value as RateItem["kind"],
                    unit: "",
                  });
                  value("");
                }}
                options={Object.entries(kinds)
                  .filter(([v]) => v !== "reference")
                  .map(([value, label]) => ({ value, label }))}
              />
            </Field>
            {field("name", "Description", "e.g. Type L copper pipe")}
            {f.kind === "location" &&
              field("origin", "From market", "City, ST")}
            {field(
              "market",
              f.kind === "location" ? "To market" : "Market",
              "City, ST",
            )}
            {field(
              "section",
              `MasterFormat section${section ? "" : " (optional)"}`,
              "22 11 16",
              section,
            )}
            {!fixed && field("unit", "Quantity unit", "LF, EA, SF, LS")}
            <Field
              label={
                (
                  {
                    productivity: "Labor hours / unit",
                    location: "Cost adjustment %",
                    escalation: "Annual increase %",
                    equipment: "Equipment $ / hr",
                    labor: "Loaded $ / hr",
                  } as Record<string, string>
                )[f.kind] ?? "Price $ / unit"
              }
            >
              <Input
                type="number"
                required
                step="0.0001"
                min={
                  f.kind === "location"
                    ? -99
                    : f.kind === "escalation"
                      ? 0
                      : 0.0001
                }
                value={amount}
                onChange={(e) => value(e.target.value)}
              />
            </Field>
            {historical(f.kind) && (
              <>
                {field(
                  "project",
                  "Project ID or name",
                  "Consistent across estimate and actual",
                  f.kind !== "award" || !!initial?.project,
                )}
                {field(
                  "projectType",
                  "Project type (optional)",
                  "Multifamily, mixed use, adaptive reuse…",
                  false,
                )}
                {field('laborBasis','Labor basis','Private, prevailing wage…',false)}
                {field('delivery','Delivery method','Negotiated, hard bid…',false)}
                {field('maturity','Estimate maturity','Conceptual, DD, GMP…',false)}
                {(['quantity','laborHours'] as const).map(k=><Field key={k} label={k==='quantity'?'Quantity':'Total labor hours'}><Input type="number" min="0.000001" step="any" value={f[k]??''} onChange={e=>set({...f,[k]:e.target.value?Number(e.target.value):undefined})}/></Field>)}
                <Field label="Project GSF (optional)">
                  <Input
                    type="number"
                    min="1"
                    max="1000000000"
                    value={f.gsf ?? ""}
                    onChange={(e) =>
                      set({
                        ...f,
                        gsf: e.target.value
                          ? Number(e.target.value)
                          : undefined,
                      })
                    }
                  />
                </Field>
                {field(
                  "document",
                  "Document ID (optional)",
                  "Invoice or supporting document ID",
                  false,
                )}
              </>
            )}
            {vendor && field("vendor", "Subcontractor")}
            {field("effective", "Effective date")}
            {field(
              "expires",
              f.kind === "quote" ? "Valid through" : "Valid through (optional)",
              "",
              f.kind === "quote",
            )}
          </div>
          {f.kind === "productivity" && (
            <div className="space-y-2 rounded-xl border bg-muted/40 p-3">
              <p className="text-sm font-medium">
                Calculate from completed work
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Total labor hours">
                  <Input
                    inputMode="decimal"
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                  />
                </Field>
                <Field label={`Installed ${f.unit || "units"}`}>
                  <Input
                    inputMode="decimal"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </Field>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!result}
                onClick={() => {
                  value(String(result));
                  set({
                    ...f,
                    notes:
                      `${hours} labor hours / ${quantity} ${f.unit || "units"}. ${f.notes}`.slice(
                        0,
                        800,
                      ),
                  });
                }}
              >
                {result
                  ? `Use ${result} hours per ${f.unit || "unit"}`
                  : "Enter hours and quantity"}
              </Button>
            </div>
          )}
          {f.kind === "location" && (
            <p className="text-xs">
              Applies only to material or equipment prices transferred between
              these markets. Wages and quotes stay local.
            </p>
          )}
          {f.kind === "labor" && (
            <p className="text-xs">
              Use a fully burdened hourly cost. Published wage and fringe totals
              alone are not loaded rates.
            </p>
          )}
          {field(
            "source",
            "Source / reference",
            "Quote ID, job cost report or wage determination",
          )}
          {field(
            "notes",
            "Basis & scope (optional)",
            "Trade, exclusions, crew or operating cost assumptions",
            false,
          )}
          {fieldActor()}
          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {errMsg(mutation.error)}
            </p>
          )}
          <div className="flex gap-2 justify-end">
            {current && !current.archived && (
              <Button
                type="button"
                variant="ghost"
                className="mr-auto text-destructive"
                disabled={!actor.trim() || mutation.isPending}
                onClick={() => submit(true)}
              >
                Archive rate
              </Button>
            )}
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button disabled={mutation.isPending}>
              {current?.archived ? "Restore rate" : "Save rate"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
  function fieldActor() {
    return (
      <Field label="Recorded by">
        <Input
          required
          maxLength={100}
          value={actor}
          onChange={(e) => by(e.target.value)}
          placeholder="Your name"
        />
      </Field>
    );
  }
}
