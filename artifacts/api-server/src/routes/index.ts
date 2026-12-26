import { Router, type IRouter } from "express";
import calibrationRouter from "./calibration";
import takeoffRouter from "./takeoff";
import bidRouter from "./bidLeveling";
import historicalRouter from "./historicalAdvice";
import allocationsRouter from "./allocations";
import costLibraryRouter from "./costLibrary";
import healthRouter from "./health";
import pursuitsRouter from "./pursuits";
import governanceRouter from "./governance";
import readinessRouter from "./readiness";
import masterformatRouter from "./masterformat";
import usersRouter from "./users";
import { chatRouter } from "./chat";
import { validateIds } from "../middlewares/errors";
import type { runClaudeAgentTurn } from "../lib/claudeHarness";

export function apiRouter(runTurn?: typeof runClaudeAgentTurn): IRouter {
  const router: IRouter = Router();
  router.use(
    [
      "/pursuits/:id/estimate/items/:itemId",
      "/pursuits/:id/messages/:messageId",
      "/pursuits/:id/gates/:gateNumber",
      "/pursuits/:id",
      "/memory/:id",
    ],
    validateIds,
  );
  router.use(healthRouter);
  router.use(usersRouter);
  router.use(chatRouter(runTurn));
  router.use(calibrationRouter);
  router.use(takeoffRouter);
  router.use(bidRouter);
  router.use(historicalRouter);
  router.use(costLibraryRouter);
  router.use(allocationsRouter);
  router.use(pursuitsRouter);
  router.use(governanceRouter);
  router.use(readinessRouter);
  router.use(masterformatRouter);
  return router;
}
