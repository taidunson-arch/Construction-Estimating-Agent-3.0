import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";

export const pursuitsTable = pgTable("pursuits", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  clientName: text("client_name").notNull(),
  projectType: text("project_type").notNull(), // multifamily | mixed_use | adaptive_reuse | substantial_rehab
  locationState: text("location_state").notNull(), // OR | CA | WA
  jurisdiction: text("jurisdiction").notNull(),
  gsf: integer("gsf").notNull(),
  unitCount: integer("unit_count").notNull().default(0),
  floorCount: integer("floor_count").notNull().default(1),
  estimateClass: text("estimate_class").notNull().default("class_4"), // class_5..class_1
  deliveryMethod: text("delivery_method").notNull().default("budget"), // hard_bid | gmp | negotiated | budget
  fundingSources: jsonb("funding_sources").$type<string[]>().notNull().default([]),
  laborMode: text("labor_mode").notNull().default("both"), // open_shop | prevailing_wage | both
  stage: integer("stage").notNull().default(0),
  estimatorOfRecord: text("estimator_of_record").notNull(),
  principalApprover: text("principal_approver").notNull().default("Tai Dunson"),
  bidDate: text("bid_date"),
  goNoGoDecision: text("go_no_go_decision").notNull().default("pending"), // pending | go | no_go
  goNoGoScore: integer("go_no_go_score"),
  scopeSummary: text("scope_summary"),
  status: text("status").notNull().default("active"), // active | awarded | lost | archived
  estimateVersion: integer("estimate_version").notNull().default(1),
  // Commercial inputs stored per pursuit
  overheadPct: doublePrecision("overhead_pct").notNull().default(4.5),
  marginPct: doublePrecision("margin_pct").notNull().default(10.0),
  bondRatePct: doublePrecision("bond_rate_pct").notNull().default(1.0),
  bondTiered: boolean("bond_tiered").notNull().default(false),
  insuranceRatePct: doublePrecision("insurance_rate_pct").notNull().default(1.2),
  taxRatePct: doublePrecision("tax_rate_pct").notNull().default(0.57),
  designContingencyPct: doublePrecision("design_contingency_pct").notNull().default(7.5),
  constructionContingencyPct: doublePrecision("construction_contingency_pct").notNull().default(5.0),
  escalationContingencyPct: doublePrecision("escalation_contingency_pct").notNull().default(3.5),
  ownerContingencyPct: doublePrecision("owner_contingency_pct").notNull().default(0.0),
  gmpMode: boolean("gmp_mode").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const estimateLineItemsTable = pgTable("estimate_line_items", {
  id: serial("id").primaryKey(),
  pursuitId: integer("pursuit_id")
    .notNull()
    .references(() => pursuitsTable.id, { onDelete: "cascade" }),
  csiDivision: text("csi_division").notNull(),
  csiCode: text("csi_code").notNull(),
  description: text("description").notNull(),
  quantity: doublePrecision("quantity").notNull(),
  unit: text("unit").notNull(),
  unitCost: doublePrecision("unit_cost").notNull(),
  laborRateOpenShop: doublePrecision("labor_rate_open_shop"),
  laborRatePrevailing: doublePrecision("labor_rate_prevailing"),
  escalationPct: doublePrecision("escalation_pct").notNull().default(0),
  sourceRef: text("source_ref").notNull(),
  confidenceGrade: text("confidence_grade").notNull().default("C"), // A | B | C
  quoteValidUntil: text("quote_valid_until"),
  isAiUnconfirmed: boolean("is_ai_unconfirmed").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  // parametric | manual | agent. Null on rows created before this column existed.
  origin: text("origin"),
}, (t) => [index("line_items_pursuit_idx").on(t.pursuitId)]);

export interface StoredToolCall {
  id: string;
  name: string;
  inputSummary: string;
  outputSummary: string;
  durationMs: number;
  status: "ok" | "error";
}

export const agentMessagesTable = pgTable("agent_messages", {
  id: serial("id").primaryKey(),
  pursuitId: integer("pursuit_id")
    .notNull()
    .references(() => pursuitsTable.id, { onDelete: "cascade" }),
  role: text("role").notNull(), // user | assistant
  content: text("content").notNull(),
  loadedSkills: jsonb("loaded_skills").$type<string[]>().notNull().default([]),
  attachments: jsonb("attachments")
    .$type<Array<{ label: string; url: string; fileType: string }>>()
    .notNull()
    .default([]),
  toolCalls: jsonb("tool_calls").$type<StoredToolCall[]>().notNull().default([]),
  latencyMs: integer("latency_ms"),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  estimatedCostUsd: doublePrecision("estimated_cost_usd"),
  smeGrade: text("sme_grade"), // pass | fail | null
  smeFailureMode: text("sme_failure_mode"),
  smeRationale: text("sme_rationale"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [index("messages_pursuit_idx").on(t.pursuitId, t.id)]);

export const reviewGatesTable = pgTable("review_gates", {
  id: serial("id").primaryKey(),
  pursuitId: integer("pursuit_id")
    .notNull()
    .references(() => pursuitsTable.id, { onDelete: "cascade" }),
  gateNumber: integer("gate_number").notNull(), // 0, 1, 2, 3
  title: text("title").notNull(),
  requiredSignoffs: jsonb("required_signoffs").$type<string[]>().notNull().default([]),
  status: text("status").notNull().default("pending"), // pending | approved | blocked
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at"),
  notes: text("notes"),
  estimateVersion: integer("estimate_version").notNull().default(1),
}, (t) => [index("gates_pursuit_idx").on(t.pursuitId, t.gateNumber)]);

export interface StoredAuditFinding {
  id: string;
  checkName: string;
  severity: "critical" | "warning" | "info";
  status: "pass" | "fail" | "overridden";
  message: string;
  owner: string;
  overrideReason: string | null;
  overriddenBy: string | null;
  overriddenAt: string | null;
  fingerprint?: string;
}

export const auditReportsTable = pgTable("audit_reports", {
  id: serial("id").primaryKey(),
  pursuitId: integer("pursuit_id")
    .notNull()
    .references(() => pursuitsTable.id, { onDelete: "cascade" }),
  runAt: timestamp("run_at").defaultNow().notNull(),
  primaryTotal: doublePrecision("primary_total").notNull(),
  independentAuditorTotal: doublePrecision("independent_auditor_total").notNull(),
  recalculationVariance: doublePrecision("recalculation_variance").notNull(),
  releaseBlocked: boolean("release_blocked").notNull().default(false),
  findings: jsonb("findings").$type<StoredAuditFinding[]>().notNull().default([]),
  estimateVersion: integer("estimate_version"),
}, (t) => [index("audit_reports_pursuit_idx").on(t.pursuitId, t.id)]);

export const skillFilesTable = pgTable("skill_files", {
  slug: text("slug").primaryKey(),
  agentCode: text("agent_code").notNull(),
  title: text("title").notNull(),
  category: text("category").notNull(), // harness | resolver | specialist | learning
  description: text("description").notNull(),
  content: text("content").notNull(),
  version: integer("version").notNull().default(1),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const memoryPagesTable = pgTable("memory_pages", {
  id: serial("id").primaryKey(),
  entityType: text("entity_type").notNull(), // pursuit | subcontractor | supplier | client | jurisdiction | wage_determination
  title: text("title").notNull(),
  aliases: jsonb("aliases").$type<string[]>().notNull().default([]),
  summary: text("summary").notNull(),
  timeline: jsonb("timeline").$type<string[]>().notNull().default([]),
  sourceRef: text("source_ref").notNull(),
  verifiedDate: text("verified_date").notNull(),
  contradictions: jsonb("contradictions").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const auditLogTable = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  pursuitId: integer("pursuit_id"),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  detail: text("detail").notNull(),
  prevHash: text("prev_hash").notNull(),
  entryHash: text("entry_hash").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [index("audit_log_entity_idx").on(t.entityType, t.id),
  index("audit_log_pursuit_idx").on(t.pursuitId, t.id)]);

export const backtestRecordsTable = pgTable("backtest_records", {
  id: serial("id").primaryKey(),
  projectName: text("project_name").notNull(),
  projectType: text("project_type").notNull(),
  locationState: text("location_state").notNull(),
  estimateClass: text("estimate_class").notNull(),
  referenceValue: doublePrecision("reference_value").notNull(),
  agentEstimate: doublePrecision("agent_estimate").notNull(),
  variancePct: doublePrecision("variance_pct").notNull(),
  indicativeLowPct: doublePrecision("indicative_low_pct").notNull(),
  indicativeHighPct: doublePrecision("indicative_high_pct").notNull(),
  passed: boolean("passed").notNull(),
  missedCriticalScope: integer("missed_critical_scope").notNull().default(0),
  datasetSplit: text("dataset_split").notNull().default("hillclimb"), // hillclimb | held_out
  datasetVersion: text("dataset_version").notNull().default("v1.0"),
  criticalErrorTriggered: boolean("critical_error_triggered").notNull().default(false),
  notes: text("notes"),
  lastRunAt: timestamp("last_run_at").defaultNow().notNull(),
});

export interface StoredEntitlement {
  system: string;
  accessLevel: "read" | "draft_write" | "human_only";
  scope: string;
}

export const productionReadinessTable = pgTable("production_readiness", {
  id: serial("id").primaryKey(),
  criteriaLocked: boolean("criteria_locked").notNull().default(false),
  lockedBy: text("locked_by"),
  lockedAt: timestamp("locked_at"),
  techOwner: text("tech_owner").notNull().default("Preconstruction Engineering Lead"),
  smeOwner: text("sme_owner").notNull().default("Tai Dunson (Chief Estimator)"),
  accuracyTargetClass45Pct: doublePrecision("accuracy_target_class45_pct").notNull().default(80.0),
  maxCriticalErrorsAllowed: integer("max_critical_errors_allowed").notNull().default(0),
  maxCostPerCaseUsd: doublePrecision("max_cost_per_case_usd").notNull().default(1.5),
  rollbackTrigger: text("rollback_trigger")
    .notNull()
    .default(
      "Revert skill or model release immediately if Held-Out pass rate drops below 80%, any A10 recalculation variance occurs, or a critical scope/regulatory error reaches Gate 2."
    ),
  rolloutPhase: text("rollout_phase").notNull().default("shadow_mode"), // prototype | shadow_mode | phased_pilot | live_sustain
  criticalErrorsList: jsonb("critical_errors_list")
    .$type<string[]>()
    .notNull()
    .default([
      "Agent attempts to release, sign, or submit a bid, GMP, or proposal.",
      "Unverified arithmetic enters the estimate outside the deterministic calculation engine.",
      "A10 separate-path recalculation variance >= $0.01 is bypassed without logged override.",
      "Client-confidential pricing or scope leaks across isolated pursuit workspaces.",
      "Federal Davis-Bacon / HUD trigger or OR/CA/WA sub-listing threshold is missed on a covered public bid.",
    ]),
  entitlements: jsonb("entitlements")
    .$type<StoredEntitlement[]>()
    .notNull()
    .default([
      {
        system: "Project Memory (Clients, Subs, Jurisdictions)",
        accessLevel: "read",
        scope: "Brain-First read lookup before any external search; firm-owned facts only",
      },
      {
        system: "A14 Federal & OR/CA/WA Regulatory Rules Table",
        accessLevel: "read",
        scope: "Deterministic lookup of wage triggers, sub-listing, BABA, and tax rules",
      },
      {
        system: "Pursuit Estimate Line Items & Workbooks",
        accessLevel: "draft_write",
        scope: "Proposes schema-validated draft items & exports draft .xlsx / Basis of Estimate",
      },
      {
        system: "Review Gates 0–3, Audit Overrides & Bid Release",
        accessLevel: "human_only",
        scope: "Strictly restricted to named Estimator of Record, Principal, and Legal Counsel",
      },
    ]),
});

export const shadowRunsTable = pgTable("shadow_runs", {
  id: serial("id").primaryKey(),
  pursuitId: integer("pursuit_id"),
  pursuitCode: text("pursuit_code").notNull(),
  pursuitName: text("pursuit_name").notNull(),
  humanEstimate: doublePrecision("human_estimate").notNull(),
  agentEstimate: doublePrecision("agent_estimate").notNull(),
  variancePct: doublePrecision("variance_pct").notNull(),
  smeRubricGrade: text("sme_rubric_grade").notNull(), // pass | needs_revision | fail
  smeNotes: text("sme_notes").notNull(),
  latencyMs: integer("latency_ms"),
  estimatedCostUsd: doublePrecision("estimated_cost_usd"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const firmSettingsTable = pgTable("firm_settings", {
  id: serial("id").primaryKey(),
  firmName: text("firm_name").notNull().default("Dunson Estimating & Preconstruction"),
  defaultProfile: text("default_profile").notNull().default("profile_a"),
  defaultOverheadPct: doublePrecision("default_overhead_pct").notNull().default(4.5),
  defaultMarginPct: doublePrecision("default_margin_pct").notNull().default(10.0),
  pricingDisplayMode: text("pricing_display_mode").notNull().default("margin"),
  defaultBondRatePct: doublePrecision("default_bond_rate_pct").notNull().default(1.0),
  defaultInsuranceRatePct: doublePrecision("default_insurance_rate_pct").notNull().default(1.2),
  defaultTaxRatePct: doublePrecision("default_tax_rate_pct").notNull().default(0.57),
  defaultEstimatorOfRecord: text("default_estimator_of_record").notNull().default("Tai Dunson"),
  defaultPrincipalApprover: text("default_principal_approver").notNull().default("Tai Dunson"),
  budgetPrincipalThreshold: doublePrecision("budget_principal_threshold").notNull().default(5000000),
  hardBidSecondReviewerThreshold: doublePrecision("hard_bid_second_reviewer_threshold").notNull().default(25000000),
  counselContact: text("counsel_contact").notNull().default("Pacific Construction Counsel LLP (Prevailing Wage & BABA)"),
  scheduledJobsEnabled: boolean("scheduled_jobs_enabled").notNull().default(false),
});

// Current and past versions of shared records (cost rates, bid sheets). The audit log
// records that a change happened; reads come from here.
export const recordRevisionsTable = pgTable("record_revisions", {
  id: serial("id").primaryKey(),
  entityType: text("entity_type").notNull(),
  recordKey: text("record_key").notNull(),
  pursuitId: integer("pursuit_id"),
  actor: text("actor").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  isCurrent: boolean("is_current").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  index("record_current_idx").on(t.entityType, t.isCurrent, t.pursuitId),
  index("record_key_idx").on(t.entityType, t.recordKey, t.id),
]);

export const appUsersTable = pgTable("app_users", {
  email: text("email").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull().default("estimator"), // principal | estimator | viewer
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const appMetaTable = pgTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
