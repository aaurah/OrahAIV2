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
import { useAuth, AuthProvider } from "@workspace/replit-auth-web";
import { Loader2, Eye, EyeOff } from "lucide-react";
import { Logo } from "@/components/logo";
import { useState, type FormEvent } from "react";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
  },
});

const BASE = import.meta.env.BASE_URL?.replace(/\/+$/, "") ?? "";

function AuthForm({ onSuccess }: { onSuccess: () => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "signup" ? "/auth/signup" : "/auth/signin";
      const body =
        mode === "signup"
          ? { email, password, firstName, lastName }
          : { email, password };

      const res = await fetch(`${BASE}/api${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong.");
        return;
      }
      onSuccess();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-dvh flex flex-col items-center justify-center bg-background px-5"
      style={{ fontFamily: "monospace" }}
    >
      {/* Logo */}
      <div className="flex flex-col items-center gap-4 mb-8">
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center"
          style={{
            background: "rgba(34,197,94,0.1)",
            border: "1.5px solid rgba(34,197,94,0.45)",
            boxShadow: "0 0 28px 6px rgba(34,197,94,0.18)",
          }}
        >
          <Logo size="md" />
        </div>
        <div className="text-center">
          <h1 className="text-2xl font-bold text-foreground tracking-tight">OrahAI</h1>
          <p className="text-xs text-muted-foreground mt-1">AI-powered coding platform</p>
        </div>
      </div>

      {/* Card */}
      <div
        className="w-full max-w-sm rounded-2xl p-6"
        style={{
          background: "rgba(255,255,255,0.03)",
          border: "1px solid rgba(255,255,255,0.08)",
          boxShadow: "0 8px 40px rgba(0,0,0,0.4)",
        }}
      >
        {/* Tab toggle */}
        <div
          className="flex rounded-xl p-1 mb-6"
          style={{ background: "rgba(255,255,255,0.05)" }}
        >
          {(["signin", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); setError(null); }}
              className="flex-1 py-2 rounded-lg text-sm font-bold transition-all"
              style={
                mode === m
                  ? {
                      background: "#22c55e",
                      color: "#000",
                      boxShadow: "0 0 12px 3px rgba(34,197,94,0.3)",
                    }
                  : { color: "rgba(255,255,255,0.45)" }
              }
            >
              {m === "signin" ? "Sign In" : "Sign Up"}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Name row — signup only */}
          {mode === "signup" && (
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="text-[11px] text-muted-foreground font-bold uppercase tracking-wider mb-1 block">
                  First Name
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Ada"
                  autoComplete="given-name"
                  className="w-full px-3 py-2.5 rounded-xl text-sm bg-transparent text-foreground placeholder:text-muted-foreground/40 outline-none transition-all"
                  style={{
                    border: "1px solid rgba(255,255,255,0.1)",
                    background: "rgba(255,255,255,0.04)",
                  }}
                  onFocus={(e) =>
                    (e.currentTarget.style.borderColor = "rgba(34,197,94,0.6)")
                  }
                  onBlur={(e) =>
                    (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")
                  }
                />
              </div>
              <div className="flex-1">
                <label className="text-[11px] text-muted-foreground font-bold uppercase tracking-wider mb-1 block">
                  Last Name
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Lovelace"
                  autoComplete="family-name"
                  className="w-full px-3 py-2.5 rounded-xl text-sm bg-transparent text-foreground placeholder:text-muted-foreground/40 outline-none transition-all"
                  style={{
                    border: "1px solid rgba(255,255,255,0.1)",
                    background: "rgba(255,255,255,0.04)",
                  }}
                  onFocus={(e) =>
                    (e.currentTarget.style.borderColor = "rgba(34,197,94,0.6)")
                  }
                  onBlur={(e) =>
                    (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")
                  }
                />
              </div>
            </div>
          )}

          {/* Email */}
          <div>
            <label className="text-[11px] text-muted-foreground font-bold uppercase tracking-wider mb-1 block">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-transparent text-foreground placeholder:text-muted-foreground/40 outline-none transition-all"
              style={{
                border: "1px solid rgba(255,255,255,0.1)",
                background: "rgba(255,255,255,0.04)",
              }}
              onFocus={(e) =>
                (e.currentTarget.style.borderColor = "rgba(34,197,94,0.6)")
              }
              onBlur={(e) =>
                (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")
              }
            />
          </div>

          {/* Password */}
          <div>
            <label className="text-[11px] text-muted-foreground font-bold uppercase tracking-wider mb-1 block">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "Min. 6 characters" : "Your password"}
                required
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                className="w-full px-3 py-2.5 pr-10 rounded-xl text-sm bg-transparent text-foreground placeholder:text-muted-foreground/40 outline-none transition-all"
                style={{
                  border: "1px solid rgba(255,255,255,0.1)",
                  background: "rgba(255,255,255,0.04)",
                }}
                onFocus={(e) =>
                  (e.currentTarget.style.borderColor = "rgba(34,197,94,0.6)")
                }
                onBlur={(e) =>
                  (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")
                }
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground/50 hover:text-muted-foreground transition-colors"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div
              className="px-3 py-2 rounded-xl text-xs text-red-400 font-mono"
              style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)" }}
            >
              {error}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl font-bold text-sm transition-all active:scale-95 mt-2 flex items-center justify-center gap-2"
            style={{
              background: loading ? "rgba(34,197,94,0.5)" : "#22c55e",
              color: "#000",
              boxShadow: loading ? "none" : "0 0 20px 4px rgba(34,197,94,0.35)",
            }}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {mode === "signup" ? "Creating account…" : "Signing in…"}
              </>
            ) : mode === "signup" ? (
              "Create Account"
            ) : (
              "Sign In"
            )}
          </button>
        </form>

        {/* Switch mode */}
        <p className="text-center text-xs text-muted-foreground/50 mt-4">
          {mode === "signin" ? (
            <>
              No account?{" "}
              <button
                type="button"
                onClick={() => { setMode("signup"); setError(null); }}
                className="text-green-400 hover:text-green-300 font-semibold"
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => { setMode("signin"); setError(null); }}
                className="text-green-400 hover:text-green-300 font-semibold"
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function AuthGateInner({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated, refetch } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 animate-spin" style={{ color: "#4ade80" }} />
          <p className="text-xs text-muted-foreground font-mono tracking-widest uppercase">
            Loading…
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthForm onSuccess={refetch} />;
  }

  return <>{children}</>;
}

function AuthGate({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <AuthGateInner>{children}</AuthGateInner>
    </AuthProvider>
  );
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
