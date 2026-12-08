import { test } from "node:test";
import assert from "node:assert/strict";
import { checkChord, dailyChords, makeChord, voicing } from "../src/lib/chordDrill";

test("chords are spelled and inverted right", () => {
  const am1 = makeChord("A", "m", 1);
  assert.deepEqual(am1.names, ["A", "C", "E"]);
  assert.equal(am1.bassPc, 0);
  assert.equal(am1.slash, "Am/C");
  assert.deepEqual(makeChord("Ab", "m", 0).names, ["Ab", "Cb", "Eb"]);
  assert.deepEqual(makeChord("F#", "7", 3).names, ["F#", "A#", "C#", "E"]);
  assert.equal(makeChord("F#", "7", 3).slash, "F#7/E");
  assert.deepEqual(makeChord("B", "dim7", 0).names, ["B", "D", "F", "Ab"]);
  assert.deepEqual(voicing(makeChord("C", "", 1)), [52, 55, 60]); // E3 G3 C4
  assert.deepEqual(voicing(makeChord("G", "7", 2), 48), [50, 53, 55, 59]); // D F G B
});

test("checking what she pressed", () => {
  const c1 = makeChord("C", "", 1); // C/E
  assert.equal(checkChord(c1, [52, 55, 60]).ok, true);
  assert.equal(checkChord(c1, [52, 60, 67, 64]).ok, true, "spread out and doubled is fine");
  const rootPos = checkChord(c1, [48, 52, 55]);
  assert.equal(rootPos.ok, false);
  assert.equal(rootPos.wrongBass, true);
  const missing = checkChord(c1, [52, 60]);
  assert.deepEqual(missing.missing, [7]);
  const wrong = checkChord(c1, [52, 55, 60, 62]);
  assert.deepEqual(wrong.wrong, [62]);
  assert.equal(checkChord(c1, []).ok, false);
});

test("the daily 10 are steady for a day and differ by day and level", () => {
  const a = dailyChords("2026-12-08", 1);
  assert.equal(a.length, 10);
  assert.deepEqual(a.map((c) => c.slash), dailyChords("2026-12-08", 1).map((c) => c.slash));
  assert.notDeepEqual(a.map((c) => c.slash), dailyChords("2026-12-09", 1).map((c) => c.slash));
  assert.ok(a.slice(0, 8).every((c) => c.symbol.endsWith("m") || /^[A-G][b#]?$/.test(c.symbol)));
  assert.equal(new Set(a.map((c) => c.symbol)).size, 10);
  const inverted = a.slice(0, 8).filter((c) => c.inversion > 0).length;
  assert.ok(inverted >= 2 && inverted <= 8, `${inverted} inverted`);
  assert.deepEqual(makeChord("D", "sus4", 1).names, ["D", "G", "A"]);
  assert.equal(makeChord("D", "sus4", 1).bassHe, "הקוורטה בבס");
  assert.deepEqual(makeChord("C", "sus2", 0).names, ["C", "D", "G"]);
  for (const day of ["2026-12-08", "2026-12-09", "2026-12-10"]) {
    for (const lv of [1, 2, 3] as const) {
      const set = dailyChords(day, lv);
      assert.equal(set.length, 10);
      assert.deepEqual(set.map((c) => c.challenge), [...Array(8).fill(false), true, true]);
      const kinds = set.slice(8).map((c) => c.symbol.slice(c.root.length));
      assert.notEqual(kinds[0], kinds[1]);
      if (lv === 1) assert.ok(kinds.every((k) => ["sus4", "sus2", "dim", "aug", "7"].includes(k)), kinds.join());
      if (lv === 3) assert.ok(set.slice(8).every((c) => c.inversion > 0));
    }
  }
  const hard = dailyChords("2026-12-08", 3);
  assert.ok(hard.some((c) => /dim|aug|sus|b5/.test(c.symbol)));
});
