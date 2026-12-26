import express, { type Express } from "express";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { CLERK_PROXY_PATH, clerkProxyMiddleware, getClerkProxyHost } from "./middlewares/clerkProxyMiddleware";
import { clerkAuthenticate, requireUser, type Authenticate } from "./middlewares/auth";
import { errorHandler } from "./middlewares/errors";
import { apiRouter } from "./routes";
import { logger } from "./lib/logger";
import type { runClaudeAgentTurn } from "./lib/claudeHarness";

/** Tests pass their own sign-in and model; the server uses Clerk and Claude. */
export function createApp(options: { authenticate?: Authenticate; runTurn?: typeof runClaudeAgentTurn } = {}): Express {
  const app = express();
  app.use(
    pinoHttp({
      logger,
      serializers: {
        req(req) {
          return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
        },
        res(res) {
          return { statusCode: res.statusCode };
        },
      },
    }),
  );
  if (!options.authenticate) {
    app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
  }
  // The app and API share one origin, so no cross-origin access is granted.
  app.use("/api/pursuits/:id/takeoff", express.json({ limit: "2mb" }));
  app.use("/api/pursuits/:id/bid-leveling", express.json({ limit: "2mb" }));
  app.use("/api/cost-library/import", express.json({ limit: "4mb" }));
  app.use(express.json());
  if (!options.authenticate) {
    app.use(
      clerkMiddleware((req) => ({
        publishableKey: publishableKeyFromHost(getClerkProxyHost(req) ?? "", process.env.CLERK_PUBLISHABLE_KEY),
      })),
    );
  }
  app.use("/api", requireUser(options.authenticate ?? clerkAuthenticate), apiRouter(options.runTurn));
  app.use(errorHandler);
  return app;
}
