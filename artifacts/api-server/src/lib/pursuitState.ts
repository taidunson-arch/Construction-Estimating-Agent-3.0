import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import {
  db,
  pursuitsTable,
  estimateLineItemsTable as lines,
  reviewGatesTable as gates,
  auditReportsTable,
  type StoredAuditFinding,
} from "@workspace/db";
import {
  computeFullEstimate,
  generateParametricLineItems,
  type CalcLineItemInput,
  type CommercialParams,
} from "./calcEngine";
import { runIndependentAudit } from "./auditorEngine";
import type { AuditTransaction } from "./auditLog";

export type Pursuit = typeof pursuitsTable.$inferSelect;
export type Line = typeof lines.$inferSelect;
type Client = typeof db | AuditTransaction;

export function extractCommercial(p: CommercialParams): CommercialParams {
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

export function mapRawItems(rows: Line[]): CalcLineItemInput[] {
  return rows.map(({ origin, createdAt, updatedAt, ...r }) => ({
    ...r,
    confidenceGrade: (r.confidenceGrade as "A" | "B" | "C") || "C",
  }));
}

export function estimateFor(p: Pursuit, rows: Line[]) {
  return computeFullEstimate(
    p.id,
    p.estimateVersion,
    p.estimateClass,
    p.gsf,
    p.unitCount,
    mapRawItems(rows),
    extractCommercial(p),
  );
}

export function linesOf(client: Client, pursuitId: number) {
  return client
    .select()
    .from(lines)
    .where(eq(lines.pursuitId, pursuitId))
    .orderBy(asc(lines.csiDivision), asc(lines.id));
}

/** One query for any number of pursuits. */
export async function totalsFor(pursuits: Pursuit[]) {
  const rows = pursuits.length
    ? await db.select().from(lines).where(inArray(lines.pursuitId, pursuits.map((p) => p.id)))
    : [];
  const grouped = new Map<number, Line[]>();
  for (const row of rows) {
    const list = grouped.get(row.pursuitId) ?? [];
    list.push(row);
    grouped.set(row.pursuitId, list);
  }
  return new Map(
    pursuits.map((p) => [p.id, estimateFor(p, grouped.get(p.id) ?? []).selectedScenario.sellingPrice]),
  );
}

/** Every write to an estimate starts here so concurrent writers take turns. */
export async function lockPursuit(tx: AuditTransaction, id: number) {
  const [p] = await tx.select().from(pursuitsTable).where(eq(pursuitsTable.id, id)).for("update");
  return p;
}

/**
 * Record that priced content or its basis changed: new version, and any sign-off given on
 * the old content is withdrawn.
 */
export async function touchEstimate(
  tx: AuditTransaction,
  pursuitId: number,
  options: { scopeChanged?: boolean; minStage?: number } = {},
): Promise<Pursuit> {
  const [p] = await tx
    .update(pursuitsTable)
    .set({ estimateVersion: sql`${pursuitsTable.estimateVersion} + 1`, updatedAt: new Date() })
    .where(eq(pursuitsTable.id, pursuitId))
    .returning();
  const affected = and(
    eq(gates.pursuitId, pursuitId),
    inArray(gates.gateNumber, options.scopeChanged ? [1, 2, 3] : [2, 3]),
  );
  const signed = await tx.select().from(gates).where(and(affected, ne(gates.status, "pending")));
  // Pending gates move to the new version too: they are reviewed against it.
  await tx
    .update(gates)
    .set({
      status: "pending",
      approvedBy: null,
      approvedAt: null,
      estimateVersion: p.estimateVersion,
      notes: `Changed in v${p.estimateVersion}. Review again before release.`,
    })
    .where(affected);
  let stage = signed.length ? Math.min(p.stage, options.scopeChanged ? 2 : 4) : p.stage;
  stage = Math.max(stage, options.minStage ?? 0);
  if (stage !== p.stage)
    await tx.update(pursuitsTable).set({ stage }).where(eq(pursuitsTable.id, pursuitId));
  return { ...p, stage };
}

const TEMPLATE_SOURCES = new Set(
  ["multifamily", "adaptive_reuse"].flatMap((projectType) =>
    generateParametricLineItems({
      projectType,
      locationState: "OR",
      gsf: 10_000,
      unitCount: 10,
      floorCount: 2,
      laborMode: "both",
      escalationMonths: 6,
    }).map((l) => l.sourceRef),
  ),
);

/** Generated and never touched by a person. Anything else is kept on regeneration. */
export function isUnchangedParametric(row: Line) {
  if (row.origin) return row.origin === "parametric";
  return TEMPLATE_SOURCES.has(row.sourceRef) && row.createdAt.getTime() === row.updatedAt.getTime();
}

const section = (code: string) => code.replace(/\D/g, "").slice(0, 6);

function omittedSections(p: Pursuit, rows: Line[]) {
  if (!rows.some(isUnchangedParametric)) return [];
  const generated = new Set(rows.filter(isUnchangedParametric).map((r) => section(r.csiCode)));
  const entered = new Set(
    rows.filter((r) => !isUnchangedParametric(r)).map((r) => section(r.csiCode)),
  );
  return generateParametricLineItems({ ...p, escalationMonths: 6 })
    .filter((t) => !generated.has(section(t.csiCode)) && entered.has(section(t.csiCode)))
    .map((t) => t.csiCode);
}

/** Replace only untouched parametric lines. Sections a person has priced are not doubled. */
export async function generateParametric(
  tx: AuditTransaction,
  p: Pursuit,
  escalationMonths: number,
  replaceExisting = true,
) {
  const existing = await linesOf(tx, p.id);
  const replaced = replaceExisting ? existing.filter(isUnchangedParametric) : [];
  const kept = existing.filter((r) => !replaced.includes(r));
  const carried = new Set(kept.map((r) => section(r.csiCode)));
  const all = generateParametricLineItems({ ...p, escalationMonths });
  const added = all.filter((t) => !carried.has(section(t.csiCode)));
  if (replaced.length)
    await tx.delete(lines).where(inArray(lines.id, replaced.map((r) => r.id)));
  if (added.length)
    await tx.insert(lines).values(added.map((g) => ({ ...g, pursuitId: p.id, origin: "parametric" })));
  return {
    added: added.length,
    replaced: replaced.length,
    kept: kept.length,
    skippedSections: all.filter((t) => carried.has(section(t.csiCode))).map((t) => t.csiCode),
  };
}

export function latestAudit(client: Client, pursuitId: number) {
  return client
    .select()
    .from(auditReportsTable)
    .where(eq(auditReportsTable.pursuitId, pursuitId))
    .orderBy(desc(auditReportsTable.id))
    .limit(1)
    .then((rows) => rows[0]);
}

/** The single A10 path, used by the Audit button, chat, and every pricing approval. */
export async function runAudit(tx: AuditTransaction, p: Pursuit) {
  const rows = await linesOf(tx, p.id);
  const previous = await latestAudit(tx, p.id);
  const existingOverrides = new Map<string, StoredAuditFinding>(
    previous?.findings.filter((f) => f.status === "overridden").map((f) => [f.id, f]) ?? [],
  );
  const audit = runIndependentAudit({
    pursuitId: p.id,
    estimateClass: p.estimateClass,
    projectType: p.projectType,
    gsf: p.gsf,
    bidDate: p.bidDate,
    fundingSources: p.fundingSources,
    rawItems: mapRawItems(rows),
    primaryEstimate: estimateFor(p, rows),
    existingOverrides,
    omittedSections: omittedSections(p, rows),
  });
  const [saved] = await tx
    .insert(auditReportsTable)
    .values({ pursuitId: p.id, estimateVersion: p.estimateVersion, ...audit })
    .returning();
  await syncReleaseGate(tx, p.id, audit.releaseBlocked);
  return saved;
}

export async function syncReleaseGate(tx: AuditTransaction, pursuitId: number, blocked: boolean) {
  await tx
    .update(gates)
    .set(
      blocked
        ? { status: "blocked", approvedBy: null, approvedAt: null }
        : { status: "pending" },
    )
    .where(
      and(
        eq(gates.pursuitId, pursuitId),
        eq(gates.gateNumber, 3),
        blocked ? ne(gates.status, "blocked") : eq(gates.status, "blocked"),
      ),
    );
}

/** Why a gate cannot be approved yet, or null. */
export async function gateProblem(tx: AuditTransaction, p: Pursuit, gateNumber: number) {
  if (p.status !== "active") return "Only active pursuits can be approved.";
  const all = await tx.select().from(gates).where(eq(gates.pursuitId, p.id));
  for (let n = 0; n < gateNumber; n++) {
    const gate = all.find((g) => g.gateNumber === n);
    if (gate?.status !== "approved") return `Approve Gate ${n} first.`;
    if (n === 2 && gate.estimateVersion !== p.estimateVersion)
      return "Gate 2 was approved on an earlier version. Approve it again.";
  }
  if (gateNumber >= 2) {
    const rows = await linesOf(tx, p.id);
    if (!rows.length) return "The estimate has no line items.";
    if (estimateFor(p, rows).pricingError) return "Fix the commercial inputs first.";
  }
  if (gateNumber === 3) {
    const audit = await latestAudit(tx, p.id);
    if (!audit || audit.estimateVersion !== p.estimateVersion)
      return "Run the A10 audit on the current estimate first.";
    if (audit.releaseBlocked)
      return "Gate 3 is blocked by A10 critical findings. Resolve or override them with a written reason.";
  }
  return null;
}
