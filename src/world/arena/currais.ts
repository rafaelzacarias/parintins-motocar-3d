/** The two currais: rehearsal grounds with a great open hall, the boi on its pedestal and a street-party forecourt. */
import * as THREE from 'three';
import type { CrowdPoint, FrameCtx, Team } from '../../core/contracts';
import type { Rng } from '../../core/rng';
import type { V3 } from '../../gfx/batcher';
import { type ArtName, artUv } from './art';
import { doorway, flagpole, type Parts, speaker } from './bowl';
import { drape, face, HUE, mix, teamShape } from './kit';
import type { LightRig } from './lit';
import { festivalOx, pedestalProfile } from './ox';
import { bench, fence, kiosk, lampPost, palm, planter } from './plaza';
import type { Site } from './site';

/** Sections of the hall's front silhouette, west to east. */
const HALL: Record<Team, [number, number][]> = {
  garantido: Array.from({ length: 17 }, (_, i) => {
    const a = Math.PI * (1 - i / 16);
    return [Math.cos(a) * 31, 5.6 + Math.sin(a) ** 0.85 * 8.6] as [number, number];
  }),
  caprichoso: [[-31, 5.6], [-24, 9.2], [-17, 6.9], [-11.5, 10.6], [-6, 9.4], [0, 15.4], [6, 9.4], [11.5, 10.6], [17, 6.9], [24, 9.2], [31, 5.6]],
};
const HALL_Z: [number, number] = [-27, 1.5];
const STAGE_H = 1.3;
/** Two rows of drums on the stage, every third one a big surdo, and the microphones in front of them. */
const DRUMS = Array.from({ length: 18 }, (_, k) => {
  const r = k < 9 ? 0 : 1, i = k % 9;
  return { x: -7.2 + i * 1.8 + r * 0.7, z: HALL_Z[0] + 3.8 + r * 1.7, big: (i + r) % 3 === 0 };
});
const MIKES = [-4.5, -1.5, 1.5, 4.5];
const MIKES_Z = HALL_Z[0] + 8.3;

export function buildCurral(site: Site, team: Team): Turnout {
  const { p, near, ground } = site;
  const red = team === 'garantido';
  /** Mirrors the plan so the two grounds are not clones. */
  const M = red ? 1 : -1;
  const main = red ? HUE.red : HUE.blue, deep = red ? HUE.redDeep : HUE.blueDeep, hot = red ? HUE.redHot : HUE.blueHot;
  const rng = p.rng;
  hall(p, team, main, deep, hot);
  lawns(site);

  // Forecourt paint.
  const b = p.b.at(0, 0, 0);
  const flat = (r: number, z: number, y: number, color: number, seg = 48) => b.poly('plaster', Array.from({ length: seg }, (_, i) => [Math.cos((i / seg) * 6.2832) * r, z + Math.sin((i / seg) * 6.2832) * r] as [number, number]), y, { color });
  flat(9.6, 16.5, 0.012, HUE.gold);
  flat(9.1, 16.5, 0.018, main);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.2832;
    near.b.at(Math.sin(a) * 7.9, 0.024, 16.5 + Math.cos(a) * 7.9, a).add('plaster', new THREE.ShapeGeometry(teamShape(team, 1.35), 5), new THREE.Matrix4().makeRotationX(-Math.PI / 2), { color: HUE.white });
  }
  near.b.at(0, 0, 0);
  for (let i = 0; i < 7; i++) if (i !== 3) b.poly('plaster', [[-12 + i * 4 - 1.3, 26.6], [-12 + i * 4 + 1.3, 26.6], [-12 + i * 4 + 1.3, 30], [-12 + i * 4 - 1.3, 30]], 0.012, { color: i % 2 ? HUE.white : main });

  // The boi on its pedestal, looking at the street.
  b.at(0, 0, 16.5).lathe('concrete', 0, 0, 0, pedestalProfile(4, 1.25), 40, { color: 0xf0e8da }).lathe('metalPaint', 0, 0, 0, [[3.92, 0.66], [3.92, 1.04]], 40, { color: main }).at(0, 0, 0);
  p.led.line(Array.from({ length: 41 }, (_, i) => [Math.cos((i / 40) * 6.2832) * 4.18, 1.2, 16.5 + Math.sin((i / 40) * 6.2832) * 4.18] as V3), 0.06, { c: HUE.gold, glow: 0.6 });
  p.art.push(0, 1.25, 16.9, 0, 0, 0, 3.35);
  festivalOx(p.art, team);
  p.art.pop();
  p.sign.push(0, 0.62, 16.5 + 4.54).poster(3.2, 0.6, artUv(red ? 'garantido' : 'caprichoso'), { c: 0xffffff, glow: 0.8 }).pop();
  p.solids.cyl(0, 0, 16.5, 4.5, 6, 'statue');

  // Street wall: open twenty-six metres in front of the stop, sign pylons either side.
  const y = (x: number, z: number) => ground(x, z);
  const inset = site.inner.map(([x, z]) => [x * 0.996, z - Math.sign(z + 3) * 0.3] as [number, number]);
  const run: [number, number][][] = [[]];
  const OPEN = 13;
  for (let i = 0; i <= inset.length; i++) {
    const a = inset[i % inset.length], q = inset[(i + 1) % inset.length];
    const cur = run[run.length - 1];
    const front = a[1] > 20 && q[1] > 20;
    if (!(a[1] > 20 && Math.abs(a[0]) < OPEN)) cur.push(a);
    if (front && Math.sign(a[0] - OPEN) !== Math.sign(q[0] - OPEN)) splitAt(run, a, q, OPEN);
    if (front && Math.sign(a[0] + OPEN) !== Math.sign(q[0] + OPEN)) splitAt(run, a, q, -OPEN);
  }
  for (const r of run) if (r.length > 1) fence(p, r, y, main, HUE.gold);
  for (const k of [-1, 1]) {
    const gz = 30.2;
    b.at(k * (OPEN + 0.9), y(k * (OPEN + 0.9), gz), gz);
    b.box('plaster', 0, -0.3, 0, 1.9, 6.3, 1.2, { color: main }).box('concrete', 0, 0, 0, 2.2, 0.5, 1.5, { color: 0xf0e8da }).box('metalPaint', 0, 6, 0, 2.3, 0.3, 1.6, { color: HUE.gold, bottom: true });
    p.art.push(k * (OPEN + 0.9), y(k * OPEN, gz) + 7.6, gz).emblem(teamShape(team, 2.5), 0.5, 0.12, { c: main, glow: 1.2 }, { c: HUE.gold, metal: 1, glow: 0.4 }).pop();
    for (const f of [0, Math.PI]) p.sign.push(k * (OPEN + 0.9), y(k * OPEN, gz) + 3.4, gz, f).push(0, 0, 0.63).poster(1.25, 4.9, artUv(red ? 'bannerG' : 'bannerC'), { c: 0xffffff, glow: 0.8 }).pop().pop();
    p.solids.box(k * (OPEN + 0.9), 0, gz, 2, 7, 1.3);
    // The name again beside the gate: from the street the boi stands in front of the one on the hall.
    const nx = k * (OPEN + 6.9);
    b.at(nx, y(nx, gz), gz);
    b.box('metalPaint', 0, 2.05, 0, 9.3, 1.75, 0.16, { color: HUE.gold, bottom: true });
    for (const s of [-3.6, 3.6]) b.box('metalPaint', s, -0.3, -0.12, 0.18, 2.6, 0.18, { color: deep });
    for (const f of [0, Math.PI]) p.sign.push(nx, y(nx, gz) + 2.925, gz, f).push(0, 0, 0.09).poster(9, 1.5, artUv(red ? 'curralG' : 'curralC'), { c: 0xffffff, glow: 1 }).pop().pop();
    b.at(0, 0, 0);
    for (let i = 0; i < 4; i++) flagpole(b, [k * (20 + i * 7), y(k * (20 + i * 7), 28.4), 28.4], (k * Math.PI) / 2, i % 2 ? HUE.white : main, 8.6 + (i % 2) * 0.8, 2.8, 1.65);
    lampPost(p, k * 11.5, 0, 24, deep);
    lampPost(p, k * 24, 0, 8, deep);
    lampPost(p, k * 44, 0, 19, deep);
  }

  const counters: Spot[] = [];
  if (red) {
    // The three eastern kiosks and two western ones face the open centre of Cidade Garantido.
    for (const [x, z, label] of [[31, 5.8, 'tacacaG'], [31, 14.3, 'kikaoG'], [31, 22.8, 'guaranaG'], [-30, 7, 'lancheG'], [-30, 19, 'aguaG']] as const) {
      const rot = -Math.sign(x) * Math.PI / 2;
      roundKiosk(site, x, z, rot, label);
      counters.push({ x, z, rot });
    }
  } else {
    for (const [i, [name, color]] of ([['acai', 0x5b1a63], ['cafe', 0x6b3f1f], ['agua', 0x2fa05a], ['artesanato', 0x0c7f74]] as const).entries()) {
      const x = -37.5 - i * 7.6, z = 9.5 - i * 0.6, rot = i === 3 ? 0.5 : 0;
      kiosk(near, x, ground(x, z), z, rot, name, color, i % 2 ? HUE.gold : main);
      counters.push({ x, z, rot });
    }
  }
  const tables: Spot[] = [];
  for (let i = 0; i < 9; i++) {
    const x = -M * (38 + (i % 3) * 7.5 + rng.range(-0.8, 0.8)), z = 4 + Math.floor(i / 3) * 6.6 + rng.range(-0.8, 0.8);
    table(near, x, ground(x, z), z, i % 2 ? main : HUE.gold, i % 2 ? HUE.white : main, rng);
    tables.push({ x, z, rot: 0 });
  }
  house(p, M * 52, -19, team, main, deep);
  training(p, near, -M * 54, -17, main, deep, rng);

  for (const [x, z, r] of [[M * 38, 22.5, 2.6], [-M * 38, 24, 2.6], [M * 68, 21, 2.2], [-M * 64, 21.5, 2.2]] as [number, number, number][]) {
    planter(p, x, ground(x, z) - 0.02, z, r, deep, rng);
    palm(b, p.leaf, x, ground(x, z) + 0.4, z, rng.range(8, 10.5), rng);
  }
  for (const [x, z] of [[M * 38, -23], [M * 68, -21], [-M * 38, -25], [-M * 70, -22], [M * 66, 4], [-M * 66, 3]]) palm(b, p.leaf, x, ground(x, z), z, rng.range(7.5, 11), rng);
  for (const k of [-1, 1]) for (const z of [5, 12, 21]) bench(near.b, k * 21, 0, z, -k * Math.PI / 2, z === 12 ? HUE.gold : main);
  bunting(near, team, main, rng);

  return gather(site, team, M, counters, tables, rng);
}

/** Who is at a curral: `regulars` at any hour of any day, `rehearsal` on top of them in the evening. */
export interface Turnout {
  regulars: CrowdPoint[];
  rehearsal: CrowdPoint[];
}

type Spot = { x: number; z: number; rot: number };

function gather(site: Site, team: Team, M: number, counters: Spot[], tables: Spot[], rng: Rng): Turnout {
  const { ground } = site;
  const all: CrowdPoint[] = [];
  const put = (x: number, y: number, z: number, heading: number) => all.push({ x: x + site.ox, y: y + site.oy, z: z + site.oz, heading, team });
  const free = (x: number, z: number) => all.every((c) => Math.hypot(c.x - site.ox - x, c.z - site.oz - z) >= 0.72);
  /** On open ground, turned towards a point. */
  const facing = (x: number, z: number, tx: number, tz: number) => put(x, ground(x, z), z, Math.atan2(tx - x, tz - z) + rng.range(-0.3, 0.3));
  const circle = (x: number, z: number, r: [number, number], n: number, y?: number) => {
    const a0 = rng.range(0, 6.28);
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + rng.range(-0.25, 0.25)) / n) * 6.2832, d = rng.range(...r), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      y === undefined ? facing(px, pz, x, z) : put(px, y, pz, a + Math.PI);
    }
  };

  // On stage: the Batucada or the Marujada behind its drums, singers at the microphones.
  for (const d of DRUMS) put(d.x, STAGE_H, d.z - (d.big ? 0.85 : 0.65), 0);
  for (const x of MIKES) put(x, STAGE_H, MIKES_Z - 0.45, 0);
  // The dancers rehearse in staggered rows, facing the street.
  for (let r = 0; r < 5; r++) for (let i = 0; i < 6; i++) put((i - 2.5) * 2.3 + (r % 2 ? 0.55 : -0.55), 0, -11 + r * 2.1, rng.range(-0.12, 0.12));
  // A few wave people in from the gate. Whoever is around the boi moves about: see Pedestrians.useStatues().
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) facing(k * (8 + i * 1.15), 26.6 + (i % 2) * 1.1, k * 6, 60);
  for (const { x, z, rot } of counters) {
    put(x - Math.sin(rot) * 0.35, ground(x, z) + 0.14, z - Math.cos(rot) * 0.35, rot);
    for (const s of [-1.3, 0, 1.3]) {
      const f = rng.range(2.5, 3.4), px = x + Math.cos(rot) * s + Math.sin(rot) * f, pz = z - Math.sin(rot) * s + Math.cos(rot) * f;
      facing(px, pz, x, z);
    }
  }
  tables.forEach(({ x, z }, i) => circle(x, z, [1.95, 2.1], i % 3 ? 2 : 1));
  // Kids around the drums of the hut, visitors in front of the museum.
  circle(-M * 54, -17, [5.25, 5.45], 8, 0.22);
  for (let i = 0; i < 4; i++) facing(M * (47 + i * 3), -8.6 - (i % 2), M * 52, -19);
  const bleachers = (chance: number) => {
    for (const k of [-1, 1]) for (let r = 0; r < 4; r++) for (let q = 0; q < 20; q++) {
      const x = k * (24.28 + r * 0.96), z = -22.5 + q * 1.05;
      if (rng.chance(chance) && free(x, z)) put(x, 0.45 * (r + 1), z, -k * Math.PI / 2 - k * 0.45);
    }
  };
  bleachers(0.1);
  const regulars = all.slice();

  // Rehearsal night: a packed floor facing the stage, full bleachers and queues at the stalls.
  for (let i = 0, guard = 0; i < 285 && guard < 3000; guard++) {
    const x = rng.range(-20.5, 20.5), z = -13.5 + 17 * Math.pow(rng.next(), 1.35);
    if (!free(x, z)) continue;
    put(x, 0, z, Math.PI + Math.atan2(x, z + 24) + rng.range(-0.3, 0.3));
    i++;
  }
  bleachers(0.62);
  for (let i = 0; i < 30; i++) {
    const c = counters[i % counters.length], u = rng.range(-2.4, 2.4), v = rng.range(2.9, 4.9);
    const x = c.x + u * Math.cos(c.rot) + v * Math.sin(c.rot), z = c.z - u * Math.sin(c.rot) + v * Math.cos(c.rot);
    if (free(x, z)) facing(x, z, c.x, c.z);
  }
  return { regulars, rehearsal: all.slice(regulars.length) };
}

function lawns({ p, ground }: Site) {
  const b = p.b.at(0, 0, 0);
  const bed = (x: number, z: number, w: number, d: number) => {
    for (const edge of [true, false]) {
      const dx = w / 2 - (edge ? 0 : 0.24), dz = d / 2 - (edge ? 0 : 0.24);
      const outline: [number, number][] = [
        [-dx + 1, -dz], [dx - 1, -dz], [dx, -dz + 1], [dx, dz - 1],
        [dx - 1, dz], [-dx + 1, dz], [-dx, dz - 1], [-dx, -dz + 1],
      ];
      drape(b, edge ? 'sidewalk' : 'grass', outline.map(([a, c]) => [x + a, z + c]),
        (u, v) => ground(u, v) + (edge ? 0.045 : 0.075), 3, edge ? 0xfff4db : 0xb5d9ad);
    }
  };
  for (const side of [-1, 1]) {
    bed(side * 17, 14, 5.7, 19);
    bed(side * 37.8, 22.9, 5.9, 7.5);
    bed(side * 57, 23.6, 24, 5.6);
    bed(side * 69, -5, 7.2, 37);
  }
}

/** White drum with a red fascia and a shallow, eight-panel sheet-metal roof. */
function roundKiosk({ p, near, ground }: Site, x: number, z: number, rot: number, label: ArtName) {
  const y = ground(x, z), b = p.b.at(x, y, z, rot), d = near.b.at(x, y, z, rot);
  b.cyl('concrete', 0, -0.15, 0, 2.45, 2.45, 0.29, 16, { color: HUE.ivory });
  b.cyl('plaster', 0, 0.14, 0, 2.16, 2.16, 1.07, 16, { color: HUE.white });
  b.cyl('metalPaint', 0, 1.21, 0, 2.35, 2.35, 0.11, 16, { color: HUE.red, bottomCap: true });
  const n = 8, radius = 3.78;
  const rim = (i: number): V3 => [radius * Math.sin((i - 0.5) * Math.PI / 4), 3.53, radius * Math.cos((i - 0.5) * Math.PI / 4)];
  b.cyl('metalPaint', 0, 2.91, 0, radius, radius, 0.62, n, { color: HUE.red, bottomCap: true, caps: false, rotY: Math.PI / 8 });
  for (let i = 0; i < n; i++) {
    const a = rim(i), c = rim(i + 1);
    b.triangle('zinc', a, c, [0, 4.37, 0], { color: i % 2 ? 0xf4f5ff : 0xdde3ed });
    d.tube('metalPaint', a, [0, 4.39, 0], 0.055, 5, { color: HUE.white });
    b.cyl('metalPaint', a[0] * 0.53, 1.32, a[2] * 0.53, 0.09, 0.09, 1.6, 6, { color: HUE.red });
  }
  b.cyl('metalPaint', 0, 4.3, 0, 0.35, 0.15, 0.19, 8, { color: HUE.red });
  d.cyl('lampGlow', 0, 2.82, 0, 1.7, 1.7, 0.1, 16, { color: 0xffdfab, bottomCap: true });
  for (let i = -2; i <= 2; i++) d.cyl('plastic', i * 0.31, 1.32, 1.85, 0.1, 0.13, 0.26, 7, { color: i % 2 ? HUE.red : HUE.white });
  for (const side of [0, Math.PI]) p.sign.push(x, y + 3.22, z, rot + side).push(0, 0, 3.51).poster(2.45, 0.59, artUv(label), { c: 0xffffff, glow: 0.8 }).pop().pop();
  p.solids.cyl(x, y, z, 2.28, 2.91, 'kiosk');
  b.at(0, 0, 0);
  d.at(0, 0, 0);
}

function splitAt(run: [number, number][][], a: [number, number], q: [number, number], x: number) {
  const t = (x - a[0]) / (q[0] - a[0]);
  const m: [number, number] = [x, a[1] + (q[1] - a[1]) * t];
  if (Math.abs(q[0]) < Math.abs(x)) {
    run[run.length - 1].push(m);
    run.push([]);
  } else run.push([m]);
}

function hall(p: Parts, team: Team, main: number, deep: number, hot: number) {
  const { b } = p;
  const red = team === 'garantido';
  const prof = HALL[team];
  const [Z0, Z1] = HALL_Z;
  b.at(0, 0, 0);
  b.box('concrete', 0, 0, (Z0 + Z1) / 2, 61, 0.03, Z1 - Z0, { color: 0xd8cfc0 });
  const ring = (r: number, y: number, color: number) => b.poly('plaster', Array.from({ length: 40 }, (_, i) => [Math.cos((i / 40) * 6.2832) * r, -6 + Math.sin((i / 40) * 6.2832) * r] as [number, number]), y, { color });
  ring(7.6, 0.036, HUE.gold);
  ring(7.2, 0.042, HUE.white);
  b.add('plaster', new THREE.ShapeGeometry(teamShape(team, 10.5), 12), new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.048, -6), { color: main });

  // Roof shell, lined underneath, with double-chord arches.
  for (let i = 0; i < prof.length - 1; i++) {
    const [x0, y0] = prof[i], [x1, y1] = prof[i + 1];
    face(b, 'zinc', [[x0, y0, Z1 + 1.6], [x1, y1, Z1 + 1.6], [x1, y1, Z0 - 0.6], [x0, y0, Z0 - 0.6]], [0, 1, 0], { color: i % 3 === 1 ? HUE.white : main });
    face(b, 'metalPaint', [[x0, y0 - 0.14, Z1 + 1.6], [x1, y1 - 0.14, Z1 + 1.6], [x1, y1 - 0.14, Z0 - 0.6], [x0, y0 - 0.14, Z0 - 0.6]], [0, -1, 0], { color: 0xf1e9da });
  }
  for (let k = 0; k < 6; k++) {
    const z = Z0 + 0.4 + (k * (Z1 - Z0 - 0.4)) / 5;
    for (let i = 0; i < prof.length - 1; i++) {
      const [x0, y0] = prof[i], [x1, y1] = prof[i + 1];
      b.tube('metalPaint', [x0, y0 - 0.35, z], [x1, y1 - 0.35, z], 0.09, 4, { color: HUE.gold });
      b.tube('metalPaint', [x0 * 0.985, y0 - 1.15, z], [x1 * 0.985, y1 - 1.15, z], 0.08, 4, { color: HUE.gold });
      b.tube('metalPaint', [x0, y0 - 0.35, z], [x1 * 0.985, y1 - 1.15, z], 0.045, 3, { color: HUE.white });
    }
    for (const s of [-1, 1]) {
      b.box('concrete', s * 30.7, 0, z, 0.8, 5.5, 0.8, { color: 0xf0e8da }).box('tileWall', s * 30.7, 0, z, 0.92, 1.3, 0.92, { color: main });
      p.solids.box(s * 30.7, 0, z, 0.9, 6, 0.9);
    }
  }
  // Front: deep fascia following the silhouette, studded with lamps.
  const F = Z1 + 1.7;
  const H = 1.7;
  for (let i = 0; i < prof.length - 1; i++) {
    const [x0, y0] = prof[i], [x1, y1] = prof[i + 1];
    face(b, 'metalPaint', [[x0, y0 - H * 0.55, F], [x1, y1 - H * 0.55, F], [x1, y1 + H * 0.45, F], [x0, y0 + H * 0.45, F]], [0, 0, 1], { color: main });
    face(b, 'metalPaint', [[x0, y0 - H * 0.55, F - 0.3], [x1, y1 - H * 0.55, F - 0.3], [x1, y1 + H * 0.45, F - 0.3], [x0, y0 + H * 0.45, F - 0.3]], [0, 0, -1], { color: deep });
    face(b, 'metalPaint', [[x0, y0 + H * 0.45, F], [x1, y1 + H * 0.45, F], [x1, y1 + H * 0.45, F - 0.3], [x0, y0 + H * 0.45, F - 0.3]], [0, 1, 0], { color: HUE.gold });
    face(b, 'metalPaint', [[x0, y0 - H * 0.55, F], [x1, y1 - H * 0.55, F], [x1, y1 - H * 0.55, F - 0.3], [x0, y0 - H * 0.55, F - 0.3]], [0, -1, 0], { color: HUE.gold });
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 1.5));
    for (let q = 0; q < n; q++) {
      const t = (q + 0.5) / n;
      p.led.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - H * 0.05, F + 0.06).add(new THREE.OctahedronGeometry(0.2), { c: q % 2 ? 0xfff0c0 : hot, glow: 1 }).pop();
    }
  }
  p.led.line(prof.map(([x, y]) => [x, y + H * 0.45 + 0.05, F + 0.02] as V3), 0.09, { c: HUE.gold, glow: 1 });
  p.led.line(prof.map(([x, y]) => [x, y - H * 0.55 - 0.05, F + 0.02] as V3), 0.09, { c: hot, glow: 1 });

  // The giant illuminated symbol crowning the entrance, on a fan of feathers.
  const top = Math.max(...prof.map((q) => q[1])) + 3.6;
  for (let layer = 0; layer < 2; layer++) {
    const n = layer ? 17 : 23;
    for (let i = 0; i < n; i++) {
      const a = -0.35 + ((Math.PI + 0.7) * i) / (n - 1);
      p.art.push(Math.cos(a) * 3.4, top + Math.sin(a) * 3.4, F - 0.5 + layer * 0.3, 0, 0, a - Math.PI / 2);
      p.art.feather(layer ? 3.1 : 5.4, layer ? 1.15 : 1.4, layer ? [HUE.gold, i % 2 ? HUE.gold : 0xffffff, hot] : red ? [HUE.redDeep, HUE.red, i % 2 ? HUE.gold : HUE.white] : [HUE.blueDeep, i % 2 ? HUE.blue : 0x12a7c0, i % 2 ? HUE.gold : HUE.white], { bend: 0.14, seg: 6, tipGlow: 0.9, glow: 0.1 }).pop();
    }
  }
  p.art.push(0, top, F + 0.1).emblem(teamShape(team, 8.4), 0.6, 0.2, { c: HUE.white, glow: 0.7 }, { c: HUE.gold, metal: 1, glow: 0.4 }, 14).push(0, 0, 0.8).emblem(teamShape(team, 6.6), 0.5, 0.2, { c: main, glow: 1.5 }, { c: hot, glow: 0.8 }, 14).pop().pop();
  for (const k of [-1, 1]) b.tube('metalPaint', [k * 1.5, top - 5.2, F - 0.9], [k * 1.2, top + 2.5, F - 0.7], 0.16, 6, { color: HUE.gold });
  p.sign.push(0, 7.1, F + 0.16).poster(18, 3, artUv(red ? 'curralG' : 'curralC'), { c: 0xffffff, glow: 1.1 }).pop();
  b.box('metalPaint', 0, 5.45, F, 18.5, 3.3, 0.2, { color: HUE.gold, bottom: true });
  for (const k of [-8.4, 8.4]) b.tube('metalPaint', [k, 8.7, F - 0.1], [k * 0.98, prof.find((q) => q[0] >= k - 3)![1] - 0.9, F - 0.1], 0.08, 5, { color: HUE.gold });

  // Back and side walls with murals; bleachers against the sides.
  const wall = red ? mix(main, HUE.white, 0.06) : main;
  b.box('plaster', 0, 0, Z0 - 0.1, 61, 5.8, 0.4, { color: wall }).box('tileWall', 0, 0, Z0 + 0.14, 61, 1.2, 0.1, { color: deep });
  for (let i = 0; i < prof.length - 1; i++) {
    const [x0, y0] = prof[i], [x1, y1] = prof[i + 1];
    for (const f of [1, -1]) face(b, 'plaster', [[x0, 5.7, Z0 - 0.1 + f * 0.19], [x1, 5.7, Z0 - 0.1 + f * 0.19], [x1, y1 - 0.1, Z0 - 0.1 + f * 0.19], [x0, y0 - 0.1, Z0 - 0.1 + f * 0.19]], [0, 0, f], { color: f > 0 ? 0xf3ead9 : wall });
  }
  for (const [x, n] of [[-22, red ? 'muralG' : 'muralC'], [22, 'muralN']] as [number, ArtName][]) p.sign.push(x, 4.6, Z0 + 0.24).poster(8.6, 6.4, artUv(n), { c: 0xffffff, glow: 0.4 }).pop();
  for (const x of [-24, -8, 8, 24]) p.sign.push(x, 3.4, Z0 - 0.34, Math.PI).poster(6.4, 4.8, artUv(x === -8 || x === 24 ? 'muralN' : red ? 'muralG' : 'muralC'), { c: 0xffffff, glow: 0.3 }).pop();
  for (const s of [-1, 1]) {
    b.box('plaster', s * 30.9, 0, (Z0 + Z1) / 2 - 1.8, 0.35, 3.4, Z1 - Z0 - 4, { color: wall });
    p.solids.box(s * 30.9, 0, (Z0 + Z1) / 2 - 1.8, 0.6, 5, Z1 - Z0 - 4);
    for (let r = 0; r < 4; r++) {
      b.box('concrete', s * (25.4 + r * 0.48 + 1.4), 0, -11.8, 6.9 - r * 0.96 - 0.9, 0.45 * (r + 1), 23, { color: r % 2 ? 0xe4dbcb : main });
    }
    p.solids.box(s * 26.8, 0, -11.8, 7.6, 1.7, 23);
    p.sign.push(s * 31.2, 1.9, -10, (s * Math.PI) / 2).poster(9, 2.25, artUv(red ? 'toadaG' : 'toadaC'), { c: 0xffffff, glow: 0.4 }).pop();
  }
  // Stage with percussion, backdrop and sound.
  const sz = Z0 + 5;
  b.box('woodDeck', 0, 0, sz, 23, 1.3, 9, { color: 0x7a5440 }).box('metalPaint', 0, 0.06, sz + 4.52, 23, 1.16, 0.08, { color: deep });
  p.led.line([[-11.5, 1.33, sz + 4.56], [11.5, 1.33, sz + 4.56]], 0.07, { c: HUE.gold, glow: 1 });
  p.led.line([[-11.5, 0.08, sz + 4.6], [11.5, 0.08, sz + 4.6]], 0.06, { c: hot, glow: 1 });
  for (let i = 0; i < 9; i++) p.art.push(-10 + i * 2.5, 0.68, sz + 4.58).emblem(teamShape(team, 0.72), 0.04, 0.03, { c: HUE.gold, glow: 0.7 }, { c: HUE.white }, 5).pop();
  p.screen.push(0, 5.6, Z0 + 0.7).panel([-7.4, -3.4, 0], [7.4, -3.4, 0], [7.4, 3.4, 0], [-7.4, 3.4, 0], [0, 0, 1, 1], { c: 0xffffff, glow: red ? 0 : 1, metal: 14.8 / 6.8 }).pop();
  b.box('metalPaint', 0, 2.05, Z0 + 0.5, 15.2, 7.1, 0.3, { color: 0x15161a, bottom: true });
  for (const k of [-1, 1]) {
    speaker(b, [k * 10.2, 8.2, sz + 3.4], 0, 6);
    b.box('plastic', k * 12.9, 0, sz + 3.6, 1.5, 2.4, 1.2, { color: 0x15161a });
  }
  drums(p, main);
  p.solids.box(0, 0, sz, 23, 1.3, 9, 0, 'wood');
  p.solids.box(0, 0, Z0 - 0.1, 61, 8, 0.8);
  doorway(p, [16.6 * (red ? 1 : -1), 0, Z0 + 0.12], 0, 2, 2.7, null);
}

/** Rows of festival drums and a mike line. */
function drums(p: Parts, main: number) {
  const { b } = p;
  const y = STAGE_H;
  b.at(0, 0, 0);
  for (const { x: X, z: Z, big } of DRUMS) {
    const R = big ? 0.55 : 0.36, h = big ? 0.72 : 0.5, base = y + (big ? 0.1 : 0.42);
    b.cyl('metalPaint', X, base, Z, R, R, h, 14, { color: main, caps: false }).cyl('plastic', X, base + h, Z, R * 0.98, R * 0.98, 0.03, 14, { color: 0xfaf3e4 });
    b.cyl('metalPaint', X, base + h - 0.06, Z, R + 0.03, R + 0.03, 0.09, 14, { color: HUE.gold }).cyl('metalPaint', X, base, Z, R + 0.03, R + 0.03, 0.08, 14, { color: HUE.gold });
    for (let k = 0; k < 3; k++) b.tube('metal', [X, base, Z], [X + Math.cos(k * 2.09) * R * 0.9, y, Z + Math.sin(k * 2.09) * R * 0.9], 0.02, 4);
  }
  for (const x of MIKES) b.cyl('metal', x, y, MIKES_Z, 0.16, 0.12, 0.05, 8).cyl('metal', x, y, MIKES_Z, 0.018, 0.018, 1.5, 5).sphere('rubber', x, y + 1.55, MIKES_Z + 0.04, 0.06, 0.06, 0.09, 7);
}

function table(p: Parts, x: number, y: number, z: number, a: number, c: number, rng: Rng) {
  const { b } = p;
  b.at(x, y, z, rng.range(0, 3));
  b.cyl('plastic', 0, 0, 0, 0.25, 0.06, 0.72, 8, { color: 0xffffff }).cyl('plastic', 0, 0.72, 0, 0.62, 0.62, 0.05, 16, { color: 0xffffff, bottomCap: true }).cyl('metal', 0, 0.7, 0, 0.03, 0.03, 1.9, 6);
  const n = 10;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * 6.2832, t1 = ((i + 1) / n) * 6.2832, r = 1.75;
    const P = (t: number, rr: number, h: number): V3 => [Math.cos(t) * rr, h, Math.sin(t) * rr];
    b.triangle('fabric', P(t1, r, 2.16), P(t0, r, 2.16), [0, 2.72, 0], { color: i % 2 ? a : c });
    b.quad('fabric', P(t1, r, 1.98), P(t0, r, 1.98), P(t0, r, 2.16), P(t1, r, 2.16), { color: i % 2 ? c : a });
  }
  for (let i = 0; i < 4; i++) {
    b.push(Math.cos(i * 1.571 + 0.4) * 1.12, 0, Math.sin(i * 1.571 + 0.4) * 1.12, -i * 1.571 - 0.4 - Math.PI / 2);
    b.box('plastic', 0, 0.42, 0, 0.46, 0.05, 0.44, { color: 0xfafafa, bottom: true }).box('plastic', 0, 0.47, -0.22, 0.46, 0.44, 0.04, { color: 0xfafafa });
    for (const [lx, lz] of [[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]]) b.box('plastic', lx, 0, lz, 0.05, 0.42, 0.05, { color: 0xf0f0f0 });
    b.pop();
  }
  b.at(0, 0, 0);
}

/** Museum and shop: tiled roof, shaded porch, bright facade. */
function house(p: Parts, x: number, z: number, team: Team, main: number, deep: number) {
  const { b } = p;
  const W = 21, D = 10;
  b.at(x, 0, z);
  b.box('plaster', 0, 0, 0, W, 4.4, D, { color: 0xfbeed2 }).box('tileWall', 0, 0, D / 2 + 0.03, W + 0.06, 1, 0.08, { color: main }).box('plaster', 0, 3.9, 0, W + 0.3, 0.5, D + 0.3, { color: main });
  b.hip('roofTile', 0, 4.4, 0, W, 2.6, D, { over: 0.9 });
  b.box('concrete', 0, 0, D / 2 + 1.5, W, 0.12, 3, { color: 0xe6dccb });
  for (let i = 0; i < 6; i++) {
    const X = -W / 2 + 0.4 + (i * (W - 0.8)) / 5;
    b.cyl('plaster', X, 0.12, D / 2 + 2.7, 0.2, 0.16, 2.9, 10, { color: HUE.white }).box('plaster', X, 3.02, D / 2 + 2.7, 0.46, 0.16, 0.46, { color: main, bottom: true });
  }
  b.quad('roofTile', [-W / 2 - 0.4, 3.0, D / 2 + 3.3], [W / 2 + 0.4, 3.0, D / 2 + 3.3], [W / 2 + 0.4, 4.0, D / 2], [-W / 2 - 0.4, 4.0, D / 2]);
  b.quad('woodPlank', [W / 2 + 0.4, 2.94, D / 2 + 3.3], [-W / 2 - 0.4, 2.94, D / 2 + 3.3], [-W / 2 - 0.4, 3.92, D / 2], [W / 2 + 0.4, 3.92, D / 2]);
  for (let i = 0; i < 5; i++) {
    const X = -8 + i * 4;
    if (i === 2) {
      b.box('woodPainted', X, 0.12, D / 2, 1.9, 2.5, 0.14, { color: deep }).box('metalPaint', X, 2.62, D / 2, 2.3, 0.16, 0.3, { color: HUE.gold });
      continue;
    }
    b.quad('windowDark', [X - 0.75, 1.1, D / 2 + 0.09], [X + 0.75, 1.1, D / 2 + 0.09], [X + 0.75, 2.6, D / 2 + 0.09], [X - 0.75, 2.6, D / 2 + 0.09], { color: 0x3a71c4 + i * 0x1d2f1 });
    for (const k of [-1, 1]) b.box('woodPainted', X + k * 1.08, 1.05, D / 2 + 0.06, 0.6, 1.6, 0.07, { color: main });
    b.box('concrete', X, 0.98, D / 2 + 0.06, 1.8, 0.1, 0.26, { color: 0xffffff });
  }
  p.sign.push(x, 3.5, z + D / 2 + 3.36).poster(5.2, 1.3, artUv('artesanato'), { c: 0xffffff, glow: 1 }).pop();
  p.art.push(x, 6.2, z + D / 2 - 1.6).emblem(teamShape(team, 2.6), 0.3, 0.1, { c: main, glow: 1 }, { c: HUE.gold, metal: 1 }).pop();
  b.at(0, 0, 0);
  p.solids.box(x, 0, z, W, 7, D);
}

/** Thatched round hut where the kids practise, ringed by drums and hay bales. */
function training(p: Parts, near: Parts, x: number, z: number, main: number, deep: number, rng: Rng) {
  const { b } = p;
  b.at(x, 0, z);
  b.cyl('concrete', 0, 0, 0, 7.4, 7.4, 0.18, 32, { color: 0xe0d6c4 }).cyl('concrete', 0, 0.18, 0, 5.2, 5.2, 0.04, 28, { color: mix(main, 0xffffff, 0.2) });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.2832;
    b.tube('woodPlank', [Math.cos(a) * 6.2, 0.1, Math.sin(a) * 6.2], [Math.cos(a) * 5.9, 4, Math.sin(a) * 5.9], 0.19, 8);
    p.solids.cyl(x + Math.cos(a) * 6.2, 0, z + Math.sin(a) * 6.2, 0.3, 4);
  }
  b.lathe('thatch', 0, 0, 0, [[8.3, 3.0], [8.35, 3.25], [6.6, 4.7], [4.2, 6.5], [1.7, 8.3], [0.5, 9.3], [0.35, 9.9], [0, 10]], 26, { color: 0xf2dca8 });
  b.lathe('thatch', 0, 0, 0, [[0.4, 9], [4.1, 6.2], [8.3, 3.0]], 26, { color: 0x9a7a4a });
  b.at(0, 0, 0);
  near.b.at(0, 0, 0);
  for (let i = 0; i < 7; i++) {
    const a = rng.range(0, 6.28), r = rng.range(2, 4.6);
    near.b.cyl('metalPaint', x + Math.cos(a) * r, 0.22, z + Math.sin(a) * r, 0.36, 0.36, 0.5, 12, { color: i % 2 ? main : deep, caps: false }).cyl('plastic', x + Math.cos(a) * r, 0.72, z + Math.sin(a) * r, 0.36, 0.36, 0.03, 12, { color: 0xfaf3e4 });
  }
}

/** Strings of paper flags and lamps between masts, zig-zagging over the forecourt. */
function bunting(p: Parts, team: Team, main: number, rng: Rng) {
  const anchors: [V3, V3][] = [];
  for (let i = 0; i < 9; i++) anchors.push([[-30 + i * 7.5, 6.1 + (i % 2) * 0.5, 3.4], [-34 + i * 8.5, 7.2, 27.9]]);
  const hues = [main, HUE.white, HUE.gold, team === 'garantido' ? 0xff7a1c : 0x12a7a0];
  for (const [a, c] of anchors) {
    const n = 26;
    const at = (t: number): V3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(Math.PI * t) * 1.5, a[2] + (c[2] - a[2]) * t];
    // The middle string would run through the head of the statue. Its flags still take their turn in the random stream.
    const hung = a[0] !== 0;
    if (hung) p.art.line(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.018, { c: 0x4a4a4a });
    for (let i = 0; i < n; i++) {
      const hue = hues[(i + rng.int(0, 1)) % 4];
      if (!hung) continue;
      const q = at((i + 0.5) / n), k = at((i + 1.2) / n);
      const dx = (k[0] - q[0]) * 0.45, dy = (k[1] - q[1]) * 0.45, dz = (k[2] - q[2]) * 0.45;
      p.b.at(0, 0, 0).quad('flag', [q[0] - dx, q[1] - dy, q[2] - dz], [q[0] + dx, q[1] + dy, q[2] + dz], [q[0] + dx * 0.15, q[1] - 0.52, q[2] + dz * 0.15], [q[0] - dx * 0.15, q[1] - 0.52, q[2] - dz * 0.15], { color: hue, uv: [0, 0, 0.4, 0.35] });
      if (i % 3 === 1) p.led.push(q[0], q[1] - 0.12, q[2]).add(new THREE.OctahedronGeometry(0.11), { c: 0xffdf9a, glow: 0.3 }).pop();
    }
  }
}

/** Night programme of a site: warm yard lights, coloured hall. */
export function curralLights(site: Site, team: Team) {
  const { rig, ox, oy, oz } = site;
  const c = team === 'garantido' ? 0xff4636 : 0x3f7dff;
  rig.light(0, ox, oy + 9, oz - 12, 38, c, 0.95).light(1, ox, oy + 7, oz - 20, 24, 0xffe0b0, 0.8).light(2, ox, oy + 8, oz + 32, 34, 0xfff0dc, team === 'garantido' ? 0.8 : 1.7);
  rig.light(3, ox, oy + 13, oz + 30, 46, c, 0.6).light(4, ox - 48, oy + 7, oz + 8, 32, 0xffd9a0, 0.7).light(5, ox + 48, oy + 7, oz + 8, 32, 0xffd9a0, 0.7);
  rig.light(6, ox - 54, oy + 6, oz - 12, 22, 0xffc890, 0.6).light(7, ox + 52, oy + 6, oz - 10, 22, 0xffc890, 0.6);
}

export function curralUpdate(rig: LightRig, ctx: FrameCtx, beat: number) {
  const party = Math.min(1, ctx.night * 0.45 + ctx.festival * 0.6);
  rig.u.uBeat.value = beat;
  rig.u.uShow.value = party;
  rig.u.uGlow.value = 0.1 + ctx.night * (0.75 + 0.35 * ctx.festival);
  rig.u.uLOn.value = ctx.night;
  rig.dim(0, 0.8 + 0.25 * Math.sin(beat * 4) * party);
}
