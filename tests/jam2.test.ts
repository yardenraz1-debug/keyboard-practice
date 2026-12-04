import { test } from "node:test";
import assert from "node:assert/strict";
import { detectPitch, midiOf, PitchSmoother, voiceType } from "../src/lib/jam/pitch";
import { chordHints, degreeOf, guideMoves, noteName, roleOf, suggestSteps, TYPICAL_RANGE } from "../src/lib/jam/hints";
import { jazzChord } from "../src/lib/jam/jazzChord";
import { encodeWav, normalize } from "../src/lib/jam/wav";
import { barRoles, hornBackgrounds, hornWindows, SOLO_RANGE, soloLine } from "../src/lib/jam/solo";
import { formBars, tuneKey } from "../src/lib/jam/chart";
import { TUNES } from "../src/lib/jam/standards";

const pc = (m: number) => ((m % 12) + 12) % 12;

function tone(freq: number, sr = 48000, n = 2048, harmonics = [1, 0.5, 0.25]) {
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) harmonics.forEach((a, h) => (b[i] += a * 0.3 * Math.sin((2 * Math.PI * freq * (h + 1) * i) / sr)));
  return b;
}

test("hears the pitch of a sung-like tone", () => {
  for (const f of [98, 196, 261.63, 440, 659.25, 880]) {
    const p = detectPitch(tone(f), 48000)!;
    assert.ok(p, `no pitch for ${f}`);
    assert.ok(Math.abs(midiOf(p.freq) - midiOf(f)) < 0.15, `${f} -> ${p.freq}`);
  }
  assert.equal(detectPitch(new Float32Array(2048), 48000), null, "silence");
  const noise = new Float32Array(2048).map(() => Math.random() * 0.4 - 0.2);
  assert.equal(detectPitch(noise, 48000), null, "noise");
  const s = new PitchSmoother(5);
  assert.equal(s.push(60), null);
  s.push(60.2);
  assert.ok(Math.abs(s.push(72)! - 60.2) < 0.01, "a single jump is ignored");
  assert.equal(voiceType(54, 74).id, "alto");
});

test("note roles over a chord", () => {
  const g7 = jazzChord("G7")!;
  assert.equal(roleOf(g7, 0), "root");
  assert.equal(roleOf(g7, 4), "guide");
  assert.equal(roleOf(g7, 10), "guide");
  assert.equal(roleOf(g7, 7), "chord");
  assert.equal(roleOf(g7, 2), "color");
  assert.equal(roleOf(g7, 5), "avoid");
  assert.equal(roleOf(g7, 1), "out");
  assert.equal(noteName(g7, 4), "B");
  assert.equal(noteName(g7, 10), "F");
  assert.equal(degreeOf(g7, 9), "13");
  const d7 = jazzChord("D7")!;
  assert.equal(noteName(d7, 4), "F#");
  const ebm = jazzChord("Ebm7")!;
  assert.equal(noteName(ebm, 3), "Gb");
  assert.equal(noteName(ebm, 10), "Db");
  const alt = jazzChord("G7alt")!;
  assert.deepEqual(chordHints(alt).filter((h) => h.role !== "root").map((h) => h.degree), ["b9", "#9", "3", "b5", "#5", "b7"].map((d) => d === "b5" ? "#11" : d));
  const half = jazzChord("Bm7b5")!;
  assert.equal(roleOf(half, 1), "avoid");
  assert.equal(noteName(half, 6), "F");
});

test("guide tones move by step to the next chord", () => {
  const str = (ms: ReturnType<typeof guideMoves>) => ms.map((m) => `${m.from}->${m.to}`).join(" ");
  assert.equal(str(guideMoves(jazzChord("Dm7")!, jazzChord("G7")!)), "C->B F->F");
  assert.equal(str(guideMoves(jazzChord("G7")!, jazzChord("Cmaj7")!)), "F->E B->B");
  assert.equal(str(guideMoves(jazzChord("Am7b5")!, jazzChord("D7")!)), "G->F# C->C");
});

test("suggests a key that fits her range", () => {
  const autumn = TUNES.find((t) => t.id === "autumn-leaves")!;
  for (const [lo, hi] of [[53, 74], [60, 81], [43, 65], [57, 72]]) {
    const { steps, fits } = suggestSteps(autumn, lo, hi);
    assert.ok(steps >= -6 && steps <= 5);
    assert.ok(fits, `range ${lo}-${hi}`);
    // The tune's span in the suggested key sits inside her range.
    const t = tuneKey(autumn).tonic + steps;
    let ok = false;
    for (let oct = 0; oct < 9; oct++) {
      const tonic = (((t % 12) + 12) % 12) + 12 * oct;
      if (tonic + TYPICAL_RANGE[0] >= lo && tonic + TYPICAL_RANGE[1] <= hi) ok = true;
    }
    assert.ok(ok);
  }
  assert.equal(suggestSteps(autumn, 40, 52).fits, false, "too narrow a range");
});

test("WAV files", () => {
  const w = encodeWav([new Float32Array([0, 0.5, -0.5, 1, -1])], 44100);
  assert.equal(w.length, 44 + 10);
  assert.equal(String.fromCharCode(...w.slice(0, 4)), "RIFF");
  assert.equal(String.fromCharCode(...w.slice(8, 12)), "WAVE");
  const v = new DataView(w.buffer);
  assert.equal(v.getUint32(24, true), 44100);
  assert.equal(v.getInt16(44 + 6, true), 32767);
  assert.equal(v.getInt16(44 + 8, true), -32768);
  const n = normalize(new Float32Array([0.1, -0.3]));
  assert.ok(Math.abs(n[1] + 0.6) < 1e-6, "at most 2x louder");
});

test("solos: inside the soloist's bars and range, chord tones on the beats", () => {
  const t = TUNES.find((x) => x.id === "autumn-leaves")!;
  const bars = formBars(t);
  for (const mode of ["example", "trade", "call"] as const) {
    const roles = barRoles(mode, 1, bars.length);
    const windows = hornWindows(roles, 4);
    assert.ok(windows.length > 0);
    for (let seed = 1; seed <= 15; seed++) {
      const [lo, hi] = SOLO_RANGE.sax;
      const notes = soloLine(bars, 4, "Cm7", windows, { lo, hi, seed, feel: "swing", tempo: 120, inst: "sax", simple: mode === "call" });
      assert.ok(notes.length > (mode === "call" ? 20 : 30), `${mode} ${seed}: ${notes.length} notes`);
      let onBeat = 0;
      let fit = 0;
      for (const n of notes) {
        assert.ok(n.midi >= lo && n.midi <= hi, `range ${n.midi}`);
        assert.ok(windows.some(([a, b]) => n.beat >= a && n.beat < b && n.beat + n.dur <= b + 0.01), `${mode} note at ${n.beat}+${n.dur} outside the soloist's bars`);
        assert.ok(n.dur > 0);
        if (Math.abs(n.beat - Math.round(n.beat)) < 1e-9) {
          onBeat++;
          const bar = bars[Math.floor(n.beat / 4)];
          let tt = 0;
          let sym = bar.chords[0].symbol;
          for (const c of bar.chords) {
            if (n.beat % 4 >= tt) sym = c.symbol;
            tt += c.beats;
          }
          const jc = jazzChord(sym)!;
          if (jc.scale.includes((pc(n.midi) - jc.root + 12) % 12)) fit++;
        }
      }
      assert.ok(fit / onBeat > 0.85, `${mode} ${seed}: ${fit}/${onBeat} on-beat notes in the scale`);
      if (mode === "call") {
        // Echo phrases stay small.
        for (const [a, b] of windows) {
          const ph = notes.filter((n) => n.beat >= a && n.beat < b).map((n) => n.midi);
          if (ph.length) assert.ok(Math.max(...ph) - Math.min(...ph) <= 10, `call span ${Math.max(...ph) - Math.min(...ph)}`);
        }
      }
    }
  }
  const a = soloLine(bars, 4, null, [[0, 32]], { lo: 50, hi: 77, seed: 4, feel: "swing", tempo: 120, inst: "sax" });
  const b = soloLine(bars, 4, null, [[0, 32]], { lo: 50, hi: 77, seed: 4, feel: "swing", tempo: 120, inst: "sax" });
  assert.deepEqual(a, b, "same seed, same solo");
});

test("bar roles and horn backgrounds", () => {
  assert.deepEqual(barRoles("trade", 1, 8), ["horn", "horn", "horn", "horn", "you", "you", "you", "you"]);
  assert.deepEqual(barRoles("call", 1, 4), ["horn", "horn", "you", "you"]);
  assert.deepEqual(barRoles("example", 2, 2), ["you", "you"]);
  assert.deepEqual(hornWindows(["horn", "horn", "you", "horn"], 4), [[0, 8], [12, 16]]);
  const t = TUNES.find((x) => x.id === "autumn-leaves")!;
  const bars = formBars(t);
  const bg = hornBackgrounds(bars, 4, "Cm7", barRoles("off", 1, bars.length), 120);
  assert.ok(bg.length > 10);
  for (const n of bg) {
    const bar = bars[Math.floor(n.beat / 4)];
    const jc = jazzChord(bar.chords.find((_, i) => i === (n.beat % 4 >= 2 && bar.chords.length > 1 ? 1 : 0))!.symbol)!;
    assert.ok(jc.guide.includes((pc(n.midi) - jc.root + 12) % 12), `background ${n.midi} on ${jc.symbol} should be a guide tone`);
  }
  const traded = hornBackgrounds(bars, 4, "Cm7", barRoles("trade", 1, bars.length), 120);
  assert.ok(traded.every((n) => Math.floor(n.beat / 16) % 2 === 1), "no backgrounds under the soloist");
});
