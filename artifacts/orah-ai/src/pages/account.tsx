import { useState } from "react";
import { useLocation } from "wouter";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { useTheme, THEMES } from "@/hooks/use-theme";
import { Logo } from "@/components/logo";
import {
  User, CreditCard, BarChart2, Pencil, Gift,
  Bell, HelpCircle, BookOpen, Info, Settings,
  LogOut, ExternalLink, ChevronRight, ChevronDown, Palette
} from "lucide-react";

const MENU_SECTIONS = [
  {
    label: null,
    items: [
      { icon: CreditCard, label: "Billing", chevron: true, redBadge: "!" },
      { icon: BarChart2, label: "Usage", chevron: true },
    ],
  },
  {
    label: "PROFILE",
    items: [
      { icon: Pencil, label: "Edit Profile", chevron: true },
      { icon: Gift, label: "Refer and earn credits", chevron: true },
    ],
  },
  {
    label: "NOTIFICATIONS",
    items: [
      { icon: Bell, label: "Notifications", chevron: true, redBadge: "3" },
    ],
  },
  {
    label: "SUPPORT",
    items: [
      { icon: HelpCircle, label: "Help", chevron: false },
      { icon: BookOpen, label: "Docs", chevron: false, external: true },
    ],
  },
  {
    label: "OTHER",
    items: [
      { icon: Info, label: "About", chevron: true },
      { icon: Settings, label: "Manage Account", chevron: true },
    ],
  },
];

export function AccountPage() {
  const { theme } = useTheme();
  const currentThemeLabel = THEMES.find((t) => t.value === theme)?.label ?? "Dark";
  const [themeOpen, setThemeOpen] = useState(false);
  const [, navigate] = useLocation();

  const handleLogout = () => {
    // Clear any cached query data and redirect to home
    localStorage.clear();
    sessionStorage.clear();
    navigate("/");
  };

  return (
    <div className="flex-1 overflow-auto bg-background">
      <div className="max-w-2xl mx-auto px-4 pb-8 space-y-5 pt-safe">

        {/* Top logo bar */}
        <div className="flex items-center justify-between pb-2">
          <Logo size="sm" />
          <span className="text-sm font-semibold text-muted-foreground">Account</span>
        </div>

        {/* Profile header */}
        <div className="flex flex-col items-start gap-3 pb-2">
          <div className="relative">
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center"
              style={{
                background: "rgba(34,197,94,0.12)",
                border: "2px solid rgba(34,197,94,0.5)",
                boxShadow: "0 0 18px 4px rgba(34,197,94,0.25), inset 0 0 12px 2px rgba(34,197,94,0.1)",
              }}
            >
              <span className="text-2xl font-bold" style={{ color: "#4ade80" }}>OR</span>
            </div>
            <span
              className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full border-2 border-background"
              style={{ background: "#ef4444", boxShadow: "0 0 6px 2px rgba(239,68,68,0.6)" }}
            />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold text-foreground">Orahai</span>
              <span
                className="px-2 py-0.5 rounded text-xs font-bold text-white"
                style={{ background: "#dc2626", boxShadow: "0 0 8px 2px rgba(220,38,38,0.4)" }}
              >
                + Core
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-sm text-muted-foreground">
              <User className="w-3.5 h-3.5" />
              <span>orahai</span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 text-sm text-muted-foreground">
              <span className="w-3.5 h-3.5 flex items-center justify-center text-xs">@</span>
              <span>orahai@proton.me</span>
            </div>
            <p className="text-xs text-muted-foreground mt-2 italic">You don't have a bio yet...</p>
          </div>
        </div>

        {/* Menu sections */}
        {MENU_SECTIONS.map((section, si) => (
          <div key={si} className="space-y-1">
            {section.label && (
              <p className="text-[11px] font-semibold tracking-widest text-muted-foreground px-1 mb-2 uppercase">
                {section.label}
              </p>
            )}
            <div className="rounded-2xl overflow-hidden border border-border divide-y divide-border bg-card">
              {section.items.map((item, ii) => (
                <button
                  key={ii}
                  className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/60 transition-colors text-left"
                >
                  <item.icon className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  <span className="flex-1 text-sm text-foreground font-medium">{item.label}</span>
                  {item.redBadge && (
                    <span
                      className="min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                      style={{ background: "#ef4444", boxShadow: "0 0 6px 2px rgba(239,68,68,0.4)" }}
                    >
                      {item.redBadge}
                    </span>
                  )}
                  {item.external && <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />}
                  {item.chevron && !item.external && <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                </button>
              ))}
            </div>
          </div>
        ))}

        {/* THEME section */}
        <div className="space-y-1">
          <p className="text-[11px] font-semibold tracking-widest text-muted-foreground px-1 mb-2 uppercase">
            THEME
          </p>
          <div className="rounded-2xl overflow-hidden border border-border bg-card">
            <button
              className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/60 transition-colors text-left"
              onClick={() => setThemeOpen(!themeOpen)}
            >
              <Palette className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              <span className="flex-1 text-sm text-foreground font-medium">Theme</span>
              <span className="text-sm text-muted-foreground mr-1">{currentThemeLabel}</span>
              {themeOpen ? (
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              ) : (
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              )}
            </button>
            {themeOpen && (
              <div className="border-t border-border px-4 py-4">
                <ThemeSwitcher />
              </div>
            )}
          </div>
        </div>

        {/* Log out */}
        <div
          className="rounded-2xl overflow-hidden bg-card"
          style={{
            border: "1px solid rgba(239,68,68,0.35)",
            boxShadow: "0 0 12px 2px rgba(239,68,68,0.12)",
          }}
        >
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-red-500/10 transition-colors text-left"
          >
            <LogOut className="w-4 h-4 flex-shrink-0" style={{ color: "#ef4444" }} />
            <span className="flex-1 text-sm font-bold" style={{ color: "#ef4444" }}>Log Out</span>
          </button>
        </div>

        <div className="pb-4" />
      </div>
    </div>
  );
}
