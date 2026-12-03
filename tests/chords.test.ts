import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chordKeys,
  chordSequence,
  chordsUsed,
  intervals,
  isChord,
  isChordLine,
  mapChords,
  mergeChordLine,
  simplifyChord,
  songKey,
  songLines,
  toChordPro,
  transposeChord,
  flatsAfter,
} from "../src/lib/chords";

test("chord names", () => {
  for (const c of ["C", "Am", "F#m", "Bb", "Cmaj7", "G7", "Dsus4", "Esus2", "Am7", "Bm7b5", "C/E", "Ddim", "Faug", "G6", "Cadd9", "E7(b9)", "C#m7", "Ab/C", "A5", "Em9"]) assert.ok(isChord(c), c);
  for (const w of ["Am I", "שלום", "the", "Hello", "Cat", "Bad", "H7", "add"]) assert.ok(!isChord(w), w);
});

test("chord lines", () => {
  assert.ok(isChordLine("Am   G   F   E"));
  assert.ok(isChordLine("   Am  |  G  |"));
  assert.ok(isChordLine("Intro: Am G F (x2)"));
  assert.ok(isChordLine("פתיחה: Am G"));
  assert.ok(!isChordLine("A man walks down the street"));
  assert.ok(!isChordLine("ערב טוב"));
  assert.ok(!isChordLine(""));
});

test("merge chords over lyrics by position", () => {
  assert.equal(mergeChordLine("Am        G", "Hello my friend"), "[Am]Hello my [G]friend");
  assert.equal(mergeChordLine("        G", "Hello my friend"), "Hello my [G]friend"); // on the space: next word
  assert.equal(mergeChordLine("          G", "Hello my friend"), "Hello my [G]friend"); // on the 2nd letter: word start
  assert.equal(mergeChordLine("            G", "Hello my friend"), "Hello my fri[G]end"); // mid-word: kept
  assert.equal(mergeChordLine("C", "Hi"), "[C]Hi");
  assert.equal(mergeChordLine("C       G", "Hi"), "[C]Hi [G]"); // chord past the end of the words
  // Hebrew: positions count from the start of the line (which is shown on the right).
  assert.equal(mergeChordLine("Am    Dm", "שלום עולם"), "[Am]שלום [Dm]עולם");
});

test("toChordPro: chords over lyrics, chord-only lines, sections, UG markup", () => {
  const text = "פזמון:\nAm   G\nשלום עולם\n\n\nIntro: C G\n[Verse 1]\nC       F\nTwinkle twinkle";
  assert.equal(toChordPro(text), "פזמון:\n[Am]שלום [G]עולם\n\nIntro: [C] [G]\n[Verse 1]\n[C]Twinkle [F]twinkle");
  assert.equal(toChordPro("[ch]Am[/ch]    [ch]G[/ch]\nHello there"), "[Am]Hello [G]there");
  assert.equal(toChordPro("[C]Already [G]chord pro\n[Am]second line"), "[C]Already [G]chord pro\n[Am]second line");
});

test("songLines and sequence", () => {
  const lines = songLines("[Chorus]\n[Am]שלום [G]עולם\nIntro: [C] [G]\n\nplain words");
  assert.equal(lines[0].kind, "section");
  assert.deepEqual(lines[1], { kind: "music", chordsOnly: false, segments: [{ chord: "Am", text: "שלום " }, { chord: "G", text: "עולם" }] });
  assert.equal(lines[2].kind === "music" && lines[2].chordsOnly, true);
  assert.equal(lines[3].kind, "blank");
  assert.deepEqual(chordSequence(lines).map((x) => x.chord), ["Am", "G", "C", "G"]);
  assert.deepEqual(chordsUsed("[Am]a [G]b [Am]c"), ["Am", "G"]);
});

test("transpose, key, simplify", () => {
  assert.equal(transposeChord("Am", 2, false), "Bm");
  assert.equal(transposeChord("C/E", -1, true), "B/Eb");
  assert.equal(transposeChord("F#m7", 1, false), "Gm7");
  assert.equal(transposeChord("Bb", 2, false), "C");
  assert.deepEqual(songKey("[Dm]x [C]y"), { pc: 2, minor: true, name: "Dm" });
  assert.equal(flatsAfter("[C]x", 5), true); // F major
  assert.equal(flatsAfter("[C]x", 2), false); // D major
  assert.equal(mapChords("[Am7]la [Chorus] [G/B]", simplifyChord), "[Am]la [Chorus] [G]");
  assert.equal(simplifyChord("Cmaj7"), "C");
  assert.equal(simplifyChord("Bdim7"), "Bdim");
});

test("chord keys", () => {
  assert.deepEqual(intervals(""), [0, 4, 7]);
  assert.deepEqual(intervals("m7"), [0, 3, 7, 10]);
  assert.deepEqual(intervals("maj7"), [0, 4, 7, 11]);
  assert.deepEqual(intervals("sus4"), [0, 5, 7]);
  assert.deepEqual(intervals("7"), [0, 4, 7, 10]);
  assert.deepEqual(intervals("add9"), [0, 4, 7, 14]);
  const c = chordKeys("C")!;
  assert.deepEqual(c.right.map((p) => p % 12).sort(), [0, 4, 7]);
  assert.ok(c.right.every((p) => p >= 53 && p <= 79));
  assert.deepEqual(chordKeys("C/E")!.left, [52]);
  assert.deepEqual(chordKeys("Am")!.left, [57]);
  assert.equal(chordKeys("xyz"), null);
});
