import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Layout } from '@/components/layout';
import NotFound from '@/pages/not-found';
import Dashboard from '@/pages/dashboard';
import Guide from "@/pages/guide";
import PursuitPage from '@/pages/pursuit';
import SkillsPage from '@/pages/skills';
import MemoryPageView from '@/pages/memory';
import RegulatoryPage from '@/pages/regulatory';
import AuditPage from '@/pages/audit';
import SettingsPage from '@/pages/settings';
import ReadinessPage from '@/pages/readiness';
import { Route, Switch, useLocation, Router as WouterRouter, type BaseLocationHook, type BaseSearchHook } from 'wouter';

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 10_000 } } });

function Router() {
  return (
    <Layout>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={Dashboard} />
          <Route path="/pursuits/:id" component={PursuitPage} />
          <Route path="/guide/:chapter?" component={Guide} />
          <Route path="/skills" component={SkillsPage} />
          <Route path="/memory" component={MemoryPageView} />
          <Route path="/regulatory" component={RegulatoryPage} />
          <Route path="/audit" component={AuditPage} />
          <Route path="/settings" component={SettingsPage} />
          <Route path="/readiness" component={ReadinessPage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </Layout>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

export interface AppProps {
  /** Router base path. Defaults to the Vite base URL (browser history routing). */
  base?: string;
  /** Alternative location hook, e.g. an in-memory one for sandboxed hosts. */
  hook?: BaseLocationHook;
  searchHook?: BaseSearchHook;
}

function App({ base = import.meta.env.BASE_URL.replace(/\/$/, ''), hook, searchHook }: AppProps = {}) {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={base} hook={hook} searchHook={searchHook}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
