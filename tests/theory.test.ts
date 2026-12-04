import { test } from "node:test";
import assert from "node:assert/strict";
import {
  almostChords,
  circleKey,
  circlePos,
  keySignature,
  scaleChords,
  scaleNotes,
  chordNotes,
  chordType,
  degreeName,
  fingering,
  fingeringText,
  identifyChord,
  intervalName,
  neighbourIntervals,
  noteRoles,
  pcOf,
  solfege,
  spell,
  voicings,
} from "../src/lib/theory";

const C4 = 60;

test("spelling and names", () => {
  assert.equal(pcOf("Bb"), 10);
  assert.equal(pcOf("B#"), 0);
  assert.deepEqual(chordNotes("C", chordType("dim")!), ["C", "Eb", "Gb"]);
  assert.deepEqual(chordNotes("E", chordType("maj")!), ["E", "G#", "B"]);
  assert.deepEqual(chordNotes("Bb", chordType("m7")!), ["Bb", "Db", "F", "Ab"]);
  assert.deepEqual(chordNotes("C", chordType("dim7")!), ["C", "Eb", "Gb", "Bbb"]);
  assert.deepEqual(chordNotes("F#", chordType("maj7")!), ["F#", "A#", "C#", "E#"]);
  assert.equal(spell("D", 9, 14), "E");
  assert.equal(solfege("Bb"), "סי♭");
});

test("interval names in Hebrew", () => {
  assert.equal(intervalName(7), "קווינטה זכה");
  assert.equal(intervalName(6), "טריטון");
  assert.equal(intervalName(12), "אוקטבה");
  assert.equal(intervalName(16), "טרצה גדולה + אוקטבה");
  assert.equal(degreeName(5, 6), "קווינטה מוקטנת");
  assert.equal(degreeName(5, 8), "קווינטה מוגדלת");
  assert.equal(degreeName(7, 9), "ספטימה מוקטנת");
  assert.equal(degreeName(3, 3), "טרצה קטנה");
});

test("identify: triads in all positions", () => {
  const c = identifyChord([C4, 64, 67]);
  assert.equal(c[0].name, "C");
  assert.equal(c[0].inversion, "מצב יסודי");
  assert.equal(c[0].description, "דו מז'ור");
  const first = identifyChord([64, 67, 72]); // E G C
  assert.equal(first[0].name, "C/E");
  assert.equal(first[0].inversion, "היפוך ראשון");
  const second = identifyChord([55, 60, 64]); // G C E
  assert.equal(second[0].name, "C/G");
  assert.equal(second[0].inversion, "היפוך שני");
  assert.equal(identifyChord([57, 60, 64])[0].name, "Am");
  assert.equal(identifyChord([59, 62, 65])[0].name, "Bdim");
  assert.equal(identifyChord([C4, 62, 67])[0].name, "Csus2");
});

test("identify: the same notes, different chords by the bass", () => {
  const c6 = identifyChord([C4, 64, 67, 69]).map((m) => m.name);
  assert.equal(c6[0], "C6");
  assert.ok(c6.includes("Am7/C"));
  const am7 = identifyChord([57, 60, 64, 67]).map((m) => m.name);
  assert.equal(am7[0], "Am7");
  assert.ok(am7.includes("C6/A"));
  // Csus2 = Gsus4 (different roots).
  assert.ok(identifyChord([C4, 62, 67]).some((m) => m.name === "Gsus4/C"));
});

test("identify: sevenths, missing fifth, doubled notes, slash chords", () => {
  assert.equal(identifyChord([55, 59, 62, 65])[0].name, "G7");
  assert.equal(identifyChord([59, 62, 65, 67])[0].name, "G7/B");
  const no5 = identifyChord([C4, 64, 70]); // C E Bb
  assert.equal(no5[0].name, "C7");
  assert.deepEqual(no5[0].missing, ["G"]);
  assert.equal(identifyChord([48, C4, 64, 67, 72])[0].name, "C"); // doubled C
  const dim7 = identifyChord([59, 62, 65, 68]);
  assert.equal(dim7[0].name, "Bdim7");
  assert.equal(identifyChord([C4, 64, 67, 71, 74])[0].name, "Cmaj9");
  const slash = identifyChord([50, 60, 64, 67]).map((m) => m.name); // D under C E G
  assert.ok(slash.includes("C/D"), slash.join(","));
  assert.deepEqual(identifyChord([C4]), []);
});

test("note roles and neighbour intervals", () => {
  const notes = [52, 60, 67, 72]; // E3 C4 G4 C5 = C/E
  const m = identifyChord(notes)[0];
  assert.equal(m.name, "C/E");
  const roles = noteRoles(notes, m);
  assert.deepEqual(roles.map((r) => [r.name, r.role]), [["E", "טרצה גדולה"], ["C", "שורש (פרימה)"], ["G", "קווינטה זכה"], ["C", "שורש (פרימה)"]]);
  assert.deepEqual(roles.map((r) => r.fromBass), ["הבס", "סקסטה קטנה", "טרצה קטנה + אוקטבה", "סקסטה קטנה + אוקטבה"]);
  assert.deepEqual(neighbourIntervals([C4, 64, 67]).map((x) => x.name), ["טרצה גדולה", "טרצה קטנה"]);
  const bdim = identifyChord([59, 62, 65])[0];
  assert.equal(noteRoles([59, 62, 65], bdim)[2].role, "קווינטה מוקטנת");
});

test("almost chords", () => {
  const a = almostChords([C4, 64]); // C E
  assert.ok(a.some((x) => x.name === "C" && x.add === "G"));
  assert.ok(a.some((x) => x.name === "Am" && x.add === "A"));
});

test("fingering rule", () => {
  assert.deepEqual(fingering([60, 64, 67], "right"), [1, 3, 5]); // root position
  assert.deepEqual(fingering([64, 67, 72], "right"), [1, 2, 5]); // 1st inversion: a 4th next to the pinky
  assert.deepEqual(fingering([67, 72, 76], "right"), [1, 3, 5]); // 2nd inversion
  assert.deepEqual(fingering([48, 52, 55], "left"), [5, 3, 1]);
  assert.deepEqual(fingering([52, 55, 60], "left"), [5, 3, 1]);
  assert.deepEqual(fingering([55, 60, 64], "left"), [5, 2, 1]);
  assert.deepEqual(fingering([60, 64, 67, 70], "right"), [1, 2, 3, 5]);
  assert.deepEqual(fingering([59, 62, 65, 67], "right"), [1, 2, 4, 5]); // G7 1st inversion: B D F G
});

test("voicings: all inversions in each hand, and two-hand shapes", () => {
  const v = voicings("C", chordType("maj")!);
  const rh = v.filter((x) => x.hands === "right");
  assert.deepEqual(rh.map((x) => x.label), ["מצב יסודי", "היפוך ראשון", "היפוך שני"]);
  assert.deepEqual(rh.map((x) => fingeringText(x, "right")), ["1-3-5", "1-2-5", "1-3-5"]);
  assert.deepEqual(v.filter((x) => x.hands === "left").map((x) => fingeringText(x, "left")), ["5-3-1", "5-3-1", "5-2-1"]);
  assert.deepEqual(rh[1].notes.map((n) => n.name), ["E", "G", "C"]);
  const both = v.filter((x) => x.hands === "both");
  assert.equal(both.length, 2);
  assert.ok(both[0].notes.filter((n) => n.hand === "left").every((n) => n.name === "C"));
  for (const x of both) {
    const l = x.notes.filter((n) => n.hand === "left").map((n) => n.midi);
    const r = x.notes.filter((n) => n.hand === "right").map((n) => n.midi);
    assert.ok(Math.max(...l) < Math.min(...r), x.label); // hands don't cross
    assert.match(x.label, /^שתי ידיים: יד ימין ב(מצב יסודי|היפוך)/);
  }
  // 7th chords: four inversions; 9th chords: two-hand shapes without the root in the right hand.
  assert.equal(voicings("G", chordType("7")!).filter((x) => x.hands === "right").length, 4);
  const nine = voicings("D", chordType("m9")!);
  assert.ok(nine.every((x) => x.hands === "both"));
  assert.ok(nine[0].notes.filter((n) => n.hand === "right").every((n) => n.name !== "D"));
  // Right-hand shapes sit around middle C.
  for (const x of rh) assert.ok(x.notes[0].midi >= 57 && x.notes[0].midi <= 68);
});

test("jazz chord types: spelling, naming and playable shapes", () => {
  assert.deepEqual(chordNotes("G", chordType("7b9")!), ["G", "B", "D", "F", "Ab"]);
  assert.deepEqual(chordNotes("C", chordType("maj7#11")!), ["C", "E", "G", "B", "F#"]);
  assert.deepEqual(chordNotes("F", chordType("69")!), ["F", "A", "C", "D", "G"]);
  assert.equal(identifyChord([43, 59, 62, 65, 68])[0].name, "G7b9");
  assert.equal(identifyChord([48, 64, 67, 69, 74])[0].name, "C69");
  // Every shape of every type fits a hand (an octave at most).
  for (const type of ["13", "m11", "69", "add9", "maj9", "7#9", "9sus4"]) {
    for (const v of voicings("C", chordType(type)!)) {
      for (const hand of ["right", "left"] as const) {
        const m = v.notes.filter((n) => n.hand === hand).map((n) => n.midi);
        if (m.length > 1) assert.ok(Math.max(...m) - Math.min(...m) <= 12, `${type} ${v.label} ${hand}: ${m}`);
      }
    }
  }
  // add9 in one hand: the 9th sits next to the root (C D E G), not an octave up.
  const add9 = voicings("C", chordType("add9")!).find((v) => v.hands === "right")!;
  assert.deepEqual(add9.notes.map((n) => n.name), ["C", "D", "E", "G"]);
  assert.equal(add9.label, "מצב יסודי");
});

test("circle of fifths", () => {
  assert.equal(circleKey(1).major, "G");
  assert.equal(circleKey(1).minor, "E");
  assert.equal(circleKey(11).major, "F");
  assert.equal(circleKey(6, true).major, "Gb");
  assert.equal(circlePos(7, false), 1); // G
  assert.equal(circlePos(4, true), 1); // E minor
  assert.equal(circlePos(5, false), 11); // F
  assert.equal(circlePos(2, true), 11); // D minor
  assert.deepEqual(keySignature(2), { count: 2, kind: "sharp", notes: ["F#", "C#"] });
  assert.deepEqual(keySignature(10), { count: 2, kind: "flat", notes: ["Bb", "Eb"] });
  assert.equal(keySignature(6, true).count, 6);
  assert.equal(keySignature(0).kind, "none");
  assert.deepEqual(scaleNotes("F#", false), ["F#", "G#", "A#", "B", "C#", "D#", "E#"]);
  assert.deepEqual(scaleNotes("D", true), ["D", "E", "F", "G", "A", "Bb", "C"]);
  assert.deepEqual(scaleChords("G", false).map((c) => c.chord), ["G", "Am", "Bm", "C", "D", "Em", "F#dim"]);
  assert.deepEqual(scaleChords("A", true).map((c) => c.chord), ["Am", "Bdim", "C", "Dm", "Em", "F", "G"]);
  // The key signature matches the scale: every sharp of D major is in its scale.
  for (let p = 0; p < 12; p++) {
    const k = circleKey(p);
    const sig = keySignature(p);
    const notes = scaleNotes(k.major, false);
    for (const n of sig.notes) assert.ok(notes.includes(n), `${k.major}: ${n}`);
    assert.equal(notes.filter((n) => n.length > 1).length, sig.count, k.major);
  }
});
