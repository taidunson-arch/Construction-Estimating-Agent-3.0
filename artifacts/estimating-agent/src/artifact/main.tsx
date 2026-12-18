import { createRoot } from "react-dom/client";
import { memoryLocation } from "wouter/memory-location";
import { useEffect } from "react";
import type { BaseLocationHook } from "wouter";

import App from "../App";
import { ErrorBoundary } from "@/components/error-boundary";
import { setDownloadHandler } from "@/lib/download";
import { Store, type TableDump } from "./local-api/store";
import { LocalApi } from "./local-api/handlers";
import { ensureSeedData } from "./local-api/seed";
import { installApiShim } from "./fetchShim";
import { createSampleBridge } from "./sampleBridge";
import { createDbBackend, loadAll, type ClaudeDb } from "./claudeDb";
import type { ClaudeBridge } from "./local-api/types";

import "../index.css";

type Mode = "shared" | "demo";

declare global {
  interface Window {
    claude?: { use<K extends keyof ClaudeCapabilityMap>(name: K): Promise<ClaudeCapabilityMap[K] | null>; use(name: string): Promise<unknown> };
  }
}

// ---------------------------------------------------------------- routing
// Only a plain `#name` may travel in the artifact URL, so wouter runs on an
// in-memory location that is mirrored to a flat hash for bookmarkable views.
const STATIC: Record<string, string> = {
  "/": "overview",
  "/skills": "skills",
  "/memory": "memory",
  "/regulatory": "regulatory",
  "/audit": "audit",
  "/settings": "firm-settings",
  "/readiness": "readiness",
  "/guide": "guide",
};
const STATIC_BACK = Object.fromEntries(Object.entries(STATIC).map(([p, h]) => [h, p]));

function pathToHash(path: string): string {
  const clean = path.split("?")[0].replace(/\/+$/, "") || "/";
  if (STATIC[clean]) return STATIC[clean];
  let m = clean.match(/^\/pursuits\/(\d+)$/);
  if (m) return `pursuit-${m[1]}`;
  m = clean.match(/^\/guide\/([a-z0-9-]+)$/i);
  if (m) return `guide-${m[1].toLowerCase()}`;
  return "overview";
}

function hashToPath(hash: string): string {
  const h = hash.replace(/^#/, "");
  if (!h) return "/";
  if (STATIC_BACK[h]) return STATIC_BACK[h];
  let m = h.match(/^pursuit-(\d+)$/);
  if (m) return `/pursuits/${m[1]}`;
  m = h.match(/^guide-([a-z0-9-]+)$/);
  if (m) return `/guide/${m[1]}`;
  return "/";
}

const memory = memoryLocation({ path: hashToPath(window.location.hash), record: true });

const hashSyncedHook: BaseLocationHook = (...args) => {
  const [loc, navigate] = memory.hook(...(args as Parameters<typeof memory.hook>));
  useEffect(() => {
    const want = pathToHash(loc);
    const have = window.location.hash.replace(/^#/, "");
    if (want !== have) {
      try {
        window.location.hash = want;
      } catch {
        /* some hosts block hash writes */
      }
    }
  }, [loc]);
  return [loc, navigate];
};

window.addEventListener("hashchange", () => {
  const target = hashToPath(window.location.hash);
  if (target !== memory.history[memory.history.length - 1]) memory.navigate(target);
});

// ---------------------------------------------------------------- boot
const DB_WAIT_MS = 15_000;

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(fallback); });
  });
}

async function loadDemoDump(): Promise<Partial<TableDump>> {
  try {
    const res = await fetch(new URL("./seed.json", document.baseURI).toString());
    if (res.ok) return (await res.json()) as Partial<TableDump>;
  } catch { /* fall through */ }
  return {};
}

async function boot(): Promise<{ api: LocalApi; mode: Mode }> {
  const use = window.claude?.use;
  const dbP = use ? withTimeout(use.call(window.claude, "db") as Promise<ClaudeDb | null>, DB_WAIT_MS, null) : Promise.resolve(null);
  const sampleP = use ? withTimeout(use.call(window.claude, "sample") as Promise<typeof Claude.sample | null>, DB_WAIT_MS, null) : Promise.resolve(null);

  const db = await dbP;
  let store: Store;
  let mode: Mode;
  if (db) {
    const dump = await loadAll(db);
    store = Store.fromDump(dump, createDbBackend(db));
    mode = "shared";
  } else {
    // No shared storage in this view: run on the bundled demo dataset in memory.
    const dump = await loadDemoDump();
    store = Store.fromDump(dump, null);
    if (store.count("pursuits") === 0) await ensureSeedData(store);
    mode = "demo";
  }
  store.onWriteError = (err) => console.warn("Shared storage write failed", err);

  const sample = await sampleP;
  const bridge: ClaudeBridge | null = sample ? createSampleBridge(sample) : null;
  return { api: new LocalApi(store, bridge), mode };
}

let resolveReady!: () => void;
const ready = new Promise<void>((r) => (resolveReady = r));
let apiRef: LocalApi | null = null;

installApiShim((req) => apiRef!.handle(req), ready);

setDownloadHandler(async (url, fallbackName) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Export failed (${res.status})`);
  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") ?? "";
  const match = cd.match(/filename="?([^";]+)"?/);
  const filename = match?.[1] ?? fallbackName;
  const downloads = (await window.claude?.use("downloads")) as typeof Claude.downloads | null | undefined;
  if (!downloads) {
    // Outside a Claude viewer: fall back to a plain object-URL download.
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    return;
  }
  try {
    await downloads.save({ filename, data: blob });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code !== "declined" && code !== "cancelled") throw new Error(`Download unavailable (${code ?? "unknown"})`);
  }
});

function ModeBadge({ mode }: { mode: Mode }) {
  if (mode === "shared") return null;
  return (
    <div
      className="fixed bottom-3 left-3 z-50 border border-amber-500/50 bg-amber-50 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-amber-900 shadow-sm md:left-[17rem]"
      data-testid="badge-demo-mode"
    >
      Demo mode · changes are not saved
    </div>
  );
}

const root = createRoot(document.getElementById("root")!, {
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
});

boot()
  .then(({ api, mode }) => {
    apiRef = api;
    resolveReady();
    root.render(
      <ErrorBoundary>
        <App base="" hook={hashSyncedHook} searchHook={memory.searchHook} />
        <ModeBadge mode={mode} />
      </ErrorBoundary>,
    );
  })
  .catch((err) => {
    console.error("Artifact boot failed", err);
    const el = document.getElementById("root")!;
    el.textContent = "The estimating agent could not start: " + (err instanceof Error ? err.message : String(err));
  });
