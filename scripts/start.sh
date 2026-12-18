#!/bin/sh
# Production entrypoint: sync the Drizzle schema, then start the API + static web server.
set -e
cd "$(dirname "$0")/.."
if [ -z "$DATABASE_URL" ]; then
  echo "DATABASE_URL is required" >&2
  exit 1
fi
if [ "${SKIP_DB_PUSH:-false}" != "true" ]; then
  echo "Syncing database schema (drizzle-kit push)..."
  pnpm --filter @workspace/db run push
fi
exec node --enable-source-maps artifacts/api-server/dist/index.mjs
