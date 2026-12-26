// Prepares an empty test database exactly as a first server start would.
import { pool } from "@workspace/db";
import { runDataMigrations } from "../src/lib/migrations";
import { ensureSeedData } from "../src/lib/seedData";

async function main() {
  await runDataMigrations();
  await ensureSeedData();
  await pool.end();
}
void main();
