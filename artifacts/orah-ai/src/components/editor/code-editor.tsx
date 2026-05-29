import { useState, useEffect, useRef, useCallback } from "react";
import { File } from "@workspace/api-client-react/src/generated/api.schemas";
import { useUpdateFile } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetFileQueryKey } from "@workspace/api-client-react";
import { Save } from "lucide-react";

interface CodeEditorProps {
  file: File;
  projectId: number;
}

export function CodeEditor({ file, projectId }: CodeEditorProps) {
  const [content, setContent] = useState(file.content);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const updateFile = useUpdateFile();
  const queryClient = useQueryClient();

  useEffect(() => {
    setContent(file.content);
    setIsDirty(false);
  }, [file.id, file.content]);

  const handleScroll = () => {
    if (lineNumbersRef.current && textareaRef.current) {
      lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleSave = useCallback(() => {
    if (!isDirty || isSaving) return;
    
    setIsSaving(true);
    updateFile.mutate(
      {
        id: projectId,
        fileId: file.id,
        data: { content }
      },
      {
        onSuccess: (updatedFile) => {
          setIsSaving(false);
          setIsDirty(false);
          queryClient.setQueryData(getGetFileQueryKey(projectId, file.id), updatedFile);
        },
        onError: () => {
          setIsSaving(false);
        }
      }
    );
  }, [content, file.id, projectId, isDirty, isSaving, updateFile, queryClient]);

  // Handle Cmd+S
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleSave]);

  const lineCount = content.split('\n').length;
  const lines = Array.from({ length: Math.max(1, lineCount) }, (_, i) => i + 1);

  return (
    <div className="flex flex-col h-full bg-background border-x border-border">
      <div className="px-4 py-2 border-b border-border bg-card/80 backdrop-blur flex justify-between items-center shrink-0">
        <div className="flex items-center gap-2 font-mono text-sm">
          <span className="text-muted-foreground">{file.path}</span>
          {isDirty && <span className="w-2 h-2 rounded-full bg-chart-4" title="Unsaved changes" />}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-muted-foreground">
            {isSaving ? "Saving..." : isDirty ? "Unsaved" : "Saved"}
          </span>
          <button
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className={`p-1.5 rounded transition-colors ${
              isDirty 
                ? "text-primary hover:bg-primary/20" 
                : "text-muted-foreground cursor-not-allowed"
            }`}
            title="Save (Cmd+S)"
          >
            <Save className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden relative">
        <div 
          ref={lineNumbersRef}
          className="w-12 shrink-0 bg-card/30 border-r border-border/50 text-right pr-3 py-4 text-xs font-mono text-muted-foreground/50 select-none overflow-hidden"
        >
          {lines.map(line => (
            <div key={line} className="leading-6">{line}</div>
          ))}
        </div>
        
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            setIsDirty(true);
          }}
          onScroll={handleScroll}
          className="flex-1 w-full bg-transparent resize-none p-4 text-sm font-mono text-foreground leading-6 focus:outline-none whitespace-pre selection:bg-primary/30"
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
        />
      </div>
    </div>
  );
}