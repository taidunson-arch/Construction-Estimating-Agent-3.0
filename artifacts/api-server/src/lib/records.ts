import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, recordRevisionsTable as records } from "@workspace/db";
import type { AuditTransaction } from "./auditLog";

export const RATE_ENTITY = "regional_cost_rate";
export const BID_ENTITY = "a6_bid_sheet";
type Client = typeof db | AuditTransaction;

type Filter = { pursuitId?: number; key?: string; history?: boolean };

// A revision's content never changes once written (only is_current does), so each one is
// read and validated once per process.
const parsed = new Map<number, unknown>();
const CACHE_LIMIT = 100_000;

function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !(value instanceof Date)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

/** Newest first. The values are shared between requests and frozen: copy before changing. */
export async function readRecords<T>(
  client: Client,
  entity: string,
  parse: (row: typeof records.$inferSelect) => T,
  filter: Filter = {},
) {
  const found = await client
    .select({ id: records.id, pursuitId: records.pursuitId })
    .from(records)
    .where(
      and(
        eq(records.entityType, entity),
        filter.history || filter.key ? undefined : eq(records.isCurrent, true),
        filter.pursuitId === undefined ? undefined : eq(records.pursuitId, filter.pursuitId),
        filter.key === undefined ? undefined : eq(records.recordKey, filter.key),
      ),
    )
    .orderBy(desc(records.id));
  const values = new Map<number, T>();
  const missing: number[] = [];
  for (const { id } of found) {
    const hit = parsed.get(id) as T | undefined;
    if (hit === undefined) missing.push(id);
    else values.set(id, hit);
  }
  for (let i = 0; i < missing.length; i += 5000) {
    const rows = await client
      .select()
      .from(records)
      .where(inArray(records.id, missing.slice(i, i + 5000)));
    for (const row of rows) {
      const value = freeze(parse(row));
      values.set(row.id, value);
      // A row written by a still-open transaction may be rolled back, but its id is never reused.
      if (parsed.size >= CACHE_LIMIT) parsed.clear();
      parsed.set(row.id, value);
    }
  }
  return found.map(({ id, pursuitId }) => ({ id, pursuitId, value: values.get(id)! }));
}

/** Callers hold the entity's advisory lock, so revisions of one key never interleave. */
export async function writeRecord(
  tx: AuditTransaction,
  row: { entityType: string; recordKey: string; pursuitId?: number; actor: string; data: object },
) {
  await tx
    .update(records)
    .set({ isCurrent: false })
    .where(
      and(
        eq(records.entityType, row.entityType),
        eq(records.recordKey, row.recordKey),
        eq(records.isCurrent, true),
        row.pursuitId === undefined ? undefined : eq(records.pursuitId, row.pursuitId),
      ),
    );
  const [saved] = await tx
    .insert(records)
    .values({ ...row, data: row.data as Record<string, unknown> })
    .returning();
  return saved;
}

/**
 * Copy records that used to live only in audit_log. Keeps the audit id as the revision
 * number because calibration reviews and bid sheets refer to it. Safe to run repeatedly.
 */
export async function backfillRecords() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(593420)`);
    const done = await tx.execute(sql`select 1 from app_meta where key = 'records_backfilled'`);
    if (done.rows.length) return;
    for (const entity of [RATE_ENTITY, BID_ENTITY]) {
      await tx.execute(sql`
        insert into record_revisions (id, entity_type, record_key, pursuit_id, actor, data, is_current, created_at)
        select id, entity_type, detail::jsonb->>'key', pursuit_id, actor, detail::jsonb,
          id = max(id) over (partition by pursuit_id, detail::jsonb->>'key'), created_at
        from audit_log where entity_type = ${entity}
        on conflict (id) do nothing`);
    }
    await tx.execute(sql`select setval(pg_get_serial_sequence('record_revisions','id'),
      greatest((select coalesce(max(id),0) from audit_log), (select coalesce(max(id),0) from record_revisions), 1))`);
    await tx.execute(sql`insert into app_meta (key, value) values ('records_backfilled', now()::text)`);
  });
}
