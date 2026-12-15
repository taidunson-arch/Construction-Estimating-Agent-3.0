import crypto from "node:crypto";
import { desc } from "drizzle-orm";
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

export async function appendAuditEntry(params: {
  pursuitId?: number | null;
  actor: string;
  action: string;
  entityType: string;
  detail: string;
}) {
  const [latest] = await db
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

  const [inserted] = await db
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

export async function verifyAuditChain(): Promise<{
  chainValid: boolean;
  totalEntries: number;
}> {
  const rows = await db
    .select()
    .from(auditLogTable)
    .orderBy(auditLogTable.id);

  let expectedPrev = GENESIS_HASH;
  for (const row of rows) {
    if (row.prevHash !== expectedPrev) {
      return { chainValid: false, totalEntries: rows.length };
    }
    const recomputed = computeHash({
      pursuitId: row.pursuitId,
      actor: row.actor,
      action: row.action,
      entityType: row.entityType,
      detail: row.detail,
      prevHash: row.prevHash,
    });
    if (recomputed !== row.entryHash) {
      return { chainValid: false, totalEntries: rows.length };
    }
    expectedPrev = row.entryHash;
  }

  return { chainValid: true, totalEntries: rows.length };
}
