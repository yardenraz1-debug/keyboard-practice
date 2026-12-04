// The progression helper: which key a list of chords is in, what each chord does there (degree, function:
// טוניקה / סובדומיננטה / דומיננטה), how much tension it has, and which chord could come next to build up
// tension, keep it, or release it. No browser or server code here, so it is unit-tested.

import { intervals, parseChord, pitchClass } from "./chords";
import { rootName, spell } from "./theory";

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

type Triad = "maj" | "min" | "dim" | "aug" | "sus" | "5";
type Seventh = "" | "7" | "maj7" | "m7" | "m7b5" | "dim7";

interface Shape {
  root: number;
  triad: Triad;
  seventh: Seventh;
  bass: number;
  extra: boolean; // 6, 9, add9...
}

function shapeOf(chord: string): Shape | null {
  const c = parseChord(chord);
  if (!c) return null;
  const ivs = intervals(c.quality).map((n) => n % 12);
  const has = (n: number) => ivs.includes(n);
  let triad: Triad = has(3) ? (has(6) && !has(7) ? "dim" : "min") : has(4) ? (has(8) && !has(7) ? "aug" : "maj") : has(2) || has(5) ? "sus" : "5";
  let seventh: Seventh = "";
  if (has(10)) seventh = triad === "dim" ? "m7b5" : triad === "min" ? "m7" : "7";
  else if (has(11)) seventh = "maj7";
  else if (triad === "dim" && has(9)) seventh = "dim7";
  if (/^m7b5|ø/.test(c.quality)) {
    triad = "dim";
    seventh = "m7b5";
  }
  const root = pitchClass(c.root);
  return { root, triad, seventh, bass: c.bass ? pitchClass(c.bass) : root, extra: /6|9|add|11|13/.test(c.quality) };
}

// Scale degrees: semitones above the tonic -> expected triad, function, base tension.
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
// Chords borrowed from the parallel key: semitones -> triad, function, tension, note.
const BORROWED_IN_MAJOR: Record<number, { triad: Triad; func: Func; tension: number; numeral: string }> = {
  5: { triad: "min", func: "S", tension: 4.5, numeral: "iv" },
  8: { triad: "maj", func: "S", tension: 4, numeral: "♭VI" },
  10: { triad: "maj", func: "S", tension: 5, numeral: "♭VII" },
  3: { triad: "maj", func: "T", tension: 3, numeral: "♭III" },
  0: { triad: "min", func: "T", tension: 2, numeral: "i" },
};
const BORROWED_IN_MINOR: Record<number, { triad: Triad; func: Func; tension: number; numeral: string; note: string }> = {
  5: { triad: "maj", func: "S", tension: 3.5, numeral: "IV", note: "IV מז'ורי (צבע דורי)" },
  0: { triad: "maj", func: "T", tension: 0.5, numeral: "I", note: "טוניקה מז'ורית (סיום פיקארדי)" },
};

const SEMI_NUMERAL = ["I", "♭II", "II", "♭III", "III", "IV", "♭V", "V", "♭VI", "VI", "♭VII", "VII"];

function numeral(base: string, triad: Triad, seventh: Seventh): string {
  const lower = triad === "min" || triad === "dim";
  let n = lower ? base.replace(/[IV]+/, (r) => r.toLowerCase()) : base;
  if (seventh === "m7b5") n += "ø7";
  else if (seventh === "dim7") n += "°7";
  else if (triad === "dim") n += "°";
  else if (triad === "aug") n += "+";
  if (seventh === "7" || seventh === "m7") n += "7";
  if (seventh === "maj7") n += "maj7";
  if (triad === "sus") n += "sus";
  return n;
}

export interface Analysis {
  chord: string;
  roman: string;
  func: Func;
  kind: "diatonic" | "secondary" | "borrowed" | "chromatic";
  /** For a secondary dominant: the degree it leads to, e.g. "ii". */
  target?: { semis: number; roman: string };
  tension: number;
  /** One line in Hebrew about what the chord does here. */
  note: string;
}

/** What a chord does in a key. */
export function analyze(chord: string, key: Key): Analysis {
  const s = shapeOf(chord);
  if (!s) return { chord, roman: "?", func: "X", kind: "chromatic", tension: 5, note: "אקורד לא מזוהה" };
  const semis = (s.root - key.tonic + 12) % 12;
  const scale = key.minor ? MINOR : MAJOR;
  const deg = scale[semis];
  const triadForMatch: Triad = s.triad === "sus" ? (deg?.triads[0] ?? "maj") : s.triad;
  let mods = 0;
  if (s.seventh) mods += s.seventh === "dim7" ? 1 : 0.5;
  if (s.triad === "sus") mods += 1;
  if (s.triad === "aug") mods += 2;
  if (s.extra) mods += 0.3;
  if (s.bass !== s.root) mods += 0.5;
  const clamp = (x: number) => Math.round(Math.min(10, Math.max(0, x)) * 10) / 10;

  // A dominant 7th (or major chord) a fifth above a degree, when it isn't simply that key's own chord: V/x.
  const domLike = (s.triad === "maj" && (s.seventh === "" || s.seventh === "7")) || s.seventh === "7";
  const isOwnV = deg?.func === "D" && semis === 7;
  const diatonicAsIs = !!deg && deg.triads.includes(triadForMatch) && !(s.seventh === "7" && !isOwnV && !(key.minor && semis === 10));
  // Plain major triads that are common borrowed chords (IV in minor, a major tonic) read as borrowed, not V/x.
  const borrowedFirst = !s.seventh && (key.minor ? BORROWED_IN_MINOR[semis] : BORROWED_IN_MAJOR[semis])?.triad === triadForMatch;
  if (!diatonicAsIs && domLike && !borrowedFirst) {
    const targetSemis = (semis + 5) % 12;
    const target = scale[targetSemis];
    if (target && target.triads[0] !== "dim" && targetSemis !== (key.minor ? 0 : -1)) {
      const tr = numeral(target.numeral, target.triads[0], "");
      return {
        chord,
        roman: `V${s.seventh === "7" ? "7" : ""}/${tr}`,
        func: "D",
        kind: "secondary",
        target: { semis: targetSemis, roman: tr },
        tension: clamp(6.5 + (s.seventh ? 0.5 : 0)),
        note: `דומיננטה משנית: מושכת אל ${tr}`,
      };
    }
  }
  if (deg && diatonicAsIs) {
    let tension = deg.tension + mods;
    if (semis === 7 && s.seventh === "7") tension = 8;
    if (semis === 7 && s.triad === "sus") tension = 7.5;
    if (key.minor && semis === 7 && s.triad === "min") tension = 5.5;
    // The cadential 6-4: the tonic with its fifth in the bass wants to go to V.
    if (semis === 0 && (s.bass - s.root + 12) % 12 === 7) {
      return { chord, roman: numeral(deg.numeral, triadForMatch, s.seventh) + "64", func: "D", kind: "diatonic", tension: 6, note: "קוורטסקסט קדנציאלי: טוניקה עם הקווינטה בבס, מוליך לדומיננטה" };
    }
    const r = numeral(deg.numeral, triadForMatch, s.seventh);
    return { chord, roman: r, func: deg.func, kind: "diatonic", tension: clamp(tension), note: `${FUNC_HE[deg.func]}: ${FUNC_HINT[deg.func]}` };
  }
  if (!key.minor) {
    const b = BORROWED_IN_MAJOR[semis];
    if (b && b.triad === triadForMatch) {
      return { chord, roman: numeral(b.numeral.replace(/[iv]+/, (x) => x.toUpperCase()), b.triad, s.seventh), func: b.func, kind: "borrowed", tension: clamp(b.tension + mods), note: "מושאל מהמינור: צבע כהה ודרמטי" };
    }
  } else {
    const b = BORROWED_IN_MINOR[semis];
    if (b && b.triad === triadForMatch) {
      return { chord, roman: numeral(b.numeral, b.triad, s.seventh), func: b.func, kind: "borrowed", tension: clamp(b.tension + mods), note: b.note };
    }
  }
  return { chord, roman: numeral(SEMI_NUMERAL[semis], s.triad, s.seventh), func: "X", kind: "chromatic", tension: clamp(5 + mods), note: "מחוץ לסולם: צבע מפתיע" };
}

/** The keys a progression is most likely in (best first). */
export function detectKeys(chords: string[]): { key: Key; score: number }[] {
  const list = chords.filter((c) => shapeOf(c));
  if (!list.length) return [{ key: { tonic: 0, minor: false }, score: 0 }];
  return ALL_KEYS.map((key) => {
    let score = key.minor ? 0 : 0.1;
    list.forEach((c, i) => {
      const a = analyze(c, key);
      score += a.kind === "diatonic" ? 2 : a.kind === "secondary" ? 0.8 : a.kind === "borrowed" ? 0.5 : -1.5;
      const sh = shapeOf(c)!;
      const isTonic = a.func === "T" && a.kind === "diatonic" && sh.root === key.tonic;
      if (isTonic && i === 0) score += 1.5;
      if (isTonic && i === list.length - 1) score += 1;
    });
    return { key, score };
  }).sort((a, b) => b.score - a.score);
}

/** The chords of a key worth offering: diatonic, common sevenths, secondary dominants, borrowed. */
// Which scale step each semitone above the tonic is written as (so D major's 7th is C#, not Db).
const STEP_OF = [1, 2, 2, 3, 3, 4, 4, 5, 6, 6, 7, 7];

/** A chord root spelled in a key: (D major, 11) -> "C#". Falls back to a plain name instead of E#, Cb or double sharps. */
export function rootInKey(key: Key, semis: number): string {
  const s = ((semis % 12) + 12) % 12;
  const name = spell(rootName(key.tonic, key.minor), STEP_OF[s], s);
  return /^(E#|B#|Cb|Fb)$|##|bb/.test(name) ? rootName((key.tonic + s) % 12, false) : name;
}

export function keyChords(key: Key): { chord: string; group: "diatonic" | "color" }[] {
  const name = (semis: number, suffix: string) => rootInKey(key, semis) + suffix;
  const diatonic = key.minor
    ? [name(0, "m"), name(2, "dim"), name(3, ""), name(5, "m"), name(7, ""), name(8, ""), name(10, ""), name(7, "m")]
    : [name(0, ""), name(2, "m"), name(4, "m"), name(5, ""), name(7, ""), name(9, "m"), name(11, "dim")];
  const color = key.minor
    ? [name(7, "7"), name(7, "sus4"), name(2, "m7b5"), name(11, "dim7"), name(5, ""), name(0, "7")]
    : [name(7, "7"), name(7, "sus4"), name(2, "m7"), name(5, "maj7"), name(0, "maj7"), name(2, "7"), name(4, "7"), name(9, "7"), name(0, "7"), name(5, "m"), name(8, ""), name(10, "")];
  return [...diatonic.map((chord) => ({ chord, group: "diatonic" as const })), ...color.map((chord) => ({ chord, group: "color" as const }))];
}

export type Goal = "build" | "keep" | "release";
export const GOAL_HE: Record<Goal, string> = { build: "להגביר מתח", keep: "לשמור על המתח", release: "להרפות" };

export interface Suggestion {
  chord: string;
  analysis: Analysis;
  reason: string;
  score: number;
}

/** Why moving from `a` to `b` works, and how well (a bonus), in Hebrew. */
function motion(a: Analysis, b: Analysis, key: Key): { bonus: number; reason: string } | null {
  const sa = shapeOf(a.chord);
  const sb = shapeOf(b.chord);
  if (!sa || !sb) return null;
  const semisA = (sa.root - key.tonic + 12) % 12;
  const semisB = (sb.root - key.tonic + 12) % 12;
  const isTonic = (x: Analysis, s: number) => s === 0 && x.func === "T";
  const opts: { bonus: number; reason: string }[] = [];
  const realD = a.func === "D" && a.kind !== "secondary" && (semisA === 7 || semisA === 11);
  if (key.minor && semisA === 10 && sa.triad === "maj") {
    if (semisB === 0 && b.func === "T") opts.push({ bonus: 3, reason: "חזרה הביתה מהמדרגה השביעית (VII-i): סיום רך בלי צליל מוביל, נפוץ בפופ ורוק" });
    if (semisB === 3) opts.push({ bonus: 3, reason: "VII מתפקד כדומיננטה של III (המז'ור המקביל)" });
  }
  if (a.kind === "secondary" && a.target && semisB === a.target.semis) {
    if (b.kind === "secondary") opts.push({ bonus: 3, reason: "שרשרת דומיננטות: כל אקורד מושך אל הבא בקווינטה יורדת" });
    else opts.push({ bonus: 5, reason: `הדומיננטה המשנית נפתרת אל ${a.target.roman}, כמו קדנצה קטנה` });
  }
  if (sa.triad === "sus" && sb.root === sa.root && sb.triad !== "sus") opts.push({ bonus: 4, reason: "פתרון ההשהיה: הקוורטה יורדת לטרצה" });
  if (realD && isTonic(b, semisB)) opts.push({ bonus: 4, reason: "קדנצה אותנטית: הדומיננטה נפתרת לטוניקה, הסיום הכי חזק" });
  if (realD && b.func === "T" && semisB !== 0) opts.push({ bonus: 2.5, reason: "קדנצה מדומה: מצפים לטוניקה ומקבלים הפתעה, המתח לא נפתר עד הסוף" });
  if (a.func === "S" && isTonic(b, semisB)) opts.push({ bonus: 2.5, reason: "קדנצה פלגאלית (\"אמן\"): הרפיה רכה" });
  if (a.func === "S" && b.func === "D") opts.push({ bonus: 2, reason: "הכנה לדומיננטה: המתח עולה לקראת פתרון" });
  if (a.func === "T" && b.func === "S") opts.push({ bonus: 1.5, reason: "יציאה מהבית: התחלת תנועה" });
  if (a.func === "T" && b.func === "D") opts.push({ bonus: 1, reason: "קפיצה ישר לדומיננטה: מתח מהיר" });
  if (b.kind === "secondary" && b.target) opts.push({ bonus: 1.8, reason: `דומיננטה משנית: יוצרת משיכה חזקה אל ${b.target.roman}` });
  if (b.kind === "borrowed") opts.push({ bonus: 1.2, reason: b.note });
  if (sb.root === sa.root && sb.seventh && !sa.seventh) opts.push({ bonus: 1.5, reason: "אותו אקורד עם ספטימה: יותר מתח, אותו בסיס" });
  if (sb.root === sa.root && sb.triad === "sus" && sa.triad !== "sus") opts.push({ bonus: 1.5, reason: "השהיה (sus): הטרצה מתעכבת, נוצרת ציפייה" });
  if (a.func === b.func && a.func !== "X" && a.kind !== "secondary" && b.kind !== "secondary" && sb.root !== sa.root && !(key.minor && (semisA === 10 || semisB === 10))) opts.push({ bonus: 1.2, reason: `תחליף באותה פונקציה (${FUNC_HE[a.func]}): צבע אחר, מתח דומה` });
  if ((semisB - semisA + 12) % 12 === 5) opts.push({ bonus: 1.5, reason: "תנועה בקווינטה יורדת: המעבר הכי טבעי בהרמוניה" });
  if (b.func === "T" && semisB === 0 && a.func !== "T") opts.push({ bonus: 1, reason: "חזרה הביתה לטוניקה" });
  if (!opts.length) return { bonus: 0, reason: b.func === "X" ? "צבע מחוץ לסולם" : `${FUNC_HE[b.func]}: ${FUNC_HINT[b.func]}` };
  return opts.sort((x, y) => y.bonus - x.bonus)[0];
}

/** Everyday chords first: plain diatonic triads and V7 before diminished, borrowed or outside chords. */
function commonness(b: Analysis): number {
  const s = shapeOf(b.chord);
  if (!s) return 0;
  if (b.kind === "diatonic") {
    if (s.triad === "dim") return -0.6;
    if (!s.seventh && s.triad !== "sus") return 1.2;
    if (b.roman === "V7") return 1;
    return 0.4;
  }
  if (b.kind === "secondary") return 0;
  if (b.kind === "borrowed") return -0.2;
  return -1;
}

/** Next-chord ideas for each goal, given the progression so far. */
export function suggestNext(progression: string[], key: Key, perGoal = 4): Record<Goal, Suggestion[]> {
  const candidates = keyChords(key).map((c) => c.chord);
  const result: Record<Goal, Suggestion[]> = { build: [], keep: [], release: [] };
  const last = progression[progression.length - 1];
  if (!last) {
    // Nothing yet: start at home, or somewhere less settled.
    const tonic = candidates[0];
    result.release.push({ chord: tonic, analysis: analyze(tonic, key), reason: "להתחיל בבית: הטוניקה קובעת את הסולם", score: 10 });
    const rel = key.minor ? candidates[2] : candidates[5];
    result.keep.push({ chord: rel, analysis: analyze(rel, key), reason: "להתחיל באקורד קרוב לטוניקה, קצת יותר רך", score: 5 });
    const iv = candidates[3];
    result.build.push({ chord: iv, analysis: analyze(iv, key), reason: "להתחיל מחוץ לבית: תחושה של תנועה מההתחלה", score: 5 });
    return result;
  }
  const a = analyze(last, key);
  for (const chord of candidates) {
    if (chord === last) continue;
    const b = analyze(chord, key);
    const m0 = motion(a, b, key);
    if (!m0) continue;
    const m = { ...m0, bonus: m0.bonus + commonness(b) };
    const delta = b.tension - a.tension;
    // Build: clearly more tension. Keep: about the same (or a deceptive cadence). Release: clearly less.
    if (delta >= 0.8) result.build.push({ chord, analysis: b, reason: m.reason, score: m.bonus + Math.min(delta, 4) * 0.5 });
    const deceptive = m.reason.startsWith("קדנצה מדומה");
    if (Math.abs(delta) <= 1.6 || deceptive) result.keep.push({ chord, analysis: b, reason: m.reason, score: m.bonus + (deceptive ? 2 : 0) + (a.func === b.func ? 1 : 0) - Math.abs(delta) * 0.3 });
    if (delta <= -1 && !deceptive) result.release.push({ chord, analysis: b, reason: m.reason, score: m.bonus + Math.min(-delta, 6) * 0.3 + (b.func === "T" ? 1 : 0) });
  }
  for (const g of Object.keys(result) as Goal[]) {
    const seen = new Set<string>();
    result[g] = result[g]
      .sort((x, y) => y.score - x.score)
      .filter((s) => (seen.has(s.chord) ? false : (seen.add(s.chord), true)))
      .slice(0, perGoal);
  }
  return result;
}

/** How the progression ends, if it ends in a cadence. */
export function endingCadence(progression: string[], key: Key): string | null {
  if (progression.length < 2) return null;
  const a = analyze(progression[progression.length - 2], key);
  const b = analyze(progression[progression.length - 1], key);
  const sb = shapeOf(b.chord);
  const semisB = sb ? (sb.root - key.tonic + 12) % 12 : -1;
  const sa = shapeOf(a.chord);
  const semisA = sa ? (sa.root - key.tonic + 12) % 12 : -1;
  const realD = a.func === "D" && a.kind !== "secondary" && (semisA === 7 || semisA === 11);
  if (realD && semisB === 0 && b.func === "T") return "קדנצה אותנטית: סיום סגור ויציב";
  if (a.func === "S" && semisB === 0 && b.func === "T") return "קדנצה פלגאלית: סיום רך";
  if (realD && b.func === "T") return "קדנצה מדומה: נשמע כמו סיום שהתחמק";
  if (b.func === "D" && semisB === 7) return "חצי קדנצה: נעצר על הדומיננטה, מחכה להמשך";
  return null;
}
