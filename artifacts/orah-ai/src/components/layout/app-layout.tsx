import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { TerminalSquare, LayoutDashboard, Settings, LogOut, Code2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AppLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();

  const navItems = [
    { href: "/", icon: LayoutDashboard, label: "Workspace" },
    { href: "/admin", icon: Users, label: "Admin" },
  ];

  return (
    <div className="min-h-screen flex bg-background text-foreground selection:bg-primary/30">
      {/* Sidebar */}
      <div className="w-16 md:w-64 border-r border-border bg-card flex flex-col justify-between hidden sm:flex transition-all duration-300">
        <div>
          <div className="p-4 md:p-6 flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
              <TerminalSquare className="w-5 h-5" />
            </div>
            <span className="font-mono font-bold tracking-tight text-lg hidden md:block text-primary">
              OrahAI
            </span>
          </div>

          <nav className="mt-6 px-2 md:px-4 space-y-2">
            {navItems.map((item) => (
              <Link key={item.href} href={item.href}>
                <div
                  data-testid={`nav-item-${item.label.toLowerCase()}`}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-md cursor-pointer transition-colors ${
                    location === item.href
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  <item.icon className="w-5 h-5 flex-shrink-0" />
                  <span className="hidden md:block font-medium text-sm">{item.label}</span>
                </div>
              </Link>
            ))}
          </nav>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-md text-muted-foreground hover:text-foreground cursor-pointer transition-colors">
            <LogOut className="w-5 h-5 flex-shrink-0" />
            <span className="hidden md:block font-medium text-sm">Disconnect</span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden h-[100dvh]">
        {children}
      </main>
    </div>
  );
}
