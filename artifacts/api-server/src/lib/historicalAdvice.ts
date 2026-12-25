import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, estimateLineItemsTable, pursuitsTable } from "@workspace/db";
import {
  type CostRate,
  type PriceAdvice,
  type PursuitAdvice,
  type AdviceEvidence,
} from "@workspace/api-zod";
import {
  allocateAllowances,
  classifyCode,
  normalizeCode,
} from "@workspace/masterformat";
import { historical } from "@workspace/masterformat/history";
import { listRates } from "./costLibrary";

export type TargetPursuit = typeof pursuitsTable.$inferSelect;
export type TargetLine = typeof estimateLineItemsTable.$inferSelect;
const norm = (s?: string) =>
  (s ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");
const typeKey = (s?: string) => norm(s).replace(/ /g, "");
const region = (s: string) =>
  norm(s)
    .replace(/^city of /, "")
    .replace(/,\s*/g, " ");
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const preference = ["actual", "award", "bid", "estimate"];
function hash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

// Only use the newest revision of a shared record, never another pursuit's lines.
export function compareHistory(
  p: TargetPursuit,
  rows: TargetLine[],
  library: CostRate[],
  today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Los_Angeles",
  }).format(new Date()),
): PursuitAdvice {
  const targetDate = p.bidDate && p.bidDate > today ? p.bidDate : today;
  const market = `${p.jurisdiction
    .replace(/^city of /i, "")
    .split(",")[0]
    .trim()}, ${p.locationState}`;
  const live = new Map<string, CostRate>();
  for (const r of library)
    if (!live.has(r.key) || live.get(r.key)!.revision < r.revision)
      live.set(r.key, r);
  const active = [...live.values()].filter((r) => !r.archived);
  const history = active.filter((r) => historical(r.item.kind));
  const factors = active
    .filter(
      ({ item: i }) =>
        ["escalation", "location"].includes(i.kind) &&
        region(i.market) === region(market) &&
        i.effective <= targetDate &&
        (!i.expires || i.expires >= targetDate),
    )
    .sort(
      (a, b) =>
        Number(!!b.item.section) - Number(!!a.item.section) ||
        b.item.effective.localeCompare(a.item.effective) ||
        b.revision - a.revision,
    );
  const groups = new Map<
    string,
    {
      section: string;
      unit: string;
      scope: string;
      kind: string;
      sources: AdviceEvidence[];
    }
  >();
  const carried = new Set<string>(),
    sections = new Set<string>();
  for (const row of rows) {
    const c = normalizeCode(row.csiCode);
    if (!c) continue;
    sections.add(c);
    if (c.endsWith(" 00 00")) {
      carried.add(c.slice(0, 2));
      for (const child of allocateAllowances(
        [{ ...row, extendedCost: 0 }],
        () => true,
      ))
        if (child.allocation) carried.add(child.csiCode);
    }
  }
  const projects = new Set<string>();
  let eligible = 0;
  for (const { item: i, revision } of history) {
    const project = norm(i.project),
      section = normalizeCode(i.section);
    if (
      !project ||
      [norm(p.name), norm(p.code)].includes(project) ||
      i.effective > today ||
      !section ||
      classifyCode(section).status !== "exact" ||
      !i.unit.trim() ||
      !i.name.trim() ||
      i.amount <= 0
    )
      continue;
    const local = region(i.market) === region(market);
    const find = (kind: string) =>
      factors.find(
        ({ item: r }) =>
          r.kind === kind &&
          (!r.section || r.section === section) &&
          (kind !== "location" || region(r.origin) === region(i.market)),
      );
    const geo = local ? undefined : find("location");
    if (!local && !geo) continue;
    const annual = find("escalation");
    const years =
      (Date.parse(targetDate) - Date.parse(i.effective)) / 31536000000;
    const adjusted = cents(
      i.amount *
        (1 + (geo?.item.amount ?? 0) / 100) *
        (1 + (annual?.item.amount ?? 0) / 100) ** years,
    );
    if (!(adjusted > 0 && adjusted <= 1e8)) continue;
    const sameType =
      !!i.projectType && typeKey(i.projectType) === typeKey(p.projectType);
    const ratio =
      i.gsf && p.gsf ? Math.min(p.gsf, i.gsf) / Math.max(p.gsf, i.gsf) : 0;
    const scopeOverlap = sections.has(section) || carried.has(section);
    const score = Math.round(
      (local ? 30 : 12) +
        (sameType ? 25 : 0) +
        20 * ratio +
        (scopeOverlap ? 15 : 0) +
        10 * Math.max(0, 1 - years / 5),
    );
    const adjustments = [
      geo ? `Market ${geo.item.amount}% (#${geo.revision})` : "Local",
      annual
        ? `${annual.item.amount}%/yr (#${annual.revision})`
        : "No time adjustment",
    ].join(" · ");
    const unit = i.unit.trim().toUpperCase(),
      key = JSON.stringify([section, unit, norm(i.name), i.kind]);
    if (!groups.has(key))
      groups.set(key, {
        section,
        unit,
        scope: i.name,
        kind: i.kind,
        sources: [],
      });
    groups
      .get(key)!
      .sources.push({
        revision,
        project: i.project!,
        market: i.market,
        projectType: i.projectType ?? "",
        gsf: i.gsf ?? 0,
        effective: i.effective,
        score,
        source: i.source,
        document: i.document ?? "",
        amount: i.amount,
        adjusted,
        adjustments,
      });
    projects.add(project);
    eligible++;
  }
  const prices: PriceAdvice[] = [];
  const snapshot = hash([
    p.id,
    p.estimateVersion,
    p.projectType,
    p.gsf,
    market,
    targetDate,
    rows
      .map((r) => [
        r.id,
        r.updatedAt,
        r.csiCode,
        r.description,
        r.quantity,
        r.unit,
        r.unitCost,
        r.escalationPct,
        r.sourceRef,
        r.confidenceGrade,
      ])
      .sort((a, b) => Number(a[0]) - Number(b[0])),
  ]);
  for (const group of groups.values()) {
    const { section, scope, kind, unit } = group;
    const used = new Set<string>();
    const sources = group.sources
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.effective.localeCompare(a.effective) ||
          b.revision - a.revision,
      )
      .filter((s) => {
        const k = norm(s.project);
        if (used.has(k)) return false;
        used.add(k);
        return true;
      })
      .slice(0, 5);
    const sorted = sources.map((s) => s.adjusted).sort((a, b) => a - b),
      mid = Math.floor(sorted.length / 2);
    const low = sorted[0],
      base = cents(
        (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2,
      ),
      high = sorted[sorted.length - 1];
    const matches = rows
      .filter(
        (r) =>
          normalizeCode(r.csiCode) === section && norm(r.unit) === norm(unit),
      )
      .map((r) => {
        const rate = cents(r.unitCost * (1 + r.escalationPct / 100));
        return {
          id: r.id,
          description: r.description,
          quantity: r.quantity,
          rate,
          variance: cents((rate / base - 1) * 100),
          outside: rate < low || rate > high,
          protectedLine:
            r.confidenceGrade === "A" ||
            !!r.quoteValidUntil ||
            r.sourceRef.startsWith("Section pricing ·"),
        };
      });
    const coverage = matches.length
      ? "matched"
      : sections.has(section)
        ? "different_unit"
        : carried.has(section) || carried.has(section.slice(0, 2))
          ? "allowance"
          : "absent";
    const gap =
      coverage === "absent" &&
      sources.filter(
        (s) =>
          typeKey(s.projectType) === typeKey(p.projectType) ||
          (!s.projectType &&
            s.gsf > 0 &&
            s.gsf >= p.gsf / 2 &&
            s.gsf <= p.gsf * 2),
      ).length >= 2;
    prices.push({
      section,
      scope,
      kind,
      unit,
      sources,
      matches,
      low,
      base,
      high,
      coverage,
      gap,
      token: hash([snapshot, section, unit, scope, kind, sources]),
    });
  }
  prices.sort(
    (a, b) =>
      Number(b.gap) - Number(a.gap) ||
      Number(b.matches.some((m) => m.outside)) -
        Number(a.matches.some((m) => m.outside)) ||
      preference.indexOf(a.kind) - preference.indexOf(b.kind) ||
      b.sources[0].score - a.sources[0].score ||
      a.section.localeCompare(b.section),
  );
  return {
    market,
    targetDate,
    total: history.length,
    eligible,
    projects: projects.size,
    prices,
    editable: p.status === "active" && p.stage < 7,
    approvers: Array.from(
      new Set(
        [p.estimatorOfRecord, p.principalApprover]
          .map((v) => v.trim())
          .filter(Boolean),
      ),
    ),
  };
}
export async function historicalAdvice(p: TargetPursuit) {
  const [rows, rates] = await Promise.all([
    db
      .select()
      .from(estimateLineItemsTable)
      .where(eq(estimateLineItemsTable.pursuitId, p.id)),
    listRates(),
  ]);
  return compareHistory(p, rows, rates);
}
