import { describe, expect, it } from 'vitest';
import { measure } from '../src/audio/analysis';
import { bake } from '../src/audio/bake';
import { compose, parseChords, parseLine } from '../src/audio/compose';
import { ENGINE_PARAMS, engineKernel, engineWorkletSource, type EngineFrame } from '../src/audio/engine';
import { Bank } from '../src/audio/bank';
import { createAudio, SoundStage } from '../src/audio/index';
import { instrumentRecipe } from '../src/audio/instruments';
import { LOOPS } from '../src/audio/loops';
import { tuneOf } from '../src/audio/player';
import { playlist } from '../src/audio/playlist';
import { SFX } from '../src/audio/sfx';
import { SONGS } from '../src/audio/songs';
import type { AmbienceMix, SfxName, TrafficSource } from '../src/core/contracts';
import { Rng } from '../src/core/rng';

const SR = 32000;
const QUIET: AmbienceMix = { river: 0, forest: 0, city: 0, crowd: 0, night: 0, rain: 0, wind: 0 };
const NOTES = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];

function rev(frame: Omit<EngineFrame, 'gain'>, seconds: number) {
  const run = engineKernel(SR, 3), out = new Float32Array(Math.floor((seconds * SR) / 128) * 128), block = new Float32Array(128);
  for (let i = 0; i < out.length; i += 128) {
    run(block, 128, { ...frame, gain: 1 });
    out.set(block, i);
  }
  return out;
}

/** Strongest repetition rate of the pulse envelope between `lo` and `hi` Hz. */
function pulseRate(x: Float32Array, lo: number, hi: number) {
  const step = 32, env = Array.from({ length: Math.floor(x.length / step) }, (_, i) => Math.max(...x.subarray(i * step, (i + 1) * step).map(Math.abs)));
  const mean = env.reduce((a, b) => a + b, 0) / env.length;
  let best = 0, rate = 0;
  for (let lag = Math.floor(SR / step / hi); lag <= SR / step / lo; lag++) {
    let c = 0;
    for (let i = 0; i + lag < env.length; i++) c += (env[i] - mean) * (env[i + lag] - mean);
    if (c / (env.length - lag) > best) {
      best = c / (env.length - lag);
      rate = SR / step / lag;
    }
  }
  return rate;
}

/** Just enough of an audio context to run the desk: remembers what was started, when, and every parameter write. */
function fakeContext(sampleRate = 48000) {
  const log = { now: 0, bad: 0, started: [] as { id: string; t: number; stop: number; offset: number; rate: number }[] };
  const param = () => {
    const p = { value: 1 }, note = (...a: number[]) => {
      if (!a.every(Number.isFinite)) log.bad++;
      return p;
    };
    return Object.assign(p, { setValueAtTime: note, setTargetAtTime: (v: number, t: number, k: number) => note((p.value = v), t, k), linearRampToValueAtTime: note, cancelScheduledValues: note });
  };
  const node = () => {
    const params = new Map<string, unknown>();
    return new Proxy({} as Record<string, unknown>, {
      get(o, k: string) {
        if (k in o) return o[k];
        if (k === 'connect') return (to: unknown) => to;
        if (k === 'disconnect') return () => undefined;
        if (k === 'buffer' || k === 'then') return null;
        if (!params.has(k)) params.set(k, param());
        return params.get(k);
      },
    });
  };
  const hall = node();
  const ctx = {
    get currentTime() { return log.now; },
    sampleRate, destination: node(), listener: node(), createConvolver: () => hall,
    createBuffer: (c: number, n: number, rate: number) => ({ duration: n / rate, sampleRate: rate, copyToChannel() {} }),
    createBufferSource() {
      const n = node(), entry = { id: '', t: 0, stop: Infinity, offset: 0, get rate() { return (n.playbackRate as AudioParam).value; } };
      n.start = (t = log.now, offset = 0) => {
        entry.t = t;
        entry.offset = offset;
        entry.id = (n.buffer as { duration: number }).duration.toFixed(5);
        log.started.push(entry);
      };
      n.stop = (t = log.now) => (entry.stop = t);
      return n;
    },
  };
  const make = new Proxy(ctx, { get: (o, k: string) => (k in o ? o[k as keyof typeof o] : k.startsWith('create') ? node : undefined) });
  return { ctx: make as unknown as BaseAudioContext, log, hall };
}

describe('audio', () => {
  it('stays silent and harmless without WebAudio', async () => {
    const a = createAudio(), v = { x: 1, y: 2, z: 3 } as never;
    await a.unlock();
    a.setVolumes({ master: 1, music: 1, sfx: 1 });
    a.listener(v, v);
    a.engine({ rpm: 1, load: 1, speed: 9, boost: 1, level: 4 });
    a.tires(1, 'dirt', 9);
    a.horn(true, 'boi');
    a.play('crash', { pos: v });
    a.music('city', 1);
    a.gasJingle(true);
    a.ambience({ river: 1, forest: 1, city: 1, crowd: 1, night: 1, rain: 1, wind: 1 });
    a.setPaused(true);
  });

  it('supplies a compatible convolution impulse on different output devices sharing a bank', () => {
    const bank = new Bank(bake);
    for (const rate of [44100, 48000, 96000]) {
      const { ctx, hall } = fakeContext(rate);
      new SoundStage(ctx, bank).tick();
      expect(hall.buffer).toMatchObject({ sampleRate: rate });
    }
  });

  it('tracks a passing bike without restarting it, limits traffic and retires voices when frames stop', () => {
    const { ctx, log } = fakeContext(), stage = new SoundStage(ctx, new Bank(() => ({ rate: 1000, ch: [new Float32Array(500)] })));
    const bike: TrafficSource = { id: 1, kind: 'motorbike', x: -8, y: 0, z: -3, heading: Math.PI / 2, speed: 12 };
    const traffic = { vehicles: [bike], velocity: { x: 0, z: 0 } };
    stage.ambience.set({ ...QUIET, traffic });
    const approaching = log.started[0].rate;
    log.now = 0.1;
    bike.x = 8;
    stage.ambience.set({ ...QUIET, traffic });
    expect(log.started).toHaveLength(1);
    expect(log.started[0].rate).toBeLessThan(approaching);
    for (let i = 2; i <= 30; i++) traffic.vehicles.push({ ...bike, id: i, x: 8 + i });
    const rival = { pos: { x: 1, y: 0, z: 4 }, speed: 14, heading: 0 };
    stage.ambience.set({ ...QUIET, traffic: { ...traffic, rival } });
    expect(log.started).toHaveLength(5);
    log.now = 2;
    stage.tick();
    expect(log.started.every((n) => n.stop < 3)).toBe(true);
  });

  it('alternates the two bois through complete, freshly shuffled rounds of Bumbá Rush', () => {
    const station = playlist(new Rng(17));
    const round = () => Array.from({ length: 20 }, () => station.next().value.url);
    const first = round(), second = round();
    expect(new Set(first).size).toBe(20);
    expect(new Set(second)).toEqual(new Set(first));
    expect(second).not.toEqual(first);
    const both = [...first, ...second];
    for (let i = 1; i < both.length; i++) {
      expect(both[i].includes('garantido-')).not.toBe(both[i - 1].includes('garantido-'));
    }
  });

  it('credits only audible recordings, resumes the same passage, and switches at the outro, not at preload', async () => {
    const { ctx, log } = fakeContext(), loads: string[] = [];
    const stage = new SoundStage(ctx, new Bank(() => null), async (url) => {
      loads.push(url);
      return { duration: 120 } as AudioBuffer;
    });
    const { music } = stage;
    music.set('river');
    expect(music.nowPlaying).toBeNull();
    await Promise.resolve();
    stage.tick();
    const first = music.nowPlaying!;
    expect(first.title && first.composer).toBeTruthy();
    const beat = 60 / first.bpm;
    log.now = 0.066 + 8 * beat;
    expect(stage.musicBeat).toBeCloseTo(8);
    log.now = 20;
    music.set('city', 0.8, 3);
    expect(log.started).toHaveLength(1);
    music.set('none');
    expect(music.nowPlaying).toBeNull();
    expect(log.started[0].stop).toBeLessThan(21);
    log.now = 30;
    music.set('city');
    expect(log.started[1].offset).toBe(20);
    expect(music.nowPlaying).toBe(first);
    expect(loads).toHaveLength(1);
    log.now = 121;
    stage.tick();
    await Promise.resolve();
    stage.tick();
    expect(loads).toHaveLength(2);
    expect(music.nowPlaying).toBe(first);
    log.now = 129.1;
    const before = stage.musicBeat;
    stage.tick();
    expect(stage.musicBeat).toBeCloseTo(before);
    expect(music.nowPlaying?.url).toBe(loads[1]);
    expect(music.nowPlaying?.title).not.toBe(first.title);
    expect(log.started).toHaveLength(3);
    log.now = music.clock!.origin + 120 / music.nowPlaying!.bpm;
    const landed = stage.musicBeat;
    expect(landed).toBeCloseTo(Math.round(landed));
    log.now += 240 / music.nowPlaying!.bpm;
    expect(stage.musicBeat - landed).toBeCloseTo(4);
  });

  it('never starts a late download over a different scene and retries after a failed song', async () => {
    const { ctx, log } = fakeContext();
    let attempts = 0;
    const stage = new SoundStage(ctx, new Bank(() => null), async () => {
      if (++attempts === 1) throw new Error('offline');
      return { duration: 120 } as AudioBuffer;
    });
    stage.music.set('city');
    await Promise.resolve();
    stage.tick();
    expect(stage.music.nowPlaying).toBeNull();
    expect(stage.music.clock).toBeDefined();
    log.now = 6;
    stage.tick();
    stage.music.set('garage');
    await Promise.resolve();
    stage.tick();
    expect(stage.music.nowPlaying).toBeNull();
    stage.music.set('river');
    expect(stage.music.nowPlaying).not.toBeNull();
    expect(attempts).toBe(2);
  });

  it('joins a rehearsal on the current bar, then leaves the drums playing when the radio is turned off', () => {
    const { ctx, log } = fakeContext(), stage = new SoundStage(ctx, new Bank((id) => ({
      rate: 1000, ch: [new Float32Array(id.startsWith('curral:') ? 16000 : 250)],
    })));
    stage.music.set('city');
    stage.tick();
    const clock = stage.music.clock!;
    log.now = clock.origin + 5.25 * clock.seconds;
    stage.ambience.set({ ...QUIET, curral: { team: 'garantido', near: 1, rehearsal: 1, x: 10, z: 15 } });
    stage.tick();
    const drums = log.started.find((n) => Number(n.id) === 16)!;
    expect(drums.offset).toBeCloseTo(5.25);
    expect(drums.rate * clock.seconds).toBeCloseTo(1);
    stage.music.set('none');
    stage.tick();
    expect(drums.stop).toBe(Infinity);
    expect(stage.musicBeat).toBeCloseTo(10.5);
    log.now += clock.seconds;
    expect(stage.musicBeat).toBeCloseTo(12.5);
    stage.ambience.set(QUIET);
    stage.tick();
    expect(drums.stop).toBeLessThan(log.now + 2);
  });

  it('engine fires once every two revolutions and never clips', () => {
    const idle = rev({ rpm: 0, load: 0, boost: 0, level: 2, speed: 0 }, 3);
    expect(pulseRate(idle, 7, 16)).toBeGreaterThan(10);
    expect(pulseRate(idle, 7, 16)).toBeLessThan(11.8);
    expect(pulseRate(rev({ rpm: 1, load: 1, boost: 0, level: 2, speed: 9 }, 2), 55, 95)).toBeCloseTo(73, -1);
    for (let level = 0; level < 5; level++) {
      const m = measure([rev({ rpm: 1, load: 1, boost: 1, level, speed: 25 }, 1)], SR);
      expect(m.finite && m.peak <= 1 && m.dc < 0.01, `level ${level}`).toBe(true);
    }
  });

  it('engine worklet source runs on its own', () => {
    let Made: (new () => { process(i: unknown, o: Float32Array[][], p: Record<string, number[]>): boolean }) | null = null;
    new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', engineWorkletSource())(class {}, (_: string, c: never) => (Made = c), 48000);
    const p = new Made!(), out = [new Float32Array(128)], params = Object.fromEntries(ENGINE_PARAMS.map((k) => [k, [k === 'level' ? 3 : 0.8]]));
    let peak = 0;
    for (let i = 0; i < 200; i++) {
      expect(p.process([], [out], params)).toBe(true);
      peak = Math.max(peak, ...out[0]);
    }
    expect(peak).toBeGreaterThan(0.05);
  });

  it('scores are well formed, in key, and long enough', () => {
    for (const [name, song] of Object.entries(SONGS)) {
      const scale = song.scale.split(' ');
      song.form.forEach((s, i) => {
        expect(parseChords(s.chords), `${name} ${i} chords`).toHaveLength(s.bars);
        for (const [inst, line] of Object.entries(s.lines ?? {})) {
          const { notes, steps } = parseLine(line, true);
          expect(steps, `${name} ${i} ${inst}`).toBe(s.bars * 8);
          for (const n of notes) expect(scale, `${name} ${i} ${inst}`).toContain(NOTES[n.midi % 12]);
        }
      });
      const t = compose(name as keyof typeof SONGS);
      expect(t.bars, name).toBeGreaterThanOrEqual(48);
      expect(t.events.every((e, i) => e.t < t.length && (i === 0 || e.t >= t.events[i - 1].t)), name).toBe(true);
      expect(t.ids.filter((id) => !instrumentRecipe(id)), name).toEqual([]);
    }
  });

  it('every sound effect starts and ends at rest', () => {
    for (const name of Object.keys(SFX) as SfxName[]) {
      for (let v = 0; v < SFX[name].n; v++) {
        const s = bake(`sfx:${name}:${v}`)!, m = measure(s.ch, s.rate);
        expect(m.finite && m.peak > 0.5 && m.peak < 0.98 && m.dc < 0.003, `${name} ${v}`).toBe(true);
        for (const c of s.ch) expect(Math.max(Math.abs(c[0]), Math.abs(c[c.length - 1])), `${name} ${v}`).toBeLessThan(0.002);
      }
    }
  }, 60000);

  it('loops join without a click', () => {
    for (const id of Object.keys(LOOPS)) {
      const s = bake(id)!;
      for (const c of s.ch) {
        let step = 0;
        for (let i = 1; i < c.length; i++) step = Math.max(step, Math.abs(c[i] - c[i - 1]));
        expect(Math.abs(c[0] - c[c.length - 1]), id).toBeLessThanOrEqual(step * 1.05);
      }
    }
  }, 60000);

  it('schedules every note once, ahead of time, across the repeat', () => {
    const { ctx, log } = fakeContext(), stage = new SoundStage(ctx, new Bank(() => ({ rate: 1000, ch: [new Float32Array(500)] }))), tune = tuneOf('garage');
    stage.music.set('garage', 1);
    let late = 0;
    for (; log.now < tune.length + 4; log.now += 0.05) {
      const from = log.started.length;
      stage.tick(0.4);
      late += log.started.slice(from).filter((n) => n.t < log.now).length;
    }
    const wrapped = tune.events.filter((e) => e.t < 4 + 0.4 - 0.06 - 0.05).length;
    expect(late).toBe(0);
    expect(log.bad).toBe(0);
    expect(Math.abs(log.started.length - tune.events.length - wrapped)).toBeLessThan(12);
  });

  it('runs the whole desk, with looped engine where worklets are missing', async () => {
    const { ctx, log } = fakeContext(), asked = new Set<string>();
    const stage = new SoundStage(ctx, new Bank((id) => {
      asked.add(id);
      return { rate: 1000, ch: [new Float32Array(500)] };
    }));
    await stage.engine.start();
    const horns = ['bibi', 'boi', 'barco', 'toada'] as const, floors = ['asphalt', 'dirt', 'wood', 'water'] as const, tracks = ['menu', 'river', 'festival', 'none', 'city'] as const;
    const effects = Object.keys(SFX) as SfxName[];
    for (let i = 0; i < 1200; i++, log.now += 1 / 60) {
      const k = Math.floor(i / 300);
      stage.engine.set({ rpm: (i % 90) / 90, load: i % 2, speed: 12, boost: 1, level: k });
      stage.tyres.set((i % 60) / 60, floors[k], 14, k / 3, i % 70 < 60);
      stage.horn.set(i % 100 < 50, horns[k]);
      stage.ambience.set({ river: 1, forest: 1, city: 1, crowd: 1, night: k / 3, rain: 0.5, wind: 1 });
      stage.gasTruck(k === 2);
      stage.music.set(tracks[Math.floor(i / 240)], i / 1200, k);
      if (i % 7 === 0) stage.shots.play(effects[(i / 7) % effects.length], i % 2 ? { x: i % 90, y: 0, z: 3 } : undefined);
      if (i % 3 === 0) stage.tick(0.4);
    }
    expect(log.bad).toBe(0);
    expect([...asked].filter((id) => id.startsWith('engine:3:')).length).toBeGreaterThan(3);
    expect(Math.max(...log.started.filter((n) => n.stop < Infinity).map((n) => n.stop - n.t))).toBeLessThan(60);
  });

  it('fallback engine loops are seamless', () => {
    for (const id of ['engine:0:0:8', 'engine:2:45:100', 'engine:4:100:100']) {
      const c = bake(id)!.ch[0], m = measure([c], SR);
      let step = 0;
      for (let i = 1; i < c.length; i++) step = Math.max(step, Math.abs(c[i] - c[i - 1]));
      expect(m.finite && m.momentary > -40, id).toBe(true);
      expect(Math.abs(c[0] - c[c.length - 1]), id).toBeLessThanOrEqual(step);
    }
  });
});
