/**
 * Routes every same-document request to `/api/...` into the in-page API so
 * the generated React client and the chat panel's SSE reader work unchanged.
 */
import type { ApiRequest, ApiResponse } from "./local-api/types";

export function installApiShim(handle: (req: ApiRequest) => Promise<ApiResponse>, ready: Promise<void>) {
  const realFetch = window.fetch.bind(window);
  const docOrigin = new URL(document.baseURI).origin;

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(rawUrl, document.baseURI);
    const m = url.pathname.match(/\/api(\/.*)?$/);
    if (url.origin !== docOrigin || !m) return realFetch(input, init);

    await ready;
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    let body: unknown;
    const raw = init?.body ?? (input instanceof Request && method !== "GET" ? await input.text() : undefined);
    if (typeof raw === "string" && raw.trim()) {
      try { body = JSON.parse(raw); } catch { body = raw; }
    }
    const res = await handle({ method, path: m[1] ?? "/", query: url.searchParams, body, signal: init?.signal ?? undefined });
    return toResponse(res);
  };
}

function toResponse(res: ApiResponse): Response {
  const headers = new Headers(res.headers ?? {});
  if (res.status === 204 || res.status === 205 || res.status === 304) return new Response(null, { status: res.status, headers });
  if (res.stream) return new Response(res.stream, { status: res.status, headers });
  if (res.bytes) {
    const copy = new Uint8Array(res.bytes);
    return new Response(new Blob([copy]), { status: res.status, headers });
  }
  if (res.text !== undefined) {
    if (!headers.has("content-type")) headers.set("content-type", "text/plain; charset=utf-8");
    return new Response(res.text, { status: res.status, headers });
  }
  headers.set("content-type", "application/json");
  return new Response(JSON.stringify(res.json ?? null), { status: res.status, headers });
}
