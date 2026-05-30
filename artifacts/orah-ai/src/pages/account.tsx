import { useState, useEffect, useRef, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { useTheme, THEMES } from "@/hooks/use-theme";
import { Logo } from "@/components/logo";
import { useAuth } from "@workspace/replit-auth-web";
import {
  CreditCard, BarChart2, Pencil, Gift,
  Bell, HelpCircle, BookOpen, Info, Settings,
  LogOut, ExternalLink, ChevronRight, ChevronDown,
  Palette, X, Check, Eye, EyeOff, Copy, Loader2,
  AlertTriangle, FolderCode, MessageSquare, Zap,
  Shield, Mail, Globe, Bot, Cpu, ToggleLeft, ToggleRight,
} from "lucide-react";

const BASE = (import.meta.env.BASE_URL ?? "").replace(/\/+$/, "");

/* ─── iOS-safe body scroll lock ─────────────────────────────────
   overflow:hidden alone doesn't stop iOS Safari rubber-band scroll.
   We fix the body at its current scroll position instead.          */
let _scrollY = 0;
function lockScroll() {
  _scrollY = window.scrollY;
  document.body.style.position = "fixed";
  document.body.style.top = `-${_scrollY}px`;
  document.body.style.left = "0";
  document.body.style.right = "0";
  document.body.style.overflow = "hidden";
}
function unlockScroll() {
  document.body.style.position = "";
  document.body.style.top = "";
  document.body.style.left = "";
  document.body.style.right = "";
  document.body.style.overflow = "";
  window.scrollTo(0, _scrollY);
}

/* ─── Bottom Sheet ────────────────────────────────────────────── */
function Sheet({
  open, onClose, title, children,
}: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  useEffect(() => {
    if (open) lockScroll();
    else unlockScroll();
    return () => unlockScroll();
  }, [open]);

  if (!open) return null;

  /* Portal renders into document.body — escapes any stacking context
     created by <main overflow:hidden> so it always sits above the nav  */
  return createPortal(
    <div className="fixed inset-0 z-[9999] flex flex-col justify-end">
      {/* Backdrop — real button so iOS fires tap reliably */}
      <button
        aria-label="Close"
        onPointerDown={onClose}
        className="absolute inset-0 w-full h-full"
        style={{
          background: "rgba(0,0,0,0.72)",
          backdropFilter: "blur(3px)",
          WebkitBackdropFilter: "blur(3px)",
          border: "none",
          cursor: "default",
          touchAction: "manipulation",
        }}
      />

      {/* Panel */}
      <div
        className="relative bg-card rounded-t-3xl border-t border-border flex flex-col"
        style={{ maxHeight: "88dvh", touchAction: "none" }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Drag handle + title */}
        <div className="flex flex-col items-center px-5 pt-3 pb-4 border-b border-border shrink-0">
          <div className="w-10 h-1 rounded-full bg-border mb-3" />
          <div className="flex items-center justify-between w-full">
            <h2 className="text-base font-bold text-foreground">{title}</h2>
            <button
              onPointerDown={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition-transform"
              style={{
                background: "rgba(255,255,255,0.07)",
                touchAction: "manipulation",
                WebkitTapHighlightColor: "transparent",
              }}
            >
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div
          className="overflow-y-auto flex-1"
          style={{
            WebkitOverflowScrolling: "touch" as React.CSSProperties["WebkitOverflowScrolling"],
            overscrollBehavior: "contain",
            touchAction: "pan-y",
          } as React.CSSProperties}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ─── Shared tap button style ────────────────────────────────── */
const TAP: React.CSSProperties = {
  touchAction: "manipulation",
  WebkitTapHighlightColor: "transparent",
  cursor: "pointer",
  userSelect: "none",
  WebkitUserSelect: "none",
};

/* ─── Field ───────────────────────────────────────────────────── */
function Field({
  label, value, onChange, type = "text", placeholder, autoComplete, rightEl,
}: {
  label: string; value: string; onChange: (v: string) => void;
  type?: string; placeholder?: string; autoComplete?: string;
  rightEl?: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">
        {label}
      </label>
      <div className="relative">
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className="w-full px-3 py-3 rounded-xl text-sm text-foreground bg-transparent outline-none"
          style={{ border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.04)" }}
          onFocus={(e) => (e.currentTarget.style.borderColor = "rgba(34,197,94,0.6)")}
          onBlur={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")}
        />
        {rightEl && <div className="absolute right-3 top-1/2 -translate-y-1/2">{rightEl}</div>}
      </div>
    </div>
  );
}

function ErrBox({ msg }: { msg: string }) {
  return (
    <div className="px-3 py-2 rounded-xl text-xs text-red-400 font-mono"
      style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)" }}>
      {msg}
    </div>
  );
}
function OkBox({ msg }: { msg: string }) {
  return (
    <div className="px-3 py-2 rounded-xl text-xs text-green-400 font-mono flex items-center gap-1.5"
      style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.2)" }}>
      <Check className="w-3.5 h-3.5 flex-shrink-0" /> {msg}
    </div>
  );
}
function SubmitBtn({ loading, label, disabled }: { loading: boolean; label: string; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className="w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition-transform"
      style={{
        ...TAP,
        background: (loading || disabled) ? "rgba(34,197,94,0.4)" : "#22c55e",
        color: "#000",
        boxShadow: (loading || disabled) ? "none" : "0 0 16px 4px rgba(34,197,94,0.3)",
      }}
    >
      {loading ? <><Loader2 className="w-4 h-4 animate-spin" />{label}…</> : label}
    </button>
  );
}

/* ─── Edit Profile ────────────────────────────────────────────── */
function EditProfileSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, refetch } = useAuth();
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (open) {
      setFirstName(user?.firstName ?? "");
      setLastName(user?.lastName ?? "");
      setErr(null); setOk(false);
    }
  }, [open, user]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null); setOk(false); setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/auth/profile`, {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName }),
      });
      const data = await res.json();
      if (!res.ok) { setErr(data.error ?? "Failed to update."); return; }
      await refetch();
      setOk(true);
      setTimeout(() => { setOk(false); onClose(); }, 1000);
    } catch { setErr("Network error."); }
    finally { setLoading(false); }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Edit Profile">
      <form onSubmit={submit} className="p-5 space-y-4">
        <div className="flex gap-3">
          <div className="flex-1">
            <Field label="First Name" value={firstName} onChange={setFirstName} placeholder="Ada" autoComplete="given-name" />
          </div>
          <div className="flex-1">
            <Field label="Last Name" value={lastName} onChange={setLastName} placeholder="Lovelace" autoComplete="family-name" />
          </div>
        </div>
        <Field label="Email" value={user?.email ?? ""} onChange={() => {}} type="email" />
        <p className="text-[11px] text-muted-foreground/50">Email cannot be changed after sign-up.</p>
        {err && <ErrBox msg={err} />}
        {ok && <OkBox msg="Profile updated!" />}
        <SubmitBtn loading={loading} label="Save Changes" />
        <div className="pb-safe" />
      </form>
    </Sheet>
  );
}

/* ─── Change Password ─────────────────────────────────────────── */
function ChangePasswordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (open) { setCurrent(""); setNext(""); setConfirm(""); setErr(null); setOk(false); }
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null); setOk(false);
    if (next !== confirm) { setErr("New passwords don't match."); return; }
    if (next.length < 6) { setErr("Password must be at least 6 characters."); return; }
    setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/auth/password`, {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = await res.json();
      if (!res.ok) { setErr(data.error ?? "Failed."); return; }
      setOk(true);
      setTimeout(() => { setOk(false); onClose(); }, 1200);
    } catch { setErr("Network error."); }
    finally { setLoading(false); }
  };

  const toggle = (show: boolean, set: (v: boolean) => void) => (
    <button
      type="button"
      onPointerDown={(e) => { e.preventDefault(); set(!show); }}
      style={TAP}
      className="text-muted-foreground/50 hover:text-muted-foreground p-1"
    >
      {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  );

  return (
    <Sheet open={open} onClose={onClose} title="Change Password">
      <form onSubmit={submit} className="p-5 space-y-4">
        <Field label="Current Password" value={current} onChange={setCurrent}
          type={showCurrent ? "text" : "password"} autoComplete="current-password"
          placeholder="Your current password" rightEl={toggle(showCurrent, setShowCurrent)} />
        <Field label="New Password" value={next} onChange={setNext}
          type={showNext ? "text" : "password"} autoComplete="new-password"
          placeholder="Min. 6 characters" rightEl={toggle(showNext, setShowNext)} />
        <Field label="Confirm New Password" value={confirm} onChange={setConfirm}
          type={showNext ? "text" : "password"} autoComplete="new-password"
          placeholder="Repeat new password" />
        {err && <ErrBox msg={err} />}
        {ok && <OkBox msg="Password changed!" />}
        <SubmitBtn loading={loading} label="Change Password" disabled={!current || !next || !confirm} />
        <div className="pb-safe" />
      </form>
    </Sheet>
  );
}

/* ─── Billing ─────────────────────────────────────────────────── */
const PLAN_STORAGE_KEY = "orahai-user-plan";

function BillingSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [currentPlan, setCurrentPlan] = useState<"free" | "core">(() =>
    (localStorage.getItem(PLAN_STORAGE_KEY) as "free" | "core") ?? "free"
  );
  const [loading, setLoading] = useState(false);
  const [msgCount, setMsgCount] = useState(0);

  useEffect(() => {
    if (!open) return;
    fetch(`${BASE}/api/auth/usage`, { credentials: "include" })
      .then(r => r.json())
      .then(d => {
        const p = (d.plan as string ?? "free").toLowerCase() as "free" | "core";
        setCurrentPlan(p);
        setMsgCount(d.messages ?? 0);
        localStorage.setItem(PLAN_STORAGE_KEY, p);
      })
      .catch(() => {});
  }, [open]);

  const setPlan = async (plan: "free" | "core") => {
    if (loading || plan === currentPlan) return;
    setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/auth/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ plan }),
      });
      if (res.ok) {
        setCurrentPlan(plan);
        localStorage.setItem(PLAN_STORAGE_KEY, plan);
        // Also clear AI config override so it respects new plan
        const existing = JSON.parse(localStorage.getItem("orahai-ai-config") ?? "{}");
        localStorage.setItem("orahai-ai-config", JSON.stringify({
          ...existing,
          mode: plan === "core" ? "default" : existing.mode ?? "default",
        }));
      }
    } finally {
      setLoading(false);
    }
  };

  const isCore = currentPlan === "core";
  const msgLimit = isCore ? 1000 : 100;
  const msgPct = Math.min(100, Math.round((msgCount / msgLimit) * 100));

  return (
    <Sheet open={open} onClose={onClose} title="Billing">
      <div className="p-5 space-y-4">

        {/* Current plan banner */}
        <div className="rounded-2xl p-4 space-y-3"
          style={{
            background: isCore ? "rgba(220,38,38,0.08)" : "rgba(34,197,94,0.07)",
            border: `1px solid ${isCore ? "rgba(220,38,38,0.3)" : "rgba(34,197,94,0.25)"}`,
          }}>
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                {isCore && <Zap className="w-3.5 h-3.5 shrink-0" style={{ color: "#ef4444" }} />}
                <p className="font-bold text-foreground text-sm">{isCore ? "Core Plan" : "Free Plan"}</p>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isCore ? "Unlimited projects · 1,000 AI messages/month" : "5 projects · 100 AI messages/month"}
              </p>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold"
              style={{ background: isCore ? "#dc2626" : "#16a34a", color: "#fff" }}>ACTIVE</span>
          </div>
          <div className="w-full rounded-full overflow-hidden" style={{ height: 4, background: "rgba(255,255,255,0.08)" }}>
            <div style={{ width: `${msgPct}%`, height: "100%", background: isCore ? "#ef4444" : "#22c55e", borderRadius: 999, transition: "width 0.4s ease" }} />
          </div>
          <p className="text-[11px] text-muted-foreground">
            {msgCount} / {msgLimit} AI messages used this month
            {isCore && " · " }{isCore && <span style={{ color: "#4ade80" }}>GPT-4o-mini active</span>}
            {!isCore && " · " }{!isCore && <span className="text-muted-foreground">Free AI (Ollama) or upgrade</span>}
          </p>
        </div>

        {/* Upgrade / Downgrade */}
        {!isCore ? (
          <div className="rounded-2xl p-4 space-y-3"
            style={{ background: "rgba(220,38,38,0.07)", border: "1px solid rgba(220,38,38,0.25)" }}>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 shrink-0" style={{ color: "#ef4444" }} />
              <p className="font-bold text-sm text-foreground">Core Plan — $12/mo</p>
            </div>
            <ul className="space-y-1.5">
              {["Unlimited projects", "1,000 AI messages/month", "GPT-4o-mini cloud AI — automatic", "Priority support"].map(f => (
                <li key={f} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Check className="w-3 h-3 text-green-400 shrink-0" />{f}
                </li>
              ))}
            </ul>
            <button
              onClick={() => setPlan("core")}
              disabled={loading}
              className="w-full py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2"
              style={{ ...TAP, background: "#dc2626", boxShadow: "0 0 16px 4px rgba(220,38,38,0.3)", opacity: loading ? 0.7 : 1 }}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              {loading ? "Activating…" : "Upgrade to Core — Activate AI"}
            </button>
          </div>
        ) : (
          <div className="rounded-2xl p-4 space-y-3"
            style={{ background: "rgba(34,197,94,0.05)", border: "1px solid rgba(34,197,94,0.2)" }}>
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 shrink-0" style={{ color: "#4ade80" }} />
              <p className="font-bold text-sm" style={{ color: "#4ade80" }}>GPT-4o-mini Active</p>
            </div>
            <p className="text-xs text-muted-foreground">
              Your AI chat is powered by OrahAI cloud. No setup needed — it just works.
            </p>
            <button
              onClick={() => setPlan("free")}
              disabled={loading}
              className="w-full py-2 rounded-xl text-xs font-medium text-muted-foreground flex items-center justify-center gap-2"
              style={{ ...TAP, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)" }}
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Downgrade to Free
            </button>
          </div>
        )}

        <div className="rounded-xl p-4 flex items-center gap-3"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
          <CreditCard className="w-4 h-4 text-muted-foreground shrink-0" />
          <div>
            <p className="text-sm text-foreground font-medium">{isCore ? "Core plan active" : "No payment method"}</p>
            <p className="text-xs text-muted-foreground">{isCore ? "You are on the Core plan" : "Add a card to upgrade"}</p>
          </div>
        </div>
        <div className="pb-safe" />
      </div>
    </Sheet>
  );
}

/* ─── Usage ───────────────────────────────────────────────────── */
function UsageSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [data, setData] = useState<{ projects: number; messages: number; plan: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch(`${BASE}/api/auth/usage`, { credentials: "include" })
      .then(r => r.json()).then(setData).catch(() => {}).finally(() => setLoading(false));
  }, [open]);

  const stats = [
    { icon: FolderCode, label: "Projects", value: data?.projects ?? "—", color: "#4ade80" },
    { icon: MessageSquare, label: "AI Messages", value: data?.messages ?? "—", color: "#60a5fa" },
    { icon: Zap, label: "Plan", value: data?.plan ?? "Free", color: "#f59e0b" },
  ];

  return (
    <Sheet open={open} onClose={onClose} title="Usage">
      <div className="p-5 space-y-4">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin" style={{ color: "#4ade80" }} />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              {stats.map(({ icon: Icon, label, value, color }) => (
                <div key={label} className="rounded-2xl p-3 flex flex-col items-center gap-1.5 text-center"
                  style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" }}>
                  <Icon className="w-5 h-5" style={{ color }} />
                  <p className="text-xl font-bold text-foreground">{String(value)}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</p>
                </div>
              ))}
            </div>
            <div className="rounded-2xl p-4 space-y-2"
              style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Monthly AI messages</span>
                <span className="text-foreground font-mono">{data?.messages ?? 0} / 100</span>
              </div>
              <div className="w-full rounded-full overflow-hidden" style={{ height: 5, background: "rgba(255,255,255,0.08)" }}>
                <div style={{
                  width: `${Math.min(100, ((data?.messages ?? 0) / 100) * 100)}%`,
                  height: "100%", background: "#4ade80", borderRadius: 999, transition: "width 0.5s ease",
                }} />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground/60 text-center">
              Usage resets on the 1st of each month.
            </p>
          </>
        )}
        <div className="pb-safe" />
      </div>
    </Sheet>
  );
}

/* ─── Notifications ───────────────────────────────────────────── */
function NotificationsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Notifications">
      <div className="p-5 flex flex-col items-center justify-center gap-4 py-16">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <Bell className="w-7 h-7 text-muted-foreground" />
        </div>
        <div className="text-center">
          <p className="text-sm font-semibold text-foreground">No notifications</p>
          <p className="text-xs text-muted-foreground mt-1">You're all caught up!</p>
        </div>
        <div className="pb-safe" />
      </div>
    </Sheet>
  );
}

/* ─── Refer ───────────────────────────────────────────────────── */
function ReferSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const code = `ORAH-${(user?.id ?? "").slice(0, 8).toUpperCase()}`;
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard?.writeText(code).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    }).catch(() => {
      /* fallback for older iOS */
      const el = document.createElement("textarea");
      el.value = code;
      el.style.position = "fixed"; el.style.opacity = "0";
      document.body.appendChild(el); el.focus(); el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <Sheet open={open} onClose={onClose} title="Refer & Earn">
      <div className="p-5 space-y-5">
        <div className="rounded-2xl p-4 text-center space-y-1"
          style={{ background: "rgba(34,197,94,0.07)", border: "1px solid rgba(34,197,94,0.2)" }}>
          <p className="text-2xl font-bold" style={{ color: "#4ade80" }}>+1 Month Free</p>
          <p className="text-xs text-muted-foreground">for every friend who upgrades</p>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Your referral code</p>
          <button
            onClick={copy}
            className="w-full flex items-center justify-between px-4 py-3.5 rounded-xl active:scale-95 transition-transform"
            style={{ ...TAP, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
          >
            <span className="font-mono font-bold text-foreground tracking-widest">{code}</span>
            {copied
              ? <Check className="w-4 h-4 shrink-0" style={{ color: "#4ade80" }} />
              : <Copy className="w-4 h-4 text-muted-foreground shrink-0" />}
          </button>
          {copied && <p className="text-[11px] text-green-400 mt-1.5 text-center">Copied to clipboard!</p>}
        </div>

        <ul className="space-y-2">
          {[
            "Share your code with friends",
            "They sign up and upgrade to Core",
            "You both get 1 month free",
          ].map((step, i) => (
            <li key={i} className="flex items-start gap-3 text-sm text-muted-foreground">
              <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5"
                style={{ background: "rgba(34,197,94,0.15)", color: "#4ade80" }}>{i + 1}</span>
              {step}
            </li>
          ))}
        </ul>
        <div className="pb-safe" />
      </div>
    </Sheet>
  );
}

/* ─── Help ────────────────────────────────────────────────────── */
function HelpSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const faqs = [
    { q: "How do I create a project?", a: "Tap the + Create tab in the bottom nav, fill in a name and language, and hit Create." },
    { q: "How does the AI work?", a: "OrahAI uses GPT-4o-mini to answer coding questions, review code, and help you build faster." },
    { q: "Can I import from GitHub?", a: "Yes — use the Import button on the home screen to paste a GitHub repo URL." },
    { q: "How do I run my project?", a: "Open a project workspace and tap the Preview tab to start the live runner." },
    { q: "Is my code private?", a: "Yes. Projects are private by default. Only you can see them." },
  ];
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  return (
    <Sheet open={open} onClose={onClose} title="Help & FAQ">
      <div className="p-5 space-y-3">
        {faqs.map((faq, i) => (
          <div key={i} className="rounded-xl overflow-hidden"
            style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
            <button
              onClick={() => setOpenIdx(openIdx === i ? null : i)}
              className="w-full flex items-center justify-between px-4 py-3.5 text-left"
              style={TAP}
            >
              <span className="text-sm font-medium text-foreground pr-4">{faq.q}</span>
              <ChevronDown className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${openIdx === i ? "rotate-180" : ""}`} />
            </button>
            {openIdx === i && (
              <div className="px-4 pb-3.5 text-sm text-muted-foreground border-t border-border pt-3">{faq.a}</div>
            )}
          </div>
        ))}

        <div className="rounded-xl p-4 space-y-3 mt-2"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Contact Support</p>
          <a
            href="mailto:support@orahai.app"
            className="flex items-center gap-3 text-sm text-foreground hover:text-green-400 transition-colors"
            style={TAP}
          >
            <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
            support@orahai.app
          </a>
        </div>
        <div className="pb-safe" />
      </div>
    </Sheet>
  );
}

/* ─── About ───────────────────────────────────────────────────── */
function AboutSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="About OrahAI">
      <div className="p-5 space-y-5">
        <div className="flex flex-col items-center gap-3 py-4">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center"
            style={{ background: "rgba(34,197,94,0.1)", border: "1.5px solid rgba(34,197,94,0.4)", boxShadow: "0 0 24px 6px rgba(34,197,94,0.2)" }}>
            <Logo size="md" />
          </div>
          <div className="text-center">
            <p className="font-bold text-lg text-foreground">OrahAI</p>
            <p className="text-xs text-muted-foreground">Version 1.0.0</p>
          </div>
        </div>

        {[
          { icon: Globe, label: "Website", value: "orahai.app" },
          { icon: Shield, label: "Privacy Policy", value: "orahai.app/privacy" },
          { icon: BookOpen, label: "Terms of Service", value: "orahai.app/terms" },
        ].map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center gap-3 px-4 py-3 rounded-xl"
            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
            <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="flex-1 text-sm text-foreground">{label}</span>
            <span className="text-xs text-muted-foreground font-mono">{value}</span>
          </div>
        ))}

        <p className="text-[11px] text-muted-foreground/50 text-center pb-safe">
          Built with ❤️ using React, Express, and GPT-4o
        </p>
      </div>
    </Sheet>
  );
}

/* ─── Manage Account ──────────────────────────────────────────── */
function ManageAccountSheet({
  open, onClose, onChangePassword,
}: { open: boolean; onClose: () => void; onChangePassword: () => void }) {
  const { user, logout } = useAuth();
  const [deleteStep, setDeleteStep] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { if (!open) setDeleteStep(0); }, [open]);

  const doDelete = async () => {
    setDeleting(true);
    try {
      await fetch(`${BASE}/api/auth/account`, { method: "DELETE", credentials: "include" });
      await logout();
    } catch { setDeleting(false); }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Manage Account">
      <div className="p-5 space-y-4">
        <div className="rounded-xl p-4 space-y-2"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Signed in as</p>
          <div className="flex items-center gap-2 text-sm">
            <Mail className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <span className="text-foreground truncate">{user?.email}</span>
          </div>
        </div>

        <button
          onClick={() => { onClose(); setTimeout(onChangePassword, 220); }}
          className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl active:bg-secondary/60 transition-colors text-left"
          style={{ ...TAP, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
        >
          <Shield className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className="flex-1 text-sm font-medium text-foreground">Change Password</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </button>

        <div className="rounded-xl overflow-hidden"
          style={{ border: "1px solid rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.05)" }}>
          {deleteStep === 0 ? (
            <button
              onClick={() => setDeleteStep(1)}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
              style={TAP}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: "#ef4444" }} />
              <span className="text-sm font-medium" style={{ color: "#ef4444" }}>Delete Account</span>
            </button>
          ) : (
            <div className="p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "#ef4444" }} />
                <p className="text-sm text-foreground">
                  This will <strong>permanently delete</strong> your account and all projects. This cannot be undone.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setDeleteStep(0)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold text-foreground"
                  style={{ ...TAP, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)" }}
                >
                  Cancel
                </button>
                <button
                  onClick={doDelete}
                  disabled={deleting}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-1.5"
                  style={{ ...TAP, background: "#dc2626" }}
                >
                  {deleting ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Deleting…</> : "Yes, Delete"}
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="pb-safe" />
      </div>
    </Sheet>
  );
}

/* ─── AI Model Config ─────────────────────────────────────────── */
const AI_CONFIG_KEY = "orahai-ai-config";
type AiMode = "default" | "ollama";
interface AiConfig { mode: AiMode; ollamaUrl: string; ollamaModel: string; }
const DEFAULT_AI_CONFIG: AiConfig = { mode: "default", ollamaUrl: "http://localhost:11434/v1", ollamaModel: "llama3" };

function AiModelSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [plan, setPlanState] = useState<"free" | "core">(() =>
    (localStorage.getItem(PLAN_STORAGE_KEY) as "free" | "core") ?? "free"
  );
  const [cfg, setCfg] = useState<AiConfig>(() => {
    try { return { ...DEFAULT_AI_CONFIG, ...JSON.parse(localStorage.getItem(AI_CONFIG_KEY) ?? "{}") }; }
    catch { return DEFAULT_AI_CONFIG; }
  });
  const [saved, setSaved] = useState(false);

  // Re-read plan from localStorage when sheet opens (may have changed in BillingSheet)
  useEffect(() => {
    if (open) {
      setPlanState((localStorage.getItem(PLAN_STORAGE_KEY) as "free" | "core") ?? "free");
    }
  }, [open]);

  const save = () => {
    localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(cfg));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const MODELS = ["llama3", "llama3.1", "mistral", "deepseek-coder", "phi3", "codellama", "gemma2"];
  const isCore = plan === "core";

  return (
    <Sheet open={open} onClose={onClose} title="AI Model">
      <div className="p-5 space-y-5">

        {/* Plan badge */}
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl"
          style={{
            background: isCore ? "rgba(220,38,38,0.08)" : "rgba(255,255,255,0.03)",
            border: `1px solid ${isCore ? "rgba(220,38,38,0.3)" : "rgba(255,255,255,0.08)"}`,
          }}>
          {isCore
            ? <Zap className="w-4 h-4 shrink-0" style={{ color: "#ef4444" }} />
            : <Bot className="w-4 h-4 shrink-0 text-muted-foreground" />}
          <div className="flex-1">
            <p className="text-sm font-semibold text-foreground">{isCore ? "Core Plan" : "Free Plan"}</p>
            <p className="text-[11px] text-muted-foreground">
              {isCore ? "AI is managed automatically — GPT-4o-mini cloud" : "Configure your AI below"}
            </p>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-bold"
            style={{ background: isCore ? "#dc2626" : "#16a34a", color: "#fff" }}>
            {isCore ? "CORE" : "FREE"}
          </span>
        </div>

        {/* Core plan — locked to cloud AI */}
        {isCore ? (
          <div className="rounded-2xl p-4 space-y-3"
            style={{ background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.2)" }}>
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 shrink-0" style={{ color: "#4ade80" }} />
              <p className="text-sm font-semibold" style={{ color: "#4ade80" }}>GPT-4o-mini · OrahAI Cloud</p>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Your Core plan automatically uses OrahAI's cloud AI. No configuration needed — every project chat uses GPT-4o-mini.
            </p>
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: "#4ade80" }} />
              Active on all projects
            </div>
          </div>
        ) : (
          /* Free plan — manual mode toggle */
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Mode</p>
            {(["default", "ollama"] as AiMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setCfg(c => ({ ...c, mode }))}
                className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left transition-all"
                style={{
                  ...TAP,
                  background: cfg.mode === mode ? "rgba(34,197,94,0.1)" : "rgba(255,255,255,0.03)",
                  border: `1px solid ${cfg.mode === mode ? "rgba(34,197,94,0.4)" : "rgba(255,255,255,0.08)"}`,
                }}
              >
                {cfg.mode === mode
                  ? <ToggleRight className="w-5 h-5 shrink-0" style={{ color: "#4ade80" }} />
                  : <ToggleLeft className="w-5 h-5 shrink-0 text-muted-foreground" />}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold" style={{ color: cfg.mode === mode ? "#4ade80" : undefined }}>
                    {mode === "default" ? "OrahAI Cloud (limited)" : "Custom Ollama / LLaMA"}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {mode === "default" ? "GPT-4o-mini · 100 messages/mo on free tier" : "Your own free local AI — zero API cost"}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Ollama config — only shown when mode=ollama */}
        {cfg.mode === "ollama" && (
          <div className="space-y-4 rounded-2xl p-4"
            style={{ background: "rgba(34,197,94,0.05)", border: "1px solid rgba(34,197,94,0.2)" }}>
            <div className="flex items-center gap-2 mb-1">
              <Cpu className="w-3.5 h-3.5 shrink-0" style={{ color: "#4ade80" }} />
              <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: "#4ade80" }}>
                Ollama Config
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground font-medium">Server URL</label>
              <input
                type="url"
                value={cfg.ollamaUrl}
                onChange={e => setCfg(c => ({ ...c, ollamaUrl: e.target.value }))}
                placeholder="http://localhost:11434/v1"
                className="w-full px-3 py-2.5 rounded-xl text-sm bg-background border border-border text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary transition-colors font-mono"
              />
              <p className="text-[10px] text-muted-foreground">Must end in /v1 for OpenAI-compat mode</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground font-medium">Model</label>
              <input
                type="text"
                value={cfg.ollamaModel}
                onChange={e => setCfg(c => ({ ...c, ollamaModel: e.target.value }))}
                placeholder="llama3"
                list="ollama-models"
                className="w-full px-3 py-2.5 rounded-xl text-sm bg-background border border-border text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary transition-colors font-mono"
              />
              <datalist id="ollama-models">
                {MODELS.map(m => <option key={m} value={m} />)}
              </datalist>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {MODELS.map(m => (
                  <button
                    key={m}
                    onClick={() => setCfg(c => ({ ...c, ollamaModel: m }))}
                    className="px-2 py-0.5 rounded-full text-[10px] font-mono transition-all"
                    style={{
                      ...TAP,
                      background: cfg.ollamaModel === m ? "rgba(34,197,94,0.2)" : "rgba(255,255,255,0.05)",
                      border: `1px solid ${cfg.ollamaModel === m ? "rgba(34,197,94,0.5)" : "rgba(255,255,255,0.1)"}`,
                      color: cfg.ollamaModel === m ? "#4ade80" : undefined,
                    }}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl p-3 space-y-1"
              style={{ background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.07)" }}>
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Setup in 3 commands</p>
              {["curl -fsSL https://ollama.com/install.sh | sh", `ollama pull ${cfg.ollamaModel || "llama3"}`, "ollama serve"].map((cmd, i) => (
                <p key={i} className="text-[11px] font-mono text-foreground/80 break-all">{cmd}</p>
              ))}
            </div>
          </div>
        )}

        <button
          onClick={save}
          className="w-full py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all"
          style={{
            background: saved ? "rgba(34,197,94,0.2)" : "#22c55e",
            color: saved ? "#4ade80" : "#000",
            border: saved ? "1px solid rgba(34,197,94,0.5)" : "none",
            ...TAP,
          }}
        >
          {saved ? <><Check className="w-4 h-4" /> Saved!</> : "Save Settings"}
        </button>
        <div className="pb-safe" />
      </div>
    </Sheet>
  );
}

/* ─── Main Account Page ────────────────────────────────────────── */
type ActiveSheet =
  | "editProfile" | "billing" | "usage" | "refer"
  | "notifications" | "help" | "about" | "manageAccount" | "changePassword"
  | "aiModel"
  | null;

export function AccountPage() {
  const { theme } = useTheme();
  const currentThemeLabel = THEMES.find((t) => t.value === theme)?.label ?? "Dark";
  const [themeOpen, setThemeOpen] = useState(false);
  const [sheet, setSheet] = useState<ActiveSheet>(null);
  const { user, logout } = useAuth();

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ")
    || user?.email?.split("@")[0] || "User";
  const initials = displayName.slice(0, 2).toUpperCase() || "OR";

  const open = (s: ActiveSheet) => setSheet(s);
  const close = () => setSheet(null);

  /* ── Row component with proper iOS touch handling ── */
  function Row({
    icon: Icon, label, badge, external, chevron = true, redIcon, onTap,
  }: {
    icon: React.ElementType; label: string; badge?: string | null;
    external?: boolean; chevron?: boolean; redIcon?: boolean; onTap: () => void;
  }) {
    return (
      <button
        onClick={onTap}
        className="w-full flex items-center gap-3 px-4 py-[14px] hover:bg-secondary/40 active:bg-secondary/70 transition-colors text-left"
        style={TAP}
      >
        <Icon className="w-4 h-4 shrink-0" style={redIcon ? { color: "#ef4444" } : undefined}
          data-class={redIcon ? "" : "text-muted-foreground"} />
        <span className="flex-1 text-sm text-foreground font-medium">{label}</span>
        {badge != null && badge !== "" && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
            style={{ background: "#ef4444", boxShadow: "0 0 6px 2px rgba(239,68,68,0.4)" }}>
            {badge}
          </span>
        )}
        {external && <ExternalLink className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
        {chevron && !external && <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>
    );
  }

  const SECTIONS: {
    label: string | null;
    items: Parameters<typeof Row>[0][];
  }[] = [
    {
      label: null,
      items: [
        { icon: CreditCard, label: "Billing", badge: "!", onTap: () => open("billing") },
        { icon: BarChart2, label: "Usage", onTap: () => open("usage") },
      ],
    },
    {
      label: "PROFILE",
      items: [
        { icon: Pencil, label: "Edit Profile", onTap: () => open("editProfile") },
        { icon: Gift, label: "Refer and earn credits", onTap: () => open("refer") },
      ],
    },
    {
      label: "NOTIFICATIONS",
      items: [
        { icon: Bell, label: "Notifications", onTap: () => open("notifications") },
      ],
    },
    {
      label: "AI",
      items: [
        { icon: Bot, label: "AI Model", badge: null, onTap: () => open("aiModel") },
      ],
    },
    {
      label: "SUPPORT",
      items: [
        { icon: HelpCircle, label: "Help & FAQ", onTap: () => open("help") },
        {
          icon: BookOpen, label: "Docs", external: true, chevron: false,
          onTap: () => window.open("https://orahai.app/docs", "_blank"),
        },
      ],
    },
    {
      label: "OTHER",
      items: [
        { icon: Info, label: "About OrahAI", onTap: () => open("about") },
        { icon: Settings, label: "Manage Account", onTap: () => open("manageAccount") },
      ],
    },
  ];

  return (
    <div className="flex-1 overflow-auto bg-background" style={{ WebkitOverflowScrolling: "touch" } as React.CSSProperties}>
      <div className="max-w-2xl mx-auto px-4 pb-8 space-y-5 pt-4">

        {/* Top bar */}
        <div className="flex items-center justify-between pb-2">
          <Logo size="sm" />
          <span className="text-sm font-semibold text-muted-foreground">Account</span>
        </div>

        {/* Profile header */}
        <div className="flex items-center gap-4">
          <button onClick={() => open("editProfile")} className="relative group shrink-0" style={TAP}>
            <div className="w-20 h-20 rounded-full flex items-center justify-center overflow-hidden"
              style={{
                background: "rgba(34,197,94,0.12)",
                border: "2px solid rgba(34,197,94,0.5)",
                boxShadow: "0 0 18px 4px rgba(34,197,94,0.25)",
              }}>
              {user?.profileImageUrl ? (
                <img src={user.profileImageUrl} alt={displayName} className="w-full h-full object-cover" />
              ) : (
                <span className="text-2xl font-bold" style={{ color: "#4ade80" }}>{initials}</span>
              )}
            </div>
            <div className="absolute inset-0 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity"
              style={{ background: "rgba(0,0,0,0.5)" }}>
              <Pencil className="w-5 h-5 text-white" />
            </div>
            <span className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full border-2 border-background"
              style={{ background: "#22c55e", boxShadow: "0 0 6px 2px rgba(34,197,94,0.5)" }} />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xl font-bold text-foreground truncate">{displayName}</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                style={{ background: "#dc2626", boxShadow: "0 0 8px 2px rgba(220,38,38,0.4)" }}>
                + Core
              </span>
            </div>
            {user?.email && (
              <p className="text-sm text-muted-foreground mt-0.5 truncate">{user.email}</p>
            )}
            <button onClick={() => open("editProfile")}
              className="text-[11px] text-green-400 mt-1 hover:text-green-300 transition-colors"
              style={TAP}>
              Edit profile →
            </button>
          </div>
        </div>

        {/* Sections */}
        {SECTIONS.map((section, si) => (
          <div key={si} className="space-y-1">
            {section.label && (
              <p className="text-[11px] font-semibold tracking-widest text-muted-foreground px-1 mb-2 uppercase">
                {section.label}
              </p>
            )}
            <div className="rounded-2xl overflow-hidden border border-border divide-y divide-border bg-card">
              {section.items.map((item, ii) => (
                <Row key={ii} {...item} />
              ))}
            </div>
          </div>
        ))}

        {/* Theme */}
        <div className="space-y-1">
          <p className="text-[11px] font-semibold tracking-widest text-muted-foreground px-1 mb-2 uppercase">THEME</p>
          <div className="rounded-2xl overflow-hidden border border-border bg-card">
            <button
              className="w-full flex items-center gap-3 px-4 py-[14px] hover:bg-secondary/40 active:bg-secondary/70 transition-colors text-left"
              onClick={() => setThemeOpen(!themeOpen)}
              style={TAP}
            >
              <Palette className="w-4 h-4 text-muted-foreground shrink-0" />
              <span className="flex-1 text-sm text-foreground font-medium">Theme</span>
              <span className="text-sm text-muted-foreground mr-1">{currentThemeLabel}</span>
              {themeOpen
                ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
            </button>
            {themeOpen && (
              <div className="border-t border-border px-4 py-4"><ThemeSwitcher /></div>
            )}
          </div>
        </div>

        {/* Log out */}
        <div className="rounded-2xl overflow-hidden bg-card"
          style={{ border: "1px solid rgba(239,68,68,0.35)", boxShadow: "0 0 12px 2px rgba(239,68,68,0.1)" }}>
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-4 py-[14px] hover:bg-red-500/10 active:bg-red-500/20 transition-colors text-left"
            style={TAP}
          >
            <LogOut className="w-4 h-4 shrink-0" style={{ color: "#ef4444" }} />
            <span className="flex-1 text-sm font-bold" style={{ color: "#ef4444" }}>Log Out</span>
          </button>
        </div>

        <div style={{ height: "env(safe-area-inset-bottom, 16px)" }} />
      </div>

      {/* Sheets */}
      <EditProfileSheet open={sheet === "editProfile"} onClose={close} />
      <BillingSheet open={sheet === "billing"} onClose={close} />
      <UsageSheet open={sheet === "usage"} onClose={close} />
      <ReferSheet open={sheet === "refer"} onClose={close} />
      <NotificationsSheet open={sheet === "notifications"} onClose={close} />
      <HelpSheet open={sheet === "help"} onClose={close} />
      <AboutSheet open={sheet === "about"} onClose={close} />
      <ManageAccountSheet
        open={sheet === "manageAccount"}
        onClose={close}
        onChangePassword={() => open("changePassword")}
      />
      <ChangePasswordSheet open={sheet === "changePassword"} onClose={close} />
      <AiModelSheet open={sheet === "aiModel"} onClose={close} />
    </div>
  );
}
