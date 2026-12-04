"use client";
// The metronome: clicks scheduled ahead on Web Audio (steady even when the screen is busy), accented first
// beat, subdivisions, tap tempo, and a speed trainer that raises the tempo every few bars up to a goal.
// One metronome for the whole app, so it keeps ticking while she moves between the practice screen,
// the sheet music and the songs.

import { useSyncExternalStore } from "react";
import { audioContext, onAudioReset, output, wakeAudio } from "./audio";

export const BPM_LOW = 20;
export const BPM_HIGH = 300;

export interface Trainer {
  on: boolean;
  step: number;
  everyBars: number;
  target: number;
}

/** Italian tempo words (rough ranges), with a Hebrew hint. */
export function tempoName(bpm: number): { it: string; he: string } {
  if (bpm < 60) return { it: "Largo", he: "לאט מאוד" };
  if (bpm < 66) return { it: "Larghetto", he: "לאט" };
  if (bpm < 76) return { it: "Adagio", he: "לאט ורגוע" };
  if (bpm < 108) return { it: "Andante", he: "בקצב הליכה" };
  if (bpm < 120) return { it: "Moderato", he: "בינוני" };
  if (bpm < 156) return { it: "Allegro", he: "מהיר ושמח" };
  if (bpm < 176) return { it: "Vivace", he: "חי ומהיר" };
  if (bpm < 200) return { it: "Presto", he: "מהיר מאוד" };
  return { it: "Prestissimo", he: "הכי מהיר" };
}

class Metronome {
  bpm = 80;
  beats = 4;
  sub = 1;
  accent = true;
  playing = false;
  trainer: Trainer = { on: false, step: 5, everyBars: 4, target: 100 };
  /** Bumps on every change, for React. */
  version = 0;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private outCtx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextTime = 0;
  private tickInBar = 0;
  private bars = 0;
  private queue: { time: number; beat: number }[] = [];
  private taps: number[] = [];
  private listeners = new Set<() => void>();
  private wake: WakeLockSentinel | null = null;
  // The sound engine was replaced (the phone was asleep): keep ticking on the new one.
  private offReset =
    typeof window === "undefined"
      ? () => {}
      : onAudioReset(() => {
          if (!this.playing) return;
          const ctx = this.attach(audioContext());
          this.nextTime = ctx.currentTime + 0.08;
          this.tickInBar = 0;
          this.queue = [];
        });

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private emit() {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  /** The app's shared sound engine, woken by the tap; a gain of our own on it. */
  private async audio(): Promise<AudioContext> {
    return this.attach(await wakeAudio());
  }

  private attach(ctx: AudioContext): AudioContext {
    this.ctx = ctx;
    if (!this.out || this.outCtx !== ctx) {
      this.out = ctx.createGain();
      this.out.gain.value = 0.9;
      this.out.connect(output());
      this.outCtx = ctx;
    }
    return ctx;
  }

  async start() {
    const ctx = await this.audio();
    this.playing = true;
    this.nextTime = ctx.currentTime + 0.08;
    this.tickInBar = 0;
    this.bars = 0;
    this.queue = [];
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.schedule(), 25);
    this.schedule();
    try {
      this.wake = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {
      /* not allowed */
    }
    this.emit();
  }

  stop() {
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.queue = [];
    void this.wake?.release().catch(() => {});
    this.wake = null;
    this.emit();
  }

  toggle() {
    if (this.playing) this.stop();
    else void this.start();
  }

  private click(time: number, kind: "accent" | "beat" | "sub") {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = kind === "sub" ? "triangle" : "square";
    osc.frequency.value = kind === "accent" ? 1760 : kind === "beat" ? 1175 : 880;
    const vol = kind === "accent" ? 0.55 : kind === "beat" ? 0.38 : 0.18;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(vol, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + (kind === "sub" ? 0.03 : 0.05));
    osc.connect(g).connect(this.out!);
    osc.start(time);
    osc.stop(time + 0.07);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.playing) return;
    while (this.nextTime < ctx.currentTime + 0.12) {
      const onBeat = this.tickInBar % this.sub === 0;
      const beat = Math.floor(this.tickInBar / this.sub);
      this.click(this.nextTime, onBeat ? (beat === 0 && this.accent && this.beats > 1 ? "accent" : "beat") : "sub");
      if (onBeat) this.queue.push({ time: this.nextTime, beat });
      this.nextTime += 60 / this.bpm / this.sub;
      this.tickInBar++;
      if (this.tickInBar >= this.beats * this.sub) {
        this.tickInBar = 0;
        this.bars++;
        const t = this.trainer;
        if (t.on && this.bars % t.everyBars === 0 && this.bpm < t.target) {
          this.bpm = Math.min(t.target, this.bpm + t.step);
          this.emit();
        }
      }
    }
    if (this.queue.length > 32) this.queue.splice(0, this.queue.length - 32);
  }

  /** The beat sounding now (0 = first of the bar), or -1. */
  currentBeat(): number {
    if (!this.ctx || !this.playing) return -1;
    const now = this.ctx.currentTime;
    let beat = -1;
    for (const q of this.queue) if (q.time <= now) beat = q.beat;
    return beat;
  }

  setBpm(bpm: number) {
    this.bpm = Math.round(Math.min(BPM_HIGH, Math.max(BPM_LOW, bpm)));
    this.emit();
  }
  setBeats(n: number) {
    this.beats = n;
    this.tickInBar = 0;
    this.emit();
  }
  setSub(n: number) {
    this.sub = n;
    this.tickInBar = 0;
    this.emit();
  }
  setTrainer(t: Partial<Trainer>) {
    this.trainer = { ...this.trainer, ...t };
    this.emit();
  }

  /** Tap tempo: the average of the last few taps. */
  tap() {
    const now = performance.now();
    if (this.taps.length && now - this.taps[this.taps.length - 1] > 2000) this.taps = [];
    this.taps.push(now);
    if (this.taps.length > 5) this.taps.shift();
    if (this.taps.length >= 2) {
      const gaps = this.taps.slice(1).map((t, i) => t - this.taps[i]);
      this.setBpm(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
    }
  }
}

let shared: Metronome | null = null;
export function metronome(): Metronome {
  if (!shared) shared = new Metronome();
  return shared;
}

/** Re-render when the metronome changes; returns it. */
export function useMetronome(): Metronome {
  const m = metronome();
  useSyncExternalStore(
    m.subscribe,
    () => m.version,
    () => 0,
  );
  return m;
}
