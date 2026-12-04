// The progression helper: which key a list of chords is in, what each chord does there (degree, function:
// טוניקה / סובדומיננטה / דומיננטה), how much tension it has, which famous progression it is (or is
// becoming), what could replace a chord, and which chord could come next to build up tension, keep it,
// or release it, in one of several styles (pop, rock, blues, jazz, gospel and soul, Mizrahi and flamenco).
// No browser or server code here, so it is unit-tested.

import { intervals, parseChord, pitchClass } from "./chords";
import { PATTERNS, STYLES, type Pattern, type Style } from "./patterns";
import { rootName, spell } from "./theory";

export { PATTERNS, STYLES, type Pattern, type Style };

export interface Key {
  tonic: number; // pitch class
  minor: boolean;
}

export const keyName = (k: Key) => `${rootName(k.tonic, k.minor)} ${k.minor ? "מינור" : "מז'ור"}`;
export const keyId = (k: Key) => `${k.tonic}${k.minor ? "m" : ""}`;
export const ALL_KEYS: Key[] = Array.from({ length: 24 }, (_, i) => ({ tonic: i % 12, minor: i >= 12 }));

export type Func = "T" | "S" | "D" | "X";
export const FUNC_HE: Record<Func, string> = { T: "טוניקה", S: "סובדומיננטה", D: "דומיננטה", X: "צבע" };
export const FUNC_HINT: Record<Func, string> = {
  T: "הבית: יציבות ומנוחה",
  S: "יציאה מהבית: תנועה",
  D: "מתח: רוצה לחזור הביתה",
  X: "צבע מחוץ לסולם",
};

// ---------- chord shapes ----------

type Triad = "maj" | "min" | "dim" | "aug" | "sus" | "5";
type Seventh = "" | "7" | "maj7" | "m7" | "m7b5" | "dim7" | "mMaj7";

interface Shape {
  root: number;
  triad: Triad;
  seventh: Seventh;
  bass: number;
  extra: boolean; // 6, 9, 11, 13, add...
}

function shapeOf(chord: string): Shape | null {
  const c = parseChord(chord);
  if (!c) return null;
  const ivs = intervals(c.quality).map((n) => n % 12);
  const has = (n: number) => ivs.includes(n);
  const triad: Triad = has(4) ? (has(8) && !has(7) ? "aug" : "maj") : has(3) ? (has(6) && !has(7) ? "dim" : "min") : has(2) || has(5) ? "sus" : "5";
  let seventh: Seventh = "";
  if (has(10)) seventh = triad === "dim" ? "m7b5" : triad === "min" ? "m7" : "7";
  else if (has(11)) seventh = triad === "min" ? "mMaj7" : "maj7";
  else if (triad === "dim" && has(9)) seventh = "dim7";
  const root = pitchClass(c.root);
  return { root, triad, seventh, bass: c.bass ? pitchClass(c.bass) : root, extra: /6|9|11|13|add/.test(c.quality) };
}

/** Chord family for matching famous progressions loosely (C matches Cmaj7, G matches G7). */
type QClass = "maj" | "min" | "dom" | "dim" | "hdim" | "aug" | "sus" | "5";
function qclass(s: Shape): QClass {
  if (s.seventh === "7") return s.triad === "sus" ? "sus" : s.triad === "aug" ? "aug" : "dom";
  if (s.seventh === "m7b5") return "hdim";
  if (s.seventh === "dim7" || s.triad === "dim") return "dim";
  return s.triad === "min" ? "min" : s.triad === "aug" ? "aug" : s.triad === "sus" ? "sus" : s.triad === "5" ? "5" : "maj";
}
function compatible(user: QClass, step: QClass): number {
  if (user === step) return 1;
  const pair = (a: QClass, b: QClass) => (user === a && step === b) || (user === b && step === a);
  if (pair("maj", "dom") || pair("sus", "dom") || pair("sus", "maj") || pair("dim", "hdim")) return 0.7;
  if (user === "5" && step !== "dim" && step !== "hdim") return 0.7;
  return 0;
}

// ---------- roman numerals ----------

const NUM: Record<string, number> = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 };
const NUM_DEGREE: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7 };

/** "bVII7" -> 10 semitones, suffix "7"; "ii7" -> 2, "m7"; "#iv°7" -> 6, "dim7". */
export function parseRoman(tok: string): { semis: number; degree: number; suffix: string } | null {
  const m = tok.match(/^([b♭#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/);
  if (!m) return null;
  const up = m[2].toUpperCase();
  const upper = m[2] === up;
  const semis = (NUM[up] + (m[1] === "#" ? 1 : m[1] ? -1 : 0) + 12) % 12;
  const q = m[3];
  let suffix: string;
  if (upper) suffix = q === "+" ? "aug" : q;
  else suffix = q === "°" ? "dim" : q === "°7" ? "dim7" : q === "ø7" ? "m7b5" : q === "maj7" ? "mMaj7" : "m" + q;
  return { semis, degree: NUM_DEGREE[up], suffix };
}

// Which scale step each semitone above the tonic is written as (so D major's 7th is C#, not Db).
const STEP_OF = [1, 2, 2, 3, 3, 4, 4, 5, 6, 6, 7, 7];
const plain = (name: string) => !/^(E#|B#|Cb|Fb)$|##|bb/.test(name);

/** A chord root spelled in a key: (D major, 11) -> "C#". Falls back to a plain name instead of E#, Cb or double sharps. */
export function rootInKey(key: Key, semis: number, degree?: number): string {
  const s = ((semis % 12) + 12) % 12;
  const name = spell(rootName(key.tonic, key.minor), degree ?? STEP_OF[s], s);
  return plain(name) ? name : rootName((key.tonic + s) % 12, false);
}

/** A roman numeral as a chord in a key: ("V7", C major) -> "G7"; ("#i°7", C) -> "C#dim7". */
export function romanChord(tok: string, key: Key): string {
  const r = parseRoman(tok);
  if (!r) return tok;
  return rootInKey(key, r.semis, r.degree) + r.suffix;
}

/** "bVII7" -> "♭VII7" for display. */
export const prettyRoman = (tok: string) => tok.replace(/^b/, "♭");

// ---------- what a chord does in a key ----------

interface Degree {
  triads: Triad[];
  func: Func;
  tension: number;
  numeral: string;
}
const MAJOR: Record<number, Degree> = {
  0: { triads: ["maj"], func: "T", tension: 0, numeral: "I" },
  2: { triads: ["min"], func: "S", tension: 4, numeral: "II" },
  4: { triads: ["min"], func: "T", tension: 2, numeral: "III" },
  5: { triads: ["maj"], func: "S", tension: 3.5, numeral: "IV" },
  7: { triads: ["maj"], func: "D", tension: 7, numeral: "V" },
  9: { triads: ["min"], func: "T", tension: 1.5, numeral: "VI" },
  11: { triads: ["dim"], func: "D", tension: 8, numeral: "VII" },
};
const MINOR: Record<number, Degree> = {
  0: { triads: ["min"], func: "T", tension: 0, numeral: "I" },
  2: { triads: ["dim"], func: "S", tension: 5, numeral: "II" },
  3: { triads: ["maj"], func: "T", tension: 1.5, numeral: "III" },
  5: { triads: ["min"], func: "S", tension: 4, numeral: "IV" },
  7: { triads: ["maj", "min"], func: "D", tension: 7, numeral: "V" },
  8: { triads: ["maj"], func: "S", tension: 3, numeral: "VI" },
  10: { triads: ["maj"], func: "D", tension: 5.5, numeral: "VII" },
  11: { triads: ["dim"], func: "D", tension: 8, numeral: "VII" },
};
interface Borrowed {
  triad: Triad;
  func: Func;
  tension: number;
  numeral: string;
  note: string;
  mizrahi?: string;
}
// Chords borrowed from the parallel key (or a mode), by semitones above the tonic.
const BORROWED_IN_MAJOR: Record<number, Borrowed> = {
  5: { triad: "min", func: "S", tension: 4.5, numeral: "iv", note: "מושאל מהמינור: צבע כהה ורגשי" },
  8: { triad: "maj", func: "S", tension: 4, numeral: "♭VI", note: "מושאל מהמינור: צבע דרמטי ואפי" },
  10: { triad: "maj", func: "S", tension: 5, numeral: "♭VII", note: "♭VII (מיקסולידי): צבע רוק, מחליף את V" },
  3: { triad: "maj", func: "T", tension: 3, numeral: "♭III", note: "מושאל מהמינור: צבע רוק כהה" },
  0: { triad: "min", func: "T", tension: 2, numeral: "i", note: "הבית במינור: רגע כהה" },
  1: { triad: "maj", func: "S", tension: 5, numeral: "♭II", note: "♭II (נפוליטני): צבע כהה, מוביל לדומיננטה או ישר הביתה", mizrahi: "♭II: צבע חיג'אז, נפתר חצי טון למטה הביתה" },
  7: { triad: "min", func: "D", tension: 4.5, numeral: "v", note: "v מינורי (מיקסולידי): דומיננטה רכה בלי צליל מוביל" },
};
const BORROWED_IN_MINOR: Record<number, Borrowed> = {
  5: { triad: "maj", func: "S", tension: 3.5, numeral: "IV", note: "IV מז'ורי (צבע דורי)" },
  0: { triad: "maj", func: "T", tension: 0.5, numeral: "I", note: "טוניקה מז'ורית (סיום פיקארדי)" },
  1: { triad: "maj", func: "S", tension: 5, numeral: "♭II", note: "♭II (נפוליטני): צבע כהה, מוביל לדומיננטה", mizrahi: "♭II: צבע מזרחי-פריגי, כהה ודרמטי" },
};

const SEMI_NUMERAL = ["I", "♭II", "II", "♭III", "III", "IV", "♭V", "V", "♭VI", "VI", "♭VII", "VII"];
const SHARP_NUMERAL = ["i", "#i", "ii", "#ii", "iii", "iv", "#iv", "v", "#v", "vi", "#vi", "vii"];

function numeral(base: string, triad: Triad, seventh: Seventh): string {
  const lower = triad === "min" || triad === "dim";
  let n = lower ? base.replace(/[IV]+/, (r) => r.toLowerCase()) : base;
  if (seventh === "m7b5") n += "ø7";
  else if (seventh === "dim7") n += "°7";
  else if (triad === "dim") n += "°";
  else if (triad === "aug") n += "+";
  if (seventh === "7" || seventh === "m7") n += "7";
  if (seventh === "maj7" || seventh === "mMaj7") n += "maj7";
  if (triad === "sus") n += "sus";
  if (triad === "5") n += "5";
  return n;
}

export interface Analysis {
  chord: string;
  roman: string;
  func: Func;
  kind: "diatonic" | "secondary" | "borrowed" | "substitute" | "passing" | "chromatic";
  /** The degree it leads to (secondary dominants, tritone substitutes, passing diminished chords). */
  target?: { semis: number; roman: string };
  tension: number;
  /** One line in Hebrew about what the chord does here. */
  note: string;
}

const clamp = (x: number) => Math.round(Math.min(10, Math.max(0, x)) * 10) / 10;

/** What a chord does in a key (the style changes a few readings, like I7 in the blues). */
export function analyze(chord: string, key: Key, style: Style = "basic"): Analysis {
  const s = shapeOf(chord);
  if (!s) return { chord, roman: "?", func: "X", kind: "chromatic", tension: 5, note: "אקורד לא מזוהה" };
  const semis = (s.root - key.tonic + 12) % 12;
  const scale = key.minor ? MINOR : MAJOR;
  const deg = scale[semis];
  const looseTriad = s.triad === "sus" || s.triad === "5";
  const triadForMatch: Triad = looseTriad ? (deg?.triads[0] ?? "maj") : s.triad;
  let mods = 0;
  if (s.seventh) mods += s.seventh === "dim7" ? 1 : 0.5;
  if (s.triad === "sus") mods += 1;
  if (s.triad === "aug") mods += 2;
  if (s.extra) mods += 0.3;
  if (s.bass !== s.root) mods += 0.5;
  const targetRoman = (t: number) => {
    const d = scale[t];
    return d ? numeral(d.numeral, d.triads[0], "") : SEMI_NUMERAL[t];
  };

  // The blues: I7 and IV7 are home chords, not secondary dominants.
  if (style === "blues" && !key.minor && s.seventh === "7" && s.triad === "maj" && (semis === 0 || semis === 5)) {
    return semis === 0
      ? { chord, roman: "I7", func: "T", kind: "diatonic", tension: 2, note: "I7 בלוזי: הבית של הבלוז, עם ספטימה" }
      : { chord, roman: "IV7", func: "S", kind: "diatonic", tension: 4, note: "IV7 בלוזי: סובדומיננטה עם ספטימה" };
  }

  // Diminished seventh chords (and diminished triads outside the key): passing chords a half step below their goal.
  if (s.seventh === "dim7" || (s.triad === "dim" && !s.seventh && !deg?.triads.includes("dim"))) {
    if (semis === 11) return { chord, roman: "vii°7", func: "D", kind: "diatonic", tension: 8.5, note: "מוקטן על הצליל המוביל: מתח חזק אל הטוניקה" };
    const up = (semis + 1) % 12;
    if (scale[up] && scale[up].triads[0] !== "dim") {
      const tr = targetRoman(up);
      return { chord, roman: `${SHARP_NUMERAL[semis]}°${s.seventh ? "7" : ""}`, func: "D", kind: "passing", target: { semis: up, roman: tr }, tension: 7, note: `מוקטן מעבר: מוביל בחצי טון אל ${tr}` };
    }
  }

  const domLike = (s.triad === "maj" && (s.seventh === "" || s.seventh === "7")) || s.seventh === "7";
  const isOwnV = deg?.func === "D" && semis === 7;
  const diatonicAsIs = !!deg && deg.triads.includes(triadForMatch) && !(s.seventh === "7" && !isOwnV && !(key.minor && semis === 10)) && !(s.seventh === "maj7" && deg.func === "D");
  if (deg && diatonicAsIs) {
    let tension = deg.tension + mods;
    if (semis === 7 && s.seventh === "7") tension = 8;
    if (semis === 7 && s.triad === "sus") tension = 7.5;
    if (key.minor && semis === 7 && s.triad === "min") tension = 5.5;
    // The cadential 6-4: the tonic with its fifth in the bass wants to go to V.
    if (semis === 0 && (s.bass - s.root + 12) % 12 === 7) {
      return { chord, roman: numeral(deg.numeral, triadForMatch, s.seventh) + "64", func: "D", kind: "diatonic", tension: 6, note: "קוורטסקסט קדנציאלי: טוניקה עם הקווינטה בבס, מוליך לדומיננטה" };
    }
    const roman = looseTriad ? numeral(deg.numeral, triadForMatch, s.seventh) + (s.triad === "sus" ? "sus" : "5") : numeral(deg.numeral, triadForMatch, s.seventh);
    return { chord, roman, func: deg.func, kind: "diatonic", tension: clamp(tension), note: `${FUNC_HE[deg.func]}: ${FUNC_HINT[deg.func]}` };
  }

  const borrowedTable = key.minor ? BORROWED_IN_MINOR : BORROWED_IN_MAJOR;
  const borrowed = borrowedTable[semis];
  const borrowedResult = (b: Borrowed): Analysis => ({
    chord,
    roman: numeral(b.numeral.replace(/[iv]+/, (x) => x.toUpperCase()), b.triad, s.seventh),
    func: b.func,
    kind: "borrowed",
    tension: clamp(b.tension + mods),
    note: style === "mizrahi" && b.mizrahi ? b.mizrahi : b.note,
  });

  // Plain triads that are common borrowed chords (IV in minor, a major tonic, ♭II) read as borrowed, not V/x.
  if (!s.seventh && borrowed?.triad === triadForMatch) return borrowedResult(borrowed);
  // IV7 in a major key: the bluesy subdominant.
  if (!key.minor && semis === 5 && s.seventh === "7" && s.triad === "maj") {
    return { chord, roman: "IV7", func: "S", kind: "borrowed", tension: clamp(4.5 + (s.extra ? 0.3 : 0)), note: "IV7: סובדומיננטה בלוזית, נפוצה בבלוז, רוק וגוספל" };
  }

  // Secondary dominant: a major or dominant chord a fifth above a degree (V/x).
  if (domLike) {
    const targetSemis = (semis + 5) % 12;
    const target = scale[targetSemis];
    if (target && target.triads[0] !== "dim" && targetSemis !== (key.minor ? 0 : -1)) {
      const tr = numeral(target.numeral, target.triads[0], "");
      return { chord, roman: `V${s.seventh === "7" ? "7" : ""}/${tr}`, func: "D", kind: "secondary", target: { semis: targetSemis, roman: tr }, tension: clamp(6.5 + (s.seventh ? 0.5 : 0) + (s.extra ? 0.3 : 0)), note: `דומיננטה משנית: מושכת אל ${tr}` };
    }
  }

  // Dominant 7ths that substitute: the backdoor ♭VII7, and tritone substitutes a half step above their goal.
  if (s.seventh === "7" && s.triad === "maj") {
    if (!key.minor && semis === 10) {
      return { chord, roman: "♭VII7", func: "D", kind: "substitute", target: { semis: 0, roman: "I" }, tension: clamp(6 + (s.extra ? 0.3 : 0)), note: "דומיננטת הדלת האחורית: חוזרת הביתה מטון שלם מתחת" };
    }
    const down = (semis + 11) % 12;
    if (scale[down] && scale[down].triads[0] !== "dim") {
      const tr = targetRoman(down);
      return { chord, roman: `${SEMI_NUMERAL[semis]}7`, func: "D", kind: "substitute", target: { semis: down, roman: tr }, tension: clamp(7.5 + (s.extra ? 0.3 : 0)), note: `תחליף טריטון: דומיננטה שנפתרת חצי טון למטה אל ${tr}` };
    }
  }

  if (borrowed && borrowed.triad === triadForMatch) return borrowedResult(borrowed);
  return { chord, roman: numeral(SEMI_NUMERAL[semis], s.triad, s.seventh), func: "X", kind: "chromatic", tension: clamp(5 + mods), note: "מחוץ לסולם: צבע מפתיע" };
}

const KIND_SCORE: Record<Analysis["kind"], number> = { diatonic: 2, secondary: 0.8, substitute: 1, passing: 0.8, borrowed: 0.5, chromatic: -1.5 };

/** The keys a progression is most likely in (best first). */
export function detectKeys(chords: string[], style: Style = "basic"): { key: Key; score: number }[] {
  const list = chords.filter((c) => shapeOf(c));
  if (!list.length) return [{ key: { tonic: 0, minor: false }, score: 0 }];
  return ALL_KEYS.map((key) => {
    let score = key.minor ? 0 : 0.1;
    list.forEach((c, i) => {
      const a = analyze(c, key, style);
      score += KIND_SCORE[a.kind];
      const isTonic = a.func === "T" && a.kind === "diatonic" && shapeOf(c)!.root === key.tonic;
      if (isTonic && i === 0) score += 1.5;
      if (isTonic && i === list.length - 1) score += 1;
      // Cadence pairs point at the key strongly: ii-V and V-I.
      if (i > 0) {
        const prev = analyze(list[i - 1], key, style);
        const ps = shapeOf(list[i - 1])!;
        const cs = shapeOf(c)!;
        const ip = (ps.root - key.tonic + 12) % 12;
        const ic = (cs.root - key.tonic + 12) % 12;
        if (prev.kind === "diatonic" && ip === 2 && ic === 7 && a.func === "D" && a.kind === "diatonic") score += 1.5;
        if (prev.kind === "diatonic" && prev.func === "D" && ip === 7 && ic === 0 && a.func === "T" && a.kind === "diatonic") score += 1.5;
      }
    });
    return { key, score };
  }).sort((a, b) => b.score - a.score);
}

// ---------- chords offered for a key, by style ----------

const PALETTES: Record<Style, { major: [string[], string[]]; minor: [string[], string[]] }> = {
  basic: {
    major: [["I", "ii", "iii", "IV", "V", "vi", "vii°"], ["V7", "Vsus4", "ii7", "IVmaj7", "Imaj7", "II7", "III7", "VI7", "I7", "iv", "bVI", "bVII"]],
    minor: [["i", "ii°", "bIII", "iv", "V", "bVI", "bVII", "v"], ["V7", "Vsus4", "iiø7", "vii°7", "IV", "I7", "bII"]],
  },
  pop: {
    major: [["I", "ii", "iii", "IV", "V", "vi"], ["Vsus4", "Isus2", "Iadd9", "IVmaj7", "IVadd9", "vi7", "V7", "III7", "II", "bVII", "iv"]],
    minor: [["i", "bIII", "iv", "v", "bVI", "bVII"], ["V", "i7", "iv7", "bVImaj7", "bIIIadd9", "IV", "Vsus4"]],
  },
  rock: {
    major: [["I", "IV", "V", "vi", "ii", "iii"], ["bVII", "bVI", "bIII", "I5", "IV5", "V5", "iv", "Isus4", "II"]],
    minor: [["i", "bVII", "bVI", "bIII", "iv", "v"], ["V", "i5", "bVII5", "bVI5", "IV", "bII"]],
  },
  blues: {
    major: [["I7", "IV7", "V7"], ["I9", "IV9", "V9", "I7#9", "ii7", "VI7", "#iv°7", "bVI7", "II7", "I"]],
    minor: [["i7", "iv7", "V7"], ["bVI7", "bII7", "iiø7", "V7#9", "i9", "iv9", "bIIImaj7"]],
  },
  jazz: {
    major: [["Imaj7", "ii7", "iii7", "IVmaj7", "V7", "vi7", "viiø7"], ["I6", "I69", "V7b9", "V13", "bII7", "VI7", "II7", "III7", "I7", "#i°7", "biii°7", "iv7", "bVII7", "bVI7", "Imaj9"]],
    minor: [["i7", "iiø7", "bIIImaj7", "iv7", "V7", "bVImaj7", "bVII7"], ["i6", "imaj7", "V7b9", "V7#9", "bII7", "vii°7", "bVI7", "i9", "iv9"]],
  },
  soul: {
    major: [["Imaj9", "ii9", "iii7", "IVmaj9", "V13", "vi9"], ["V9sus4", "I7", "iv7", "#ivø7", "VII7", "III7", "#i°7", "II7", "bVII9", "I69"]],
    minor: [["i9", "iv9", "bVImaj7", "bIII", "bVII", "V7#9"], ["iiø7", "bIIImaj7", "v9", "bVII9", "i11"]],
  },
  mizrahi: {
    major: [["I", "bII", "iv", "bvii", "bVI"], ["I7", "bIImaj7", "iv6", "bIII"]],
    minor: [["i", "iv", "V", "V7", "bVI", "bVII", "bIII", "bII"], ["ii°", "V7b9", "iv6", "IV", "bVImaj7"]],
  },
};

/** The chords of a key worth offering in a style: the basic ones, and colour (sevenths, substitutes, borrowed). */
export function keyChords(key: Key, style: Style = "basic"): { chord: string; roman: string; group: "diatonic" | "color" }[] {
  const [main, color] = PALETTES[style][key.minor ? "minor" : "major"];
  const seen = new Set<string>();
  const out: { chord: string; roman: string; group: "diatonic" | "color" }[] = [];
  for (const [list, group] of [
    [main, "diatonic"],
    [color, "color"],
  ] as const) {
    for (const tok of list) {
      const chord = romanChord(tok, key);
      if (seen.has(chord)) continue;
      seen.add(chord);
      out.push({ chord, roman: prettyRoman(tok), group });
    }
  }
  return out;
}

// ---------- famous progressions ----------

const compress = <T,>(list: T[], same: (a: T, b: T) => boolean) => list.filter((x, i) => i === 0 || !same(x, list[i - 1]));

interface Step {
  pc: number;
  cls: QClass;
  tok: string;
}

function patternSteps(p: Pattern, tonic: number): Step[] {
  let toks = compress(p.steps, (a, b) => a === b);
  if (p.loop && toks.length > 1 && toks[0] === toks[toks.length - 1]) toks = toks.slice(0, -1);
  return toks.map((tok) => {
    const r = parseRoman(tok)!;
    const shape = shapeOf(rootName((tonic + r.semis) % 12) + r.suffix)!;
    return { pc: (tonic + r.semis) % 12, cls: qclass(shape), tok };
  });
}

/** The tonic a pattern takes in a key (its relative key, or Hijaz on the dominant of a minor key). */
export function patternTonic(p: Pattern, key: Key): number {
  if (p.minor === key.minor) return key.tonic;
  if (key.minor && p.inMinorKey !== undefined) return (key.tonic + p.inMinorKey) % 12;
  return (key.tonic + (p.minor ? 9 : 3)) % 12;
}

/** A pattern's chords in a key. */
export function patternChords(p: Pattern, key: Key): string[] {
  const k: Key = { tonic: patternTonic(p, key), minor: p.minor };
  return p.steps.map((tok) => romanChord(tok, k));
}

export interface PatternMatch {
  pattern: Pattern;
  tonic: number;
  /** First and last chord of the match in her progression. */
  from: number;
  to: number;
  /** How many (different, consecutive) chords matched. */
  length: number;
  /** The whole pattern (one full loop) is there. */
  full: boolean;
  /** The chord that comes next in the pattern, when the match reaches the end of her progression. */
  next?: string;
  nextRoman?: string;
  score: number;
}

/**
 * Famous progressions in her chords: whole ones she has played (ii-V-I, the Andalusian cadence...) and
 * ones she is in the middle of (at least two chords), with the chord that comes next.
 */
export function findPatterns(progression: string[], key: Key, style: Style = "basic"): { found: PatternMatch[]; continuing: PatternMatch[] } {
  const items = compress(
    progression.map((chord, index) => ({ chord, index, shape: shapeOf(chord) })),
    (a, b) => a.chord === b.chord,
  ).filter((x) => x.shape);
  const found: PatternMatch[] = [];
  const continuing: PatternMatch[] = [];
  if (items.length < 2) return { found, continuing };
  const tonics = new Set([key.tonic, (key.tonic + (key.minor ? 3 : 9)) % 12, items[0].shape!.root, items[items.length - 1].shape!.root]);
  if (key.minor) tonics.add((key.tonic + 7) % 12);

  for (const p of PATTERNS) {
    for (const tonic of tonics) {
      const steps = patternSteps(p, tonic);
      const L = steps.length;
      const tKey: Key = { tonic, minor: p.minor };
      for (let r = 0; r < (p.loop ? L : 1); r++) {
        for (let s = 0; s < items.length; s++) {
          let k = 0;
          let quality = 0;
          while (s + k < items.length && (p.loop || k < L)) {
            const st = steps[(r + k) % L];
            const it = items[s + k];
            const c = it.shape!.root === st.pc ? compatible(qclass(it.shape!), st.cls) : 0;
            if (!c) break;
            quality += c;
            k++;
          }
          if (k < 2) continue;
          const inStyle = p.styles.includes(style);
          const styleBonus = inStyle ? 1.5 : 0;
          const keyTonic = tonic === key.tonic || tonic === patternTonic(p, key);
          // A tonic guessed from her first or last chord counts only for patterns of the chosen style.
          if (!keyTonic && !inStyle) continue;
          if (!inStyle && k < 3) continue;
          const home = (keyTonic ? 0.5 : 0) + (tonic === key.tonic ? 0.5 : 0);
          const base = { pattern: p, tonic, from: items[s].index, to: items[s + k - 1].index, length: k };
          // Set idioms (ii-V-I) beat long loops that merely contain the same two chords.
          const score = k + quality * 0.2 + styleBonus + home + (p.loop ? 0 : 0.4) - L * 0.05;
          if (k >= L && k >= 3) found.push({ ...base, full: true, score });
          if (s + k === items.length && (p.loop || k < L) && k < 2 * L) {
            const nextTok = steps[(r + k) % L].tok;
            continuing.push({ ...base, full: k >= L, next: romanChord(nextTok, tKey), nextRoman: prettyRoman(nextTok), score });
          }
        }
      }
    }
  }

  // Best first; skip a match inside a longer one already chosen, and repeats of the same pattern.
  const pick = (list: PatternMatch[], max: number, byNext: boolean) => {
    const out: PatternMatch[] = [];
    for (const m of list.sort((a, b) => b.score - a.score)) {
      if (out.some((o) => o.pattern.id === m.pattern.id)) continue;
      if (byNext && out.some((o) => o.next === m.next)) continue;
      if (!byNext && out.some((o) => o.from <= m.from && o.to >= m.to && (o.length > m.length || (o.from === m.from && o.to === m.to)))) continue;
      out.push(m);
      if (out.length >= max) break;
    }
    return out;
  };
  return { found: pick(found, 3, false), continuing: pick(continuing, 3, true) };
}

// ---------- next chord ----------

export type Goal = "build" | "keep" | "release";
export const GOAL_HE: Record<Goal, string> = { build: "להגביר מתח", keep: "לשמור על המתח", release: "להרפות" };

export interface Suggestion {
  chord: string;
  analysis: Analysis;
  reason: string;
  /** The famous progression this chord continues, if any. */
  pattern?: string;
  score: number;
}

/** Why moving from `a` to `b` works, and how well (a bonus), in Hebrew. Moves typical of the style weigh more. */
function motion(a: Analysis, b: Analysis, key: Key, style: Style): { bonus: number; reason: string } | null {
  const sa = shapeOf(a.chord);
  const sb = shapeOf(b.chord);
  if (!sa || !sb) return null;
  const semisA = (sa.root - key.tonic + 12) % 12;
  const semisB = (sb.root - key.tonic + 12) % 12;
  const ca = qclass(sa);
  const cb = qclass(sb);
  const isTonic = (x: Analysis, s: number) => s === 0 && x.func === "T";
  const opts: { bonus: number; reason: string }[] = [];
  const add = (bonus: number, reason: string, styles?: Style[]) => {
    const w = !styles ? bonus : styles.includes(style) ? bonus + 1.5 : style === "basic" ? bonus * 0.7 : bonus * 0.5;
    opts.push({ bonus: w, reason });
  };
  const realD = a.func === "D" && a.kind === "diatonic" && (semisA === 7 || semisA === 11);

  // Resolutions of chords that point somewhere.
  if (a.kind === "secondary" && a.target && semisB === a.target.semis) {
    if (b.kind === "secondary") add(3, "שרשרת דומיננטות: כל אקורד מושך אל הבא בקווינטה יורדת");
    else add(5, `הדומיננטה המשנית נפתרת אל ${a.target.roman}, כמו קדנצה קטנה`);
  }
  if (a.kind === "substitute" && a.target && semisB === a.target.semis) {
    if (a.roman === "♭VII7") add(4.5, "הדלת האחורית (♭VII7-I): חוזרים הביתה מטון שלם מתחת, רך יותר מ-V-I", ["jazz", "soul"]);
    else add(5, `תחליף טריטון נפתר חצי טון למטה אל ${a.target.roman}: מתח של דומיננטה עם בס כרומטי`, ["jazz", "soul"]);
  }
  if (a.kind === "passing" && a.target && semisB === a.target.semis) add(5, `מוקטן מעבר נפתר אל ${a.target.roman}: הבס עולה בחצי טון`, ["jazz", "soul"]);
  else if (a.kind === "passing" && Math.abs(((semisB - semisA + 18) % 12) - 6) === 1) add(2.5, "מוקטן שיורד בחצי טון אל האקורד הבא", ["jazz"]);
  if (sa.triad === "sus" && sb.root === sa.root && sb.triad !== "sus") add(4, "פתרון ההשהיה: הקוורטה יורדת לטרצה");

  // Cadences.
  if (realD && isTonic(b, semisB)) add(4, "קדנצה אותנטית: הדומיננטה נפתרת לטוניקה, הסיום הכי חזק");
  if (realD && b.func === "T" && semisB !== 0) add(2.5, "קדנצה מדומה: מצפים לטוניקה ומקבלים הפתעה, המתח לא נפתר עד הסוף");
  if (a.func === "S" && isTonic(b, semisB)) {
    if (!key.minor && semisA === 5 && ca === "min") add(3.5, "iv-I: קדנצה פלגאלית מינורית, רכה וחמה", ["soul", "pop", "rock"]);
    else if (!key.minor && semisA === 10 && sa.seventh !== "7") add(3.5, "קדנצה מיקסולידית (♭VII-I): סיום רוק פתוח", ["rock", "pop"]);
    else if (semisA === 1) add(4, "♭II-I: קדנצה פריגית, נפתר חצי טון למטה (צליל חיג'אז)", ["mizrahi"]);
    else add(2.5, "קדנצה פלגאלית (\"אמן\"): הרפיה רכה");
  }

  // The ii-V and its relatives.
  if ((ca === "min" || ca === "hdim") && (cb === "dom" || cb === "maj" || cb === "sus") && (semisB - semisA + 12) % 12 === 5) {
    if (semisB === 7) add(3, "ii-V: ההכנה הקלאסית לדומיננטה, לב ההרמוניה בג'אז", ["jazz", "soul", "basic"]);
    else if (b.kind === "secondary") add(2.5, `ii-V משני: מכין את ${b.target?.roman ?? "האקורד הבא"} כמו מפתח קטן`, ["jazz", "soul"]);
  }
  if ((ca === "min" || ca === "hdim") && cb === "dom" && b.kind === "substitute" && b.roman !== "♭VII7" && (semisA - semisB + 12) % 12 === 1) add(3, "ii-♭II7: ii-V עם תחליף טריטון, הבס יורד בחצאי טונים", ["jazz"]);
  if (!key.minor && semisA === 5 && ca === "min" && b.roman === "♭VII7") add(3.5, "iv7-♭VII7: ה-ii-V של הדלת האחורית", ["jazz", "soul"]);

  // Gospel and soul colours.
  if (!key.minor && semisA === 0 && semisB === 0 && cb === "dom" && ca !== "dom") add(2.5, "I-I7: הטוניקה הופכת לדומיננטה של IV, מושכת ל-IV", ["soul", "blues", "jazz"]);
  if (!key.minor && semisA === 5 && semisB === 5 && ca !== "min" && cb === "min") add(3.5, "IV-iv: מינור מושאל, רגע רגשי לפני החזרה הביתה", ["soul", "pop"]);
  if (b.kind === "passing" && b.target) add(2.5, `מוקטן מעבר: מחבר אל ${b.target.roman} בבס כרומטי`, ["soul", "jazz"]);

  // Blues.
  if (semisA === 0 && semisB === 5 && cb === "dom" && (ca === "dom" || style === "blues")) add(3, "I7-IV7: המעבר הראשון בבלוז", ["blues"]);
  if (semisA === 5 && semisB === 0 && ca === "dom" && (cb === "dom" || style === "blues")) add(2.5, "IV7-I7: חזרה הביתה, השורה השנייה של הבלוז", ["blues"]);
  if (semisA === 7 && semisB === 5 && !key.minor) add(3.5, "V-IV: הירידה הבלוזית לפני הבית (V-IV-I)", ["blues", "rock"]);

  // Rock.
  if (!key.minor && semisA === 8 && semisB === 10) add(3, "♭VI-♭VII: עלייה לפני סיום אפי (♭VI-♭VII-I)", ["rock", "pop"]);
  if (!key.minor && semisA === 10 && semisB === 5) add(3, "♭VII-IV: פלגאלי כפול, שתי ירידות של קוורטה", ["rock"]);
  if (!key.minor && semisA === 0 && semisB === 10) add(2.5, "I-♭VII: צבע מיקסולידי, רוק קלאסי", ["rock"]);
  if (key.minor && ((semisA === 0 && semisB === 10) || (semisA === 10 && semisB === 8))) add(2.5, "ירידה במדרגות (i-♭VII-♭VI): רוק ופלמנקו", ["rock", "mizrahi", "pop"]);

  // Mizrahi and flamenco.
  if (key.minor && semisA === 8 && semisB === 7) add(3.5, "♭VI-V: חצי טון יורד אל הדומיננטה, הסיום של הקדנצה האנדלוסית", ["mizrahi", "rock", "basic"]);
  if (semisA === 0 && semisB === 1 && cb === "maj") add(3, "I-♭II: חצי טון מעל הבית, צבע חיג'אז", ["mizrahi"]);
  if (key.minor && semisA === 7 && semisB === 8 && ca !== "min") add(2.5, "V-♭VI: חיג'אז על הדומיננטה (E-F בלה מינור)", ["mizrahi"]);
  if (key.minor && semisA === 5 && semisB === 7 && cb !== "min") add(2.5, "iv-V: מינור הרמוני, הדומיננטה המז'ורית", ["mizrahi", "basic"]);
  if (key.minor && semisA === 10 && sa.triad === "maj" && sa.seventh !== "7") {
    if (isTonic(b, semisB)) add(3, "חזרה הביתה מ-♭VII: סיום רך בלי צליל מוביל, נפוץ בפופ ורוק", ["rock", "pop"]);
    if (semisB === 3) add(3, "♭VII מתפקד כדומיננטה של ♭III (המז'ור המקביל)");
  }

  // General moves.
  if (a.func === "S" && b.func === "D") add(2, "הכנה לדומיננטה: המתח עולה לקראת פתרון");
  if (a.func === "T" && b.func === "S") add(1.5, "יציאה מהבית: התחלת תנועה");
  if (a.func === "T" && b.func === "D") add(1, "קפיצה ישר לדומיננטה: מתח מהיר");
  if (b.kind === "secondary" && b.target) add(1.8, `דומיננטה משנית: יוצרת משיכה חזקה אל ${b.target.roman}`);
  if (b.kind === "substitute" && b.target) add(1.5, b.note, ["jazz", "soul"]);
  if (b.kind === "borrowed") add(1.2, b.note);
  if (sb.root === sa.root && sb.seventh && !sa.seventh && !(semisA === 0 && cb === "dom")) add(1.5, "אותו אקורד עם ספטימה: יותר מתח, אותו בסיס");
  if (sb.root === sa.root && sb.triad === "sus" && sa.triad !== "sus") add(1.5, "השהיה (sus): הטרצה מתעכבת, נוצרת ציפייה");
  if (a.func === b.func && a.func !== "X" && a.kind === "diatonic" && b.kind === "diatonic" && sb.root !== sa.root && !(key.minor && (semisA === 10 || semisB === 10))) add(1.2, `תחליף באותה פונקציה (${FUNC_HE[a.func]}): צבע אחר, מתח דומה`);
  if ((semisB - semisA + 12) % 12 === 5) add(1.5, "תנועה בקווינטה יורדת: המעבר הכי טבעי בהרמוניה");
  if (b.func === "T" && semisB === 0 && a.func !== "T") add(1, "חזרה הביתה לטוניקה");
  if (!opts.length) return { bonus: 0, reason: b.func === "X" ? "צבע מחוץ לסולם" : `${FUNC_HE[b.func]}: ${FUNC_HINT[b.func]}` };
  return opts.sort((x, y) => y.bonus - x.bonus)[0];
}

/** Next-chord ideas for each goal, given the progression so far, in a style. */
export function suggestNext(progression: string[], key: Key, styleOrPerGoal: Style | number = "basic", perGoal = 4): Record<Goal, Suggestion[]> {
  const style: Style = typeof styleOrPerGoal === "string" ? styleOrPerGoal : "basic";
  const count = typeof styleOrPerGoal === "number" ? styleOrPerGoal : perGoal;
  const palette = keyChords(key, style);
  const group = new Map(palette.map((p) => [p.chord, p.group]));
  const result: Record<Goal, Suggestion[]> = { build: [], keep: [], release: [] };
  const last = progression[progression.length - 1];

  if (!last) {
    // Nothing yet: start at home, or somewhere less settled.
    const at = (semis: number) => palette.find((p) => (shapeOf(p.chord)!.root - key.tonic + 12) % 12 === semis)?.chord;
    const tonic = palette[0].chord;
    result.release.push({ chord: tonic, analysis: analyze(tonic, key, style), reason: "להתחיל בבית: הטוניקה קובעת את הסולם", score: 10 });
    const rel = at(key.minor ? 3 : 9) ?? at(key.minor ? 8 : 4);
    if (rel) result.keep.push({ chord: rel, analysis: analyze(rel, key, style), reason: "להתחיל באקורד קרוב לטוניקה, קצת יותר רך", score: 5 });
    const jazzy = style === "jazz" || style === "soul";
    const sub = (jazzy ? at(2) : undefined) ?? at(5);
    if (sub) result.build.push({ chord: sub, analysis: analyze(sub, key, style), reason: jazzy ? "להתחיל מ-ii: ה-ii-V-I יבוא מעצמו" : "להתחיל מחוץ לבית: תחושה של תנועה מההתחלה", score: 5 });
    return result;
  }

  const a = analyze(last, key, style);
  const { continuing } = findPatterns(progression, key, style);
  const conts = new Map<string, PatternMatch>();
  for (const m of continuing) if (m.next && !conts.has(m.next)) conts.set(m.next, m);
  const candidates = [...new Set([...palette.map((p) => p.chord), ...conts.keys()])];

  for (const chord of candidates) {
    if (chord === last) continue;
    const b = analyze(chord, key, style);
    const m0 = motion(a, b, key, style);
    if (!m0) continue;
    let { bonus, reason } = m0;
    const cont = conts.get(chord);
    let pattern: string | undefined;
    if (cont) {
      pattern = cont.pattern.he;
      const len = patternSteps(cont.pattern, cont.tonic).length;
      const cb = 1 + Math.min(cont.length, 4) * 0.8 + (cont.pattern.styles.includes(style) ? 1 : 0) - (len > 4 && cont.length < 3 ? 1 : 0);
      if (cb > bonus) {
        if (bonus < 1.6) reason = `ממשיך את "${cont.pattern.he}": ${cont.pattern.about}`;
        bonus = cb;
      } else bonus += 0.5;
    }
    // Everyday chords of the style first; plain diminished triads last.
    const g = group.get(chord);
    bonus += g === "diatonic" ? 1.2 : g === "color" ? 0.3 : 0;
    const sh = shapeOf(chord);
    if (sh?.triad === "dim" && !sh.seventh) bonus -= 0.6;
    const delta = b.tension - a.tension;
    const deceptive = reason.startsWith("קדנצה מדומה");
    if (delta >= 0.8) result.build.push({ chord, analysis: b, reason, pattern, score: bonus + Math.min(delta, 4) * 0.5 });
    if (Math.abs(delta) <= 1.6 || deceptive) result.keep.push({ chord, analysis: b, reason, pattern, score: bonus + (deceptive ? 2 : 0) + (a.func === b.func ? 1 : 0) - Math.abs(delta) * 0.3 });
    if (delta <= -1 && !deceptive) result.release.push({ chord, analysis: b, reason, pattern, score: bonus + Math.min(-delta, 6) * 0.3 + (b.func === "T" ? 1 : 0) });
  }
  for (const goal of Object.keys(result) as Goal[]) {
    const seen = new Set<string>();
    result[goal] = result[goal]
      .sort((x, y) => y.score - x.score)
      .filter((s) => (seen.has(s.chord) ? false : (seen.add(s.chord), true)))
      .slice(0, count);
  }
  return result;
}

// ---------- replacing a chord ----------

export interface Substitute {
  chords: string[];
  /** Replace the chord, or play these before it. */
  mode: "replace" | "before";
  reason: string;
}

const SEVENTH_FOR: Partial<Record<QClass, string>> = { maj: "maj7", min: "m7", dom: "7" };

/** Ideas to reharmonize one chord of the progression (what comes next helps: a tritone sub needs a goal). */
export function substitutes(chord: string, key: Key, style: Style = "basic", next?: string): Substitute[] {
  const s = shapeOf(chord);
  if (!s) return [];
  const a = analyze(chord, key, style);
  const out: Substitute[] = [];
  const name = (pc: number, suffix: string, minor = false) => rootName(((pc % 12) + 12) % 12, minor) + suffix;
  const semis = (s.root - key.tonic + 12) % 12;
  const cls = qclass(s);
  const root = chord.match(/^[A-G][#b]?/)![0];
  const inKey = (st: number, suffix: string) => rootInKey(key, st) + suffix;
  const push = (chords: string[], mode: Substitute["mode"], reason: string) => {
    if (chords.length === 1 && chords[0] === chord) return;
    if (out.some((o) => o.mode === mode && o.chords.join() === chords.join())) return;
    out.push({ chords, mode, reason });
  };

  // Richer versions.
  if (!s.seventh && !s.extra && (cls === "maj" || cls === "min")) {
    const seventh = a.func === "D" && cls === "maj" ? "7" : SEVENTH_FOR[cls]!;
    push([root + seventh], "replace", "להעשיר עם ספטימה: אותו תפקיד, צליל מלא יותר");
  }
  if (style === "soul" || style === "jazz") {
    if (s.seventh === "maj7") push([root + "maj9"], "replace", "להוסיף נונה: רך ועשיר, צליל ניאו-סול");
    if (s.seventh === "m7") push([root + "m9"], "replace", "מינור 9: רך ומרחף");
    if (cls === "dom") push([root + "13"], "replace", "דומיננטה 13: עשירה, ג'אז וגוספל");
    if (!key.minor && semis === 0 && cls === "maj") push([inKey(0, "69")], "replace", "I6/9: טוניקה ג'אזית רכה ופתוחה");
  }

  // Same function.
  const scale = key.minor ? MINOR : MAJOR;
  if (a.kind === "diatonic") {
    for (const [st, d] of Object.entries(scale)) {
      const stn = Number(st);
      if (stn === semis || d.func !== a.func || d.triads[0] === "dim" || (key.minor && stn === 10)) continue;
      const suffix = d.triads[0] === "min" ? (s.seventh ? "m7" : "m") : s.seventh === "maj7" ? "maj7" : s.seventh === "7" ? "7" : "";
      push([inKey(stn, suffix)], "replace", `תחליף באותה פונקציה (${FUNC_HE[d.func]}): צבע אחר, אותו תפקיד`);
    }
  }

  // Dominants: the tritone sub, colours, the backdoor; and the ii before them.
  if (cls === "dom" || (a.func === "D" && cls === "maj" && (semis === 7 || a.kind === "secondary"))) {
    const tri = name(s.root + 6, "7");
    push([tri], "replace", `תחליף טריטון: ${tri} חולק עם ${chord} את אותו טריטון, והבס יורד חצי טון אל האקורד הבא`);
    push([root + "7b9"], "replace", "נונה קטנה (7b9): יותר מתח, טוב לפני מינור");
    push([root + "7sus4", root + "7"], "replace", "השהיה (7sus4) שנפתרת ל-7: מתח רך שנבנה");
    if (!key.minor && semis === 7) push([inKey(10, "7")], "replace", "דלת אחורית: ♭VII7 במקום V7, חזרה רכה הביתה");
    push([name(s.root + 7, "m7", true)], "before", `להוסיף את ה-ii שלפניו: ${name(s.root + 7, "m7", true)} ואז ${chord} (ii-V)`);
  }

  // Borrowed and relative.
  if (!key.minor && semis === 5 && cls === "maj") {
    push([inKey(5, "m")], "replace", "iv מושאל: אותו IV במינור, רגשי ורך");
    push([inKey(5, ""), inKey(5, "m")], "replace", "IV ואז iv: הרפיה גוספלית");
  }
  if (cls === "maj" && a.func !== "D") push([name(s.root + 9, "m", true)], "replace", "המינור המקביל: שני צלילים משותפים, צבע עצוב יותר");
  if (cls === "min") push([name(s.root + 3, "")], "replace", "המז'ור המקביל: שני צלילים משותפים, צבע בהיר יותר");
  if (cls === "maj" && semis === 7) push([root + "sus4", chord], "replace", "Vsus4 ואז V: השהיה שנפתרת");

  // Lead into it: its own dominant, or a passing diminished chord.
  if (a.func !== "X" && cls !== "dim" && cls !== "hdim") push([name(s.root + 7, "7")], "before", `להכין אותו עם הדומיננטה שלו: ${name(s.root + 7, "7")} מושך אל ${chord}`);
  if (cls === "min" || cls === "maj") push([name(s.root + 11, "dim7")], "before", `מוקטן מעבר: ${name(s.root + 11, "dim7")} עולה בחצי טון אל ${chord}`);

  // With a next chord: make this chord its dominant, or a tritone sub into it.
  if (next) {
    const ns = shapeOf(next);
    if (ns && (cls === "min" || cls === "maj") && (s.root - ns.root + 12) % 12 === 7 && a.func !== "D") {
      push([root + "7"], "replace", `דומיננטה משנית: ${root}7 מושך אל ${next} (V7 של האקורד הבא)`);
    }
    if (ns && cls !== "dom" && semis !== 0) {
      const tri = name(ns.root + 1, "7");
      if (tri !== chord) push([tri], "replace", `תחליף טריטון אל ${next}: ${tri} נפתר חצי טון למטה`);
    }
  }
  return out.slice(0, 10);
}

/** How the progression ends, if it ends in a cadence. */
export function endingCadence(progression: string[], key: Key, style: Style = "basic"): string | null {
  if (progression.length < 2) return null;
  const a = analyze(progression[progression.length - 2], key, style);
  const b = analyze(progression[progression.length - 1], key, style);
  const sa = shapeOf(a.chord);
  const sb = shapeOf(b.chord);
  const semisA = sa ? (sa.root - key.tonic + 12) % 12 : -1;
  const semisB = sb ? (sb.root - key.tonic + 12) % 12 : -1;
  const home = semisB === 0 && b.func === "T";
  const realD = a.func === "D" && a.kind === "diatonic" && (semisA === 7 || semisA === 11);
  if (realD && home) return "קדנצה אותנטית: סיום סגור ויציב";
  if (a.kind === "substitute" && home) return a.roman === "♭VII7" ? "דלת אחורית: סיום רך מטון שלם מתחת" : "תחליף טריטון (♭II7-I): סיום ג'אזי";
  if (a.func === "S" && home && semisA === 1) return "קדנצה פריגית (♭II-I): סיום מזרחי, חצי טון למטה";
  if (a.func === "S" && home && semisA === 10 && !key.minor) return "קדנצה מיקסולידית (♭VII-I): סיום רוק";
  if (a.func === "S" && home) return "קדנצה פלגאלית: סיום רך";
  if (realD && b.func === "T") return "קדנצה מדומה: נשמע כמו סיום שהתחמק";
  if (key.minor && semisA === 8 && semisB === 7) return "סיום אנדלוסי: יורד חצי טון אל הדומיננטה ומחכה";
  if (b.func === "D" && semisB === 7) return "חצי קדנצה: נעצר על הדומיננטה, מחכה להמשך";
  return null;
}
