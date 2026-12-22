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
import { SFX } from '../src/audio/sfx';
import { SONGS } from '../src/audio/songs';
import type { SfxName } from '../src/core/contracts';

const SR = 32000;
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
function fakeContext() {
  const log = { now: 0, bad: 0, started: [] as { id: string; t: number; stop: number }[] };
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
  const ctx = {
    get currentTime() { return log.now; },
    sampleRate: 48000, destination: node(), listener: node(),
    createBuffer: (c: number, n: number, rate: number) => ({ duration: n / rate, id: '', copyToChannel() {} }),
    createBufferSource() {
      const n = node() as Record<string, unknown>, entry = { id: '', t: 0, stop: Infinity };
      n.start = (t = log.now) => {
        entry.t = t;
        entry.id = (n.buffer as { duration: number }).duration.toFixed(5);
        log.started.push(entry);
      };
      n.stop = (t = log.now) => (entry.stop = t);
      return n;
    },
  };
  const make = new Proxy(ctx, { get: (o, k: string) => (k in o ? o[k as keyof typeof o] : k.startsWith('create') ? node : undefined) });
  return { ctx: make as unknown as BaseAudioContext, log };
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
    const horns = ['bibi', 'boi', 'barco', 'toada'] as const, floors = ['asphalt', 'dirt', 'wood', 'water'] as const, tracks = ['menu', 'city', 'festival', 'none', 'city'] as const;
    for (let i = 0; i < 1200; i++, log.now += 1 / 60) {
      const k = Math.floor(i / 300);
      stage.engine.set({ rpm: (i % 90) / 90, load: i % 2, speed: 12, boost: 1, level: k });
      stage.tyres.set((i % 60) / 60, floors[k], 14);
      stage.horn.set(i % 100 < 50, horns[k]);
      stage.ambience.set({ river: 1, forest: 1, city: 1, crowd: 1, night: k / 3, rain: 0.5, wind: 1 });
      stage.gasTruck(k === 2);
      stage.music.set(tracks[Math.floor(i / 240)], i / 1200);
      if (i % 7 === 0) stage.shots.play((Object.keys(SFX) as SfxName[])[i % 43], i % 2 ? { x: i % 90, y: 0, z: 3 } : undefined);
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
