import { useState, useRef, useEffect, KeyboardEvent } from "react";
import { Send, Bot, User as UserIcon } from "lucide-react";
import { useSendMessage, useListMessages, getListMessagesQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";

interface AiChatProps {
  projectId: number;
}

export function AiChat({ projectId }: AiChatProps) {
  const [input, setInput] = useState("");
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: messages, isLoading } = useListMessages(projectId, {
    query: {
      enabled: !!projectId,
      queryKey: getListMessagesQueryKey(projectId)
    }
  });

  const sendMessage = useSendMessage();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    if (!input.trim() || sendMessage.isPending) return;

    const currentInput = input.trim();
    setInput("");
    
    // Optimistic update could go here
    sendMessage.mutate(
      { id: projectId, data: { content: currentInput } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(projectId) });
        },
        onError: () => {
          setInput(currentInput);
        }
      }
    );
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full bg-card/50">
      <div className="px-4 py-3 border-b border-border bg-card/80 backdrop-blur flex justify-between items-center z-10 shrink-0">
        <h3 className="font-mono text-sm font-semibold tracking-wide text-primary">AGENT_COMMS</h3>
        <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-20 w-3/4 bg-secondary" />
            <Skeleton className="h-16 w-1/2 bg-secondary ml-auto" />
            <Skeleton className="h-24 w-2/3 bg-secondary" />
          </div>
        ) : !messages || messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center px-4">
            <div className="space-y-3">
              <Bot className="w-12 h-12 text-muted-foreground/50 mx-auto" />
              <p className="text-muted-foreground text-sm font-mono">System initialized. Awaiting commands.</p>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}
            >
              <div
                className={`w-8 h-8 rounded flex items-center justify-center shrink-0 ${
                  msg.role === "user"
                    ? "bg-secondary text-secondary-foreground"
                    : "bg-primary/20 text-primary border border-primary/30"
                }`}
              >
                {msg.role === "user" ? <UserIcon className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>
              <div
                className={`px-4 py-2.5 rounded-lg max-w-[85%] text-sm shadow-sm ${
                  msg.role === "user"
                    ? "bg-secondary text-secondary-foreground"
                    : "bg-card border border-border"
                }`}
              >
                <p className="whitespace-pre-wrap font-sans leading-relaxed">{msg.content}</p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="p-4 bg-card/80 backdrop-blur border-t border-border shrink-0">
        <div className="relative">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Instruct the agent..."
            className="min-h-[80px] w-full resize-none bg-secondary/50 border-secondary pr-12 font-mono text-sm focus-visible:ring-primary placeholder:text-muted-foreground/70"
            data-testid="input-chat"
          />
          <Button
            size="icon"
            className="absolute bottom-3 right-3 h-8 w-8 rounded bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={handleSend}
            disabled={!input.trim() || sendMessage.isPending}
            data-testid="button-send-message"
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground/60 mt-2 font-mono text-center">
          Press Enter to send, Shift+Enter for new line
        </p>
      </div>
    </div>
  );
}
