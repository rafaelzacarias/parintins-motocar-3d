import { describe, expect, it } from 'vitest';
import { tr } from '../src/core/lang';
import { Rng } from '../src/core/rng';
import { JOBS, PROLOGUE, STORY } from '../src/game/data';
import { GOODS } from '../src/game/goods';
import { JobBoard, jobFrom, makeJob, menu, OUTPOSTS, rollGood, ROSTER, type JobContext } from '../src/game/jobs';
import { MOVES, slotsOf } from '../src/game/moves';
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
      for (const p of [j.pickup, ...j.plan]) {
        const drive = layout.places.find((q) => q.id === p.place)?.driveIn;
        const entry = drive?.path[0] ?? p;
        expect(layout.nearestEdge(entry.x, entry.z).d, `${kind} access to ${p.label}`).toBeLessThan(kind === 'boi' ? 90 : 8);
        if (drive) expect(p).toMatchObject({ x: drive.x, z: drive.z, px: drive.px, pz: drive.pz });
      }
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
        expect(d >= good.reach[0] && d <= ((p.place && good.far) || good.reach[1]), `${at.label} -> ${p.label}: ${d.toFixed(0)} m`).toBe(true);
        at = p;
      }
    }
  });

  it('offers different dishes, never two on the same spot', () => {
    const b = new JobBoard();
    for (const level of [1, 3, 5, 8]) for (let seed = 0; seed < 60; seed++) {
      b.clear();
      b.refill(ctx(level, seed));
      const food = b.offers.filter((o) => ['lanche', 'feira', 'bebida'].includes(o.kind) && menu(o.kind, level).length > 1).map((o) => o.good!.id);
      expect(new Set(food).size).toBe(food.length);
      const sizes = b.offers.flatMap((o) => o.move ?? []);
      expect(new Set(sizes).size).toBe(sizes.length);
      b.offers.forEach((o, i) => b.offers.slice(i + 1).forEach((q) => expect(Math.hypot(o.x - q.x, o.z - q.z), `${o.from} / ${q.from}`).toBeGreaterThan(5.4)));
    }
  });

  it('house moves come in every size the bed can take, plus a locked glimpse of the next', () => {
    const pay: number[] = [];
    for (let bed = 0; bed < 4; bed++) {
      const slots = tuneFor({ ...STOCK, team: 'caprichoso', bed }).slots, seen = new Set<string>(), paid: number[] = [];
      for (let seed = 0; seed < 300; seed++) {
        const j = makeJob({ ...ctx(6, seed, bed), tiers: () => bed }, 'move'), m = j.move!;
        seen.add(`${m.id}${j.locked ? ' locked' : ''}`);
        expect(slotsOf(j.load) <= slots, `${j.load} on ${slots} slots`).toBe(!j.locked);
        expect(j.tags[0]).toBe(tr(m.tag));
        expect(j.tags.some((t) => /^rol/.test(t)), j.load.join()).toBe(j.load.some((k) => k === 'botijao' || k === 'galao'));
        if (m.bed === bed) paid.push(j.pay / (12 + j.distance * 0.055));
      }
      expect([...seen].sort()).toEqual(MOVES.filter((m) => m.bed <= bed + 1).map((m) => `${m.id}${m.bed > bed ? ' locked' : ''}`).sort());
      pay.push(paid.reduce((a, b) => a + b, 0) / paid.length);
    }
    pay.reduce((a, b) => (expect(b, `${pay}`).toBeGreaterThan(a * 1.15), b));
  });

  it('every story mission can be generated', () => {
    for (const s of [...PROLOGUE, ...STORY]) {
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

describe('missions beyond the busy streets', () => {
  const [country] = OUTPOSTS;

  const groupOf = (o: { outpost: string | null }) => OUTPOSTS.findIndex((ids) => ids.includes(o.outpost!));

  it('always has some out of town and at its edges, on top of the ones in town', () => {
    const town = ROSTER.filter((g) => g < 0).length;
    // With every part fitted and with none: a job nobody can take is no reason to drive out there.
    for (const tier of [0, 2]) for (let level = 1; level <= 8; level++) for (let seed = 0; seed < 25; seed++) {
      const b = new JobBoard();
      b.refill({ ...ctx(level, seed), tiers: () => tier });
      const far = b.offers.filter((o) => o.outpost);
      OUTPOSTS.forEach((ids, i) => expect(far.filter((o) => groupOf(o) === i), `${ids} at level ${level}`).toHaveLength(ROSTER.filter((g) => g === i).length));
      expect(far.map((o) => o.locked)).toEqual(far.map(() => null));
      expect(b.offers.length - far.length).toBeGreaterThanOrEqual(town - 1);
    }
  });

  it('keeps mixing near and far on the phone as offers come and go', () => {
    const b = new JobBoard(), c = ctx(4, 3);
    for (let i = 0; i < 40; i++) {
      b.refill(c);
      if (b.offers.length === ROSTER.length) expect(b.offers.map(groupOf)).toEqual(ROSTER);
      b.offers.splice(c.rng.int(0, b.offers.length - 1), 1);
      b.offers.shift();
    }
  });

  it('every outpost has work from the first day on, with the motocar as grandpa left it', () => {
    const stock = { ...ctx(1), tune: tuneFor({ ...STOCK, team: 'caprichoso' }), tiers: () => 0 };
    for (const id of OUTPOSTS.flat()) {
      const at = layout.shops.find((s) => s.id === id)?.lot.stop ?? layout.place(id).driveIn ?? layout.place(id).stop;
      for (let i = 0; i < 10; i++) {
        const j = jobFrom(stock, id);
        expect(j, id).toMatchObject({ outpost: id, locked: null, x: at.x, z: at.z });
        expect(j!.distance, `${id}: ${j!.title}`).toBeGreaterThan(150);
      }
    }
  });

  it('keeps the passenger client and outpost pickup together', () => {
    let rides = 0;
    for (const id of country) for (let seed = 0; seed < 40; seed++) {
      const j = jobFrom(ctx(3, seed), id);
      if (!j || j.kind !== 'pax') continue;
      rides++;
      expect(j.outpost).toBe(id);
      expect(j.pickup.place).toBe(id);
      expect(j.local?.name).toBe(j.client);
      expect(j.face).toBe(j.riders[0]);
      expect(j.face?.seed).toBe(j.local?.look.seed);
    }
    expect(rides).toBeGreaterThan(0);
  });

  it('takes the outposts in turns, so none is forgotten', () => {
    for (let seed = 0; seed < 40; seed++) {
      const b = new JobBoard(), c = ctx(1, seed), seen = new Set<string>();
      for (let round = 0; round < 6; round++) {
        b.offers = b.offers.filter((o) => !o.outpost);
        b.refill(c);
        for (const o of b.offers) if (o.outpost) seen.add(o.outpost);
      }
      expect([...seen].sort(), `seed ${seed}`).toEqual(OUTPOSTS.flat().sort());
    }
  });

  it('jobs that start in town lead out there too', () => {
    const reached = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const b = new JobBoard();
      b.refill(ctx(1, seed));
      for (const o of b.offers) if (!o.outpost) for (const p of o.plan) if (p.place) reached.add(p.place);
    }
    expect(country.filter((id) => !reached.has(id))).toEqual([]);
  });

  it('keeps the road to Festival night in town, then opens up Macurany for the honey run', () => {
    for (const s of [...PROLOGUE, ...STORY]) for (let seed = 0; seed < 20; seed++) {
      const j = makeJob(ctx(s.level, seed), s.kind, s);
      expect([j.pickup, ...j.plan].filter((p) => country.includes(p.place!)).map((p) => p.place)).toEqual(s.epilogue === 'mel' ? ['macurany'] : []);
      expect(j.gates.every((g) => g.z < 600)).toBe(true);
    }
  });
});
