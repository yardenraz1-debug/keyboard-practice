"use client";

// Keeps the theme right after the page loads: the status bar colour, and "automatic" following the phone's
// dark mode when it changes.

import { useEffect } from "react";
import { applyTheme, getThemeChoice } from "@/lib/client/theme";

export function ThemeWatcher() {
  useEffect(() => {
    applyTheme(getThemeChoice());
    const q = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (getThemeChoice() === "auto") applyTheme("auto");
    };
    q.addEventListener("change", onChange);
    return () => q.removeEventListener("change", onChange);
  }, []);
  return null;
}
