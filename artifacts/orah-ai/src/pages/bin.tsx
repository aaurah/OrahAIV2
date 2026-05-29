import { useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Trash2, RotateCcw, FolderCode, PackageOpen } from "lucide-react";
import { Logo } from "@/components/logo";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const LANG_COLORS: Record<string, string> = {
  typescript: "bg-blue-500/15 text-blue-400",
  javascript: "bg-yellow-500/15 text-yellow-400",
  python: "bg-green-500/15 text-green-400",
  rust: "bg-orange-500/15 text-orange-400",
  go: "bg-cyan-500/15 text-cyan-400",
};

interface Project {
  id: number;
  name: string;
  description?: string | null;
  language: string;
  deletedAt: string;
}

async function fetchBin(): Promise<Project[]> {
  const res = await fetch(`${BASE}/api/projects/bin`);
  return res.json();
}

async function restoreProject(id: number) {
  await fetch(`${BASE}/api/projects/${id}/restore`, { method: "POST" });
}

async function permanentDelete(id: number) {
  await fetch(`${BASE}/api/projects/${id}/permanent`, { method: "DELETE" });
}

export function BinPage() {
  const [, navigate] = useLocation();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  if (loading && projects === null) {
    fetchBin().then((p) => { setProjects(p); setLoading(false); });
  }

  const handleRestore = async (id: number) => {
    await restoreProject(id);
    setProjects((prev) => prev?.filter((p) => p.id !== id) ?? []);
  };

  const handlePermanent = async (id: number) => {
    await permanentDelete(id);
    setProjects((prev) => prev?.filter((p) => p.id !== id) ?? []);
    setConfirmId(null);
  };

  return (
    <div className="flex flex-col bg-background min-h-dvh" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
      {/* Header */}
      <div className="flex items-center gap-3 px-5 pb-4 pt-safe">
        <button onClick={() => navigate("/")} className="w-8 h-8 flex items-center justify-center text-muted-foreground">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <Logo size="sm" />
        <span className="text-sm font-semibold text-muted-foreground">Bin</span>
        <div className="flex-1" />
        <Trash2 className="w-4 h-4 text-muted-foreground/50" />
      </div>

      <div className="flex-1 px-4 pb-8">
        {loading ? (
          <div className="space-y-2.5 mt-2">
            {[1, 2].map((i) => (
              <div key={i} className="h-[76px] rounded-2xl bg-secondary/30 animate-pulse" />
            ))}
          </div>
        ) : !projects || projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-[50vh] text-center px-6">
            <div className="w-16 h-16 rounded-2xl bg-secondary/60 flex items-center justify-center mb-5">
              <PackageOpen className="w-8 h-8 text-muted-foreground/50" />
            </div>
            <h2 className="text-lg font-semibold text-foreground mb-2">Bin is empty</h2>
            <p className="text-sm text-muted-foreground">Deleted projects will appear here.</p>
          </div>
        ) : (
          <>
            <p className="text-[11px] text-muted-foreground px-1 mb-3 mt-2">
              {projects.length} deleted project{projects.length !== 1 ? "s" : ""}
            </p>
            <div className="space-y-2.5">
              {projects.map((project) => {
                const colorClass = LANG_COLORS[project.language?.toLowerCase()] ?? "bg-primary/15 text-primary";
                const deletedDate = new Date(project.deletedAt).toLocaleDateString();
                return (
                  <div
                    key={project.id}
                    className="flex items-center gap-4 px-4 py-4 rounded-2xl bg-card border border-border"
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 opacity-50 ${colorClass}`}>
                      <FolderCode className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-foreground/60 truncate text-sm">{project.name}</p>
                      <p className="text-[10px] text-muted-foreground/60 mt-0.5">Deleted {deletedDate}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {/* Restore */}
                      <button
                        onClick={() => handleRestore(project.id)}
                        className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
                        style={{ background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.3)" }}
                        title="Restore"
                      >
                        <RotateCcw className="w-3.5 h-3.5" style={{ color: "#4ade80" }} />
                      </button>
                      {/* Permanent delete */}
                      {confirmId === project.id ? (
                        <button
                          onClick={() => handlePermanent(project.id)}
                          className="px-2 py-1 rounded-lg text-[10px] font-bold text-white"
                          style={{ background: "#ef4444" }}
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirmId(project.id)}
                          className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
                          style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)" }}
                          title="Delete permanently"
                        >
                          <Trash2 className="w-3.5 h-3.5" style={{ color: "#f87171" }} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
