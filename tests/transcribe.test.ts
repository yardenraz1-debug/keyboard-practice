import { test } from "node:test";
import assert from "node:assert/strict";
import { detectKey, notesToSheet, spell, splitValues, type HeardNote } from "../src/lib/score/transcribe";

/** Notes of a MusicXML file: midi, start and length in quarters, staff (ties joined). */
function readXml(xml: string): { midi: number; start: number; len: number; staff: number }[] {
  const out: { midi: number; start: number; len: number; staff: number; open: boolean }[] = [];
  const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const div = Number(xml.match(/<divisions>(\d+)<\/divisions>/)![1]);
  let barStart = 0;
  for (const m of xml.match(/<measure[\s\S]*?<\/measure>/g) ?? []) {
    let t = 0;
    let lastStart = 0;
    let barLen = 0;
    for (const el of m.match(/<note>[\s\S]*?<\/note>|<backup>[\s\S]*?<\/backup>/g) ?? []) {
      const dur = Number(el.match(/<duration>(\d+)<\/duration>/)![1]);
      if (el.startsWith("<backup")) {
        t -= dur;
        continue;
      }
      const chord = el.includes("<chord/>");
      const start = chord ? lastStart : t;
      if (!chord) {
        lastStart = t;
        t += dur;
        barLen = Math.max(barLen, t);
      }
      const p = el.match(/<step>([A-G])<\/step>(?:<alter>(-?\d)<\/alter>)?<octave>(\d)<\/octave>/);
      if (!p) continue;
      const midi = (Number(p[3]) + 1) * 12 + STEP[p[1]] + Number(p[2] ?? 0);
      const staff = Number(el.match(/<staff>(\d)<\/staff>/)?.[1] ?? 1);
      const tieStop = el.includes('<tie type="stop"/>');
      const tieStart = el.includes('<tie type="start"/>');
      const abs = (barStart + start) / div;
      if (tieStop) {
        const prev = [...out].reverse().find((n) => n.open && n.midi === midi && n.staff === staff);
        if (prev) {
          prev.len += dur / div;
          prev.open = tieStart;
          continue;
        }
      }
      out.push({ midi, start: abs, len: dur / div, staff, open: tieStart });
    }
    barStart += barLen;
  }
  return out.map((n) => ({ midi: n.midi, start: n.start, len: n.len, staff: n.staff }));
}

/** A little piece in G: melody in quarters and eighths over a bass line and chords, 8 bars at 100 BPM. */
function piece(): { notes: HeardNote[]; truth: { midi: number; start: number; len: number }[]; beats: number[]; accents: number[] } {
  const melody = [
    [67, 1], [71, 1], [74, 1], [71, 1],
    [72, 0.5], [74, 0.5], [76, 1], [74, 2],
    [71, 1], [72, 0.5], [71, 0.5], [69, 1], [67, 1],
    [66, 1], [69, 1], [72, 2],
    [71, 1.5], [69, 0.5], [67, 1], [71, 1],
    [72, 1], [76, 1], [74, 2],
    [74, 0.5], [72, 0.5], [71, 0.5], [69, 0.5], [67, 1], [66, 1],
    [67, 4],
  ];
  const bass = [43, 48, 47, 50, 43, 48, 50, 43];
  const truth: { midi: number; start: number; len: number }[] = [];
  let t = 0;
  for (const [m, l] of melody) {
    truth.push({ midi: m, start: t, len: l });
    t += l;
  }
  bass.forEach((m, bar) => {
    truth.push({ midi: m, start: bar * 4, len: 2 });
    truth.push({ midi: m + 12, start: bar * 4 + 2, len: 2 });
  });
  const beat = 0.6;
  const t0 = 1.2;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const notes = truth.map((n) => ({
    midi: n.midi,
    time: t0 + n.start * beat + rnd() * 0.02,
    duration: n.len * beat * 0.85 + rnd() * 0.02,
    velocity: n.midi < 60 ? 0.5 : 0.7 + rnd() * 0.1,
  }));
  // Beats from a click track, with an upbeat before the first bar.
  const beats = Array.from({ length: 36 }, (_, i) => t0 + (i - 2) * beat + rnd() * 0.008);
  const accents = beats.map((_, i) => ((i - 2) % 2 === 0 ? 1 : 0.3));
  return { notes, truth, beats, accents };
}

function compare(xml: string, truth: { midi: number; start: number; len: number }[], shift = 0) {
  const got = readXml(xml);
  let hit = 0;
  let lenOk = 0;
  for (const n of truth) {
    const g = got.find((x) => x.midi === n.midi && Math.abs(x.start - (n.start + shift)) < 1e-6);
    if (g) {
      hit++;
      if (Math.abs(g.len - n.len) < 1e-6) lenOk++;
    }
  }
  return { hit, lenOk, extra: got.length - hit, got };
}

test("spelling and key", () => {
  assert.deepEqual(spell(66, 1, "major"), { step: "F", alter: 1, octave: 4 });
  assert.deepEqual(spell(70, 0, "major"), { step: "B", alter: -1, octave: 4 });
  assert.deepEqual(spell(61, -1, "minor"), { step: "C", alter: 1, octave: 4 }); // D minor's leading tone
  assert.deepEqual(spell(60, 7, "major"), { step: "B", alter: 1, octave: 3 });
  assert.deepEqual(spell(63, -3, "major"), { step: "E", alter: -1, octave: 4 });
  const { notes } = piece();
  assert.deepEqual(detectKey(notes), { tonic: 7, mode: "major", fifths: 1 });
  assert.deepEqual(splitValues(0, 16, 16), [16]);
  assert.deepEqual(splitValues(2, 6, 16), [6]);
  assert.deepEqual(splitValues(1, 4, 16), [1, 3]);
  assert.deepEqual(splitValues(4, 12, 16), [12]);
  assert.deepEqual(splitValues(2, 4, 16, true), [2, 2]);
  assert.deepEqual(splitValues(0, 12, 12), [12]);
});

test("a played piece comes back as its sheet (beats from the audio)", () => {
  const { notes, truth, beats, accents } = piece();
  const r = notesToSheet(notes, { title: "בדיקה", beats, accents });
  assert.equal(r.bpm, 100);
  assert.equal(r.fifths, 1);
  assert.equal(r.beatsFrom, "audio");
  assert.equal(r.measures, 8);
  assert.ok(r.xml.includes("<fifths>1</fifths>") && r.xml.includes("<staves>2</staves>") && r.xml.includes('<sound tempo="100"/>'));
  const { hit, lenOk, extra } = compare(r.xml, truth);
  assert.equal(hit, truth.length, `found ${hit}/${truth.length}`);
  assert.equal(extra, 0);
  if (lenOk < truth.length - 2) {
    const got = readXml(r.xml);
    console.log(truth.map((n) => [n, got.find((x) => x.midi === n.midi && Math.abs(x.start - n.start) < 1e-6)]).filter(([n, g]) => !g || Math.abs((g as { len: number }).len - (n as { len: number }).len) > 1e-6));
  }
  assert.ok(lenOk >= truth.length - 2, `lengths ${lenOk}/${truth.length}`);
});

test("without beats from the audio, the notes give the beat", () => {
  const { notes, truth } = piece();
  const r = notesToSheet(notes, { title: "בדיקה" });
  assert.equal(r.beatsFrom, "notes");
  assert.ok(Math.abs(r.bpm - 100) <= 2, `bpm ${r.bpm}`);
  const got = readXml(r.xml);
  // The bar lines may land elsewhere, but the melody's rhythm is the same: compare against each shift.
  let best = 0;
  for (let shift = -4; shift <= 4; shift++) best = Math.max(best, compare(r.xml, truth, shift + (got[0]?.start ?? 0) - 0).hit);
  assert.ok(best >= truth.length * 0.9, `found ${best}/${truth.length}`);
});

test("swung eighths are written straight", () => {
  const beat = 0.5;
  const notes: HeardNote[] = [];
  for (let k = 0; k < 32; k++) {
    notes.push({ midi: 72 + (k % 5), time: 1 + k * beat, duration: beat * 0.6, velocity: 0.7 });
    notes.push({ midi: 74 + (k % 3), time: 1 + k * beat + beat * 0.66, duration: beat * 0.3, velocity: 0.6 });
    if (k % 2 === 0) notes.push({ midi: 48, time: 1 + k * beat, duration: beat * 1.8, velocity: 0.6 });
  }
  const beats = Array.from({ length: 34 }, (_, i) => 1 + i * beat);
  const r = notesToSheet(notes, { beats, accents: beats.map((_, i) => (i % 2 ? 0.2 : 1)) });
  assert.equal(r.swing, true);
  const got = readXml(r.xml).filter((n) => n.staff === 1);
  assert.ok(got.filter((n) => Math.abs((n.start % 1) - 0.5) < 1e-6).length >= 30, "off-beat notes on the 'and'");
});

test("3/4 and a fast beat tracker", () => {
  const notes: HeardNote[] = [];
  const beat = 0.5;
  for (let bar = 0; bar < 8; bar++) {
    notes.push({ midi: 41, time: 1 + bar * 3 * beat, duration: beat * 0.9, velocity: 0.8 });
    for (const k of [1, 2]) notes.push({ midi: 57, time: 1 + (bar * 3 + k) * beat, duration: beat * 0.8, velocity: 0.4 }, { midi: 60, time: 1 + (bar * 3 + k) * beat, duration: beat * 0.8, velocity: 0.4 });
    notes.push({ midi: 69 + (bar % 4), time: 1 + bar * 3 * beat, duration: 3 * beat * 0.9, velocity: 0.7 });
  }
  // The tracker found eighths (240 BPM): the sheet uses quarters again.
  const beats = Array.from({ length: 52 }, (_, i) => 1 + i * beat / 2);
  const r = notesToSheet(notes, { beats, beatsPerBar: 3, accents: beats.map((_, i) => (i % 6 === 0 ? 1 : 0.2)) });
  assert.equal(r.bpm, 120);
  assert.ok(r.xml.includes("<beats>3</beats>"));
  assert.equal(r.measures, 8);
  const got = readXml(r.xml);
  const tops = got.filter((n) => n.midi >= 69);
  assert.ok(tops.every((n) => Math.abs(n.start % 3) < 1e-6 && Math.abs(n.len - 3) < 1e-6), JSON.stringify(tops.slice(0, 3)));
});

test("too few notes", () => {
  assert.throws(() => notesToSheet([{ midi: 60, time: 1, duration: 0.5, velocity: 0.5 }]), /few-notes/);
});
