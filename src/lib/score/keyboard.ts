// Keyboard geometry for the falling-notes view: the full 88-key piano (A0..C8) measured in white keys,
// and a visible window over it (start + count, in white keys, may be fractional while panning).

export const LOWEST = 21; // A0
export const HIGHEST = 108; // C8
const BLACK = new Set([1, 3, 6, 8, 10]);
export const isBlack = (p: number) => BLACK.has(((p % 12) + 12) % 12);

/** White keys from A0 up to (and including) this pitch, minus one; for a black key, the white key below it. */
export function whiteIndex(p: number): number {
  let n = -1;
  for (let q = LOWEST; q <= p; q++) if (!isBlack(q)) n++;
  return n;
}
export const WHITE_COUNT = whiteIndex(HIGHEST) + 1; // 52

export interface KeyView {
  /** First visible white key (0 = A0). */
  start: number;
  /** How many white keys fit across the screen. */
  count: number;
}

export const MIN_COUNT = 7; // one octave
export function clampView(v: KeyView): KeyView {
  const count = Math.min(WHITE_COUNT, Math.max(MIN_COUNT, v.count));
  const start = Math.min(WHITE_COUNT - count, Math.max(0, v.start));
  return { start, count };
}

/** The view that shows pitches lo..hi with a little room on both sides. */
export function viewFor(lo: number, hi: number, pad = 1): KeyView {
  const a = whiteIndex(Math.max(LOWEST, lo)) - pad;
  const b = whiteIndex(Math.min(HIGHEST, hi)) + pad;
  return clampView({ start: a, count: b - a + 1 });
}

export type RangePreset = "piece" | "right" | "left" | "follow" | "k88" | "k61" | "k49";

export const PRESET_LABEL: Record<RangePreset, string> = {
  piece: "כל היצירה",
  right: "יד ימין",
  left: "יד שמאל",
  follow: "מעקב אוטומטי",
  k88: "88 קלידים",
  k61: "61 קלידים",
  k49: "49 קלידים",
};

/** Lowest and highest pitch of the notes on a staff (1 = right hand, 2 = left), or of all notes. */
export function pitchRange(notes: { pitch: number; staff: number }[], staff?: number): [number, number] | null {
  let lo = 999;
  let hi = -1;
  for (const n of notes) {
    if (staff && n.staff !== staff) continue;
    if (n.pitch < lo) lo = n.pitch;
    if (n.pitch > hi) hi = n.pitch;
  }
  return hi < 0 ? null : [lo, hi];
}

export function presetView(preset: RangePreset, notes: { pitch: number; staff: number }[]): KeyView {
  switch (preset) {
    case "k88":
      return { start: 0, count: WHITE_COUNT };
    case "k61":
      return viewFor(36, 96, 0); // C2..C7
    case "k49":
      return viewFor(36, 84, 0); // C2..C6
    case "right":
    case "left": {
      const r = pitchRange(notes, preset === "right" ? 1 : 2) ?? pitchRange(notes);
      return r ? viewFor(r[0], r[1]) : viewFor(48, 84);
    }
    case "follow":
      return { start: whiteIndex(60) - 7, count: 15 }; // two octaves around middle C; then it slides
    default: {
      const r = pitchRange(notes);
      return r ? viewFor(r[0], r[1]) : viewFor(48, 84);
    }
  }
}

export type NameStyle = "off" | "letters" | "solfege";
const LETTERS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const SOLFEGE = ["דו", "דו#", "רה", "רה#", "מי", "פה", "פה#", "סול", "סול#", "לה", "לה#", "סי"];

/** "C4" / "דו" for a pitch (octave only on C in letter style). */
export function noteName(p: number, style: Exclude<NameStyle, "off">, withOctave = false): string {
  const i = ((p % 12) + 12) % 12;
  const name = style === "letters" ? LETTERS[i] : SOLFEGE[i];
  return withOctave ? `${name}${Math.floor(p / 12) - 1}` : name;
}
