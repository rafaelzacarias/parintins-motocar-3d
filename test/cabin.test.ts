import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Cabin } from '../src/game/cabin';
import { Game } from '../src/game/game';
import { makeJob } from '../src/game/jobs';
import { STEP } from '../src/physics/physics';
import { MotocarSim } from '../src/vehicle/sim';
import { makeWorld, startMotocar, stubMotocar } from './stubs';

describe('passengers', () => {
  it('count one crash once, however many bounces it takes, and never quit over a single hit', async () => {
    const w = await makeWorld();
    const g = new Game(w);
    const sim: MotocarSim = g.sim;
    const cabin = new Cabin(w.people, stubMotocar(), () => 0);
    cabin.wait([{ seed: 1 }, { seed: 2 }], sim.pos.x, sim.pos.z, 0);
    cabin.board();
    for (let t = 0; t < 4 && cabin.aboard < 2; t += STEP) cabin.step(STEP, sim);
    expect(cabin.aboard).toBe(2);
    const before = cabin.mood;
    cabin.crash(30);
    const after = cabin.mood;
    expect(before - after).toBeGreaterThan(0.1);
    expect(before - after).toBeLessThan(0.2);
    cabin.crash(30);
    expect(cabin.mood).toBe(after);
    for (let t = 0; t < 1; t += STEP) cabin.step(STEP, sim);
    const later = cabin.mood;
    cabin.crash(30);
    expect(cabin.mood).toBeLessThan(later);
  });

  it('tourists want a smooth ride, fans want thrills', async () => {
    const w = await makeWorld();
    const g = new Game(w);
    const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
    g.toTitle();
    startMotocar(g);
    await flush();
    for (const [kind, calm] of [['tourist', true], ['pax', false]] as const) {
      g.abandonJob();
      await g.accept(makeJob({ layout: w.layout, rng: new Rng(3), level: 6, team: 'garantido', tune: g.progress.tune, tiers: () => 2, x: 0, z: 222 }, kind));
      expect(g.runner?.job.kind).toBe(kind);
      expect(g.cabin.calm).toBe(calm);
    }
  });
});
