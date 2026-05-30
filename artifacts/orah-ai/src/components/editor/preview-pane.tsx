import { useState, useRef, useEffect } from "react";
import { RefreshCw, ExternalLink, Monitor, Smartphone, Play, Square, Terminal } from "lucide-react";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

interface PreviewPaneProps {
  projectId: number;
  projectName?: string;
}

type RunStatus = "idle" | "installing" | "starting" | "running" | "error" | "stopped";

export function PreviewPane({ projectId, projectName }: PreviewPaneProps) {
  const [iframeKey, setIframeKey] = useState(0);
  const [mobile, setMobile] = useState(true);
  const [status, setStatus] = useState<RunStatus>("idle");
  const [runPort, setRunPort] = useState<number | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warmingUp, setWarmingUp] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);
  const sseRef = useRef<EventSource | null>(null);
  const warmupRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const staticPreviewUrl = `${BASE}/api/projects/${projectId}/preview`;
  // Preview proxy lives at /api/preview/:id/ so Replit routes it to the API
  // server (port 8080). Bare /preview/* hits the OrahAI frontend instead.
  const proxyUrl = `${BASE}/api/preview/${projectId}/`;
  const isRunning = status === "running";
  const isActive = status === "installing" || status === "starting" || status === "running";
  const liveUrl = isRunning ? proxyUrl : null;
  const iframeUrl = liveUrl ?? staticPreviewUrl;

  // Reset all state when projectId changes (prevents cross-project mirroring)
  useEffect(() => {
    sseRef.current?.close();
    sseRef.current = null;
    if (warmupRef.current) clearTimeout(warmupRef.current);
    setStatus("idle");
    setRunPort(null);
    setLogs([]);
    setError(null);
    setWarmingUp(false);
    setIframeKey(k => k + 1);
  }, [projectId]);

  // Poll status on mount in case project is already running
  useEffect(() => {
    fetch(`${BASE}/api/projects/${projectId}/run/status`)
      .then(r => r.json())
      .then(d => {
        if (d.status && d.status !== "idle") {
          setStatus(d.status);
          if (d.port) setRunPort(d.port);
          if (d.status === "running") connectSse();
        }
      })
      .catch(() => {});
    return () => sseRef.current?.close();
  }, [projectId]);

  // Listen for postMessage from the compiled-project info screen's ▶ Run button
  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.data?.type === "orahRunProject") handleRun();
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [projectId]);

  // Auto-scroll logs
  useEffect(() => {
    if (showLogs) logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs, showLogs]);

  function connectSse() {
    sseRef.current?.close();
    const es = new EventSource(`${BASE}/api/projects/${projectId}/run/logs`);
    sseRef.current = es;
    es.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === "log") {
        setLogs(prev => [...prev.slice(-500), msg.text]);
      } else if (msg.type === "status") {
        setStatus(msg.status);
        if (msg.status === "error") setError(msg.error ?? "Unknown error");
        if (msg.status === "running") {
          if (msg.port) setRunPort(msg.port);
          // Don't load iframe immediately — Vite may still be compiling.
          // Poll the proxy until it responds 200, then load.
          waitForVite();
        }
        if (msg.status === "stopped" || msg.status === "error") {
          es.close();
          if (warmupRef.current) clearTimeout(warmupRef.current);
          setWarmingUp(false);
        }
      }
    };
    es.onerror = () => es.close();
  }

  // Poll the proxy URL until the server responds 200 (Vite or static server)
  function waitForVite() {
    if (warmupRef.current) clearTimeout(warmupRef.current);
    setWarmingUp(true);
    let attempts = 0;
    const MAX = 30; // 90 seconds total
    function tryLoad() {
      fetch(`${BASE}/api/preview/${projectId}/`, { method: "HEAD" })
        .then(r => {
          if (r.ok) {
            setWarmingUp(false);
            setIframeKey(k => k + 1);
          } else if (attempts < MAX) {
            attempts++;
            warmupRef.current = setTimeout(tryLoad, 3000);
          } else {
            setWarmingUp(false);
            setError("Server did not respond after 90s — check logs");
            setStatus("error");
          }
        })
        .catch(() => {
          // Also count failed attempts so we don't poll forever
          if (attempts < MAX) {
            attempts++;
            warmupRef.current = setTimeout(tryLoad, 3000);
          } else {
            setWarmingUp(false);
            setError("Server did not respond after 90s — check logs");
            setStatus("error");
          }
        });
    }
    tryLoad();
  }

  async function handleRun() {
    setLogs([]);
    setError(null);
    setWarmingUp(false);
    if (warmupRef.current) clearTimeout(warmupRef.current);
    setStatus("installing");
    setShowLogs(true);

    await fetch(`${BASE}/api/projects/${projectId}/run`, { method: "POST" });
    connectSse();
  }

  async function handleStop() {
    sseRef.current?.close();
    await fetch(`${BASE}/api/projects/${projectId}/run`, { method: "DELETE" });
    setStatus("stopped");
    setRunPort(null);
    setIframeKey(k => k + 1);
  }

  const statusColor: Record<RunStatus, string> = {
    idle: "bg-zinc-500/60",
    installing: "bg-yellow-400/70 animate-pulse",
    starting: "bg-yellow-400/70 animate-pulse",
    running: "bg-green-500/80",
    error: "bg-red-500/80",
    stopped: "bg-zinc-500/60",
  };

  const statusLabel: Record<RunStatus, string> = {
    idle: "Static",
    installing: "Installing…",
    starting: "Starting…",
    running: "Running",
    error: "Error",
    stopped: "Stopped",
  };

  return (
    <div className="flex flex-col h-full bg-[#0a0a0c]">
      {/* ── Toolbar ── */}
      <div className="flex flex-col border-b border-border bg-card/80 shrink-0">
        {/* Project name bar */}
        {projectName && (
          <div className="flex items-center gap-2 px-2 pt-1.5 pb-0.5">
            <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest shrink-0">Previewing:</span>
            <span className="text-[11px] font-mono font-semibold text-green-400 truncate">{projectName}</span>
            {isRunning && (
              <span className="ml-auto text-[9px] font-mono text-zinc-600 truncate shrink-0">/api/preview/{projectId}/</span>
            )}
          </div>
        )}
        <div className="flex items-center gap-1.5 px-2 py-1.5">
        {/* Status dot + label */}
        <div className="flex items-center gap-1.5 bg-secondary/40 border border-border rounded-lg px-2.5 py-1.5 flex-1 min-w-0">
          <div className={`w-2 h-2 rounded-full shrink-0 ${statusColor[status]}`} />
          <span className="text-[11px] font-mono text-muted-foreground truncate">{statusLabel[status]}</span>
        </div>

        {/* Run / Stop */}
        {isActive ? (
          <button
            onClick={handleStop}
            className="p-1.5 rounded-lg border border-red-500/40 text-red-400 hover:bg-red-500/10 transition-all shrink-0"
            title="Stop"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            onClick={handleRun}
            className="p-1.5 rounded-lg border border-green-500/40 text-green-400 hover:bg-green-500/10 transition-all shrink-0"
            title="Run project"
          >
            <Play className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Log toggle */}
        <button
          onClick={() => setShowLogs(v => !v)}
          className={`p-1.5 rounded-lg border border-border transition-all shrink-0 ${showLogs ? "text-green-400 bg-green-500/10 border-green-500/30" : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"}`}
          title="Toggle logs"
        >
          <Terminal className="w-3.5 h-3.5" />
        </button>

        {/* Viewport toggle */}
        <button
          onClick={() => setMobile(m => !m)}
          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-all shrink-0"
          title={mobile ? "Desktop view" : "Mobile view"}
        >
          {mobile ? <Smartphone className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={() => setIframeKey(k => k + 1)}
          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-all shrink-0"
          title="Reload"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => window.open(liveUrl ?? iframeUrl, "_blank")}
          className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-all shrink-0"
          title={liveUrl ? "Open live app in new tab" : "Open in new tab"}
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
        </div>
      </div>

      {/* ── Log panel ── */}
      {showLogs && (
        <div className="h-44 bg-black border-b border-border overflow-y-auto shrink-0 p-2">
          {logs.length === 0 ? (
            <p className="text-xs font-mono text-zinc-600 italic">No output yet. Press ▶ to run.</p>
          ) : (
            logs.map((line, i) => (
              <div key={i} className="text-[11px] font-mono text-zinc-300 leading-5 whitespace-pre-wrap break-all">{line}</div>
            ))
          )}
          {error && (
            <div className="text-[11px] font-mono text-red-400 mt-1">❌ {error}</div>
          )}
          <div ref={logsEndRef} />
        </div>
      )}

      {/* ── Preview frame ── */}
      <div className="flex-1 overflow-hidden flex items-start justify-center bg-[#111] p-2">
        <div
          className="h-full overflow-hidden rounded-lg border border-border/50 bg-white transition-all duration-300"
          style={{ width: mobile ? "390px" : "100%", maxWidth: "100%" }}
        >
          {status === "error" ? (
            <div className="h-full flex flex-col items-center justify-center bg-[#0a0a0c] text-center p-6 gap-3">
              <div className="text-3xl">💥</div>
              <p className="text-sm font-mono text-red-400">Run failed</p>
              <p className="text-xs text-zinc-500">{error ?? "Check the logs above for details."}</p>
              <button
                onClick={handleRun}
                className="mt-2 px-4 py-1.5 rounded-lg bg-green-500/10 border border-green-500/30 text-green-400 text-xs font-mono hover:bg-green-500/20 transition-all"
              >
                Retry
              </button>
            </div>
          ) : status === "idle" || status === "stopped" ? (
            <div className="h-full flex flex-col items-center justify-center bg-[#0a0a0c] text-center p-6 gap-4">
              <div className="w-14 h-14 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center">
                <Play className="w-6 h-6 text-green-400 ml-0.5" />
              </div>
              <div>
                <p className="text-sm font-mono text-foreground font-semibold">
                  {projectName ?? "Project"} is not running
                </p>
                <p className="text-xs text-zinc-500 mt-1">Press ▶ to install &amp; start the dev server</p>
              </div>
              <button
                onClick={handleRun}
                className="px-5 py-2 rounded-lg bg-green-500/15 border border-green-500/40 text-green-400 text-xs font-mono font-semibold hover:bg-green-500/25 transition-all"
              >
                ▶ Run Project
              </button>
            </div>
          ) : status === "installing" || status === "starting" || warmingUp ? (
            <div className="h-full flex flex-col items-center justify-center bg-[#0a0a0c] text-center p-6 gap-3">
              <div className="w-10 h-10 rounded-full border-2 border-green-500/30 border-t-green-400 animate-spin" />
              <p className="text-xs font-mono text-zinc-400">
                {status === "installing" ? "Installing dependencies…"
                  : status === "starting" ? "Starting dev server…"
                  : "Vite warming up — compiling first load…"}
              </p>
              <p className="text-[10px] font-mono text-zinc-600">Check the terminal (⬛) for logs</p>
            </div>
          ) : (
            <iframe
              key={iframeKey}
              ref={iframeRef}
              src={iframeUrl}
              className="w-full h-full border-0"
              title="Project Preview"
              sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups"
            />
          )}
        </div>
      </div>
    </div>
  );
}
