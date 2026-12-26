import { useMe } from "@/lib/me";
import { useState } from "react";
import { Download, FileSpreadsheet, Check, ArrowRight } from "lucide-react";
import {
  type RateItem,
  useImportCostHistory,
  getListCostRatesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  historyError,
  historyKey,
  historyKinds,
} from "@workspace/masterformat/history";
import { lookup, searchSections } from "@workspace/masterformat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { Panel, Field, errMsg } from "@/components/kit";
import { kinds } from "@/lib/cost-rates";
import {
  type Sheet,
  type Key,
  type Staged,
  keys,
  columns,
  headerIndex,
  mapping,
  stage,
  readSheetFile,
  templateBytes,
} from "@/lib/history-import";
import { usd } from "@/lib/format";

const options = historyKinds.map((value) => ({ value, label: kinds[value] }));
const opt = [{ value: "", label: "Select type" }, ...options];
export default function ImportPanel({
  existing,
  finish,
}: {
  existing: RateItem[];
  finish: (msg: string) => void;
}) {
  const [sheets, load] = useState<Sheet[]>([]),
    [idx, pick] = useState(0),
    [header, setHeader] = useState(0),
    [map, setMap] = useState(mapping([]));
  const me = useMe();
  const [defaults, setDefaults] = useState<Partial<Record<Key, string>>>({}),
    [rows, review] = useState<Staged[]>([]),
    [name, fileName] = useState(""),
    [error, report] = useState(""),
    [busy, working] = useState(false),
    [actor, sign] = useState(me.name),
    [page, turn] = useState(0),
    [focus, edit] = useState<number>(),
    [confirmed, confirm] = useState(false);
  const qc = useQueryClient(),
    mutation = useImportCostHistory();
  const sheet = sheets[idx];
  function configure(data: Sheet[], i: number, h = headerIndex(data[i].grid)) {
    pick(i);
    setHeader(h);
    setMap(mapping(data[i].grid[h] ?? []));
    review([]);
    report("");
    turn(0);
    edit(undefined);
    confirm(false);
  }
  async function upload(f: File) {
    working(true);
    report("");
    load([]);
    setDefaults({});
    mutation.reset();
    try {
      if (f.size > 5 * 1024 * 1024) throw new Error("Maximum file size: 5 MB.");
      const data = await readSheetFile(f.name, await f.arrayBuffer());
      fileName(f.name);
      load(data);
      configure(data, 0);
    } catch (e) {
      report(errMsg(e));
    } finally {
      working(false);
    }
  }
  const seen = new Set(existing.map(historyKey));
  const items = rows.map((row) => {
    const problem = historyError(row.item),
      key = historyKey(row.item),
      duplicate = !problem && seen.has(key);
    if (!row.skip && !problem) seen.add(key);
    return { ...row, problem, duplicate };
  });
  const ready = items.filter((r) => !r.skip && !r.problem && !r.duplicate);
  const issues = items.filter((r) => !r.skip && r.problem).length;
  function modify(index: number, patch: Partial<Staged>) {
    review(rows.map((r) => (r.row === index ? { ...r, ...patch } : r)));
    confirm(false);
  }
  async function download() {
    try {
      const bytes = await templateBytes();
      const url = URL.createObjectURL(
        new Blob([bytes], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "Cascadia-Cost-History.xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      report(errMsg(e));
    }
  }
  return (
    <div className="space-y-4 text-sm">
      <Panel
        title={
          rows.length
            ? "Review cost records"
            : sheet
              ? "Match your columns"
              : "Import cost history"
        }
        actions={
          <Button size="sm" variant="outline" onClick={download}>
            <Download className="mr-2 size-4" />
            Excel template
          </Button>
        }
      >
        {!rows.length ? (
          <>
            <label className="mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-primary/40 bg-muted/30 p-6 text-center hover:bg-muted focus-within:ring-2">
              <FileSpreadsheet className="size-7 text-primary" />
              <strong className="break-all">
                {busy
                  ? "Reading file…"
                  : name && sheet
                    ? name
                    : "Choose an Excel workbook or CSV"}
              </strong>
              <span className="text-xs text-muted-foreground">
                .xlsx or .csv · 5 MB · 1,000 records per sheet
              </span>
              <input
                className="sr-only"
                type="file"
                accept=".csv,.xlsx"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void upload(f);
                  e.target.value = "";
                }}
              />
            </label>
            <p className="mt-3 text-muted-foreground">
              One row per estimate, subcontractor bid, awarded contract or
              actual cost. Use USD per unit, or enter total cost and quantity.
              Files stay in your browser.
            </p>
            {sheet && (
              <div className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Worksheet">
                    <NativeSelect
                      value={idx}
                      options={sheets.map((s, i) => ({
                        label: s.name,
                        value: String(i),
                      }))}
                      onChange={(e) =>
                        configure(sheets, Number(e.target.value))
                      }
                    />
                  </Field>
                  <Field label="Header row">
                    <NativeSelect
                      value={header}
                      options={sheet.grid
                        .slice(0, 25)
                        .map((r, i) => ({
                          label: `${i + 1} · ${r.join(" / ").slice(0, 60)}`,
                          value: String(i),
                        }))}
                      onChange={(e) =>
                        configure(sheets, idx, Number(e.target.value))
                      }
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                  {keys.map((k) => (
                    <Field key={k} label={columns[k][0]}>
                      <NativeSelect
                        value={map[k]}
                        options={[
                          { label: "Not mapped", value: "-1" },
                          ...sheet.grid[header].map((s, i) => ({
                            label: `${i + 1} · ${s || "Unnamed"}`,
                            value: String(i),
                          })),
                        ]}
                        onChange={(e) =>
                          setMap({ ...map, [k]: Number(e.target.value) })
                        }
                      />
                    </Field>
                  ))}
                </div>
                <p className="font-medium">Defaults for blank cells</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {(["project", "market", "effective", "kind"] as const).map(
                    (k) => (
                      <Field key={k} label={columns[k][0]}>
                        {k === "kind" ? (
                          <NativeSelect
                            options={opt}
                            value={defaults.kind ?? ""}
                            onChange={(e) =>
                              setDefaults({ ...defaults, kind: e.target.value })
                            }
                          />
                        ) : (
                          <Input
                            type={k === "effective" ? "date" : "text"}
                            placeholder={k === "market" ? "City, ST" : ""}
                            value={defaults[k] ?? ""}
                            onChange={(e) =>
                              setDefaults({ ...defaults, [k]: e.target.value })
                            }
                          />
                        )}
                      </Field>
                    ),
                  )}
                </div>
                <Button
                  onClick={() => {
                    const bound = Object.values(map).filter((i) => i >= 0);
                    if (new Set(bound).size !== bound.length) {
                      report("Map each source column to only one field.");
                      return;
                    }
                    const result = stage(sheet, header, map, defaults, name);
                    if (!result.length || result.length > 1000) {
                      report(
                        "Select a header with 1–1,000 data rows below it.",
                      );
                      return;
                    }
                    report("");
                    review(result);
                  }}
                >
                  Review records <ArrowRight className="ml-2 size-4" />
                </Button>
              </div>
            )}
          </>
        ) : (
          <fieldset disabled={mutation.isPending} className="space-y-4 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <strong>{ready.length} ready</strong> · {issues} need correction
                · {items.filter((r) => !r.skip && r.duplicate).length}{" "}
                duplicates · {items.filter((r) => r.skip).length} skipped
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (
                    window.confirm(
                      "Return to column mapping? This clears review edits.",
                    )
                  ) {
                    review([]);
                    confirm(false);
                    turn(0);
                    edit(undefined);
                  }
                }}
              >
                Remap columns
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Review suggested codes. Fix or uncheck invalid records. Matching
              project, market, type, section, description, vendor, date, unit
              and price count as a duplicate, including prior revisions. Click a
              row to edit it.
            </p>
            <div className="divide-y rounded-xl border">
              {items.slice(page * 15, page * 15 + 15).map((r) => (
                <div className="p-3" key={r.row}>
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      aria-label={`Include row ${r.row}`}
                      checked={!r.skip}
                      onChange={() => modify(r.row, { skip: !r.skip })}
                    />
                    <button
                      className="grid min-w-0 flex-1 gap-1 break-words text-left sm:grid-cols-[1.3fr_1fr_1fr]"
                      onClick={() => edit(focus === r.row ? undefined : r.row)}
                    >
                      <span className="break-words">
                        <strong>
                          {r.row} · {r.item.name || "Missing description"}
                        </strong>
                        <small className="block">
                          {r.item.project} · {r.item.market}
                        </small>
                      </span>
                      <span>
                        {r.item.section || "Unmapped"}{" "}
                        {r.auto && (
                          <small className="text-amber-800">Suggested</small>
                        )}
                        <small className="block">
                          {lookup(r.item.section)?.title}
                        </small>
                      </span>
                      <span>
                        {kinds[r.item.kind]} · {usd(r.item.amount, 2)}/
                        {r.item.unit}
                        <small
                          className={
                            r.problem
                              ? "block text-destructive"
                              : "block text-muted-foreground"
                          }
                        >
                          {r.skip
                            ? "Skipped"
                            : r.problem ||
                              (r.duplicate ? "Duplicate" : r.item.effective)}
                        </small>
                      </span>
                    </button>
                  </div>
                  {focus === r.row && (
                    <ReviewEdit
                      row={r}
                      update={(patch) => modify(r.row, patch)}
                    />
                  )}
                </div>
              ))}
            </div>
            {items.length > 15 && (
              <div className="flex items-center justify-end gap-3">
                <Button
                  variant="outline"
                  disabled={!page}
                  onClick={() => turn(page - 1)}
                >
                  Previous
                </Button>
                {page + 1} / {Math.ceil(items.length / 15)}
                <Button
                  variant="outline"
                  disabled={(page + 1) * 15 >= items.length}
                  onClick={() => turn(page + 1)}
                >
                  Next
                </Button>
              </div>
            )}
            <Input
              placeholder="Estimator name"
              maxLength={100}
              value={actor}
              onChange={(e) => sign(e.target.value)}
            />
            <label className="flex items-start gap-2">
              <input
                className="mt-1"
                type="checkbox"
                checked={confirmed}
                onChange={(e) => confirm(e.target.checked)}
              />
              I reviewed the selected records and their codes for sharing in the
              company library. No live estimate will be changed.
            </label>
            {mutation.isError && (
              <p role="alert" className="text-destructive">
                {errMsg(mutation.error)}
              </p>
            )}
            <Button
              disabled={
                !actor.trim() ||
                !!issues ||
                !ready.length ||
                !confirmed ||
                mutation.isPending
              }
              onClick={() =>
                mutation.mutate(
                  { data: { actor, items: ready.map((r) => r.item) } },
                  {
                    onSuccess: async (result) => {
                      await qc.invalidateQueries({
                        queryKey: getListCostRatesQueryKey(),
                      });
                      finish(
                        `${result.saved} saved · ${result.duplicates + items.filter((r) => !r.skip && r.duplicate).length} duplicates skipped · ${items.filter((r) => r.skip).length} excluded`,
                      );
                    },
                  },
                )
              }
            >
              <Check className="mr-2 size-4" />
              {mutation.isPending
                ? "Importing…"
                : `Import ${ready.length} records`}
            </Button>
          </fieldset>
        )}
        {error && (
          <p className="mt-3 text-destructive" role="alert">
            {error}
          </p>
        )}
      </Panel>
    </div>
  );
}
function ReviewEdit({
  row,
  update,
}: {
  row: Staged;
  update: (patch: Partial<Staged>) => void;
}) {
  const [query, search] = useState("");
  const r = row.item;
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {keys
        .filter(
          (k): k is Exclude<Key, "total"> =>
            k !== "total",
        )
        .map((k) => (
          <Field key={k} label={columns[k][0]}>
            {k === "kind" ? (
              <NativeSelect
                options={opt}
                value={r.kind}
                onChange={(e) =>
                  update({
                    item: { ...r, kind: e.target.value as RateItem["kind"] },
                  })
                }
              />
            ) : (
              <Input
                value={Number.isNaN(r[k]) ? "" : (r[k] ?? "")}
                type={
                  k === "effective"
                    ? "date"
                    : ["quantity","laborHours","gsf", "amount"].includes(k)
                      ? "number"
                      : "text"
                }
                step="any"
                onChange={(e) => {
                  const v = e.target.value;
                  update({
                    item: {
                      ...r,
                      [k]:
                        ["quantity","laborHours","gsf"].includes(k) && !v
                          ? undefined
                          : ["quantity","laborHours","gsf", "amount"].includes(k)
                            ? Number(v)
                            : v,
                    },
                    auto: k === "section" ? false : row.auto,
                  });
                }}
              />
            )}
          </Field>
        ))}
      <div className="col-span-full">
        <Input
          placeholder="Find a MasterFormat section by code or title"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {query &&
          searchSections(query, "2018", { limit: 6, maxLevel: 4 })
            .filter((s) => s.level > 1)
            .map((s) => (
              <button
                key={s.number}
                className="block p-1 text-left underline"
                onClick={() => {
                  update({ item: { ...r, section: s.number }, auto: false });
                  search("");
                }}
              >
                {s.number} · {s.title}
              </button>
            ))}
      </div>
    </div>
  );
}
