// The daily chord quiz: 10 chords, some in root position and some inverted. She plays each one on the
// keyboard in the app; it's right when she pressed exactly the chord's notes (in any octave, doubling is
// fine) and the lowest note is the right one for the inversion. The same day and level give the same 10
// chords, so leaving and coming back doesn't reshuffle them. No browser code here, so it is unit-tested.

export type DrillLevel = 1 | 2 | 3;
/** Kinds that only come up as the two challenge chords at the end (level 4). */
type KindLevel = DrillLevel | 4;

export const LEVELS: { level: DrillLevel; name: string; about: string }[] = [
  { level: 1, name: "בסיסי", about: "מז'ור ומינור" },
  { level: 2, name: "בינוני", about: "+ ספטאקורדים: 7, maj7, m7" },
  { level: 3, name: "מתקדם", about: "+ dim, aug, sus4, m7b5, dim7" },
];

export interface Kind {
  /** Symbol after the root ("" = major). */
  suffix: string;
  /** Semitones above the root, and each tone's degree (0 root, 2 third, 4 fifth, 6 seventh) for spelling. */
  tones: [number, number][];
  level: KindLevel;
  he: string;
}

export const KINDS: Kind[] = [
  { suffix: "", tones: [[0, 0], [4, 2], [7, 4]], level: 1, he: "מז'ור" },
  { suffix: "m", tones: [[0, 0], [3, 2], [7, 4]], level: 1, he: "מינור" },
  { suffix: "7", tones: [[0, 0], [4, 2], [7, 4], [10, 6]], level: 2, he: "דומיננטי" },
  { suffix: "maj7", tones: [[0, 0], [4, 2], [7, 4], [11, 6]], level: 2, he: "מז'ור 7" },
  { suffix: "m7", tones: [[0, 0], [3, 2], [7, 4], [10, 6]], level: 2, he: "מינור 7" },
  { suffix: "dim", tones: [[0, 0], [3, 2], [6, 4]], level: 3, he: "מוקטן" },
  { suffix: "aug", tones: [[0, 0], [4, 2], [8, 4]], level: 3, he: "מוגדל" },
  { suffix: "sus4", tones: [[0, 0], [5, 3], [7, 4]], level: 3, he: "sus4" },
  { suffix: "m7b5", tones: [[0, 0], [3, 2], [6, 4], [10, 6]], level: 3, he: "חצי מוקטן" },
  { suffix: "dim7", tones: [[0, 0], [3, 2], [6, 4], [9, 6]], level: 3, he: "מוקטן 7" },
  { suffix: "sus2", tones: [[0, 0], [2, 1], [7, 4]], level: 4, he: "sus2" },
  { suffix: "7sus4", tones: [[0, 0], [5, 3], [7, 4], [10, 6]], level: 4, he: "דומיננטי sus4" },
  { suffix: "m(maj7)", tones: [[0, 0], [3, 2], [7, 4], [11, 6]], level: 4, he: "מינור מז'ור 7" },
  { suffix: "6", tones: [[0, 0], [4, 2], [7, 4], [9, 5]], level: 4, he: "מז'ור 6" },
];

/** The two challenge chords at the end: a step above the level. */
const CHALLENGE: Record<DrillLevel, string[]> = {
  1: ["sus4", "sus2", "dim", "aug", "7"],
  2: ["sus4", "sus2", "dim", "aug", "m7b5", "7sus4"],
  3: ["7sus4", "m(maj7)", "6", "dim7", "m7b5", "sus2"],
};

/** Roots the way chord sheets write them. */
export const ROOTS: [string, number][] = [
  ["C", 0], ["Db", 1], ["D", 2], ["Eb", 3], ["E", 4], ["F", 5], ["F#", 6], ["G", 7], ["Ab", 8], ["A", 9], ["Bb", 10], ["B", 11],
];
const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];

export const INVERSION_HE = ["מצב יסודי", "היפוך ראשון", "היפוך שני", "היפוך שלישי"];
/** What is in the bass, by the bass tone's degree (sus chords have a 2nd or 4th instead of the 3rd). */
const DEGREE_BASS_HE: Record<number, string> = { 1: "הסקונדה בבס", 2: "הטרצה בבס", 3: "הקוורטה בבס", 4: "הקווינטה בבס", 5: "הסקסטה בבס", 6: "הספטימה בבס" };

export interface DrillChord {
  /** "Am", "G7"... */
  symbol: string;
  root: string;
  kindHe: string;
  inversion: number;
  /** The chord's notes, spelled ("A C E"), from the root up. */
  names: string[];
  /** Pitch classes from the root up. */
  pcs: number[];
  /** The pitch class that must be lowest. */
  bassPc: number;
  /** The same chord with the bass written after a slash ("Am/C"), or the plain symbol in root position. */
  slash: string;
  /** "הטרצה בבס"... ("" in root position). */
  bassHe: string;
  /** One of the two harder chords at the end. */
  challenge: boolean;
}

/** A note's name a number of letters above a root letter, with the right sharps or flats. */
function spellAbove(root: string, rootPc: number, semis: number, degree: number): string {
  const letter = (LETTERS.indexOf(root[0]) + degree) % 7;
  const pc = (rootPc + semis) % 12;
  let alter = pc - NATURAL[letter];
  if (alter > 6) alter -= 12;
  if (alter < -6) alter += 12;
  return LETTERS[letter] + (alter > 0 ? "#".repeat(alter) : "b".repeat(-alter));
}

export function makeChord(root: string, suffix: string, inversion: number, challenge = false): DrillChord {
  const rootPc = ROOTS.find(([r]) => r === root)?.[1] ?? 0;
  const kind = KINDS.find((k) => k.suffix === suffix) ?? KINDS[0];
  const names = kind.tones.map(([s, d]) => spellAbove(root, rootPc, s, d));
  const pcs = kind.tones.map(([s]) => (rootPc + s) % 12);
  const inv = Math.max(0, Math.min(kind.tones.length - 1, inversion));
  const symbol = root + suffix;
  return { symbol, root, kindHe: kind.he, inversion: inv, names, pcs, bassPc: pcs[inv], slash: inv ? `${symbol}/${names[inv]}` : symbol, bassHe: inv ? DEGREE_BASS_HE[kind.tones[inv][1]] : "", challenge };
}

/** A small seeded random generator (the same seed gives the same quiz). */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Today's 10 chords for a level: different roots and kinds, half of them inverted. The last two are
 * a step harder (CHALLENGE), and at the top level they're always inverted.
 */
export function dailyChords(day: string, level: DrillLevel, count = 10): DrillChord[] {
  const r = rng(hash(`${day}:${level}`));
  const kinds = KINDS.filter((k) => k.level <= level);
  const hard = KINDS.filter((k) => CHALLENGE[level].includes(k.suffix));
  // Half of the regular chords inverted, in a shuffled order.
  const flips = Array.from({ length: count - 2 }, (_, i) => i < Math.ceil((count - 2) / 2));
  for (let i = flips.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [flips[i], flips[j]] = [flips[j], flips[i]];
  }
  const out: DrillChord[] = [];
  const used = new Set<string>();
  for (let tries = 0; out.length < count && tries < 500; tries++) {
    const challenge = out.length >= count - 2;
    // At higher levels the new kinds come up more often.
    const pool = challenge ? hard : kinds.flatMap((k) => (k.level === level && level > 1 ? [k, k] : [k]));
    const kind = pool[Math.floor(r() * pool.length)];
    const [root] = ROOTS[Math.floor(r() * ROOTS.length)];
    const inverted = challenge ? level === 3 || r() < 0.6 : flips[out.length];
    const inversion = inverted ? 1 + Math.floor(r() * (kind.tones.length - 1)) : 0;
    if (challenge && out.some((c) => c.challenge && c.symbol.slice(c.root.length) === kind.suffix)) continue;
    const key = root + kind.suffix;
    if (used.has(key)) continue;
    const prev = out[out.length - 1];
    if (prev && prev.root === root) continue;
    used.add(key);
    out.push(makeChord(root, kind.suffix, inversion, challenge));
  }
  return out;
}

export interface DrillCheck {
  ok: boolean;
  /** Pressed keys that aren't in the chord. */
  wrong: number[];
  /** Chord notes (pitch classes) she didn't press. */
  missing: number[];
  /** All the notes are right but the lowest one isn't the inversion's bass. */
  wrongBass: boolean;
}

export function checkChord(chord: DrillChord, pressed: number[]): DrillCheck {
  const keys = [...new Set(pressed)].sort((a, b) => a - b);
  const pcs = new Set(keys.map((k) => k % 12));
  const wrong = keys.filter((k) => !chord.pcs.includes(k % 12));
  const missing = chord.pcs.filter((pc) => !pcs.has(pc));
  const wrongBass = !wrong.length && !missing.length && keys.length > 0 && keys[0] % 12 !== chord.bassPc;
  return { ok: keys.length > 0 && !wrong.length && !missing.length && !wrongBass, wrong, missing, wrongBass };
}

/** The chord in close position for its inversion, its bass at or above `low` (MIDI). */
export function voicing(chord: DrillChord, low = 52): number[] {
  const order = [...chord.pcs.slice(chord.inversion), ...chord.pcs.slice(0, chord.inversion)];
  const notes: number[] = [];
  let p = low + ((order[0] - low) % 12 + 12) % 12;
  for (const pc of order) {
    while (p % 12 !== pc) p++;
    notes.push(p);
    p++;
  }
  return notes;
}

/** The local date (YYYY-MM-DD) in Israel, the day the quiz belongs to. */
export function drillDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Practice sessions of the quiz carry this title (so the day's quiz shows as done). */
export const DRILL_TITLE = "🎹 10 אקורדים יומיים";
