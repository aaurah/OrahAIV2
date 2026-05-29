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
    <div className="flex flex-col bg-background text-foreground" style={{ minHeight: "100dvh" }}>
      <main
        className="flex-1 flex flex-col overflow-hidden"
        style={{ paddingBottom: "calc(64px + env(safe-area-inset-bottom, 0px))" }}
      >
        {children}
      </main>

      {/* Bottom nav — sits above home bar on iOS */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-[100] border-t border-border bg-card/95 backdrop-blur-sm flex items-stretch"
        style={{
          height: "calc(64px + env(safe-area-inset-bottom, 0px))",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        {tabs.map((tab) => {
          const active = location === tab.href;

          if (tab.isCenter) {
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className="flex-1 flex items-center justify-center"
                style={{ WebkitTapHighlightColor: "transparent", touchAction: "manipulation" }}
              >
                <div className="flex flex-col items-center gap-1">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center active:scale-95 transition-transform"
                    style={{
                      background: active ? "#22c55e" : "#16a34a",
                      boxShadow: active
                        ? "0 0 18px 4px rgba(34,197,94,0.55), 0 0 6px 1px rgba(34,197,94,0.3)"
                        : "0 0 8px 2px rgba(34,197,94,0.2)",
                    }}
                  >
                    <Plus className="w-5 h-5 text-black" strokeWidth={2.5} />
                  </div>
                  <span className="text-[10px] font-medium" style={{ color: active ? "#4ade80" : undefined }}>
                    {tab.label}
                  </span>
                </div>
              </Link>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="flex-1 flex items-center justify-center"
              style={{ WebkitTapHighlightColor: "transparent", touchAction: "manipulation" }}
            >
              <div className="flex flex-col items-center gap-1">
                <tab.icon
                  className="w-5 h-5"
                  style={{ color: active ? "#4ade80" : "rgba(255,255,255,0.45)" }}
                  strokeWidth={active ? 2.5 : 2}
                />
                <span
                  className="text-[10px] font-medium"
                  style={{ color: active ? "#4ade80" : "rgba(255,255,255,0.45)" }}
                >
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
