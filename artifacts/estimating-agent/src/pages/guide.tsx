import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleCheck,
  Copy,
  Lightbulb,
  Printer,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useListPursuits } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { chapters, type Chapter } from "@/guide/chapters";
import "@/guide/print.css";

const key = "cascadia.manual.steps.v1";
const groups = [...new Set(chapters.map((c) => c.group))];
const stepKey = (c: Chapter, i: number) => `${c.id}:${i}`;
const locationOf = (c: Chapter) =>
  c.link?.[1] ??
  (c.tab &&
    `Pursuit / ${{ estimate: "Estimate", commercial: "Commercial", audit: "A10 Auditor", gates: "Review Gates" }[c.tab]}`);
function readProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "[]");
    if (Array.isArray(saved)) return new Set<string>(saved);
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
  return new Set<string>();
}
function Prompt({ text }: { text: string }) {
  const [status, setStatus] = useState("Copy prompt");
  return (
    <section className="rounded-xl bg-secondary/60 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
        <span className="flex items-center gap-2">
          <Sparkles size={16} />
          Try with Claude
        </span>
        <button
          className="flex items-center gap-2 text-xs hover:underline"
          aria-live="polite"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setStatus("Copied");
            } catch {
              setStatus("Select the text and copy manually");
            }
          }}
        >
          <Copy size={14} />
          {status}
        </button>
      </div>
      <p className="mt-2 select-all leading-relaxed">{text}</p>
    </section>
  );
}
function PursuitShortcut({ chapter }: { chapter: Chapter }) {
  const list = useListPursuits();
  const [id, choose] = useState("");
  if (list.isError)
    return (
      <button className="text-sm underline" onClick={() => list.refetch()}>
        Retry loading pursuits
      </button>
    );
  if (list.isLoading) return <span>Loading pursuits…</span>;
  if (!list.data?.length)
    return (
      <Link href="/" className="underline">
        Go to Overview to create a pursuit
      </Link>
    );
  return (
    <div className="flex w-full min-w-0 flex-wrap gap-2">
      <select
        className="min-w-0 max-w-full flex-[1_1_210px] rounded-lg border bg-card px-3 py-2 text-sm"
        value={id}
        aria-label="Choose a pursuit"
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">Choose a pursuit…</option>
        {list.data.map((p) => (
          <option key={p.id} value={p.id}>
            {p.code} · {p.name}
          </option>
        ))}
      </select>
      {id && (
        <Button asChild>
          <Link href={`/pursuits/${id}?tab=${chapter.tab}`}>
            Open workspace <ArrowUpRight size={16} />
          </Link>
        </Button>
      )}
    </div>
  );
}
function PrintGuide() {
  return (
    <div className="hidden guide-print">
      {chapters.map((c, i) => (
        <article key={c.id}>
          <strong>
            Cascadia Precon · User guide · {i + 1} / {chapters.length}
          </strong>
          <h1 className="font-display">{c.title}</h1>
          <strong>{locationOf(c) || c.group}</strong>
          <p>{c.intro}</p>
          {c.note && (
            <p>
              <strong>Important: </strong>
              {c.note}
            </p>
          )}
          <ol className="list-decimal pl-6">
            {c.steps.map(([name, body]) => (
              <li key={name}>
                <strong>{name}</strong>
                <div>{body}</div>
              </li>
            ))}
          </ol>
          {c.prompt && (
            <p>
              <strong>Try with Claude: </strong>
              {c.prompt}
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
export default function Guide() {
  const { chapter } = useParams<{ chapter?: string }>();
  const [done, setDone] = useState(readProgress);
  const [persistent, setPersistent] = useState(true);
  const complete = (c: Chapter) =>
    c.steps.every((_, i) => done.has(stepKey(c, i)));
  const current = chapters.find((c) => c.id === chapter) ?? chapters[0];
  const index = chapters.indexOf(current);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);
  const terms = search.trim().toLowerCase().split(/\s+/);
  const results = chapters.filter((c) => {
    const text = [
      c.title,
      c.group,
      c.intro,
      c.note,
      c.prompt,
      locationOf(c),
      ...c.steps.flat(),
    ]
      .join(" ")
      .toLowerCase();
    return terms.every((t) => text.includes(t));
  });
  const count = chapters.filter(complete).length;
  const sectionCount = current.steps.filter((_, i) =>
    done.has(stepKey(current, i)),
  ).length;
  const next =
    chapters[index + 1] ?? chapters.find((c) => !complete(c) && c !== current);
  function update(keys: string[], checked: boolean) {
    const changed = new Set(done);
    keys.forEach((k) => (checked ? changed.add(k) : changed.delete(k)));
    setDone(changed);
    try {
      localStorage.setItem(key, JSON.stringify([...changed]));
      setPersistent(true);
    } catch {
      setPersistent(false);
    }
  }
  useEffect(() => {
    const old = document.title;
    document.title = `${current.title} | User guide · Cascadia Precon`;
    setSearch("");
    setExpanded(false);
    window.scrollTo(0, 0);
    return () => {
      document.title = old;
    };
  }, [current]);
  const route = (c: Chapter) => `/guide/${c.id}`;
  return (
    <>
      <PrintGuide />
      <div className="guide-screen mx-auto max-w-[1200px] text-primary">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-[.16em] text-muted-foreground">
              Cascadia Precon
            </div>
            <h1 className="font-display text-4xl">User guide</h1>
          </div>
          <Button
            variant="outline"
            className="rounded-full bg-card"
            onClick={() => window.print()}
          >
            <Printer size={16} />
            Print full guide
          </Button>
        </div>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(245px,29%)_minmax(0,1fr)]">
          <div className="min-w-0 rounded-2xl border bg-card shadow-sm lg:sticky lg:top-4">
            <div className="p-4">
              <div className="flex items-center justify-between gap-1 text-xs">
                <strong>Reading progress</strong>
                <span aria-live="polite">
                  {count} of {chapters.length} chapters
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-chart-2 transition-all"
                  style={{ width: `${(count / chapters.length) * 100}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                {persistent
                  ? "Saved in this browser"
                  : "Storage unavailable · session only"}
              </p>
              <div className="relative mt-4">
                <Search
                  size={16}
                  className="absolute left-3 top-3 text-muted-foreground"
                />
                <input
                  aria-label="Search the guide"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setExpanded(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setSearch("");
                      setExpanded(false);
                    }
                  }}
                  placeholder="Search the guide…"
                  className="h-10 w-full rounded-xl border bg-background/50 px-9 text-sm"
                />
                {search && (
                  <button
                    aria-label="Clear search"
                    onClick={() => setSearch("")}
                    className="absolute right-3 top-3"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <button
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
                className="mt-3 w-full text-left text-sm font-semibold lg:hidden"
              >
                {expanded ? "Hide" : "Browse"} chapters ({results.length})
              </button>
            </div>
            <nav
              aria-label="Guide chapters"
              className={`${expanded ? "block" : "hidden"} max-h-[48vh] overflow-y-auto border-t px-2 pb-3 lg:block lg:max-h-[calc(100dvh-210px)]`}
            >
              {!results.length && (
                <p className="p-3 text-sm">
                  No matches. Try “bid”, “audit” or “quote”.
                </p>
              )}
              {groups.map((group) => {
                const hits = results.filter((c) => c.group === group);
                if (!hits.length) return null;
                return (
                  <div key={group}>
                    <h2 className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-[.14em] text-muted-foreground">
                      {group}
                    </h2>
                    {hits.map((c) => (
                      <Link
                        key={c.id}
                        href={route(c)}
                        aria-current={current === c ? "page" : undefined}
                        onClick={() => {
                          setExpanded(false);
                          setSearch("");
                        }}
                        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] ${current === c ? "bg-primary font-semibold text-card" : "hover:bg-secondary"}`}
                      >
                        {complete(c) ? (
                          <CircleCheck
                            size={15}
                            className="shrink-0"
                            aria-label="Completed"
                          />
                        ) : (
                          <span className="font-mono text-[11px] opacity-70">
                            {String(chapters.indexOf(c) + 1).padStart(2, "0")}
                          </span>
                        )}
                        {c.title}
                      </Link>
                    ))}
                  </div>
                );
              })}
            </nav>
          </div>
          <article className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm">
            <div className="relative overflow-hidden bg-sidebar p-6 text-card sm:p-8">
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2 right-0 w-56 opacity-20"
                viewBox="0 0 220 135"
                fill="none"
                stroke="#e0b65a"
              >
                <path d="M0 135L65 65 80 82 135 15 220 108M48 135 80 82 99 102 135 15 152 70 165 62 220 130M99 102 125 78 157 135M168 135 152 70 191 100 220 76M12 135 65 65 50 112 80 82" />
                <circle cx="188" cy="36" r="18" />
              </svg>
              <div className="relative">
                <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-sidebar-primary">
                  Chapter {index + 1} · {current.group}
                </p>
                <h2 className="my-3 font-display text-3xl">{current.title}</h2>
                <p className="max-w-xl text-sm leading-relaxed text-card/90">
                  {current.intro}
                </p>
              </div>
            </div>
            <div className="space-y-5 p-5 sm:p-7">
              {locationOf(current) && (
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <span className="font-semibold">{locationOf(current)}</span>
                  {current.link && (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                    >
                      <Link href={current.link[0]}>
                        Open {current.link[1]} <ArrowUpRight size={15} />
                      </Link>
                    </Button>
                  )}
                  {current.tab && <PursuitShortcut chapter={current} />}
                </div>
              )}
              {current.note && (
                <div className="flex gap-3 rounded-xl bg-[#f6edd7] p-4 text-[13px] leading-relaxed text-[#614818]">
                  <Lightbulb className="mt-0.5 shrink-0" size={17} />
                  {current.note}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span aria-live="polite" className="font-semibold">
                  {sectionCount} of {current.steps.length}{" "}
                  {current.group === "Reference" ? "entries" : "steps"} read
                </span>
                <button
                  className="font-semibold underline underline-offset-4"
                  onClick={() =>
                    update(
                      current.steps.map((_, i) => stepKey(current, i)),
                      !complete(current),
                    )
                  }
                >
                  {complete(current)
                    ? "Mark chapter unread"
                    : "Mark chapter read"}
                </button>
              </div>
              <ol className="divide-y border-y">
                {current.steps.map(([title, body], i) => {
                  const k = stepKey(current, i),
                    checked = done.has(k);
                  return (
                    <li key={k} className="flex gap-3 py-4">
                      <button
                        type="button"
                        aria-label={title}
                        aria-pressed={checked}
                        onClick={() => update([k], !checked)}
                        className={`flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors hover:border-primary ${checked ? "bg-primary text-white" : "bg-secondary/50"}`}
                      >
                        {checked ? <Check size={16} /> : i + 1}
                      </button>
                      <div>
                        <button
                          aria-pressed={checked}
                          className="text-left text-[15px] font-bold hover:underline"
                          onClick={() => update([k], !checked)}
                        >
                          {title}
                        </button>
                        <p className="mt-1 text-sm leading-relaxed text-foreground/85">
                          {body}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {current.prompt && (
                <Prompt key={current.id} text={current.prompt} />
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                {index > 0 && (
                  <Button asChild variant="ghost">
                    <Link href={route(chapters[index - 1])}>
                      <ArrowLeft size={16} />
                      Previous
                    </Link>
                  </Button>
                )}
                {next ? (
                  <Link
                    className="ml-auto flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-semibold text-card hover:opacity-90"
                    href={route(next)}
                  >
                    {index === chapters.length - 1 ? "Review" : "Next"}:{" "}
                    {next.title}
                    <ArrowRight size={16} className="shrink-0" />
                  </Link>
                ) : (
                  <Link className="font-bold underline" href="/">
                    Return to Overview
                  </Link>
                )}
              </div>
            </div>
          </article>
        </div>
      </div>
    </>
  );
}
