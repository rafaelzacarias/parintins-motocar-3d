/**
 * Bench for src/actors/traffic.
 *   /dev/traffic.html               showroom: every vehicle and cargo variant in rows, distant versions behind
 *   /dev/traffic.html?mode=street   live simulation on the real streets with stand-in houses: __advance(20), then __view(...)
 */
import * as THREE from 'three';
import { createParked, Traffic, type PlayerProbe } from '../src/actors/traffic';
import { Fleet } from '../src/actors/traffic/fleet';
import { KINDS } from '../src/actors/traffic/kinds';
import { NightLights } from '../src/actors/traffic/lights';
import { bit, makeLook, PART } from '../src/actors/traffic/looks';
import { LAMP } from '../src/actors/traffic/material';
import { MODELS } from '../src/actors/traffic/models';
import { hash, Rng } from '../src/core/rng';
import { Batcher } from '../src/gfx/batcher';
import { Physics } from '../src/physics/physics';
import { CURB_H } from '../src/world/layout';
import { createStreets } from '../src/world/streets';
import { terrainHeight } from '../src/world/terrain';
import { harness, type Harness } from './harness';

const street = new URLSearchParams(location.search).get('mode') === 'street';

/** Variants on show: vehicle type, extra parts, x, z. */
const D = bit(PART.driver), P = bit(PART.passenger), A = bit(PART.headA), B = bit(PART.headB);
const X = [PART.x1, PART.x2, PART.x3, PART.x4, PART.x5].map(bit);
const STAND: [number, number, number, number][] = [
  [0, D | A, -5.4, 0], [0, D | B | P, -3.6, 0], [0, D | A | X[0], -1.8, 0], [0, D | B | X[1], 0, 0], [0, D | A | P | X[2], 1.8, 0], [0, D | A | X[3], 3.6, 0], [0, D | B | X[4], 5.4, 0],
  [1, D | A | X[0] | X[1], -7, -6], [1, D | B | X[2], -4.4, -6], [1, D | A | X[3], -1.8, -6], [1, D | B | X[4], 0.8, -6], [2, D | B | X[0] | X[1], 3.2, -6], [2, D | A | X[2], 5.2, -6], [3, D | A | X[0], 7, -6], [3, D | B | X[1], 8.4, -6],
  [4, D | X[0], -9, -13], [4, D | X[1], -6, -13], [4, D, -3, -13], [5, D | X[0], 0.2, -13], [5, D | X[1], 3.6, -13], [6, X[0], 7.4, -13.5], [6, X[1], 11.4, -13.5],
];

function showroom(h: Harness) {
  const rng = new Rng(12);
  const fleet = new Fleet(KINDS.map(() => 40));
  const lights = new NightLights(80);
  h.scene.add(fleet.group, lights.group);
  const items = STAND.map(([type, mask, x, z]) => ({ type, mask, x, z, look: makeLook(type, x * 30, rng) }));
  const m = new THREE.Matrix4();
  h.onTick((c) => {
    fleet.begin();
    lights.begin();
    for (const it of items) for (const near of [true, false]) {
      m.makeRotationY(near ? 0.35 : -0.5).setPosition(it.x, 0, it.z - (near ? 0 : 24));
      fleet.add(it.type, near, near, m, it.look, it.mask, c.time * 9, Math.sin(c.time) * 0.25, LAMP.on | (it.x > 0 ? LAMP.brake : LAMP.left), 7);
      if (c.night > 0) lights.add(m, MODELS[it.type].lamps, h.camera.position, c.night, 1, it.x > 0);
    }
    fleet.end();
    lights.end();
  });
}

async function city(h: Harness) {
  const L = h.layout;
  const streets = createStreets(L, h.ctx.quality);
  h.add(streets);
  const phys = await Physics.create();
  phys.addGround(L);
  const parked = createParked(L, streets.props);
  phys.addStatic(parked.colliders);
  h.add(parked);

  const b = new Batcher(192);
  const paint = [0xe9b44c, 0xd9674a, 0x6fa8a0, 0xf0e2c4, 0x8fb8d8, 0xc85a6a, 0x9fbf6a, 0xe8d8b8];
  for (const k of L.blocks) b.at(k.cx, 0, k.cz).poly('grass', k.inner.map(([x, z]) => [x - k.cx, z - k.cz]), (x, z) => terrainHeight(x + k.cx, z + k.cz) + CURB_H - 0.05);
  for (const l of L.lots) {
    if (l.kind === 'vacant') continue;
    const hh = l.kind === 'sobrado' ? 6.2 : 3.4;
    b.at(l.x, terrainHeight(l.x, l.z) + CURB_H, l.z, l.heading);
    b.box('plaster', 0, 0, -l.depth / 2, l.width - 0.2, hh, l.depth, { color: paint[Math.floor(hash(l.seed, 1) * 8)] });
    b.gable('roofTile', 0, hh, -l.depth / 2, l.width - 0.2, 1.4, l.depth, { end: 'plaster', endColor: 0xf0e2c4 });
  }
  h.scene.add(b.build());

  const traffic = new Traffic(L, phys, h.ctx.quality, 21);
  h.scene.add(traffic.group);
  const probe: PlayerProbe = { pos: new THREE.Vector3(0, terrainHeight(0, 300), 300), vel: new THREE.Vector3(), heading: Math.PI, honking: false, hornPower: 1 };
  h.onTick((c) => {
    if (c.dt > 0) for (let i = 0; i < 2; i++) {
      traffic.step(1 / 60, probe);
      phys.step();
    }
    traffic.update(c);
  });
  const w = window as unknown as Record<string, unknown> & { __view(p: number[], l: number[], o?: object): unknown };
  w.__traffic = traffic;
  w.__probe = probe;
  /** Chase view of the vehicle of a kind closest to the probe: `side` metres to its left, `up`, `back` behind it (negative = ahead). */
  w.__follow = (kind: string, side: number, up: number, back: number, o: object = {}) => {
    const v = [...traffic.list()].filter((q) => q.kind === kind && q.speed > 1).sort((p, q) => Math.hypot(p.x - probe.pos.x, p.z - probe.pos.z) - Math.hypot(q.x - probe.pos.x, q.z - probe.pos.z))[0];
    if (!v) return 'none';
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading), y = terrainHeight(v.x, v.z);
    return w.__view([v.x - fx * back + fz * side, y + up, v.z - fz * back - fx * side], [v.x, y + 0.8, v.z], o);
  };
  /** Knocks over the nearest bike with a pillion and waits for everybody to land on their feet. */
  w.__crash = (o: object = {}) => {
    type Internals = { active: (ReturnType<Traffic['list']>[number] & { state: number; y: number; look: { mask: number }; driver: { x: number; z: number } })[]; knock(v: unknown, closing: number, nx: number, nz: number): void };
    const t = traffic as unknown as Internals;
    const v = t.active.filter((q) => q.kind === 'motorbike' && !q.state && q.look.mask & P && q.speed > 3).sort((p, q) => Math.hypot(p.x - probe.pos.x, p.z - probe.pos.z) - Math.hypot(q.x - probe.pos.x, q.z - probe.pos.z))[0];
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    t.knock(v, 9, fz * 0.8 + fx * 0.6, -fx * 0.8 + fz * 0.6);
    (w.__advance as (s: number) => void)(2.2);
    // Over the riders' shoulders, the bike beyond them.
    const dx = v.driver.x - v.x, dz = v.driver.z - v.z, l = Math.hypot(dx, dz) || 1;
    probe.pos.set(v.driver.x + (dx / l) * 4.2 + (dz / l) * 1.3, v.y, v.driver.z + (dz / l) * 4.2 - (dx / l) * 1.3);
    (w.__advance as (s: number) => void)(0.8);
    return w.__view([probe.pos.x, v.y + 1.8, probe.pos.z], [v.driver.x - (dx / l) * 0.8, v.y + 0.95, v.driver.z - (dz / l) * 0.8], o);
  };
  /** Draw calls and triangles added by moving and parked traffic in a view. */
  w.__cost = (p: number[], l: number[], o?: object) => {
    traffic.group.visible = parked.group.visible = false;
    const without = w.__view(p, l, o);
    traffic.group.visible = parked.group.visible = true;
    return { without, with: w.__view(p, l, o) };
  };
  w.__stats = () => ({ n: traffic.list().length, mean: traffic.list().reduce((a, v) => a + v.speed, 0) / traffic.list().length });
}

harness(street ? city : showroom, { ground: !street });
