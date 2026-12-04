"use client";
// Play-along for a song: steps through its chords at a tempo (a number of beats per chord), plays each
// chord on the piano (bass + right hand) and says which chord is current, so the screen can follow.

import { chordKeys } from "@/lib/chords";
import { onAudioReset } from "./audio";
import { Piano } from "./score/piano";

export class SongPlayer {
  chords: string[];
  bpm = 80;
  beats = 4;
  sound = true;
  playing = false;
  private piano: Piano | null = null;
  private startIndex = 0;
  private startCtx = 0;
  private scheduled = -1;
  private timer: ReturnType<typeof setInterval> | null = null;
  private stops: (() => void)[] = [];
  private listeners = new Set<() => void>();

  private offReset: () => void;

  constructor(chords: string[]) {
    this.chords = chords;
    // The sound engine was replaced (the phone was asleep): stop on the chord we were at.
    this.offReset = onAudioReset(() => {
      if (!this.playing) return;
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.stops = [];
      this.playing = false;
      this.startIndex = Math.max(0, Math.min(this.lastIndex, this.chords.length - 1));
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

  private get chordSeconds() {
    return (this.beats * 60) / this.bpm;
  }

  /** Index of the chord playing now (or where it will start). */
  get index(): number {
    if (!this.playing || !this.piano) return this.startIndex;
    const t = this.piano.ctx.currentTime - this.startCtx;
    return Math.max(this.startIndex, this.startIndex + Math.floor(t / this.chordSeconds));
  }

  /** How far through the current chord (0..1), for a progress mark. */
  get fraction(): number {
    if (!this.playing || !this.piano) return 0;
    const t = this.piano.ctx.currentTime - this.startCtx;
    return Math.max(0, (t / this.chordSeconds) % 1);
  }

  async play(from = this.index) {
    if (!this.piano) this.piano = new Piano();
    await this.piano.unlock();
    await this.piano.load();
    this.startAt(from >= this.chords.length ? 0 : from);
  }

  private startAt(i: number) {
    const piano = this.piano!;
    for (const s of this.stops) s();
    this.stops = [];
    this.startIndex = i;
    this.startCtx = piano.ctx.currentTime + 0.08;
    this.scheduled = i - 1;
    this.playing = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 50);
    this.tick();
    this.emit();
  }

  private tick() {
    const piano = this.piano;
    if (!piano || !this.playing) return;
    const now = piano.ctx.currentTime;
    // Schedule the next chord a little ahead.
    while (this.scheduled + 1 < this.chords.length) {
      const i = this.scheduled + 1;
      const when = this.startCtx + (i - this.startIndex) * this.chordSeconds;
      if (when > now + 0.3) break;
      this.scheduled = i;
      if (this.sound) {
        const k = chordKeys(this.chords[i]);
        if (k) {
          const dur = this.chordSeconds * 0.92;
          for (const p of k.left) this.stops.push(piano.play(p, when, dur, 0.6));
          k.right.forEach((p, n) => this.stops.push(piano.play(p, when + n * 0.012, dur, 0.5)));
        }
      }
      if (this.stops.length > 200) this.stops.splice(0, 100);
    }
    const prev = this.lastIndex;
    this.lastIndex = this.index;
    if (this.lastIndex !== prev) this.emit();
    if (this.lastIndex >= this.chords.length) {
      this.pause();
      this.startIndex = 0;
      this.emit();
    }
  }
  private lastIndex = -1;

  pause() {
    if (!this.playing) return;
    this.startIndex = Math.min(this.index, this.chords.length - 1);
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const s of this.stops) s();
    this.stops = [];
    this.emit();
  }

  jump(i: number) {
    const to = Math.max(0, Math.min(i, this.chords.length - 1));
    if (this.playing) this.startAt(to);
    else {
      this.startIndex = to;
      this.emit();
    }
  }

  setTempo(bpm: number, beats = this.beats) {
    const i = this.index;
    this.bpm = Math.min(240, Math.max(30, bpm));
    this.beats = beats;
    if (this.playing) this.startAt(i);
    else this.emit();
  }

  /** New list of chords (the progression helper edits it): stops playing and starts from the top. */
  setChords(chords: string[]) {
    this.pause();
    this.chords = chords;
    this.startIndex = 0;
    this.emit();
  }

  setSound(on: boolean) {
    this.sound = on;
    this.setTempo(this.bpm);
  }

  /** Play one chord now (tapping a chord). Sounds right away, even before the piano samples load. */
  async preview(chord: string) {
    if (!this.piano) this.piano = new Piano();
    await this.piano.unlock();
    const k = chordKeys(chord);
    if (!k) return;
    const t = this.piano.ctx.currentTime + 0.02;
    for (const p of k.left) this.piano.play(p, t, 1.2, 0.6);
    k.right.forEach((p, n) => this.piano!.play(p, t + n * 0.04, 1.2, 0.55));
  }

  destroy() {
    this.pause();
    this.listeners.clear();
    this.offReset();
    this.piano?.dispose();
    this.piano = null;
  }
}
