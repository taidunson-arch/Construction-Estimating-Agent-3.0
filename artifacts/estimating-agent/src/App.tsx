import Calibration from "@/pages/calibration";
import HistoryPage from "@/pages/history";
import CostLibrary from "@/pages/cost-library";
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
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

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
          <Route path="/cost-library/history" component={HistoryPage} />
          <Route path="/calibration/:view?" component={Calibration} />
          <Route path="/cost-library" component={CostLibrary} />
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

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
