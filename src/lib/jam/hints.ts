// Improvisation hints for a chord: which notes are its chord tones, which are its guide tones (3rd and 7th),
// which add colour, and which to lean on less; how the guide tones move to the next chord; and which key
// suits her vocal range. No browser code here, so it is unit-tested.

import { spell } from "../theory";
import { tuneKey, type Tune } from "./chart";
import type { JazzChord, Kind } from "./jazzChord";

export type Role = "root" | "guide" | "chord" | "color" | "avoid" | "out";

/**
 * A note that clashes when held over the chord (fine in passing): a scale note a half step above a chord
 * tone (the 4th over a major chord, the b6 in Aeolian, the b2 in Phrygian and Locrian). Over dominant
 * chords b9 and b13 are wanted tensions, so only the 4th counts; over sus chords, the 3rd.
 */
function isAvoid(kind: Kind, tones: number[], s: number): boolean {
  if (kind === "sus") return s === 4;
  if (kind.startsWith("dom")) return s === 5 && tones.includes(4);
  return tones.includes((s + 11) % 12);
}

/** Role of a note (semitones above the chord's root) over the chord, with the scale she chose (or the chord's own). */
export function roleOf(jc: JazzChord, semis: number, scale: number[] = jc.scale): Role {
  const s = ((semis % 12) + 12) % 12;
  if (s === 0) return "root";
  if (jc.guide.includes(s)) return "guide";
  if (jc.tones.includes(s)) return "chord";
  if (!scale.includes(s)) return "out";
  return isAvoid(jc.kind, jc.tones, s) ? "avoid" : "color";
}

/** Name of a note's place in the chord: "3", "b7", "9", "#11"... */
export function degreeOf(jc: JazzChord, semis: number): string {
  const s = ((semis % 12) + 12) % 12;
  const minor = jc.tones.includes(3);
  const dom = jc.kind.startsWith("dom");
  switch (s) {
    case 0:
      return "1";
    case 1:
      return "b9";
    case 2:
      return "9";
    case 3:
      return minor ? "b3" : "#9";
    case 4:
      return "3";
    case 5:
      return jc.kind === "sus" ? "4" : "11";
    case 6:
      return jc.kind === "half" || jc.kind === "dim" ? "b5" : "#11";
    case 7:
      return "5";
    case 8:
      return jc.kind === "aug" || jc.kind === "domAlt" ? (jc.tones.includes(8) ? "#5" : "b13") : "b13";
    case 9:
      return jc.kind === "dim" ? "bb7" : jc.kind === "maj6" || jc.kind === "min6" ? "6" : "13";
    case 10:
      return dom || jc.tones.includes(10) ? "b7" : "#13";
    default:
      return "7";
  }
}

// Which letter step each degree name is written on above the root.
const STEP: Record<string, number> = { "1": 1, b9: 2, "9": 2, b3: 3, "#9": 2, "3": 3, "4": 4, "11": 4, "#11": 4, b5: 5, "5": 5, "#5": 5, b13: 6, "6": 6, "13": 6, bb7: 7, b7: 7, "#13": 6, "7": 7 };

/** The note's name spelled for the chord ("F#" over D7, "Gb" over Ebm7). */
export function noteName(jc: JazzChord, semis: number): string {
  const s = ((semis % 12) + 12) % 12;
  const name = spell(jc.rootName, STEP[degreeOf(jc, s)] ?? 1, s);
  if (/##|bb|E#|B#|Cb|Fb/.test(name)) return ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"][(jc.root + s) % 12];
  return name;
}

export interface HintNote {
  semis: number;
  pc: number;
  name: string;
  degree: string;
  role: Role;
}

/** Every note of the chord and the scale (the chord's own, or one she chose), with its role. */
export function chordHints(jc: JazzChord, scale: number[] = jc.scale): HintNote[] {
  const out: HintNote[] = [];
  for (let s = 0; s < 12; s++) {
    const role = roleOf(jc, s, scale);
    if (role === "out") continue;
    out.push({ semis: s, pc: (jc.root + s) % 12, name: noteName(jc, s), degree: degreeOf(jc, s), role });
  }
  return out;
}

export interface GuideMove {
  from: string;
  to: string;
  semis: number;
  toDegree: string;
}

/**
 * How the two guide-tone lines move to the next chord, each by the smallest step: from Dm7 to G7, F stays
 * F and C goes down to B. Singing these is the classic way to "hear the changes".
 */
export function guideMoves(from: JazzChord, to: JazzChord): GuideMove[] {
  const move = (g: number, h: number): GuideMove => {
    const a = (from.root + g) % 12;
    const b = (to.root + h) % 12;
    let d = (b - a + 12) % 12;
    if (d > 6) d -= 12;
    return { from: noteName(from, g), to: noteName(to, h), semis: d, toDegree: degreeOf(to, h) };
  };
  const [g0, g1] = from.guide;
  const [h0, h1] = to.guide;
  const straight = [move(g0, h0), move(g1, h1)];
  const crossed = [move(g0, h1), move(g1, h0)];
  const cost = (ms: GuideMove[]) => ms.reduce((n, m) => n + Math.abs(m.semis), 0);
  return (cost(crossed) < cost(straight) ? crossed : straight).sort((a, b) => Math.abs(b.semis) - Math.abs(a.semis));
}

/** About where the tunes' melodies sit around the tonic (a 5th below to a 6th above), as there are no melodies here. */
export const TYPICAL_RANGE: [number, number] = [-5, 9];

/**
 * The key change (in semitones, -6..+5) that fits a tune best in a vocal range: the tune's usual span
 * inside her range and centred in it, with small changes preferred.
 */
export function suggestSteps(tune: Tune, low: number, high: number): { steps: number; fits: boolean } {
  const tonic = tuneKey(tune).tonic;
  const [lo, hi] = TYPICAL_RANGE;
  const center = (low + high) / 2;
  let best = { steps: 0, fits: false, cost: Infinity };
  for (let steps = -6; steps <= 5; steps++) {
    const pc = (((tonic + steps) % 12) + 12) % 12;
    // The tonic in the octave that centres the tune's span in her range.
    let t = pc;
    let bestT = t;
    for (; t < 100; t += 12) if (Math.abs(t + (lo + hi) / 2 - center) < Math.abs(bestT + (lo + hi) / 2 - center)) bestT = t;
    const over = Math.max(0, low - (bestT + lo)) + Math.max(0, bestT + hi - high);
    const cost = over * 10 + Math.abs(bestT + (lo + hi) / 2 - center) + Math.abs(steps) * 0.3;
    if (cost < best.cost) best = { steps, fits: over === 0, cost };
  }
  return { steps: best.steps, fits: best.fits };
}

export const ROLE_HE: Record<Role, string> = {
  root: "שורש",
  guide: "צליל מנחה",
  chord: "צליל האקורד",
  color: "צבע",
  avoid: "להיזהר",
  out: "מחוץ לסולם",
};
