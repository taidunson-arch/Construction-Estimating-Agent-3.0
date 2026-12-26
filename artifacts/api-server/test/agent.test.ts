import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { asc, eq } from "drizzle-orm";
import { db, pool, agentMessagesTable, pursuitsTable } from "@workspace/db";
import { createApp } from "../src/createApp";
import {
  MAX_ROUNDS,
  estimateTurnCostUsd,
  parseProposedItem,
  relevantMemory,
  resolveSkillsForPrompt,
  runClaudeAgentTurn,
} from "../src/lib/claudeHarness";
import { historyForModel } from "../src/routes/chat";

type Client = NonNullable<Parameters<typeof runClaudeAgentTurn>[0]["client"]>;
/** A model that asks for a tool every round it is allowed to. */
function toolLover(seen: Array<{ tool_choice?: { type: string } }>, tool = "lookup_project_memory") {
  return {
    stream: (params: { tool_choice?: { type: string } }) => {
      seen.push(params);
      const final = params.tool_choice?.type === "none";
      return {
        async *[Symbol.asyncIterator]() {
          yield { type: "content_block_delta", delta: { type: "text_delta", text: final ? "Answer" : "Looking" } };
        },
        finalMessage: async () => ({
          stop_reason: final ? "end_turn" : "tool_use",
          usage: { input_tokens: 10, output_tokens: 5 },
          content: final ? [] : [{ type: "tool_use", id: `t${seen.length}`, name: tool, input: {} }],
        }),
      };
    },
  } as unknown as Client;
}
const turn = (extra: Partial<Parameters<typeof runClaudeAgentTurn>[0]>) =>
  runClaudeAgentTurn({
    pursuitId: 1,
    systemPrompt: "s",
    history: [{ role: "user", content: "q" }],
    onDelta: () => {},
    onToolCall: () => {},
    onToolResult: () => {},
    execute: async () => ({ status: "ok", resultJson: "{}", outputSummary: "ran" }),
    ...extra,
  });

test("the last round must answer, and rounds are separated", async () => {
  const seen: Array<{ tool_choice?: { type: string } }> = [];
  const result = await turn({ client: toolLover(seen) });
  assert.equal(seen.length, MAX_ROUNDS);
  assert.equal(seen.at(-1)!.tool_choice!.type, "none");
  assert.match(result.fullText, /^Looking\n\nLooking[\s\S]*\n\nAnswer$/);
  assert.equal(result.toolCalls.length, MAX_ROUNDS - 1);
});

test("stopping prevents further tools", async () => {
  const stop = new AbortController();
  let ran = 0;
  await assert.rejects(
    turn({
      client: toolLover([]),
      signal: stop.signal,
      execute: async () => {
        ran++;
        stop.abort();
        return { status: "ok", resultJson: "{}", outputSummary: "ran" };
      },
    }),
  );
  assert.equal(ran, 1);
});

test("a turn that read cost history cannot change prices", async () => {
  const names = ["compare_cost_history", "propose_estimate_line_item"];
  let round = 0;
  const ran: string[] = [];
  const client = {
    stream: () => {
      const name = names[round++];
      return {
        async *[Symbol.asyncIterator]() {},
        finalMessage: async () => ({
          stop_reason: name ? "tool_use" : "end_turn",
          usage: {},
          content: name ? [{ type: "tool_use", id: name, name, input: {} }] : [],
        }),
      };
    },
  } as unknown as Client;
  const result = await turn({
    client,
    execute: async (_id, name) => {
      ran.push(name);
      return { status: "ok", resultJson: "{}", outputSummary: "ran" };
    },
  });
  assert.deepEqual(ran, ["compare_cost_history"]);
  assert.equal(result.toolCalls[1]!.status, "error");
});

test("resolver matches whole words and honours quick-prompt hints", () => {
  assert.deepEqual(resolveSkillsForPrompt("What is the total square footage and duration?"), ["a0-lead-estimator"]);
  assert.ok(resolveSkillsForPrompt("x", "risk").includes("risk-contingency"));
  assert.ok(resolveSkillsForPrompt("Is Davis-Bacon triggered?").includes("regulatory"));
});

test("tool input, memory relevance, history and cost", () => {
  assert.ok("error" in parseProposedItem({ csiCode: "07 84 00" }));
  const page = (title: string, entityType: string) => ({ title, entityType, summary: "", aliases: [] });
  const found = relevantMemory(
    [page("Acme Electric", "subcontractor"), page("Other Client", "client"), page("City of Portland", "jurisdiction")],
    { clientName: "Harbor LLC", jurisdiction: "Portland", locationState: "OR" },
    "Compare the Acme Electric quote",
  ).map((p) => p.title);
  assert.deepEqual(found, ["Acme Electric", "City of Portland"]);
  const history = historyForModel([
    { role: "assistant", content: "Welcome", toolCalls: [] },
    { role: "user", content: "hi", toolCalls: null },
  ]);
  assert.equal(history[0]!.role, "user");
  assert.equal(estimateTurnCostUsd({ input: 1_000_000, output: 1_000_000 }), 12);
});

let server: Server;
let base = "";
let fail = false;
before(async () => {
  server = createApp({
    authenticate: async () => ({ email: "p@test.local", name: "Tai Dunson", role: "principal" }),
    runTurn: (async (params: Parameters<typeof runClaudeAgentTurn>[0]) => {
      if (fail) throw new Error("model down");
      params.onDelta("Hello");
      return { fullText: "Hello", toolCalls: [], latencyMs: 1, inputTokens: 1, outputTokens: 1, estimatedCostUsd: 0 };
    }) as typeof runClaudeAgentTurn,
  }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await pool.end();
});

test("chat streams and saves a reply; a failed call leaves no stray question", async () => {
  const [pursuit] = await db.select().from(pursuitsTable).orderBy(asc(pursuitsTable.id)).limit(1);
  const send = async () =>
    (
      await fetch(`${base}/pursuits/${pursuit!.id}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content: "Status?" }),
      })
    ).text();
  const count = async () =>
    (await db.select().from(agentMessagesTable).where(eq(agentMessagesTable.pursuitId, pursuit!.id))).length;
  const start = await count();
  const good = await send();
  assert.match(good, /"type":"delta"/);
  assert.match(good, /"type":"done"/);
  assert.equal(await count(), start + 2);
  fail = true;
  assert.match(await send(), /"type":"error"/);
  assert.equal(await count(), start + 2);
});
