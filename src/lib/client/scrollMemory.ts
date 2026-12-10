"use client";
// Each screen's scroll position, kept while the app is open: going back (the arrow, the phone's back button)
// or to a tab returns to where she was on that screen, before the screen transition starts, so the screen
// slides back in at that place and a card shrinks back into itself, not to an empty top of the page.

import { useLayoutEffect } from "react";

const positions = new Map<string, number>();

/** Mark the next screen change as one that returns to a screen ("back" also slides the back way). */
export function markReturn(kind: "back" | "tab") {
  document.documentElement.dataset.navdir = kind;
}

export function useScrollMemory(path: string) {
  useLayoutEffect(() => {
    const kind = document.documentElement.dataset.navdir;
    // Forward moves start at the top (Next.js does that); returns go back to the kept place, or the top.
    if (kind === "back" || kind === "tab") window.scrollTo(0, positions.get(path) ?? 0);
    const save = () => positions.set(path, window.scrollY);
    addEventListener("scroll", save, { passive: true });
    return () => removeEventListener("scroll", save);
  }, [path]);
}
