# Basis of Estimate — Sitka Apartments 2026 Rebuild Cost Study

**Pursuit:** SITKA-2026-RB | **Client:** BRIDGE Housing | **Prepared by:** Cascadia Precon Estimating Agent (A0 Lead Estimator harness, headless run) | **Estimator of Record:** Tai Dunson | **Pricing date:** December 22, 2026 | **Revision:** 2 (adds owner-confirmed 123-stall underground garage and 4 traction elevators)
**Status:** DRAFT ONLY. The agent prepares drafts; it cannot release, sign, or submit. Gate 3 is blocked pending Estimator of Record review.

> **Revision 4 (December 24, 2026):** no change to price. The estimate is now also issued organised by **MasterFormat 2018** (`SITKA-2026-RB-BOLI-MasterFormat-2018-Workbook.xlsx` and `-Basis-of-Estimate.md`), with a Coding Check against the 8,643-number CSI list. The check found one invalid number in earlier revisions: the appliance line carried `11 31 00`, which is not a MasterFormat number; it is recoded to `11 30 13 Residential Appliances` in all inputs and in the HUD-2328 mapping (same HUD line 23, no dollar change). 20 of 27 lines carry exact numbers; 7 are `NN 00 00` division-level allowances (Divisions 10, 22, 23, 26, 27, 32, 33), acceptable at Class 5 and to be broken to Level 2 sections before any Class 3 claim. MasterFormat 2026 is registered in the tool but its list is not yet imported, so no 2026-organised output exists.
>
> **Revision 3 (December 22, 2026):** labor re-rated line by line to the BOLI Prevailing Wage Rate Book effective September 3, 2026, as amended October 5, 2026, for Multnomah County. Result: **$79,341,022 selling price, $379,622 per unit, $407/GSF**, within 0.4% of the revision 2 flat-multiplier figure below. The BOLI basis now governs; see `SITKA-2026-RB-BOLI-Rate-Book-Memo.md` and the `SITKA-2026-RB-BOLI-*` outputs. Revision 2 figures are retained below as the engine-multiplier cross-check.

## 1. Question answered

What would it cost today to construct the Sitka Apartments (1115 NW Northrup St, Portland, OR, Pearl District), a 209-unit affordable mixed-use building completed in 2005, if it were built new at December 2026 prices?

## 2. Answer (AACE 56R-08 Class 5, indicative)

| Metric | Value |
| --- | --- |
| Construction cost, GC selling price (hard cost) | **$79.0 million** |
| Per gross square foot | $405 / GSF above grade; $333 / GSF on 237,000 GSF including the garage |
| Per unit | $378,000 / unit |
| Indicative range (Class 5: -25% / +40%) | $59.3 million to $110.6 million |
| Labor basis | Oregon BOLI prevailing wage (A14 triggered on public gap funding) |
| Open-shop alternative | $70.6 million ($362 / GSF) |
| Underground garage share | $7.8 million, about $63,000 per stall including reserves |

The hard cost is the general contractor's selling price: direct trade costs escalated to buyout, general requirements, GC overhead and profit, bond, general liability insurance, Oregon Corporate Activity Tax, and contractor-held design, construction, and escalation contingencies. It excludes land, soft costs, and owner contingency (see Section 8 for an owner-side bridge).

## 3. Program basis (what was priced)

| Input | Value | Grade | Source |
| --- | --- | --- | --- |
| Units | 209 (203 at or below 60% AMI, 6 market-rate live/work) | B | BRIDGE Housing Portland portfolio page (via search); Archinect project record |
| Stories | 6 | B | RentCafe, Trulia listings |
| Commercial space | ~7,600 SF ground floor | B | BRIDGE Housing |
| Site | Full Pearl District block (~200 ft x 200 ft, ~40,000 SF), two streetcar frontages, adjacent to two parks | B | BRIDGE Housing description; Pearl District block grid |
| Architect of record (2005) | Ankrom Moisan Architects | B | Architectural Wire, Next Portland |
| Gross building area | **195,000 GSF (inferred)** | **C** | No public GSF found. Derived: 209 units at ~600 SF average net x 78% efficiency, plus commercial, lobby, amenity, and circulation; cross-checked against a 6-story full-block massing with interior courtyard (~34,000 SF footprint). Sensitivity run at 175,000 and 215,000 GSF. |
| Structure (assumed) | 5 levels wood frame over 1-level concrete podium, two buildings | C | Typical 2005 Pearl District affordable mid-rise; A3 "mixed_use" template |
| Elevators | 4 traction elevators, 2 per building, 7 stops including garage | B | Owner-confirmed (revision 2); replaces the A3 template's 4 MRL units |
| Parking | 123 stalls, 1-level underground garage, ~42,000 SF (inferred at ~340 SF/stall) | B count / C area | Owner-confirmed count (revision 2); area and depth inferred, priced as 9 Grade C subsystem lines |

DOCUMENTS / NARRATIVE SAY: 209 units, 6 stories, full block, 7,600 SF commercial, built 2005.
CONDITIONS / MEMORY SHOW: No record drawings, GSF, or unit mix available to this session; bridgehousing.com was not reachable from the session network. Owner later confirmed 123 underground stalls and 2 traction elevators per building (revision 2).
USE: Class 5 parametric estimate on inferred 195,000 GSF above grade plus an explicit ~42,000 SF garage subsystem, with GSF carried as a Grade C quantity and bracketed by sensitivity runs. RFIs in Section 11.

## 4. Method (deterministic engines, zero math in the model)

1. **A3 Parametric Quantity and Cost Generator** (Section 10): 13 benchmark line items by CSI division from GSF, unit count, floor count, project type "mixed_use", state "OR", labor mode "prevailing_wage" (1.16x labor multiplier), 6 months escalation to buyout at a 5.5% annual blended PPI with per-trade volatility multipliers (steel 1.6x, electrical 1.45x, plumbing 1.35x, HVAC 1.3x).
2. **Scope diarization allowances** (Section 11 New Multifamily and All-Projects checklists): 5 Grade C allowances added for scope the A3 template does not carry: Division 10 specialties, Division 11 appliances, Division 27 low-voltage, Division 32 full-block streetscape and courtyard, Division 33 utility services and stormwater.
2a. **Revision 2 owner-confirmed scope:** the template's MRL elevator line was removed and replaced with 4 traction elevators at 7 stops; a 123-stall underground garage was added as 9 subsystem lines (excavation, shoring and dewatering; below-grade concrete; blindside and underslab waterproofing; sprinklers; drainage and oil/water separator; CO-controlled ventilation; lighting, power and EV-ready; sealed finishes; striping and signage).
3. **A9 Commercial Solver** (Section 16): circular price with iterative tiered surety bond (converged in 4 iterations to under $1), 1.2% GL insurance, 0.57% Oregon CAT, 6% margin. Price = (Cost + Bond) / (1 - m - i - t).
4. **A14 Regulatory Rules Engine**: Oregon, funding "state_public", public work = yes.
5. **A10 Independent Auditor**: separate-path integer-cent recalculation and Section 19 QA checks.
6. **Section 18 Workbook Builder**: 7-sheet Excel workbook (Summary, Inputs, Scenarios, Estimate Detail, Labor, Regulatory, QA Log).

## 5. Estimate summary

| Line | Amount | $/GSF (195,000) |
| --- | --- | --- |
| 01 General Requirements | $3,112,636 | $16 |
| 02 Existing Conditions (site clearing, erosion control, disconnects) | $1,390,859 | $7 |
| 03 Concrete (foundations, SOG, podium slab, garage structure) | $5,150,357 | $26 |
| 05 Metals (steel, stairs, guardrails, embeds) | $3,660,368 | $19 |
| 06 Wood and Plastics (framing, sheathing, millwork) | $7,417,912 | $38 |
| 07 Thermal and Moisture (incl. garage waterproofing) | $2,775,453 | $14 |
| 08 Openings | $2,804,934 | $14 |
| 09 Finishes (incl. garage sealing) | $7,000,910 | $36 |
| 10 Specialties (allowance, incl. garage striping and signage) | $349,730 | $2 |
| 11 Equipment, appliances (allowance) | $731,918 | $4 |
| 14 Conveying (4 traction elevators, 7 stops) | $2,254,992 | $12 |
| 21 Fire Suppression (incl. garage) | $1,884,310 | $10 |
| 22 Plumbing (incl. garage drainage) | $4,364,095 | $22 |
| 23 HVAC (heat pump / VRF, corridor MUA, garage ventilation) | $6,491,724 | $33 |
| 26 Electrical (incl. garage lighting, power, EV-ready) | $6,125,889 | $31 |
| 27 Communications (allowance) | $857,756 | $4 |
| 31 Earthwork (garage excavation, shoring, dewatering) | $2,066,400 | $11 |
| 32 Exterior Improvements (allowance) | $1,722,000 | $9 |
| 33 Utilities (allowance) | $1,184,500 | $6 |
| **Direct cost subtotal** | **$61,346,744** | **$315** |
| Overhead (2.0%) | $1,226,935 | |
| Design contingency (7.5%) | $4,601,006 | |
| Construction contingency (5.0%) | $3,067,337 | |
| Escalation contingency (3.5%) | $2,147,136 | |
| **Total cost basis** | **$72,389,158** | |
| Surety bond (tiered schedule) | $486,783 | |
| General liability insurance (1.2%) | $948,185 | |
| Oregon CAT (0.57%) | $450,388 | |
| Profit (6.0% margin = 6.4% markup) | $4,740,926 | |
| **Selling price** | **$79,015,441** | **$405** |

Confidence grades by value: A 0%, B 37%, C 63%. The Grade C share is below the 65% challenge threshold in the A0 skill but is close to it; it is driven by the inferred GSF, the garage subsystem, the Division 05/23/26 benchmarks, and the allowances.

## 6. Scenarios and sensitivities

| Scenario | Selling price | $/GSF | Delta vs. base |
| --- | --- | --- | --- |
| Base: BOLI prevailing wage, 195,000 GSF above grade plus garage, 2% OH, 6% margin | $79,015,441 | $405 | — |
| Open-shop labor | $70,554,268 | $362 | -$8,461,172 |
| Blended labor | $74,784,854 | $384 | -$4,230,586 |
| GSF low, 175,000 above grade | $73,538,952 | $420 | -$5,476,489 |
| GSF high, 215,000 above grade | $84,491,929 | $393 | +$5,476,489 |
| Market-rate GC commercials, 4.5% OH and 10% margin | $84,372,380 | $433 | +$5,356,940 |
| Class 4 design-contingency relief, 5% | $77,341,678 | $397 | -$1,673,763 |

Margin scenarios at the base cost basis: 8% $80.8M, 10% $82.6M, 12% $84.6M, 15% $87.6M.

## 7. Regulatory determination (A14, Oregon)

- **Oregon BOLI prevailing wage: TRIGGERED** (ORS 279C.800-870) on the assumption that city or state gap funding (Portland Housing Bureau, Prosper Portland TIF, OHCS) makes this a public work. Counsel to confirm whether the ORS 279C.810 affordable-housing exemption applies to the specific capital stack; if it does, the open-shop scenario governs.
- **Davis-Bacon: not triggered** as modeled. If 12 or more HOME-assisted units, 8 or more CDBG units, 9 or more project-based Section 8 units, or FHA 221(d)(4) insurance enter the stack, Davis-Bacon applies and the higher of BOLI or Davis-Bacon governs. The June 24, 2026 Davis-Bacon rule vacatur must be confirmed with counsel before any bid.
- **Oregon public works bond**, $30,000 (ORS 279C.836): required.
- **First-tier subcontractor disclosure** (ORS 279C.370): required within 2 working hours of bid closing.
- **Oregon CAT** (ORS 317A): 0.57% over $1M, carried in the circular solver.
- **BABA**: not triggered absent federal financial assistance.

## 8. Owner-side bridge (A15, indicative, Grade C)

The question asked for construction cost, which the $69.5M answers. For a total development cost view excluding land, Portland LIHTC deals typically add roughly 30% to 40% on top of hard cost for architecture and engineering, permits and system development charges (Portland waives SDCs for regulated affordable units), construction-period interest and financing fees, legal and title, developer fee within OHCS limits, furniture and equipment, marketing and lease-up, and capitalized reserves. That places an indicative all-in development cost excluding land at roughly **$103 million to $111 million**, or about $490,000 to $530,000 per unit. This bridge is not from the deterministic engine and should be rebuilt from an actual sources-and-uses budget.

## 9. Cross-checks

- **Market benchmark:** Measured on total built area including the garage (about 237,000 GSF), the engine's $333/GSF sits within published Portland mid-rise podium hard-cost ranges (about $295 to $345/GSF before prevailing wage) and inside the broader $280 to $420/GSF mid-rise band in 2026 developer guides. On above-grade area alone it reads $405/GSF because the garage is carried in the numerator. The garage subsystem prices at about $63,000 per stall including reserves, inside the typical $55,000 to $80,000 range for one-level below-grade parking at prevailing wage in the Portland core. The A10 PNW benchmark check passed.
- **Index check against 2005:** Public sources reachable from this session did not report the Sitka's original construction contract value. As an estimator's cross-check only, Portland wood-over-podium affordable projects in 2005 commonly priced in the range of roughly $115 to $140/GSF hard cost; applying 2.1x to 2.4x cumulative construction cost inflation from 2005 to 2026 gives roughly $240 to $335/GSF today, which brackets the above-grade building cost; the garage and traction elevators sit on top of that comparison. Treat as Grade C until the 2005 contract value is pulled from BRIDGE or Prosper Portland records.

## 10. Qualifications and exclusions

Included: new construction of the two buildings, the 123-stall underground garage, four traction elevators, and the block's site work, as described in Section 3, with contractor-held contingencies and escalation to a buyout 6 months out.
Excluded: land, demolition of the existing building (this is a replacement-cost study, not a redevelopment), a second garage level or any parking beyond 123 stalls, contaminated-soil disposal and unusual site conditions beyond the dewatering allowance, commercial tenant improvements beyond cold shell, off-site mitigation, hazardous materials, art requirements, owner contingency, all soft costs, financing, FF&E, utility company fees and SDCs, sales or use tax other than Oregon CAT, LEED or Earth Advantage certification fees, solar or battery systems, and any phasing or occupied-site premiums.

## 11. Open RFIs

1. Confirm gross building area and unit mix from Ankrom Moisan record drawings (drives every GSF-based line).
2. Confirm structural system (podium levels, wood vs. steel above), garage footprint and depth, and shoring type; provide geotechnical report for groundwater and fill conditions.
3. Confirm capital stack to settle BOLI vs. Davis-Bacon vs. exempt labor basis.
4. Confirm whether the 7,600 SF commercial is to be delivered as shell or finished.
5. Provide the 2005 construction contract value for an index-based back-test (improve skill).
6. Confirm traction elevator capacity, speed, and machine-room location to firm the Division 14 line.

## 12. Audit

A10 independent recalculation matched the primary engine exactly ($79,015,440.54 both paths, $0.00 variance). All 8 QA checks passed on 27 line items. Release is not blocked by audit, but remains a draft pending Estimator of Record review of the Grade C quantity basis.

## 13. Files

- `SITKA-2026-RB-Estimate-Workbook.xlsx` — 7-sheet workbook from the Section 18 builder.
- `SITKA-2026-RB-engine-output.json` — full engine output, regulatory determination, audit findings, and sensitivities.
- `pursuit.json` — the inputs used; rerun with `pnpm --filter @workspace/scripts run estimate estimates/sitka-apartments-2026/pursuit.json`.
