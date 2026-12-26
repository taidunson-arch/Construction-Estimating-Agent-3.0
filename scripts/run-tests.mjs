// Runs every test. Database tests use a throwaway database that is dropped afterwards.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const name = `estimating_test_${process.pid}`;
const url = new URL(process.env.DATABASE_URL);
url.pathname = `/${name}`;
const env = {
  ...process.env,
  DATABASE_URL: url.toString(),
  NODE_ENV: "production",
  LOG_LEVEL: "silent",
  OWNER_EMAILS: "",
  // Tests never call the model; the client only needs these to load.
  AI_INTEGRATIONS_ANTHROPIC_BASE_URL: "http://127.0.0.1:9",
  AI_INTEGRATIONS_ANTHROPIC_API_KEY: "test",
};
const run = (cmd, args, extra = env) => execFileSync(cmd, args, { cwd: root, env: extra, stdio: "inherit" });
const tsx = (args) => run("pnpm", ["--filter", "@workspace/scripts", "exec", "tsx", ...args]);
const testsIn = (dir) =>
  readdirSync(path.join(root, dir), { recursive: true })
    .filter((f) => f.endsWith(".test.ts"))
    .map((f) => path.join(root, dir, f));

run("psql", [process.env.DATABASE_URL, "-qc", `create database ${name}`], process.env);
const failed = [];
function attempt(args) {
  try {
    tsx(args);
  } catch {
    failed.push(path.relative(root, args.find((a) => a.endsWith(".ts"))));
    process.exitCode = 1;
  }
}
try {
  run("pnpm", ["--filter", "@workspace/db", "run", "push"]);
  tsx([path.join(root, "artifacts/api-server/test/setup.ts")]);
  // One file at a time: they share the database, and opt-in database tests read this flag.
  for (const file of [...testsIn("artifacts/api-server/test"), ...testsIn("artifacts/api-server/src")])
    if (!file.endsWith("setup.ts")) attempt([file, "--integration"]);
  attempt(["--test", path.join(root, "scripts/src/section-allocations.test.ts"), ...testsIn("artifacts/estimating-agent/src")]);
  if (failed.length) console.error(`Failed: ${failed.join(", ")}`);
} finally {
  run("psql", [process.env.DATABASE_URL, "-qc", `drop database if exists ${name} with (force)`], process.env);
}
