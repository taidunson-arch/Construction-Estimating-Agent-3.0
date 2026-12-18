# Replit → standalone migration notes

This branch is a functionally equivalent, platform-independent clone of the Replit application. The original Replit workspace and its database were **not** modified; nothing here connects to the production database.

## Replit-specific pieces and their replacements

| Replit dependency | Where it was used | Replacement |
| --- | --- | --- |
| Replit **AI Integrations proxy** (`AI_INTEGRATIONS_ANTHROPIC_BASE_URL` / `_API_KEY`, billed through Replit) | `lib/integrations-anthropic-ai/src/client.ts` | Direct Anthropic SDK with `ANTHROPIC_API_KEY` (+ optional `ANTHROPIC_BASE_URL`). Legacy variable names still work. Client is created lazily so the app boots and every non-Claude feature works without a key. |
| **Platform path router** (`.replit-artifact/artifact.toml`: `/api` → api-server:8080, `/` → web static, `/estimating-agent-deck/` → deck static, SPA rewrites) | deployment | `artifacts/api-server/src/lib/staticFrontends.ts` — the API server serves both built frontends with SPA fallback in production; `/api/*` unknown routes return JSON 404. In development Vite proxies `/api` to the API server. |
| `PORT` / `BASE_PATH` injected per artifact | all `vite.config.ts` | Same defaults baked in (web 19171 `/`, deck 25101 `/estimating-agent-deck/`, sandbox 8081 `/__mockup`); still overridable by env. |
| `@replit/vite-plugin-cartographer`, `@replit/vite-plugin-dev-banner`, `@replit/vite-plugin-runtime-error-modal` | Vite dev experience only | Removed. Vite's built-in error overlay remains. No UI/behaviour change in the shipped app. |
| `@replit/connectors-sdk` (root dependency) | unused by any source file | Removed. |
| `.replit`, `.replitignore`, `replit.md`, `.agents/` (Replit Agent memory + asset metadata) | Replit tooling | Removed; `replit.md` operational notes folded into `README.md`. |
| Post-merge hook (`scripts/post-merge.sh`: install + `drizzle-kit push`) | Replit git hook | Kept as a plain script; the same schema sync now runs from `scripts/start.sh` on container start. |
| Autoscale deployment (`.replit` `[deployment]`) | hosting | `Dockerfile`, `docker-compose.yml`, `render.yaml`, `railway.json`. |
| `pnpm-workspace.yaml` overrides excluding every non-linux-x64 native binary | Replit image size | Removed so installs work on macOS/Windows/ARM dev machines. Everything else (minimum release age, security overrides, catalog) kept. |
| Node 24 module | runtime | Verified on Node 22.23 (Dockerfile uses `node:22-bookworm-slim`); Node 24 also works. |

## Code changes outside of de-Replit-ing

* `artifacts/estimating-agent-deck/src/widgets/ImportedChart.tsx` — one `reduce<number>` type annotation so `pnpm run typecheck` passes under the current TypeScript resolution (no runtime change).
* `artifacts/api-server/package.json` — added `tsx` dev dependency and a `test` script so the existing `calcEngine.test.ts` can run (`pnpm test`).
* `scripts/src/smoke-test.ts` — new end-to-end API test exercising every route in the OpenAPI spec.
* `artifacts/estimating-agent/index.html` — meta description no longer says "built on Replit".

## What was verified in the isolated test environment

Environment: throw-away PostgreSQL 16 cluster on `127.0.0.1:5433`, database `estimating_clone_test`, schema pushed with `drizzle-kit`, auto-seeded by the API on first boot. No production credentials or data were used.

| Check | Result |
| --- | --- |
| `pnpm install` (lockfile regenerated without Replit packages) | ok |
| `pnpm run typecheck` (libs, api-server, web, deck, sandbox, scripts) | ok |
| `pnpm test` — circular bond/insurance/margin formula, tiered bond solver vs A10 separate path | 2/2 pass |
| `pnpm -r run build` — API bundle (esbuild), web, deck, sandbox (Vite) | ok |
| API smoke test, every route (pursuits CRUD, parametric generation, line items, commercial solver, A10 audit + override, gates, xlsx workbook + Basis-of-Estimate export, skills versioning, memory CRUD, 19 regulatory rules + evaluation, hash-chained audit log, back-tests, settings, readiness criteria, shadow runs, SME review, hillclimb, validation errors, cascade delete) | 57/57 pass |
| Claude harness: SSE chat streaming, two deterministic tool calls (`evaluate_regulatory_rules`, `run_independent_audit`), tool-result round trip, trace/tokens/cost persisted, audit-log entry, SME review + promote-to-eval, hillclimb JSON patch | pass against an Anthropic Messages API emulator (`stream` + non-stream) |
| Static serving: `/`, deep SPA routes, `/estimating-agent-deck/`, `/estimating-agent-deck/slideN`, `/api/unknown` → JSON 404 | ok |
| Browser run (Playwright/Chromium): dashboard, new-pursuit dialog, pursuit estimate / commercial / auditor (run audit) / gates tabs, live chat with trace, skills, memory, regulatory evaluate, audit & back-test, settings, readiness + cluster analysis, user guide + chapter, 404 page, mobile nav, deck viewer + 3 slides — no console errors, no error boundaries | 21/21 pages |
| Vite dev mode (web :19171 with `/api` proxy, deck :25101) | ok |

Screenshots from the browser run are in `docs/preview/`.

## Not replicated (and why)

1. **Replit AI Integrations billing.** Claude usage is now billed to your own Anthropic account via `ANTHROPIC_API_KEY`. A live Claude round trip could not be executed from the build environment without a key; the harness was validated against a protocol-accurate emulator instead.
2. **Replit Agent artifacts not stored in git** — the generated `Cascadia-Precon-Estimating-Agent-Deck.pptx` (`.local/outputs/`) and `Cascadia-Precon-User-Guide.pdf` (`generated-artifacts/`) referenced by `.agents/agent_assets_metadata.toml` live in Replit's object storage, not in the repository. The in-app User Guide (`/guide`, print-friendly) and the live deck (`/estimating-agent-deck/`) that they were exported from are fully present. Download the files from the Replit workspace if you want to keep them.
3. **Replit "Canvas"/mockup design tool and slide thumbnail/export tooling.** `artifacts/mockup-sandbox` still builds and runs as a dev server, but its purpose (previewing components for the Replit Agent) and the deck's in-platform thumbnail/PPTX export pipeline are Replit-side services. The deck itself, including its in-browser SDM editing layer, runs unchanged.
4. **Autoscale-to-zero hosting.** Replit Autoscale scaled the API to zero between requests. Equivalent behaviour on Render's free tier (sleeps when idle) or Fly.io (`auto_stop_machines`); Railway Hobby runs continuously.
