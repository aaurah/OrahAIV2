import { useState } from "react";
import { Link } from "wouter";
import { Search, User, FolderCode, ArrowDown, Plus } from "lucide-react";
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

const LANG_COLORS: Record<string, string> = {
  typescript: "bg-blue-500/15 text-blue-400",
  javascript: "bg-yellow-500/15 text-yellow-400",
  python: "bg-green-500/15 text-green-400",
  rust: "bg-orange-500/15 text-orange-400",
  go: "bg-cyan-500/15 text-cyan-400",
};

export function Home() {
  const { data: projects, isLoading } = useListProjects();
  const createProject = useCreateProject();
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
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

  return (
    <div className="flex flex-col flex-1 bg-background min-h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pb-4 pt-safe">
        <div className="flex items-center gap-3">
          <Logo size="sm" />
          <span className="text-sm font-semibold text-muted-foreground">Projects</span>
        </div>
        <div className="flex items-center gap-3">
          <button className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
            <Search className="w-5 h-5" />
          </button>
          <button
            className="w-8 h-8 rounded-full flex items-center justify-center"
            style={{
              background: "rgba(34,197,94,0.15)",
              border: "1.5px solid rgba(34,197,94,0.5)",
              boxShadow: "0 0 8px 2px rgba(34,197,94,0.2)",
            }}
          >
            <User className="w-4 h-4" style={{ color: "#4ade80" }} />
          </button>
        </div>
      </div>

      {/* Projects list */}
      <div className="flex-1 px-4 pb-4">
        {isLoading ? (
          <div className="space-y-3 mt-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[76px] w-full rounded-2xl bg-secondary/50" />
            ))}
          </div>
        ) : !projects || projects.length === 0 ? (
          /* Empty state — Replit style */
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
        ) : (
          <div className="space-y-2.5 mt-2">
            {projects.map((project) => {
              const colorClass = LANG_COLORS[project.language.toLowerCase()] ?? "bg-primary/15 text-primary";
              return (
                <Link key={project.id} href={`/projects/${project.id}`}>
                  <div
                    data-testid={`project-card-${project.id}`}
                    className="flex items-center gap-4 px-4 py-4 rounded-2xl bg-card border border-border hover:border-primary/30 hover:bg-card/80 transition-all cursor-pointer active:scale-[0.98]"
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${colorClass}`}>
                      <FolderCode className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-foreground truncate text-sm">{project.name}</p>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {project.description || project.language}
                      </p>
                    </div>
                    <span className="text-[10px] text-muted-foreground/60 flex-shrink-0">
                      {new Date(project.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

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
