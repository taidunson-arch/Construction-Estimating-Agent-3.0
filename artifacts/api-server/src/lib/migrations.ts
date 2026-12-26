import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { PRICE } from "./claudeHarness";
import { backfillRecords } from "./records";

async function once(key: string, run: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<unknown>) {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(593422)`);
    const done = await tx.execute(sql`select 1 from app_meta where key = ${key}`);
    if (done.rows.length) return;
    await run(tx);
    await tx.execute(sql`insert into app_meta (key, value) values (${key}, now()::text)`);
  });
}

/** Data fixes that run before the server accepts requests. */
export async function runDataMigrations() {
  await backfillRecords();
  // Stored turn costs used $3/$15 instead of the published $2/$10.
  await once("turn_cost_repriced", (tx) =>
    tx.execute(sql`update agent_messages
      set estimated_cost_usd = round(((input_tokens * ${PRICE.input}::numeric + output_tokens * ${PRICE.output}::numeric) / 1000000), 4)
      where input_tokens is not null and output_tokens is not null
        and abs(estimated_cost_usd - (input_tokens * 3.0 + output_tokens * 15.0) / 1000000) < 0.0001`),
  );
  // Shadow-run latency and cost were constants; no agent run was ever timed.
  await once("shadow_telemetry_cleared", (tx) =>
    tx.execute(sql`update shadow_runs set latency_ms = null, estimated_cost_usd = null`),
  );
}
