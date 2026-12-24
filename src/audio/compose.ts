/** Turns the scores of songs.ts into a flat, time-sorted list of sample triggers. Pure and deterministic. */
import type { MusicTrack } from '../core/contracts';
import { hash, Rng } from '../core/rng';
import { sampleFor } from './instruments';
import { FILLS, GROOVES, SONGS, type ChannelMix, type ChannelName, type Section } from './songs';

export interface NoteEv {
  /** Seconds from the start of the tune. */
  t: number;
  id: string;
  rate: number;
  gain: number;
  /** Seconds until release; 0 lets the sample ring to its end. */
  dur: number;
  /** Release time constant. */
  rel: number;
  /** Fade-in; 0 keeps the sample's own attack. */
  att: number;
  /** Index into Tune.channels. */
  ch: number;
  loop: boolean;
}

export interface Tune {
  bpm: number;
  /** Seconds per beat (a quarter note; two per bar). */
  beat: number;
  length: number;
  bars: number;
  /** Start of every section, seconds. */
  starts: number[];
  channels: { name: ChannelName; mix: ChannelMix }[];
  events: NoteEv[];
  ids: string[];
}

export interface Chord {
  root: number;
  tones: number[];
}

const PC: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const QUALITY: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] };
const VEL: Record<string, number> = { X: 1, x: 0.68, o: 0.42, '-': 0.22 };

/** Which fader each drum sits on, and its trim. */
const DRUM_BUS: Record<string, [ChannelName, number]> = {
  surdo: ['tambores', 1], surdo2: ['tambores', 0.8], tambor: ['tambores', 0.7], tamborSlap: ['tambores', 0.6],
  caixa: ['caixas', 1.9], caixa2: ['caixas', 1.5], ghost: ['caixas', 1.5], repique: ['caixas', 1.4], repiqueHi: ['caixas', 1.3],
  palminha: ['palmas', 2.3], palminha2: ['palmas', 1.8], claps: ['palmas', 2], shaker: ['palmas', 1.3], shakerAcc: ['palmas', 1.4], rocar: ['palmas', 0.6], block: ['palmas', 1.2],
  crash: ['festa', 1], swell: ['festa', 0.5], hey: ['festa', 1.5],
};

/** Same notation, accents and fills for the radio sequencer and the outdoor drum sections. */
export function drumBar(groove: Record<string, string>, bar: number, fill: Record<string, string> | undefined,
  hit: (name: string, bus: ChannelName, step: number, gain: number) => void) {
  const kit = fill ? { ...pickSteady(groove), ...fill } : groove;
  for (const name in kit) {
    const p = kit[name], [bus, trim] = DRUM_BUS[name];
    for (let i = 0; i < 8; i++) {
      const v = VEL[p[((fill?.[name] ? 0 : bar * 8) + i) % p.length]];
      if (v) hit(name, bus, i, v * trim);
    }
  }
}

/** Per instrument: fader, release, extra voices added below the melody (chord tone, octave). */
const VOICE: Record<string, { bus: ChannelName; rel: number; below: number; octave: number; ring?: number }> = {
  flute: { bus: 'flauta', rel: 0.045, below: 0, octave: 0 },
  sanfona: { bus: 'sanfona', rel: 0.035, below: 0.5, octave: 0 },
  brass: { bus: 'metais', rel: 0.04, below: 0.7, octave: 0 },
  marimba: { bus: 'marimba', rel: 0.15, below: 0, octave: 0, ring: 0.6 },
  charango: { bus: 'cordas', rel: 0.08, below: 0, octave: 0, ring: 0.25 },
  violao: { bus: 'violao', rel: 0.12, below: 0, octave: 0, ring: 0.5 },
  choirO: { bus: 'coro', rel: 0.09, below: 0.7, octave: 0.75 },
  choirE: { bus: 'coro', rel: 0.09, below: 0.7, octave: 0.75 },
  choirA: { bus: 'coro', rel: 0.12, below: 0.7, octave: 0.75 },
};

export function parseChords(s: string): Chord[] {
  const out: Chord[] = [];
  for (const tok of s.trim().split(/\s+/)) {
    const m = /^([A-G])(#|b)?(maj7|m7|m|7)?(?:\*(\d+))?$/.exec(tok);
    if (!m) throw new Error(`bad chord ${tok}`);
    const root = (PC[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12;
    const c = { root, tones: QUALITY[m[3] ?? ''].map((i) => (root + i) % 12) };
    for (let i = 0; i < Number(m[4] ?? 1); i++) out.push(c);
  }
  return out;
}

export interface Note {
  /** Sixteenths from the start of the line. */
  at: number;
  len: number;
  midi: number;
}

/** Parses a melody; `strict` checks that every "|" falls on a bar line. */
export function parseLine(s: string, strict = false): { notes: Note[]; steps: number } {
  const notes: Note[] = [];
  let at = 0;
  for (const tok of s.trim().split(/\s+/)) {
    if (tok === '|') {
      if (strict && at % 8) throw new Error(`bar line off the grid at step ${at}: ...${s.trim().slice(0, 40)}`);
      continue;
    }
    const m = /^(?:\.|([a-g])(#)?(\d))\*(\d+)$/.exec(tok);
    if (!m) throw new Error(`bad note ${tok}`);
    const len = Number(m[4]);
    if (m[1]) notes.push({ at, len, midi: 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] ? 1 : 0) });
    at += len;
  }
  return { notes, steps: at };
}

/** `n` chord tones going up from the first one at or above `from`. */
function stack(c: Chord, from: number, n: number): number[] {
  const out: number[] = [];
  for (let m = from; out.length < n; m++) if (c.tones.includes(m % 12)) out.push(m);
  return out;
}

const below = (c: Chord, midi: number) => {
  for (let m = midi - 3; ; m--) if (c.tones.includes(((m % 12) + 12) % 12)) return m;
};

const near = (pc: number, lo: number) => lo + ((((pc - lo) % 12) + 12) % 12);

export function compose(track: Exclude<MusicTrack, 'none'>): Tune {
  const song = SONGS[track], beat = 60 / song.bpm, step = beat / 4, bar = beat * 2, swing = (song.swing ?? 0) * step;
  const rng = new Rng(Math.floor(hash(song.bpm, song.form.length) * 1e6));
  const names = Object.keys(song.mix) as ChannelName[];
  const events: NoteEv[] = [], starts: number[] = [];
  let bars = 0;
  const push = (bus: ChannelName, t: number, id: string, gain: number, o: Partial<NoteEv> = {}) => {
    const ch = names.indexOf(bus);
    if (ch < 0) return;
    events.push({ t: Math.max(0, t), id, rate: 1, gain, dur: 0, rel: 0.05, att: 0, ch, loop: false, ...o });
  };
  const time = (s: number) => s * step + (s & 1 ? swing : 0);

  const drums = (s: Section, bar0: number) => {
    const groove = GROOVES[s.groove ?? ''] ?? {}, fill = s.fill ? FILLS[s.fill] : undefined;
    for (let b = 0; b < s.bars; b++) {
      drumBar(groove, b, b === s.bars - 1 ? fill : undefined, (name, bus, i, gain) => {
        push(bus, time((bar0 + b) * 8 + i) + rng.range(-0.0025, 0.0025), `drum:${name}`, gain * rng.range(0.92, 1.04), { rate: rng.range(0.985, 1.015) });
      });
    }
    if (s.crash) push('festa', time(bar0 * 8), 'drum:crash', DRUM_BUS.crash[1]);
    if (s.swell) push('festa', time((bar0 + s.bars) * 8) - 1.6, 'drum:swell', DRUM_BUS.swell[1]);
  };

  const harmony = (s: Section, bar0: number, chords: Chord[], after: Chord) => {
    const up = s.up ?? 0;
    for (let b = 0; b < s.bars; b++) {
      const c = chords[b], next = chords[b + 1] ?? after, at = (bar0 + b) * 8;
      if (s.bass) {
        const root = near(c.root, 33);
        for (let i = 0; i < 8; i++) {
          const k = s.bass[(b * 8 + i) % s.bass.length];
          if (k === '.' || k === '_') continue;
          let len = 1;
          while (i + len < 8 && s.bass[(b * 8 + i + len) % s.bass.length] === '.') len++;
          const target = near(next.root, 33), fifth = root + 7 > 47 ? root - 5 : root + 7;
          const m = k === 'R' ? root : k === '5' ? fifth : k === '8' ? root + 12 : k === '3' ? root + ((c.tones[1] - c.root + 12) % 12) : target + (target > root ? -1 : 1);
          push('baixo', time(at + i), ...voiceOf('bass', m + up), { rate: sampleFor('bass', m + up).rate, dur: len * step * 0.92, rel: 0.035 });
        }
      }
      if (s.strum) {
        const v = stack(c, 63, 4).map((m) => m + up).join('.');
        for (let i = 0; i < 8; i++) {
          const k = s.strum[(b * 8 + i) % s.strum.length];
          if (k === '.') continue;
          const id = k === 'x' ? 'strum:x:x' : `strum:${v}:${k.toLowerCase()}`, loud = k === 'D' || k === 'U' ? 1 : k === 'x' ? 0.6 : 0.62;
          push('cordas', time(at + i) + rng.range(-0.002, 0.004), id, loud * rng.range(0.9, 1.05), { dur: step * 3.5, rel: 0.09 });
        }
      }
      if (s.pick) {
        const ch = s.pickOn === 'charango', low = near(c.root, 43);
        const tones = ch ? stack(c, 64, 6) : [low, ...stack(c, low + 7, 5)];
        for (let i = 0; i < 8; i++) {
          const k = Number(s.pick[(b * 8 + i) % s.pick.length]);
          if (!k) continue;
          const inst = ch ? 'charango' : 'violao', m = tones[k - 1] + up;
          push(ch ? 'cordas' : 'violao', time(at + i) + rng.range(-0.003, 0.004), ...voiceOf(inst, m, (k === 1 ? 0.95 : 0.75) * rng.range(0.88, 1.06)), { rate: sampleFor(inst, m).rate, dur: step * (ch ? 5 : 8), rel: 0.14 });
        }
      }
    }
    if (s.pad) {
      for (let b = 0; b < s.bars; ) {
        let n = 1;
        while (b + n < s.bars && chords[b + n] === chords[b]) n++;
        const v = stack(chords[b], 55, chords[b].tones.length).map((m) => m + up).join('.');
        push('cama', time((bar0 + b) * 8), `pad:${v}`, 1, { dur: n * bar - 0.08, att: 0.14, rel: 0.16, loop: true });
        b += n;
      }
    }
  };

  const melody = (s: Section, bar0: number, chords: Chord[]) => {
    const up = s.up ?? 0;
    for (const key in s.lines) {
      const inst = key.replace('+', ''), oct = key.endsWith('+') ? 12 : 0, v = VOICE[inst];
      for (const n of parseLine(s.lines[key]).notes) {
        const at = bar0 * 8 + n.at, c = chords[Math.min(s.bars - 1, n.at >> 3)];
        const accent = (n.at % 4 === 0 ? 1 : n.at % 2 === 0 ? 0.93 : 0.86) * rng.range(0.95, 1.03) * (oct ? 0.6 : 1);
        const dur = n.len * step * (n.len > 2 ? 0.95 : 0.88) + (v.ring ?? 0), t = time(at) + rng.range(-0.002, 0.005);
        const sing = (m: number, g: number) => push(v.bus, t, ...voiceOf(inst, m, g), { rate: sampleFor(inst, m).rate, dur, rel: v.rel });
        const m = n.midi + up + oct;
        sing(m, accent);
        if (v.below) sing(below(c, n.midi) + up + oct, accent * v.below);
        if (v.octave) sing(m - 12, accent * v.octave);
      }
    }
  };

  const plan = song.form.map((s) => ({ s, chords: parseChords(s.chords) }));
  plan.forEach(({ s, chords }, i) => {
    starts.push(bars * bar);
    drums(s, bars);
    harmony(s, bars, chords, plan[(i + 1) % plan.length].chords[0]);
    melody(s, bars, chords);
    bars += s.bars;
  });
  events.sort((a, b) => a.t - b.t);
  const used = [...new Set(events.map((e) => e.ch))].sort((a, b) => a - b);
  for (const e of events) e.ch = used.indexOf(e.ch);
  return {
    bpm: song.bpm, beat, bars, length: bars * bar, starts, events,
    channels: used.map((i) => ({ name: names[i], mix: song.mix[names[i]]! })),
    ids: [...new Set(events.map((e) => e.id))],
  };
}

function voiceOf(inst: string, midi: number, gain = 1): [string, number] {
  return [sampleFor(inst, midi).id, gain];
}

/** Timekeepers that keep going underneath a fill. */
function pickSteady(g: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ['shaker', 'shakerAcc', 'rocar']) if (g[k]) out[k] = g[k];
  return out;
}
