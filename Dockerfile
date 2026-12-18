# syntax=docker/dockerfile:1
# Single image that builds and serves the whole app:
#   /api/*                      Express 5 API (artifacts/api-server)
#   /                           Estimating Agent web app (artifacts/estimating-agent)
#   /estimating-agent-deck/     Slides deck (artifacts/estimating-agent-deck)
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app

# ---- dependencies (cached layer) ---------------------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY artifacts/api-server/package.json artifacts/api-server/
COPY artifacts/estimating-agent/package.json artifacts/estimating-agent/
COPY artifacts/estimating-agent-deck/package.json artifacts/estimating-agent-deck/
COPY artifacts/mockup-sandbox/package.json artifacts/mockup-sandbox/
COPY lib/api-client-react/package.json lib/api-client-react/
COPY lib/api-spec/package.json lib/api-spec/
COPY lib/api-zod/package.json lib/api-zod/
COPY lib/db/package.json lib/db/
COPY lib/integrations-anthropic-ai/package.json lib/integrations-anthropic-ai/
COPY scripts/package.json scripts/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# ---- build -------------------------------------------------------------------
FROM deps AS build
COPY . .
ENV NODE_ENV=production
RUN pnpm run typecheck \
 && pnpm --filter @workspace/api-server run build \
 && pnpm --filter @workspace/estimating-agent run build \
 && pnpm --filter @workspace/estimating-agent-deck run build

# ---- runtime -----------------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production PORT=8080 STATIC_ROOT=/app
COPY --from=build /app /app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Applies the Drizzle schema (same step Replit ran post-merge) then starts the server.
CMD ["sh", "scripts/start.sh"]
