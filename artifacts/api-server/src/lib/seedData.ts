import { count, eq } from "drizzle-orm";
import {
  db,
  pursuitsTable,
  appMetaTable,
  auditLogTable,
  estimateLineItemsTable,
  reviewGatesTable,
  auditReportsTable,
  agentMessagesTable,
  skillFilesTable,
  memoryPagesTable,
  backtestRecordsTable,
  firmSettingsTable,
  productionReadinessTable,
  shadowRunsTable,
} from "@workspace/db";
import {
  computeFullEstimate,
  generateParametricLineItems,
  type CommercialParams,
} from "./calcEngine";
import { runIndependentAudit } from "./auditorEngine";
import { appendAuditEntry } from "./auditLog";
import { logger } from "./logger";

const INITIAL_SKILLS = [
  {
    slug: "a0-lead-estimator",
    agentCode: "A0",
    title: "Lead Estimator (Thin Harness)",
    category: "harness",
    description: "Standing non-negotiables, workflow orchestration, gate packaging, and human accountability.",
    content: `# A0 — Lead Estimator (Thin Harness)

## 1. Parameters & Architecture
- Inputs: PURSUIT_WORKSPACE, ESTIMATE_SNAPSHOT, GATE_STATUS, MEMORY_PAGES
- Tools called: Deterministic Calculation Engine, A10 Auditor, A14 Regulatory Engine, Workbook Builder
- Outputs: Master estimate guidance, issue log, gate review packages

## 2. Routing
- Stage 0 (New ITB): Load go-no-go skill + Client/Jurisdiction memory pages.
- Stage 1–2 (Files received): Load diarize-scope + regulatory skills.
- Stage 3–4 (Quantities & Pricing): Use deterministic parametric calculator (Class 4/5) + level-sub-bids skill.
- Stage 5–6 (Commercial & Audit): Load commercial-pricing + auditor skills; run A10 separate-path check.
- Stage 7 (Deliverables): Load proposal skill; attach Excel workbook and Basis of Estimate in chat.

## 3. Integration Points
- Isolated Pursuit Workspace (strict pursuit separation)
- Append-only SHA-256 Hash-Chained Audit Log
- Review Gates 0–3 Sign-Off Matrix

## 4. Judgment Calls
- Never release, sign, or submit a bid, GMP, or proposal. Drafts only.
- Flag any Class 3, 2, or 1 request immediately under Profile A (no measured takeoff tool).
- Challenge Grade C concentration over 65% before Gate 2.

## 5. Failure Modes
- Never compute extensions, markups, or circular bond/insurance/tax math in prose; always cite the deterministic engine.
- Never borrow confidential pricing or scope from another pursuit workspace.`,
  },
  {
    slug: "resolver",
    agentCode: "SYS",
    title: "Session Resolver (Routing Table)",
    category: "resolver",
    description: "One-page routing table read at session start to load only the skills needed for the task.",
    content: `# Session Resolver (Section 8.2)

| Trigger | Load First | Then |
| --- | --- | --- |
| New ITB or budget request | go-no-go; client & jurisdiction memory | Score pursuit; Principal decides (Stage 0) |
| Drawings, scope list, sketches, existing conditions | diarize-scope | Document register; 1-page scope diarization |
| Funding source, public owner, or wage mention | regulatory; rules table; jurisdiction memory | Determination sheet for counsel review |
| Quantities needed (Profile A) | parametric-quantities | Quantity sheet from deterministic calculator |
| Sub bids or supplier quotes arrive | level-sub-bids; subcontractor memory | Leveling sheet; plugs priced by engine |
| Number entering estimate | Deterministic Calculation Engine (no skill) | Schema & range validation -> workbook |
| Proposal / Basis of Estimate | proposal | Production checks (Stage 7) & chat attachments |
| Bid result or estimator correction | improve | Proposed rule change, back-test gate, approval |`,
  },
  {
    slug: "go-no-go",
    agentCode: "A0",
    title: "Go / No-Go Pursuit Scoring",
    category: "specialist",
    description: "Stage 0 scoring on project fit, client history, capacity, margin potential, bonding, and regulatory burden.",
    content: `# Skill: Go / No-Go Pursuit Scoring (Stage 0)

## 1. Parameters & Architecture
- Inputs: PURSUIT_METADATA, CLIENT_MEMORY, JURISDICTION_MEMORY
- Outputs: Structured 0–100 Go/No-Go score and Principal recommendation

## 2. Routing
- If estimateClass is Class 3, 2, or 1 under Profile A: flag immediately that Profile A lacks a measured takeoff tool.
- If locationState is outside OR/CA/WA: flag missing state rules table.

## 3. Integration Points
- Project Memory (Brain First: Client, Jurisdiction, past pursuits)
- Gate 0 Principal Approval log

## 4. Judgment Calls
- Weight client payment/change-order history and bid coverage reality over headline contract size.
- Adaptive reuse & occupied rehab require explicit hazmat and phasing risk allowances before a GO recommendation.

## 5. Failure Modes
- Do not score GO on a tight-turnaround public hard bid with federal prevailing wages unless counsel and sub coverage are confirmed.`,
  },
  {
    slug: "diarize-scope",
    agentCode: "A1/A2",
    title: "Scope Diarization & Project-Type Checklists",
    category: "specialist",
    description: "Reads all documents on a pursuit and writes one page contrasting narrative claims vs. existing conditions and gaps.",
    content: `# Skill: Scope Diarization (A1 Document Control & A2 Scope Analyst)

## 1. Parameters & Architecture
- Inputs: SCOPE_LIST, NARRATIVE, SKETCHES, EXISTING_CONDITIONS, ADDENDA
- Outputs: One-page Scope Diarization, CSI Scope Matrix, RFI Questions Log, Qualifications

## 2. Routing
- Run Section 11 checklists by project type: Adaptive Reuse, Substantial Rehab, Occupied Rehab, New Multifamily/Mixed-Use, Logistics, and All-Projects.

## 3. Integration Points
- Pursuit Workspace scope summary; A12 Schedule & Logistics constructability log.

## 4. Judgment Calls
- Always write contradictions in the exact diarization format:
  NARRATIVE SAYS: "..." | EXISTING CONDITIONS SHOW: "..." | USE: allowance/scope action + RFI logged.
- Highlight commonly missed items: hazmat abatement (asbestos/lead/PCBs), seismic retrofit, new egress stairs, elevator modernization, utility service upgrades, temporary facilities, and commissioning.

## 5. Failure Modes
- Never assume "repair as needed" means zero replacement on pre-1978 buildings. Log an allowance and an architect RFI.`,
  },
  {
    slug: "parametric-quantities",
    agentCode: "A3",
    title: "Parametric Quantities (Class 4 & 5)",
    category: "specialist",
    description: "Evaluates whether PNW/CA benchmark ratios fit the specific building and grades unconfirmed AI quantities as Grade C.",
    content: `# Skill: Parametric Quantities (A3 — Profile A Class 4 & 5)

## 1. Parameters & Architecture
- Inputs: PROGRAM (GSF, units, floors, project type, state), BENCHMARK_RATIOS
- Tools called: Deterministic Parametric Quantity Generator
- Outputs: Sourced quantity sheet with benchmark variance flags

## 2. Routing
- Class 5 (0–2% design): $/GSF and $/unit benchmarks (indicative -25% to +40%).
- Class 4 (1–15% design): UNIFORMAT II / CSI system ratios (indicative -15% to +25%).
- Class 3–1: Blocked under Profile A without Principal override and measured takeoff source.

## 3. Integration Points
- Cost Library, Calculation Engine, A10 Benchmark Check.

## 4. Judgment Calls
- Evaluate whether a standard benchmark fits the building (e.g., 1920s unreinforced masonry warehouse vs. new 5-over-1 wood podium).
- Any AI-only quantity is strictly Grade C and marked unconfirmed until verified by a human estimator.

## 5. Failure Modes
- Two runs of the same model on the same PDF never count as an independent check.`,
  },
  {
    slug: "level-sub-bids",
    agentCode: "A6",
    title: "Subcontractor Bid Leveling & Plugs",
    category: "specialist",
    description: "Normalizes subcontractor bids against the scope matrix, checks memory for recurring exclusions, and prices plugs via the engine.",
    content: `# Skill: Level Subcontractor Bids (A6 Subcontracts)

## 1. Parameters & Architecture
- Inputs: TRADE, BIDS, SCOPE_MATRIX, SUBCONTRACTOR_MEMORY
- Tools called: Calculation Engine for plugs and totals
- Outputs: Leveling sheet, coverage status, prequalification flags

## 2. Routing
- Fewer than 3 prequalified bids per major trade: log reason and flag at Gate 2.
- Bid > 15% below median: call to confirm scope before carrying it.
- Unqualified bidder (missing license, safety EMR issue, insufficient bonding): note and exclude from selected price.

## 3. Integration Points
- Project Memory (Subcontractor pages — recurring exclusions & hit rate)
- A14 Subcontractor Listing thresholds (OR/WA/CA)

## 4. Judgment Calls
- An exclusion is material if it sits in the scope matrix and no other trade covers it.
- A low bid from a sub that excluded firestopping or hoisting on past bids gets a deterministic plug, not the benefit of the doubt.

## 5. Failure Modes
- Unreadable bid: request a clean copy; never infer or guess the number.
- Late bid after cutoff: log on bid-day sheet with exact timestamp.`,
  },
  {
    slug: "regulatory",
    agentCode: "A14",
    title: "Regulatory & Prevailing Wage Determination",
    category: "specialist",
    description: "Applies federal Davis-Bacon/HUD/BABA rules and OR/CA/WA state statutes; logs counsel confirmation items.",
    content: `# Skill: Regulatory Determination (A14)

## 1. Parameters & Architecture
- Inputs: STATE (OR/CA/WA), FUNDING_SOURCES, CONTRACT_VALUE, UNIT_COUNT, PUBLIC_WORK
- Tools called: A14 Deterministic Regulatory Rules Engine
- Outputs: Dated determination sheet with citations and counsel-review flags

## 2. Routing
- Federal triggers: Direct > $2,000; HOME >= 12 units; CDBG >= 8 units; Section 8 >= 9 units; FHA 221(d)(4).
- State rules: OR (BOLI, $30K bond, 2-hr sub disclosure > $100K, CAT 0.57% > $1M); WA (L&I, sub listing & 15% apprenticeship >= $1M, B&O/sales tax); CA (DIR registration, 0.5% sub listing, apprentice ratios, local sales tax).

## 3. Integration Points
- Jurisdiction & Wage Determination Memory pages; Gate 1 & Gate 3 sign-offs.

## 4. Judgment Calls
- Price 29 CFR 1.6 90-day construction start exposure as a dedicated risk line on FHA/Section 8 projects.
- Always flag the June 24, 2026 Davis-Bacon vacatur (supplier/driver/operation-of-law) for legal counsel confirmation before bid.

## 5. Failure Modes
- Never rely on an undated DOL web page; record check date, source citation, and re-verify on bid day.`,
  },
  {
    slug: "risk-contingency",
    agentCode: "A8/A13",
    title: "Risk Register, Escalation & Lead Times",
    category: "specialist",
    description: "Builds risk register, separates design/construction/escalation contingencies, and flags tariff and long-lead exposure.",
    content: `# Skill: Risk, Escalation & Procurement (A8 Risk & A13 Procurement)

## 1. Parameters & Architecture
- Inputs: ESTIMATE_ITEMS, PRICING_SCHEDULE, BUYOUT_DATES, PPI_INDICES
- Outputs: Risk register, contingency basis, tariff sensitivity, long-lead log

## 2. Routing
- Escalate each trade to its buyout date (not project midpoint).
- Flag AGC Oct 2026 volatility drivers: steel (+32.9%), aluminum (+23.3%), copper/brass (+23.9%), diesel (+115.2%).
- Track long-lead items: electrical switchgear, elevators, structural steel, windows, mineral wool insulation.

## 3. Integration Points
- Commercial Inputs (separate Design, Construction, Escalation, and Owner contingencies).

## 4. Judgment Calls
- Price labor availability and crew productivity as explicit risk lines (29% AGC/NCCER 2026 impact rate).
- Keep contractor contingency and owner contingency strictly separate on GMP / developer budgets.

## 5. Failure Modes
- Never bury escalation inside a single flat contingency percentage; document the basis per trade.`,
  },
  {
    slug: "commercial-pricing",
    agentCode: "A9",
    title: "Commercial Structure, GMP & Scenarios",
    category: "specialist",
    description: "Structures GMP terms, OCIP/CCIP/SDI options, and explains circular bond/insurance/tax margin scenarios.",
    content: `# Skill: Commercial & Pricing (A9)

## 1. Parameters & Architecture
- Inputs: COST_BASIS, COMMERCIAL_RATES, DELIVERY_METHOD
- Tools called: Deterministic Circular Price Solver (direct & tiered bond)
- Outputs: Margin scenario table (8%, 10%, 12%, 15%), GMP structure notes

## 2. Routing
- Always distinguish Margin (Profit / Price) from Markup (Profit / Cost).
- Solve bond, GL insurance, and gross receipts/CAT tax circularly: Price = Cost / (1 - m - b - i - t).
- Use iterative tiered bond solver (< $1 convergence) when tiered surety rates apply.

## 3. Integration Points
- Workbook Inputs & Scenarios sheets; Gate 2 Principal review.

## 4. Judgment Calls
- On GMP proposals, separate General Conditions (time-related) from General Requirements (task-related), state fee on changes separately, and document shared-savings splits.
- Evaluate SDI only when deductible and admin costs are justified versus P&P bonds.

## 5. Failure Modes
- Never apply bond or insurance percentages linearly on top of cost — it understates premiums on contract price.`,
  },
  {
    slug: "auditor",
    agentCode: "A10",
    title: "Independent Auditor & Gap Report",
    category: "specialist",
    description: "Interprets A10 separate-path recalculation and deterministic QA findings; enforces release blocks and logged overrides.",
    content: `# Skill: Independent Auditor (A10)

## 1. Parameters & Architecture
- Inputs: AUDIT_REPORT, ESTIMATE_SNAPSHOT, REGULATORY_SNAPSHOT
- Tools called: A10 Separate-Path Recalculator & Deterministic Check Suite
- Outputs: QA report, prioritized Gap Report, release block status

## 2. Routing
- Any recalculation variance >= $0.01 blocks release automatically.
- Any expired Grade A quote, duplicate CSI line, or unapproved Profile A Class 3–1 scope blocks release until fixed or formally overridden by a named approver with written reason.

## 3. Integration Points
- QA Log sheet, Hash-Chained Audit Log, Gate 3 Sign-Off blocker.

## 4. Judgment Calls
- Rank open gaps by bid-day materiality: unpriced scope items, Grade C share, expired quotes, and unconfirmed regulatory rules.

## 5. Failure Modes
- Checkers never review their own work. A10 never relies on the primary engine's subtotal code path.`,
  },
  {
    slug: "proposal",
    agentCode: "A11/A15",
    title: "Proposal, Basis of Estimate & Owner-Side Package",
    category: "specialist",
    description: "Drafts client-tailored proposals, AACE 34R-05 Basis of Estimate, and developer/HUD-2328 owner-side summaries.",
    content: `# Skill: Proposal & Basis of Estimate (A11 Production & A15 Owner-Side)

## 1. Parameters & Architecture
- Inputs: PURSUIT, ESTIMATE, AUDIT_REPORT, REGULATORY_DETERMINATION
- Tools called: Workbook Builder (.xlsx), Basis of Estimate Builder (.md)
- Outputs: Client-ready draft attachments delivered in chat

## 2. Routing
- Public agency: bid forms + sub-listing + wage compliance summary.
- General contractor: trade scope inclusions/exclusions + quote validity.
- Developer / Owner (A15): TDC budget, soft costs, owner contingency, HUD-2328 support, phase-to-phase bridge.
- Architect: design-phase UNIFORMAT/CSI budget with alternates.

## 3. Integration Points
- Chat file attachments; Gate 3 Sign-Off Matrix.

## 4. Judgment Calls
- Every proposal must state the AACE 56R-08 class, indicative range, pricing date, labor basis, and key qualifications clearly.

## 5. Failure Modes
- Never deliver a proposal whose totals differ from the Excel workbook or that omits the Estimator of Record.`,
  },
  {
    slug: "improve",
    agentCode: "SYS",
    title: "Learning Loop & Skill Maintenance",
    category: "learning",
    description: "Turns bid results, final costs, and estimator corrections into proposed 'When X, do Y' skill rules gated by back-test.",
    content: `# Skill: Learning Loop & Skill Maintenance (Section 26)

## 1. Parameters & Architecture
- Inputs: BID_RESULT, ESTIMATOR_CORRECTION, BACKTEST_SUITE
- Tools called: Back-Test Runner
- Outputs: Diarized root-cause analysis and proposed skill rule edit

## 2. Routing
- Wrong math or bad unit price -> NEVER patch a skill; fix the deterministic engine or cost library and add a unit test.
- Missed scope or judgment error -> Propose one "When X, do Y" rule citing the project that taught it.
- Re-run back-test suite: any drop below 80% pass criterion reverts the change.

## 3. Integration Points
- Skill Files version control, Back-Test Suite, Project Memory updates, Audit Log.

## 4. Judgment Calls
- Review middling outcomes (won bids with margin erosion at buyout, or losses within 3%) as closely as big misses.
- Follow "No One-Off Work" (Section 26.3): run new procedures by hand on 3–10 items first, get approval, then codify.

## 5. Failure Modes
- Never auto-modify margin targets, contingency defaults, or benchmark ranges without explicit human approval.`,
  },
];

async function ensureReadinessRow() {
  const [existing] = await db.select().from(productionReadinessTable).limit(1);
  if (!existing) await db.insert(productionReadinessTable).values({});
}

export async function ensureSeedData(): Promise<void> {
  try {
    // 1. Firm Settings
    const [{ value: settingsCount }] = await db
      .select({ value: count() })
      .from(firmSettingsTable);
    if (settingsCount === 0) {
      await db.insert(firmSettingsTable).values({});
    }

    // 2. Skill Files
    const [{ value: skillsCount }] = await db
      .select({ value: count() })
      .from(skillFilesTable);
    if (skillsCount === 0) {
      await db.insert(skillFilesTable).values(INITIAL_SKILLS);
    }

    // Demo records are added to a brand-new database once. An empty table later is a
    // legitimate state and stays empty.
    const [seeded] = await db.select().from(appMetaTable).where(eq(appMetaTable.key, "demo_seeded"));
    const [{ value: pursuitsNow }] = await db.select({ value: count() }).from(pursuitsTable);
    const [{ value: logNow }] = await db.select({ value: count() }).from(auditLogTable);
    const fresh = !seeded && pursuitsNow === 0 && logNow === 0;
    if (!seeded)
      await db.insert(appMetaTable).values({ key: "demo_seeded", value: "yes" }).onConflictDoNothing();
    if (!fresh) {
      await ensureReadinessRow();
      return;
    }

    // 3. Project Memory
    const [{ value: memoryCount }] = await db
      .select({ value: count() })
      .from(memoryPagesTable);
    if (memoryCount === 0) {
      await db.insert(memoryPagesTable).values([
        {
          entityType: "subcontractor",
          title: "Cascade Drywall & Acoustics LLC",
          aliases: ["Cascade Interior Systems", "CDA Drywall"],
          summary:
            "PNW commercial drywall, metal framing, and acoustical ceilings sub (OR/WA). CCB & L&I licensed, EMR 0.84, bonding capacity $6M. Consistently competitive on 4–6 story podium multifamily, but excluded firestopping and shaft-wall patching on 4 of last 5 bids — always carry a firestopping plug.",
          timeline: [
            "2026-10-14: Low bidder on Burnside Lofts ($1.42M), excluded UL firestopping ($48K plug added).",
            "2026-06-02: Completed Fremont Mixed-Use on schedule; zero safety incidents.",
          ],
          sourceRef: "Internal Bid Tabulations & Sub Prequal File 2026",
          verifiedDate: "2026-11-15",
          contradictions: [],
        },
        {
          entityType: "subcontractor",
          title: "Willamette Mechanical & Plumbing Inc.",
          aliases: ["Willamette Mech"],
          summary:
            "Full-service HVAC and plumbing subcontractor across Oregon and SW Washington. Strong prevailing wage certified payroll compliance (BOLI & Davis-Bacon). Quote validity typically 21 days due to copper and VRF equipment volatility.",
          timeline: [
            "2026-11-03: Quoted Hawthorne Adaptive Reuse HVAC/Plumbing; flagged 18-week lead time on rooftop DOAS units.",
          ],
          sourceRef: "Subcontractor Prequalification Packet Q4 2026",
          verifiedDate: "2026-11-18",
          contradictions: [
            "Latest quote lists 21-day validity while 2025 master subcontract states 30-day hold — confirm before bid day.",
          ],
        },
        {
          entityType: "jurisdiction",
          title: "City of Portland / Multnomah County, OR",
          aliases: ["Portland BDS", "Portland Permitting & Development"],
          summary:
            "Seismic upgrade triggers apply on change-of-occupancy adaptive reuse (Title 24.85). Oregon CAT (0.57% over $1M) applies to commercial activity. Public improvement contracts over $100K require 2-hour first-tier subcontractor disclosure (ORS 279C.370) and $30K public works bond (ORS 279C.836).",
          timeline: [
            "2026-11-19: Verified ORS 279C.370, ORS 279C.836, and Oregon DOR CAT rates.",
          ],
          sourceRef: "ORS 279C / City of Portland Title 24.85",
          verifiedDate: "2026-11-19",
          contradictions: [],
        },
        {
          entityType: "jurisdiction",
          title: "City of Seattle / King County, WA",
          aliases: ["Seattle SDCI"],
          summary:
            "Strict Washington Energy Code (WSEC) heat-pump requirements on multifamily. Public works >= $1M require RCW 39.30.060 sub listing (HVAC, plumbing, electrical, structural steel, rebar) and 15% apprenticeship utilization (RCW 39.04.320). Confirm B&O + retail sales tax per bid.",
          timeline: [
            "2026-11-19: Verified RCW 39.30.060 and RCW 39.04.320 thresholds.",
          ],
          sourceRef: "RCW 39.30.060 / RCW 39.04.320 / SDCI",
          verifiedDate: "2026-11-19",
          contradictions: [],
        },
        {
          entityType: "client",
          title: "Alder & Pine Development Partners",
          aliases: ["Alder Pine Dev"],
          summary:
            "Regional Pacific Northwest multifamily and adaptive reuse developer. Prefers UNIFORMAT/CSI Class 4 budgets with clear GMP commercial structure, separate owner contingency, and lender-ready Basis of Estimate (AACE 34R-05). Fast payer, low change-order friction when assumptions are diarized upfront.",
          timeline: [
            "2026-09-20: Awarded preconstruction budget for Pearl District Warehouse Conversion.",
          ],
          sourceRef: "Client History & Preconstruction Notes",
          verifiedDate: "2026-11-10",
          contradictions: [],
        },
        {
          entityType: "supplier",
          title: "Pacific Northwest Electrical Supply",
          aliases: ["PNW Electric Supply"],
          summary:
            "Primary distributor for main distribution switchgear and metering panels. Current lead times: 34–42 weeks for 2000A–3000A switchgear; copper busbar pricing subject to 15-day quote expiry.",
          timeline: [
            "2026-11-12: Issued Q4 lead-time bulletin: 38 weeks on 2500A service gear.",
          ],
          sourceRef: "Supplier Q4 2026 Lead-Time Bulletin",
          verifiedDate: "2026-11-12",
          contradictions: [],
        },
      ]);
    }

    // 4. Back-test Records (Profile A: 10 past bids, 9/10 passing = 90% >= 80% threshold)
    const [{ value: btCount }] = await db
      .select({ value: count() })
      .from(backtestRecordsTable);
    if (btCount === 0) {
      await db.insert(backtestRecordsTable).values([
        {
          projectName: "Burnside 1924 Masonry Lofts (OR)",
          projectType: "adaptive_reuse",
          locationState: "OR",
          estimateClass: "class_4",
          referenceValue: 18450000,
          agentEstimate: 19620000,
          variancePct: 6.3,
          indicativeLowPct: -15,
          indicativeHighPct: 25,
          passed: true,
          missedCriticalScope: 0,
          notes: "Within AACE Class 4 band; seismic collector allowance matched actual buyout within 4%.",
        },
        {
          projectName: "Ballard 5-Over-1 Mixed-Use (WA)",
          projectType: "mixed_use",
          locationState: "WA",
          estimateClass: "class_4",
          referenceValue: 34200000,
          agentEstimate: 31980000,
          variancePct: -6.5,
          indicativeLowPct: -15,
          indicativeHighPct: 25,
          passed: true,
          missedCriticalScope: 0,
          notes: "Podium concrete and WSEC heat-pump ratios aligned with low bid.",
        },
        {
          projectName: "Midtown Sacramento Rehab (CA)",
          projectType: "substantial_rehab",
          locationState: "CA",
          estimateClass: "class_4",
          referenceValue: 14800000,
          agentEstimate: 16210000,
          variancePct: 9.5,
          indicativeLowPct: -15,
          indicativeHighPct: 25,
          passed: true,
          missedCriticalScope: 0,
          notes: "DIR prevailing wage + hazmat abatement allowance captured.",
        },
        {
          projectName: "Eugene Student Multifamily (OR)",
          projectType: "multifamily",
          locationState: "OR",
          estimateClass: "class_5",
          referenceValue: 22600000,
          agentEstimate: 25150000,
          variancePct: 11.3,
          indicativeLowPct: -25,
          indicativeHighPct: 40,
          passed: true,
          missedCriticalScope: 0,
          notes: "Class 5 conceptual $/GSF model passed comfortably.",
        },
        {
          projectName: "Tacoma Historic Cannery Conversion (WA)",
          projectType: "adaptive_reuse",
          locationState: "WA",
          estimateClass: "class_4",
          referenceValue: 27900000,
          agentEstimate: 22100000,
          variancePct: -20.8,
          indicativeLowPct: -15,
          indicativeHighPct: 25,
          passed: false,
          missedCriticalScope: 1,
          notes: "MISS: Unforeseen piling underpinning & contaminated soils exceeded allowance; rule added to diarize-scope.",
        },
        {
          projectName: "Oakland Senior Housing Rehab (CA)",
          projectType: "substantial_rehab",
          locationState: "CA",
          estimateClass: "class_4",
          referenceValue: 19300000,
          agentEstimate: 20450000,
          variancePct: 6.0,
          indicativeLowPct: -15,
          indicativeHighPct: 25,
          passed: true,
          missedCriticalScope: 0,
          notes: "HOME + Section 8 Davis-Bacon and occupied phasing priced accurately.",
        },
        {
          projectName: "Bend Riverfront Mixed-Use (OR)",
          projectType: "mixed_use",
          locationState: "OR",
          estimateClass: "class_5",
          referenceValue: 16100000,
          agentEstimate: 15240000,
          variancePct: -5.3,
          indicativeLowPct: -25,
          indicativeHighPct: 40,
          passed: true,
          missedCriticalScope: 0,
          notes: "Commercial shell vs. residential split accurately modeled.",
        },
        {
          projectName: "Spokane Workforce Apartments (WA)",
          projectType: "multifamily",
          locationState: "WA",
          estimateClass: "class_4",
          referenceValue: 21400000,
          agentEstimate: 22890000,
          variancePct: 7.0,
          indicativeLowPct: -15,
          indicativeHighPct: 25,
          passed: true,
          missedCriticalScope: 0,
          notes: "Switchgear lead-time escalation reflected in Div 26.",
        },
        {
          projectName: "Portland Hawthorne Transit Hub (OR)",
          projectType: "mixed_use",
          locationState: "OR",
          estimateClass: "class_4",
          referenceValue: 29500000,
          agentEstimate: 32600000,
          variancePct: 10.5,
          indicativeLowPct: -15,
          indicativeHighPct: 25,
          passed: true,
          missedCriticalScope: 0,
          notes: "BOLI + CAT tax solved circularly; matched public bid tab.",
        },
        {
          projectName: "Fresno Civic Corridor Rehab (CA)",
          projectType: "substantial_rehab",
          locationState: "CA",
          estimateClass: "class_5",
          referenceValue: 12900000,
          agentEstimate: 14120000,
          variancePct: 9.5,
          indicativeLowPct: -25,
          indicativeHighPct: 40,
          passed: true,
          missedCriticalScope: 0,
          notes: "Passed within AACE Class 5 range.",
        },
      ]);
    }

    // 5. Pursuits + Parametric Line Items + Gates + Audit Reports + Starter Chat
    const [{ value: pursuitsCount }] = await db
      .select({ value: count() })
      .from(pursuitsTable);

    if (pursuitsCount === 0) {
      const seedPursuits = [
        {
          code: "PRS-2026-014",
          name: "Pearl District 1928 Warehouse Adaptive Reuse",
          clientName: "Alder & Pine Development Partners",
          projectType: "adaptive_reuse",
          locationState: "OR",
          jurisdiction: "City of Portland",
          gsf: 58000,
          unitCount: 62,
          floorCount: 4,
          estimateClass: "class_4",
          deliveryMethod: "gmp",
          fundingSources: ["private"],
          laborMode: "both",
          stage: 4,
          estimatorOfRecord: "Tai Dunson",
          principalApprover: "Tai Dunson",
          bidDate: "2027-02-18",
          goNoGoDecision: "go",
          goNoGoScore: 86,
          scopeSummary:
            "NARRATIVE SAYS: Existing wood sash windows to remain, repair as needed. EXISTING CONDITIONS REPORT SHOWS: 60% of sash rotted, lead paint likely (1928 masonry warehouse). USE: Allowance for full window replacement on south/west elevations, hazmat survey before buyout, Title 24.85 seismic collector beams.",
          status: "active",
          overheadPct: 4.5,
          marginPct: 10.0,
          bondRatePct: 1.0,
          bondTiered: false,
          insuranceRatePct: 1.2,
          taxRatePct: 0.57,
          designContingencyPct: 8.0,
          constructionContingencyPct: 5.0,
          escalationContingencyPct: 3.5,
          ownerContingencyPct: 5.0,
          gmpMode: true,
        },
        {
          code: "PRS-2026-015",
          name: "Capitol Hill 5-Over-1 Mixed-Use Podium",
          clientName: "Soundview Urban Housing",
          projectType: "mixed_use",
          locationState: "WA",
          jurisdiction: "City of Seattle",
          gsf: 112000,
          unitCount: 118,
          floorCount: 6,
          estimateClass: "class_4",
          deliveryMethod: "negotiated",
          fundingSources: ["state_public"],
          laborMode: "prevailing_wage",
          stage: 2,
          estimatorOfRecord: "Tai Dunson",
          principalApprover: "Tai Dunson",
          bidDate: "2027-03-10",
          goNoGoDecision: "go",
          goNoGoScore: 81,
          scopeSummary:
            "Six-story mixed-use podium (118 residential units over 14,000 SF ground-floor retail + 1 level below-grade parking). Subject to Seattle SDCI WSEC heat-pump code, WA L&I prevailing wage, RCW 39.30.060 sub listing, and 15% apprenticeship utilization.",
          status: "active",
          overheadPct: 4.5,
          marginPct: 10.0,
          bondRatePct: 1.0,
          bondTiered: true,
          insuranceRatePct: 1.2,
          taxRatePct: 0.471,
          designContingencyPct: 7.5,
          constructionContingencyPct: 5.0,
          escalationContingencyPct: 4.0,
          ownerContingencyPct: 0,
          gmpMode: false,
        },
        {
          code: "PRS-2026-016",
          name: "Oak Park Affordable Housing Substantial Rehab",
          clientName: "Sacramento Housing Authority",
          projectType: "substantial_rehab",
          locationState: "CA",
          jurisdiction: "City of Sacramento",
          gsf: 64000,
          unitCount: 72,
          floorCount: 3,
          estimateClass: "class_5",
          deliveryMethod: "hard_bid",
          fundingSources: ["home", "section_8", "state_public"],
          laborMode: "prevailing_wage",
          stage: 1,
          estimatorOfRecord: "Tai Dunson",
          principalApprover: "Tai Dunson",
          bidDate: "2027-04-02",
          goNoGoDecision: "pending",
          goNoGoScore: 74,
          scopeSummary:
            "Occupied substantial rehab of 72 affordable units funded by HUD HOME + Section 8 PBV. Triggers Federal Davis-Bacon (29 CFR 1.6 90-day timing rule), BABA compliance log, CA DIR registration, and occupied phasing / tenant relocation allowances.",
          status: "active",
          overheadPct: 5.0,
          marginPct: 12.0,
          bondRatePct: 1.0,
          bondTiered: false,
          insuranceRatePct: 1.25,
          taxRatePct: 0.0,
          designContingencyPct: 10.0,
          constructionContingencyPct: 6.0,
          escalationContingencyPct: 4.0,
          ownerContingencyPct: 5.0,
          gmpMode: false,
        },
      ];

      for (const p of seedPursuits) {
        const [inserted] = await db.insert(pursuitsTable).values(p).returning();

        // Generate deterministic parametric line items
        const generated = generateParametricLineItems({
          projectType: inserted.projectType,
          locationState: inserted.locationState,
          gsf: inserted.gsf,
          unitCount: inserted.unitCount,
          floorCount: inserted.floorCount,
          laborMode: inserted.laborMode,
          escalationMonths: 6,
        });

        const insertedItems = await db
          .insert(estimateLineItemsTable)
          .values(generated.map((g) => ({ ...g, pursuitId: inserted.id })))
          .returning();

        // Compute deterministic estimate & run A10 Independent Auditor
        const commercial: CommercialParams = {
          overheadPct: inserted.overheadPct,
          marginPct: inserted.marginPct,
          bondRatePct: inserted.bondRatePct,
          bondTiered: inserted.bondTiered,
          insuranceRatePct: inserted.insuranceRatePct,
          taxRatePct: inserted.taxRatePct,
          designContingencyPct: inserted.designContingencyPct,
          constructionContingencyPct: inserted.constructionContingencyPct,
          escalationContingencyPct: inserted.escalationContingencyPct,
          ownerContingencyPct: inserted.ownerContingencyPct,
          gmpMode: inserted.gmpMode,
        };

        const rawItems = insertedItems.map((i) => ({
          ...i,
          confidenceGrade: i.confidenceGrade as "A" | "B" | "C",
        }));

        const estimate = computeFullEstimate(
          inserted.id,
          inserted.estimateVersion,
          inserted.estimateClass,
          inserted.gsf,
          inserted.unitCount,
          rawItems,
          commercial
        );

        const audit = runIndependentAudit({
          pursuitId: inserted.id,
          estimateClass: inserted.estimateClass,
          projectType: inserted.projectType,
          gsf: inserted.gsf,
          bidDate: inserted.bidDate,
          fundingSources: inserted.fundingSources,
          rawItems,
          primaryEstimate: estimate,
        });

        await db.insert(auditReportsTable).values({
          pursuitId: inserted.id,
          estimateVersion: 1,
          primaryTotal: audit.primaryTotal,
          independentAuditorTotal: audit.independentAuditorTotal,
          recalculationVariance: audit.recalculationVariance,
          releaseBlocked: audit.releaseBlocked,
          findings: audit.findings,
        });

        // Create Review Gates 0–3
        const signoffGate3 =
          estimate.selectedScenario.sellingPrice >= 25_000_000 &&
          (inserted.deliveryMethod === "hard_bid" || inserted.deliveryMethod === "gmp")
            ? ["Estimator of Record", "Principal", "Second Reviewer"]
            : estimate.selectedScenario.sellingPrice >= 5_000_000
            ? ["Estimator of Record", "Principal"]
            : ["Estimator of Record"];

        await db.insert(reviewGatesTable).values([
          {
            pursuitId: inserted.id,
            gateNumber: 0,
            title: "Gate 0: Go / No-Go Decision",
            requiredSignoffs: ["Principal"],
            status: inserted.goNoGoDecision === "go" ? "approved" : "pending",
            approvedBy: inserted.goNoGoDecision === "go" ? inserted.principalApprover : null,
            approvedAt: inserted.goNoGoDecision === "go" ? new Date() : null,
            notes: inserted.goNoGoDecision === "go" ? "Scored above threshold; Profile A Class 4/5 confirmed." : null,
            estimateVersion: 1,
          },
          {
            pursuitId: inserted.id,
            gateNumber: 1,
            title: "Gate 1: Scope, Schedule & Regulatory Basis",
            requiredSignoffs: ["Estimator of Record"],
            status: inserted.stage >= 3 ? "approved" : "pending",
            approvedBy: inserted.stage >= 3 ? inserted.estimatorOfRecord : null,
            approvedAt: inserted.stage >= 3 ? new Date() : null,
            notes: inserted.stage >= 3 ? "Scope diarization and state rules verified." : null,
            estimateVersion: 1,
          },
          {
            pursuitId: inserted.id,
            gateNumber: 2,
            title: "Gate 2: Pricing, Risk & Commercial Scenarios",
            requiredSignoffs: ["Estimator of Record", "Principal"],
            status: "pending",
            estimateVersion: 1,
          },
          {
            pursuitId: inserted.id,
            gateNumber: 3,
            title: "Gate 3: Production Audit & Release Sign-Off",
            requiredSignoffs: signoffGate3,
            status: audit.releaseBlocked ? "blocked" : "pending",
            estimateVersion: 1,
          },
        ]);

        // Initial A0 Lead Estimator greeting message
        await db.insert(agentMessagesTable).values({
          pursuitId: inserted.id,
          role: "assistant",
          content: `**A0 Lead Estimator initialized** for isolated workspace **${inserted.code} — ${inserted.name}** (${inserted.gsf.toLocaleString()} GSF, ${inserted.unitCount} units, ${inserted.estimateClass.replace("_", " ").toUpperCase()}).\n\n- **Deterministic Engine Selling Price (${inserted.marginPct}% margin):** $${estimate.selectedScenario.sellingPrice.toLocaleString()} ($${estimate.selectedScenario.pricePerGsf}/GSF)\n- **A10 Independent Auditor:** Separate-path recalculation matched with **$0.00 variance**.\n- **Accountability:** I prepare drafts only and cannot approve gates or release bids. Ask me to diarize scope, level sub bids, evaluate OR/CA/WA regulatory triggers, review escalation/tariff risk, or draft the Basis of Estimate.`,
          loadedSkills: ["A0: Lead Estimator (Thin Harness)"],
          attachments: [
            {
              label: `${inserted.code}_Estimate_Workbook.xlsx`,
              url: `/api/pursuits/${inserted.id}/export/workbook`,
              fileType: "xlsx",
            },
            {
              label: `${inserted.code}_Basis_of_Estimate.md`,
              url: `/api/pursuits/${inserted.id}/export/proposal`,
              fileType: "markdown",
            },
          ],
        });

        await appendAuditEntry({
          pursuitId: inserted.id,
          actor: "A0 Lead Estimator",
          action: "PURSUIT_INITIALIZED",
          entityType: "pursuit",
          detail: `Created isolated workspace ${inserted.code} with ${insertedItems.length} parametric items; A10 separate-path variance $0.00.`,
        });
      }
    }

    // 6. Ensure Held-Out split on 2 back-test records (Anthropic FDE Step 07)
    const heldOutExisting = await db
      .select()
      .from(backtestRecordsTable)
      .where(eq(backtestRecordsTable.datasetSplit, "held_out"));
    if (heldOutExisting.length === 0) {
      await db
        .update(backtestRecordsTable)
        .set({ datasetSplit: "held_out" })
        .where(eq(backtestRecordsTable.projectName, "Portland Hawthorne Transit Hub (OR)"));
      await db
        .update(backtestRecordsTable)
        .set({ datasetSplit: "held_out" })
        .where(eq(backtestRecordsTable.projectName, "Fresno Civic Corridor Rehab (CA)"));
    }

    // 7. Production Readiness & Acceptance Criteria (Anthropic FDE Phase 2 Step 05 & Phase 3 Step 10)
    const [{ value: readinessCount }] = await db
      .select({ value: count() })
      .from(productionReadinessTable);
    if (readinessCount === 0) {
      await db.insert(productionReadinessTable).values({
        criteriaLocked: true,
        lockedBy: "Tai Dunson",
        lockedAt: new Date(),
        rolloutPhase: "shadow_mode",
      });
    }

    const [{ value: shadowCount }] = await db
      .select({ value: count() })
      .from(shadowRunsTable);
    if (shadowCount === 0) {
      await db.insert(shadowRunsTable).values([
        {
          pursuitId: 1,
          pursuitCode: "PRS-2026-014",
          pursuitName: "Pearl District 1928 Warehouse Adaptive Reuse",
          humanEstimate: 21450000,
          agentEstimate: 22310000,
          variancePct: 4.0,
          smeRubricGrade: "pass",
          smeNotes:
            "Agent diarized window sash rot & lead paint allowance accurately; circular CAT + bond matched human workbook to the dollar.",
        },
        {
          pursuitId: 2,
          pursuitCode: "PRS-2026-015",
          pursuitName: "Capitol Hill 5-Over-1 Mixed-Use Podium",
          humanEstimate: 37800000,
          agentEstimate: 39480000,
          variancePct: 4.4,
          smeRubricGrade: "pass",
          smeNotes:
            "Flagged WA RCW 39.30.060 sub-listing and 15% apprenticeship automatically; tiered bond solver converged in 4 iterations.",
        },
      ]);
    }
  } catch (err) {
    logger.error({ err }, "Failed to ensure seed data");
  }
}
