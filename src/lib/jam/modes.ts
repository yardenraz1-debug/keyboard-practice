// Modes and scales for improvising: the seven modes of the major scale, the jazz modes of melodic minor,
// two from harmonic minor, the pentatonics and blues scale, and the symmetric scales. For each: its steps,
// the note that gives it its colour, its mood, the chord it fits, and the scale it comes from ("D Dorian
// is C major from D"). Which ones fit each kind of chord, best first. No browser code here, so it is
// unit-tested.

import { spell } from "../theory";
import type { Kind } from "./jazzChord";

export type Family = "major" | "melodic" | "harmonic" | "other";

export interface ScaleDef {
  id: string;
  en: string;
  he: string;
  steps: number[];
  family: Family;
  /** Which mode of its parent scale (1 = the parent itself). */
  mode?: number;
  /** The note(s) that give it its colour, in semitones above the root. */
  special: number[];
  mood: string;
  /** A chord it fits (suffix after the root). */
  chord: string;
  /** Major-scale modes from darkest (1) to brightest (7). */
  brightness?: number;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MELODIC = [0, 2, 3, 5, 7, 9, 11];
const HARMONIC = [0, 2, 3, 5, 7, 8, 11];

/** The n-th mode (1-based) of a 7-note scale. */
export function modeOf(parent: number[], n: number): number[] {
  const start = parent[n - 1];
  return parent.map((_, i) => (parent[(i + n - 1) % 7] - start + 12) % 12);
}

export const SCALES: ScaleDef[] = [
  { id: "ionian", en: "Ionian", he: "יוני (מז'ור)", steps: modeOf(MAJOR, 1), family: "major", mode: 1, special: [11], mood: "שמח ויציב: הסולם המז'ורי עצמו", chord: "maj7", brightness: 6 },
  { id: "dorian", en: "Dorian", he: "דורי", steps: modeOf(MAJOR, 2), family: "major", mode: 2, special: [9], mood: "מינורי אבל בהיר, הצליל הכי ג'אזי למינור", chord: "m7", brightness: 4 },
  { id: "phrygian", en: "Phrygian", he: "פריגי", steps: modeOf(MAJOR, 3), family: "major", mode: 3, special: [1], mood: "כהה, ספרדי", chord: "m7", brightness: 2 },
  { id: "lydian", en: "Lydian", he: "לידי", steps: modeOf(MAJOR, 4), family: "major", mode: 4, special: [6], mood: "חלומי ומרחף, מז'ור עם #4", chord: "maj7#11", brightness: 7 },
  { id: "mixolydian", en: "Mixolydian", he: "מיקסולידי", steps: modeOf(MAJOR, 5), family: "major", mode: 5, special: [10], mood: "מז'ור עם ספטימה קטנה: בלוזי, של אקורד דומיננטי", chord: "7", brightness: 5 },
  { id: "aeolian", en: "Aeolian", he: "איאולי (מינור טבעי)", steps: modeOf(MAJOR, 6), family: "major", mode: 6, special: [8], mood: "עצוב ורך: המינור הטבעי", chord: "m7", brightness: 3 },
  { id: "locrian", en: "Locrian", he: "לוקרי", steps: modeOf(MAJOR, 7), family: "major", mode: 7, special: [6], mood: "לא יציב ומתוח, עם קווינטה מוקטנת", chord: "m7b5", brightness: 1 },

  { id: "melodic", en: "Melodic minor", he: "מינור מלודי", steps: modeOf(MELODIC, 1), family: "melodic", mode: 1, special: [11], mood: "מינור עם 6 ו-7 גדולות: מודרני ומתוחכם", chord: "mMaj7" },
  { id: "dorianb2", en: "Dorian b2", he: "דורי b2", steps: modeOf(MELODIC, 2), family: "melodic", mode: 2, special: [1], mood: "דורי עם חצי טון בהתחלה, מסתורי", chord: "7sus4" },
  { id: "lydianAug", en: "Lydian augmented", he: "לידי מוגדל", steps: modeOf(MELODIC, 3), family: "melodic", mode: 3, special: [8], mood: "לידי עם קווינטה מוגדלת, נוצץ", chord: "maj7#5" },
  { id: "lydianDom", en: "Lydian dominant", he: "לידי דומיננטי", steps: modeOf(MELODIC, 4), family: "melodic", mode: 4, special: [6], mood: "מיקסולידי עם #11: דומיננטי בהיר", chord: "7#11" },
  { id: "mixob6", en: "Mixolydian b6", he: "מיקסולידי b6", steps: modeOf(MELODIC, 5), family: "melodic", mode: 5, special: [8], mood: "דומיננטי שנוטה למינור", chord: "7b13" },
  { id: "locrian2", en: "Locrian #2", he: "לוקרי #2", steps: modeOf(MELODIC, 6), family: "melodic", mode: 6, special: [2], mood: "לוקרי רך יותר, עם 9 טבעית", chord: "m7b5" },
  { id: "altered", en: "Altered", he: "אלטרד", steps: modeOf(MELODIC, 7), family: "melodic", mode: 7, special: [1, 3, 6, 8], mood: "הכי מתוח שיש, ונפתר חזק לאקורד הבא", chord: "7alt" },

  { id: "harmonic", en: "Harmonic minor", he: "מינור הרמוני", steps: modeOf(HARMONIC, 1), family: "harmonic", mode: 1, special: [8, 11], mood: "מזרחי ודרמטי, עם קפיצה של טון וחצי", chord: "mMaj7" },
  { id: "phrygianDom", en: "Phrygian dominant", he: "פריגי דומיננטי", steps: modeOf(HARMONIC, 5), family: "harmonic", mode: 5, special: [1, 4], mood: "מזרחי, פלמנקו: הדומיננטה של מינור", chord: "7b9" },

  { id: "majPent", en: "Major pentatonic", he: "פנטטוני מז'ורי", steps: [0, 2, 4, 7, 9], family: "other", special: [], mood: "5 צלילים בלי אף צליל בעייתי: פשוט ובטוח", chord: "6" },
  { id: "minPent", en: "Minor pentatonic", he: "פנטטוני מינורי", steps: [0, 3, 5, 7, 10], family: "other", special: [], mood: "5 צלילים, הכי קל לשירה ולאלתור", chord: "m7" },
  { id: "blues", en: "Blues", he: "סולם הבלוז", steps: [0, 3, 5, 6, 7, 10], family: "other", special: [6], mood: "פנטטוני מינורי עם ה'בלו נוט' (קווינטה מוקטנת)", chord: "7" },
  { id: "hwDim", en: "Half-whole diminished", he: "מוקטן חצי-שלם", steps: [0, 1, 3, 4, 6, 7, 9, 10], family: "other", special: [1, 3], mood: "סימטרי: חצי טון, טון, וחוזר. לדומיננט עם b9", chord: "7b9" },
  { id: "whDim", en: "Whole-half diminished", he: "מוקטן שלם-חצי", steps: [0, 2, 3, 5, 6, 8, 9, 11], family: "other", special: [], mood: "סימטרי: טון, חצי טון, וחוזר. לאקורד מוקטן", chord: "dim7" },
  { id: "whole", en: "Whole tone", he: "טונים שלמים", steps: [0, 2, 4, 6, 8, 10], family: "other", special: [6, 8], mood: "רק טונים שלמים: מרחף, בלי כיוון", chord: "7#5" },
];

export const scaleById = (id: string) => SCALES.find((s) => s.id === id);

/** Scales that fit each kind of chord, best first. */
export const OPTIONS: Record<Kind, string[]> = {
  maj: ["ionian", "lydian", "majPent"],
  maj6: ["ionian", "lydian", "majPent"],
  min: ["dorian", "aeolian", "phrygian", "minPent", "blues"],
  min6: ["dorian", "melodic", "minPent"],
  minMaj: ["melodic", "harmonic"],
  dom: ["mixolydian", "lydianDom", "blues", "majPent", "hwDim", "altered"],
  "dom#11": ["lydianDom", "mixolydian", "whole"],
  domB9: ["hwDim", "phrygianDom", "altered", "mixob6"],
  domAlt: ["altered", "hwDim", "whole"],
  sus: ["mixolydian", "dorianb2", "majPent"],
  half: ["locrian", "locrian2"],
  dim: ["whDim"],
  aug: ["whole", "lydianAug"],
};

/** The scale options for a chord: the one the chord asks for first (C maj7#11 asks for Lydian). */
export function scaleOptions(kind: Kind, own: number[]): ScaleDef[] {
  const list = OPTIONS[kind].map((id) => scaleById(id)!).filter(Boolean);
  const i = list.findIndex((s) => s.steps.join() === own.join());
  if (i > 0) list.unshift(...list.splice(i, 1));
  return list;
}

const ROOT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const ugly = (n: string) => /##|bb|E#|B#|Cb|Fb/.test(n);

/** The scale it comes from: D Dorian -> C major (the same notes from another start). */
export function parentOf(def: ScaleDef, rootPc: number): { name: string; family: "major" | "melodic" | "harmonic" } | null {
  if (def.family === "other" || !def.mode || def.mode === 1) return null;
  const parent = def.family === "major" ? MAJOR : def.family === "melodic" ? MELODIC : HARMONIC;
  const pc = (((rootPc - parent[def.mode - 1]) % 12) + 12) % 12;
  return { name: ROOT_NAMES[pc], family: def.family };
}

export const FAMILY_HE = { major: "מז'ור", melodic: "מינור מלודי", harmonic: "מינור הרמוני" } as const;

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** The scale's notes spelled from a root (one letter per step for 7-note scales). */
export function scaleNotes(def: ScaleDef, root: string): string[] {
  const rootPc = ROOT_NAMES.indexOf(root) >= 0 ? ROOT_NAMES.indexOf(root) : SHARP_NAMES.indexOf(root) >= 0 ? SHARP_NAMES.indexOf(root) : 0;
  const names = root.includes("#") ? SHARP_NAMES : ROOT_NAMES;
  return def.steps.map((s, i) => {
    if (def.steps.length !== 7) return names[(rootPc + s) % 12];
    const n = spell(root, i + 1, s);
    return /##|bb/.test(n) ? names[(rootPc + s) % 12] : n;
  });
}

/**
 * The clearest way to write a scale on a pitch class: Db Dorian has Fb and Cb, so it is shown as C# Dorian.
 * Returns the root name and the notes.
 */
export function spelledScale(def: ScaleDef, rootPc: number): { root: string; notes: string[] } {
  const pc = ((rootPc % 12) + 12) % 12;
  const options = [...new Set([ROOT_NAMES[pc], SHARP_NAMES[pc], ...(pc === 6 ? ["Gb"] : []), ...(pc === 11 ? ["B"] : [])])];
  let best = { root: options[0], notes: scaleNotes(def, options[0]), score: Infinity };
  for (const root of options) {
    const notes = scaleNotes(def, root);
    const score = notes.reduce((n, x) => n + (ugly(x) ? 10 : 0) + (x.length - 1), 0) + (root.length - 1) * 0.5;
    if (score < best.score) best = { root, notes, score };
  }
  return { root: best.root, notes: best.notes };
}

/** Scale degrees as numbers with flats and sharps: Dorian -> 1 2 b3 4 5 6 b7. */
export function formula(def: ScaleDef): string[] {
  const NAMES: Record<number, string> = { 0: "1", 1: "b2", 2: "2", 3: "b3", 4: "3", 5: "4", 6: "b5", 7: "5", 8: "b6", 9: "6", 10: "b7", 11: "7" };
  return def.steps.map((s, i) => {
    if (def.steps.length !== 7) return NAMES[s];
    // Seven-note scales: one number per step (Lydian has #4, not b5).
    const natural = MAJOR[i];
    const d = s - natural;
    return (d < 0 ? "b".repeat(-d) : "#".repeat(d)) + String(i + 1);
  });
}
