import type { StoredToolCall } from "../../../../api-server/src/lib/types";

export interface ApiRequest {
  method: string;
  /** Path after `/api`, e.g. `/pursuits/3/estimate`. */
  path: string;
  query: URLSearchParams;
  body: unknown;
  signal?: AbortSignal;
}

export interface ApiResponse {
  status: number;
  json?: unknown;
  text?: string;
  bytes?: Uint8Array;
  stream?: ReadableStream<Uint8Array>;
  headers?: Record<string, string>;
}

export interface AgentToolSpec {
  name: string;
  description: string;
  inputSchema: { type: "object"; properties?: Record<string, unknown>; required?: string[] };
  /** Runs the deterministic tool; returns the JSON result or throws with a message Claude sees. */
  execute: (input: Record<string, unknown>) => Promise<unknown>;
}

export interface AgentTurnResult {
  fullText: string;
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostUsd: number | null;
}

/**
 * The seam between the ported API and whatever answers as Claude: the
 * artifact's `sample` capability in the browser, nothing in the seed script.
 */
export interface ClaudeBridge {
  runAgentTurn(params: {
    systemPrompt: string;
    history: Array<{ role: "user" | "assistant"; content: string }>;
    tools: AgentToolSpec[];
    onDelta: (text: string) => void;
    signal?: AbortSignal;
  }): Promise<AgentTurnResult>;
  completeJson(prompt: string): Promise<unknown>;
}

export type { StoredToolCall };
