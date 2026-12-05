import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeBeats, envelopeFromNotes, estimateTempo, onsetEnvelope, SR, trackBeats } from "../src/lib/score/beats";

/** A drum loop: kick on 1 and 3, snare on 2 and 4, hi-hat on eighths, plus a held organ tone. */
function drums(bpm: number, seconds: number, start = 0.3, seed = 1): Float32Array {
  const out = new Float32Array(Math.round(seconds * SR));
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const beat = 60 / bpm;
  const hit = (t: number, kind: "kick" | "snare" | "hat") => {
    const i0 = Math.round(t * SR);
    const len = Math.round((kind === "hat" ? 0.04 : 0.15) * SR);
    for (let i = 0; i < len && i0 + i < out.length; i++) {
      const env = Math.exp((-i / SR) * (kind === "kick" ? 25 : kind === "snare" ? 30 : 90));
      const x = kind === "kick" ? Math.sin(2 * Math.PI * (60 + 60 * env) * (i / SR)) : rnd() * (kind === "hat" ? 0.25 : 0.5);
      out[i0 + i] += x * env * 0.8;
    }
  };
  for (let k = 0; start + k * beat < seconds; k++) {
    const t = start + k * beat;
    hit(t, k % 2 === 0 ? "kick" : "snare");
    hit(t, "hat");
    hit(t + beat / 2, "hat");
  }
  for (let i = 0; i < out.length; i++) out[i] += 0.1 * Math.sin((2 * Math.PI * 220 * i) / SR);
  return out;
}

test("tempo and beats of a drum loop", async () => {
  for (const bpm of [78, 96, 128]) {
    const audio = drums(bpm, 30);
    const env = await onsetEnvelope(audio);
    const tempo = estimateTempo(env.env);
    assert.ok(Math.abs(tempo - bpm) / bpm < 0.03, `tempo ${tempo.toFixed(1)} for ${bpm}`);
    const beats = trackBeats(env.env, tempo);
    const beat = 60 / bpm;
    const mid = beats.filter((t) => t > 3 && t < 27);
    const near = mid.filter((t) => {
      const k = Math.round((t - 0.3) / beat);
      return Math.abs(t - (0.3 + k * beat)) < 0.035;
    });
    assert.ok(near.length / mid.length > 0.9, `${near.length}/${mid.length} beats on time at ${bpm}`);
    // About one beat per beat (not every other one, not double).
    assert.ok(Math.abs(mid.length - 24 / beat) <= 2, `${mid.length} beats in 24 s at ${bpm}`);
  }
});

test("accents find the kick drum", async () => {
  const audio = drums(100, 20);
  const { beats, accents } = analyzeBeats(await onsetEnvelope(audio));
  const beat = 0.6;
  const kick = beats.map((t, i) => [Math.round((t - 0.3) / beat) % 2 === 0, accents[i]] as const).filter(([, a]) => a !== undefined);
  const onKick = kick.filter(([k]) => k).map(([, a]) => a);
  const onSnare = kick.filter(([k]) => !k).map(([, a]) => a);
  const avg = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
  assert.ok(avg(onKick) > avg(onSnare) * 1.5, `kick ${avg(onKick).toFixed(2)} snare ${avg(onSnare).toFixed(2)}`);
});

test("beats from notes when there is no audio", () => {
  const notes = [];
  for (let k = 0; k < 64; k++) {
    const t = 1 + k * 0.5 + (k % 3 === 0 ? 0.01 : -0.008);
    notes.push({ time: t, velocity: k % 4 === 0 ? 0.9 : 0.6, midi: k % 4 === 0 ? 45 : 64 });
    if (k % 2) notes.push({ time: t + 0.25, velocity: 0.4, midi: 67 });
  }
  const env = envelopeFromNotes(notes, 34);
  const tempo = estimateTempo(env.env);
  assert.ok(Math.abs(tempo - 120) < 4, `tempo ${tempo}`);
  const beats = trackBeats(env.env, tempo);
  assert.ok(beats.length > 55 && beats.length < 70, `${beats.length} beats`);
});
