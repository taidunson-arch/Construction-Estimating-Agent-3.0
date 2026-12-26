import crypto from "node:crypto";
import { asc, desc, gt, sql } from "drizzle-orm";
import { db, auditLogTable } from "@workspace/db";

const GENESIS_HASH = "0000000000000000000000000000000000000000000000000000000000000000";

function computeHash(payload: {
  pursuitId: number | null;
  actor: string;
  action: string;
  entityType: string;
  detail: string;
  prevHash: string;
}): string {
  const raw = JSON.stringify([
    payload.pursuitId,
    payload.actor,
    payload.action,
    payload.entityType,
    payload.detail,
    payload.prevHash,
  ]);
  return crypto.createHash("sha256").update(raw).digest("hex");
}

type AuditEntry = {
  pursuitId?: number | null;
  actor: string;
  action: string;
  entityType: string;
  detail: string;
};
export type AuditTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function appendAuditEntry(params: AuditEntry, tx?: AuditTransaction) {
  if (!tx) return db.transaction(t => insertEntry(params,t));
  return insertEntry(params,tx);
}
async function insertEntry(params:AuditEntry, tx:AuditTransaction) {
  // Serialize chain tail reads across all app instances until commit.
  await tx.execute(sql`select pg_advisory_xact_lock(593417)`);
  const [latest] = await tx
    .select()
    .from(auditLogTable)
    .orderBy(desc(auditLogTable.id))
    .limit(1);

  const prevHash = latest ? latest.entryHash : GENESIS_HASH;
  const pursuitId = params.pursuitId ?? null;
  const entryHash = computeHash({
    pursuitId,
    actor: params.actor,
    action: params.action,
    entityType: params.entityType,
    detail: params.detail,
    prevHash,
  });

  const [inserted] = await tx
    .insert(auditLogTable)
    .values({
      pursuitId,
      actor: params.actor,
      action: params.action,
      entityType: params.entityType,
      detail: params.detail,
      prevHash,
      entryHash,
    })
    .returning();

  return inserted;
}

// Rows already proven intact. A full re-hash runs at start and then every ten minutes, so
// routine reads only check what was appended since.
let proven = { id: 0, hash: GENESIS_HASH, count: 0, fullAt: 0 };
const FULL_CHECK_MS = 10 * 60_000;

let rechecking: Promise<unknown> | undefined;

export async function verifyAuditChain(options: { full?: boolean } = {}): Promise<{
  chainValid: boolean;
  totalEntries: number;
}> {
  if (options.full || !proven.fullAt) return checkChain(true);
  // The periodic full re-hash runs behind the request. If it fails it clears the proof,
  // so the next read re-hashes in full and reports the break.
  if (Date.now() - proven.fullAt > FULL_CHECK_MS && !rechecking)
    rechecking = checkChain(true)
      .catch(() => (proven = { id: 0, hash: GENESIS_HASH, count: 0, fullAt: 0 }))
      .finally(() => (rechecking = undefined));
  return checkChain(false);
}

async function checkChain(full: boolean) {
  let { id, hash, count } = full ? { id: 0, hash: GENESIS_HASH, count: 0 } : proven;
  let valid = true;
  for (;;) {
    const rows = await db
      .select()
      .from(auditLogTable)
      .where(gt(auditLogTable.id, id))
      .orderBy(asc(auditLogTable.id))
      .limit(1000);
    for (const row of rows) {
      if (row.prevHash !== hash || computeHash(row) !== row.entryHash) valid = false;
      hash = row.entryHash;
      id = row.id;
      count += 1;
    }
    if (rows.length < 1000) break;
  }
  if (valid) proven = { id, hash, count, fullAt: full ? Date.now() : proven.fullAt };
  else proven = { id: 0, hash: GENESIS_HASH, count: 0, fullAt: 0 };
  return { chainValid: valid, totalEntries: count };
}
