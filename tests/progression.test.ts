import { test } from "node:test";
import assert from "node:assert/strict";
import { isChord } from "../src/lib/chords";
import { PATTERNS, analyze, detectKeys, endingCadence, findPatterns, keyChords, keyName, patternChords, substitutes, suggestNext } from "../src/lib/progression";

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

test("styles: palettes, analysis and suggestions", () => {
  const jazzC = keyChords(C, "jazz").map((x) => x.chord);
  assert.deepEqual(jazzC.slice(0, 7), ["Cmaj7", "Dm7", "Em7", "Fmaj7", "G7", "Am7", "Bm7b5"]);
  assert.ok(jazzC.includes("Db7") && jazzC.includes("C#dim7") && jazzC.includes("Bb7"));
  assert.deepEqual(keyChords({ tonic: 10, minor: false }, "blues").slice(0, 3).map((x) => x.chord), ["Bb7", "Eb7", "F7"]);
  // Jazz readings.
  assert.equal(analyze("Db7", C).roman, "♭II7");
  assert.equal(analyze("Db7", C).kind, "substitute");
  assert.equal(analyze("Bb7", C).roman, "♭VII7");
  assert.equal(analyze("C#dim7", C).kind, "passing");
  assert.equal(analyze("C#dim7", C).target?.roman, "ii");
  assert.equal(analyze("Db", C).roman, "♭II"); // Neapolitan
  assert.equal(analyze("C7", C, "blues").roman, "I7");
  assert.equal(analyze("C7", C).roman, "V7/IV");
  assert.equal(analyze("G7#9", C).roman, "V7"); // #9 doesn't make it minor
  // Keys: ii-V points at its I; the blues stays in its key.
  assert.equal(keyName(detectKeys(["Dm7", "G7"], "jazz")[0].key), "C מז'ור");
  assert.equal(keyName(detectKeys(["C7", "F7", "C7", "G7"], "blues")[0].key), "C מז'ור");
  assert.equal(keyName(detectKeys(["C", "F", "Fm"], "soul")[0].key), "C מז'ור");
  // Style-typical moves.
  assert.equal(suggestNext(["Dm7", "G7"], C, "jazz").release[0].chord, "Cmaj7");
  assert.ok(suggestNext(["Dm7", "Db7"], C, "jazz").release.some((x) => x.chord === "Cmaj7" && /טריטון/.test(x.reason)));
  assert.equal(suggestNext(["Cmaj7", "C#dim7"], C, "jazz").release[0].chord, "Dm7");
  assert.ok(suggestNext(["C", "F", "Fm"], C, "soul").release.some((x) => x.chord.startsWith("C") && /iv-I/.test(x.reason)));
  const anda = suggestNext(["Am", "G", "F"], Am, "mizrahi");
  assert.equal(anda.build[0].chord, "E");
  assert.equal(anda.build[0].pattern, "קדנצה אנדלוסית");
  assert.ok(suggestNext(["C7", "F7", "C7", "G7"], C, "blues").release.some((x) => x.chord === "F7" && /V-IV/.test(x.reason)));
  assert.ok(suggestNext(["C", "Bb"], C, "rock").release.some((x) => x.chord === "F" || x.chord === "C"));
});

test("famous progressions: found, continued, applied", () => {
  const f = findPatterns(["Dm7", "G7", "Cmaj7"], C, "jazz");
  assert.equal(f.found[0].pattern.id, "ii-v-i");
  const turn = findPatterns(["Cmaj7", "Am7", "Dm7"], C, "jazz");
  assert.equal(turn.continuing[0].next, "G7");
  const loop = findPatterns(["Am", "F", "C", "G"], Am, "pop").found;
  assert.ok(["axis", "pop-minor"].includes(loop[0].pattern.id)); // the same four chords, as a rotation of the loop
  assert.equal(loop.length, 1); // one name for one stretch of chords
  assert.equal(findPatterns(["Am", "F", "C", "G"], C, "pop").found[0].pattern.id, "axis");
  assert.equal(findPatterns(["C7", "C7", "F7", "C7", "G7", "F7", "C7"], C, "blues").found[0].pattern.id, "blues12");
  const hij = findPatterns(["E", "F"], Am, "mizrahi");
  assert.ok(hij.continuing.some((m) => m.pattern.id === "hijaz" && m.next === "E"));
  // A pattern's chords in a key (Hijaz goes on the dominant of a minor key).
  const byId = (id: string) => PATTERNS.find((p) => p.id === id)!;
  assert.deepEqual(patternChords(byId("ii-v-i"), { tonic: 7, minor: false }), ["Am7", "D7", "Gmaj7"]);
  assert.deepEqual(patternChords(byId("andalusian"), C), ["Am", "G", "F", "E"]);
  assert.deepEqual(patternChords(byId("hijaz"), Am), ["E", "F", "E"]);
  assert.deepEqual(patternChords(byId("passing-dim"), C), ["Cmaj7", "C#dim7", "Dm7", "G7"]);
  assert.deepEqual(patternChords(byId("backdoor"), { tonic: 5, minor: false }), ["Bbm7", "Eb7", "Fmaj7"]);
  // Every pattern step is a chord the app can read and play.
  for (const p of PATTERNS) for (const c of patternChords(p, C)) assert.ok(isChord(c), `${p.id}: ${c}`);
});

test("substitutions", () => {
  const g7 = substitutes("G7", C, "jazz", "C").map((x) => x.chords.join(" "));
  assert.ok(g7.includes("Db7")); // tritone sub
  assert.ok(g7.includes("Bb7")); // backdoor
  const before = substitutes("G7", C, "jazz", "C").filter((x) => x.mode === "before").map((x) => x.chords.join(" "));
  assert.ok(before.includes("Dm7")); // its ii
  const am = substitutes("Am", C, "basic", "Dm").map((x) => x.chords.join(" "));
  assert.ok(am.includes("A7")); // secondary dominant into Dm
  assert.ok(am.includes("C")); // relative major
  assert.ok(substitutes("F", C, "soul", "C").some((x) => x.chords.join(" ") === "Fm"));
});
