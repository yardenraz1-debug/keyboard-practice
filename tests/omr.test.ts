import { test } from "node:test";
import assert from "node:assert/strict";
import { DIV, keyAlter, noteDur, omrToMusicXml, parsePitch, splitDur, typeFor, type OmrPage } from "../src/lib/score/omr";

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

test("note lengths, types and splitting", () => {
  assert.equal(noteDur({ p: "C4", d: "q" }), DIV);
  assert.equal(noteDur({ p: "C4", d: "h", dot: 1 }), DIV * 3);
  assert.equal(noteDur({ p: "C4", d: "8", tri: true }), DIV / 3);
  assert.equal(noteDur({ p: "C4", d: "32", dot: 1 }), 9);
  assert.deepEqual(typeFor(DIV * 1.5), { type: "quarter", dots: 1 });
  assert.deepEqual(typeFor(DIV * 3.5), { type: "half", dots: 2 });
  assert.deepEqual(splitDur(DIV * 3), [DIV * 2, DIV]);
  assert.equal(keyAlter(2, "F"), 1);
  assert.equal(keyAlter(2, "G"), 0);
  assert.equal(keyAlter(-3, "A"), -1);
  assert.deepEqual(parsePitch("Bb3"), { step: "B", acc: "b", octave: 3 });
  assert.equal(parsePitch("H2"), null);
});

const minuet: OmrPage = {
  title: "Minuet in G",
  composer: "Petzold",
  staves: 2,
  fifths: 1,
  beats: 3,
  beatType: 4,
  measures: [
    {
      notes: [
        { s: 1, p: "D5", d: "q" },
        { s: 1, p: "G4", d: "8" },
        { s: 1, p: "A4", d: "8" },
        { s: 1, p: "B4", d: "8" },
        { s: 1, p: "C5", d: "8" },
        { s: 2, p: "G3", d: "h" },
        { s: 2, p: "B3", d: "h", c: true },
        { s: 2, p: "A3", d: "q" },
      ],
    },
    {
      notes: [
        { s: 1, p: "D5", d: "q" },
        { s: 1, p: "G4", d: "q" },
        { s: 1, p: "F4", d: "q" }, // F# from the key signature
        { s: 2, p: "B3", d: "h", dot: 1 },
      ],
    },
    {
      notes: [
        { s: 1, p: "F4", a: "n", d: "q" }, // natural
        { s: 1, p: "F4", d: "q" }, // still natural in this bar
        { s: 1, p: "F5", d: "q" }, // another octave: F#
        { s: 2, p: "R", d: "w" },
      ],
    },
  ],
};

test("a grand-staff page becomes MusicXML with the right pitches and lengths", () => {
  const r = omrToMusicXml([minuet]);
  assert.equal(r.measures, 3);
  assert.equal(r.notes, 15);
  assert.equal(r.fixed, 0);
  assert.match(r.xml, /<work-title>Minuet in G<\/work-title>/);
  assert.match(r.xml, /<creator type="composer">Petzold<\/creator>/);
  assert.match(r.xml, /<staves>2<\/staves>/);
  assert.match(r.xml, /<fifths>1<\/fifths>/);
  assert.equal(count(r.xml, /<backup>/g), 3);
  assert.equal(count(r.xml, /<chord\/>/g), 1);
  // Bar 2: F from the key signature is F#.
  const bar2 = r.xml.split('<measure number="2"')[1].split("</measure>")[0];
  assert.match(bar2, /<step>F<\/step><alter>1<\/alter><octave>4<\/octave>/);
  // Bar 3: the natural holds for the bar in that octave only, and shows once.
  const bar3 = r.xml.split('<measure number="3"')[1].split("</measure>")[0];
  assert.equal(count(bar3, /<step>F<\/step><octave>4<\/octave>/g), 2);
  assert.match(bar3, /<step>F<\/step><alter>1<\/alter><octave>5<\/octave>/);
  assert.equal(count(bar3, /<accidental>natural<\/accidental>/g), 1);
  assert.match(bar3, /<rest measure="yes"\/><duration>144<\/duration>/);
});

test("bars are made to add up: short ones filled, long ones trimmed, a pickup kept", () => {
  const page: OmrPage = {
    staves: 1,
    fifths: 0,
    beats: 4,
    beatType: 4,
    measures: [
      { notes: [{ p: "G4", d: "q" }] }, // pickup
      { notes: [{ p: "C5", d: "h" }, { p: "D5", d: "q" }] }, // a beat short
      { notes: [{ p: "E5", d: "h" }, { p: "F5", d: "h" }, { p: "G5", d: "q" }] }, // a beat too long
      { notes: [{ p: "C5", d: "h", t: "start" }, { p: "C5", d: "h", t: "both" }] },
      { notes: [{ p: "C5", d: "w", t: "stop" }] },
    ],
  };
  const r = omrToMusicXml([page]);
  assert.match(r.xml, /<measure number="1" implicit="yes">/);
  assert.equal(r.fixed, 2);
  const durs = (bar: number) => {
    const x = r.xml.split(`<measure number="${bar}"`)[1].split("</measure>")[0];
    return [...x.matchAll(/<duration>(\d+)<\/duration>/g)].reduce((t, m) => t + Number(m[1]), 0);
  };
  assert.equal(durs(1), DIV);
  assert.equal(durs(2), DIV * 4);
  assert.equal(durs(3), DIV * 4);
  assert.equal(count(r.xml, /<tie type="start"\/>/g), 2);
  assert.equal(count(r.xml, /<tie type="stop"\/>/g), 2);
});

test("ties carry an accidental over the bar line; pages join; key changes", () => {
  const p1: OmrPage = { staves: 1, fifths: -1, beats: 2, beatType: 4, measures: [{ notes: [{ p: "B4", d: "q" }, { p: "C5", a: "#", d: "q", t: "start" }] }] };
  const p2: OmrPage = { staves: 1, fifths: 2, beats: 2, beatType: 4, measures: [{ notes: [{ p: "C5", d: "q", t: "stop" }, { p: "F4", d: "q" }] }] };
  const r = omrToMusicXml([p1, p2], { title: "שלי" });
  assert.match(r.xml, /<work-title>שלי<\/work-title>/);
  // Bb from the key of F.
  assert.match(r.xml, /<step>B<\/step><alter>-1<\/alter><octave>4<\/octave>/);
  // The tied C# stays C#; page 2 changes the key to D major (F#).
  const bar2 = r.xml.split('<measure number="2"')[1];
  assert.match(bar2, /<key><fifths>2<\/fifths><\/key>/);
  assert.match(bar2, /<step>C<\/step><alter>1<\/alter><octave>5<\/octave>/);
  assert.match(bar2, /<step>F<\/step><alter>1<\/alter><octave>4<\/octave>/);
});

test("odd input does not break the file", () => {
  const r = omrToMusicXml([{ measures: [{ notes: [{ p: "??", d: "q" }, { p: "C4", d: "zz" }, null as unknown as { p: string; d: string }] }] }]);
  assert.equal(r.measures, 1);
  assert.match(r.xml, /<\/score-partwise>$/);
  const empty = omrToMusicXml([{ staves: 2, measures: [{ notes: [{ s: 1, p: "C5", d: "w" }] }] }]);
  assert.match(empty.xml, /<staff>2<\/staff>/, "an empty lower staff gets a bar rest");
});
