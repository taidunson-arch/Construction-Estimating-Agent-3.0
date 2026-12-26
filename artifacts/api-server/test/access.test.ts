import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { pool } from "@workspace/db";
import { createApp } from "../src/createApp";
import type { Authenticate } from "../src/middlewares/auth";
import type { User } from "../src/lib/identity";

const people: Record<string, User> = {
  principal: { email: "p@test.local", name: "Tai Dunson", role: "principal" },
  estimator: { email: "e@test.local", name: "Someone Else", role: "estimator" },
  viewer: { email: "v@test.local", name: "Read Only", role: "viewer" },
};
const authenticate: Authenticate = async (req) => {
  const who = req.get("x-test-user");
  return !who ? "anonymous" : (people[who] ?? "not_approved");
};
let server: Server;
let base = "";
before(async () => {
  server = createApp({ authenticate }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await pool.end();
});

async function call(who: string, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(who ? { "x-test-user": who } : {}) },
    body: typeof body === "string" ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: res.status, data: (text ? JSON.parse(text) : null) as any };
}
const newPursuit = async () =>
  (
    await call("principal", "POST", "/pursuits", {
      name: "Test building",
      clientName: "Test client",
      projectType: "multifamily",
      locationState: "OR",
      jurisdiction: "Portland",
      gsf: 40000,
      unitCount: 40,
      floorCount: 4,
      estimateClass: "class_4",
      deliveryMethod: "negotiated",
      estimatorOfRecord: "Estimator Person",
      principalApprover: "Tai Dunson",
    })
  ).data;
const line = {
  csiDivision: "07 - Thermal",
  csiCode: "07 84 00",
  description: "Firestopping",
  quantity: 10,
  unit: "EA",
  unitCost: 100,
  sourceRef: "Test quote",
  confidenceGrade: "B",
};
const approve = (who: string, id: number, gate: number, approverName = "typed name") =>
  call(who, "POST", `/pursuits/${id}/gates/${gate}/approve`, { approverName, approverRole: "Principal" });

test("only approved people get in, and viewers cannot write", async () => {
  assert.equal((await call("", "GET", "/pursuits")).status, 401);
  assert.equal((await call("stranger", "GET", "/pursuits")).status, 403);
  assert.equal((await call("viewer", "GET", "/pursuits")).status, 200);
  assert.equal((await call("viewer", "POST", "/pursuits", {})).status, 403);
  assert.equal((await call("estimator", "GET", "/users")).status, 403);
  assert.equal((await call("", "GET", "/healthz")).status, 200);
});

test("bad ids, bodies and commercial inputs are refused without breaking reads", async () => {
  assert.equal((await call("principal", "GET", "/pursuits/abc")).status, 400);
  assert.equal((await call("principal", "POST", "/pursuits", "{")).status, 400);
  const p = await newPursuit();
  for (const bad of [{ marginPct: 99 }, { overheadPct: -5 }])
    assert.equal((await call("principal", "PATCH", `/pursuits/${p.id}/estimate/commercial`, bad)).status, 400);
  assert.equal((await call("principal", "POST", `/pursuits/${p.id}/estimate/items`, { ...line, quantity: -1 })).status, 400);
  assert.equal((await call("principal", "GET", "/pursuits")).status, 200);
});

test("gates go in order, need a current audit, record the session user and reopen on edits", async () => {
  const p = await newPursuit();
  assert.equal((await approve("principal", p.id, 3)).status, 409);
  assert.equal((await approve("estimator", p.id, 0)).status, 403);
  const zero = await approve("principal", p.id, 0, "Somebody Invented");
  assert.equal(zero.status, 200);
  assert.equal(zero.data.approvedBy, "Tai Dunson (Principal)");
  assert.equal((await approve("principal", p.id, 1)).status, 200);
  assert.equal((await approve("principal", p.id, 2)).status, 409, "no lines yet");
  await call("principal", "POST", `/pursuits/${p.id}/estimate/generate-parametric`, {});
  assert.equal((await approve("principal", p.id, 2)).status, 200);
  assert.equal((await approve("principal", p.id, 3)).status, 409, "no audit yet");
  const audit = await call("principal", "POST", `/pursuits/${p.id}/audit/run`);
  for (const f of audit.data.findings.filter((x: { severity: string; status: string }) => x.severity === "critical" && x.status === "fail"))
    await call("principal", "POST", `/pursuits/${p.id}/audit/override`, { findingId: f.id, reason: "Accepted for this test", approverName: "x" });
  assert.equal((await approve("principal", p.id, 3)).status, 200);

  await call("principal", "POST", `/pursuits/${p.id}/estimate/items`, line);
  const gates = (await call("principal", "GET", `/pursuits/${p.id}/gates`)).data;
  assert.deepEqual(gates.map((g: { status: string }) => g.status), ["approved", "approved", "pending", "pending"]);
  assert.equal((await approve("principal", p.id, 3)).status, 409, "gate 2 is stale");
});

test("regeneration replaces only generated lines and never doubles an entered section", async () => {
  const p = await newPursuit();
  const path = `/pursuits/${p.id}/estimate`;
  const first = (await call("principal", "POST", `${path}/generate-parametric`, {})).data;
  const edited = first.items[0];
  await call("principal", "PATCH", `${path}/items/${edited.id}`, { unitCost: edited.unitCost + 1 });
  await call("principal", "POST", `${path}/items`, line);
  const again = (await call("principal", "POST", `${path}/generate-parametric`, {})).data;
  assert.equal(again.items.length, first.items.length + 1);
  assert.ok(again.items.some((i: { id: number; unitCost: number }) => i.id === edited.id && i.unitCost === edited.unitCost + 1));
  assert.ok(again.items.some((i: { description: string }) => i.description === "Firestopping"));
  assert.equal(again.items.filter((i: { csiCode: string }) => i.csiCode === edited.csiCode).length, 1);
});

test("owner contingency and GMP views never change the price", async () => {
  const p = await newPursuit();
  const path = `/pursuits/${p.id}/estimate`;
  const before = (await call("principal", "POST", `${path}/generate-parametric`, {})).data;
  const after = (await call("principal", "PATCH", `${path}/commercial`, { ownerContingencyPct: 10, gmpMode: true })).data;
  assert.equal(after.selectedScenario.sellingPrice, before.selectedScenario.sellingPrice);
  assert.ok(after.ownerContingencyAmount > 0);
  const g = after.gmpBreakdown;
  const sum = g.costOfWork + g.generalRequirements + g.contingency + g.fee + g.bondInsuranceTax;
  assert.ok(Math.abs(sum - g.guaranteedMaximumPrice) < 0.05);
});

test("pursuit codes are never reused after a delete", async () => {
  const a = await newPursuit();
  assert.equal((await call("principal", "DELETE", `/pursuits/${a.id}`)).status, 204);
  const b = await newPursuit();
  assert.notEqual(a.code, b.code);
});
