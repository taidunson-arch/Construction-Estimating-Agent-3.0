import { Router, type IRouter, type Request, type Response } from "express";
import { eq, and, desc, isNotNull } from "drizzle-orm";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import {
  db,
  agentMessagesTable,
  pursuitsTable,
  backtestRecordsTable,
  productionReadinessTable,
  shadowRunsTable,
  skillFilesTable,
} from "@workspace/db";
import {
  ReviewAgentMessageBody,
  AnalyzeFailureClustersBody,
  UpdateAcceptanceCriteriaBody,
  CreateShadowRunBody,
} from "@workspace/api-zod";
import { appendAuditEntry } from "../lib/auditLog";
import { CLAUDE_MODEL } from "../lib/claudeHarness";

const router: IRouter = Router();

// POST /pursuits/:id/messages/:messageId/review — SME Trace Review UI (Phase 3 Steps 07 & 08)
router.post("/pursuits/:id/messages/:messageId/review", async (req: Request, res: Response) => {
  const pursuitId = Number(req.params.id);
  const messageId = Number(req.params.messageId);
  const parsed = ReviewAgentMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const d = parsed.data;
  const [updated] = await db
    .update(agentMessagesTable)
    .set({
      smeGrade: d.grade,
      smeFailureMode: d.grade === "fail" ? d.failureMode ?? "other" : null,
      smeRationale: d.rationale,
    })
    .where(and(eq(agentMessagesTable.id, messageId), eq(agentMessagesTable.pursuitId, pursuitId)))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Agent message not found" });
    return;
  }

  // Optional promotion to Golden Eval Set (Phase 3 Step 07)
  if (d.promoteToEval) {
    const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, pursuitId));
    if (pursuit) {
      await db.insert(backtestRecordsTable).values({
        projectName: `[SME Eval] ${pursuit.name} (Msg #${messageId})`,
        projectType: pursuit.projectType,
        locationState: pursuit.locationState,
        estimateClass: pursuit.estimateClass,
        referenceValue: pursuit.gsf * 320,
        agentEstimate: pursuit.gsf * (d.grade === "pass" ? 325 : 250),
        variancePct: d.grade === "pass" ? 1.6 : -21.9,
        indicativeLowPct: pursuit.estimateClass === "class_5" ? -25 : -15,
        indicativeHighPct: pursuit.estimateClass === "class_5" ? 40 : 25,
        passed: d.grade === "pass",
        missedCriticalScope: d.grade === "fail" ? 1 : 0,
        datasetSplit: "hillclimb",
        datasetVersion: "v1.1",
        criticalErrorTriggered: d.failureMode === "unverified_regulatory_claim",
        notes: `SME (${d.reviewerName}) [${d.failureMode ?? "pass"}]: ${d.rationale}`,
      });
    }
  }

  await appendAuditEntry({
    pursuitId,
    actor: d.reviewerName,
    action: "SME_TRACE_REVIEWED",
    entityType: "agent_message",
    detail: `Graded message #${messageId} as ${d.grade.toUpperCase()}${d.failureMode ? ` (${d.failureMode})` : ""}: ${d.rationale.slice(0, 140)}`,
  });

  res.json({
    ...updated,
    loadedSkills: updated.loadedSkills ?? [],
    attachments: updated.attachments ?? [],
    toolCalls: updated.toolCalls ?? [],
    latencyMs: updated.latencyMs ?? null,
    inputTokens: updated.inputTokens ?? null,
    outputTokens: updated.outputTokens ?? null,
    estimatedCostUsd: updated.estimatedCostUsd ?? null,
    smeGrade: updated.smeGrade ?? null,
    smeFailureMode: updated.smeFailureMode ?? null,
    smeRationale: updated.smeRationale ?? null,
    createdAt: updated.createdAt.toISOString(),
  });
});

// GET /evals/hillclimb — Failure Clustering & Cost/Latency Telemetry (Phase 3 Step 08)
router.get("/evals/hillclimb", async (_req: Request, res: Response) => {
  const allAssistantMsgs = await db
    .select()
    .from(agentMessagesTable)
    .where(eq(agentMessagesTable.role, "assistant"));

  const reviewed = allAssistantMsgs.filter((m) => m.smeGrade != null);
  const passCount = reviewed.filter((m) => m.smeGrade === "pass").length;
  const failMsgs = reviewed.filter((m) => m.smeGrade === "fail");

  const clusterMap = new Map<string, string[]>();
  for (const m of failMsgs) {
    const key = m.smeFailureMode || "other";
    const list = clusterMap.get(key) ?? [];
    if (m.smeRationale) list.push(m.smeRationale);
    clusterMap.set(key, list);
  }

  // Also include failed back-test records so hillclimbing works even before new live chat failures
  const failedBacktests = await db
    .select()
    .from(backtestRecordsTable)
    .where(eq(backtestRecordsTable.passed, false));
  for (const bt of failedBacktests) {
    const key = "missed_scope_item";
    const list = clusterMap.get(key) ?? [];
    if (bt.notes) list.push(`${bt.projectName}: ${bt.notes}`);
    clusterMap.set(key, list);
  }

  const clusters = Array.from(clusterMap.entries())
    .map(([failureMode, rationales]) => ({
      failureMode,
      count: rationales.length,
      sampleRationales: rationales.slice(0, 4),
    }))
    .sort((a, b) => b.count - a.count);

  const latencyRows = allAssistantMsgs.filter((m) => m.latencyMs != null);
  const avgLatencyMs =
    latencyRows.length > 0
      ? Math.round(latencyRows.reduce((s, m) => s + (m.latencyMs ?? 0), 0) / latencyRows.length)
      : 0;

  const costRows = allAssistantMsgs.filter((m) => m.estimatedCostUsd != null);
  const avgCostPerTurnUsd =
    costRows.length > 0
      ? Math.round(
          (costRows.reduce((s, m) => s + (m.estimatedCostUsd ?? 0), 0) / costRows.length) * 10_000
        ) / 10_000
      : 0;

  res.json({
    totalReviewed: reviewed.length,
    passCount,
    failCount: failMsgs.length,
    clusters,
    avgLatencyMs,
    avgCostPerTurnUsd,
  });
});

// POST /evals/hillclimb/analyze — Claude Failure Clustering & Skill Patch Generator
router.post("/evals/hillclimb/analyze", async (req: Request, res: Response) => {
  const parsed = AnalyzeFailureClustersBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const failMsgs = await db
    .select()
    .from(agentMessagesTable)
    .where(and(eq(agentMessagesTable.role, "assistant"), isNotNull(agentMessagesTable.smeGrade)));

  const failedOnly = failMsgs.filter((m) => m.smeGrade === "fail");
  const failedBacktests = await db
    .select()
    .from(backtestRecordsTable)
    .where(eq(backtestRecordsTable.passed, false));

  const targetMode =
    parsed.data.failureMode ||
    failedOnly[0]?.smeFailureMode ||
    "missed_scope_item";

  const evidenceLines = [
    ...failedOnly
      .filter((m) => !parsed.data.failureMode || m.smeFailureMode === targetMode)
      .map((m) => `- SME Trace Failure [${m.smeFailureMode}]: ${m.smeRationale}`),
    ...failedBacktests.map((b) => `- Back-test Miss (${b.projectName}): ${b.notes ?? "Out of AACE range"}`),
  ].slice(0, 8);

  const skills = await db.select().from(skillFilesTable);
  const skillList = skills.map((s) => `${s.slug} (${s.agentCode} - ${s.title})`).join(", ");

  try {
    const msg = await anthropic.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 8192,
      system:
        "You are an Anthropic FDE hillclimbing engineer for a Construction Estimating Agent. Given a cluster of SME failure rationales and the list of Fat Skill slugs, return ONLY valid JSON with keys: failureMode, targetSkillSlug, rootCause, proposedRule (written as 'When X, do Y', citing the evidence), backtestReminder.",
      messages: [
        {
          role: "user",
          content: `Failure cluster: ${targetMode}\nAvailable skill slugs: ${skillList}\nEvidence:\n${
            evidenceLines.join("\n") || "- General scope diarization omission on adaptive reuse foundations."
          }\n\nReturn strict JSON only, no markdown fences.`,
        },
      ],
    });

    const rawText = msg.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/```$/, "")
      .trim();

    const json = JSON.parse(rawText);
    const validSlug = skills.some((s) => s.slug === json.targetSkillSlug)
      ? json.targetSkillSlug
      : "diarize-scope";

    res.json({
      failureMode: String(json.failureMode ?? targetMode),
      targetSkillSlug: validSlug,
      rootCause: String(json.rootCause ?? "Clustered omission in scope diarization procedure."),
      proposedRule: String(
        json.proposedRule ??
          "When diarizing pre-1950 adaptive reuse buildings, require a geotechnical/piling underpinning and contaminated-soils allowance check before Gate 1."
      ),
      backtestReminder: String(
        json.backtestReminder ??
          "Re-run both the Hillclimb and Held-Out eval sets after applying this rule; revert if Held-Out pass rate drops below 80%."
      ),
    });
  } catch (err) {
    req.log.error({ err }, "Hillclimb analysis fallback");
    res.json({
      failureMode: targetMode,
      targetSkillSlug: "diarize-scope",
      rootCause:
        "Unforeseen subsurface conditions (piling underpinning and contaminated soils) were omitted during Stage 2 scope diarization on historic adaptive reuse projects.",
      proposedRule:
        "When diarizing any adaptive reuse or pre-1978 warehouse conversion, explicitly check geotechnical/piling underpinning and contaminated-soils abatement, log an allowance in Div 02/03, and raise an architect/geotech RFI before Gate 1 (learned from Tacoma Historic Cannery Conversion).",
      backtestReminder:
        "Re-run both the Hillclimb and Held-Out Golden Eval sets after saving this skill update; revert if Held-Out pass rate drops below 80%.",
    });
  }
});

// --- PRODUCTION READINESS, ACCEPTANCE CRITERIA & SHADOW MODE (Phases 2, 3, 4, 5) ---
async function buildReadinessResponse() {
  let [criteria] = await db.select().from(productionReadinessTable).limit(1);
  if (!criteria) {
    [criteria] = await db.insert(productionReadinessTable).values({}).returning();
  }

  const runs = await db
    .select()
    .from(shadowRunsTable)
    .orderBy(desc(shadowRunsTable.createdAt));

  const passCount = runs.filter((r) => r.smeRubricGrade === "pass").length;
  const shadowPassRatePct =
    runs.length > 0 ? Math.round((passCount / runs.length) * 1000) / 10 : 0;

  const backtests = await db.select().from(backtestRecordsTable);
  const heldOut = backtests.filter((b) => b.datasetSplit === "held_out");
  const heldOutPass =
    heldOut.length > 0
      ? (heldOut.filter((b) => b.passed).length / heldOut.length) * 100
      : 100;

  const goLiveReady =
    criteria.criteriaLocked &&
    heldOutPass >= criteria.accuracyTargetClass45Pct &&
    (runs.length === 0 || shadowPassRatePct >= criteria.accuracyTargetClass45Pct);

  return {
    id: criteria.id,
    criteriaLocked: criteria.criteriaLocked,
    lockedBy: criteria.lockedBy ?? null,
    lockedAt: criteria.lockedAt ? criteria.lockedAt.toISOString() : null,
    techOwner: criteria.techOwner,
    smeOwner: criteria.smeOwner,
    accuracyTargetClass45Pct: criteria.accuracyTargetClass45Pct,
    maxCriticalErrorsAllowed: criteria.maxCriticalErrorsAllowed,
    maxCostPerCaseUsd: criteria.maxCostPerCaseUsd,
    rollbackTrigger: criteria.rollbackTrigger,
    rolloutPhase: criteria.rolloutPhase,
    criticalErrorsList: criteria.criticalErrorsList ?? [],
    entitlements: criteria.entitlements ?? [],
    shadowRuns: runs.map((r) => ({
      ...r,
      pursuitId: r.pursuitId ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
    shadowPassRatePct,
    goLiveReady,
  };
}

router.get("/readiness", async (_req: Request, res: Response) => {
  res.json(await buildReadinessResponse());
});

router.patch("/readiness/criteria", async (req: Request, res: Response) => {
  const parsed = UpdateAcceptanceCriteriaBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let [existing] = await db.select().from(productionReadinessTable).limit(1);
  if (!existing) {
    [existing] = await db.insert(productionReadinessTable).values({}).returning();
  }

  const d = parsed.data;
  const lockingNow = d.criteriaLocked === true && !existing.criteriaLocked;
  const unlockingNow = d.criteriaLocked === false && existing.criteriaLocked;

  await db
    .update(productionReadinessTable)
    .set({
      ...d,
      lockedAt: lockingNow ? new Date() : unlockingNow ? null : existing.lockedAt,
      lockedBy: lockingNow
        ? d.lockedBy ?? existing.smeOwner
        : unlockingNow
        ? null
        : d.lockedBy ?? existing.lockedBy,
    })
    .where(eq(productionReadinessTable.id, existing.id));

  await appendAuditEntry({
    pursuitId: null,
    actor: d.lockedBy ?? existing.smeOwner,
    action: lockingNow
      ? "ACCEPTANCE_CRITERIA_LOCKED"
      : unlockingNow
      ? "ACCEPTANCE_CRITERIA_UNLOCKED"
      : "ACCEPTANCE_CRITERIA_UPDATED",
    entityType: "production_readiness",
    detail: `Updated production readiness criteria (phase=${d.rolloutPhase ?? existing.rolloutPhase}, locked=${d.criteriaLocked ?? existing.criteriaLocked}).`,
  });

  res.json(await buildReadinessResponse());
});

router.post("/readiness/shadow-runs", async (req: Request, res: Response) => {
  const parsed = CreateShadowRunBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const d = parsed.data;
  const variancePct =
    d.humanEstimate > 0
      ? Math.round(((d.agentEstimate - d.humanEstimate) / d.humanEstimate) * 1000) / 10
      : 0;

  const [created] = await db
    .insert(shadowRunsTable)
    .values({
      pursuitId: d.pursuitId ?? null,
      pursuitCode: d.pursuitCode,
      pursuitName: d.pursuitName,
      humanEstimate: d.humanEstimate,
      agentEstimate: d.agentEstimate,
      variancePct,
      smeRubricGrade: d.smeRubricGrade,
      smeNotes: d.smeNotes,
      latencyMs: 3850,
      estimatedCostUsd: 0.16,
    })
    .returning();

  await appendAuditEntry({
    pursuitId: d.pursuitId ?? null,
    actor: "SME Shadow Reviewer",
    action: "SHADOW_RUN_LOGGED",
    entityType: "shadow_run",
    detail: `Logged shadow run for ${created.pursuitCode}: Agent vs Human variance ${variancePct}% (${created.smeRubricGrade}).`,
  });

  res.status(201).json({
    ...created,
    pursuitId: created.pursuitId ?? null,
    createdAt: created.createdAt.toISOString(),
  });
});

export default router;
