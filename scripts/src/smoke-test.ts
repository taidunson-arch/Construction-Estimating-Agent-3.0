/**
 * End-to-end API smoke test. Exercises every route in lib/api-spec/openapi.yaml
 * against a running server (default http://127.0.0.1:8080). Creates its own
 * throw-away pursuit and cleans up afterwards. Claude-backed routes are
 * exercised but tolerated when no ANTHROPIC_API_KEY is configured.
 *
 *   API_BASE=http://127.0.0.1:8080 pnpm --filter @workspace/scripts run smoke
 */
const BASE = (process.env.API_BASE ?? "http://127.0.0.1:8080").replace(/\/$/, "");
let passed = 0;
let failed = 0;
const failures: string[] = [];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(method: string, path: string, body?: unknown, raw = false): Promise<{ status: number; data: any; ct: string }> {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get("content-type") ?? "";
  const data = raw ? await res.arrayBuffer() : ct.includes("json") ? await res.json() : await res.text();
  return { status: res.status, data, ct };
}

function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++;
    console.log(`  ok   ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  FAIL ${name}${detail !== undefined ? ` -> ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 300)}` : ""}`);
  }
}

async function main() {
  console.log(`Smoke-testing ${BASE}`);

  // --- health & dashboard ---
  let r = await call("GET", "/healthz");
  check("GET /healthz", r.status === 200 && r.data.status === "ok", r.data);
  r = await call("GET", "/dashboard/summary");
  check("GET /dashboard/summary", r.status === 200 && typeof r.data.activePursuitsCount === "number" && typeof r.data.hashChainValid === "boolean", r.data);

  // --- pursuits ---
  r = await call("GET", "/pursuits");
  check("GET /pursuits (seeded)", r.status === 200 && Array.isArray(r.data) && r.data.length >= 3, r.data?.length);
  r = await call("GET", "/pursuits?status=active");
  check("GET /pursuits?status=active", r.status === 200 && Array.isArray(r.data));

  const code = `SMOKE-${Date.now().toString(36).toUpperCase()}`;
  r = await call("POST", "/pursuits", {
    name: "Smoke Test Lofts",
    clientName: "Smoke Test Client",
    projectType: "adaptive_reuse",
    locationState: "OR",
    jurisdiction: "Portland",
    gsf: 58000,
    unitCount: 62,
    floorCount: 4,
    estimateClass: "class_4",
    deliveryMethod: "gmp",
    fundingSources: ["home", "state_public"],
    laborMode: "both",
    estimatorOfRecord: "Smoke Tester",
    bidDate: "2027-02-15",
    scopeSummary: "Smoke test pursuit",
  });
  check("POST /pursuits", r.status === 201 || r.status === 200, r.data);
  const pid: number = r.data.id;
  check("  created pursuit has gates seeded", (await call("GET", `/pursuits/${pid}/gates`)).data.length === 4);

  r = await call("GET", `/pursuits/${pid}`);
  check("GET /pursuits/:id", r.status === 200 && r.data.name === "Smoke Test Lofts");
  r = await call("PATCH", `/pursuits/${pid}`, { goNoGoDecision: "go", goNoGoScore: 82, stage: 1 });
  check("PATCH /pursuits/:id", r.status === 200 && r.data.goNoGoDecision === "go", r.data);
  r = await call("GET", "/pursuits/999999");
  check("GET /pursuits/:id 404", r.status === 404);

  // --- estimate ---
  r = await call("GET", `/pursuits/${pid}/estimate`);
  check("GET /pursuits/:id/estimate (empty)", r.status === 200 && Array.isArray(r.data.items), r.data);
  r = await call("POST", `/pursuits/${pid}/estimate/generate-parametric`, { replaceExisting: true, escalationMonths: 6 });
  check("POST generate-parametric", r.status === 200 && r.data.items.length > 10 && r.data.selectedScenario.sellingPrice > 0, r.data?.selectedScenario);
  const parametricPrice = r.data.selectedScenario.sellingPrice;
  r = await call("POST", `/pursuits/${pid}/estimate/items`, {
    csiDivision: "02 - Existing Conditions",
    csiCode: "02 82 00",
    description: "Asbestos abatement allowance",
    quantity: 58000,
    unit: "GSF",
    unitCost: 2.25,
    escalationPct: 3,
    sourceRef: "Smoke test allowance",
    confidenceGrade: "B",
  });
  check("POST estimate/items", r.status === 201 || r.status === 200, r.data);
  const itemId: number = r.data.id ?? r.data.items?.at(-1)?.id;
  r = await call("PATCH", `/pursuits/${pid}/estimate/items/${itemId}`, { unitCost: 2.5, confidenceGrade: "A", quoteValidUntil: "2027-01-01" });
  check("PATCH estimate/items/:itemId", r.status === 200, r.data);
  r = await call("GET", `/pursuits/${pid}/estimate`);
  check("estimate recomputed after item changes", r.status === 200 && r.data.selectedScenario.sellingPrice > parametricPrice, r.data?.selectedScenario);
  check("estimate has division rollups + scenarios", r.data.divisionRollups.length > 0 && r.data.scenarios.length >= 3);
  r = await call("PATCH", `/pursuits/${pid}/estimate/commercial`, { marginPct: 12, bondTiered: true, gmpMode: true });
  check("PATCH estimate/commercial", r.status === 200 && r.data.commercial.marginPct === 12 && r.data.selectedScenario.iterations > 1, r.data?.commercial);
  r = await call("DELETE", `/pursuits/${pid}/estimate/items/${itemId}`);
  check("DELETE estimate/items/:itemId", r.status === 200 || r.status === 204);

  // --- audit ---
  r = await call("GET", `/pursuits/${pid}/audit/latest`);
  check("GET audit/latest (none yet -> 404 or null)", r.status === 404 || r.status === 200);
  r = await call("POST", `/pursuits/${pid}/audit/run`);
  check("POST audit/run", r.status === 200 && r.data.recalculationVariance === 0 && Array.isArray(r.data.findings), r.data);
  const findings = r.data.findings as Array<{ id: string; status: string }>;
  r = await call("GET", `/pursuits/${pid}/audit/latest`);
  check("GET audit/latest", r.status === 200 && r.data.findings.length === findings.length);
  const failing = findings.find((f) => f.status === "fail");
  if (failing) {
    r = await call("POST", `/pursuits/${pid}/audit/override`, { findingId: failing.id, approverName: "Smoke Principal", reason: "Smoke-test override of a known finding." });
    check("POST audit/override", r.status === 200 && r.data.findings.some((f: { id: string; status: string }) => f.id === failing.id && f.status === "overridden"), r.data);
  } else {
    r = await call("POST", `/pursuits/${pid}/audit/override`, { findingId: "does-not-exist", approverName: "Smoke Principal", reason: "Smoke-test override attempt." });
    // Existing behaviour: unknown finding ids are a no-op that still returns the report
    check("POST audit/override (unknown finding is a no-op, report returned)", r.status === 200 && Array.isArray(r.data.findings), r.data);
  }

  // --- gates ---
  r = await call("GET", `/pursuits/${pid}/gates`);
  check("GET gates", r.status === 200 && r.data.length === 4);
  r = await call("POST", `/pursuits/${pid}/gates/0/approve`, { approverName: "Smoke Principal", approverRole: "Principal", notes: "Go decision" });
  check("POST gates/0/approve", r.status === 200 && r.data.status === "approved", r.data);
  r = await call("POST", `/pursuits/${pid}/gates/1/approve`, { approverName: "Smoke Estimator", approverRole: "Estimator of Record" });
  check("POST gates/1/approve", r.status === 200 && r.data.status === "approved", r.data);

  // --- exports ---
  r = await call("GET", `/pursuits/${pid}/export/workbook`, undefined, true);
  const wb = r.data as ArrayBuffer;
  const magic = new Uint8Array(wb.slice(0, 2));
  check("GET export/workbook (xlsx zip magic PK)", r.status === 200 && magic[0] === 0x50 && magic[1] === 0x4b && wb.byteLength > 5000, { status: r.status, bytes: wb.byteLength, ct: r.ct });
  r = await call("GET", `/pursuits/${pid}/export/proposal`);
  check("GET export/proposal (markdown)", r.status === 200 && typeof r.data === "string" && /Basis of Estimate/i.test(r.data), { status: r.status, head: String(r.data).slice(0, 80) });

  // --- messages / chat (Claude) ---
  r = await call("GET", `/pursuits/${pid}/messages`);
  check("GET messages (empty)", r.status === 200 && Array.isArray(r.data));
  const chatRes = await fetch(`${BASE}/api/pursuits/${pid}/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content: "Run a Go/No-Go assessment and tell me the regulatory exposure.", skillHint: "go-no-go" }),
  });
  const sse = await chatRes.text();
  const events = sse.split("\n\n").filter(Boolean).map((p) => JSON.parse(p.replace(/^data: /, "")));
  const types = events.map((e) => e.type);
  check("POST chat streams SSE with skills event", chatRes.status === 200 && chatRes.headers.get("content-type")?.includes("text/event-stream") === true && types[0] === "skills", { status: chatRes.status, types });
  const chatOk = types.includes("done") && types.includes("delta");
  const chatErr = events.find((e) => e.type === "error");
  if (chatOk) {
    check("POST chat completed with deltas + done", true);
    r = await call("GET", `/pursuits/${pid}/messages`);
    // pursuit creation seeds a welcome assistant message; the Claude turn is the last assistant message
    const assistant = [...r.data].reverse().find((m: { role: string }) => m.role === "assistant");
    check("assistant message persisted with trace (tool calls, tokens, cost)", Boolean(assistant) && typeof assistant.latencyMs === "number" && Array.isArray(assistant.toolCalls) && assistant.toolCalls.length === 2 && assistant.toolCalls.every((t: { status: string }) => t.status === "ok") && assistant.estimatedCostUsd > 0, assistant);
    if (assistant) {
      r = await call("POST", `/pursuits/${pid}/messages/${assistant.id}/review`, { grade: "fail", reviewerName: "Smoke SME", failureMode: "missed_scope_item", rationale: "Smoke-test SME review rationale.", promoteToEval: true });
      check("POST messages/:id/review (SME grade + promote)", r.status === 200 && r.data.smeGrade === "fail", r.data);
    }
  } else {
    console.log(`  skip chat completion (Claude not reachable): ${chatErr?.error ?? types.join(",")}`);
    check("POST chat surfaces error event gracefully when Claude unavailable", Boolean(chatErr));
  }

  // --- governance ---
  r = await call("GET", "/skills");
  check("GET /skills (12 seeded)", r.status === 200 && r.data.length >= 12, r.data?.length);
  r = await call("GET", "/skills/diarize-scope");
  check("GET /skills/:slug", r.status === 200 && r.data.slug === "diarize-scope");
  const prevContent: string = r.data.content;
  const prevVersion: number = r.data.version;
  r = await call("PATCH", "/skills/diarize-scope", { content: prevContent + "\n\n- Smoke test rule.", updatedBy: "Smoke Tester", changeNote: "Smoke test change" });
  check("PATCH /skills/:slug bumps version", r.status === 200 && r.data.version === prevVersion + 1, r.data?.version);
  await call("PATCH", "/skills/diarize-scope", { content: prevContent, updatedBy: "Smoke Tester", changeNote: "Revert smoke test" });

  r = await call("GET", "/memory");
  check("GET /memory", r.status === 200 && r.data.length >= 6);
  r = await call("GET", "/memory?entityType=subcontractor&q=");
  check("GET /memory?entityType=", r.status === 200 && r.data.every((p: { entityType: string }) => p.entityType === "subcontractor"));
  r = await call("POST", "/memory", { entityType: "client", title: "Smoke Client LLC", aliases: ["SCL"], summary: "Smoke test memory page.", timeline: ["2026: created"], sourceRef: "smoke", verifiedDate: "2026-12-18" });
  check("POST /memory", r.status === 201 || r.status === 200, r.data);
  const memId = r.data.id;
  r = await call("PATCH", `/memory/${memId}`, { summary: "Updated smoke summary." });
  check("PATCH /memory/:id", r.status === 200 && r.data.summary === "Updated smoke summary.");
  r = await call("DELETE", `/memory/${memId}`);
  check("DELETE /memory/:id", r.status === 200 || r.status === 204);

  r = await call("GET", "/regulatory/rules");
  check("GET /regulatory/rules (19 rules)", r.status === 200 && r.data.length >= 19, r.data?.length);
  r = await call("POST", "/regulatory/evaluate", { state: "WA", fundingSources: ["home"], contractValue: 12_000_000, unitCount: 80, isPublicWork: true });
  check("POST /regulatory/evaluate (HOME -> Davis-Bacon)", r.status === 200 && r.data.davisBaconTriggered === true && r.data.applicableRules.length > 0, r.data);

  r = await call("GET", "/audit-log?limit=20");
  check("GET /audit-log (hash chain valid)", r.status === 200 && r.data.chainValid === true && r.data.entries.length > 0, { chainValid: r.data?.chainValid, n: r.data?.entries?.length });
  r = await call("GET", `/audit-log?pursuitId=${pid}`);
  check("GET /audit-log?pursuitId", r.status === 200 && r.data.entries.every((e: { pursuitId: number }) => e.pursuitId === pid));

  r = await call("GET", "/backtests");
  check("GET /backtests", r.status === 200 && r.data.totalProjects >= 10, r.data);
  r = await call("POST", "/backtests/run");
  check("POST /backtests/run", r.status === 200 && typeof r.data.hillclimbPassRatePct === "number");

  r = await call("GET", "/settings");
  check("GET /settings", r.status === 200 && typeof r.data.firmName === "string");
  const firmName = r.data.firmName;
  r = await call("PATCH", "/settings", { firmName: firmName + " (smoke)", pricingDisplayMode: "markup" });
  check("PATCH /settings", r.status === 200 && r.data.pricingDisplayMode === "markup");
  await call("PATCH", "/settings", { firmName, pricingDisplayMode: "margin" });

  // --- readiness / evals ---
  r = await call("GET", "/evals/hillclimb");
  check("GET /evals/hillclimb", r.status === 200 && typeof r.data.totalReviewed === "number", r.data);
  r = await call("POST", "/evals/hillclimb/analyze", { failureMode: "missed_scope_item" });
  check("POST /evals/hillclimb/analyze (Claude or deterministic fallback)", r.status === 200 && typeof r.data.proposedRule === "string" && typeof r.data.targetSkillSlug === "string", r.data);
  r = await call("GET", "/readiness");
  check("GET /readiness", r.status === 200 && typeof r.data.rolloutPhase === "string" && Array.isArray(r.data.shadowRuns) && typeof r.data.goLiveReady === "boolean", r.data);
  r = await call("PATCH", "/readiness/criteria", { rolloutPhase: "phased_pilot", techOwner: "Smoke Tech Owner" });
  check("PATCH /readiness/criteria", r.status === 200 && r.data.rolloutPhase === "phased_pilot", r.data);
  await call("PATCH", "/readiness/criteria", { rolloutPhase: "shadow_mode" });
  r = await call("POST", "/readiness/shadow-runs", { pursuitId: pid, pursuitCode: code, pursuitName: "Smoke Test Lofts", humanEstimate: 20_000_000, agentEstimate: 20_600_000, smeRubricGrade: "pass", smeNotes: "Smoke shadow run" });
  check("POST /readiness/shadow-runs", (r.status === 200 || r.status === 201) && r.data.pursuitCode === code && typeof r.data.variancePct === "number", r.data);
  r = await call("GET", "/readiness");
  check("shadow run appears in /readiness", r.data.shadowRuns.some((s: { pursuitCode: string }) => s.pursuitCode === code));

  // --- validation ---
  r = await call("POST", "/pursuits", { name: "x" });
  check("POST /pursuits rejects invalid body (400)", r.status === 400);
  r = await call("GET", "/does-not-exist");
  check("GET /api/unknown -> 404 JSON (not SPA)", r.status === 404 && r.ct.includes("json"));

  // --- cleanup ---
  r = await call("DELETE", `/pursuits/${pid}`);
  check("DELETE /pursuits/:id", r.status === 200 || r.status === 204);
  r = await call("GET", `/pursuits/${pid}`);
  check("deleted pursuit gone", r.status === 404);

  console.log(`\n${passed} passed, ${failed} failed${failed ? `: ${failures.join("; ")}` : ""}`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
