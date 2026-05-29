import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutGrid, Plus, User } from "lucide-react";

export function AppLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();

  const tabs = [
    { href: "/", icon: LayoutGrid, label: "Projects" },
    { href: "/create", icon: Plus, label: "Create", isCenter: true },
    { href: "/account", icon: User, label: "Account" },
  ];

  return (
    <div className="flex flex-col min-h-[100dvh] bg-background text-foreground">
      <main className="flex-1 flex flex-col overflow-hidden pb-[68px]">
        {children}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card/95 backdrop-blur-sm flex items-stretch h-[68px]">
        {tabs.map((tab) => {
          const active = location === tab.href;

          if (tab.isCenter) {
            return (
              <Link key={tab.href} href={tab.href} className="flex-1 flex items-center justify-center">
                <div className="flex flex-col items-center gap-1">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                      active
                        ? "bg-primary shadow-[0_0_20px_rgba(var(--primary),0.5)]"
                        : "bg-primary/80 hover:bg-primary"
                    }`}
                  >
                    <Plus className="w-5 h-5 text-primary-foreground" strokeWidth={2.5} />
                  </div>
                  <span className={`text-[10px] font-medium ${active ? "text-primary" : "text-muted-foreground"}`}>
                    {tab.label}
                  </span>
                </div>
              </Link>
            );
          }

          return (
            <Link key={tab.href} href={tab.href} className="flex-1 flex items-center justify-center">
              <div className="flex flex-col items-center gap-1">
                <tab.icon
                  className={`w-5 h-5 transition-colors ${active ? "text-primary" : "text-muted-foreground"}`}
                  strokeWidth={active ? 2.5 : 2}
                />
                <span className={`text-[10px] font-medium ${active ? "text-primary" : "text-muted-foreground"}`}>
                  {tab.label}
                </span>
              </div>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
