// Notes read from a photo of sheet music (by the AI reader: a compact list of measures and notes, written
// pitches with the accidentals printed on the page) -> a MusicXML file the player opens like any score.
// The rules a reader can get wrong are done here instead: the key signature and accidentals carried
// through a measure decide the real pitch; every staff of a measure is made to add up to the time
// signature (a short one is filled with a rest, a long one trimmed), except a pickup at the start.
// No browser or server code here, so it is unit-tested.

export interface OmrNote {
  /** Staff: 1 (upper) or 2 (lower). */
  s?: number;
  /** Voice in the staff: 1 or 2. */
  v?: number;
  /** Written pitch "C4" (middle C), or "R" for a rest. */
  p: string;
  /** Accidental printed before the note: "#", "b", "n", "x", "bb". */
  a?: string;
  /** Note value: w h q 8 16 32. */
  d: string;
  dot?: number;
  /** Sounds with the note before it (a chord). */
  c?: boolean;
  /** Tie to/from a note of the same pitch. */
  t?: "start" | "stop" | "both";
  /** In a triplet. */
  tri?: boolean;
}

export interface OmrMeasure {
  fifths?: number;
  beats?: number;
  beatType?: number;
  notes: OmrNote[];
}

export interface OmrPage {
  title?: string;
  composer?: string;
  staves?: number;
  clefs?: string[];
  fifths?: number;
  mode?: string;
  beats?: number;
  beatType?: number;
  tempo?: number;
  measures: OmrMeasure[];
}

export const DIV = 48; // divisions per quarter note (so triplets and dotted 32nds are whole numbers)

const VALUE: Record<string, number> = { w: 4, h: 2, q: 1, "8": 0.5, "16": 0.25, "32": 0.125, whole: 4, half: 2, quarter: 1, eighth: 0.5, "16th": 0.25, "32nd": 0.125 };
const TYPE: [number, string][] = [
  [4, "whole"],
  [2, "half"],
  [1, "quarter"],
  [0.5, "eighth"],
  [0.25, "16th"],
  [0.125, "32nd"],
];

/** A note's length in divisions. */
export function noteDur(n: OmrNote): number {
  let q = VALUE[n.d] ?? 1;
  const dots = Math.max(0, Math.min(2, n.dot ?? 0));
  q *= dots === 1 ? 1.5 : dots === 2 ? 1.75 : 1;
  if (n.tri) q *= 2 / 3;
  return Math.round(q * DIV);
}

/** The written type and dots closest to a length (for display of a filled or trimmed note). */
export function typeFor(dur: number): { type: string; dots: number } {
  const q = dur / DIV;
  for (const [v, type] of TYPE) {
    if (Math.abs(v * 1.75 - q) < 1e-6) return { type, dots: 2 };
    if (Math.abs(v * 1.5 - q) < 1e-6) return { type, dots: 1 };
    if (Math.abs(v - q) < 1e-6) return { type, dots: 0 };
  }
  for (const [v, type] of TYPE) if (v <= q) return { type, dots: 0 };
  return { type: "32nd", dots: 0 };
}

/** Split a length into written values, longest first (for filling rests). */
export function splitDur(dur: number): number[] {
  const out: number[] = [];
  let left = dur;
  for (const [v] of TYPE) {
    const d = Math.round(v * DIV);
    while (left >= d) {
      out.push(d);
      left -= d;
    }
  }
  if (left > 0) out.push(left);
  return out;
}

const SHARPS = ["F", "C", "G", "D", "A", "E", "B"];
const FLATS = ["B", "E", "A", "D", "G", "C", "F"];

/** What the key signature does to a letter: +1, -1 or 0. */
export function keyAlter(fifths: number, step: string): number {
  if (fifths > 0) return SHARPS.slice(0, fifths).includes(step) ? 1 : 0;
  if (fifths < 0) return FLATS.slice(0, -fifths).includes(step) ? -1 : 0;
  return 0;
}

const ACC: Record<string, { alter: number; name: string }> = {
  "#": { alter: 1, name: "sharp" },
  b: { alter: -1, name: "flat" },
  n: { alter: 0, name: "natural" },
  "♮": { alter: 0, name: "natural" },
  x: { alter: 2, name: "double-sharp" },
  "##": { alter: 2, name: "double-sharp" },
  bb: { alter: -2, name: "flat-flat" },
};

/** "C#4" / "Bb3" / "E4" -> letter, an accidental written in the pitch (if any), octave. */
export function parsePitch(p: string): { step: string; acc: string | null; octave: number } | null {
  const m = p.trim().match(/^([A-Ga-g])(##|bb|#|b|x|n|♮)?(-?\d)$/);
  if (!m) return null;
  return { step: m[1].toUpperCase(), acc: m[2] ?? null, octave: Number(m[3]) };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

interface Placed extends OmrNote {
  dur: number;
}

/** Notes of one staff and voice in a measure, made to fill exactly `len` (unless `pickup`). */
function fitGroup(notes: OmrNote[], len: number, pickup: boolean): { notes: Placed[]; length: number; fixed: boolean } {
  const out: Placed[] = [];
  let t = 0;
  let fixed = false;
  for (const n of notes) {
    const dur = noteDur(n);
    if (n.c && out.length) {
      // A chord note: same start and length as the note it is stacked on.
      const head = out[out.length - 1];
      out.push({ ...n, dur: head.dur });
      continue;
    }
    if (t >= len) {
      fixed = true;
      continue;
    }
    if (t + dur > len) {
      const rest = len - t;
      fixed = true;
      if (rest >= DIV / 16) {
        out.push({ ...n, c: false, dur: rest });
        t = len;
      }
      continue;
    }
    out.push({ ...n, c: false, dur });
    t += dur;
  }
  if (t < len && !pickup) {
    for (const d of splitDur(len - t)) out.push({ p: "R", d: "q", dur: d, c: false });
    fixed = t > 0 || fixed;
    t = len;
  }
  return { notes: out, length: t, fixed };
}

export interface OmrResult {
  xml: string;
  measures: number;
  notes: number;
  /** Measures whose notes had to be filled or trimmed to fit the time signature. */
  fixed: number;
}

/** Pages of read notes -> one MusicXML score. */
export function omrToMusicXml(input: OmrPage[], opts: { title?: string } = {}): OmrResult {
  // Whatever the reader sent, keep only well-formed measures and notes.
  const pages: OmrPage[] = (input ?? []).filter((p) => p && typeof p === "object").map((p) => ({
    ...p,
    measures: (Array.isArray(p.measures) ? p.measures : []).filter((m) => m && typeof m === "object").map((m) => ({ ...m, notes: (Array.isArray(m.notes) ? m.notes : []).filter((n) => n && typeof n === "object" && typeof n.p === "string") })),
  }));
  const first = pages.find((p) => p.measures?.length) ?? pages[0];
  const staves = Math.min(2, Math.max(1, ...pages.map((p) => p.staves ?? 1), ...pages.flatMap((p) => p.measures.flatMap((m) => m.notes.map((n) => n.s ?? 1)))));
  let fifths = Math.max(-7, Math.min(7, Math.round(first?.fifths ?? 0)));
  let beats = first?.beats && first.beats > 0 ? Math.round(first.beats) : 4;
  let beatType = [1, 2, 4, 8, 16].includes(first?.beatType ?? 0) ? first!.beatType! : 4;
  const mode = first?.mode === "minor" ? "minor" : "major";
  const title = opts.title?.trim() || pages.find((p) => p.title?.trim())?.title?.trim() || "תווים מצולמים";
  const composer = pages.find((p) => p.composer?.trim())?.composer?.trim();
  const tempo = pages.find((p) => p.tempo && p.tempo > 20 && p.tempo < 300)?.tempo;
  // One staff: a bass clef when the reader says so (or the notes sit low).
  const clefs = (first?.clefs ?? []).map((c) => (/bass|f/i.test(c) ? "F" : "G"));
  let stats = { measures: 0, notes: 0, fixed: 0 };

  const measuresXml: string[] = [];
  let number = 0;
  // Pitches of the last note in each staff/voice (for ties across bar lines).
  const tieFrom = new Map<string, Map<string, number>>();

  pages.forEach((page, pi) => {
    page.measures.forEach((m, mi) => {
      number++;
      const attrs: string[] = [];
      const pageStart = mi === 0;
      const nf = m.fifths ?? (pageStart && pi > 0 ? page.fifths : undefined);
      const nb = m.beats ?? (pageStart && pi > 0 ? page.beats : undefined);
      const nt = m.beatType ?? (pageStart && pi > 0 ? page.beatType : undefined);
      if (number === 1) {
        const clefXml =
          staves === 2
            ? `<clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>`
            : clefs[0] === "F"
              ? `<clef><sign>F</sign><line>4</line></clef>`
              : `<clef><sign>G</sign><line>2</line></clef>`;
        attrs.push(`<divisions>${DIV}</divisions><key><fifths>${fifths}</fifths><mode>${mode}</mode></key><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>${staves === 2 ? "<staves>2</staves>" : ""}${clefXml}`);
      } else {
        if (nf !== undefined && Math.round(nf) !== fifths && Math.abs(nf) <= 7) {
          fifths = Math.round(nf);
          attrs.push(`<key><fifths>${fifths}</fifths></key>`);
        }
        if (nb && nt && (nb !== beats || nt !== beatType) && nb > 0 && [1, 2, 4, 8, 16].includes(nt)) {
          beats = Math.round(nb);
          beatType = nt;
          attrs.push(`<time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>`);
        }
      }
      const len = Math.round((beats * 4 * DIV) / beatType);

      // Group by staff and voice, in the order the music is written out.
      const groups = new Map<string, OmrNote[]>();
      for (const n of m.notes ?? []) {
        if (!n || typeof n.p !== "string") continue;
        const s = staves === 2 && n.s === 2 ? 2 : 1;
        const v = n.v === 2 ? 2 : 1;
        const k = `${s}-${v}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k)!.push(n);
      }
      // A lone whole rest is a rest for the whole bar, whatever the time signature.
      for (const [k, list] of groups) if (list.length === 1 && /^r/i.test(list[0].p) && (list[0].d === "w" || list[0].d === "whole")) groups.set(k, []);
      for (let s = 1; s <= staves; s++) if (![...groups.keys()].some((k) => k.startsWith(`${s}-`))) groups.set(`${s}-1`, []);
      const order = [...groups.keys()].sort();

      // A pickup: the very first measure, with every staff shorter than a full bar.
      const lengths = order.map((k) => (groups.get(k) ?? []).filter((n) => !n.c).reduce((t, n) => t + noteDur(n), 0));
      const pickup = number === 1 && lengths.every((l) => l > 0 && l < len);
      const fitted = order.map((k) => {
        const notes = groups.get(k)!;
        if (!notes.length) return { k, notes: [{ p: "R", d: "w", dur: pickup ? Math.max(...lengths) : len, whole: true } as Placed & { whole?: boolean }], length: pickup ? Math.max(...lengths) : len, fixed: false };
        return { k, ...fitGroup(notes, pickup ? Math.max(...lengths) : len, pickup) };
      });
      if (fitted.some((f) => f.fixed)) stats.fixed++;

      const body: string[] = [];
      if (attrs.length) body.push(`<attributes>${attrs.join("")}</attributes>`);
      if (number === 1 && tempo) {
        body.push(`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(tempo)}</per-minute></metronome></direction-type><sound tempo="${Math.round(tempo)}"/></direction>`);
      }
      // Accidentals in force in this measure, per staff: "C4" -> alter.
      const inForce = new Map<number, Map<string, number>>();
      fitted.forEach((f, gi) => {
        const [s, v] = f.k.split("-").map(Number);
        if (gi > 0) body.push(`<backup><duration>${fitted[gi - 1].length}</duration></backup>`);
        const voice = s === 2 ? 4 + v : v;
        if (!inForce.has(s)) inForce.set(s, new Map());
        const state = inForce.get(s)!;
        const ties = tieFrom.get(f.k) ?? new Map<string, number>();
        const nextTies = new Map<string, number>();
        for (const n of f.notes as (Placed & { whole?: boolean })[]) {
          const isRest = /^r/i.test(n.p) || !parsePitch(n.p);
          const shown = n.whole ? { type: "whole", dots: 0 } : n.dur === noteDur(n) ? { type: TYPE.find(([val]) => Math.abs(val - (VALUE[n.d] ?? 1)) < 1e-9)?.[1] ?? "quarter", dots: Math.max(0, Math.min(2, n.dot ?? 0)) } : typeFor(n.dur);
          let x = "<note>";
          if (n.c) x += "<chord/>";
          let accName = "";
          if (isRest) {
            x += n.whole ? `<rest measure="yes"/>` : "<rest/>";
          } else {
            const pp = parsePitch(n.p)!;
            const written = n.a ?? pp.acc;
            const key = `${pp.step}${pp.octave}`;
            let alter: number;
            if (written && ACC[written]) {
              alter = ACC[written].alter;
              state.set(key, alter);
              accName = ACC[written].name;
            } else if ((n.t === "stop" || n.t === "both") && ties.has(key)) {
              alter = ties.get(key)!;
            } else if (state.has(key)) {
              alter = state.get(key)!;
            } else {
              alter = keyAlter(fifths, pp.step);
            }
            if (n.t === "start" || n.t === "both") nextTies.set(key, alter);
            x += `<pitch><step>${pp.step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${pp.octave}</octave></pitch>`;
            stats.notes++;
          }
          x += `<duration>${n.dur}</duration>`;
          if (!isRest && (n.t === "stop" || n.t === "both")) x += `<tie type="stop"/>`;
          if (!isRest && (n.t === "start" || n.t === "both")) x += `<tie type="start"/>`;
          x += `<voice>${voice}</voice>`;
          if (!n.whole) x += `<type>${shown.type}</type>${"<dot/>".repeat(shown.dots)}`;
          if (accName) x += `<accidental>${accName}</accidental>`;
          if (n.tri && n.dur === noteDur(n)) x += `<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>`;
          if (staves === 2) x += `<staff>${s}</staff>`;
          if (!isRest && n.t) x += `<notations>${n.t === "stop" || n.t === "both" ? `<tied type="stop"/>` : ""}${n.t === "start" || n.t === "both" ? `<tied type="start"/>` : ""}</notations>`;
          x += "</note>";
          body.push(x);
        }
        tieFrom.set(f.k, nextTies);
      });
      measuresXml.push(`<measure number="${number}"${pickup ? ` implicit="yes"` : ""}>${body.join("")}</measure>`);
    });
  });
  stats = { ...stats, measures: number };

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0"><work><work-title>${esc(title)}</work-title></work>${composer ? `<identification><creator type="composer">${esc(composer)}</creator></identification>` : ""}<part-list><score-part id="P1"><part-name>${staves === 2 ? "Piano" : "Music"}</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">${measuresXml.join("")}</part></score-partwise>`;
  return { xml, ...stats };
}
