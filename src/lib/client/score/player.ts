"use client";
// The player's clock: plays the score's notes on the piano at a chosen speed, loops a range, mutes a
// hand, and tells the screens where it is ("score time" = ms at 100% speed).

import { firstNoteFrom, type ScoreModel } from "@/lib/score/model";
import { onAudioReset } from "../audio";
import { Piano } from "./piano";

export type Hands = "both" | "right" | "left";

const LOOKAHEAD = 0.25; // seconds of audio scheduled ahead
const TICK = 40; // ms between scheduling passes

export class Player {
  readonly model: ScoreModel;
  piano: Piano | null = null;
  rate = 1;
  /** The hand she plays herself: its notes still show but make no sound. */
  muted: Hands | "none" = "none";
  loop: { start: number; end: number } | null = null;
  playing = false;

  private pos = 0; // score time when paused, or at `anchorCtx`
  private anchorCtx = 0; // AudioContext time matching `pos`
  private next = 0; // next note index to schedule
  private timer: ReturnType<typeof setInterval> | null = null;
  private stops: (() => void)[] = [];
  private listeners = new Set<() => void>();
  private lastTime = 0;
  private offReset: () => void;

  constructor(model: ScoreModel) {
    this.model = model;
    // The sound engine was replaced (the phone was asleep): stop where we were; a tap plays on.
    this.offReset = onAudioReset(() => {
      if (!this.playing) return;
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.stops = [];
      this.playing = false;
      this.pos = Math.max(0, this.lastTime);
      this.emit();
    });
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  /** Current score time (ms at 100%). */
  get time(): number {
    if (!this.playing || !this.piano) return this.pos;
    return this.pos + (this.piano.ctx.currentTime - this.anchorCtx) * 1000 * this.rate;
  }

  private ensurePiano(): Piano {
    if (!this.piano) this.piano = new Piano();
    return this.piano;
  }

  /** Start from a tap. Loads the piano sound the first time. */
  async play(): Promise<void> {
    const piano = this.ensurePiano();
    await piano.unlock();
    await piano.load();
    if (this.playing) return;
    let from = this.pos;
    if (this.loop && (from < this.loop.start || from >= this.loop.end)) from = this.loop.start;
    if (from >= this.model.duration) from = 0;
    this.startAt(from);
  }

  private startAt(from: number) {
    const piano = this.ensurePiano();
    this.pos = from;
    this.anchorCtx = piano.ctx.currentTime + 0.05;
    this.next = firstNoteFrom(this.model.notes, from);
    this.playing = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.schedule(), TICK);
    this.schedule();
    this.emit();
  }

  pause() {
    if (!this.playing) return;
    this.pos = Math.max(0, this.time);
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const s of this.stops) s();
    this.stops = [];
    this.emit();
  }

  toggle(): Promise<void> | void {
    return this.playing ? this.pause() : this.play();
  }

  seek(t: number) {
    const to = Math.max(0, Math.min(t, this.model.duration));
    if (this.playing) {
      for (const s of this.stops) s();
      this.stops = [];
      this.startAt(to);
    } else {
      this.pos = to;
      this.emit();
    }
  }

  setRate(r: number) {
    const t = this.time;
    this.rate = Math.min(2, Math.max(0.2, r));
    if (this.playing) {
      for (const s of this.stops) s();
      this.stops = [];
      this.startAt(t);
    } else this.emit();
  }

  setLoop(loop: { start: number; end: number } | null) {
    this.loop = loop;
    if (loop) this.seek(loop.start);
    else this.emit();
  }

  setMuted(m: Hands | "none") {
    this.muted = m;
    this.emit();
  }

  private audible(staff: number): boolean {
    if (this.muted === "none") return true;
    if (this.muted === "both") return false;
    return this.muted === "right" ? staff !== 1 : staff === 1;
  }

  private schedule() {
    const piano = this.piano;
    if (!piano || !this.playing) return;
    const notes = this.model.notes;
    const now = piano.ctx.currentTime;
    this.lastTime = this.time;
    const horizon = this.pos + (now + LOOKAHEAD - this.anchorCtx) * 1000 * this.rate;
    const loopEnd = this.loop ? this.loop.end : this.model.duration;

    while (this.next < notes.length && notes[this.next].on < Math.min(horizon, loopEnd)) {
      const n = notes[this.next++];
      if (!this.audible(n.staff)) continue;
      const when = this.anchorCtx + (n.on - this.pos) / 1000 / this.rate;
      const dur = (Math.min(n.off, loopEnd) - n.on) / 1000 / this.rate;
      this.stops.push(piano.play(n.pitch, when, dur));
    }
    if (this.stops.length > 400) this.stops.splice(0, this.stops.length - 200);

    // End of the loop (or the piece): jump back, or stop.
    if (this.time >= loopEnd) {
      if (this.loop) {
        this.startAt(this.loop.start);
      } else {
        this.pause();
        this.pos = 0;
        this.emit();
      }
    }
  }

  destroy() {
    this.pause();
    this.listeners.clear();
    this.offReset();
    this.piano?.dispose();
    this.piano = null;
  }
}
