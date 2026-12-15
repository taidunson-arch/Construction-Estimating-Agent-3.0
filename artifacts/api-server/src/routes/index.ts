import { Router, type IRouter } from "express";
import healthRouter from "./health";
import pursuitsRouter from "./pursuits";
import governanceRouter from "./governance";
import readinessRouter from "./readiness";

const router: IRouter = Router();

router.use(healthRouter);
router.use(pursuitsRouter);
router.use(governanceRouter);
router.use(readinessRouter);

export default router;
