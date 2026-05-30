import { useState } from "react";
import { useLocation } from "wouter";
import { Search, User, FolderCode, ArrowDown, Trash2, X, Menu, Github, Upload, ExternalLink } from "lucide-react";
import { Logo } from "@/components/logo";
import { ImportModal } from "@/components/import-modal";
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
import { createPortal } from "react-dom";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

export function Home() {
  const { data: projects, isLoading } = useListProjects();
  const createProject = useCreateProject();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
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
          <button
            onClick={() => setMenuOpen(true)}
            className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Menu"
            style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
          >
            <Menu className="w-4 h-4" />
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

      {/* ── Hamburger menu sheet ── */}
      {menuOpen && createPortal(
        <div className="fixed inset-0 z-[9990] flex flex-col justify-end">
          <button
            aria-label="Close menu"
            onPointerDown={() => setMenuOpen(false)}
            className="absolute inset-0 w-full h-full"
            style={{
              background: "rgba(0,0,0,0.65)",
              backdropFilter: "blur(3px)",
              WebkitBackdropFilter: "blur(3px)",
              border: "none",
              cursor: "default",
              touchAction: "manipulation",
            }}
          />
          <div
            className="relative bg-card rounded-t-3xl border-t border-border"
            style={{ maxHeight: "70dvh", touchAction: "none" }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {/* Drag handle */}
            <div className="flex flex-col items-center pt-3 pb-2 border-b border-border">
              <div className="w-10 h-1 rounded-full bg-border mb-3" />
              <span className="text-sm font-bold text-foreground">Import Project</span>
            </div>
            <div className="p-4 space-y-2">
              {[
                { icon: Github, label: "Import from GitHub", sub: "Paste a GitHub repo URL", action: () => { setMenuOpen(false); setTimeout(() => setImportOpen(true), 180); } },
                { icon: ExternalLink, label: "Import from Replit", sub: "Import a Replit project", action: () => { setMenuOpen(false); setTimeout(() => setImportOpen(true), 180); } },
                { icon: Upload, label: "Upload .tar.gz / .zip", sub: "Upload a local archive", action: () => { setMenuOpen(false); setTimeout(() => setImportOpen(true), 180); } },
              ].map(({ icon: Icon, label, sub, action }) => (
                <button
                  key={label}
                  onPointerDown={action}
                  className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl text-left active:opacity-70 transition-opacity"
                  style={{
                    background: "rgba(34,197,94,0.06)",
                    border: "1px solid rgba(34,197,94,0.2)",
                    touchAction: "manipulation",
                    WebkitTapHighlightColor: "transparent",
                  }}
                >
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: "rgba(34,197,94,0.12)" }}>
                    <Icon className="w-4 h-4" style={{ color: "#4ade80" }} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{label}</p>
                    <p className="text-[11px] text-muted-foreground">{sub}</p>
                  </div>
                </button>
              ))}
            </div>
            <div style={{ height: "env(safe-area-inset-bottom, 16px)" }} />
          </div>
        </div>,
        document.body
      )}

      {/* Import modal */}
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />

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
