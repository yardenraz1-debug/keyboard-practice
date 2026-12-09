"use client";
// How the app feels, besides the colour theme (kept on this phone): page transitions on or off, and how
// see-through the buttons are (0 = solid, up to 60%). The layout applies it before the first paint.

export interface Look {
  /** Slide/fade between screens. */
  motion: boolean;
  /** Button see-through, 0..60 (%). */
  glass: number;
}

const KEY = "kp:look";
export const DEFAULT_LOOK: Look = { motion: true, glass: 0 };
export const MAX_GLASS = 60;

/** Runs in <head> before the page paints. */
export { LOOK_SCRIPT } from "../headScripts";

export function getLook(): Look {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { motion: v.motion !== false, glass: Math.max(0, Math.min(MAX_GLASS, Number(v.glass) || 0)) };
  } catch {
    return DEFAULT_LOOK;
  }
}

export function applyLook(l: Look) {
  const d = document.documentElement;
  d.style.setProperty("--btn-fill", `${100 - l.glass}%`);
  if (l.glass > 0) d.dataset.glass = "1";
  else delete d.dataset.glass;
  if (l.motion) delete d.dataset.motion;
  else d.dataset.motion = "off";
}

export function setLook(l: Look) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    /* private mode: just for now */
  }
  applyLook(l);
}
