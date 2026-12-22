/** Small things that make a street lived-in. Everything here goes to the detail batch unless it shapes the skyline. */
import * as THREE from 'three';
import { TAU } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { Batcher, V3 } from '../../gfx/batcher';
import { bx, face, type Kit, plate, ringOf, rodPath, scaled, STEEL, strip, stripPath } from './kit';
import { shade } from './palette';

const CLOTH = [0xd7141a, 0x0f4fc4, 0xffc21c, 0xfffaf0, 0x1f9a5a, 0xff7a1c, 0x2ab0b8, 0xf28bb0, 0x7a3fa8, 0xfff0c0];
const LEAF = [0x2f8a3a, 0x3fa34a, 0x1f6b30, 0x5aa83c, 0x7fb03a];

/** Split AC condenser hanging on a wall, back at z. */
export function acUnit(k: Kit, x: number, y: number, z: number) {
  const b = k.det;
  bx(b, 'metalPaint', x - 0.42, x + 0.42, y, y + 0.56, z + 0.08, z + 0.38, 0xe9e6dc, 'flrtb');
  plate(b, 'metalPaint', 'dot', x - 0.1, y + 0.28, z + 0.38, 0.46, 0.46, 0.012, 0x3a3f44);
  for (const s of [-0.09, 0.09]) strip(b, 'metalPaint', x - 0.32, y + 0.28 + s, x + 0.12, y + 0.28 + s, z + 0.4, 0.008, 0xc9c6bc);
  for (let i = 0; i < 2; i++) face(b, 'metalPaint', x + 0.2, x + 0.37, y + 0.16 + i * 0.16, y + 0.22 + i * 0.16, z + 0.387, 0x9a988f);
  bx(b, 'metalPaint', x - 0.36, x + 0.36, y - 0.05, y, z, z + 0.34, 0x6a6660, 'fb');
  bx(b, 'rubber', x + 0.44, x + 0.48, y - 0.7, y + 0.2, z, z + 0.04, 0xffffff, 'fl');
}

const DISH = (() => {
  const g = new THREE.LatheGeometry([[0.02, 0], [0.26, 0.035], [0.5, 0.14]].map(([r, h]) => new THREE.Vector2(r, h)), 7);
  return g.rotateX(Math.PI / 2);
})();

/** Satellite dish on a short mast; `yaw` turns it, always tilted to the sky. */
export function dish(k: Kit, x: number, y: number, z: number, d: number, yaw: number) {
  const b = k.det, c = 0xe4e2da;
  b.tube('metalPaint', [x, y, z], [x, y + 0.55, z], 0.025, 3, { color: 0xb9b9b4 });
  scaled(b, 'fabric', DISH, x, y + 0.6, z, d, d, d, c, -0.75, yaw);
  const f: V3 = [x + Math.sin(yaw) * 0.42 * d * 0.73, y + 0.6 + 0.42 * d * 0.68, z + Math.cos(yaw) * 0.42 * d * 0.73];
  b.tube('metalPaint', [x, y + 0.45, z], f, 0.012, 3, { color: 0x9a9a95 });
  bx(b, 'metalPaint', f[0] - 0.05, f[0] + 0.05, f[1] - 0.05, f[1] + 0.05, f[2] - 0.05, f[2] + 0.05, 0x4a4a4a, 'flr');
}

/** "Fishbone" TV antenna. */
export function antenna(k: Kit, rng: Rng, x: number, y: number, z: number, h: number) {
  const b = k.det, a = rng.range(0, TAU), c = Math.cos(a), s = Math.sin(a), o = { color: 0xc4c6c8 };
  b.tube('metalPaint', [x, y, z], [x, y + h, z], 0.02, 3, o);
  b.tube('metalPaint', [x - c * 0.7, y + h - 0.1, z - s * 0.7], [x + c * 0.7, y + h - 0.1, z + s * 0.7], 0.012, 3, o);
  for (let i = 0; i < 3; i++) {
    const t = -0.6 + i * 0.55, w = 0.42 - i * 0.09;
    b.tube('metalPaint', [x + c * t - s * w, y + h - 0.09, z + s * t + c * w], [x + c * t + s * w, y + h - 0.09, z + s * t - c * w], 0.009, 3, o);
  }
}

/** The blue tank on every Brazilian roof, on a small masonry stand. */
export function tank(k: Kit, x: number, y: number, z: number, r: number, stand: number, color = 0x2f7fd0) {
  if (stand > 0) bx(k.base, 'brick', x - r * 0.85, x + r * 0.85, y, y + stand, z - r * 0.85, z + r * 0.85, 0xe8d2c4, 'flrkt', 'concrete', 0xffffff);
  const b = k.base, t = y + stand, h = r * 1.25;
  b.cyl('metalPaint', x, t, z, r * 0.82, r, h, 9, { color, caps: false });
  b.cyl('metalPaint', x, t + h - 0.03, z, r * 1.07, r * 0.12, r * 0.3, 9, { color: shade(color, 0.07), caps: false });
}

function shirt(b: Batcher, x: number, y: number, z: number, s: number, color: number, c: number, sn: number) {
  const p = (u: number, v: number): V3 => [x + u * s * c, y + v * s, z + u * s * sn];
  const o = { color };
  b.quad('fabric', p(-0.24, -0.72), p(0.24, -0.72), p(0.24, 0), p(-0.24, 0), o);
  b.triangle('fabric', p(-0.24, 0), p(-0.24, -0.24), p(-0.46, -0.2), o);
  b.triangle('fabric', p(0.24, 0), p(0.46, -0.2), p(0.24, -0.24), o);
}

/** Sagging line with washing between two points. */
export function clothesline(k: Kit, rng: Rng, a: V3, c: V3, density = 1) {
  const b = k.det;
  const dx = c[0] - a[0], dz = c[2] - a[2], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
  const at = (t: number): V3 => [a[0] + dx * t, a[1] + (c[1] - a[1]) * t - 0.55 * t * (1 - t), a[2] + dz * t];
  for (let i = 0; i < 4; i++) b.tube('fabric', at(i / 4), at((i + 1) / 4), 0.009, 3, { color: 0xffffff });
  for (let s = 0.35; s < l - 0.5; ) {
    const t = s / l, p = at(t);
    const kind = rng.next(), col = rng.pick(CLOTH);
    if (kind < 0.55) { shirt(b, p[0], p[1], p[2], rng.range(0.75, 1.05), col, ux, uz); s += rng.range(0.62, 0.95) / density; }
    else {
      const w = kind < 0.8 ? rng.range(0.5, 0.75) : rng.range(1, 1.5), h = kind < 0.8 ? rng.range(0.5, 0.95) : rng.range(1, 1.25), q = at(Math.min(1, (s + w) / l));
      const sw = rng.range(-0.05, 0.05);
      b.quad('fabric', [p[0] - uz * sw, p[1] - h, p[2] + ux * sw], [q[0] - uz * sw, q[1] - h, q[2] + ux * sw], [q[0], q[1], q[2]], p, { color: col });
      s += (w + rng.range(0.15, 0.4)) / density;
    }
  }
}

/** Potted plant: 0 sword leaves, 1 bushy, 2 broad leaves. */
export function plant(k: Kit, rng: Rng, x: number, y: number, z: number, s: number) {
  const b = k.det, pot = rng.pick([0xb5532c, 0xb5532c, 0xf0ede2, 0x2f7fb8, 0x3a3a3e, 0xe8b52c]);
  b.cyl('plastic', x, y, z, 0.12 * s, 0.17 * s, 0.26 * s, 6, { color: pot, caps: false });
  const t = y + 0.25 * s, kind = rng.int(0, 2), col = rng.pick(LEAF);
  if (kind === 1) {
    b.sphere('fabric', x, t + 0.24 * s, z, 0.27 * s, 0.28 * s, 0.27 * s, 5, { color: col });
    if (rng.chance(0.6)) for (let i = 0; i < 3; i++) plate(b, 'fabric', 'dot', x + rng.range(-0.2, 0.2) * s, t + rng.range(0.15, 0.45) * s, z + 0.22 * s, 0.11 * s, 0.11 * s, 0.05, rng.pick([0xff4f6a, 0xffc21c, 0xffffff]));
    return;
  }
  const n = kind ? 7 : 6, len = kind ? 0.55 : 0.75;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng.range(-0.3, 0.3), lean = kind ? rng.range(0.55, 0.95) : rng.range(0.1, 0.3), w = (kind ? 0.11 : 0.05) * s;
    const c = Math.cos(a), q = Math.sin(a), L = len * s * rng.range(0.75, 1.1);
    const mid: V3 = [x + c * L * lean * 0.55, t + L * 0.6, z + q * L * lean * 0.55];
    const tip: V3 = [x + c * L * lean, t + L * (kind ? 0.72 : 1), z + q * L * lean];
    const o = { color: shade(col, rng.range(-0.05, 0.08)) };
    const l: V3 = [mid[0] - q * w, mid[1], mid[2] + c * w], r: V3 = [mid[0] + q * w, mid[1], mid[2] - c * w];
    b.triangle('fabric', [x, t, z], r, l, o);
    b.triangle('fabric', l, r, tip, o);
  }
}

/** Hammock slung between two hooks, striped along its length. */
export function hammock(b: Batcher, a: V3, c: V3, sag: number, colors: [number, number]) {
  const dx = c[0] - a[0], dz = c[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
  const N = 6, wide = 0.42;
  const at = (i: number, s: number): V3 => {
    const t = i / N, f = Math.sin(t * Math.PI), w = s * (0.05 + wide * Math.sqrt(f));
    return [a[0] + dx * t + nx * w, a[1] + (c[1] - a[1]) * t - sag * f + Math.abs(s) * 0.22 * f, a[2] + dz * t + nz * w];
  };
  const bands = [-1, -0.45, 0, 0.45, 1];
  for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) b.quad('fabric', at(i, bands[j]), at(i + 1, bands[j]), at(i + 1, bands[j + 1]), at(i, bands[j + 1]), { color: colors[j % 2] });
  for (const s of [-1, 1]) for (let i = 1; i < N - 1; i++) b.triangle('fabric', at(i, s), at(i + 1, s), [(at(i, s)[0] + at(i + 1, s)[0]) / 2, at(i, s)[1] - 0.18, (at(i, s)[2] + at(i + 1, s)[2]) / 2], { color: 0xfff6e6 });
}

/** Lantern beside a door. */
export function lamp(k: Kit, x: number, y: number, z: number) {
  const b = k.det;
  bx(b, 'lampGlow', x - 0.06, x + 0.06, y - 0.02, y + 0.17, z + 0.06, z + 0.18, 0xffffff, 'flrb');
  bx(b, 'metalPaint', x - 0.085, x + 0.085, y + 0.165, y + 0.2, z, z + 0.205, 0x2a2a2e, 'flrt');
}

/** Electricity meter with its conduit running to the eaves. */
export function meter(k: Kit, x: number, y: number, z: number, top: number) {
  const b = k.det;
  bx(b, 'metalPaint', x - 0.16, x + 0.16, y, y + 0.46, z, z + 0.14, 0xb9bcb8, 'flrt');
  face(b, 'metalPaint', x - 0.1, x + 0.1, y + 0.18, y + 0.38, z + 0.155, 0x2c3a40);
  strip(b, 'metalPaint', x, y + 0.46, x, top, z + 0.04, 0.025, 0x9a9d9a);
}

export function downpipe(k: Kit, x: number, y0: number, y1: number, z: number, color: number) {
  bx(k.det, 'metalPaint', x - 0.04, x + 0.04, y0, y1, z, z + 0.08, color, 'flr');
  for (const y of [y0 + 0.5, y1 - 0.5]) face(k.det, 'metalPaint', x - 0.06, x + 0.06, y, y + 0.05, z + 0.095, shade(color, -0.12));
}

/** The white plastic chair of every Brazilian pavement. */
export function chair(k: Kit, x: number, y: number, z: number, yaw: number, color: number) {
  k.push(x, y, z, yaw);
  const b = k.det, m = 'plastic' as const;
  bx(b, m, -0.24, 0.24, 0.4, 0.44, -0.22, 0.24, color, 'flrt');
  bx(b, m, -0.22, 0.22, 0.44, 0.86, -0.24, -0.2, color, 'fkt');
  for (const s of [-1, 1]) {
    bx(b, m, s * 0.24 - 0.025, s * 0.24 + 0.025, 0.62, 0.65, -0.22, 0.2, color, 'ft');
    for (const q of [-0.2, 0.2]) bx(b, m, s * 0.22 - 0.02, s * 0.22 + 0.02, 0, q > 0 ? 0.62 : 0.44, q - 0.02, q + 0.02, color, s > 0 ? 'fr' : 'fl');
  }
  k.pop();
}

export function table(k: Kit, x: number, y: number, z: number, color: number) {
  const b = k.det;
  bx(b, 'plastic', x - 0.36, x + 0.36, y + 0.7, y + 0.74, z - 0.36, z + 0.36, color, 'flrt');
  for (const s of [-1, 1]) for (const q of [-1, 1]) bx(b, 'plastic', x + s * 0.3 - 0.02, x + s * 0.3 + 0.02, y, y + 0.7, z + q * 0.3 - 0.02, z + q * 0.3 + 0.02, color, s > 0 ? 'fr' : 'fl');
}

/** Bicycle leaning along local x, wheels on y. */
export function bike(k: Kit, x: number, y: number, z: number, color: number, tilt = 0.12) {
  const b = k.det;
  b.push(x, y, z, 0, -tilt);
  for (const s of [-0.52, 0.52]) {
    rodPath(b, 'rubber', ringOf(s, 0.33, 0.31, 9), 0, 0.022, 0.03, 0xffffff, true);
    for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; stripPath(b, 'metalPaint', [[s - Math.cos(a) * 0.3, 0.33 - Math.sin(a) * 0.3], [s + Math.cos(a) * 0.3, 0.33 + Math.sin(a) * 0.3]], 0.01, 0.006, STEEL); }
  }
  const o = 0.03;
  rodPath(b, 'metalPaint', [[-0.52, 0.33], [-0.05, 0.3], [0.38, 0.78], [-0.16, 0.74], [-0.05, 0.3]], o, 0.02, 0.03, color);
  rodPath(b, 'metalPaint', [[-0.52, 0.33], [-0.18, 0.8]], o, 0.017, 0.03, color);
  rodPath(b, 'metalPaint', [[0.52, 0.33], [0.36, 0.92], [0.46, 0.98]], o, 0.018, 0.03, color);
  bx(b, 'rubber', -0.3, -0.06, 0.8, 0.86, -0.05, 0.07, 0xffffff, 'flrt');
  b.pop();
}

/** Drooping service cable from a facade to a utility pole. Points in the current local frame. */
export function cable(b: Batcher, a: V3, c: V3, sag: number, n = 4) {
  let p = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const q: V3 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t];
    b.tube('rubber', p, q, 0.013, 3);
    p = q;
  }
}

/** Fretwork fringe under an eave. */
export function fringe(b: Batcher, x0: number, x1: number, y: number, z: number, h: number, color: number, kind: number) {
  const n = Math.max(3, Math.round((x1 - x0) / (kind === 1 ? 0.3 : 0.2))), s = (x1 - x0) / n;
  bx(b, 'woodPainted', x0, x1, y - h * 0.35, y + 0.03, z - 0.025, z + 0.012, color, 'fkb');
  for (let i = 0; i < n; i++) {
    const a = x0 + i * s, t = y - h * 0.35;
    if (kind === 1) {
      b.quad('woodPainted', [a + s * 0.12, t - h * 0.4, z], [a + s * 0.88, t - h * 0.4, z], [a + s, t, z], [a, t, z], { color });
      b.triangle('woodPainted', [a + s * 0.12, t - h * 0.4, z], [a + s / 2, t - h * 0.65, z], [a + s * 0.88, t - h * 0.4, z], { color });
    } else b.triangle('woodPainted', [a, t, z], [a + s / 2, t - h * 0.65, z], [a + s, t, z], { color });
  }
}

/** Open steps up to a door, protruding from z towards the street, with a matching collider. */
export function steps(k: Kit, x: number, w: number, y0: number, y1: number, z: number, color = 0xffffff) {
  const n = Math.max(1, Math.ceil((y1 - y0) / 0.19)), rise = (y1 - y0) / n, run = 0.28;
  for (let i = 0; i < n; i++) {
    const zf = z + (n - i) * run;
    bx(k.base, 'concrete', x - w / 2, x + w / 2, i ? y0 + i * rise : y0 - 0.6, y0 + (i + 1) * rise, z, zf, color, 'flrt');
  }
  if (y1 - y0 > 0.1) k.solid(x, y0 - 0.3, z + (n * run) / 2, w, 0.3 + (y1 - y0) * 0.6, n * run);
}
