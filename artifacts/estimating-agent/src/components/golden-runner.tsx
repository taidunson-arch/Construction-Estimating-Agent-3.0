import { useMe } from "@/lib/me";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  type BacktestSuiteSummary,
  type GoldenInput,
  useRunBacktestSuite,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dateTime, pct, usd } from "@/lib/format";
import { errMsg } from "@/components/kit";
export function GoldenRunner({ b }: { b: BacktestSuiteSummary }) {
  const qc = useQueryClient(),
    run = useRunBacktestSuite();
  const me = useMe();
  const [inputs, preview] = useState<GoldenInput[]>([]),
    [reviewer, sign] = useState(me.name),
    [msg, say] = useState(""),
    [busy, wait] = useState(false);
  async function download() {
    try {
      const { template } = await import("@/lib/golden-workbook");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([new Uint8Array(await template(b))], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      a.download = "Golden-original-inputs.xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      say(errMsg(e));
    }
  }
  function execute() {
    if (
      inputs.length &&
      !confirm(
        `Lock ${inputs.length} verified project inputs for ${b.datasetVersion}? These cannot be replaced by a later upload.`,
      )
    )
      return;
    run.mutate(
      { data: { inputs, reviewer } },
      {
        onSuccess: (d) => {
          preview([]);
          sign(me.name);
          say(
            `${d.replays.length} of ${d.totalProjects} historical estimates regenerated. ${d.controls.length} live arithmetic checks. ${d.replayRate == null ? "No full accuracy score yet." : ""}`,
          );
          void qc.invalidateQueries({ predicate: (query) => /^\/api\/(backtests|dashboard|audit-log|readiness)/.test(String(query.queryKey[0])) });
        },
        onError: (e) => say(errMsg(e)),
      },
    );
  }
  return (
    <section className="rounded-xl border bg-card p-5 text-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl text-primary">
          Golden Dataset · {b.datasetVersion}
        </h2>
        <Button
          size="sm"
          data-testid="button-run-backtests"
          disabled={
            busy || run.isPending || (!!inputs.length && !reviewer.trim())
          }
          onClick={execute}
        >
          {run.isPending
            ? "Running…"
            : inputs.length
              ? "Lock inputs and run"
              : "Run validation"}
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-3 bg-muted rounded-lg p-3 text-xs">
        {[
          [`${b.replays.length} / ${b.totalProjects}`, "Regenerated"],
          [b.replayRate == null ? "—" : pct(b.replayRate), "Fresh pass rate"],
          [
            b.meetsPassCriterion
              ? "Met"
              : b.replayRate == null
                ? "Incomplete"
                : "Not met",
            "Release criterion",
          ],
        ].map(([v, l]) => (
          <div key={l}>
            <strong className="block font-display text-lg text-primary">
              {v}
            </strong>
            {l}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 text-xs">{(['hillclimb','held_out'] as const).map(split=>{
        const cases=b.records.filter(r=>r.datasetSplit===split);
        const results=b.replays.filter(r=>cases.some(c=>c.id===r.id));
        const scored=cases.length&&results.length===cases.length;
        return <span key={split}>{split==='hillclimb'?'Hillclimb':'Held-out'}: {results.length}/{cases.length} run{scored?` · ${pct(100*results.filter(r=>r.passed).length/results.length)} passed`:''}</span>
      })}</div>
      <p className="text-xs text-muted-foreground">
        {b.replayAt
          ? `Last check ${dateTime(b.replayAt)}. `
          : "No current replay. "}
        A3 generates quantities, A9 prices them and A10 checks the arithmetic.
        This measures the deterministic engine, not chat accuracy. All projects
        must run before scoring.
      </p>
      {b.currentInputs.length < b.totalProjects && (
        <>
          <p>
            Missing original inputs for{" "}
            {b.totalProjects - b.currentInputs.length} projects. Use documented
            pre-bid assumptions only. Reference totals cannot substitute for
            missing quantities.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={download}>
              Excel input template
            </Button>
            <label className="cursor-pointer rounded-lg border px-3 py-2 text-xs font-medium">
              Load verified inputs
              <input
                className="sr-only"
                type="file"
                accept=".xlsx"
                disabled={busy || run.isPending}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  wait(true);
                  preview([]);
                  say("");
                  try {
                    const { parseGolden } =
                      await import("@/lib/golden-workbook");
                    preview(await parseGolden(await f.arrayBuffer(), b));
                  } catch (e) {
                    say(errMsg(e));
                  } finally {
                    wait(false);
                  }
                }}
              />
            </label>
          </div>
        </>
      )}
      {inputs.length > 0 && (
        <>
          <p>Verify before locking. Only these rows will be added:</p>
          {inputs.map((i) => (
            <details key={i.id}>
              <summary>
                {i.projectName} · {i.gsf.toLocaleString()} GSF · {i.source}
              </summary>
              {Object.entries(i).map(([k, v]) => (
                <p key={k} className="text-xs">
                  {k}: {String(v)}
                </p>
              ))}
            </details>
          ))}
          <Input
            placeholder="Reviewer confirming original inputs"
            value={reviewer}
            readOnly
            onChange={(e) => sign(e.target.value)}
          />
          <button onClick={() => preview([])}>Clear import</button>
        </>
      )}
      {msg && (
        <p role="status" className="font-medium">
          {msg}
        </p>
      )}
      {!!b.controls.length && (
        <div className="border-t pt-2 text-xs">
          <strong>Active pursuit checks · excluded from accuracy</strong>
          {b.controls.map((c) => (
            <p key={c.code} className="mt-1">
              {c.code} · {usd(c.amount, 2)} · A10 Δ {usd(c.auditDelta, 2)} ·{" "}
              {c.passed ? "Pass" : "Review"}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
