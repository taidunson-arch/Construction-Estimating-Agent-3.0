import {
  db,
  memoryPagesTable,
  pursuitsTable,
} from "@workspace/db";
import {
  type BidSheet,
  type SubHistory,
  SaveBidSheetBody,
} from "@workspace/api-zod";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  level,
  issue,
  canonical,
  clean,
} from "@workspace/masterformat/leveling";
import { appendAuditEntry, type AuditTransaction } from "./auditLog";
import { BID_ENTITY, readRecords, writeRecord } from "./records";
import { signers } from "./identity";
export async function workspace(
  id: number,
  client: typeof db | AuditTransaction = db,
) {
  const log = await readRecords(client, BID_ENTITY, (row) => ({
    ...SaveBidSheetBody.parse(row.data),
    revision: row.id,
  }));
  const pages = await client
    .select()
    .from(memoryPagesTable)
    .where(eq(memoryPagesTable.entityType, "subcontractor"));
  const memory: SubHistory[] = pages.map((p) => ({
    vendor: p.title,
    aliases: p.aliases ?? [],
    summary: p.summary,
    trade: "",
    count: 0,
    wins: 0,
    exclusions: [],
    trend: "",
  }));
  const sheets: BidSheet[] = [],
    seen = new Set<string>();
  const stats = new Map<
    string,
    {
      vendor: string;
      trade: string;
      wins: number;
      count: number;
      deltas: number[];
      ex: Map<string, number>;
    }
  >();
  for (const row of log) {
    const s = row.value;
    const key = `${row.pursuitId}:${s.key}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (row.pursuitId === id) {
      sheets.push(s);
      continue;
    }
    // Prior pursuits contribute aggregated patterns only. Never disclose their proposal amounts or names.
    const { median } = level(s);
    for (const b of s.bids) {
      const vendor = canonical(b.vendor, memory),
        k = JSON.stringify([clean(s.trade), clean(vendor)]);
      if (!stats.has(k))
        stats.set(k, {
          vendor,
          trade: s.trade,
          wins: 0,
          count: 0,
          deltas: [],
          ex: new Map(),
        });
      const a = stats.get(k)!;
      a.count++;
      if (s.selected === b.vendor) a.wins++;
      if (median && s.bids.length >= 2)
        a.deltas.push((b.amount / median - 1) * 100);
      b.cells.forEach((c, i) => {
        if (c.status === "excluded") {
          const label = clean(s.scope[i].name);
          a.ex.set(label, (a.ex.get(label) ?? 0) + 1);
        }
      });
    }
  }
  for (const a of stats.values())
    memory.push({
      vendor: a.vendor,
      trade: a.trade,
      aliases: [],
      summary: "",
      count: a.count,
      wins: a.wins,
      exclusions: [...a.ex]
        .filter(([, n]) => n >= 2)
        .map(([label, n]) => `${label} (${n}×)`),
      trend: a.deltas.length
        ? `${(a.deltas.reduce((n, v) => n + v, 0) / a.deltas.length).toFixed(1)}% vs prior bid medians`
        : "",
    });
  return { sheets, memory };
}
export async function saveSheet(
  tx: AuditTransaction,
  id: number,
  input: BidSheet,
) {
  const [p] = await tx
    .select()
    .from(pursuitsTable)
    .where(eq(pursuitsTable.id, id))
    .for("update");
  if (!p) throw new RangeError("Unknown pursuit.");
  const error = issue(input);
  if (error) throw new RangeError(error);
  if (
    input.selected &&
    (p.stage >= 7 ||
      p.status !== "active" ||
      !signers(p).includes(input.actor))
  )
    throw new RangeError(
      "Selection requires an assigned reviewer on an active, unsubmitted pursuit.",
    );
  const { sheets, memory } = await workspace(id, tx);
  const old = sheets.find((s) => s.key === input.key);
  if (
    input.key ? !old || old.revision !== input.revision : input.revision !== 0
  )
    return null;
  if (
    sheets.some(
      (s) => s.key !== input.key && clean(s.trade) === clean(input.trade),
    )
  )
    throw new RangeError(
      "Open the existing package for this trade or give it a distinct name.",
    );
  if (
    new Set(input.bids.map((b) => clean(canonical(b.vendor, memory)))).size !==
    input.bids.length
  )
    throw new RangeError("Two bidders refer to the same subcontractor.");
  const sheet = { ...input, key: input.key || randomUUID() };
  const row = await writeRecord(tx, {
    entityType: BID_ENTITY,
    recordKey: sheet.key,
    pursuitId: id,
    actor: sheet.actor,
    data: sheet,
  });
  await appendAuditEntry(
    {
      pursuitId: id,
      actor: sheet.actor,
      action: sheet.selected
        ? "bid_selection_recorded"
        : "bid_comparison_saved",
      entityType: BID_ENTITY,
      detail: JSON.stringify({ ...sheet, revision: row.id }),
    },
    tx,
  );
  return { ...sheet, revision: row.id };
}
