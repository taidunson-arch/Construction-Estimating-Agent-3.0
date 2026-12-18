import path from "node:path";
import { existsSync } from "node:fs";
import express, { type Express, type Request, type Response, type NextFunction } from "express";
import { logger } from "./logger";

/**
 * Serves the compiled Vite artifacts the way the Replit router did:
 *   /                        -> artifacts/estimating-agent/dist/public      (SPA fallback)
 *   /estimating-agent-deck/  -> artifacts/estimating-agent-deck/dist/public (SPA fallback)
 *
 * Paths are resolved relative to the repository root, which is discovered from
 * the bundle location (artifacts/api-server/dist/index.mjs) or overridden with
 * STATIC_ROOT (an absolute path to the repository root).
 */
export function mountStaticFrontends(app: Express): void {
  const enabled =
    process.env.SERVE_STATIC === "true" ||
    (process.env.SERVE_STATIC !== "false" && process.env.NODE_ENV === "production");
  if (!enabled) return;

  const repoRoot =
    process.env.STATIC_ROOT ??
    // dist/index.mjs -> artifacts/api-server/dist -> repo root is three levels up
    path.resolve(path.dirname(process.argv[1] ?? process.cwd()), "..", "..", "..");

  const mounts: Array<{ urlPrefix: string; dir: string }> = [
    {
      urlPrefix: "/estimating-agent-deck",
      dir: path.join(repoRoot, "artifacts", "estimating-agent-deck", "dist", "public"),
    },
    {
      urlPrefix: "/",
      dir: path.join(repoRoot, "artifacts", "estimating-agent", "dist", "public"),
    },
  ];

  for (const { urlPrefix, dir } of mounts) {
    const indexHtml = path.join(dir, "index.html");
    if (!existsSync(indexHtml)) {
      logger.warn({ dir }, `Static frontend for ${urlPrefix} not built; skipping`);
      continue;
    }
    const staticHandler = express.static(dir, { index: "index.html", fallthrough: true });
    const spaFallback = (_req: Request, res: Response, _next: NextFunction) => {
      res.sendFile(indexHtml);
    };
    if (urlPrefix === "/") {
      app.use(staticHandler);
      app.get(/^(?!\/api(\/|$)).*/, spaFallback);
    } else {
      app.use(urlPrefix, staticHandler);
      app.get(new RegExp(`^${urlPrefix.replace(/\//g, "\\/")}(\\/.*)?$`), spaFallback);
    }
    logger.info({ dir, urlPrefix }, "Serving static frontend");
  }
}
