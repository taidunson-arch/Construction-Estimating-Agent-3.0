import Anthropic from "@anthropic-ai/sdk";

/**
 * Anthropic client.
 *
 * The original Replit deployment routed through Replit's "AI Integrations" proxy
 * (AI_INTEGRATIONS_ANTHROPIC_BASE_URL / AI_INTEGRATIONS_ANTHROPIC_API_KEY). This
 * standalone build talks to the Anthropic API directly with your own key:
 *
 *   ANTHROPIC_API_KEY   required for any Claude feature (chat, hillclimb analysis)
 *   ANTHROPIC_BASE_URL  optional; override to point at a gateway / proxy
 *
 * The legacy Replit variable names are still honoured as fallbacks so an
 * existing .env keeps working. The client is created lazily so that the rest of
 * the application (pursuits, estimates, audits, exports, ...) runs without a key;
 * only Claude-backed calls fail, with a clear error, when no key is configured.
 */

function resolveApiKey(): string | undefined {
  return (
    process.env.ANTHROPIC_API_KEY ||
    process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY ||
    undefined
  );
}

function resolveBaseUrl(): string | undefined {
  return (
    process.env.ANTHROPIC_BASE_URL ||
    process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL ||
    undefined
  );
}

export function isAnthropicConfigured(): boolean {
  return Boolean(resolveApiKey());
}

let cached: Anthropic | null = null;

export function getAnthropicClient(): Anthropic {
  if (cached) return cached;
  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY must be set to use Claude features (chat, hillclimb analysis). " +
        "Add it to your environment or .env file.",
    );
  }
  cached = new Anthropic({ apiKey, baseURL: resolveBaseUrl() });
  return cached;
}

/**
 * Drop-in replacement for the previous eagerly-constructed `anthropic` export:
 * property access is forwarded to the lazily-created client.
 */
export const anthropic: Anthropic = new Proxy({} as Anthropic, {
  get(_target, prop, _receiver) {
    const client = getAnthropicClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
