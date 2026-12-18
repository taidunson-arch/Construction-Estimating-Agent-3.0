import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { mountStaticFrontends } from "./lib/staticFrontends";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

// Unknown /api paths must never fall through to the SPA index.html
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Replit's platform router used to serve the built web artifacts in front of this
// API. In the standalone build the API server serves them itself (production only,
// or when SERVE_STATIC=true). In development Vite serves the frontends and proxies /api here.
mountStaticFrontends(app);

export default app;
