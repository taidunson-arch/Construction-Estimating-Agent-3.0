import app from "./app";
import { logger } from "./lib/logger";
import { ensureSeedData } from "./lib/seedData";
import { runDataMigrations } from "./lib/migrations";
import { verifyAuditChain } from "./lib/auditLog";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Fail closed: if existing records cannot be carried over, do not serve an empty library.
runDataMigrations()
  .then(() => ensureSeedData())
  .then(() => {
    app.listen(port, (err) => {
      if (err) {
        logger.error({ err }, "Error listening on port");
        process.exit(1);
      }
      logger.info({ port }, "Server listening");
      // Hash the audit log now so the first person to open the dashboard does not wait.
      void verifyAuditChain().catch((err) => logger.error({ err }, "Audit log check failed"));
    });
  })
  .catch((err) => {
    logger.error({ err }, "Startup failed");
    process.exit(1);
  });
