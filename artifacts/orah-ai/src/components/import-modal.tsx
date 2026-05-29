import { useState } from "react";
import { Github, X, ArrowUp, Download, AlertCircle, CheckCircle2, Star, Code2 } from "lucide-react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { getListProjectsQueryKey } from "@workspace/api-client-react";

type Tab = "github" | "replit";

interface ImportResult {
  project: { id: number; name: string };
  source: {
    type: string;
    owner?: string;
    repo?: string;
    user?: string;
    slug?: string;
    branch?: string;
    stars?: number;
    size?: number;
    downloadUrl?: string;
  };
}

interface Props {
  open: boolean;
  onClose: () => void;
}

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

async function callImport(tab: Tab, url: string, branch: string): Promise<ImportResult> {
  const endpoint = tab === "github" ? `${BASE}/api/import/github` : `${BASE}/api/import/replit`;
  const body = tab === "github" ? { url, branch: branch || "main" } : { url };
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Import failed");
  return json as ImportResult;
}

export function ImportModal({ open, onClose }: Props) {
  const [tab, setTab] = useState<Tab>("github");
  const [url, setUrl] = useState("");
  const [branch, setBranch] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  if (!open) return null;

  const reset = () => { setUrl(""); setBranch(""); setStatus("idle"); setError(""); setResult(null); };
  const handleClose = () => { reset(); onClose(); };
  const switchTab = (t: Tab) => { reset(); setTab(t); };

  const handleImport = async () => {
    if (!url.trim()) return;
    setStatus("loading"); setError(""); setResult(null);
    try {
      const data = await callImport(tab, url.trim(), branch.trim());
      setResult(data);
      setStatus("done");
      queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
    } catch (e: any) {
      setError(e.message ?? "Something went wrong");
      setStatus("error");
    }
  };

  const goToProject = () => { if (result) { handleClose(); navigate(`/projects/${result.project.id}`); } };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={handleClose} />

      <div
        className="fixed bottom-0 left-0 right-0 z-50 rounded-t-3xl border-t border-border bg-card shadow-2xl"
        style={{ maxHeight: "90dvh", overflowY: "auto", paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom, 0px))" }}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-2 pb-4">
          <h2 className="text-lg font-bold text-foreground">Import Project</h2>
          <button onClick={handleClose} className="w-8 h-8 rounded-full flex items-center justify-center bg-secondary/60 text-muted-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex mx-5 mb-5 rounded-xl bg-secondary/40 p-1 gap-1">
          {(["github", "replit"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => switchTab(t)}
              className="flex-1 py-2 rounded-lg text-sm font-semibold transition-all"
              style={
                tab === t
                  ? { background: "var(--color-background)", color: "var(--color-foreground)", boxShadow: "0 1px 4px rgba(0,0,0,0.3)" }
                  : { color: "hsl(var(--muted-foreground))" }
              }
            >
              {t === "github" ? "GitHub" : "Replit"}
            </button>
          ))}
        </div>

        <div className="px-5 space-y-4">
          {/* URL input */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 block">
              {tab === "github" ? "Repository URL" : "Replit URL"}
            </label>
            <div className="flex items-center gap-2 px-3 py-3 rounded-xl border border-border bg-background focus-within:border-[#22c55e] transition-colors">
              {tab === "github"
                ? <Github className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                : <Code2 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              }
              <input
                type="url"
                value={url}
                onChange={(e) => { setUrl(e.target.value); if (status !== "idle") reset(); }}
                placeholder={tab === "github" ? "https://github.com/owner/repo" : "https://replit.com/@username/repl-name"}
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/50 outline-none"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
          </div>

          {/* Branch (GitHub only) */}
          {tab === "github" && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 block">
                Branch <span className="font-normal normal-case">(optional, defaults to main)</span>
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="w-full px-3 py-3 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/50 outline-none focus:border-[#22c55e] transition-colors"
              />
            </div>
          )}

          <p className="text-[11px] text-muted-foreground -mt-1">
            Projects are downloaded as <span className="font-mono text-[10px] px-1 py-0.5 rounded bg-secondary">tar.gz</span> — no size limit.
          </p>

          {/* Error */}
          {status === "error" && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-300">{error}</p>
            </div>
          )}

          {/* Success */}
          {status === "done" && result && (
            <div
              className="flex flex-col gap-3 p-4 rounded-xl border"
              style={{ borderColor: "rgba(34,197,94,0.4)", background: "rgba(34,197,94,0.07)" }}
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: "#4ade80" }} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground">{result.project.name}</p>
                  {result.source.stars !== undefined && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Star className="w-3 h-3" />{result.source.stars.toLocaleString()} stars
                      {result.source.size ? ` · ${(result.source.size / 1024).toFixed(1)} MB` : ""}
                    </p>
                  )}
                </div>
              </div>

              {result.source.type === "replit" ? (
                <div className="flex items-center gap-2 text-xs">
                  <a
                    href={`https://replit.com/@${result.source.user}/${result.source.slug}`}
                    target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-1.5 font-medium" style={{ color: "#4ade80" }}
                  >
                    <Code2 className="w-3.5 h-3.5" />View on Replit
                  </a>
                  <span className="text-muted-foreground">or</span>
                  <a
                    href={result.source.downloadUrl}
                    target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-1.5 font-medium" style={{ color: "#4ade80" }}
                  >
                    <Download className="w-3.5 h-3.5" />.tar.gz
                  </a>
                </div>
              ) : result.source.downloadUrl ? (
                <a
                  href={result.source.downloadUrl}
                  target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 text-xs font-medium px-3 py-2 rounded-lg border transition-colors"
                  style={{ borderColor: "rgba(34,197,94,0.4)", color: "#4ade80" }}
                >
                  <Download className="w-3.5 h-3.5" />Download .tar.gz
                </a>
              ) : null}
            </div>
          )}

          {/* CTA */}
          {status === "done" && result ? (
            <button
              onClick={goToProject}
              className="w-full py-3.5 rounded-xl text-sm font-bold text-black transition-all"
              style={{ background: "#22c55e", boxShadow: "0 0 16px 4px rgba(34,197,94,0.35)" }}
            >
              Open Project →
            </button>
          ) : (
            <button
              onClick={handleImport}
              disabled={!url.trim() || status === "loading"}
              className="w-full py-3.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2"
              style={
                url.trim() && status !== "loading"
                  ? { background: "#22c55e", color: "#000", boxShadow: "0 0 16px 4px rgba(34,197,94,0.35)" }
                  : { background: "hsl(var(--secondary))", color: "rgba(255,255,255,0.3)" }
              }
            >
              {status === "loading" ? (
                <>
                  <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  Importing…
                </>
              ) : (
                <>
                  <ArrowUp className="w-4 h-4" strokeWidth={2.5} />
                  Import Project
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
