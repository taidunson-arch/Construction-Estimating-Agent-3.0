import { Router, type IRouter } from "express";
import { db, pursuitsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  GetBidLevelingParams,
  SaveBidSheetBody,
  GetBidLevelingResponse,
} from "@workspace/api-zod";
import { workspace, saveSheet } from "../lib/bidLeveling";
const router: IRouter = Router(),
  path = "/pursuits/:id/bid-leveling";
router.get(path, async (req, res) => {
  const id = GetBidLevelingParams.parse(req.params).id;
  const [p] = await db
    .select({ id: pursuitsTable.id })
    .from(pursuitsTable)
    .where(eq(pursuitsTable.id, id));
  if (!p) {
    res.sendStatus(404);
    return;
  }
  res.json(GetBidLevelingResponse.parse(await workspace(id)));
});
router.post(path, async (req, res) => {
  const parsed = SaveBidSheetBody.safeParse(req.body);
  const params = GetBidLevelingParams.safeParse(req.params);
  if (!params.success || !parsed.success) {
    res
      .status(400)
      .json({ error: "Check package fields, amounts and limits." });
    return;
  }
  try {
    const saved = await db.transaction((tx) =>
      saveSheet(tx, params.data.id, parsed.data),
    );
    if (!saved) {
      res
        .status(409)
        .json({
          error: "A newer comparison exists. Reopen the saved package.",
        });
      return;
    }
    res.json(saved);
  } catch (e) {
    if (e instanceof RangeError) res.status(400).json({ error: e.message });
    else throw e;
  }
});
export default router;
