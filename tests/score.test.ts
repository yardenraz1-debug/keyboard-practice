import { test } from "node:test";
import assert from "node:assert/strict";
import { barAt, barRange, formatOf, fromMidi, fromTimemap, sectionBars, soundingAt, titleFromFileName, titleFromText, type TimemapEntry } from "../src/lib/score/model";

const tm: TimemapEntry[] = [
  { tstamp: 0, tempo: 120, measureOn: "m1", on: ["a", "b"] },
  { tstamp: 500, off: ["a"], on: ["c"] },
  { tstamp: 1000, off: ["b", "c"], measureOn: "m2", on: ["a"] }, // repeat: "a" again
  { tstamp: 1500, off: ["a"], on: ["r"] }, // "r" has no pitch (rest-like)
  { tstamp: 2000, off: ["r"], measureOn: "m1" }, // repeat of bar 1
  { tstamp: 3000 },
];
const pitch: Record<string, number | null> = { a: 72, b: 48, c: 74, r: null };
const model = fromTimemap(
  tm,
  (id) => pitch[id] ?? null,
  (id) => (id === "b" ? 2 : 1),
  (id) => (id === "m1" ? 1 : 2),
);

test("fromTimemap pairs ons and offs, keeps repeats, skips notes without pitch", () => {
  assert.deepEqual(
    model.notes.map((n) => [n.id, n.on, n.off, n.staff]),
    [
      ["b", 0, 1000, 2],
      ["a", 0, 500, 1],
      ["c", 500, 1000, 1],
      ["a", 1000, 1500, 1],
    ],
  );
  assert.equal(model.tempo, 120);
  assert.equal(model.duration, 3000);
  assert.deepEqual([model.minPitch, model.maxPitch], [48, 74]);
  assert.deepEqual(model.measures.map((m) => [m.n, m.on]), [[1, 0], [2, 1000], [1, 2000]]);
});

test("barRange and barAt", () => {
  assert.deepEqual(barRange(model, 1, 1), { start: 0, end: 1000 });
  assert.deepEqual(barRange(model, 1, 2), { start: 0, end: 2000 });
  assert.deepEqual(barRange(model, 2, 2), { start: 1000, end: 2000 });
  assert.equal(barRange(model, 5, 6), null);
  assert.equal(barAt(model, 1200), 2);
  assert.equal(barAt(model, 2500), 1);
});

test("soundingAt", () => {
  assert.deepEqual(soundingAt(model.notes, 600).map((n) => n.id).sort(), ["b", "c"]);
  assert.deepEqual(soundingAt(model.notes, 1000).map((n) => n.id), ["a"]);
});

test("fromMidi: tracks to hands, bars from the time signature", () => {
  const m = fromMidi({
    tracks: [{ notes: [{ midi: 72, time: 0, duration: 0.5 }] }, { notes: [] }, { notes: [{ midi: 48, time: 1, duration: 1 }] }],
    duration: 2,
    durationTicks: 1920,
    header: { tempos: [{ bpm: 120, ticks: 0 }], timeSignatures: [{ ticks: 0, timeSignature: [3, 4] }], ppq: 480, ticksToSeconds: (t) => t / 960 },
  });
  assert.deepEqual(m.notes.map((n) => [n.pitch, n.on, n.off, n.staff]), [[72, 0, 500, 1], [48, 1000, 2000, 2]]);
  assert.deepEqual(m.measures.map((x) => [x.n, x.on]), [[1, 0], [2, 1500]]);
  assert.equal(m.tempo, 120);
});

test("sectionBars", () => {
  assert.deepEqual(sectionBars("תיבות 9-16"), [9, 16]);
  assert.deepEqual(sectionBars("bars 16-9"), [9, 16]);
  assert.deepEqual(sectionBars("תיבה 5"), [5, 5]);
  assert.equal(sectionBars("פזמון"), null);
});

test("formats and titles", () => {
  assert.equal(formatOf("Für Elise.MXL"), "mxl");
  assert.equal(formatOf("a.xml"), "musicxml");
  assert.equal(formatOf("song.mid"), "midi");
  assert.equal(formatOf("x.pdf"), null);
  assert.equal(titleFromFileName("fur_elise__piano.musicxml"), "fur elise piano");
  assert.deepEqual(
    titleFromText('<score-partwise><work><work-title>Für Elise</work-title></work><identification><creator type="composer">L. v. Beethoven</creator></identification>', "musicxml"),
    { title: "Für Elise", composer: "L. v. Beethoven" },
  );
  assert.deepEqual(titleFromText("!!!COM: Mozart, Wolfgang Amadeus\n!!!OTL: Piano Sonata no. 11\n**kern", "krn"), {
    title: "Piano Sonata no. 11",
    composer: "Mozart, Wolfgang Amadeus",
  });
  assert.deepEqual(titleFromText("X:1\nT:Twinkle\nC:Trad.\nK:C", "abc"), { title: "Twinkle", composer: "Trad." });
});

import { clampView, isBlack, noteName, presetView, viewFor, whiteIndex, WHITE_COUNT } from "../src/lib/score/keyboard";

test("keyboard geometry", () => {
  assert.equal(WHITE_COUNT, 52);
  assert.equal(whiteIndex(21), 0); // A0
  assert.equal(whiteIndex(60), 23); // middle C
  assert.equal(whiteIndex(61), 23); // C# sits on C's white key
  assert.ok(isBlack(61) && !isBlack(60) && isBlack(70) && !isBlack(69));
  assert.deepEqual(clampView({ start: -5, count: 3 }), { start: 0, count: 7 });
  assert.deepEqual(clampView({ start: 50, count: 10 }), { start: 42, count: 10 });
  assert.deepEqual(viewFor(60, 72, 0), { start: 23, count: 8 }); // C4..C5
  const notes = [
    { pitch: 72, staff: 1 },
    { pitch: 79, staff: 1 },
    { pitch: 48, staff: 2 },
  ];
  assert.deepEqual(presetView("right", notes), viewFor(72, 79));
  assert.deepEqual(presetView("left", notes), viewFor(48, 48)); // at least an octave wide
  assert.equal(presetView("k88", notes).count, 52);
  assert.equal(noteName(60, "letters", true), "C4");
  assert.equal(noteName(67, "solfege"), "סול");
});

test("repeats: copies (-rend2) map back to the drawn notes and bars", () => {
  const tm2: TimemapEntry[] = [
    { tstamp: 0, measureOn: "m1", on: ["x"] },
    { tstamp: 500, off: ["x"], measureOn: "m2", on: ["y"] },
    { tstamp: 1000, off: ["y"], measureOn: "m1-rend2", on: ["x-rend2"] },
    { tstamp: 1500, off: ["x-rend2"], measureOn: "m2-rend2", on: ["y-rend2"] },
    { tstamp: 2000, off: ["y-rend2"] },
  ];
  const seen: string[] = [];
  const m = fromTimemap(
    tm2,
    (id) => (seen.push(id), id === "x" ? 60 : 62),
    () => 1,
    (id) => (id === "m1" ? 1 : id === "m2" ? 2 : 99),
  );
  assert.deepEqual(m.notes.map((n) => [n.id, n.on]), [["x", 0], ["y", 500], ["x", 1000], ["y", 1500]]);
  assert.deepEqual(m.measures.map((x) => x.n), [1, 2, 1, 2]);
  assert.ok(seen.every((id) => !id.includes("rend")));
  assert.deepEqual(barRange(m, 1, 2), { start: 0, end: 1000 });
});
