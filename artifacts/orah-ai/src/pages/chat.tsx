import { useParams, Link } from "wouter";
import { useGetProject, getGetProjectQueryKey } from "@workspace/api-client-react";
import { AiChat } from "@/components/chat/ai-chat";
import { ArrowLeft, Maximize2 } from "lucide-react";
import { Loader2 } from "lucide-react";

export function ChatScreen() {
  const params = useParams();
  const projectId = Number(params.id);

  const { data: project, isLoading } = useGetProject(projectId, {
    query: {
      enabled: !!projectId,
      queryKey: getGetProjectQueryKey(projectId)
    }
  });

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-background text-destructive font-mono">
        ERR_PROJECT_NOT_FOUND
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[100dvh] bg-background">
      <header className="h-14 border-b border-border bg-card/80 backdrop-blur flex items-center justify-between px-6 shrink-0 z-20">
        <div className="flex items-center gap-4">
          <Link href={`/projects/${projectId}`}>
            <button className="text-muted-foreground hover:text-foreground transition-colors flex items-center gap-2 text-sm font-mono bg-secondary/50 px-3 py-1.5 rounded border border-border">
              <ArrowLeft className="w-4 h-4" />
              WORKSPACE
            </button>
          </Link>
          <div className="w-px h-6 bg-border mx-2" />
          <div className="font-mono flex items-center gap-3">
            <span className="text-primary tracking-tight font-bold">ORAH_AGENT</span>
            <span className="text-muted-foreground">::</span>
            <span className="text-foreground">{project.name}</span>
          </div>
        </div>
        
        <div className="flex items-center text-primary bg-primary/10 px-3 py-1 border border-primary/20 rounded text-xs font-mono gap-2">
          <Maximize2 className="w-3 h-3" />
          FOCUS_MODE_ACTIVE
        </div>
      </header>

      <main className="flex-1 overflow-hidden relative">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-primary/5 via-background to-background pointer-events-none" />
        <div className="h-full max-w-4xl mx-auto border-x border-border shadow-2xl relative z-10 bg-background/50 backdrop-blur-sm">
          <AiChat projectId={projectId} />
        </div>
      </main>
    </div>
  );
}