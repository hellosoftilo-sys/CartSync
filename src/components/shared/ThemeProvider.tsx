"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { siteConfig, type ThemeMode } from "../../config/site.config";

export type ResolvedTheme = "light" | "dark";

export interface IThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  allowModeToggle: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = `${siteConfig.appSlug}_theme_mode`;
const THEME_CHANGE_EVENT = "fde-theme-change";

const isValidThemeMode = (value: string | null): value is ThemeMode =>
  value === "light" || value === "dark" || value === "system";

const subscribeStoredMode = (callback: () => void) => {
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
  };
};

const getStoredModeSnapshot = (): ThemeMode => {
  if (!siteConfig.theme.allowModeToggle) {
    return siteConfig.theme.defaultMode;
  }
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidThemeMode(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return siteConfig.theme.defaultMode;
};

const getServerModeSnapshot = (): ThemeMode => siteConfig.theme.defaultMode;

const subscribeSystemDark = (callback: () => void) => {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
};

const getSystemDarkSnapshot = (): boolean =>
  window.matchMedia("(prefers-color-scheme: dark)").matches;

const getServerSystemDarkSnapshot = (): boolean =>
  siteConfig.theme.defaultMode === "dark";

const ThemeContext = createContext<IThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const allowModeToggle = siteConfig.theme.allowModeToggle;

  const mode = useSyncExternalStore(
    subscribeStoredMode,
    getStoredModeSnapshot,
    getServerModeSnapshot
  );

  const systemIsDark = useSyncExternalStore(
    subscribeSystemDark,
    getSystemDarkSnapshot,
    getServerSystemDarkSnapshot
  );

  const resolvedTheme: ResolvedTheme = useMemo(() => {
    if (mode === "system") {
      return systemIsDark ? "dark" : "light";
    }
    return mode;
  }, [mode, systemIsDark]);

  useEffect(() => {
    const root = document.documentElement;
    const isDark = resolvedTheme === "dark";
    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
  }, [resolvedTheme]);

  const setMode = useCallback(
    (nextMode: ThemeMode) => {
      if (!allowModeToggle) return;
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextMode);
        window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
      } catch {
        // Ignore storage errors
      }
    },
    [allowModeToggle]
  );

  const toggleTheme = useCallback(() => {
    if (!allowModeToggle) return;
    setMode(resolvedTheme === "dark" ? "light" : "dark");
  }, [allowModeToggle, resolvedTheme, setMode]);

  const value = useMemo<IThemeContextValue>(
    () => ({
      mode,
      resolvedTheme,
      allowModeToggle,
      setMode,
      toggleTheme,
    }),
    [mode, resolvedTheme, allowModeToggle, setMode, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export const useTheme = (): IThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
};
