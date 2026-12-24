import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { ListCostRatesResponse, SaveCostRateBody } from "@workspace/api-zod";
import { referenceRates, listRates, saveRate } from "../lib/costLibrary";
const router: IRouter = Router();
router.get("/cost-library", async (_req, res): Promise<void> => {
  res.json(
    ListCostRatesResponse.parse([...(await listRates()), ...referenceRates]),
  );
});
router.post("/cost-library", async (req, res): Promise<void> => {
  const parsed = SaveCostRateBody.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "Invalid rate: " + parsed.error.issues[0]?.message });
    return;
  }
  const result = await db.transaction((tx) => saveRate(tx, parsed.data));
  if ("error" in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result.rate);
});
export default router;
