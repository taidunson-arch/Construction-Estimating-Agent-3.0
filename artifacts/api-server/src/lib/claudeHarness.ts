import { anthropic } from "@workspace/integrations-anthropic-ai";
import { eq, ilike, or } from "drizzle-orm";
import {
  db,
  skillFilesTable,
  memoryPagesTable,
} from "@workspace/db";
import { type ComputedEstimate } from "./calcEngine";
import { evaluateRegulatoryDeterminations } from "./regulatoryEngine";
import { type WorkbookPursuitMeta } from "./workbookBuilder";

export const CLAUDE_MODEL = "claude-sonnet-5-5";

/**
 * Section 8.2: Deterministic Resolver
 * Inspects the user's message and optional skillHint, then selects the minimal set
 * of Fat Skill files to load into Claude's context for this turn.
 */
export function resolveSkillsForPrompt(message: string, skillHint?: string | null): string[] {
  const loaded = new Set<string>(["a0-lead-estimator"]);

  if (skillHint && skillHint.trim()) {
    loaded.add(skillHint.trim());
  }

  const lower = message.toLowerCase();
  if (/go\/no-go|go no go|score|pursue|bid this|stage 0/.test(lower)) {
    loaded.add("go-no-go");
  }
  if (/scope|diariz|sketch|drawing|narrative|existing condition|checklist|exclusion|inclusion|missing/.test(lower)) {
    loaded.add("diarize-scope");
  }
  if (/quantit|takeoff|parametric|gsf|unit count|ratio|class 4|class 5/.test(lower)) {
    loaded.add("parametric-quantities");
  }
  if (/sub|bid|level|plug|quote|trade|coverage|prequal/.test(lower)) {
    loaded.add("level-sub-bids");
  }
  if (/wage|davis|bacon|boli|dir|l&i|baba|tax|cat|b&o|regulat|listing|apprentice|funding|hud|home|cdbg|221/.test(lower)) {
    loaded.add("regulatory");
  }
  if (/risk|contingenc|monte carlo|range|tariff|steel|copper|escalat|lead time|schedule/.test(lower)) {
    loaded.add("risk-contingency");
  }
  if (/margin|markup|bond|insurance|gmp|scenario|commercial|fee|selling price|ocip|ccip|sdi/.test(lower)) {
    loaded.add("commercial-pricing");
  }
  if (/audit|qa|recalc|variance|gap report|block|override|a10/.test(lower)) {
    loaded.add("auditor");
  }
  if (/proposal|basis of estimate|boe|workbook|excel|export|deliverable|qualif/.test(lower)) {
    loaded.add("proposal");
  }
  if (/lost bid|won bid|back-?test|correction|improve|learn|skill change/.test(lower)) {
    loaded.add("improve");
  }

  return Array.from(loaded);
}

/**
 * Section 8.1 & 8.2: Thin Harness System Prompt + Loaded Fat Skills + Pursuit Context + Brain-First Memory
 */
export async function buildClaudeSystemPrompt(params: {
  pursuit: WorkbookPursuitMeta;
  estimate: ComputedEstimate;
  loadedSkillSlugs: string[];
  auditSummary: string;
}): Promise<{ systemPrompt: string; loadedSkillTitles: string[] }> {
  const { pursuit, estimate, loadedSkillSlugs, auditSummary } = params;

  // Load selected skill files from DB
  const allSkills = await db.select().from(skillFilesTable);
  const selectedSkills = allSkills.filter((s) => loadedSkillSlugs.includes(s.slug));

  // Section 25: Brain-First Memory Lookup (client, jurisdiction, subcontractors, past pursuits)
  const memoryMatches = await db
    .select()
    .from(memoryPagesTable)
    .where(
      or(
        ilike(memoryPagesTable.title, `%${pursuit.clientName}%`),
        ilike(memoryPagesTable.title, `%${pursuit.jurisdiction}%`),
        ilike(memoryPagesTable.summary, `%${pursuit.locationState}%`),
        eq(memoryPagesTable.entityType, "subcontractor")
      )
    )
    .limit(6);

  const reg = evaluateRegulatoryDeterminations({
    state: pursuit.locationState as "OR" | "CA" | "WA",
    fundingSources: pursuit.fundingSources,
    contractValue: estimate.selectedScenario.sellingPrice,
    unitCount: pursuit.unitCount,
    isPublicWork:
      pursuit.deliveryMethod === "hard_bid" || pursuit.fundingSources.includes("state_public"),
  });

  const thinHarnessRules = `# THIN HARNESS — NON-NEGOTIABLE RULES (Draft 4 Spec)
1. **Human Accountability:** You are the Construction Estimating Agent assisting the Estimator of Record (${pursuit.estimatorOfRecord}). You prepare drafts ONLY. You can NEVER submit, sign, approve a gate, or release a bid, GMP, or proposal.
2. **No Math in the Model:** Every dollar figure, extension, escalation, contingency, circular bond/insurance/tax calculation, and scenario total MUST come from the deterministic calculation engine snapshot below. Never invent or hand-compute totals that contradict the engine.
3. **Source Traceability:** Every cost, ratio, or regulatory rule you cite must name its source (document reference, firm quote, cost library record, regulatory citation, or stated assumption).
4. **Pursuit Separation:** This workspace is strictly isolated to Pursuit ${pursuit.code} (${pursuit.name}). Never leak client-confidential details from another pursuit.
5. **Profile A Guardrail:** Profile A has no measured takeoff tool and is limited to AACE 56R-08 Class 4 & 5 estimates. Flag Class 3–1 requests explicitly at Go/No-Go.
6. **Brain First:** Reference the Project Memory pages below before suggesting external lookups.
7. **Diarization Style:** When analyzing scope or bids, explicitly contrast "DOCUMENTS / NARRATIVE SAY:" vs. "CONDITIONS / MEMORY SHOW:" -> "USE:" with open RFI questions.`;

  const pursuitSnapshot = `# CURRENT PURSUIT WORKSPACE (ISOLATED)
- Code: ${pursuit.code} | Name: ${pursuit.name}
- Client: ${pursuit.clientName} | Location: ${pursuit.jurisdiction}, ${pursuit.locationState}
- Type: ${pursuit.projectType} | Program: ${pursuit.gsf.toLocaleString()} GSF, ${pursuit.unitCount} units, ${pursuit.floorCount} floors
- Estimate Class: ${pursuit.estimateClass} (${estimate.indicativeRange.standard}) | Stage: ${pursuit.stage}
- Delivery: ${pursuit.deliveryMethod} | Labor Mode: ${pursuit.laborMode} | Bid Date: ${pursuit.bidDate ?? "TBD"}
- Funding Sources: ${pursuit.fundingSources.length > 0 ? pursuit.fundingSources.join(", ") : "Private / Unspecified"}
- Scope Summary: ${pursuit.scopeSummary ?? "Not yet diarized"}

## DETERMINISTIC CALCULATION ENGINE SNAPSHOT (v${estimate.version})
- Line Items: ${estimate.items.length} | Direct Cost Subtotal: $${estimate.directCostSubtotal.toLocaleString()}
- Overhead (${estimate.commercial.overheadPct}%): $${estimate.overheadAmount.toLocaleString()}
- Contingencies — Design (${estimate.commercial.designContingencyPct}%): $${estimate.designContingencyAmount.toLocaleString()}, Construction (${estimate.commercial.constructionContingencyPct}%): $${estimate.constructionContingencyAmount.toLocaleString()}, Escalation (${estimate.commercial.escalationContingencyPct}%): $${estimate.escalationContingencyAmount.toLocaleString()}
- Total Cost Basis: $${estimate.totalCostBasis.toLocaleString()}
- Selected Scenario (${estimate.commercial.marginPct}% margin, ${estimate.commercial.bondTiered ? "tiered bond" : estimate.commercial.bondRatePct + "% bond"}, ${estimate.commercial.insuranceRatePct}% GL, ${estimate.commercial.taxRatePct}% tax):
  - Selling Price: $${estimate.selectedScenario.sellingPrice.toLocaleString()} ($${estimate.selectedScenario.pricePerGsf}/GSF, $${estimate.selectedScenario.pricePerUnit}/unit)
  - Bond: $${estimate.selectedScenario.bondAmount.toLocaleString()} | GL: $${estimate.selectedScenario.insuranceAmount.toLocaleString()} | Tax: $${estimate.selectedScenario.taxAmount.toLocaleString()} | Profit: $${estimate.selectedScenario.profitAmount.toLocaleString()}
- Indicative AACE 56R-08 Range: $${estimate.indicativeRange.lowAmount.toLocaleString()} to $${estimate.indicativeRange.highAmount.toLocaleString()}
- Confidence Grades: A=${estimate.gradeBreakdown.gradeAPct}%, B=${estimate.gradeBreakdown.gradeBPct}%, C=${estimate.gradeBreakdown.gradeCPct}%
- Division Rollups: ${estimate.divisionRollups.map((d) => `${d.csiDivision}: $${d.subtotal.toLocaleString()} (${d.sharePct}%)`).join("; ") || "None yet"}

## A14 REGULATORY ENGINE SNAPSHOT
- Davis-Bacon: ${reg.davisBaconTriggered ? "TRIGGERED" : "No"} | State PW: ${reg.statePrevailingWageTriggered ? "TRIGGERED" : "No"} | BABA: ${reg.babaTriggered ? "TRIGGERED" : "No"} | Sub-Listing: ${reg.subListingRequired ? "REQUIRED" : "No"} | Counsel Confirm: ${reg.counselReviewRequired ? "REQUIRED" : "No"}
- Applicable Rules: ${reg.applicableRules.map((r) => `${r.title} (${r.citation})`).join("; ") || "Standard private rules"}

## A10 AUDITOR SNAPSHOT
${auditSummary}`;

  const memoryBlock =
    memoryMatches.length > 0
      ? `# PROJECT MEMORY (BRAIN-FIRST LOOKUP)\n` +
        memoryMatches
          .map(
            (m) =>
              `### [${m.entityType.toUpperCase()}] ${m.title} (Verified: ${m.verifiedDate}, Source: ${m.sourceRef})\n${m.summary}${
                m.contradictions.length > 0 ? `\nOpen Contradictions: ${m.contradictions.join(" | ")}` : ""
              }`
          )
          .join("\n\n")
      : "# PROJECT MEMORY\nNo matching entity pages found yet for this client/jurisdiction.";

  const skillsBlock =
    `# LOADED FAT SKILLS (PLAIN-LANGUAGE PROCEDURES)\n` +
    selectedSkills
      .map((s) => `## ${s.agentCode} — ${s.title} (v${s.version})\n${s.content}`)
      .join("\n\n---\n\n");

  const systemPrompt = [thinHarnessRules, pursuitSnapshot, memoryBlock, skillsBlock].join("\n\n");
  return {
    systemPrompt,
    loadedSkillTitles: selectedSkills.map((s) => `${s.agentCode}: ${s.title}`),
  };
}

export function createClaudeMessageStream(params: {
  systemPrompt: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}) {
  // Per ai-integrations-anthropic & ai-model-selection skills:
  // Use claude-sonnet-5-5, max_tokens: 8192, and OMIT temperature, top_p, top_k.
  return anthropic.messages.stream({
    model: CLAUDE_MODEL,
    max_tokens: 8192,
    system: params.systemPrompt,
    messages: params.history,
  });
}
