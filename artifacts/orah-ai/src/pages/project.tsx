import { useState, useEffect, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { ArrowLeft, Loader2, FolderOpen, Code2, MessageSquare, MonitorPlay } from "lucide-react";
import { useGetProject, useListFiles, getListFilesQueryKey } from "@workspace/api-client-react";
import { FileTree } from "@/components/editor/file-tree";
import { CodeEditor } from "@/components/editor/code-editor";
import { AiChat } from "@/components/chat/ai-chat";
import { PreviewPane } from "@/components/editor/preview-pane";
import { getGetProjectQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

const BASE = (import.meta.env.BASE_URL ?? "").replace(/\/$/, "");

type MobileTab = "files" | "editor" | "ai" | "preview";

export function ProjectWorkspace() {
  const params = useParams();
  const [, navigate] = useLocation();
  const projectId = Number(params.id);
  const [activeFileId, setActiveFileId] = useState<number | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("files");
  const [generating, setGenerating] = useState(false);
  const genPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const queryClient = useQueryClient();

  const { data: project, isLoading: projectLoading } = useGetProject(projectId, {
    query: { enabled: !!projectId, queryKey: getGetProjectQueryKey(projectId) }
  });

  const { data: files } = useListFiles(projectId, {
    query: { enabled: !!projectId }
  });

  // Poll generation status on mount
  useEffect(() => {
    if (!projectId) return;
    function pollGen() {
      fetch(`${BASE}/api/projects/${projectId}/generate/status`)
        .then(r => r.json())
        .then((d: { status: string; fileCount: number }) => {
          if (d.status === "generating") {
            setGenerating(true);
          } else if (d.status === "done" || d.status === "idle") {
            setGenerating(false);
            if (genPollRef.current) clearInterval(genPollRef.current);
            // Refresh file list
            queryClient.invalidateQueries({ queryKey: getListFilesQueryKey(projectId) });
          } else if (d.status === "error") {
            setGenerating(false);
            if (genPollRef.current) clearInterval(genPollRef.current);
          }
        })
        .catch(() => {});
    }
    pollGen();
    genPollRef.current = setInterval(pollGen, 3000);
    return () => { if (genPollRef.current) clearInterval(genPollRef.current); };
  }, [projectId]);

  // Auto-select first file — must be in useEffect, never during render
  useEffect(() => {
    if (files && files.length > 0 && !activeFileId) {
      setActiveFileId(files[0].id);
    }
  }, [files, activeFileId]);

  const activeFile = files?.find(f => f.id === activeFileId);

  const handleSelectFile = (fileId: number) => {
    setActiveFileId(fileId);
    setMobileTab("editor");
  };

  if (projectLoading) {
    return (
      <div className="h-dvh w-full flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="font-mono text-sm text-muted-foreground uppercase tracking-widest">Loading Workspace...</p>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="h-dvh w-full flex items-center justify-center bg-background">
        <div className="text-center">
          <h2 className="text-xl font-bold font-mono text-destructive mb-2">ERR_PROJECT_NOT_FOUND</h2>
          <Link href="/"><a className="text-primary hover:underline font-mono text-sm">Return to Base</a></Link>
        </div>
      </div>
    );
  }

  const bottomNavHeight = "calc(56px + env(safe-area-inset-bottom, 0px))";

  return (
    <div className="flex flex-col bg-background overflow-hidden" style={{ height: "100dvh" }}>
      {/* Top bar */}
      <header
        className="border-b border-border bg-card/50 flex items-center justify-between px-3 shrink-0"
        style={{ height: 48, paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {/* Plain button — no Link wrapper, avoids nested a>button iOS issue */}
          <button
            onPointerDown={() => navigate("/")}
            className="text-muted-foreground p-1.5 rounded hover:bg-secondary flex items-center gap-1 shrink-0"
            style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-px h-4 bg-border shrink-0" />
          <span className="font-mono font-semibold text-sm text-foreground truncate">{project.name}</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground uppercase border border-border shrink-0">
            {project.language}
          </span>
        </div>
        <button
          onPointerDown={() => navigate(`/projects/${projectId}/chat`)}
          className="text-[10px] font-mono text-primary bg-primary/10 border border-primary/30 px-2 py-1 rounded shrink-0 whitespace-nowrap"
          style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
        >
          AI Chat
        </button>
      </header>

      {/* Main content — desktop: 3-panel side by side, mobile: single tab panel */}
      <div className="flex-1 flex overflow-hidden" style={{ marginBottom: "var(--bottom-nav-h, 0px)" }}>

        {/* ── Desktop layout (md+): sidebar + editor + AI ── */}
        <aside className="hidden md:flex w-56 shrink-0 border-r border-border overflow-hidden flex-col">
          <FileTree projectId={projectId} activeFileId={activeFileId} onSelectFile={setActiveFileId} generating={generating} />
        </aside>
        <main className="hidden md:flex flex-1 min-w-0 flex-col bg-[#0a0a0c] overflow-hidden">
          {activeFile ? (
            <CodeEditor file={activeFile} projectId={projectId} />
          ) : (
            <EmptyEditor />
          )}
        </main>
        <aside className="hidden md:flex w-72 shrink-0 border-l border-border flex-col overflow-hidden bg-card/20">
          <AiChat projectId={projectId} />
        </aside>

        {/* ── Mobile layout: show only active tab ── */}
        <div
          className="flex md:hidden flex-1 flex-col overflow-hidden"
          style={{ paddingBottom: bottomNavHeight }}
        >
          {mobileTab === "files" && (
            <div className="flex-1 overflow-hidden flex flex-col">
              <FileTree projectId={projectId} activeFileId={activeFileId} onSelectFile={handleSelectFile} generating={generating} />
            </div>
          )}
          {mobileTab === "editor" && (
            <div className="flex-1 flex flex-col bg-[#0a0a0c] overflow-hidden">
              {activeFile ? (
                <CodeEditor file={activeFile} projectId={projectId} />
              ) : (
                <EmptyEditor />
              )}
            </div>
          )}
          {mobileTab === "ai" && (
            <div className="flex-1 flex flex-col overflow-hidden bg-card/20">
              <AiChat projectId={projectId} />
            </div>
          )}
          {mobileTab === "preview" && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <PreviewPane projectId={projectId} projectName={project.name} />
            </div>
          )}
        </div>
      </div>

      {/* ── Mobile bottom tab bar ── */}
      <nav
        className="fixed bottom-0 left-0 right-0 flex md:hidden border-t border-border bg-card/95 backdrop-blur-lg z-[100]"
        style={{
          height: "calc(56px + env(safe-area-inset-bottom, 0px))",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        {(
          [
            { id: "files",   Icon: FolderOpen,   label: "Files"   },
            { id: "editor",  Icon: Code2,         label: "Editor"  },
            { id: "preview", Icon: MonitorPlay,   label: "Preview" },
            { id: "ai",      Icon: MessageSquare, label: "AI"      },
          ] as const
        ).map(({ id, Icon, label }) => {
          const active = mobileTab === id;
          return (
            <button
              key={id}
              onPointerDown={(e) => { e.preventDefault(); setMobileTab(id); }}
              className="flex-1 flex flex-col items-center justify-center gap-0.5 select-none"
              style={{
                color: active ? "#4ade80" : "rgba(255,255,255,0.4)",
                WebkitTapHighlightColor: "transparent",
                touchAction: "manipulation",
              }}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 2} />
              <span className="text-[10px] font-medium">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function EmptyEditor() {
  return (
    <div className="h-full flex items-center justify-center text-muted-foreground font-mono text-sm">
      <div className="flex flex-col items-center gap-4 opacity-50">
        <span className="text-4xl">{`{ }`}</span>
        <p>No file selected.</p>
      </div>
    </div>
  );
}
