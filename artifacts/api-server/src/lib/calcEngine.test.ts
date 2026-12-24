import test from "node:test";
import assert from "node:assert/strict";
import {
  solveCommercialPrice,
  computeFullEstimate,
  generateParametricLineItems,
} from "./calcEngine";
import { runIndependentAudit } from "./auditorEngine";

test("Section 16 circular bond, insurance, and margin formula matches spec example", () => {
  // Spec Section 16: $10,000,000 cost, 10% margin, 1.0% bond, 1.2% GL, 0% tax
  // Price = 10,000,000 / (1 - 0.100 - 0.010 - 0.012) = 11,389,521.64
  const res = solveCommercialPrice(10_000_000, 10, 1.0, false, 1.2, 0, 50_000, 50);
  assert.equal(Math.round(res.sellingPrice), 11_389_522);
  assert.equal(Math.round(res.bondAmount), 113_895);
  assert.equal(Math.round(res.insuranceAmount), 136_674);
  assert.equal(Math.round(res.profitAmount), 1_138_952);
  assert.equal(res.equivalentMarkupPct, 11.11);
});

test("Tiered bond iterative solver converges within $1 and matches A10 separate path", () => {
  const rawItems = generateParametricLineItems({
    projectType: "adaptive_reuse",
    locationState: "OR",
    gsf: 58_000,
    unitCount: 62,
    floorCount: 4,
    laborMode: "both",
    escalationMonths: 6,
  }).map((item, idx) => ({ ...item, id: idx + 1, pursuitId: 1 }));

  const commercial = {
    overheadPct: 4.5,
    marginPct: 10,
    bondRatePct: 1.0,
    bondTiered: true,
    insuranceRatePct: 1.2,
    taxRatePct: 0.57,
    designContingencyPct: 7.5,
    constructionContingencyPct: 5.0,
    escalationContingencyPct: 3.5,
    ownerContingencyPct: 0,
    gmpMode: false,
  };

  const primary = computeFullEstimate(1, 1, "class_4", 58_000, 62, rawItems, commercial);
  assert.ok(primary.selectedScenario.iterations > 1);
  assert.ok(primary.selectedScenario.sellingPrice > primary.totalCostBasis);

  const audit = runIndependentAudit({
    pursuitId: 1,
    estimateClass: "class_4",
    projectType: "adaptive_reuse",
    gsf: 58_000,
    bidDate: "2027-02-15",
    fundingSources: [],
    rawItems,
    primaryEstimate: primary,
  });

  assert.equal(audit.recalculationVariance, 0);
  assert.equal(audit.releaseBlocked, false);
});

import { buildMasterFormatRollup } from '@workspace/masterformat';

test('MEP reporting preserves parent cents and does not recode quoted or custom work', () => {
  const parents = generateParametricLineItems({projectType:'mixed_use', locationState:'OR', gsf:195000, unitCount:209, floorCount:6, laborMode:'both', escalationMonths:6})
    .filter(i => ['22 00 00','23 00 00','26 00 00'].includes(i.csiCode))
    .map((item,id)=>({...item,id,extendedCost:1000.01+id}));
  assert.equal(parents.length,3);
  for (const cls of ['class_4','class_5']) {
    const report=buildMasterFormatRollup(parents,'2018',cls);
    assert.equal(report.counts.exact,12);
    const lines=report.divisions.flatMap(d=>d.sections.flatMap(s=>s.lines));
    assert.equal(lines.filter(l=>l.csiCode==='28 46 00').length,1);
    for(const parent of parents){
      const group=lines.filter(l=>l.allocation?.parentId===parent.id);
      assert.equal(group.reduce((s,l)=>s+Math.round(l.extendedCost*100),0),Math.round(parent.extendedCost*100));
      assert.equal(group.reduce((s,l)=>s+l.allocation!.sharePct,0),100);
      assert.ok(group.every(l=>l.confidenceGrade==='C'));
    }
  }
  assert.equal(buildMasterFormatRollup(parents,'2018','class_3').counts.division_placeholder,3);
  assert.equal(buildMasterFormatRollup(parents).counts.division_placeholder,3);
  const custom = [{...parents[0]!,confidenceGrade:'A'}, {...parents[1]!,description:'Custom ventilation'}, {...parents[2]!,sourceRef:'Budget quote'}];
  assert.equal(buildMasterFormatRollup(custom,'2018','class_5').counts.division_placeholder,3);
});
