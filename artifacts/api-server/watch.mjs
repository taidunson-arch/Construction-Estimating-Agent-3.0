// pnpm run dev:watch: Node restarts this file when src changes; it rebuilds, then starts.
import { execFileSync, spawn } from "node:child_process";

execFileSync(process.execPath, ["./build.mjs"], { stdio: "inherit" });
// A separate process: the logger's worker thread does not work inside Node's watcher.
const env = { ...process.env };
delete env.WATCH_REPORT_DEPENDENCIES;
const server = spawn(process.execPath, ["--enable-source-maps", "./dist/index.mjs"], { stdio: "inherit", env });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
