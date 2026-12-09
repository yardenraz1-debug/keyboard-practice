import { test } from "node:test";
import assert from "node:assert/strict";
import { checkScale, clefItems, clefRight, diatonic, earGuess, earItems, noteMidi, scaleItems, scaleRun } from "../src/lib/drills";

test("hearing chords: 10 a day, every kind of the level, played in the middle of the keyboard", () => {
  const a = earItems("2026-12-09", 1);
  assert.equal(a.length, 10);
  assert.deepEqual(new Set(a.map((x) => x.chord.symbol.slice(x.chord.root.length))), new Set(["", "m", "dim", "aug"]));
  assert.deepEqual(a.map((x) => x.notes), earItems("2026-12-09", 1).map((x) => x.notes));
  for (const x of [...a, ...earItems("2026-12-09", 3)]) {
    assert.ok(x.notes[0] >= 52 && x.notes[0] < 64, `bass ${x.notes[0]}`);
    assert.deepEqual(x.notes.map((n) => n % 12).sort(), [...x.chord.pcs].sort());
    assert.equal(x.notes[0] % 12, x.chord.bassPc);
  }
  assert.ok(a.every((x, i) => i === 0 || x.chord.symbol.slice(x.chord.root.length) !== a[i - 1].chord.symbol.slice(a[i - 1].chord.root.length)));
  const x = a[0];
  assert.equal(earGuess(x, x.chord.symbol.slice(x.chord.root.length)).join(), x.notes.join());
});

test("reading the bass clef: the right range per level", () => {
  const l1 = clefItems("2026-12-09", 1).flat();
  assert.equal(l1.length, 30);
  assert.ok(l1.every((n) => diatonic(n) >= 18 && diatonic(n) <= 26 && n.alter === 0));
  const l2 = clefItems("2026-12-09", 2);
  assert.ok(l2.every((g) => g.some((n) => diatonic(n) < 18 || diatonic(n) > 26)), "ledger lines in every group");
  const l3 = clefItems("2026-12-09", 3).flat();
  assert.ok(l3.some((n) => n.alter !== 0));
  assert.equal(noteMidi({ step: "D", octave: 3, alter: 0 }), 50);
  assert.equal(noteMidi({ step: "B", octave: 2, alter: -1 }), 46);
  assert.equal(clefRight({ step: "F", octave: 3, alter: 1 }, "F#"), true);
  assert.equal(clefRight({ step: "F", octave: 3, alter: 1 }, "F"), false);
});

test("scales: spelled, checked in any octave", () => {
  const items = scaleItems("2026-12-09", 2);
  assert.equal(items.length, 10);
  assert.ok(items.filter((x) => ["dorian", "phrygian", "lydian", "mixolydian", "locrian"].includes(x.def.id)).length >= 4);
  const fsHarm = { ...items[0], def: { ...items[0].def, steps: [0, 2, 3, 5, 7, 8, 11] }, rootPc: 6, pcs: [6, 8, 9, 11, 1, 2, 5] };
  assert.equal(checkScale(fsHarm, [54, 56, 57, 59, 61, 62, 65]).ok, true);
  assert.equal(checkScale(fsHarm, [66, 68, 69, 71, 73, 74, 77, 78]).ok, true, "another octave, root on top too");
  const c = checkScale(fsHarm, [54, 56, 57, 59, 61, 62, 64]);
  assert.deepEqual([c.ok, c.wrong, c.missing], [false, [64], [5]]);
  for (const x of scaleItems("2026-12-09", 3)) {
    assert.equal(x.names.length, x.pcs.length);
    assert.equal(scaleRun(x).length, x.pcs.length + 1);
  }
});
