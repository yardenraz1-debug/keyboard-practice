"use client";
// Sampled instruments. The piano: recorded samples every 3 semitones (FluidR3 GM, CC BY 3.0, in
// public/piano), pitched to the notes in between. The band's bass works the same way (public/instruments).
// Samples are loaded once for the whole app and shared by every instrument that uses them; until they are
// ready a soft synth tone plays instead, so a tap is never silent.

import { audioContext, output, wakeAudio } from "../audio";

const NAMES = ["C", "Eb", "Gb", "A"] as const;
const OFFSETS = [0, 3, 6, 9];

/** Sample files for every 3rd MIDI note, from C of `fromOctave` to C of `toOctave`. */
export function sampleList(dir: string, fromOctave: number, toOctave: number): { midi: number; url: string }[] {
  const out: { midi: number; url: string }[] = [];
  for (let octave = fromOctave; octave < toOctave; octave++) {
    NAMES.forEach((n, i) => out.push({ midi: 12 * (octave + 1) + OFFSETS[i], url: `${dir}/${n}${octave}.mp3` }));
  }
  out.push({ midi: 12 * (toOctave + 1), url: `${dir}/C${toOctave}.mp3` });
  return out;
}

/** A set of samples, loaded once (an AudioBuffer works in any AudioContext, so a fresh engine keeps them). */
export class SampleSet {
  private buffers = new Map<number, AudioBuffer>();
  private loading: Promise<void> | null = null;
  readonly low: number;
  readonly high: number;

  constructor(private list: { midi: number; url: string }[]) {
    this.low = list[0].midi;
    this.high = list[list.length - 1].midi;
  }

  load(): Promise<void> {
    if (!this.loading) {
      this.loading = Promise.all(
        this.list.map(async ({ midi, url }) => {
          if (this.buffers.has(midi)) return;
          const res = await fetch(url);
          if (!res.ok) throw new Error(`sample ${url}: ${res.status}`);
          const buf = await audioContext().decodeAudioData(await res.arrayBuffer());
          this.buffers.set(midi, buf);
        }),
      ).then(() => undefined);
      // A failed sample (offline...) may be retried later.
      this.loading.catch(() => (this.loading = null));
    }
    return this.loading;
  }

  get ready(): boolean {
    return this.buffers.size > 0;
  }

  /** The sample to pitch for a note, and the note it was recorded at. */
  pick(midi: number): { buf: AudioBuffer; base: number } | null {
    let base = this.low + Math.round((Math.min(this.high, Math.max(this.low, midi)) - this.low) / 3) * 3;
    if (!this.buffers.has(base) && this.buffers.size) base = [...this.buffers.keys()].reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));
    const buf = this.buffers.get(base);
    return buf ? { buf, base } : null;
  }
}

const PIANO = new SampleSet(sampleList("/piano", 1, 8));

/** Load the piano samples (once; safe to call any time, even before a tap). */
export function loadPiano(): Promise<void> {
  return PIANO.load();
}

export interface SamplerOptions {
  /** Seconds the sound takes to fade after the note ends. */
  release?: number;
  /** Synth stand-in while the samples load: a piano-like tone, a round bass, or nothing. */
  fallback?: "piano" | "bass" | "none";
  volume?: number;
}

/** An instrument that plays a sample set, with its own volume. */
export class Sampler {
  private out: GainNode | null = null;
  private outCtx: AudioContext | null = null;
  private vol: number;
  private release: number;
  private fallback: "piano" | "bass" | "none";

  constructor(
    protected set: SampleSet,
    opts: SamplerOptions = {},
  ) {
    this.vol = opts.volume ?? 0.8;
    this.release = opts.release ?? 0.12;
    this.fallback = opts.fallback ?? "piano";
  }

  /** The app's shared AudioContext (it may be replaced after the phone was asleep). */
  get ctx(): AudioContext {
    return audioContext();
  }

  private gain(): GainNode {
    const c = this.ctx;
    if (!this.out || this.outCtx !== c) {
      this.out = c.createGain();
      this.out.gain.value = this.vol;
      this.out.connect(output());
      this.outCtx = c;
    }
    return this.out;
  }

  /** Call from a tap: wakes the sound (iPhone and Chrome only allow sound after a touch). */
  async unlock(): Promise<void> {
    await wakeAudio();
    void this.set.load().catch(() => {});
  }

  load(): Promise<void> {
    return this.set.load();
  }

  get ready(): boolean {
    return this.set.ready;
  }

  get volume(): number {
    return this.vol;
  }

  set volume(v: number) {
    this.vol = v;
    if (this.out) this.out.gain.value = v;
  }

  /** Play a note at an AudioContext time for `dur` seconds. Returns a stop function. */
  play(midi: number, when: number, dur: number, velocity = 0.75): () => void {
    const c = this.ctx;
    const sample = this.set.pick(midi);
    const start = Math.max(when, c.currentTime);
    const end = start + Math.max(0.08, dur);
    const g = c.createGain();
    g.connect(this.gain());
    let stopSources: (t: number) => void;
    if (sample) {
      const src = c.createBufferSource();
      src.buffer = sample.buf;
      src.playbackRate.value = Math.pow(2, (midi - sample.base) / 12);
      g.gain.setValueAtTime(velocity, start);
      // Hold while the key is down, then a short natural release.
      g.gain.setTargetAtTime(0, end, this.release);
      src.connect(g);
      src.start(start);
      src.stop(end + this.release * 8);
      stopSources = (t) => src.stop(t);
    } else if (this.fallback !== "none") {
      // Samples not loaded yet: a soft synth tone, so the note still makes a sound.
      void this.set.load().catch(() => {});
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const a = c.createOscillator();
      const b = c.createOscillator();
      const bass = this.fallback === "bass";
      a.type = bass ? "sine" : "triangle";
      b.type = "sine";
      a.frequency.value = f;
      b.frequency.value = f * 2;
      const bg = c.createGain();
      bg.gain.value = bass ? 0.35 : 0.25;
      a.connect(g);
      b.connect(bg).connect(g);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(velocity * 0.5, start + 0.01);
      g.gain.exponentialRampToValueAtTime(velocity * (bass ? 0.3 : 0.2), start + 0.3);
      g.gain.setTargetAtTime(0, end, this.release);
      a.start(start);
      b.start(start);
      a.stop(end + 1);
      b.stop(end + 1);
      stopSources = (t) => {
        a.stop(t);
        b.stop(t);
      };
    } else {
      return () => {};
    }
    return () => {
      try {
        const now = c.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0, now, 0.03);
        stopSources(now + 0.2);
      } catch {
        /* already stopped, or the engine was replaced */
      }
    };
  }

  /** Disconnect (the shared engine stays). */
  dispose() {
    try {
      this.out?.disconnect();
    } catch {
      /* ignore */
    }
    this.out = null;
    this.outCtx = null;
  }
}

export class Piano extends Sampler {
  constructor(volume = 0.8) {
    super(PIANO, { release: 0.12, fallback: "piano", volume });
  }
}
