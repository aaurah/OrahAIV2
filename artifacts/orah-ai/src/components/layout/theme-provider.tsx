import { ReactNode, useEffect, useState } from "react";
import { ThemeContext, Theme, useThemeState } from "@/hooks/use-theme";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { theme, setTheme } = useThemeState();
  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
