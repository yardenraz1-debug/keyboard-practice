"use client";
// How the app feels, besides the colour theme (kept on this phone): page transitions on or off, and the
// surface style: solid, see-through buttons, or "liquid glass" (frosted, see-through cards and buttons
// over a soft colour background, like the new iPhone look), with how see-through (0..60%).
// The layout applies it before the first paint (src/lib/headScripts.ts).

export type LookStyle = "solid" | "clear" | "liquid";

export interface Look {
  motion: boolean;
  style: LookStyle;
  /** How see-through, 0..60 (%). */
  glass: number;
}

const KEY = "kp:look";
export const DEFAULT_LOOK: Look = { motion: true, style: "solid", glass: 0 };
export const MAX_GLASS = 60;

export { LOOK_SCRIPT } from "../headScripts";

export function getLook(): Look {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const glass = Math.max(0, Math.min(MAX_GLASS, Number(v.glass) || 0));
    // (Before the styles, a see-through amount meant see-through buttons.)
    const style: LookStyle = v.style === "liquid" || v.style === "clear" || v.style === "solid" ? v.style : glass > 0 ? "clear" : "solid";
    return { motion: v.motion !== false, style, glass };
  } catch {
    return DEFAULT_LOOK;
  }
}

export function applyLook(l: Look) {
  const d = document.documentElement;
  const fill = 100 - l.glass;
  d.style.setProperty("--btn-fill", `${l.style === "clear" ? fill : 100}%`);
  d.style.setProperty("--glass-fill", `${fill}%`);
  d.style.setProperty("--glass-strong", `${Math.min(100, fill + 20)}%`);
  if (l.style === "solid") delete d.dataset.style;
  else d.dataset.style = l.style;
  d.dataset.motion = l.motion ? "on" : "off";
}

export function setLook(l: Look) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    /* private mode: just for now */
  }
  applyLook(l);
}
