"use client";
// The microphone, shared by the pitch display and the recorder: one stream at a time, opened on demand
// and closed when no one needs it. On iPhone the audio session switches to "play-and-record" while it is on.
// The pitch tracker reads a short slice about 20 times a second and reports the note she sings.

import { detectPitch, midiOf, PitchSmoother } from "@/lib/jam/pitch";
import { audioContext, setMicSession, wakeAudio } from "../audio";

let stream: Promise<MediaStream> | null = null;
let users = 0;

export class MicError extends Error {
  constructor(
    message: string,
    public reason: "denied" | "missing" | "unsupported",
  ) {
    super(message);
  }
}

export function micSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

/** Open the microphone (asks permission the first time). Call `releaseMic` when done. */
export async function openMic(): Promise<MediaStream> {
  if (!micSupported()) throw new MicError("הדפדפן לא מאפשר מיקרופון כאן", "unsupported");
  users++;
  if (!stream) {
    setMicSession(true);
    stream = navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } })
      .catch((e: unknown) => {
        stream = null;
        users = Math.max(0, users - 1);
        setMicSession(false);
        const name = (e as { name?: string })?.name;
        if (name === "NotAllowedError" || name === "SecurityError") throw new MicError("אין הרשאה למיקרופון. אפשר לאשר אותה בהגדרות הדפדפן.", "denied");
        if (name === "NotFoundError" || name === "OverconstrainedError") throw new MicError("לא נמצא מיקרופון", "missing");
        throw new MicError("לא הצלחתי לפתוח את המיקרופון", "unsupported");
      });
  }
  const s = await stream;
  await wakeAudio();
  return s;
}

export function releaseMic() {
  users = Math.max(0, users - 1);
  if (users > 0 || !stream) return;
  const s = stream;
  stream = null;
  void s.then((m) => m.getTracks().forEach((t) => t.stop())).catch(() => {});
  setMicSession(false);
}

/** The microphone's own delay in seconds, when the browser says (Chrome); otherwise a typical guess. */
export async function inputLatency(): Promise<number> {
  try {
    const s = await stream;
    const lat = (s?.getAudioTracks()[0]?.getSettings() as MediaTrackSettings & { latency?: number })?.latency;
    if (typeof lat === "number" && lat > 0 && lat < 1) return lat;
  } catch {
    /* ignore */
  }
  return 0.02;
}

export interface Heard {
  /** MIDI note with cents (e.g. 60.3), or null when nothing clear is sung. */
  midi: number | null;
  level: number;
}

/** Follows the note she sings. */
export class PitchTracker {
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private smoother = new PitchSmoother(5);
  private listeners = new Set<(h: Heard) => void>();
  private open = false;
  heard: Heard = { midi: null, level: 0 };

  onHeard(fn: (h: Heard) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  async start(): Promise<void> {
    if (this.open) return;
    const s = await openMic();
    this.open = true;
    const ctx = audioContext();
    this.source = ctx.createMediaStreamSource(s);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.source.connect(this.analyser);
    const buf = new Float32Array(this.analyser.fftSize);
    this.timer = setInterval(() => {
      const a = this.analyser;
      if (!a) return;
      a.getFloatTimeDomainData(buf);
      const p = detectPitch(buf, a.context.sampleRate);
      const midi = this.smoother.push(p && p.clarity > 0.8 ? midiOf(p.freq) : null);
      const h = { midi, level: p?.rms ?? 0 };
      if (h.midi !== this.heard.midi || Math.abs(h.level - this.heard.level) > 0.01) {
        this.heard = h;
        for (const fn of this.listeners) fn(h);
      }
    }, 50);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    try {
      this.source?.disconnect();
    } catch {
      /* ignore */
    }
    this.source = null;
    this.analyser = null;
    if (this.open) releaseMic();
    this.open = false;
    this.heard = { midi: null, level: 0 };
    for (const fn of this.listeners) fn(this.heard);
  }
}
