import { useState, useRef, useEffect, KeyboardEvent, memo, useMemo } from "react";
import { Send, Bot, User as UserIcon, Trash2, Loader2, Paperclip, X, Play, Zap, Copy, Check, Upload } from "lucide-react";
import { useListMessages, getListMessagesQueryKey, useListFiles, getListFilesQueryKey, useUpdateFile, useCreateFile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const MAX_IMAGE_MB = 5;
const MAX_VIDEO_MB = 20;

interface AiChatProps {
  projectId: number;
  onGoToAccount?: () => void;
}

// ── Markdown + code-block renderer ───────────────────────────────────────────

interface CodeBlockProps {
  lang: string;
  filename: string | null;
  code: string;
  projectId: number;
  files: Array<{ id: number; name: string; path: string }>;
  onApplied?: () => void;
}

function CodeBlock({ lang, filename, code, projectId, files, onApplied }: CodeBlockProps) {
  const [copyDone, setCopyDone] = useState(false);
  const [applyStatus, setApplyStatus] = useState<"idle" | "applying" | "done" | "error">("idle");
  const updateFile = useUpdateFile();
  const createFile = useCreateFile();
  const queryClient = useQueryClient();

  const handleCopy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopyDone(true);
      setTimeout(() => setCopyDone(false), 2000);
    });
  };

  const handleApply = async () => {
    if (!filename) return;
    setApplyStatus("applying");
    try {
      const normPath = filename.startsWith("/") ? filename : `/${filename}`;
      const existing = files?.find(
        (f) => f.path === normPath || f.name === filename || f.path === filename
      );
      if (existing) {
        await updateFile.mutateAsync({
          projectId,
          fileId: existing.id,
          body: { content: code },
        });
      } else {
        const name = filename.split("/").pop() || filename;
        await createFile.mutateAsync({
          projectId,
          body: { name, path: normPath, content: code },
        });
      }
      queryClient.invalidateQueries({ queryKey: getListFilesQueryKey(projectId) });
      setApplyStatus("done");
      onApplied?.();
      setTimeout(() => setApplyStatus("idle"), 3000);
    } catch {
      setApplyStatus("error");
      setTimeout(() => setApplyStatus("idle"), 3000);
    }
  };

  return (
    <div className="rounded-lg overflow-hidden border border-border/50 my-2 text-xs">
      {/* toolbar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-muted/40 border-b border-border/40">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider shrink-0">
            {lang || "code"}
          </span>
          {filename && (
            <span className="font-mono text-[11px] text-primary truncate">{filename}</span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0 ml-2">
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
          >
            {copyDone ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            {copyDone ? "Copied" : "Copy"}
          </button>
          {filename && (
            <button
              onClick={handleApply}
              disabled={applyStatus === "applying"}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition-colors",
                applyStatus === "done"
                  ? "text-primary bg-primary/10"
                  : applyStatus === "error"
                  ? "text-destructive bg-destructive/10"
                  : "text-primary bg-primary/10 hover:bg-primary/20"
              )}
            >
              {applyStatus === "applying" ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : applyStatus === "done" ? (
                <Check className="w-3 h-3" />
              ) : (
                <Upload className="w-3 h-3" />
              )}
              {applyStatus === "applying"
                ? "Applying…"
                : applyStatus === "done"
                ? "Applied!"
                : applyStatus === "error"
                ? "Error"
                : "Apply"}
            </button>
          )}
        </div>
      </div>
      {/* code body */}
      <pre className="p-3 overflow-x-auto bg-black/40 leading-relaxed font-mono text-[11.5px] text-foreground/90">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInline(text: string): React.ReactNode {
  // Handle **bold** and `inline code`
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**"))
      return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith("`") && p.endsWith("`"))
      return (
        <code key={i} className="bg-muted/60 rounded px-1 py-0.5 text-[11px] font-mono text-primary">
          {p.slice(1, -1)}
        </code>
      );
    return p;
  });
}

const MarkdownRenderer = memo(function MarkdownRenderer({
  text,
  projectId,
  files,
  onApplied,
}: {
  text: string;
  projectId: number;
  files: Array<{ id: number; name: string; path: string }>;
  onApplied?: () => void;
}) {
  // Split into code-block segments and prose segments — memoized so re-renders skip re-parsing
  const segments = useMemo(() => text.split(/(```[\s\S]*?```)/g), [text]);

  return (
    <div className="space-y-1">
      {segments.map((seg, i) => {
        if (seg.startsWith("```")) {
          // Strip surrounding fences
          const inner = seg.slice(3, seg.endsWith("```") ? -3 : seg.length).trimStart();
          const firstNewline = inner.indexOf("\n");
          const possibleLang = firstNewline > 0 ? inner.slice(0, firstNewline).trim() : "";
          const lang = /^[a-zA-Z0-9+#-]{1,12}$/.test(possibleLang) ? possibleLang : "";
          const afterLang = lang ? inner.slice(lang.length + 1) : inner;

          // Detect filename comment on first code line: // file.ext  or  # file.ext
          const codeLines = afterLang.split("\n");
          const filenameMatch = codeLines[0]?.match(/^(?:\/\/|#|<!--)\s*(\S+\.\w[\w.]*)/);
          const filename = filenameMatch ? filenameMatch[1] : null;
          const code = (filename ? codeLines.slice(1) : codeLines).join("\n").trim();

          return (
            <CodeBlock
              key={i}
              lang={lang}
              filename={filename}
              code={code}
              projectId={projectId}
              files={files}
              onApplied={onApplied}
            />
          );
        }

        if (!seg.trim()) return null;

        return (
          <div key={i} className="leading-relaxed text-sm">
            {seg.split("\n").map((line, j) => {
              if (!line) return <div key={j} className="h-1.5" />;
              return (
                <p key={j} className="whitespace-pre-wrap break-words">
                  {renderInline(line)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
});

interface Attachment {
  type: "image" | "video";
  url: string; // base64 data URL
  name: string;
}

interface MessageContent {
  text: string;
  images?: string[];
  videos?: string[];
}

function parseContent(raw: string): MessageContent {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.text === "string") return parsed as MessageContent;
  } catch {}
  return { text: raw };
}

interface StreamingMessage {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

function MediaMessage({
  content,
  role,
  projectId,
  files,
  onApplied,
}: {
  content: string;
  role: string;
  projectId: number;
  files: Array<{ id: number; name: string; path: string }>;
  onApplied?: () => void;
}) {
  const parsed = parseContent(content);
  return (
    <div className="space-y-2">
      {/* Images */}
      {parsed.images && parsed.images.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {parsed.images.map((src, i) => (
            <img
              key={i}
              src={src}
              alt={`attachment-${i}`}
              className="max-h-48 max-w-full rounded-md object-cover border border-border/50 cursor-pointer"
              onClick={() => window.open(src, "_blank")}
            />
          ))}
        </div>
      )}
      {/* Videos */}
      {parsed.videos && parsed.videos.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {parsed.videos.map((src, i) => (
            <video
              key={i}
              src={src}
              controls
              className="max-h-48 max-w-full rounded-md border border-border/50"
              style={{ background: "#000" }}
            />
          ))}
        </div>
      )}
      {/* Text — use markdown renderer for assistant, plain for user */}
      {parsed.text && (
        role === "assistant" ? (
          <MarkdownRenderer
            text={parsed.text}
            projectId={projectId}
            files={files}
            onApplied={onApplied}
          />
        ) : (
          <p className="whitespace-pre-wrap font-sans leading-relaxed break-words text-sm">{parsed.text}</p>
        )
      )}
    </div>
  );
}

interface StreamingMessage { role: "user" | "assistant"; content: string; streaming?: boolean; }

// Memoized to prevent re-rendering unrelated messages when a new one arrives
const MessageRow = memo(function MessageRow({
  msg,
  projectId,
  fileList,
  onApplyFile,
}: {
  msg: { role: "user" | "assistant"; content: string; streaming?: boolean };
  projectId: number;
  fileList: Array<{ id: number; name: string; path: string }>;
  onApplyFile: () => void;
}) {
  return (
    <div className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
      <div
        className={`w-7 h-7 rounded flex items-center justify-center shrink-0 ${
          msg.role === "user"
            ? "bg-secondary text-secondary-foreground"
            : "bg-primary/20 text-primary border border-primary/30"
        }`}
      >
        {msg.role === "user" ? <UserIcon className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
      </div>
      <div
        className={`px-3 py-2 rounded-lg max-w-[85%] text-sm shadow-sm ${
          msg.role === "user"
            ? "bg-secondary text-secondary-foreground"
            : "bg-card border border-border"
        }`}
      >
        <MediaMessage
          content={msg.content}
          role={msg.role}
          projectId={projectId}
          files={fileList}
          onApplied={onApplyFile}
        />
        {msg.streaming && !msg.content && (
          <span className="inline-block w-2 h-4 bg-primary animate-pulse rounded-sm" />
        )}
        {msg.streaming && msg.content && (
          <span className="inline-block w-1.5 h-3.5 bg-primary animate-pulse rounded-sm ml-0.5 align-middle" />
        )}
      </div>
    </div>
  );
});

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function AiChat({ projectId, onGoToAccount }: AiChatProps) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [streaming, setStreaming] = useState<StreamingMessage[]>([]);
  const [isPending, setIsPending] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [liteMode, setLiteMode] = useState(() => {
    try { return localStorage.getItem("orahai-lite-mode") === "true"; } catch { return false; }
  });
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const { data: messages, isLoading } = useListMessages(projectId, {
    query: { enabled: !!projectId, queryKey: getListMessagesQueryKey(projectId) }
  });

  const { data: projectFiles } = useListFiles(projectId, {
    query: { enabled: !!projectId, queryKey: getListFilesQueryKey(projectId) }
  });
  const fileList = (projectFiles ?? []).map(f => ({ id: f.id, name: f.name, path: f.path }));

  const toggleLiteMode = () => {
    const next = !liteMode;
    setLiteMode(next);
    try { localStorage.setItem("orahai-lite-mode", String(next)); } catch {}
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const handleAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setAttachError(null);
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;

    const newAttachments: Attachment[] = [];
    for (const file of files) {
      const isVideo = file.type.startsWith("video/");
      const isImage = file.type.startsWith("image/");
      const maxMB = isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB;
      if (file.size > maxMB * 1024 * 1024) {
        setAttachError(`${file.name} is too large (max ${maxMB}MB)`);
        continue;
      }
      if (!isImage && !isVideo) {
        setAttachError("Only images and videos are supported");
        continue;
      }
      try {
        const url = await fileToDataUrl(file);
        newAttachments.push({ type: isVideo ? "video" : "image", url, name: file.name });
      } catch {
        setAttachError(`Failed to read ${file.name}`);
      }
    }
    setAttachments(prev => [...prev, ...newAttachments]);
    // Reset so same file can be re-selected
    e.target.value = "";
  };

  const removeAttachment = (idx: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSend = async () => {
    const hasText = input.trim().length > 0;
    const hasMedia = attachments.length > 0;
    if ((!hasText && !hasMedia) || isPending) return;

    const text = input.trim();
    const imgs = attachments.filter(a => a.type === "image").map(a => a.url);
    const vids = attachments.filter(a => a.type === "video").map(a => a.url);
    const userContent = JSON.stringify({ text, images: imgs.length ? imgs : undefined, videos: vids.length ? vids : undefined });

    setInput("");
    setAttachments([]);
    setAttachError(null);
    setIsPending(true);
    setStreaming([
      { role: "user", content: userContent },
      { role: "assistant", content: "", streaming: true },
    ]);

    abortRef.current = new AbortController();

    // Determine AI routing: Core → server (OpenAI), Free+Ollama → client-side (browser → Ollama directly)
    let useOllamaClientSide = false;
    let ollamaCfg = { url: "", model: "llama3" };
    try {
      const plan = localStorage.getItem("orahai-user-plan") ?? "free";
      if (plan !== "core") {
        const cfg = JSON.parse(localStorage.getItem("orahai-ai-config") ?? "{}");
        if (cfg.mode === "ollama" && cfg.ollamaUrl) {
          useOllamaClientSide = true;
          ollamaCfg = { url: cfg.ollamaUrl.replace(/\/+$/, ""), model: cfg.ollamaModel || "llama3" };
        }
      }
    } catch { /* ignore */ }

    const showError = (msg: string) => {
      setStreaming([
        { role: "user", content: userContent },
        { role: "assistant", content: msg, streaming: false },
      ]);
      setTimeout(() => {
        setStreaming([]);
        queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(projectId) });
      }, 4000);
    };

    try {
      if (useOllamaClientSide) {
        // ── Client-side Ollama streaming (browser → user's Ollama directly) ──
        // Save user message to DB first
        await fetch(`${BASE}/api/projects/${projectId}/chat/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ role: "user", content: text || "(media attached)" }),
        });

        const ollamaRes = await fetch(`${ollamaCfg.url}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: abortRef.current.signal,
          body: JSON.stringify({
            model: ollamaCfg.model,
            stream: true,
            messages: [
              { role: "system", content: "You are OrahAI, a coding assistant. Be brief and direct. Use markdown code blocks." },
              { role: "user", content: text || "(media attached)" },
            ],
          }),
        });

        if (!ollamaRes.ok || !ollamaRes.body) {
          const errText = await ollamaRes.text().catch(() => "");
          throw new Error(`Ollama returned ${ollamaRes.status}: ${errText.slice(0, 120)}`);
        }

        const reader = ollamaRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let aiContent = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (raw === "[DONE]") continue;
            try {
              const payload = JSON.parse(raw);
              const delta = payload.choices?.[0]?.delta?.content;
              if (delta) {
                aiContent += delta;
                setStreaming([
                  { role: "user", content: userContent },
                  { role: "assistant", content: aiContent, streaming: true },
                ]);
              }
            } catch { /* ignore */ }
          }
        }

        // Save assistant reply to DB
        await fetch(`${BASE}/api/projects/${projectId}/chat/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ role: "assistant", content: aiContent || "No response." }),
        });
        setStreaming([]);
        queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(projectId) });

      } else {
        // ── Server-side streaming (OpenAI cloud via OrahAI proxy) ──
        const res = await fetch(`${BASE}/api/projects/${projectId}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            content: text || "(media attached)",
            images: imgs,
            videos: vids,
            liteMode,
          }),
          signal: abortRef.current.signal,
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          throw new Error(`Server error ${res.status}: ${errText.slice(0, 120)}`);
        }
        if (!res.body) throw new Error("Streaming not supported by this browser — please update");

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let aiContent = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            try {
              const payload = JSON.parse(line.slice(6));
              if (payload.content) {
                aiContent += payload.content;
                setStreaming([
                  { role: "user", content: userContent },
                  { role: "assistant", content: aiContent, streaming: true },
                ]);
              }
              if (payload.done) {
                setStreaming([]);
                queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(projectId) });
              }
            } catch { /* ignore malformed lines */ }
          }
        }
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        const msg = err?.message?.includes("fetch") || err?.message?.includes("Failed")
          ? "Could not connect. Check your internet or AI settings."
          : (err?.message ?? "Something went wrong — please try again.");
        showError(msg);
      }
    } finally {
      setIsPending(false);
    }
  };

  const handleClear = async () => {
    await fetch(`${BASE}/api/projects/${projectId}/chat/clear`, { method: "DELETE" });
    queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(projectId) });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const displayMessages: StreamingMessage[] = [
    ...(messages ?? []).map(m => ({ role: m.role as "user" | "assistant", content: m.content })),
    ...streaming,
  ];

  const canSend = (input.trim().length > 0 || attachments.length > 0) && !isPending;

  return (
    <div className="flex flex-col h-full bg-card/50">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border bg-card/80 backdrop-blur flex justify-between items-center z-10 shrink-0">
        <div className="flex items-center gap-2">
          <h3 className="font-mono text-sm font-semibold tracking-wide text-primary">AGENT_COMMS</h3>
          {isPending && <Loader2 className="w-3 h-3 text-primary animate-spin" />}
        </div>
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
          {/* Plan badge */}
          {(() => {
            const plan = localStorage.getItem("orahai-user-plan") ?? "free";
            const isCore = plan === "core";
            return (
              <button
                onClick={onGoToAccount}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold transition-opacity active:opacity-70"
                style={{
                  background: isCore ? "rgba(220,38,38,0.15)" : "rgba(34,197,94,0.1)",
                  border: `1px solid ${isCore ? "rgba(220,38,38,0.4)" : "rgba(34,197,94,0.3)"}`,
                  color: isCore ? "#ef4444" : "#22c55e",
                }}
                title={isCore ? "Core plan active" : "Free plan — tap to upgrade"}
              >
                {isCore && <Zap className="w-2.5 h-2.5 shrink-0" />}
                {isCore ? "CORE" : "FREE"}
              </button>
            );
          })()}
          {/* Economy / Lite mode toggle */}
          <button
            onClick={toggleLiteMode}
            title={liteMode ? "Economy mode ON — fast short replies. Tap for full mode." : "Full mode — tap for faster Economy mode"}
            className={cn(
              "flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold transition-all",
              liteMode
                ? "bg-amber-500/15 border border-amber-500/40 text-amber-400"
                : "bg-muted/50 border border-border text-muted-foreground hover:text-foreground"
            )}
          >
            <Zap className="w-2.5 h-2.5 shrink-0" />
            {liteMode ? "ECO" : "FULL"}
          </button>
          {(messages?.length ?? 0) > 0 && (
            <button
              onClick={handleClear}
              className="p-1 text-muted-foreground hover:text-destructive transition-colors"
              title="Clear chat"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-20 w-3/4 bg-secondary" />
            <Skeleton className="h-16 w-1/2 bg-secondary ml-auto" />
          </div>
        ) : displayMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center px-4">
            <div className="space-y-3">
              <Bot className="w-12 h-12 text-muted-foreground/50 mx-auto" />
              <p className="text-muted-foreground text-sm font-mono">System initialized. Awaiting commands.</p>
              <p className="text-muted-foreground/50 text-xs font-mono">Attach images or videos with the 📎 button</p>
            </div>
          </div>
        ) : (
          displayMessages.map((msg, i) => (
            <MessageRow
              key={(msg as any).id ?? i}
              msg={msg}
              projectId={projectId}
              fileList={fileList}
              onApplyFile={() => queryClient.invalidateQueries({ queryKey: getListFilesQueryKey(projectId) })}
            />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="p-3 bg-card/80 backdrop-blur border-t border-border shrink-0">

        {/* Attachment previews */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {attachments.map((att, i) => (
              <div key={i} className="relative group">
                {att.type === "image" ? (
                  <img
                    src={att.url}
                    alt={att.name}
                    className="h-16 w-16 rounded-md object-cover border border-border/60"
                  />
                ) : (
                  <div className="h-16 w-24 rounded-md border border-border/60 bg-black flex flex-col items-center justify-center gap-1 overflow-hidden relative">
                    <video src={att.url} className="absolute inset-0 w-full h-full object-cover opacity-50" />
                    <Play className="w-5 h-5 text-white relative z-10" />
                    <span className="text-[9px] text-white/70 font-mono relative z-10 truncate max-w-[80px] px-1">{att.name}</span>
                  </div>
                )}
                <button
                  onClick={() => removeAttachment(i)}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Error */}
        {attachError && (
          <p className="text-[10px] text-red-400 font-mono mb-1.5">{attachError}</p>
        )}

        <div className="relative">
          {/* iOS Safari requires the file input to physically cover the tap area.
              Using sr-only (clip) breaks it — instead overlay the input over
              the full label so the native file picker fires on direct tap. */}
          <label
            className={`absolute bottom-2.5 left-2.5 z-10 h-7 w-7 rounded flex items-center justify-center transition-colors cursor-pointer overflow-hidden ${
              isPending
                ? "opacity-40 pointer-events-none"
                : "text-muted-foreground hover:text-primary hover:bg-primary/10"
            }`}
            title="Attach image or video"
          >
            <Paperclip className="w-3.5 h-3.5 relative z-10 pointer-events-none" />
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleAttach}
              disabled={isPending}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                opacity: 0,
                cursor: "pointer",
                fontSize: 0,
              }}
            />
          </label>

          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Instruct the agent…"
            className="min-h-[72px] w-full resize-none bg-secondary/50 border-secondary pl-10 pr-11 font-mono text-sm focus-visible:ring-primary placeholder:text-muted-foreground/70"
            data-testid="input-chat"
            disabled={isPending}
          />
          <Button
            size="icon"
            className="absolute bottom-2.5 right-2.5 h-7 w-7 rounded bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={handleSend}
            disabled={!canSend}
            data-testid="button-send-message"
          >
            {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground/50 mt-1.5 font-mono text-center">
          Enter to send · Shift+Enter for new line · 📎 to attach media
        </p>
      </div>
    </div>
  );
}
