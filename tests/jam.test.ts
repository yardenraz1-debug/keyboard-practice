import { test } from "node:test";
import assert from "node:assert/strict";
import { endingChord, formBars, keyAfter, parseBars, splitBeats, transposeBars, transposeSymbol, tuneKey, chordAt } from "../src/lib/jam/chart";
import { chordKind, jazzChord } from "../src/lib/jam/jazzChord";
import { arrange, BASS_HIGH, BASS_LOW, countIn, freshState, nearest, swingRatio, swung, voiceChord, type NoteEvent } from "../src/lib/jam/arranger";
import { TUNES } from "../src/lib/jam/standards";

const pc = (m: number) => ((m % 12) + 12) % 12;

test("bars share their beats between chords", () => {
  assert.deepEqual(splitBeats(2, 4), [2, 2]);
  assert.deepEqual(splitBeats(3, 4), [2, 1, 1]);
  assert.deepEqual(splitBeats(2, 3), [2, 1]);
  const bars = parseBars("| Cm7 F7 | Bbmaj7 | % |", 4);
  assert.equal(bars.length, 3);
  assert.deepEqual(bars[0].chords, [{ symbol: "Cm7", beats: 2 }, { symbol: "F7", beats: 2 }]);
  assert.deepEqual(bars[2].chords, [{ symbol: "Bbmaj7", beats: 4 }]);
  assert.equal(chordAt(bars[0], 2.5).chord.symbol, "F7");
});

test("every tune in the library reads cleanly", () => {
  const ids = new Set<string>();
  for (const t of TUNES) {
    assert.ok(!ids.has(t.id), `duplicate id ${t.id}`);
    ids.add(t.id);
    const bars = formBars(t);
    assert.ok(bars.length >= 12, `${t.id}: ${bars.length} bars`);
    for (const b of bars) {
      assert.equal(b.chords.reduce((n, c) => n + c.beats, 0), t.beatsPerBar, `${t.id}: beats`);
      for (const c of b.chords) assert.ok(jazzChord(c.symbol), `${t.id}: can't read ${c.symbol}`);
    }
    assert.equal(bars[0].section, t.form.trim().split(/\s+/).length > 1 ? t.form.trim().split(/\s+/)[0].replace(/\d+$/, "") : t.form[0]);
  }
  const autumn = formBars(TUNES.find((t) => t.id === "autumn-leaves")!);
  assert.equal(autumn.length, 32);
  assert.equal(formBars(TUNES.find((t) => t.id === "all-the-things")!).length, 36);
});

test("chord kinds the jazz way", () => {
  assert.equal(chordKind("m7b5"), "half");
  assert.equal(chordKind("dim7"), "dim");
  assert.equal(chordKind("mMaj7"), "minMaj");
  assert.equal(chordKind("m6"), "min6");
  assert.equal(chordKind("m7"), "min");
  assert.equal(chordKind("maj7"), "maj");
  assert.equal(chordKind("6"), "maj6");
  assert.equal(chordKind(""), "maj6");
  assert.equal(chordKind("7"), "dom");
  assert.equal(chordKind("7alt"), "domAlt");
  assert.equal(chordKind("7#5"), "domAlt");
  assert.equal(chordKind("7b9"), "domB9");
  assert.equal(chordKind("7b5"), "dom#11");
  assert.equal(chordKind("7sus4"), "sus");
  // A plain V7 going to a minor chord gets the b9 sound.
  assert.equal(jazzChord("D7", "Gm6")!.kind, "domB9");
  assert.equal(jazzChord("D7", "Gmaj7")!.kind, "dom");
  assert.deepEqual(jazzChord("Cm7")!.scale, [0, 2, 3, 5, 7, 9, 10]);
  assert.equal(jazzChord("Cmaj7#11")!.scaleName.en, "Lydian");
});

test("moving a tune to another key respells it for that key", () => {
  const autumn = TUNES.find((t) => t.id === "autumn-leaves")!;
  const k = tuneKey(autumn);
  assert.equal(keyAfter(autumn, 2), "Am");
  assert.equal(keyAfter(autumn, -3), "Em");
  assert.equal(transposeSymbol("Bbmaj7", 2, k), "Cmaj7");
  assert.equal(transposeSymbol("Ebmaj7", 2, k), "Fmaj7");
  assert.equal(transposeSymbol("Am7b5", 2, k), "Bm7b5");
  assert.equal(transposeSymbol("F#m7/A", 0, k), "F#m7/A");
  const ab = TUNES.find((t) => t.id === "all-the-things")!;
  assert.equal(transposeSymbol("B7", 0, tuneKey(ab)), "B7");
  assert.equal(transposeSymbol("Dbmaj7", 1, tuneKey(ab)), "Dmaj7");
  const moved = transposeBars(formBars(autumn), 2, k);
  assert.equal(moved[0].chords[0].symbol, "Dm7");
  assert.equal(endingChord(autumn, 2), "Am6");
  assert.equal(endingChord(TUNES.find((t) => t.id === "blues-f")!, 2), "G7");
});

test("rootless voicings stay around middle C and move smoothly", () => {
  let prev: number[] | null = null;
  let moves = 0;
  for (const sym of ["Dm7", "G7", "Cmaj7", "Fmaj7", "Bm7b5", "E7alt", "Am6"]) {
    const v = voiceChord(jazzChord(sym)!, prev);
    assert.equal(v.length, 4);
    assert.ok(v[0] >= 50 && v[3] <= 77, `${sym}: ${v}`);
    const jc = jazzChord(sym)!;
    assert.ok(!v.some((m) => pc(m) === jc.root) || jc.kind === "half" || jc.kind === "dim", `${sym} should be rootless`);
    if (prev) moves += v.reduce((n, m, i) => n + Math.abs(m - prev![i]), 0);
    prev = v;
  }
  assert.ok(moves / 6 < 12, `average move ${moves / 6}`);
});

test("walking bass: roots on the downbeat, in range, leading into the next chord", () => {
  const t = TUNES.find((x) => x.id === "autumn-leaves")!;
  const bars = formBars(t);
  for (let seed = 1; seed <= 20; seed++) {
    const ev = arrange(bars, bars[0].chords[0].symbol, { feel: "swing", beatsPerBar: 4, seed }, freshState());
    const bass = ev.filter((e): e is NoteEvent => e.kind === "note" && e.inst === "bass");
    assert.equal(bass.length, bars.length * 4, "a note on every beat");
    for (const n of bass) assert.ok(n.midi >= BASS_LOW && n.midi <= BASS_HIGH, `bass ${n.midi}`);
    // Every chord change starts on its root.
    let beat = 0;
    for (const b of bars) {
      for (const c of b.chords) {
        const n = bass.find((x) => Math.abs(x.beat - beat) < 1e-6)!;
        const jc = jazzChord(c.symbol)!;
        const prevSame = beat > 0 && (() => { const pb = bars[Math.floor((beat - 1) / 4)]; return chordAt(pb, (beat - 1) % 4).chord.symbol === c.symbol; })();
        if (!prevSame) assert.equal(pc(n.midi), jc.root, `seed ${seed} beat ${beat} ${c.symbol}`);
        beat += c.beats;
      }
    }
    // Mostly small steps.
    let leaps = 0;
    for (let i = 1; i < bass.length; i++) if (Math.abs(bass[i].midi - bass[i - 1].midi) > 7) leaps++;
    assert.ok(leaps < bass.length * 0.15, `seed ${seed}: ${leaps} leaps`);
  }
});

test("the same seed gives the same band; another seed a different one", () => {
  const t = TUNES.find((x) => x.id === "blues-f")!;
  const bars = formBars(t);
  const a = arrange(bars, "F7", { feel: "swing", beatsPerBar: 4, seed: 7 }, freshState());
  const b = arrange(bars, "F7", { feel: "swing", beatsPerBar: 4, seed: 7 }, freshState());
  const c = arrange(bars, "F7", { feel: "swing", beatsPerBar: 4, seed: 8 }, freshState());
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  for (let i = 1; i < a.length; i++) assert.ok(a[i].beat >= a[i - 1].beat, "sorted by time");
  assert.ok(a.every((e) => e.beat >= 0 && e.beat < bars.length * 4));
  assert.ok(a.some((e) => e.kind === "drum" && e.drum === "ride"));
  assert.ok(a.some((e) => e.kind === "note" && e.inst === "piano"));
});

test("each feel has its own groove", () => {
  const bossa = TUNES.find((x) => x.id === "blue-bossa")!;
  const ev = arrange(formBars(bossa), "Cm7", { feel: "bossa", beatsPerBar: 4, seed: 3 }, freshState());
  assert.ok(ev.some((e) => e.kind === "drum" && e.drum === "cross"));
  assert.ok(!ev.some((e) => e.kind === "drum" && e.drum === "ride"));
  const waltz = TUNES.find((x) => x.id === "blues-waltz")!;
  const w = arrange(formBars(waltz), "F7", { feel: "waltz", beatsPerBar: 3, seed: 3 }, freshState());
  assert.equal(w.filter((e) => e.kind === "note" && e.inst === "bass").length, formBars(waltz).length * 3);
  const ballad = TUNES.find((x) => x.id === "misty")!;
  const bl = arrange(formBars(ballad), "Ebmaj7", { feel: "ballad", beatsPerBar: 4, seed: 3 }, freshState());
  assert.ok(bl.some((e) => e.kind === "drum" && e.drum === "swish"));
  assert.ok(bl.filter((e) => e.kind === "note" && e.inst === "bass").length < formBars(ballad).length * 4, "ballad bass in two");
});

test("count-in, swing and helpers", () => {
  assert.deepEqual(countIn(2, 4).map((e) => e.beat), [0, 2, 4, 5, 6, 7]);
  assert.deepEqual(countIn(1, 4).map((e) => e.beat), [0, 1, 2, 3]);
  assert.deepEqual(countIn(2, 3).map((e) => e.beat), [0, 3, 4, 5]);
  assert.equal(swung(2.5, 0.66), 2.66);
  assert.equal(swung(2, 0.66), 2);
  assert.equal(swingRatio("bossa", 120), 0.5);
  assert.ok(swingRatio("swing", 80) > swingRatio("swing", 240));
  assert.equal(nearest(0, 40, 28, 52), 36);
});
