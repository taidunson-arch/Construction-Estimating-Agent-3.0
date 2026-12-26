import { useClerk } from "@clerk/react";
import { useMe } from "@/lib/me";
import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { SlidersHorizontal, BookMarked, LayoutGrid, BookOpenText, Brain, Scale, ShieldCheck, Settings2, Rocket, Menu, X, BookOpen } from "lucide-react";
import { useHealthCheck, getHealthCheckQueryKey } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Overview", code: "A-01", icon: LayoutGrid },
  { href: "/skills", label: "Skills", code: "S-02", icon: BookOpenText },
  { href: "/memory", label: "Project Memory", code: "M-03", icon: Brain },
  { href: "/cost-library", label: "Cost Library", code: "C-09", icon: BookMarked },
  { href: "/calibration", label: "Calibration Center", code: "C-10", icon: SlidersHorizontal },
  { href: "/regulatory", label: "Regulatory", code: "R-04", icon: Scale },
  { href: "/audit", label: "Audit & Back-Test", code: "V-05", icon: ShieldCheck },
  { href: "/settings", label: "Firm Settings", code: "F-06", icon: Settings2 },
  { href: "/readiness", label: "Readiness & Shadow", code: "P-07", icon: Rocket },
  { href: "/guide", label: "User Guide", code: "G-08", icon: BookOpen },
];

function Health() {
  const { data, isError, isLoading } = useHealthCheck({ query: { queryKey: getHealthCheckQueryKey(), refetchOnWindowFocus: true } });
  const ok = !isError && data?.status;
  return (
    <div className="flex items-center gap-2 text-[11px] text-sidebar-foreground/70" data-testid="status-health">
      <span className={cn("h-1.5 w-1.5 rounded-full", isLoading ? "bg-sidebar-foreground/40" : ok ? "bg-[hsl(140_40%_60%)]" : "bg-destructive")} />
      {isLoading ? "Probing engine" : ok ? "Engine online" : "Engine offline"}
    </div>
  );
}

function Account() {
  const me = useMe();
  const { signOut } = useClerk();
  return (
    <div className="flex items-center justify-between gap-2 text-[11px] text-sidebar-foreground/75">
      <span className="truncate" title={me.email}>{me.name} · {me.role}</span>
      <button type="button" className="shrink-0 underline" onClick={() => signOut({ redirectUrl: import.meta.env.BASE_URL })} data-testid="button-sign-out">
        Sign out
      </button>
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
              "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors duration-200",
              active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
            )}
          >
                        <Icon className={cn("h-4 w-4 shrink-0 transition-colors", active && "text-sidebar-primary")} strokeWidth={1.7} />
            <span className="flex-1">{n.label}</span>
            {active && <span className="h-1.5 w-1.5 rounded-full bg-sidebar-primary" />}
          </Link>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-3" data-testid="link-home">
      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 19 9 9l3 5 3-3 6 8" /><path d="M9 9 12 4l2 3" /></svg>
      </div>
      <div className="leading-tight">
        <div className="font-display text-[17px] text-sidebar-accent-foreground">Cascadia Precon</div>
        <div className="text-[9.5px] font-semibold uppercase tracking-[0.2em] text-sidebar-foreground/55">Estimating Agent</div>
      </div>
    </Link>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-[100dvh] md:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="px-5 py-5"><Brand /></div>
        <div className="flex-1 overflow-y-auto px-3 py-2">
          <div className="px-3 pb-2 text-[9.5px] font-semibold uppercase tracking-[0.2em] text-sidebar-foreground/40">Workspace</div>
          <NavItems />
        </div>
        <div className="m-3 space-y-2 rounded-2xl border border-sidebar-primary/25 bg-sidebar-accent/60 p-4">
          <div className="font-display text-[14px] text-sidebar-primary">Human in the loop</div>
          <p className="text-[11px] leading-snug text-sidebar-foreground/65">
            Agent prepares drafts only. Bid release requires named human sign-off.
          </p>
          <Health />
          <Account />
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between bg-sidebar px-4 py-3 md:hidden">
        <Brand />
        <button onClick={() => setOpen((o) => !o)} className="text-sidebar-foreground" data-testid="button-mobile-menu" aria-label="Menu">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>
      {open && (
        <div className="fixed inset-x-0 top-[60px] max-h-[calc(100dvh-60px)] overflow-y-auto z-30 rounded-b-2xl bg-sidebar px-3 pb-4 shadow-xl reveal md:hidden">
          <NavItems onNav={() => setOpen(false)} />
          <div className="space-y-2 px-3 pt-3"><Health /><Account /></div>
        </div>
      )}

      <main className="mx-auto max-w-[1480px] px-4 py-6 md:px-8 md:py-7">{children}</main>
    </div>
  );
}
