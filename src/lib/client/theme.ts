"use client";
// The app's look: one of a few colour themes (and "automatic": pastel by day, concert night when the phone
// is in dark mode). Kept on this phone; the layout applies it before the first paint (THEME_SCRIPT).

export type ThemeId = "pastel" | "ivory" | "night" | "sage" | "lavender";
export type ThemeChoice = ThemeId | "auto";

export interface ThemeInfo {
  id: ThemeChoice;
  he: string;
  about: string;
  /** Background, card, accent, second accent: for the preview swatch. */
  swatch: [string, string, string, string];
  /** Status bar colour on the phone. */
  bar: string;
}

export const THEMES: ThemeInfo[] = [
  { id: "pastel", he: "פסטל רך", about: "ורוד ומנטה, אותיות עגולות", swatch: ["#fff6f4", "#ffffff", "#c9466e", "#2e8c79"], bar: "#fff6f4" },
  { id: "ivory", he: "שנהב ועץ", about: "חם כמו פסנתר כנף, כותרות בסגנון קלאסי", swatch: ["#faf6ef", "#ffffff", "#7b3f2a", "#b8892d"], bar: "#faf6ef" },
  { id: "night", he: "לילה בקונצרט", about: "כהה עם זהב, נעים לעיניים בערב", swatch: ["#14121c", "#211d2e", "#e2b04a", "#4fc1b0"], bar: "#14121c" },
  { id: "sage", he: "מרווה וטרקוטה", about: "ירוקים רגועים, מצב רוח של למידה", swatch: ["#f3f5ef", "#ffffff", "#3f7a5a", "#cf7a4f"], bar: "#f3f5ef" },
  { id: "lavender", he: "לבנדר", about: "הסגול המקורי של האפליקציה", swatch: ["#f7f5fb", "#ffffff", "#5b3fa0", "#14a39a"], bar: "#f7f5fb" },
  { id: "auto", he: "אוטומטי", about: "פסטל ביום, לילה בקונצרט כשהטלפון במצב כהה", swatch: ["#fff6f4", "#14121c", "#c9466e", "#e2b04a"], bar: "#fff6f4" },
];

const KEY = "kp:theme";
export const DEFAULT_THEME: ThemeChoice = "pastel";

/** Runs in <head> before the page paints, so there's no flash of the wrong colours. */
export const THEME_SCRIPT = `(function(){try{var c=JSON.parse(localStorage.getItem("${KEY}")||'"${DEFAULT_THEME}"');var t=c==="auto"?(matchMedia("(prefers-color-scheme: dark)").matches?"night":"pastel"):c;var ok={pastel:1,ivory:1,night:1,sage:1,lavender:1};document.documentElement.dataset.theme=ok[t]?t:"pastel";}catch(e){document.documentElement.dataset.theme="pastel";}})();`;

export function getThemeChoice(): ThemeChoice {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as ThemeChoice) : DEFAULT_THEME;
    return THEMES.some((t) => t.id === v) ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function resolveTheme(choice: ThemeChoice): ThemeId {
  if (choice !== "auto") return choice;
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "pastel";
}

/** Put a theme on the page now (colours, status bar) and tell canvases to redraw. */
export function applyTheme(choice: ThemeChoice) {
  const id = resolveTheme(choice);
  document.documentElement.dataset.theme = id;
  const bar = THEMES.find((t) => t.id === id)?.bar ?? "#fff6f4";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", bar));
  window.dispatchEvent(new Event("kp-theme"));
}

export function setThemeChoice(choice: ThemeChoice) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    /* storage unavailable: still applied for now */
  }
  applyTheme(choice);
}

/** A colour variable of the current theme, for canvas drawing. */
export function themeColor(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}
