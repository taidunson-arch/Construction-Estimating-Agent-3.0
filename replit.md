# [Project name]

_Replace the heading above with the project's name, and this line with one sentence describing what this app does for users._

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/scripts run estimate <pursuit.json> [outDir]` — headless run of the deterministic engines (A3 parametric, A9 solver, A14 regulatory, A10 audit, workbook) without Postgres or Claude; see `estimates/` for examples
- `pnpm --filter @workspace/scripts run hud2328 <pursuit.json> [outDir]` — restate an engine estimate on Form HUD-2328 (Schedule of Values) with MAP Guide checks
- `pnpm --filter @workspace/scripts run estimate <pursuit.json> [outDir] --masterformat [2018|2026]` — also write a workbook and Basis of Estimate organised by MasterFormat (Division → Level 2 section → line, plus a Coding Check sheet); the API exports take the same option as `?format=masterformat&edition=2018`
- `python3 scripts/masterformat/build_masterformat_edition.py --edition 2026 --input <csv-or-pdftotext.txt> --out lib/masterformat/src/data/masterformat-2026.ts` — import a MasterFormat edition's number list (2018 is loaded; 2026 is registered and awaits a CSI Dynamic Standards export)
- Pursuit `laborMode: "boli_rate_book"` re-rates labor from a transcribed BOLI rate-book JSON plus per-line crew specs (see `estimates/sitka-apartments-2026/boli-rates-2026-09-03.json`)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/masterformat` — `@workspace/masterformat`: MasterFormat number/title reference (editions, `normalizeCode`, `classifyCode`, `searchSections`, `buildMasterFormatRollup`). Data modules under `src/data/` are generated, never hand-edited. Used by `workbookBuilder` (coding option), `auditorEngine` (check `masterformat-coding`), `routes/masterformat.ts` (`/masterformat/editions|lookup|sections`) and the line-item dialog's code assist.

## Architecture decisions

- Line items keep a single `csiCode`; the coding *standard* is an output option (query param on exports, `--masterformat` on the runner, a localStorage choice in the app), not a stored column, so no schema push was needed and the default CSI workbook is unchanged apart from a "Coding Standard" row on Summary.
- MasterFormat editions are pluggable data modules with a `loaded` flag. A registered-but-unloaded edition (2026) returns 400 on exports and a plain message in the app rather than silently falling back.
- `NN 00 00` division-level codes are classed `division_placeholder`: acceptable for Class 5/4 parametric lines, a failing audit finding at Class 3 or better.

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
