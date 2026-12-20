import { Moon, Sun } from "lucide-react";

import { useThemeState } from "@/shared/presentation/hooks/useThemeState";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, nextTheme, toggleTheme } = useThemeState();
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      className={compact ? "novelos-theme-toggle novelos-theme-toggle--compact" : "novelos-theme-toggle"}
      onClick={toggleTheme}
      aria-label={nextTheme === "light" ? "Switch to light theme" : "Switch to dark theme"}
    >
      <Icon className="h-4 w-4" />
      {!compact ? <span>{theme === "dark" ? "Light" : "Dark"}</span> : null}
    </button>
  );
}
