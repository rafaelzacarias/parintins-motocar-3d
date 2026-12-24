/**
 * Every instrument of the band as offline recipes. Sample ids are self-describing, so the song compiler can ask for
 * exactly what a tune needs:
 *
 *   drum:<name>            one-shot percussion
 *   <inst>:<midi>          a note of a melodic instrument (played back within +-1.5 semitones of its root)
 *   strum:<midi.midi..>:d  a whole charango chord, down or up stroke; strum:x is the muted chop
 *   pad:<midi.midi..>      a looping accordion / keyboard chord
 */
import { Rng } from '../core/rng';
import { filt, holdEnv, impulse, mtof, normalise, peak, pluck, pluckEnv, smooth, Svf, Tape, TAU, voice, wave, type Baked, type Vowel } from './dsp';

export type Recipe = () => Baked;

const seedOf = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

// ---------------------------------------------------------------- percussion

/** Skin drum: a tone that drops onto its pitch, membrane modes, and the thud of the beater. */
function skin(f: number, o: { len: number; tau: number; bend: number; click: number; drive: number; seed: number; slap?: number }): Baked {
  const t = new Tape(o.len, { seed: o.seed });
  t.tone({ dur: o.len, f: (s) => f * (1 + o.bend * Math.exp(-s / 0.016)), env: pluckEnv(0.0015, o.tau) });
  t.ring(f, [[1.59, 0.5, o.tau * 0.5], [2.14, 0.4, o.tau * 0.36], [2.65, 0.3, o.tau * 0.28], [3.16, 0.24, o.tau * 0.2], [4.2, 0.16, o.tau * 0.13]]);
  t.noise({ dur: 0.05, d: 0.006, f: 500 + f * 3, q: 0.6, gain: o.click });
  t.noise({ dur: 0.1, d: 0.02, f: 330 + f, q: 0.9, gain: o.click * 0.7 });
  if (o.slap) t.noise({ dur: 0.08, d: 0.014, f: 2600, q: 0.8, gain: o.slap });
  return t.finish({ drive: o.drive, out: 0.05, peak: 0.95 });
}

function snare(o: { seed: number; len: number; tone: number; wires: number; tau: number; f: number }): Baked {
  const t = new Tape(o.len, { seed: o.seed });
  t.ring(o.f, [[1, o.tone, 0.045], [1.62, o.tone * 0.7, 0.032], [2.4, o.tone * 0.4, 0.02]]);
  t.noise({ dur: 0.02, d: 0.004, f: 2400, q: 0.7, gain: 0.7 });
  t.noise({ at: 0.0015, dur: o.len, a: 0.002, d: o.tau, f: 3300, q: 0.55, gain: o.wires });
  t.noise({ at: 0.001, dur: o.len, a: 0.001, d: o.tau * 0.6, f: 5600, q: 0.9, gain: o.wires * 0.4 });
  return t.each((b, sr) => filt(b, sr, 'lp', 8500)).finish({ drive: 1.3, out: 0.03 });
}

/** A group of players clapping wooden boards, never quite together. */
function clappers(n: number, spread: number, seed: number, f = 1180): Baked {
  const t = new Tape(0.22, { seed, stereo: true });
  for (let i = 0; i < n; i++) {
    const at = i === 0 ? 0 : t.rng.next() * spread, k = f * t.rng.range(0.88, 1.14), pan = t.rng.range(-0.7, 0.7), gain = t.rng.range(0.5, 1);
    t.ring(k, [[1, 1, 0.017], [1.78, 0.75, 0.011], [2.74, 0.5, 0.008], [0.52, 0.35, 0.02]], { at, pan, gain });
    t.noise({ at, dur: 0.02, d: 0.003, f: 3200, q: 0.6, gain: gain * 0.7, pan });
  }
  return t.finish({ drive: 1, out: 0.03 });
}

function handclaps(n: number, seed: number): Baked {
  const t = new Tape(0.32, { seed, stereo: true });
  for (let i = 0; i < n; i++) {
    const at = t.rng.next() * 0.026, pan = t.rng.range(-0.9, 0.9);
    t.noise({ at, dur: 0.05, d: 0.006, f: t.rng.range(950, 1700), q: 1.3, gain: 0.6, pan });
    t.noise({ at: at + 0.002, dur: 0.2, d: 0.035, f: 1500, q: 0.7, gain: 0.14, pan });
  }
  return t.finish({ drive: 1, out: 0.05 });
}

const cymbal = (len: number, tau: number, seed: number): Baked => {
  const t = new Tape(len, { seed, stereo: true });
  for (let i = 0; i < 26; i++) t.ring(t.rng.range(2300, 9800), [[1, 0.16, tau * t.rng.range(0.4, 1)]], { pan: t.rng.range(-0.8, 0.8) });
  for (const pan of [-0.7, 0.7]) {
    t.noise({ dur: len, a: 0.002, d: tau * 0.7, kind: 'hp', f: 4200, gain: 0.34, pan });
    t.noise({ dur: 0.3, d: 0.05, f: 3000, q: 0.5, gain: 0.3, pan });
  }
  return t.each((b, sr) => filt(b, sr, 'lp', 10500)).finish({ out: 0.25 });
};

/** A crowd of festival fans shouting one syllable. */
export function shoutCrowd(say: readonly (readonly [number, Vowel])[], len: number, n: number, seed: number, base = 200): Baked {
  const t = new Tape(len, { seed, stereo: true, sr: 32000 });
  for (let i = 0; i < n; i++) {
    const r = t.rng, fem = r.chance(0.4), f = (fem ? base * 1.55 : base) * r.range(0.86, 1.16), late = r.next() * 0.035;
    const v = voice(t.sr, r, {
      dur: len - late, f0: (s) => f * (0.86 + 0.2 * smooth(s / 0.07) - 0.22 * smooth((s - 0.1) / (len - 0.1))), say, env: holdEnv(0.022, len - late, len * 0.6),
      size: fem ? 1.16 : 1, breath: 0.16, edge: 7000, rough: 0.03,
    });
    normalise([v], 1);
    t.add(v, { at: late, gain: r.range(0.6, 1), pan: r.range(-0.9, 0.9) });
  }
  return t.finish({ hp: 120, drive: 0.8, out: 0.05 });
}

/** Skins are tuned to A, E, B and G, which every tune contains. */
const DRUMS: Record<string, Recipe> = {
  surdo: () => skin(55, { len: 0.95, tau: 0.22, bend: 0.8, click: 0.6, drive: 2.4, seed: 1 }),
  surdo2: () => skin(82.4, { len: 0.7, tau: 0.15, bend: 0.7, click: 0.55, drive: 2, seed: 2 }),
  tambor: () => skin(110, { len: 0.5, tau: 0.1, bend: 0.5, click: 0.6, drive: 1.6, seed: 3, slap: 0.22 }),
  tamborSlap: () => skin(164.8, { len: 0.32, tau: 0.055, bend: 0.4, click: 0.6, drive: 1.4, seed: 4, slap: 0.75 }),
  repique: () => skin(246.9, { len: 0.36, tau: 0.075, bend: 0.22, click: 0.45, drive: 1.2, seed: 5, slap: 0.3 }),
  repiqueHi: () => skin(329.6, { len: 0.3, tau: 0.06, bend: 0.2, click: 0.45, drive: 1.2, seed: 6, slap: 0.35 }),
  caixa: () => snare({ seed: 7, len: 0.26, tone: 0.5, wires: 0.55, tau: 0.06, f: 196 }),
  caixa2: () => snare({ seed: 8, len: 0.24, tone: 0.42, wires: 0.6, tau: 0.052, f: 196 }),
  ghost: () => snare({ seed: 9, len: 0.13, tone: 0.3, wires: 0.45, tau: 0.024, f: 220 }),
  palminha: () => clappers(5, 0.012, 10),
  palminha2: () => clappers(6, 0.016, 11, 1120),
  claps: () => handclaps(16, 12),
  shaker: () => {
    const t = new Tape(0.12, { seed: 13 });
    t.noise({ dur: 0.12, env: (s) => smooth(s / 0.018) * Math.exp(-Math.max(0, s - 0.018) / 0.019), f: 6300, q: 0.9, gain: 0.5 });
    return t.each((b, sr) => filt(b, sr, 'lp', 9500)).finish({ hp: 1500, out: 0.02 });
  },
  shakerAcc: () => {
    const t = new Tape(0.15, { seed: 14 });
    t.noise({ dur: 0.15, env: (s) => smooth(s / 0.008) * Math.exp(-Math.max(0, s - 0.008) / 0.03), f: 5400, q: 0.8, gain: 0.5 });
    return t.each((b, sr) => filt(b, sr, 'lp', 9500)).finish({ hp: 1500, out: 0.02 });
  },
  rocar: () => {
    const t = new Tape(0.3, { seed: 15, stereo: true });
    for (let k = 0; k < 14; k++) t.ring(t.rng.range(5200, 11500), [[1, 0.3, t.rng.range(0.015, 0.05)]], { at: t.rng.next() * 0.02, pan: t.rng.range(-0.6, 0.6) });
    t.noise({ dur: 0.1, a: 0.004, d: 0.02, kind: 'hp', f: 7000, gain: 0.3 });
    return t.finish({ out: 0.05 });
  },
  crash: () => cymbal(2.4, 0.75, 16),
  block: () => {
    const t = new Tape(0.16, { seed: 17 });
    t.ring(820, [[1, 1, 0.026], [1.52, 0.5, 0.014], [2.9, 0.25, 0.007]]).noise({ dur: 0.01, d: 0.002, f: 2500, gain: 0.3 });
    return t.finish();
  },
  hey: () => shoutCrowd([[0, 'E'], [0.1, 'e'], [0.24, 'i']], 0.42, 14, 18),
  /** Rising noise that leads into a new section. */
  swell: () => {
    const t = new Tape(1.6, { seed: 19, stereo: true });
    for (const pan of [-0.8, 0.8]) t.noise({ dur: 1.6, env: (s) => (s / 1.6) ** 2.6, f: 900, f1: 5200, q: 0.8, gain: 0.6, pan });
    return t.each((b, sr) => filt(b, sr, 'lp', 8000)).finish({ in: 0.05, out: 0.03 });
  },
};

// ---------------------------------------------------------------- melodic instruments

const REED = wave([1, 0.62, 0.72, 0.4, 0.46, 0.3, 0.3, 0.2, 0.2, 0.13, 0.12, 0.08, 0.08, 0.05, 0.05, 0.03]);
const REED_HI = wave([1, 0.55, 0.5, 0.28, 0.24, 0.14, 0.1, 0.06]);

/** Bamboo flute: near-sine tone inside a cloud of pitched breath, late vibrato, a small chiff. */
function flute(m: number): Baked {
  const f = mtof(m), len = 2.5, t = new Tape(len, { seed: 100 + m, sr: 32000 });
  const vib = (s: number) => 1 + 0.0062 * smooth((s - 0.22) / 0.5) * Math.sin(TAU * 5.1 * s + 0.6) - 0.022 * Math.exp(-s / 0.022);
  const swell = (s: number) => (1 + 0.1 * smooth((s - 0.25) / 0.5) * Math.sin(TAU * 5.1 * s)) * smooth(s / 0.045);
  const b = m > 84 ? 0.6 : 1;
  t.tone({ dur: len, f: (s) => f * vib(s), env: (s) => 0.75 * swell(s) });
  t.tone({ dur: len, f: (s) => 2 * f * vib(s), env: (s) => 0.3 * b * swell(s) * (1 + 0.8 * Math.exp(-s / 0.05)) });
  t.tone({ dur: len, f: (s) => 3 * f * vib(s), env: (s) => 0.16 * b * swell(s) * (1 + 1.6 * Math.exp(-s / 0.04)) });
  t.tone({ dur: len, f: (s) => 4 * f * vib(s), env: (s) => 0.05 * b * swell(s) });
  t.noise({ dur: len, env: (s) => 0.13 * swell(s) + 0.22 * Math.exp(-s / 0.03) * smooth(s / 0.004), f, q: 9 });
  t.noise({ dur: len, env: (s) => 0.05 * swell(s) + 0.13 * Math.exp(-s / 0.022) * smooth(s / 0.004), f: Math.min(9000, f * 3.1), q: 1.4 });
  return t.finish({ hp: 120, out: 0.12 });
}

/** Sanfona: two reeds a few cents apart per note, bellows breathing. */
function accordion(m: number): Baked {
  const f = mtof(m), len = 2.5, t = new Tape(len, { seed: 200 + m, sr: 32000 });
  const table = m > 78 ? REED_HI : REED, env = (s: number) => smooth(s / 0.035) * (1 + 0.05 * Math.sin(TAU * 4.6 * s));
  for (const [cents, gain] of [[-6, 0.5], [7, 0.5], [1200, 0.12]]) {
    t.tone({ dur: len, f: f * 2 ** (cents / 1200), table: cents === 1200 ? REED_HI : table, env, gain });
  }
  t.noise({ dur: 0.03, d: 0.005, f: 1900, gain: 0.05 });
  return t.each((b, sr) => {
    peak(b, sr, 950, 0.8, 0.5);
    filt(b, sr, 'lp', 4300, 0.6);
  }).finish({ hp: 110, out: 0.12 });
}

/** Three detuned horns whose brightness follows how hard they are blown. */
function brass(m: number): Baked {
  const f = mtof(m), len = 1.9, sr = 32000, t = new Tape(len, { seed: 300 + m, sr });
  for (let k = 0; k < 3; k++) {
    const r = t.rng, det = 1 + [-0.0032, 0.0008, 0.0036][k], late = k * 0.006 + r.next() * 0.004;
    const b = new Float32Array(Math.round((len - late) * sr)), lp = new Svf(sr, 800, 0.8), lp2 = new Svf(sr, 3000, 0.6);
    let ph = r.next();
    const rate = r.range(4.9, 5.7), phase = r.next() * TAU;
    for (let i = 0; i < b.length; i++) {
      const s = i / sr;
      const inc = (f * det * (1 - 0.035 * Math.exp(-s / 0.026) + 0.0045 * smooth((s - 0.35) / 0.4) * Math.sin(TAU * rate * s + phase))) / sr;
      ph += inc;
      if (ph >= 1) ph -= 1;
      let v = 2 * ph - 1;
      if (ph < inc) v += (ph / inc - 1) ** 2;
      else if (ph > 1 - inc) v -= ((ph - 1) / inc + 1) ** 2;
      if ((i & 15) === 0) {
        const blow = smooth(s / 0.05) * (0.74 + 0.26 * Math.exp(-s / 0.16));
        lp.set(Math.min(9000, f * (1 + 7 * blow ** 1.6) + 900 * blow), 0.8);
        lp2.set(Math.min(9500, 2600 + f * 6 * blow), 0.6);
      }
      lp.run(v);
      lp2.run(lp.lp);
      b[i] = lp2.lp * smooth(s / 0.026) * (0.8 + 0.2 * Math.exp(-s / 0.12));
    }
    t.add(b, { at: late, gain: 0.4 });
  }
  return t.each((b) => peak(b, sr, 1500, 0.8, 0.6)).finish({ hp: 110, drive: 0.9, out: 0.1 });
}

/** Round electric bass: harmonics that die quicker the higher they are. */
function bass(m: number): Baked {
  const f = mtof(m), t = new Tape(1.5, { seed: 400 + m, sr: 22050 });
  t.ring(f, [1, 0.72, 0.46, 0.3, 0.17, 0.12, 0.07, 0.04].map((a, i) => [i + 1, a, 0.62 / (1 + 0.55 * i)] as const));
  t.noise({ dur: 0.03, d: 0.006, f: 900, q: 0.8, gain: 0.16 });
  return t.finish({ drive: 2, in: 0.003, out: 0.15 });
}

/** Nylon-string guitar. */
function violao(m: number): Baked {
  const sr = 32000, r = new Rng(500 + m), t = new Tape(2, { sr });
  t.add(pluck(sr, r, mtof(m), { dur: 2, bright: 0.34, t60: 2.7, pos: 0.26 }));
  t.each((b) => {
    peak(b, sr, 190, 1.6, 0.6);
    peak(b, sr, 420, 1.4, 0.35);
  });
  return t.finish({ hp: 60, drive: 2.4, in: 0.0015, out: 0.3 });
}

/** Charango / cavaquinho course: two strings a hair apart. */
function charangoString(sr: number, r: Rng, f: number, dur: number, bright: number, t60: number): Float32Array {
  const a = pluck(sr, r, f * 1.0013, { dur, bright, t60, pos: 0.2 }), b = pluck(sr, r, f * 0.9987, { dur, bright, t60, pos: 0.2 });
  for (let i = 0; i < a.length; i++) a[i] += b[i];
  return a;
}

const charangoBody = (b: Float32Array, sr: number) => {
  peak(b, sr, 520, 1.6, 0.5);
  peak(b, sr, 1150, 1.3, 0.4);
};

function charango(m: number): Baked {
  const sr = 32000, t = new Tape(1.2, { sr });
  t.add(charangoString(sr, new Rng(600 + m), mtof(m), 1.2, 0.62, 1.5));
  return t.each(charangoBody).finish({ hp: 150, drive: 2.6, in: 0.001, out: 0.25 });
}

function strum(notes: number[], stroke: string): Baked {
  const sr = 32000, mute = stroke === 'x', len = mute ? 0.16 : 1.15, r = new Rng(700 + notes[0] + (stroke === 'u' ? 50 : 0));
  const t = new Tape(len, { sr, seed: 7 });
  const order = stroke === 'u' ? [...notes].reverse() : notes;
  order.forEach((m, i) => {
    const at = i * (mute ? 0.004 : stroke === 'u' ? 0.008 : 0.011);
    t.add(charangoString(sr, r, mtof(m), len - at, stroke === 'u' ? 0.72 : 0.6, mute ? 0.06 : 1.05), { at, gain: 0.5 - i * 0.03 });
    t.noise({ at, dur: 0.012, d: 0.002, f: 3800, gain: 0.05 });
  });
  return t.each(charangoBody).finish({ hp: 170, drive: 2.4, in: 0.001, out: mute ? 0.04 : 0.25 });
}

/** Marimba bar: tuned fundamental, fourth-harmonic overtone, wooden knock. */
export function marimba(t: Tape, f: number, o: { at?: number; gain?: number; pan?: number; tau?: number } = {}) {
  const tau = o.tau ?? 0.2 * (440 / f) ** 0.35;
  t.ring(f, [[1, 1, tau], [3.98, 0.28, tau * 0.28], [9.6, 0.1, tau * 0.09]], o);
  t.noise({ at: o.at, dur: 0.012, d: 0.0025, f: 1500 + f, q: 0.8, gain: 0.16 * (o.gain ?? 1), pan: o.pan });
}

/** Half a dozen singers holding one vowel. */
function choir(m: number, vowel: Vowel): Baked {
  const sr = 24000, len = 2.3, t = new Tape(len, { sr, stereo: true, seed: 800 + m + vowel.charCodeAt(0) });
  const from: Vowel = vowel === 'o' ? 'u' : vowel === 'e' ? 'i' : 'O';
  for (let i = 0; i < 7; i++) {
    const r = t.rng, female = m >= 62 ? i < 5 : i < 1;
    const f = mtof(m) * 2 ** (r.range(-13, 13) / 1200), rate = r.range(4.7, 6.1), phase = r.next() * TAU, late = r.next() * 0.028, depth = r.range(0.004, 0.0095);
    const v = voice(sr, r, {
      dur: len - late,
      f0: (s) => f * (1 - 0.045 * Math.exp(-s / 0.035) + depth * smooth((s - 0.2) / 0.5) * Math.sin(TAU * rate * s + phase)),
      say: [[0, from], [0.09 + r.next() * 0.03, vowel]], env: (s) => smooth(s / 0.055), size: (female ? 1.15 : 1) * r.range(0.96, 1.05),
      breath: 0.08, edge: 2800, rough: 0.01,
    });
    normalise([v], 1);
    t.add(v, { at: late, gain: r.range(0.75, 1) * 0.4, pan: -0.85 + (1.7 * i) / 6 });
  }
  return t.each((b) => peak(b, sr, 2700, 1.1, 1.6)).finish({ hp: 100, out: 0.15 });
}

/** Sustained chord as a perfect loop: every reed completes a whole number of cycles in the buffer. */
function pad(notes: number[]): Baked {
  const sr = 22050, len = 2, t = new Tape(len, { sr, stereo: true, seed: 900 + notes[0] });
  for (const m of notes) {
    const f = mtof(m), amps: number[] = [];
    for (let h = 1; h <= 12 && f * h < 4200; h++) amps.push((h === 1 ? 1 : h % 2 ? 0.55 : 0.36) / h ** 0.75 / (1 + ((f * h) / 1700) ** 2));
    const table = wave(amps);
    for (const [cents, pan, gain] of [[-7, -0.75, 0.5], [6, 0.75, 0.5], [1, 0, 0.35]]) {
      const cycles = Math.round(f * 2 ** (cents / 1200) * len), k0 = t.rng.next() * 2048, inc = (cycles * 2048) / (len * sr);
      const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4), gr = gain * Math.sin(((pan + 1) * Math.PI) / 4), [L, R] = t.ch;
      for (let i = 0; i < L.length; i++) {
        const p = (k0 + i * inc) % 2048, k = p | 0, v = table[k] + (table[k + 1] - table[k]) * (p - k);
        L[i] += v * gl;
        R[i] += v * gr;
      }
    }
  }
  normalise(t.ch, 0.8);
  return { rate: sr, ch: t.ch };
}

/** Panned glass-like bell used by garage and menu ornaments. */
function sino(m: number): Baked {
  const t = new Tape(1.6, { seed: 950 + m, sr: 32000 });
  marimba(t, mtof(m), { tau: 0.42 });
  t.ring(mtof(m), [[2.01, 0.1, 0.3]]);
  return t.finish({ out: 0.2 });
}

export interface InstrumentDef {
  /** Lowest sampled note and spacing of the sampled roots, semitones. */
  lo: number;
  hi: number;
  step: number;
  make(midi: number): Baked;
}

export const INSTRUMENTS: Record<string, InstrumentDef> = {
  flute: { lo: 65, hi: 92, step: 3, make: flute },
  sanfona: { lo: 53, hi: 89, step: 3, make: accordion },
  brass: { lo: 50, hi: 86, step: 3, make: brass },
  bass: { lo: 28, hi: 55, step: 3, make: bass },
  violao: { lo: 40, hi: 79, step: 3, make: violao },
  charango: { lo: 57, hi: 90, step: 3, make: charango },
  marimba: { lo: 55, hi: 91, step: 4, make: sino },
  choirO: { lo: 45, hi: 81, step: 3, make: (m) => choir(m, 'o') },
  choirE: { lo: 45, hi: 81, step: 3, make: (m) => choir(m, 'e') },
  choirA: { lo: 45, hi: 81, step: 3, make: (m) => choir(m, 'a') },
};

/** Maps a note to the nearest sampled root and the playback rate that corrects it. */
export function sampleFor(inst: string, midi: number): { id: string; rate: number } {
  const d = INSTRUMENTS[inst];
  const root = Math.min(d.hi, Math.max(d.lo, d.lo + Math.round((midi - d.lo) / d.step) * d.step));
  return { id: `${inst}:${root}`, rate: 2 ** ((midi - root) / 12) };
}

/** Recipe lookup for the music samples; null when the id is not an instrument. */
export function instrumentRecipe(id: string): Recipe | null {
  const [kind, arg, extra] = id.split(':');
  if (kind === 'drum') return DRUMS[arg] ?? null;
  if (kind === 'verb' && arg === 'hall' && extra) return () => impulse(Number(extra), 2.1, seedOf('verb:hall'));
  if (kind === 'strum') return () => strum(arg === 'x' ? [60, 64, 69, 72] : arg.split('.').map(Number), arg === 'x' ? 'x' : extra);
  if (kind === 'pad') return () => pad(arg.split('.').map(Number));
  const d = INSTRUMENTS[kind];
  return d ? () => d.make(Number(arg)) : null;
}
