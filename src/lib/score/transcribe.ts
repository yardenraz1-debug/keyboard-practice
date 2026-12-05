// Notes heard in a recording (start and length in seconds, as a piano transcriber writes them in MIDI)
// + the song's beats -> a piano sheet (MusicXML) she can read and play along with.
// 1. Beats: the ones found in the audio (on the phone), or found from the notes themselves. A beat
//    tracker that locked on eighths or half notes is brought back to a readable quarter-note pulse.
// 2. Bars: which beat is "one" (the kick drum, where the harmony changes, where the bass plays).
// 3. Rhythm: every start and end is placed between its beats and snapped to sixteenths (a swung
//    eighth is written straight, as swing is usually written).
// 4. Key: the major or minor key whose profile fits the notes best (Krumhansl-Kessler); it decides the
//    key signature and how black keys are spelled.
// 5. Hands: notes from middle C up in the treble staff, below it in the bass staff; each hand a stream of
//    chords, the way a lead sheet arrangement reads.
// The written-out measures go through omrToMusicXml (also used by the photo reader), which checks every
// bar adds up and writes the MusicXML. No browser or server code here, so it is unit-tested.

import { analyzeBeats, envelopeFromNotes } from "./beats";
import { keyAlter, omrToMusicXml, type OmrNote } from "./omr";

export interface HeardNote {
  midi: number;
  /** Start, seconds. */
  time: number;
  /** Length, seconds. */
  duration: number;
  /** Loudness 0..1. */
  velocity: number;
}

export interface SheetOptions {
  title?: string;
  beatsPerBar?: number;
  /** Beat times (seconds) found in the audio, and how strong the low drums were on each. */
  beats?: number[];
  accents?: number[];
}

export interface SheetResult {
  xml: string;
  measures: number;
  notes: number;
  bpm: number;
  fifths: number;
  mode: "major" | "minor";
  swing: boolean;
  beatsFrom: "audio" | "notes";
}

const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function corr(a: number[], b: number[]): number {
  const ma = a.reduce((s, x) => s + x, 0) / a.length;
  const mb = b.reduce((s, x) => s + x, 0) / b.length;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** The key of the notes: tonic pitch class, mode, and its key signature (fifths). */
export function detectKey(notes: HeardNote[]): { tonic: number; mode: "major" | "minor"; fifths: number } {
  const hist = new Array(12).fill(0);
  for (const n of notes) hist[n.midi % 12] += Math.min(n.duration, 2) * (0.3 + n.velocity);
  let best = { tonic: 0, mode: "major" as "major" | "minor", r: -Infinity };
  for (let t = 0; t < 12; t++) {
    for (const [mode, prof] of [["major", MAJOR], ["minor", MINOR]] as const) {
      const rotated = hist.map((_, i) => hist[(i + t) % 12]);
      const r = corr(rotated, prof);
      if (r > best.r) best = { tonic: t, mode, r };
    }
  }
  const major = best.mode === "major" ? best.tonic : (best.tonic + 3) % 12;
  let fifths = (major * 7) % 12;
  if (fifths > 6) fifths -= 12;
  return { tonic: best.tonic, mode: best.mode, fifths };
}

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const MAJOR_TONIC_LETTER = ["C", "G", "D", "A", "E", "B", "F", "C", "G", "D", "A", "E", "B", "F", "C"]; // fifths -7..7

/** How to write a pitch in a key: letter, alteration, octave. */
export function spell(midi: number, fifths: number, mode: "major" | "minor"): { step: string; alter: number; octave: number } {
  const pc = ((midi % 12) + 12) % 12;
  const majorTonic = (((fifths * 7) % 12) + 12) % 12;
  const tonicLetter = LETTERS.indexOf(MAJOR_TONIC_LETTER[fifths + 7]);
  const scale = [0, 2, 4, 5, 7, 9, 11].map((iv, i) => {
    const letter = (tonicLetter + i) % 7;
    const p = (majorTonic + iv) % 12;
    let alter = p - NATURAL[letter];
    if (alter > 6) alter -= 12;
    if (alter < -6) alter += 12;
    return { pc: p, letter, alter };
  });
  let found = scale.find((d) => d.pc === pc);
  if (!found) {
    // A note outside the key. Minor: the raised 6th and 7th are sharpened degrees. Otherwise sharps in
    // sharp keys, flats in flat keys; in C, B flat and E flat, and F, C, G sharp.
    const minorTonic = (majorTonic + 9) % 12;
    const raised = mode === "minor" && (pc === (minorTonic + 11) % 12 || pc === (minorTonic + 9) % 12);
    const useSharp = raised || fifths > 0 || (fifths === 0 && pc !== 10 && pc !== 3);
    const nb = scale.find((d) => d.pc === (useSharp ? (pc + 11) % 12 : (pc + 1) % 12))!;
    found = { pc, letter: nb.letter, alter: nb.alter + (useSharp ? 1 : -1) };
  }
  const natural = midi - found.alter;
  return { step: LETTERS[found.letter], alter: found.alter, octave: Math.floor(natural / 12) - 1 };
}

const ACC_SIGN: Record<number, string> = { 1: "#", [-1]: "b", 0: "n", 2: "x", [-2]: "bb" };

/** Written values in sixteenths: length, type, dots. */
const VALUES: [number, string, number][] = [
  [16, "w", 0],
  [12, "h", 1],
  [8, "h", 0],
  [6, "q", 1],
  [4, "q", 0],
  [3, "8", 1],
  [2, "8", 0],
  [1, "16", 0],
];

/** Split `len` sixteenths starting at `start` (within a bar of `bar`) into values that read well. */
export function splitValues(start: number, len: number, bar: number, rest = false): number[] {
  const out: number[] = [];
  let s = start;
  let left = len;
  while (left > 0) {
    const v = VALUES.find(([v]) => {
      if (v > left || s + v > bar) return false;
      if (v === 16) return s === 0;
      // Rests: no dotted ones, and a half or quarter rest only on its own beat.
      if (rest && (v === 12 || v === 6 || v === 3)) return false;
      if (rest && v === 8) return s % 8 === 0;
      if (v >= 8) return s % 4 === 0;
      if (rest && v >= 4) return s % 4 === 0;
      if (v >= 2) return s % 2 === 0;
      return true;
    })?.[0] ?? 1;
    out.push(v);
    s += v;
    left -= v;
  }
  return out;
}

/** Beat times brought to a quarter-note pulse a person would count (about 55-165 BPM). */
function readablePulse(beats: number[], accents: number[]): { beats: number[]; accents: number[] } {
  if (beats.length < 3) return { beats, accents };
  const gaps = beats.slice(1).map((t, i) => t - beats[i]).sort((a, b) => a - b);
  const bpm = 60 / gaps[Math.floor(gaps.length / 2)];
  if (bpm > 165) {
    // Every other beat: the half with the stronger drums.
    const sum = (p: number) => accents.reduce((s, a, i) => s + (i % 2 === p ? a : 0), 0);
    const p = sum(1) > sum(0) ? 1 : 0;
    return readablePulse(beats.filter((_, i) => i % 2 === p), accents.filter((_, i) => i % 2 === p));
  }
  if (bpm < 55) {
    const b: number[] = [];
    const a: number[] = [];
    beats.forEach((t, i) => {
      b.push(t);
      a.push(accents[i] ?? 0);
      if (i < beats.length - 1) {
        b.push((t + beats[i + 1]) / 2);
        a.push(0);
      }
    });
    return readablePulse(b, a);
  }
  return { beats, accents };
}

/** Seconds -> position in beats (beat i at position i), extending the first and last gaps outward. */
function beatClock(beats: number[]): (t: number) => number {
  const n = beats.length;
  const first = beats[1] - beats[0];
  const last = beats[n - 1] - beats[n - 2];
  return (t) => {
    if (t <= beats[0]) return (t - beats[0]) / first;
    if (t >= beats[n - 1]) return n - 1 + (t - beats[n - 1]) / last;
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (beats[mid] <= t) lo = mid;
      else hi = mid;
    }
    return lo + (t - beats[lo]) / (beats[lo + 1] - beats[lo]);
  };
}

interface Chord {
  start: number; // beats
  end: number;
  pitches: number[];
}

export function notesToSheet(input: HeardNote[], opts: SheetOptions = {}): SheetResult {
  const B = opts.beatsPerBar === 3 ? 3 : 4;
  // 0. Keep real notes: in the piano's range, not tiny soft blips.
  const hasVelocity = input.some((n) => n.velocity > 0);
  let notes = input
    .filter((n) => Number.isFinite(n.time) && Number.isFinite(n.duration) && n.midi >= 21 && n.midi <= 108 && n.time >= 0)
    .map((n) => ({ ...n, velocity: hasVelocity ? Math.max(0, Math.min(1, n.velocity)) : 0.6, duration: Math.max(0.02, n.duration) }))
    .filter((n) => n.velocity >= 0.08 && !(n.duration < 0.08 && n.velocity < 0.25))
    .sort((a, b) => a.time - b.time || a.midi - b.midi);
  if (notes.length > 20000) notes = notes.slice(0, 20000);
  if (notes.length < 4) throw new Error("few-notes");
  const end = Math.max(...notes.map((n) => n.time + n.duration));

  // 1. Beats.
  let beatsFrom: SheetResult["beatsFrom"] = "audio";
  let beats = (opts.beats ?? []).filter((t) => Number.isFinite(t)).sort((a, b) => a - b);
  let accents = (opts.accents ?? []).slice(0, beats.length);
  const covers = beats.length >= 8 && beats[0] < notes[notes.length - 1].time && beats[beats.length - 1] > notes[0].time;
  if (!covers) {
    const found = analyzeBeats(envelopeFromNotes(notes, end + 1));
    beats = found.beats;
    accents = found.accents;
    beatsFrom = "notes";
  }
  if (beats.length < 3) {
    // No pulse at all: assume 100 BPM from the first note.
    beats = Array.from({ length: Math.ceil(end / 0.6) + 2 }, (_, i) => notes[0].time + i * 0.6);
    accents = [];
  }
  while (accents.length < beats.length) accents.push(0);
  ({ beats, accents } = readablePulse(beats, accents));
  const clock = beatClock(beats);
  const gaps = beats.slice(1).map((t, i) => t - beats[i]).sort((a, b) => a - b);
  const bpm = Math.round(60 / gaps[Math.floor(gaps.length / 2)]);

  // 2. Bars: which beat is "one".
  const placed = notes.map((n) => ({ ...n, b0: clock(n.time), b1: clock(n.time + n.duration) }));
  const nBeats = beats.length;
  const bass = new Array(nBeats).fill(0);
  const onset = new Array(nBeats).fill(0);
  const pcs: number[][] = Array.from({ length: nBeats }, () => new Array(12).fill(0));
  for (const n of placed) {
    const i = Math.round(n.b0);
    if (i >= 0 && i < nBeats && Math.abs(n.b0 - i) < 0.15) {
      onset[i] += n.velocity;
      if (n.midi < 55) bass[i] += n.velocity;
    }
    for (let k = Math.max(0, Math.floor(n.b0)); k < Math.min(nBeats, Math.ceil(n.b1)); k++) pcs[k][n.midi % 12] += n.velocity;
  }
  const cosine = (a: number[], b: number[]) => {
    const dot = a.reduce((s, x, i) => s + x * b[i], 0);
    const na = Math.hypot(...a);
    const nb = Math.hypot(...b);
    return na && nb ? dot / (na * nb) : 1;
  };
  const change = pcs.map((p, i) => (i ? 1 - cosine(p, pcs[i - 1]) : 0));
  const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / Math.max(1, x.length) || 1;
  const [mA, mC, mB, mO] = [mean(accents), mean(change), mean(bass), mean(onset)];
  let phase = 0;
  let bestPhase = -Infinity;
  for (let p = 0; p < B; p++) {
    let s = 0;
    let c = 0;
    for (let i = p; i < nBeats; i += B) {
      s += accents[i] / mA + change[i] / mC + (0.5 * bass[i]) / mB + (0.3 * onset[i]) / mO;
      c++;
    }
    if (c && s / c > bestPhase) {
      bestPhase = s / c;
      phase = p;
    }
  }

  // 3. Rhythm. Swing: off-beat notes nearer 2/3 of the beat than 1/2 are swung eighths.
  const frac = (x: number) => x - Math.floor(x);
  let straight = 0;
  let swung = 0;
  const swingPoints: number[] = [];
  for (const n of placed) {
    const f = frac(n.b0);
    if (f > 0.42 && f < 0.58) straight++;
    if (f > 0.6 && f < 0.76) {
      swung++;
      swingPoints.push(f);
    }
  }
  const swing = swung > 1.5 * straight && swung > notes.length * 0.08;
  const s0 = swing ? swingPoints.sort((a, b) => a - b)[Math.floor(swingPoints.length / 2)] : 0.5;
  const warp = (x: number) => {
    const f = frac(x);
    return Math.floor(x) + (f < s0 ? (f * 0.5) / s0 : 0.5 + ((f - s0) * 0.5) / (1 - s0));
  };
  const snap = (x: number) => Math.round(warp(x) * 4) / 4;

  // 4. Key.
  const key = detectKey(notes);

  // 5. Hands, as streams of chords. Notes clearly high or low go to their hand; the ones around middle C
  // go to the hand that has been playing nearer them. Notes starting together split at one point.
  const handOf = new Map<(typeof placed)[number], number>();
  const ema = [70, 50];
  const groups = new Map<number, typeof placed>();
  for (const n of placed) {
    const s = snap(n.b0);
    if (!groups.has(s)) groups.set(s, []);
    groups.get(s)!.push(n);
  }
  for (const s of [...groups.keys()].sort((a, b) => a - b)) {
    const g = groups.get(s)!.sort((a, b) => a.midi - b.midi);
    const cost = (m: number, hand: number) => (hand === 0 ? (m <= 52 ? 99 : Math.abs(m - ema[0])) : m >= 67 ? 99 : Math.abs(m - ema[1]));
    let split = 0;
    let best = Infinity;
    for (let k = 0; k <= g.length; k++) {
      // Notes below index k: left hand; from k up: right hand.
      // (Notes within a fifth of each other, struck together, are most likely one hand's chord.)
      const c = g.reduce((t, n, i) => t + cost(n.midi, i < k ? 1 : 0), 0) + (k === 0 || k === g.length ? 0.5 : g[k].midi - g[k - 1].midi < 7 ? 4 : 0);
      if (c < best) {
        best = c;
        split = k;
      }
    }
    g.forEach((n, i) => {
      const hand = i < split ? 1 : 0;
      handOf.set(n, hand);
      // Each hand's usual place, kept within its side of the keyboard.
      ema[hand] = hand === 0 ? Math.min(76, Math.max(66, ema[0] + 0.15 * (n.midi - ema[0]))) : Math.min(54, Math.max(45, ema[1] + 0.15 * (n.midi - ema[1])));
    });
  }
  const hands: Chord[][] = [[], []];
  for (const hand of [0, 1]) {
    const mine = placed.filter((n) => handOf.get(n) === hand);
    const byStart = new Map<number, { midi: number; end: number; vel: number }[]>();
    for (const n of mine) {
      const s = snap(n.b0);
      const e = Math.max(s + 0.25, snap(n.b1));
      if (!byStart.has(s)) byStart.set(s, []);
      const list = byStart.get(s)!;
      const same = list.find((x) => x.midi === n.midi);
      if (same) same.end = Math.max(same.end, e);
      else list.push({ midi: n.midi, end: e, vel: n.velocity });
    }
    const starts = [...byStart.keys()].sort((a, b) => a - b);
    const chords: Chord[] = starts.map((s) => {
      let list = byStart.get(s)!;
      const max = hand === 0 ? 4 : 3;
      if (list.length > max) {
        // Keep the outer note (melody on top, bass at the bottom) and the loudest of the rest.
        const outer = hand === 0 ? list.reduce((a, b) => (b.midi > a.midi ? b : a)) : list.reduce((a, b) => (b.midi < a.midi ? b : a));
        const rest = list.filter((x) => x !== outer).sort((a, b) => b.vel - a.vel).slice(0, max - 1);
        list = [outer, ...rest];
      }
      return { start: s, end: Math.max(...list.map((x) => x.end)), pitches: list.map((x) => x.midi).sort((a, b) => a - b) };
    });
    chords.forEach((c, i) => {
      const next = chords[i + 1]?.start ?? Infinity;
      c.end = Math.min(c.end, next, c.start + 2 * B);
      // Played notes are shorter than written ones. A small gap before the next chord is legato, and a
      // note ending just before a beat is held to the beat.
      if (next !== Infinity && next - c.end > 0 && next - c.end < 0.5) c.end = next;
      const beat = Math.ceil(c.end - 1e-9);
      if (beat - c.end > 1e-9 && beat - c.end <= Math.max(0.25, 0.15 * (c.end - c.start)) && beat <= next) c.end = beat;
    });
    hands[hand] = chords.filter((c) => c.end > c.start);
  }

  // 6. Bars and written values. Positions in sixteenths from the first "one".
  const BAR = B * 4;
  const at = (x: number) => Math.round((x - phase) * 4);
  const all = [...hands[0], ...hands[1]];
  const firstBar = Math.floor(Math.min(...all.map((c) => at(c.start))) / BAR);
  const lastBar = Math.floor((Math.max(...all.map((c) => at(c.end))) - 1) / BAR);
  const barCount = Math.min(400, lastBar - firstBar + 1);
  type Seg = { s: number; len: number; pitches: number[] | null; tieIn: boolean; tieOut: boolean };
  const segs: Seg[][][] = Array.from({ length: barCount }, () => [[], []]);
  hands.forEach((chords, hand) => {
    for (const c of chords) {
      let s = at(c.start);
      const e = at(c.end);
      let tieIn = false;
      while (s < e) {
        const bar = Math.floor(s / BAR);
        const barEnd = (bar + 1) * BAR;
        const stop = Math.min(e, barEnd);
        const k = bar - firstBar;
        if (k >= 0 && k < barCount) segs[k][hand].push({ s: s - bar * BAR, len: stop - s, pitches: c.pitches, tieIn, tieOut: stop < e });
        tieIn = true;
        s = stop;
      }
    }
  });

  let noteCount = 0;
  const measures = segs.map((bar) => {
    const out: OmrNote[] = [];
    bar.forEach((list, hand) => {
      if (!list.length) return; // an empty bar: a whole-bar rest
      list.sort((a, b) => a.s - b.s);
      const state = new Map<string, number>();
      let t = 0;
      const emit = (s: number, len: number, pitches: number[] | null, tieIn: boolean, tieOut: boolean) => {
        const parts = splitValues(s, len, BAR, !pitches);
        parts.forEach((v, pi) => {
          const [, d, dot] = VALUES.find(([x]) => x === v)!;
          if (!pitches) {
            out.push({ s: hand + 1, v: 1, p: "R", d, dot });
            return;
          }
          const stop = tieIn || pi > 0;
          const start = tieOut || pi < parts.length - 1;
          const tie = stop && start ? "both" : stop ? "stop" : start ? "start" : undefined;
          pitches.forEach((m, ci) => {
            const sp = spell(m, key.fifths, key.mode);
            const k = `${sp.step}${sp.octave}`;
            let a: string | undefined;
            if (!stop) {
              const inForce = state.has(k) ? state.get(k)! : keyAlter(key.fifths, sp.step);
              if (inForce !== sp.alter) {
                a = ACC_SIGN[sp.alter];
                state.set(k, sp.alter);
              }
            }
            out.push({ s: hand + 1, v: 1, p: `${sp.step}${sp.octave}`, a, d, dot, c: ci > 0, t: tie });
            if (pi === 0 && !tieIn) noteCount++;
          });
        });
      };
      for (const g of list) {
        if (g.s < t) continue; // overlap after rounding: the earlier chord wins
        if (g.s > t) emit(t, g.s - t, null, false, false);
        const len = Math.min(g.len, BAR - g.s);
        emit(g.s, len, g.pitches, g.tieIn, g.tieOut);
        t = g.s + len;
      }
      if (t < BAR) emit(t, BAR - t, null, false, false);
    });
    return { notes: out };
  });

  const result = omrToMusicXml(
    [{ title: opts.title, staves: 2, fifths: key.fifths, mode: key.mode, beats: B, beatType: 4, tempo: bpm, measures }],
    { title: opts.title || "תווים משיר" },
  );
  return { xml: result.xml, measures: result.measures, notes: noteCount, bpm, fifths: key.fifths, mode: key.mode, swing, beatsFrom };
}
