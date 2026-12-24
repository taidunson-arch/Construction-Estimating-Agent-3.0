import { useState } from "react";
import { BookMarked } from "lucide-react";
import {
  type SectionPricing,
  type CostRate,
  useListCostRates,
  getListCostRatesQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, ErrorState, Rows } from "@/components/kit";
import {
  copyRate,
  kinds,
  latest,
  matches,
  projectRate,
  rateText,
  same,
  status,
  today,
} from "@/lib/cost-rates";
import { NativeSelect } from "@/components/native-select";
export function RatePicker({
  market,
  bidDate,
  code,
  pricing,
  update,
}: {
  market: string;
  bidDate?: string | null;
  code: string;
  pricing: SectionPricing;
  update: (p: SectionPricing) => void;
}) {
  const [open, show] = useState(false),
    [key, select] = useState(""),
    [search, find] = useState(""),
    [origin, choose] = useState("");
  const [start, from] = useState(today()),
    [end, to] = useState(bidDate || today());
  const q = useListCostRates({
    query: {
      queryKey: getListCostRatesQueryKey(),
      enabled: open,
      refetchOnWindowFocus: true,
      refetchInterval: open ? 60000 : false,
      staleTime: 0,
    },
  });
  const all = latest(q.data ?? []),
    date = bidDate || today();
  const factors = all.filter(
    (r) =>
      r.item.kind === "location" &&
      matchesScope(r) &&
      same(r.item.market, market) &&
      !r.archived &&
      usable(r),
  );
  function matchesScope(r: CostRate) {
    return !r.item.section || r.item.section === code;
  }
  function usable(r: CostRate) {
    return (
      ["In date", "Review age"].includes(status(r, date)) &&
      status(r) !== "Expired"
    );
  }
  const factor = factors.find((r) => r.key === origin);
  const rates = all.filter(
    (r) =>
      matches(
        r,
        code,
        factor?.item.origin ?? market,
        pricing.method,
        pricing.unit,
      ) &&
      (!factor || ["material", "equipment"].includes(r.item.kind)) &&
      [r.item.name, kinds[r.item.kind], r.item.vendor]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const selected = rates.find((r) => r.key === key),
    annual = selected?.item.kind === "escalation";
  const amount = selected ? projectRate(selected, factor, start, end) : null;
  const apply = () => {
    if (!selected || amount === null || !usable(selected)) return;
    update(
      copyRate(
        pricing,
        selected,
        amount,
        factor,
        annual ? `${start} to ${end}` : undefined,
      ),
    );
    show(false);
  };
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-2"
        onClick={() => {
          select("");
          find("");
          choose("");
          show(true);
        }}
      >
        <BookMarked className="mr-2 size-4" />
        Use library rate
      </Button>
      <Dialog open={open} onOpenChange={show}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogTitle>Apply a library rate</DialogTitle>
          <DialogDescription>
            {code} · {market} · {pricing.unit || "Any unit"} · Pricing date{" "}
            {date}. Only compatible{" "}
            {pricing.method === "quote" ? "quotes" : "inputs"} are shown. Review
            the source before use.
          </DialogDescription>
          {q.isLoading ? (
            <Rows n={3} h="h-14" />
          ) : q.isError ? (
            <ErrorState onRetry={() => q.refetch()} />
          ) : (
            <>
              {pricing.method === "build" && !!factors.length && (
                <NativeSelect
                  aria-label="Geographic adjustment"
                  value={origin}
                  onChange={(e) => {
                    choose(e.target.value);
                    select("");
                  }}
                  options={[
                    { value: "", label: "Local rates only" },
                    ...factors.map((f) => ({
                      value: f.key,
                      label: `From ${f.item.origin} · ${f.item.name} (${rateText(f.item)})`,
                    })),
                  ]}
                />
              )}
              {factor && (
                <p className="text-xs">
                  {factor.item.source} · Material and equipment only.
                </p>
              )}
              <Input
                placeholder="Search trade, category or vendor"
                value={search}
                onChange={(e) => {
                  find(e.target.value);
                  select("");
                }}
              />
              <div className="max-h-60 divide-y overflow-y-auto rounded-lg border">
                {rates.map((r) => (
                  <button
                    type="button"
                    key={r.key}
                    className={`flex w-full items-center justify-between gap-3 p-3 text-left text-sm ${key === r.key ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                    onClick={() => select(r.key)}
                  >
                    <span>
                      {r.item.name}
                      <span className="block text-xs opacity-75">
                        {kinds[r.item.kind]} · {r.item.effective} ·{" "}
                        {r.item.vendor || r.actor}
                      </span>
                    </span>
                    <span className="text-right tabular-nums">
                      {rateText(r.item)}
                      {status(r, date) !== "In date" && (
                        <span className="block text-xs">{status(r, date)}</span>
                      )}
                    </span>
                  </button>
                ))}
                {!rates.length && (
                  <p className="p-5 text-sm">
                    No compatible rates yet. Add a company rate for this market,
                    unit and section.
                  </p>
                )}
              </div>
              {selected && (
                <div className="space-y-2 text-sm">
                  <p className="break-words text-xs">
                    {selected.item.notes} {selected.item.source}
                  </p>
                  {annual && (
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Cost basis date">
                        <Input
                          type="date"
                          value={start}
                          onChange={(e) => from(e.target.value)}
                        />
                      </Field>
                      <Field label="Escalate through">
                        <Input
                          type="date"
                          value={end}
                          onChange={(e) => to(e.target.value)}
                        />
                      </Field>
                    </div>
                  )}
                  {!usable(selected) ? (
                    <p role="alert">
                      Outside the permitted dates. Revise the rate before using
                      it.
                    </p>
                  ) : amount === null ? (
                    <p>
                      Use a forward period with a total increase of 100% or
                      less.
                    </p>
                  ) : (
                    <p className="font-medium">
                      Replace{" "}
                      {annual
                        ? "line escalation"
                        : kinds[selected.item.kind].toLowerCase()}{" "}
                      with{" "}
                      {annual
                        ? `${amount}% compounded`
                        : rateText({ ...selected.item, amount })}
                      .
                    </p>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  className="text-sm underline"
                  target="_blank"
                  rel="noreferrer"
                  href={`${import.meta.env.BASE_URL}cost-library`}
                >
                  Manage library
                </a>
                <Button
                  type="button"
                  disabled={
                    q.isFetching ||
                    !selected ||
                    !usable(selected) ||
                    amount === null
                  }
                  onClick={apply}
                >
                  Apply to draft
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
