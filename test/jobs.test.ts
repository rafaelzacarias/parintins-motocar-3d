import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { JobBoard, makeJob, type JobContext } from '../src/game/jobs';
import { JOBS, STORY } from '../src/game/data';
import type { JobKind } from '../src/game/types';
import { STOCK, tuneFor } from '../src/vehicle/tune';
import { Layout } from '../src/world/layout';

const layout = new Layout();
const ctx = (level: number, seed = 1): JobContext => ({
  layout, rng: new Rng(seed), level, team: 'caprichoso', tune: tuneFor({ ...STOCK, team: 'caprichoso', bed: 2, canopy: 2 }), tiers: () => 2, x: 0, z: 222,
});

describe('job generation', () => {
  it.each(Object.keys(JOBS) as JobKind[])('%s jobs are reachable and fairly priced', (kind) => {
    const pays: number[] = [], dists: number[] = [];
    for (let i = 0; i < 40; i++) {
      const j = makeJob(ctx(JOBS[kind].level, i), kind);
      expect(Number.isFinite(j.distance) && j.distance > 60, `${kind} distance ${j.distance}`).toBe(true);
      expect(j.distance / j.time).toBeLessThan(11);
      expect(j.load.length).toBe(j.plan.reduce((s, p) => s + p.items, 0));
      for (const p of [j.pickup, ...j.plan]) expect(layout.nearestEdge(p.x, p.z).d, `${kind} stop at ${p.label}`).toBeLessThan(kind === 'boi' ? 90 : 8);
      pays.push(j.pay);
      dists.push(j.distance);
    }
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    console.log(`${kind.padEnd(8)} L${JOBS[kind].level} pay ${avg(pays).toFixed(0)} dist ${avg(dists).toFixed(0)}`);
  });

  it('every story mission can be generated', () => {
    for (const s of STORY) {
      const j = makeJob(ctx(s.level), s.kind, s);
      expect(j.pay).toBe(s.pay);
      expect(j.storyId).toBe(s.id);
    }
  });

  it('the board stays varied and full', () => {
    const b = new JobBoard();
    for (const level of [1, 3, 8]) {
      b.clear();
      b.refill(ctx(level));
      expect(b.offers.length).toBeGreaterThanOrEqual(4);
      expect(new Set(b.offers.map((o) => o.kind)).size).toBeGreaterThan(1);
    }
  });
});
