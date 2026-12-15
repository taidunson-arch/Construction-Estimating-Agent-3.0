import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutGrid, BookOpenText, Brain, Scale, ShieldCheck, Settings2, Rocket, Menu, X } from "lucide-react";
import { useHealthCheck, getHealthCheckQueryKey } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Command Center", code: "A-01", icon: LayoutGrid },
  { href: "/skills", label: "Skills", code: "S-02", icon: BookOpenText },
  { href: "/memory", label: "Project Memory", code: "M-03", icon: Brain },
  { href: "/regulatory", label: "Regulatory", code: "R-04", icon: Scale },
  { href: "/audit", label: "Audit & Back-Test", code: "V-05", icon: ShieldCheck },
  { href: "/settings", label: "Firm Settings", code: "F-06", icon: Settings2 },
  { href: "/readiness", label: "Readiness & Shadow", code: "P-07", icon: Rocket },
];

function Health() {
  const { data, isError, isLoading } = useHealthCheck({ query: { queryKey: getHealthCheckQueryKey(), refetchInterval: 30000 } });
  const ok = !isError && data?.status;
  return (
    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-sidebar-foreground/70" data-testid="status-health">
      <span className={cn("h-1.5 w-1.5", isLoading ? "bg-sidebar-foreground/40" : ok ? "bg-[hsl(162_60%_50%)]" : "bg-destructive")} />
      {isLoading ? "Probing engine" : ok ? "Engine online" : "Engine offline"}
    </div>
  );
}

function NavItems({ onNav }: { onNav?: () => void }) {
  const [loc] = useLocation();
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((n) => {
        const active = n.href === "/" ? loc === "/" || loc.startsWith("/pursuits") : loc.startsWith(n.href);
        const Icon = n.icon;
        return (
          <Link
            key={n.href}
            href={n.href}
            onClick={onNav}
            data-testid={`link-nav-${n.code}`}
            className={cn(
              "group relative flex items-center gap-3 px-3 py-2 text-[13px] transition-colors",
              active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
            )}
          >
            <span className={cn("absolute left-0 top-1 bottom-1 w-[3px] transition-transform origin-center", active ? "bg-sidebar-primary scale-y-100" : "scale-y-0 bg-sidebar-primary")} />
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.6} />
            <span className="flex-1">{n.label}</span>
            <span className="font-mono text-[9px] opacity-50">{n.code}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-3" data-testid="link-home">
      <div className="relative h-9 w-9 border border-sidebar-primary/70">
        <div className="absolute inset-1 border border-sidebar-foreground/30" />
        <div className="absolute left-1/2 top-0 h-full w-px bg-sidebar-primary/70" />
        <div className="absolute top-1/2 left-0 h-px w-full bg-sidebar-primary/70" />
      </div>
      <div className="leading-tight">
        <div className="font-display text-[15px] font-bold tracking-tight text-sidebar-accent-foreground">Cascadia Precon</div>
        <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-sidebar-foreground/60">Estimating Agent</div>
      </div>
    </Link>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-[100dvh] md:pl-60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="border-b border-sidebar-border px-4 py-4"><Brand /></div>
        <div className="flex-1 overflow-y-auto px-2 py-4">
          <div className="px-3 pb-2 font-mono text-[9px] uppercase tracking-[0.2em] text-sidebar-foreground/45">Drawing Index</div>
          <NavItems />
        </div>
        <div className="space-y-2 border-t border-sidebar-border px-4 py-4">
          <Health />
          <p className="text-[10.5px] leading-snug text-sidebar-foreground/55">
            Agent prepares drafts only. Bid release requires named human sign-off.
          </p>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between bg-sidebar px-4 py-3 md:hidden">
        <Brand />
        <button onClick={() => setOpen((o) => !o)} className="text-sidebar-foreground" data-testid="button-mobile-menu" aria-label="Menu">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>
      {open && (
        <div className="fixed inset-x-0 top-[60px] z-30 bg-sidebar px-2 pb-4 shadow-xl md:hidden">
          <NavItems onNav={() => setOpen(false)} />
          <div className="px-3 pt-3"><Health /></div>
        </div>
      )}

      <main className="mx-auto max-w-[1480px] px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}
