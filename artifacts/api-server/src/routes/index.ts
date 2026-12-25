import calibrationRouter from "./calibration";
import takeoffRouter from "./takeoff";
import bidRouter from "./bidLeveling";
import historicalRouter from "./historicalAdvice";
import { Router, type IRouter } from "express";
import allocationsRouter from "./allocations";
import costLibraryRouter from "./costLibrary";
import healthRouter from "./health";
import pursuitsRouter from "./pursuits";
import governanceRouter from "./governance";
import readinessRouter from "./readiness";
import masterformatRouter from "./masterformat";

const router: IRouter = Router();

router.use(healthRouter);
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

export default router;
