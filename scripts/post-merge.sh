#!/bin/bash
# Local convenience hook (formerly the Replit post-merge hook): install deps and sync the DB schema.
set -e
pnpm install --frozen-lockfile
pnpm --filter @workspace/db run push
