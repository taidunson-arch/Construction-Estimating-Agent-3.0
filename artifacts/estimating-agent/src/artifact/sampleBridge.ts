/**
 * ClaudeBridge backed by the artifact platform's `sample` capability:
 * Claude answers on the viewer's own Claude account, with the six
 * deterministic estimating tools exposed as page functions.
 */
import type { ClaudeBridge, AgentToolSpec } from "./local-api/types";

type SampleFn = typeof Claude.sample;

function toTurns(systemPrompt: string, history: Array<{ role: "user" | "assistant"; content: string }>) {
  // Merge consecutive same-role turns and make sure the list starts and ends on a user turn.
  const turns: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const m of history) {
    if (!m.content.trim()) continue;
    const last = turns[turns.length - 1];
    if (last && last.role === m.role) last.content += "\n\n" + m.content;
    else turns.push({ role: m.role, content: m.content });
  }
  if (turns.length === 0 || turns[turns.length - 1].role !== "user") turns.push({ role: "user", content: "(continue)" });
  // Standing instructions ride in a leading user turn (sample has no system role).
  return [{ role: "user" as const, content: `${systemPrompt}\n\n---\nThe conversation with the Estimator of Record follows. Answer the latest message.` }, ...turns];
}

export function createSampleBridge(sample: SampleFn): ClaudeBridge {
  return {
    async runAgentTurn({ systemPrompt, history, tools, onDelta, signal }) {
      const started = Date.now();
      let lastText = "";
      const result = await sample(toTurns(systemPrompt, history), {
        cache: false,
        signal,
        modelTier: "default",
        tools: tools.map((t: AgentToolSpec) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
          execute: (input: Record<string, unknown>) => t.execute(input),
        })),
        onText: ({ text, delta }) => {
          const piece = delta ?? (text.startsWith(lastText) ? text.slice(lastText.length) : text);
          lastText = text;
          if (piece) onDelta(piece);
        },
      });
      return {
        fullText: result.text,
        latencyMs: Date.now() - started,
        // Token counts and API cost are not exposed by the artifact platform:
        // usage bills to the viewer's Claude plan, not to an API key.
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null,
      };
    },
    async completeJson(prompt: string) {
      return sample.json(prompt, { modelTier: "default" });
    },
  };
}
