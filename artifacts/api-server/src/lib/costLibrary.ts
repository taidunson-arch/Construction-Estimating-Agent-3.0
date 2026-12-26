import {
  historical,
  historyError,
  historyKey,
} from "@workspace/masterformat/history";
import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { classifyCode } from "@workspace/masterformat";
import {
  SaveCostRateResponse,
  type CostRate,
  type CostRateInput,
  type RateItem,
} from "@workspace/api-zod";
import { appendAuditEntry, type AuditTransaction } from "./auditLog";
import book from "../../../../estimates/sitka-apartments-2026/boli-rates-2026-09-03.json" with { type: "json" };

import { RATE_ENTITY, readRecords, writeRecord } from "./records";
const reference = (
  key: string,
  actor: string,
  data: Partial<RateItem>,
): CostRate => ({
  key,
  revision: 0,
  actor,
  archived: false,
  recorded: data.effective!,
  item: {
    market: "Portland, OR",
    name: "",
    kind: "labor",
    amount: 0,
    unit: "HR",
    effective: "",
    expires: "",
    vendor: "",
    origin: "",
    section: "",
    source: "",
    notes: "",
    ...data,
  },
});
const portland = Object.entries(book.classifications).map(([key, c]) =>
  reference("boli-" + key, "Sitka · BOLI", {
    name: c.title,
    amount:
      Math.round(
        (c.base * (1 + c.burdenPct / 100) + c.fringe + Number.EPSILON) * 100,
      ) / 100,
    effective: book.effectiveDate,
    source: book.source,
    notes: `Multnomah County · ${c.area}. ${book.edition}. Sitka loaded estimate: $${c.base} base × (1 + ${c.burdenPct}% burden) + $${c.fringe} fringe. No zone adder. Checked ${book.checkDate}. Verify project classification and wage decision.`,
  }),
);
const published = (
  market: string,
  agency: string,
  source: string,
  effective: string,
  entries: [string, number, string][],
  notes: string,
) =>
  entries.map(([name, amount, expires], i) =>
    reference(`${market.slice(0, 3)}-${i}`, agency, {
      market,
      name,
      amount,
      expires,
      effective,
      kind: "reference",
      source,
      notes,
    }),
  );
export const referenceRates = [
  ...portland,
  ...published(
    "Seattle, WA",
    "WA L&I",
    "https://www.redmond.gov/DocumentCenter/View/42541/IFB-10912-26-Attachment-F-Journey-Level-Prevailing-Wages?bidId=",
    "2026-08-31",
    [
      ["Plumbers & pipefitters", 111.59, ""],
      ["Inside electrician", 111.96, ""],
      ["Sheet metal worker", 107.92, ""],
    ],
    "King County · Journey level, wage and fringe only. Historical schedule for August 31. Check the applicable L&I decision and add employer burden before use.",
  ),
  ...published(
    "Sacramento, CA",
    "CA DIR",
    "https://www.dir.ca.gov/OPRL/2026-2/PWD/Determinations/Subtrades/SAC.html",
    "2026-08-22",
    [
      ["Plumber, steamfitter", 101.72, "2027-06-30"],
      ["Inside wireman", 96.77, "2027-01-31"],
      ["Sheet metal worker", 107.01, "2027-06-27"],
    ],
    "Sacramento County · SAC-2026-2 commercial straight-time total. Issue date shown. Check footnotes, classification and predetermined increases. Excludes employer burden.",
  ),
];

function toRate(row: Awaited<ReturnType<typeof readRecords>>[number]) {
  return SaveCostRateResponse.parse({
    ...row.data,
    key: row.recordKey,
    actor: row.actor,
    revision: row.id,
    recorded: row.createdAt.toISOString(),
  });
}
/** Latest revision of each record. Pass a key to get that record's full history. */
export async function listRates(
  client: typeof db | AuditTransaction = db,
  filter: { key?: string } = {},
) {
  return (await readRecords(client, RATE_ENTITY, filter)).map(toRate);
}
const dateOK = (s: string) =>
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
export function rateError(input: CostRateInput) {
  const r = input.item;
  if (historical(r.kind) && (r.kind !== "award" || r.project !== undefined)) {
    const issue = historyError(r);
    if (issue) return issue;
  }
  if (![r.name, r.market, r.source, r.unit, input.actor].every((v) => v.trim()))
    return "Name, market, unit, source and editor are required.";
  if (
    !dateOK(r.effective) ||
    (r.expires && (!dateOK(r.expires) || r.expires < r.effective))
  )
    return "Check the effective and end dates.";
  if (!["location", "escalation"].includes(r.kind) && r.amount <= 0)
    return "Enter a positive rate.";
  if (Number(r.amount.toFixed(4)) !== r.amount)
    return "Use up to four decimal places.";
  if (r.kind === "escalation" && (r.amount < 0 || r.amount > 100))
    return "Annual escalation must be 0–100%.";
  if (
    r.kind === "location" &&
    (!r.origin ||
      r.origin.toLowerCase() === r.market.toLowerCase() ||
      r.amount > 500)
  )
    return "Choose a different source market and a factor between −99% and 500%.";
  if (["quote", "award"].includes(r.kind) && !r.vendor)
    return "Enter a subcontractor.";
  if (r.kind === "quote" && !r.expires)
    return "Enter the quote expiration date.";
  if (
    (r.section ||
      ["quote", "award", "productivity", "material"].includes(r.kind)) &&
    classifyCode(r.section, "2018").status !== "exact"
  )
    return "Use a listed MasterFormat 2018 section, not a division heading.";
  if (r.kind === "reference") return "Published references are read-only.";
  return null;
}
export async function saveRate(
  tx: AuditTransaction,
  input: CostRateInput,
  options: { audit?: boolean; isNew?: boolean } = {},
) {
  const { item: r } = input;
  for (const k of [
    "market",
    "name",
    "source",
    "section",
    "unit",
    "vendor",
    "notes",
    "origin",
  ] as const)
    r[k] = r[k].trim();
  r.unit = ["labor", "equipment"].includes(r.kind)
    ? "HR"
    : ["location", "escalation"].includes(r.kind)
      ? "%"
      : r.unit.toUpperCase();
  const error = rateError(input);
  if (error) return { status: 400, error };
  if (r.section) r.section = classifyCode(r.section, "2018").code!;
  await tx.execute(sql`select pg_advisory_xact_lock(593418)`);
  const current = input.key
    ? (await listRates(tx, { key: input.key }))[0]
    : undefined;
  if (
    input.key
      ? !current || current.revision !== input.revision
      : input.revision !== 0 || input.archived
  )
    return {
      status: 409,
      error: "Rate changed or unavailable. Refresh and reopen the record.",
    };
  const key = current?.key ?? randomUUID();
  const row = await writeRecord(tx, {
    entityType: RATE_ENTITY,
    recordKey: key,
    actor: input.actor.trim(),
    data: { ...input, key },
  });
  if (options.audit !== false)
    await appendAuditEntry(
      {
        entityType: RATE_ENTITY,
        action: input.archived
          ? "cost_rate_archived"
          : current
            ? "cost_rate_revised"
            : "cost_rate_added",
        actor: row.actor,
        detail: JSON.stringify({ ...input, key, revision: row.id }),
      },
      tx,
    );
  return { rate: toRate(row) };
}

// One lock covers deduplication and writes. Reject the entire batch on invalid data.
export async function importHistory(
  tx: AuditTransaction,
  actor: string,
  items: RateItem[],
) {
  if (!actor.trim())
    throw new RangeError("Enter the name of the importing estimator.");
  for (const [index, item] of items.entries()) {
    const error =
      historyError(item) ||
      rateError({ item, actor, key: "", revision: 0, archived: false });
    if (error) throw new RangeError(`Selection ${index + 1}: ${error}`);
  }
  await tx.execute(sql`select pg_advisory_xact_lock(593418)`);
  const seen = new Set(
    (await listRates(tx))
      .filter((r) => historical(r.item.kind))
      .map((r) => historyKey(r.item)),
  );
  const revisions: number[] = [];
  const hash = createHash("sha256");
  for (const item of items) {
    const key = historyKey(item);
    if (seen.has(key)) continue;
    const result = await saveRate(
      tx,
      { actor, key: "", revision: 0, item, archived: false },
      { audit: false },
    );
    if (!result.rate) throw new RangeError(result.error);
    seen.add(key);
    revisions.push(result.rate.revision);
    hash.update(JSON.stringify(result.rate.item));
  }
  // One chain entry for the batch, written last so the app-wide lock is held briefly.
  if (revisions.length)
    await appendAuditEntry(
      {
        entityType: "cost_rate_batch",
        action: "cost_history_imported",
        actor: actor.trim(),
        detail: JSON.stringify({
          count: revisions.length,
          revisions,
          sha256: hash.digest("hex"),
        }),
      },
      tx,
    );
  return { saved: revisions.length, duplicates: items.length - revisions.length };
}
