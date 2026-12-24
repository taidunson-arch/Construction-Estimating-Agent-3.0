# BOLI Rate Book Pass — Sitka Apartments 2026 Rebuild (Revision 3)

**Pursuit:** SITKA-2026-RB-BOLI | **Labor basis:** BOLI Prevailing Wage Rates for Public Works Contracts in Oregon, rates effective September 3, 2026, as amended October 5, 2026 | **County:** Multnomah (Portland) | **Rate check date:** December 22, 2026 | **Estimator of Record:** Tai Dunson
**Status:** DRAFT. Class 5 parametric estimate with labor re-rated line by line to the published BOLI book. Not a measured takeoff.

## 1. Result

| Measure | Revision 2 (engine flat 1.16 multiplier) | Revision 3 (BOLI rate book) | Change |
| --- | --- | --- | --- |
| GC selling price (hard cost) | $79,015,441 | **$79,341,022** | +$325,582 (+0.4%) |
| Per unit (209) | $378,064 | **$379,622** | +$1,558 |
| Per GSF above grade (195,000) | $405 | $407 | +$2 |
| Class 5 range (-25% / +40%) | $59.3M to $110.6M | $59.5M to $111.1M | |
| HUD-2328 line 53 | $78,811,380 | **$79,136,124** | +$324,744 |
| HUD-2328 per unit | $377,088 | $378,642 | |
| Open-shop comparison | $70,554,268 | $70,554,268 | BOLI premium $8.79M, about $42,000 per unit |

The published BOLI rates, applied trade by trade, confirm the engine's flat prevailing-wage multiplier within half a percent in total. The mix shifts: plumbing, HVAC, electrical, roofing, utilities and elevators carry a 19% to 23% labor premium under BOLI, while openings, low-voltage, appliances and garage painting carry 3% to 11%.

## 2. Rates used (journey level, straight time, inside every trade's free or Zone A radius from Portland City Hall)

| Classification | Book area / zone | Base | Fringe | Loaded $/hr | Page |
| --- | --- | --- | --- | --- | --- |
| Laborer Group 1 | Zone A | $42.74 | $19.40 | $76.74 | 16 |
| Landscape Laborer (Group 5) | Zone A | $30.53 | $19.40 | $55.09 | 16 |
| Carpenter Group 1 | Zone A | $56.69 | $17.81 | $85.13 | 5 |
| Cement Mason Group 1 | under 60 mi, no adder | $48.13 | $23.39 | $80.74 | 7 |
| Ironworker | Zone 1 (Oct 5 amendment) | $51.05 | $35.98 | $98.78 | 15, amend. 1 |
| Power Equipment Operator Group 1 | Zone 1 metro | $61.99 | $17.55 | $90.22 | 22 |
| Truck Driver Group 1 | Zone A | $37.17 | $19.23 | $63.86 | 29 |
| Roofer | Area 1 (Oct 5 amendment) | $47.01 | $23.85 | $84.78 | 24, amend. 3 |
| Asbestos Worker / Insulator (mechanical) | statewide | $64.37 | $26.57 | $102.08 | 5 |
| Sheet Metal Worker | Area 1 | $59.24 | $35.27 | $107.16 | 25 |
| Glazier | statewide | $54.82 | $23.39 | $87.95 | 15 |
| Drywall Installer | under 61 mi, no adder | $56.49 | $18.01 | $84.56 | 8 |
| Drywall Taper | Zone A | $50.52 | $22.03 | $80.49 | 20 |
| Painter, Commercial | statewide | $38.12 | $17.22 | $61.73 | 19 |
| Soft Floor Layer | statewide | $45.78 | $19.40 | $72.41 | 27 |
| Hard Tile Setter | statewide | $44.42 | $23.01 | $74.42 | 29 |
| Tile, Terrazzo Finisher | statewide | $32.92 | $17.43 | $55.53 | 29 |
| Elevator Constructor Mechanic | Area 2 | $70.76 | $44.65 | $125.49 | 14 |
| Sprinkler Fitter | Area 1 | $54.74 | $28.87 | $92.23 | 27 |
| Plumber / Pipefitter / Steamfitter | Area 3 | $62.87 | $37.10 | $109.56 | 21 |
| Electrician (Inside) | Area 5, 30-mile free zone | $65.50 | $34.04 | $108.87 | 12 |
| Limited Energy Electrician | Area 5 | $54.50 | $28.76 | $90.75 | 18 |
| Highway / Parking Striper | statewide | $71.89 | $22.48 | $107.15 | 15 |

Loaded rate = (base + zone adder) x (1 + burden) + fringe. Burden on the base wage is payroll taxes at 10.75%, general liability on payroll at 1.0%, and Oregon workers' compensation by trade from 2% (electrician) to 14% (roofer). Fringe is assumed paid to bona fide plans and is not burdened. No shift, height, or hazard premiums are applied. The full table with burden percentages is in `boli-rates-2026-09-03.json`.

## 3. Method

1. The A3 parametric generator ran in open-shop mode, so every template line carries the engine's own open-shop labor rate column. The owner-confirmed garage, elevator and allowance lines, which were authored at the engine's flat prevailing-wage level, were backed out to an open-shop basis by dividing by 1.16.
2. Each of the 27 lines was assigned a labor share of its open-shop unit cost and a crew mix of BOLI classifications (for example, concrete is 40% carpenter, 20% cement mason, 20% ironworker, 20% laborer at a 50% labor share; HVAC is 55% sheet metal, 30% plumber/pipefitter, 15% electrician at 45%). The crew table is in the pursuit file.
3. The blended BOLI loaded rate for each crew was converted to a subcontractor billing basis with a 1.30 labor markup, then divided by the engine's open-shop rate column to produce a labor factor. New unit cost = open-shop unit cost x [(1 - labor share) + labor share x (BOLI billing rate / open-shop rate)].
4. Everything downstream is unchanged: the A9 circular solver, the A14 regulatory rules, the A10 separate-path audit, and the HUD-2328 mapping.

## 4. Why the 1.30 markup, and what happens without it

The engine's rate columns are subcontractor billing rates, not bare loaded wages. Its prevailing-wage column sits a consistent 1.26x to 1.35x above the BOLI loaded rates computed here: general requirements $104 vs $77, carpentry $114 vs $83, plumbing $138 vs $110, electrical $142 vs $109, elevator $158 vs $125. That spread is subcontractor supervision, small tools, overhead and profit on labor. Dividing a bare BOLI wage by a billing rate would understate the premium, so the BOLI rate is marked up to the same basis first.

| Markup assumption | Selling price | Per unit |
| --- | --- | --- |
| 1.00 (bare BOLI loaded rate vs engine open-shop column) | $69,314,271 | $331,647 |
| 1.20 | $75,995,827 | $363,616 |
| **1.30 (carried)** | **$79,341,022** | **$379,622** |
| 1.40 | $82,684,568 | $395,620 |
| Engine flat 1.16 multiplier (revision 2) | $79,015,441 | $378,064 |

The 1.00 case reproduces the open-shop estimate almost exactly, which is the evidence that the engine's open-shop column already sits near union scale on a billing basis. This should go to the improve loop as a cost-library calibration note: the engine's rate columns need a stated basis (bare loaded vs billing).

## 5. Governing edition and applicability

- The book in force is the September 3, 2026 edition. BOLI's list shows an October 5, 2026 amendment (Amendments to Oregon Determination 2026-03) and no later publication as of the check date. Both were downloaded from oregon.gov and read directly.
- The amendment revises Ironworker Zone 1 (49.80/34.98 to 51.05/35.98) and Roofer Area 1 (44.51/22.70 to 47.01/23.85); both are applied. Its other entries (Limited Energy Area 2, Line Constructor, Plasterer, Sheet Metal Area 3) do not touch this project. The amendment's header reads, verbatim, "The below rates apply to satellite locations subject to prevailing wage requirements. (See OAR 839-025-0800.)" Counsel or BOLI's PWR coordinator should confirm that the amended rates govern a project first advertised after October 5, 2026; if not, the September rates lower the estimate by under $60,000.
- The book states that the rates in effect when bid specifications are first advertised apply for the project duration, and that where both state PWR and federal Davis-Bacon apply, the higher wage must be paid. A January 2027 book is expected; re-verify on bid day.
- Apprentice rates, published separately, are not applied. Apprentice utilization would lower the blended crew cost, particularly for carpentry, electrical and plumbing.

## 6. Davis-Bacon higher-of check (for the HUD-2328 pass)

The HUD-2328 pass assumes FHA 221(d)(4), so the higher of BOLI or the applicable federal residential or building wage determination applies by classification. That comparison was not run here because the federal determination was not pulled; BOLI's building-trade rates in the Portland area are typically at or above the federal residential schedule, so BOLI is expected to govern for most classifications. Counsel and the HUD cost analyst should confirm before any submission.

## 7. Files

- `SITKA-2026-RB-BOLI-Estimate-Workbook.xlsx`: the Labor sheet now carries BOLI billing rates per line.
- `SITKA-2026-RB-BOLI-BOLI-labor-derivation.csv`: line-by-line open-shop rate, BOLI loaded rate, billing rate, labor factor, and crew.
- `SITKA-2026-RB-BOLI-engine-output.json`: full engine output including the rate book and derivations.
- `SITKA-2026-RB-2328-BOLI-HUD-2328-Schedule-of-Values.xlsx` and its JSON: the HUD-2328 pass on the BOLI basis.
- `boli-rates-2026-09-03.json`: transcribed rates, burden, amendment and markup basis.
- `pursuit-boli.json` and `pursuit-hud2328-boli.json`: inputs with crew specs. Rerun with `pnpm --filter @workspace/scripts run estimate estimates/sitka-apartments-2026/pursuit-boli.json`.
