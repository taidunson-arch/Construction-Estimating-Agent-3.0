import {
  ImportCostHistoryBody,
  ImportCostHistoryResponse,
} from "@workspace/api-zod";
import { importHistory } from "../lib/costLibrary";
import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { SaveCostRateBody } from "@workspace/api-zod";
import { referenceRates, listRates, saveRate } from "../lib/costLibrary";
const router: IRouter = Router();
router.get("/cost-library", async (req, res): Promise<void> => {
  const key = typeof req.query.key === "string" ? req.query.key : undefined;
  // Records are validated as they are read; validating the list again doubles the work.
  res.json(
    key
      ? await listRates(db, { key })
      : [...(await listRates()), ...referenceRates],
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
router.post("/cost-library/import", async (req, res): Promise<void> => {
  const parsed = ImportCostHistoryBody.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        error: "Invalid history batch: " + parsed.error.issues[0]?.message,
      });
    return;
  }
  try {
    const result = await db.transaction((tx) =>
      importHistory(tx, parsed.data.actor, parsed.data.items),
    );
    res.json(ImportCostHistoryResponse.parse(result));
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    res.status(400).json({ error: e.message });
  }
});
export default router;
