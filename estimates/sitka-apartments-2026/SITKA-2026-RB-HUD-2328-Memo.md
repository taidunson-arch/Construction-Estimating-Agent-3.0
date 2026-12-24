# HUD-2328 Schedule of Values Pass — Sitka Apartments 2026 Rebuild

**Pursuit:** SITKA-2026-RB-2328 | **Sponsor:** BRIDGE Housing | **Form:** HUD-2328 (5/95), Contractor's and/or Mortgagor's Cost Breakdown | **Pricing date:** December 22, 2026 | **Revision:** 2 (adds 123-stall underground garage and 4 traction elevators)
**Status:** DRAFT. Agent-prepared from a Class 5 parametric estimate. Not a firm cost basis; not for submission with a firm commitment application until trade costs are replaced by bids.

> **Revision 3 (December 22, 2026):** re-run on the BOLI September 3, 2026 rate book (as amended October 5, 2026). **Line 53 = $79,136,124, $378,642 per unit**; General Requirements 6.76% of line 42 (still flagged); reserve-stripped line 53 $68,222,591. Outputs: `SITKA-2026-RB-2328-BOLI-HUD-2328-Schedule-of-Values.xlsx`. Revision 2 figures below are the flat-multiplier cross-check.

## 1. Result

| HUD-2328 line | Amount |
| --- | --- |
| 32 Subtotal (Structures), lines 1-31 | $60,169,605 |
| 41 Total Land Improvements, lines 35-40 | $7,381,960 |
| 42 Total Structures and Land Improvements | $67,551,565 |
| 43 General Requirements | $4,556,395 |
| 44 Subtotal | $72,107,960 |
| 45 Builder's Overhead (2% of line 44) | $1,442,159 |
| 46 Builder's Profit (6% of line 44) | $4,326,478 |
| 49 Other Fees (Oregon CAT) | $449,225 |
| 50 Bond Premium (tiered) | $485,558 |
| **53 Total for All Improvements** | **$78,811,380** |
| Per unit (209) | $377,088 |
| Per GSF (195,000 above grade) | $404 |
| Per stall, garage share in trades | $63,121 |

The HUD format reconciles to the engine's $79.02M selling price within $205,000. The difference is method: HUD computes overhead and profit as percentages of line 44 cost, while the engine solves 2% overhead on direct cost and a 6% margin on price.

## 2. How the pass was built

1. The A3 parametric line items, five scope allowances, the owner-confirmed traction elevators, and the nine garage subsystem lines from the base estimate were re-run with FHA 221(d)(4) added to the funding sources so A14 applies HUD rules.
2. Each engine item was allocated to the 16-division HUD-2328 trade lines with documented shares (see the "Engine to 2328 Mapping" sheet). Examples: the Division 06 benchmark splits 75% rough carpentry, 10% finish carpentry, 15% cabinets; HVAC splits 55% heat and ventilation, 45% air conditioning; fire sprinklers are carried in line 28 with plumbing, as the form has no fire protection line; low-voltage goes to line 31 Electrical. Garage excavation, shoring, and dewatering go to line 35 Earth Work; garage concrete to line 1; garage waterproofing to line 6; garage ventilation to line 29; garage electrical to line 31; the four traction elevators to line 27.
3. HUD new-construction replacement cost has no hard-cost contingency line, so the contractor-held design (7.5%), construction (5%), and escalation (3.5%) reserves are distributed pro rata into the trade lines and disclosed in every description. With those reserves stripped, line 53 would be $67,942,639 ($325,084 per unit). At firm commitment, with bids in hand, the true number should land between the two.
4. Line 43 carries Division 01 general requirements plus contractor general liability insurance. Lines 45 and 46 use the MAP Guide 2% and 6% conventions on line 44, with no identity of interest and therefore no BSPRA and nothing on line 52.
5. Oregon CAT sits in Other Fees and the tiered bond in line 50. Both, and the GL insurance, are solved circularly against line 53 to under one dollar.

## 3. Side boxes

- **Nonresidential and special exterior land improvements (included in trades):** ground-floor commercial cold shell, about 7,600 SF, pro-rata share of line 32 of $2,345,072; underground parking garage, 123 stalls on one level, $7,763,891 including reserves, about $63,121 per stall. Building Identification reads Buildings A and B over a shared garage; both are the same structure type, so one master form applies.
- **Offsite costs (not in trades):** none carried. About $499,380 of public right-of-way frontage work sits in line 37 and a HUD cost analyst may reclassify it as offsite.
- **Demolition:** none. This is a replacement-cost study on a clear site.

## 4. Review flags

- **General Requirements at 6.75% of line 42** exceeds the 6% MAP Guide benchmark. Full-block urban logistics on two streetcar frontages and GL insurance inside line 43 drive it. Prepare a justification or reclassify GL per cost analyst direction.
- **Davis-Bacon triggered** by FHA insurance; higher of Davis-Bacon or Oregon BOLI applies because state and local public funds are also assumed. Counsel must confirm the June 24, 2026 Davis-Bacon vacatur status and the 90-day initial endorsement wage-modification exposure under 29 CFR 1.6.
- **Line 40 Unusual Site Conditions is zero.** Routine dewatering and shoring for the one-level garage are priced inside line 35. Pearl District sites are former rail yards with fill and shallow groundwater, so geotechnical and Phase I/II findings could still add over-excavation or contaminated soil handling here. RFI logged.
- **Masonry, lath and plaster, wood flooring, special equipment, and special construction are zero** because the parametric template carries no such scope. Confirm against the actual envelope design before firm pricing.
- **Estimate class.** All trade amounts remain AACE Class 5 with a -25% / +40% indicative range. Grade C items are 63% of value.
- **A10 audit** passed with zero variance across all checks.

## 5. Files

- `SITKA-2026-RB-2328-HUD-2328-Schedule-of-Values.xlsx` with sheets HUD-2328, Side Boxes, Checks and Reconciliation, Engine to 2328 Mapping, Regulatory.
- `SITKA-2026-RB-2328-HUD-2328-output.json` with every line, the firm-basis memo figures, checks, regulatory determination, and audit.
- `pursuit-hud2328.json` inputs. Rerun with `pnpm --filter @workspace/scripts run hud2328 estimates/sitka-apartments-2026/pursuit-hud2328.json`.

MAP Guide percentage conventions used here (6% general requirements benchmark, 2% overhead, 6% profit, 10% BSPRA with identity of interest) should be verified against the current HUD Handbook 4430.G Chapter 5 before any submission.
