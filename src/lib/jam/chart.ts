// Chord charts for the play-along band: a tune is a few lettered sections ("A", "B") played in a form
// ("AABA"). Each bar holds one or more chords that share its beats. Moving a tune to another key respells
// its chords for the new key. No browser code here, so it is unit-tested.

import { parseChord, pitchClass } from "../chords";
import { rootInKey, type Key } from "../progression";
import { rootName } from "../theory";

export type Feel = "swing" | "ballad" | "bossa" | "waltz";

export interface Tune {
  id: string;
  title: string;
  composer: string;
  year?: number;
  /** Concert key of the chart: "F", "Gm". */
  key: string;
  feel: Feel;
  tempo: number;
  beatsPerBar: 3 | 4;
  /** 1 easy, 2 medium, 3 advanced. */
  level: 1 | 2 | 3;
  /** Sections as bars separated by "|": "| Cm7 F7 | Bbmaj7 |". "%" repeats the bar before. */
  sections: Record<string, string>;
  /** Order of the sections, e.g. "AABA" (letters, or names separated by spaces: "A1 A2 B A3"). */
  form: string;
  /** Last chord of the ending (defaults to the key's tonic chord). */
  ending?: string;
  /** A short note about the tune, in Hebrew. */
  about?: string;
}

export interface ChartChord {
  symbol: string;
  beats: number;
}

export interface Bar {
  chords: ChartChord[];
  /** Section letter, on the first bar of a section. */
  section?: string;
}

/** How a bar's beats are shared between its chords: 2 chords in 4/4 get 2+2, 3 chords get 2+1+1. */
export function splitBeats(n: number, beatsPerBar: number): number[] {
  if (n <= 1) return [beatsPerBar];
  if (beatsPerBar === 3) return n === 2 ? [2, 1] : [1, 1, 1].slice(0, n);
  if (n === 2) return [2, 2];
  if (n === 3) return [2, 1, 1];
  return [1, 1, 1, 1];
}

/** "| Cm7 F7 | Bbmaj7 | % |" -> bars. */
export function parseBars(text: string, beatsPerBar: number): Bar[] {
  const bars: Bar[] = [];
  for (const cell of text.split("|")) {
    const t = cell.trim();
    if (!t) continue;
    if (t === "%") {
      const prev = bars[bars.length - 1];
      if (prev) bars.push({ chords: prev.chords.map((c) => ({ ...c })) });
      continue;
    }
    const symbols = t.split(/\s+/).filter((s) => parseChord(s));
    if (!symbols.length) continue;
    const beats = splitBeats(symbols.length, beatsPerBar);
    bars.push({ chords: symbols.slice(0, beats.length).map((symbol, i) => ({ symbol, beats: beats[i] })) });
  }
  return bars;
}

/** The section names of a form: "AABA" -> A A B A; "A1 A2 B" -> A1 A2 B. */
export function formSections(form: string): string[] {
  return /\s/.test(form.trim()) ? form.trim().split(/\s+/) : form.trim().split("");
}

/** All the bars of one time through the tune (a chorus), each section's first bar labelled. */
export function formBars(tune: Tune): Bar[] {
  const out: Bar[] = [];
  for (const name of formSections(tune.form)) {
    const bars = parseBars(tune.sections[name] ?? "", tune.beatsPerBar);
    bars.forEach((b, i) => out.push({ chords: b.chords.map((c) => ({ ...c })), section: i === 0 ? name.replace(/\d+$/, "") : undefined }));
  }
  return out;
}

export function tuneKey(tune: Tune): Key {
  const minor = /m$/.test(tune.key);
  return { tonic: pitchClass(tune.key.replace(/m$/, "")), minor };
}

/** The key's name after moving `steps` semitones: ("Gm", 2) -> "Am". */
export function keyAfter(tune: Tune, steps: number): string {
  const k = tuneKey(tune);
  if (!steps) return tune.key;
  return rootName(k.tonic + steps, k.minor) + (k.minor ? "m" : "");
}

/** A chord moved by `steps` semitones and spelled for the new key. */
export function transposeSymbol(symbol: string, steps: number, from: Key): string {
  if (!steps) return symbol;
  const c = parseChord(symbol);
  if (!c) return symbol;
  const to: Key = { tonic: (((from.tonic + steps) % 12) + 12) % 12, minor: from.minor };
  const name = (note: string) => rootInKey(to, pitchClass(note) - from.tonic);
  return name(c.root) + c.quality + (c.bass ? `/${name(c.bass)}` : "");
}

export function transposeBars(bars: Bar[], steps: number, from: Key): Bar[] {
  if (!steps) return bars;
  return bars.map((b) => ({ ...b, chords: b.chords.map((c) => ({ ...c, symbol: transposeSymbol(c.symbol, steps, from) })) }));
}

/** The last chord of the ending: the tune's own, or the key's tonic (C6 / Cm6). */
export function endingChord(tune: Tune, steps: number): string {
  const k = tuneKey(tune);
  if (tune.ending) return transposeSymbol(tune.ending, steps, k);
  const name = rootName(k.tonic + steps, k.minor);
  return name + (k.minor ? "m6" : "6");
}

/** Chord playing at a beat of a bar. */
export function chordAt(bar: Bar, beat: number): { chord: ChartChord; index: number } {
  let t = 0;
  for (let i = 0; i < bar.chords.length; i++) {
    t += bar.chords[i].beats;
    if (beat < t) return { chord: bar.chords[i], index: i };
  }
  return { chord: bar.chords[bar.chords.length - 1], index: bar.chords.length - 1 };
}

export const FEEL_HE: Record<Feel, string> = { swing: "סווינג", ballad: "בלדה", bossa: "בוסה נובה", waltz: "ואלס" };
export const LEVEL_HE = ["", "קל", "בינוני", "מתקדם"];
