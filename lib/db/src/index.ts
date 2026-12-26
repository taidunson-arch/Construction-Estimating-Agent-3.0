import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  statement_timeout: 60_000,
});
// Hosted Postgres closes idle connections. Without a listener that ends the process.
pool.on("error", (err) => {
  process.stderr.write(`Postgres pool connection error: ${err.message}\n`);
});
export const db = drizzle(pool, { schema });

export * from "./schema";
