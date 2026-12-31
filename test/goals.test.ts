import { describe, expect, it } from 'vitest';
import { Pedestrians } from '../src/actors/pedestrians';
import { Traffic } from '../src/actors/traffic';
import { KINDS } from '../src/actors/traffic/kinds';
import { Rng } from '../src/core/rng';
import { RouteBot } from '../src/game/bot';
import { LEVELS, MAX_LEVEL, PROLOGUE } from '../src/game/data';
import { FEATHERS, Game } from '../src/game/game';
import { DayGoals, type GoalKey } from '../src/game/goals';
import { makeJob } from '../src/game/jobs';
import type { World } from '../src/game/ports';
import { newSave } from '../src/game/progress';
import type { JobKind } from '../src/game/types';
import { STEP } from '../src/physics/physics';
import { MOTOCAR } from '../src/vehicle/spec';
import { PropSystem } from '../src/world/props';
import { makeWorld, routeDriver } from './stubs';

const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };

async function day(level: number, keys: GoalKey[], world?: World) {
  const g = new Game(world ?? await makeWorld());
  Object.assign(g.rng, new Rng(7));
  const save = newSave('garantido');
  Object.assign(save, { day: 2, pedalDone: PROLOGUE.length, level, fame: LEVELS[level - 1].fame, money: 250 });
  // Isolate fares and goal rewards from cash for feathers picked up along the routes.
  if (keys.includes('earn')) save.feathers = Array.from({ length: FEATHERS }, (_, i) => i);
  if (level >= 4) Object.assign(save.loadout, { engine: 3, tires: 2, straps: 2, suspension: 2 });
  g.progress.start(save);
  await g.startDay();
  // Pick a reproducible roll, not fabricated counters or lower targets.
  for (let seed = 0; seed < 500; seed++) {
    g.goals.roll(g.progress.s, new Rng(seed));
    if (keys.every(key => g.goals['items'].some(i => i.def.key === key))) return g;
  }
  throw Error(`No day offered ${keys} at level ${level}`);
}

function check(g: Game, ...keys: GoalKey[]) {
  for (let i = 0; i < 6; i++) g.fixed(idle);
  expect(g.progress.s.day).toBe(2);
  for (const key of keys) {
    const index = g.goals['items'].findIndex(i => i.def.key === key);
    expect(g.goals.list()[index], key).toMatchObject({ done: true });
    expect(g.goals['items'][index].paid, key).toBe(true);
  }
  expect(g.goals.claim()).toBe(0);
}

async function drive(g: Game, kind: JobKind, seed: number) {
  const job = makeJob({ ...g['jobContext'](), rng: new Rng(seed) }, kind);
  const driveTo = routeDriver(g, kind === 'gas' ? 11 : kind === 'race' ? 21 : 19);
  const before = g.progress.s.stats.jobs;
  let outcome = 'unfinished', fare = 0;
  g.w.ui.jobResult = r => { outcome = r.comment; fare = r.total; };
  await g.accept(job);
  expect(g.runner?.job).toBe(job);
  for (let i = 0; i < 240 / STEP && (g.runner || g.sim.locked); i++) {
    const target = g.runner?.goal;
    g.fixed(target && !g.sim.locked ? driveTo(target.x, target.z, g.runner?.phase === 'race' ? -30 : 2) : idle);
    if (i % 6 === 0) {
      g.frame(6 * STEP, 1);
      await Promise.resolve();
    }
  }
  expect(g.progress.s.stats.jobs, `${kind} ${seed}: ${outcome} (${g.sim.pos.x}, ${g.sim.pos.z})`).toBe(before + 1);
  return fare;
}

describe('daily goals', () => {
  it('finishes a day of propane jobs with pedestrians and traffic active', async () => {
    const w = await makeWorld();
    w.traffic = new Traffic(w.layout, w.physics, 'low');
    w.peds = new Pedestrians(w.layout, w.people, 'low');
    const g = await day(1, ['gas', 'stars'], w);
    for (const seed of [1, 2, 3]) await drive(g, 'gas', seed);
    expect(w.traffic.list().length).toBeGreaterThan(0);
    expect(w.peds.witness(g.sim.pos.x, g.sim.pos.z, 140)).not.toBeNull();
    check(g, 'jobs', 'gas', 'stars');
  }, 60000);

  it('keeps the passenger goal through buying the canopy and pays it out in the same shift', async () => {
    const g = await day(4, ['pax', 'earn']);
    const job = makeJob(g['jobContext'](), 'pax');
    expect(job.locked).toBeTruthy();
    await g.accept(job);
    expect(g.runner).toBeNull();
    const goals = g.goals.list();
    await g.openShop();
    g.buy('canopy');
    await g.closeShop();
    expect(g.progress.tier('canopy')).toBe(1);
    expect(g.goals.list()).toEqual(goals);
    let expected = g.progress.s.money;
    for (const seed of [1, 2, 3, 4]) expected += await drive(g, 'pax', seed);
    check(g, 'jobs', 'pax', 'earn');
    expect(g.progress.s.money).toBe(expected + goals.reduce((n, goal) => n + goal.reward, 0));
  }, 60000);

  it('wins a race against the actual rival', async () => {
    const g = await day(5, ['race']);
    await drive(g, 'race', 1);
    check(g, 'race');
  }, 60000);

  it('hits props and collects both runway feathers in a single drive', async () => {
    const w = await makeWorld();
    w.props = new PropSystem(w.physics, Array.from({ length: 16 }, (_, i) => {
      const x = -350 + i * 12, z = 690;
      return { kind: 'cone', x, z, y: w.layout.groundAt(x, z).y, rotY: 0 };
    }));
    const g = await day(MAX_LEVEL, ['smash', 'feather'], w);
    g.sim.teleport(-448, g.groundY(-448, 690), 690, Math.PI / 2);
    const bot = new RouteBot({ points: [{ x: -448, z: 690 }, { x: 50, z: 690 }], length: 498 }, { lane: 0 });
    for (let i = 0; i < 45 / STEP && g.sim.pos.x < 34; i++) {
      g.fixed(bot.drive(g.sim, STEP));
    }
    check(g, 'smash', 'feather');
  });

  it('credits close passes of moving traffic and banks their style combo', async () => {
    const w = await makeWorld();
    const traffic = new Traffic(w.layout, w.physics, 'high', 4);
    w.traffic = traffic;
    const g = await day(2, ['near', 'style'], w);
    for (let i = 0; i < 120; i++) g.fixed(idle);
    // Stage each approach, then let the physics and traffic systems decide if it was a clean pass.
    const passed = new Set<ReturnType<Traffic['list']>[number]>();
    for (let i = 0; i < 12; i++) {
      const v = traffic.list().find(v => !passed.has(v) && v.speed > 2.5 &&
        traffic.list().every(o => o === v || Math.hypot(o.x - v.x, o.z - v.z) > 16));
      if (!v) break;
      passed.add(v);
      const dx = Math.sin(v.heading), dz = Math.cos(v.heading);
      const gap = KINDS.find(k => k.name === v.kind)!.hw + MOTOCAR.halfW + 0.5;
      const x = v.x - 7 * dx - gap * dz, z = v.z - 7 * dz + gap * dx;
      g.sim.teleport(x, g.groundY(x, z), z, v.heading);
      g.sim.body.setLinvel({ x: 16 * dx, y: 0, z: 16 * dz }, true);
      for (let j = 0; j < 85; j++) g.fixed({ ...idle, throttle: 0.65 });
    }
    for (let i = 0; i < 5 / STEP; i++) g.fixed(idle);
    check(g, 'near', 'style');
  }, 15000);

  it('never asks for more feathers than remain on the map', () => {
    const s = newSave('caprichoso'), goals = new DayGoals();
    s.level = MAX_LEVEL;
    for (let n = 0; n <= FEATHERS; n++) {
      s.feathers = Array.from({ length: n }, (_, i) => i);
      for (let seed = 0; seed < 100; seed++) {
        goals.roll(s, new Rng(seed));
        for (const { def, target } of goals['items']) {
          if (def.key === 'feather') expect(target).toBeLessThanOrEqual(FEATHERS - n);
        }
      }
    }
  });
});
