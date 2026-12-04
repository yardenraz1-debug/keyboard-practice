// Jazz chord symbols for the band and the improvisation hints: what kind of chord it is, its chord tones,
// the scale that fits it, and the piano's rootless voicings (the way jazz pianists play over a bass player).
// No browser code here, so it is unit-tested.

import { parseChord, pitchClass } from "../chords";

export type Kind = "maj" | "maj6" | "min" | "min6" | "minMaj" | "dom" | "dom#11" | "domB9" | "domAlt" | "sus" | "half" | "dim" | "aug";

export interface JazzChord {
  symbol: string;
  root: number; // pitch class
  rootName: string;
  bass: number | null;
  kind: Kind;
  /** Chord tones in semitones above the root (root, 3rd, 5th, 7th or 6th). */
  tones: number[];
  /** The 3rd and the 7th (or 6th): the notes that say which chord it is. */
  guide: number[];
  /** The scale that fits, in semitones above the root. */
  scale: number[];
  scaleName: { en: string; he: string };
  /** Rootless piano voicings, A form (3rd at the bottom) and B form (7th at the bottom). */
  voicings: [number[], number[]];
}

const SCALES = {
  ionian: { s: [0, 2, 4, 5, 7, 9, 11], en: "Ionian (major)", he: "מז'ור" },
  lydian: { s: [0, 2, 4, 6, 7, 9, 11], en: "Lydian", he: "לידי" },
  dorian: { s: [0, 2, 3, 5, 7, 9, 10], en: "Dorian", he: "דורי" },
  melodic: { s: [0, 2, 3, 5, 7, 9, 11], en: "Melodic minor", he: "מינור מלודי" },
  mixo: { s: [0, 2, 4, 5, 7, 9, 10], en: "Mixolydian", he: "מיקסולידי" },
  lydDom: { s: [0, 2, 4, 6, 7, 9, 10], en: "Lydian dominant", he: "לידי דומיננטי" },
  hwDim: { s: [0, 1, 3, 4, 6, 7, 9, 10], en: "Half-whole diminished", he: "מוקטן חצי-שלם" },
  altered: { s: [0, 1, 3, 4, 6, 8, 10], en: "Altered", he: "אלטרד" },
  locrian: { s: [0, 1, 3, 5, 6, 8, 10], en: "Locrian", he: "לוקרי" },
  whDim: { s: [0, 2, 3, 5, 6, 8, 9, 11], en: "Whole-half diminished", he: "מוקטן שלם-חצי" },
  whole: { s: [0, 2, 4, 6, 8, 10], en: "Whole tone", he: "טונים שלמים" },
};
type ScaleId = keyof typeof SCALES;

const SHAPES: Record<Kind, { tones: number[]; guide: number[]; scale: ScaleId; a: number[]; b: number[] }> = {
  maj: { tones: [0, 4, 7, 11], guide: [4, 11], scale: "ionian", a: [4, 7, 11, 14], b: [11, 14, 16, 19] },
  maj6: { tones: [0, 4, 7, 9], guide: [4, 9], scale: "ionian", a: [4, 7, 9, 14], b: [9, 14, 16, 19] },
  min: { tones: [0, 3, 7, 10], guide: [3, 10], scale: "dorian", a: [3, 7, 10, 14], b: [10, 14, 15, 19] },
  min6: { tones: [0, 3, 7, 9], guide: [3, 9], scale: "dorian", a: [3, 7, 9, 14], b: [9, 14, 15, 19] },
  minMaj: { tones: [0, 3, 7, 11], guide: [3, 11], scale: "melodic", a: [3, 7, 11, 14], b: [11, 14, 15, 19] },
  dom: { tones: [0, 4, 7, 10], guide: [4, 10], scale: "mixo", a: [4, 9, 10, 14], b: [10, 14, 16, 21] },
  "dom#11": { tones: [0, 4, 7, 10], guide: [4, 10], scale: "lydDom", a: [4, 6, 10, 14], b: [10, 14, 16, 18] },
  domB9: { tones: [0, 4, 7, 10], guide: [4, 10], scale: "hwDim", a: [4, 9, 10, 13], b: [10, 13, 16, 21] },
  domAlt: { tones: [0, 4, 8, 10], guide: [4, 10], scale: "altered", a: [4, 8, 10, 15], b: [10, 15, 16, 20] },
  sus: { tones: [0, 5, 7, 10], guide: [5, 10], scale: "mixo", a: [5, 7, 10, 14], b: [10, 14, 17, 19] },
  half: { tones: [0, 3, 6, 10], guide: [3, 10], scale: "locrian", a: [3, 6, 10, 12], b: [10, 12, 15, 18] },
  dim: { tones: [0, 3, 6, 9], guide: [3, 9], scale: "whDim", a: [3, 6, 9, 12], b: [9, 12, 15, 18] },
  aug: { tones: [0, 4, 8], guide: [4, 8], scale: "whole", a: [4, 8, 12, 16], b: [8, 12, 16, 20] },
};

const MINORISH: Kind[] = ["min", "min6", "minMaj", "half"];

/** What kind of chord a quality is ("m7b5" -> half-diminished, "7alt" -> altered dominant). */
export function chordKind(quality: string): Kind {
  const q = quality.replace(/\s/g, "");
  if (/^(m7b5|ø|-7b5|min7b5|mi7b5)/.test(q)) return "half";
  if (/^(dim|°|o7)/.test(q)) return "dim";
  if (/^(m|min|mi|-)\(?(maj|M|Δ)/.test(q)) return "minMaj";
  if (/^(m|min|mi|-)(?!aj)/.test(q)) return /^(m|min|mi|-)6/.test(q) ? "min6" : "min";
  if (/sus/.test(q)) return "sus";
  if (/^(aug|\+)$/.test(q) || /^(aug|\+)$/.test(q.replace(/5$/, ""))) return "aug";
  if (/^(maj|M|Δ|ma)/.test(q)) return "maj";
  if (/^(7|9|11|13|aug7|\+7|7\+)/.test(q)) {
    if (/alt|#9|b13|#5|\+5|aug|\+/.test(q)) return "domAlt";
    if (/b9/.test(q)) return "domB9";
    if (/#11|b5/.test(q)) return "dom#11";
    return "dom";
  }
  if (/^(6|69|6\/9|add9|2|5)?$/.test(q)) return "maj6";
  return "maj";
}

/**
 * A chord symbol, read the jazz way. `next` is the chord after it: a plain dominant 7th going to a minor
 * chord gets the darker b9 sound (as in a minor ii-V-i).
 */
export function jazzChord(symbol: string, next?: string | null): JazzChord | null {
  const c = parseChord(symbol);
  if (!c) return null;
  let kind = chordKind(c.quality);
  const root = pitchClass(c.root);
  if (kind === "dom" && next && !/9|13/.test(c.quality)) {
    const n = parseChord(next);
    if (n && (pitchClass(n.root) - root + 12) % 12 === 5 && MINORISH.includes(chordKind(n.quality))) kind = "domB9";
  }
  const shape = SHAPES[kind];
  const sc = SCALES[shape.scale];
  let scale = sc.s;
  let scaleName = { en: sc.en, he: sc.he };
  if (kind === "maj" && /#11/.test(c.quality)) {
    scale = SCALES.lydian.s;
    scaleName = { en: SCALES.lydian.en, he: SCALES.lydian.he };
  }
  return {
    symbol,
    root,
    rootName: c.root,
    bass: c.bass ? pitchClass(c.bass) : null,
    kind,
    tones: shape.tones,
    guide: shape.guide,
    scale,
    scaleName,
    voicings: [shape.a, shape.b],
  };
}
