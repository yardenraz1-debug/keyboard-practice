"use client";

// The browser's own long-press / right-click menu ("open in new tab", "save image", "copy link")
// doesn't fit an app. Turn it off everywhere except text fields; screens add their own menus.

import { useEffect } from "react";

export function NoBrowserMenu() {
  useEffect(() => {
    const onMenu = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, [contenteditable="true"], [data-native-menu]')) return;
      e.preventDefault();
    };
    document.addEventListener("contextmenu", onMenu);
    return () => document.removeEventListener("contextmenu", onMenu);
  }, []);
  return null;
}
