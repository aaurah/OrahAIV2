import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { AppLayout } from "@/components/layout/app-layout";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { Home } from "@/pages/home";
import { CreatePage } from "@/pages/create";
import { ProjectWorkspace } from "@/pages/project";
import { ChatScreen } from "@/pages/chat";
import { AdminPanel } from "@/pages/admin";
import { AccountPage } from "@/pages/account";
import { BinPage } from "@/pages/bin";
import { useAuth } from "@workspace/replit-auth-web";
import { Loader2 } from "lucide-react";
import { Logo } from "@/components/logo";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function LoginScreen({ onLogin }: { onLogin: () => void }) {
  return (
    <div
      className="min-h-dvh flex flex-col items-center justify-center bg-background px-6"
      style={{ fontFamily: "monospace" }}
    >
      {/* Logo + glow */}
      <div className="flex flex-col items-center gap-6 mb-10">
        <div
          className="w-20 h-20 rounded-2xl flex items-center justify-center"
          style={{
            background: "rgba(34,197,94,0.1)",
            border: "1.5px solid rgba(34,197,94,0.5)",
            boxShadow: "0 0 32px 8px rgba(34,197,94,0.2)",
          }}
        >
          <Logo size="lg" />
        </div>
        <div className="text-center">
          <h1 className="text-3xl font-bold text-foreground tracking-tight">OrahAI</h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            AI-powered coding platform
          </p>
        </div>
      </div>

      {/* Feature list */}
      <div className="space-y-2.5 mb-10 w-full max-w-xs">
        {[
          "Generate apps with AI",
          "Import from GitHub",
          "Live preview in-browser",
          "Full file editor",
        ].map((f) => (
          <div key={f} className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <span
              className="w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-bold"
              style={{ background: "rgba(34,197,94,0.2)", color: "#4ade80" }}
            >
              ✓
            </span>
            {f}
          </div>
        ))}
      </div>

      {/* Sign in button */}
      <button
        onClick={onLogin}
        className="w-full max-w-xs py-3.5 rounded-2xl font-bold text-sm transition-all active:scale-95"
        style={{
          background: "#22c55e",
          color: "#000",
          boxShadow: "0 0 24px 6px rgba(34,197,94,0.4)",
        }}
      >
        Sign in to continue
      </button>

      <p className="text-[11px] text-muted-foreground/50 mt-5 text-center max-w-[220px]">
        By signing in you agree to our terms of service and privacy policy.
      </p>
    </div>
  );
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated, login } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 animate-spin" style={{ color: "#4ade80" }} />
          <p className="text-xs text-muted-foreground font-mono tracking-widest uppercase">Loading…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginScreen onLogin={login} />;
  }

  return <>{children}</>;
}

function Router() {
  return (
    <Switch>
      <Route path="/">
        <AppLayout>
          <Home />
        </AppLayout>
      </Route>
      <Route path="/create">
        <AppLayout>
          <CreatePage />
        </AppLayout>
      </Route>
      <Route path="/projects/:id">
        <ProjectWorkspace />
      </Route>
      <Route path="/projects/:id/chat">
        <ChatScreen />
      </Route>
      <Route path="/admin">
        <AppLayout>
          <AdminPanel />
        </AppLayout>
      </Route>
      <Route path="/account">
        <AppLayout>
          <AccountPage />
        </AppLayout>
      </Route>
      <Route path="/bin">
        <BinPage />
      </Route>
      <Route>
        <AppLayout>
          <NotFound />
        </AppLayout>
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <AuthGate>
              <Router />
            </AuthGate>
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
