// Three more daily drills (10 a day, the same 10 all day for a level), besides the 10 chords to play:
// 1. Hearing chords: the app plays a chord (any root, any inversion) and she says its kind.
// 2. Reading the bass (F) clef: three notes on the staff, she names them.
// 3. Scales and modes: the app names one ("F# harmonic minor", "D Mixolydian") and she presses its notes.
// No browser code here, so it is unit-tested.

import { hash, KINDS, makeChord, rng, ROOTS, type DrillChord, type DrillLevel } from "./chordDrill";
import { scaleById, spelledScale, type ScaleDef } from "./jam/modes";

export const DRILL_TITLES = {
  chords: "🎹 10 אקורדים יומיים",
  ear: "👂 זיהוי אקורדים בשמיעה",
  clef: "🎼 קריאה במפתח פה",
  scales: "🎶 סולמות ומודוסים",
} as const;

function shuffle<T>(list: T[], r: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pick `count` items from a pool, each kind at least once when it can, never the same twice in a row. */
function spread<T>(pool: T[], count: number, r: () => number, same: (a: T, b: T) => boolean): T[] {
  const out: T[] = [];
  let bag: T[] = [];
  while (out.length < count) {
    if (!bag.length) bag = shuffle(pool, r);
    const i = bag.findIndex((x) => !out.length || !same(x, out[out.length - 1]));
    out.push(bag.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return out;
}

// ---------- 1. Hearing chords ----------

export const EAR_LEVELS: { level: DrillLevel; name: string; about: string; kinds: string[] }[] = [
  { level: 1, name: "בסיסי", about: "מז'ור, מינור, מוקטן, מוגדל", kinds: ["", "m", "dim", "aug"] },
  { level: 2, name: "בינוני", about: "+ sus2, sus4, 7, maj7, m7", kinds: ["", "m", "dim", "aug", "sus2", "sus4", "7", "maj7", "m7"] },
  { level: 3, name: "מתקדם", about: "+ m7b5, dim7, 7sus4, m(maj7), 6", kinds: ["", "m", "dim", "aug", "sus2", "sus4", "7", "maj7", "m7", "m7b5", "dim7", "7sus4", "m(maj7)", "6"] },
];

/** A kind's name on the answer buttons. */
export function kindName(suffix: string): string {
  const k = KINDS.find((x) => x.suffix === suffix);
  return suffix ? `${suffix} · ${k?.he ?? ""}` : "מז'ור";
}

export interface EarItem {
  chord: DrillChord;
  /** Where to play it: the chord in close position from this bass note. */
  notes: number[];
  kinds: string[];
}

/** The chord close-voiced from its inversion's bass, the bass between E3 and D#4. */
function closeVoicing(chord: DrillChord, low: number): number[] {
  const order = [...chord.pcs.slice(chord.inversion), ...chord.pcs.slice(0, chord.inversion)];
  let p = low + ((((order[0] - low) % 12) + 12) % 12);
  return order.map((pc) => {
    while (p % 12 !== pc) p++;
    return p++;
  });
}

export function earItems(day: string, level: DrillLevel, count = 10): EarItem[] {
  const r = rng(hash(`ear:${day}:${level}`));
  const kinds = EAR_LEVELS[level - 1].kinds;
  return spread(kinds, count, r, (a, b) => a === b).map((suffix) => {
    const [root] = ROOTS[Math.floor(r() * 12)];
    const size = KINDS.find((k) => k.suffix === suffix)!.tones.length;
    const chord = makeChord(root, suffix, Math.floor(r() * size));
    return { chord, notes: closeVoicing(chord, 52), kinds };
  });
}

/** The same root and inversion as a kind she guessed, to hear the difference. */
export function earGuess(item: EarItem, suffix: string): number[] {
  const size = KINDS.find((k) => k.suffix === suffix)?.tones.length ?? 3;
  return closeVoicing(makeChord(item.chord.root, suffix, Math.min(item.chord.inversion, size - 1)), 52);
}

// ---------- 2. Reading the bass clef ----------

export const CLEF_LEVELS: { level: DrillLevel; name: string; about: string }[] = [
  { level: 1, name: "על החמשה", about: "מ-סול עד לה" },
  { level: 2, name: "עם קווי עזר", about: "מדו נמוך עד מי גבוה" },
  { level: 3, name: "+ דיאזים ובמולים", about: "עם סימני היתק" },
];

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
export const SOLFEGE: Record<string, string> = { C: "דו", D: "רה", E: "מי", F: "פה", G: "סול", A: "לה", B: "סי" };

export interface StaffNote {
  /** C..B */
  step: string;
  octave: number;
  /** -1, 0, 1 (printed when not 0). */
  alter: number;
}

/** Letters up from C0: the note's line or space on the staff. */
export const diatonic = (n: Pick<StaffNote, "step" | "octave">) => LETTERS.indexOf(n.step) + n.octave * 7;
export const noteName = (n: StaffNote) => n.step + (n.alter > 0 ? "#" : n.alter < 0 ? "b" : "");
export const noteMidi = (n: StaffNote) => (n.octave + 1) * 12 + [0, 2, 4, 5, 7, 9, 11][LETTERS.indexOf(n.step)] + n.alter;

export function clefItems(day: string, level: DrillLevel, count = 10, perItem = 3): StaffNote[][] {
  const r = rng(hash(`clef:${day}:${level}`));
  // G2 (18) .. A3 (26) on the staff; C2 (14) .. E4 (30) with ledger lines.
  const [lo, hi] = level === 1 ? [18, 26] : [14, 30];
  const out: StaffNote[][] = [];
  for (let i = 0; i < count; i++) {
    const notes: StaffNote[] = [];
    while (notes.length < perItem) {
      const d = lo + Math.floor(r() * (hi - lo + 1));
      if (notes.length && Math.abs(diatonic(notes[notes.length - 1]) - d) < 1) continue;
      // At level 2, one note of three is past the staff (where the ledger lines are), so they get practised.
      if (level === 2 && notes.length === perItem - 1 && notes.every((n) => diatonic(n) >= 18 && diatonic(n) <= 26) && d >= 18 && d <= 26) continue;
      const step = LETTERS[d % 7];
      let alter = 0;
      if (level === 3 && r() < 0.45) alter = r() < 0.5 ? 1 : -1;
      // (No E#, B#, Fb, Cb: those are for another day.)
      if ((alter === 1 && (step === "E" || step === "B")) || (alter === -1 && (step === "F" || step === "C"))) alter = 0;
      notes.push({ step, octave: Math.floor(d / 7), alter });
    }
    out.push(notes);
  }
  return out;
}

/** Her answer "F#" for a note: right letter and the right sharp/flat. */
export const clefRight = (n: StaffNote, answer: string) => answer === noteName(n);

// ---------- 3. Scales and modes ----------

export const SCALE_LEVELS: { level: DrillLevel; name: string; about: string; ids: string[] }[] = [
  { level: 1, name: "מז'ור ומינור", about: "מז'ור, מינור טבעי, הרמוני ומלודי", ids: ["ionian", "aeolian", "harmonic", "melodic"] },
  { level: 2, name: "מודוסים", about: "+ דורי, פריגי, לידי, מיקסולידי, לוקרי", ids: ["ionian", "aeolian", "harmonic", "melodic", "dorian", "phrygian", "lydian", "mixolydian", "locrian", "dorian", "mixolydian", "lydian", "phrygian"] },
  { level: 3, name: "מתקדם", about: "+ פנטטוניים, בלוז, פריגי דומיננטי, לידי דומיננטי, אלטרד", ids: ["dorian", "phrygian", "lydian", "mixolydian", "locrian", "harmonic", "melodic", "phrygianDom", "lydianDom", "altered", "majPent", "minPent", "blues", "whole"] },
];

/** How a scale is named in the drill (what she knows it as). */
export function scaleTitle(def: ScaleDef): { he: string; en: string } {
  const NAMES: Record<string, string> = { ionian: "מז'ור", aeolian: "מינור טבעי", harmonic: "מינור הרמוני", melodic: "מינור מלודי" };
  return { he: NAMES[def.id] ?? def.he, en: def.id === "ionian" ? "Major" : def.id === "aeolian" ? "Natural minor" : def.en };
}

export interface ScaleItem {
  def: ScaleDef;
  root: string;
  rootPc: number;
  /** The scale's notes, spelled, from the root. */
  names: string[];
  pcs: number[];
}

export function scaleItems(day: string, level: DrillLevel, count = 10): ScaleItem[] {
  const r = rng(hash(`scales:${day}:${level}`));
  return spread(SCALE_LEVELS[level - 1].ids, count, r, (a, b) => a === b).map((id) => {
    const def = scaleById(id)!;
    const rootPc = Math.floor(r() * 12);
    const { root, notes } = spelledScale(def, rootPc);
    return { def, root, rootPc, names: notes, pcs: def.steps.map((s) => (rootPc + s) % 12) };
  });
}

export interface ScaleCheck {
  ok: boolean;
  wrong: number[];
  missing: number[];
}

/** Right = exactly the scale's notes, in any octave. */
export function checkScale(item: ScaleItem, pressed: number[]): ScaleCheck {
  const keys = [...new Set(pressed)];
  const pcs = new Set(keys.map((k) => k % 12));
  const wrong = keys.filter((k) => !item.pcs.includes(k % 12));
  const missing = item.pcs.filter((pc) => !pcs.has(pc));
  return { ok: keys.length > 0 && !wrong.length && !missing.length, wrong, missing };
}

/** The scale up one octave from the root (from C3 up), and back to the root an octave higher. */
export function scaleRun(item: ScaleItem): number[] {
  const root = 48 + item.rootPc;
  return [...item.def.steps.map((s) => root + s), root + 12];
}
