import { useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "wouter";
import { Search, User, FolderCode, ArrowDown, Trash2, X, Github } from "lucide-react";
import { Logo } from "@/components/logo";
import { useListProjects, useCreateProject, getListProjectsQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SwipeableProjectCard } from "@/components/swipeable-project-card";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

export function Home() {
  const { data: projects, isLoading } = useListProjects();
  const createProject = useCreateProject();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    language: "typescript",
    isPublic: false,
  });

  const handleCreate = () => {
    if (!formData.name) return;
    createProject.mutate(
      { data: formData },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
          setIsDialogOpen(false);
          setFormData({ name: "", description: "", language: "typescript", isPublic: false });
        },
      }
    );
  };

  const handleDelete = async (id: number) => {
    await fetch(`${BASE}/api/projects/${id}`, { method: "DELETE" });
    queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
  };

  const filteredProjects = (projects ?? []).filter(p =>
    !searchQuery.trim() ||
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p.description ?? "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex flex-col flex-1 bg-background min-h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pb-4 pt-safe">
        <div className="flex items-center gap-3">
          <Logo size="sm" />
          <span className="text-sm font-semibold text-muted-foreground">Projects</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setSearchOpen(v => !v); setSearchQuery(""); }}
            className={`w-8 h-8 flex items-center justify-center transition-colors ${searchOpen ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
            style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
          >
            {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
          </button>
          <button
            onClick={() => navigate("/bin")}
            className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Bin"
            style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
          >
            <Trash2 className="w-4 h-4" />
          </button>

          {/* Import — 3-line compact button */}
          <button
            onClick={() => setImportOpen(true)}
            className="flex items-center gap-1.5 px-2 py-1.5 rounded-xl active:scale-95 transition-transform"
            style={{
              border: "1.5px solid rgba(239,68,68,0.55)",
              background: "rgba(239,68,68,0.08)",
              touchAction: "manipulation",
              WebkitTapHighlightColor: "transparent",
            }}
          >
            <Github className="w-3.5 h-3.5 shrink-0" style={{ color: "#ef4444" }} />
            <div className="flex flex-col items-start leading-none gap-[2px]">
              <span className="text-[9px] font-semibold" style={{ color: "#ef4444" }}>Import from</span>
              <span className="text-[9px] font-semibold" style={{ color: "#ef4444" }}>GitHub /</span>
              <span className="text-[9px] font-semibold" style={{ color: "#ef4444" }}>Replit</span>
            </div>
          </button>

          <button
            onClick={() => navigate("/account")}
            className="w-8 h-8 rounded-full flex items-center justify-center"
            style={{
              background: "rgba(34,197,94,0.15)",
              border: "1.5px solid rgba(34,197,94,0.5)",
              boxShadow: "0 0 8px 2px rgba(34,197,94,0.2)",
              touchAction: "manipulation",
              WebkitTapHighlightColor: "transparent",
            }}
          >
            <User className="w-4 h-4" style={{ color: "#4ade80" }} />
          </button>
        </div>
      </div>

      {/* Search bar */}
      {searchOpen && (
        <div className="px-4 pb-3">
          <input
            autoFocus
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects…"
            className="w-full bg-secondary/50 border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary transition-colors"
          />
        </div>
      )}

      {/* Projects list */}
      <div className="flex-1 px-4 pb-4">
        {isLoading ? (
          <div className="space-y-3 mt-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[76px] w-full rounded-2xl bg-secondary/50" />
            ))}
          </div>
        ) : !projects || projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-[50vh] text-center px-6">
            <div className="w-16 h-16 rounded-2xl bg-secondary/60 flex items-center justify-center mb-5">
              <FolderCode className="w-8 h-8 text-muted-foreground/60" />
            </div>
            <h2 className="text-lg font-semibold text-foreground mb-2">Create your first Project</h2>
            <p className="text-sm text-muted-foreground max-w-[220px] leading-relaxed mb-4">
              Tap create below to get started!
            </p>
            <div className="flex flex-col items-center gap-1 text-muted-foreground/60">
              <ArrowDown className="w-5 h-5 animate-bounce" />
            </div>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-[30vh] text-center px-6 gap-3">
            <Search className="w-8 h-8 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">No projects match "{searchQuery}"</p>
          </div>
        ) : (
          <>
            <p className="text-[11px] text-muted-foreground/50 px-1 mb-2 mt-1">
              Swipe right to open · Swipe left to delete
            </p>
            <div className="space-y-2.5">
              {filteredProjects.map((project) => (
                <SwipeableProjectCard
                  key={project.id}
                  project={project}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Import modal — portalled above nav */}
      {importOpen && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex flex-col justify-end"
          style={{ background: "rgba(0,0,0,0.72)", backdropFilter: "blur(3px)", WebkitBackdropFilter: "blur(3px)" }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && !importing) {
              setImportOpen(false); setImportUrl(""); setImportError(null); setImportStatus(null);
            }
          }}
        >
          <div className="bg-card rounded-t-3xl border-t border-border p-5 space-y-4" onPointerDown={(e) => e.stopPropagation()}>
            {/* Handle + header */}
            <div className="flex flex-col items-center gap-3">
              <div className="w-10 h-1 rounded-full bg-border" />
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  <Github className="w-4 h-4" style={{ color: "#ef4444" }} />
                  <h2 className="text-base font-bold text-foreground">Import Project</h2>
                </div>
                <button
                  onPointerDown={() => { if (!importing) { setImportOpen(false); setImportUrl(""); setImportError(null); setImportStatus(null); } }}
                  className="w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition-transform"
                  style={{ background: "rgba(255,255,255,0.07)" }}
                >
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>
            </div>

            {/* Auto-detected source badge */}
            {(() => {
              const url = importUrl.trim().toLowerCase();
              const isGH = url.includes("github.com");
              const isRL = url.includes("replit.com") || url.includes("replit.app");
              if (!url) return (
                <div className="flex gap-2">
                  {["GitHub", "Replit"].map(l => (
                    <span key={l} className="px-3 py-1 rounded-full text-xs font-semibold"
                      style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)", color: "rgba(239,68,68,0.6)" }}>
                      {l}
                    </span>
                  ))}
                </div>
              );
              const label = isGH ? "GitHub" : isRL ? "Replit" : null;
              if (!label) return null;
              return (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl"
                  style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)" }}>
                  <Github className="w-3.5 h-3.5 shrink-0" style={{ color: "#ef4444" }} />
                  <span className="text-xs font-bold" style={{ color: "#ef4444" }}>{label} detected</span>
                </div>
              );
            })()}

            {/* URL input */}
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                Repository URL
              </label>
              <input
                type="url"
                value={importUrl}
                onChange={(e) => { setImportUrl(e.target.value); setImportError(null); }}
                placeholder="https://github.com/user/repo  or  replit.com/@user/project"
                autoFocus
                disabled={importing}
                className="w-full px-3 py-3 rounded-xl text-sm text-foreground outline-none"
                style={{ border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.04)" }}
                onFocus={(e) => (e.currentTarget.style.borderColor = "rgba(239,68,68,0.6)")}
                onBlur={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")}
              />
            </div>

            {/* Status / error feedback */}
            {importStatus && !importError && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-mono"
                style={{ background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.2)", color: "#4ade80" }}>
                <span className="w-3.5 h-3.5 rounded-full border-2 shrink-0 animate-spin"
                  style={{ borderColor: "rgba(74,222,128,0.3)", borderTopColor: "#4ade80" }} />
                {importStatus}
              </div>
            )}
            {importError && (
              <div className="px-3 py-2 rounded-xl text-xs font-mono"
                style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", color: "#f87171" }}>
                {importError}
              </div>
            )}

            {/* Import button */}
            <button
              disabled={!importUrl.trim() || importing}
              onClick={async () => {
                const url = importUrl.trim();
                if (!url) return;
                setImportError(null);
                setImportStatus(null);
                setImporting(true);

                // Detect source and route to correct endpoint
                const isGH = url.toLowerCase().includes("github.com");
                const isRL = url.toLowerCase().includes("replit.com") || url.toLowerCase().includes("replit.app");
                if (!isGH && !isRL) {
                  setImportError("Please paste a GitHub or Replit URL.");
                  setImporting(false);
                  return;
                }

                const endpoint = isGH ? `${BASE}/api/import/github` : `${BASE}/api/import/replit`;
                setImportStatus(isGH ? "Fetching repo from GitHub…" : "Fetching project from Replit…");

                try {
                  const res = await fetch(endpoint, {
                    method: "POST", credentials: "include",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ url }),
                  });
                  const data = await res.json();
                  if (!res.ok) {
                    setImportError(data.error ?? "Import failed. Check the URL and try again.");
                    setImportStatus(null);
                    return;
                  }
                  // Success — project created (files extract in background)
                  setImportStatus("Project created! Extracting files…");
                  queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
                  setTimeout(() => {
                    setImportOpen(false);
                    setImportUrl("");
                    setImportError(null);
                    setImportStatus(null);
                    if (data.project?.id) navigate(`/projects/${data.project.id}`);
                  }, 900);
                } catch {
                  setImportError("Network error — check your connection and try again.");
                  setImportStatus(null);
                } finally {
                  setImporting(false);
                }
              }}
              className="w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition-transform"
              style={{
                background: (!importUrl.trim() || importing) ? "rgba(220,38,38,0.4)" : "#dc2626",
                color: "#fff",
                boxShadow: (!importUrl.trim() || importing) ? "none" : "0 0 14px 4px rgba(220,38,38,0.35)",
              }}
            >
              {importing
                ? <><span className="w-4 h-4 rounded-full border-2 shrink-0 animate-spin"
                    style={{ borderColor: "rgba(255,255,255,0.3)", borderTopColor: "#fff" }} />Importing…</>
                : <><Github className="w-4 h-4" />Import Project</>}
            </button>

            {/* Hint */}
            <p className="text-[11px] text-muted-foreground/40 text-center">
              Public repos only · Files extract in the background after import
            </p>
            <div style={{ height: "env(safe-area-inset-bottom, 8px)" }} />
          </div>
        </div>,
        document.body
      )}

      {/* Create project dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[420px] bg-card border-border rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-foreground">New Project</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Set up a new coding environment.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="name" className="text-sm text-muted-foreground">Project name</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="bg-secondary/50 border-border rounded-xl"
                placeholder="my-awesome-project"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="language" className="text-sm text-muted-foreground">Language</Label>
              <Select value={formData.language} onValueChange={(val) => setFormData({ ...formData, language: val })}>
                <SelectTrigger className="bg-secondary/50 border-border rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card border-border rounded-xl">
                  <SelectItem value="typescript">TypeScript</SelectItem>
                  <SelectItem value="javascript">JavaScript</SelectItem>
                  <SelectItem value="python">Python</SelectItem>
                  <SelectItem value="rust">Rust</SelectItem>
                  <SelectItem value="go">Go</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="description" className="text-sm text-muted-foreground">Description (optional)</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="bg-secondary/50 border-border rounded-xl resize-none h-20"
                placeholder="What are you building?"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={handleCreate}
              disabled={!formData.name || createProject.isPending}
              className="w-full rounded-xl bg-primary text-primary-foreground font-semibold"
            >
              {createProject.isPending ? "Creating..." : "Create Project"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
