import { useTheme, THEMES, Theme } from "@/hooks/use-theme";
import { Moon, Sun, Zap, SunMoon, Sunset, Flame } from "lucide-react";
import { cn } from "@/lib/utils";

const THEME_ICONS: Record<Theme, typeof Moon> = {
  orahai: Flame,
  amoled: Zap,
  dark: Moon,
  "night-yellow": Sunset,
  light: Sun,
  system: SunMoon,
};

const THEME_PREVIEW: Record<Theme, { bg: string; accent: string }> = {
  orahai: { bg: "bg-black", accent: "bg-green-400" },
  amoled: { bg: "bg-black border border-zinc-800", accent: "bg-green-400" },
  dark: { bg: "bg-slate-900", accent: "bg-green-400" },
  "night-yellow": { bg: "bg-[#020d05]", accent: "bg-green-500" },
  light: { bg: "bg-white border border-border", accent: "bg-green-500" },
  system: { bg: "bg-gradient-to-r from-slate-900 to-white", accent: "bg-green-400" },
};

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="space-y-2">
      {THEMES.map(({ value, label, description }) => {
        const Icon = THEME_ICONS[value];
        const preview = THEME_PREVIEW[value];
        const isActive = theme === value;

        return (
          <button
            key={value}
            onClick={() => setTheme(value)}
            className={cn(
              "w-full flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-150 text-left group",
              isActive
                ? "bg-primary/10 border border-primary/30"
                : "bg-card border border-border hover:bg-secondary hover:border-border"
            )}
          >
            {/* Color preview dot */}
            <div className={cn("w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center", preview.bg)}>
              <div className={cn("w-3 h-3 rounded-full", preview.accent)} />
            </div>

            {/* Label + description */}
            <div className="flex-1 min-w-0">
              <div className={cn(
                "text-sm font-semibold",
                isActive ? "text-primary" : "text-foreground"
              )}>
                {label}
              </div>
              <div className="text-xs text-muted-foreground truncate">{description}</div>
            </div>

            {/* Icon + active indicator */}
            <div className="flex items-center gap-2 flex-shrink-0">
              <Icon className={cn("w-4 h-4", isActive ? "text-primary" : "text-muted-foreground")} />
              {isActive && (
                <div className="w-2 h-2 rounded-full bg-primary" />
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
