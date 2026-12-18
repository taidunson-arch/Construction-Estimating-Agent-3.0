/**
 * In-memory relational store that stands in for Postgres/Drizzle in the
 * Claude artifact build. Every table is a Map keyed by the row's primary key
 * (numeric `id`, or `slug` for skill files). All timestamps are ISO strings.
 *
 * Writes are applied in memory synchronously and mirrored to an optional
 * persistence backend (the artifact's `db` capability) in the background.
 */
export type Row = Record<string, unknown>;

export const TABLES = [
  "pursuits",
  "estimate_line_items",
  "agent_messages",
  "review_gates",
  "audit_reports",
  "skill_files",
  "memory_pages",
  "audit_log",
  "backtest_records",
  "production_readiness",
  "shadow_runs",
  "firm_settings",
] as const;
export type TableName = (typeof TABLES)[number];

const KEY_FIELD: Partial<Record<TableName, string>> = { skill_files: "slug" };

export interface PersistBackend {
  put(table: TableName, key: string, data: Row): Promise<void>;
  remove(table: TableName, key: string): Promise<void>;
}

export type TableDump = Record<TableName, Row[]>;

export class Store {
  private tables = new Map<TableName, Map<string, Row>>();
  private pending: Promise<unknown>[] = [];
  private writeErrors = 0;
  public onWriteError: ((err: unknown) => void) | null = null;

  constructor(public backend: PersistBackend | null = null) {
    for (const t of TABLES) this.tables.set(t, new Map());
  }

  static fromDump(dump: Partial<TableDump>, backend: PersistBackend | null = null): Store {
    const s = new Store(backend);
    for (const t of TABLES) {
      for (const row of dump[t] ?? []) {
        s.tables.get(t)!.set(keyOf(t, row), { ...row });
      }
    }
    return s;
  }

  dump(): TableDump {
    const out = {} as TableDump;
    for (const t of TABLES) out[t] = this.all(t);
    return out;
  }

  count(table: TableName): number {
    return this.tables.get(table)!.size;
  }

  all<T extends object = Row>(table: TableName): T[] {
    const rows = Array.from(this.tables.get(table)!.values());
    const key = KEY_FIELD[table];
    if (key) rows.sort((a, b) => String(a[key]).localeCompare(String(b[key])));
    else rows.sort((a, b) => Number(a.id) - Number(b.id));
    return rows as unknown as T[];
  }

  where<T extends object = Row>(table: TableName, pred: (row: T) => boolean): T[] {
    return this.all<T>(table).filter(pred);
  }

  get<T extends object = Row>(table: TableName, key: number | string): T | undefined {
    return this.tables.get(table)!.get(String(key)) as T | undefined;
  }

  first<T extends object = Row>(table: TableName): T | undefined {
    return this.all<T>(table)[0];
  }

  nextId(table: TableName): number {
    let max = 0;
    for (const row of this.tables.get(table)!.values()) {
      const id = Number(row.id);
      if (Number.isFinite(id) && id > max) max = id;
    }
    return max + 1;
  }

  insert<T extends object = Row>(table: TableName, data: object): T {
    const key = KEY_FIELD[table];
    const row: Row = key ? { ...(data as Row) } : { id: this.nextId(table), ...(data as Row) };
    const k = keyOf(table, row);
    this.tables.get(table)!.set(k, row);
    this.persist(this.backend?.put(table, k, row));
    return row as T;
  }

  update<T extends object = Row>(table: TableName, key: number | string, patch: object): T | undefined {
    const existing = this.tables.get(table)!.get(String(key));
    if (!existing) return undefined;
    const row: Row = { ...existing, ...(patch as Row) };
    this.tables.get(table)!.set(String(key), row);
    this.persist(this.backend?.put(table, String(key), row));
    return row as T;
  }

  delete<T extends object = Row>(table: TableName, key: number | string): T | undefined {
    const existing = this.tables.get(table)!.get(String(key));
    if (!existing) return undefined;
    this.tables.get(table)!.delete(String(key));
    this.persist(this.backend?.remove(table, String(key)));
    return existing as T;
  }

  deleteWhere(table: TableName, pred: (row: Row) => boolean): number {
    let n = 0;
    for (const row of this.all(table)) {
      if (pred(row)) {
        this.delete(table, keyOf(table, row));
        n += 1;
      }
    }
    return n;
  }

  private persist(p: Promise<unknown> | undefined) {
    if (!p) return;
    const tracked = p.catch((err) => {
      this.writeErrors += 1;
      this.onWriteError?.(err);
    });
    this.pending.push(tracked);
    if (this.pending.length > 500) this.pending = this.pending.slice(-100);
  }

  /** Wait for every mirrored write issued so far. */
  async flush(): Promise<void> {
    await Promise.all(this.pending);
    this.pending = [];
  }

  get failedWrites(): number {
    return this.writeErrors;
  }
}

export function keyOf(table: TableName, row: Row): string {
  const key = KEY_FIELD[table] ?? "id";
  return String(row[key]);
}

export const nowIso = () => new Date().toISOString();
