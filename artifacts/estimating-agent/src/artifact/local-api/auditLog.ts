/**
 * Section 5: append-only SHA-256 hash-chained audit log, runtime-agnostic
 * port of the server's auditLog.ts (Web Crypto instead of node:crypto).
 */
import { Store, nowIso } from "./store";

const GENESIS_HASH = "0".repeat(64);

export interface AuditLogRow {
  id: number;
  pursuitId: number | null;
  actor: string;
  action: string;
  entityType: string;
  detail: string;
  prevHash: string;
  entryHash: string;
  createdAt: string;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function computeHash(payload: {
  pursuitId: number | null;
  actor: string;
  action: string;
  entityType: string;
  detail: string;
  prevHash: string;
}): Promise<string> {
  // Same canonical payload as the server: JSON array of the six fields.
  return sha256Hex(
    JSON.stringify([
      payload.pursuitId,
      payload.actor,
      payload.action,
      payload.entityType,
      payload.detail,
      payload.prevHash,
    ]),
  );
}

export async function appendAuditEntry(
  store: Store,
  params: { pursuitId?: number | null; actor: string; action: string; entityType: string; detail: string },
): Promise<AuditLogRow> {
  const rows = store.all<AuditLogRow>("audit_log");
  const latest = rows[rows.length - 1];
  const prevHash = latest ? latest.entryHash : GENESIS_HASH;
  const pursuitId = params.pursuitId ?? null;
  const entryHash = await computeHash({
    pursuitId,
    actor: params.actor,
    action: params.action,
    entityType: params.entityType,
    detail: params.detail,
    prevHash,
  });
  return store.insert<AuditLogRow>("audit_log", {
    pursuitId,
    actor: params.actor,
    action: params.action,
    entityType: params.entityType,
    detail: params.detail,
    prevHash,
    entryHash,
    createdAt: nowIso(),
  });
}

export async function verifyAuditChain(store: Store): Promise<{ chainValid: boolean; totalEntries: number }> {
  const rows = store.all<AuditLogRow>("audit_log");
  let expectedPrev = GENESIS_HASH;
  for (const row of rows) {
    if (row.prevHash !== expectedPrev) return { chainValid: false, totalEntries: rows.length };
    const recomputed = await computeHash({
      pursuitId: row.pursuitId,
      actor: row.actor,
      action: row.action,
      entityType: row.entityType,
      detail: row.detail,
      prevHash: row.prevHash,
    });
    if (recomputed !== row.entryHash) return { chainValid: false, totalEntries: rows.length };
    expectedPrev = row.entryHash;
  }
  return { chainValid: true, totalEntries: rows.length };
}
