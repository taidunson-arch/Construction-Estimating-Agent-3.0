# Basis of Estimate — Sitka Apartments 2026 Rebuild Cost Study

**Pursuit:** SITKA-2026-RB | **Client:** BRIDGE Housing | **Prepared by:** Cascadia Precon Estimating Agent (A0 Lead Estimator harness, headless run) | **Estimator of Record:** Tai Dunson | **Pricing date:** December 21, 2026
**Status:** DRAFT ONLY. The agent prepares drafts; it cannot release, sign, or submit. Gate 3 is blocked pending Estimator of Record review.

## 1. Question answered

What would it cost today to construct the Sitka Apartments (1115 NW Northrup St, Portland, OR, Pearl District), a 209-unit affordable mixed-use building completed in 2005, if it were built new at December 2026 prices?

## 2. Answer (AACE 56R-08 Class 5, indicative)

| Metric | Value |
| --- | --- |
| Construction cost, GC selling price (hard cost) | **$69.5 million** |
| Per gross square foot | $356 / GSF |
| Per unit | $332,000 / unit |
| Indicative range (Class 5: -25% / +40%) | $52.1 million to $97.2 million |
| Labor basis | Oregon BOLI prevailing wage (A14 triggered on public gap funding) |
| Open-shop alternative | $60.7 million ($311 / GSF) |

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
| Structure (assumed) | 5 levels wood frame over 1-level concrete podium, MRL elevators | C | Typical 2005 Pearl District affordable mid-rise; A3 "mixed_use" template |
| Parking | **Excluded** | — | Parking count and configuration not confirmed. RFI logged. |

DOCUMENTS / NARRATIVE SAY: 209 units, 6 stories, full block, 7,600 SF commercial, built 2005.
CONDITIONS / MEMORY SHOW: No record drawings, GSF, unit mix, or parking count available to this session; bridgehousing.com was not reachable from the session network.
USE: Class 5 parametric estimate on inferred 195,000 GSF, with GSF carried as a Grade C quantity and bracketed by sensitivity runs. RFIs in Section 9.

## 4. Method (deterministic engines, zero math in the model)

1. **A3 Parametric Quantity and Cost Generator** (Section 10): 13 benchmark line items by CSI division from GSF, unit count, floor count, project type "mixed_use", state "OR", labor mode "prevailing_wage" (1.16x labor multiplier), 6 months escalation to buyout at a 5.5% annual blended PPI with per-trade volatility multipliers (steel 1.6x, electrical 1.45x, plumbing 1.35x, HVAC 1.3x).
2. **Scope diarization allowances** (Section 11 New Multifamily and All-Projects checklists): 5 Grade C allowances added for scope the A3 template does not carry: Division 10 specialties, Division 11 appliances, Division 27 low-voltage, Division 32 full-block streetscape and courtyard, Division 33 utility services and stormwater.
3. **A9 Commercial Solver** (Section 16): circular price with iterative tiered surety bond (converged in 4 iterations to under $1), 1.2% GL insurance, 0.57% Oregon CAT, 6% margin. Price = (Cost + Bond) / (1 - m - i - t).
4. **A14 Regulatory Rules Engine**: Oregon, funding "state_public", public work = yes.
5. **A10 Independent Auditor**: separate-path integer-cent recalculation and Section 19 QA checks.
6. **Section 18 Workbook Builder**: 7-sheet Excel workbook (Summary, Inputs, Scenarios, Estimate Detail, Labor, Regulatory, QA Log).

## 5. Estimate summary

| Line | Amount | $/GSF |
| --- | --- | --- |
| 01 General Requirements | $3,112,636 | $16 |
| 02 Existing Conditions (site clearing, erosion control, disconnects) | $1,390,859 | $7 |
| 03 Concrete (foundations, SOG, podium transfer slab) | $2,641,277 | $14 |
| 05 Metals (steel, stairs, guardrails, embeds) | $3,660,368 | $19 |
| 06 Wood and Plastics (framing, sheathing, millwork) | $7,417,912 | $38 |
| 07 Thermal and Moisture | $2,009,709 | $10 |
| 08 Openings | $2,804,934 | $14 |
| 09 Finishes | $6,829,046 | $35 |
| 10 Specialties (allowance) | $267,781 | $1 |
| 11 Equipment, appliances (allowance) | $731,918 | $4 |
| 14 Conveying (4 MRL elevators) | $1,521,478 | $8 |
| 21 Fire Suppression | $1,689,640 | $9 |
| 22 Plumbing | $4,224,100 | $22 |
| 23 HVAC (heat pump / VRF, corridor MUA) | $6,208,896 | $32 |
| 26 Electrical (switchgear, distribution, lighting, fire alarm) | $5,645,409 | $29 |
| 27 Communications (allowance) | $857,756 | $4 |
| 32 Exterior Improvements (allowance) | $1,722,000 | $9 |
| 33 Utilities (allowance) | $1,184,500 | $6 |
| **Direct cost subtotal** | **$53,920,221** | **$277** |
| Overhead (2.0%) | $1,078,404 | |
| Design contingency (7.5%) | $4,044,017 | |
| Construction contingency (5.0%) | $2,696,011 | |
| Escalation contingency (3.5%) | $1,887,208 | |
| **Total cost basis** | **$63,625,860** | |
| Surety bond (tiered schedule) | $429,400 | |
| General liability insurance (1.2%) | $833,420 | |
| Oregon CAT (0.57%) | $395,874 | |
| Profit (6.0% margin = 6.4% markup) | $4,167,099 | |
| **Selling price** | **$69,451,654** | **$356** |

Confidence grades by value: A 0%, B 42%, C 58%. The Grade C share is below the 65% challenge threshold in the A0 skill but is high; it is driven by the inferred GSF, the Division 05/23/26 benchmarks, and the five allowances.

## 6. Scenarios and sensitivities

| Scenario | Selling price | $/GSF | Delta vs. base |
| --- | --- | --- | --- |
| Base: BOLI prevailing wage, 195,000 GSF, 2% OH, 6% margin | $69,451,654 | $356 | — |
| Open-shop labor | $60,720,228 | $311 | -$8,731,426 |
| Blended labor | $65,085,941 | $334 | -$4,365,713 |
| GSF low, 175,000 | $63,975,165 | $366 | -$5,476,489 |
| GSF high, 215,000 | $74,928,143 | $349 | +$5,476,489 |
| Market-rate GC commercials, 4.5% OH and 10% margin | $74,160,169 | $380 | +$4,708,515 |
| Class 4 design-contingency relief, 5% | $67,980,514 | $349 | -$1,471,140 |

Margin scenarios at the base cost basis: 8% $71.0M, 10% $72.6M, 12% $74.3M, 15% $77.0M.

## 7. Regulatory determination (A14, Oregon)

- **Oregon BOLI prevailing wage: TRIGGERED** (ORS 279C.800-870) on the assumption that city or state gap funding (Portland Housing Bureau, Prosper Portland TIF, OHCS) makes this a public work. Counsel to confirm whether the ORS 279C.810 affordable-housing exemption applies to the specific capital stack; if it does, the open-shop scenario governs.
- **Davis-Bacon: not triggered** as modeled. If 12 or more HOME-assisted units, 8 or more CDBG units, 9 or more project-based Section 8 units, or FHA 221(d)(4) insurance enter the stack, Davis-Bacon applies and the higher of BOLI or Davis-Bacon governs. The June 24, 2026 Davis-Bacon rule vacatur must be confirmed with counsel before any bid.
- **Oregon public works bond**, $30,000 (ORS 279C.836): required.
- **First-tier subcontractor disclosure** (ORS 279C.370): required within 2 working hours of bid closing.
- **Oregon CAT** (ORS 317A): 0.57% over $1M, carried in the circular solver.
- **BABA**: not triggered absent federal financial assistance.

## 8. Owner-side bridge (A15, indicative, Grade C)

The question asked for construction cost, which the $69.5M answers. For a total development cost view excluding land, Portland LIHTC deals typically add roughly 30% to 40% on top of hard cost for architecture and engineering, permits and system development charges (Portland waives SDCs for regulated affordable units), construction-period interest and financing fees, legal and title, developer fee within OHCS limits, furniture and equipment, marketing and lease-up, and capitalized reserves. That places an indicative all-in development cost excluding land at roughly **$90 million to $97 million**, or about $430,000 to $465,000 per unit. This bridge is not from the deterministic engine and should be rebuilt from an actual sources-and-uses budget.

## 9. Cross-checks

- **Market benchmark:** The engine's $356/GSF sits at the upper end of published Portland mid-rise podium hard-cost ranges (about $295 to $345/GSF before prevailing wage) and inside the broader $280 to $420/GSF mid-rise band in 2026 developer guides; the prevailing-wage premium explains the position. The A10 PNW benchmark check passed.
- **Index check against 2005:** Public sources reachable from this session did not report the Sitka's original construction contract value. As an estimator's cross-check only, Portland wood-over-podium affordable projects in 2005 commonly priced in the range of roughly $115 to $140/GSF hard cost; applying 2.1x to 2.4x cumulative construction cost inflation from 2005 to 2026 gives roughly $240 to $335/GSF today, which brackets the open-shop and blended scenarios and sits just below the prevailing-wage base. Treat as Grade C until the 2005 contract value is pulled from BRIDGE or Prosper Portland records.

## 10. Qualifications and exclusions

Included: new construction of the building and its block, as described in Section 3, with contractor-held contingencies and escalation to a buyout 6 months out.
Excluded: land, demolition of the existing building (this is a replacement-cost study, not a redevelopment), structured or below-grade parking, commercial tenant improvements beyond cold shell, off-site mitigation, hazardous materials, art requirements, owner contingency, all soft costs, financing, FF&E, utility company fees and SDCs, sales or use tax other than Oregon CAT, LEED or Earth Advantage certification fees, solar or battery systems, and any phasing or occupied-site premiums.

## 11. Open RFIs

1. Confirm gross building area and unit mix from Ankrom Moisan record drawings (drives every GSF-based line).
2. Confirm structural system (podium levels, wood vs. steel above) and whether any below-grade parking exists.
3. Confirm capital stack to settle BOLI vs. Davis-Bacon vs. exempt labor basis.
4. Confirm whether the 7,600 SF commercial is to be delivered as shell or finished.
5. Provide the 2005 construction contract value for an index-based back-test (improve skill).

## 12. Audit

A10 independent recalculation matched the primary engine exactly ($69,451,653.89 both paths, $0.00 variance). All 8 QA checks passed. Release is not blocked by audit, but remains a draft pending Estimator of Record review of the Grade C quantity basis.

## 13. Files

- `SITKA-2026-RB-Estimate-Workbook.xlsx` — 7-sheet workbook from the Section 18 builder.
- `SITKA-2026-RB-engine-output.json` — full engine output, regulatory determination, audit findings, and sensitivities.
- `pursuit.json` — the inputs used; rerun with `pnpm --filter @workspace/scripts run estimate estimates/sitka-apartments-2026/pursuit.json`.
