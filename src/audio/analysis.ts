/** Ears for a machine: measurements used by the bench and the tests. Not part of the game bundle. */

export function fft(re: Float64Array, im: Float64Array) {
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
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a), h = len >> 1;
    for (let i = 0; i < n; i += len) {
      for (let k = 0, cr = 1, ci = 0; k < h; k++) {
        const p = i + k, q = p + h, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
        re[q] = re[p] - xr;
        im[q] = im[p] - xi;
        re[p] += xr;
        im[p] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

/** Hann-windowed magnitude spectrum starting at sample `at`. */
export function spectrum(x: Float32Array, at: number, n = 2048): Float64Array {
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  fft(re, im);
  const m = new Float64Array(n / 2);
  for (let i = 0; i < m.length; i++) m[i] = (Math.hypot(re[i], im[i]) * 4) / n;
  return m;
}

/** ITU-R BS.1770 K-weighting: a gentle high shelf followed by a rumble filter. */
function kWeighted(x: Float32Array, sr: number): Float32Array {
  const y = Float32Array.from(x);
  const run = (b0: number, b1: number, b2: number, a0: number, a1: number, a2: number) => {
    let z1 = 0, z2 = 0;
    for (let i = 0; i < y.length; i++) {
      const v = y[i], o = (b0 * v) / a0 + z1;
      z1 = (b1 * v - a1 * o) / a0 + z2;
      z2 = (b2 * v - a2 * o) / a0;
      y[i] = o;
    }
  };
  const A = 10 ** (4 / 40), w = (2 * Math.PI * 1682) / sr, c = Math.cos(w), s = 2 * Math.sqrt(A) * (Math.sin(w) / 1.4142);
  run(A * (A + 1 + (A - 1) * c + s), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - s), A + 1 - (A - 1) * c + s, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - s);
  const w2 = (2 * Math.PI * 38) / sr, c2 = Math.cos(w2), al = Math.sin(w2);
  run((1 + c2) / 2, -(1 + c2), (1 + c2) / 2, 1 + al, -2 * c2, 1 - al);
  return y;
}

export interface Measured {
  seconds: number;
  peak: number;
  /** dBFS */
  rms: number;
  dc: number;
  /** Spectral centroid, Hz. */
  centroid: number;
  /** Loudest 400 ms and gated average, LUFS. */
  momentary: number;
  loudness: number;
  /** Note / hit onsets per second. */
  onsets: number;
  finite: boolean;
}

export function measure(ch: Float32Array[], sr: number): Measured {
  const n = ch[0].length;
  let peak = 0, energy = 0, dc = 0, finite = true;
  for (const c of ch) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const v = c[i];
      if (!Number.isFinite(v)) finite = false;
      peak = Math.max(peak, Math.abs(v));
      energy += v * v;
      sum += v;
    }
    dc = Math.max(dc, Math.abs(sum / n));
  }
  const k = ch.map((c) => kWeighted(c, sr)), win = Math.round(0.4 * sr), hop = win >> 2, blocks: number[] = [];
  for (let s = 0; s === 0 || s + win <= n; s += hop) {
    let e = 0;
    for (const c of k) for (let i = s; i < Math.min(n, s + win); i++) e += c[i] * c[i];
    blocks.push(e / win);
  }
  const lufs = (e: number) => -0.691 + 10 * Math.log10(e + 1e-12), mean = (a: number[]) => a.reduce((p, q) => p + q, 0) / Math.max(1, a.length);
  const loudEnough = blocks.filter((e) => lufs(e) > -70), gate = lufs(mean(loudEnough)) - 10;

  const N = 1024, step = 512, flux: number[] = [], mono = ch[0];
  let prev: Float64Array = new Float64Array(N / 2), num = 0, den = 1e-12;
  for (let s = 0; s + N <= n; s += step) {
    const m = spectrum(mono, s, N);
    let f = 0;
    for (let i = 1; i < m.length; i++) {
      const e = m[i] * m[i];
      num += ((i * sr) / N) * e;
      den += e;
      f += Math.max(0, Math.sqrt(m[i]) - Math.sqrt(prev[i]));
    }
    flux.push(f);
    prev = m;
  }
  let onsets = 0;
  for (let i = 4; i < flux.length - 1; i++) {
    const local = mean(flux.slice(Math.max(0, i - 12), i + 5));
    if (flux[i] > 1.45 * local + 0.05 && flux[i] >= flux[i - 1] && flux[i] > flux[i + 1]) onsets++;
  }
  return {
    seconds: n / sr, peak, rms: 10 * Math.log10(energy / (n * ch.length) + 1e-12), dc, centroid: num / den, momentary: Math.max(...blocks.map(lufs)),
    loudness: lufs(mean(loudEnough.filter((e) => lufs(e) > gate))), onsets: onsets / (n / sr), finite,
  };
}

/** Share of tonal energy (110 Hz .. 2 kHz) per pitch class, C first. */
export function chroma(x: Float32Array, sr: number): number[] {
  const N = 16384, out = new Array<number>(12).fill(0);
  for (let s = 0; s + N <= x.length; s += N / 2) {
    const m = spectrum(x, s, N);
    for (let i = Math.ceil((110 * N) / sr); i < (2000 * N) / sr; i++) {
      if (m[i] < m[i - 1] || m[i] < m[i + 1]) continue;
      const midi = 69 + 12 * Math.log2((i * sr) / N / 440);
      if (Math.abs(midi - Math.round(midi)) < 0.3) out[((Math.round(midi) % 12) + 12) % 12] += m[i] * m[i];
    }
  }
  const sum = out.reduce((a, b) => a + b, 1e-12);
  return out.map((v) => v / sum);
}
