import { useState } from "react";
import { useParams, Link } from "wouter";
import { ArrowLeft, Loader2, LayoutPanelLeft } from "lucide-react";
import { useGetProject, useListFiles } from "@workspace/api-client-react";
import { FileTree } from "@/components/editor/file-tree";
import { CodeEditor } from "@/components/editor/code-editor";
import { AiChat } from "@/components/chat/ai-chat";
import { getGetProjectQueryKey } from "@workspace/api-client-react";

export function ProjectWorkspace() {
  const params = useParams();
  const projectId = Number(params.id);
  const [activeFileId, setActiveFileId] = useState<number | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const { data: project, isLoading: projectLoading } = useGetProject(projectId, {
    query: {
      enabled: !!projectId,
      queryKey: getGetProjectQueryKey(projectId)
    }
  });

  const { data: files } = useListFiles(projectId, {
    query: { enabled: !!projectId }
  });

  const activeFile = files?.find(f => f.id === activeFileId);

  // Auto-select first file if none selected
  if (files && files.length > 0 && !activeFileId) {
    setActiveFileId(files[0].id);
  }

  if (projectLoading) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="font-mono text-sm text-muted-foreground uppercase tracking-widest">Loading Workspace...</p>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-background">
        <div className="text-center">
          <h2 className="text-xl font-bold font-mono text-destructive mb-2">ERR_PROJECT_NOT_FOUND</h2>
          <Link href="/">
            <a className="text-primary hover:underline font-mono text-sm">Return to Base</a>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[100dvh] bg-background overflow-hidden">
      {/* Top Navigation Bar */}
      <header className="h-12 border-b border-border bg-card/50 flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-4">
          <Link href="/">
            <button className="text-muted-foreground hover:text-foreground transition-colors p-1.5 rounded-sm hover:bg-secondary flex items-center gap-2 text-sm font-mono">
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">EXIT</span>
            </button>
          </Link>
          
          <div className="w-px h-4 bg-border" />
          
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className={`p-1.5 rounded-sm transition-colors ${isSidebarOpen ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
          >
            <LayoutPanelLeft className="w-4 h-4" />
          </button>
          
          <div className="flex items-center gap-2 font-mono">
            <span className="text-foreground font-semibold tracking-tight">{project.name}</span>
            <span className="text-xs px-1.5 py-0.5 rounded bg-secondary text-muted-foreground uppercase border border-border">
              {project.language}
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <Link href={`/projects/${projectId}/chat`}>
            <button className="text-xs font-mono text-primary bg-primary/10 hover:bg-primary/20 border border-primary/30 px-3 py-1.5 rounded-sm transition-colors uppercase tracking-wider">
              Focus Chat Mode
            </button>
          </Link>
        </div>
      </header>

      {/* Main Workspace Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar - File Tree */}
        {isSidebarOpen && (
          <aside className="w-64 shrink-0 border-r border-border overflow-hidden">
            <FileTree 
              projectId={projectId} 
              activeFileId={activeFileId} 
              onSelectFile={setActiveFileId} 
            />
          </aside>
        )}

        {/* Center - Code Editor */}
        <main className="flex-1 min-w-0 flex flex-col bg-[#0a0a0c]">
          {activeFile ? (
            <CodeEditor file={activeFile} projectId={projectId} />
          ) : (
            <div className="h-full flex items-center justify-center text-muted-foreground font-mono text-sm">
              <div className="flex flex-col items-center gap-4 opacity-50">
                <span className="text-4xl">{`{ }`}</span>
                <p>No file selected.</p>
              </div>
            </div>
          )}
        </main>

        {/* Right Sidebar - AI Chat */}
        <aside className="w-80 shrink-0 border-l border-border hidden md:flex flex-col overflow-hidden bg-card/20">
          <AiChat projectId={projectId} />
        </aside>
      </div>
    </div>
  );
}