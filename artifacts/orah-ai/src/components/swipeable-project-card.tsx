import { useRef, useState } from "react";
import { useLocation } from "wouter";
import { FolderCode, Trash2, ArrowRight } from "lucide-react";

const LANG_COLORS: Record<string, string> = {
  typescript: "bg-blue-500/15 text-blue-400",
  javascript: "bg-yellow-500/15 text-yellow-400",
  python: "bg-green-500/15 text-green-400",
  rust: "bg-orange-500/15 text-orange-400",
  go: "bg-cyan-500/15 text-cyan-400",
};

const OPEN_THRESHOLD = 72;   // swipe right → open
const DELETE_THRESHOLD = 72; // swipe left  → delete

interface Props {
  project: {
    id: number;
    name: string;
    description?: string | null;
    language: string;
    updatedAt: string;
  };
  onDelete: (id: number) => void;
}

export function SwipeableProjectCard({ project, onDelete }: Props) {
  const [offset, setOffset] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const [deleteRevealed, setDeleteRevealed] = useState(false);
  const startX = useRef(0);
  const startOffset = useRef(0);
  const didNavigate = useRef(false);
  const [, navigate] = useLocation();

  const colorClass = LANG_COLORS[project.language?.toLowerCase()] ?? "bg-primary/15 text-primary";

  const handleTouchStart = (e: React.TouchEvent) => {
    startX.current = e.touches[0].clientX;
    startOffset.current = offset;
    didNavigate.current = false;
    setSwiping(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const dx = e.touches[0].clientX - startX.current;
    // clamp: left up to -DELETE_THRESHOLD, right up to +OPEN_THRESHOLD
    const next = Math.min(OPEN_THRESHOLD, Math.max(-DELETE_THRESHOLD, startOffset.current + dx));
    setOffset(next);
  };

  const handleTouchEnd = () => {
    setSwiping(false);

    // Swiped right far enough → open project
    if (offset >= OPEN_THRESHOLD / 2) {
      didNavigate.current = true;
      // Animate card fully off to the right, then navigate
      setOffset(OPEN_THRESHOLD * 3);
      setTimeout(() => navigate(`/projects/${project.id}`), 180);
      return;
    }

    // Swiped left far enough → reveal delete
    if (offset <= -DELETE_THRESHOLD / 2) {
      setOffset(-DELETE_THRESHOLD);
      setDeleteRevealed(true);
      return;
    }

    // Snap back
    setOffset(0);
    setDeleteRevealed(false);
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onDelete(project.id);
  };

  const handleCardTap = () => {
    if (deleteRevealed) {
      setOffset(0);
      setDeleteRevealed(false);
      return;
    }
    // Normal tap → open
    navigate(`/projects/${project.id}`);
  };

  // Derive the open-hint opacity from rightward swipe progress
  const openProgress = Math.max(0, offset) / OPEN_THRESHOLD;
  const deleteProgress = Math.max(0, -offset) / DELETE_THRESHOLD;

  return (
    <div className="relative rounded-2xl overflow-hidden select-none">

      {/* Green "Open" background — revealed on swipe right */}
      <div
        className="absolute inset-y-0 left-0 flex items-center justify-center rounded-2xl"
        style={{
          width: OPEN_THRESHOLD,
          background: "#22c55e",
          opacity: openProgress,
        }}
      >
        <div className="flex flex-col items-center gap-1 text-white">
          <ArrowRight className="w-5 h-5" />
          <span className="text-[9px] font-bold uppercase tracking-wide">Open</span>
        </div>
      </div>

      {/* Red "Delete" background — revealed on swipe left */}
      <div
        className="absolute inset-y-0 right-0 flex items-center justify-center rounded-2xl"
        style={{
          width: DELETE_THRESHOLD,
          background: "#ef4444",
          opacity: deleteProgress,
        }}
      >
        <button
          onClick={handleDelete}
          className="flex flex-col items-center gap-1 text-white active:opacity-70"
        >
          <Trash2 className="w-5 h-5" />
          <span className="text-[9px] font-bold uppercase tracking-wide">Delete</span>
        </button>
      </div>

      {/* Sliding card */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={handleCardTap}
        style={{
          transform: `translateX(${offset}px)`,
          transition: swiping ? "none" : "transform 0.25s cubic-bezier(0.4,0,0.2,1)",
        }}
      >
        <div
          data-testid={`project-card-${project.id}`}
          className="flex items-center gap-4 px-4 py-4 rounded-2xl bg-card border border-border active:scale-[0.98] transition-all cursor-pointer"
        >
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${colorClass}`}>
            <FolderCode className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-foreground truncate text-sm">{project.name}</p>
            <p className="text-xs text-muted-foreground truncate mt-0.5">
              {project.description || project.language}
            </p>
          </div>
          <span className="text-[10px] text-muted-foreground/60 flex-shrink-0">
            {new Date(project.updatedAt).toLocaleDateString()}
          </span>
        </div>
      </div>
    </div>
  );
}
