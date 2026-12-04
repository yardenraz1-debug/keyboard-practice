// Chord sheets: reading them (chords over lyrics, ChordPro "[C]text", Ultimate Guitar "[ch]C[/ch]"),
// transposing, simplifying, and which piano keys make each chord. No browser or server code here.
//
// A song is kept as ChordPro-style text: "[Am]שלום [G]עולם". A line of only chords is "[Am] [G] [F]".
// Section titles are lines like "פזמון:" or "[Chorus]" (a bracket that isn't a chord) and stay as text.

const NOTE_RE = "[A-G](?:#|b)?";
const QUALITY_RE =
  "(?:maj|Maj|M|min|m|dim|aug|sus|add|°|ø|\\+|-)?(?:\\d{1,2})?(?:(?:maj|Maj|sus|add|b|#|\\+|-|no|omit|dim|aug|M)?\\d{1,2})*(?:alt)?(?:\\([^)\\s]{1,8}\\))?";
const CHORD_RE = new RegExp(`^(${NOTE_RE})(${QUALITY_RE})(?:\\/(${NOTE_RE}))?$`);

export interface ParsedChord {
  root: string;
  quality: string;
  bass: string | null;
}

export function parseChord(s: string): ParsedChord | null {
  const m = s.trim().match(CHORD_RE);
  return m ? { root: m[1], quality: m[2] ?? "", bass: m[3] ?? null } : null;
}

export const isChord = (s: string) => parseChord(s) !== null;

// ---------- reading ----------

/** Words allowed on a chord line besides chords: bar marks, repeat counts, labels like "Intro:". */
function isChordLineToken(t: string): boolean {
  return /^(\||\|\||-+|\/|%|\.+|x\d+|\(x\d+\)|\d+x|N\.?C\.?|\(|\)|:)$/i.test(t) || isChord(t.replace(/^\(|\)$/g, ""));
}

/** A line made only of chords (and bar marks), with at least one chord. A leading "Intro:" label is allowed. */
export function isChordLine(line: string): boolean {
  let body = line.trim();
  if (!body) return false;
  const label = body.match(/^([^\s:]{1,20}):\s+(.+)$/);
  if (label && !isChord(label[1])) body = label[2];
  const tokens = body.split(/\s+/).filter(Boolean);
  return tokens.some((t) => isChord(t.replace(/^\(|\)$/g, ""))) && tokens.every(isChordLineToken);
}

/**
 * Chord sites are often a character off (more so in Hebrew): a chord on the space before a word, or on
 * the word's 2nd letter, belongs to the start of that word.
 */
function snapToWord(lyrics: string, col: number): number {
  if (col >= lyrics.length) return col;
  if (lyrics[col] === " " && lyrics[col + 1] && lyrics[col + 1] !== " ") return col + 1;
  if (col > 0 && lyrics[col] !== " " && lyrics[col - 1] !== " " && (col === 1 || lyrics[col - 2] === " ")) return col - 1;
  return col;
}

/** Merge a chord line above a lyric line into ChordPro, by character position. */
export function mergeChordLine(chords: string, lyrics: string): string {
  const marks: { col: number; chord: string }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(chords))) marks.push({ col: snapToWord(lyrics, m.index), chord: m[0] });
  let out = "";
  let pos = 0;
  for (const { col, chord } of marks) {
    const c = isChord(chord.replace(/^\(|\)$/g, "")) ? chord.replace(/^\(|\)$/g, "") : null;
    if (col > pos && pos < lyrics.length) {
      const to = Math.min(col, lyrics.length);
      out += lyrics.slice(pos, to);
      pos = to;
    }
    // A chord past the end of the words: a space keeps it apart from the last word.
    if (col >= lyrics.length && out && !/\s$/.test(out)) out += " ";
    if (c) out += `[${c}]`;
  }
  out += lyrics.slice(pos);
  return out.replace(/\](\[)/g, "] $1");
}

/** Chord line with no lyrics under it: "[Am] [G] [F]" (keeps "Intro:" as text). */
function chordLineToPro(line: string): string {
  const label = line.trim().match(/^([^\s:]{1,20}):\s+(.+)$/);
  const prefix = label && !isChord(label[1]) ? `${label[1]}: ` : "";
  const body = prefix ? label![2] : line.trim();
  return (
    prefix +
    body
      .split(/\s+/)
      .map((t) => {
        const c = t.replace(/^\(|\)$/g, "");
        return isChord(c) ? `[${c}]` : t;
      })
      .join(" ")
  );
}

/** Ultimate Guitar's markup ("[ch]C[/ch]", "[tab]...[/tab]") to plain chords-over-lyrics text. */
export function fromUltimateGuitar(content: string): string {
  return content
    .replace(/\r/g, "")
    .replace(/\[\/?tab\]/g, "")
    .replace(/\[ch\]([^[]+?)\[\/ch\]/g, "$1");
}

/** Any chord sheet text -> ChordPro text. */
export function toChordPro(raw: string): string {
  let text = raw.replace(/\r\n?/g, "\n").replace(/ /g, " ").replace(/\t/g, "    ");
  if (/\[ch\]/.test(text)) text = fromUltimateGuitar(text);
  const lines = text.split("\n").map((l) => l.replace(/\s+$/, ""));
  // Already ChordPro: keep as it is.
  const proLines = lines.filter((l) => /\[[A-G][^\]]*\]/.test(l) && [...l.matchAll(/\[([^\]]+)\]/g)].some((m) => isChord(m[1])));
  if (proLines.length >= 2 && !lines.some(isChordLine)) return tidy(lines).join("\n");

  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isChordLine(line)) {
      const next = lines[i + 1];
      if (next !== undefined && next.trim() && !isChordLine(next) && !isSectionTitle(next)) {
        out.push(mergeChordLine(line, next));
        i++;
      } else out.push(chordLineToPro(line));
    } else out.push(line);
  }
  return tidy(out).join("\n");
}

function tidy(lines: string[]): string[] {
  // No more than one empty line in a row; none at the start or end.
  const out: string[] = [];
  for (const l of lines) {
    if (!l.trim() && (!out.length || !out[out.length - 1].trim())) continue;
    out.push(l.replace(/\s+$/, ""));
  }
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out;
}

/** "פזמון:", "Chorus", "[Verse 1]", "בית 2" and similar. */
export function isSectionTitle(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 30) return false;
  if (/^\[[^\]]+\]$/.test(t)) return !isChord(t.slice(1, -1));
  return /^(פזמון|בית|גשר|פתיחה|סיום|מעבר|סולו|אינטרו|chorus|verse|bridge|intro|outro|pre-?chorus|solo|interlude|hook|refrain)\b[^:]{0,12}:?$/i.test(t) || /:$/.test(t);
}

// ---------- the song as lines of segments ----------

export interface Segment {
  chord: string | null;
  text: string;
}
export type SongLine = { kind: "blank" } | { kind: "section"; text: string } | { kind: "music"; segments: Segment[]; chordsOnly: boolean };

export function songLines(pro: string): SongLine[] {
  return pro.split("\n").map((line): SongLine => {
    if (!line.trim()) return { kind: "blank" };
    const parts: Segment[] = [];
    const re = /\[([^\]]+)\]/g;
    let last = 0;
    let pending: string | null = null;
    let m: RegExpExecArray | null;
    let any = false;
    while ((m = re.exec(line))) {
      if (!isChord(m[1])) continue;
      any = true;
      const text = line.slice(last, m.index);
      if (text || pending !== null) parts.push({ chord: pending, text });
      pending = m[1];
      last = m.index + m[0].length;
    }
    if (!any) return isSectionTitle(line) ? { kind: "section", text: line.trim().replace(/^\[|\]$/g, "") } : { kind: "music", segments: [{ chord: null, text: line }], chordsOnly: false };
    parts.push({ chord: pending, text: line.slice(last) });
    const chordsOnly = parts.every((p) => !p.text.trim() || /^[\s|:/%x\d()-]*$/i.test(p.text) || /^[^\s:]{1,20}:\s*$/.test(p.text));
    return { kind: "music", segments: parts.filter((p, i) => p.chord || p.text || i === 0), chordsOnly };
  });
}

/** All chords in order (for play-along) with their line and segment index. */
export function chordSequence(lines: SongLine[]): { chord: string; line: number; seg: number }[] {
  const out: { chord: string; line: number; seg: number }[] = [];
  lines.forEach((l, li) => {
    if (l.kind !== "music") return;
    l.segments.forEach((s, si) => s.chord && out.push({ chord: s.chord, line: li, seg: si }));
  });
  return out;
}

/** Distinct chords in order of first use. */
export function chordsUsed(pro: string): string[] {
  const seen = new Set<string>();
  for (const m of pro.matchAll(/\[([^\]]+)\]/g)) if (isChord(m[1])) seen.add(m[1]);
  return [...seen];
}

// ---------- transposing ----------

const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const PC: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, F: 5, "E#": 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };

export const pitchClass = (note: string) => PC[note] ?? 0;

/** Keys usually written with flats (major: F Bb Eb Ab Db Gb; minor: Dm Gm Cm Fm Bbm Ebm). */
function flatKey(pc: number, minor: boolean): boolean {
  return minor ? [2, 7, 0, 5, 10, 3].includes(pc) : [5, 10, 3, 8, 1, 6].includes(pc);
}

/** The key of a song, guessed from its first chord ("Am" -> A minor). */
export function songKey(pro: string): { pc: number; minor: boolean; name: string } | null {
  const first = chordsUsed(pro)[0];
  const c = first ? parseChord(first) : null;
  if (!c) return null;
  const minor = /^(m|min|-)(?!aj)/.test(c.quality);
  const pc = pitchClass(c.root);
  return { pc, minor, name: (flatKey(pc, minor) ? FLATS : SHARPS)[pc] + (minor ? "m" : "") };
}

export function transposeChord(chord: string, steps: number, useFlats: boolean): string {
  const c = parseChord(chord);
  if (!c || !steps) return chord;
  const names = useFlats ? FLATS : SHARPS;
  const move = (n: string) => names[(((pitchClass(n) + steps) % 12) + 12) % 12];
  return move(c.root) + c.quality + (c.bass ? `/${move(c.bass)}` : "");
}

/** Spelling (sharps or flats) for the song after moving it by `steps`. */
export function flatsAfter(pro: string, steps: number): boolean {
  const k = songKey(pro);
  if (!k) return false;
  return flatKey((((k.pc + steps) % 12) + 12) % 12, k.minor);
}

/** Beginner chords: keep the root and major/minor (and dim), drop 7ths, sus, add and the bass note. */
export function simplifyChord(chord: string): string {
  const c = parseChord(chord);
  if (!c) return chord;
  const q = c.quality;
  if (/^(dim|°)/.test(q)) return `${c.root}dim`;
  if (/^(m|min|-)(?!aj)/.test(q)) return `${c.root}m`;
  return c.root;
}

export function mapChords(pro: string, fn: (chord: string) => string): string {
  return pro.replace(/\[([^\]]+)\]/g, (all, ch: string) => (isChord(ch) ? `[${fn(ch)}]` : all));
}

// ---------- the keys of a chord ----------

/** Semitones above the root for a chord quality. */
export function intervals(quality: string): number[] {
  const q = quality.replace(/\(.*\)/, "");
  let base: number[];
  if (/^(m7b5|ø)/.test(q)) base = [0, 3, 6, 10];
  else if (/^(dim7|°7)/.test(q)) base = [0, 3, 6, 9];
  else if (/^(dim|°)/.test(q)) base = [0, 3, 6];
  else if (/^(aug|\+)/.test(q)) base = [0, 4, 8];
  else if (/^(mM7|mmaj7|minmaj7)/i.test(q)) base = [0, 3, 7, 11];
  else if (/^(m|min|-)(?!aj)/.test(q)) base = [0, 3, 7];
  else if (/^5$/.test(q)) return [0, 7];
  else base = [0, 4, 7];
  const rest = q.replace(/^(m7b5|ø|dim7|°7|dim|°|aug|\+|mM7|mmaj7|minmaj7|min|m(?!aj)|-)/i, "");
  const add = (n: number) => !base.includes(n) && base.push(n);
  if (/sus2/.test(rest)) base = base.map((n) => (n === 3 || n === 4 ? 2 : n));
  else if (/sus/.test(rest)) base = base.map((n) => (n === 3 || n === 4 ? 5 : n));
  if (/(maj|M|Δ)7|maj9|M9|maj13/.test(rest)) add(11);
  else if (/(^|[^a-z\d#])(7|9|11|13)/.test(rest) && !/add/.test(rest)) add(10);
  if (/^6|[^\d]6/.test(rest) && !/\d6/.test(rest.replace(/^6/, ""))) add(9);
  // Altered tensions: b9 / #9, #11, b13 (C7b9, C7#9, Cmaj7#11).
  if (/b9/.test(rest)) add(13);
  else if (/#9/.test(rest)) add(15);
  else if (/9/.test(rest)) add(14);
  if (/#11/.test(rest)) add(18);
  else if (/11/.test(rest)) add(17);
  if (/b13/.test(rest)) add(20);
  else if (/13/.test(rest)) add(21);
  if (/b5/.test(rest)) base = base.map((n) => (n === 7 ? 6 : n));
  if (/#5/.test(rest)) base = base.map((n) => (n === 7 ? 8 : n));
  return base.sort((a, b) => a - b);
}

/**
 * Piano keys for a chord: right hand close to middle C (the inversion whose notes sit nearest to E4),
 * left hand the bass note (or root) in the octave below middle C.
 */
export function chordKeys(chord: string): { right: number[]; left: number[] } | null {
  const c = parseChord(chord);
  if (!c) return null;
  const root = pitchClass(c.root);
  const ivs = intervals(c.quality).map((n) => n % 12);
  const pcs = [...new Set(ivs.map((n) => (root + n) % 12))];
  let best: number[] = [];
  let bestScore = Infinity;
  for (let inv = 0; inv < pcs.length; inv++) {
    const order = [...pcs.slice(inv), ...pcs.slice(0, inv)];
    for (const start of [55, 60, 65]) {
      const notes: number[] = [];
      let p = start + ((order[0] - start) % 12 + 12) % 12;
      for (const pc of order) {
        while (((p % 12) + 12) % 12 !== pc) p++;
        notes.push(p);
        p++;
      }
      const mid = (notes[0] + notes[notes.length - 1]) / 2;
      const score = Math.abs(mid - 64) + (notes[notes.length - 1] - notes[0]) * 0.1;
      if (score < bestScore && notes[0] >= 53 && notes[notes.length - 1] <= 79) {
        bestScore = score;
        best = notes;
      }
    }
  }
  const bassPc = c.bass ? pitchClass(c.bass) : root;
  return { right: best, left: [48 + bassPc] };
}

/** Names of a chord's notes ("C E G"), for showing under the keyboard. */
export function chordNoteNames(chord: string, useFlats: boolean): string[] {
  const k = chordKeys(chord);
  const names = useFlats ? FLATS : SHARPS;
  return k ? k.right.map((p) => names[p % 12]) : [];
}
