import { createContext, useContext, useEffect, useState, useCallback } from "react";

export type Theme = "orahai" | "amoled" | "dark" | "night-yellow" | "light" | "system";

export const THEMES: { value: Theme; label: string; description: string }[] = [
  { value: "orahai", label: "OrahAI", description: "Black · Green · White · Red — signature theme" },
  { value: "amoled", label: "AMOLED", description: "Pure black for OLED displays" },
  { value: "dark", label: "Dark", description: "Deep space dark mode" },
  { value: "night-yellow", label: "Night Green", description: "Dark with deep green tint" },
  { value: "light", label: "Light", description: "Clean light mode" },
  { value: "system", label: "System", description: "Follows your OS preference" },
];

const STORAGE_KEY = "orahai-theme";

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.removeAttribute("data-theme");

  if (theme === "system") {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.setAttribute("data-theme", prefersDark ? "dark" : "light");
  } else {
    root.setAttribute("data-theme", theme);
  }
}

export function useThemeState() {
  const [theme, setThemeState] = useState<Theme>(() => {
    return (localStorage.getItem(STORAGE_KEY) as Theme) ?? "orahai";
  });

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => applyTheme("system");
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [theme]);

  const setTheme = useCallback((t: Theme) => {
    localStorage.setItem(STORAGE_KEY, t);
    setThemeState(t);
  }, []);

  return { theme, setTheme };
}

export interface ThemeContextValue {
  theme: Theme;
  setTheme: (t: Theme) => void;
}

import { createContext as _createContext } from "react";
export const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  setTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}
