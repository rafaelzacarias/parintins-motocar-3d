import { describe, expect, it } from 'vitest';
import { Stunts } from '../src/game/stunts';
import type { MotocarSim } from '../src/vehicle/sim';

describe('stunts', () => {
  const setup = () => {
    const s = new Stunts(), sim = { driftTime: 0, tiltTime: 0, speed: 10, boosting: false, tune: { topSpeed: 20, boostSeconds: 3 } }, log: string[] = [];
    s.events.on('charge', (e) => log.push(`charge ${e.level}`));
    s.events.on('trick', (e) => log.push(e.tier));
    s.events.on('bank', (e) => log.push(`bank ${e.total}`));
    const run = (seconds: number, key?: 'driftTime' | 'tiltTime') => {
      for (let t = 0; t < seconds - 1e-6; t += 0.05) {
        if (key) sim[key] += 0.05;
        s.step(0.05, sim as unknown as MotocarSim);
      }
      sim.driftTime = sim.tiltTime = 0;
      s.step(0.05, sim as unknown as MotocarSim);
    };
    return { s, log, run };
  };

  it('announces each threshold once, and only what letting go then pays', () => {
    const { log, run } = setup();
    run(0.5, 'driftTime');
    expect(log).toEqual([]);
    run(1, 'driftTime');
    expect(log).toEqual(['charge 1', 'good']);
    log.length = 0;
    run(2.5, 'driftTime');
    expect(log).toEqual(['charge 1', 'charge 2', 'great']);
    log.length = 0;
    run(0.8, 'tiltTime');
    expect(log).toEqual(['charge 1', 'great']);
  });

  it('counts down to banking the points and shows the total for a moment', () => {
    const { s, log, run } = setup();
    s.smash();
    expect(s.left).toBe(1);
    run(1.7);
    expect(s.left).toBeCloseTo(0.5, 1);
    run(1.7);
    expect(log.at(-1)).toBe('bank 40');
    expect(s.active).toBe(false);
    expect(s.saved).toMatchObject({ total: 40, mult: 1 });
    expect(s.saved.t).toBeGreaterThan(0);
    run(1.2);
    expect(s.saved.t).toBeLessThanOrEqual(0);
  });
});