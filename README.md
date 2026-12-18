# Cascadia Precon — Construction Estimating Agent

AI-assisted construction estimating for multifamily, mixed-use, adaptive reuse, and substantial-rehab projects (25,000–300,000 SF) in OR, CA, and WA. Implements the *Thin Harness / Fat Skills* architecture with Claude, a deterministic calculation engine with independent A10 Auditor verification, an A14 regulatory rules engine, project memory, sign-off gates, a hash-chained audit log, Excel workbook / Basis-of-Estimate export, SME trace review, hillclimbing, and production-readiness / shadow-mode tracking.

This repository is the **platform-independent build** of the application that was originally developed on Replit. It runs anywhere Node.js 22+ and PostgreSQL are available (Docker, Railway, Render, Fly.io, a VPS, or your laptop). See [docs/MIGRATION.md](docs/MIGRATION.md) for exactly what changed versus the Replit version and [docs/preview](docs/preview) for screenshots of every page.

## What is in the box

| Path | What it is | Served at |
| --- | --- | --- |
| `artifacts/api-server` | Express 5 API, Claude tool-use harness, calc/audit/regulatory engines, seed data, xlsx export | `/api/*` |
| `artifacts/estimating-agent` | React 19 + Vite + Tailwind 4 web app (dashboard, pursuits, chat, skills, memory, regulatory, audit, settings, readiness, user guide) | `/` |
| `artifacts/estimating-agent-deck` | 16-slide React presentation deck | `/estimating-agent-deck/` |
| `artifacts/mockup-sandbox` | Component preview sandbox (developer tool only, not deployed) | dev: `http://localhost:8081/__mockup` |
| `lib/db` | Drizzle ORM schema (12 tables) + `drizzle-kit push` | — |
| `lib/api-spec` | OpenAPI 3.1 spec + Orval codegen for the React Query client and Zod validators | — |
| `lib/api-client-react`, `lib/api-zod` | Generated client hooks / request & response schemas | — |
| `lib/integrations-anthropic-ai` | Anthropic SDK client + batch helpers | — |
| `scripts/src/smoke-test.ts` | End-to-end API smoke test (57 checks across every route) | — |

In production a **single Node process** serves the API and both built frontends (this replaces the path router Replit placed in front of the artifacts).

## Quick start (Docker, recommended)

```bash
cp .env.example .env            # set ANTHROPIC_API_KEY
docker compose up --build
```

Open http://localhost:8080 (deck at http://localhost:8080/estimating-agent-deck/). Postgres data persists in the `pgdata` volume. The container syncs the schema with `drizzle-kit push` on start and the API seeds demo pursuits, skills, memory pages, back-tests and readiness data into an empty database.

## Quick start (local Node)

Requirements: Node.js ≥ 22, pnpm 10 (`corepack enable`), PostgreSQL 14+.

```bash
pnpm install
export DATABASE_URL=postgresql://postgres:postgres@localhost:5432/estimating_agent
export ANTHROPIC_API_KEY=sk-ant-...          # optional; needed for the Claude chat + hillclimb analysis
pnpm run db:push                             # create / sync tables
pnpm run dev                                 # API on :8080 (NODE_ENV=development) + web on :19171 with /api proxied
```

Other scripts:

| Command | Purpose |
| --- | --- |
| `pnpm run build` | Typecheck everything and build the API bundle + all frontends |
| `pnpm start` | Run the production bundle (set `NODE_ENV=production PORT=8080 DATABASE_URL=...`) — serves API + web + deck |
| `pnpm test` | Deterministic engine unit tests (`node --test`) |
| `API_BASE=http://127.0.0.1:8080 pnpm --filter @workspace/scripts run smoke` | End-to-end API smoke test against a running server |
| `pnpm run dev:deck` | Slides deck dev server on :25101 |
| `pnpm --filter @workspace/api-spec run codegen` | Regenerate React Query hooks + Zod schemas from `lib/api-spec/openapi.yaml` |
| `pnpm --filter @workspace/estimating-agent-deck run validate-slides` | Validate the deck manifest |

## Configuration

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `ANTHROPIC_API_KEY` | for Claude features | Direct Anthropic API key. Legacy `AI_INTEGRATIONS_ANTHROPIC_API_KEY` is still honoured. |
| `ANTHROPIC_BASE_URL` | no | Point the SDK at a gateway/proxy. Legacy `AI_INTEGRATIONS_ANTHROPIC_BASE_URL` is honoured. |
| `PORT` | yes (Docker sets 8080) | API / web port |
| `NODE_ENV` | no | `production` enables static serving of the built frontends and JSON logs |
| `SERVE_STATIC` | no | `true`/`false` to force static serving on or off |
| `STATIC_ROOT` | no | Repo root containing the built `artifacts/*/dist` folders (auto-detected) |
| `SKIP_DB_PUSH` | no | `true` to skip `drizzle-kit push` in `scripts/start.sh` |
| `LOG_LEVEL` | no | pino level (default `info`) |

The Claude model is `claude-sonnet-5-5` (`CLAUDE_MODEL` in `artifacts/api-server/src/lib/claudeHarness.ts`). Without an API key every non-Claude feature works; the chat returns a clear error event and the hillclimb analyzer falls back to its deterministic recommendation.

## Deploying

The repo ships ready-made configs for the cheapest practical hosts:

* **Railway** (`railway.json`) — *recommended: easiest and cheapest.* New project → Deploy from GitHub repo → add a **PostgreSQL** plugin → set `ANTHROPIC_API_KEY`. Railway injects `DATABASE_URL` and `PORT`. Hobby plan ($5/mo credit) comfortably runs this app + Postgres.
* **Render** (`render.yaml`) — Blueprint deploy: web service (Docker) + managed Postgres. Starter web ($7/mo) + Basic Postgres ($6/mo); the free web tier also works but sleeps when idle.
* **Fly.io / any Docker host** — `docker build -t estimating-agent .` then run with `DATABASE_URL`, `ANTHROPIC_API_KEY`, `PORT=8080`. Pair with a free **Neon** or **Supabase** Postgres if the host has no database.
* **A single VPS** (Hetzner/DigitalOcean $4–6/mo) — `docker compose up -d` gives you app + Postgres on one box.

Health check: `GET /api/healthz`.

### Claude artifact build (no server, no third-party host)

`artifacts/estimating-agent` also builds as a self-contained **Claude artifact**: the whole Express API is re-implemented in the browser (`src/artifact/local-api`), rows persist in the artifact's shared database, chat runs through the viewer's Claude plan via the `sample` capability, and exports go through the `downloads` capability. The live copy is at <https://claude.ai/artifact/RD9tLUHnW7qYat6Uqqitv4>.

```bash
pnpm --filter @workspace/estimating-agent run seed:artifact    # regenerates artifact/public/seed.json
pnpm --filter @workspace/estimating-agent run build:artifact   # -> artifacts/estimating-agent/dist/artifact
```

Publish `dist/artifact/artifact.html` as `index.html` together with `assets/` and `seed.json`, and declare `db`, `sample` and `downloads`. Without a database the page runs in **demo mode** (seed data, nothing saved). Routes are hash-based (`#pursuit-1`, `#skills`, `#firm-settings`, ...). See `docs/ARTIFACT.md` for the behaviour differences from the server clone.

## Architecture notes

* **Thin Harness / Fat Skills** — `claudeHarness.ts` builds the system prompt from the pursuit snapshot, preloaded project memory, the A14 regulatory snapshot, the latest A10 audit and the *skill files* selected by the deterministic resolver. Six task-shaped tools run in code: `lookup_project_memory`, `evaluate_regulatory_rules`, `solve_commercial_scenarios`, `propose_estimate_line_item`, `run_parametric_generator`, `run_independent_audit`.
* **Zero math in the model** — `calcEngine.ts` (extensions, markups, circular bond/insurance/tax solver, tiered bond iteration, AACE 56R-08 ranges) and `auditorEngine.ts` (separate-path integer-cents recalculation + QA checks) are pure TypeScript; the audit must show $0.00 variance before release.
* **Governance** — review gates 0–3 with named sign-offs, append-only SHA-256 hash-chained audit log (`auditLog.ts`), AI-unconfirmed flag on agent-proposed line items, SME trace review and Golden-Dataset back-tests.
* **Codegen contract** — the OpenAPI spec is the source of truth; run codegen after editing it.
