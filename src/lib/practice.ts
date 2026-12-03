// Shared rules for pieces and sections (used by the server and the screens, no database here).

export const SECTION_STATUSES = ["new", "learning", "almost", "solid"] as const;
export type SectionStatus = (typeof SECTION_STATUSES)[number];

export const PIECE_STATUSES = ["learning", "repertoire", "archived"] as const;
export type PieceStatus = (typeof PIECE_STATUSES)[number];

export const SECTION_LABEL: Record<SectionStatus, string> = {
  new: "חדש",
  learning: "בלמידה",
  almost: "כמעט",
  solid: "שולטת ✓",
};

/** Tailwind classes for the status chip. */
export const SECTION_STYLE: Record<SectionStatus, string> = {
  new: "bg-gray-100 text-gray-600",
  learning: "bg-amber-100 text-amber-800",
  almost: "bg-sky-100 text-sky-800",
  solid: "bg-green-100 text-green-800",
};

export const PIECE_LABEL: Record<PieceStatus, string> = {
  learning: "בלמידה",
  repertoire: "ברפרטואר",
  archived: "בארכיון",
};

export interface Section {
  id: string;
  piece_id: string;
  name: string;
  position: number;
  status: SectionStatus;
  target_bpm: number | null;
  current_bpm: number | null;
  notes: string | null;
}

export interface Piece {
  id: string;
  title: string;
  composer: string | null;
  notes: string | null;
  status: PieceStatus;
  created_at: string;
  updated_at: string;
}

export interface PieceWithSections extends Piece {
  sections: Section[];
}

/** Short summary for lists: how many sections, how many are solid. */
export interface PieceSummary extends Piece {
  total: number;
  solid: number;
  /** Counts per status, for the little progress bar. */
  counts: Record<SectionStatus, number>;
}

export const BPM_MIN = 20;
export const BPM_MAX = 300;

/** A tempo from a form: empty means none; otherwise a whole number in range. Returns undefined when invalid. */
export function parseBpm(v: unknown): number | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  if (!Number.isFinite(n)) return undefined;
  const r = Math.round(n);
  return r >= BPM_MIN && r <= BPM_MAX ? r : undefined;
}

/** "Split by bars": 32 bars every 8 -> ["תיבות 1-8", "תיבות 9-16", ...]. The last part takes what's left. */
export function barSections(totalBars: number, perSection: number): string[] {
  const total = Math.floor(totalBars);
  const size = Math.floor(perSection);
  if (!(total >= 1 && total <= 2000 && size >= 1)) return [];
  const out: string[] = [];
  for (let start = 1; start <= total && out.length < 100; start += size) {
    const end = Math.min(start + size - 1, total);
    out.push(start === end ? `תיבה ${start}` : `תיבות ${start}-${end}`);
  }
  return out;
}

/** One section name per line, empty lines dropped. */
export function linesToNames(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 100);
}

export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+$/g, "").trim();
  return t ? t.slice(0, max) : null;
}

/** Progress of a piece: share of sections that are solid, with half credit for "almost". */
export function progress(counts: Record<SectionStatus, number>): number {
  const total = SECTION_STATUSES.reduce((a, s) => a + counts[s], 0);
  if (!total) return 0;
  return (counts.solid + counts.almost * 0.6 + counts.learning * 0.25) / total;
}

export function emptyCounts(): Record<SectionStatus, number> {
  return { new: 0, learning: 0, almost: 0, solid: 0 };
}
