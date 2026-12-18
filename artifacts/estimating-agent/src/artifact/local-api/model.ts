/** Row shapes and defaults mirroring lib/db/src/schema/estimating.ts. */
import type { CalcLineItemInput, CommercialParams } from "../../../../api-server/src/lib/calcEngine";
import type { StoredAuditFinding, StoredToolCall, StoredEntitlement } from "../../../../api-server/src/lib/types";

export interface PursuitRow {
  id: number;
  code: string;
  name: string;
  clientName: string;
  projectType: string;
  locationState: string;
  jurisdiction: string;
  gsf: number;
  unitCount: number;
  floorCount: number;
  estimateClass: string;
  deliveryMethod: string;
  fundingSources: string[];
  laborMode: string;
  stage: number;
  estimatorOfRecord: string;
  principalApprover: string;
  bidDate: string | null;
  goNoGoDecision: string;
  goNoGoScore: number | null;
  scopeSummary: string | null;
  status: string;
  estimateVersion: number;
  overheadPct: number;
  marginPct: number;
  bondRatePct: number;
  bondTiered: boolean;
  insuranceRatePct: number;
  taxRatePct: number;
  designContingencyPct: number;
  constructionContingencyPct: number;
  escalationContingencyPct: number;
  ownerContingencyPct: number;
  gmpMode: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LineItemRow {
  id: number;
  pursuitId: number;
  csiDivision: string;
  csiCode: string;
  description: string;
  quantity: number;
  unit: string;
  unitCost: number;
  laborRateOpenShop: number | null;
  laborRatePrevailing: number | null;
  escalationPct: number;
  sourceRef: string;
  confidenceGrade: string;
  quoteValidUntil: string | null;
  isAiUnconfirmed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AgentMessageRow {
  id: number;
  pursuitId: number;
  role: string;
  content: string;
  loadedSkills: string[];
  attachments: Array<{ label: string; url: string; fileType: string }>;
  toolCalls: StoredToolCall[];
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostUsd: number | null;
  smeGrade: string | null;
  smeFailureMode: string | null;
  smeRationale: string | null;
  createdAt: string;
}

export interface ReviewGateRow {
  id: number;
  pursuitId: number;
  gateNumber: number;
  title: string;
  requiredSignoffs: string[];
  status: string;
  approvedBy: string | null;
  approvedAt: string | null;
  notes: string | null;
  estimateVersion: number;
}

export interface AuditReportRow {
  id: number;
  pursuitId: number;
  runAt: string;
  primaryTotal: number;
  independentAuditorTotal: number;
  recalculationVariance: number;
  releaseBlocked: boolean;
  findings: StoredAuditFinding[];
}

export interface SkillFileRow {
  slug: string;
  agentCode: string;
  title: string;
  category: string;
  description: string;
  content: string;
  version: number;
  updatedAt: string;
}

export interface MemoryPageRow {
  id: number;
  entityType: string;
  title: string;
  aliases: string[];
  summary: string;
  timeline: string[];
  sourceRef: string;
  verifiedDate: string;
  contradictions: string[];
  updatedAt: string;
}

export interface BacktestRow {
  id: number;
  projectName: string;
  projectType: string;
  locationState: string;
  estimateClass: string;
  referenceValue: number;
  agentEstimate: number;
  variancePct: number;
  indicativeLowPct: number;
  indicativeHighPct: number;
  passed: boolean;
  missedCriticalScope: number;
  datasetSplit: string;
  datasetVersion: string;
  criticalErrorTriggered: boolean;
  notes: string | null;
  lastRunAt: string;
}

export interface ReadinessRow {
  id: number;
  criteriaLocked: boolean;
  lockedBy: string | null;
  lockedAt: string | null;
  techOwner: string;
  smeOwner: string;
  accuracyTargetClass45Pct: number;
  maxCriticalErrorsAllowed: number;
  maxCostPerCaseUsd: number;
  rollbackTrigger: string;
  rolloutPhase: string;
  criticalErrorsList: string[];
  entitlements: StoredEntitlement[];
}

export interface ShadowRunRow {
  id: number;
  pursuitId: number | null;
  pursuitCode: string;
  pursuitName: string;
  humanEstimate: number;
  agentEstimate: number;
  variancePct: number;
  smeRubricGrade: string;
  smeNotes: string;
  latencyMs: number;
  estimatedCostUsd: number;
  createdAt: string;
}

export interface FirmSettingsRow {
  id: number;
  firmName: string;
  defaultProfile: string;
  defaultOverheadPct: number;
  defaultMarginPct: number;
  pricingDisplayMode: string;
  defaultBondRatePct: number;
  defaultInsuranceRatePct: number;
  defaultTaxRatePct: number;
  defaultEstimatorOfRecord: string;
  defaultPrincipalApprover: string;
  budgetPrincipalThreshold: number;
  hardBidSecondReviewerThreshold: number;
  counselContact: string;
  scheduledJobsEnabled: boolean;
}

export const DEFAULT_FIRM_SETTINGS: Omit<FirmSettingsRow, "id"> = {
  firmName: "Dunson Estimating & Preconstruction",
  defaultProfile: "profile_a",
  defaultOverheadPct: 4.5,
  defaultMarginPct: 10.0,
  pricingDisplayMode: "margin",
  defaultBondRatePct: 1.0,
  defaultInsuranceRatePct: 1.2,
  defaultTaxRatePct: 0.57,
  defaultEstimatorOfRecord: "Tai Dunson",
  defaultPrincipalApprover: "Tai Dunson",
  budgetPrincipalThreshold: 5000000,
  hardBidSecondReviewerThreshold: 25000000,
  counselContact: "Pacific Construction Counsel LLP (Prevailing Wage & BABA)",
  scheduledJobsEnabled: false,
};

export const DEFAULT_READINESS: Omit<ReadinessRow, "id"> = {
  criteriaLocked: false,
  lockedBy: null,
  lockedAt: null,
  techOwner: "Preconstruction Engineering Lead",
  smeOwner: "Tai Dunson (Chief Estimator)",
  accuracyTargetClass45Pct: 80.0,
  maxCriticalErrorsAllowed: 0,
  maxCostPerCaseUsd: 1.5,
  rollbackTrigger:
    "Revert skill or model release immediately if Held-Out pass rate drops below 80%, any A10 recalculation variance occurs, or a critical scope/regulatory error reaches Gate 2.",
  rolloutPhase: "shadow_mode",
  criticalErrorsList: [
    "Agent attempts to release, sign, or submit a bid, GMP, or proposal.",
    "Unverified arithmetic enters the estimate outside the deterministic calculation engine.",
    "A10 separate-path recalculation variance >= $0.01 is bypassed without logged override.",
    "Client-confidential pricing or scope leaks across isolated pursuit workspaces.",
    "Federal Davis-Bacon / HUD trigger or OR/CA/WA sub-listing threshold is missed on a covered public bid.",
  ],
  entitlements: [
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
  ],
};

export const PURSUIT_DEFAULTS = {
  unitCount: 0,
  floorCount: 1,
  estimateClass: "class_4",
  deliveryMethod: "budget",
  fundingSources: [] as string[],
  laborMode: "both",
  stage: 0,
  principalApprover: "Tai Dunson",
  bidDate: null as string | null,
  goNoGoDecision: "pending",
  goNoGoScore: null as number | null,
  scopeSummary: null as string | null,
  status: "active",
  estimateVersion: 1,
  overheadPct: 4.5,
  marginPct: 10.0,
  bondRatePct: 1.0,
  bondTiered: false,
  insuranceRatePct: 1.2,
  taxRatePct: 0.57,
  designContingencyPct: 7.5,
  constructionContingencyPct: 5.0,
  escalationContingencyPct: 3.5,
  ownerContingencyPct: 0.0,
  gmpMode: false,
};

export function extractCommercial(p: PursuitRow): CommercialParams {
  return {
    overheadPct: p.overheadPct,
    marginPct: p.marginPct,
    bondRatePct: p.bondRatePct,
    bondTiered: p.bondTiered,
    insuranceRatePct: p.insuranceRatePct,
    taxRatePct: p.taxRatePct,
    designContingencyPct: p.designContingencyPct,
    constructionContingencyPct: p.constructionContingencyPct,
    escalationContingencyPct: p.escalationContingencyPct,
    ownerContingencyPct: p.ownerContingencyPct,
    gmpMode: p.gmpMode,
  };
}

export function mapRawItems(rows: LineItemRow[]): CalcLineItemInput[] {
  return rows.map((r) => ({
    id: r.id,
    pursuitId: r.pursuitId,
    csiDivision: r.csiDivision,
    csiCode: r.csiCode,
    description: r.description,
    quantity: r.quantity,
    unit: r.unit,
    unitCost: r.unitCost,
    laborRateOpenShop: r.laborRateOpenShop ?? null,
    laborRatePrevailing: r.laborRatePrevailing ?? null,
    escalationPct: r.escalationPct,
    sourceRef: r.sourceRef,
    confidenceGrade: (r.confidenceGrade as "A" | "B" | "C") || "C",
    quoteValidUntil: r.quoteValidUntil ?? null,
    isAiUnconfirmed: r.isAiUnconfirmed,
  }));
}
