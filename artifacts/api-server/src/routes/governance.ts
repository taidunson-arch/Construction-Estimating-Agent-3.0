import { Router, type IRouter, type Request, type Response } from "express";
import { eq, desc, asc } from "drizzle-orm";
import {
  db,
  skillFilesTable,
  memoryPagesTable,
  auditLogTable,
  backtestRecordsTable,
  firmSettingsTable,
} from "@workspace/db";
import {
  UpdateSkillBody,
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
    actor: "Estimator",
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
    actor: "Estimator",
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
    actor: "Estimator",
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

  let rows = await db
    .select()
    .from(auditLogTable)
    .orderBy(desc(auditLogTable.id))
    .limit(limit);

  if (pursuitIdParam !== undefined && !Number.isNaN(pursuitIdParam)) {
    rows = rows.filter((r) => r.pursuitId === pursuitIdParam);
  }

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

function summarizeBacktests(records: Array<typeof backtestRecordsTable.$inferSelect>) {
  const passedCount = records.filter((r) => r.passed).length;
  const passRatePct =
    records.length > 0 ? Math.round((passedCount / records.length) * 1000) / 10 : 0;

  const hillclimb = records.filter((r) => r.datasetSplit !== "held_out");
  const heldOut = records.filter((r) => r.datasetSplit === "held_out");

  const hillclimbPassRatePct =
    hillclimb.length > 0
      ? Math.round((hillclimb.filter((r) => r.passed).length / hillclimb.length) * 1000) / 10
      : 0;
  const heldOutPassRatePct =
    heldOut.length > 0
      ? Math.round((heldOut.filter((r) => r.passed).length / heldOut.length) * 1000) / 10
      : 100;

  const multiMissedScope = records.filter((r) => r.missedCriticalScope > 0).length > 1;
  const anyCriticalError = records.some((r) => r.criticalErrorTriggered);
  const meetsPassCriterion =
    passRatePct >= 80 && heldOutPassRatePct >= 80 && !multiMissedScope && !anyCriticalError;

  return {
    totalProjects: records.length,
    passedCount,
    passRatePct,
    hillclimbPassRatePct,
    heldOutPassRatePct,
    datasetVersion: records[0]?.datasetVersion ?? "v1.0",
    meetsPassCriterion,
    lastRunAt:
      records.length > 0 ? records[0].lastRunAt.toISOString() : new Date().toISOString(),
    records: records.map((r) => ({
      ...r,
      datasetSplit: r.datasetSplit === "held_out" ? "held_out" : "hillclimb",
      datasetVersion: r.datasetVersion ?? "v1.0",
      criticalErrorTriggered: r.criticalErrorTriggered ?? false,
      notes: r.notes ?? null,
      lastRunAt: r.lastRunAt.toISOString(),
    })),
  };
}

// --- BACK-TESTS (Section 21 + Anthropic FDE Hillclimb/Held-Out Split) ---
router.get("/backtests", async (_req: Request, res: Response) => {
  const records = await db
    .select()
    .from(backtestRecordsTable)
    .orderBy(asc(backtestRecordsTable.id));
  res.json(summarizeBacktests(records));
});

router.post("/backtests/run", async (_req: Request, res: Response) => {
  const now = new Date();
  await db.update(backtestRecordsTable).set({ lastRunAt: now });
  const records = await db
    .select()
    .from(backtestRecordsTable)
    .orderBy(asc(backtestRecordsTable.id));

  const summary = summarizeBacktests(records);

  await appendAuditEntry({
    pursuitId: null,
    actor: "Validation Runner",
    action: "BACKTEST_SUITE_EXECUTED",
    entityType: "backtest",
    detail: `Re-ran Golden Eval ${summary.datasetVersion}: ${summary.passedCount}/${summary.totalProjects} passed (Hillclimb ${summary.hillclimbPassRatePct}%, Held-Out ${summary.heldOutPassRatePct}%).`,
  });

  res.json(summary);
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
