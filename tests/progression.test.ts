import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, detectKeys, endingCadence, keyChords, keyName, suggestNext } from "../src/lib/progression";

const C = { tonic: 0, minor: false };
const Am = { tonic: 9, minor: true };

test("key detection", () => {
  assert.equal(keyName(detectKeys(["C", "Am", "F", "G"])[0].key), "C מז'ור");
  assert.equal(keyName(detectKeys(["Am", "Dm", "E7", "Am"])[0].key), "A מינור");
  assert.equal(keyName(detectKeys(["G", "D", "Em", "C"])[0].key), "G מז'ור");
  assert.equal(keyName(detectKeys(["Dm", "Bb", "F", "C"])[0].key), "D מינור");
  assert.equal(keyName(detectKeys(["E", "B", "C#m", "A"])[0].key), "E מז'ור");
});

test("roman numerals, functions and tension", () => {
  const r = (c: string, k = C) => analyze(c, k);
  assert.equal(r("C").roman, "I");
  assert.equal(r("Dm").roman, "ii");
  assert.equal(r("G7").roman, "V7");
  assert.equal(r("G7").func, "D");
  assert.equal(r("F").func, "S");
  assert.equal(r("Am").func, "T");
  assert.equal(r("Bdim").roman, "vii°");
  assert.equal(r("Fmaj7").roman, "IVmaj7");
  assert.ok(r("G7").tension > r("G").tension && r("G").tension > r("F").tension && r("F").tension > r("C").tension);
  // Secondary dominants and borrowed chords.
  const a7 = r("A7");
  assert.equal(a7.kind, "secondary");
  assert.equal(a7.roman, "V7/ii");
  assert.equal(r("E7").roman, "V7/vi");
  assert.equal(r("D").roman, "V/V");
  assert.equal(r("Fm").kind, "borrowed");
  assert.equal(r("Bb").roman, "♭VII");
  assert.equal(r("Ab").roman, "♭VI");
  // Minor key.
  assert.equal(r("Am", Am).roman, "i");
  assert.equal(r("E7", Am).roman, "V7");
  assert.equal(r("G", Am).roman, "VII");
  assert.equal(r("F", Am).roman, "VI");
  assert.equal(r("Dm", Am).func, "S");
  assert.equal(r("C/G").func, "D"); // cadential 6-4
});

test("suggestions match the goals", () => {
  const s = suggestNext(["C", "Am", "F"], C);
  for (const g of ["build", "keep", "release"] as const) assert.ok(s[g].length > 0, g);
  const after = analyze("F", C).tension;
  assert.ok(s.build.every((x) => x.analysis.tension > after));
  assert.ok(s.release.every((x) => x.analysis.tension < after));
  assert.ok(s.build.some((x) => x.chord === "G" || x.chord === "G7"), s.build.map((x) => x.chord).join(","));
  assert.ok(s.release.some((x) => x.chord === "C"));
  // From home, building up starts with everyday chords (IV, V), not secondary dominants.
  const home = suggestNext(["C"], C);
  assert.ok(["F", "G", "G7", "Dm"].includes(home.build[0].chord), home.build.map((x) => x.chord).join(","));
  assert.notEqual(suggestNext(["C", "Am", "F"], C).build[0].chord, "Bdim");
  // After the dominant, releasing goes home first: an authentic cadence.
  const d = suggestNext(["C", "F", "G7"], C);
  assert.equal(d.release[0].chord, "C");
  assert.match(d.release[0].reason, /קדנצה אותנטית/);
  assert.ok(d.keep.some((x) => x.chord === "Am" && /מדומה/.test(x.reason)), d.keep.map((x) => x.chord + ":" + x.reason).join(" | "));
  // A secondary dominant resolves to its target.
  const sec = suggestNext(["C", "A7"], C);
  assert.equal(sec.release[0].chord, "Dm");
  // Sus resolves to the same root.
  assert.ok(suggestNext(["C", "Gsus4"], C).release.some((x) => x.chord === "G" || x.chord === "C"));
  // Empty progression: start at home.
  assert.equal(suggestNext([], C).release[0].chord, "C");
});

test("ending cadences and key chords", () => {
  assert.match(endingCadence(["F", "G", "C"], C)!, /אותנטית/);
  assert.match(endingCadence(["C", "F", "C"], C)!, /פלגאלית/);
  assert.match(endingCadence(["C", "G", "Am"], C)!, /מדומה/);
  assert.match(endingCadence(["C", "F", "G"], C)!, /חצי קדנצה/);
  assert.equal(endingCadence(["C"], C), null);
  const k = keyChords({ tonic: 2, minor: false }).filter((x) => x.group === "diatonic").map((x) => x.chord);
  assert.deepEqual(k, ["D", "Em", "F#m", "G", "A", "Bm", "C#dim"]);
  const km = keyChords({ tonic: 4, minor: true }).filter((x) => x.group === "diatonic").map((x) => x.chord);
  assert.deepEqual(km.slice(0, 7), ["Em", "F#dim", "G", "Am", "B", "C", "D"]);
});
