export type Chapter = {
  id: string;
  group: string;
  title: string;
  intro: string;
  steps: [string, string][];
  note?: string;
  prompt?: string;
  link?: [string, string];
  tab?: "estimate" | "commercial" | "audit" | "gates";
};
const start = "Getting started",
  work = "Build an estimate",
  review = "Review & deliver",
  manage = "Manage the agent",
  help = "Reference";
export const chapters: Chapter[] = [
  {
    id: "welcome",
    group: start,
    title: "Your first estimate",
    intro:
      "Follow a pursuit from the first scope notes to a draft ready for human review. Start here for a quick tour, then use the chapters for detailed instructions.",
    link: ["/", "Overview"],
    steps: [
      [
        "Choose a practice project",
        "Open Overview. A pursuit is one bid opportunity, with its own estimate, conversation and reviews. Use a training pursuit, not an active bid, when experimenting.",
      ],
      [
        "Confirm the scope",
        "Check location, building area, funding and bid date. Ask Claude to list missing information. Resolve the go/no-go decision and review scope before pricing.",
      ],
      [
        "Build the draft",
        "In Estimate, add sourced lines or generate early quantities. In Commercial, check markups and contingencies against the project requirements.",
      ],
      [
        "Verify before sharing",
        "Run A10 Auditor, resolve findings and review the current estimate with the named decision makers. Download the workbook and Basis of Estimate for review.",
      ],
    ],
    note: "Checking a step only tracks your reading on this device. It never edits a pursuit, signs a gate or sends a bid.",
  },
  {
    id: "overview",
    group: start,
    title: "Navigate Overview",
    intro:
      "Use the dashboard to find the next bid and see where a decision is waiting.",
    link: ["/", "Overview"],
    steps: [
      [
        "Read the four totals",
        "Active pipeline value adds the selected selling prices of active pursuits. Active pursuits counts those projects. Back-test accuracy is a pass rate, not a forecast of cost accuracy. Pending review gates counts outstanding decisions.",
      ],
      [
        "Inspect the charts",
        "Hover over a scheduled date for the total due then. The curve groups current values by bid date, not historical growth. Undated jobs are excluded. The project type chart includes all active jobs.",
      ],
      [
        "Find a pursuit",
        "Search by code, name, client or jurisdiction. The status pills and state filter narrow Recent pursuits, not the dashboard totals. Choose All and All states to find a closed job. Select a row to open it.",
      ],
      [
        "Check priorities",
        "Upcoming bid deadlines shows up to five upcoming active bids. Select a deadline or use the Claude shortcut to open the next pursuit. Stage breakdown and Recent audit activity show progress and logged changes.",
      ],
    ],
    note: "Use Archived in the pursuit status menu to keep a record. The trash icon on Overview opens a deletion confirmation. Deleting removes the workspace, not just the row.",
  },
  {
    id: "defaults",
    group: start,
    title: "Set firm defaults",
    intro:
      "Set up the firm before opening a new pursuit. Existing estimates keep their own commercial inputs.",
    link: ["/settings", "Firm Settings"],
    steps: [
      [
        "Confirm identity",
        "In Firm identity, check the organization and default profile. Profile A targets 25,000–300,000 gross square feet in Oregon, California and Washington.",
      ],
      [
        "Review pricing defaults",
        "Check overhead, margin, bond, insurance and pricing display against firm policy. Enter percentages as numbers: 5 means 5%.",
      ],
      [
        "Set sign-off authority",
        "Check the default names in Sign-off authority. Select Save changes. When you create the next pursuit, verify its defaults before relying on them.",
      ],
    ],
    note: "A prefilled name is not authorization. Confirm the actual approver for each pursuit.",
  },
  {
    id: "intake",
    group: start,
    title: "Create a pursuit",
    intro:
      "Gather the invitation to bid, client, scope narrative, building geometry, funding sources and bid deadline.",
    link: ["/", "Overview"],
    steps: [
      [
        "Choose New pursuit",
        "Enter the project name, client, project type, state and jurisdiction. For practice, use a clearly labeled training name and nonconfidential inputs.",
      ],
      [
        "Enter building geometry",
        "Use gross square feet (GSF), not rentable area. Enter units and floors. For example, a training case could be 60,000 GSF, 64 units and four floors.",
      ],
      [
        "Choose class and delivery",
        "Use Class 5 for an early concept and Class 4 for a more developed scope. For Class 3 or better, supply measured quantities or subcontractor pricing. Select delivery method and labor basis.",
      ],
      [
        "Identify responsibility",
        "Set bid date, estimator of record and principal approver. Separate funding sources with commas. Put exclusions, conflicts and unknowns in Scope summary.",
      ],
      [
        "Open workspace",
        "Select Open workspace. Verify the new code, class and project details. Use the decision, class and status menus to maintain the record. Record Gate 0 separately in Review Gates.",
      ],
    ],
    prompt:
      "Review this pursuit for a go/no-go meeting. List scope conflicts, missing inputs, bid risks and questions for the principal. Do not change the estimate.",
  },
  {
    id: "claude",
    group: work,
    title: "Work with Claude",
    intro:
      "Brief the lead estimator in the pursuit workspace. Give it one task, name the evidence to use and say what it should leave unchanged.",
    tab: "estimate",
    steps: [
      [
        "Check the project code",
        "Confirm the workspace and estimate version. Provide relevant excerpts in the chat; do not assume Claude has read drawings or files outside the workspace.",
      ],
      [
        "Send a focused instruction",
        "Paste a prompt below or write your own. Enter sends; Shift + Enter adds a line. The square stop control interrupts streaming, but does not undo actions already taken.",
      ],
      [
        "Inspect Agent trace",
        "Expand the trace under a tool-assisted answer. Review tool inputs and outputs, elapsed time, token counts and estimated cost where available. A missing trace is not proof that a calculation ran.",
      ],
      [
        "Verify the result",
        "Check cited memory, regulatory flags and proposed values against current documents. Inspect Estimate for AI-unconfirmed lines. Use the calculation engine and A10 rather than copying arithmetic from chat.",
      ],
    ],
    prompt:
      "Review this scope for missing CSI divisions. For each gap, give the source, affected trade and one RFI question. Flag assumptions separately. Do not add lines or change pricing.",
    note: "Claude prepares drafts. Only authorized people can decide whether to approve, sign or release a bid.",
  },
  {
    id: "memory",
    group: work,
    title: "Use Project Memory",
    intro:
      "Keep reusable information about subcontractors, suppliers, clients, jurisdictions and wage decisions separate from job-specific assumptions.",
    link: ["/memory", "Project Memory"],
    steps: [
      [
        "Check for an existing page",
        "Search the title, aliases and summary. Use the pencil to update a match rather than creating a duplicate.",
      ],
      [
        "Document the evidence",
        "Select New page for a new entity. Choose its type carefully; it cannot be changed when editing. Add a title, comma-separated aliases and a short summary.",
      ],
      [
        "Keep conflicting sources visible",
        "Use one event per line in Timeline and one unresolved issue per line in Contradictions. Enter the source reference and verified date, then Save page.",
      ],
      [
        "Check before reuse",
        "Find the saved page again. Reconfirm old exclusions with the bidder. Use the trash action only for records the firm has agreed to remove.",
      ],
    ],
    prompt:
      "Look up the subcontractor named in my scope notes. Summarize previous exclusions, sources and verification dates. Flag any unresolved contradictions.",
    note: "Memory is shared reference material. Do not paste restricted client pricing into a reusable page.",
  },
  {
    id: "rules",
    group: work,
    title: "Check regulatory triggers",
    intro:
      "Screen funding, wage and sourcing requirements before Gate 1. Use the pursuit’s actual funding terms, not just the client name.",
    link: ["/regulatory", "Regulatory"],
    steps: [
      [
        "Set the inputs",
        "In Pursuit evaluator select OR, WA or CA. Enter each funding source separated by commas, contract value in dollars and unit count. Recheck these inputs for each project.",
      ],
      [
        "Select Evaluate",
        "Review Determination and its timestamp. Look for federal and state wage requirements, domestic sourcing obligations and subcontractor listing rules.",
      ],
      [
        "Verify applicability",
        "Filter the Rules register by jurisdiction. Compare each flag with bid documents and current official requirements. Refer disputed interpretations to the compliance lead.",
      ],
      [
        "Carry the result into the draft",
        "Document unresolved questions, confirm labor assumptions and add any required sourced allowances to Estimate. Repeat the check after funding or scope changes.",
      ],
    ],
    note: "The evaluator is a screening tool. A missing flag is not a waiver, and an evaluation does not automatically reprice your lines.",
  },
  {
    id: "estimate",
    group: work,
    title: "Generate early quantities",
    intro:
      "Use the parametric generator to draft Class 4 or 5 quantities from building size and type. It does not measure drawings.",
    tab: "estimate",
    steps: [
      [
        "Check existing work",
        "In 01 Estimate, inspect Line items. Download the current Workbook .xlsx before changing an existing estimate. The workbook is a reference copy, not an automatic restore point.",
      ],
      [
        "Open Parametric",
        "Choose Parametric or Run generator. Enter the escalation horizon in months. Confirm the project geometry and labor basis before continuing.",
      ],
      [
        "Decide whether to replace",
        "Replace existing line items starts checked. Turn it off to append rather than replace. Appending can duplicate scope, so compare existing divisions first. Select Generate only when ready.",
      ],
      [
        "Inspect the result",
        "Check the CSI division rollup, direct cost subtotal and AACE indicative range. Select a division to filter lines; select it again to clear. Generated lines start as grade C and AI unconfirmed.",
      ],
    ],
    note: "Replacing lines removes the prior items, including manually entered quotes. Cancel if you are not sure which version should be kept.",
  },
  {
    id: "lines",
    group: work,
    title: "Price and verify line items",
    intro:
      "Give each cost a unit, a traceable source and a confidence grade. Keep unknown quantities distinct from firm quotes.",
    tab: "estimate",
    steps: [
      [
        "Choose + Line or the pencil",
        "Enter the CSI division, code and scope description. Match the quantity unit to the price unit. For example, use SF for both area and price per square foot.",
      ],
      [
        "Check Extended (preview)",
        "Enter quantity, unit cost in dollars and escalation percentage. Avoid adding escalation again if a quote already includes it.",
      ],
      [
        "Cite the source",
        "Record the bidder or drawing, revision and date. Add Quote valid until when applicable. Grade A means firm quote, B historical or adjusted, C parametric or assumed.",
      ],
      [
        "Confirm only after review",
        "Compare quantities, exclusions and rates with the evidence before clearing the AI-generated checkbox. Select Add line or Save changes. Verify the rollup and rerun A10 after edits.",
      ],
    ],
    note: "The line-item trash action removes a line immediately. Use the pencil to correct it instead.",
  },
  {
    id: "commercial",
    group: work,
    title: "Compare commercial scenarios",
    intro:
      "Move from direct cost to selling price in 02 Commercial. Compare alternatives on the same scope and cost basis.",
    tab: "commercial",
    steps: [
      [
        "Check commercial inputs",
        "Review overhead, margin, bond rate, general liability insurance and applicable gross receipts tax. Confirm the tiered bond schedule and GMP mode against contract terms.",
      ],
      [
        "Separate contingencies",
        "Assign allowances to design development, construction risk, escalation and owner changes. Do not count a risk already priced in a trade line twice.",
      ],
      [
        "Save and compare",
        "Select Save and wait for the solver. Check Cost basis build-up first, then compare margin scenarios. Selling-price-based charges are recalculated together, not simple additions to direct cost.",
      ],
      [
        "Document the decision",
        "Check the selected price and margin with the principal. Record rationale for Gate 2 and rerun the audit on the saved inputs.",
      ],
    ],
    prompt:
      "Explain the saved commercial scenarios using the commercial solver. Identify which charges depend on selling price and list assumptions to confirm before Gate 2.",
  },
  {
    id: "auditor",
    group: review,
    title: "Run the A10 audit",
    intro:
      "A10 independently recalculates the estimate. Always run a fresh audit after changing line items or commercial inputs.",
    tab: "audit",
    steps: [
      [
        "Select 03 A10 Auditor",
        "Choose Run A10 audit. Wait for a new report. A blank report or zero amounts before a run do not establish that the estimate passed.",
      ],
      [
        "Compare the totals",
        "Check Primary engine, A10 independent path and Variance. Investigate any one-cent or larger discrepancy. A zero variance only confirms arithmetic agreement.",
      ],
      [
        "Resolve findings",
        "Read the Gap report findings. Correct missing scope, stale quotes and unconfirmed assumptions at the source. Run A10 again and verify critical failures are resolved.",
      ],
      [
        "Handle exceptions explicitly",
        "For a permitted exception only, an authorized human may select Override on a failed finding. Enter the approver and a written reason with evidence. Check the log and recheck the release status.",
      ],
    ],
    note: "Do not use an override to force totals to match. Stop release if a discrepancy or critical risk remains unexplained.",
  },
  {
    id: "gates",
    group: review,
    title: "Record human sign-offs",
    intro:
      "In 04 Review Gates, compare the displayed estimate version with the version the team reviewed. Work through the four decisions in order.",
    tab: "gates",
    steps: [
      [
        "Gate 0 · Go / No-Go",
        "The principal confirms the pursuit decision. Check resources, deadline, delivery risk and unresolved client conditions before proceeding.",
      ],
      [
        "Gate 1 · Scope and regulatory basis",
        "The estimator of record verifies inclusions, exclusions, schedule assumptions, labor basis and applicable rules. Document outstanding RFIs.",
      ],
      [
        "Gate 2 · Pricing and risk",
        "Obtain estimator and principal agreement on quote coverage, contingencies, commercial terms and the proposed selling price.",
      ],
      [
        "Gate 3 · Release review",
        "Confirm a current A10 report and resolve blockers. Have the estimator and principal review the final package and document the release decision.",
      ],
      [
        "Record each decision",
        "For each authorized gate, choose Record sign-off. Verify Approver name and Role, add Notes identifying the version and supporting approvals, then confirm. Review the status and audit log.",
      ],
    ],
    note: "A gate record can show approved after one entry. Gather every required approval separately. Reconfirm after changes. Recording a sign-off does not transmit a bid.",
  },
  {
    id: "exports",
    group: review,
    title: "Export the review package",
    intro:
      "Download both files from the pursuit header. Keep a dated copy of each reviewed version.",
    tab: "estimate",
    steps: [
      [
        "Check the latest saved version",
        "Finish edits and verify the pursuit code, scope, commercial inputs and audit results. Identify any remaining draft assumptions.",
      ],
      [
        "Download Workbook .xlsx",
        "Open it in a spreadsheet application. Compare totals, division pricing, contingencies and the selected selling price with the workspace.",
      ],
      [
        "Download Basis of Estimate .md",
        "Open the Markdown file in a text editor. Review project details, assumptions, exclusions and qualifications. Reconcile it with the workbook.",
      ],
      [
        "Package for the right audience",
        "Name both files with the pursuit code, version and date. Mark drafts clearly and follow firm policy for internal review and external distribution.",
      ],
    ],
    note: "Exports are available for review. A successful download is not release authorization.",
  },
  {
    id: "feedback",
    group: manage,
    title: "Grade Claude responses",
    intro:
      "Subject matter experts (SMEs) can give feedback on individual assistant messages. This grades the answer, not the bid.",
    tab: "estimate",
    steps: [
      [
        "Review the trace",
        "Compare the answer with source documents, the current estimate and any tool results. Check which evidence was missing when the answer was generated.",
      ],
      [
        "Open SME review",
        "Enter the reviewer name. Choose Pass or Fail. For a failure, choose the closest failure mode and explain what happened, what was expected and why it matters.",
      ],
      [
        "Choose whether to promote",
        "Promote to golden eval set adds a training example to the evaluation records. Leave it off for routine feedback. Select Record and confirm the displayed grade.",
      ],
      [
        "Look for patterns",
        "Open Audit & Back-Test to review failure clusters, latency and estimated cost per turn. A single bad response may point to a missing source rather than a faulty rule.",
      ],
    ],
    note: "Promoted examples use illustrative pricing derived from building area and the grade. Do not treat these amounts as verified historical project costs.",
  },
  {
    id: "skills",
    group: manage,
    title: "Update a skill",
    intro:
      "Skills are shared instructions for the agent. A change can affect future responses across pursuits.",
    link: ["/skills", "Skills"],
    steps: [
      [
        "Choose a skill",
        "Select the relevant playbook in Skill index. Check the version, purpose and existing instructions. Copy the current text before editing.",
      ],
      [
        "Make the change testable",
        "Edit the Markdown. State the trigger, the required action and evidence. For example: “When a quote excludes firestopping, flag the gap and request a separate price.”",
      ],
      [
        "Record the change",
        "Fill Updated by and Change note, then save the new version. Revert discards unsaved edits only. To restore older wording, save the previous text as a new version.",
      ],
      [
        "Test with a known case",
        "Repeat the same prompt on a training pursuit and compare the trace with the expected result. Check other project types for unintended effects.",
      ],
    ],
  },
  {
    id: "backtests",
    group: manage,
    title: "Read audit logs and back-tests",
    intro:
      "Use Audit & Back-Test to investigate changes and recurring errors. For one estimate’s arithmetic, use its A10 Auditor tab instead.",
    link: ["/audit", "Audit & Back-Test"],
    steps: [
      [
        "Trace an action",
        "Filter the log by pursuit. Match actor, time and detail to the change. A valid hash chain checks record integrity, not the correctness of a decision. Escalate any broken chain.",
      ],
      [
        "Read the Golden dataset",
        "Check dataset version, sample sizes and failed cases. Hillclimb examples guide improvements. Reserve held-out examples for independent checks. Compare both pass rates to the criterion.",
      ],
      [
        "Interpret Re-run carefully",
        "Re-run refreshes the summary and timestamps of stored cases. It does not regenerate each estimate from project documents. Validate a new skill separately against independently priced examples.",
      ],
      [
        "Review proposed fixes",
        "Choose a failure mode and Analyze & propose skill patch. Verify the cause, proposed rule and target skill against the actual cases. Append rule to skill changes shared instructions; use it only after review.",
      ],
    ],
    note: "Failure analysis can include failed held-out records. Do not claim an independent benchmark without checking that the test cases were excluded from tuning.",
  },
  {
    id: "shadow",
    group: manage,
    title: "Run a shadow comparison",
    intro:
      "Readiness & Shadow compares independent human and agent estimates before wider use. The human estimate remains the decision basis.",
    link: ["/readiness", "Readiness & Shadow"],
    steps: [
      [
        "Agree on acceptance criteria",
        "Review the rollout phase, tech and SME owners, accuracy target, critical error limit, cost limit and rollback trigger. Only an authorized owner should Unlock, edit and Save & lock. Save draft keeps the criteria open.",
      ],
      [
        "Prepare comparable estimates",
        "Give both reviewers the same scope, date and cost basis. Keep the human price independent. Check critical errors and the entitlements matrix for actions that require human authority.",
      ],
      [
        "Choose Log shadow run",
        "Link an existing pursuit or supply its code and name. Enter both positive dollar amounts. Variance is the difference from the human estimate divided by that human estimate. Positive means the agent is higher.",
      ],
      [
        "Grade and document",
        "Select Pass, Needs revision or Fail. Add specific SME notes and select Log run. Check the new entry and pass rate. Review exceptions with both owners before advancing the phase.",
      ],
    ],
    note: "The readiness banner is not deployment approval. Check sample size, critical errors and actual costs independently. Demo runs and preset cost or latency values are not production evidence.",
  },
  {
    id: "trouble",
    group: help,
    title: "Troubleshoot common issues",
    intro:
      "Start with the symptom. Before retrying an action, check whether the original change already took effect.",
    steps: [
      [
        "Open workspace is disabled",
        "Enter a project name, client, estimator of record and at least 1,000 GSF. Confirm jurisdiction and other required fields. This form minimum is not the recommended Profile A range.",
      ],
      [
        "A project or line is missing",
        "Clear search, choose All and All states, and check the pursuit code. In Estimate, click the selected CSI division again to remove the filter. Check the audit log before recreating anything.",
      ],
      [
        "A bid is missing from the chart",
        "Check that the pursuit is active and has a bid date. The deadline list only shows the next five upcoming active bids.",
      ],
      [
        "Chat stops or returns an error",
        "Check Engine online and your connection. Save the prompt and inspect the latest chat, lines and audit log before retrying. If it persists, report the pursuit code, time and error without confidential pricing.",
      ],
      [
        "Gate 3 remains blocked",
        "Rerun A10 after saving corrections. Review critical failures and verify the version. Escalate unresolved findings to the principal rather than signing a different version.",
      ],
      [
        "Download does not appear",
        "Check browser download permissions and the Downloads folder. Reopen the correct pursuit and retry the individual header link. Never distribute a file whose totals you have not checked.",
      ],
    ],
  },
  {
    id: "terms",
    group: help,
    title: "Estimating glossary",
    intro:
      "A short reference for the abbreviations and labels used throughout Cascadia Precon.",
    steps: [
      [
        "AACE · Class 4 / Class 5",
        "Early estimate classifications based on scope maturity. Class 5 is more conceptual. An indicative range is not a guaranteed final price.",
      ],
      [
        "CSI · Construction Specifications Institute",
        "The division and code system groups work by trade or scope. A rollup totals items within each division.",
      ],
      [
        "GSF · Gross square feet",
        "Total gross floor area used to generate preliminary quantities and calculate cost per square foot.",
      ],
      [
        "GMP · Guaranteed maximum price",
        "A contract price ceiling subject to the agreement’s terms. Confirm what allowances and contingencies it includes.",
      ],
      [
        "EOR · Estimator of record",
        "In this app, the person responsible for the estimate. The principal is the person responsible for executive approval.",
      ],
      [
        "RFI · Request for information",
        "A documented question to resolve an ambiguity, omission or conflict in the project information.",
      ],
      [
        "A0, A3, A9, A10 and A14",
        "The lead estimator, parametric quantities, commercial solver, independent auditor and regulatory checks respectively.",
      ],
      [
        "SME · Subject matter expert",
        "A qualified reviewer who evaluates the agent’s work against source material and a consistent rubric.",
      ],
    ],
  },
];
