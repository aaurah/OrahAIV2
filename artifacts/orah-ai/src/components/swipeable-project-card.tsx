import { useRef, useState } from "react";
import { Link } from "wouter";
import { FolderCode, Trash2 } from "lucide-react";

const LANG_COLORS: Record<string, string> = {
  typescript: "bg-blue-500/15 text-blue-400",
  javascript: "bg-yellow-500/15 text-yellow-400",
  python: "bg-green-500/15 text-green-400",
  rust: "bg-orange-500/15 text-orange-400",
  go: "bg-cyan-500/15 text-cyan-400",
};

const DELETE_THRESHOLD = 72; // px to reveal the delete button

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
  const [revealed, setRevealed] = useState(false);
  const startX = useRef(0);
  const startOffset = useRef(0);

  const colorClass = LANG_COLORS[project.language?.toLowerCase()] ?? "bg-primary/15 text-primary";

  const handleTouchStart = (e: React.TouchEvent) => {
    startX.current = e.touches[0].clientX;
    startOffset.current = offset;
    setSwiping(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const dx = e.touches[0].clientX - startX.current;
    const next = Math.min(0, Math.max(-DELETE_THRESHOLD, startOffset.current + dx));
    setOffset(next);
  };

  const handleTouchEnd = () => {
    setSwiping(false);
    if (offset < -DELETE_THRESHOLD / 2) {
      setOffset(-DELETE_THRESHOLD);
      setRevealed(true);
    } else {
      setOffset(0);
      setRevealed(false);
    }
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onDelete(project.id);
  };

  const handleCardClick = () => {
    if (revealed) {
      setOffset(0);
      setRevealed(false);
    }
  };

  return (
    <div className="relative rounded-2xl overflow-hidden">
      {/* Red delete background */}
      <div
        className="absolute inset-y-0 right-0 flex items-center justify-center rounded-2xl"
        style={{ width: DELETE_THRESHOLD, background: "#ef4444" }}
      >
        <button
          onClick={handleDelete}
          className="flex flex-col items-center gap-1 text-white active:opacity-70"
        >
          <Trash2 className="w-5 h-5" />
          <span className="text-[9px] font-bold uppercase tracking-wide">Delete</span>
        </button>
      </div>

      {/* Card — slides left on swipe */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={handleCardClick}
        style={{
          transform: `translateX(${offset}px)`,
          transition: swiping ? "none" : "transform 0.25s cubic-bezier(0.4,0,0.2,1)",
        }}
      >
        <Link href={revealed ? "#" : `/projects/${project.id}`}>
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
        </Link>
      </div>
    </div>
  );
}
