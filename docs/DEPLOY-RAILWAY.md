# Deploying to Railway

Estimated cost: Hobby plan, about $5/month including Postgres at this app's size.

## Option A — dashboard (no local tooling)

1. Sign in at railway.com and create a **New Project → Deploy from GitHub repo**. Authorize the Railway GitHub app for `taidunson-arch/Construction-Estimating-Agent-3.0` if asked.
2. Pick the repo. In the service **Settings → Source**, set the branch to `claude/charming-brown-v47pbs` (or `main` once the branch is merged). Railway detects the `Dockerfile` and `railway.json` automatically.
3. In the same project, click **+ New → Database → PostgreSQL**.
4. Open the app service → **Variables** and add:
   * `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (use the "Add reference" picker)
   * `ANTHROPIC_API_KEY` = your key
   * `NODE_ENV` = `production`
   Railway injects `PORT` itself; the server reads it.
5. Open the app service → **Settings → Networking → Generate Domain**, port `8080`.
6. Watch **Deployments**. First boot runs `drizzle-kit push`, seeds demo data, and the health check hits `/api/healthz`. Open the generated domain; the deck is at `/estimating-agent-deck/`.

## Option B — CLI (one command)

```bash
npm i -g @railway/cli
railway login
ANTHROPIC_API_KEY=sk-ant-... ./scripts/deploy-railway.sh
```

The script creates the project, Postgres, the app service with wired variables, uploads the code and prints the public URL. Re-run it to redeploy. To switch the service to auto-deploy from GitHub afterwards, set its source in the dashboard (Settings → Source).

## After deploy

* Logs: `railway logs --service app` or the Deployments tab.
* Schema changes: redeploys re-run `drizzle-kit push` (set `SKIP_DB_PUSH=true` to disable).
* Your Replit production database is untouched; this deployment has its own Postgres with fresh seed data. To carry data over, `pg_dump` the Replit database and `psql` it into the Railway one (`railway connect postgres`).
