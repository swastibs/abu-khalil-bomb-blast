"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  applyThemePreference,
  readThemePreference,
  setRootThemeClass,
  themePreferenceEvent,
  type ThemePreference,
} from "@/lib/theme-preference";

const subscribeToTheme = (onChange: () => void) => {
  window.addEventListener(themePreferenceEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(themePreferenceEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
};

const subscribeToSystemTheme = (onChange: () => void) => {
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
};

const readSystemTheme = () =>
  window.matchMedia("(prefers-color-scheme: dark)").matches;

export function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    readThemePreference,
    (): ThemePreference => "system",
  );
  const systemIsDark = useSyncExternalStore(
    subscribeToSystemTheme,
    readSystemTheme,
    () => false,
  );
  const isDark = theme === "dark" || (theme === "system" && systemIsDark);

  useEffect(() => {
    setRootThemeClass(theme);
  }, [theme]);

  const toggleTheme = () => {
    const nextTheme = isDark ? "light" : "dark";
    applyThemePreference(nextTheme);
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
      title={`Switch to ${isDark ? "light" : "dark"} theme`}
      onClick={toggleTheme}
      className="size-10 rounded-full border-border/70 bg-card/80"
    >
      {isDark ? (
        <Sun aria-hidden="true" />
      ) : (
        <Moon aria-hidden="true" />
      )}
    </Button>
  );
}
