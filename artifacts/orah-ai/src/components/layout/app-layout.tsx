import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { TerminalSquare, LayoutDashboard, Users, UserCircle, Palette } from "lucide-react";
import { useTheme, THEMES } from "@/hooks/use-theme";

const THEME_ACCENT: Record<string, string> = {
  amoled: "text-cyan-400",
  dark: "text-cyan-400",
  "night-yellow": "text-amber-400",
  light: "text-teal-600",
  system: "text-cyan-400",
};

export function AppLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { theme } = useTheme();
  const accentClass = THEME_ACCENT[theme] ?? "text-primary";

  const navItems = [
    { href: "/", icon: LayoutDashboard, label: "Projects" },
    { href: "/admin", icon: Users, label: "Admin" },
    { href: "/account", icon: UserCircle, label: "Account" },
  ];

  return (
    <div className="min-h-screen flex bg-background text-foreground selection:bg-primary/30">
      {/* Sidebar — hidden on mobile */}
      <div className="w-16 md:w-64 border-r border-border bg-card flex-col justify-between hidden sm:flex transition-all duration-300 flex-shrink-0">
        <div>
          {/* Logo */}
          <div className="p-4 md:p-6 flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-primary/10 flex items-center justify-center flex-shrink-0">
              <TerminalSquare className={`w-5 h-5 ${accentClass}`} />
            </div>
            <span className={`font-mono font-bold tracking-tight text-lg hidden md:block ${accentClass}`}>
              OrahAI
            </span>
          </div>

          {/* Nav */}
          <nav className="mt-4 px-2 md:px-3 space-y-1">
            {navItems.map((item) => {
              const active = location === item.href;
              return (
                <Link key={item.href} href={item.href}>
                  <div
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    <item.icon className="w-5 h-5 flex-shrink-0" />
                    <span className="hidden md:block font-medium text-sm">{item.label}</span>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom: current theme badge */}
        <div className="p-4">
          <Link href="/account">
            <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer transition-colors">
              <Palette className="w-4 h-4 flex-shrink-0" />
              <span className="hidden md:block text-xs font-medium truncate">
                Theme: {THEMES.find(t => t.value === theme)?.label}
              </span>
            </div>
          </Link>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden min-h-[100dvh]">
        {children}

        {/* Mobile bottom nav */}
        <nav className="sm:hidden border-t border-border bg-card flex items-stretch">
          {navItems.map((item) => {
            const active = location === item.href;
            return (
              <Link key={item.href} href={item.href} className="flex-1">
                <div className={`flex flex-col items-center gap-1 py-3 transition-colors ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}>
                  <item.icon className="w-5 h-5" />
                  <span className="text-[10px] font-medium">{item.label}</span>
                </div>
              </Link>
            );
          })}
        </nav>
      </main>
    </div>
  );
}
