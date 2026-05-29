import { useState, useRef, useEffect, KeyboardEvent } from "react";
import { Send, Bot, User as UserIcon, Trash2, Loader2 } from "lucide-react";
import { useListMessages, getListMessagesQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

interface AiChatProps {
  projectId: number;
}

interface StreamingMessage {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

export function AiChat({ projectId }: AiChatProps) {
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState<StreamingMessage[]>([]);
  const [isPending, setIsPending] = useState(false);
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const { data: messages, isLoading } = useListMessages(projectId, {
    query: { enabled: !!projectId, queryKey: getListMessagesQueryKey(projectId) }
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const handleSend = async () => {
    if (!input.trim() || isPending) return;

    const content = input.trim();
    setInput("");
    setIsPending(true);

    // Optimistically add user + empty assistant bubble
    setStreaming([
      { role: "user", content },
      { role: "assistant", content: "", streaming: true },
    ]);

    abortRef.current = new AbortController();

    try {
      const res = await fetch(`${BASE}/api/projects/${projectId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
        signal: abortRef.current.signal,
      });

      if (!res.ok || !res.body) throw new Error("Request failed");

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
                { role: "user", content },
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
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        setStreaming([
          { role: "user", content },
          { role: "assistant", content: "Connection error — please try again.", streaming: false },
        ]);
        setTimeout(() => {
          setStreaming([]);
          queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(projectId) });
        }, 3000);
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

  // Combine persisted + streaming messages
  const displayMessages: StreamingMessage[] = [
    ...(messages ?? []).map(m => ({ role: m.role as "user" | "assistant", content: m.content })),
    ...streaming,
  ];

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
            </div>
          </div>
        ) : (
          displayMessages.map((msg, i) => (
            <div key={i} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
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
                <p className="whitespace-pre-wrap font-sans leading-relaxed break-words">{msg.content}</p>
                {msg.streaming && !msg.content && (
                  <span className="inline-block w-2 h-4 bg-primary animate-pulse rounded-sm" />
                )}
                {msg.streaming && msg.content && (
                  <span className="inline-block w-1.5 h-3.5 bg-primary animate-pulse rounded-sm ml-0.5 align-middle" />
                )}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="p-3 bg-card/80 backdrop-blur border-t border-border shrink-0">
        <div className="relative">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Instruct the agent..."
            className="min-h-[72px] w-full resize-none bg-secondary/50 border-secondary pr-11 font-mono text-sm focus-visible:ring-primary placeholder:text-muted-foreground/70"
            data-testid="input-chat"
            disabled={isPending}
          />
          <Button
            size="icon"
            className="absolute bottom-2.5 right-2.5 h-7 w-7 rounded bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={handleSend}
            disabled={!input.trim() || isPending}
            data-testid="button-send-message"
          >
            {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground/50 mt-1.5 font-mono text-center">
          Press Enter to send, Shift+Enter for new line
        </p>
      </div>
    </div>
  );
}
