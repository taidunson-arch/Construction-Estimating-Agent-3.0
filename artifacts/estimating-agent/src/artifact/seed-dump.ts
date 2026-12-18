/**
 * Generates the demo dataset for the Claude artifact build by running the
 * same seed routine the API server uses, against the in-memory store.
 *
 *   pnpm --filter @workspace/estimating-agent seed:artifact
 *
 * Writes artifacts/estimating-agent/artifact/public/seed.json (bundled with
 * the page for demo mode) and a flat list of documents for db_write.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Store, TABLES, keyOf } from "./local-api/store";
import { ensureSeedData } from "./local-api/seed";

async function main() {
  const store = new Store(null);
  await ensureSeedData(store);
  const dump = store.dump();

  const outDir = path.resolve(import.meta.dirname, "../../artifact/public");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, "seed.json"), JSON.stringify(dump));

  const docs: Array<{ path: string; data: Record<string, unknown> }> = [];
  for (const t of TABLES) for (const row of dump[t]) docs.push({ path: `${t}/${keyOf(t, row)}`, data: row });
  const docsOut = path.resolve(import.meta.dirname, "../../dist/seed-docs.json");
  mkdirSync(path.dirname(docsOut), { recursive: true });
  writeFileSync(docsOut, JSON.stringify(docs, null, 0));

  const counts = Object.fromEntries(TABLES.map((t) => [t, dump[t].length]));
  console.log(JSON.stringify({ seedJson: path.join(outDir, "seed.json"), docs: docs.length, counts }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
