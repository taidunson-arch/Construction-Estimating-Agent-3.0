import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function PageHeader({ sheet, title, subtitle, actions }: { sheet: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 pb-1 md:flex-row md:items-end md:justify-between reveal">
      <div>
        <div className="label-caps mb-2 flex items-center gap-2">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
          {sheet}
        </div>
        <h1 className="font-display text-3xl tracking-tight text-primary md:text-[2.25rem] leading-[1.05]">
          {title}
        </h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, code, actions, children, className, bodyClass }: { title?: ReactNode; code?: string; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cn("rounded-2xl border border-card-border bg-card shadow-sm reveal overflow-hidden", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {code && <span className="hidden font-mono text-[9.5px] text-muted-foreground/70 sm:inline">{code}</span>}
            <h2 className="order-first font-display text-[17px] text-primary">{title}</h2>
          </div>
          {actions && <div className="flex max-w-full flex-wrap items-center gap-1.5">{actions}</div>}
        </header>
      )}
      <div className={cn("px-5 pb-5 pt-2", bodyClass)}>{children}</div>
    </section>
  );
}

export function Kpi({ label, value, hint, tone = "default", testId }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "default" | "warn" | "good" | "bad"; testId?: string }) {
  const toneClass = { default: "text-primary", warn: "text-accent", good: "text-grade-a", bad: "text-destructive" }[tone];
  return (
    <div className="group rounded-2xl border border-card-border bg-card px-5 py-4 shadow-sm transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-md reveal" data-testid={testId}>
      <div className="label-caps">{label}</div>
      <div className={cn("mt-1.5 font-display text-[1.75rem] leading-tight tabular-nums", toneClass)}>{value}</div>
      {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function GradeChip({ grade }: { grade: string }) {
  const c = grade === "A" ? "bg-grade-a" : grade === "B" ? "bg-grade-b" : "bg-grade-c";
  return <span className={cn("inline-flex h-5 w-5 rounded-md items-center justify-center font-mono text-[11px] font-bold text-primary-foreground", c)}>{grade}</span>;
}

export function Tag({ children, tone = "default", className }: { children: ReactNode; tone?: "default" | "signal" | "good" | "bad" | "ink" | "warn"; className?: string }) {
  const t = {
    default: "border-border bg-secondary/60 text-secondary-foreground",
    signal: "border-accent/40 bg-accent/10 text-accent",
    good: "border-grade-a/40 bg-grade-a/10 text-grade-a",
    bad: "border-destructive/40 bg-destructive/10 text-destructive",
    warn: "border-grade-b/40 bg-grade-b/10 text-grade-b",
    ink: "border-primary bg-primary text-primary-foreground",
  }[tone];
  return <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tracking-wide whitespace-nowrap", t, className)}>{children}</span>;
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-primary/20 bg-secondary/30 px-6 py-10 text-center">
      {icon && <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-primary text-sidebar-primary">{icon}</div>}
      <div className="font-display text-lg text-primary">{title}</div>
      {body && <p className="mt-1 max-w-sm text-xs text-muted-foreground">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
      <AlertTriangle className="mt-0.5 h-4 w-4 text-destructive" />
      <div className="flex-1">
        <div className="text-sm font-semibold text-destructive">Could not load this sheet</div>
        <div className="text-xs text-muted-foreground">{message ?? "The server did not respond as expected."}</div>
      </div>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry} data-testid="button-retry">
          <RotateCw className="mr-1 h-3.5 w-3.5" /> Retry
        </Button>
      )}
    </div>
  );
}

export function Rows({ n = 4, h = "h-9" }: { n?: number; h?: string }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: n }).map((_, i) => (
        <Skeleton key={i} className={cn(h, "w-full rounded-lg bg-primary/8")} />
      ))}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="label-caps block">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function errMsg(e: unknown): string {
  if (!e) return "Unknown error";
  const anyE = e as { data?: { error?: string }; message?: string };
  return anyE.data?.error ?? anyE.message ?? "Request failed";
}
