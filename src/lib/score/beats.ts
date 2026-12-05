// Finding the beat of a song, so notes heard at times in seconds can be written in bars.
// 1. An onset curve: how much new sound starts in each ~12 ms frame (spectral flux over log-spaced bands),
//    from the audio itself (the phone runs this on the whole song, drums included) or, without audio,
//    from the notes.
// 2. The tempo: the lag at which the curve repeats best (autocorrelation), weighted towards ~120 BPM.
// 3. The beats: dynamic programming (Ellis 2007, as in librosa): the best chain of strong frames spaced
//    about one beat apart.
// No browser or server code here, so it is unit-tested.

export const SR = 22050;
export const HOP = 256;
const NFFT = 1024;
export const FPS = SR / HOP;

/** In-place radix-2 FFT of (re, im), length a power of two. */
function fft(re: Float64Array, im: Float64Array, cos: Float64Array, sin: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const c = cos[k * step];
        const s = sin[k * step];
        const a = start + k;
        const b = a + half;
        const tr = re[b] * c + im[b] * s;
        const ti = im[b] * c - re[b] * s;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

/** Log-spaced bands between 30 Hz and 8 kHz: [first bin, last bin] of each. */
function bands(count: number): [number, number][] {
  const out: [number, number][] = [];
  const lo = Math.log(30);
  const hi = Math.log(8000);
  for (let i = 0; i < count; i++) {
    const f0 = Math.exp(lo + ((hi - lo) * i) / count);
    const f1 = Math.exp(lo + ((hi - lo) * (i + 1)) / count);
    const b0 = Math.max(1, Math.floor((f0 * NFFT) / SR));
    const b1 = Math.max(b0, Math.min(NFFT / 2, Math.ceil((f1 * NFFT) / SR) - 1));
    out.push([b0, b1]);
  }
  return out;
}

export interface Envelope {
  /** New sound per frame (all bands), normalized. */
  env: Float32Array;
  /** New low sound per frame (below ~200 Hz: kick drum, bass), normalized. */
  low: Float32Array;
}

/**
 * Onset curves of mono audio at SR. `onProgress` gets 0..1 every so often (it may be async: the browser
 * gets a moment to draw between chunks).
 */
export async function onsetEnvelope(samples: Float32Array, onProgress?: (p: number) => void | Promise<void>): Promise<Envelope> {
  const frames = Math.max(0, Math.floor((samples.length - NFFT) / HOP) + 1);
  const env = new Float32Array(frames);
  const low = new Float32Array(frames);
  const win = new Float64Array(NFFT).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / NFFT));
  const cos = new Float64Array(NFFT / 2).map((_, k) => Math.cos((2 * Math.PI * k) / NFFT));
  const sin = new Float64Array(NFFT / 2).map((_, k) => Math.sin((2 * Math.PI * k) / NFFT));
  const bs = bands(36);
  const lowBands = bs.filter(([, b1]) => (b1 * SR) / NFFT <= 220).length || 1;
  const re = new Float64Array(NFFT);
  const im = new Float64Array(NFFT);
  let prev = new Float64Array(bs.length).fill(-80);
  const cur = new Float64Array(bs.length);
  for (let f = 0; f < frames; f++) {
    const off = f * HOP;
    for (let i = 0; i < NFFT; i++) {
      re[i] = samples[off + i] * win[i];
      im[i] = 0;
    }
    fft(re, im, cos, sin);
    let flux = 0;
    let lowFlux = 0;
    for (let b = 0; b < bs.length; b++) {
      let e = 0;
      for (let k = bs[b][0]; k <= bs[b][1]; k++) e += re[k] * re[k] + im[k] * im[k];
      cur[b] = Math.max(-80, 10 * Math.log10(e / (bs[b][1] - bs[b][0] + 1) + 1e-10));
      const d = cur[b] - prev[b];
      if (d > 0) {
        flux += d;
        if (b < lowBands) lowFlux += d;
      }
    }
    env[f] = f ? flux / bs.length : 0;
    low[f] = f ? lowFlux / lowBands : 0;
    prev = Float64Array.from(cur);
    if (onProgress && f % 2000 === 1999) await onProgress(f / frames);
  }
  return { env: normalize(env), low: normalize(low) };
}

/** Remove the slow trend (a moving average over ~1 s), keep the rises, scale to unit standard deviation. */
function normalize(x: Float32Array): Float32Array {
  const n = x.length;
  const w = Math.round(FPS / 2);
  const out = new Float32Array(n);
  const sum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + x[i];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w);
    const b = Math.min(n, i + w + 1);
    out[i] = Math.max(0, x[i] - (sum[b] - sum[a]) / (b - a));
  }
  let sq = 0;
  for (let i = 0; i < n; i++) sq += out[i] * out[i];
  const sd = Math.sqrt(sq / Math.max(1, n)) || 1;
  for (let i = 0; i < n; i++) out[i] /= sd;
  return out;
}

/** An onset curve built from notes (when there is no audio): each note start adds its loudness. */
export function envelopeFromNotes(notes: { time: number; velocity: number; midi: number }[], duration: number): Envelope {
  const frames = Math.max(1, Math.ceil(duration * FPS) + 1);
  const env = new Float32Array(frames);
  const low = new Float32Array(frames);
  for (const n of notes) {
    const f = Math.round(n.time * FPS);
    if (f < 0 || f >= frames) continue;
    env[f] += 0.3 + n.velocity;
    if (n.midi < 52) low[f] += 0.3 + n.velocity;
  }
  // Spread each start over a few frames, like a real onset.
  const blur = (x: Float32Array) => {
    const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) for (let k = -2; k <= 2; k++) if (x[i + k]) y[i] += x[i + k] * (1 - Math.abs(k) / 3);
    return y;
  };
  return { env: normalize(blur(env)), low: normalize(blur(low)) };
}

/** Tempo in BPM: the beat period at which the onset curve repeats best, leaning towards 120. */
export function estimateTempo(curve: Float32Array, opts: { min?: number; max?: number; prior?: number } = {}): number {
  const min = opts.min ?? 50;
  const max = opts.max ?? 220;
  const prior = opts.prior ?? 110;
  let env: ArrayLike<number> = curve;
  const n = env.length;
  const lagMin = Math.floor((60 * FPS) / max);
  const lagMax = Math.min(n - 1, Math.ceil((60 * FPS) / min));
  if (lagMax <= lagMin + 2) return prior;
  // Autocorrelation up to 4 beat periods (a period also repeats at 2, 3 and 4 times its lag), on a
  // slightly smoothed curve so a period between whole frames still lines up after a few beats.
  const sm = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = -4; k <= 4; k++) if (i + k >= 0 && i + k < n) s += env[i + k] * Math.exp(-0.5 * (k / 1.8) ** 2);
    sm[i] = s;
  }
  env = sm;
  const top = Math.min(n - 1, 4 * lagMax + 1);
  const ac = new Float64Array(top + 2);
  for (let lag = lagMin - 1; lag <= top; lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += env[i] * env[i + lag];
    ac[lag] = s / (n - lag);
  }
  let best = lagMin;
  let bestScore = -Infinity;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    const bpm = (60 * FPS) / lag;
    // Count the repeats at 2, 3 and 4 periods too, so the eighth-note pulse doesn't beat the real beat.
    let score = 0;
    for (let k = 1; k <= 4; k++) if (k * lag <= top) score += ac[k * lag] / k;
    score *= Math.exp(-0.5 * (Math.log2(bpm / prior) / 1.0) ** 2);
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  // Parabolic interpolation around the peak for a period between frames.
  const a = ac[best - 1];
  const b = ac[best];
  const c = ac[best + 1];
  const d = a - 2 * b + c;
  const shift = d < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d)) : 0;
  return (60 * FPS) / (best + shift);
}

/** Beat times in seconds: dynamic programming over the onset curve at the given tempo. */
export function trackBeats(env: Float32Array, bpm: number, tightness = 100): number[] {
  const n = env.length;
  if (!n) return [];
  const period = (60 * FPS) / bpm;
  // Smooth the curve with a narrow Gaussian (as librosa does).
  const half = Math.round(period);
  const kernel: number[] = [];
  for (let k = -half; k <= half; k++) kernel.push(Math.exp(-0.5 * ((k * 32) / period) ** 2));
  const local = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = -half; k <= half; k++) {
      const j = i + k;
      if (j >= 0 && j < n) s += env[j] * kernel[k + half];
    }
    local[i] = s;
  }
  const cum = new Float64Array(n);
  const back = new Int32Array(n).fill(-1);
  const lo = Math.round(period / 2);
  const hi = Math.round(period * 2);
  for (let t = 0; t < n; t++) {
    let best = -Infinity;
    let arg = -1;
    for (let tau = t - hi; tau <= t - lo; tau++) {
      if (tau < 0) continue;
      const score = cum[tau] - tightness * Math.log((t - tau) / period) ** 2;
      if (score > best) {
        best = score;
        arg = tau;
      }
    }
    cum[t] = local[t] + (arg >= 0 ? Math.max(0, best) : 0);
    back[t] = arg >= 0 && best > 0 ? arg : -1;
  }
  // The last beat: the last local peak of the cumulative score that is reasonably strong.
  const peaks: number[] = [];
  for (let t = 1; t < n - 1; t++) if (cum[t] > cum[t - 1] && cum[t] >= cum[t + 1]) peaks.push(t);
  if (!peaks.length) return [];
  const sorted = peaks.map((t) => cum[t]).sort((x, y) => x - y);
  const median = sorted[Math.floor(sorted.length / 2)];
  let last = peaks[peaks.length - 1];
  for (let i = peaks.length - 1; i >= 0; i--) {
    if (cum[peaks[i]] >= 0.5 * median) {
      last = peaks[i];
      break;
    }
  }
  const frames: number[] = [];
  for (let t = last; t >= 0; t = back[t]) {
    frames.push(t);
    if (back[t] < 0) break;
  }
  frames.reverse();
  // Frame f covers samples [f*HOP, f*HOP+NFFT): its onset is heard around the middle of the hop.
  return frames.map((f) => (f * HOP + NFFT / 2 - HOP / 2) / SR);
}

/** Strength of the low onset curve at each beat (the largest value within ±50 ms), scaled to 0..1. */
export function beatAccents(low: Float32Array, beats: number[]): number[] {
  const w = Math.round(0.05 * FPS);
  const out = beats.map((t) => {
    const f = Math.round(((t * SR - NFFT / 2 + HOP / 2) / HOP));
    let m = 0;
    for (let k = f - w; k <= f + w; k++) if (k >= 0 && k < low.length) m = Math.max(m, low[k]);
    return m;
  });
  const top = Math.max(1e-9, ...out);
  return out.map((v) => Math.round((v / top) * 1000) / 1000);
}

/** Tempo, beats and accents of an onset curve. */
export function analyzeBeats(e: Envelope): { bpm: number; beats: number[]; accents: number[] } {
  const bpm = estimateTempo(e.env);
  const beats = trackBeats(e.env, bpm);
  return { bpm, beats, accents: beatAccents(e.low, beats) };
}
