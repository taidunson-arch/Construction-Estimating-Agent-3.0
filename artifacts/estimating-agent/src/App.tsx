import { lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { getGetMeQueryKey, useGetMe } from "@workspace/api-client-react";
import { Redirect, Route, Switch, useLocation, Router as WouterRouter } from "wouter";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Layout } from "@/components/layout";
import { MeProvider } from "@/lib/me";
import Welcome from "@/pages/welcome";

const NotFound = lazy(() => import("@/pages/not-found"));
const Dashboard = lazy(() => import("@/pages/dashboard"));
const PursuitPage = lazy(() => import("@/pages/pursuit"));
const Guide = lazy(() => import("@/pages/guide"));
const SkillsPage = lazy(() => import("@/pages/skills"));
const HistoryPage = lazy(() => import("@/pages/history"));
const Calibration = lazy(() => import("@/pages/calibration"));
const CostLibrary = lazy(() => import("@/pages/cost-library"));
const MemoryPageView = lazy(() => import("@/pages/memory"));
const RegulatoryPage = lazy(() => import("@/pages/regulatory"));
const AuditPage = lazy(() => import("@/pages/audit"));
const SettingsPage = lazy(() => import("@/pages/settings"));
const ReadinessPage = lazy(() => import("@/pages/readiness"));

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 10_000 } } });

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || "/" : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
}

const forest = "hsl(156 38% 18%)";
const ink = "hsl(155 30% 13%)";
const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: forest,
    colorForeground: ink,
    colorMutedForeground: "hsl(150 8% 38%)",
    colorDanger: "hsl(4 65% 42%)",
    colorBackground: "hsl(44 50% 98%)",
    colorInput: "#ffffff",
    colorInputForeground: ink,
    colorNeutral: ink,
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    borderRadius: "0.6rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-card border border-card-border shadow-xl rounded-2xl w-[440px] max-w-full overflow-hidden",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-primary",
    headerSubtitle: "text-muted-foreground",
    socialButtonsBlockButtonText: "text-foreground",
    formFieldLabel: "text-foreground",
    footerActionLink: "text-primary underline",
    footerActionText: "text-muted-foreground",
    dividerText: "text-muted-foreground",
    identityPreviewEditButton: "text-primary",
    formFieldSuccessText: "text-primary",
    alertText: "text-foreground",
    logoBox: "justify-center",
    logoImage: "h-12 w-12",
    socialButtonsBlockButton: "border border-border bg-white",
    formButtonPrimary: "bg-primary text-primary-foreground",
    formFieldInput: "bg-white text-foreground border border-border",
    footerAction: "justify-center",
    dividerLine: "bg-border",
    alert: "border border-destructive/40",
    otpCodeFieldInput: "border border-border text-foreground",
    formFieldRow: "gap-3",
    main: "gap-4",
  },
};

function AuthScreen({ children }: { children: ReactNode }) {
  return <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">{children}</div>;
}
const SignInPage = () => (
  <AuthScreen>
    <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
  </AuthScreen>
);
const SignUpPage = () => (
  <AuthScreen>
    <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
  </AuthScreen>
);

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function Workspace() {
  const me = useGetMe({ query: { queryKey: getGetMeQueryKey(), retry: false, staleTime: 60_000 } });
  const { signOut } = useClerk();
  if (me.isPending) return <AuthScreen><p className="text-sm text-muted-foreground">Opening your workspace…</p></AuthScreen>;
  if (me.isError) {
    const denied = (me.error as { status?: number }).status === 403;
    return (
      <AuthScreen>
        <div className="max-w-md space-y-3 text-center">
          <h1 className="font-display text-2xl text-primary">{denied ? "Waiting for approval" : "Could not open the workspace"}</h1>
          <p className="text-sm text-muted-foreground">
            {denied ? "Ask a principal to add your email under Settings, then reload." : "Reload the page, or sign out and sign in again."}
          </p>
          <button type="button" className="text-sm font-semibold text-primary underline" onClick={() => signOut({ redirectUrl: basePath || "/" })}>
            Sign out
          </button>
        </div>
      </AuthScreen>
    );
  }
  return (
    <MeProvider value={me.data}>
      <Layout>
        <RoutedErrorBoundary>
          <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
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
          </Suspense>
        </RoutedErrorBoundary>
      </Layout>
    </MeProvider>
  );
}

function Protected() {
  const [location] = useLocation();
  return (
    <>
      <Show when="signed-in">
        <Workspace />
      </Show>
      <Show when="signed-out">{location === "/" ? <Welcome /> : <Redirect to="/" />}</Show>
    </>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: "Welcome back", subtitle: "Sign in to Cascadia Precon" } },
        signUp: { start: { title: "Create your account", subtitle: "A principal must approve it before first use" } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Switch>
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            <Route component={Protected} />
          </Switch>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

export default function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}
