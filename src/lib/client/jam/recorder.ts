"use client";
// Recording her over the band: one stereo file, the band on the left channel (taken from the app's own
// sound, so it is clean) and her microphone on the right. Keeping them apart lets the player line her voice
// up with the band afterwards (phones and Bluetooth headphones add delay) and set the balance.

import { audioContext, holdAudioEngine, output } from "../audio";
import { inputLatency, openMic, releaseMic } from "./mic";

/** Recordings are kept short enough to save through the app (about 6 minutes). */
export const MAX_SECONDS = 360;

export interface RecordedTake {
  blob: Blob;
  mime: string;
  seconds: number;
  /** How much her voice arrives late, in ms (the player moves it earlier by this). */
  offsetMs: number;
}

function pickMime(): string {
  const options = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
  if (typeof MediaRecorder === "undefined") return "";
  return options.find((m) => MediaRecorder.isTypeSupported?.(m)) ?? "";
}

export function recordingSupported(): boolean {
  return typeof MediaRecorder !== "undefined" && typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

export class TakeRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private nodes: AudioNode[] = [];
  private started = 0;
  private stream: MediaStream | null = null;
  private latency = 0;
  recording = false;

  /** Ask for the microphone before the band starts (the permission prompt would stop it). */
  async prepare(): Promise<void> {
    if (!this.stream) this.stream = await openMic();
    this.latency = await inputLatency();
  }

  /** Start recording now. */
  async start(): Promise<void> {
    const ctx = audioContext();
    if (!this.stream) {
      this.stream = await openMic();
      this.latency = await inputLatency();
    }
    const stream = this.stream;
    holdAudioEngine(true);
    const merger = ctx.createChannelMerger(2);
    // The band (everything the app plays) folded to mono on the left.
    const band = ctx.createGain();
    band.channelCount = 1;
    band.channelCountMode = "explicit";
    band.channelInterpretation = "speakers";
    output().connect(band);
    band.connect(merger, 0, 0);
    // Her voice on the right.
    const mic = ctx.createMediaStreamSource(stream);
    const voice = ctx.createGain();
    voice.channelCount = 1;
    voice.channelCountMode = "explicit";
    mic.connect(voice);
    voice.connect(merger, 0, 1);
    const dest = ctx.createMediaStreamDestination();
    dest.channelCount = 2;
    merger.connect(dest);
    this.nodes = [band, mic, voice, merger, dest];

    const mime = pickMime();
    this.chunks = [];
    this.rec = new MediaRecorder(dest.stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 96000 });
    this.rec.ondataavailable = (e) => {
      if (e.data.size) this.chunks.push(e.data);
    };
    this.rec.start(1000);
    this.started = performance.now();
    this.recording = true;
    // Her voice comes in late by what the speakers/headphones and the microphone add.
    const out = (ctx as AudioContext & { outputLatency?: number }).outputLatency ?? 0;
    this.latency += (out || 0.02) + (ctx.baseLatency || 0);
  }

  get seconds(): number {
    return this.recording ? (performance.now() - this.started) / 1000 : 0;
  }

  /** Stop and hand over the file. */
  stop(): Promise<RecordedTake | null> {
    const rec = this.rec;
    const seconds = this.seconds;
    this.recording = false;
    if (!rec) {
      this.cleanup();
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      rec.onstop = () => {
        const mime = (rec.mimeType || this.chunks[0]?.type || "audio/webm").split(";")[0];
        const blob = new Blob(this.chunks, { type: mime });
        this.cleanup();
        resolve(blob.size ? { blob, mime, seconds, offsetMs: Math.round(this.latency * 1000) } : null);
      };
      try {
        rec.stop();
      } catch {
        this.cleanup();
        resolve(null);
      }
    });
  }

  /** Let go of everything (also when recording is cancelled). */
  cleanup() {
    if (this.nodes.length) {
      try {
        output().disconnect(this.nodes[0]);
      } catch {
        /* ignore */
      }
      for (const n of this.nodes) {
        try {
          n.disconnect();
        } catch {
          /* ignore */
        }
      }
      holdAudioEngine(false);
    }
    this.nodes = [];
    this.rec = null;
    if (this.stream) releaseMic();
    this.stream = null;
  }
}
