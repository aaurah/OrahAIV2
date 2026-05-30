import { useState, useEffect, useCallback } from "react";
import {
  Activity, Users, Database, FileCode2, MessageSquare, Cpu, MemoryStick,
  Clock, Server, Trash2, RefreshCw, AlertTriangle, ChevronRight,
  Search, Globe, Lock, Terminal, Zap, ShieldAlert, ToggleLeft, ToggleRight,
  X, CheckCircle, BarChart2, FolderCode, LogOut
} from "lucide-react";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function apiFetch(path: string, opts?: RequestInit) {
  return fetch(`${BASE}${path}`, { credentials: "include", ...opts });
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface Stats {
  totalProjects: number;
  totalFiles: number;
  totalMessages: number;
  totalUsers: number;
}
interface SystemInfo {
  platform: string;
  arch: string;
  cpus: number;
  totalMemMb: number;
  freeMemMb: number;
  uptimeHours: number;
  nodeVersion: string;
  maintenanceMode: boolean;
}
interface OverviewData {
  stats: Stats;
  recentUsers: UserRow[];
  recentProjects: ProjectRow[];
  systemInfo: SystemInfo;
}
interface UserRow {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
  createdAt: string;
}
interface ProjectRow {
  id: number;
  name: string;
  description: string | null;
  language: string;
  isPublic: boolean;
  createdAt: string;
  deletedAt: string | null;
  fileCount?: number;
  messageCount?: number;
}
interface LogEntry {
  id: number;
  projectId: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  projectName: string | null;
}

// ─── Tab type ─────────────────────────────────────────────────────────────────
type Tab = "overview" | "users" | "projects" | "logs" | "system" | "danger";

// ─── Util ─────────────────────────────────────────────────────────────────────
function fmt(n?: number) {
  if (n === undefined || n === null) return "—";
  return n.toLocaleString();
}
function relTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(iso).toLocaleDateString();
}

const LANG_COLORS: Record<string, string> = {
  typescript: "#3b82f6",
  javascript: "#f59e0b",
  python: "#22c55e",
  rust: "#f97316",
  go: "#06b6d4",
  ruby: "#ef4444",
  java: "#8b5cf6",
  php: "#a855f7",
};

// ─── Toast ────────────────────────────────────────────────────────────────────
function useToast() {
  const [toasts, setToasts] = useState<{ id: number; msg: string; type: "ok" | "err" }[]>([]);
  const show = useCallback((msg: string, type: "ok" | "err" = "ok") => {
    const id = Date.now();
    setToasts(t => [...t, { id, msg, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3200);
  }, []);
  return { toasts, show };
}

// ─── Confirm modal ────────────────────────────────────────────────────────────
function ConfirmModal({ msg, onConfirm, onCancel }: { msg: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.8)", backdropFilter: "blur(4px)" }}>
      <div className="bg-card border border-border rounded-2xl p-6 w-full max-w-sm space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)" }}>
            <AlertTriangle className="w-4.5 h-4.5" style={{ color: "#ef4444" }} />
          </div>
          <p className="text-sm font-medium text-foreground">{msg}</p>
        </div>
        <div className="flex gap-3">
          <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-muted-foreground"
            style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)" }}>
            Cancel
          </button>
          <button onClick={onConfirm} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background: "#dc2626", boxShadow: "0 0 12px 2px rgba(220,38,38,0.3)" }}>
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Stat card ────────────────────────────────────────────────────────────────
function StatCard({ title, value, icon: Icon, color, loading }: {
  title: string; value?: number; icon: any; color: string; loading: boolean;
}) {
  return (
    <div className="rounded-2xl p-4 space-y-3 border border-border"
      style={{ background: "rgba(255,255,255,0.03)" }}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70 font-mono">{title}</span>
        <div className="w-7 h-7 rounded-lg flex items-center justify-center"
          style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
          <Icon className="w-3.5 h-3.5" style={{ color }} />
        </div>
      </div>
      {loading
        ? <div className="h-8 w-20 rounded-lg animate-pulse" style={{ background: "rgba(255,255,255,0.07)" }} />
        : <div className="text-2xl font-bold font-mono tracking-tight text-foreground">{fmt(value)}</div>
      }
    </div>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────
function SectionHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-4">
      <div>
        <h2 className="text-sm font-bold font-mono tracking-wider uppercase text-foreground">{title}</h2>
        {subtitle && <p className="text-xs text-muted-foreground/60 font-mono mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────
export function AdminPanel() {
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [projects, setProjects] = useState<ProjectRow[] | null>(null);
  const [logs, setLogs] = useState<LogEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [projectSearch, setProjectSearch] = useState("");
  const [logSearch, setLogSearch] = useState("");
  const [confirm, setConfirm] = useState<{ msg: string; action: () => Promise<void> } | null>(null);
  const [maintenance, setMaintenance] = useState(false);
  const { toasts, show } = useToast();

  const loadOverview = useCallback(async () => {
    setLoading(true);
    const r = await apiFetch("/api/admin/overview");
    if (r.ok) {
      const d = await r.json();
      setOverview(d);
      setMaintenance(d.systemInfo.maintenanceMode);
    }
    setLoading(false);
  }, []);

  const loadUsers = useCallback(async () => {
    if (users) return;
    setLoading(true);
    const r = await apiFetch("/api/admin/users");
    if (r.ok) setUsers(await r.json());
    setLoading(false);
  }, [users]);

  const loadProjects = useCallback(async () => {
    if (projects) return;
    setLoading(true);
    const r = await apiFetch("/api/admin/projects");
    if (r.ok) setProjects(await r.json());
    setLoading(false);
  }, [projects]);

  const loadLogs = useCallback(async () => {
    if (logs) return;
    setLoading(true);
    const r = await apiFetch("/api/admin/logs");
    if (r.ok) setLogs(await r.json());
    setLoading(false);
  }, [logs]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === "users") loadUsers();
    if (tab === "projects") loadProjects();
    if (tab === "logs") loadLogs();
  }, [tab, loadUsers, loadProjects, loadLogs]);

  const deleteUser = async (id: string) => {
    const r = await apiFetch(`/api/admin/users/${id}`, { method: "DELETE" });
    if (r.ok) {
      setUsers(u => u?.filter(x => x.id !== id) ?? null);
      show("User deleted");
    } else show("Failed to delete user", "err");
  };

  const deleteProject = async (id: number) => {
    const r = await apiFetch(`/api/admin/projects/${id}`, { method: "DELETE" });
    if (r.ok) {
      setProjects(p => p?.filter(x => x.id !== id) ?? null);
      show("Project deleted");
    } else show("Failed to delete project", "err");
  };

  const toggleMaintenance = async () => {
    const r = await apiFetch("/api/admin/maintenance", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !maintenance }),
    });
    if (r.ok) {
      const d = await r.json();
      setMaintenance(d.maintenanceMode);
      show(`Maintenance mode ${d.maintenanceMode ? "enabled" : "disabled"}`);
    }
  };

  const flushCache = async () => {
    const r = await apiFetch("/api/admin/cache/flush", { method: "POST" });
    if (r.ok) show("Cache flushed");
    else show("Flush failed", "err");
  };

  const dangerDeleteAll = async (target: "projects" | "messages") => {
    const r = await apiFetch(`/api/admin/danger/${target}`, { method: "DELETE" });
    if (r.ok) {
      show(`All ${target} deleted`);
      setProjects(null); setOverview(null); setLogs(null);
      loadOverview();
    } else show("Operation failed", "err");
  };

  const TABS: { id: Tab; label: string; icon: any }[] = [
    { id: "overview", label: "Overview", icon: BarChart2 },
    { id: "users", label: "Users", icon: Users },
    { id: "projects", label: "Projects", icon: FolderCode },
    { id: "logs", label: "Logs", icon: Terminal },
    { id: "system", label: "System", icon: Server },
    { id: "danger", label: "Danger", icon: ShieldAlert },
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden" style={{ background: "#0a0a0a" }}>
      {/* Top bar */}
      <div className="shrink-0 border-b border-border px-4 py-3 flex items-center justify-between"
        style={{ background: "rgba(255,255,255,0.02)" }}>
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center"
            style={{ background: "rgba(34,197,94,0.15)", border: "1px solid rgba(34,197,94,0.3)" }}>
            <Activity className="w-3.5 h-3.5" style={{ color: "#22c55e" }} />
          </div>
          <span className="text-sm font-bold font-mono tracking-wider text-foreground">ADMIN_PANEL</span>
          {maintenance && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono"
              style={{ background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)", color: "#f87171" }}>
              MAINTENANCE
            </span>
          )}
        </div>
        <button onClick={loadOverview} className="w-7 h-7 rounded-lg flex items-center justify-center active:scale-90 transition-transform"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <RefreshCw className={`w-3.5 h-3.5 text-muted-foreground ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Tab nav */}
      <div className="shrink-0 flex gap-1 px-3 py-2 overflow-x-auto border-b border-border"
        style={{ background: "rgba(255,255,255,0.01)" }}>
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setTab(id)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold font-mono shrink-0 transition-all"
            style={tab === id
              ? id === "danger"
                ? { background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)", color: "#f87171" }
                : { background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.3)", color: "#4ade80" }
              : { background: "transparent", border: "1px solid transparent", color: "rgba(255,255,255,0.4)" }
            }>
            <Icon className="w-3 h-3 shrink-0" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4 space-y-5">

        {/* ── OVERVIEW ─────────────────────────────────────────────────── */}
        {tab === "overview" && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <StatCard title="Users" value={overview?.stats.totalUsers} icon={Users} color="#22c55e" loading={!overview} />
              <StatCard title="Projects" value={overview?.stats.totalProjects} icon={Database} color="#3b82f6" loading={!overview} />
              <StatCard title="Files" value={overview?.stats.totalFiles} icon={FileCode2} color="#f59e0b" loading={!overview} />
              <StatCard title="Messages" value={overview?.stats.totalMessages} icon={MessageSquare} color="#a855f7" loading={!overview} />
            </div>

            {/* Recent users */}
            <div className="rounded-2xl border border-border overflow-hidden"
              style={{ background: "rgba(255,255,255,0.02)" }}>
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest font-mono text-muted-foreground/70">Recent Users</span>
                <button onClick={() => setTab("users")} className="flex items-center gap-1 text-[10px] font-mono" style={{ color: "#4ade80" }}>
                  View all <ChevronRight className="w-3 h-3" />
                </button>
              </div>
              {overview?.recentUsers.map(u => (
                <div key={u.id} className="px-4 py-2.5 border-b border-border/40 last:border-0 flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold font-mono"
                    style={{ background: "rgba(34,197,94,0.15)", color: "#4ade80" }}>
                    {(u.firstName?.[0] ?? u.email?.[0] ?? "?").toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {u.firstName ? `${u.firstName} ${u.lastName ?? ""}`.trim() : u.email}
                    </p>
                    <p className="text-[10px] text-muted-foreground/60 font-mono truncate">{u.email}</p>
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground/50 shrink-0">{relTime(u.createdAt)}</span>
                </div>
              ))}
              {!overview && Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="px-4 py-2.5 border-b border-border/40 flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full animate-pulse" style={{ background: "rgba(255,255,255,0.06)" }} />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-28 rounded animate-pulse" style={{ background: "rgba(255,255,255,0.06)" }} />
                    <div className="h-2.5 w-40 rounded animate-pulse" style={{ background: "rgba(255,255,255,0.04)" }} />
                  </div>
                </div>
              ))}
            </div>

            {/* Recent projects */}
            <div className="rounded-2xl border border-border overflow-hidden"
              style={{ background: "rgba(255,255,255,0.02)" }}>
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest font-mono text-muted-foreground/70">Recent Projects</span>
                <button onClick={() => setTab("projects")} className="flex items-center gap-1 text-[10px] font-mono" style={{ color: "#4ade80" }}>
                  View all <ChevronRight className="w-3 h-3" />
                </button>
              </div>
              {overview?.recentProjects.map(p => (
                <div key={p.id} className="px-4 py-2.5 border-b border-border/40 last:border-0 flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: LANG_COLORS[p.language] ?? "#6b7280" }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{p.name}</p>
                    <p className="text-[10px] text-muted-foreground/60 font-mono">{p.language}</p>
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground/50 shrink-0">{relTime(p.createdAt)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ── USERS ────────────────────────────────────────────────────── */}
        {tab === "users" && (
          <>
            <SectionHeader title="User Directory"
              subtitle={`${users?.length ?? "…"} total users`}
              action={
                <button onClick={() => { setUsers(null); loadUsers(); }}
                  className="w-7 h-7 rounded-lg flex items-center justify-center active:scale-90 transition-transform"
                  style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
              }
            />
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50" />
              <input value={userSearch} onChange={e => setUserSearch(e.target.value)}
                placeholder="Search by email or name…"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs font-mono text-foreground outline-none"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
              />
            </div>
            <div className="space-y-2">
              {loading && !users && Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="rounded-xl border border-border p-3 flex items-center gap-3 animate-pulse"
                  style={{ background: "rgba(255,255,255,0.02)" }}>
                  <div className="w-8 h-8 rounded-full" style={{ background: "rgba(255,255,255,0.06)" }} />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-32 rounded" style={{ background: "rgba(255,255,255,0.06)" }} />
                    <div className="h-2.5 w-48 rounded" style={{ background: "rgba(255,255,255,0.04)" }} />
                  </div>
                </div>
              ))}
              {users?.filter(u => {
                const q = userSearch.toLowerCase();
                return !q || u.email?.toLowerCase().includes(q) ||
                  u.firstName?.toLowerCase().includes(q) || u.lastName?.toLowerCase().includes(q);
              }).map(u => (
                <div key={u.id} className="rounded-xl border border-border p-3 flex items-center gap-3"
                  style={{ background: "rgba(255,255,255,0.02)" }}>
                  <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                    style={{ background: "rgba(34,197,94,0.15)", color: "#4ade80", border: "1px solid rgba(34,197,94,0.2)" }}>
                    {(u.firstName?.[0] ?? u.email?.[0] ?? "?").toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {u.firstName ? `${u.firstName} ${u.lastName ?? ""}`.trim() : "—"}
                    </p>
                    <p className="text-[10px] text-muted-foreground/70 font-mono truncate">{u.email}</p>
                    <p className="text-[10px] text-muted-foreground/40 font-mono mt-0.5">Joined {relTime(u.createdAt)}</p>
                  </div>
                  <button
                    onClick={() => setConfirm({ msg: `Delete ${u.email}? This cannot be undone.`, action: () => deleteUser(u.id) })}
                    className="w-7 h-7 rounded-lg flex items-center justify-center active:scale-90 transition-transform shrink-0"
                    style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)" }}>
                    <Trash2 className="w-3.5 h-3.5" style={{ color: "#f87171" }} />
                  </button>
                </div>
              ))}
              {users?.length === 0 && (
                <p className="text-center text-xs font-mono text-muted-foreground/40 py-8">No users found.</p>
              )}
            </div>
          </>
        )}

        {/* ── PROJECTS ─────────────────────────────────────────────────── */}
        {tab === "projects" && (
          <>
            <SectionHeader title="All Projects"
              subtitle={`${projects?.length ?? "…"} total`}
              action={
                <button onClick={() => { setProjects(null); loadProjects(); }}
                  className="w-7 h-7 rounded-lg flex items-center justify-center active:scale-90 transition-transform"
                  style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
              }
            />
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50" />
              <input value={projectSearch} onChange={e => setProjectSearch(e.target.value)}
                placeholder="Search by name or language…"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs font-mono text-foreground outline-none"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
              />
            </div>
            <div className="space-y-2">
              {loading && !projects && Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-xl border border-border p-3 animate-pulse"
                  style={{ background: "rgba(255,255,255,0.02)" }}>
                  <div className="h-3 w-40 rounded mb-2" style={{ background: "rgba(255,255,255,0.06)" }} />
                  <div className="h-2.5 w-24 rounded" style={{ background: "rgba(255,255,255,0.04)" }} />
                </div>
              ))}
              {projects?.filter(p => {
                const q = projectSearch.toLowerCase();
                return !q || p.name.toLowerCase().includes(q) || p.language.toLowerCase().includes(q);
              }).map(p => (
                <div key={p.id} className="rounded-xl border p-3 flex items-start gap-3"
                  style={{
                    background: "rgba(255,255,255,0.02)",
                    borderColor: p.deletedAt ? "rgba(239,68,68,0.2)" : "rgba(255,255,255,0.08)"
                  }}>
                  <div className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                    style={{ background: LANG_COLORS[p.language] ?? "#6b7280" }} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-semibold text-foreground">{p.name}</p>
                      {p.deletedAt && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded"
                          style={{ background: "rgba(239,68,68,0.12)", color: "#f87171" }}>DELETED</span>
                      )}
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded"
                        style={{ background: p.isPublic ? "rgba(34,197,94,0.1)" : "rgba(255,255,255,0.06)", color: p.isPublic ? "#4ade80" : "#6b7280" }}>
                        {p.isPublic ? <Globe className="w-2.5 h-2.5 inline mr-0.5" /> : <Lock className="w-2.5 h-2.5 inline mr-0.5" />}
                        {p.isPublic ? "public" : "private"}
                      </span>
                    </div>
                    <p className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">{p.language}</p>
                    <div className="flex gap-3 mt-1.5">
                      <span className="text-[10px] font-mono text-muted-foreground/50">
                        <FileCode2 className="w-2.5 h-2.5 inline mr-0.5" />{p.fileCount ?? 0} files
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground/50">
                        <MessageSquare className="w-2.5 h-2.5 inline mr-0.5" />{p.messageCount ?? 0} msgs
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground/40">{relTime(p.createdAt)}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => setConfirm({ msg: `Permanently delete "${p.name}"?`, action: () => deleteProject(p.id) })}
                    className="w-7 h-7 rounded-lg flex items-center justify-center active:scale-90 transition-transform shrink-0 mt-0.5"
                    style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)" }}>
                    <Trash2 className="w-3.5 h-3.5" style={{ color: "#f87171" }} />
                  </button>
                </div>
              ))}
              {projects?.length === 0 && (
                <p className="text-center text-xs font-mono text-muted-foreground/40 py-8">No projects found.</p>
              )}
            </div>
          </>
        )}

        {/* ── LOGS ─────────────────────────────────────────────────────── */}
        {tab === "logs" && (
          <>
            <SectionHeader title="Activity Logs"
              subtitle="Last 100 AI messages across all projects"
              action={
                <button onClick={() => { setLogs(null); loadLogs(); }}
                  className="w-7 h-7 rounded-lg flex items-center justify-center active:scale-90 transition-transform"
                  style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
              }
            />
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50" />
              <input value={logSearch} onChange={e => setLogSearch(e.target.value)}
                placeholder="Filter logs…"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs font-mono text-foreground outline-none"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
              />
            </div>
            <div className="rounded-xl border border-border overflow-hidden"
              style={{ background: "rgba(255,255,255,0.015)", fontFamily: "monospace" }}>
              {loading && !logs && Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="px-4 py-2.5 border-b border-border/40 animate-pulse">
                  <div className="h-2.5 w-full rounded" style={{ background: "rgba(255,255,255,0.05)" }} />
                </div>
              ))}
              {logs?.filter(l => {
                const q = logSearch.toLowerCase();
                return !q || l.content.toLowerCase().includes(q) || l.projectName?.toLowerCase().includes(q);
              }).map(l => (
                <div key={l.id} className="px-3 py-2 border-b border-border/30 last:border-0 flex gap-2 items-start">
                  <span className="text-[9px] shrink-0 mt-0.5 font-bold"
                    style={{ color: l.role === "user" ? "#4ade80" : "#a855f7" }}>
                    {l.role === "user" ? "USR" : "AST"}
                  </span>
                  <span className="text-[10px] text-muted-foreground/50 shrink-0 mt-0.5">{relTime(l.createdAt)}</span>
                  {l.projectName && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded shrink-0"
                      style={{ background: "rgba(59,130,246,0.12)", color: "#93c5fd", border: "1px solid rgba(59,130,246,0.2)" }}>
                      {l.projectName}
                    </span>
                  )}
                  <p className="text-[10px] text-foreground/80 flex-1 min-w-0 break-words leading-relaxed line-clamp-2">
                    {l.content}
                  </p>
                </div>
              ))}
              {logs?.length === 0 && (
                <p className="text-center text-xs font-mono text-muted-foreground/40 py-8">No log entries.</p>
              )}
            </div>
          </>
        )}

        {/* ── SYSTEM ───────────────────────────────────────────────────── */}
        {tab === "system" && (
          <>
            <SectionHeader title="System Info" subtitle="Server environment + maintenance controls" />
            {overview?.systemInfo ? (
              <div className="space-y-3">
                {[
                  { label: "Platform", value: overview.systemInfo.platform, icon: Server },
                  { label: "Architecture", value: overview.systemInfo.arch, icon: Cpu },
                  { label: "CPU Cores", value: String(overview.systemInfo.cpus), icon: Cpu },
                  { label: "Total Memory", value: `${overview.systemInfo.totalMemMb} MB`, icon: MemoryStick },
                  { label: "Free Memory", value: `${overview.systemInfo.freeMemMb} MB`, icon: MemoryStick },
                  { label: "Uptime", value: `${overview.systemInfo.uptimeHours}h`, icon: Clock },
                  { label: "Node.js", value: overview.systemInfo.nodeVersion, icon: Zap },
                ].map(({ label, value, icon: Icon }) => (
                  <div key={label} className="rounded-xl border border-border p-3 flex items-center gap-3"
                    style={{ background: "rgba(255,255,255,0.02)" }}>
                    <Icon className="w-4 h-4 text-muted-foreground/50 shrink-0" />
                    <span className="text-xs font-mono text-muted-foreground/70 flex-1">{label}</span>
                    <span className="text-xs font-mono font-bold text-foreground">{value}</span>
                  </div>
                ))}

                {/* Memory bar */}
                <div className="rounded-xl border border-border p-4"
                  style={{ background: "rgba(255,255,255,0.02)" }}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">Memory Usage</span>
                    <span className="text-[10px] font-mono text-foreground">
                      {Math.round((1 - overview.systemInfo.freeMemMb / overview.systemInfo.totalMemMb) * 100)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.07)" }}>
                    <div className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.round((1 - overview.systemInfo.freeMemMb / overview.systemInfo.totalMemMb) * 100)}%`,
                        background: "linear-gradient(90deg, #22c55e, #4ade80)"
                      }} />
                  </div>
                </div>

                {/* Maintenance toggle */}
                <div className="rounded-xl border p-4 flex items-center gap-3"
                  style={{
                    background: maintenance ? "rgba(239,68,68,0.06)" : "rgba(255,255,255,0.02)",
                    borderColor: maintenance ? "rgba(239,68,68,0.3)" : "rgba(255,255,255,0.08)"
                  }}>
                  <div className="flex-1">
                    <p className="text-xs font-bold font-mono text-foreground">Maintenance Mode</p>
                    <p className="text-[10px] text-muted-foreground/60 font-mono mt-0.5">
                      {maintenance ? "Platform is in maintenance mode" : "Platform is operating normally"}
                    </p>
                  </div>
                  <button onClick={toggleMaintenance} className="active:scale-90 transition-transform">
                    {maintenance
                      ? <ToggleRight className="w-7 h-7" style={{ color: "#ef4444" }} />
                      : <ToggleLeft className="w-7 h-7 text-muted-foreground/40" />}
                  </button>
                </div>

                {/* Cache flush */}
                <button onClick={flushCache}
                  className="w-full py-3 rounded-xl text-xs font-bold font-mono flex items-center justify-center gap-2 active:scale-95 transition-transform"
                  style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.6)" }}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  FLUSH_CACHE
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="rounded-xl border border-border p-3 animate-pulse"
                    style={{ background: "rgba(255,255,255,0.02)" }}>
                    <div className="h-3 w-48 rounded" style={{ background: "rgba(255,255,255,0.06)" }} />
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── DANGER ZONE ──────────────────────────────────────────────── */}
        {tab === "danger" && (
          <>
            <div className="rounded-xl border p-3 flex items-center gap-2 mb-2"
              style={{ background: "rgba(239,68,68,0.07)", borderColor: "rgba(239,68,68,0.25)" }}>
              <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: "#ef4444" }} />
              <p className="text-xs font-mono" style={{ color: "#fca5a5" }}>
                All operations here are irreversible. Proceed with extreme caution.
              </p>
            </div>
            <div className="space-y-3">
              {[
                {
                  title: "DELETE ALL PROJECTS",
                  desc: "Permanently remove every project and its files from the database. Cannot be undone.",
                  action: () => dangerDeleteAll("projects"),
                  label: "Wipe All Projects",
                },
                {
                  title: "DELETE ALL MESSAGES",
                  desc: "Permanently erase every AI chat message across all projects.",
                  action: () => dangerDeleteAll("messages"),
                  label: "Wipe All Messages",
                },
                {
                  title: "MAINTENANCE MODE",
                  desc: maintenance ? "Maintenance mode is currently ON. Toggle it off from System tab." : "Enable from the System tab.",
                  action: toggleMaintenance,
                  label: maintenance ? "Disable Maintenance" : "Enable Maintenance",
                  color: maintenance ? "#22c55e" : "#ef4444",
                },
              ].map(({ title, desc, action, label, color }) => (
                <div key={title} className="rounded-2xl border p-4 space-y-3"
                  style={{ background: "rgba(239,68,68,0.04)", borderColor: "rgba(239,68,68,0.18)" }}>
                  <div>
                    <p className="text-xs font-bold font-mono" style={{ color: "#f87171" }}>{title}</p>
                    <p className="text-[11px] text-muted-foreground/60 font-mono mt-1 leading-relaxed">{desc}</p>
                  </div>
                  <button
                    onClick={() => setConfirm({ msg: `${title}? This cannot be undone.`, action })}
                    className="w-full py-2.5 rounded-xl text-xs font-bold font-mono flex items-center justify-center gap-2 active:scale-95 transition-transform"
                    style={{ background: `${color ?? "#ef4444"}18`, border: `1px solid ${color ?? "#ef4444"}40`, color: color ?? "#f87171" }}>
                    <ShieldAlert className="w-3.5 h-3.5" />
                    {label}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="h-6" />
      </div>

      {/* ── Confirm modal ────────────────────────────────────────────────── */}
      {confirm && (
        <ConfirmModal
          msg={confirm.msg}
          onConfirm={async () => { setConfirm(null); await confirm.action(); }}
          onCancel={() => setConfirm(null)}
        />
      )}

      {/* ── Toast stack ──────────────────────────────────────────────────── */}
      <div className="fixed top-4 right-4 z-[99999] flex flex-col gap-2 pointer-events-none">
        {toasts.map(t => (
          <div key={t.id}
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-mono font-semibold shadow-lg"
            style={{
              background: t.type === "ok" ? "rgba(34,197,94,0.15)" : "rgba(239,68,68,0.15)",
              border: `1px solid ${t.type === "ok" ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)"}`,
              color: t.type === "ok" ? "#4ade80" : "#f87171",
            }}>
            {t.type === "ok"
              ? <CheckCircle className="w-3.5 h-3.5 shrink-0" />
              : <X className="w-3.5 h-3.5 shrink-0" />}
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}
