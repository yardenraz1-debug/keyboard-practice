// Hearing which note she sings: the YIN pitch detector on a short slice of microphone sound, and helpers to
// turn a frequency into a note. No browser code here, so it is unit-tested with made-up tones.

export interface Pitch {
  freq: number;
  /** 0..1: how sure (1 = a clean tone). */
  clarity: number;
  /** Loudness (RMS) of the slice. */
  rms: number;
}

/** The pitch of a slice of sound, or null for silence or noise. Voices are looked for between 70 and 1100 Hz. */
export function detectPitch(buf: Float32Array, sampleRate: number, minFreq = 70, maxFreq = 1100, threshold = 0.15): Pitch | null {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  const rms = Math.sqrt(sum / buf.length);
  if (rms < 0.008) return null;
  const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
  const tauMax = Math.min(Math.floor(buf.length / 2), Math.ceil(sampleRate / minFreq));
  const w = buf.length - tauMax;
  if (w < 64) return null;
  // Difference function and its cumulative mean normalised form.
  const d = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let i = 0; i < w; i++) {
      const x = buf[i] - buf[i + tau];
      s += x * x;
    }
    d[tau] = s;
  }
  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += d[tau];
    cmnd[tau] = running > 0 ? (d[tau] * tau) / running : 1;
  }
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (cmnd[t] < threshold) {
      while (t + 1 <= tauMax && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;
  // Parabolic interpolation around the minimum for a finer period.
  let better = tau;
  if (tau > 1 && tau < tauMax) {
    const a = cmnd[tau - 1];
    const b = cmnd[tau];
    const c = cmnd[tau + 1];
    const den = a + c - 2 * b;
    if (den !== 0) better = tau + (a - c) / (2 * den);
  }
  return { freq: sampleRate / better, clarity: 1 - cmnd[tau], rms };
}

/** Frequency -> MIDI number with cents (69 = A4 = 440 Hz). */
export const midiOf = (freq: number) => 69 + 12 * Math.log2(freq / 440);
export const freqOf = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Keeps the shown note steady: the middle of the last few readings, and only notes held for a moment. */
export class PitchSmoother {
  private recent: number[] = [];
  constructor(private size = 5) {}
  push(midi: number | null): number | null {
    if (midi === null) {
      this.recent = [];
      return null;
    }
    this.recent.push(midi);
    if (this.recent.length > this.size) this.recent.shift();
    if (this.recent.length < Math.min(3, this.size)) return null;
    const sorted = [...this.recent].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }
}

/** Typical singing ranges (MIDI), for a quick start before she measures her own. */
export const VOICE_TYPES: { id: string; he: string; low: number; high: number }[] = [
  { id: "soprano", he: "סופרן", low: 60, high: 81 },
  { id: "mezzo", he: "מצו-סופרן", low: 57, high: 77 },
  { id: "alto", he: "אלט", low: 53, high: 74 },
  { id: "tenor", he: "טנור", low: 48, high: 69 },
  { id: "baritone", he: "בריטון", low: 43, high: 65 },
  { id: "bass", he: "בס", low: 40, high: 62 },
];

/** The voice type a range is closest to. */
export function voiceType(low: number, high: number): (typeof VOICE_TYPES)[number] {
  return VOICE_TYPES.reduce((best, v) => (Math.abs(v.low - low) + Math.abs(v.high - high) < Math.abs(best.low - low) + Math.abs(best.high - high) ? v : best));
}
