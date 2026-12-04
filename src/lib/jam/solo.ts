// Example solos and horn backgrounds, written by the app over the chords (nothing copied from recordings).
// A solo is built from phrases with rests between them: chord tones on the beats (guide tones first),
// scale steps in between, a half step leading into each new chord, and a phrase-ending note held a little.
// A rhythm from the first phrase comes back later, the way players develop a motif. "Call" phrases are
// short and simple, to echo with the voice. Backgrounds are two horns holding guide tones (3rds and 7ths)
// that move as little as possible. No browser code here, so it is unit-tested.

import { rng, type Inst, type NoteEvent } from "./arranger";
import type { Bar, Feel } from "./chart";
import { jazzChord, type JazzChord } from "./jazzChord";

export type SoloMode = "off" | "example" | "trade" | "call";
export type SoloInst = "sax" | "trumpet" | "piano";
export type BarRole = "horn" | "you" | null;

/** Where each soloist sounds best (MIDI). */
export const SOLO_RANGE: Record<SoloInst, [number, number]> = { sax: [50, 77], trumpet: [58, 82], piano: [62, 86] };
export const SOLO_EVENT: Record<SoloInst, Inst> = { sax: "sax", trumpet: "trumpet", piano: "lead" };

export const SOLO_MODE_HE: Record<SoloMode, string> = {
  off: "בלי",
  example: "דוגמה ואז את",
  trade: "חילופי 4 תיבות",
  call: "שאלה ותשובה",
};
export const SOLO_INST_HE: Record<SoloInst, string> = { sax: "סקסופון", trumpet: "חצוצרה", piano: "פסנתר" };

/** Which bars of a chorus the soloist plays and which are hers. */
export function barRoles(mode: SoloMode, chorus: number, bars: number, offset = 0): BarRole[] {
  return Array.from({ length: bars }, (_, k) => {
    const i = k + offset;
    if (mode === "example") return chorus <= 1 ? "horn" : "you";
    if (mode === "trade") return Math.floor(i / 4) % 2 === 0 ? "horn" : "you";
    if (mode === "call") return Math.floor(i / 2) % 2 === 0 ? "horn" : "you";
    return null;
  });
}

/** Stretches of beats where the soloist plays (consecutive "horn" bars). */
export function hornWindows(roles: BarRole[], beatsPerBar: number): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  roles.forEach((r, i) => {
    if (r === "horn" && start < 0) start = i;
    if (r !== "horn" && start >= 0) {
      out.push([start * beatsPerBar, i * beatsPerBar]);
      start = -1;
    }
  });
  if (start >= 0) out.push([start * beatsPerBar, roles.length * beatsPerBar]);
  return out;
}

interface Span {
  start: number;
  end: number;
  jc: JazzChord;
}

function spansOf(bars: Bar[], beatsPerBar: number, next: string | null): Span[] {
  const out: Span[] = [];
  const raw: { start: number; end: number; symbol: string }[] = [];
  bars.forEach((b, i) => {
    let t = i * beatsPerBar;
    for (const c of b.chords) {
      raw.push({ start: t, end: t + c.beats, symbol: c.symbol });
      t += c.beats;
    }
  });
  raw.forEach((r, i) => {
    const jc = jazzChord(r.symbol, raw[i + 1]?.symbol ?? next);
    if (jc) out.push({ start: r.start, end: r.end, jc });
  });
  const after = next ? jazzChord(next) : null;
  if (after) out.push({ start: bars.length * beatsPerBar, end: bars.length * beatsPerBar + beatsPerBar, jc: after });
  return out;
}

const spanAt = (spans: Span[], beat: number) => spans.find((s) => beat >= s.start - 1e-9 && beat < s.end - 1e-9) ?? spans[spans.length - 1];
const pcOf = (m: number) => ((m % 12) + 12) % 12;

/** Pitches of a chord's pool (semitones above the root) between lo and hi. */
function poolPitches(jc: JazzChord, pool: number[], lo: number, hi: number): number[] {
  const pcs = new Set(pool.map((s) => (jc.root + s) % 12));
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (pcs.has(pcOf(m))) out.push(m);
  return out;
}

function nearestIn(list: number[], near: number, dir: number, maxLeap: number): number | null {
  let best: number | null = null;
  for (const m of list) {
    if (m === near) continue;
    if (dir > 0 && m < near) continue;
    if (dir < 0 && m > near) continue;
    if (Math.abs(m - near) > maxLeap) continue;
    if (best === null || Math.abs(m - near) < Math.abs(best - near)) best = m;
  }
  return best;
}

const closest = (list: number[], near: number) => list.reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a), list[0] ?? near);

type Cell = [offset: number, dur: number][];
const CELLS: { cell: Cell; w: number; simpleW: number; swingOnly?: boolean }[] = [
  { cell: [[0, 0.5], [0.5, 0.5]], w: 0.55, simpleW: 0.35 },
  { cell: [[0, 1]], w: 0.2, simpleW: 0.5 },
  { cell: [[0.5, 0.5]], w: 0.15, simpleW: 0.15 },
  { cell: [[0, 1 / 3], [1 / 3, 1 / 3], [2 / 3, 1 / 3]], w: 0.1, simpleW: 0, swingOnly: true },
];

function pickCell(r: () => number, simple: boolean, feel: Feel, tempo: number): number {
  const ws = CELLS.map((c, i) => {
    let w = simple ? c.simpleW : c.w;
    if (c.swingOnly && feel === "bossa") w = 0;
    if (!simple && tempo > 200 && i === 0) w = 0.35;
    if (!simple && tempo > 200 && i === 1) w = 0.4;
    return w;
  });
  let x = r() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ws.length; i++) {
    x -= ws[i];
    if (x <= 0) return i;
  }
  return 0;
}

export interface SoloOptions {
  lo: number;
  hi: number;
  seed: number;
  feel: Feel;
  tempo: number;
  inst: Inst;
  /** Short, singable phrases (call and response). */
  simple?: boolean;
}

// Rhythms for a 2-bar phrase to echo (beats from its start, and how long the note is); the last note is held.
const CALL_RHYTHMS: Cell[] = [
  [[0, 1], [1, 1], [2, 1], [3, 2]],
  [[0, 0.5], [0.5, 0.5], [1, 1], [2, 2]],
  [[0.5, 0.5], [1, 0.5], [1.5, 1], [2.5, 0.5], [3, 2]],
  [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 0.5], [3.5, 1.5]],
  [[0, 1.5], [1.5, 0.5], [2, 1], [3, 2]],
  [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 2]],
];
const WALTZ_CALL: Cell[] = [
  [[0, 1], [1, 1], [2, 1], [3, 2]],
  [[0, 0.5], [0.5, 0.5], [1, 1], [2, 1], [3, 2]],
  [[1, 1], [2, 1], [3, 1], [4, 1.5]],
];

/**
 * One short phrase to sing back: 4 to 6 notes moving mostly by scale steps in one simple shape (up, down,
 * an arch or a dip), starting and ending on chord tones, held last note.
 */
function callPhrase(spans: Span[], ws: number, we: number, o: SoloOptions, r: () => number, add: (beat: number, dur: number, midi: number, vel: number) => void) {
  const list = (we - ws) % 4 === 0 || we - ws >= 8 ? CALL_RHYTHMS : WALTZ_CALL;
  const rhythm = list[Math.floor(r() * list.length)].filter(([off, dur]) => ws + off + Math.min(dur, 0.5) < we - 0.5);
  const shape = ["up", "down", "arch", "dip"][Math.floor(r() * 4)];
  const mid = Math.round((o.lo + o.hi) / 2);
  const s0 = spanAt(spans, ws + rhythm[0][0]);
  const startPool = poolPitches(s0.jc, s0.jc.tones, o.lo + 2, o.hi - 2);
  const startNear = shape === "up" || shape === "arch" ? mid - 3 : mid + 3;
  let cur = closest(startPool.length ? startPool : poolPitches(s0.jc, s0.jc.tones, o.lo, o.hi), startNear);
  const first = cur;
  let skipped = false;
  rhythm.forEach(([off, dur], i) => {
    const beat = ws + off;
    const sp = spanAt(spans, beat);
    const last = i === rhythm.length - 1;
    if (i > 0) {
      const half = i < rhythm.length / 2;
      const dir = shape === "up" ? 1 : shape === "down" ? -1 : shape === "arch" ? (half ? 1 : -1) : half ? -1 : 1;
      const pool = last ? poolPitches(sp.jc, sp.jc.tones, o.lo, o.hi) : poolPitches(sp.jc, sp.jc.scale, o.lo, o.hi);
      // Mostly the next scale step; now and then a skip of a third.
      const steps = !last && !skipped && r() < 0.25 ? 2 : 1;
      if (steps === 2) skipped = true;
      let m: number | null = cur;
      for (let k = 0; k < steps && m !== null; k++) m = nearestIn(pool, m, dir, last ? 5 : 4);
      // Stay within about a 5th of where the phrase began.
      if (m !== null && Math.abs(m - first) > 7) m = nearestIn(pool, cur, -dir, 5);
      cur = m ?? closest(pool, cur);
    }
    add(beat, Math.min(dur, we - beat - 0.25) * (last ? 0.95 : 0.88), cur, i === 0 ? 0.7 : 0.64);
  });
}

/** A solo line over the given stretches of beats (each a [start, end) window). */
export function soloLine(bars: Bar[], beatsPerBar: number, next: string | null, windows: [number, number][], o: SoloOptions): NoteEvent[] {
  const r = rng(o.seed);
  const spans = spansOf(bars, beatsPerBar, next);
  const out: NoteEvent[] = [];
  if (!spans.length) return out;
  const mid = Math.round((o.lo + o.hi) / 2);
  let prev = closest(poolPitches(spans[0].jc, spans[0].jc.tones, o.lo, o.hi), mid);
  let dir = r() < 0.5 ? 1 : -1;
  let sinceTurn = 0;
  let motif: number[] | null = null;

  const add = (beat: number, dur: number, midi: number, vel: number) =>
    out.push({ kind: "note", inst: o.inst, beat, dur, midi, vel: Math.max(0.3, Math.min(0.95, vel + (r() - 0.5) * 0.08)), ms: 8 + (r() - 0.5) * 14 });

  const pitchAt = (beat: number, onBeat: boolean, phraseLo: number, phraseHi: number): number => {
    const s = spanAt(spans, beat);
    const lo = phraseLo;
    const hi = phraseHi;
    if (prev >= hi - 2) dir = -1;
    else if (prev <= lo + 2) dir = 1;
    else if (sinceTurn >= 3 && r() < 0.28) dir = -dir;
    const toChange = s.end - beat;
    const nextSpan = spans.find((x) => x.start >= s.end - 1e-9);
    // Lead into the next chord: a half step from one of its guide tones.
    if (!onBeat && nextSpan && toChange <= 0.5 + 1e-9 && r() < (o.simple ? 0.3 : 0.7)) {
      const targets = poolPitches(nextSpan.jc, nextSpan.jc.guide, lo + 1, hi - 1);
      const t = nearestIn(targets, prev, dir, 6) ?? closest(targets, prev);
      if (t !== undefined && t !== null) {
        const a = t + (prev < t ? -1 : 1);
        if (a !== prev && a >= lo && a <= hi) return a;
      }
    }
    const tones = s.jc.tones.concat(s.jc.scale.includes(2) && !o.simple ? [2] : []);
    const pool = onBeat ? poolPitches(s.jc, o.simple ? s.jc.tones : tones, lo, hi) : poolPitches(s.jc, s.jc.scale, lo, hi);
    const leap = onBeat ? (o.simple ? 5 : 6) : o.simple ? 3 : 4;
    let m = nearestIn(pool, prev, dir, leap);
    if (m === null) {
      dir = -dir;
      sinceTurn = 0;
      m = nearestIn(pool, prev, dir, leap) ?? closest(pool, prev);
    }
    return m;
  };

  if (o.simple) {
    for (const [ws, we] of windows) callPhrase(spans, ws, we, o, r, add);
    return out.sort((a, b) => a.beat - b.beat);
  }

  for (const [ws, we] of windows) {
    let t = ws + [0, 0.5, 1, 0][Math.floor(r() * 4)];
    let first = true;
    while (t < we - 1.5) {
      const phraseLen = o.simple ? Math.min(we - ws - 1, beatsPerBar * 2 - 1) : 5 + Math.floor(r() * 10);
      const end = Math.min(we - 1, t + phraseLen);
      // A simple phrase stays within about a 6th around where it starts.
      const centre = prev;
      const pLo = o.simple ? Math.max(o.lo, centre - 5) : o.lo;
      const pHi = o.simple ? Math.min(o.hi, centre + 5) : o.hi;
      const reuse = !first && motif && r() < 0.4 ? motif : null;
      const cells: number[] = [];
      let k = 0;
      while (t < end - 0.75) {
        const beatStart = Math.floor(t + 1e-9);
        const ci = reuse && k < reuse.length ? reuse[k] : pickCell(r, !!o.simple, o.feel, o.tempo);
        cells.push(ci);
        k++;
        for (const [off, dur] of CELLS[ci].cell) {
          const at = beatStart + off;
          if (at < t - 1e-9 || at >= end - 0.5) continue;
          const onBeat = Math.abs(off) < 1e-9;
          const m = pitchAt(at, onBeat, pLo, pHi);
          sinceTurn = m === prev ? sinceTurn : sinceTurn + 1;
          prev = m;
          const accent = !onBeat && Math.abs(off - 0.5) < 1e-9 ? 0.74 : 0.66;
          add(at, dur * 0.9, m, r() < 0.08 ? 0.45 : accent);
        }
        t = beatStart + 1;
      }
      // The phrase ends on a chord tone, held.
      const s = spanAt(spans, t);
      const land = poolPitches(s.jc, [s.jc.guide[0], s.jc.tones[2], 0, ...(s.jc.scale.includes(2) ? [2] : [])], pLo, pHi);
      const m = closest(land, prev);
      const hold = Math.max(0.4, Math.min(o.simple ? 1.5 : 2, Math.max(0.5, end - t + 0.5), we - t - 0.15));
      add(t, hold * 0.95, m, 0.62);
      prev = m;
      if (first) motif = cells.slice(0, 4);
      first = false;
      if (o.simple) break;
      t += hold + 1 + Math.floor(r() * 4) * 0.5;
      t = Math.round(t * 2) / 2;
    }
  }
  return out.sort((a, b) => a.beat - b.beat);
}

/** Two horns holding guide tones behind her (sax lower, trumpet higher), skipping bars where the soloist plays. */
export function hornBackgrounds(bars: Bar[], beatsPerBar: number, next: string | null, roles: BarRole[], tempo: number): NoteEvent[] {
  const spans = spansOf(bars, beatsPerBar, next).filter((s) => s.start < bars.length * beatsPerBar);
  const out: NoteEvent[] = [];
  const maxBeats = Math.max(1, Math.floor((2.8 * tempo) / 60)); // a held sample lasts about 3 seconds
  let sax = 58;
  let tpt = 67;
  let lastSax: NoteEvent | null = null;
  let lastTpt: NoteEvent | null = null;
  for (const s of spans) {
    const bar = Math.floor(s.start / beatsPerBar);
    if (roles[bar] === "horn") {
      lastSax = lastTpt = null;
      continue;
    }
    const g = s.jc.guide.map((x) => (s.jc.root + x) % 12);
    const near = (pc: number, to: number, lo: number, hi: number) => {
      let best = lo;
      for (let m = lo; m <= hi; m++) if (pcOf(m) === pc && (pcOf(best) !== pc || Math.abs(m - to) < Math.abs(best - to))) best = m;
      return best;
    };
    const opt = g.map((pc) => near(pc, sax, 52, 67));
    const saxI = Math.abs(opt[0] - sax) <= Math.abs(opt[1] - sax) ? 0 : 1;
    const ns = opt[saxI];
    let nt = near(g[1 - saxI], tpt, 60, 76);
    if (nt <= ns + 2) nt += 12;
    const dur = s.end - s.start;
    const extend = (last: NoteEvent | null, midi: number) => last && last.midi === midi && Math.abs(last.beat + last.dur / 0.96 - s.start) < 0.05 && last.dur / 0.96 + dur <= maxBeats;
    if (extend(lastSax, ns)) lastSax!.dur = (lastSax!.dur / 0.96 + dur) * 0.96;
    else {
      lastSax = { kind: "note", inst: "sax", beat: s.start, dur: dur * 0.96, midi: ns, vel: 0.18, ms: 10 };
      out.push(lastSax);
    }
    if (extend(lastTpt, nt)) lastTpt!.dur = (lastTpt!.dur / 0.96 + dur) * 0.96;
    else {
      lastTpt = { kind: "note", inst: "trumpet", beat: s.start, dur: dur * 0.96, midi: nt, vel: 0.14, ms: 14 };
      out.push(lastTpt);
    }
    sax = ns;
    tpt = nt;
  }
  return out;
}
