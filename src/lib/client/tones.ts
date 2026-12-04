"use client";
// Piano sound for the tools: one shared piano, loaded on the first tap.

import { Piano } from "./score/piano";

let piano: Piano | null = null;

async function ready(): Promise<Piano> {
  if (!piano) piano = new Piano();
  await piano.unlock();
  await piano.load();
  return piano;
}

/** One key, as it's pressed. */
export async function playNote(midi: number, dur = 0.9) {
  const p = await ready();
  p.play(midi, p.ctx.currentTime + 0.01, dur, 0.7);
}

/** A chord: together, or one note after another (low to high) and then together. */
export async function playChord(midis: number[], mode: "together" | "arpeggio" = "together") {
  if (!midis.length) return;
  const p = await ready();
  const notes = [...midis].sort((a, b) => a - b);
  const t = p.ctx.currentTime + 0.03;
  if (mode === "together") {
    notes.forEach((m, i) => p.play(m, t + i * 0.015, 1.6, 0.55));
    return;
  }
  const step = 0.28;
  notes.forEach((m, i) => p.play(m, t + i * step, 0.5, 0.6));
  const all = t + notes.length * step + 0.1;
  notes.forEach((m, i) => p.play(m, all + i * 0.015, 1.6, 0.55));
}

/** Notes one after another (a scale), `step` seconds apart. */
export async function playSequence(midis: number[], step = 0.32) {
  const p = await ready();
  const t = p.ctx.currentTime + 0.03;
  midis.forEach((m, i) => p.play(m, t + i * step, step * 1.4, 0.65));
}
