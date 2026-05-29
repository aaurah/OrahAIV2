import { useState, useRef } from "react";
import { RefreshCw, ExternalLink, Monitor, Smartphone } from "lucide-react";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

interface PreviewPaneProps {
  projectId: number;
}

export function PreviewPane({ projectId }: PreviewPaneProps) {
  const [key, setKey] = useState(0);
  const [mobile, setMobile] = useState(true);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const previewUrl = `${BASE}/api/projects/${projectId}/preview`;

  const reload = () => setKey(k => k + 1);

  const openExternal = () => window.open(previewUrl, "_blank");

  return (
    <div className="flex flex-col h-full bg-[#0a0a0c]">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-card/80 shrink-0">
        {/* URL bar */}
        <div className="flex-1 flex items-center gap-2 bg-secondary/40 border border-border rounded-lg px-3 py-1.5 min-w-0">
          <div className="w-2 h-2 rounded-full bg-green-500/70 shrink-0" />
          <span className="text-[11px] font-mono text-muted-foreground truncate">Preview</span>
        </div>

        {/* Viewport toggle */}
        <button
          onClick={() => setMobile(m => !m)}
          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-all"
          title={mobile ? "Desktop view" : "Mobile view"}
        >
          {mobile ? <Smartphone className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={reload}
          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-all"
          title="Reload preview"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={openExternal}
          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-all"
          title="Open in new tab"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Preview frame */}
      <div className="flex-1 overflow-hidden flex items-start justify-center bg-[#111] p-2">
        <div
          className="h-full overflow-hidden rounded-lg border border-border/50 bg-white transition-all duration-300"
          style={{ width: mobile ? "390px" : "100%", maxWidth: "100%" }}
        >
          <iframe
            key={key}
            ref={iframeRef}
            src={previewUrl}
            className="w-full h-full border-0"
            title="Project Preview"
            sandbox="allow-scripts allow-same-origin allow-forms allow-modals"
          />
        </div>
      </div>
    </div>
  );
}
