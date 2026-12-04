"use client";
// Playing a recording back: the band (left channel) and her voice (right channel) as two sounds, so the
// voice can be moved earlier or later to sit with the band, and each has its own volume. Also makes one
// mixed WAV file for sharing.

import { encodeWav, normalize } from "@/lib/jam/wav";
import { audioContext, onAudioReset, output, wakeAudio } from "../audio";

const cache = new Map<string, Promise<AudioBuffer>>();

/** Download and decode a take (kept for this visit). */
export function loadTake(id: string): Promise<AudioBuffer> {
  let p = cache.get(id);
  if (!p) {
    p = (async () => {
      const res = await fetch(`/api/jam/takes/${id}/audio`);
      if (!res.ok) throw new Error("ההקלטה לא נטענה");
      const data = await res.arrayBuffer();
      return await audioContext().decodeAudioData(data);
    })();
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}

export interface Mixing {
  offsetMs: number;
  band: number;
  voice: number;
}

function split(buf: AudioBuffer): { band: AudioBuffer; voice: AudioBuffer | null } {
  if (buf.numberOfChannels < 2) return { band: buf, voice: null };
  const ctx = audioContext();
  const mk = (ch: number) => {
    const b = ctx.createBuffer(1, buf.length, buf.sampleRate);
    b.copyToChannel(buf.getChannelData(ch), 0);
    return b;
  };
  return { band: mk(0), voice: mk(1) };
}

export class TakePlayer {
  playing = false;
  duration = 0;
  stereo = true;
  private band: AudioBuffer | null = null;
  private voice: AudioBuffer | null = null;
  private sources: AudioBufferSourceNode[] = [];
  private gains: { band: GainNode | null; voice: GainNode | null } = { band: null, voice: null };
  private startedAt = 0;
  private from = 0;
  private listeners = new Set<() => void>();
  private offReset: () => void;
  mix: Mixing;

  constructor(
    readonly id: string,
    mix: Mixing,
  ) {
    this.mix = mix;
    this.offReset = onAudioReset(() => this.pause());
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  async load(): Promise<void> {
    if (this.band) return;
    const buf = await loadTake(this.id);
    const { band, voice } = split(buf);
    this.band = band;
    this.voice = voice;
    this.stereo = !!voice;
    this.duration = buf.duration;
    this.emit();
  }

  get position(): number {
    if (!this.playing) return this.from;
    return Math.min(this.duration, this.from + (audioContext().currentTime - this.startedAt));
  }

  async play(from = this.from): Promise<void> {
    await wakeAudio();
    await this.load();
    this.stopSources();
    const ctx = audioContext();
    const at = ctx.currentTime + 0.05;
    this.from = from >= this.duration - 0.05 ? 0 : from;
    this.startedAt = at;
    const off = this.mix.offsetMs / 1000;
    const start = (buf: AudioBuffer, gain: number, shift: number) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g).connect(output());
      // shift > 0: this sound is played earlier by that much.
      const pos = this.from + shift;
      if (pos >= 0) src.start(at, pos);
      else src.start(at - pos, 0);
      this.sources.push(src);
      return g;
    };
    this.gains.band = start(this.band!, this.mix.band, 0);
    this.gains.voice = this.voice ? start(this.voice, this.mix.voice * 1.4, off) : null;
    this.sources[0].onended = () => {
      if (this.sources[0]?.buffer === this.band && this.playing && this.position >= this.duration - 0.1) {
        this.playing = false;
        this.from = 0;
        this.emit();
      }
    };
    this.playing = true;
    this.emit();
  }

  pause() {
    if (!this.playing) return;
    this.from = this.position;
    this.stopSources();
    this.playing = false;
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else void this.play();
  }

  seek(t: number) {
    const to = Math.max(0, Math.min(this.duration, t));
    if (this.playing) void this.play(to);
    else {
      this.from = to;
      this.emit();
    }
  }

  setMix(m: Partial<Mixing>) {
    const before = this.mix.offsetMs;
    this.mix = { ...this.mix, ...m };
    if (this.gains.band) this.gains.band.gain.value = this.mix.band;
    if (this.gains.voice) this.gains.voice.gain.value = this.mix.voice * 1.4;
    if (m.offsetMs !== undefined && m.offsetMs !== before && this.playing) void this.play(this.position);
    this.emit();
  }

  private stopSources() {
    for (const s of this.sources) {
      try {
        s.onended = null;
        s.stop();
      } catch {
        /* not started */
      }
    }
    this.sources = [];
  }

  /** One mixed mono WAV file (band + voice lined up), for sharing. */
  async exportWav(): Promise<Blob> {
    await this.load();
    const rate = this.band!.sampleRate;
    const n = this.band!.length;
    const out = new Float32Array(n);
    const b = this.band!.getChannelData(0);
    for (let i = 0; i < n; i++) out[i] = b[i] * this.mix.band;
    if (this.voice) {
      const v = this.voice.getChannelData(0);
      const shift = Math.round((this.mix.offsetMs / 1000) * rate);
      const g = this.mix.voice * 1.4;
      for (let i = 0; i < n; i++) {
        const j = i + shift;
        if (j >= 0 && j < v.length) out[i] += v[j] * g;
      }
    }
    const wav = encodeWav([normalize(out)], rate);
    return new Blob([wav.buffer as ArrayBuffer], { type: "audio/wav" });
  }

  destroy() {
    this.stopSources();
    this.playing = false;
    this.listeners.clear();
    this.offReset();
  }
}
