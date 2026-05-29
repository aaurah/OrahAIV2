import { useState, useRef } from "react";
import { useLocation } from "wouter";
import {
  Github,
  Plus,
  Mic,
  ArrowUp,
  Globe,
  Palette,
  PresentationIcon,
  Sparkles,
  BarChart2,
  Gamepad2,
  Smartphone,
  Zap,
  User,
  Menu,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { ImportModal } from "@/components/import-modal";
import { useCreateProject, getListProjectsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

const CATEGORIES = [
  { label: "Website", icon: Globe },
  { label: "App", icon: Smartphone },
  { label: "Design", icon: Palette },
  { label: "Slides", icon: PresentationIcon },
  { label: "Animation", icon: Sparkles, hot: true },
  { label: "Data Vis", icon: BarChart2 },
  { label: "Game", icon: Gamepad2, hot: true },
  { label: "API", icon: Zap },
];

export function CreatePage() {
  const [prompt, setPrompt] = useState("");
  const [planMode, setPlanMode] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [, navigate] = useLocation();
  const createProject = useCreateProject();
  const queryClient = useQueryClient();

  const handleInput = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  };

  const handleSend = () => {
    const name = prompt.trim() || selectedCategory || "New Project";
    const description = prompt.trim() || `A ${selectedCategory ?? "new"} project`;
    createProject.mutate(
      {
        data: {
          name: name.slice(0, 60),
          description,
          language: "typescript",
          isPublic: false,
        },
      },
      {
        onSuccess: (project) => {
          queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
          // Kick off AI generation in the background — workspace will poll status
          const base = (import.meta.env.BASE_URL ?? "").replace(/\/$/, "");
          fetch(`${base}/api/projects/${project.id}/generate`, { method: "POST" }).catch(() => {});
          navigate(`/projects/${project.id}`);
        },
      }
    );
  };

  const canSend = prompt.trim().length > 0 || selectedCategory !== null;

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Top bar */}
      <div className="flex items-center justify-between px-5 pb-3 flex-shrink-0 pt-safe">
        <Logo size="sm" />
        <div className="flex items-center gap-3">
          <button className="w-8 h-8 flex items-center justify-center text-muted-foreground">
            <Menu className="w-5 h-5" />
          </button>
          <button
            className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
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

      {/* Import from GitHub */}
      <div className="flex justify-center px-5 pb-4 flex-shrink-0">
        <button
          onClick={() => setImportOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-full text-sm text-foreground font-medium hover:bg-secondary/60 active:scale-95 transition-all"
          style={{
            border: "1px solid rgba(239,68,68,0.4)",
            background: "rgba(239,68,68,0.06)",
            boxShadow: "0 0 10px 2px rgba(239,68,68,0.1)",
          }}
        >
          <Github className="w-4 h-4" style={{ color: "#f87171" }} />
          Import from GitHub / Replit
        </button>
      </div>

      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />

      {/* Center content — scrollable */}
      <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center px-6 min-h-0">
        <div className="w-full max-w-lg text-center">
          <h1 className="text-[28px] font-bold text-foreground leading-tight mb-8">
            Hi Orahai,{" "}
            <span className="text-muted-foreground font-normal">
              What do you want to make?
            </span>
          </h1>

          {/* Category chips */}
          <div className="flex gap-2 overflow-x-auto pb-2 justify-start no-scrollbar -mx-6 px-6">
            {CATEGORIES.map(({ label, icon: Icon }) => {
              const active = selectedCategory === label;
              return (
                <button
                  key={label}
                  onClick={() => setSelectedCategory(active ? null : label)}
                  className="relative flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-sm font-medium flex-shrink-0 transition-all"
                  style={
                    active
                      ? { background: "#16a34a", borderColor: "#22c55e", color: "#000" }
                      : {}
                  }
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                  {/* Red HOT tag on certain categories */}
                  {(CATEGORIES.find(c => c.label === label) as any)?.hot && (
                    <span
                      className="absolute -top-1.5 -right-1 text-[8px] font-black px-1 rounded-full text-white leading-4"
                      style={{ background: "#ef4444", boxShadow: "0 0 5px 1px rgba(239,68,68,0.5)" }}
                    >
                      HOT
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom input area */}
      <div className="flex-shrink-0 px-4 pb-4 pt-2">
        <div className="max-w-lg mx-auto">
          <div className="rounded-2xl border border-border bg-card shadow-lg overflow-hidden">
            {/* Textarea */}
            <div className="px-4 pt-3.5 pb-2">
              <textarea
                ref={textareaRef}
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  handleInput();
                }}
                onInput={handleInput}
                rows={2}
                className="w-full bg-transparent text-foreground placeholder:text-muted-foreground/60 text-sm resize-none outline-none leading-relaxed"
                placeholder="Describe your idea, OrahAI will bring it to life..."
              />
            </div>

            {/* Actions row */}
            <div className="flex items-center gap-2 px-3 pb-3">
              <button className="w-8 h-8 rounded-full border border-border bg-secondary/60 flex items-center justify-center flex-shrink-0 hover:bg-secondary transition-colors">
                <Plus className="w-4 h-4 text-muted-foreground" />
              </button>

              {/* Plan toggle */}
              <button
                onClick={() => setPlanMode(!planMode)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all flex-shrink-0"
                style={
                  planMode
                    ? { background: "rgba(34,197,94,0.15)", borderColor: "#22c55e", color: "#4ade80" }
                    : {}
                }
              >
                <Sparkles className="w-3 h-3" />
                Plan
              </button>

              <div className="flex-1" />

              {/* Mic */}
              <button className="w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
                <Mic className="w-4.5 h-4.5" />
              </button>

              {/* Send */}
              <button
                onClick={handleSend}
                disabled={!canSend || createProject.isPending}
                className="w-9 h-9 rounded-full flex items-center justify-center transition-all"
                style={
                  canSend
                    ? { background: "#22c55e", color: "#000", boxShadow: "0 0 12px 3px rgba(34,197,94,0.45)" }
                    : { background: "var(--color-secondary)", color: "rgba(255,255,255,0.25)" }
                }
              >
                <ArrowUp className="w-4 h-4" strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
