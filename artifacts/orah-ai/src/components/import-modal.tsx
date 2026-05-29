import { useState, useRef } from "react";
import { Github, X, ArrowUp, Download, AlertCircle, CheckCircle2, Star, Code2, Upload, FileArchive } from "lucide-react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { getListProjectsQueryKey } from "@workspace/api-client-react";

type Tab = "github" | "replit" | "upload";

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
    filename?: string;
    fileSizeMb?: number;
    downloadUrl?: string;
  };
}

interface Props {
  open: boolean;
  onClose: () => void;
}

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

async function callImport(tab: "github" | "replit", url: string, branch: string): Promise<ImportResult> {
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

async function callUpload(file: File, onProgress: (pct: number) => void): Promise<ImportResult> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("archive", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE}/api/import/upload`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      const json = JSON.parse(xhr.responseText);
      if (xhr.status >= 400) reject(new Error(json.error ?? "Upload failed"));
      else resolve(json as ImportResult);
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(formData);
  });
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

const TAB_LABELS: { id: Tab; label: string }[] = [
  { id: "github", label: "GitHub" },
  { id: "replit", label: "Replit" },
  { id: "upload", label: "Upload" },
];

export function ImportModal({ open, onClose }: Props) {
  const [tab, setTab] = useState<Tab>("github");
  const [url, setUrl] = useState("");
  const [branch, setBranch] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  if (!open) return null;

  const reset = () => {
    setUrl(""); setBranch(""); setFile(null); setUploadPct(0);
    setStatus("idle"); setError(""); setResult(null);
  };

  const handleClose = () => { reset(); onClose(); };

  const switchTab = (t: Tab) => { reset(); setTab(t); };

  const handleFile = (f: File | null) => {
    if (!f) return;
    if (!/\.(tar\.gz|tgz)$/i.test(f.name) && f.type !== "application/gzip" && f.type !== "application/x-gzip") {
      setError("Only .tar.gz or .tgz files are supported");
      setStatus("error");
      return;
    }
    setFile(f); setStatus("idle"); setError(""); setResult(null);
  };

  const handleImport = async () => {
    setStatus("loading"); setError(""); setResult(null); setUploadPct(0);
    try {
      let data: ImportResult;
      if (tab === "upload") {
        if (!file) return;
        data = await callUpload(file, setUploadPct);
      } else {
        if (!url.trim()) return;
        data = await callImport(tab, url.trim(), branch.trim());
      }
      setResult(data);
      setStatus("done");
      queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
    } catch (e: any) {
      setError(e.message ?? "Something went wrong");
      setStatus("error");
    }
  };

  const goToProject = () => {
    if (result) { handleClose(); navigate(`/projects/${result.project.id}`); }
  };

  const canSubmit = tab === "upload" ? !!file : !!url.trim();

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={handleClose} />

      {/* Bottom sheet */}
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
          {TAB_LABELS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => switchTab(id)}
              className="flex-1 py-2 rounded-lg text-sm font-semibold transition-all"
              style={
                tab === id
                  ? { background: "var(--color-background)", color: "var(--color-foreground)", boxShadow: "0 1px 4px rgba(0,0,0,0.3)" }
                  : { color: "hsl(var(--muted-foreground))" }
              }
            >
              {label}
            </button>
          ))}
        </div>

        <div className="px-5 space-y-4">

          {/* ── Upload tab ── */}
          {tab === "upload" && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".tar.gz,.tgz,application/gzip,application/x-gzip"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
              />

              {/* Drop zone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files?.[0] ?? null); }}
                className="flex flex-col items-center justify-center gap-3 py-10 rounded-2xl border-2 border-dashed cursor-pointer transition-all"
                style={{
                  borderColor: dragging ? "#22c55e" : file ? "rgba(34,197,94,0.5)" : "hsl(var(--border))",
                  background: dragging ? "rgba(34,197,94,0.06)" : file ? "rgba(34,197,94,0.04)" : "transparent",
                }}
              >
                {file ? (
                  <>
                    <FileArchive className="w-10 h-10" style={{ color: "#4ade80" }} />
                    <div className="text-center">
                      <p className="text-sm font-semibold text-foreground">{file.name}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{formatBytes(file.size)}</p>
                    </div>
                    <span className="text-xs text-muted-foreground underline">Tap to change file</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-10 h-10 text-muted-foreground" />
                    <div className="text-center">
                      <p className="text-sm font-medium text-foreground">Tap to choose a file</p>
                      <p className="text-xs text-muted-foreground mt-0.5">or drag and drop here</p>
                    </div>
                    <span
                      className="text-[11px] font-mono px-2 py-1 rounded-lg"
                      style={{ background: "hsl(var(--secondary))", color: "hsl(var(--muted-foreground))" }}
                    >
                      .tar.gz / .tgz
                    </span>
                  </>
                )}
              </div>

              {/* Upload progress bar */}
              {status === "loading" && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Uploading…</span>
                    <span>{uploadPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{ width: `${uploadPct}%`, background: "#22c55e", boxShadow: "0 0 8px 2px rgba(34,197,94,0.4)" }}
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {/* ── GitHub / Replit URL tab ── */}
          {tab !== "upload" && (
            <>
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
            </>
          )}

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
                  {result.source.filename && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {result.source.filename}
                      {result.source.fileSizeMb ? ` · ${result.source.fileSizeMb.toFixed(1)} MB` : ""}
                    </p>
                  )}
                </div>
              </div>

              {/* Replit: View link OR tar.gz */}
              {result.source.type === "replit" && (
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
              )}

              {/* GitHub: tar.gz download */}
              {result.source.type === "github" && result.source.downloadUrl && (
                <a
                  href={result.source.downloadUrl}
                  target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 text-xs font-medium px-3 py-2 rounded-lg border transition-colors"
                  style={{ borderColor: "rgba(34,197,94,0.4)", color: "#4ade80" }}
                >
                  <Download className="w-3.5 h-3.5" />Download .tar.gz
                </a>
              )}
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
              disabled={!canSubmit || status === "loading"}
              className="w-full py-3.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2"
              style={
                canSubmit && status !== "loading"
                  ? { background: "#22c55e", color: "#000", boxShadow: "0 0 16px 4px rgba(34,197,94,0.35)" }
                  : { background: "hsl(var(--secondary))", color: "rgba(255,255,255,0.3)" }
              }
            >
              {status === "loading" ? (
                <>
                  <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  {tab === "upload" ? "Uploading…" : "Importing…"}
                </>
              ) : (
                <>
                  {tab === "upload" ? <Upload className="w-4 h-4" /> : <ArrowUp className="w-4 h-4" strokeWidth={2.5} />}
                  {tab === "upload" ? "Upload File" : "Import Project"}
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
