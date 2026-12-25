/** One-shot sound effects. Everything is painted onto a Tape; variants differ only by seed. */
import type { SfxName } from '../core/contracts';
import { curve, filt, holdEnv, mtof, pluckEnv, smooth, Svf, Tape, TAU, wave, type Baked } from './dsp';
import { instrumentRecipe, marimba, sampleFor } from './instruments';
import { aww, bark, boatHorn, cathedral, cheer, moo, shout } from './voices';

export interface SfxDef {
  /** Number of baked variations. */
  n: number;
  gain: number;
  make(v: number): Baked;
  /** Random playback-rate spread, +-. */
  vary?: number;
  /** Distance at which a positional sound is at full level, metres. */
  near?: number;
  /** Simultaneous voices of this sound. */
  max?: number;
  /** Shortest time between two triggers, seconds. */
  gap?: number;
  /** Reverb send. */
  verb?: number;
  /** Music level while it speaks, and for how long. */
  duck?: [level: number, seconds: number];
}

const cache = new Map<string, Baked>();
const sample = (id: string) => {
  let b = cache.get(id);
  if (!b) cache.set(id, (b = instrumentRecipe(id)!()));
  return b;
};

/** Plays an instrument sample onto the tape. */
function put(t: Tape, id: string, o: { at?: number; gain?: number; rate?: number; pan?: number; dur?: number; rel?: number } = {}) {
  const b = sample(id), inc = ((o.rate ?? 1) * b.rate) / t.sr, i0 = Math.round((o.at ?? 0) * t.sr), src = b.ch;
  const p = (((o.pan ?? 0) + 1) * Math.PI) / 4, rel = o.rel ?? 0.05, stop = o.dur ?? 1e9;
  t.ch.forEach((dst, c) => {
    const s = src[Math.min(c, src.length - 1)], g = (o.gain ?? 1) * (t.ch.length === 1 ? 1 : 1.41 * (c ? Math.sin(p) : Math.cos(p)));
    for (let i = i0, pos = 0; i < dst.length && pos < s.length - 1; i++, pos += inc) {
      const k = pos | 0, sec = (i - i0) / t.sr, env = sec > stop ? Math.exp(-(sec - stop) / rel) : 1;
      dst[i] += (s[k] + (s[k + 1] - s[k]) * (pos - k)) * g * env;
    }
  });
}
const note = (t: Tape, inst: string, midi: number, o: { at?: number; gain?: number; pan?: number; dur?: number; rel?: number } = {}) => {
  const s = sampleFor(inst, midi);
  put(t, s.id, { ...o, rate: s.rate });
};
export const drum = (t: Tape, name: string, at = 0, gain = 1, pan = 0, rate = 1) => put(t, `drum:${name}`, { at, gain, pan, rate });

const COIN = [[1, 1, 0.13], [1.47, 0.6, 0.1], [2.09, 0.45, 0.07], [2.9, 0.3, 0.045]] as const;
const GLOCK = [[1, 1, 0.42], [2.76, 0.4, 0.2], [5.4, 0.22, 0.09]] as const;
const TANK = [[1, 1, 0.42], [1.34, 0.75, 0.38], [2.02, 0.65, 0.3], [2.93, 0.55, 0.24], [3.76, 0.4, 0.17], [5.1, 0.32, 0.11], [6.8, 0.2, 0.07]] as const;

/** Low body blow: a falling sine with a dull thud on top. */
function thud(t: Tape, f: number, o: { at?: number; gain?: number; tau?: number; pan?: number } = {}) {
  const tau = o.tau ?? 0.08, at = o.at ?? 0, gain = o.gain ?? 1;
  t.tone({ at, dur: tau * 7, f: (s) => f * (1 + 1.1 * Math.exp(-s / 0.014)), env: pluckEnv(0.002, tau), gain, pan: o.pan });
  t.noise({ at, dur: 0.12, d: 0.016, kind: 'lp', f: f * 7, gain: gain * 0.5, pan: o.pan });
}

/** Loose hardware shaken for a moment. */
function rattle(t: Tape, n: number, from: number, to: number, gain: number, lo = 900, hi = 4200) {
  for (let i = 0; i < n; i++) {
    const at = t.rng.range(from, to), fade = 1 - (at - from) / (to - from + 1e-3);
    t.ring(t.rng.range(lo, hi), [[1, 1, 0.012], [1.63, 0.6, 0.008], [2.41, 0.4, 0.005]], { at, gain: gain * t.rng.range(0.3, 1) * (0.3 + 0.7 * fade), pan: t.rng.range(-0.5, 0.5) });
  }
}

export function bubble(t: Tape, at: number, f: number, dur: number, gain: number, pan = 0) {
  t.tone({ at, dur, f: (s) => f * (1 + (0.9 * s) / dur), env: (s) => Math.sin(Math.PI * Math.min(1, s / dur)) ** 0.7 * Math.exp((-2.2 * s) / dur), gain, pan });
}

function crack(t: Tape, at: number, gain: number) {
  const f = t.rng.range(190, 760), pan = t.rng.range(-0.6, 0.6);
  t.noise({ at, dur: 0.07, d: t.rng.range(0.006, 0.016), f: t.rng.range(700, 2600), q: 0.8, gain, pan });
  t.ring(f, [[1, 0.8, 0.034], [1.71, 0.6, 0.022], [2.63, 0.5, 0.014], [4.1, 0.3, 0.008]], { at, gain, pan });
}

const whoosh = (lr: number, seed: number): Baked => {
  const t = new Tape(0.62, { stereo: true, seed }), swell = curve([[0, 0], [0.2, 1], [0.62, 0]]);
  const f = curve([[0, 420], [0.22, 1750], [0.62, 380]]);
  const s = new Svf(t.sr, 500, 1.5), s2 = new Svf(t.sr, 900, 0.8), [L, R] = t.ch;
  for (let i = 0; i < L.length; i++) {
    const sec = i / t.sr;
    if ((i & 15) === 0) {
      s.set(f(sec), 1.5);
      s2.set(f(sec) * 2.7, 0.8);
    }
    const x = t.rng.next() * 2 - 1, p = (0.5 + lr * (smooth(sec / 0.5) - 0.5)) * 0.5 * Math.PI;
    s.run(x);
    s2.run(x);
    const v = (s.bp * 1.4 + s2.bp * 0.2) * swell(sec) ** 1.6;
    L[i] = v * Math.cos(p);
    R[i] = v * Math.sin(p);
  }
  return t.each((b, sr) => filt(b, sr, 'lp', 3600)).finish({ out: 0.05 });
};

function fanfare(t: Tape, step: number, at: number, line: string, gain: number, harmony: number[]) {
  let s = 0;
  for (const tok of line.split(' ')) {
    const [m, len] = tok.split(':').map(Number);
    if (m) {
      note(t, 'brass', m, { at: at + s * step, dur: len * step * 0.86, gain, pan: -0.15 });
      for (const h of harmony) note(t, 'brass', m + h, { at: at + s * step + 0.004, dur: len * step * 0.86, gain: gain * 0.6, pan: 0.25 });
    }
    s += len;
  }
}

function boom(t: Tape, at: number, gain: number, f: number, tau: number) {
  t.noise({ at, dur: 0.25, d: 0.028, kind: 'hp', f: 900, gain: gain * 0.55 });
  t.tone({ at, dur: tau * 6, f: (s) => f * (0.34 + 0.66 * Math.exp(-s / 0.13)), env: pluckEnv(0.003, tau), gain: gain * 1.1 });
  for (const pan of [-0.6, 0.6]) t.noise({ at, dur: tau * 7, a: 0.004, d: tau * 1.25, kind: 'lp', f: 1700, f1: 110, gain: gain * 0.8, pan });
}

function firework(v: number): Baked {
  const t = new Tape(3.1, { stereo: true, seed: 500 + v }), r = t.rng, up = 0.52, side = r.range(-0.4, 0.4);
  const f0 = r.range(820, 1100), f1 = r.range(2100, 2900);
  t.tone({ dur: up, f: (s) => (f0 + (f1 - f0) * (s / up) ** 0.7) * (1 + 0.012 * Math.sin(TAU * 27 * s)), env: (s) => 0.2 * smooth(s / 0.05) * smooth((up - s) / 0.14), pan: side });
  t.noise({ dur: up, env: (s) => 0.13 * smooth(s / 0.06) * smooth((up - s) / 0.12), f: 2600, f1: 5200, q: 0.8, pan: side });
  boom(t, 0.58, 0.9, 118, 0.17);
  if (v === 2) boom(t, 0.86, 0.5, 140, 0.12);
  const pops = v === 1 ? 26 : 90;
  for (let i = 0; i < pops; i++) {
    const at = 0.82 + r.next() ** 1.4 * 1.7, g = 0.55 * r.range(0.25, 1) * (1 - (at - 0.82) / 2.1);
    t.noise({ at, dur: 0.02, d: r.range(0.0015, 0.004), f: r.range(2400, 6500), q: 0.8, gain: g, pan: r.range(-0.9, 0.9) });
  }
  if (v === 1) for (let i = 0; i < 12; i++) t.tone({ at: 0.8 + r.next() * 0.9, dur: 0.4, f: (s) => 3300 - 2600 * s + 300 * i * 0.2, env: (s) => 0.035 * Math.sin(Math.PI * Math.min(1, s / 0.4)), pan: r.range(-0.9, 0.9) });
  return t.finish({ drive: 1.3, out: 0.3 });
}

/** Muted-trombone sigh: "uó, uó, uó, uóoo". */
function sadTrombone(): Baked {
  const t = new Tape(2.05), sr = t.sr, L = t.ch[0], wah = new Svf(sr, 600, 1.6), body = new Svf(sr, 2400, 0.7);
  const marks = [[0, 58, 0.24], [0.27, 57, 0.24], [0.54, 56, 0.24], [0.81, 55, 1.15]];
  let ph = 0, ph2 = 0;
  for (let i = 0; i < L.length; i++) {
    const sec = i / sr, k = sec < 0.27 ? 0 : sec < 0.54 ? 1 : sec < 0.81 ? 2 : 3, [at, m, len] = marks[k], s = sec - at;
    const vib = k === 3 ? 0.03 * smooth((s - 0.2) / 0.4) * Math.sin(TAU * 5.6 * s) - 0.12 * smooth((s - 0.6) / 0.6) : 0;
    const f = mtof(m) * (1 - 0.05 * Math.exp(-s / 0.03) + vib);
    ph = (ph + f / sr) % 1;
    ph2 = (ph2 + (f * 1.004) / sr) % 1;
    if ((i & 15) === 0) wah.set(330 + 900 * Math.sin(Math.PI * Math.min(1, s / (k === 3 ? 0.5 : len))) * (k === 3 ? Math.exp(-s / 0.6) : 1), 1.5);
    wah.run(2 * ph - 1 + (2 * ph2 - 1) * 0.7);
    body.run(wah.bp + 0.35 * wah.lp);
    L[i] = body.lp * smooth(s / 0.03) * smooth((len - s) / (k === 3 ? 0.5 : 0.05));
  }
  put(t, 'drum:surdo', { at: 0.81, gain: 0.35 });
  return t.finish({ out: 0.1 });
}

function phone(): Baked {
  const t = new Tape(1.15), table = wave([1, 0.5, 0.75, 0.3, 0.5, 0.2, 0.3]);
  for (const at of [0, 0.44]) {
    t.tone({ at, dur: 0.34, f: 158, table, env: (s) => 0.55 * holdEnv(0.02, 0.34, 0.05)(s) * (0.75 + 0.25 * Math.sin(TAU * 31 * s)) });
    t.noise({ at, dur: 0.34, env: (s) => 0.22 * holdEnv(0.02, 0.34, 0.05)(s) * Math.max(0, Math.sin(TAU * 158 * s)), f: 2300, q: 1.2 });
  }
  [79, 84, 88].forEach((m, i) => marimba(t, mtof(m), { at: 0.04 + i * 0.12, gain: 0.32 }));
  marimba(t, mtof(84), { at: 0.5, gain: 0.28 });
  return t.finish({ out: 0.08 });
}

function apito(v: number): Baked {
  const parts = v === 0 ? [[0, 0.13], [0.18, 0.13], [0.36, 0.5]] : [[0, 0.62]];
  const t = new Tape(1, { seed: 60 + v }), f = v === 0 ? 2650 : 2480;
  for (const [at, len] of parts) {
    const env = holdEnv(0.012, len, 0.035), pea = (s: number) => Math.sin(TAU * 34 * s);
    t.tone({ at, dur: len, f: (s) => f * (1 + 0.035 * pea(s) - 0.05 * Math.exp(-s / 0.015)), env: (s) => 0.6 * env(s) * (0.72 + 0.28 * pea(s + 0.008)) });
    t.tone({ at, dur: len, f: (s) => f * 1.52 * (1 + 0.03 * pea(s)), env: (s) => 0.12 * env(s) });
    t.noise({ at, dur: len, env: (s) => 0.16 * env(s), f, q: 3 });
  }
  return t.finish({ out: 0.05 });
}

export const SFX: Record<SfxName, SfxDef> = {
  uiMove: { n: 2, gain: 0.44, vary: 0.01, gap: 0.03, make: (v) => {
    const t = new Tape(0.2, { seed: v });
    marimba(t, mtof(v ? 81 : 79), { tau: 0.045 });
    return t.finish();
  } },
  uiSelect: { n: 1, gain: 0.36, verb: 0.05, make: () => {
    const t = new Tape(0.6);
    marimba(t, mtof(72), { gain: 0.8 });
    marimba(t, mtof(79), { at: 0.06 });
    put(t, 'drum:block', { gain: 0.25 });
    return t.finish();
  } },
  uiBack: { n: 1, gain: 0.32, verb: 0.04, make: () => {
    const t = new Tape(0.5);
    marimba(t, mtof(76), { gain: 0.8 });
    marimba(t, mtof(69), { at: 0.06 });
    return t.finish();
  } },
  uiDeny: { n: 1, gain: 0.36, make: () => {
    const t = new Tape(0.4);
    for (const at of [0, 0.12]) {
      marimba(t, mtof(52), { at, tau: 0.05 });
      marimba(t, mtof(51), { at: at + 0.004, tau: 0.05, gain: 0.8 });
      put(t, 'drum:block', { at, gain: 0.3, rate: 0.55 });
    }
    return t.finish();
  } },
  shutter: { n: 1, gain: 0.5, make: () => {
    // The mirror flips up, the curtain runs, the mirror drops back.
    const t = new Tape(0.3, { seed: 4 });
    for (const [at, f, gain] of [[0, 2500, 1], [0.095, 1850, 0.8]] as const) {
      t.noise({ at, dur: 0.05, d: 0.005, f, q: 0.8, gain });
      t.ring(f * 0.62, [[1, 0.5, 0.012], [1.73, 0.35, 0.008], [2.9, 0.2, 0.005]], { at, gain: gain * 0.7 });
      thud(t, 150, { at, gain: gain * 0.35, tau: 0.016 });
    }
    t.noise({ at: 0.012, dur: 0.08, a: 0.012, d: 0.03, kind: 'hp', f: 4200, gain: 0.12 });
    return t.finish();
  } },
  starPing: { n: 1, gain: 0.27, verb: 0.2, max: 6, make: () => {
    const t = new Tape(1.4, { stereo: true });
    t.ring(1568, GLOCK, { gain: 0.8, pan: -0.2 }).ring(2349, GLOCK, { at: 0.06, pan: 0.25, gain: 0.8 });
    t.noise({ at: 0.05, dur: 0.5, a: 0.03, d: 0.12, kind: 'hp', f: 7000, gain: 0.05 });
    return t.finish({ out: 0.2 });
  } },
  jobAccept: { n: 1, gain: 0.49, verb: 0.12, duck: [0.6, 0.5], make: () => {
    const t = new Tape(1.1, { stereo: true });
    [67, 72, 76, 79].forEach((m, i) => marimba(t, mtof(m), { at: i * 0.075, gain: 0.8, pan: -0.3 + i * 0.2 }));
    put(t, 'strum:60.64.67.72:d', { at: 0.225, gain: 0.5 });
    drum(t, 'tambor', 0, 0.5);
    drum(t, 'surdo2', 0.225, 0.5);
    drum(t, 'palminha', 0.225, 0.6);
    return t.finish({ out: 0.15 });
  } },
  jobDone: { n: 1, gain: 0.87, verb: 0.2, duck: [0.3, 1.7], make: () => {
    const t = new Tape(2.3, { stereo: true }), s = 0.115;
    put(t, 'strum:60.64.67.72:d', { gain: 0.5 });
    put(t, 'strum:65.69.72.77:d', { at: 4 * s, gain: 0.5 });
    put(t, 'strum:64.67.72.76:d', { at: 8 * s, gain: 0.65 });
    fanfare(t, s, 0, '67:1 72:1 76:2 77:1 77:1 81:2 79:7', 0.5, [-5]);
    [[84, 8], [88, 9], [91, 10]].forEach(([m, k]) => t.ring(mtof(m), GLOCK, { at: k * s, gain: 0.22, pan: 0.3 }));
    for (const k of [0, 4, 8]) drum(t, 'surdo', k * s, 0.75);
    for (const k of [0, 3, 6, 8]) drum(t, 'palminha', k * s, 0.8);
    drum(t, 'claps', 8 * s, 0.9);
    drum(t, 'crash', 8 * s, 0.3);
    return t.finish({ drive: 0.8, out: 0.4 });
  } },
  jobFail: { n: 1, gain: 0.52, verb: 0.14, duck: [0.25, 1.9], make: sadTrombone },
  levelUp: { n: 1, gain: 0.79, verb: 0.24, duck: [0.18, 3.4], make: () => {
    const t = new Tape(4.4, { stereo: true, seed: 5 }), s = 0.113, on = 0.46;
    for (let i = 0; i < 14; i++) drum(t, i & 1 ? 'caixa2' : 'caixa', i * 0.033, 0.12 + i * 0.032);
    fanfare(t, s, on, '72:2 72:1 72:1 76:2 72:2 77:3 81:3 79:2 84:12', 0.46, [-5, -8]);
    const c = [[60, 64, 67, 72], [65, 69, 72, 77], [67, 71, 74, 79], [67, 72, 76, 79]];
    [0, 8, 14, 16].forEach((k, i) => put(t, `strum:${c[i].join('.')}:d`, { at: on + k * s, gain: 0.45 }));
    for (const k of [0, 4, 8, 11, 14, 16]) drum(t, 'surdo', on + k * s, 0.8);
    for (const k of [0, 3, 6, 8, 11, 14, 16, 19, 22, 24]) drum(t, 'palminha', on + k * s, 0.7);
    for (const k of [2, 6, 10, 13]) drum(t, 'caixa', on + k * s, 0.4);
    drum(t, 'crash', on, 0.3);
    drum(t, 'crash', on + 16 * s, 0.5);
    for (const m of [60, 67, 72, 76]) note(t, 'choirA', m, { at: on + 16 * s, dur: 1.15, rel: 0.25, gain: 0.32 });
    drum(t, 'hey', on + 16 * s, 0.5);
    drum(t, 'hey', on + 24 * s, 0.6);
    [84, 88, 91, 96].forEach((m, i) => t.ring(mtof(m), GLOCK, { at: on + (16 + i) * s, gain: 0.16, pan: -0.4 + i * 0.25 }));
    return t.finish({ drive: 0.9, out: 0.7 });
  } },
  cash: { n: 2, gain: 0.45, verb: 0.08, gap: 0.08, duck: [0.7, 0.4], make: (v) => {
    const t = new Tape(1.35, { stereo: true, seed: 20 + v }), r = t.rng;
    for (let i = 0; i < 8; i++) t.ring(r.range(2500, 4700), COIN, { at: r.next() * 0.26, gain: r.range(0.15, 0.4), pan: r.range(-0.5, 0.5) });
    thud(t, 150, { at: 0.1, gain: 0.5, tau: 0.03 });
    t.noise({ at: 0.1, dur: 0.14, a: 0.05, d: 0.03, f: 1400, q: 0.8, gain: 0.3 });
    t.ring(2093, [[1, 1, 0.4], [2.01, 0.4, 0.26], [3.02, 0.3, 0.16], [4.2, 0.2, 0.09]], { at: 0.2, gain: 0.55 });
    t.ring(2101, [[1, 0.6, 0.35]], { at: 0.2, gain: 0.5 });
    return t.finish({ out: 0.25 });
  } },
  buy: { n: 1, gain: 0.42, verb: 0.1, duck: [0.6, 0.6], make: () => {
    const t = new Tape(1.3, { stereo: true, seed: 3 });
    t.noise({ dur: 0.08, d: 0.014, f: 1900, q: 0.8, gain: 0.7 });
    thud(t, 130, { gain: 0.6, tau: 0.03 });
    t.noise({ at: 0.07, dur: 0.06, d: 0.01, f: 3200, gain: 0.5 });
    t.ring(2637, [[1, 1, 0.4], [2.01, 0.4, 0.24], [3.03, 0.25, 0.14]], { at: 0.1, gain: 0.5 });
    [72, 79, 84].forEach((m, i) => marimba(t, mtof(m), { at: 0.12 + i * 0.07, gain: 0.55, pan: -0.2 + 0.2 * i }));
    return t.finish({ out: 0.2 });
  } },
  load: { n: 3, gain: 0.82, vary: 0.05, make: (v) => {
    const t = new Tape(0.5, { seed: 30 + v });
    thud(t, 105 + v * 9, { tau: 0.05 });
    t.ring(290 + v * 24, [[1, 0.6, 0.04], [1.7, 0.45, 0.028], [2.6, 0.3, 0.016]], { gain: 0.8 });
    rattle(t, 6, 0.02, 0.2, 0.22);
    return t.finish();
  } },
  unload: { n: 3, gain: 0.73, vary: 0.05, make: (v) => {
    const t = new Tape(0.6, { seed: 34 + v });
    t.noise({ dur: 0.18, env: holdEnv(0.04, 0.17, 0.08), f: 900, f1: 520, q: 0.9, gain: 0.35 });
    thud(t, 88 + v * 7, { at: 0.16, tau: 0.06 });
    t.ring(240 + v * 18, [[1, 0.6, 0.035], [1.8, 0.35, 0.02]], { at: 0.16, gain: 0.7 });
    return t.finish();
  } },
  cargoDrop: { n: 3, gain: 0.7, vary: 0.05, near: 9, max: 4, gap: 0.05, verb: 0.08, duck: [0.55, 0.7], make: (v) => {
    const t = new Tape(1.9, { seed: 40 + v }), f = 390 + v * 46;
    [0, 0.23, 0.39, 0.5, 0.57, 0.61].forEach((at, i) => {
      const g = 0.62 ** i, d = f * t.rng.range(0.985, 1.02);
      t.ring(d, TANK, { at, gain: g });
      t.noise({ at, dur: 0.05, d: 0.005, f: 3400, q: 0.6, gain: g * 0.9 });
      thud(t, 96, { at, gain: g * 0.9, tau: 0.045 });
    });
    return t.finish({ drive: 1.1, out: 0.3 });
  } },
  parcelDrop: { n: 3, gain: 0.76, vary: 0.05, near: 9, gap: 0.09, verb: 0.1, duck: [0.55, 0.7], make: (v) => {
    const t = new Tape(0.95, { seed: 45 + v });
    for (const [at, gain] of [[0, 1], [0.17 + 0.02 * v, 0.5], [0.31 + 0.02 * v, 0.26]]) {
      thud(t, t.rng.range(77, 118), { at, gain, tau: 0.055 });
      t.noise({ at, dur: 0.18, d: 0.023, f: 760, q: 1.2, gain: 0.73 * gain });
      rattle(t, 4, at, at + 0.1, gain * 0.28, 370, 1200);
    }
    t.noise({ at: 0.35, dur: 0.6, a: 0.03, d: 0.13, f: 1450, f1: 350, dense: 0.35, gain: 0.31 });
    return t.finish({ drive: 1.6, out: 0.12 });
  } },
  slosh: { n: 3, gain: 0.49, vary: 0.08, near: 9, gap: 0.55, make: (v) => {
    const t = new Tape(0.74, { seed: 55 + v }), r = t.rng;
    t.noise({ dur: 0.52, a: 0.09, d: 0.1, f: 420, f1: 1700, gain: 0.52 });
    t.noise({ at: 0.18, dur: 0.5, a: 0.03, d: 0.09, dense: 0.18, f: 2600, f1: 750, gain: 0.67 });
    for (let i = 0; i < 22; i++) bubble(t, 0.1 + r.next() ** 2 * 0.49, r.range(400, 1420), r.range(0.023, 0.075), r.range(0.14, 0.44));
    return t.finish({ hp: 120 });
  } },
  // Half a turn along the road each. One on top of the other they make the rumble everybody runs after.
  tankRoll: { n: 4, gain: 0.5, vary: 0.035, near: 8, max: 6, gap: 0.085, verb: 0.07, make: (v) => {
    const t = new Tape(0.62, { seed: 240 + v });
    t.noise({ dur: 0.4, a: 0.03, d: 0.085, f: 260, f1: 180, q: 0.9, gain: 1 });
    t.noise({ dur: 0.3, a: 0.02, d: 0.06, f: 1700, q: 0.7, dense: 0.1, gain: 0.5 });
    t.ring(368 + v * 9, TANK.map(([k, g, d]) => [k, g * (k > 3 ? 0.4 : 0.8), d * 0.45] as const), { at: 0.012, gain: 0.5 });
    // Now the foot ring meets the tarmac, now the collar.
    t.ring(v % 2 ? 860 : 710, [[1, 1, 0.045], [1.53, 0.5, 0.026]], { at: 0.03 + 0.01 * v, gain: 0.34 });
    return t.finish({ out: 0.12 });
  } },
  jugRoll: { n: 4, gain: 0.62, vary: 0.05, near: 8, max: 5, gap: 0.1, verb: 0.04, make: (v) => {
    // Hollow plastic outside, twenty litres changing their mind inside.
    const t = new Tape(0.55, { seed: 246 + v }), r = t.rng;
    thud(t, 96 + v * 6, { gain: 0.7, tau: 0.045 });
    t.ring(252 + v * 13, [[1, 0.9, 0.05], [1.66, 0.45, 0.03], [2.6, 0.2, 0.014]], { gain: 0.7 });
    t.noise({ at: 0.03, dur: 0.34, a: 0.07, d: 0.06, f: 480, f1: 1250, q: 0.9, gain: 0.55 });
    for (let i = 0; i < 5; i++) bubble(t, 0.05 + r.next() * 0.24, r.range(300, 820), r.range(0.045, 0.1), r.range(0.22, 0.5));
    return t.finish({ out: 0.1 });
  } },
  bottles: { n: 4, gain: 0.34, vary: 0.05, near: 8, max: 3, gap: 0.12, verb: 0.05, make: (v) => {
    const t = new Tape(0.5, { seed: 252 + v }), r = t.rng;
    for (let i = 0; i < 10; i++) {
      const at = r.next() ** 1.7 * 0.24, f = r.range(1900, 3700);
      t.ring(f, [[1, 1, 0.05], [2.32, 0.5, 0.022], [4.1, 0.2, 0.009]], { at, gain: r.range(0.3, 1) * (1 - 2.6 * at) });
      t.noise({ at, dur: 0.02, d: 0.002, f: 6000, gain: 0.25 });
    }
    // The crate they all live in.
    t.ring(310 + v * 20, [[1, 1, 0.03], [2.4, 0.5, 0.014]], { gain: 0.4 });
    return t.finish({ out: 0.1 });
  } },
  glass: { n: 2, gain: 0.62, vary: 0.04, near: 10, max: 2, gap: 0.2, verb: 0.12, duck: [0.55, 0.9], make: (v) => {
    // The crate lands, two dozen let go, and what was in them says goodbye.
    const t = new Tape(1.7, { stereo: true, seed: 258 + v }), r = t.rng;
    thud(t, 84, { gain: 0.8, tau: 0.05 });
    for (const pan of [-0.4, 0.4]) t.noise({ dur: 0.5, d: 0.07, kind: 'hp', f: 2800, gain: 0.75, pan });
    for (let i = 0; i < 64; i++) {
      const at = r.next() ** 2.2 * 0.95;
      t.ring(r.range(2100, 7600), [[1, 1, r.range(0.014, 0.1)], [1.73, 0.5, 0.02], [2.9, 0.25, 0.01]], { at, gain: r.range(0.12, 0.5) * (1.05 - at), pan: r.range(-0.7, 0.7) });
    }
    for (const pan of [-0.6, 0.6]) t.noise({ at: 0.12, dur: 1.55, a: 0.2, d: 0.42, kind: 'hp', f: 5200, dense: 0.35, gain: 0.3, pan });
    return t.finish({ drive: 1.2, out: 0.3 });
  } },
  cargoCatch: { n: 2, gain: 0.63, make: (v) => {
    const t = new Tape(0.6, { seed: 50 + v });
    t.noise({ dur: 0.12, env: holdEnv(0.05, 0.12, 0.04), f: 700, f1: 2700, q: 1.1, gain: 0.55 });
    thud(t, 120, { at: 0.1, gain: 0.8, tau: 0.04 });
    marimba(t, mtof(84 + v * 3), { at: 0.13, gain: 0.45 });
    return t.finish();
  } },
  shift: { n: 3, gain: 0.48, vary: 0.035, gap: 0.19, verb: 0.07, make: (v) => {
    // Pawl clicks, the gear seats, then the slack comes out of the chain.
    const t = new Tape(0.32, { seed: 60 + v }), at = 0.042 + v * 0.006;
    t.ring(970, [[1, 0.42, 0.009], [2.34, 0.26, 0.008]]).noise({ dur: 0.04, d: 0.004, f: 2700, gain: 0.36 });
    thud(t, 134 + v * 7, { at, tau: 0.027 });
    t.ring(410, [[1, 0.55, 0.028], [1.58, 0.48, 0.017], [3.7, 0.28, 0.008]], { at });
    rattle(t, 9, at + 0.012, at + 0.115, 0.18, 1100, 3400);
    return t.finish({ drive: 1.3 });
  } },
  crash: { n: 3, gain: 0.97, vary: 0.05, near: 10, max: 4, gap: 0.09, verb: 0.1, duck: [0.45, 0.7], make: (v) => {
    const t = new Tape(1.5, { stereo: true, seed: 70 + v }), r = t.rng;
    thud(t, 66 + v * 6, { gain: 1.3, tau: 0.1 });
    t.noise({ dur: 0.4, d: 0.045, f: 1300, f1: 600, q: 0.5, gain: 1 });
    for (const pan of [-0.5, 0.5]) t.noise({ at: 0.012, dur: 0.6, d: 0.11, f: 2100, q: 0.6, dense: 0.05, gain: 0.7, pan });
    for (let i = 0; i < 11; i++) t.ring(r.range(260, 2900), [[1, 1, r.range(0.04, 0.2)], [1.53, 0.6, 0.05]], { at: r.next() * 0.05, gain: 0.2, pan: r.range(-0.6, 0.6) });
    rattle(t, 16, 0.08, 0.8, 0.34, 900, 3600);
    for (let i = 0; i < 4; i++) t.ring(r.range(3800, 6800), COIN, { at: r.range(0.1, 0.6), gain: 0.07, pan: r.range(-0.7, 0.7) });
    return t.finish({ drive: 1.9, out: 0.25 });
  } },
  bump: { n: 3, gain: 1.00, vary: 0.08, max: 4, gap: 0.06, make: (v) => {
    const t = new Tape(0.45, { seed: 80 + v });
    thud(t, 82 + v * 8, { tau: 0.05 });
    t.noise({ dur: 0.1, d: 0.014, f: 650, q: 0.6, gain: 0.45 });
    rattle(t, 5, 0.02, 0.2, 0.18);
    return t.finish();
  } },
  scrape: { n: 2, gain: 0.46, vary: 0.08, max: 3, gap: 0.12, make: (v) => {
    const t = new Tape(0.75, { seed: 90 + v }), env = curve([[0, 0], [0.05, 1], [0.35, 0.8], [0.75, 0]]);
    const judder = (s: number) => env(s) * (0.55 + 0.45 * Math.sin(TAU * 41 * s + 2 * Math.sin(TAU * 7 * s)));
    t.noise({ dur: 0.75, env: judder, f: 1900 + v * 300, q: 4, gain: 0.6 });
    t.noise({ dur: 0.75, env: judder, f: 3100 + v * 250, q: 6, gain: 0.4 });
    t.noise({ dur: 0.75, env, f: 1200, q: 0.6, dense: 0.1, gain: 0.5 });
    return t.finish({ out: 0.1 });
  } },
  clang: { n: 3, gain: 0.68, vary: 0.07, gap: 0.12, verb: 0.16, make: (v) => {
    const t = new Tape(1.1, { seed: 235 + v });
    thud(t, 104, { tau: 0.042 });
    t.ring(185 + 32 * v, [[1, 1, 0.16], [1.46, 0.84, 0.23], [2.71, 0.77, 0.17], [5.1, 0.49, 0.12], [9.4, 0.4, 0.07]]);
    t.noise({ dur: 0.12, d: 0.015, f: 2100, gain: 1.1 });
    rattle(t, 14, 0.02, 0.34, 0.45);
    return t.finish({ drive: 1.5, out: 0.2 });
  } },
  plastic: { n: 3, gain: 0.77, vary: 0.1, gap: 0.08, verb: 0.06, make: (v) => {
    const t = new Tape(0.65, { seed: 95 + v });
    for (const [at, gain] of [[0, 1], [0.074, 0.48], [0.24, 0.42], [0.33, 0.22]]) {
      const f = t.rng.range(185, 250) + v * 50;
      t.noise({ at, dur: 0.13, d: 0.021, f, q: 3.1, gain });
      t.ring(f, [[1, 0.89, 0.03], [2.7, 0.6, 0.017], [4.4, 0.24, 0.012]], { at, gain });
      t.noise({ at, dur: 0.055, d: 0.006, f: 2800, gain: 0.52 * gain });
    }
    return t.finish({ drive: 1.15 });
  } },
  smash: { n: 3, gain: 0.93, vary: 0.07, near: 9, max: 5, gap: 0.05, verb: 0.06, make: (v) => {
    const t = new Tape(1.1, { stereo: true, seed: 100 + v }), r = t.rng;
    thud(t, 110, { gain: 0.8, tau: 0.05 });
    crack(t, 0, 1);
    for (let i = 0; i < 9; i++) crack(t, 0.02 + r.next() ** 1.7 * 0.42, r.range(0.25, 0.7));
    t.noise({ at: 0.02, dur: 0.8, d: 0.14, f: 2900, q: 0.6, dense: 0.02, gain: 0.55 });
    rattle(t, 8, 0.2, 0.8, 0.26, 420, 1500);
    return t.finish({ drive: 1.4, out: 0.2 });
  } },
  land: { n: 2, gain: 0.90, vary: 0.05, gap: 0.15, make: (v) => {
    const t = new Tape(0.75, { seed: 110 + v });
    thud(t, 68 + v * 7, { gain: 1.2, tau: 0.085 });
    t.tone({ at: 0.04, dur: 0.2, f: (s) => (820 + v * 90) * (1 - 1.6 * s) * (1 + 0.05 * Math.sin(TAU * 60 * s)), env: (s) => 0.07 * holdEnv(0.03, 0.2, 0.1)(s), table: wave([1, 0.4, 0.5, 0.2]) });
    t.noise({ dur: 0.2, d: 0.03, f: 420, q: 0.6, gain: 0.5 });
    rattle(t, 12, 0.02, 0.42, 0.3, 700, 3600);
    return t.finish({ drive: 1.2 });
  } },
  splash: { n: 2, gain: 0.69, vary: 0.06, max: 3, gap: 0.12, verb: 0.08, make: (v) => {
    const t = new Tape(1.5, { stereo: true, seed: 120 + v }), r = t.rng;
    thud(t, 74, { gain: 0.5, tau: 0.06 });
    for (const pan of [-0.6, 0.6]) {
      t.noise({ dur: 0.9, a: 0.012, d: 0.13, kind: 'lp', f: 3800, f1: 500, gain: 0.8, pan });
      t.noise({ at: 0.03, dur: 0.9, a: 0.05, d: 0.16, f: 4300, q: 0.7, dense: 0.25, gain: 0.35, pan });
    }
    for (let i = 0; i < 22; i++) bubble(t, 0.1 + r.next() ** 1.3 * 1.05, r.range(330, 1200), r.range(0.025, 0.07), r.range(0.06, 0.24), r.range(-0.7, 0.7));
    return t.finish({ drive: 0.8, out: 0.2 });
  } },
  nearMiss: { n: 2, gain: 0.57, vary: 0.08, max: 3, gap: 0.12, make: (v) => whoosh(v ? 0.9 : -0.9, 130 + v) },
  combo: { n: 1, gain: 0.52, gap: 0.02, max: 6, verb: 0.08, make: () => {
    const t = new Tape(0.7);
    marimba(t, mtof(72), { tau: 0.16 });
    t.ring(mtof(84), GLOCK, { gain: 0.24 });
    put(t, 'drum:shakerAcc', { gain: 0.25 });
    return t.finish({ out: 0.1 });
  } },
  boost: { n: 1, gain: 0.74, vary: 0.03, gap: 0.2, verb: 0.06, make: () => {
    const t = new Tape(1.15, { stereo: true, seed: 140 });
    thud(t, 60, { gain: 0.9, tau: 0.09 });
    for (const pan of [-0.6, 0.6]) {
      t.noise({ dur: 1.1, a: 0.07, d: 0.3, f: 380, f1: 3000, q: 0.9, gain: 0.75, pan });
      t.noise({ dur: 1.1, a: 0.02, d: 0.3, kind: 'hp', f: 5000, dense: 0.04, gain: 0.28, pan });
    }
    t.tone({ dur: 0.75, f: (s) => 95 * 2 ** (2.3 * smooth(s / 0.6)), env: (s) => 0.24 * holdEnv(0.05, 0.75, 0.4)(s), table: wave([1, 0.6, 0.45, 0.3, 0.2, 0.12]) });
    return t.finish({ drive: 1, out: 0.25 });
  } },
  refuel: { n: 1, gain: 0.5, vary: 0.03, gap: 0.5, make: () => {
    const t = new Tape(1.75, { seed: 150 }), r = t.rng;
    thud(t, 170, { gain: 0.35, tau: 0.02 });
    t.noise({ at: 0.05, dur: 1.45, env: (s) => holdEnv(0.12, 1.45, 0.15)(s) * (0.8 + 0.2 * Math.sin(TAU * 9 * s)), f: 700, f1: 1250, q: 1.1, gain: 0.2 });
    for (let i = 0; i < 34; i++) {
      const at = 0.1 + (i / 34) * 1.3 + r.next() * 0.03;
      bubble(t, at, (210 + 250 * at) * r.range(0.85, 1.2), r.range(0.05, 0.1), r.range(0.4, 0.85));
    }
    t.ring(1500, [[1, 0.5, 0.02], [2.3, 0.3, 0.012]], { at: 1.58 });
    thud(t, 190, { at: 1.58, gain: 0.4, tau: 0.02 });
    return t.finish({ out: 0.05 });
  } },
  repair: { n: 1, gain: 0.56, vary: 0.03, gap: 0.3, verb: 0.05, make: () => {
    const t = new Tape(1.35, { seed: 160 }), r = t.rng;
    for (const from of [0, 0.42]) {
      for (let i = 0; i < 9; i++) {
        const at = from + i * 0.029 + (i * i) * 0.0004;
        t.ring(2350 * r.range(0.98, 1.03), [[1, 0.7, 0.007], [1.7, 0.5, 0.005], [2.6, 0.3, 0.003]], { at, gain: 0.6 + 0.04 * i });
        t.noise({ at, dur: 0.01, d: 0.0015, f: 4200, gain: 0.35 });
      }
    }
    t.ring(930, TANK, { at: 0.86, gain: 0.42 }).noise({ at: 0.86, dur: 0.04, d: 0.004, f: 3000, gain: 0.5 });
    thud(t, 160, { at: 0.86, gain: 0.5, tau: 0.03 });
    return t.finish({ out: 0.15 });
  } },
  checkpoint: { n: 1, gain: 0.57, verb: 0.16, duck: [0.65, 0.4], make: () => {
    const t = new Tape(1.2, { stereo: true });
    [79, 84, 88].forEach((m, i) => {
      marimba(t, mtof(m), { at: i * 0.065, gain: 0.7, pan: -0.25 + 0.25 * i });
      t.ring(mtof(m + 12), GLOCK, { at: i * 0.065, gain: 0.2 });
    });
    drum(t, 'claps', 0.13, 0.7);
    drum(t, 'tambor', 0, 0.45);
    return t.finish({ out: 0.2 });
  } },
  countdown: { n: 1, gain: 0.73, verb: 0.1, duck: [0.5, 0.5], make: () => {
    const t = new Tape(0.8, { stereo: true });
    note(t, 'sanfona', 72, { dur: 0.16, gain: 0.5 });
    marimba(t, mtof(72), { gain: 0.5 });
    drum(t, 'surdo2', 0, 0.8);
    drum(t, 'palminha', 0, 0.6);
    return t.finish({ out: 0.1 });
  } },
  go: { n: 1, gain: 0.70, verb: 0.18, duck: [0.4, 0.9], make: () => {
    const t = new Tape(1.9, { stereo: true });
    for (const m of [72, 76, 79, 84]) note(t, 'brass', m, { dur: 0.55, rel: 0.09, gain: 0.34, pan: (m - 78) / 14 });
    note(t, 'sanfona', 84, { dur: 0.5, gain: 0.3 });
    drum(t, 'surdo', 0, 0.9);
    drum(t, 'palminha', 0, 0.7);
    drum(t, 'crash', 0, 0.4);
    drum(t, 'hey', 0.02, 0.8);
    return t.finish({ drive: 0.9, out: 0.4 });
  } },
  feather: { n: 1, gain: 0.41, verb: 0.3, duck: [0.6, 0.9], make: () => {
    const t = new Tape(2, { stereo: true, seed: 170 }), r = t.rng;
    [84, 86, 88, 91, 93, 96, 98, 100, 103, 105, 108].forEach((m, i) => t.ring(mtof(m), GLOCK, { at: i * 0.045 + r.next() * 0.008, gain: 0.5 - i * 0.025, pan: -0.7 + i * 0.14 }));
    t.noise({ dur: 1.4, a: 0.35, d: 0.3, kind: 'hp', f: 6500, gain: 0.06 });
    t.noise({ at: 0.02, dur: 0.5, env: holdEnv(0.12, 0.5, 0.3), f: 900, f1: 2400, q: 1, gain: 0.12 });
    return t.finish({ out: 0.4 });
  } },
  gasleak: { n: 1, gain: 0.34, vary: 0.05, near: 7, max: 2, gap: 0.6, make: () => {
    const t = new Tape(1.6, { seed: 180 }), env = (s: number) => (smooth(s / 0.02) * 0.65 + 0.35 * Math.exp(-s / 0.07)) * smooth((1.6 - s) / 0.5) * (0.85 + 0.15 * Math.sin(TAU * 17 * s + Math.sin(TAU * 5 * s)));
    t.noise({ dur: 1.6, env, f: 5000, q: 0.7, gain: 0.6 });
    t.noise({ dur: 1.6, env, f: 1700, q: 1.2, gain: 0.22 });
    t.noise({ dur: 1.6, env, f: 3150, q: 26, gain: 0.16 });
    return t.each((b, sr) => filt(b, sr, 'lp', 9000)).finish({ out: 0.1 });
  } },
  explosion: { n: 2, gain: 0.94, near: 26, max: 3, gap: 0.1, verb: 0.2, duck: [0.2, 1.6], make: (v) => {
    const t = new Tape(3.4, { stereo: true, seed: 190 + v }), r = t.rng;
    boom(t, 0, 1, 128, 0.42);
    boom(t, 0.09, 0.45, 90, 0.5);
    for (const pan of [-0.8, 0.8]) t.noise({ at: 0.2, dur: 3, a: 0.05, d: 0.62, kind: 'lp', f: 520, f1: 80, gain: 0.55, pan });
    for (let i = 0; i < 26; i++) {
      const at = 0.3 + r.next() * 1.7;
      t.ring(r.range(500, 3200), [[1, 1, 0.014], [1.7, 0.6, 0.009]], { at, gain: 0.14 * (1 - at / 2.4), pan: r.range(-0.9, 0.9) });
    }
    return t.finish({ drive: 2.3, out: 0.6 });
  } },
  firework: { n: 3, gain: 0.90, vary: 0.06, near: 45, max: 6, gap: 0.04, verb: 0.16, make: firework },
  crowdCheer: { n: 2, gain: 0.59, near: 30, max: 2, gap: 0.5, verb: 0.16, duck: [0.7, 1.6], make: cheer },
  crowdAww: { n: 1, gain: 0.57, near: 30, max: 1, gap: 0.8, verb: 0.16, duck: [0.65, 1.2], make: aww },
  moo: { n: 2, gain: 0.54, vary: 0.05, near: 11, max: 2, gap: 0.4, verb: 0.12, make: (v) => moo(v) },
  dog: { n: 3, gain: 0.65, vary: 0.05, near: 8, max: 3, gap: 0.2, verb: 0.05, make: bark },
  thunder: { n: 2, gain: 0.84, vary: 0.08, near: 200, max: 2, gap: 0.8, duck: [0.55, 2.2], make: (v) => {
    const t = new Tape(5.6, { stereo: true, sr: 22050, seed: 200 + v }), r = t.rng;
    for (let i = 0; i < 4; i++) t.noise({ at: r.next() * 0.22, dur: 0.4, d: r.range(0.02, 0.06), f: r.range(700, 1900), q: 0.5, gain: v ? 0.25 : 0.7, pan: r.range(-0.6, 0.6) });
    for (let i = 0; i < 11; i++) {
      const at = r.next() ** 1.3 * 2.8;
      t.noise({ at, dur: 5.6 - at, a: r.range(0.03, 0.2), d: r.range(0.25, 0.9), kind: 'lp', f: r.range(160, 420), f1: 60, gain: r.range(0.3, 0.9) * (1 - at / 4.2), pan: r.range(-0.8, 0.8) });
    }
    return t.finish({ drive: 1.6, hp: 30, out: 1 });
  } },
  phone: { n: 1, gain: 0.45, gap: 0.3, duck: [0.65, 1], make: phone },
  whistle: { n: 2, gain: 0.26, vary: 0.02, near: 14, max: 2, gap: 0.3, verb: 0.16, make: apito },
  shout: { n: 5, gain: 0.57, vary: 0.05, near: 8, max: 3, gap: 0.12, verb: 0.07, make: shout },
  trafficHorn: { n: 3, gain: 0.31, vary: 0.04, near: 9, gap: 0.32, max: 2, verb: 0.16, make: (v) => {
    const t = new Tape(0.55), reed = wave([0.6, 1, 0.7, 0.38, 0.51, 0.27, 0.16, 0.09, 0.05]);
    const toot = (at: number, dur: number) => {
      for (const f of [410, 498]) t.tone({ at, dur, f: (s) => f * (1 - 0.06 * Math.exp(-s / 0.009)), table: reed, env: holdEnv(0.008, dur, 0.042) });
    };
    toot(0, [0.17, 0.32, 0.13][v]);
    if (v === 2) toot(0.19, 0.22);
    return t.finish({ drive: 1.4 });
  } },
  cycleBell: { n: 2, gain: 0.32, vary: 0.04, near: 6, gap: 0.4, verb: 0.12, make: (v) => {
    const t = new Tape(1.4);
    for (const at of [0, 0.11 + 0.04 * v]) {
      t.ring(1350 + v * 110, [[1, 1, 0.23], [1.008, 0.62, 0.21], [2.51, 0.48, 0.12], [4.36, 0.23, 0.046]], { at });
      t.noise({ at, dur: 0.035, d: 0.004, f: 3500, gain: 0.34 });
    }
    return t.finish({ hp: 300, out: 0.18 });
  } },
  boatHorn: { n: 1, gain: 0.86, vary: 0.02, near: 60, max: 2, gap: 1, verb: 0.35, make: boatHorn },
  bell: { n: 1, gain: 0.84, near: 60, max: 4, gap: 0.3, verb: 0.3, make: cathedral },
};

/** The five-note horn riff, in the key every track shares. */
export function toadaRiff(): Baked {
  const t = new Tape(1.55, { stereo: true }), s = 0.115;
  fanfare(t, s, 0, '67:1 72:1 76:2 74:1 79:5', 0.55, [-5]);
  put(t, 'strum:60.64.67.72:d', { at: 2 * s, gain: 0.35 });
  put(t, 'strum:62.67.71.74:d', { at: 5 * s, gain: 0.4 });
  for (const k of [0, 2, 5]) drum(t, 'tambor', k * s, 0.6);
  drum(t, 'palminha', 5 * s, 0.6);
  return t.finish({ drive: 1, out: 0.25 });
}
