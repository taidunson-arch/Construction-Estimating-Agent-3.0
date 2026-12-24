import assert from "node:assert/strict";
import test from "node:test";
import {
  copyRate,
  latest,
  installationHours,
  projectRate,
  status,
  matches,
} from "./cost-rates";
import { priceSection } from "@workspace/masterformat/pricing";
import type { CostRate, SectionPricing } from "@workspace/api-client-react";
const rate: CostRate = {
  actor: "Estimator",
  key: "fixture",
  revision: 3,
  archived: false,
  recorded: "2026-01-01",
  item: {
    kind: "material",
    name: "Pipe",
    unit: "LF",
    market: "Portland, OR",
    section: "22 11 16",
    source: "Test quote",
    amount: 40,
    origin: "",
    vendor: "",
    notes: "",
    expires: "",
    effective: "2026-01-01",
  },
};
test("Scope, dates, productivity and compounding", () => {
  assert.equal(installationHours("40", "160"), 0.25);
  assert.equal(installationHours("30", "0"), null);
  assert.equal(status(rate, "2026-11-01"), "Review age");
  assert.equal(status(rate, "2025-11-01"), "Upcoming");
  assert.equal(
    status(
      { ...rate, item: { ...rate.item, expires: "2026-01-02" } },
      "2026-01-03",
    ),
    "Expired",
  );
  assert.equal(matches(rate, "22 11 16", "Portland, OR", "build", "LF"), true);
  for (const [code, market, method, unit] of [
    ["22 11 16", "Seattle, WA", "build", "LF"],
    ["22 11 16", "Portland, OR", "build", "EA"],
    ["22 40 00", "Portland, OR", "build", "LF"],
    ["22 11 16", "Portland, OR", "quote", "LF"],
  ])
    assert.equal(matches(rate, code, market, method, unit), false);
  assert.equal(
    projectRate(
      { ...rate, item: { ...rate.item, kind: "escalation", amount: 5 } },
      undefined,
      "2025-01-01",
      "2027-01-01",
    ),
    10.25,
  );
  assert.equal(
    latest([{ ...rate, revision: 4, archived: true }, rate]).length,
    1,
  );
});
test("Transfer a rate once and preserve the source after repricing", () => {
  const factor: CostRate = {
    ...rate,
    item: {
      ...rate.item,
      kind: "location",
      amount: 10,
      market: "Seattle, WA",
      origin: rate.item.market,
    },
  };
  const p: SectionPricing = {
    method: "build",
    unit: "LF",
    quantity: "100",
    labor: "60",
    hours: "0.25",
    equipmentHours: "0",
    equipmentRate: "0",
    material: "0",
    quote: "",
    vendor: "",
    expiry: "",
    escalation: "0",
  };
  const applied = copyRate(p, rate, projectRate(rate, factor, "", "")!, factor);
  assert.equal(priceSection(applied).amount, 5900);
  assert.equal(p.material, "0");
  assert.match(applied.rateSources![0], /revision #3/);
  assert.equal(copyRate(applied, rate, 42).rateSources?.length, 1);
});
