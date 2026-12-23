import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { JOBS, STORY } from '../src/game/data';
import { GOODS } from '../src/game/goods';
import { JobBoard, makeJob, rollGood, type JobContext } from '../src/game/jobs';
import type { JobKind } from '../src/game/types';
import { STOCK, tuneFor } from '../src/vehicle/tune';
import { Layout } from '../src/world/layout';

const layout = new Layout();
const ctx = (level: number, seed = 1, bed = 2): JobContext => ({
  layout, rng: new Rng(seed), level, team: 'caprichoso', tune: tuneFor({ ...STOCK, team: 'caprichoso', bed, canopy: 2 }), tiers: () => 2, x: 0, z: 222,
});

describe('job generation', () => {
  it.each(Object.keys(JOBS) as JobKind[])('%s jobs are reachable and fairly priced', (kind) => {
    for (let i = 0; i < 40; i++) {
      const j = makeJob(ctx(JOBS[kind].level, i), kind);
      expect(Number.isFinite(j.distance) && j.distance > 60, `${kind} distance ${j.distance}`).toBe(true);
      expect(j.distance / j.time).toBeLessThan(11);
      expect(j.load.length).toBe(j.plan.reduce((s, p) => s + p.items, 0));
      for (const p of [j.pickup, ...j.plan]) expect(layout.nearestEdge(p.x, p.z).d, `${kind} stop at ${p.label}`).toBeLessThan(kind === 'boi' ? 90 : 8);
      expect(j.pay).toBeGreaterThan(18);
    }
  });

  it.each(GOODS.map((g) => [g.id, g] as const))('%s finds customers within reach, from the first bed to the last', (id, good) => {
    expect(GOODS.filter((g) => g.id === id)).toHaveLength(1);
    for (const [level, bed] of [[good.level ?? JOBS[good.kind].level, 0], [8, 3]]) for (let i = 0; i < 40; i++) {
      const c = ctx(level, i, bed), j = rollGood(c, good);
      expect(j.load.every((k) => k === good.cargo) && j.load.length >= 1 && j.load.length <= c.tune.slots).toBe(true);
      expect(j.plan.length).toBeLessThanOrEqual(good.stops ?? 1);
      expect(Math.min(...j.plan.map((p) => p.items))).toBeGreaterThan(0);
      let at = j.pickup;
      for (const p of j.plan) {
        const d = Math.hypot(p.x - at.x, p.z - at.z);
        expect(d >= good.reach[0] && d <= good.reach[1], `${at.label} -> ${p.label}: ${d.toFixed(0)} m`).toBe(true);
        at = p;
      }
    }
  });

  it('offers different dishes, never two on the same spot', () => {
    const b = new JobBoard();
    for (const level of [1, 3, 5, 8]) for (let seed = 0; seed < 60; seed++) {
      b.clear();
      b.refill(ctx(level, seed));
      const food = b.offers.filter((o) => o.kind === 'lanche' || o.kind === 'feira').map((o) => o.good!.id);
      expect(new Set(food).size).toBe(food.length);
      b.offers.forEach((o, i) => b.offers.slice(i + 1).forEach((q) => expect(Math.hypot(o.x - q.x, o.z - q.z), `${o.from} / ${q.from}`).toBeGreaterThan(5.4)));
    }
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
