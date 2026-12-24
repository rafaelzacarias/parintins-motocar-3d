/** Looping material: ambience beds, tyre surfaces, held horns and the gas truck's loudspeaker. */
import type { Team } from '../core/contracts';
import { drumBar } from './compose';
import { filt, mtof, normalise, peak, smooth, Svf, Tape, TAU, voice, wave, type Baked, type Vowel } from './dsp';
import { engineLoop } from './engine';
import { bubble, drum } from './sfx';
import { FILLS, GROOVES } from './songs';
import { bark, bird, BIRDS, frog, HORN_REED } from './voices';

/** Someone chatting: random syllables with a falling sentence melody. */
function talker(t: Tape, dur: number, o: { gain: number; f: number; size: number; pan: number; busy: number }) {
  const r = t.rng, say: [number, Vowel][] = [], gates: [number, number, number][] = [];
  for (let at = r.next() * 0.6; at < dur - 0.3; ) {
    const words = r.int(4, 13), start = at;
    for (let i = 0; i < words && at < dur - 0.25; i++) {
      const len = r.range(0.1, 0.23);
      say.push([at, r.pick(['a', 'e', 'E', 'i', 'o', 'O', 'u'] as const)]);
      gates.push([at, len, r.range(0.5, 1) * (1 - 0.35 * ((at - start) / 2.5))]);
      at += len;
    }
    at += r.range(0.25, 1.4) / o.busy;
  }
  let g = 0;
  const env = (s: number) => {
    while (g < gates.length - 1 && s >= gates[g + 1][0]) g++;
    const [at, len, a] = gates[g];
    return s < at || s > at + len ? 0 : a * Math.sin((Math.PI * (s - at)) / len) ** 0.5;
  };
  const w = r.range(1.1, 2.3), p = r.next() * 6;
  const v = voice(t.sr, r, { dur, f0: (s) => o.f * (1 + 0.14 * Math.sin(w * s + p) + 0.05 * Math.sin(5.1 * s + p)), say, env, size: o.size, breath: 0.1, edge: 2600 });
  normalise([v], 1);
  t.add(v, { gain: o.gain, pan: o.pan });
}

function babble(t: Tape, n: number, dur: number, gain: number) {
  for (let i = 0; i < n; i++) {
    const fem = t.rng.chance(0.45);
    talker(t, dur, { gain: (gain * t.rng.range(0.35, 1)) / Math.sqrt(n), f: (fem ? 215 : 122) * t.rng.range(0.85, 1.2), size: fem ? 1.16 : 1, pan: t.rng.range(-0.9, 0.9), busy: 1.4 });
  }
}

/** Slow random swell between lo and 1. */
function drift(t: Tape, lo: number, rate: number): (s: number) => number {
  const a = t.rng.next() * 6, b = t.rng.next() * 6;
  return (s) => lo + (1 - lo) * (0.5 + 0.28 * Math.sin(s * rate + a) + 0.22 * Math.sin(s * rate * 2.37 + b));
}

function river(): Baked {
  const len = 10.6, t = new Tape(len, { sr: 22050, stereo: true, seed: 600 }), r = t.rng;
  for (const pan of [-0.8, 0.8]) {
    t.noise({ dur: len, env: drift(t, 0.35, 1.5), kind: 'lp', f: 420, gain: 0.3, pan });
    t.noise({ dur: len, env: drift(t, 0.1, 2.3), f: 1100, q: 0.6, gain: 0.1, pan });
  }
  for (let i = 0; i < 17; i++) {
    const at = 0.1 + i * 0.6 + r.next() * 0.3, pan = r.range(-0.8, 0.8), g = r.range(0.3, 1);
    t.noise({ at, dur: 1.1, env: (s) => smooth(s / 0.16) * Math.exp(-Math.max(0, s - 0.16) / 0.17), f: 480, f1: r.range(700, 1300), q: 0.8, gain: 0.5 * g, pan });
    for (let k = 0; k < 6; k++) bubble(t, at + 0.12 + r.next() * 0.5, r.range(380, 1150), r.range(0.025, 0.06), 0.13 * g, pan);
  }
  return t.loop(0.6);
}

function forest(): Baked {
  const len = 12.8, t = new Tape(len, { sr: 32000, stereo: true, seed: 610 }), r = t.rng;
  for (const [f, pan] of [[4650, -0.7], [5900, 0.6], [5150, 0.1]]) {
    const swell = drift(t, 0.05, r.range(0.5, 0.9)), buzz = r.range(70, 110);
    t.noise({ dur: len, env: (s) => swell(s) * (0.65 + 0.35 * Math.sin(TAU * buzz * s)), f, q: 16, gain: 0.16, pan });
  }
  for (const pan of [-0.9, 0.9]) t.noise({ dur: len, env: drift(t, 0.25, 1.1), f: 1900, q: 0.4, gain: 0.13, pan });
  for (let i = 0; i < 9; i++) {
    const b = bird(r.int(0, BIRDS - 1)), at = 0.3 + r.next() * (len - 3), pan = r.range(-0.95, 0.95);
    t.add(filt(b.ch[0].slice(), b.rate, 'lp', 2600), { at, gain: r.range(0.1, 0.26), pan });
  }
  return t.loop(0.6, { hp: 120 });
}

function night(): Baked {
  const len = 12.8, t = new Tape(len, { sr: 24000, stereo: true, seed: 620 }), r = t.rng;
  for (let c = 0; c < 6; c++) {
    const f = r.range(3700, 4900), every = r.range(0.34, 0.75), pulses = r.int(2, 4), pan = r.range(-0.95, 0.95), gain = r.range(0.06, 0.2);
    for (let at = r.next() * every; at < len - 0.2; at += every * r.range(0.96, 1.04)) {
      t.tone({ at, dur: pulses * 0.03, f, env: (s) => Math.max(0, Math.sin((Math.PI * s) / 0.03 - Math.floor(s / 0.03) * Math.PI)) ** 0.8 * (s < pulses * 0.03 ? 1 : 0), gain, pan });
    }
  }
  const frogs = [frog(0), frog(1), frog(2)];
  for (let i = 0; i < 44; i++) {
    const k = r.pick([0, 0, 1, 1, 1, 2]);
    t.add(frogs[k].ch[0], { at: r.next() * (len - 0.8), gain: r.range(0.06, 0.3) * (k === 2 ? 1.2 : 1), pan: r.range(-0.95, 0.95) });
  }
  for (const pan of [-0.8, 0.8]) t.noise({ dur: len, env: drift(t, 0.4, 0.8), f: 700, q: 0.4, gain: 0.05, pan });
  return t.loop(0.5, { hp: 60 });
}

function city(): Baked {
  const len = 13.8, t = new Tape(len, { sr: 22050, stereo: true, seed: 630 }), r = t.rng;
  babble(t, 11, len, 0.85);
  t.each((b, sr) => filt(b, sr, 'lp', 1700));
  // A radio announcer somewhere behind an open window.
  const radio = new Tape(len, { sr: 22050, seed: 631 });
  talker(radio, len, { gain: 1, f: 150, size: 0.98, pan: 0, busy: 3 });
  radio.each((b, sr) => peak(filt(filt(b, sr, 'hp', 650), sr, 'lp', 2600), sr, 1700, 1.5, 1));
  t.add(radio.ch[0], { gain: 0.12, pan: 0.65 });
  t.add(filt(bark(0).ch[0].slice(), 32000, 'lp', 1500), { at: 5.6, gain: 0.13, pan: -0.8 });
  t.add(filt(bark(1).ch[0].slice(), 32000, 'lp', 1500), { at: 11.1, gain: 0.1, pan: 0.8 });
  for (const pan of [-0.8, 0.8]) t.noise({ dur: len, env: drift(t, 0.5, 0.7), kind: 'lp', f: 210, gain: 0.2, pan });
  for (let i = 0; i < 5; i++) t.ring(r.range(700, 1900), [[1, 1, 0.03], [2.2, 0.4, 0.015]], { at: 9.2 + i * 0.31, gain: 0.05, pan: 0.3 });
  return t.loop(0.8, { hp: 45 });
}

function crowdBed(): Baked {
  const len = 9.8, t = new Tape(len, { sr: 22050, stereo: true, seed: 640 }), r = t.rng;
  babble(t, 22, len, 1.1);
  for (const pan of [-0.85, 0.85]) for (const [f, g] of [[430, 0.3], [900, 0.24], [1900, 0.12]]) t.noise({ dur: len, env: drift(t, 0.45, r.range(0.7, 1.6)), f, q: 1, gain: g, pan });
  for (let i = 0; i < 90; i++) t.noise({ at: r.next() * (len - 0.1), dur: 0.05, d: 0.006, f: r.range(950, 1900), q: 1.2, gain: r.range(0.03, 0.12), pan: r.range(-0.95, 0.95) });
  return t.loop(0.8, { hp: 90 });
}

/** Two rows of players, a little apart in time and tuning. Bake at one second per 2/4 bar for the radio clock. */
function rehearsal(team: Team): Baked {
  const red = team === 'garantido', t = new Tape(17, { sr: 24000, stereo: true, seed: red ? 642 : 643 }), r = t.rng;
  const fills = red ? ['leve', 'rufo', 'virada', 'breque'] : ['rufo', 'virada', 'leve', 'virada'];
  for (let b = 0; b <= 16; b++) {
    const fill = b % 4 === 3 ? FILLS[fills[b >> 2]] : undefined;
    drumBar(GROOVES[team], b, fill, (name, bus, i, gain) => {
      const at = b + i / 8 + r.range(0.002, 0.009);
      const pan = bus === 'tambores' ? -0.26 : bus === 'caixas' ? 0.4 : 0;
      const level = gain * (bus === 'tambores' ? 1 : 0.64) * r.range(0.85, 1.04);
      drum(t, name, at, level, pan, r.range(0.98, 1.02));
      if (bus === 'tambores' || bus === 'caixas') drum(t, name, at + r.range(0.009, 0.023), level * 0.64, -pan, r.range(0.88, 0.95));
    });
  }
  return t.loop(1, { hp: 42 });
}

/** Downpour drumming on corrugated zinc. */
function rain(): Baked {
  const len = 7.5, t = new Tape(len, { sr: 32000, stereo: true, seed: 650 }), r = t.rng;
  for (const pan of [-0.9, 0.9]) {
    t.noise({ dur: len, env: drift(t, 0.75, 1.4), f: 3600, q: 0.4, gain: 0.26, pan });
    t.noise({ dur: len, env: drift(t, 0.7, 1.1), f: 480, q: 0.5, gain: 0.2, pan });
  }
  for (let i = 0; i < 3600; i++) {
    const f = r.range(750, 5200), tau = r.range(0.0015, 0.007);
    t.ring(f, [[1, 1, tau], [1.71, 0.5, tau * 0.6]], { at: r.next() * (len - 0.06), gain: 0.1 * r.next() ** 2 + 0.015, pan: r.range(-1, 1) });
  }
  return t.loop(0.4, { hp: 90 });
}

function wind(): Baked {
  const len = 8.8, t = new Tape(len, { sr: 22050, stereo: true, seed: 660 });
  for (const pan of [-0.85, 0.85]) {
    const gust = drift(t, 0.3, 1.2), sing = drift(t, 0, 0.9), s = new Svf(t.sr, 500, 7), i0 = pan < 0 ? 0 : 1, b = t.ch[i0];
    t.noise({ dur: len, env: gust, kind: 'lp', f: 520, gain: 0.4, pan });
    t.noise({ dur: len, env: gust, f: 1300, q: 0.4, gain: 0.12, pan });
    for (let i = 0; i < b.length; i++) {
      const sec = i / t.sr;
      if ((i & 31) === 0) s.set(430 + 380 * gust(sec), 8);
      s.run(t.rng.next() * 2 - 1);
      b[i] += s.bp * 0.7 * sing(sec);
    }
  }
  return t.loop(0.7);
}

// ---------------------------------------------------------------- tyres

/** Loose grit: thousands of tiny filtered clicks. */
function grains(t: Tape, len: number, perSecond: number, lo: number, hi: number, gain: number) {
  const r = t.rng;
  for (let i = 0; i < len * perSecond; i++) t.noise({ at: r.next() * (len - 0.03), dur: 0.022, d: r.range(0.0012, 0.005), f: r.range(lo, hi), q: 0.9, gain: gain * (0.15 + 0.85 * r.next() ** 3) });
}

const SURFACES: Record<string, () => Baked> = {
  asphalt: () => {
    const len = 2.7, t = new Tape(len, { sr: 32000, seed: 700 });
    t.noise({ dur: len, env: drift(t, 0.7, 7), f: 360, q: 0.5, gain: 0.5 }).noise({ dur: len, env: drift(t, 0.6, 9), f: 1500, q: 0.6, gain: 0.2 });
    grains(t, len, 40, 1500, 4000, 0.14);
    return t.loop(0.3);
  },
  dirt: () => {
    const len = 2.9, t = new Tape(len, { sr: 32000, seed: 701 });
    t.noise({ dur: len, env: drift(t, 0.45, 13), kind: 'lp', f: 230, gain: 0.35 }).noise({ dur: len, env: drift(t, 0.4, 17), f: 1500, q: 0.5, gain: 0.13 });
    grains(t, len, 240, 800, 4600, 0.62);
    return t.loop(0.3);
  },
  wood: () => {
    const planks = 22, gap = 0.11, len = planks * gap, t = new Tape(len + 0.3, { sr: 32000, seed: 702 }), r = t.rng;
    t.noise({ dur: len + 0.3, env: drift(t, 0.7, 8), kind: 'lp', f: 190, gain: 0.26 });
    for (let i = 0; i < planks + 2; i++) {
      const f = r.range(135, 235), g = r.range(0.5, 1);
      t.ring(f, [[1, 1, 0.034], [2.1, 0.55, 0.02], [3.4, 0.35, 0.011], [5.6, 0.2, 0.006]], { at: i * gap + r.next() * 0.008, gain: g }).noise({ at: i * gap, dur: 0.03, d: 0.004, f: 1300, gain: 0.3 * g });
    }
    return t.loop(0.3);
  },
  grass: () => {
    const len = 2.6, t = new Tape(len, { sr: 32000, seed: 703 });
    t.noise({ dur: len, env: drift(t, 0.25, 21), f: 2500, q: 0.6, gain: 0.32 }).noise({ dur: len, env: drift(t, 0.5, 11), kind: 'lp', f: 260, gain: 0.3 });
    grains(t, len, 50, 1800, 5200, 0.25);
    return t.loop(0.3);
  },
  water: () => {
    const len = 2.8, t = new Tape(len, { sr: 32000, seed: 704 }), r = t.rng;
    t.noise({ dur: len, env: drift(t, 0.4, 15), f: 900, q: 0.5, gain: 0.4 }).noise({ dur: len, env: drift(t, 0.3, 19), f: 3400, q: 0.6, dense: 0.3, gain: 0.22 });
    for (let i = 0; i < 90; i++) bubble(t, r.next() * (len - 0.08), r.range(320, 1500), r.range(0.02, 0.06), r.range(0.08, 0.3));
    return t.loop(0.3);
  },
  /** Two fans of spray behind the rear wheels, with droplets hitting the mudguards. */
  spray: () => {
    const len = 3.9, t = new Tape(len, { sr: 32000, stereo: true, seed: 708 }), r = t.rng;
    for (const pan of [-0.78, 0.78]) {
      const fan = drift(t, 0.32, 8);
      t.noise({ dur: len, env: fan, f: 1850, q: 0.55, gain: 0.34, pan });
      t.noise({ dur: len, env: drift(t, 0.35, 14), f: 5500, q: 0.9, dense: 0.38, gain: 0.25, pan });
      for (let i = 0; i < 230; i++) {
        const at = r.range(0, len - 0.05);
        t.noise({ at, dur: 0.04, d: r.range(0.001, 0.007), f: r.range(950, 4700), f1: 910, gain: fan(at) * r.range(0.08, 0.6), pan });
      }
    }
    return t.loop(0.4, { hp: 450 });
  },
  metal: () => {
    const len = 2.6, t = new Tape(len, { sr: 32000, seed: 705 });
    for (const [f, q, g] of [[236, 14, 0.4], [517, 18, 0.3], [1130, 22, 0.2], [2080, 20, 0.12]]) t.noise({ dur: len, env: drift(t, 0.5, 12), f, q, gain: g });
    t.noise({ dur: len, kind: 'lp', env: () => 1, f: 220, gain: 0.25 });
    return t.loop(0.3);
  },
  /** Locked tyres on gravel or mud. */
  slide: () => {
    const len = 2.6, t = new Tape(len, { sr: 32000, seed: 706 });
    t.noise({ dur: len, env: drift(t, 0.6, 14), f: 1250, q: 0.45, gain: 0.45 }).noise({ dur: len, env: drift(t, 0.5, 9), kind: 'lp', f: 300, gain: 0.3 });
    grains(t, len, 190, 900, 4200, 0.5);
    return t.loop(0.3);
  },
  /** Rubber on asphalt: a cluster of wavering stick-slip tones inside hiss. */
  screech: () => {
    const len = 2.4, t = new Tape(len, { sr: 32000, seed: 707 }), table = wave([1, 0.4, 0.2, 0.08]);
    [735, 1096, 1290, 1612, 2230].forEach((f, i) => {
      const a = t.rng.next() * 6, w1 = t.rng.range(14, 26), w2 = t.rng.range(41, 67), amp = drift(t, 0.25, 9 + i * 2);
      t.tone({ dur: len, f: (s) => f * (1 + 0.02 * Math.sin(w1 * s + a) + 0.008 * Math.sin(w2 * s)), table, env: (s) => amp(s) * (0.8 + 0.2 * Math.sin(TAU * 83 * s + a)), gain: [0.55, 0.6, 0.35, 0.3, 0.16][i] });
    });
    t.noise({ dur: len, env: drift(t, 0.6, 12), f: 1900, q: 0.8, gain: 0.4 });
    return t.loop(0.35, { hp: 300 });
  },
};

// ---------------------------------------------------------------- passing traffic

function motorbike(rival: boolean): Baked {
  const rate = 24000, ch = [engineLoop(rate, { rpm: rival ? 0.56 : 0.39, load: rival ? 0.95 : 0.65, level: rival ? 3 : 1, boost: 0, speed: 10 }, 2.1)];
  normalise(ch, 0.9);
  return { rate, ch };
}

/** Four cylinders under a bonnet, with the road audible above the muffled exhaust. */
function car(): Baked {
  const len = 3, t = new Tape(len, { sr: 24000, seed: 710 });
  const motor = wave([1, 0.76, 0.39, 0.27, 0.18, 0.1, 0.08, 0.07, 0.03]);
  t.tone({ dur: len, f: (s) => 74 + 0.5 * Math.sin(6 * s), env: drift(t, 0.76, 6), table: motor });
  t.tone({ dur: len, f: 37, env: drift(t, 0.48, 9), table: motor, gain: 0.36 });
  t.noise({ dur: len, env: drift(t, 0.6, 8), f: 240, q: 1.5, gain: 0.32 });
  t.noise({ dur: len, env: drift(t, 0.6, 15), f: 1160, q: 0.75, gain: 0.13 });
  return t.loop(0.5);
}

function freewheel(): Baked {
  const len = 2.4, t = new Tape(len, { sr: 24000, seed: 711 });
  t.noise({ dur: len, env: drift(t, 0.65, 10), f: 940, q: 0.6, gain: 0.09 });
  for (let at = 0; at < len; at += 1 / 38) {
    const gain = t.rng.range(0.5, 1) * (0.65 + 0.35 * Math.cos(13 * at));
    t.ring(1370, [[1, 0.5, 0.003], [2.2, 0.4, 0.002]], { at, gain });
    t.noise({ at, dur: 0.012, f: 3200, d: 0.002, gain });
  }
  return t.loop(0.4);
}

// ---------------------------------------------------------------- held horns

/** Cheap electromechanical beeper; both reeds fit the loop exactly. */
function hornBibi(): Baked {
  const len = 0.5, t = new Tape(len), table = wave([0.55, 0.7, 0.85, 1, 0.85, 0.75, 0.85, 0.65, 0.45, 0.35, 0.26, 0.2, 0.14, 0.1]);
  t.tone({ dur: len + 1, f: 430, table, env: () => 0.5 }).tone({ dur: len + 1, f: 436, table, env: () => 0.35 });
  normalise(t.ch, 0.8);
  return { rate: t.sr, ch: t.ch };
}

function hornBarco(): Baked {
  const len = 2, t = new Tape(len, { sr: 32000, stereo: true });
  for (const [f, pan, g] of [[73.5, 0, 0.45], [98, -0.3, 0.5], [98.5, 0.3, 0.4], [123.5, 0.2, 0.42], [147, -0.2, 0.38]]) t.tone({ dur: len + 1, f, table: HORN_REED, env: () => g, pan });
  // Filter over two rounds so that the kept round starts in steady state and the loop stays seamless.
  const ch = t.ch.map((b) => {
    const twice = new Float32Array(b.length * 2);
    twice.set(b);
    twice.set(b, b.length);
    return peak(filt(twice, t.sr, 'lp', 1500), t.sr, 400, 0.9, 0.8).slice(b.length);
  });
  normalise(ch, 0.85);
  return { rate: t.sr, ch };
}

/** Low diesel of a passing river boat, "pô-pô-pô". */
function popopo(): Baked {
  const n = 26, len = 4, t = new Tape(len + 0.3, { sr: 22050, seed: 720 });
  for (let i = 0; i < n + 2; i++) {
    const at = (i * len) / n + t.rng.next() * 0.006, g = t.rng.range(0.75, 1);
    t.tone({ at, dur: 0.14, f: (s) => 108 - 180 * s, env: (s) => smooth(s / 0.004) * Math.exp(-s / 0.026), gain: g }).noise({ at, dur: 0.08, d: 0.014, f: 430, q: 0.8, gain: 0.5 * g });
  }
  return t.each((b, sr) => filt(b, sr, 'lp', 900)).loop(0.3);
}

// ---------------------------------------------------------------- the gas truck

const RIGHT: [step: number, midi: number, len: number][] = [];
const LEFT: [step: number, midi: number, len: number][] = [];
/** Beethoven, "Für Elise" (public domain), in sixteenths: theme, middle phrase, theme. */
function score() {
  if (RIGHT.length) return;
  const run = (at: number, notes: number[], len = 1) => notes.forEach((m, i) => m && RIGHT.push([at + i, m, len]));
  const bass = (at: number, notes: number[]) => notes.forEach((m, i) => LEFT.push([at + i, m, 2]));
  const theme = (at: number, turn: boolean) => {
    run(at, [76, 75, 76, 75, 76, 71, 74, 72]);
    run(at + 8, [69], 2);
    run(at + 11, [60, 64, 69]);
    run(at + 14, [71], 2);
    run(at + 17, [64, 68, 71]);
    run(at + 20, [72], 2);
    run(at + 23, [64, 76, 75, 76, 75, 76, 71, 74, 72]);
    run(at + 32, [69], 2);
    run(at + 35, [60, 64, 69]);
    run(at + 38, [71], 2);
    run(at + 41, [64, 72, 71]);
    run(at + 44, [69], turn ? 2 : 6);
    if (turn) run(at + 47, [71, 72, 74]);
    for (const b of [8, 20, 32, 44]) bass(at + b, [45, 52, 57]);
    for (const b of [14, 38]) bass(at + b, [40, 52, 56]);
  };
  theme(0, true);
  run(50, [76], 3);
  run(53, [67, 77, 76]);
  run(56, [74], 3);
  run(59, [65, 76, 74]);
  run(62, [72], 3);
  run(65, [64, 74, 72]);
  run(68, [71], 2);
  run(71, [64, 76, 0, 0, 76, 88, 0, 0, 75, 76, 0, 0, 75]);
  bass(50, [48, 55, 60]);
  bass(56, [43, 55, 59]);
  bass(62, [45, 52, 57]);
  bass(68, [40, 52, 64]);
  theme(84, false);
}

function jingle(): Baked {
  score();
  const step = 0.168, len = 142 * step, t = new Tape(len, { sr: 22050, seed: 730 });
  const wow = (at: number) => 1.006 + 0.0035 * Math.sin(at * 1.9) + 0.0015 * Math.sin(at * 7.3);
  const pluck = (at: number, m: number, gain: number, tau: number) => t.ring(mtof(m) * wow(at), [[1, 1, tau], [2, 0.5, tau * 0.7], [3, 0.42, tau * 0.5], [4.02, 0.2, tau * 0.3], [5.9, 0.16, tau * 0.16]], { at, gain });
  for (const [s, m, l] of RIGHT) pluck(s * step + t.rng.next() * 0.004, m + 12, 0.8, 0.13 + 0.09 * l);
  for (const [s, m, l] of LEFT) pluck(s * step + t.rng.next() * 0.004, m + 12, 0.36, 0.11 + 0.05 * l);
  // Tin loudspeaker on the roof of a truck, answered by the houses across the street.
  t.each((b, sr) => {
    filt(filt(b, sr, 'hp', 480), sr, 'lp', 3900);
    peak(b, sr, 1650, 1.2, 1.1);
    normalise([b], 1);
    for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * 2.4);
    for (const [d, g] of [[0.083, 0.2], [0.147, 0.12]]) for (let i = b.length - 1, k = Math.round(d * sr); i >= k; i--) b[i] += b[i - k] * g;
  });
  return t.finish({ hp: 250, out: 0.05 });
}

export const LOOPS: Record<string, () => Baked> = {
  'bed:river': river, 'bed:forest': forest, 'bed:night': night, 'bed:city': city, 'bed:crowd': crowdBed, 'bed:rain': rain, 'bed:wind': wind,
  'horn:bibi': hornBibi, 'horn:barco': hornBarco, 'amb:popopo': popopo, jingle,
  'traffic:bike': () => motorbike(false), 'traffic:rival': () => motorbike(true), 'traffic:car': car, 'traffic:cycle': freewheel,
  'curral:garantido': () => rehearsal('garantido'), 'curral:caprichoso': () => rehearsal('caprichoso'),
  ...Object.fromEntries(Object.entries(SURFACES).map(([k, f]) => [`tyre:${k}`, f])),
};
