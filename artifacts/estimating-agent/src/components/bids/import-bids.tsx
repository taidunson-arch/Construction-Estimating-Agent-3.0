import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import type { BidSheet } from "@workspace/api-client-react";
import { parseFile, download, merge } from "./proposals";
export function ImportBids({
  sheet,
  apply,
  cancel,
}: {
  sheet: BidSheet;
  apply: (s: BidSheet) => void;
  cancel: () => void;
}) {
  const [sets, load] = useState<Awaited<ReturnType<typeof parseFile>>>([]),
    [idx, select] = useState(0),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  const group = sets[idx];
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-xl">Review proposals</h3>
        <Button size="sm" variant="outline" onClick={() => download()}>
          Excel template
        </Button>
      </div>
      <p>
        Use one trade per worksheet, or one text PDF per bidder. Files stay in
        your browser. Verify amounts and edit scope labels to match across
        proposals. Separate items with semicolons.
      </p>
      <Input
        aria-label="Choose proposals"
        disabled={busy}
        type="file"
        accept=".pdf,.xlsx,.csv"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          e.target.value = "";
          load([]);
          select(0);
          report("");
          wait(true);
          try {
            load(await parseFile(file));
          } catch (err) {
            report((err as Error).message);
          } finally {
            wait(false);
          }
        }}
      />
      {busy && <p>Reading proposals…</p>}
      {sets.length > 1 && (
        <NativeSelect
          aria-label="Worksheet"
          value={String(idx)}
          onChange={(e) => select(+e.target.value)}
          options={sets.map((s, i) => ({ value: String(i), label: s.sheet }))}
        />
      )}
      {group?.text && (
        <details open>
          <summary>Extracted PDF text · check for omissions</summary>
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap bg-muted p-3 text-xs">
            {group.text}
          </pre>
        </details>
      )}
      {group && group.rows.length > 20 ? (
        <p>Choose a worksheet with up to 20 proposals.</p>
      ) : (
        group?.rows.map((r, i) => (
          <div key={i} className="grid gap-2 border-t pt-3 sm:grid-cols-2">
            {(
              [
                "vendor",
                "amount",
                "included",
                "excluded",
                "source",
                "notes",
              ] as const
            ).map((k, j) => (
              <Field
                key={k}
                label={
                  [
                    "Bidder",
                    "Base bid ($)",
                    "Inclusions",
                    "Exclusions",
                    "Source",
                    "Notes",
                  ][j]
                }
              >
                <Input
                  type={k === "amount" ? "number" : "text"}
                  value={r[k] || ""}
                  onChange={(e) => {
                    const next = structuredClone(sets);
                    Object.assign(next[idx].rows[i], {
                      [k]: k === "amount" ? +e.target.value : e.target.value,
                    });
                    load(next);
                  }}
                />
              </Field>
            ))}
            <button
              className="text-left text-xs underline"
              onClick={() => {
                const next = structuredClone(sets);
                next[idx].rows.splice(i, 1);
                load(next);
              }}
            >
              Skip this proposal
            </button>
          </div>
        ))
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          disabled={!group?.rows.length || group.rows.length > 20}
          onClick={() => {
            try {
              apply(merge(sheet, group.rows));
            } catch (err) {
              report((err as Error).message);
            }
          }}
        >
          Add reviewed bids
        </Button>
        <Button variant="outline" onClick={cancel}>
          Cancel
        </Button>
      </div>
    </section>
  );
}
