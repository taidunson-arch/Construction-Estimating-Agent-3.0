import {allocationState,withApprovals} from "../lib/sectionRevisions";
import { Router, type IRouter, type Request, type Response } from "express";
import { eq, desc, and, asc } from "drizzle-orm";
import {
  db,
  pursuitsTable,
  estimateLineItemsTable,
  reviewGatesTable,
  auditReportsTable,
  agentMessagesTable,
  auditLogTable,
  backtestRecordsTable,
  firmSettingsTable,
  type StoredAuditFinding,
} from "@workspace/db";
import {
  CreatePursuitBody,
  UpdatePursuitBody,
  CreateEstimateItemBody,
  UpdateEstimateItemBody,
  GenerateParametricEstimateBody,
  UpdateCommercialInputsBody,
  OverrideAuditFindingBody,
  ApprovePursuitGateBody,
  SendPursuitChatMessageBody,
} from "@workspace/api-zod";
import {
  computeFullEstimate,
  generateParametricLineItems,
  type CommercialParams,
  type CalcLineItemInput,
} from "../lib/calcEngine";
import { runIndependentAudit } from "../lib/auditorEngine";
import { appendAuditEntry, verifyAuditChain } from "../lib/auditLog";
import {
  buildEstimateWorkbookBuffer,
  buildBasisOfEstimateMarkdown,
  parseCodingOptions,
  codingFileSuffix,
} from "../lib/workbookBuilder";
import {
  resolveSkillsForPrompt,
  buildClaudeSystemPrompt,
  runClaudeAgentTurn,
} from "../lib/claudeHarness";

const router: IRouter = Router();

const STAGE_LABELS: Record<number, string> = {
  0: "Go/No-Go",
  1: "Intake",
  2: "Scope & Regulatory",
  3: "Quantities",
  4: "Pricing",
  5: "Risk & Commercial",
  6: "A10 Audit",
  7: "Production",
  8: "Bid Day",
  9: "Buyout Handoff",
  10: "Closeout",
};

function extractCommercial(p: typeof pursuitsTable.$inferSelect): CommercialParams {
  return {
    overheadPct: p.overheadPct,
    marginPct: p.marginPct,
    bondRatePct: p.bondRatePct,
    bondTiered: p.bondTiered,
    insuranceRatePct: p.insuranceRatePct,
    taxRatePct: p.taxRatePct,
    designContingencyPct: p.designContingencyPct,
    constructionContingencyPct: p.constructionContingencyPct,
    escalationContingencyPct: p.escalationContingencyPct,
    ownerContingencyPct: p.ownerContingencyPct,
    gmpMode: p.gmpMode,
  };
}

function mapRawItems(rows: Array<typeof estimateLineItemsTable.$inferSelect>): CalcLineItemInput[] {
  return rows.map((r) => ({
    id: r.id,
    pursuitId: r.pursuitId,
    csiDivision: r.csiDivision,
    csiCode: r.csiCode,
    description: r.description,
    quantity: r.quantity,
    unit: r.unit,
    unitCost: r.unitCost,
    laborRateOpenShop: r.laborRateOpenShop,
    laborRatePrevailing: r.laborRatePrevailing,
    escalationPct: r.escalationPct,
    sourceRef: r.sourceRef,
    confidenceGrade: (r.confidenceGrade as "A" | "B" | "C") || "C",
    quoteValidUntil: r.quoteValidUntil,
    isAiUnconfirmed: r.isAiUnconfirmed,
  }));
}

async function computePursuitTotal(p: typeof pursuitsTable.$inferSelect): Promise<number> {
  const rows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, p.id));
  const est = computeFullEstimate(
    p.id,
    p.estimateVersion,
    p.estimateClass,
    p.gsf,
    p.unitCount,
    mapRawItems(rows),
    extractCommercial(p)
  );
  return est.selectedScenario.sellingPrice;
}

function serializePursuit(p: typeof pursuitsTable.$inferSelect, estimatedTotal: number) {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    clientName: p.clientName,
    projectType: p.projectType,
    locationState: p.locationState,
    jurisdiction: p.jurisdiction,
    gsf: p.gsf,
    unitCount: p.unitCount,
    floorCount: p.floorCount,
    estimateClass: p.estimateClass,
    deliveryMethod: p.deliveryMethod,
    fundingSources: p.fundingSources ?? [],
    laborMode: p.laborMode,
    stage: p.stage,
    estimatorOfRecord: p.estimatorOfRecord,
    principalApprover: p.principalApprover,
    bidDate: p.bidDate ?? null,
    goNoGoDecision: p.goNoGoDecision,
    goNoGoScore: p.goNoGoScore ?? null,
    scopeSummary: p.scopeSummary ?? null,
    status: p.status,
    profileAClassWarning: ["class_3", "class_2", "class_1"].includes(p.estimateClass),
    estimatedTotal,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

// GET /dashboard/summary
router.get("/dashboard/summary", async (_req: Request, res: Response) => {
  const allPursuits = await db.select().from(pursuitsTable).orderBy(desc(pursuitsTable.updatedAt));
  const activePursuits = allPursuits.filter((p) => p.status === "active");

  let totalPipelineValue = 0;
  for (const p of activePursuits) {
    totalPipelineValue += await computePursuitTotal(p);
  }

  const allGates = await db.select().from(reviewGatesTable);
  const pendingGatesCount = allGates.filter((g) => g.status === "pending").length;

  // Latest audit report per pursuit
  const allAudits = await db
    .select()
    .from(auditReportsTable)
    .orderBy(desc(auditReportsTable.runAt));
  const seenPursuits = new Set<number>();
  let auditBlockersCount = 0;
  for (const a of allAudits) {
    if (!seenPursuits.has(a.pursuitId)) {
      seenPursuits.add(a.pursuitId);
      if (a.releaseBlocked) auditBlockersCount += 1;
    }
  }

  const backtests = await db.select().from(backtestRecordsTable);
  const btPassed = backtests.filter((b) => b.passed).length;
  const backtestPassRatePct =
    backtests.length > 0 ? Math.round((btPassed / backtests.length) * 1000) / 10 : 0;

  const { chainValid } = await verifyAuditChain();

  const recentAudit = await db
    .select()
    .from(auditLogTable)
    .orderBy(desc(auditLogTable.id))
    .limit(8);

  const stageCounts = new Map<number, number>();
  for (const p of activePursuits) {
    stageCounts.set(p.stage, (stageCounts.get(p.stage) ?? 0) + 1);
  }

  const stageBreakdown = [0, 1, 2, 3, 4, 5, 6, 7].map((s) => ({
    stage: s,
    label: STAGE_LABELS[s] ?? `Stage ${s}`,
    count: stageCounts.get(s) ?? 0,
  }));

  res.json({
    activePursuitsCount: activePursuits.length,
    totalPipelineValue: Math.round(totalPipelineValue * 100) / 100,
    pendingGatesCount,
    auditBlockersCount,
    backtestPassRatePct,
    hashChainValid: chainValid,
    recentAuditEntries: recentAudit.map((e) => ({
      ...e,
      pursuitId: e.pursuitId ?? null,
      createdAt: e.createdAt.toISOString(),
    })),
    stageBreakdown,
  });
});

// GET /pursuits
router.get("/pursuits", async (req: Request, res: Response) => {
  const statusFilter = typeof req.query.status === "string" ? req.query.status : undefined;
  const stateFilter = typeof req.query.state === "string" ? req.query.state : undefined;

  let rows = await db.select().from(pursuitsTable).orderBy(desc(pursuitsTable.updatedAt));
  if (statusFilter) rows = rows.filter((r) => r.status === statusFilter);
  if (stateFilter) rows = rows.filter((r) => r.locationState === stateFilter);

  const out = [];
  for (const p of rows) {
    const total = await computePursuitTotal(p);
    out.push(serializePursuit(p, total));
  }
  res.json(out);
});

// POST /pursuits
router.post("/pursuits", async (req: Request, res: Response) => {
  const parsed = CreatePursuitBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [settings] = await db.select().from(firmSettingsTable).limit(1);
  const existing = await db.select().from(pursuitsTable);
  const code = `PRS-${new Date().getFullYear()}-${String(existing.length + 17).padStart(3, "0")}`;
  const d = parsed.data;

  const [created] = await db
    .insert(pursuitsTable)
    .values({
      code,
      name: d.name,
      clientName: d.clientName,
      projectType: d.projectType,
      locationState: d.locationState,
      jurisdiction: d.jurisdiction,
      gsf: d.gsf,
      unitCount: d.unitCount ?? 0,
      floorCount: d.floorCount ?? 1,
      estimateClass: d.estimateClass,
      deliveryMethod: d.deliveryMethod,
      fundingSources: d.fundingSources ?? [],
      laborMode: d.laborMode ?? "both",
      estimatorOfRecord: d.estimatorOfRecord,
      principalApprover: d.principalApprover ?? settings?.defaultPrincipalApprover ?? "Tai Dunson",
      bidDate: d.bidDate ?? null,
      scopeSummary: d.scopeSummary ?? null,
      overheadPct: settings?.defaultOverheadPct ?? 4.5,
      marginPct: settings?.defaultMarginPct ?? 10.0,
      bondRatePct: settings?.defaultBondRatePct ?? 1.0,
      insuranceRatePct: settings?.defaultInsuranceRatePct ?? 1.2,
      taxRatePct: d.locationState === "OR" ? 0.57 : d.locationState === "WA" ? 0.471 : 0.0,
    })
    .returning();

  // Initialize Review Gates 0-3
  await db.insert(reviewGatesTable).values([
    {
      pursuitId: created.id,
      gateNumber: 0,
      title: "Gate 0: Go / No-Go Decision",
      requiredSignoffs: ["Principal"],
      status: "pending",
      estimateVersion: 1,
    },
    {
      pursuitId: created.id,
      gateNumber: 1,
      title: "Gate 1: Scope, Schedule & Regulatory Basis",
      requiredSignoffs: ["Estimator of Record"],
      status: "pending",
      estimateVersion: 1,
    },
    {
      pursuitId: created.id,
      gateNumber: 2,
      title: "Gate 2: Pricing, Risk & Commercial Scenarios",
      requiredSignoffs: ["Estimator of Record", "Principal"],
      status: "pending",
      estimateVersion: 1,
    },
    {
      pursuitId: created.id,
      gateNumber: 3,
      title: "Gate 3: Production Audit & Release Sign-Off",
      requiredSignoffs: ["Estimator of Record", "Principal"],
      status: "pending",
      estimateVersion: 1,
    },
  ]);

  // Starter A0 message
  const classWarn = ["class_3", "class_2", "class_1"].includes(created.estimateClass)
    ? "\n\n**Profile A Warning:** This pursuit is marked Class 3 or better. Profile A does not include a measured takeoff tool — confirm at Stage 0 Go/No-Go whether human-measured quantities or sub bids will be entered."
    : "";

  await db.insert(agentMessagesTable).values({
    pursuitId: created.id,
    role: "assistant",
    content: `**A0 Lead Estimator ready** in isolated workspace **${created.code} — ${created.name}** (${created.gsf.toLocaleString()} GSF, ${created.locationState}).${classWarn}\n\nNext step: Run **Stage 0 Go/No-Go** or click **Generate Parametric Estimate** to populate Class 4/5 CSI division quantities via the deterministic engine.`,
    loadedSkills: ["A0: Lead Estimator (Thin Harness)", "SYS: Session Resolver"],
    attachments: [],
  });

  await appendAuditEntry({
    pursuitId: created.id,
    actor: created.estimatorOfRecord,
    action: "PURSUIT_CREATED",
    entityType: "pursuit",
    detail: `Created isolated pursuit workspace ${created.code} (${created.name}, ${created.estimateClass}).`,
  });

  res.status(201).json(serializePursuit(created, 0));
});

// GET /pursuits/:id
router.get("/pursuits/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!pursuit) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }
  const total = await computePursuitTotal(pursuit);
  res.json(serializePursuit(pursuit, total));
});

// PATCH /pursuits/:id
router.patch("/pursuits/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const parsed = UpdatePursuitBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [updated] = await db
    .update(pursuitsTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(pursuitsTable.id, id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }

  await appendAuditEntry({
    pursuitId: id,
    actor: updated.estimatorOfRecord,
    action: "PURSUIT_UPDATED",
    entityType: "pursuit",
    detail: `Updated pursuit ${updated.code}: ${Object.keys(parsed.data).join(", ")}.`,
  });

  const total = await computePursuitTotal(updated);
  res.json(serializePursuit(updated, total));
});

// DELETE /pursuits/:id
router.delete("/pursuits/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [deleted] = await db
    .delete(pursuitsTable)
    .where(eq(pursuitsTable.id, id))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }
  await appendAuditEntry({
    pursuitId: null,
    actor: deleted.estimatorOfRecord,
    action: "PURSUIT_DELETED",
    entityType: "pursuit",
    detail: `Deleted pursuit workspace ${deleted.code} (${deleted.name}) on user request (Section 5 retention log).`,
  });
  res.status(204).end();
});

// GET /pursuits/:id/messages
router.get("/pursuits/:id/messages", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const rows = await db
    .select()
    .from(agentMessagesTable)
    .where(eq(agentMessagesTable.pursuitId, id))
    .orderBy(asc(agentMessagesTable.id));

  res.json(
    rows.map((m) => ({
      ...m,
      loadedSkills: m.loadedSkills ?? [],
      attachments: m.attachments ?? [],
      toolCalls: m.toolCalls ?? [],
      latencyMs: m.latencyMs ?? null,
      inputTokens: m.inputTokens ?? null,
      outputTokens: m.outputTokens ?? null,
      estimatedCostUsd: m.estimatedCostUsd ?? null,
      smeGrade: m.smeGrade ?? null,
      smeFailureMode: m.smeFailureMode ?? null,
      smeRationale: m.smeRationale ?? null,
      createdAt: m.createdAt.toISOString(),
    }))
  );
});

// POST /pursuits/:id/chat (SSE Streaming Claude Thin Harness + Fat Skills)
router.post("/pursuits/:id/chat", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const parsed = SendPursuitChatMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!pursuit) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }

  // Save user message
  await db.insert(agentMessagesTable).values({
    pursuitId: id,
    role: "user",
    content: parsed.data.content,
    loadedSkills: [],
    attachments: [],
  });

  // Load current estimate + latest audit report + conversation history
  const itemRows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, id));
  const estimate = computeFullEstimate(
    pursuit.id,
    pursuit.estimateVersion,
    pursuit.estimateClass,
    pursuit.gsf,
    pursuit.unitCount,
    mapRawItems(itemRows),
    extractCommercial(pursuit)
  );

  const [latestAudit] = await db
    .select()
    .from(auditReportsTable)
    .where(eq(auditReportsTable.pursuitId, id))
    .orderBy(desc(auditReportsTable.runAt))
    .limit(1);

  const auditSummary = latestAudit
    ? `Latest A10 Audit (${latestAudit.runAt.toISOString()}): Primary $${latestAudit.primaryTotal.toLocaleString()} vs. A10 Separate Path $${latestAudit.independentAuditorTotal.toLocaleString()} (Variance: $${latestAudit.recalculationVariance}). Release Blocked: ${latestAudit.releaseBlocked ? "YES" : "NO"}. Findings: ${latestAudit.findings.map((f) => `[${f.status}] ${f.checkName}`).join("; ")}`
    : "No A10 Audit run yet.";

  const skillSlugs = resolveSkillsForPrompt(parsed.data.content, parsed.data.skillHint);
  const { systemPrompt, loadedSkillTitles } = await buildClaudeSystemPrompt({
    pursuit,
    estimate,
    loadedSkillSlugs: skillSlugs,
    auditSummary,
  });

  const historyRows = await db
    .select()
    .from(agentMessagesTable)
    .where(eq(agentMessagesTable.pursuitId, id))
    .orderBy(asc(agentMessagesTable.id));

  // Keep last 12 turns for crisp Thin Harness context
  const recentHistory = historyRows.slice(-12).map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  res.write(`data: ${JSON.stringify({ type: "skills", skills: loadedSkillTitles })}\n\n`);

  let fullResponse = "";
  const attachments: Array<{ label: string; url: string; fileType: string }> = [];

  // Attach downloadable deliverables in chat when proposal/workbook/audit/estimate is discussed (Appendix C)
  if (
    skillSlugs.includes("proposal") ||
    skillSlugs.includes("auditor") ||
    /workbook|excel|xlsx|export|proposal|basis of estimate|download/.test(
      parsed.data.content.toLowerCase()
    )
  ) {
    attachments.push(
      {
        label: `${pursuit.code}_Estimate_Workbook.xlsx`,
        url: `/api/pursuits/${pursuit.id}/export/workbook`,
        fileType: "xlsx",
      },
      {
        label: `${pursuit.code}_Basis_of_Estimate.md`,
        url: `/api/pursuits/${pursuit.id}/export/proposal`,
        fileType: "markdown",
      }
    );
  }

  try {
    const turnResult = await runClaudeAgentTurn({
      pursuitId: id,
      systemPrompt,
      history: recentHistory,
      onDelta: (text) => {
        res.write(`data: ${JSON.stringify({ type: "delta", content: text })}\n\n`);
      },
      onToolCall: (toolCall) => {
        res.write(`data: ${JSON.stringify({ type: "tool_call", toolCall })}\n\n`);
      },
      onToolResult: (toolCall) => {
        res.write(`data: ${JSON.stringify({ type: "tool_result", toolCall })}\n\n`);
      },
    });

    if (attachments.length > 0) {
      res.write(`data: ${JSON.stringify({ type: "attachments", attachments })}\n\n`);
    }

    await db.insert(agentMessagesTable).values({
      pursuitId: id,
      role: "assistant",
      content: turnResult.fullText || "Unable to generate a response.",
      loadedSkills: loadedSkillTitles,
      attachments,
      toolCalls: turnResult.toolCalls,
      latencyMs: turnResult.latencyMs,
      inputTokens: turnResult.inputTokens,
      outputTokens: turnResult.outputTokens,
      estimatedCostUsd: turnResult.estimatedCostUsd,
    });

    await appendAuditEntry({
      pursuitId: id,
      actor: "A0 Lead Estimator (Claude)",
      action: "AGENT_RESPONSE",
      entityType: "chat",
      detail: `Loaded skills [${loadedSkillTitles.join(", ")}], executed ${turnResult.toolCalls.length} deterministic tool(s), ${turnResult.latencyMs}ms, $${turnResult.estimatedCostUsd}.`,
    });

    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    res.end();
  } catch (err) {
    req.log.error({ err }, "Claude streaming error");
    res.write(
      `data: ${JSON.stringify({
        type: "error",
        error: err instanceof Error ? err.message : "Claude streaming failed",
      })}\n\n`
    );
    res.end();
  }
});

// GET /pursuits/:id/estimate
router.get("/pursuits/:id/estimate", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!pursuit) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }
  const rows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, id))
    .orderBy(asc(estimateLineItemsTable.csiDivision), asc(estimateLineItemsTable.id));

  const estimate = computeFullEstimate(
    pursuit.id,
    pursuit.estimateVersion,
    pursuit.estimateClass,
    pursuit.gsf,
    pursuit.unitCount,
    mapRawItems(rows),
    extractCommercial(pursuit)
  );
  res.json(estimate);
});

// POST /pursuits/:id/estimate/items
router.post("/pursuits/:id/estimate/items", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const parsed = CreateEstimateItemBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!pursuit) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }

  const d = parsed.data;
  const [inserted] = await db
    .insert(estimateLineItemsTable)
    .values({
      pursuitId: id,
      csiDivision: d.csiDivision,
      csiCode: d.csiCode,
      description: d.description,
      quantity: d.quantity,
      unit: d.unit,
      unitCost: d.unitCost,
      laborRateOpenShop: d.laborRateOpenShop ?? null,
      laborRatePrevailing: d.laborRatePrevailing ?? null,
      escalationPct: d.escalationPct ?? 0,
      sourceRef: d.sourceRef,
      confidenceGrade: d.confidenceGrade,
      quoteValidUntil: d.quoteValidUntil ?? null,
      isAiUnconfirmed: d.isAiUnconfirmed ?? false,
    })
    .returning();

  await db
    .update(pursuitsTable)
    .set({ estimateVersion: pursuit.estimateVersion + 1, updatedAt: new Date() })
    .where(eq(pursuitsTable.id, id));

  const extendedCost =
    Math.round(inserted.quantity * inserted.unitCost * (1 + inserted.escalationPct / 100) * 100) /
    100;

  await appendAuditEntry({
    pursuitId: id,
    actor: pursuit.estimatorOfRecord,
    action: "ESTIMATE_ITEM_ADDED",
    entityType: "estimate_item",
    detail: `Added ${inserted.csiCode} (${inserted.description}): ${inserted.quantity} ${inserted.unit} @ $${inserted.unitCost} = $${extendedCost.toLocaleString()}.`,
  });

  res.status(201).json({ ...inserted, extendedCost });
});

// PATCH /pursuits/:id/estimate/items/:itemId
router.patch("/pursuits/:id/estimate/items/:itemId", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const itemId = Number(req.params.itemId);
  const parsed = UpdateEstimateItemBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [updated] = await db
    .update(estimateLineItemsTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(estimateLineItemsTable.id, itemId), eq(estimateLineItemsTable.pursuitId, id)))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Estimate line item not found" });
    return;
  }

  const extendedCost =
    Math.round(updated.quantity * updated.unitCost * (1 + updated.escalationPct / 100) * 100) /
    100;

  await appendAuditEntry({
    pursuitId: id,
    actor: "Estimator",
    action: "ESTIMATE_ITEM_UPDATED",
    entityType: "estimate_item",
    detail: `Updated line item #${itemId} (${updated.csiCode}) -> $${extendedCost.toLocaleString()}.`,
  });

  res.json({ ...updated, extendedCost });
});

// DELETE /pursuits/:id/estimate/items/:itemId
router.delete("/pursuits/:id/estimate/items/:itemId", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const itemId = Number(req.params.itemId);
  const [deleted] = await db
    .delete(estimateLineItemsTable)
    .where(and(eq(estimateLineItemsTable.id, itemId), eq(estimateLineItemsTable.pursuitId, id)))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Estimate line item not found" });
    return;
  }

  await appendAuditEntry({
    pursuitId: id,
    actor: "Estimator",
    action: "ESTIMATE_ITEM_DELETED",
    entityType: "estimate_item",
    detail: `Removed line item #${itemId} (${deleted.csiCode} — ${deleted.description}).`,
  });

  res.status(204).end();
});

// POST /pursuits/:id/estimate/generate-parametric
router.post("/pursuits/:id/estimate/generate-parametric", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const parsed = GenerateParametricEstimateBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!pursuit) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }

  if (parsed.data.replaceExisting !== false) {
    await db.delete(estimateLineItemsTable).where(eq(estimateLineItemsTable.pursuitId, id));
  }

  const generated = generateParametricLineItems({
    projectType: pursuit.projectType,
    locationState: pursuit.locationState,
    gsf: pursuit.gsf,
    unitCount: pursuit.unitCount,
    floorCount: pursuit.floorCount,
    laborMode: pursuit.laborMode,
    escalationMonths: parsed.data.escalationMonths ?? 6,
  });

  await db
    .insert(estimateLineItemsTable)
    .values(generated.map((g) => ({ ...g, pursuitId: id })));

  const nextVersion = pursuit.estimateVersion + 1;
  await db
    .update(pursuitsTable)
    .set({ estimateVersion: nextVersion, stage: Math.max(pursuit.stage, 4), updatedAt: new Date() })
    .where(eq(pursuitsTable.id, id));

  const rows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, id))
    .orderBy(asc(estimateLineItemsTable.csiDivision), asc(estimateLineItemsTable.id));

  const estimate = computeFullEstimate(
    pursuit.id,
    nextVersion,
    pursuit.estimateClass,
    pursuit.gsf,
    pursuit.unitCount,
    mapRawItems(rows),
    extractCommercial(pursuit)
  );

  await appendAuditEntry({
    pursuitId: id,
    actor: "A3 Parametric Engine",
    action: "PARAMETRIC_GENERATED",
    entityType: "estimate",
    detail: `Generated ${generated.length} deterministic Class 4/5 line items (v${nextVersion}); selling price $${estimate.selectedScenario.sellingPrice.toLocaleString()}.`,
  });

  res.json(estimate);
});

// PATCH /pursuits/:id/estimate/commercial
router.patch("/pursuits/:id/estimate/commercial", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const parsed = UpdateCommercialInputsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [existing] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!existing) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }

  const nextVersion = existing.estimateVersion + 1;
  const [updated] = await db
    .update(pursuitsTable)
    .set({ ...parsed.data, estimateVersion: nextVersion, updatedAt: new Date() })
    .where(eq(pursuitsTable.id, id))
    .returning();

  const rows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, id))
    .orderBy(asc(estimateLineItemsTable.csiDivision), asc(estimateLineItemsTable.id));

  const estimate = computeFullEstimate(
    updated.id,
    updated.estimateVersion,
    updated.estimateClass,
    updated.gsf,
    updated.unitCount,
    mapRawItems(rows),
    extractCommercial(updated)
  );

  await appendAuditEntry({
    pursuitId: id,
    actor: updated.estimatorOfRecord,
    action: "COMMERCIAL_UPDATED",
    entityType: "estimate",
    detail: `Updated commercial parameters (v${nextVersion}): margin ${updated.marginPct}%, bond ${updated.bondTiered ? "tiered" : updated.bondRatePct + "%"}, GL ${updated.insuranceRatePct}% -> $${estimate.selectedScenario.sellingPrice.toLocaleString()}.`,
  });

  res.json(estimate);
});

// GET /pursuits/:id/audit/latest
router.get("/pursuits/:id/audit/latest", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [latest] = await db
    .select()
    .from(auditReportsTable)
    .where(eq(auditReportsTable.pursuitId, id))
    .orderBy(desc(auditReportsTable.runAt))
    .limit(1);

  if (!latest) {
    res.json({
      pursuitId: id,
      runAt: new Date().toISOString(),
      primaryTotal: 0,
      independentAuditorTotal: 0,
      recalculationVariance: 0,
      releaseBlocked: false,
      findings: [],
    });
    return;
  }

  res.json({
    pursuitId: latest.pursuitId,
    runAt: latest.runAt.toISOString(),
    primaryTotal: latest.primaryTotal,
    independentAuditorTotal: latest.independentAuditorTotal,
    recalculationVariance: latest.recalculationVariance,
    releaseBlocked: latest.releaseBlocked,
    findings: latest.findings,
  });
});

// POST /pursuits/:id/audit/run
router.post("/pursuits/:id/audit/run", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!pursuit) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }

  const rows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, id));
  const rawItems = mapRawItems(rows);
  const primaryEstimate = computeFullEstimate(
    pursuit.id,
    pursuit.estimateVersion,
    pursuit.estimateClass,
    pursuit.gsf,
    pursuit.unitCount,
    rawItems,
    extractCommercial(pursuit)
  );

  // Preserve previously logged overrides on identical finding IDs
  const [prevAudit] = await db
    .select()
    .from(auditReportsTable)
    .where(eq(auditReportsTable.pursuitId, id))
    .orderBy(desc(auditReportsTable.runAt))
    .limit(1);

  const existingOverrides = new Map<string, StoredAuditFinding>();
  if (prevAudit) {
    for (const f of prevAudit.findings) {
      if (f.status === "overridden") existingOverrides.set(f.id, f);
    }
  }

  const audit = runIndependentAudit({
    pursuitId: id,
    estimateClass: pursuit.estimateClass,
    projectType: pursuit.projectType,
    gsf: pursuit.gsf,
    bidDate: pursuit.bidDate,
    fundingSources: pursuit.fundingSources,
    rawItems,
    primaryEstimate,
    existingOverrides,
  });

  const [saved] = await db
    .insert(auditReportsTable)
    .values({
      pursuitId: id,
      primaryTotal: audit.primaryTotal,
      independentAuditorTotal: audit.independentAuditorTotal,
      recalculationVariance: audit.recalculationVariance,
      releaseBlocked: audit.releaseBlocked,
      findings: audit.findings,
    })
    .returning();

  // Reflect releaseBlocked on Gate 3 if not yet approved
  await db
    .update(reviewGatesTable)
    .set({ status: audit.releaseBlocked ? "blocked" : "pending" })
    .where(
      and(
        eq(reviewGatesTable.pursuitId, id),
        eq(reviewGatesTable.gateNumber, 3),
        eq(reviewGatesTable.status, audit.releaseBlocked ? "pending" : "blocked")
      )
    );

  await appendAuditEntry({
    pursuitId: id,
    actor: "A10 Independent Auditor",
    action: "AUDIT_EXECUTED",
    entityType: "audit_report",
    detail: `Separate-path recalculation variance: $${audit.recalculationVariance}. Release blocked: ${audit.releaseBlocked ? "YES" : "NO"}.`,
  });

  res.json({
    pursuitId: saved.pursuitId,
    runAt: saved.runAt.toISOString(),
    primaryTotal: saved.primaryTotal,
    independentAuditorTotal: saved.independentAuditorTotal,
    recalculationVariance: saved.recalculationVariance,
    releaseBlocked: saved.releaseBlocked,
    findings: saved.findings,
  });
});

// POST /pursuits/:id/audit/override
router.post("/pursuits/:id/audit/override", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const parsed = OverrideAuditFindingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [latest] = await db
    .select()
    .from(auditReportsTable)
    .where(eq(auditReportsTable.pursuitId, id))
    .orderBy(desc(auditReportsTable.runAt))
    .limit(1);

  if (!latest) {
    res.status(404).json({ error: "No audit report found for this pursuit" });
    return;
  }

  const updatedFindings: StoredAuditFinding[] = latest.findings.map((f) =>
    f.id === parsed.data.findingId
      ? {
          ...f,
          status: "overridden",
          overrideReason: parsed.data.reason,
          overriddenBy: parsed.data.approverName,
          overriddenAt: new Date().toISOString(),
        }
      : f
  );

  const releaseBlocked = updatedFindings.some(
    (f) => f.severity === "critical" && f.status === "fail"
  );

  const [saved] = await db
    .update(auditReportsTable)
    .set({ findings: updatedFindings, releaseBlocked })
    .where(eq(auditReportsTable.id, latest.id))
    .returning();

  if (!releaseBlocked) {
    await db
      .update(reviewGatesTable)
      .set({ status: "pending" })
      .where(
        and(
          eq(reviewGatesTable.pursuitId, id),
          eq(reviewGatesTable.gateNumber, 3),
          eq(reviewGatesTable.status, "blocked")
        )
      );
  }

  await appendAuditEntry({
    pursuitId: id,
    actor: parsed.data.approverName,
    action: "AUDIT_FINDING_OVERRIDDEN",
    entityType: "audit_report",
    detail: `Overrode A10 finding '${parsed.data.findingId}' with reason: ${parsed.data.reason}`,
  });

  res.json({
    pursuitId: saved.pursuitId,
    runAt: saved.runAt.toISOString(),
    primaryTotal: saved.primaryTotal,
    independentAuditorTotal: saved.independentAuditorTotal,
    recalculationVariance: saved.recalculationVariance,
    releaseBlocked: saved.releaseBlocked,
    findings: saved.findings,
  });
});

// GET /pursuits/:id/gates
router.get("/pursuits/:id/gates", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const rows = await db
    .select()
    .from(reviewGatesTable)
    .where(eq(reviewGatesTable.pursuitId, id))
    .orderBy(asc(reviewGatesTable.gateNumber));

  res.json(
    rows.map((g) => ({
      ...g,
      approvedBy: g.approvedBy ?? null,
      approvedAt: g.approvedAt ? g.approvedAt.toISOString() : null,
      notes: g.notes ?? null,
    }))
  );
});

// POST /pursuits/:id/gates/:gateNumber/approve
router.post("/pursuits/:id/gates/:gateNumber/approve", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const gateNumber = Number(req.params.gateNumber);
  const parsed = ApprovePursuitGateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // Enforce A10 release block on Gate 3
  if (gateNumber === 3) {
    const [latestAudit] = await db
      .select()
      .from(auditReportsTable)
      .where(eq(auditReportsTable.pursuitId, id))
      .orderBy(desc(auditReportsTable.runAt))
      .limit(1);
    if (latestAudit?.releaseBlocked) {
      res.status(400).json({
        error: "Gate 3 is blocked by A10 Independent Auditor critical findings. Resolve or override with written reason first.",
      });
      return;
    }
  }

  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  const [updated] = await db
    .update(reviewGatesTable)
    .set({
      status: "approved",
      approvedBy: `${parsed.data.approverName} (${parsed.data.approverRole})`,
      approvedAt: new Date(),
      notes: parsed.data.notes ?? null,
      estimateVersion: pursuit?.estimateVersion ?? 1,
    })
    .where(and(eq(reviewGatesTable.pursuitId, id), eq(reviewGatesTable.gateNumber, gateNumber)))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Review gate not found" });
    return;
  }

  // Advance pursuit stage appropriately
  if (pursuit) {
    const targetStage = gateNumber === 0 ? 1 : gateNumber === 1 ? 3 : gateNumber === 2 ? 6 : 8;
    await db
      .update(pursuitsTable)
      .set({
        stage: Math.max(pursuit.stage, targetStage),
        goNoGoDecision: gateNumber === 0 ? "go" : pursuit.goNoGoDecision,
        updatedAt: new Date(),
      })
      .where(eq(pursuitsTable.id, id));
  }

  await appendAuditEntry({
    pursuitId: id,
    actor: parsed.data.approverName,
    action: `GATE_${gateNumber}_APPROVED`,
    entityType: "review_gate",
    detail: `Approved ${updated.title} as ${parsed.data.approverRole} (v${updated.estimateVersion}). ${parsed.data.notes ?? ""}`,
  });

  res.json({
    ...updated,
    approvedBy: updated.approvedBy ?? null,
    approvedAt: updated.approvedAt ? updated.approvedAt.toISOString() : null,
    notes: updated.notes ?? null,
  });
});

// GET /pursuits/:id/export/workbook (.xlsx Excel download — Section 18)
router.get("/pursuits/:id/export/workbook", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!pursuit) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }

  const rows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, id))
    .orderBy(asc(estimateLineItemsTable.csiDivision), asc(estimateLineItemsTable.id));

  const estimate = computeFullEstimate(
    pursuit.id,
    pursuit.estimateVersion,
    pursuit.estimateClass,
    pursuit.gsf,
    pursuit.unitCount,
    mapRawItems(rows),
    extractCommercial(pursuit)
  );

  const [latestAudit] = await db
    .select()
    .from(auditReportsTable)
    .where(eq(auditReportsTable.pursuitId, id))
    .orderBy(desc(auditReportsTable.runAt))
    .limit(1);

  const gates = await db
    .select()
    .from(reviewGatesTable)
    .where(eq(reviewGatesTable.pursuitId, id))
    .orderBy(asc(reviewGatesTable.gateNumber));

  const parsedCoding = parseCodingOptions(req.query as { format?: unknown; edition?: unknown });
  if (parsedCoding.error !== undefined) {
    res.status(400).json({ error: parsedCoding.error });
    return;
  }
  const coding = parsedCoding.coding;
  const fileName = `${pursuit.code}_Estimate_v${estimate.version}${codingFileSuffix(coding)}.xlsx`;

  const buffer = buildEstimateWorkbookBuffer({
    pursuit,
    estimate: parsedCoding.coding.standard === "masterformat" ? withApprovals(estimate,await allocationState(pursuit,rows)) : estimate,
    auditFindings: latestAudit?.findings ?? [],
    gates,
    coding,
  });

  await appendAuditEntry({
    pursuitId: id,
    actor: pursuit.estimatorOfRecord,
    action: "WORKBOOK_EXPORTED",
    entityType: "deliverable",
    detail: `Exported multi-sheet Excel workbook ${fileName}${coding.standard === "masterformat" ? ` organised by MasterFormat ${coding.edition}` : ""}.`,
  });

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.send(buffer);
});

// GET /pursuits/:id/export/proposal (Basis of Estimate Markdown — Section 18)
router.get("/pursuits/:id/export/proposal", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
  if (!pursuit) {
    res.status(404).json({ error: "Pursuit not found" });
    return;
  }

  const rows = await db
    .select()
    .from(estimateLineItemsTable)
    .where(eq(estimateLineItemsTable.pursuitId, id))
    .orderBy(asc(estimateLineItemsTable.csiDivision), asc(estimateLineItemsTable.id));

  const estimate = computeFullEstimate(
    pursuit.id,
    pursuit.estimateVersion,
    pursuit.estimateClass,
    pursuit.gsf,
    pursuit.unitCount,
    mapRawItems(rows),
    extractCommercial(pursuit)
  );

  const [latestAudit] = await db
    .select()
    .from(auditReportsTable)
    .where(eq(auditReportsTable.pursuitId, id))
    .orderBy(desc(auditReportsTable.runAt))
    .limit(1);

  const parsedCoding = parseCodingOptions(req.query as { format?: unknown; edition?: unknown });
  if (parsedCoding.error !== undefined) {
    res.status(400).json({ error: parsedCoding.error });
    return;
  }
  const md = buildBasisOfEstimateMarkdown({
    pursuit,
    estimate: parsedCoding.coding.standard === "masterformat" ? withApprovals(estimate,await allocationState(pursuit,rows)) : estimate,
    auditFindings: latestAudit?.findings ?? [],
    coding: parsedCoding.coding,
  });

  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${pursuit.code}_Basis_of_Estimate_v${estimate.version}${codingFileSuffix(parsedCoding.coding)}.md"`
  );
  res.send(md);
});

export default router;
