# Claude artifact edition

The estimating agent can be published as a Claude artifact so it runs with no server, no database host and no API key of your own. The artifact is a port of the clone, not the clone itself: the React UI is byte-for-byte the same bundle, but the Express API behind it is replaced by an in-browser implementation.

Live copy: <https://claude.ai/artifact/RD9tLUHnW7qYat6Uqqitv4> (private to the owner until shared from the artifact's Share menu).

## How it works

| Server clone | Artifact |
| --- | --- |
| Express routes under `/api` | `src/artifact/local-api/handlers.ts`: every route re-implemented, reached through a `window.fetch` shim for same-origin `/api/...` requests |
| Postgres via Drizzle | `src/artifact/local-api/store.ts`: in-memory tables with write-through to the artifact `db` capability (one document per row, collection per table) |
| `@anthropic-ai/sdk` streaming with tools | `src/artifact/sampleBridge.ts`: the `sample` capability with the same six deterministic tools, up to four rounds, text streamed via `onText` |
| Hash-chained audit log (Node `crypto`) | Same canonical payload hashed with Web Crypto SHA-256 |
| xlsx workbook + markdown proposal downloads | Same `workbookBuilder` producing bytes, saved through the `downloads` capability |
| Seed on first boot (`ensureSeedData`) | Same seed logic, dumped to `artifact/public/seed.json`; the shared database was seeded once with the 95 documents |
| Path routes (`/pursuits/1`) | Hash routes (`#pursuit-1`, `#overview`, `#skills`, `#memory`, `#regulatory`, `#audit`, `#firm-settings`, `#readiness`, `#guide`) |

If the `db` capability is unavailable (for example when the page is opened outside claude.ai) the app falls back to **demo mode**: it loads `seed.json` and keeps changes in memory only, with an amber badge saying so.

## Behaviour differences to be aware of

* **Billing.** Chat, SME review and hillclimb analysis call Claude through the viewer's own Claude plan. The first call asks the viewer for consent. There is no `ANTHROPIC_API_KEY`.
* **Token counts and cost** are stored as `null` for live turns, because `sample` does not report usage. The cost columns in the UI therefore stay empty for artifact-run conversations.
* **Model.** `sample` uses the platform's default tier rather than a pinned model id, so responses may differ from the server clone's `claude-sonnet-5-5` output.
* **Latency.** A tool-using chat turn commonly takes 30 to 90 seconds on the default tier.
* **Multi-user writes** go straight to the shared database with last-write-wins semantics. The server clone has the same semantics, but through Postgres transactions.
* **Not included:** the slides deck (`/estimating-agent-deck`), the mockup sandbox, and the Replit-stored PPTX and PDF exports.

## Building and publishing

```bash
pnpm install
pnpm --filter @workspace/estimating-agent run seed:artifact
pnpm --filter @workspace/estimating-agent run build:artifact
```

Output lands in `artifacts/estimating-agent/dist/artifact`. Publish `artifact.html` as `index.html` together with `assets/*` and `seed.json`, then declare the capabilities `{ db: {}, sample: {}, downloads: true }`. To seed a fresh artifact database, write each entry of `dist/seed-docs.json` as a document at its `path`.

## Verification performed

* Whole-monorepo typecheck and api-server unit tests pass with the shared refactors (`types.ts`, `seedDatasets.ts`, `buildEstimateWorkbookBytes`).
* Headless Chromium suite against the built artifact in demo mode: 20 of 20 steps passed with no console errors (dashboard, hash routing, commercial/auditor/gates tabs, audit run, xlsx and markdown export, new pursuit plus parametric generation, every secondary page, regulatory evaluation, audit chain verification, shadow runs, mobile layout).
* Live Claude chat and the `downloads` dialog can only be exercised inside claude.ai and were not run from the build sandbox.
