# HUD-2328 Schedule of Values Pass — Sitka Apartments 2026 Rebuild

**Pursuit:** SITKA-2026-RB-2328 | **Sponsor:** BRIDGE Housing | **Form:** HUD-2328 (5/95), Contractor's and/or Mortgagor's Cost Breakdown | **Pricing date:** December 22, 2026
**Status:** DRAFT. Agent-prepared from a Class 5 parametric estimate. Not a firm cost basis; not for submission with a firm commitment application until trade costs are replaced by bids.

## 1. Result

| HUD-2328 line | Amount |
| --- | --- |
| 32 Subtotal (Structures), lines 1-31 | $53,951,862 |
| 41 Total Land Improvements, lines 35-40 | $4,984,936 |
| 42 Total Structures and Land Improvements | $58,936,798 |
| 43 General Requirements | $4,441,925 |
| 44 Subtotal | $63,378,722 |
| 45 Builder's Overhead (2% of line 44) | $1,267,574 |
| 46 Builder's Profit (6% of line 44) | $3,802,723 |
| 49 Other Fees (Oregon CAT) | $394,852 |
| 50 Bond Premium (tiered) | $428,323 |
| **53 Total for All Improvements** | **$69,272,195** |
| Per unit (209) | $331,446 |
| Per GSF (195,000) | $355 |

The HUD format reconciles to the engine's $69.45M selling price within $180,000. The difference is method: HUD computes overhead and profit as percentages of line 44 cost, while the engine solves 2% overhead on direct cost and a 6% margin on price.

## 2. How the pass was built

1. The A3 parametric line items and five scope allowances from the base estimate were re-run with FHA 221(d)(4) added to the funding sources so A14 applies HUD rules.
2. Each engine item was allocated to the 16-division HUD-2328 trade lines with documented shares (see the "Engine to 2328 Mapping" sheet). Examples: the Division 06 benchmark splits 75% rough carpentry, 10% finish carpentry, 15% cabinets; HVAC splits 55% heat and ventilation, 45% air conditioning; fire sprinklers are carried in line 28 with plumbing, as the form has no fire protection line; low-voltage goes to line 31 Electrical.
3. HUD new-construction replacement cost has no hard-cost contingency line, so the contractor-held design (7.5%), construction (5%), and escalation (3.5%) reserves are distributed pro rata into the trade lines and disclosed in every description. With those reserves stripped, line 53 would be $59,719,204 ($285,738 per unit). At firm commitment, with bids in hand, the true number should land between the two.
4. Line 43 carries Division 01 general requirements plus contractor general liability insurance. Lines 45 and 46 use the MAP Guide 2% and 6% conventions on line 44, with no identity of interest and therefore no BSPRA and nothing on line 52.
5. Oregon CAT sits in Other Fees and the tiered bond in line 50. Both, and the GL insurance, are solved circularly against line 53 to under one dollar.

## 3. Side boxes

- **Nonresidential and special exterior land improvements (included in trades):** ground-floor commercial cold shell, about 7,600 SF, pro-rata share of line 32 of $2,102,739. No on-site parking carried.
- **Offsite costs (not in trades):** none carried. About $499,380 of public right-of-way frontage work sits in line 37 and a HUD cost analyst may reclassify it as offsite.
- **Demolition:** none. This is a replacement-cost study on a clear site.

## 4. Review flags

- **General Requirements at 7.5% of line 42** exceeds the 6% MAP Guide benchmark. Full-block urban logistics on two streetcar frontages and GL insurance inside line 43 drive it. Prepare a justification or reclassify GL per cost analyst direction.
- **Davis-Bacon triggered** by FHA insurance; higher of Davis-Bacon or Oregon BOLI applies because state and local public funds are also assumed. Counsel must confirm the June 24, 2026 Davis-Bacon vacatur status and the 90-day initial endorsement wage-modification exposure under 29 CFR 1.6.
- **Line 40 Unusual Site Conditions is zero.** Pearl District sites are former rail yards with fill and shallow groundwater. Geotechnical and Phase I/II findings could add dewatering, over-excavation, or contaminated soil handling. RFI logged.
- **Masonry, lath and plaster, wood flooring, special equipment, and special construction are zero** because the parametric template carries no such scope. Confirm against the actual envelope design before firm pricing.
- **Estimate class.** All trade amounts remain AACE Class 5 with a -25% / +40% indicative range. Grade C items are 58% of value.
- **A10 audit** passed with zero variance across all checks.

## 5. Files

- `SITKA-2026-RB-2328-HUD-2328-Schedule-of-Values.xlsx` with sheets HUD-2328, Side Boxes, Checks and Reconciliation, Engine to 2328 Mapping, Regulatory.
- `SITKA-2026-RB-2328-HUD-2328-output.json` with every line, the firm-basis memo figures, checks, regulatory determination, and audit.
- `pursuit-hud2328.json` inputs. Rerun with `pnpm --filter @workspace/scripts run hud2328 estimates/sitka-apartments-2026/pursuit-hud2328.json`.

MAP Guide percentage conventions used here (6% general requirements benchmark, 2% overhead, 6% profit, 10% BSPRA with identity of interest) should be verified against the current HUD Handbook 4430.G Chapter 5 before any submission.
