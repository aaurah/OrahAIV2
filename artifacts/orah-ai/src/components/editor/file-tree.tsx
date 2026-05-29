import { useState, useRef, useEffect } from "react";
import { File as FileIcon, FileText, Code2, Terminal, Loader2, Trash2, Pencil } from "lucide-react";
import { useListFiles, getListFilesQueryKey, useCreateFile, useDeleteFile, useUpdateFile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { File } from "@workspace/api-client-react/src/generated/api.schemas";

interface FileTreeProps {
  projectId: number;
  activeFileId: number | null;
  onSelectFile: (fileId: number) => void;
  generating?: boolean;
}

function defaultContent(name: string): string {
  if (name.endsWith(".html")) return "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"UTF-8\" />\n  <title>Document</title>\n</head>\n<body>\n\n</body>\n</html>\n";
  if (name.endsWith(".css")) return "/* styles */\n";
  if (name.endsWith(".ts") || name.endsWith(".tsx")) return "";
  if (name.endsWith(".js") || name.endsWith(".jsx")) return "";
  if (name.endsWith(".json")) return "{\n}\n";
  if (name.endsWith(".md")) return "# Title\n";
  return "";
}

export function FileTree({ projectId, activeFileId, onSelectFile, generating }: FileTreeProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const renameRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const { data: files, isLoading } = useListFiles(projectId, {
    query: {
      enabled: !!projectId,
      queryKey: getListFilesQueryKey(projectId),
      refetchInterval: (query) => {
        const data = query.state.data as any[] | undefined;
        return (!data || data.length === 0) ? 3000 : false;
      },
    }
  });

  const createFile = useCreateFile();
  const deleteFile = useDeleteFile();
  const updateFile = useUpdateFile();

  useEffect(() => {
    if (isCreating) inputRef.current?.focus();
  }, [isCreating]);

  useEffect(() => {
    if (renamingId !== null) renameRef.current?.focus();
  }, [renamingId]);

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
          content: defaultContent(newFileName),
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

  const handleDelete = (file: File) => {
    if (confirmDeleteId === file.id) {
      deleteFile.mutate(
        { id: projectId, fileId: file.id },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListFilesQueryKey(projectId) });
            setConfirmDeleteId(null);
            if (activeFileId === file.id) onSelectFile(-1);
          },
          onError: () => setConfirmDeleteId(null),
        }
      );
    } else {
      setConfirmDeleteId(file.id);
      // Auto-cancel confirm after 3s
      setTimeout(() => setConfirmDeleteId(c => c === file.id ? null : c), 3000);
    }
  };

  const startRename = (file: File) => {
    setRenamingId(file.id);
    setRenameValue(file.name);
  };

  const commitRename = (file: File) => {
    const name = renameValue.trim();
    if (!name || name === file.name) {
      setRenamingId(null);
      return;
    }
    updateFile.mutate(
      { id: projectId, fileId: file.id, data: { name, path: `/${name}` } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListFilesQueryKey(projectId) });
          setRenamingId(null);
        },
        onError: () => setRenamingId(null),
      }
    );
  };

  const getFileIcon = (name: string) => {
    if (name.endsWith(".ts") || name.endsWith(".tsx") || name.endsWith(".js") || name.endsWith(".jsx")) {
      return <Code2 className="w-4 h-4 text-primary shrink-0" />;
    }
    if (name.endsWith(".json") || name.endsWith(".md") || name.endsWith(".txt")) {
      return <FileText className="w-4 h-4 text-muted-foreground shrink-0" />;
    }
    if (name.endsWith(".css") || name.endsWith(".scss")) {
      return <Terminal className="w-4 h-4 text-chart-2 shrink-0" />;
    }
    return <FileIcon className="w-4 h-4 text-muted-foreground shrink-0" />;
  };

  return (
    <div className="flex flex-col h-full bg-card/30">
      <div className="px-4 py-3 border-b border-border bg-card/80 backdrop-blur flex justify-between items-center shrink-0">
        <h3 className="font-mono text-xs font-semibold tracking-wider text-muted-foreground uppercase">WORKSPACE</h3>
        <Button
          variant="ghost"
          size="icon"
          className="w-6 h-6 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
          onClick={() => { setIsCreating(true); setConfirmDeleteId(null); }}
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
              <div
                key={file.id}
                className={`group flex items-center gap-0 text-sm font-mono transition-colors border-r-2 ${
                  activeFileId === file.id
                    ? "bg-primary/10 border-primary"
                    : "border-transparent hover:bg-secondary/50"
                }`}
              >
                {renamingId === file.id ? (
                  /* Inline rename input */
                  <div className="flex items-center gap-2 px-4 py-1.5 w-full">
                    {getFileIcon(file.name)}
                    <input
                      ref={renameRef}
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={() => commitRename(file)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename(file);
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                      className="bg-background border border-primary rounded px-1.5 py-0.5 text-sm font-mono w-full focus:outline-none text-foreground"
                    />
                  </div>
                ) : (
                  <>
                    {/* File name button */}
                    <button
                      data-testid={`file-item-${file.id}`}
                      className={`flex items-center gap-2 px-4 py-1.5 flex-1 min-w-0 text-left ${
                        activeFileId === file.id ? "text-primary" : "text-muted-foreground hover:text-foreground"
                      }`}
                      onClick={() => onSelectFile(file.id)}
                      onDoubleClick={() => startRename(file)}
                    >
                      {getFileIcon(file.name)}
                      <span className="truncate">{file.name}</span>
                    </button>

                    {/* Action buttons — visible on hover */}
                    <div className="flex items-center gap-0.5 pr-1.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        onClick={() => startRename(file)}
                        className="w-5 h-5 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                        title="Rename"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => handleDelete(file)}
                        className={`w-5 h-5 flex items-center justify-center rounded transition-colors ${
                          confirmDeleteId === file.id
                            ? "text-red-400 bg-red-500/20"
                            : "text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                        }`}
                        title={confirmDeleteId === file.id ? "Tap again to confirm delete" : "Delete file"}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}

            {isCreating && (
              <div className="px-4 py-1.5 flex items-center gap-2">
                <FileIcon className="w-4 h-4 text-muted-foreground shrink-0" />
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
