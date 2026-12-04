// The band's arranger: turns bars of chords into what the bass, the piano and the drums play, a bar at a
// time, the way a jazz rhythm section would (walking bass with approach notes, rootless piano voicings
// that move smoothly, ride cymbal with hi-hat on 2 and 4). Every chorus comes out a little different, but
// the same seed always gives the same notes (so a recording can be played back with the same band).
// Times are in beats from the start of the block; an off-beat eighth is x.5 and gets swung when played.
// No browser code here, so it is unit-tested.

import { chordAt, type Bar, type Feel } from "./chart";
import { jazzChord, type JazzChord } from "./jazzChord";

export type Inst = "bass" | "piano" | "sax" | "trumpet" | "lead";
export type Drum = "ride" | "hat" | "hatClosed" | "kick" | "snare" | "brush" | "swish" | "cross" | "crash" | "stick";

export interface NoteEvent {
  kind: "note";
  inst: Inst;
  beat: number;
  dur: number;
  midi: number;
  vel: number;
  /** Small human offset in milliseconds (a chord rolled, a note a little early or late). */
  ms?: number;
}
export interface DrumEvent {
  kind: "drum";
  drum: Drum;
  beat: number;
  vel: number;
  ms?: number;
}
export type BandEvent = NoteEvent | DrumEvent;

export interface ArrangeState {
  bass: number | null;
  voicing: number[] | null;
}
export const freshState = (): ArrangeState => ({ bass: null, voicing: null });

export interface ArrangeOpts {
  feel: Feel;
  beatsPerBar: number;
  seed: number;
  /** Bass in half notes (the head of a swing tune, ballads). */
  twoFeel?: boolean;
  /** Cymbal crash on the first beat (start of a chorus). */
  crash?: boolean;
  /** Number of the first bar in the whole tune (keeps 2-bar patterns and 8-bar phrases in place). */
  barOffset?: number;
}

export const BASS_LOW = 28; // E1
export const BASS_HIGH = 52; // E3
const VOICE_LOW = 50; // lowest note of a piano voicing: D3
const VOICE_LOW_MAX = 62;
const VOICE_TOP = 77;

/** Small fast seeded random numbers. */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Span {
  bar: number;
  start: number; // beat in the block
  beats: number;
  symbol: string;
  jc: JazzChord;
}

const pcOfMidi = (m: number) => ((m % 12) + 12) % 12;

function spansOf(bars: Bar[], next: string | null, beatsPerBar: number): { spans: Span[]; after: JazzChord | null } {
  const raw: { bar: number; start: number; beats: number; symbol: string }[] = [];
  bars.forEach((b, i) => {
    let t = i * beatsPerBar;
    for (const c of b.chords) {
      raw.push({ bar: i, start: t, beats: c.beats, symbol: c.symbol });
      t += c.beats;
    }
  });
  const spans: Span[] = [];
  raw.forEach((r, i) => {
    const nextSym = raw[i + 1]?.symbol ?? next;
    const jc = jazzChord(r.symbol, nextSym);
    if (jc) spans.push({ ...r, jc });
  });
  const after = next ? jazzChord(next) : null;
  return { spans, after };
}

/** The pitch of pitch class `pc` nearest to `near`, kept inside [lo, hi]. */
export function nearest(pc: number, near: number, lo: number, hi: number): number {
  let best = -1;
  for (let m = lo; m <= hi; m++) {
    if (pcOfMidi(m) !== pc) continue;
    if (best < 0 || Math.abs(m - near) < Math.abs(best - near)) best = m;
  }
  return best < 0 ? lo + ((pc - lo) % 12 + 12) % 12 : best;
}

/** Next pitch above (dir 1) or below (dir -1) `from` whose pitch class is in `pool` (semitones above `root`). */
function stepFrom(from: number, dir: 1 | -1, root: number, pool: number[]): number {
  const pcs = new Set(pool.map((s) => (root + s) % 12));
  for (let m = from + dir; Math.abs(m - from) <= 12; m += dir) if (pcs.has(pcOfMidi(m))) return m;
  return from + dir * 2;
}

const clampBass = (m: number) => {
  while (m < BASS_LOW) m += 12;
  while (m > BASS_HIGH) m -= 12;
  return m;
};

// ---------------- bass ----------------

function walkingBass(spans: Span[], after: JazzChord | null, state: ArrangeState, r: () => number, opts: ArrangeOpts): NoteEvent[] {
  const out: NoteEvent[] = [];
  let last = state.bass ?? 36;
  const push = (beat: number, midi: number, dur: number, vel: number) => {
    const m = clampBass(midi);
    out.push({ kind: "note", inst: "bass", beat, dur, midi: m, vel: Math.min(1, vel + (r() - 0.5) * 0.08), ms: (r() - 0.5) * 8 });
    last = m;
  };

  spans.forEach((s, i) => {
    const nextJc = spans[i + 1]?.jc ?? after;
    const repeated = i > 0 && spans[i - 1].symbol === s.symbol;
    const root = s.jc.bass ?? s.jc.root;

    // First note: the root (or another chord tone when the chord simply goes on).
    let firstPc = root;
    if (repeated && r() < 0.45) firstPc = (s.jc.root + s.jc.tones[1 + Math.floor(r() * (s.jc.tones.length - 1))]) % 12;
    let first = nearest(firstPc, last, BASS_LOW, BASS_HIGH);
    if (Math.abs(first - last) > 7 && r() < 0.7) {
      const alt = first + (first > last ? -12 : 12);
      if (alt >= BASS_LOW && alt <= BASS_HIGH) first = alt;
    }

    const two = opts.twoFeel;
    if (two) {
      // Half notes: root, then the 5th or a note leading to the next chord.
      push(s.start, first, s.beats >= 2 ? 1.9 : s.beats * 0.95, 0.85);
      if (s.beats >= 4) {
        const target = nextJc ? nearest(nextJc.bass ?? nextJc.root, first, BASS_LOW, BASS_HIGH) : first;
        let second: number;
        if (r() < 0.5) second = nearest((s.jc.root + s.jc.tones[2]) % 12, first, BASS_LOW, BASS_HIGH);
        else second = target + (target > first ? -1 : 1);
        if (r() < 0.25 && s.beats === 4) {
          // A pickup on the "and" of 3 now and then.
          push(s.start + 2, second, 1.4, 0.75);
          push(s.start + 3.5, target + (r() < 0.5 ? 1 : -1), 0.45, 0.7);
        } else push(s.start + 2, second, 1.9, 0.78);
      } else if (s.beats === 3) {
        push(s.start + 2, nearest((s.jc.root + s.jc.tones[2]) % 12, first, BASS_LOW, BASS_HIGH), 0.95, 0.75);
      }
      return;
    }

    const n = Math.round(s.beats);
    const notes: number[] = [first];
    if (n >= 2) {
      const target = nextJc ? nearest(nextJc.bass ?? nextJc.root, first, BASS_LOW, BASS_HIGH) : first;
      let dir: 1 | -1 = target > first + 2 ? 1 : target < first - 2 ? -1 : r() < 0.5 ? 1 : -1;
      if (first > BASS_HIGH - 6) dir = -1;
      if (first < BASS_LOW + 5) dir = 1;
      const pool = r() < 0.55 ? s.jc.scale : s.jc.tones;
      let cur = first;
      for (let k = 1; k < n - 1; k++) {
        cur = stepFrom(cur, dir, s.jc.root, pool);
        if (cur > BASS_HIGH || cur < BASS_LOW) {
          dir = dir === 1 ? -1 : 1;
          cur = stepFrom(notes[notes.length - 1], dir, s.jc.root, pool);
        }
        notes.push(cur);
      }
      // The last beat leads into the next chord: a half step away, or its 5th, or a scale step.
      const prev = notes[notes.length - 1];
      const t = nearest(pcOfMidi(target), prev, BASS_LOW, BASS_HIGH);
      let approach: number;
      const roll = r();
      if (Math.abs(prev - t) >= 2 && roll < 0.6) approach = t + (prev > t ? 1 : -1);
      else if (roll < 0.8) approach = nearest((pcOfMidi(t) + 7) % 12, prev, BASS_LOW, BASS_HIGH);
      else approach = t + (r() < 0.5 ? 1 : -1);
      if (approach === prev) approach = t + (prev >= t ? -1 : 1);
      notes.push(approach);
    }
    notes.forEach((m, k) => push(s.start + k, m, 0.92, k === 0 ? 0.88 : 0.76));
  });
  state.bass = last;
  return out;
}

function bossaBass(spans: Span[], after: JazzChord | null, state: ArrangeState, r: () => number): NoteEvent[] {
  const out: NoteEvent[] = [];
  let last = state.bass ?? 36;
  const push = (beat: number, midi: number, dur: number, vel: number) => {
    const m = clampBass(midi);
    out.push({ kind: "note", inst: "bass", beat, dur, midi: m, vel, ms: (r() - 0.5) * 6 });
    last = m;
  };
  spans.forEach((s, i) => {
    const nextJc = spans[i + 1]?.jc ?? after;
    const root = nearest(s.jc.bass ?? s.jc.root, last, BASS_LOW, BASS_HIGH - 4);
    const fifthPc = (s.jc.root + s.jc.tones[2]) % 12;
    const fifth = nearest(fifthPc, root + 4, BASS_LOW, BASS_HIGH);
    push(s.start, root, 1.4, 0.85);
    if (s.beats >= 4) {
      if (r() < 0.45) push(s.start + 1.5, root, 0.45, 0.6);
      push(s.start + 2, fifth, 1.4, 0.78);
      if (nextJc && r() < 0.55) {
        const t = nearest(nextJc.bass ?? nextJc.root, fifth, BASS_LOW, BASS_HIGH);
        push(s.start + 3.5, r() < 0.5 ? t + (fifth > t ? 1 : -1) : fifth, 0.45, 0.62);
      }
    } else if (s.beats >= 2 && r() < 0.5) push(s.start + 1.5, fifth, 0.45, 0.62);
  });
  state.bass = last;
  return out;
}

// ---------------- piano ----------------

/** The rootless voicing for a chord that moves least from the last one (and sits around middle C). */
export function voiceChord(jc: JazzChord, prev: number[] | null): number[] {
  let best: number[] = [];
  let bestCost = Infinity;
  for (const shape of jc.voicings) {
    for (let base = 36; base <= 72; base += 12) {
      const notes = shape.map((s) => base + jc.root + s).sort((a, b) => a - b);
      if (notes[0] < VOICE_LOW || notes[0] > VOICE_LOW_MAX || notes[notes.length - 1] > VOICE_TOP) continue;
      const center = (notes[0] + notes[notes.length - 1]) / 2;
      let cost = Math.abs(center - 63) * 0.4;
      if (prev && prev.length) {
        const pc = prev.slice().sort((a, b) => a - b);
        for (let k = 0; k < notes.length; k++) cost += Math.abs(notes[k] - pc[Math.min(k, pc.length - 1)]);
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = notes;
      }
    }
  }
  return best;
}

type Hit = [offset: number, dur: number];

const SWING4: Hit[][] = [
  [[0, 0.9], [1.5, 0.4]], // Charleston
  [[1, 0.45], [3, 0.45]], // on 2 and 4
  [[-0.5, 1.6], [2.5, 0.4]], // pushed into the bar
  [[0, 2.6]],
  [[1.5, 0.4], [3, 0.9]],
  [[0, 0.4], [2.5, 1.2]],
  [[-0.5, 2.2]],
  [[0.5, 0.9], [3.5, 0.4]],
  [],
];
const SWING2: Hit[][] = [[[0, 0.9]], [[1, 0.5]], [[-0.5, 1.2]], [[0, 0.4], [1.5, 0.4]], [[0.5, 1.0]]];
const WALTZ3: Hit[][] = [[[1, 0.5], [2, 0.5]], [[0, 1.4]], [[-0.5, 1.6]], [[0, 0.45], [1.5, 0.4]], [[1, 1.4]]];

function comping(spans: Span[], state: ArrangeState, r: () => number, opts: ArrangeOpts): NoteEvent[] {
  const hits: { beat: number; dur: number; notes: number[]; vel: number; roll: number }[] = [];
  let prev = state.voicing;
  const feel = opts.feel;
  const barOffset = opts.barOffset ?? 0;

  const addHit = (at: number, dur: number, notes: number[], vel: number, roll = 6) => {
    // A push before the first bar of the block lands on its first beat instead.
    const beat = Math.max(0, at);
    // A push replaces what the last chord was still doing at that moment.
    for (const h of hits) if (h.beat >= beat - 0.01) h.dur = 0;
    for (const h of hits) if (h.beat < beat && h.beat + h.dur > beat) h.dur = Math.max(0.2, beat - h.beat - 0.05);
    hits.push({ beat, dur, notes, vel, roll });
  };

  if (feel === "bossa") {
    // The bossa nova rhythm over two bars, each hit on the chord sounding then (or the next one, when it
    // is half a beat away).
    const pattern: Hit[][] = [
      [[0, 0.9], [1.5, 0.45], [3, 0.9]],
      [[1, 0.45], [2.5, 0.9]],
    ];
    const bars = spans.length ? spans[spans.length - 1].bar + 1 : 0;
    for (let b = 0; b < bars; b++) {
      for (const [off, dur] of pattern[(b + barOffset) % 2]) {
        const beat = b * opts.beatsPerBar + off;
        let s = spans.find((x) => x.start <= beat && beat < x.start + x.beats);
        const later = spans.find((x) => x.start > beat && x.start - beat <= 0.5);
        if (later) s = later;
        if (!s) continue;
        const v = voiceChord(s.jc, prev);
        prev = v;
        addHit(beat, dur, v, 0.5 + r() * 0.08, 4);
      }
    }
  } else {
    spans.forEach((s) => {
      const v = voiceChord(s.jc, prev);
      prev = v;
      if (feel === "ballad") {
        addHit(s.start, s.beats * 0.95, v, 0.44 + r() * 0.06, 28);
        if (s.beats >= 4 && r() < 0.3) addHit(s.start + 2.5, 1.3, v, 0.36, 14);
        return;
      }
      const list = s.beats >= 4 ? SWING4 : s.beats === 3 ? WALTZ3 : s.beats === 2 ? SWING2 : [[[0, 0.6]] as Hit[]];
      // Leave some space: the pianist doesn't play every bar.
      const pick = list[Math.floor(r() * list.length)];
      for (const [off, dur] of pick) addHit(s.start + off, dur, v, (off < 0 ? 0.62 : 0.54) + r() * 0.08);
    });
  }
  state.voicing = prev;

  const out: NoteEvent[] = [];
  for (const h of hits) {
    if (h.dur <= 0) continue;
    h.notes.forEach((m, k) => out.push({ kind: "note", inst: "piano", beat: h.beat, dur: h.dur, midi: m, vel: h.vel * (k === h.notes.length - 1 ? 1.05 : 0.95), ms: k * h.roll }));
  }
  return out;
}

// ---------------- drums ----------------

function drums(bars: number, r: () => number, opts: ArrangeOpts): DrumEvent[] {
  const out: DrumEvent[] = [];
  const add = (drum: DrumEvent["drum"], beat: number, vel: number) => out.push({ kind: "drum", drum, beat, vel: Math.max(0.02, vel + (r() - 0.5) * 0.06), ms: (r() - 0.5) * 6 });
  const bpb = opts.beatsPerBar;
  const offset = opts.barOffset ?? 0;
  for (let b = 0; b < bars; b++) {
    const t = b * bpb;
    const phraseEnd = (b + offset) % 8 === 7;
    if (opts.feel === "ballad") {
      for (let k = 0; k < bpb; k++) add("swish", t + k, 0.5);
      add("brush", t + 1, 0.6);
      add("brush", t + 3, 0.6);
      add("hat", t + 1, 0.4);
      add("hat", t + 3, 0.4);
      if (r() < 0.3) add("brush", t + 2.5, 0.3);
    } else if (opts.feel === "bossa") {
      const clave = (b + offset) % 2 === 0 ? [0, 1.5, 3] : [1, 2.5];
      for (const c of clave) add("cross", t + c, 0.5);
      for (let k = 0; k < 8; k++) add("hatClosed", t + k / 2, k % 2 ? 0.16 : 0.26);
      add("kick", t, 0.42);
      add("kick", t + 1.5, 0.22);
      add("kick", t + 2, 0.4);
      add("kick", t + 3.5, 0.22);
    } else if (bpb === 3) {
      add("ride", t, 0.5);
      add("ride", t + 1, 0.6);
      add("ride", t + 1.5, 0.36);
      add("ride", t + 2, 0.55);
      add("hat", t + 1, 0.38);
      add("hat", t + 2, 0.3);
      add("kick", t, 0.14);
      if (r() < 0.35) add("snare", t + (r() < 0.5 ? 2.5 : 0.5), 0.2);
    } else {
      // Swing: "spang-a-lang" on the ride, hi-hat on 2 and 4, a feathered bass drum, snare comping.
      add("ride", t, 0.5);
      add("ride", t + 1, 0.64);
      if (r() < 0.9) add("ride", t + 1.5, 0.36);
      add("ride", t + 2, 0.5);
      add("ride", t + 3, 0.64);
      if (r() < 0.9) add("ride", t + 3.5, 0.36);
      add("hat", t + 1, 0.42);
      add("hat", t + 3, 0.42);
      for (let k = 0; k < 4; k++) add("kick", t + k, 0.1);
      if (phraseEnd && r() < 0.7) {
        add("snare", t + 2.5, 0.3);
        add("snare", t + 3.5, 0.4);
        add("kick", t + 3.5, 0.34);
      } else if (r() < 0.5) {
        const spots = [0.5, 1.5, 2.5, 3.5];
        add("snare", t + spots[Math.floor(r() * spots.length)], 0.16 + r() * 0.14);
        if (r() < 0.2) add("snare", t + spots[Math.floor(r() * spots.length)], 0.14);
      }
    }
  }
  if (opts.crash && bars > 0) {
    add("crash", 0, opts.feel === "ballad" ? 0.25 : 0.42);
    if (opts.feel !== "ballad") add("kick", 0, 0.36);
  }
  return out;
}

// ---------------- the whole block ----------------

/**
 * Arrange some bars (one chorus, or part of it). `next` is the chord right after them (for the bass to
 * lead into). `state` carries the bass note and piano voicing over to the next block and is updated.
 */
export function arrange(bars: Bar[], next: string | null, opts: ArrangeOpts, state: ArrangeState): BandEvent[] {
  const r = rng(opts.seed);
  const { spans, after } = spansOf(bars, next, opts.beatsPerBar);
  const bass = opts.feel === "bossa" ? bossaBass(spans, after, state, r) : walkingBass(spans, after, state, r, { ...opts, twoFeel: opts.twoFeel || opts.feel === "ballad" });
  const piano = comping(spans, state, r, opts);
  const dr = drums(bars.length, r, opts);
  return [...bass, ...piano, ...dr].sort((a, b) => a.beat - b.beat);
}

/** The count-in: sticks on the beats ("1 - 2 - 1 2 3 4" over two bars). */
export function countIn(bars: number, beatsPerBar: number): DrumEvent[] {
  const beats = bars >= 2 ? [0, 2, ...Array.from({ length: beatsPerBar }, (_, k) => beatsPerBar + k)] : Array.from({ length: beatsPerBar }, (_, k) => k);
  if (bars >= 2 && beatsPerBar === 3) beats.splice(0, 2, 0);
  return beats.map((beat, i) => ({ kind: "drum", drum: "stick", beat, vel: i === 0 ? 0.8 : 0.62 }));
}

/** The last chord, held: piano rolled, bass low, a crash. */
export function endingHit(symbol: string, state: ArrangeState, beatsPerBar: number): BandEvent[] {
  const jc = jazzChord(symbol);
  if (!jc) return [];
  const v = voiceChord(jc, state.voicing);
  const dur = beatsPerBar * 1.8;
  const bass = nearest(jc.root, state.bass ?? 36, BASS_LOW, 40);
  return [
    ...v.map((m, k): NoteEvent => ({ kind: "note", inst: "piano", beat: 0, dur, midi: m, vel: 0.5, ms: k * 30 })),
    { kind: "note", inst: "bass", beat: 0, dur, midi: bass, vel: 0.85 },
    { kind: "drum", drum: "crash", beat: 0, vel: 0.45 },
    { kind: "drum", drum: "kick", beat: 0, vel: 0.4 },
  ];
}

/** Chord sounding at a beat of a block of bars. */
export function chordInBars(bars: Bar[], beat: number, beatsPerBar: number): string | null {
  const b = bars[Math.floor(beat / beatsPerBar)];
  return b ? chordAt(b, beat % beatsPerBar).chord.symbol : null;
}

/** How much the off-beat eighths swing: nearly triplets when slow, straighter when fast. */
export function swingRatio(feel: Feel, bpm: number): number {
  if (feel === "bossa") return 0.5;
  return Math.max(0.54, Math.min(0.67, 0.67 - (bpm - 100) * 0.0008));
}

/** A beat position with the swing applied (only the off-beat eighths move). */
export function swung(beat: number, ratio: number): number {
  const whole = Math.floor(beat + 1e-9);
  const frac = beat - whole;
  return Math.abs(frac - 0.5) < 1e-6 ? whole + ratio : beat;
}
