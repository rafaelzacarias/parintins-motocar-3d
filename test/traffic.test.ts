import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createParked, Traffic, type PlayerProbe } from '../src/actors/traffic';
import { clearance, separation } from '../src/actors/traffic/geom2d';
import { KINDS, POPULATION } from '../src/actors/traffic/kinds';
import { Motorcade } from '../src/actors/traffic/motorcade';
import type { FrameCtx } from '../src/core/contracts';
import { GROUP, groups, Physics, RAPIER } from '../src/physics/physics';
import { MOTOCAR } from '../src/vehicle/spec';
import { Layout, parkingWidth } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';

const layout = new Layout();
const kind = (name: string) => KINDS.find((k) => k.name === name)!;
type Seen = ReturnType<Traffic['list']>[number];

const probeAt = (x: number, z: number, heading = 0): PlayerProbe => ({ pos: new THREE.Vector3(x, layout.groundAt(x, z).y, z), vel: new THREE.Vector3(), heading, honking: false, hornPower: 1 });

/** Distance from the lane middle, or null close to junctions where there is no lane. */
function offLane(v: Seen): number | null {
  const n = layout.nearestEdge(v.x, v.z, (e) => e.surface !== 'wood');
  const e = layout.edges[n.edge];
  if (n.s < 26 || n.s > e.length - 26) return null;
  // Signed so that + is always the right-hand side of the direction of travel.
  const along = Math.sin(v.heading) * n.dx + Math.cos(v.heading) * n.dz > 0 ? 1 : -1;
  return n.d * n.side * along - layout.laneOffset(e);
}

async function scene(seed: number, probe: PlayerProbe) {
  const physics = await Physics.create();
  physics.addGround(layout);
  const traffic = new Traffic(layout, physics, 'high', seed);
  const run = (steps: number, each?: (i: number) => void) => {
    for (let i = 0; i < steps; i++) {
      traffic.step(1 / 60, probe);
      physics.step();
      each?.(i);
    }
  };
  return { physics, traffic, run };
}

/** A stand-in for the player's motocar that floats just above the road so nothing but traffic can stop it. */
function playerBody(physics: Physics, x: number, z: number, heading: number, speed: number) {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const y = Math.max(...[0, 6, 12, 18].map((d) => layout.groundAt(x + fx * d, z + fz * d).y)) + 0.12;
  const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }).setLinvel(fx * speed, 0, fz * speed).setGravityScale(0));
  const box = RAPIER.ColliderDesc.cuboid(MOTOCAR.halfW, 0.55, MOTOCAR.halfL).setTranslation(0, 0.75, 0).setMass(280).setCollisionGroups(groups(GROUP.PLAYER, 0xffff));
  physics.register(physics.world.createCollider(box, body), { surface: 'metal', tag: 'player' });
  return body;
}

function follow(probe: PlayerProbe, body: RAPIER.RigidBody) {
  const p = body.translation(), v = body.linvel(), q = body.rotation();
  probe.pos.set(p.x, p.y, p.z);
  probe.vel.set(v.x, v.y, v.z);
  probe.heading = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
}

/** Runs until someone of that kind cruises alone along the middle of a block, with room ahead. */
function cruiser(t: Traffic, run: (steps: number) => void, name: string): Seen {
  for (let i = 0; i < 400; i++) {
    run(12);
    const found = t.list().find((v) => {
      if (v.kind !== name || v.speed < 2.5) return false;
      const n = layout.nearestEdge(v.x, v.z);
      const e = layout.edges[n.edge];
      const ahead = Math.sin(v.heading) * n.dx + Math.cos(v.heading) * n.dz > 0 ? e.length - n.s : n.s;
      return ahead > 42 && ahead < e.length - 22 && t.list().every((o) => o === v || Math.hypot(o.x - v.x, o.z - v.z) > 16);
    });
    if (found) return found;
  }
  throw new Error(`no ${name} came by`);
}

describe('traffic', () => {
  it('takes the motorcade round the leader’s corner and regroups after a road reset', () => {
    const lead = { x: -171, z: 50 };
    const convoy = new Motorcade(layout, lead, 'garantido', 9);
    for (let i = 0; i < 420; i++) {
      lead.z += 0.1;
      convoy.step(1 / 60, lead);
    }
    for (let i = 0; i < 120; i++) {
      lead.x -= 0.1;
      convoy.step(1 / 60, lead);
    }
    const [truck, bike] = convoy.cars;
    expect(truck.x).toBeCloseTo(-174);
    expect(truck.z).toBeCloseTo(92);
    expect(bike.x).toBeCloseTo(-171);
    expect(bike.z).toBeLessThan(92);
    const church = layout.place('sao_jose').stop;
    convoy.step(1 / 60, church);
    expect(convoy.lag).toBeGreaterThan(1);
    for (let i = 0; i < 180; i++) convoy.step(1 / 60, church);
    expect(convoy.lag).toBeCloseTo(0);
    for (const car of convoy.cars) {
      expect(car.visible).toBe(true);
      expect(layout.nearestEdge(car.x, car.z).d).toBeLessThan(6);
      expect(Math.hypot(car.x - church.x, car.z - church.z)).toBeLessThan(36);
    }
  });

  it('queues drivers on one city approach, lets them leave and picks a different block', async () => {
    const stop = layout.place('oficina').stop;
    const { traffic, run } = await scene(77, probeAt(stop.x, stop.z, stop.heading));
    const jam = () => traffic['drivers'].jamLane;
    const waitForJam = () => {
      for (let i = 0; i < 80 && jam() < 0; i++) run(30);
      expect(jam()).toBeGreaterThanOrEqual(0);
      const lane = traffic['net'].segs[jam()];
      expect(layout.edges[lane.edge]).toMatchObject({ city: true, surface: 'asphalt' });
      for (const { stop } of [...layout.places, ...layout.shops.map((s) => s.lot)]) {
        expect(layout.nearestEdge(stop.x, stop.z).edge).not.toBe(lane.edge);
      }
      return lane;
    };
    const first = waitForJam();
    let queue: Seen[] = [];
    for (let i = 0; i < 50 && jam() === first.id; i++) {
      run(30);
      const stopped = traffic['active'].filter((v) => v.seg === first.id && v.speed < 0.5);
      if (stopped.length > queue.length) queue = stopped;
    }
    expect(queue.length).toBeGreaterThanOrEqual(3);
    expect(jam()).toBe(-1);
    run(10 * 60);
    expect(queue.filter((v) => v.speed > 1).length).toBeGreaterThanOrEqual(2);
    expect(waitForJam().edge).not.toBe(first.edge);
  }, 30_000);

  it('fills the streets around the Bumbódromo after dark but leaves the port quieter', async () => {
    const arena = layout.place('bumbodromo'), port = layout.place('porto').stop;
    const probe = probeAt(arena.stop.x, arena.stop.z, arena.stop.heading);
    const { traffic, run } = await scene(24, probe);
    const camera = new THREE.PerspectiveCamera(60, 1.6);
    const count = (night: number) => {
      camera.position.copy(probe.pos);
      camera.updateMatrixWorld();
      traffic.update({ camera, night, rain: 0, dt: 1 / 60 } as FrameCtx);
      run(600);
      const all = traffic.list();
      return { total: all.length, local: all.filter((v) => Math.hypot(v.x - arena.x, v.z - arena.z) < 165).length };
    };
    const day = count(0), evening = count(1);
    expect(evening.total).toBeGreaterThan(day.total);
    expect(evening.local).toBeGreaterThan(day.local);
    probe.pos.set(port.x, layout.groundAt(port.x, port.z).y, port.z);
    expect(count(1).total).toBeLessThan(day.total);
  }, 30_000);

  it('flows for three minutes: lanes, speeds, spacing and population hold', async () => {
    const stop = layout.place('oficina').stop;
    const { traffic, run } = await scene(5, probeAt(stop.x, stop.z, stop.heading));
    let speed = 0, seconds = 0, overlaps = 0, strays = 0, laneChecks = 0, crawling = 0;
    run(180 * 60, (i) => {
      if (i % 60) return;
      const list = traffic.list();
      expect(Math.abs(list.length - POPULATION.high)).toBeLessThanOrEqual(4);
      list.forEach((v, a) => {
        expect(Number.isFinite(v.x + v.z + v.heading + v.speed)).toBe(true);
        seconds++;
        speed += v.speed;
        if (v.speed < 0.3) crawling++;
        const off = offLane(v);
        if (off !== null) {
          laneChecks++;
          if (Math.abs(off) > 1.55) strays++;
        }
        for (const o of list.slice(a + 1)) {
          const p = kind(v.kind), q = kind(o.kind);
          if (separation(v.x, v.z, v.heading, p.hw, p.hl, o.x, o.z, o.heading, q.hw, q.hl) < -0.05) overlaps++;
        }
      });
    });
    expect(speed / seconds).toBeGreaterThan(5);
    expect(crawling / seconds).toBeLessThan(0.1);
    expect(laneChecks).toBeGreaterThan(1000);
    expect(strays / laneChecks).toBeLessThan(0.01);
    expect(overlaps / seconds).toBeLessThan(0.004);
    const bikes = traffic.list().filter((v) => v.kind === 'motorbike').length / traffic.list().length;
    expect(bikes).toBeGreaterThan(0.45);
  }, 120_000);

  it('gets around a player parked in the lane instead of jamming the street', async () => {
    const e = layout.edges.find((q) => q.name === 'Av. Nações Unidas' && Math.abs(q.pts[0][0]) < 100)!;
    const n = layout.nearestEdge(e.pts[3][0], e.pts[3][1]);
    const off = layout.laneOffset(e);
    const probe = probeAt(n.x - n.dz * off, n.z + n.dx * off, Math.atan2(n.dx, n.dz));
    const { traffic, run } = await scene(9, probe);
    const passed = new Set<Seen>();
    let touching = 0;
    run(150 * 60, () => {
      for (const v of traffic.list()) {
        const k = kind(v.kind);
        const ahead = (v.x - probe.pos.x) * n.dx + (v.z - probe.pos.z) * n.dz;
        if (ahead > 3 && ahead < 9 && Math.cos(v.heading - probe.heading) > 0.8 && Math.abs(v.x - probe.pos.x) + Math.abs(v.z - probe.pos.z) < 14) passed.add(v);
        if (separation(probe.pos.x, probe.pos.z, probe.heading, MOTOCAR.halfW, MOTOCAR.halfL, v.x, v.z, v.heading, k.hw, k.hl) < 0) touching++;
      }
    });
    expect(passed.size).toBeGreaterThan(4);
    expect(touching).toBe(0);
  }, 120_000);

  it('knocks a rammed motorbike off its lane once, then puts it back on the road', async () => {
    const probe = probeAt(-88, 200);
    const { physics, traffic, run } = await scene(1, probe);
    const v = cruiser(traffic, run, 'motorbike');
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    const body = playerBody(physics, v.x - fx * 8, v.z - fz * 8, v.heading, 17);
    const hits: { kind: string; force: number }[] = [];
    traffic.events.on('hit', (h) => hits.push(h));
    let toppled = false, rides = false;
    run(16 * 60, () => {
      follow(probe, body);
      const l = body.linvel();
      if (hits.length) body.setLinvel({ x: l.x * 0.96, y: 0, z: l.z * 0.96 }, true);
      if (hits.length && v.speed < 0.2) toppled = true;
      // By the end it may be waiting its turn at the next corner.
      if (toppled && v.speed > 1) rides = true;
    });
    expect(hits).toHaveLength(1);
    expect(hits[0].kind).toBe('motorbike');
    expect(hits[0].force).toBeGreaterThan(5000);
    expect(toppled).toBe(true);
    expect(traffic.list().includes(v)).toBe(true);
    expect(rides).toBe(true);
    expect(Math.abs(offLane(v) ?? 0)).toBeLessThan(1.6);
  }, 60_000);

  it('reports one near miss for a close pass without contact', async () => {
    const probe = probeAt(-88, 200);
    const { traffic, run } = await scene(4, probe);
    const v = cruiser(traffic, run, 'motocar');
    const k = kind(v.kind);
    const h = v.heading, fx = Math.sin(h), fz = Math.cos(h);
    // Overtakes on the left with 60 cm to spare.
    const side = k.hw + MOTOCAR.halfW + 0.6;
    const events: { dist: number; speed: number }[] = [];
    let hits = 0, closest = Infinity;
    traffic.events.on('nearMiss', (m) => Math.hypot(m.pos.x - v.x, m.pos.z - v.z) < 0.5 && events.push(m));
    traffic.events.on('hit', () => hits++);
    probe.vel.set(fx * 15, 0, fz * 15);
    probe.heading = h;
    let along = -9;
    run(130, () => {
      along += (15 - v.speed) / 60;
      const y = probe.pos.y;
      probe.pos.set(v.x + fx * along + fz * side, y, v.z + fz * along - fx * side);
      closest = Math.min(closest, clearance(probe.pos.x, probe.pos.z, h, MOTOCAR.halfW, MOTOCAR.halfL, v.x, v.z, v.heading, k.hw, k.hl));
    });
    expect(hits).toBe(0);
    expect(events).toHaveLength(1);
    expect(Math.abs(events[0].dist - closest)).toBeLessThan(0.2);
  }, 60_000);

  it.each(['player', 'rival'])('makes room for the %s horn', async (who) => {
    const probe = probeAt(-88, 200);
    const { traffic, run } = await scene(2, probe);
    const v = cruiser(traffic, run, 'motorbike');
    const lane = () => offLane(v)!;
    const before = lane(), speed = v.speed;
    const driver = who === 'player' ? probe : probeAt(-88, 200);
    if (who === 'rival') probe.rival = driver;
    driver.honking = true;
    run(90, () => {
      driver.heading = v.heading;
      driver.pos.set(v.x - Math.sin(v.heading) * 14, probe.pos.y, v.z - Math.cos(v.heading) * 14);
    });
    expect(lane()).toBeGreaterThan(Math.max(before, 0.6));
    expect(v.speed).toBeLessThan(speed);
  }, 60_000);

  it('brakes for lombadas and climbs over them instead of driving through', async () => {
    const { traffic, run } = await scene(6, probeAt(-88, 200));
    const on: number[] = [], off: number[] = [], mean = (l: number[]) => l.reduce((p, q) => p + q, 0) / l.length;
    run(60 * 60, () => {
      for (const v of traffic.list()) {
        const rise = layout.bumpAt(v.x, v.z)?.rise ?? 0;
        (rise > 0 ? on : off).push(v.speed);
        // Even with the crown between its axles, a short vehicle rides well above the street.
        if (rise > 0.08 && kind(v.kind).wheelbase < 1.6) expect(v.y - terrainHeight(v.x, v.z)).toBeGreaterThan(0.03);
      }
    });
    expect(on.length).toBeGreaterThan(200);
    expect(mean(on)).toBeLessThan(mean(off));
  }, 60_000);

  it('parks cars inside curb lanes and keeps job and delivery stops clear', () => {
    const { colliders } = createParked(layout);
    expect(colliders.length).toBeGreaterThan(100);
    const blocks = new Set<number>();
    for (const c of colliders) {
      if (c.kind !== 'box') throw new Error('parked vehicles are boxes');
      const near = (list: { stop: { x: number; z: number } }[]) => Math.min(...list.map((p) => Math.hypot(p.stop.x - c.pos[0], p.stop.z - c.pos[2])));
      expect(near(layout.places)).toBeGreaterThan(14);
      expect(near(layout.lots)).toBeGreaterThan(5);
      const [x, , z] = c.pos;
      if (layout.groundAt(x, z).zone !== 'road') continue;
      const hit = layout.nearestEdge(x, z), edge = layout.edges[hit.edge];
      const angle = c.rotY! - Math.atan2(hit.dx, hit.dz);
      const across = Math.abs(Math.cos(angle)) * c.half[0] + Math.abs(Math.sin(angle)) * c.half[2];
      expect(c.half[0]).toBeGreaterThan(0.75);
      expect(Math.cos(angle) * hit.side).toBeGreaterThan(0.99);
      expect(hit.d + across).toBeLessThan(edge.width / 2);
      expect(hit.d - across).toBeGreaterThan(edge.width / 2 - parkingWidth(edge));
      blocks.add(edge.id);
    }
    expect(blocks.size).toBeGreaterThan(10);
  });
});
