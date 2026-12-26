import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, pursuitsTable, agentMessagesTable, type StoredToolCall } from "@workspace/db";
import { SendPursuitChatMessageBody } from "@workspace/api-zod";
import { appendAuditEntry } from "../lib/auditLog";
import {
  buildClaudeSystemPrompt,
  resolveSkillsForPrompt,
  runClaudeAgentTurn,
} from "../lib/claudeHarness";
import { estimateFor, latestAudit, linesOf } from "../lib/pursuitState";

export const HEARTBEAT_MS = 15_000;
const HISTORY_MESSAGES = 12;

/** Earlier turns keep what their tools returned, so follow-ups need no repeat lookup. */
export function historyForModel(
  rows: Array<{ role: string; content: string; toolCalls: StoredToolCall[] | null }>,
) {
  const history = rows.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.toolCalls?.length
      ? `${m.content}\n\n[Tools run in this turn: ${m.toolCalls.map((t) => `${t.name} ${t.status}: ${t.outputSummary}`).join(" | ")}]`
      : m.content,
  }));
  // The stored welcome message would otherwise open the conversation as the assistant.
  while (history[0]?.role === "assistant") history.shift();
  return history;
}

export function chatRouter(runTurn: typeof runClaudeAgentTurn = runClaudeAgentTurn): IRouter {
  const router: IRouter = Router();

  router.post("/pursuits/:id/chat", async (req, res) => {
    const id = Number(req.params.id);
    const parsed = SendPursuitChatMessageBody.safeParse(req.body);
    if (!parsed.success || !parsed.data.content.trim() || parsed.data.content.length > 20_000) {
      res.status(400).json({ error: "Enter a message of up to 20,000 characters." });
      return;
    }
    const [pursuit] = await db.select().from(pursuitsTable).where(eq(pursuitsTable.id, id));
    if (!pursuit) {
      res.status(404).json({ error: "Pursuit not found" });
      return;
    }
    const { content, skillHint } = parsed.data;

    // Stop in the browser closes the connection; that must stop the model and the tools.
    const abort = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) abort.abort();
    });

    const rows = await linesOf(db, id);
    const audit = await latestAudit(db, id);
    const auditSummary = audit
      ? `Latest A10 Audit (${audit.runAt.toISOString()}, estimate v${audit.estimateVersion ?? "unknown"}): Primary $${audit.primaryTotal.toLocaleString()} vs. A10 Separate Path $${audit.independentAuditorTotal.toLocaleString()} (Variance: $${audit.recalculationVariance}). Release Blocked: ${audit.releaseBlocked ? "YES" : "NO"}. Findings: ${audit.findings.map((f) => `[${f.status}] ${f.checkName}`).join("; ")}`
      : "No A10 Audit run yet.";
    const skillSlugs = resolveSkillsForPrompt(content, skillHint);
    const { systemPrompt, loadedSkillTitles } = await buildClaudeSystemPrompt({
      pursuit,
      estimate: estimateFor(pursuit, rows),
      loadedSkillSlugs: skillSlugs,
      auditSummary,
      message: content,
    });

    const [question] = await db
      .insert(agentMessagesTable)
      .values({ pursuitId: id, role: "user", content, loadedSkills: [], attachments: [] })
      .returning();
    const history = (
      await db
        .select({
          role: agentMessagesTable.role,
          content: agentMessagesTable.content,
          toolCalls: agentMessagesTable.toolCalls,
        })
        .from(agentMessagesTable)
        .where(eq(agentMessagesTable.pursuitId, id))
        .orderBy(desc(agentMessagesTable.id))
        .limit(HISTORY_MESSAGES)
    ).reverse();

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    const send = (event: object) => {
      if (!res.writableEnded && !res.destroyed) res.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    // Comment lines keep proxies from closing the stream during a long, silent round.
    const heartbeat = setInterval(() => {
      if (!res.writableEnded && !res.destroyed) res.write(": waiting\n\n");
    }, HEARTBEAT_MS);
    send({ type: "skills", skills: loadedSkillTitles });

    const attachments =
      skillSlugs.includes("proposal") ||
      skillSlugs.includes("auditor") ||
      /\b(workbook|excel|xlsx|export|proposal|basis of estimate|download)\b/i.test(content)
        ? [
            {
              label: `${pursuit.code}_Estimate_Workbook.xlsx`,
              url: `/api/pursuits/${pursuit.id}/export/workbook`,
              fileType: "xlsx",
            },
            {
              label: `${pursuit.code}_Basis_of_Estimate.md`,
              url: `/api/pursuits/${pursuit.id}/export/proposal`,
              fileType: "markdown",
            },
          ]
        : [];

    const tools: StoredToolCall[] = [];
    let partial = "";
    try {
      const turn = await runTurn({
        pursuitId: id,
        systemPrompt,
        history: historyForModel(history),
        signal: abort.signal,
        onDelta: (text) => {
          partial += text;
          send({ type: "delta", content: text });
        },
        onToolCall: (toolCall) => send({ type: "tool_call", toolCall }),
        onToolResult: (toolCall) => {
          tools.push(toolCall);
          send({ type: "tool_result", toolCall });
        },
      });
      abort.signal.throwIfAborted();
      if (!turn.fullText) throw new Error("The model returned no answer.");
      if (attachments.length) send({ type: "attachments", attachments });
      await db.insert(agentMessagesTable).values({
        pursuitId: id,
        role: "assistant",
        content: turn.fullText,
        loadedSkills: loadedSkillTitles,
        attachments,
        toolCalls: turn.toolCalls,
        latencyMs: turn.latencyMs,
        inputTokens: turn.inputTokens,
        outputTokens: turn.outputTokens,
        estimatedCostUsd: turn.estimatedCostUsd,
      });
      send({ type: "done" });
      res.end();
      // The answer is saved; the user does not wait on the app-wide audit-log lock.
      await appendAuditEntry({
        pursuitId: id,
        actor: "A0 Lead Estimator (Claude)",
        action: "AGENT_RESPONSE",
        entityType: "chat",
        detail: `Loaded skills [${loadedSkillTitles.join(", ")}], executed ${turn.toolCalls.length} deterministic tool(s), ${turn.latencyMs}ms, $${turn.estimatedCostUsd}.`,
      }).catch((err) => req.log.error({ err }, "Could not log agent response"));
    } catch (err) {
      const stopped = abort.signal.aborted;
      if (!stopped) req.log.error({ err }, "Claude streaming error");
      try {
        if (tools.length || (stopped && partial)) {
          // Never hide changes that were already made.
          await db.insert(agentMessagesTable).values({
            pursuitId: id,
            role: "assistant",
            content: `${partial}\n\n_${stopped ? "Stopped before completion." : "The reply failed before completion."}${tools.length ? " Tools listed below had already run." : ""}_`.trim(),
            loadedSkills: loadedSkillTitles,
            toolCalls: tools,
          });
        } else {
          // Nothing happened, so a retry should not leave the question stored twice.
          await db
            .delete(agentMessagesTable)
            .where(and(eq(agentMessagesTable.id, question.id), eq(agentMessagesTable.pursuitId, id)));
        }
      } catch (cleanup) {
        req.log.error({ err: cleanup }, "Could not record interrupted turn");
      }
      send({ type: "error", error: "The reply could not be completed. Try again." });
      if (!res.writableEnded) res.end();
    } finally {
      clearInterval(heartbeat);
    }
  });

  return router;
}
