/** Street furniture models. Each draws into the batcher's current frame: origin on the ground, front towards +z. */
import * as THREE from 'three';
import type { Batcher, V3 } from '../../gfx/batcher';
import { Rng } from '../../core/rng';
import { type Kit, TEAM } from './kit';
import { heartShape, starShape } from './painter';
import type { P2 } from '../layout';
import type { Food } from './signs';

type Paint = { main: number; pale: number; dark: number };

/** Extruded flat shape in the local XY plane, centred at (x, y, z) and facing +z. */
export function plaque(b: Batcher, shape: readonly P2[], x: number, y: number, z: number, depth: number, color: number, o: { rotY?: number; tilt?: number; both?: boolean } = {}) {
  b.push(x, y, z, o.rotY ?? 0, o.tilt ?? 0);
  // poly() is horizontal: tip it up so that its +y faces +z.
  b.push(0, 0, depth, 0, Math.PI / 2);
  b.poly('metalPaint', shape.map(([u, v]): P2 => [u, -v]), 0, { color });
  b.pop();
  if (o.both) {
    b.push(0, 0, 0, 0, Math.PI / 2);
    b.poly('metalPaint', shape.map(([u, v]): P2 => [u, -v]), 0, { color, down: true });
    b.pop();
  }
  const n = shape.length;
  let area = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) area += shape[j][0] * shape[i][1] - shape[i][0] * shape[j][1];
  for (let i = 0; i < n; i++) {
    const [p, q] = area > 0 ? [shape[i], shape[(i + 1) % n]] : [shape[(i + 1) % n], shape[i]];
    b.quad('metalPaint', [p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], depth], [p[0], p[1], depth], { color });
  }
  b.pop();
}

export function bench(b: Batcher, c: Paint, r: number) {
  if (r < 0.55) {
    // Cast concrete legs, painted slats.
    for (const s of [-1, 1]) {
      b.box('concrete', s * 0.68, 0, 0, 0.09, 0.42, 0.42, { color: 0xd9d3c5 });
      b.push(s * 0.68, 0.4, -0.19, 0, -0.18).box('concrete', 0, 0, 0, 0.09, 0.46, 0.07, { color: 0xd9d3c5 }).pop();
    }
    for (let i = 0; i < 4; i++) b.box('woodPainted', 0, 0.42, -0.14 + i * 0.11, 1.62, 0.035, 0.09, { color: i % 2 ? c.pale : c.main, bottom: true });
    b.push(0, 0.42, -0.2, 0, -0.18);
    for (let i = 0; i < 3; i++) b.box('woodPainted', 0, 0.08 + i * 0.13, 0.05, 1.62, 0.1, 0.03, { color: i % 2 ? c.pale : c.main, bottom: true });
    b.pop();
  } else {
    b.box('concrete', 0, 0.36, 0, 1.7, 0.09, 0.44, { color: 0xf1ebdd, bottom: true });
    for (const s of [-1, 1]) b.box('concrete', s * 0.6, 0, 0, 0.24, 0.36, 0.34, { color: c.main });
    b.box('concrete', 0, 0.45, -0.18, 1.7, 0.4, 0.08, { color: c.main }).box('concrete', 0, 0.52, -0.135, 1.5, 0.26, 0.02, { color: c.pale });
  }
}

export function litterBin(b: Batcher, c: Paint) {
  b.tube('metalPaint', [0, 0, -0.16], [0, 1.18, -0.16], 0.028, 6, { color: 0x55595c, caps: true });
  b.lathe('metalPaint', 0, 0.5, 0.03, [[0, 0], [0.15, 0], [0.2, 0.54], [0.17, 0.5], [0, 0.1]], 10, { color: c.main });
  b.box('metalPaint', 0, 1.12, 0.0, 0.42, 0.03, 0.4, { color: c.dark, bottom: true });
  b.box('metalPaint', 0, 0.72, 0.2, 0.16, 0.13, 0.012, { color: c.pale });
}

const PLANTS = [0x2f7030, 0x3d8636, 0x5a9a35, 0x286034];

/** Broad-leaved shrub with blossoms: arching two-triangle leaves round a dark core. */
export function shrub(b: Batcher, y: number, r: number, bloom: number, rng: Rng) {
  b.sphere('matte', 0, y + r * 0.3, 0, r * 0.62, r * 0.46, r * 0.62, 6, { color: 0x24522a });
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng.range(-0.3, 0.3), t = rng.range(0.45, 1.1), l = r * rng.range(0.95, 1.45);
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const tip: V3 = [dx * l * Math.sin(t), y + l * Math.cos(t) * 0.9, dz * l * Math.sin(t)];
    const m = 0.62, w = r * 0.24;
    const mid: V3 = [tip[0] * m, y + (tip[1] - y) * m + r * 0.22, tip[2] * m];
    const L: V3 = [mid[0] - dz * w, mid[1], mid[2] + dx * w], R: V3 = [mid[0] + dz * w, mid[1], mid[2] - dx * w];
    const c = { color: rng.pick(PLANTS) };
    b.triangle('matte', [0, y, 0], R, L, c).triangle('matte', R, tip, L, c);
  }
  for (let i = 0; i < 6; i++) {
    const a = rng.range(0, 6.28), p = rng.range(0.1, 1.2), q = r * rng.range(0.15, 0.24);
    b.push(Math.cos(a) * Math.sin(p) * r * 0.86, y + r * 0.42 + Math.cos(p) * r * 0.62, Math.sin(a) * Math.sin(p) * r * 0.86, -a + Math.PI / 2, p * 0.8);
    b.cyl('matte', 0, 0, 0, q * 0.25, q, q * 0.45, 5, { color: bloom });
    b.pop();
  }
}

export function planter(b: Batcher, c: Paint, rng: Rng) {
  const r = rng.next();
  const bloom = c === TEAM.garantido ? rng.pick([0xe8242c, 0xff6a4a, 0xffd23a]) : rng.pick([0x4a6cf0, 0x9a58d8, 0xf4f4ff]);
  if (r < 0.4) {
    // Painted tyre, cut and turned inside out: the national flowerpot.
    b.lathe('matte', 0, 0, 0, [[0.28, 0], [0.36, 0.09], [0.28, 0.21]], 12, { color: c.main });
    b.lathe('matte', 0, 0.2, 0, [[0.27, 0], [0.43, 0.12], [0.4, 0.16], [0.26, 0.04]], 12, { color: c.pale });
    b.cyl('matte', 0, 0.2, 0, 0.27, 0.27, 0.05, 8, { color: 0x4a3222 });
    shrub(b, 0.22, 0.34, bloom, rng);
  } else if (r < 0.7) {
    b.lathe('concrete', 0, 0, 0, [[0.2, 0], [0.14, 0.1], [0.3, 0.4], [0.36, 0.44], [0.36, 0.5], [0.29, 0.48], [0, 0.42]], 12, { color: 0xe9e2d2 });
    shrub(b, 0.42, 0.36, bloom, rng);
  } else {
    b.box('concrete', 0, 0, 0, 1.3, 0.42, 0.5, { color: c.pale, skip: '+y' }).box('concrete', 0, 0.36, 0, 1.36, 0.08, 0.56, { color: c.main, top: 'matte', topColor: 0x4a3222 });
    for (const x of [-0.42, 0, 0.42]) { b.push(x, 0, 0); shrub(b, 0.42, 0.26, bloom, rng); b.pop(); }
  }
}

/** Smooth tapered horn through the given points, ivory darkening to a black tip. */
function horn(b: Batcher, pts: V3[], radii: number[]) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const N = 9, S = 8;
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  const side = new THREE.Vector3(), up = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = curve.getPoint(t), d = curve.getTangent(t);
    side.set(0, 0, 1).cross(d).normalize();
    up.crossVectors(d, side);
    const f = t * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(f));
    const r = radii[k] + (radii[k + 1] - radii[k]) * (f - k);
    const tip = Math.max(0, Math.min(1, (t - 0.68) / 0.16));
    for (let j = 0; j <= S; j++) {
      const a = (j / S) * Math.PI * 2;
      n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
      nor.push(n.x, n.y, n.z);
      col.push(0.86 - 0.8 * tip, 0.76 - 0.72 * tip, 0.54 - 0.51 * tip);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) {
    const a = i * (S + 1) + j, c = a + S + 1;
    idx.push(a, a + 1, c, c, a + 1, c + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  b.add('plastic', g);
}

/** Spoked cart wheel lying in the local YZ plane. */
function wheel(b: Batcher, x: number, y: number, z: number, r: number, color: number) {
  b.push(x, y, z, 0, 0, Math.PI / 2);
  b.lathe('plastic', 0, -0.02, 0, [[r - 0.035, 0], [r, 0.008], [r, 0.032], [r - 0.035, 0.04], [r - 0.035, 0]], 14, { color: 0x1c1c1e });
  b.cyl('metalPaint', 0, -0.03, 0, 0.035, 0.035, 0.06, 6, { color, bottomCap: true });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; b.tube('metalPaint', [Math.cos(a) * r, 0, Math.sin(a) * r], [-Math.cos(a) * r, 0, -Math.sin(a) * r], 0.008, 3, { color }); }
  b.pop();
}

/** Round parasol: alternating canvas gores and a scalloped valance. */
export function parasol(b: Batcher, y: number, r: number, c1: number, c2: number, tilt = 0) {
  b.push(0, y, 0, 0, tilt);
  const N = 10, h = r * 0.34;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, q = ((i + 1) / N) * Math.PI * 2, m = (a + q) / 2;
    const color = i % 2 ? c1 : c2;
    const p: V3 = [Math.cos(a) * r, 0, Math.sin(a) * r], s: V3 = [Math.cos(q) * r, 0, Math.sin(q) * r];
    const p2: V3 = [p[0] * 0.52, h * 0.62, p[2] * 0.52], s2: V3 = [s[0] * 0.52, h * 0.62, s[2] * 0.52];
    b.quad('fabric', s, p, p2, s2, { color }).triangle('fabric', s2, p2, [0, h, 0], { color });
    b.quad('fabric', [s[0], -0.15, s[2]], [p[0], -0.15, p[2]], p, s, { color }).triangle('fabric', [p[0], -0.15, p[2]], [s[0], -0.15, s[2]], [Math.cos(m) * r, -0.23, Math.sin(m) * r], { color });
    b.tube('metalPaint', [0, h * 0.35, 0], [p[0] * 0.98, 0.01, p[2] * 0.98], 0.008, 3, { color: 0xb8bcc0 });
  }
  b.cyl('metalPaint', 0, h, 0, 0.025, 0.012, 0.08, 6, { color: 0xffc21c });
  b.pop();
}

export function popcornCart(k: Kit, b: Batcher, c: Paint) {
  for (const s of [-1, 1]) wheel(b, s * 0.5, 0.3, 0.05, 0.3, 0xe8c860);
  b.box('metalPaint', 0, 0.38, 0, 0.92, 0.5, 0.56, { color: c.main, bottom: true });
  for (let i = -3; i <= 3; i += 2) b.box('metalPaint', i * 0.115, 0.39, 0.281, 0.1, 0.48, 0.004, { color: c.pale });
  b.box('metalPaint', 0, 0.88, 0, 1.02, 0.05, 0.64, { color: 0xffc21c, bottom: true });
  // Glass case heaped with popcorn.
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.box('metalPaint', x * 0.42, 0.93, z * 0.25, 0.035, 0.6, 0.035, { color: 0xffc21c });
  const rng = new Rng(77);
  for (let i = 0; i < 26; i++) b.sphere('matte', rng.range(-0.34, 0.34), 0.97 + rng.range(0, 0.17), rng.range(-0.18, 0.18), 0.075, 0.06, 0.075, 5, { color: rng.pick([0xfff6d8, 0xffe9a8, 0xffffff, 0xfbd77a]) });
  b.lathe('metalPaint', 0.05, 1.3, 0, [[0, 0], [0.13, 0.01], [0.14, 0.13], [0.125, 0.13], [0, 0.03]], 10, { color: 0xb9bfc4 });
  b.box('metalPaint', 0, 1.53, 0, 1.0, 0.05, 0.66, { color: c.main, bottom: true });
  b.hip('metalPaint', 0, 1.58, 0, 0.9, 0.22, 0.56, { color: c.pale, over: 0.06 });
  k.signs.board(b, 'fd:PIPOCA', 0, 0.64, 0.29, 0.84, 0.24);
  k.signs.board(b, 'fd:PIPOCA', 0, 1.68, 0.3, 0.7, 0.18, { both: true });
  for (const s of [-1, 1]) b.tube('metalPaint', [s * 0.36, 0.8, -0.28], [s * 0.34, 0.95, -0.72], 0.018, 5, { color: 0x8a8f94, caps: true });
  b.tube('woodPainted', [-0.4, 0.95, -0.72], [0.4, 0.95, -0.72], 0.022, 6, { caps: true, color: 0x7a5232 });
  for (const s of [-1, 1]) b.tube('metalPaint', [s * 0.34, 0, -0.24], [s * 0.34, 0.4, -0.24], 0.02, 5, { color: 0x8a8f94 });
}

/** Counter on wheels under a parasol. `what` picks the lettering and what is on top. */
export function foodCart(k: Kit, b: Batcher, c: Paint, what: Food, rng: Rng) {
  for (const s of [-1, 1]) wheel(b, s * 0.72, 0.24, 0, 0.24, 0x9a9ea2);
  const body = rng.pick([c.main, 0xf4ecd8, 0x1f7a3a, 0xf2b21b]);
  b.box('woodPainted', 0, 0.3, 0, 1.34, 0.55, 0.62, { color: body, bottom: true });
  b.box('metalPaint', 0, 0.85, 0, 1.46, 0.045, 0.72, { color: 0xb4babf, bottom: true });
  k.signs.board(b, `fd:${what}`, 0, 0.58, 0.316, 1.24, 0.31);
  k.signs.board(b, `fd:${what}`, 0.676, 0.58, 0, 0.56, 0.14, { rotY: Math.PI / 2 });
  const grill = what === 'CHURRASQUINHO' || what === 'PEIXE FRITO' || what === 'MILHO VERDE';
  if (grill) {
    b.box('metalPaint', -0.3, 0.895, 0, 0.7, 0.13, 0.4, { color: 0x2c2c30 }).box('matte', -0.3, 1.02, 0, 0.62, 0.006, 0.32, { color: 0x2a1410 });
    for (let i = 0; i < 7; i++) b.box('matte', -0.57 + i * 0.09, 1.035, 0, 0.045, 0.035, 0.24, { color: what === 'MILHO VERDE' ? 0xf4c431 : rng.pick([0x7a3a1c, 0x8f4a22, 0x5f2a14]) }).tube('woodPainted', [-0.57 + i * 0.09, 1.05, 0.1], [-0.57 + i * 0.09, 1.05, 0.27], 0.005, 3, { color: 0xb08a58 });
  } else {
    b.lathe('metalPaint', -0.36, 0.895, 0, [[0.17, 0], [0.18, 0.24], [0.2, 0.25], [0.17, 0.25], [0.16, 0.2], [0, 0.2]], 12, { color: 0xa8aeb4 });
    b.lathe('metalPaint', -0.02, 0.895, -0.12, [[0.12, 0], [0.125, 0.18], [0.14, 0.19], [0, 0.22]], 10, { color: 0xa8aeb4 });
  }
  for (let i = 0; i < 6; i++) b.cyl('plastic', 0.2 + (i % 3) * 0.14, 0.895, i < 3 ? 0.18 : 0.02, 0.035, 0.028, 0.16 + 0.08 * rng.next(), 6, { color: rng.pick([0xd7141a, 0xffc21c, 0x2f8a3a, 0xf4f4f4, 0x7a3fa0, 0xf27a1a]) });
  for (let i = 0; i < 4; i++) b.sphere('matte', 0.24 + i * 0.1, 0.94, -0.2, 0.052, 0.05, 0.052, 6, { color: what === 'ÁGUA DE COCO' ? 0x5f9a3a : rng.pick([0xf0a21c, 0xe05a1c, 0xb8c832]) });
  b.tube('metalPaint', [0.02, 0.86, -0.24], [0.02, 2.36, -0.24], 0.022, 6, { color: 0xd8dcde });
  b.push(0.02, 0, -0.24);
  parasol(b, 2.12, 1.32, rng.pick([c.main, 0xffc21c]), 0xfff8ec, rng.range(-0.05, 0.05));
  b.pop();
  const l = b.world(0.02, 1.94, -0.12);
  k.lights.halo(l.x, l.y, l.z, 0.9, 0xffd59a, 0.1, 0.9);
}

export function newsStand(k: Kit, b: Batcher, c: Paint) {
  const w = 2.9, d = 1.9, h = 2.35;
  b.box('concrete', 0, 0, 0, w + 0.3, 0.1, d + 0.3, { color: 0xcfc8ba });
  b.box('metalPaint', 0, 0.1, -d / 2 + 0.04, w, h, 0.06, { color: c.main });
  for (const s of [-1, 1]) {
    b.box('metalPaint', s * (w / 2 - 0.03), 0.1, 0, 0.06, h, d, { color: c.main });
    b.box('metalPaint', s * (w / 2 - 0.02), 1.0, 0, 0.08, 0.1, d + 0.02, { color: c.pale });
    k.signs.board(b, s < 0 ? 'ad:festival' : 'ad:guarana', s * (w / 2 + 0.015), 1.3, 0.1, 0.95, 1.3, { rotY: (s * Math.PI) / 2 });
  }
  b.box('metalPaint', 0, 0.1, d / 2 - 0.25, w - 0.1, 0.78, 0.5, { color: c.pale, bottom: true });
  k.signs.board(b, 'covers', 0, 0.5, d / 2 + 0.008, w - 0.3, 0.72);
  b.push(0, 0.9, d / 2 - 0.25, 0, -1.25);
  k.signs.board(b, 'covers', 0, 0, 0, w - 0.3, 0.5);
  b.pop();
  k.signs.board(b, 'covers', 0, 1.65, -d / 2 + 0.09, w - 0.2, 1.4);
  b.box('metalPaint', 0, 0.1 + h, -0.05, w + 0.36, 0.12, d + 0.4, { color: c.dark, bottom: true });
  b.push(0, 0.1 + h + 0.02, d / 2 + 0.12, 0, 0.42);
  for (let i = 0; i < 9; i++) b.box('fabric', -w / 2 + (i + 0.5) * (w / 9), -0.02, 0.45, w / 9, 0.02, 0.9, { color: i % 2 ? c.pale : c.main, bottom: true });
  b.pop();
  b.box('metalPaint', 0, 0.22 + h, d / 2 - 0.1, w * 0.92, 0.48, 0.1, { color: c.dark });
  k.signs.board(b, 'fd:BANCA DO TOURO', 0, 0.46 + h, d / 2 - 0.045, w * 0.88, 0.44);
  const l = b.world(0, h - 0.1, 0.5);
  k.lights.halo(l.x, l.y, l.z, 1.6, 0xeaf2ff, 0.2, 0.8);
}

export function busStop(k: Kit, b: Batcher, c: Paint) {
  const w = 3.4;
  for (const s of [-1, 1]) {
    b.tube('metalPaint', [s * w * 0.46, 0, -0.55], [s * w * 0.46, 2.3, -0.55], 0.045, 7, { color: c.main });
    b.tube('metalPaint', [s * w * 0.46, 2.3, -0.55], [s * w * 0.46, 2.52, 0.65], 0.035, 6, { color: c.main });
    b.tube('metalPaint', [s * w * 0.46, 1.65, -0.55], [s * w * 0.46, 2.43, 0.15], 0.022, 5, { color: c.main });
  }
  // Curved corrugated roof.
  const P: [number, number][] = [[-0.85, 2.18], [-0.4, 2.42], [0.1, 2.55], [0.6, 2.57], [0.95, 2.5]];
  for (let i = 0; i < P.length - 1; i++) {
    const [z0, y0] = P[i], [z1, y1] = P[i + 1];
    b.quad('metalPaint', [w / 2, y0, z0], [-w / 2, y0, z0], [-w / 2, y1, z1], [w / 2, y1, z1], { color: c.pale }).quad('metalPaint', [-w / 2, y0 - 0.02, z0], [w / 2, y0 - 0.02, z0], [w / 2, y1 - 0.02, z1], [-w / 2, y1 - 0.02, z1], { color: 0xc8ccd0 });
  }
  b.box('metalPaint', 0, 2.42, 0.96, w + 0.04, 0.2, 0.05, { color: c.main, bottom: true });
  b.box('metalPaint', 0, 0.5, -0.57, w * 0.9, 1.45, 0.03, { color: 0xdfe6ea, bottom: true });
  k.signs.board(b, 'ad:festival', -0.95, 1.22, -0.55, 0.9, 1.24);
  k.signs.board(b, 'mn:snack', 0.15, 1.3, -0.55, 0.72, 0.9);
  for (let i = 0; i < 3; i++) b.box('woodPainted', 0, 0.45, -0.38 + i * 0.13, w * 0.84, 0.035, 0.11, { color: c.main, bottom: true });
  for (const s of [-1, 0, 1]) b.box('metalPaint', s * w * 0.34, 0, -0.25, 0.05, 0.45, 0.32, { color: 0x6b7074 });
  b.tube('metalPaint', [w * 0.62, 0, 0.5], [w * 0.62, 2.75, 0.5], 0.03, 6, { color: 0x8b9094, caps: true });
  k.signs.board(b, 'bus', w * 0.62, 2.45, 0.5, 0.5, 0.5, { both: true, rotY: Math.PI / 2 });
}

export function noticeSign(k: Kit, b: Batcher, key: 'bump' | 'pare') {
  b.tube('metalPaint', [0, 0, 0], [0, 2.55, 0], 0.028, 6, { color: 0xb9bdc0, caps: true });
  if (key === 'bump') {
    b.push(0, 2.3, 0.035, 0, 0, Math.PI / 4);
    b.box('metalPaint', 0, -0.32, -0.012, 0.64, 0.64, 0.012, { color: 0x9ba0a4, bottom: true });
    b.box('metalPaint', 0, -0.315, 0, 0.63, 0.63, 0.004, { color: 0x1c1c1c, skip: '-z+x-x+y' }).box('metalPaint', 0, -0.285, 0, 0.57, 0.57, 0.012, { color: 0xf7b51b, skip: '-z+x-x+y' });
    b.pop();
    k.signs.board(b, 'bump', 0, 2.3, 0.045, 0.4, 0.4);
  } else {
    const oct = (r: number): P2[] => Array.from({ length: 8 }, (_, i): P2 => { const a = ((i + 0.5) / 8) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });
    plaque(b, oct(0.36), 0, 2.25, 0.03, 0.012, 0xc5161d, { both: true });
    k.signs.board(b, 'pare', 0, 2.25, 0.044, 0.48, 0.48);
  }
}

/** Corner post with the names of both streets. */
export function nameSign(k: Kit, b: Batcher, a: string, h1: number, c: string, h2: number, tint: number) {
  b.tube('metalPaint', [0, 0, 0], [0, 2.95, 0], 0.032, 6, { color: tint, caps: true });
  k.signs.board(b, `st:${a}`, 0, 2.78, 0, 1.0, 0.25, { rotY: h1, both: true });
  k.signs.board(b, `st:${c}`, 0, 2.5, 0, 1.0, 0.25, { rotY: h2, both: true });
}

/**
 * The famous public telephone of Parintins: a fibreglass ox head looking at the street, with the phone tucked into the
 * hollow at the back of his neck.
 */
export function oxPhone(b: Batcher, team: 'garantido' | 'caprichoso') {
  const white = team === 'garantido';
  const hide = white ? 0xfcf8f0 : 0x17181f, shade = white ? 0xe9ddca : 0x23252f;
  const c = TEAM[team];
  b.cyl('concrete', 0, 0, 0, 0.42, 0.38, 0.12, 16, { color: 0xd8d2c4 });
  b.cyl('metalPaint', 0, 0.12, 0, 0.085, 0.075, 1.35, 10, { color: c.main }).cyl('metalPaint', 0, 0.12, 0, 0.13, 0.1, 0.12, 10, { color: 0xffc21c });
  b.push(0, 1.78, 0.02);
  // Hollow neck, open at the back.
  b.push(0, 0, 0.05, 0, -Math.PI / 2);
  b.lathe('plastic', 0, 0, 0, [[0.3, -0.06], [0.45, 0.02], [0.53, 0.3], [0.56, 0.62], [0.585, 0.66], [0.56, 0.69], [0.52, 0.66], [0.49, 0.32], [0.42, 0.1], [0, 0.06]], 20, { color: hide });
  b.lathe('plastic', 0, 0.55, 0, [[0.565, 0], [0.605, 0.04], [0.605, 0.12], [0.57, 0.15]], 20, { color: c.main });
  b.pop();
  for (let i = 0; i < 9; i++) { const a = Math.PI * (0.05 + (0.9 * i) / 8); b.sphere('plastic', Math.cos(a) * 0.61, Math.sin(a) * 0.61, -0.57, 0.05, 0.05, 0.05, 5, { color: i % 2 ? 0xffc21c : c.pale }); }
  // Skull, brow, muzzle.
  b.sphere('plastic', 0, 0.06, 0.2, 0.42, 0.42, 0.44, 14, { color: hide });
  b.sphere('plastic', 0, -0.12, 0.5, 0.31, 0.3, 0.4, 12, { color: hide });
  b.sphere('plastic', 0, -0.24, 0.72, 0.285, 0.23, 0.26, 12, { color: white ? 0xf2b3a4 : 0x3d4256 });
  b.sphere('plastic', 0, -0.4, 0.62, 0.21, 0.13, 0.25, 9, { color: shade });
  // Curly forelock between the horns.
  for (const [x, z, r] of [[-0.09, 0.2, 0.11], [0.09, 0.2, 0.11], [0, 0.3, 0.1], [0, 0.12, 0.13]]) b.sphere('plastic', x, 0.44, z, r, r * 0.75, r, 7, { color: shade });
  for (const s of [-1, 1]) {
    b.sphere('plastic', s * 0.12, -0.18, 0.94, 0.05, 0.036, 0.03, 6, { color: 0x2a1212 });
    b.sphere('plastic', s * 0.3, 0.1, 0.47, 0.095, 0.105, 0.08, 9, { color: 0xffffff });
    b.sphere('plastic', s * 0.325, 0.095, 0.53, 0.05, 0.06, 0.04, 7, { color: white ? 0x2a1408 : 0x123c9a });
    b.sphere('plastic', s * 0.33, 0.115, 0.565, 0.016, 0.016, 0.012, 4, { color: 0xffffff });
    b.push(s * 0.29, 0.19, 0.47, 0, 0, s * -0.3).sphere('plastic', 0, 0, 0, 0.125, 0.045, 0.1, 7, { color: shade }).pop();
    // Drooping ears with a coloured lining.
    b.push(s * 0.45, 0.12, 0.06, s * 0.3, 0, s * -0.42);
    b.sphere('plastic', s * 0.17, 0, 0, 0.24, 0.095, 0.06, 8, { color: hide }).sphere('plastic', s * 0.18, -0.01, 0.035, 0.17, 0.06, 0.04, 6, { color: white ? 0xf0a79a : c.main });
    b.pop();
    // Horns: ivory with dark tips, ribboned at the root.
    const H: V3[] = [[0.25, 0.36, 0.12], [0.46, 0.46, 0.13], [0.62, 0.62, 0.15], [0.66, 0.82, 0.18], [0.6, 1.0, 0.22]];
    const R = [0.085, 0.075, 0.06, 0.04, 0.012];
    horn(b, H.map(([x, y, z]): V3 => [x * s, y, z]), R);
    b.tube('plastic', [s * 0.27, 0.37, 0.12], [s * 0.36, 0.41, 0.125], 0.1, 9, { r1: 0.092, color: c.main, caps: true });
  }
  // Forehead emblem, tipped back with the skull.
  const em = (size: number) => (white ? heartShape(size) : starShape(size * 0.56));
  plaque(b, em(0.4), 0, 0.31, 0.5, 0.03, white ? 0xf6d9a8 : 0xe8edf6, { tilt: -0.62 });
  plaque(b, em(0.32), 0, 0.315, 0.515, 0.035, white ? 0xe01420 : 0x1f62e0, { tilt: -0.62 });
  // The telephone itself.
  b.box('metalPaint', 0, -0.3, -0.2, 0.3, 0.46, 0.14, { color: 0x1d5fae, bottom: true });
  b.box('metalPaint', 0.04, 0.02, -0.275, 0.17, 0.09, 0.02, { color: 0xcfe2c8 });
  for (let i = 0; i < 12; i++) b.box('metalPaint', -0.01 + (i % 3) * 0.045, -0.05 - Math.floor(i / 3) * 0.045, -0.278, 0.032, 0.03, 0.016, { color: 0xe9ecee });
  b.tube('plastic', [-0.1, -0.2, -0.3], [-0.1, 0.06, -0.3], 0.025, 7, { color: 0x15161a, caps: true });
  for (const y of [-0.2, 0.05]) b.sphere('plastic', -0.1, y, -0.3, 0.042, 0.035, 0.042, 7, { color: 0x15161a });
  b.pop();
}
