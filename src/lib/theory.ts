// Chord theory for the chord tools: chord types, note spelling, interval names in Hebrew, naming the chord
// under a set of pressed keys (every possible root and bass), and every way to play a chord with fingering.
// No browser or server code here, so it is unit-tested.

// ---------- notes ----------

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const SOLFEGE: Record<string, string> = { C: "דו", D: "רה", E: "מי", F: "פה", G: "סול", A: "לה", B: "סי" };

/** Root names offered for each pitch class (sharp and flat spellings where both are common). */
export const ROOTS: { pc: number; names: string[] }[] = [
  { pc: 0, names: ["C"] },
  { pc: 1, names: ["C#", "Db"] },
  { pc: 2, names: ["D"] },
  { pc: 3, names: ["Eb", "D#"] },
  { pc: 4, names: ["E"] },
  { pc: 5, names: ["F"] },
  { pc: 6, names: ["F#", "Gb"] },
  { pc: 7, names: ["G"] },
  { pc: 8, names: ["Ab", "G#"] },
  { pc: 9, names: ["A"] },
  { pc: 10, names: ["Bb", "A#"] },
  { pc: 11, names: ["B"] },
];

/** Usual name of a root for a chord quality (minor chords prefer C#m, G#m; others Db, Ab). */
export function rootName(pc: number, minor = false): string {
  const p = ((pc % 12) + 12) % 12;
  if (minor && (p === 1 || p === 8 || p === 6)) return ["C#", "G#", "F#"][[1, 8, 6].indexOf(p)];
  return ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"][p];
}

export function pcOf(name: string): number {
  const m = name.match(/^([A-G])(#{1,2}|b{1,2})?$/);
  if (!m) return NaN;
  const base = LETTER_PC[LETTERS.indexOf(m[1] as (typeof LETTERS)[number])];
  const acc = !m[2] ? 0 : m[2][0] === "#" ? m[2].length : -m[2].length;
  return (((base + acc) % 12) + 12) % 12;
}

/** The note `degree` steps above a root (1 = the root itself) that is `semis` semitones up, spelled properly: Cdim -> C Eb Gb. */
export function spell(root: string, degree: number, semis: number): string {
  const li = LETTERS.indexOf(root[0] as (typeof LETTERS)[number]);
  const letter = LETTERS[(li + degree - 1) % 7];
  const natural = LETTER_PC[LETTERS.indexOf(letter)];
  const want = (((pcOf(root) + semis) % 12) + 12) % 12;
  const diff = ((want - natural + 18) % 12) - 6; // -2..+2
  return letter + (diff > 0 ? "#".repeat(diff) : "b".repeat(-diff));
}

/** "C#" -> "דו#", "Bb" -> "סי♭". */
export function solfege(name: string): string {
  return SOLFEGE[name[0]] + name.slice(1).replace(/b/g, "♭");
}

/** MIDI number -> a name with octave (sharp spelling), for keys that aren't part of a chord: 61 -> "C#4". */
export function midiName(m: number, flats = false): string {
  const names = flats ? ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] : ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return names[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
}

// ---------- intervals ----------

/** Name of an interval by its size in semitones (no spelling): 7 -> "קווינטה זכה", 16 -> "טרצה גדולה + אוקטבה". */
export function intervalName(semis: number): string {
  const base = [
    "פרימה (אוניסון)",
    "סקונדה קטנה",
    "סקונדה גדולה",
    "טרצה קטנה",
    "טרצה גדולה",
    "קוורטה זכה",
    "טריטון",
    "קווינטה זכה",
    "סקסטה קטנה",
    "סקסטה גדולה",
    "ספטימה קטנה",
    "ספטימה גדולה",
  ];
  const s = Math.abs(semis);
  if (s === 0) return base[0];
  if (s % 12 === 0) return s === 12 ? "אוקטבה" : `${s / 12} אוקטבות`;
  const oct = Math.floor(s / 12);
  return base[s % 12] + (oct === 0 ? "" : oct === 1 ? " + אוקטבה" : ` + ${oct} אוקטבות`);
}

/** Name of a chord degree (what a note is in the chord), by degree and size: (5, 6) -> "קווינטה מוקטנת". */
export function degreeName(degree: number, semis: number): string {
  const s = ((semis % 12) + 12) % 12;
  switch (degree) {
    case 1:
      return "שורש (פרימה)";
    case 2:
      return s === 1 ? "סקונדה קטנה" : s === 3 ? "סקונדה מוגדלת" : "סקונדה גדולה";
    case 3:
      return s === 3 ? "טרצה קטנה" : s === 2 ? "טרצה מוקטנת" : s === 5 ? "טרצה מוגדלת" : "טרצה גדולה";
    case 4:
      return s === 6 ? "קוורטה מוגדלת" : s === 4 ? "קוורטה מוקטנת" : "קוורטה זכה";
    case 5:
      return s === 6 ? "קווינטה מוקטנת" : s === 8 ? "קווינטה מוגדלת" : "קווינטה זכה";
    case 6:
      return s === 8 ? "סקסטה קטנה" : "סקסטה גדולה";
    case 7:
      return s === 11 ? "ספטימה גדולה" : s === 9 ? "ספטימה מוקטנת" : "ספטימה קטנה";
    case 9:
      return s === 1 ? "נונה קטנה (9♭)" : s === 3 ? "נונה מוגדלת (9#)" : "נונה (9)";
    case 11:
      return s === 6 ? "אונדצימה מוגדלת (11#)" : "אונדצימה (11)";
    case 13:
      return s === 8 ? "טרצדצימה קטנה (13♭)" : "טרצדצימה (13)";
    default:
      return intervalName(semis);
  }
}

// ---------- chord types ----------

export interface ChordTone {
  semis: number; // above the root (9ths as 14)
  degree: number;
}

export interface ChordType {
  id: string;
  /** What goes after the root: "", "m", "maj7"... */
  suffix: string;
  /** Hebrew name. */
  he: string;
  tones: ChordTone[];
  /** Short note on the sound, for the builder. */
  feel?: string;
  /** Common types first in pickers. */
  common?: boolean;
}

const t = (semis: number, degree: number): ChordTone => ({ semis, degree });
const R = t(0, 1);
const M3 = t(4, 3);
const m3 = t(3, 3);
const P5 = t(7, 5);

export const CHORD_TYPES: ChordType[] = [
  { id: "maj", suffix: "", he: "מז'ור", tones: [R, M3, P5], feel: "שמח, יציב", common: true },
  { id: "min", suffix: "m", he: "מינור", tones: [R, m3, P5], feel: "עצוב, רך", common: true },
  { id: "dim", suffix: "dim", he: "מוקטן", tones: [R, m3, t(6, 5)], feel: "מתוח, לא יציב", common: true },
  { id: "aug", suffix: "aug", he: "מוגדל", tones: [R, M3, t(8, 5)], feel: "מרחף, חלומי", common: true },
  { id: "sus2", suffix: "sus2", he: "sus2 (סקונדה במקום טרצה)", tones: [R, t(2, 2), P5], feel: "פתוח, לא מז'ור ולא מינור", common: true },
  { id: "sus4", suffix: "sus4", he: "sus4 (קוורטה במקום טרצה)", tones: [R, t(5, 4), P5], feel: "מחכה להיפתר לטרצה", common: true },
  { id: "7", suffix: "7", he: "ספטאקורד דומיננטי", tones: [R, M3, P5, t(10, 7)], feel: "מושך הביתה, מתח", common: true },
  { id: "maj7", suffix: "maj7", he: "מז'ור 7", tones: [R, M3, P5, t(11, 7)], feel: "רך, ג'אזי", common: true },
  { id: "m7", suffix: "m7", he: "מינור 7", tones: [R, m3, P5, t(10, 7)], feel: "רך, נוגה", common: true },
  { id: "6", suffix: "6", he: "מז'ור 6", tones: [R, M3, P5, t(9, 6)], feel: "חמים, רטרו" },
  { id: "m6", suffix: "m6", he: "מינור 6", tones: [R, m3, P5, t(9, 6)] },
  { id: "add9", suffix: "add9", he: "add9 (מז'ור עם נונה)", tones: [R, M3, P5, t(14, 9)], feel: "בהיר, פופי" },
  { id: "madd9", suffix: "madd9", he: "מינור add9", tones: [R, m3, P5, t(14, 9)] },
  { id: "m7b5", suffix: "m7b5", he: "חצי מוקטן (ø)", tones: [R, m3, t(6, 5), t(10, 7)], feel: "מתוח, מוביל לדומיננטה" },
  { id: "dim7", suffix: "dim7", he: "מוקטן 7", tones: [R, m3, t(6, 5), t(9, 7)], feel: "מתח חזק, דרמטי" },
  { id: "mMaj7", suffix: "mMaj7", he: "מינור-מז'ור 7", tones: [R, m3, P5, t(11, 7)], feel: "מסתורי" },
  { id: "7sus4", suffix: "7sus4", he: "ספטאקורד sus4", tones: [R, t(5, 4), P5, t(10, 7)] },
  { id: "aug7", suffix: "7#5", he: "דומיננטי עם קווינטה מוגדלת", tones: [R, M3, t(8, 5), t(10, 7)] },
  { id: "7b5", suffix: "7b5", he: "דומיננטי עם קווינטה מוקטנת", tones: [R, M3, t(6, 5), t(10, 7)] },
  { id: "9", suffix: "9", he: "נונאקורד דומיננטי", tones: [R, M3, P5, t(10, 7), t(14, 9)] },
  { id: "maj9", suffix: "maj9", he: "מז'ור 9", tones: [R, M3, P5, t(11, 7), t(14, 9)] },
  { id: "m9", suffix: "m9", he: "מינור 9", tones: [R, m3, P5, t(10, 7), t(14, 9)] },
  { id: "5", suffix: "5", he: "אקורד כוח (בלי טרצה)", tones: [R, P5], feel: "חזק, ניטרלי" },
];

export const chordType = (id: string) => CHORD_TYPES.find((c) => c.id === id);

/** The chord's notes spelled from a root name: ("A", m7) -> ["A","C","E","G"]. */
export function chordNotes(root: string, type: ChordType): string[] {
  return type.tones.map((x) => spell(root, x.degree, x.semis));
}

// ---------- naming pressed keys ----------

export interface ChordMatch {
  name: string; // "Am7/C"
  root: string;
  rootPc: number;
  type: ChordType;
  bass: string;
  /** Hebrew: "לה מינור 7, היפוך ראשון". */
  description: string;
  inversion: string;
  /** Notes of the chord that weren't pressed (an omitted fifth). */
  missing: string[];
  /** The bass isn't a chord note (a slash chord like C/D). */
  slash: boolean;
  score: number;
}

function inversionName(degree: number | null, semis: number): string {
  if (degree === null) return "בס זר (אקורד עם בס אחר)";
  if (degree === 1) return "מצב יסודי";
  if (degree === 3 || degree === 2 || degree === 4) return degree === 3 ? "היפוך ראשון" : `היפוך ראשון (${degreeName(degree, semis)} בבס)`;
  if (degree === 5) return "היפוך שני";
  if (degree === 7 || degree === 6) return degree === 7 ? "היפוך שלישי" : "היפוך שלישי (סקסטה בבס)";
  return `${degreeName(degree, semis)} בבס`;
}

/**
 * Every chord the pressed keys can be: each pressed note as a possible root, exact matches first and the
 * bass note as root first (C E G A = C6, or Am7/C). Also chords missing their fifth, and slash chords.
 */
export function identifyChord(midis: number[]): ChordMatch[] {
  const notes = [...new Set(midis)].sort((a, b) => a - b);
  if (notes.length < 2) return [];
  const pcs = [...new Set(notes.map((m) => m % 12))];
  const bassPc = notes[0] % 12;
  const out: ChordMatch[] = [];

  const consider = (rootPc: number, set: number[], slash: boolean) => {
    const rel = new Set(set.map((pc) => (((pc - rootPc) % 12) + 12) % 12));
    CHORD_TYPES.forEach((type, rank) => {
      const tset = new Set(type.tones.map((x) => x.semis % 12));
      const exact = rel.size === tset.size && [...rel].every((x) => tset.has(x));
      // Without the fifth (common for 7th and 9th chords): everything else there.
      const no5 = !exact && type.tones.length >= 4 && tset.has(7) && rel.size === tset.size - 1 && !rel.has(7) && [...rel].every((x) => tset.has(x));
      if (!exact && !no5) return;
      const minor = type.tones.some((x) => x.degree === 3 && x.semis === 3);
      const root = rootName(rootPc, minor);
      const bassTone = type.tones.find((x) => x.semis % 12 === (((bassPc - rootPc) % 12) + 12) % 12);
      const bass = slash || !bassTone ? rootName(bassPc) : spell(root, bassTone.degree, bassTone.semis);
      const inversion = inversionName(slash ? null : (bassTone?.degree ?? null), bassTone?.semis ?? 0);
      const isRootPos = !slash && bassTone?.degree === 1;
      const name = root + type.suffix + (isRootPos ? "" : `/${bass}`);
      const missing = no5 ? [spell(root, 5, 7)] : [];
      let score = rank * 0.05 + (type.tones.length > 4 ? 0.3 : 0);
      if (!isRootPos) score += 1 + (bassTone?.degree === 3 ? 0 : bassTone?.degree === 5 ? 0.2 : 0.4);
      if (no5) score += 2;
      if (slash) score += 3;
      out.push({
        name,
        root,
        rootPc,
        type,
        bass,
        description: `${solfege(root)} ${type.he}${isRootPos ? "" : `, ${inversion}`}${no5 ? ", בלי קווינטה" : ""}`,
        inversion,
        missing,
        slash,
        score,
      });
    });
  };

  for (const r of pcs) consider(r, pcs, false);
  // Slash chords: the notes above the bass make a chord of their own (C/D = D under a C triad).
  if (pcs.length >= 4) {
    const upper = [...new Set(notes.slice(1).map((m) => m % 12))].filter((pc) => pc !== bassPc);
    for (const r of upper) consider(r, upper, true);
  }

  const seen = new Set<string>();
  return out
    .sort((a, b) => a.score - b.score)
    .filter((m) => (seen.has(m.name) ? false : (seen.add(m.name), true)))
    .slice(0, 8);
}

/** What each pressed note is in a chord, and how far it is from the bass (bottom to top). */
export function noteRoles(midis: number[], match: ChordMatch): { midi: number; name: string; role: string; fromBass: string; semisFromBass: number }[] {
  const notes = [...new Set(midis)].sort((a, b) => a - b);
  const bass = notes[0];
  return notes.map((m) => {
    const rel = (((m - match.rootPc) % 12) + 12) % 12;
    const tone = match.type.tones.find((x) => x.semis % 12 === rel);
    const name = tone ? spell(match.root, tone.degree, tone.semis) : midiName(m).replace(/\d+$/, "");
    const role = tone ? degreeName(tone.degree, tone.semis) : "בס (מחוץ לאקורד)";
    return { midi: m, name, role, semisFromBass: m - bass, fromBass: m === bass ? "הבס" : intervalName(m - bass) };
  });
}

/** Interval between each pair of neighbouring pressed notes. */
export function neighbourIntervals(midis: number[]): { from: number; to: number; semis: number; name: string }[] {
  const notes = [...new Set(midis)].sort((a, b) => a - b);
  return notes.slice(1).map((to, i) => ({ from: notes[i], to, semis: to - notes[i], name: intervalName(to - notes[i]) }));
}

/** Chords the keys would make with one more note ("add A to get Am7"). */
export function almostChords(midis: number[]): { name: string; add: string }[] {
  const pcs = [...new Set(midis.map((m) => m % 12))];
  if (pcs.length < 2) return [];
  const out: { name: string; add: string; rank: number }[] = [];
  for (let r = 0; r < 12; r++) {
    const rel = new Set(pcs.map((pc) => (pc - r + 12) % 12));
    CHORD_TYPES.forEach((type, rank) => {
      if (type.tones.length > 4) return;
      const tset = type.tones.map((x) => x.semis % 12);
      if (tset.length !== rel.size + 1 || ![...rel].every((x) => tset.includes(x))) return;
      const miss = type.tones.find((x) => !rel.has(x.semis % 12))!;
      const minor = type.tones.some((x) => x.degree === 3 && x.semis === 3);
      const root = rootName(r, minor);
      out.push({ name: root + type.suffix, add: spell(root, miss.degree, miss.semis), rank: rank + (pcs.includes(r) ? 0 : 50) });
    });
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, 6).map(({ name, add }) => ({ name, add }));
}

// ---------- ways to play a chord ----------

export type Hand = "right" | "left";
export interface PlacedNote {
  midi: number;
  name: string;
  finger: number;
  hand: Hand;
}
export interface Voicing {
  id: string;
  /** "מצב יסודי", "היפוך ראשון"... */
  label: string;
  /** Short explanation (which note is at the bottom, what it's good for). */
  hint: string;
  hands: "right" | "left" | "both";
  notes: PlacedNote[];
}

/**
 * Fingering for one hand on a close chord shape (notes low to high).
 * Three notes: the finger next to the pinky is 3 when that gap is a third, 2 when it's a fourth or more
 * (right hand 1-3-5 / 1-2-5; left hand 5-3-1 / 5-2-1). Four notes: 1-2-3-5 / 5-3-2-1. Two notes: 1-5 / 5-1.
 */
export function fingering(midis: number[], hand: Hand): number[] {
  const n = midis.length;
  if (n === 1) return [hand === "right" ? 1 : 5];
  if (n === 2) return hand === "right" ? [1, midis[1] - midis[0] <= 4 ? 3 : 5] : [5, 1];
  if (n === 3) {
    if (hand === "right") return [1, midis[2] - midis[1] <= 4 ? 3 : 2, 5];
    return [5, midis[1] - midis[0] <= 4 ? 3 : 2, 1];
  }
  if (n === 4) {
    // A second at the pinky's end: 4 and 5 take the two neighbouring notes (B D F G: 1-2-4-5).
    if (hand === "right") return midis[3] - midis[2] <= 2 ? [1, 2, 4, 5] : [1, 2, 3, 5];
    return midis[1] - midis[0] <= 2 ? [5, 4, 2, 1] : [5, 3, 2, 1];
  }
  return hand === "right" ? [1, 2, 3, 4, 5].slice(0, n) : [5, 4, 3, 2, 1].slice(5 - n);
}

/** Close shape of `pcsInOrder` starting from the first one, its lowest note in [lo, lo+11]. */
function stack(pcsInOrder: number[], lo: number): number[] {
  const out: number[] = [];
  let p = lo + ((((pcsInOrder[0] - lo) % 12) + 12) % 12);
  for (const pc of pcsInOrder) {
    while (((p % 12) + 12) % 12 !== pc) p++;
    out.push(p);
    p++;
  }
  return out;
}

const INVERSION_LABELS = ["מצב יסודי", "היפוך ראשון", "היפוך שני", "היפוך שלישי"];

/**
 * Every practical way to play a chord: each inversion in the right hand and in the left hand, with
 * fingering, and two-hand shapes (bass in the left hand, the chord in the right). 9th chords: the right
 * hand plays without the root (the left hand has it).
 */
export function voicings(root: string, type: ChordType): Voicing[] {
  const rootPc = pcOf(root);
  const tones = type.tones;
  const name = (m: number) => {
    const rel = (((m - rootPc) % 12) + 12) % 12;
    const tone = tones.find((x) => x.semis % 12 === rel);
    return tone ? spell(root, tone.degree, tone.semis) : midiName(m);
  };
  const place = (midis: number[], hand: Hand): PlacedNote[] => {
    const f = fingering(midis, hand);
    return midis.map((m, i) => ({ midi: m, name: name(m), finger: f[i], hand }));
  };
  const out: Voicing[] = [];
  const pcs = tones.map((x) => (rootPc + x.semis) % 12);
  const big = tones.length >= 5;

  if (!big) {
    // One hand: each inversion, right hand around middle C, left hand an octave lower.
    pcs.forEach((_, inv) => {
      const order = [...pcs.slice(inv), ...pcs.slice(0, inv)];
      const rh = stack(order, 57); // bottom note A3..G#4
      const lh = rh.map((m) => m - 12);
      const bottom = tones[inv];
      const label = INVERSION_LABELS[inv] ?? `היפוך ${inv}`;
      const hint = inv === 0 ? "השורש בבס: הצליל הכי יציב" : `${degreeName(bottom.degree, bottom.semis)} בבס`;
      out.push({ id: `rh${inv}`, label, hint, hands: "right", notes: place(rh, "right") });
      out.push({ id: `lh${inv}`, label, hint, hands: "left", notes: place(lh, "left") });
    });
  }

  // Two hands: the chord's close shape near middle C in the right hand, the root in the left hand below it
  // (with its octave when there's room). 9th chords: the right hand leaves out the root.
  const upperTones = big ? tones.filter((x) => x.degree !== 1) : tones;
  const upperPcs = upperTones.map((x) => (rootPc + x.semis) % 12);
  upperPcs
    .map((_, inv) => ({ inv, rh: stack([...upperPcs.slice(inv), ...upperPcs.slice(0, inv)], 60) }))
    .map((x) => ({ ...x, d: Math.abs(x.rh.reduce((a, b) => a + b, 0) / x.rh.length - 66) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 2)
    .forEach(({ inv, rh }, i) => {
      let top = rh[0] - 3;
      while ((((top - rootPc) % 12) + 12) % 12 !== 0) top--;
      if (top > 59) top -= 12;
      const lh = top - 12 >= 33 ? [top - 12, top] : [top];
      const bottom = upperTones[inv];
      out.push({
        id: `both${i}`,
        label: big ? `שתי ידיים: ${degreeName(bottom.degree, bottom.semis)} בתחתית יד ימין` : `שתי ידיים: יד ימין ב${INVERSION_LABELS[inv]}`,
        hint: big ? "יד שמאל: השורש. יד ימין: שאר הצלילים, בלי השורש" : "יד שמאל: השורש באוקטבה. יד ימין: האקורד, קרוב לדו האמצעי",
        hands: "both",
        notes: [...place(lh, "left"), ...place(rh, "right")],
      });
    });
  return out;
}

/** "1-3-5" for the notes of one hand (low to high). */
export function fingeringText(v: Voicing, hand: Hand): string {
  return v.notes
    .filter((n) => n.hand === hand)
    .map((n) => n.finger)
    .join("-");
}
