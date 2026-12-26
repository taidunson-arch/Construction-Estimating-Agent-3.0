import {goldenState,runGolden} from "../lib/goldenReplay";
import { Router, type IRouter, type Request, type Response } from "express";
import { eq, desc, asc } from "drizzle-orm";
import {
  db,
  skillFilesTable,
  memoryPagesTable,
  auditLogTable,
  firmSettingsTable,
} from "@workspace/db";
import {
  UpdateSkillBody,RunBacktestSuiteBody,
  CreateMemoryPageBody,
  UpdateMemoryPageBody,
  EvaluateRegulatoryRulesBody,
  UpdateFirmSettingsBody,
} from "@workspace/api-zod";
import {
  REGULATORY_RULES_TABLE,
  evaluateRegulatoryDeterminations,
} from "../lib/regulatoryEngine";
import { appendAuditEntry, verifyAuditChain } from "../lib/auditLog";
import { currentUser } from "../lib/identity";

const router: IRouter = Router();

// --- SKILLS (Thin Harness / Fat Skills) ---
router.get("/skills", async (_req: Request, res: Response) => {
  const rows = await db.select().from(skillFilesTable).orderBy(asc(skillFilesTable.agentCode));
  res.json(
    rows.map((s) => ({
      ...s,
      updatedAt: s.updatedAt.toISOString(),
    }))
  );
});

router.get("/skills/:slug", async (req: Request, res: Response) => {
  const slug = String(req.params.slug);
  const [skill] = await db.select().from(skillFilesTable).where(eq(skillFilesTable.slug, slug));
  if (!skill) {
    res.status(404).json({ error: "Skill file not found" });
    return;
  }
  res.json({ ...skill, updatedAt: skill.updatedAt.toISOString() });
});

router.patch("/skills/:slug", async (req: Request, res: Response) => {
  const slug = String(req.params.slug);
  const parsed = UpdateSkillBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [existing] = await db
    .select()
    .from(skillFilesTable)
    .where(eq(skillFilesTable.slug, slug));
  if (!existing) {
    res.status(404).json({ error: "Skill file not found" });
    return;
  }

  const nextVersion = existing.version + 1;
  const [updated] = await db
    .update(skillFilesTable)
    .set({
      content: parsed.data.content,
      version: nextVersion,
      updatedAt: new Date(),
    })
    .where(eq(skillFilesTable.slug, slug))
    .returning();

  await appendAuditEntry({
    pursuitId: null,
    actor: parsed.data.updatedBy,
    action: "SKILL_UPDATED",
    entityType: "skill_file",
    detail: `Updated skill '${slug}' to v${nextVersion}: ${parsed.data.changeNote}`,
  });

  res.json({ ...updated, updatedAt: updated.updatedAt.toISOString() });
});

// --- PROJECT MEMORY (Section 25) ---
router.get("/memory", async (req: Request, res: Response) => {
  const entityType = typeof req.query.entityType === "string" ? req.query.entityType : undefined;
  const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : undefined;

  let rows = await db
    .select()
    .from(memoryPagesTable)
    .orderBy(desc(memoryPagesTable.updatedAt));

  if (entityType && entityType !== "all") {
    rows = rows.filter((r) => r.entityType === entityType);
  }
  if (q) {
    rows = rows.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        (r.aliases ?? []).some((a) => a.toLowerCase().includes(q))
    );
  }

  res.json(
    rows.map((m) => ({
      ...m,
      aliases: m.aliases ?? [],
      timeline: m.timeline ?? [],
      contradictions: m.contradictions ?? [],
      updatedAt: m.updatedAt.toISOString(),
    }))
  );
});

router.post("/memory", async (req: Request, res: Response) => {
  const parsed = CreateMemoryPageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const d = parsed.data;
  const [created] = await db
    .insert(memoryPagesTable)
    .values({
      entityType: d.entityType,
      title: d.title,
      aliases: d.aliases ?? [],
      summary: d.summary,
      timeline: d.timeline ?? [],
      sourceRef: d.sourceRef,
      verifiedDate: d.verifiedDate,
      contradictions: d.contradictions ?? [],
    })
    .returning();

  await appendAuditEntry({
    pursuitId: null,
    actor: currentUser()?.name ?? "Estimator",
    action: "MEMORY_PAGE_CREATED",
    entityType: "memory_page",
    detail: `Added [${created.entityType}] memory page: ${created.title} (Source: ${created.sourceRef}).`,
  });

  res.status(201).json({
    ...created,
    aliases: created.aliases ?? [],
    timeline: created.timeline ?? [],
    contradictions: created.contradictions ?? [],
    updatedAt: created.updatedAt.toISOString(),
  });
});

router.patch("/memory/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const parsed = UpdateMemoryPageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [updated] = await db
    .update(memoryPagesTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(memoryPagesTable.id, id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Memory page not found" });
    return;
  }

  await appendAuditEntry({
    pursuitId: null,
    actor: currentUser()?.name ?? "Estimator",
    action: "MEMORY_PAGE_UPDATED",
    entityType: "memory_page",
    detail: `Updated memory page '${updated.title}'.`,
  });

  res.json({
    ...updated,
    aliases: updated.aliases ?? [],
    timeline: updated.timeline ?? [],
    contradictions: updated.contradictions ?? [],
    updatedAt: updated.updatedAt.toISOString(),
  });
});

router.delete("/memory/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [deleted] = await db
    .delete(memoryPagesTable)
    .where(eq(memoryPagesTable.id, id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Memory page not found" });
    return;
  }

  await appendAuditEntry({
    pursuitId: null,
    actor: currentUser()?.name ?? "Estimator",
    action: "MEMORY_PAGE_DELETED",
    entityType: "memory_page",
    detail: `Deleted memory page '${deleted.title}'.`,
  });

  res.status(204).end();
});

// --- REGULATORY RULES TABLE (Section 12) ---
router.get("/regulatory/rules", (_req: Request, res: Response) => {
  res.json(REGULATORY_RULES_TABLE);
});

router.post("/regulatory/evaluate", (req: Request, res: Response) => {
  const parsed = EvaluateRegulatoryRulesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const result = evaluateRegulatoryDeterminations(parsed.data);
  res.json(result);
});

// --- HASH-CHAINED AUDIT LOG (Section 5) ---
router.get("/audit-log", async (req: Request, res: Response) => {
  const pursuitIdParam =
    typeof req.query.pursuitId === "string" && req.query.pursuitId !== ""
      ? Number(req.query.pursuitId)
      : undefined;
  const limit =
    typeof req.query.limit === "string" && !Number.isNaN(Number(req.query.limit))
      ? Math.min(200, Math.max(1, Number(req.query.limit)))
      : 100;

  const { chainValid, totalEntries } = await verifyAuditChain();

  // Filter in the query, so a quiet pursuit is not pushed out by a busy one.
  const rows = await db
    .select()
    .from(auditLogTable)
    .where(
      pursuitIdParam !== undefined && Number.isInteger(pursuitIdParam)
        ? eq(auditLogTable.pursuitId, pursuitIdParam)
        : undefined,
    )
    .orderBy(desc(auditLogTable.id))
    .limit(Math.trunc(limit));

  res.json({
    chainValid,
    totalEntries,
    entries: rows.map((e) => ({
      ...e,
      pursuitId: e.pursuitId ?? null,
      createdAt: e.createdAt.toISOString(),
    })),
  });
});

router.get('/backtests',async(_req,res)=>{res.json((await goldenState()).summary)});
router.post('/backtests/run',async(req,res)=>{
 const parsed=RunBacktestSuiteBody.safeParse(req.body && Object.keys(req.body).length?req.body:{inputs:[],reviewer:''});
 if(!parsed.success){const first=parsed.error.issues[0];res.status(400).json({error:`${first.path.join('.')}: ${first.message}`});return}
 try{res.json(await db.transaction(tx=>runGolden(tx,parsed.data)))}catch(e){if(e instanceof RangeError)res.status(400).json({error:e.message});else throw e}
});

// --- FIRM SETTINGS (Section 23 Open Questions) ---
router.get("/settings", async (_req: Request, res: Response) => {
  let [settings] = await db.select().from(firmSettingsTable).limit(1);
  if (!settings) {
    [settings] = await db.insert(firmSettingsTable).values({}).returning();
  }
  res.json(settings);
});

router.patch("/settings", async (req: Request, res: Response) => {
  const parsed = UpdateFirmSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let [existing] = await db.select().from(firmSettingsTable).limit(1);
  if (!existing) {
    [existing] = await db.insert(firmSettingsTable).values({}).returning();
  }

  const [updated] = await db
    .update(firmSettingsTable)
    .set(parsed.data)
    .where(eq(firmSettingsTable.id, existing.id))
    .returning();

  await appendAuditEntry({
    pursuitId: null,
    actor: updated.defaultPrincipalApprover,
    action: "SETTINGS_UPDATED",
    entityType: "settings",
    detail: `Updated Profile A firm defaults: ${Object.keys(parsed.data).join(", ")}.`,
  });

  res.json(updated);
});

export default router;
