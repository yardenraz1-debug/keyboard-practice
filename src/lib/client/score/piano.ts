"use client";
// Piano sound: recorded samples every 3 semitones (FluidR3 GM, CC BY 3.0, in public/piano), pitched to
// the notes in between. The samples are loaded once for the whole app and shared by every piano; until
// they are ready a soft synth tone plays instead, so a tap is never silent.

import { audioContext, output, wakeAudio } from "../audio";

const NAMES = ["C", "Eb", "Gb", "A"] as const;
const OFFSETS = [0, 3, 6, 9];

/** Sample file for every 3rd MIDI note from C1 (24) to C8 (108). */
function sampleList(): { midi: number; url: string }[] {
  const out: { midi: number; url: string }[] = [];
  for (let octave = 1; octave <= 7; octave++) {
    NAMES.forEach((n, i) => out.push({ midi: 12 * (octave + 1) + OFFSETS[i], url: `/piano/${n}${octave}.mp3` }));
  }
  out.push({ midi: 108, url: "/piano/C8.mp3" });
  return out;
}

// Shared by all pianos (an AudioBuffer works in any AudioContext, so a fresh engine keeps them).
const buffers = new Map<number, AudioBuffer>();
let loading: Promise<void> | null = null;

/** Load the piano samples (once; safe to call any time, even before a tap). */
export function loadPiano(): Promise<void> {
  if (!loading) {
    loading = Promise.all(
      sampleList().map(async ({ midi, url }) => {
        if (buffers.has(midi)) return;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`sample ${url}: ${res.status}`);
        const buf = await audioContext().decodeAudioData(await res.arrayBuffer());
        buffers.set(midi, buf);
      }),
    ).then(() => undefined);
    // A failed sample (offline...) may be retried later.
    loading.catch(() => (loading = null));
  }
  return loading;
}

export class Piano {
  private out: GainNode | null = null;
  private outCtx: AudioContext | null = null;
  private vol = 0.8;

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
    void loadPiano().catch(() => {});
  }

  load(): Promise<void> {
    return loadPiano();
  }

  get ready(): boolean {
    return buffers.size > 0;
  }

  set volume(v: number) {
    this.vol = v;
    if (this.out) this.out.gain.value = v;
  }

  /** Play a note at an AudioContext time for `dur` seconds. Returns a stop function. */
  play(midi: number, when: number, dur: number, velocity = 0.75): () => void {
    const c = this.ctx;
    let base = 24 + Math.round((Math.min(108, Math.max(24, midi)) - 24) / 3) * 3;
    if (!buffers.has(base) && buffers.size) base = [...buffers.keys()].reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));
    const buf = buffers.get(base);
    const start = Math.max(when, c.currentTime);
    const end = start + Math.max(0.08, dur);
    const g = c.createGain();
    g.connect(this.gain());
    let stopSources: (t: number) => void;
    if (buf) {
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.pow(2, (midi - base) / 12);
      g.gain.setValueAtTime(velocity, start);
      // Hold while the key is down, then a short natural release.
      g.gain.setTargetAtTime(0, end, 0.12);
      src.connect(g);
      src.start(start);
      src.stop(end + 1);
      stopSources = (t) => src.stop(t);
    } else {
      // Samples not loaded yet: a soft piano-like tone, so the tap still makes a sound.
      void loadPiano().catch(() => {});
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const a = c.createOscillator();
      const b = c.createOscillator();
      a.type = "triangle";
      b.type = "sine";
      a.frequency.value = f;
      b.frequency.value = f * 2;
      const bg = c.createGain();
      bg.gain.value = 0.25;
      a.connect(g);
      b.connect(bg).connect(g);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(velocity * 0.5, start + 0.01);
      g.gain.exponentialRampToValueAtTime(velocity * 0.2, start + 0.3);
      g.gain.setTargetAtTime(0, end, 0.12);
      a.start(start);
      b.start(start);
      a.stop(end + 1);
      b.stop(end + 1);
      stopSources = (t) => {
        a.stop(t);
        b.stop(t);
      };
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
