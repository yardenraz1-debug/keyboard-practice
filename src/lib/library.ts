// The free score library: search over src/data/library.json (built by scripts/build-library.py).
// Searching works in Hebrew and English: "מוצרט", "לאליזה", "fur elise", "Für Elise" all find it.

import catalog from "@/data/library.json";

export interface LibraryEntry {
  id: string;
  title: string;
  movement: string | null;
  composer: string | null;
  composerHe: string | null;
  url: string;
  file: string;
  source: "kern" | "musetrainer";
  license: string;
  easy: boolean;
  /** Hebrew words for the title and composer, for searching. */
  he: string;
}

export const LIBRARY = catalog as LibraryEntry[];

/** Lowercase, no accents (ü -> u), no niqqud, Hebrew final letters as regular, no quote marks. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[֑-ׇ]/g, "")
    .toLowerCase()
    .replace(/[ךםןףץ]/g, (c) => ({ ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" })[c]!)
    .replace(/["'`׳״’]/g, "")
    .replace(/[^\p{L}\p{N}#]+/gu, " ")
    .trim();
}

const index = new Map<string, string>();
function haystack(e: LibraryEntry): string {
  let h = index.get(e.id);
  if (!h) {
    h = normalize([e.title, e.movement, e.composer, e.composerHe, e.he, e.easy ? "קל easy מתחילים" : ""].filter(Boolean).join(" "));
    index.set(e.id, h);
  }
  return h;
}

/** Every word of the query must appear (as the start of a word); titles that start with it come first. */
export function searchLibrary(query: string, opts: { easyOnly?: boolean; composer?: string; limit?: number } = {}): LibraryEntry[] {
  const words = normalize(query).split(" ").filter(Boolean);
  const out: { e: LibraryEntry; score: number }[] = [];
  for (const e of LIBRARY) {
    if (opts.easyOnly && !e.easy) continue;
    if (opts.composer && e.composerHe !== opts.composer) continue;
    const h = ` ${haystack(e)}`;
    if (!words.every((w) => h.includes(` ${w}`))) continue;
    const title = normalize(e.title);
    let score = 0;
    if (words.length && title.startsWith(words[0])) score += 3;
    if (words.every((w) => ` ${title}`.includes(` ${w}`))) score += 2;
    if (e.easy) score += 0.5;
    if (e.source === "musetrainer") score += 0.3; // the well-known pieces first
    out.push({ e, score });
  }
  out.sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title) || (a.e.movement ?? "").localeCompare(b.e.movement ?? ""));
  return out.slice(0, opts.limit ?? 60).map((x) => x.e);
}

/** Composers with how many pieces each, most first (for the filter chips). */
export function libraryComposers(): { he: string; count: number }[] {
  const m = new Map<string, number>();
  for (const e of LIBRARY) if (e.composerHe && e.composerHe !== "עממי") m.set(e.composerHe, (m.get(e.composerHe) ?? 0) + 1);
  return [...m.entries()].map(([he, count]) => ({ he, count })).sort((a, b) => b.count - a.count);
}

export function libraryEntry(id: string): LibraryEntry | undefined {
  return LIBRARY.find((e) => e.id === id);
}

/** Bars per section when splitting a piece automatically: shorter pieces get shorter sections. */
export function autoSectionSize(lastBar: number): number {
  return lastBar <= 24 ? 4 : lastBar <= 120 ? 8 : 16;
}
