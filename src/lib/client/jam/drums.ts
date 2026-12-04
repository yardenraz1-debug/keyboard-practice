"use client";
// The band's drum kit, made from scratch (no recordings): each sound is rendered once into a short buffer
// (noise and metallic tones through filters, with a shaped decay), then every hit just plays that buffer.
// Cheap enough for a phone, and works offline.

import type { Drum } from "@/lib/jam/arranger";
import { audioContext, output } from "../audio";

type Offline = OfflineAudioContext;
type OfflineCtor = new (channels: number, length: number, rate: number) => Offline;

const RATE = 44100;

function noise(ctx: BaseAudioContext, seconds: number): AudioBufferSourceNode {
  const len = Math.ceil(seconds * ctx.sampleRate);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    d[i] = (seed / 0x7fffffff) * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  return src;
}

function env(ctx: BaseAudioContext, peak: number, attack: number, decay: number, from = 0): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, from);
  g.gain.linearRampToValueAtTime(peak, from + attack);
  g.gain.setTargetAtTime(0.0001, from + attack, decay / 4);
  return g;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

/** Inharmonic square waves: the "metal" of cymbals and hi-hats. */
function metal(ctx: BaseAudioContext, base: number, seconds: number, into: AudioNode) {
  for (const ratio of [1, 1.4471, 1.6170, 1.9265, 2.5028, 2.6637]) {
    const o = ctx.createOscillator();
    o.type = "square";
    o.frequency.value = base * ratio;
    o.connect(into);
    o.start(0);
    o.stop(seconds);
  }
}

type Recipe = { seconds: number; build: (ctx: Offline, out: AudioNode) => void };

const RECIPES: Record<Drum, Recipe> = {
  ride: {
    seconds: 1.6,
    build: (c, out) => {
      const hp = filter(c, "highpass", 5200, 0.6);
      const mg = env(c, 0.16, 0.001, 1.4);
      metal(c, 410, 1.6, mg);
      mg.connect(hp);
      const n = noise(c, 1.6);
      const bp = filter(c, "bandpass", 7600, 0.9);
      const ng = env(c, 0.32, 0.001, 0.9);
      n.connect(bp).connect(ng).connect(hp);
      // The "ping" of the stick on the cymbal.
      const ping = c.createOscillator();
      ping.frequency.value = 3150;
      const pg = env(c, 0.12, 0.001, 0.25);
      ping.connect(pg).connect(out);
      ping.start(0);
      ping.stop(0.4);
      hp.connect(out);
      n.start(0);
    },
  },
  crash: {
    seconds: 2.4,
    build: (c, out) => {
      const hp = filter(c, "highpass", 3500, 0.5);
      const mg = env(c, 0.16, 0.003, 2.2);
      metal(c, 340, 2.4, mg);
      mg.connect(hp);
      const n = noise(c, 2.4);
      const ng = env(c, 0.55, 0.004, 2.0);
      n.connect(filter(c, "bandpass", 6000, 0.4)).connect(ng).connect(hp);
      hp.connect(out);
      n.start(0);
    },
  },
  hat: {
    seconds: 0.18,
    build: (c, out) => {
      const hp = filter(c, "highpass", 7000, 0.8);
      const mg = env(c, 0.12, 0.002, 0.08);
      metal(c, 560, 0.18, mg);
      mg.connect(hp);
      const n = noise(c, 0.18);
      const ng = env(c, 0.4, 0.002, 0.06);
      n.connect(ng).connect(hp);
      hp.connect(out);
      n.start(0);
    },
  },
  hatClosed: {
    seconds: 0.1,
    build: (c, out) => {
      const n = noise(c, 0.1);
      const ng = env(c, 0.45, 0.001, 0.035);
      n.connect(filter(c, "highpass", 8500, 0.7)).connect(ng).connect(out);
      n.start(0);
    },
  },
  kick: {
    seconds: 0.5,
    build: (c, out) => {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(115, 0);
      o.frequency.exponentialRampToValueAtTime(48, 0.09);
      const g = env(c, 1, 0.003, 0.35);
      o.connect(g).connect(out);
      o.start(0);
      o.stop(0.5);
      const n = noise(c, 0.02);
      const ng = env(c, 0.15, 0.001, 0.01);
      n.connect(filter(c, "lowpass", 2500)).connect(ng).connect(out);
      n.start(0);
    },
  },
  snare: {
    seconds: 0.3,
    build: (c, out) => {
      const n = noise(c, 0.3);
      const ng = env(c, 0.6, 0.001, 0.16);
      n.connect(filter(c, "bandpass", 2200, 0.6)).connect(ng).connect(out);
      n.start(0);
      const o = c.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(220, 0);
      o.frequency.exponentialRampToValueAtTime(170, 0.05);
      const g = env(c, 0.5, 0.001, 0.07);
      o.connect(g).connect(out);
      o.start(0);
      o.stop(0.3);
    },
  },
  brush: {
    seconds: 0.25,
    build: (c, out) => {
      const n = noise(c, 0.25);
      const ng = env(c, 0.9, 0.004, 0.14);
      n.connect(filter(c, "bandpass", 3200, 0.5)).connect(ng).connect(out);
      n.start(0);
    },
  },
  swish: {
    seconds: 0.7,
    build: (c, out) => {
      const n = noise(c, 0.7);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.linearRampToValueAtTime(0.5, 0.22);
      g.gain.linearRampToValueAtTime(0.0001, 0.68);
      const bp = filter(c, "bandpass", 2000, 0.5);
      bp.frequency.setValueAtTime(1500, 0);
      bp.frequency.linearRampToValueAtTime(3200, 0.6);
      n.connect(bp).connect(g).connect(out);
      n.start(0);
    },
  },
  cross: {
    seconds: 0.12,
    build: (c, out) => {
      const o = c.createOscillator();
      o.type = "triangle";
      o.frequency.value = 1750;
      const g = env(c, 0.5, 0.0005, 0.03);
      o.connect(g).connect(out);
      o.start(0);
      o.stop(0.12);
      const n = noise(c, 0.06);
      const ng = env(c, 0.45, 0.0005, 0.025);
      n.connect(filter(c, "bandpass", 2600, 2.5)).connect(ng).connect(out);
      n.start(0);
    },
  },
  stick: {
    seconds: 0.1,
    build: (c, out) => {
      const o = c.createOscillator();
      o.frequency.value = 2400;
      const g = env(c, 0.4, 0.0005, 0.03);
      o.connect(g).connect(out);
      o.start(0);
      o.stop(0.1);
      const n = noise(c, 0.05);
      const ng = env(c, 0.35, 0.0005, 0.02);
      n.connect(filter(c, "bandpass", 3500, 2)).connect(ng).connect(out);
      n.start(0);
    },
  },
};

const buffers = new Map<Drum, AudioBuffer>();
let rendering: Promise<void> | null = null;

/** Render every drum sound once (fast; done when the band is first opened). */
export function prepareDrums(): Promise<void> {
  if (rendering) return rendering;
  const C = (window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: OfflineCtor }).webkitOfflineAudioContext) as OfflineCtor | undefined;
  if (!C) return (rendering = Promise.resolve());
  rendering = Promise.all(
    (Object.keys(RECIPES) as Drum[]).map(async (d) => {
      const r = RECIPES[d];
      const ctx = new C(1, Math.ceil(r.seconds * RATE), RATE);
      const master = ctx.createGain();
      master.connect(ctx.destination);
      r.build(ctx, master);
      buffers.set(d, await ctx.startRendering());
    }),
  )
    .then(() => undefined)
    .catch(() => undefined);
  return rendering;
}

export class DrumKit {
  private out: GainNode | null = null;
  private outCtx: AudioContext | null = null;
  private vol: number;

  constructor(volume = 0.7) {
    this.vol = volume;
    void prepareDrums();
  }

  private gain(): GainNode {
    const c = audioContext();
    if (!this.out || this.outCtx !== c) {
      this.out = c.createGain();
      this.out.gain.value = this.vol;
      this.out.connect(output());
      this.outCtx = c;
    }
    return this.out;
  }

  set volume(v: number) {
    this.vol = v;
    if (this.out) this.out.gain.value = v;
  }

  /** Play a drum at an AudioContext time. Returns a stop function. */
  play(drum: Drum, when: number, vel: number): () => void {
    const buf = buffers.get(drum);
    if (!buf) return () => {};
    const c = audioContext();
    const src = c.createBufferSource();
    src.buffer = buf;
    // A little variety, so repeated hits don't sound like a machine gun.
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.03;
    const g = c.createGain();
    g.gain.value = vel;
    src.connect(g).connect(this.gain());
    src.start(Math.max(when, c.currentTime));
    return () => {
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
    };
  }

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
