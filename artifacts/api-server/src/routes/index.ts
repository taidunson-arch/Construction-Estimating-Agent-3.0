import { Router, type IRouter } from "express";
import healthRouter from "./health";
import pursuitsRouter from "./pursuits";
import governanceRouter from "./governance";

const router: IRouter = Router();

router.use(healthRouter);
router.use(pursuitsRouter);
router.use(governanceRouter);

export default router;
