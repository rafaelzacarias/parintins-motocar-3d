/**
 * Offline synthesis toolbox. Everything here is plain arithmetic on Float32Arrays, so the same recipes run in the bake
 * worker, on the main thread, in the tests and in the bench.
 */
import { Rng } from '../core/rng';

export const TAU = Math.PI * 2;
export const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
export { smooth };

/** A finished sound: one or two channels at its own sample rate. */
export interface Baked {
  rate: number;
  ch: Float32Array[];
}

export type FilterKind = 'lp' | 'hp' | 'bp';

/** Topology-preserving state-variable filter: stays stable while its cutoff sweeps. Band-pass peak gain is 1. */
export class Svf {
  lp = 0;
  bp = 0;
  hp = 0;
  private sr: number;
  private k = 1;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  private s1 = 0;
  private s2 = 0;
  constructor(sr: number, f: number, q: number) {
    this.sr = sr;
    this.set(f, q);
  }
  set(f: number, q: number) {
    const g = Math.tan(Math.PI * Math.min(0.49, Math.max(1e-5, f / this.sr)));
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
  run(x: number) {
    const v3 = x - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.bp = this.k * v1;
    this.lp = v2;
    this.hp = x - this.bp - v2;
  }
}

/** Static filter over a whole buffer, in place. */
export function filt(b: Float32Array, sr: number, kind: FilterKind, f: number, q = 0.707): Float32Array {
  const s = new Svf(sr, f, q);
  for (let i = 0; i < b.length; i++) {
    s.run(b[i]);
    b[i] = s[kind];
  }
  return b;
}

/** Adds `gain` times the band around `f` (a peaking EQ), in place. */
export function peak(b: Float32Array, sr: number, f: number, q: number, gain: number): Float32Array {
  const s = new Svf(sr, f, q);
  for (let i = 0; i < b.length; i++) {
    s.run(b[i]);
    b[i] += gain * s.bp;
  }
  return b;
}

/** One cycle built from harmonic amplitudes, plus a guard sample for interpolation. */
export function wave(amps: readonly number[]): Float32Array {
  const N = 2048;
  const w = new Float32Array(N + 1);
  let max = 0;
  for (let i = 0; i < N; i++) {
    let v = 0;
    for (let h = 0; h < amps.length; h++) if (amps[h]) v += amps[h] * Math.sin(TAU * (h + 1) * (i / N));
    w[i] = v;
    max = Math.max(max, Math.abs(v));
  }
  for (let i = 0; i < N; i++) w[i] /= max || 1;
  w[N] = w[0];
  return w;
}

export const SINE = wave([1]);

/** Attack then exponential decay. */
export const pluckEnv = (a: number, d: number) => (t: number) => (t < a ? smooth(t / a) : Math.exp(-(t - a) / d));
/** Attack, hold, release over a fixed duration. */
export const holdEnv = (a: number, dur: number, r: number) => (t: number) => smooth(t / a) * smooth((dur - t) / r);
/** Piecewise-linear curve through [time, value] points. */
export const curve = (pts: readonly (readonly [number, number])[]) => (t: number) => {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (t < pts[i][0]) {
      const [t0, v0] = pts[i - 1];
      return v0 + (pts[i][1] - v0) * smooth((t - t0) / (pts[i][0] - t0));
    }
  }
  return pts[pts.length - 1][1];
};

export interface Place {
  /** Start, seconds. */
  at?: number;
  gain?: number;
  /** -1 left .. 1 right (stereo tapes only). */
  pan?: number;
}

export interface NoiseOpts extends Place {
  dur: number;
  /** Attack and decay time constant; or give `env`. */
  a?: number;
  d?: number;
  env?: (t: number) => number;
  kind?: FilterKind;
  /** Filter frequency, optionally sweeping exponentially to `f1`. */
  f: number;
  f1?: number;
  q?: number;
  /** Probability that a sample is non-zero: small values turn hiss into crackle. */
  dense?: number;
}

export interface ToneOpts extends Place {
  dur: number;
  f: number | ((t: number) => number);
  table?: Float32Array;
  env: (t: number) => number;
}

export interface FinishOpts {
  /** Peak level after normalisation. */
  peak?: number;
  /** Soft-saturation amount, 0 = clean. */
  drive?: number;
  /** Rumble / DC filter. */
  hp?: number;
  in?: number;
  out?: number;
}

/** A strip of tape to paint layered sounds onto. */
export class Tape {
  readonly sr: number;
  readonly ch: Float32Array[];
  readonly rng: Rng;
  constructor(seconds: number, o: { sr?: number; stereo?: boolean; seed?: number } = {}) {
    this.sr = o.sr ?? 32000;
    const n = Math.max(8, Math.round(seconds * this.sr));
    this.ch = o.stereo ? [new Float32Array(n), new Float32Array(n)] : [new Float32Array(n)];
    this.rng = new Rng(o.seed ?? 1);
  }

  private gains(o: Place): [number, number] {
    const g = o.gain ?? 1;
    if (this.ch.length === 1) return [g, 0];
    const p = ((o.pan ?? 0) + 1) * 0.25 * Math.PI;
    return [g * Math.cos(p) * 1.19, g * Math.sin(p) * 1.19];
  }

  /** Filtered noise burst; loudness is independent of the filter bandwidth. */
  noise(o: NoiseOpts): this {
    const { sr, rng } = this;
    const i0 = Math.round((o.at ?? 0) * sr), n = Math.min(Math.round(o.dur * sr), this.ch[0].length - i0);
    const kind = o.kind ?? 'bp', q = o.q ?? (kind === 'bp' ? 1 : 0.707);
    const f1 = o.f1 ?? o.f, env = o.env ?? pluckEnv(o.a ?? 0.001, o.d ?? o.dur / 4);
    const s = new Svf(sr, o.f, q);
    const dense = o.dense ?? 1, amp = 0.62 / Math.sqrt(dense);
    const [gl, gr] = this.gains(o);
    const L = this.ch[0], R = this.ch[1];
    let norm = 1, e = 0;
    for (let i = 0; i < n; i++) {
      if ((i & 15) === 0) {
        const f = o.f * (f1 / o.f) ** (i / n);
        s.set(f, q);
        const bw = kind === 'bp' ? (f / q) * 1.57 : kind === 'lp' ? f * 1.1 : Math.max(500, sr / 2 - f);
        norm = Math.sqrt(sr / 2 / Math.min(sr / 2, bw));
        e = env(i / sr) * norm * amp;
      }
      s.run(dense === 1 || rng.next() < dense ? rng.next() * 2 - 1 : 0);
      const v = s[kind] * e;
      L[i0 + i] += v * gl;
      if (R) R[i0 + i] += v * gr;
    }
    return this;
  }

  /** Struck object: a bank of decaying sine modes given as [frequency ratio, amplitude, time constant]. */
  ring(f: number, modes: readonly (readonly [number, number, number])[], o: Place = {}): this {
    const { sr } = this;
    const i0 = Math.round((o.at ?? 0) * sr);
    const [gl, gr] = this.gains(o);
    const L = this.ch[0], R = this.ch[1];
    for (const [ratio, a, tau] of modes) {
      const w = (TAU * f * ratio) / sr;
      if (w > 2.9) continue;
      const r = Math.exp(-1 / (tau * sr)), c1 = 2 * r * Math.cos(w), c2 = -r * r;
      const n = Math.min(L.length - i0, Math.round(tau * 7 * sr));
      let y1 = 0, y2 = (-a / r) * Math.sin(w);
      for (let i = 0; i < n; i++) {
        const y = c1 * y1 + c2 * y2;
        y2 = y1;
        y1 = y;
        L[i0 + i] += y * gl;
        if (R) R[i0 + i] += y * gr;
      }
    }
    return this;
  }

  tone(o: ToneOpts): this {
    const { sr } = this;
    const i0 = Math.round((o.at ?? 0) * sr), n = Math.min(Math.round(o.dur * sr), this.ch[0].length - i0);
    const table = o.table ?? SINE, fx = o.f;
    const [gl, gr] = this.gains(o);
    const L = this.ch[0], R = this.ch[1];
    let ph = 0, e0 = o.env(0), e1 = e0, inc = 0;
    for (let i = 0; i < n; i++) {
      const j = i & 15;
      if (j === 0) {
        const t = i / sr;
        inc = ((typeof fx === 'number' ? fx : fx(t)) / sr) * 2048;
        e0 = e1;
        e1 = o.env(t + 16 / sr);
      }
      const k = ph | 0;
      const v = (table[k] + (table[k + 1] - table[k]) * (ph - k)) * (e0 + ((e1 - e0) * j) / 16);
      ph += inc;
      while (ph >= 2048) ph -= 2048;
      L[i0 + i] += v * gl;
      if (R) R[i0 + i] += v * gr;
    }
    return this;
  }

  add(src: Float32Array, o: Place = {}): this {
    const i0 = Math.round((o.at ?? 0) * this.sr), n = Math.min(src.length, this.ch[0].length - i0);
    const [gl, gr] = this.gains(o);
    const L = this.ch[0], R = this.ch[1];
    for (let i = 0; i < n; i++) {
      L[i0 + i] += src[i] * gl;
      if (R) R[i0 + i] += src[i] * gr;
    }
    return this;
  }

  each(fn: (b: Float32Array, sr: number) => void): this {
    for (const c of this.ch) fn(c, this.sr);
    return this;
  }

  finish(o: FinishOpts = {}): Baked {
    const hp = o.hp ?? 25;
    if (hp > 0) this.each((b, sr) => filt(b, sr, 'hp', hp));
    if (o.drive) {
      normalise(this.ch, 1);
      const d = o.drive, k = 1 / Math.tanh(d);
      this.each((b) => {
        for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * d) * k;
      });
      this.each((b, sr) => filt(b, sr, 'hp', Math.max(18, hp * 0.7)));
    }
    this.each((b, sr) => fades(b, sr, o.in ?? 0.0008, o.out ?? 0.02));
    normalise(this.ch, o.peak ?? 0.9);
    return { rate: this.sr, ch: this.ch };
  }

  /** Seamless loop: the last `xf` seconds are folded over the start with an equal-power crossfade. */
  loop(xf: number, o: FinishOpts = {}): Baked {
    if ((o.hp ?? 25) > 0) this.each((b, sr) => filt(b, sr, 'hp', o.hp ?? 25));
    const m = Math.round(xf * this.sr);
    const ch = this.ch.map((b) => {
      const n = b.length - m, r = b.slice(0, n);
      for (let i = 0; i < m; i++) {
        const t = ((i / m) * Math.PI) / 2;
        r[i] = b[i] * Math.sin(t) + b[n + i] * Math.cos(t);
      }
      return r;
    });
    normalise(ch, o.peak ?? 0.9);
    return { rate: this.sr, ch };
  }
}

export function normalise(ch: Float32Array[], to: number) {
  let m = 1e-9;
  for (const b of ch) for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
  const g = to / m;
  for (const b of ch) for (let i = 0; i < b.length; i++) b[i] *= g;
}

export function fades(b: Float32Array, sr: number, fin: number, fout: number) {
  const a = Math.min(b.length, Math.round(fin * sr)), z = Math.min(b.length, Math.round(fout * sr));
  for (let i = 0; i < a; i++) b[i] *= smooth(i / a);
  for (let i = 0; i < z; i++) b[b.length - 1 - i] *= smooth(i / z);
}

// ---------------------------------------------------------------- plucked strings

export interface PluckOpts {
  dur: number;
  /** 0 dull .. 1 bright pick. */
  bright: number;
  /** Seconds to fall by 60 dB. */
  t60: number;
  /** Pick position along the string, 0..0.5. */
  pos?: number;
}

/** Karplus-Strong string with a tuned fractional delay. */
export function pluck(sr: number, rng: Rng, f: number, o: PluckOpts): Float32Array {
  const n = Math.round(o.dur * sr);
  const damp = 0.5 - 0.42 * o.bright;
  const period = sr / f, d = period - damp, di = Math.floor(d), fr = d - di;
  const rho = 10 ** (-3 / (f * o.t60));
  const y = new Float32Array(n), exc = new Float32Array(Math.ceil(period));
  let lp = 0;
  const k = 0.12 + 0.8 * o.bright;
  for (let i = 0; i < exc.length; i++) {
    lp += k * (rng.next() * 2 - 1 - lp);
    exc[i] = lp;
  }
  const comb = Math.round(period * (o.pos ?? 0.18));
  let prev = 0;
  for (let i = 0; i < n; i++) {
    let v = i < exc.length ? exc[i] : 0;
    if (i >= comb && i - comb < exc.length) v -= exc[i - comb];
    if (i > di) {
      const x = y[i - di] * (1 - fr) + y[i - di - 1] * fr;
      v += rho * ((1 - damp) * x + damp * prev);
      prev = x;
    }
    y[i] = v;
  }
  return y;
}

// ---------------------------------------------------------------- voices

/** First four formants of the Brazilian vowels, adult male, Hz. */
export const VOWELS = {
  a: [730, 1160, 2500, 3500],
  e: [420, 1950, 2600, 3500],
  E: [560, 1780, 2500, 3500],
  i: [290, 2250, 2950, 3600],
  o: [410, 780, 2450, 3300],
  O: [580, 900, 2450, 3300],
  u: [310, 750, 2300, 3200],
  /** Closed mouth, nasal. */
  m: [250, 900, 2100, 3100],
} as const;
export type Vowel = keyof typeof VOWELS;

export interface VoiceOpts {
  dur: number;
  f0: (t: number) => number;
  /** [time, vowel] keyframes; formants glide between them. */
  say: readonly (readonly [number, Vowel])[];
  env: (t: number) => number;
  /** Formant scale: 1 man, 1.17 woman, 1.35 child, below 1 for big animals. */
  size?: number;
  breath?: number;
  /** Glottal low-pass, Hz: lower is softer singing, higher is shouting. */
  edge?: number;
  /** Random period-to-period variation. */
  rough?: number;
}

/** Glottal pulses through a cascade of four gliding formants. */
export function voice(sr: number, rng: Rng, o: VoiceOpts): Float32Array {
  const n = Math.round(o.dur * sr), out = new Float32Array(n);
  const size = o.size ?? 1, breath = o.breath ?? 0.05, rough = o.rough ?? 0.012;
  const kt = 1 - Math.exp((-TAU * (o.edge ?? 2200)) / sr);
  const A = [0, 0, 0, 0], B = [0, 0, 0, 0], C = [0, 0, 0, 0], y1 = [0, 0, 0, 0], y2 = [0, 0, 0, 0];
  const bw = [70, 95, 150, 230];
  let ph = rng.next(), inc = 0, jit = 1, amp = 1, src = 0, env = 0, seg = 0;
  for (let i = 0; i < n; i++) {
    if ((i & 31) === 0) {
      const t = i / sr;
      while (seg < o.say.length - 2 && t > o.say[seg + 1][0]) seg++;
      const p = VOWELS[o.say[seg][1]], q = VOWELS[(o.say[seg + 1] ?? o.say[seg])[1]];
      const w = o.say[seg + 1] ? smooth((t - o.say[seg][0]) / (o.say[seg + 1][0] - o.say[seg][0])) : 0;
      for (let k = 0; k < 4; k++) {
        const f = Math.min(sr * 0.45, (p[k] + (q[k] - p[k]) * w) * size);
        const r = Math.exp((-Math.PI * bw[k] * (0.6 + 0.4 * size)) / sr);
        C[k] = -r * r;
        B[k] = 2 * r * Math.cos((TAU * f) / sr);
        A[k] = 1 - B[k] - C[k];
      }
      inc = o.f0(t) / sr;
      env = o.env(t);
    }
    ph += inc * jit;
    if (ph >= 1) {
      ph -= 1;
      jit = 1 + rough * (rng.next() * 2 - 1);
      amp = 1 + rough * 4 * (rng.next() - 0.5);
    }
    const u = ph / 0.62;
    const g = u < 1 ? (2 * u - 3 * u * u) * amp : 0;
    src += kt * (g + breath * (rng.next() * 2 - 1) * (u < 1 ? 1 : 0.4) - src);
    let x = src * env;
    for (let k = 0; k < 4; k++) {
      const y = A[k] * x + B[k] * y1[k] + C[k] * y2[k];
      y2[k] = y1[k];
      y1[k] = y;
      x = y;
    }
    out[i] = x;
  }
  return out;
}

export interface CrowdOpts {
  n: number;
  dur: number;
  /** Per-singer f0 contour factory; `r` is that singer's own random source. */
  f0: (r: Rng, female: boolean) => (t: number) => number;
  say: (r: Rng) => readonly (readonly [number, Vowel])[];
  env: (r: Rng) => (t: number) => number;
  breath?: number;
  edge?: number;
  rough?: number;
  female?: number;
  /** Stereo width 0..1 */
  width?: number;
}

/** Many individual voices spread across the stereo field. */
export function crowd(t: Tape, o: CrowdOpts & Place) {
  for (let i = 0; i < o.n; i++) {
    const female = t.rng.next() < (o.female ?? 0.45);
    const v = voice(t.sr, t.rng, {
      dur: o.dur, f0: o.f0(t.rng, female), say: o.say(t.rng), env: o.env(t.rng), breath: o.breath, edge: o.edge, rough: o.rough,
      size: (female ? 1.16 : 1) * t.rng.range(0.95, 1.06),
    });
    normalise([v], 1);
    t.add(v, { at: o.at, gain: ((o.gain ?? 1) * t.rng.range(0.6, 1)) / Math.sqrt(o.n), pan: t.rng.range(-1, 1) * (o.width ?? 0.8) });
  }
}

// ---------------------------------------------------------------- space

/** Stereo impulse response: a few early slaps, then a tail whose highs die first. */
export function impulse(sr: number, seconds: number, seed = 9): Baked {
  const n = Math.round(sr * seconds), rng = new Rng(seed);
  const ch = [0, 1].map(() => {
    const b = new Float32Array(n);
    const lo = new Svf(sr, 320, 0.6), hi = new Svf(sr, 2600, 0.6);
    for (let i = 0; i < n; i++) {
      const t = i / sr, x = (rng.next() * 2 - 1) * smooth(t / 0.018);
      lo.run(x);
      hi.run(x);
      const mid = x - lo.lp - hi.hp;
      b[i] = lo.lp * 1.1 * Math.exp((-5.2 * t) / seconds) + mid * Math.exp((-6.5 * t) / seconds) + hi.hp * 0.55 * Math.exp((-15 * t) / seconds);
    }
    for (let k = 0; k < 9; k++) {
      const at = Math.round(sr * (0.007 + 0.009 * k + rng.next() * 0.008));
      b[at] += (rng.next() < 0.5 ? -1 : 1) * 1.6 * 0.8 ** k;
    }
    fades(b, sr, 0, 0.2);
    return filt(b, sr, 'hp', 140);
  });
  normalise(ch, 0.9);
  return { rate: sr, ch };
}
