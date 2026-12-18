#!/usr/bin/env bash
# One-shot Railway deploy from your own machine.
#   1. npm i -g @railway/cli && railway login
#   2. ANTHROPIC_API_KEY=sk-ant-... ./scripts/deploy-railway.sh [project-name]
# Creates a project, a Postgres database, an "app" service built from the Dockerfile,
# wires DATABASE_URL, sets ANTHROPIC_API_KEY, uploads the code and prints the public URL.
# Re-running against a linked project just redeploys.
set -euo pipefail
cd "$(dirname "$0")/.."
NAME="${1:-construction-estimating-agent}"
: "${ANTHROPIC_API_KEY:?Set ANTHROPIC_API_KEY in the environment first}"

if ! railway status --json >/dev/null 2>&1; then
  railway init --name "$NAME" --json >/dev/null
  railway add --database postgres --json >/dev/null
  railway add --service app \
    --variables 'DATABASE_URL=${{Postgres.DATABASE_URL}}' \
    --variables "ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}" \
    --variables 'NODE_ENV=production' --json >/dev/null
  railway link --service app >/dev/null 2>&1 || true
fi

railway up --service app --ci
railway domain --service app --port 8080 --json 2>/dev/null | sed -n 's/.*"domain": *"\([^"]*\)".*/https:\/\/\1/p' || railway domain --service app
echo "Health: GET /api/healthz  ·  Deck: /estimating-agent-deck/"
