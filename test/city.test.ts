import { Quaternion, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createParked, Traffic } from '../src/actors/traffic';
import { RouteBot } from '../src/game/bot';
import { GROUP, groups, RAPIER, STEP } from '../src/physics/physics';
import { MotocarSim, type DriveInput } from '../src/vehicle/sim';
import { MOTOCAR } from '../src/vehicle/spec';
import { STOCK, tuneFor } from '../src/vehicle/tune';
import type { FrameCtx } from '../src/core/contracts';
import { createArena, createCurrais } from '../src/world/arena';
import { createBuildings } from '../src/world/buildings';
import { createCityLandmarks } from '../src/world/landmarks/city';
import { createRiverLandmarks } from '../src/world/landmarks/river';
import { createVegetation } from '../src/world/nature';
import { PropSystem } from '../src/world/props';
import { ENSAIO_END, Layout, alongPoly, pointInPoly, rehearsalZone } from '../src/world/layout';
import { streetEvent } from '../src/world/streetEvent';
import { SHOPS } from '../src/world/shops';
import { createStreets } from '../src/world/streets';
import { buildStreetArt } from '../src/world/streets/art';
import { Ground, groundY } from '../src/world/streets/ground';
import { ChunkSet } from '../src/world/streets/meshbuf';
import { buildRoads } from '../src/world/streets/roads';
import { buildValetas } from '../src/world/streets/valetas';
import { terrainHeight } from '../src/world/terrain';
import { installFakeDom } from './fakeDom';
import { makeWorld } from './stubs';

installFakeDom();

/** The complete collision world: every wall, pole, tree, prop and moving vehicle. */
async function city() {
  const w = await makeWorld();
  const { layout, physics } = w;
  const streets = createStreets(layout, 'low');
  const mods = [streets, createBuildings(layout, 'low'), createArena(layout, 'low'), createCurrais(layout, 'low'), createRiverLandmarks(layout, 'low'), createCityLandmarks(layout, 'low'), createVegetation(layout, 'low'), createParked(layout, streets.props)];
  for (const m of mods) physics.addStatic(m.colliders);
  const props = new PropSystem(physics, streets.props ?? []);
  const traffic = new Traffic(layout, physics, 'low');
  return { layout, physics, props, traffic };
}

describe('the assembled city', () => {
  it('leads the motocar through each landmark entrance to a clear bay and back out', async () => {
    const { layout, physics } = await city();
    physics.step();
    const home = layout.place('oficina').stop;
    const body = new RAPIER.Cuboid(MOTOCAR.halfW + 0.12, 0.62, MOTOCAR.halfL);
    const up = new Vector3(0, 1, 0);
    const obstructions: string[] = [];
    for (const p of layout.places) {
      const stop = p.driveIn;
      if (!stop) continue;
      const { path, x, z, px, pz } = stop;
      expect(Math.hypot(x - p.stop.x, z - p.stop.z), p.id).toBeGreaterThan(10);
      expect(layout.route(home.x, home.z, x, z).points.slice(1 - path.length)).toEqual(path.slice(1));
      expect(layout.route(x, z, home.x, home.z).points.slice(0, path.length - 1)).toEqual(path.slice(1).reverse());
      const check = (x: number, z: number, heading: number, who: string) => {
        const y = layout.groundAt(x, z).y;
        const hit = physics.raycast(x, y + 1.3, z, 0, -1, 0, 2);
        const rot = new Quaternion().setFromAxisAngle(up, heading);
        if (hit && who === 'driver') rot.premultiply(new Quaternion().setFromUnitVectors(up, new Vector3(hit.nx, hit.ny, hit.nz)));
        const shape = who === 'driver' ? body : new RAPIER.Cylinder(0.7, 0.28);
        const obstacle = physics.world.intersectionWithShape({ x, y: y + 1, z }, rot, shape, undefined, groups(0xffff, GROUP.STATIC));
        if (!hit || Math.abs(hit.y - y) > 0.25 || obstacle) {
          obstructions.push(`${p.id} ${who} ${x.toFixed(1)},${z.toFixed(1)}: ${obstacle ? physics.infoOf(obstacle).tag : `ground ${y} vs ${hit?.y}`}`);
          return false;
        }
        return true;
      };
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], dx = path[i].x - a.x, dz = path[i].z - a.z;
        const n = Math.ceil(Math.hypot(dx, dz) / 0.4);
        for (let k = 0; k <= n; k++) if (!check(a.x + dx * k / n, a.z + dz * k / n, Math.atan2(dx, dz), 'driver')) break;
      }
      check(px, pz, 0, 'client');
    }
    expect(obstructions).toEqual([]);
  }, 60_000);

  it('stops the motocar at either rehearsal gate but lets it drive beside the walls', async () => {
    const { layout, physics } = await city();
    const sim = new MotocarSim(physics, tuneFor({ ...STOCK, team: 'garantido' }));
    for (const team of ['garantido', 'caprichoso'] as const) {
      const event = layout.streetEvent = streetEvent(layout, 'rehearsal', team);
      const road = layout.edges[event.edge!], mid = alongPoly(road.pts, road.length / 2);
      physics.step();
      for (const dir of [-1, 1]) {
        const run = (offset: number) => {
          const x = mid.x - dir * (ENSAIO_END + 6) * mid.dx - offset * mid.dz;
          const z = mid.z - dir * (ENSAIO_END + 6) * mid.dz + offset * mid.dx;
          sim.teleport(x, layout.groundAt(x, z).y, z, Math.atan2(dir * mid.dx, dir * mid.dz));
          let furthest = -Infinity;
          for (let t = 0; t < 7 && furthest < ENSAIO_END + 2; t += STEP) {
            sim.step({ steer: 0, throttle: 1, brake: 0, handbrake: false, boost: false });
            physics.step();
            sim.after();
            const { along } = rehearsalZone(road, sim.pos.x, sim.pos.z);
            furthest = Math.max(furthest, dir * along);
          }
          return furthest;
        };
        const gate = run(0);
        expect(gate).toBeGreaterThan(-ENSAIO_END - 2);
        expect(gate).toBeLessThan(-ENSAIO_END);
        expect(run(dir * (road.width / 2 + 1.05)), `${team}, side ${dir}`).toBeGreaterThan(ENSAIO_END);
      }
    }
    sim.dispose();
  }, 60_000);

  it('keeps every house inside its block', () => {
    const L = new Layout();
    const outside = L.lots.filter((l) => !pointInPoly(l.x - Math.sin(l.heading) * 2, l.z - Math.cos(l.heading) * 2, L.blocks[l.blockId].inner));
    expect(outside.map((l) => l.id)).toEqual([]);
  });

  it('gives every named shop a shop of its own, close to where it was asked for', () => {
    const L = new Layout();
    expect(L.shops.map((s) => s.id)).toEqual(SHOPS.map((s) => s.id));
    expect(new Set([...L.shops.map((s) => s.id), ...L.places.map((p) => p.id)]).size).toBe(L.shops.length + L.places.length);
    expect(new Set(L.shops.map((s) => s.lot)).size).toBe(L.shops.length);
    for (const [i, s] of L.shops.entries()) {
      expect(s.lot.kind).toBe('shop');
      expect(Math.hypot(s.lot.x - SHOPS[i].x, s.lot.z - SHOPS[i].z), s.name).toBeLessThan(40);
      expect(L.lotAddress(s.lot)).toBe(s.name);
    }
  });

  it('never leaves a curral empty, and puts nobody inside a wall but one vendor per stall', () => {
    const L = new Layout(), { gatherings, colliders } = createCurrais(L, 'low');
    for (const [night, festival, rain] of [[0, 0, 0], [0, 0, 1], [0.5, 0, 0], [1, 0, 0], [1, 1, 0]]) {
      const c = { night, festival, rain } as FrameCtx;
      for (const team of ['garantido', 'caprichoso']) {
        const here = gatherings.reduce((n, g) => n + g.points.filter((p) => p.team === team).length * g.density(c), 0);
        expect(here, `${team} at night ${night}, festival ${festival}, rain ${rain}`).toBeGreaterThan(100);
      }
    }
    const people = gatherings.flatMap((g) => g.points), within = new Map<object, number>();
    for (const p of people) {
      expect(pointInPoly(p.x, p.z, L.blocks.find((b) => b.placeId === `curral_${p.team}`)!.inner)).toBe(true);
      // The box of the bleachers is taller than their lowest steps, planters are only knee-high.
      const head = p.y + 1.5, knee = p.y + 0.4;
      for (const k of colliders) {
        if (k.kind === 'box') {
          const a = k.rotY ?? 0, dx = p.x - k.pos[0], dz = p.z - k.pos[2];
          const inside = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < k.half[0] && Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < k.half[2] && Math.abs(head - k.pos[1]) < k.half[1];
          if (inside) within.set(k, (within.get(k) ?? 0) + 1);
        } else if (k.kind === 'cyl' && Math.hypot(p.x - k.pos[0], p.z - k.pos[2]) < k.r && Math.abs(knee - k.pos[1]) < k.halfH) within.set(k, (within.get(k) ?? 0) + 1);
      }
    }
    const stalls = colliders.filter((k) => k.tag === 'kiosk');
    expect(stalls.filter((k) => k.kind === 'cyl' && k.pos[0] < 0)).toHaveLength(5);
    expect(stalls.filter((k) => k.kind === 'box' && k.pos[0] > 0)).toHaveLength(4);
    expect(within).toEqual(new Map(stalls.map((k) => [k, 1])));
    const crammed = people.filter((p, i) => people.some((q, j) => j > i && Math.hypot(p.x - q.x, p.z - q.z) < 0.4));
    expect(crammed.length).toBe(0);
  });

  it('paints both sides of Av. Amazonas but leaves the driving lines clear', () => {
    const layout = new Layout(), ground = new Ground();
    buildStreetArt(layout, ground);
    const paint = ground.build();
    const probe = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    for (const e of layout.edges.filter((e) => e.median)) {
      const painted = (offset: number) => {
        for (let s = 0; s < e.length; s++) {
          const { x, z, dx, dz } = alongPoly(e.pts, s);
          probe.ray.origin.set(x - dz * offset, 20, z + dx * offset);
          if (probe.intersectObjects(paint).length) return true;
        }
        return false;
      };
      for (const side of [-1, 1]) {
        expect(painted(side * (e.width / 2 - 1))).toBe(true);
        const lane = side * layout.laneOffset(e);
        for (const dx of [-MOTOCAR.halfW, 0, MOTOCAR.halfW]) expect(painted(lane + dx)).toBe(false);
      }
    }
  });

  it('has a lombada on most blocks and a valeta at many corners, clear of every landmark', () => {
    const L = new Layout(), street = (b: { x: number; z: number }) => L.edges[L.nearestEdge(b.x, b.z).edge];
    const lombadas = L.bumps.filter((b) => b.rise > 0), valetas = L.bumps.filter((b) => b.rise < 0);
    expect(lombadas.length).toBeGreaterThan(80);
    expect(valetas.length).toBeGreaterThan(40);
    expect(new Set(lombadas.map(street)).size).toBe(lombadas.length);
    expect(lombadas.filter((b) => street(b).median || street(b).surface !== 'asphalt')).toEqual([]);
    for (const b of valetas) {
      const [corner] = [...L.nodes].sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
      // Nobody who stays on the street it runs along ever touches it.
      const along = corner.edges.map((id) => ({ e: L.edges[id], q: L.nearestEdge(b.x, b.z, (o) => o.id === id) })).filter(({ q }) => Math.abs(q.dx * Math.sin(b.heading) + q.dz * Math.cos(b.heading)) < 0.5);
      expect(along.length).toBeGreaterThan(0);
      for (const { e, q } of along) expect(q.d).toBeGreaterThan(e.width / 2 + b.length / 2);
      expect(L.blockAt(b.x, b.z)).toBeNull();
    }
    const stops = L.places.map((p) => p.stop);
    expect(L.bumps.filter((b) => stops.some((s) => Math.hypot(s.x - b.x, s.z - b.z) < (b.rise > 0 ? 14 : 8)))).toEqual([]);
  });

  it('draws a valeta exactly where wheels and feet sink into it', async () => {
    const { layout, physics } = await makeWorld();
    const valetas = layout.bumps.filter((b) => b.rise < 0), ground = new Ground(valetas);
    buildRoads(layout, ground, new ChunkSet(120), false);
    buildValetas(layout, ground);
    const sheets = ground.build(), probe = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    physics.step();
    for (const b of valetas.filter((_, i) => i % 6 === 0)) {
      const fx = Math.sin(b.heading), fz = Math.cos(b.heading);
      for (const u of [-3, 0.7, 3]) for (const v of [-1.5, -0.8, 0, 0.5, 1.5]) {
        const x = b.x - fz * u + fx * v, z = b.z + fx * u + fz * v, depth = Math.abs(v) < 1.2 ? 0.11 * (1 - (v / 1.2) ** 2) : 0;
        expect(terrainHeight(x, z) - layout.groundAt(x, z).y).toBeCloseTo(depth, 6);
        // Slabs and asphalt are a few millimetres apart, and the round section is drawn in flat facets.
        probe.ray.origin.set(x, 30, z);
        const drawn = probe.intersectObjects(sheets)[0].point.y;
        expect(Math.abs(groundY(x, z) - depth - drawn)).toBeLessThan(0.01);
        expect(Math.abs(physics.raycast(x, 30, z, 0, -1, 0, 60)!.y - drawn)).toBeLessThan(0.03);
      }
    }
  });

  it('holding reverse gets out of the tightest crashes, but does not fight what is behind', async () => {
    const { layout, physics } = await city();
    const sim = new MotocarSim(physics, tuneFor({ ...STOCK, team: 'garantido' }));
    const step = (i: Partial<DriveInput>) => {
      sim.step({ steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false, ...i });
      physics.step();
      sim.after();
    };
    const moved = (seconds: number, i: Partial<DriveInput>) => {
      const x = sim.pos.x, z = sim.pos.z;
      let far = 0;
      for (let t = 0; t < seconds; t += STEP) {
        step(i);
        far = Math.max(far, Math.hypot(sim.pos.x - x, sim.pos.z - z));
      }
      return far;
    };
    // Start, heading and steering of runs that end wedged: bus stop and wall, riverside railing and pole, food cart, corner pole.
    const crashes = [[-44, 258.62, 1.863, 0.205], [390.59, 35.06, 3.58, -0.356], [-88, 193.14, 3.763, -0.17], [-192.24, 494, 0.887, -0.189]];
    const stuck: string[] = [];
    for (const [x, z, h, steer] of crashes) {
      sim.teleport(x, layout.groundAt(x, z).y, z, h);
      moved(0.4, {});
      moved(2.5, { throttle: 1, steer });
      moved(5, { throttle: 1 });
      expect(Math.abs(sim.speed), 'the run ends against something').toBeLessThan(0.6);
      const far = moved(5, { brake: 1 });
      if (far < 3) stuck.push(`${sim.pos.x.toFixed(0)},${sim.pos.z.toFixed(0)}: ${far.toFixed(1)} m`);
    }
    expect(stuck).toEqual([]);

    // Backing into a wall after a clean stretch just stops there.
    const o = layout.place('oficina').stop;
    sim.teleport(o.x, layout.groundAt(o.x, o.z).y, o.z, o.heading);
    const [sin, cos] = [Math.sin(o.heading), Math.cos(o.heading)];
    physics.addStatic([{ kind: 'box', half: [2, 1, 0.3], pos: [o.x - sin * 8, sim.pos.y + 1, o.z - cos * 8], rotY: o.heading }]);
    moved(4, { brake: 1 });
    expect(moved(4, { brake: 1 })).toBeLessThan(0.3);
  }, 120000);

  it('every place and a sample of addresses can be reached by road', async () => {
    const { layout, physics, traffic } = await city();
    const targets = [
      ...layout.places.map((p) => ({ name: p.name, ...p.stop })),
      ...layout.shops.map((s) => ({ name: s.name, ...s.lot.stop })),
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
