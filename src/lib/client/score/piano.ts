"use client";
// Piano sound: recorded samples every 3 semitones (FluidR3 GM, CC BY 3.0, in public/piano),
// pitched to the notes in between. Loaded on the first play.

const NAMES = ["C", "Eb", "Gb", "A"] as const;
const OFFSETS = [0, 3, 6, 9];

/** Sample file for every 3rd MIDI note from C1 (24) to C8 (108). */
function sampleList(): { midi: number; url: string }[] {
  const out: { midi: number; url: string }[] = [];
  for (let octave = 1; octave <= 7; octave++) {
    NAMES.forEach((n, i) => out.push({ midi: 12 * (octave + 1) + OFFSETS[i], url: `/piano/${n}${octave}.mp3` }));
  }
  out.push({ midi: 108, url: "/piano/C8.mp3" });
  return out;
}

export class Piano {
  ctx: AudioContext;
  private out: GainNode;
  private buffers = new Map<number, AudioBuffer>();
  private loading: Promise<void> | null = null;

  constructor() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx({ latencyHint: "interactive" });
    this.out = this.ctx.createGain();
    this.out.gain.value = 0.8;
    // A gentle limiter so big chords don't distort.
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 4;
    this.out.connect(comp).connect(this.ctx.destination);
  }

  /** Must run from a tap (iPhone and Chrome only allow sound after a touch). */
  async unlock(): Promise<void> {
    // iPhone: play through the ringer's silent switch, like a music app.
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    try {
      if (nav.audioSession) nav.audioSession.type = "playback";
    } catch {
      /* not supported */
    }
    if (this.ctx.state !== "running") await this.ctx.resume();
  }

  load(): Promise<void> {
    if (!this.loading) {
      this.loading = Promise.all(
        sampleList().map(async ({ midi, url }) => {
          const res = await fetch(url);
          const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
          this.buffers.set(midi, buf);
        }),
      ).then(() => undefined);
      this.loading.catch(() => (this.loading = null));
    }
    return this.loading;
  }

  get ready(): boolean {
    return this.buffers.size > 0;
  }

  set volume(v: number) {
    this.out.gain.value = v;
  }

  /** Play a note at an AudioContext time for `dur` seconds. Returns a stop function. */
  play(midi: number, when: number, dur: number, velocity = 0.75): () => void {
    let base = 24 + Math.round((Math.min(108, Math.max(24, midi)) - 24) / 3) * 3;
    if (!this.buffers.has(base)) base = [...this.buffers.keys()].reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a), 60);
    const buf = this.buffers.get(base);
    if (!buf) return () => {};
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.pow(2, (midi - base) / 12);
    const g = this.ctx.createGain();
    const start = Math.max(when, this.ctx.currentTime);
    const end = start + Math.max(0.08, dur);
    g.gain.setValueAtTime(velocity, start);
    // Hold while the key is down, then a short natural release.
    g.gain.setTargetAtTime(0, end, 0.12);
    src.connect(g).connect(this.out);
    src.start(start);
    src.stop(end + 1);
    return () => {
      try {
        const now = this.ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0, now, 0.03);
        src.stop(now + 0.2);
      } catch {
        /* already stopped */
      }
    };
  }
}
