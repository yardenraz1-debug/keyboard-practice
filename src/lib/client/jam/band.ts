"use client";
// The play-along band: generates each chorus a little ahead (see lib/jam/arranger), schedules its notes on
// the shared sound engine a quarter second ahead, and says where it is (bar, beat, chord) for the screen.
// The tune plays as blocks one after another: count-in, intro (the last 4 bars), choruses, ending.

import { formBars, endingChord, transposeBars, tuneKey, chordAt, type Bar, type Feel, type Tune } from "@/lib/jam/chart";
import { arrange, countIn, endingHit, freshState, swingRatio, swung, type ArrangeState, type BandEvent, type NoteEvent } from "@/lib/jam/arranger";
import { barRoles, hornBackgrounds, hornWindows, SOLO_EVENT, SOLO_RANGE, soloLine, type BarRole, type SoloInst, type SoloMode } from "@/lib/jam/solo";
import { onAudioReset, wakeAudio } from "../audio";
import { Piano, Sampler, SampleSet, sampleList } from "../score/piano";
import { DrumKit, prepareDrums } from "./drums";

export interface Mix {
  piano: number;
  bass: number;
  drums: number;
  horns: number;
}

export interface BandSettings {
  /** Semitones up or down from the chart's key. */
  steps: number;
  tempo: number;
  feel: Feel;
  /** How many times through the tune (0 = keep going until stopped). */
  choruses: number;
  /** Bars of count-in (0, 1 or 2). */
  countIn: number;
  /** The band plays the last 4 bars first, to set the key. */
  intro: boolean;
  /** Example solos: off, one chorus then hers, trading 4 bars, or call and response (2 bars each). */
  solo: SoloMode;
  soloInst: SoloInst;
  /** Two horns holding guide tones behind her. */
  horns: boolean;
  /** Her vocal range (MIDI), for call-and-response phrases she can echo. */
  voice: [number, number] | null;
  mix: Mix;
}

export const DEFAULT_MIX: Mix = { piano: 1, bass: 1, drums: 1, horns: 1 };

type BlockKind = "count" | "intro" | "chorus" | "end";

interface Block {
  kind: BlockKind;
  chorus: number;
  start: number; // beat on the band's timeline
  beats: number;
  bars: Bar[];
  formStart: number; // form bar of the block's first bar
  roles: BarRole[]; // who plays each bar: the soloist ("horn") or her ("you")
  events: BandEvent[];
  next: number; // first event not yet scheduled
}

export interface BandPos {
  playing: boolean;
  kind: BlockKind | "stopped";
  chorus: number;
  /** Bar of the form (0-based), or -1 during the count-in and the ending. */
  bar: number;
  beat: number;
  /** Beats left in the count-in. */
  countdown: number;
  chord: string | null;
  next: string | null;
  /** In the example-solo modes: the soloist's bar or hers. */
  role: BarRole;
}

/** The solo notes around the playhead, for drawing: the 4 bars (or 2 x 2 in call and response) being played. */
export interface SoloView {
  notes: { beat: number; dur: number; midi: number }[];
  /** Beat of the playhead inside the view. */
  at: number;
  beats: number;
  role: BarRole;
}

const LOOKAHEAD = 0.25;
const TICK = 30;
const BASS = new SampleSet(sampleList("/instruments/bass", 1, 4));
const SAX = new SampleSet(sampleList("/instruments/sax", 2, 6));
const TRUMPET = new SampleSet(sampleList("/instruments/trumpet", 3, 6));

export function loadBand(): Promise<unknown> {
  return Promise.all([BASS.load(), prepareDrums()]);
}

export function loadHorns(): Promise<unknown> {
  return Promise.all([SAX.load(), TRUMPET.load()]);
}

export class JamBand {
  readonly tune: Tune;
  settings: BandSettings;
  playing = false;
  /** Bar to start from (tapping a bar while stopped). */
  startBar = 0;
  pos: BandPos;
  version = 0;

  private form: Bar[] = [];
  private piano = new Piano(3.9);
  private bass = new Sampler(BASS, { release: 0.06, fallback: "bass", volume: 1.8 });
  private drums = new DrumKit(0.5);
  private sax = new Sampler(SAX, { release: 0.09, fallback: "none", volume: 2.3 });
  private trumpet = new Sampler(TRUMPET, { release: 0.09, fallback: "none", volume: 2.1 });
  private blocks: Block[] = [];
  private state: ArrangeState = freshState();
  private seed = Math.floor(Math.random() * 1e9);
  private anchorTime = 0;
  private anchorBeat = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private stops: { end: number; stop: () => void }[] = [];
  private listeners = new Set<() => void>();
  private offReset: () => void;
  private wake: WakeLockSentinel | null = null;

  constructor(tune: Tune, settings: BandSettings) {
    this.tune = tune;
    this.settings = settings;
    this.form = this.makeForm();
    this.pos = this.idlePos();
    this.applyMix();
    this.offReset = onAudioReset(() => this.stop());
  }

  // ---------- listening ----------

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private emit() {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  /** The tune's bars in the current key. */
  get bars(): Bar[] {
    return this.form;
  }

  private makeForm(): Bar[] {
    return transposeBars(formBars(this.tune), this.settings.steps, tuneKey(this.tune));
  }

  private get bpb() {
    return this.tune.beatsPerBar;
  }

  private get spb() {
    return 60 / this.settings.tempo;
  }

  private idlePos(): BandPos {
    const b = this.form[this.startBar] ?? this.form[0];
    return { playing: false, kind: "stopped", chorus: 0, bar: this.startBar, beat: 0, countdown: 0, chord: b?.chords[0].symbol ?? null, next: this.nextChord(this.startBar, 0), role: null };
  }

  /** The chord after the one at (bar, chord index), going round the form. */
  private nextChord(bar: number, index: number): string | null {
    const b = this.form[bar];
    if (!b) return null;
    if (index + 1 < b.chords.length) return b.chords[index + 1].symbol;
    const nb = this.form[(bar + 1) % this.form.length];
    return nb?.chords[0].symbol ?? null;
  }

  // ---------- settings ----------

  update(change: Partial<BandSettings>) {
    const before = this.settings;
    this.settings = { ...before, ...change, mix: { ...before.mix, ...(change.mix ?? {}) } };
    if (change.mix) this.applyMix();
    if (change.tempo !== undefined && change.tempo !== before.tempo && this.playing) {
      // Keep the place: the new tempo starts from here.
      const now = this.piano.ctx.currentTime;
      this.anchorBeat = this.beatAt(now);
      this.anchorTime = now;
    }
    const soloChanged = (["solo", "soloInst", "horns"] as const).some((k) => change[k] !== undefined && change[k] !== before[k]);
    if (soloChanged && (this.settings.solo !== "off" || this.settings.horns)) void loadHorns().catch(() => {});
    if ((change.steps !== undefined && change.steps !== before.steps) || (change.feel !== undefined && change.feel !== before.feel) || soloChanged) {
      this.form = this.makeForm();
      if (this.playing) this.rearrangeFromNextBar();
      else this.pos = this.idlePos();
    }
    if (change.choruses !== undefined && this.playing) this.trimFuture();
    this.emit();
  }

  private applyMix() {
    const m = this.settings.mix;
    // Balanced for singing: the piano's harmony clear, the bass solid, the drums under them.
    this.piano.volume = 3.9 * m.piano;
    this.bass.volume = 1.8 * m.bass;
    this.drums.volume = 0.5 * m.drums;
    this.sax.volume = 2.3 * m.horns;
    this.trumpet.volume = 2.1 * m.horns;
  }

  // ---------- timeline ----------

  private timeOf(beat: number) {
    return this.anchorTime + (beat - this.anchorBeat) * this.spb;
  }
  private beatAt(t: number) {
    return this.anchorBeat + (t - this.anchorTime) / this.spb;
  }
  private get end() {
    const last = this.blocks[this.blocks.length - 1];
    return last ? last.start + last.beats : 0;
  }

  private chorusBlock(chorus: number, fromBar: number, start: number): Block {
    const bars = this.form.slice(fromBar);
    const last = this.settings.choruses > 0 && chorus >= this.settings.choruses;
    const next = last ? endingChord(this.tune, this.settings.steps) : this.form[0].chords[0].symbol;
    const feel = this.settings.feel;
    const events = arrange(
      bars,
      next,
      {
        feel,
        beatsPerBar: this.bpb,
        seed: this.seed + chorus * 7919 + fromBar * 31,
        // The head of a swing tune with the bass "in two", walking after that.
        twoFeel: feel === "swing" && chorus === 1 && this.settings.choruses !== 1 && this.settings.tempo < 210,
        crash: chorus > 1 && fromBar === 0,
        barOffset: fromBar,
      },
      this.state,
    );
    const roles = barRoles(this.settings.solo, chorus, bars.length, fromBar);
    this.addSoloists(events, bars, next, roles, chorus * 101 + fromBar);
    return { kind: "chorus", chorus, start, beats: bars.length * this.bpb, bars, formStart: fromBar, roles, events, next: 0 };
  }

  /** The example solo (or call phrases) and the horn backgrounds, added to a block's events. */
  private addSoloists(events: BandEvent[], bars: Bar[], next: string | null, roles: BarRole[], salt: number) {
    const s = this.settings;
    const extra: NoteEvent[] = [];
    if (s.solo !== "off") {
      const windows = hornWindows(roles, this.bpb);
      if (windows.length) {
        let [lo, hi] = SOLO_RANGE[s.soloInst];
        if (s.solo === "call" && s.voice) {
          // Phrases to echo sit in her range (as far as the instrument goes).
          lo = Math.max(44, s.voice[0] + 2);
          hi = Math.min(84, s.voice[1] - 2);
          if (hi - lo < 7) [lo, hi] = SOLO_RANGE[s.soloInst];
        }
        extra.push(...soloLine(bars, this.bpb, next, windows, { lo, hi, seed: this.seed + salt, feel: s.feel, tempo: s.tempo, inst: SOLO_EVENT[s.soloInst], simple: s.solo === "call" }));
        // The pianist comps more quietly under a piano solo.
        if (s.soloInst === "piano") {
          for (const e of events) if (e.kind === "note" && e.inst === "piano" && windows.some(([a, b]) => e.beat >= a && e.beat < b)) e.vel *= 0.7;
        }
      }
    }
    if (s.horns) extra.push(...hornBackgrounds(bars, this.bpb, next, roles, s.tempo));
    if (extra.length) {
      events.push(...extra);
      events.sort((x, y) => x.beat - y.beat);
    }
  }

  private appendNext() {
    const last = this.blocks[this.blocks.length - 1];
    const start = this.end;
    if (!last) return;
    if (last.kind === "end") return;
    if (last.kind === "count") {
      this.blocks.push(this.startBar === 0 && this.settings.intro ? this.introBlock(start) : this.chorusBlock(1, this.startBar, start));
      return;
    }
    if (last.kind === "intro") {
      this.blocks.push(this.chorusBlock(1, 0, start));
      return;
    }
    // After a chorus (or the rest of one).
    const done = last.chorus;
    if (this.settings.choruses > 0 && done >= this.settings.choruses) {
      const hit = endingHit(endingChord(this.tune, this.settings.steps), this.state, this.bpb);
      this.blocks.push({ kind: "end", chorus: done, start, beats: this.bpb * 2, bars: [], formStart: -1, roles: [], events: hit, next: 0 });
    } else this.blocks.push(this.chorusBlock(done + 1, 0, start));
  }

  private introBlock(start: number): Block {
    const bars = this.form.slice(-4);
    const events = arrange(bars, this.form[0].chords[0].symbol, { feel: this.settings.feel, beatsPerBar: this.bpb, seed: this.seed + 17, twoFeel: this.settings.feel === "swing", barOffset: this.form.length - 4 }, this.state);
    const roles: BarRole[] = bars.map(() => null);
    if (this.settings.horns) this.addSoloists(events, bars, this.form[0].chords[0].symbol, roles, 7);
    return { kind: "intro", chorus: 0, start, beats: bars.length * this.bpb, bars, formStart: this.form.length - bars.length, roles, events, next: 0 };
  }

  /** Key or feel changed while playing: finish this bar as it was, then go on with the new one. */
  private rearrangeFromNextBar() {
    const now = this.piano.ctx.currentTime;
    const beat = this.beatAt(now);
    const i = this.blocks.findIndex((b) => beat >= b.start && beat < b.start + b.beats);
    if (i < 0) return;
    const b = this.blocks[i];
    this.blocks.length = i + 1;
    if (b.kind !== "chorus" && b.kind !== "intro") return;
    const barIn = Math.floor((beat - b.start) / this.bpb) + 1;
    if (barIn >= b.bars.length) return;
    const cut = barIn * this.bpb;
    b.events = b.events.filter((e) => e.beat < cut);
    b.next = Math.min(b.next, b.events.length);
    b.beats = cut;
    const formBar = b.formStart + barIn;
    b.bars = b.bars.slice(0, barIn);
    b.roles = b.roles.slice(0, barIn);
    if (b.kind === "intro") return; // the chorus after it is made with the new settings
    this.blocks.push(this.chorusBlock(b.chorus, formBar, b.start + cut));
  }

  /** The number of choruses changed: drop blocks made ahead, they'll be made again. */
  private trimFuture() {
    const beat = this.beatAt(this.piano.ctx.currentTime);
    const i = this.blocks.findIndex((b) => beat >= b.start && beat < b.start + b.beats);
    if (i >= 0) this.blocks.length = i + 1;
  }

  // ---------- transport ----------

  /** Start from a tap. */
  async play(): Promise<void> {
    if (this.playing) return;
    await this.piano.unlock();
    const horns = this.settings.solo !== "off" || this.settings.horns;
    await Promise.race([Promise.all([this.piano.load(), loadBand(), horns ? loadHorns() : null]).catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
    if (this.playing) return;
    const ctx = await wakeAudio();
    this.state = freshState();
    this.seed = Math.floor(Math.random() * 1e9);
    this.blocks = [];
    const n = this.settings.countIn;
    if (n > 0) this.blocks.push({ kind: "count", chorus: 0, start: 0, beats: n * this.bpb, bars: [], formStart: -1, roles: [], events: countIn(n, this.bpb), next: 0 });
    else this.blocks.push(this.startBar === 0 && this.settings.intro ? this.introBlock(0) : this.chorusBlock(1, this.startBar, 0));
    this.anchorBeat = 0;
    this.anchorTime = ctx.currentTime + 0.12;
    this.playing = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), TICK);
    this.tick();
    try {
      this.wake = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {
      /* not allowed */
    }
    this.emit();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const s of this.stops) s.stop();
    this.stops = [];
    void this.wake?.release().catch(() => {});
    this.wake = null;
    const wasPlaying = this.playing;
    this.playing = false;
    this.pos = this.idlePos();
    if (wasPlaying) this.emit();
  }

  toggle() {
    if (this.playing) this.stop();
    else void this.play();
  }

  /** Tap on a bar: jump there now (playing), or start from there next time. */
  jumpTo(bar: number) {
    const to = Math.max(0, Math.min(bar, this.form.length - 1));
    if (!this.playing) {
      this.startBar = to;
      this.pos = this.idlePos();
      this.emit();
      return;
    }
    for (const s of this.stops) s.stop();
    this.stops = [];
    const now = this.piano.ctx.currentTime;
    const chorus = Math.max(1, this.pos.chorus);
    this.blocks = [this.chorusBlock(chorus, to, 0)];
    this.anchorBeat = 0;
    this.anchorTime = now + 0.05;
    this.tick();
  }

  private tick() {
    if (!this.playing) return;
    const now = this.piano.ctx.currentTime;
    const horizon = this.beatAt(now + LOOKAHEAD);
    while (this.end < horizon + this.bpb * 2 && this.blocks[this.blocks.length - 1]?.kind !== "end") this.appendNext();

    const ratio = swingRatio(this.settings.feel, this.settings.tempo);
    const spb = this.spb;
    for (const b of this.blocks) {
      if (b.start > horizon) break;
      while (b.next < b.events.length && b.start + b.events[b.next].beat < horizon) {
        const e = b.events[b.next++];
        const at = this.timeOf(b.start + swung(e.beat, ratio)) + (e.ms ?? 0) / 1000;
        if (at < now - 0.03) continue; // too late (the phone was busy): skip rather than bunch up
        if (e.kind === "drum") {
          this.stops.push({ end: at + 2.5, stop: this.drums.play(e.drum, at, e.vel) });
        } else {
          const dur = e.dur * spb;
          const inst = e.inst === "bass" ? this.bass : e.inst === "sax" ? this.sax : e.inst === "trumpet" ? this.trumpet : this.piano;
          this.stops.push({ end: at + dur + 0.5, stop: inst.play(e.midi, at, dur, e.vel) });
        }
      }
    }
    if (this.stops.length > 300) this.stops = this.stops.filter((s) => s.end > now);
    // Blocks long gone can go.
    const beatNow = this.beatAt(now);
    while (this.blocks.length > 1 && this.blocks[0].start + this.blocks[0].beats < beatNow - this.bpb) this.blocks.shift();

    const last = this.blocks[this.blocks.length - 1];
    if (last?.kind === "end" && beatNow > last.start + last.beats + this.bpb) {
      this.stop();
      return;
    }
    this.updatePos(beatNow);
  }

  private updatePos(beatNow: number) {
    const b = this.blocks.find((x) => beatNow >= x.start && beatNow < x.start + x.beats) ?? this.blocks[0];
    if (!b) return;
    const rel = Math.max(0, beatNow - b.start);
    const beat = Math.floor(rel % this.bpb);
    let pos: BandPos;
    if (b.kind === "count") {
      const firstBar = this.settings.intro && this.startBar === 0 ? this.form.length - 4 : this.startBar;
      const fb = this.form[firstBar];
      pos = { playing: true, kind: "count", chorus: 0, bar: -1, beat, countdown: Math.max(1, Math.ceil(b.beats - rel)), chord: fb?.chords[0].symbol ?? null, next: this.nextChord(firstBar, 0), role: null };
    } else if (b.kind === "end") {
      pos = { playing: true, kind: "end", chorus: b.chorus, bar: -1, beat, countdown: 0, chord: endingChord(this.tune, this.settings.steps), next: null, role: null };
    } else {
      const barIn = Math.min(b.bars.length - 1, Math.floor(rel / this.bpb));
      const formBar = b.formStart + barIn;
      const { chord, index } = chordAt(b.bars[barIn], rel % this.bpb);
      pos = { playing: true, kind: b.kind, chorus: b.chorus, bar: formBar, beat, countdown: 0, chord: chord.symbol, next: this.nextChord(formBar, index), role: b.roles[barIn] ?? null };
    }
    const p = this.pos;
    if (p.kind !== pos.kind || p.bar !== pos.bar || p.beat !== pos.beat || p.chord !== pos.chord || p.countdown !== pos.countdown || p.chorus !== pos.chorus || p.role !== pos.role || !p.playing) {
      this.pos = pos;
      this.emit();
    }
  }

  /** The solo notes of the 4 bars being played (with the playhead), when a soloist is on. */
  soloView(): SoloView | null {
    if (!this.playing || this.settings.solo === "off") return null;
    const beatNow = this.beatAt(this.piano.ctx.currentTime);
    const b = this.blocks.find((x) => beatNow >= x.start && beatNow < x.start + x.beats);
    if (!b || b.kind !== "chorus") return null;
    const rel = beatNow - b.start;
    const group = 4 * this.bpb;
    // Windows of 4 form bars, so trading fours and call pairs line up with the chart.
    const formBeat = rel + b.formStart * this.bpb;
    const ws = Math.floor(formBeat / group) * group - b.formStart * this.bpb;
    const notes = b.events
      .filter((e): e is NoteEvent => e.kind === "note" && (e.inst === "sax" || e.inst === "trumpet" || e.inst === "lead") && e.beat >= ws && e.beat < ws + group)
      .map((e) => ({ beat: e.beat - ws, dur: e.dur, midi: e.midi }));
    const barIn = Math.min(b.roles.length - 1, Math.floor(rel / this.bpb));
    return { notes, at: rel - ws, beats: group, role: b.roles[barIn] ?? null };
  }

  destroy() {
    this.stop();
    this.sax.dispose();
    this.trumpet.dispose();
    this.listeners.clear();
    this.offReset();
    this.piano.dispose();
    this.bass.dispose();
    this.drums.dispose();
  }
}
