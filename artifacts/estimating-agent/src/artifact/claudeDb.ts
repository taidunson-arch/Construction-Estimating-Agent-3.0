/**
 * Persistence through the artifact's `db` capability: one document per row,
 * collection per table. The whole dataset is read once at start-up into the
 * in-memory Store; every write is mirrored back.
 */
import { TABLES, type PersistBackend, type Row, type TableDump, type TableName } from "./local-api/store";

// Minimal structural typing for the parts of the db namespace we use.
interface DocSnapshot { id: string; exists: boolean; data(): Row | undefined }
interface CollectionSnapshot { docs: DocSnapshot[] }
interface DocRef { set(data: Row): Promise<unknown>; delete(): Promise<unknown> }
export interface ClaudeDb {
  doc(path: string): DocRef;
  collection(path: string): { get(): Promise<CollectionSnapshot> };
}

export async function loadAll(db: ClaudeDb): Promise<TableDump> {
  const out = {} as TableDump;
  await Promise.all(
    TABLES.map(async (t) => {
      const snap = await db.collection(t).get();
      out[t] = snap.docs.map((d) => d.data()).filter((r): r is Row => !!r);
    }),
  );
  return out;
}

export function createDbBackend(db: ClaudeDb): PersistBackend {
  // Serialize writes per document so a quick update after an insert cannot
  // overtake it.
  const chains = new Map<string, Promise<unknown>>();
  const chain = (key: string, op: () => Promise<unknown>) => {
    const prev = chains.get(key) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(op);
    chains.set(key, next);
    next.finally(() => { if (chains.get(key) === next) chains.delete(key); }).catch(() => undefined);
    return next.then(() => undefined);
  };
  return {
    put: (table: TableName, key: string, data: Row) => chain(`${table}/${key}`, () => db.doc(`${table}/${key}`).set(stripUndefined(data))),
    remove: (table: TableName, key: string) => chain(`${table}/${key}`, () => db.doc(`${table}/${key}`).delete()),
  };
}

function stripUndefined(row: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) if (v !== undefined) out[k] = v;
  return out;
}
