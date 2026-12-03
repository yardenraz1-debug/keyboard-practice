// The notes of a score as one timeline, shared by the sheet view, the falling notes and the sound.
// Times are in milliseconds at the score's own tempo (100%); the player scales them.
// No browser or database code here, so it can be unit-tested.

export interface ScoreNote {
  /** Element id in the rendered sheet (Verovio), or a made-up id for MIDI files. */
  id: string;
  pitch: number; // MIDI number, 60 = middle C
  on: number;
  off: number;
  /** 1 = upper staff (usually right hand), 2 = lower staff (left hand). */
  staff: number;
}

export interface ScoreMeasure {
  /** The bar number as printed (repeats play the same number twice). */
  n: number;
  on: number;
  id?: string;
}

export interface ScoreModel {
  notes: ScoreNote[]; // sorted by on
  measures: ScoreMeasure[]; // in playing order
  duration: number;
  /** Quarter notes per minute at 100%, when the score says. */
  tempo: number | null;
  minPitch: number;
  maxPitch: number;
}

export interface TimemapEntry {
  tstamp: number;
  on?: string[];
  off?: string[];
  tempo?: number;
  measureOn?: string;
}

/**
 * Verovio plays repeats (and 1st/2nd endings) as copies whose ids end in "-rend2", "-rend3"...; only the
 * original is drawn. Map a copy back to the drawn element.
 */
export const drawnId = (id: string) => id.replace(/-rend\d+$/, "");

/**
 * Build the timeline from Verovio's timemap. Repeats appear as the same (drawn) note twice, which is
 * fine: every "on" is paired with the next "off" of that id.
 */
export function fromTimemap(
  timemap: TimemapEntry[],
  pitchOf: (id: string) => number | null,
  staffOf: (id: string) => number,
  measureNumber: (id: string, index: number) => number,
): ScoreModel {
  const open = new Map<string, number[]>(); // id -> start times not yet closed
  const notes: ScoreNote[] = [];
  const measures: ScoreMeasure[] = [];
  const pitchCache = new Map<string, number | null>();
  let tempo: number | null = null;
  let end = 0;
  for (const e of timemap) {
    end = Math.max(end, e.tstamp);
    if (tempo === null && e.tempo) tempo = e.tempo;
    for (const raw of e.off ?? []) {
      const id = drawnId(raw);
      const starts = open.get(id);
      const on = starts?.shift();
      if (on === undefined) continue;
      if (!pitchCache.has(id)) pitchCache.set(id, pitchOf(id));
      const pitch = pitchCache.get(id);
      if (pitch !== null && pitch !== undefined && pitch > 0) notes.push({ id, pitch, on, off: Math.max(e.tstamp, on + 30), staff: staffOf(id) });
    }
    for (const raw of e.on ?? []) {
      const id = drawnId(raw);
      const list = open.get(id) ?? [];
      list.push(e.tstamp);
      open.set(id, list);
    }
    if (e.measureOn) {
      const id = drawnId(e.measureOn);
      measures.push({ id, n: measureNumber(id, measures.length), on: e.tstamp });
    }
  }
  return finish(notes, measures, end, tempo);
}

export interface MidiLike {
  tracks: { notes: { midi: number; time: number; duration: number }[] }[];
  duration: number;
  header: {
    tempos: { bpm: number; ticks: number }[];
    timeSignatures: { ticks: number; timeSignature: number[] }[];
    ppq: number;
    ticksToSeconds: (ticks: number) => number;
  };
  durationTicks: number;
}

/** A MIDI file: notes per track; with one track, notes below middle C count as the left hand. */
export function fromMidi(midi: MidiLike): ScoreModel {
  const notes: ScoreNote[] = [];
  const withNotes = midi.tracks.filter((t) => t.notes.length);
  withNotes.forEach((t, ti) => {
    t.notes.forEach((n, i) => {
      const staff = withNotes.length > 1 ? (ti === 0 ? 1 : 2) : n.midi >= 60 ? 1 : 2;
      notes.push({ id: `m${ti}-${i}`, pitch: n.midi, on: n.time * 1000, off: (n.time + Math.max(n.duration, 0.03)) * 1000, staff });
    });
  });
  // Bars from the time signatures (4/4 when none).
  const measures: ScoreMeasure[] = [];
  const sigs = midi.header.timeSignatures.length ? [...midi.header.timeSignatures].sort((a, b) => a.ticks - b.ticks) : [{ ticks: 0, timeSignature: [4, 4] }];
  const endTicks = midi.durationTicks;
  let n = 1;
  for (let s = 0; s < sigs.length; s++) {
    const [num, den] = sigs[s].timeSignature;
    const barTicks = Math.max(1, Math.round(midi.header.ppq * num * (4 / den)));
    const stop = s + 1 < sigs.length ? sigs[s + 1].ticks : endTicks;
    for (let t = sigs[s].ticks; t < stop && measures.length < 5000; t += barTicks) {
      measures.push({ n: n++, on: midi.header.ticksToSeconds(t) * 1000 });
    }
  }
  const tempo = midi.header.tempos[0]?.bpm ? Math.round(midi.header.tempos[0].bpm) : null;
  return finish(notes, measures, midi.duration * 1000, tempo);
}

function finish(notes: ScoreNote[], measures: ScoreMeasure[], end: number, tempo: number | null): ScoreModel {
  notes.sort((a, b) => a.on - b.on || a.pitch - b.pitch);
  let min = 127;
  let max = 0;
  for (const n of notes) {
    if (n.pitch < min) min = n.pitch;
    if (n.pitch > max) max = n.pitch;
    if (n.off > end) end = n.off;
  }
  if (!notes.length) {
    min = 60;
    max = 72;
  }
  return { notes, measures, duration: end, tempo, minPitch: min, maxPitch: max };
}

/**
 * Loop from bar `from` to the end of bar `to` (printed numbers). With repeats, the first time `from`
 * is played, and the first `to` after it. Null when the bars aren't in the score.
 */
export function barRange(model: ScoreModel, from: number, to: number): { start: number; end: number } | null {
  const ms = model.measures;
  const i = ms.findIndex((m) => m.n === from);
  if (i < 0) return null;
  let j = -1;
  for (let k = i; k < ms.length; k++) {
    if (ms[k].n === to) {
      j = k;
      break;
    }
  }
  if (j < 0) return null;
  const end = j + 1 < ms.length ? ms[j + 1].on : model.duration;
  return end > ms[i].on ? { start: ms[i].on, end } : null;
}

/** The printed bar number playing at a time. */
export function barAt(model: ScoreModel, t: number): number | null {
  const ms = model.measures;
  if (!ms.length) return null;
  let lo = 0;
  let hi = ms.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ms[mid].on <= t) lo = mid;
    else hi = mid - 1;
  }
  return ms[lo].on <= t ? ms[lo].n : ms[0].n;
}

/** First note index with on >= t. */
export function firstNoteFrom(notes: ScoreNote[], t: number): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].on < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Notes sounding at time t (for highlighting). Notes are short, so looking back a few seconds is enough. */
export function soundingAt(notes: ScoreNote[], t: number, lookBack = 8000): ScoreNote[] {
  const out: ScoreNote[] = [];
  const end = firstNoteFrom(notes, t + 0.001);
  for (let i = firstNoteFrom(notes, t - lookBack); i < end; i++) if (notes[i].off > t) out.push(notes[i]);
  return out;
}

/** "תיבות 9-16" / "bars 9-16" / "תיבה 5" -> [9, 16] / [5, 5]; null when the name has no bar numbers. */
export function sectionBars(name: string): [number, number] | null {
  const range = name.match(/(\d+)\s*[-–־]\s*(\d+)/);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    return a <= b ? [a, b] : [b, a];
  }
  const one = name.match(/(?:תיבה|bar|m\.?)\s*(\d+)/i);
  return one ? [Number(one[1]), Number(one[1])] : null;
}

export const SCORE_FORMATS = ["musicxml", "mxl", "mei", "krn", "abc", "midi"] as const;
export type ScoreFormat = (typeof SCORE_FORMATS)[number];

/** File name -> format, or null when the app can't open it. */
export function formatOf(fileName: string): ScoreFormat | null {
  const ext = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  switch (ext) {
    case "musicxml":
    case "xml":
      return "musicxml";
    case "mxl":
      return "mxl";
    case "mei":
      return "mei";
    case "krn":
      return "krn";
    case "abc":
      return "abc";
    case "mid":
    case "midi":
      return "midi";
    default:
      return null;
  }
}

/** A readable title from a file name: "fur_elise-piano.musicxml" -> "fur elise piano". */
export function titleFromFileName(fileName: string): string {
  return (
    fileName
      .replace(/\.[a-z0-9]+$/i, "")
      .replace(/[_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || "תווים"
  );
}

/** Title and composer written inside a text score, when there are any. */
export function titleFromText(text: string, format: ScoreFormat): { title?: string; composer?: string } {
  const clean = (s?: string) => s?.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 120) || undefined;
  const ent = (s?: string) => s?.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  if (format === "musicxml") {
    const title = text.match(/<work-title>([\s\S]*?)<\/work-title>/)?.[1] ?? text.match(/<movement-title>([\s\S]*?)<\/movement-title>/)?.[1];
    const composer = text.match(/<creator[^>]*type="composer"[^>]*>([\s\S]*?)<\/creator>/)?.[1];
    return { title: clean(ent(title)), composer: clean(ent(composer)) };
  }
  if (format === "krn") {
    const title = text.match(/^!!!OTL[^:]*:\s*(.+)$/m)?.[1];
    const composer = text.match(/^!!!COM[^:]*:\s*(.+)$/m)?.[1];
    return { title: clean(title), composer: clean(composer) };
  }
  if (format === "abc") {
    return { title: clean(text.match(/^T:\s*(.+)$/m)?.[1]), composer: clean(text.match(/^C:\s*(.+)$/m)?.[1]) };
  }
  if (format === "mei") {
    const title = text.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1];
    const composer = text.match(/<(?:composer|persName[^>]*role="composer")[^>]*>([\s\S]*?)<\//)?.[1];
    return { title: clean(ent(title)), composer: clean(ent(composer)) };
  }
  return {};
}
