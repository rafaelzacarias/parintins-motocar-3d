/** Everything with a throat (people, oxen, dogs, birds, frogs) plus the big resonant bodies: ship's horn and cathedral bell. */
import { crowd, curve, filt, holdEnv, normalise, peak, pluckEnv, smooth, Tape, TAU, voice, wave, type Baked, type Vowel } from './dsp';
import type { Rng } from '../core/rng';

/** "Ei!" from a man, a woman, a kid, an old man and a teenager. */
export function shout(v: number): Baked {
  const [f, size] = [[205, 1], [340, 1.17], [430, 1.36], [160, 0.94], [285, 1.1]][v % 5];
  const t = new Tape(0.6, { sr: 32000, seed: 400 + v }), len = 0.5;
  t.add(voice(t.sr, t.rng, {
    dur: len, f0: (s) => f * (0.88 + 0.34 * Math.sin(Math.PI * Math.min(1, s / 0.3)) ** 1.2 - 0.12 * smooth((s - 0.3) / 0.2)),
    say: [[0, 'E'], [0.07, 'e'], [0.2, 'e'], [0.36, 'i']], env: (s) => smooth(s / 0.014) * smooth((len - s) / 0.26), size, breath: 0.1, edge: 9000, rough: 0.022,
  }));
  return t.each((b, sr) => peak(b, sr, 2500, 0.8, 1.1)).finish({ hp: 110, drive: 1.1, out: 0.08 });
}

/** The ox. `horn` is the cartoon version bolted onto the motocar. */
export function moo(v: number, horn = false): Baked {
  const len = horn ? 1.7 : 2.4, k = horn ? 1 : v ? 0.84 : 1;
  const f0 = horn
    ? curve([[0, 105], [0.22, 140], [0.55, 214], [0.85, 226], [1.35, 150], [1.7, 96]])
    : curve([[0, 88 * k], [0.35, 124 * k], [0.95, 146 * k], [1.7, 122 * k], [2.4, 78 * k]]);
  const say: [number, Vowel][] = horn
    ? [[0, 'm'], [0.14, 'm'], [0.36, 'u'], [0.75, 'O'], [1.2, 'o'], [1.6, 'm']]
    : [[0, 'm'], [0.28, 'm'], [0.6, 'u'], [1.1, 'O'], [1.8, 'u'], [2.3, 'm']];
  const env = (s: number) => smooth(s / 0.12) * smooth((len - s) / (len * 0.35)) * (0.7 + 0.3 * smooth((s - 0.2) / 0.4));
  const t = new Tape(len + 0.05, { sr: 32000, seed: 410 + v });
  const main = voice(t.sr, t.rng, { dur: len, f0: (s) => f0(s) * (1 + 0.012 * Math.sin(TAU * 5.3 * s)), say, env, size: 0.74, breath: 0.09, edge: horn ? 3000 : 2200, rough: 0.028 });
  const growl = voice(t.sr, t.rng, { dur: len, f0: (s) => f0(s) / 2, say, env, size: 0.72, breath: 0.2, edge: 1800, rough: 0.08 });
  normalise([main], 1);
  normalise([growl], 1);
  t.add(main).add(growl, { gain: 0.3 });
  return t.each((b, sr) => peak(b, sr, 850, 1, 0.9)).finish({ hp: 60, drive: 1.5, out: 0.1 });
}

export function bark(v: number): Baked {
  const [f, size, times] = ([[300, 1.02, [0, 0.29]], [470, 1.4, [0, 0.24, 0.62]], [760, 1.85, [0, 0.17, 0.34, 0.6]]] as const)[v % 3];
  const t = new Tape(1, { sr: 32000, seed: 420 + v });
  times.forEach((at, i) => {
    const k = 1 - 0.05 * i, w = voice(t.sr, t.rng, {
      dur: 0.2, f0: (s) => f * k * (0.72 + 0.62 * Math.sin(Math.PI * Math.min(1, s / 0.15)) ** 0.8), say: [[0, 'a'], [0.05, 'a'], [0.17, 'O']],
      env: (s) => smooth(s / 0.007) * Math.exp(-Math.max(0, s - 0.055) / 0.036), size, breath: 0.5, edge: 5200, rough: 0.13,
    });
    normalise([w], 1);
    t.add(w, { at, gain: 1 - 0.12 * i });
    t.noise({ at, dur: 0.1, d: 0.018, f: 1500 * size ** 0.5, q: 0.8, gain: 0.22 });
  });
  return t.finish({ hp: 130, drive: 1.4, out: 0.1 });
}

export function cheer(v: number): Baked {
  const t = new Tape(4, { sr: 24000, stereo: true, seed: 430 + v });
  crowd(t, {
    n: 28, dur: 3.8, width: 0.95, breath: 0.16, edge: 6500, rough: 0.03,
    f0: (r, fem) => {
      const f = (fem ? 410 : 235) * r.range(0.85, 1.28), up = r.range(0.12, 0.5), wob = r.range(3, 6), d = r.range(0.004, 0.013), drop = r.range(0.15, 0.32);
      return (s) => f * (0.8 + 0.2 * smooth(s / up)) * (1 - drop * smooth((s - 1.1) / 2.3)) * (1 + d * Math.sin(TAU * wob * s));
    },
    say: (r) => (r.chance(0.55) ? [[0, 'e'], [0.4, 'E'], [2.4, 'a']] : [[0, 'u'], [0.35, 'O'], [1.1, 'a']]),
    env: (r) => {
      const a = r.range(0.05, 0.4), l = r.range(1.5, 3.7);
      return (s) => smooth(s / a) * smooth((l - s) / (l * 0.55));
    },
  });
  normalise(t.ch, 1);
  const swell = curve([[0, 0], [0.3, 1], [1.5, 0.85], [3.9, 0]]);
  for (const pan of [-0.8, 0.8]) for (const [f, g] of [[620, 0.3], [1250, 0.26], [2500, 0.15]]) t.noise({ dur: 3.95, env: swell, f, q: 1.1, gain: g, pan });
  const r = t.rng;
  for (let i = 0; i < 95; i++) {
    const at = 0.15 + r.next() * 3.3;
    t.noise({ at, dur: 0.05, d: 0.006, f: r.range(950, 1900), q: 1.2, gain: 0.32 * swell(at) * r.range(0.3, 1), pan: r.range(-0.95, 0.95) });
  }
  for (let i = 0; i < 3; i++) {
    const at = 0.35 + r.next() * 1.8, a = r.range(1700, 2100), b = r.range(2900, 3500);
    t.tone({ at, dur: 0.55, f: curve([[0, a], [0.2, b], [0.36, b * 0.95], [0.55, a]]), env: holdEnv(0.04, 0.55, 0.2), gain: 0.11, pan: r.range(-0.8, 0.8) });
  }
  return t.finish({ hp: 130, drive: 0.9, out: 0.5 });
}

export function aww(): Baked {
  const t = new Tape(2.1, { sr: 24000, stereo: true, seed: 440 });
  crowd(t, {
    n: 22, dur: 2, width: 0.95, breath: 0.12, edge: 2500, rough: 0.02,
    f0: (r, fem) => {
      const f = (fem ? 345 : 195) * r.range(0.9, 1.12), late = r.next() * 0.12;
      return (s) => f * (1.1 - 0.36 * smooth((s - late) / 1.5));
    },
    say: () => [[0, 'a'], [0.25, 'O'], [1.1, 'O'], [1.9, 'o']],
    env: (r) => {
      const a = r.range(0.09, 0.22), l = r.range(1.3, 1.95);
      return (s) => smooth(s / a) * smooth((l - s) / (l * 0.6));
    },
  });
  normalise(t.ch, 1);
  for (const pan of [-0.7, 0.7]) t.noise({ dur: 2, env: curve([[0, 0], [0.2, 1], [2, 0]]), f: 700, q: 1.2, gain: 0.16, pan });
  return t.finish({ hp: 120, out: 0.3 });
}

/** Reed-like partials for ship's horns: bright enough to cut through on small speakers. */
export const HORN_REED = wave([1, 0.85, 0.75, 0.6, 0.55, 0.42, 0.36, 0.27, 0.22, 0.16, 0.12, 0.09, 0.07, 0.05]);

export function boatHorn(): Baked {
  const t = new Tape(4.2, { sr: 32000, stereo: true, seed: 450 }), len = 2.7;
  const one = (at: number, gain: number, width: number) => {
    [98, 123.5, 147].forEach((f, i) => t.tone({ at, dur: len, f: (s) => f * (1 - 0.05 * Math.exp(-s / 0.1)) * (1 + 0.0015 * Math.sin(TAU * 3.1 * s + i)), table: HORN_REED, env: (s) => smooth(s / 0.24) * smooth((len - s) / 0.45), gain: gain * (1 - i * 0.12), pan: (i - 1) * width }));
  };
  one(0, 0.5, 0.35);
  t.each((b, sr) => filt(b, sr, 'lp', 1700));
  one(0.62, 0.05, 0.9);
  t.noise({ dur: len, env: (s) => 0.05 * smooth(s / 0.1) * smooth((len - s) / 0.4), f: 1500, q: 0.6 });
  return t.each((b, sr) => peak(b, sr, 420, 0.9, 0.7)).finish({ drive: 1.1, hp: 45, out: 0.6 });
}

/** One stroke of the cathedral bell: hum, prime, minor tierce, quint, nominal and the partials that shimmer above. */
export function cathedral(): Baked {
  const t = new Tape(6, { sr: 32000, stereo: true, seed: 460 });
  const modes = [[0.5, 0.5, 2.3], [1, 0.75, 1.7], [1.19, 0.75, 1.25], [1.5, 0.35, 0.95], [2, 1, 1.05], [2.51, 0.4, 0.7], [2.67, 0.35, 0.6], [3.01, 0.5, 0.5], [4.16, 0.4, 0.36], [5.43, 0.28, 0.24], [6.8, 0.2, 0.16], [8.2, 0.12, 0.1]] as const;
  t.ring(262, modes, { pan: -0.3 }).ring(262.7, modes, { pan: 0.35, gain: 0.8 });
  t.noise({ dur: 0.06, d: 0.007, f: 2300, q: 0.6, gain: 0.7 });
  return t.finish({ hp: 60, out: 1.2 });
}

// ---------------------------------------------------------------- wildlife

type Chirp = [at: number, dur: number, f0: number, f1: number, gain?: number];

/** Whistled phrase: each chirp glides between two pitches. */
function whistled(list: Chirp[], o: { seed: number; len: number; bend?: number; rich?: number; trill?: [number, number] }): Baked {
  const t = new Tape(o.len, { sr: 32000, seed: o.seed }), table = wave([1, 0.18 + (o.rich ?? 0), 0.05 + (o.rich ?? 0) * 0.6, (o.rich ?? 0) * 0.4]);
  const echo = (delay: number, gain: number) => {
    for (const [at, dur, f0, f1, g] of list) {
      const [rate, depth] = o.trill ?? [0, 0];
      t.tone({ at: at + delay, dur, table, f: (s) => (f0 + (f1 - f0) * smooth(s / dur) + (o.bend ?? 0) * f0 * Math.sin((Math.PI * s) / dur)) * (1 + depth * Math.sin(TAU * rate * s)), env: (s) => Math.sin(Math.PI * Math.min(1, s / dur)) ** 0.6, gain: gain * (g ?? 1) });
    }
  };
  echo(0, 1);
  echo(0.19, 0.12);
  return t.finish({ hp: 300, out: 0.1 });
}

function thrush(r: Rng): Chirp[] {
  const out: Chirp[] = [], scale = [1750, 1960, 2200, 2340, 2620, 2940];
  let at = 0;
  for (let i = 0; i < 8; i++) {
    const d = r.range(0.09, 0.2), f = r.pick(scale);
    out.push([at, d, f, f * r.range(0.86, 1.18), r.range(0.6, 1)]);
    at += d + r.range(0.03, 0.12);
  }
  return out;
}

export const BIRDS = 8;

/** Kiskadee, thrush, trill, falling whistle, finch, tinamou, screaming piha and oropendola. */
export function bird(k: number): Baked {
  switch (k) {
    case 0: return whistled([[0, 0.13, 2350, 2850], [0.17, 0.09, 2700, 2650, 0.8], [0.29, 0.36, 3500, 2450]], { seed: 470, len: 1, rich: 0.2, bend: 0.05 });
    case 1: return whistled(thrush(new Tape(0.01, { seed: 471 }).rng), { seed: 471, len: 2.3 });
    case 2: return whistled([[0, 0.95, 4900, 5500]], { seed: 472, len: 1.2, trill: [24, 0.05] });
    case 3: return whistled([[0, 0.42, 3900, 2300], [0.62, 0.5, 3950, 2200, 0.85]], { seed: 473, len: 1.4 });
    case 4: return whistled(Array.from({ length: 9 }, (_, i): Chirp => [i * 0.085, 0.045, 3400 + (i % 3) * 300, 4900, 0.6 + 0.4 * Math.sin(i)]), { seed: 474, len: 1.1 });
    case 5: return whistled([[0, 0.42, 1320, 1340], [0.6, 0.3, 1660, 1680, 0.9], [1, 0.62, 1480, 1420, 0.8]], { seed: 475, len: 1.95 });
    case 6: return whistled([[0, 0.12, 1700, 2500, 0.6], [0.2, 0.12, 1750, 2650, 0.7], [0.4, 0.52, 3200, 1350]], { seed: 476, len: 1.3, rich: 0.3 });
    default: return whistled(Array.from({ length: 11 }, (_, i): Chirp => [i * 0.06, 0.07, 1500 - i * 70, 800 - i * 20, 0.7 + 0.03 * i]).concat([[0.72, 0.5, 620, 1500, 1]]), { seed: 477, len: 1.5, rich: 0.15 });
  }
}

/** Raucous macaw: a rough scream pushed through a small throat. */
export function macaw(v: number): Baked {
  const t = new Tape(1.5, { sr: 32000, seed: 480 + v }), n = 2 + v;
  for (let i = 0; i < n; i++) {
    const at = i * 0.44, f = (640 + 90 * v) * t.rng.range(0.94, 1.08), w = voice(t.sr, t.rng, {
      dur: 0.36, f0: (s) => f * (0.8 + 0.35 * Math.sin(Math.PI * Math.min(1, s / 0.3))), say: [[0, 'E'], [0.12, 'a'], [0.34, 'O']], env: (s) => smooth(s / 0.02) * smooth((0.36 - s) / 0.16), size: 1.65, breath: 0.7, edge: 6500, rough: 0.24,
    });
    normalise([w], 1);
    t.add(w, { at, gain: 1 - 0.15 * i });
  }
  return t.finish({ hp: 400, drive: 1.8, out: 0.1 });
}

/** 0 croak, 1 glassy "poc", 2 bullfrog. */
export function frog(k: number): Baked {
  const t = new Tape(k === 2 ? 0.7 : 0.55, { sr: 24000, seed: 490 + k });
  if (k === 0) t.tone({ dur: 0.42, f: (s) => 780 + 260 * s, table: wave([1, 0.5, 0.3, 0.2]), env: (s) => holdEnv(0.03, 0.42, 0.1)(s) * Math.max(0, Math.sin(TAU * 44 * s)) ** 2 });
  else if (k === 1) t.tone({ dur: 0.3, f: (s) => 1750 + 260 * Math.exp(-s / 0.012), env: pluckEnv(0.003, 0.045) });
  else t.tone({ dur: 0.6, f: (s) => 128 + 70 * Math.sin(Math.PI * Math.min(1, s / 0.55)), table: wave([0.6, 1, 0.7, 0.5, 0.25]), env: holdEnv(0.07, 0.6, 0.3) });
  return t.finish({ hp: 70, out: 0.08 });
}
