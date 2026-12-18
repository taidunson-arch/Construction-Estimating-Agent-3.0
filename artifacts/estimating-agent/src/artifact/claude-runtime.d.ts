/**
 * Subset of the Claude artifact runtime (contract 0.2.x) used by this build.
 * The platform's own type definitions are authoritative; these mirror them.
 */
declare namespace Claude {
  function sample(input: sample.SampleInput, options?: sample.SampleOptions): Promise<sample.SampleResult>;
  namespace sample {
    function json<T = unknown>(input: SampleInput, options?: SampleOptions): Promise<T>;
    type SampleInput = string | SampleMessage[];
    interface SampleMessage { role: "user" | "assistant"; content: string }
    interface SampleTextUpdate { text: string; delta: string }
    interface SampleToolInputSchema { type: "object"; properties?: Record<string, unknown>; required?: string[]; [k: string]: unknown }
    interface SampleTool {
      name: string;
      description: string;
      inputSchema?: SampleToolInputSchema;
      execute(input: { [name: string]: unknown }, context: { signal: AbortSignal }): unknown;
    }
    interface SampleOptions {
      onText?: (update: SampleTextUpdate) => void;
      signal?: AbortSignal;
      modelTier?: "default" | "complex" | "quick" | "inherit";
      model?: string;
      effort?: "low" | "medium" | "high";
      cache?: boolean | { gcTime?: number; refresh?: boolean };
      tools?: SampleTool[];
      images?: Blob | Blob[] | FileList;
    }
    interface SampleResult { text: string; truncated: boolean; modelTierApplied: string; modelApplied?: string }
    interface SampleError { code: string; message: string; text?: string }
  }
  namespace downloads {
    interface SaveRequest { filename: string; data: string | Blob | ArrayBuffer | ArrayBufferView; request?: string }
    interface SaveResult { status: "saved" | "delivered" }
    function save(request: SaveRequest): Promise<SaveResult>;
  }
}

interface ClaudeCapabilityMap {
  sample: typeof Claude.sample;
  downloads: typeof Claude.downloads;
  db: unknown;
}
