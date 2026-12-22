/** Outdoor dressing shared by the landmarks: kiosks, palms, lamp posts, fences, benches; and the arena's own forecourt. */
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import type { Batcher, V3 } from '../../gfx/batcher';
import { type ArtName, artUv } from './art';
import { flagpole, LIVERY, type Parts } from './bowl';
import { heartShape, HUE, mix, type Sculpt, starShape } from './kit';
import { floorOutline, GATE_HW, type Side } from './plan';

type Yard = Pick<Parts, 'b' | 'art' | 'sign' | 'led' | 'solids'>;

/** Arching palm: ringed trunk and feather fronds. */
export function palm(b: Batcher, s: Sculpt, x: number, y: number, z: number, h: number, rng: Rng) {
  const lean = rng.range(0, 6.28), off = h * rng.range(0.03, 0.1);
  const pts: V3[] = [0, 0.35, 0.7, 1].map((t) => [x + Math.cos(lean) * off * t * t, y + h * t, z + Math.sin(lean) * off * t * t]);
  b.at(0, 0, 0);
  for (let i = 0; i < 3; i++) b.tube('woodPlank', pts[i], pts[i + 1], 0.24 - i * 0.03, 8, { r1: 0.21 - i * 0.03, color: 0xd8c4a4 });
  b.cyl('matte', pts[3][0], pts[3][1] - 0.9, pts[3][2], 0.17, 0.2, 1, 7, { color: 0x6fa045 });
  const n = 13;
  for (let i = 0; i < n; i++) {
    const tier = i % 3;
    const len = h * 0.42 * rng.range(0.85, 1.12);
    s.push(pts[3][0], pts[3][1] - 0.05, pts[3][2], (i / n) * 6.283 + rng.range(-0.15, 0.15), 0.42 + tier * 0.42 + rng.range(-0.08, 0.08), rng.range(-0.1, 0.1));
    s.feather(len, len * 0.27, [0x6a8a3a, tier === 2 ? 0x4c8a34 : 0x2f7a34, tier === 2 ? 0x9aa84a : 0x5ba83e], { bend: -1.15, seg: 6, twist: rng.range(-0.3, 0.3) }).pop();
  }
  const nut = new THREE.OctahedronGeometry(0.15);
  for (let i = 0; i < 5; i++) s.push(pts[3][0] + Math.cos(i * 1.26) * 0.3, pts[3][1] - 0.35, pts[3][2] + Math.sin(i * 1.26) * 0.3).add(nut, { c: 0xc07a2a }).pop();
}

/** Round raised bed with shrubs and flowers; palms are added by the caller. */
export function planter(p: Yard, x: number, y: number, z: number, r: number, color: number, rng: Rng) {
  p.b.at(0, 0, 0).cyl('tileWall', x, y, z, r, r, 0.55, 24, { color, caps: false }).cyl('concrete', x, y + 0.55, z, r + 0.14, r + 0.14, 0.12, 24, { color: 0xeee6d8, caps: false }).cyl('grass', x, y, z, r, r, 0.6, 20, { caps: true });
  p.b.lathe('concrete', x, y + 0.55, z, [[r - 0.25, 0.06], [r - 0.25, 0.12], [r + 0.14, 0.12]], 24, { color: 0xeee6d8 });
  const n = Math.round(2 + r * 3.4);
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, 6.283), d = r * Math.sqrt(rng.range(0.05, 0.86));
    const X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d;
    const hue = rng.pick([0x2f7a34, 0x4c9a3a, 0x1f6a3a, 0x8a2f4a]);
    const k = rng.range(0.85, 1.35);
    for (let q = 0; q < 5; q++) p.art.push(X, y + 0.55, Z, q * 1.26 + a, rng.range(0.35, 0.9)).feather(1.0 * k, 0.4 * k, [mix(hue, 0x000000, 0.25), hue, mix(hue, 0xd8ff8a, 0.45)], { bend: -0.7, seg: 2 }).pop();
    if (i % 3 === 0) p.art.ball(X, y + 0.55 + k * 0.62, Z, 0.13, { c: rng.pick([0xff4f8b, HUE.gold, 0xff6a1a, 0xffffff]), glow: 0.1 }, 6);
  }
  p.solids.cyl(x, y, z, r + 0.1, 0.9, 'planter');
}

export function lampPost(p: Yard, x: number, y: number, z: number, color: number, h = 5.2) {
  const { b } = p;
  b.at(x, y, z).lathe('metalPaint', 0, 0, 0, [[0.3, 0], [0.3, 0.22], [0.17, 0.5], [0.1, 0.8], [0.075, h], [0.12, h + 0.06], [0, h + 0.3]], 8, { color });
  for (const k of [-1, 1]) {
    b.tube('metalPaint', [0, h - 0.5, 0], [k * 0.72, h - 0.18, 0], 0.045, 5, { color });
    b.sphere('lampGlow', k * 0.78, h + 0.06, 0, 0.27, 0.27, 0.27, 8, { color: 0xfff2d6 }).cyl('metalPaint', k * 0.78, h - 0.24, 0, 0.1, 0.17, 0.1, 8, { color: HUE.gold });
  }
  b.at(0, 0, 0);
  p.solids.cyl(x, y, z, 0.25, h, 'pole');
}

/** Iron fence on a painted plinth between ground points. */
export function fence(p: Yard, pts: [number, number][], y: (x: number, z: number) => number, color: number, rail: number, solid = true) {
  const { b } = p;
  b.at(0, 0, 0);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(L / 3.2));
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n;
      const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
      const yy = Math.min(y(x0, z0), y(x1, z1)), rot = Math.atan2(-(z1 - z0), x1 - x0), l = L / n;
      b.at((x0 + x1) / 2, yy, (z0 + z1) / 2, rot);
      b.box('plaster', 0, -0.2, 0, l, 0.75, 0.24, { color }).box('concrete', 0, 0.55, 0, l, 0.09, 0.32, { color: 0xeee6d8, bottom: true });
      b.box('plaster', -l / 2, -0.2, 0, 0.36, 1.95, 0.36, { color }).box('concrete', -l / 2, 1.75, 0, 0.46, 0.12, 0.46, { color: 0xeee6d8, bottom: true });
      b.box('metalPaint', 0, 1.52, 0, l, 0.05, 0.05, { color: rail, skip: '+x -x' }).box('metalPaint', 0, 0.78, 0, l, 0.05, 0.05, { color: rail, skip: '+x -x' });
      const bars = Math.round(l / 0.45);
      for (let q = 1; q < bars; q++) {
        const u = -l / 2 + (q * l) / bars;
        b.quad('metalPaint', [u - 0.02, 0.64, 0], [u + 0.02, 0.64, 0], [u + 0.02, 1.66, 0], [u - 0.02, 1.66, 0], { color: rail }).quad('metalPaint', [u + 0.02, 0.64, 0], [u - 0.02, 0.64, 0], [u - 0.02, 1.66, 0], [u + 0.02, 1.66, 0], { color: rail });
      }
      if (solid) p.solids.box((x0 + x1) / 2, yy, (z0 + z1) / 2, l + 0.3, 1.7, 0.34, rot, 'concrete', 'fence');
    }
  }
  b.at(0, 0, 0);
}

export function bench(b: Batcher, x: number, y: number, z: number, rot: number, color: number) {
  b.at(x, y, z, rot);
  for (const k of [-0.75, 0.75]) b.box('concrete', k, 0, 0, 0.14, 0.42, 0.44, { color: 0xd9d2c4 });
  for (let i = 0; i < 3; i++) b.box('woodPainted', 0, 0.42, -0.16 + i * 0.16, 1.9, 0.05, 0.13, { color, bottom: true });
  for (let i = 0; i < 2; i++) b.box('woodPainted', 0, 0.6 + i * 0.19, -0.27 - i * 0.05, 1.9, 0.14, 0.04, { color, bottom: true });
  b.at(0, 0, 0);
}

/** Street-food stall with a striped awning, counter, stools and a lit menu board. */
export function kiosk(p: Yard, x: number, y: number, z: number, rot: number, label: ArtName, color: number, stripe: number) {
  const { b } = p;
  b.at(x, y, z, rot);
  b.box('concrete', 0, 0, 0, 4.4, 0.14, 3.4, { color: 0xd8d0c2 });
  b.box('woodPainted', 0, 0.14, -1.35, 3.9, 2.5, 0.14, { color }).box('woodPainted', -1.88, 0.14, -0.35, 0.14, 2.5, 2.1, { color }).box('woodPainted', 1.88, 0.14, -0.35, 0.14, 2.5, 2.1, { color });
  b.box('woodPlank', 0, 0.14, 0.7, 3.9, 0.95, 0.16, { color: 0xe8c89a }).box('metal', 0, 1.09, 0.78, 4.1, 0.06, 0.62, { bottom: true });
  b.box('woodPlank', 0, 1.6, -1.2, 3.4, 0.05, 0.32, { bottom: true }).box('lampGlow', 0, 2.5, 0.2, 2.6, 0.06, 0.12, { color: 0xffe0b0, bottom: true });
  const cups = [0xff5a3a, 0xffc21c, 0x2fa05a, 0xf4f0e4, 0x5b1a63, 0x35a0e0];
  for (let i = 0; i < 12; i++) b.cyl('plastic', -1.5 + i * 0.27, 1.65, -1.2, 0.07, 0.085, 0.2 + (i % 3) * 0.07, 7, { color: cups[(i * 5) % 6] });
  for (let i = 0; i < 4; i++) b.cyl('metal', -1.2 + i * 0.75, 1.15, 0.72, 0.17, 0.2, 0.2 + (i % 2) * 0.16, 9, { color: i % 2 ? 0xd8b070 : 0xffffff });
  for (const k of [-1.95, 1.95]) b.cyl('metalPaint', k, 0.14, 1.45, 0.045, 0.045, 2.3, 6, { color: HUE.gold });
  const n = 9;
  for (let i = 0; i < n; i++) {
    const x0 = -2.25 + (i * 4.5) / n, x1 = x0 + 4.5 / n, col = i % 2 ? HUE.white : stripe;
    b.quad('fabric', [x0, 2.42, 1.75], [x1, 2.42, 1.75], [x1, 3.15, -0.2], [x0, 3.15, -0.2], { color: col });
    b.quad('fabric', [x1, 2.55, -1.75], [x0, 2.55, -1.75], [x0, 3.15, -0.2], [x1, 3.15, -0.2], { color: col });
    b.triangle('fabric', [x0, 2.42, 1.75], [(x0 + x1) / 2, 2.12, 1.77], [x1, 2.42, 1.75], { color: col });
  }
  for (let i = 0; i < 4; i++) b.cyl('metal', -1.4 + i * 0.93, 0, 1.7, 0.03, 0.03, 0.62, 5).cyl('plastic', -1.4 + i * 0.93, 0.62, 1.7, 0.19, 0.17, 0.07, 10, { color: i % 2 ? color : stripe });
  b.at(0, 0, 0);
  p.sign.push(x, y, z, rot).push(0, 3.42, 0.5, 0, -0.1).poster(3.6, 0.9, artUv(label), { c: 0xffffff, glow: 1 }).pop().push(0, 3.42, 0.44, Math.PI, 0.1).poster(3.6, 0.9, artUv(label), { c: 0xffffff, glow: 0.8 }).pop().pop();
  p.led.push(x, y, z, rot).line(Array.from({ length: 10 }, (_, i) => [-2.25 + i * 0.5, 2.4 - (i % 2) * 0.06, 1.8] as V3), 0.045, { c: HUE.gold, glow: 0.4 }).pop();
  p.solids.box(x, y, z, 4, 2.6, 2.6, rot, 'wood', 'kiosk');
}

/** Flat painted symbol on the pavement; `rot` 0 reads upright for someone facing south. */
export function groundEmblem(b: Batcher, team: 'garantido' | 'caprichoso', x: number, y: number, z: number, size: number, color: number, rot = 0) {
  const g = new THREE.ShapeGeometry(team === 'garantido' ? heartShape(size) : starShape(size * 1.06), 8);
  b.add('plaster', g, new THREE.Matrix4().makeRotationY(Math.PI + rot).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).setPosition(x, y, z), { color });
}

/** Everything between the block's sidewalk and the stands. `inner` is the building line in arena space. */
export function buildPlaza(p: Parts, inner: [number, number][]) {
  const { b, solids } = p;
  const rng = p.rng;
  b.at(0, 0, 0);
  b.poly('calcadao', inner, 0, { holes: [floorOutline(0.34)], color: 0xf1ebdf });
  // Processional carpet from the avenue to the gate, and a lane out of the south exit.
  const N = -70.4;
  for (const side of [-1, 1] as Side[]) {
    const c = LIVERY[side];
    const X = (x: number) => side * x;
    const strip = (x0: number, x1: number, z0: number, z1: number, y: number, color: number) => b.poly('plaster', [[X(x0), z0], [X(x1), z0], [X(x1), z1], [X(x0), z1]], y, { color });
    strip(0, GATE_HW - 0.2, N, -42, 0.012, mix(c.main, 0x000000, 0.12));
    strip(GATE_HW - 0.2, GATE_HW + 0.3, N, -62.4, 0.012, HUE.gold);
    strip(0, 0.18, N, -42, 0.02, HUE.gold);
    for (let i = 0; i < 5; i++) groundEmblem(b, c.team, X(4.3), 0.02, N + 3.4 + i * 5.6, 3.1, HUE.white);
    strip(0, 5, 34, 70.4, 0.012, mix(c.main, 0x000000, 0.12));
    strip(0, 0.18, 34, 70.4, 0.02, HUE.gold);
    for (let i = 0; i < 6; i++) groundEmblem(b, c.team, X(2.6), 0.02, 37.4 + i * 5.8, 2.1, HUE.white);

    // Corner gardens with palms.
    for (const [x, z, r] of [[69, -57.5, 4.6], [70.5, 58, 4.4], [58, -64.5, 2.4], [57.5, 64.8, 2.4]] as [number, number, number][]) {
      planter(p, X(x), 0, z, r, c.main, rng);
      const n = r > 4 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const a = i * 2.1 + x;
        palm(b, p.leaf, X(x) + (n > 1 ? Math.cos(a) * 2.1 : 0), 0.5, z + (n > 1 ? Math.sin(a) * 2.1 : 0), rng.range(7.5, 10.5), rng);
      }
    }
    kiosk(p, X(33.5), 0, -65.6, Math.PI, side < 0 ? 'tacaca' : 'acai', side < 0 ? HUE.green : 0x5b1a63, c.main);
    kiosk(p, X(41.5), 0, -66.2, Math.PI, side < 0 ? 'kikao' : 'agua', side < 0 ? HUE.gold : 0x2fa05a, c.main);
    for (const x of [24.5, 29, 46.5, 52]) flagpole(b, [X(x), 0, -68.6], Math.PI / 2 * -side, x % 2 ? HUE.white : c.main, 8.4, 2.9, 1.7);
    for (const x of [27, 48.5]) lampPost(p, X(x), 0, -67.8, c.deep);
    for (const z of [-40, -20, 20, 40]) lampPost(p, X(78.6), 0, z, c.deep);
    for (const z of [-30, -9, 9, 30]) bench(b, X(79.2), 0, z, -side * Math.PI / 2, c.main);
    for (const z of [-46, -25, 25, 46]) planter(p, X(78.6), 0, z + 1, 1.15, c.main, rng);
    // Fence with a wide opening half way along the side street.
    const e = 80.9;
    for (const [z0, z1] of [[-62, -5.5], [5.5, 62]]) fence(p, [[X(e), z0], [X(e), z1]], () => 0, c.main, HUE.gold);
    fence(p, [[X(75), 69.9], [X(38), 69.9]], () => 0, c.main, HUE.gold);
    for (const x of [15, 26, 36]) flagpole(b, [X(x), 0, 68.8], 0, x === 26 ? HUE.white : c.main, 7.4, 2.4, 1.5);
    kiosk(p, X(27), 0, 66.6, 0, side < 0 ? 'cafe' : 'lanche', c.main, HUE.gold);
  }
  solids.box(0, -0.5, 0, 162.6, 0.5, 140.6, 0, 'concrete', 'plaza');
}
