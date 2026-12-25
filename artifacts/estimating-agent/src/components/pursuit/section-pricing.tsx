import { RatePicker } from "./rate-picker";
import { type SectionPricing } from "@workspace/api-client-react";
import { priceSection } from "@workspace/masterformat/pricing";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";

export const blank: SectionPricing = {
  method: "build",
  quantity: "",
  unit: "",
  material: "0",
  hours: "0",
  labor: "0",
  equipmentHours: "0",
  equipmentRate: "0",
  quote: "",
  vendor: "",
  expiry: "",
  escalation: "0",
};
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
export function PricingFields({
  code,
  pricing,
  update,
  baseline,
  converted,
  measured = false,
  market,
  bidDate,
}: {
  code: string;
  pricing?: SectionPricing;
  update: (p?: SectionPricing) => void;
  baseline: number;
  converted: boolean;
  measured?: boolean;
  market: string;
  bidDate?: string | null;
}) {
  const p = pricing ?? blank;
  const result = priceSection(p);
  const field = (
    key: Exclude<keyof SectionPricing, "method" | "rateSources">,
    label: string,
    type = "decimal",
  ) => (
    <label className="text-xs font-medium">
      {label}
      <Input
        className="mt-1 bg-card"
        aria-label={`${code} ${label}`}
        readOnly={measured && (key === "quantity" || key === "unit")}
        value={p[key]}
        type={type === "date" ? "date" : "text"}
        inputMode={type === "decimal" ? "decimal" : undefined}
        maxLength={key === "vendor" ? 100 : 16}
        placeholder={key === "unit" ? "EA, LF, SF, LS…" : undefined}
        onChange={(e) => {
          const changed: Record<string, string[]> = {
            material: ["material"],
            hours: ["productivity"],
            labor: ["labor"],
            equipmentRate: ["equipment"],
            vendor: ["quote"],
            expiry: ["quote"],
            quote: ["quote"],
            escalation: ["escalation"],
            unit: ["quote", "material", "productivity"],
          };
          update({
            ...p,
            [key]: e.target.value,
            rateSources: p.rateSources?.filter(
              (s) => !changed[key]?.includes(s.split(":")[0]),
            ),
          });
        }}
      />
    </label>
  );
  return (
    <div
      className={`mt-2 ${pricing ? "rounded-lg border bg-muted/30 p-3" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          className="h-8 w-auto max-w-full text-xs"
          aria-label={`${code} pricing method`}
          value={pricing?.method ?? "allowance"}
          options={[
            {
              value: "allowance",
              label: converted ? "Current estimate" : "Percentage allowance",
            },
            { value: "build", label: "Measured quantity" },
            { value: "quote", label: "Subcontractor quote" },
          ].filter((o) => !measured || o.value !== "allowance")}
          onChange={(e) => {
            const method = e.target.value;
            if (method === "allowance") {
              update();
              return;
            }
            update({
              ...blank,
              method: method === "quote" ? "quote" : "build",
              quantity: p.quantity,
              unit: p.unit,
              escalation: p.escalation,
            });
          }}
        />
        {pricing && (
          <span className="text-xs text-muted-foreground">
            {measured && !baseline
              ? "From drawing"
              : `Replaces ${money.format(baseline)}`}
          </span>
        )}
      </div>
      {pricing && (
        <>
          <RatePicker
            market={market}
            bidDate={bidDate}
            code={code}
            pricing={p}
            update={update}
          />
          {!!p.rateSources?.length && (
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer">
                Library references ({p.rateSources.length})
              </summary>
              {p.rateSources.map((s) => (
                <p key={s} className="mt-2 break-words">
                  {s}
                </p>
              ))}
            </details>
          )}
          <div className="my-3 grid grid-cols-2 gap-3 md:grid-cols-3">
            {field("quantity", "Measured quantity")}
            {field("unit", "Unit", "text")}
            {field("escalation", "Line escalation %")}
            {p.method === "build" ? (
              <>
                {field("material", "Material $ / unit")}
                {field("hours", "Labor hours / unit")}
                {field("labor", "Loaded labor $ / hr")}
                {field("equipmentHours", "Equipment hours / unit")}
                {field("equipmentRate", "Equipment $ / hr")}
              </>
            ) : (
              <>
                {field("vendor", "Subcontractor", "text")}
                {field("quote", "All-in $ / unit")}
                {field("expiry", "Valid through", "date")}
              </>
            )}
          </div>
          {p.method === "quote" && (
            <p className="mb-2 text-xs">
              Quote replaces all material, labor and equipment. For a lump sum
              use 1 LS.
            </p>
          )}
          <p className="text-xs leading-5" aria-live="polite">
            {result.error ??
              `${result.quantity} ${result.unit} × ${money.format(result.unitCost!)} + ${p.escalation}% escalation = ${money.format(result.amount!)} · Change ${money.format(result.amount! - baseline)}`}
          </p>
        </>
      )}
    </div>
  );
}
