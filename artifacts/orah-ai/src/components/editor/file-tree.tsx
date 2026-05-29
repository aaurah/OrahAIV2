import { useState, useRef, useEffect } from "react";
import { File as FileIcon, FileText, Code2, Terminal, Loader2 } from "lucide-react";
import { useListFiles, getListFilesQueryKey, useCreateFile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { File } from "@workspace/api-client-react/src/generated/api.schemas";

interface FileTreeProps {
  projectId: number;
  activeFileId: number | null;
  onSelectFile: (fileId: number) => void;
  generating?: boolean;
}

export function FileTree({ projectId, activeFileId, onSelectFile, generating }: FileTreeProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const { data: files, isLoading } = useListFiles(projectId, {
    query: {
      enabled: !!projectId,
      queryKey: getListFilesQueryKey(projectId),
      // Poll every 3s while no files yet (extraction in progress)
      refetchInterval: (query) => {
        const data = query.state.data as any[] | undefined;
        return (!data || data.length === 0) ? 3000 : false;
      },
    }
  });

  const createFile = useCreateFile();

  useEffect(() => {
    if (isCreating) {
      inputRef.current?.focus();
    }
  }, [isCreating]);

  const handleCreateFile = () => {
    if (!newFileName.trim() || createFile.isPending) {
      setIsCreating(false);
      setNewFileName("");
      return;
    }

    createFile.mutate(
      {
        id: projectId,
        data: {
          name: newFileName,
          path: `/${newFileName}`,
          content: "// New file\n"
        }
      },
      {
        onSuccess: (newFile) => {
          queryClient.invalidateQueries({ queryKey: getListFilesQueryKey(projectId) });
          setIsCreating(false);
          setNewFileName("");
          onSelectFile(newFile.id);
        },
        onError: () => {
          setIsCreating(false);
          setNewFileName("");
        }
      }
    );
  };

  const getFileIcon = (name: string) => {
    if (name.endsWith(".ts") || name.endsWith(".tsx") || name.endsWith(".js") || name.endsWith(".jsx")) {
      return <Code2 className="w-4 h-4 text-primary" />;
    }
    if (name.endsWith(".json") || name.endsWith(".md") || name.endsWith(".txt")) {
      return <FileText className="w-4 h-4 text-muted-foreground" />;
    }
    if (name.endsWith(".css") || name.endsWith(".scss")) {
      return <Terminal className="w-4 h-4 text-chart-2" />;
    }
    return <FileIcon className="w-4 h-4 text-muted-foreground" />;
  };

  return (
    <div className="flex flex-col h-full bg-card/30">
      <div className="px-4 py-3 border-b border-border bg-card/80 backdrop-blur flex justify-between items-center shrink-0">
        <h3 className="font-mono text-xs font-semibold tracking-wider text-muted-foreground uppercase">WORKSPACE</h3>
        <Button
          variant="ghost"
          size="icon"
          className="w-6 h-6 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
          onClick={() => setIsCreating(true)}
          title="New File"
          data-testid="btn-new-file"
        >
          <span className="text-lg leading-none">+</span>
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto py-2">
        {isLoading ? (
          <div className="px-4 py-2 space-y-2">
            <div className="h-6 bg-secondary/50 rounded animate-pulse" />
            <div className="h-6 bg-secondary/50 rounded animate-pulse w-3/4" />
          </div>
        ) : files && files.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
            <Loader2 className="w-5 h-5 text-primary animate-spin" />
            {generating ? (
              <>
                <p className="text-xs text-muted-foreground font-mono">Generating files…</p>
                <p className="text-[10px] text-muted-foreground/50">AI is writing your app</p>
              </>
            ) : (
              <>
                <p className="text-xs text-muted-foreground font-mono">Extracting files…</p>
                <p className="text-[10px] text-muted-foreground/50">This may take a moment for large archives</p>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-[1px]">
            {files?.map((file) => (
              <button
                key={file.id}
                data-testid={`file-item-${file.id}`}
                className={`w-full flex items-center gap-2 px-4 py-1.5 text-sm font-mono transition-colors text-left ${
                  activeFileId === file.id
                    ? "bg-primary/10 text-primary border-r-2 border-primary"
                    : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground border-r-2 border-transparent"
                }`}
                onClick={() => onSelectFile(file.id)}
              >
                {getFileIcon(file.name)}
                <span className="truncate">{file.name}</span>
              </button>
            ))}

            {isCreating && (
              <div className="px-4 py-1.5 flex items-center gap-2">
                <FileIcon className="w-4 h-4 text-muted-foreground" />
                <input
                  ref={inputRef}
                  type="text"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  onBlur={handleCreateFile}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateFile();
                    if (e.key === "Escape") {
                      setIsCreating(false);
                      setNewFileName("");
                    }
                  }}
                  className="bg-background border border-border rounded px-1.5 py-0.5 text-sm font-mono w-full focus:outline-none focus:border-primary text-foreground"
                  placeholder="filename.ext"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}