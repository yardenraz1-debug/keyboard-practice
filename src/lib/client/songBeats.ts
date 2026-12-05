"use client";
// The beat of a song file, found on the phone: decode it to mono at 22 kHz, then the onset curve, tempo
// and beats (src/lib/score/beats.ts). Sent with the song so the notes MVSEP writes can be put in bars.

import { analyzeBeats, onsetEnvelope, SR } from "@/lib/score/beats";

export interface SongBeats {
  beats: number[];
  accents: number[];
  bpm: number;
  duration: number;
}

type OfflineCtor = new (channels: number, length: number, rate: number) => OfflineAudioContext;

/** Decode a song (an OfflineAudioContext decodes straight into its own sample rate). */
export async function decodeSong(file: Blob): Promise<{ samples: Float32Array; duration: number }> {
  const w = window as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor };
  const Ctx = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
  if (!Ctx) throw new Error("no audio");
  const ctx = new Ctx(1, SR, SR);
  const data = await file.arrayBuffer();
  const buf = await new Promise<AudioBuffer>((ok, fail) => {
    // Old Safari only has the callback form.
    const p = ctx.decodeAudioData(data, ok, fail) as Promise<AudioBuffer> | undefined;
    p?.then(ok, fail);
  });
  const n = buf.length;
  const samples = new Float32Array(n);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < n; i++) samples[i] += ch[i] / buf.numberOfChannels;
  }
  return { samples, duration: buf.duration };
}

export async function songBeats(file: Blob, onProgress?: (p: number) => void): Promise<SongBeats> {
  const { samples, duration } = await decodeSong(file);
  onProgress?.(0.1);
  const env = await onsetEnvelope(samples, async (p) => {
    onProgress?.(0.1 + p * 0.85);
    await new Promise((r) => setTimeout(r, 0));
  });
  const { bpm, beats, accents } = analyzeBeats(env);
  onProgress?.(1);
  return { beats: beats.map((t) => Math.round(t * 1000) / 1000), accents, bpm, duration };
}

/** Upload a file to a signed storage link, with progress (0..1). */
export function uploadTo(url: string, file: Blob, contentType: string, onProgress?: (p: number) => void): Promise<void> {
  return new Promise((ok, fail) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.setRequestHeader("x-upsert", "true");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? ok() : fail(new Error(`upload ${xhr.status}`)));
    xhr.onerror = () => fail(new Error("upload network"));
    xhr.send(file);
  });
}
