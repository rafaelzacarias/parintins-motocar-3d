import { describe, expect, it } from 'vitest';
import { createParked, Traffic } from '../src/actors/traffic';
import { RouteBot } from '../src/game/bot';
import { STEP } from '../src/physics/physics';
import { MotocarSim } from '../src/vehicle/sim';
import { STOCK, tuneFor } from '../src/vehicle/tune';
import { createArena, createCurrais } from '../src/world/arena';
import { createBuildings } from '../src/world/buildings';
import { createCityLandmarks } from '../src/world/landmarks/city';
import { createRiverLandmarks } from '../src/world/landmarks/river';
import { createVegetation } from '../src/world/nature';
import { PropSystem } from '../src/world/props';
import { Layout, pointInPoly } from '../src/world/layout';
import { createStreets } from '../src/world/streets';
import { installFakeDom } from './fakeDom';
import { makeWorld } from './stubs';

installFakeDom();

/** The complete collision world: every wall, pole, tree, prop and moving vehicle. */
async function city() {
  const w = await makeWorld();
  const { layout, physics } = w;
  const streets = createStreets(layout, 'low');
  const mods = [streets, createBuildings(layout, 'low'), createArena(layout, 'low'), createCurrais(layout, 'low'), createRiverLandmarks(layout, 'low'), createCityLandmarks(layout, 'low'), createVegetation(layout, 'low'), createParked(layout)];
  for (const m of mods) physics.addStatic(m.colliders);
  const props = new PropSystem(physics, streets.props ?? []);
  const traffic = new Traffic(layout, physics, 'low');
  return { layout, physics, props, traffic };
}

describe('the assembled city', () => {
  it('keeps every house inside its block', () => {
    const L = new Layout();
    const outside = L.lots.filter((l) => !pointInPoly(l.x - Math.sin(l.heading) * 2, l.z - Math.cos(l.heading) * 2, L.blocks[l.blockId].inner));
    expect(outside.map((l) => l.id)).toEqual([]);
  });

  it('every place and a sample of addresses can be reached by road', async () => {
    const { layout, physics, traffic } = await city();
    const targets = [
      ...layout.places.map((p) => ({ name: p.name, ...p.stop })),
      ...layout.lots.filter((l, i) => l.kind !== 'vacant' && i % 83 === 0).map((l) => ({ name: layout.lotAddress(l), ...l.stop })),
      { name: 'arena floor', x: 0, z: 491, heading: 0 },
    ];
    const sim = new MotocarSim(physics, tuneFor({ ...STOCK, team: 'garantido' }));
    const start = layout.place('oficina').stop;
    sim.teleport(start.x, layout.groundAt(start.x, start.z).y, start.z, start.heading);
    let hits = 0;
    sim.events.on('impact', (e) => { if (e.speed > 2.6 && e.tag !== 'prop') hits++; });
    const failed: string[] = [];
    const resets: string[] = [];
    let total = 0;
    for (const t of targets) {
      const route = layout.route(sim.pos.x, sim.pos.z, t.x, t.z);
      route.points.push({ x: t.x, z: t.z });
      const bot = new RouteBot(route, { cruise: 12.5, stopRadius: 1.6, lane: 1.7 });
      const limit = route.length / 3.2 + 30;
      let s = 0, still = 0;
      const last = { x: sim.pos.x, z: sim.pos.z };
      while (s < limit && Math.hypot(sim.pos.x - t.x, sim.pos.z - t.z) > 4.6) {
        sim.step(bot.drive(sim, STEP));
        traffic.step(STEP, { pos: sim.pos, vel: sim.vel, heading: sim.heading, honking: false, hornPower: 0 });
        physics.step();
        sim.after();
        s += STEP;
        still += STEP;
        if (Math.hypot(sim.pos.x - last.x, sim.pos.z - last.z) > 4) {
          still = 0;
          last.x = sim.pos.x;
          last.z = sim.pos.z;
        } else if (still > 14) {
          // What a player does when wedged: press R.
          still = 0;
          resets.push(`${sim.pos.x.toFixed(0)},${sim.pos.z.toFixed(0)}`);
          const e = layout.nearestEdge(sim.pos.x, sim.pos.z);
          const onward = layout.route(e.x, e.z, t.x, t.z).points.find((p) => Math.hypot(p.x - e.x, p.z - e.z) > 4) ?? t;
          sim.teleport(e.x, layout.groundAt(e.x, e.z).y, e.z, Math.atan2(onward.x - e.x, onward.z - e.z));
        }
      }
      total += s;
      if (s >= limit) {
        failed.push(`${t.name} (${t.x.toFixed(0)},${t.z.toFixed(0)}): stuck at ${sim.pos.x.toFixed(1)},${sim.pos.y.toFixed(1)},${sim.pos.z.toFixed(1)}`);
        sim.teleport(t.x, layout.groundAt(t.x, t.z).y, t.z, t.heading);
      }
    }
    expect(failed).toEqual([]);
    expect(resets.length, `wedged at ${resets.join(' | ')}`).toBeLessThanOrEqual(4);
    // Mostly brushes with traffic; a wall across a road would show up as dozens.
    expect(hits / (total / 60)).toBeLessThan(3);
  }, 400000);
});
