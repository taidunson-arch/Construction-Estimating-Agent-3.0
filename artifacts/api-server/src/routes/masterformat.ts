import { Router, type IRouter, type Request, type Response } from "express";
import {
  DEFAULT_EDITION,
  ancestors,
  classifyCode,
  isEditionId,
  listDivisions,
  listEditions,
  searchSections,
  type MasterFormatEditionId,
} from "@workspace/masterformat";

const router: IRouter = Router();

function editionFrom(req: Request, res: Response): MasterFormatEditionId | null {
  const raw = typeof req.query.edition === "string" && req.query.edition ? req.query.edition : DEFAULT_EDITION;
  if (!isEditionId(raw)) {
    res.status(400).json({ error: `Unknown MasterFormat edition "${raw}". Known editions: 2018, 2026.` });
    return null;
  }
  return raw;
}

// GET /masterformat/editions — registered editions, whether each is loaded, and their divisions
router.get("/masterformat/editions", (_req: Request, res: Response) => {
  res.json(listEditions().map((e) => ({ ...e, divisions: e.loaded ? listDivisions(e.id) : [] })));
});

// GET /masterformat/lookup?code=03 30 53&edition=2018 — classify one number
router.get("/masterformat/lookup", (req: Request, res: Response) => {
  const edition = editionFrom(req, res);
  if (!edition) return;
  const code = typeof req.query.code === "string" ? req.query.code : "";
  if (!code.trim()) {
    res.status(400).json({ error: "code is required" });
    return;
  }
  const classification = classifyCode(code, edition);
  res.json({ edition, ...classification, ancestors: classification.code ? ancestors(classification.code, edition) : [] });
});

// GET /masterformat/sections?q=waterproof&division=07&edition=2018&limit=10 — number-prefix or title search
router.get("/masterformat/sections", (req: Request, res: Response) => {
  const edition = editionFrom(req, res);
  if (!edition) return;
  const q = typeof req.query.q === "string" ? req.query.q : "";
  const division = typeof req.query.division === "string" ? req.query.division : undefined;
  const limit = Number(req.query.limit) || 10;
  res.json({ edition, query: q, results: searchSections(q, edition, { division, limit }) });
});

export default router;
