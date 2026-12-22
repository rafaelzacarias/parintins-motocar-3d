/** Small things: street furniture, plants, market produce, port clutter. Authored on the ground at the local origin. */
import * as THREE from 'three';
import { TAU } from '../../../core/math';
import { hash, Rng } from '../../../core/rng';
import { Batcher, type V3 } from '../../../gfx/batcher';
import type { MatName } from '../../../gfx/materials';
import { ball, leaf, loft, pipe, sagging, shade } from './kit';
import type { Site } from './site';
import type { SignKey } from './signs';

export const C = {
  red: 0xd7141a, blue: 0x0f4fc4, gold: 0xffc21c, forest: 0x1f7a3a, white: 0xfff6e6, cream: 0xf6e7c8, iron: 0x2c4a3e, black: 0x23211f,
  teal: 0x1f8a78, orange: 0xf07a1a, pink: 0xf0609a, sky: 0x52b4e0, lilac: 0x9a6ad0, lime: 0x9ed23a, wood: 0xc9a27a, darkWood: 0x8a6848,
};
/** Cordage shares the cloth batch: at finger thickness nobody can tell, and it saves a draw call everywhere. */
export const ROPE: MatName = 'fabric';
export const VIVID = [C.red, C.blue, C.gold, C.teal, C.orange, C.pink, C.sky, C.lilac, C.lime, C.forest];

// ---------------------------------------------------------------- street furniture

/** Cast-iron lamp post with one or three globes. */
export function lampPost(s: Site, x: number, z: number, o: { y?: number; h?: number; arms?: number; rot?: number; color?: number; power?: number; radius?: number } = {}) {
  const y = o.y ?? 0, h = o.h ?? 4.2, color = o.color ?? C.iron, arms = o.arms ?? 3;
  s.in(x, y, z, o.rot ?? 0, () => {
    const b = s.fine;
    b.lathe('metalPaint', 0, 0, 0, [[0.24, 0], [0.24, 0.14], [0.17, 0.2], [0.15, 0.5], [0.19, 0.56], [0.1, 0.72], [0.075, 1], [0.06, h - 0.45], [0.1, h - 0.38], [0.055, h - 0.25], [0.055, h]], 8, { color });
    const globe = (gx: number, gy: number, r: number) => {
      b.lathe('metalPaint', gx, gy - r * 1.25, 0, [[0.03, 0], [r * 0.75, r * 0.2], [r * 0.6, r * 0.42]], 8, { color });
      bulb(s, b, gx, gy, 0, r, r * 9.5);
      b.lathe('metalPaint', gx, gy + r * 0.86, 0, [[r * 0.5, 0], [r * 0.2, r * 0.3], [0, r * 0.7]], 6, { color });
    };
    globe(0, h + 0.26, 0.2);
    if (arms > 1) for (const k of [-1, 1]) {
      pipe(b, 'metalPaint', [[0, h - 0.55, 0], [k * 0.25, h - 0.72, 0], [k * 0.52, h - 0.5, 0], [k * 0.55, h - 0.28, 0]], 0.028, 5, { color });
      globe(k * 0.55, h - 0.04, 0.165);
    }
    s.lamp(0, h + 0.1, 0, o.radius ?? 13, 0xffbf73, o.power ?? 1.25);
    s.post(0, 0, 0, 0.16, h, { surface: 'metal', tag: 'pole' });
  });
}

/** Slatted praça bench. */
export function bench(s: Site, x: number, z: number, rot: number, o: { y?: number; color?: number; w?: number } = {}) {
  const w = o.w ?? 1.8, col = o.color ?? C.wood;
  s.in(x, o.y ?? 0, z, rot, () => {
    const b = s.fine;
    for (const k of [-1, 1]) {
      const X = k * (w / 2 - 0.18);
      pipe(b, 'metalPaint', [[X, 0, 0.24], [X, 0.4, 0.2], [X, 0.42, -0.18], [X, 0.88, -0.32]], 0.03, 4, { color: C.iron });
      pipe(b, 'metalPaint', [[X, 0.42, -0.16], [X, 0, -0.26]], 0.03, 4, { color: C.iron });
      pipe(b, 'metalPaint', [[X, 0.42, 0.2], [X, 0.64, 0.16], [X, 0.64, -0.22]], 0.022, 4, { color: C.iron });
    }
    for (let i = 0; i < 4; i++) b.box('woodPainted', 0, 0.43, 0.19 - i * 0.115, w, 0.035, 0.095, { color: shade(col, 1 - (i % 2) * 0.07) });
    for (let i = 0; i < 3; i++) {
      b.push(0, 0.55 + i * 0.125, -0.215 - i * 0.04, 0, -0.3);
      b.box('woodPainted', 0, 0, 0, w, 0.1, 0.03, { color: shade(col, 1 - (i % 2) * 0.07), bottom: true });
      b.pop();
    }
    s.solid(0, 0, -0.03, w, 0.72, 0.52, { surface: 'wood' });
  });
}

/** Clipped hedge with a slightly lumpy profile. */
export function hedge(s: Site, x0: number, z0: number, x1: number, z1: number, o: { y?: number; h?: number; w?: number; color?: number; solid?: boolean } = {}) {
  const len = Math.hypot(x1 - x0, z1 - z0), h = o.h ?? 0.62, w = o.w ?? 0.6, col = o.color ?? 0x7da24a;
  s.in((x0 + x1) / 2, o.y ?? 0, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), () => {
    const n = Math.max(2, Math.round(len / 0.7));
    const prof: [number, number][] = [[0.5, 0], [0.54, 0.5], [0.42, 0.93], [0, 1.03], [-0.42, 0.93], [-0.54, 0.5], [-0.5, 0]];
    const rows = prof.map(([px, py], j) => Array.from({ length: n + 1 }, (_, i): V3 => {
      const e = i === 0 || i === n ? 0.7 : 1;
      const k = 0.9 + 0.2 * hash(x0 + i * 1.7, z0 + j * 3.1);
      return [px * w * k * e, py * h * (0.94 + 0.12 * hash(z1 + i * 2.3, j)) * (e < 1 ? 0.86 : 1), -len / 2 + (len * i) / n + (e < 1 ? (i ? -0.06 : 0.06) : 0)];
    }));
    loft(s.main, 'grass', rows, { color: (j) => shade(col, [0.55, 0.85, 1.12, 1.12, 0.85, 0.55][j]), flip: true });
    for (const k of [-1, 1]) {
      const i = k > 0 ? n : 0;
      const ring = rows.map((r) => r[i]);
      for (let j = 0; j < 3; j++) {
        const [p, q, r2, t] = [ring[j], ring[j + 1], ring[5 - j], ring[6 - j]];
        if (k > 0) s.main.quad('grass', t, p, q, r2, { color: shade(col, 0.8) });
        else s.main.quad('grass', p, t, r2, q, { color: shade(col, 0.8) });
      }
    }
    if (o.solid !== false) s.solid(0, 0, 0, w, h, len, { surface: 'grass', tag: 'hedge' });
  });
}

/** Arching strap leaves; the workhorse of every tropical bed. */
export function tuft(b: Batcher, x: number, y: number, z: number, n: number, len: number, color: number, rng: Rng, o: { width?: number; tip?: number; droop?: number } = {}) {
  const a0 = rng.next() * TAU, w = o.width ?? 0.05;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU + rng.range(-0.25, 0.25), L = len * rng.range(0.75, 1.1), e = rng.range(0.35, 0.75);
    const c = Math.cos(a), k = Math.sin(a);
    const p1 = [x + c * L * e * 0.45, y + L * 0.72, z + k * L * e * 0.45], p2 = [x + c * L * e, y + L * (0.95 - (o.droop ?? 0.35)), z + k * L * e];
    const s = (p: number[], q: number): V3 => [p[0] - k * w * q, p[1], p[2] + c * w * q];
    leaf(b, 'matte', [x - k * w * 0.4, y, z + c * w * 0.4], [x + k * w * 0.4, y, z - c * w * 0.4], s(p1, -1), s(p1, 1), shade(color, 0.62), color);
    leaf(b, 'matte', s(p1, 1), s(p1, -1), s(p2, -0.12), s(p2, 0.12), color, o.tip ?? shade(color, 1.2));
  }
}

/** Five-sided blossom facing along (nx, ny, nz). */
function blossom(b: Batcher, cx: number, cy: number, cz: number, nx: number, ny: number, nz: number, k: number, color: number) {
  const l = Math.hypot(nz, nx), ux = l > 0.01 ? -nz / l : 1, uz = l > 0.01 ? nx / l : 0;
  const wx = ny * uz, wy = nz * ux - nx * uz, wz = -ny * ux;
  const at = (i: number): V3 => {
    const c = Math.cos((i / 5) * TAU) * k, s = Math.sin((i / 5) * TAU) * k;
    return [cx + ux * c + wx * s, cy + wy * s, cz + uz * c + wz * s];
  };
  const eye: V3 = [cx - nx * k * 0.2, cy - ny * k * 0.2, cz - nz * k * 0.2];
  for (let i = 0; i < 5; i++) b.triangle('matte', at(i), at(i + 1), eye, { color });
}

/** Low mound of flowers for pots and accents. */
export function flowers(b: Batcher, x: number, y: number, z: number, r: number, petal: number, rng: Rng, n = 7) {
  ball(b, 'matte', x, y, z, r, shade(0x3f7a30, rng.range(0.8, 1.15)), 0, 0.72);
  for (let i = 0; i < n; i++) {
    const a = (i * 2.4 + rng.range(-0.3, 0.3)), p = 0.15 + 1.05 * Math.sqrt((i + 0.4) / n);
    const nx = Math.cos(a) * Math.sin(p), ny = Math.cos(p), nz = Math.sin(a) * Math.sin(p);
    blossom(b, x + nx * r * 1.04, y + ny * r * 0.76, z + nz * r * 1.04, nx, ny, nz, r * rng.range(0.2, 0.3), shade(petal, rng.range(0.88, 1.12)));
  }
}

/** Mixes two sRGB hex colours channel by channel. */
const mix = (p: number, q: number, t: number) => [16, 8, 0].reduce((c, k) => c | (Math.round(((p >> k) & 255) * (1 - t) + ((q >> k) & 255) * t) << k), 0);

/** Ribbon of bedding plants in waves of colour. The foliage is tinted too, so the bed still reads as flowers from afar. */
export function flowerBand(b: Batcher, x0: number, z0: number, x1: number, z1: number, y: number, pal: number[], rng: Rng, w = 0.62) {
  const len = Math.hypot(x1 - x0, z1 - z0), waves = Math.max(1, Math.round(len / 2.6)), n = waves * 3;
  const dx = (x1 - x0) / len, dz = (z1 - z0) / len;
  const prof: [number, number][] = [[-0.5, 0], [-0.34, 0.2], [0, 0.29], [0.34, 0.2], [0.5, 0]];
  const top = Array.from({ length: n + 1 }, () => [rng.range(0.82, 1.15), rng.range(-0.07, 0.07)]);
  const at = (i: number, q: number, h: number): V3 => {
    const [k, o] = top[i], t = (len * i) / n, e = (q * k + o) * w;
    return [x0 + dx * t - dz * e, y + h * k, z0 + dz * t + dx * e];
  };
  for (let q = 0; q < waves; q++) {
    const petal = pal[q % pal.length];
    loft(b, 'matte', prof.map(([u, h]) => [0, 1, 2, 3].map((i) => at(q * 3 + i, u, h))), { color: (j) => (j === 0 || j === 3 ? 0x2d5a24 : mix(0x477f34, petal, 0.28)), flip: true });
  }
  // Blossoms sit on the actual surface, a finger above the leaves.
  const lift = (u: number) => (Math.abs(u) < 0.34 ? 0.29 - (Math.abs(u) / 0.34) * 0.09 : 0.2 * (1 - (Math.abs(u) - 0.34) / 0.16));
  for (let i = 0; i < len * 7; i++) {
    const f = rng.next() * n, c = Math.min(n - 1, Math.floor(f)), r = f - c, u = rng.range(-0.42, 0.42);
    const p = at(c, u, lift(u)), q = at(c + 1, u, lift(u));
    const nx = -dz * u * 1.1 + rng.range(-0.2, 0.2), nz = dx * u * 1.1 + rng.range(-0.2, 0.2), l = Math.hypot(nx, 1, nz), up = 0.045;
    blossom(b, p[0] + (q[0] - p[0]) * r + (nx / l) * up, p[1] + (q[1] - p[1]) * r + up / l, p[2] + (q[2] - p[2]) * r + (nz / l) * up, nx / l, 1 / l, nz / l, rng.range(0.065, 0.1), shade(pal[Math.floor(c / 3) % pal.length], rng.range(0.88, 1.1)));
  }
}

/** Imperial palm: smooth grey column, green crownshaft, a fountain of fronds. */
export function royalPalm(s: Site, x: number, z: number, h: number, rng: Rng, y = 0) {
  s.in(x, y, z, rng.next() * TAU, () => {
    const b = s.main;
    b.lathe('concrete', 0, 0, 0, [[0.4, 0], [0.36, 0.3], [0.27, 1.2], [0.25, h * 0.4], [0.28, h * 0.6], [0.21, h * 0.86]], 9, { color: 0xcdc4b2 });
    b.lathe('matte', 0, h * 0.86, 0, [[0.21, 0], [0.25, h * 0.03], [0.15, h * 0.14]], 9, { color: 0x6f9c3c });
    const top = h;
    const N = 15;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + rng.range(-0.15, 0.15), lift = [0.95, 0.35, -0.1][i % 3] + rng.range(-0.1, 0.1), L = rng.range(2.9, 3.6);
      frond(b, top - 0.1, a, L, lift, shade(0x4f8a34, rng.range(0.82, 1.15)));
    }
    s.post(0, 0, 0, 0.36, h * 0.9, { surface: 'wood' });
  });
}

/** Pinnate leaf folded along its rib, with a serrated edge. */
export function frond(b: Batcher, y: number, a: number, L: number, lift: number, color: number) {
  const c = Math.cos(a), k = Math.sin(a), n = 6;
  const rib = (t: number): V3 => {
    const d = L * t * (1 - 0.12 * t * (1 - lift));
    return [c * d, y + L * (lift * t - 0.62 * t * t), k * d];
  };
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, p = rib(t0), q = rib(t1);
    const w = (t: number) => 0.62 * Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.88)) + 0.02;
    for (const sd of [-1, 1]) {
      const at = (o: V3, wd: number, fwd: number): V3 => [o[0] - k * sd * wd + c * fwd, o[1] - wd * 0.55, o[2] + c * sd * wd + k * fwd];
      const e0 = at(p, w(t0) * 1.05, 0.28), e1 = at(q, w(t1) * 0.62, 0.02);
      if (sd > 0) leaf(b, 'matte', q, p, e0, e1, shade(color, 0.78), color);
      else leaf(b, 'matte', p, q, e1, e0, shade(color, 0.78), color);
    }
  }
}

/** String of pennants. */
export function bunting(b: Batcher, a: V3, c: V3, sag: number, colors: number[], step = 0.42) {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const n = Math.max(3, Math.round(len / step));
  const p = sagging(a, c, sag, n);
  pipe(b, ROPE, p.filter((_, i) => i % 2 === 0 || i === n), 0.012, 3, { color: 0xe8dcc0 });
  for (let i = 0; i < n; i++) {
    const [q, r] = [p[i], p[i + 1]];
    const m: V3 = [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2 - step * 0.85, (q[2] + r[2]) / 2];
    const t = 0.12, u: V3 = [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t, q[2] + (r[2] - q[2]) * t], w: V3 = [q[0] + (r[0] - q[0]) * (1 - t), q[1] + (r[1] - q[1]) * (1 - t), q[2] + (r[2] - q[2]) * (1 - t)];
    b.quad('flag', w, u, [m[0] - 0.01, m[1], m[2]], [m[0] + 0.01, m[1], m[2]], { color: colors[i % colors.length], uv: [0, 0, 0.3, 1] });
  }
}

/**
 * Cloth emblem in the flag batch. Points are (fly 0..1, height 0..1); `at` places them. The fly coordinate drives the
 * flutter, so every layer must carry it exactly or the emblem tears away from its field.
 */
export function flagPatch(b: Batcher, pts: [number, number][], at: (u: number, v: number) => V3, color: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([u, v]) => at(u, v)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(pts.flatMap(([u, v]) => [v * 0.4, u]), 2));
  g.setIndex(Array.from({ length: pts.length - 2 }, (_, i) => [0, i + 1, i + 2]).flat());
  g.computeVertexNormals();
  b.add('flag', g, undefined, { color });
}

/** Lit globe with its halo. */
export function bulb(s: Site, b: Batcher, x: number, y: number, z: number, r: number, halo = r * 9, color = 0xffc98a, detail: 0 | 1 = 1) {
  ball(b, 'lampGlow', x, y, z, r, 0xffffff, detail);
  s.halo(x, y, z, halo, color);
}

/** Row of warm bulbs on a wire. */
export function bulbs(s: Site, a: V3, c: V3, sag: number, step = 0.8) {
  const b = s.fine;
  const n = Math.max(2, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) / step));
  const p = sagging(a, c, sag, n);
  pipe(b, ROPE, p, 0.01, 3, { color: 0x3a3a3a });
  for (let i = 1; i < n; i++) bulb(s, b, p[i][0], p[i][1] - 0.07, p[i][2], 0.06, 0.75, 0xffbf7a, 0);
}

// ---------------------------------------------------------------- market

/** Fish lying on its side, head towards +x. */
export function fish(b: Batcher, x: number, y: number, z: number, L: number, rot: number, back: number, belly: number, tail = back, fat = 1) {
  stamp(b, `fish${L.toFixed(2)}${back}`, x, y, z, rot, (t) => carcass(t, L, back, belly, tail, fat));
}

function carcass(b: Batcher, L: number, back: number, belly: number, tail: number, fat: number) {
  const st: [number, number][] = [[0.5, 0.05], [0.4, 0.55], [0.2, 0.95], [-0.05, 1], [-0.28, 0.6], [-0.4, 0.26]];
  const H = L * 0.19 * fat, T = L * 0.075;
  // Rows run around the body: dorsal line on -z, belly on +z.
  const arc: [number, number][] = [[-1, 0.02], [-0.72, 0.7], [-0.1, 1], [0.55, 0.75], [1, 0.02]];
  const rows = arc.map(([zz, yy]) => st.map(([sx, k]): V3 => [sx * L, yy * T * (0.35 + 0.65 * k) * 2, zz * H * k]));
  loft(b, 'metalPaint', rows, { color: (j) => [back, shade(back, 1.12), belly, shade(belly, 1.05)][j] });
  leaf(b, 'metalPaint', [-0.38 * L, T * 0.6, H * 0.18], [-0.38 * L, T * 0.6, -H * 0.18], [-0.56 * L, T * 0.3, -H * 0.8], [-0.56 * L, T * 0.3, H * 0.8], tail);
  leaf(b, 'metalPaint', [0.12 * L, T * 0.7, -H * 0.86], [-0.2 * L, T * 0.7, -H * 0.72], [-0.2 * L, T * 0.5, -H * 1.25], [0.02 * L, T * 0.5, -H * 1.4], shade(back, 0.8));
  ball(b, 'metalPaint', 0.4 * L, T * 1.25, -H * 0.12, L * 0.022, 0x141414);
}

/** back, belly, tail, length, girth */
export const FISH: [number, number, number, number, number][] = [
  [0x4a5238, 0xe8a04a, 0x3a3a2c, 0.62, 1.35], // tambaqui
  [0xb9c3c4, 0xf2f2e6, 0xf0a020, 0.36, 1.1], // jaraqui
  [0x8a9a2e, 0xf2d060, 0xe0762a, 0.5, 1.05], // tucunaré
  [0x5a5f56, 0xc4c0b0, 0xc22a22, 1.25, 0.8], // pirarucu
  [0x7d868c, 0xe6e8e4, 0x5a6064, 0.42, 0.9], // curimatã
];

/** Crate of ice with a layer of fish on it. */
export function fishCrate(b: Batcher, x: number, y: number, z: number, rot: number, kind: number, rng: Rng, color = 0x2f86d0) {
  b.push(x, y, z, rot);
  const w = 0.98, d = 0.62, h = 0.32;
  for (const [cx, cz, cw, cd] of [[0, d / 2, w, 0.04], [0, -d / 2, w, 0.04], [w / 2, 0, 0.04, d], [-w / 2, 0, 0.04, d]]) {
    b.box('plastic', cx, 0, cz, cw, h, cd, { color });
    b.box('plastic', cx, h - 0.05, cz, cw + 0.03, 0.05, cd + 0.03, { color: shade(color, 1.18) });
  }
  ice(b, 0, h * 0.62, 0, w - 0.06, d - 0.06, rng);
  const f = FISH[kind];
  const n = f[3] > 0.9 ? 2 : Math.round(d / (f[3] * 0.24 * f[4]) - 0.5);
  for (let i = 0; i < n; i++) fish(b, rng.range(-0.06, 0.06), h * 0.72 + rng.range(0, 0.03), -d / 2 + ((i + 0.5) * d) / n, f[3], rng.range(-0.12, 0.12) + (rng.chance(0.4) ? Math.PI : 0), f[0], f[1], f[2], f[4]);
  b.pop();
}

/** Bumpy sheet of crushed ice. */
export function ice(b: Batcher, x: number, y: number, z: number, w: number, d: number, rng: Rng) {
  const nx = Math.max(3, Math.round(w / 0.16)), nz = Math.max(3, Math.round(d / 0.16));
  const rows = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i): V3 => [x - w / 2 + (w * i) / nx, y + rng.range(-0.025, 0.045), z + d / 2 - (d * j) / nz]));
  loft(b, 'plastic', rows, { color: 0xe4f6ff });
}

export type Fruit = 'laranja' | 'cupuacu' | 'tucuma' | 'melancia' | 'limao' | 'manga' | 'tomate' | 'graviola';
const FRUIT: Record<Fruit, [r: number, color: number, vary: number, sy: number]> = {
  laranja: [0.055, 0xf28a1a, 0.12, 1], cupuacu: [0.095, 0x7a4c2a, 0.12, 0.82], tucuma: [0.035, 0xe8a51c, 0.2, 1.1], melancia: [0.17, 0x2f7a34, 0.15, 0.85],
  limao: [0.04, 0x8cc63a, 0.15, 1], manga: [0.07, 0xe8702a, 0.25, 0.85], tomate: [0.05, 0xd42a1c, 0.12, 0.85], graviola: [0.1, 0x5f9a3a, 0.12, 1.2],
};

/** Greengrocer's pyramid. */
export function fruitPile(b: Batcher, x: number, y: number, z: number, w: number, d: number, kind: Fruit, rng: Rng, layers = 4) {
  const [r, color, vary, sy] = FRUIT[kind];
  const p = r * 1.86;
  for (let k = 0; k < layers; k++) {
    const nx = Math.floor(w / p) - k, nz = Math.floor(d / p) - k;
    if (nx < 1 || nz < 1) break;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      // Only the visible shell: buried fruit would be wasted triangles.
      if (k < layers - 1 && i > 0 && j > 0 && i < nx - 1 && j < nz - 1 && k + 1 < Math.min(nx, nz)) continue;
      ball(b, 'plastic', x + (i - (nx - 1) / 2) * p + rng.range(-0.1, 0.1) * r, y + r * sy + k * r * 1.45 * sy, z + (j - (nz - 1) / 2) * p + rng.range(-0.1, 0.1) * r, r, shade(color, rng.range(1 - vary, 1 + vary)), 0, sy);
    }
  }
}

const stamps = new Map<string, Map<MatName, THREE.BufferGeometry>>();
const place = new THREE.Matrix4();

/** Draws `make` once at the origin and stamps copies of it afterwards. */
function stamp(b: Batcher, key: string, x: number, y: number, z: number, rot: number, make: (b: Batcher) => void) {
  let g = stamps.get(key);
  if (!g) {
    const t = new Batcher(0);
    make(t);
    stamps.set(key, (g = t.geometries()));
  }
  place.makeRotationY(rot).setPosition(x, y, z);
  for (const [m, geo] of g) b.add(m, geo, place);
}

/** Whole stem of bananas hanging from (x, y, z). Lengths snap to 10 cm so stems can be shared. */
export function bananas(b: Batcher, x: number, y: number, z: number, L: number, rng: Rng, ripe = 0.7) {
  const l = Math.round(L * 10) / 10, green = rng.next() > ripe, v = rng.int(0, 1);
  stamp(b, `stem${l}${green}${v}`, x, y, z, rng.next() * TAU, (t) => stem(t, 0, 0, 0, l, new Rng(v + 5), green));
}

/** Tight upturned hands spiralling down the stalk. */
function stem(b: Batcher, x: number, y: number, z: number, L: number, rng: Rng, green: boolean) {
  pipe(b, 'plastic', [[x, y, z], [x + 0.01, y - L * 0.5, z], [x, y - L, z]], (t) => 0.035 - 0.015 * t, 4, { color: 0x8a8a3c });
  const tiers = Math.max(4, Math.round((L - 0.2) / 0.115));
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1), yy = y - 0.2 - k * (L - 0.3), R = 0.17 - 0.055 * k, n = t < tiers - 2 ? 7 : 6;
    const col = shade(green ? 0x9fb436 : 0xf4c62a, rng.range(0.9, 1.06) * (1 - 0.12 * (t % 2)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + t * 0.47 + rng.range(-0.08, 0.08), c = Math.cos(a), s = Math.sin(a);
      pipe(b, 'plastic', [[x + c * 0.04, yy, z + s * 0.04], [x + c * R * 0.86, yy + 0.02, z + s * R * 0.86], [x + c * R * 1.08, yy + 0.15, z + s * R * 1.08]], (q) => (q < 0.3 ? 0.028 : q > 0.9 ? 0.013 : 0.043), 4, { color: col });
    }
  }
  ball(b, 'plastic', x, y - L - 0.05, z, 0.055, 0x7a2440, 0, 1.6);
}

/** Open sack with a heap of flour, beans or açaí. */
export function sack(b: Batcher, x: number, y: number, z: number, r: number, heap: number, rng: Rng, cloth = 0xe4d3ae) {
  const h = r * 1.9;
  b.lathe('fabric', x, y, z, [[r * 0.72, 0], [r * 1.02, h * 0.14], [r * 1.06, h * 0.5], [r * 0.9, h * 0.86], [r * 1.02, h * 0.98], [r * 0.98, h * 1.05], [r * 0.82, h * 0.96]], 10, { color: shade(cloth, rng.range(0.9, 1.05)), rotY: rng.next() });
  b.lathe('matte', x, y + h * 0.93, z, [[r * 0.86, 0], [r * 0.5, r * 0.3], [0, r * 0.52]], 9, { color: heap });
}

/** Tied sacks thrown on a pile. */
export function sackPile(b: Batcher, x: number, y: number, z: number, nx: number, nz: number, layers: number, rng: Rng, color = 0xe8dcc0) {
  for (let k = 0; k < layers; k++) for (let i = 0; i < nx - k * 0.5; i++) for (let j = 0; j < nz; j++) {
    const X = x + (i - (nx - 1 - k * 0.5) / 2) * 0.62, Z = z + (j - (nz - 1) / 2) * 0.95;
    b.push(X, y + k * 0.24 + 0.13, Z, rng.range(-0.1, 0.1));
    b.sphere('fabric', 0, 0, 0, 0.32, 0.15, 0.49, 8, { color: shade(color, rng.range(0.86, 1.06)) });
    b.pop();
  }
}

/** Bottles of pepper, tucupi and honey. */
export function bottles(b: Batcher, x: number, y: number, z: number, n: number, step: number, rng: Rng, alongZ = false) {
  const col = [0xd8281c, 0xf0b41c, 0xe06a16, 0x7da32c, 0xf4d85a, 0x8a2a14];
  for (let i = 0; i < n; i++) {
    const c = rng.pick(col), h = rng.range(0.2, 0.27), q = (i - (n - 1) / 2) * step;
    const [X, Z] = alongZ ? [x, z + q] : [x + q, z];
    b.lathe('plastic', X, y, Z, [[0.036, 0], [0.036, h * 0.62], [0.014, h * 0.8], [0.014, h]], 6, { color: c });
    b.cyl('plastic', X, y + h, Z, 0.017, 0.017, 0.025, 6, { color: rng.pick([C.white, C.red, C.blue]) });
  }
}

/** Slatted wooden crate: boards standing proud of a dark core. */
export function crate(b: Batcher, x: number, y: number, z: number, rot: number, w = 0.6, h = 0.34, d = 0.42, color = C.wood) {
  b.push(x, y, z, rot);
  b.box('woodPlank', 0, 0, 0, w - 0.03, h * 0.45, d - 0.03, { color: shade(color, 0.42) });
  for (let f = 0; f < 4; f++) {
    const [lw, off] = f % 2 ? [d, w / 2] : [w, d / 2];
    b.push(0, 0, 0, (f * Math.PI) / 2);
    for (let i = 0; i < 3; i++) {
      const y0 = 0.015 + (i * h) / 3, y1 = y0 + h / 3 - 0.03, col = shade(color, 0.88 + 0.08 * ((i + f) % 3));
      b.quad('woodPlank', [-lw / 2, y0, off], [lw / 2, y0, off], [lw / 2, y1, off], [-lw / 2, y1, off], { color: col });
      b.quad('woodPlank', [lw / 2, y0, off - 0.015], [-lw / 2, y0, off - 0.015], [-lw / 2, y1, off - 0.015], [lw / 2, y1, off - 0.015], { color: shade(col, 0.7) });
    }
    b.quad('woodPlank', [-lw / 2, 0, off + 0.004], [-lw / 2 + 0.05, 0, off + 0.004], [-lw / 2 + 0.05, h, off + 0.004], [-lw / 2, h, off + 0.004], { color: shade(color, 0.75) });
    b.quad('woodPlank', [lw / 2 - 0.05, 0, off + 0.004], [lw / 2, 0, off + 0.004], [lw / 2, h, off + 0.004], [lw / 2 - 0.05, h, off + 0.004], { color: shade(color, 0.75) });
    b.pop();
  }
  b.pop();
}

/** Styrofoam fish box. */
export function coolbox(b: Batcher, x: number, y: number, z: number, rot: number, k = 1) {
  b.push(x, y, z, rot);
  b.box('plastic', 0, 0, 0, 0.7 * k, 0.36 * k, 0.48 * k, { color: 0xf4f6f4 });
  b.box('plastic', 0, 0.36 * k, 0, 0.74 * k, 0.07 * k, 0.52 * k, { color: 0xffffff });
  b.box('plastic', 0, 0.16 * k, 0, 0.71 * k, 0.05 * k, 0.49 * k, { color: 0x3a8fd0 });
  b.pop();
}

export const priceTag = (s: Site, key: SignKey, x: number, y: number, z: number, rot = 0, w = 0.34) => {
  const b = s.fine;
  b.push(x, y, z, rot, -0.12);
  b.tube('woodPlank', [0, -0.12, -0.01], [0, 0.06, -0.01], 0.008, 4, { color: C.wood });
  s.signs.quad(b, key, 0, 0.03, 0, w, undefined, { back: true });
  b.pop();
};

/** Striped awning sloping down towards +z, with a scalloped valance. Ends at half width w/2. */
export function awning(b: Batcher, x: number, y: number, z: number, w: number, d: number, drop: number, c1: number, c2: number) {
  const n = Math.max(4, Math.round(w / 0.42)), p = w / n;
  for (let i = 0; i < n; i++) {
    const a = x - w / 2 + i * p, col = i % 2 ? c2 : c1;
    const mid = y - drop * 0.42, m = z + d * 0.52;
    b.quad('fabric', [a, mid, m], [a + p, mid, m], [a + p, y, z], [a, y, z], { color: col });
    b.quad('fabric', [a, y - drop, z + d], [a + p, y - drop, z + d], [a + p, mid, m], [a, mid, m], { color: col });
    const yy = y - drop, zz = z + d + 0.005;
    b.quad('fabric', [a + p * 0.22, yy - 0.26, zz], [a + p * 0.78, yy - 0.26, zz], [a + p, yy - 0.1, zz], [a, yy - 0.1, zz], { color: col });
    b.quad('fabric', [a, yy - 0.1, zz], [a + p, yy - 0.1, zz], [a + p, yy, zz], [a, yy, zz], { color: col });
  }
}

/** Free-standing market stall: four poles, awning, table. Front faces +z. */
export function stall(s: Site, x: number, z: number, rot: number, w: number, d: number, c1: number, c2: number, goods: (b: Batcher, top: number) => void, y = 0) {
  s.in(x, y, z, rot, () => {
    const b = s.fine, H = 2.55;
    for (const k of [-1, 1]) {
      b.tube('metalPaint', [(k * w) / 2, 0, d / 2], [(k * w) / 2, H - 0.42, d / 2], 0.032, 6, { color: C.white });
      b.tube('metalPaint', [(k * w) / 2, 0, -d / 2], [(k * w) / 2, H + 0.02, -d / 2], 0.032, 6, { color: C.white });
      b.tube('metalPaint', [(k * w) / 2, H + 0.02, -d / 2], [(k * w) / 2, H - 0.55, d / 2 + 0.45], 0.025, 5, { color: C.white });
    }
    awning(b, 0, H + 0.05, -d / 2 - 0.12, w + 0.3, d + 0.7, 0.62, c1, c2);
    const T = 0.82;
    b.box('woodPlank', 0, T - 0.05, 0, w - 0.1, 0.05, d - 0.35, { color: C.wood, bottom: true });
    b.box('woodPainted', 0, T - 0.3, d / 2 - 0.19, w - 0.1, 0.27, 0.03, { color: c1 });
    for (const i of [-1, 1]) for (const k of [-1, 1]) b.box('woodPlank', i * (w / 2 - 0.12), 0, k * (d / 2 - 0.24), 0.07, T - 0.05, 0.07, { color: C.darkWood });
    goods(b, T);
    s.solid(0, 0, 0, w, 1.05, d - 0.2, { surface: 'wood', tag: 'stall' });
  });
}

/** Counter scale with a round dial. */
export function scale(b: Batcher, x: number, y: number, z: number, rot = 0) {
  b.push(x, y, z, rot);
  b.box('metalPaint', 0, 0, 0, 0.3, 0.12, 0.24, { color: C.red });
  b.cyl('metalPaint', 0, 0.12, 0, 0.03, 0.03, 0.14, 6, { color: C.black });
  b.lathe('metalPaint', 0, 0.26, 0, [[0.04, 0], [0.2, 0.02], [0.23, 0.06], [0.19, 0.035], [0, 0.025]], 10, { color: 0xdfe4e6 });
  b.push(0, 0.02, 0.13, 0, Math.PI / 2);
  b.cyl('metalPaint', 0, 0, 0, 0.09, 0.09, 0.02, 12, { color: C.white });
  b.pop();
  b.pop();
}

// ---------------------------------------------------------------- port

/** Hammock slung between two points; `cols` are its lengthwise stripes. */
export function hammock(b: Batcher, a: V3, c: V3, sag: number, width: number, cols: number[], fringe = true, n = 8) {
  const m = cols.length;
  const dx = c[0] - a[0], dz = c[2] - a[2], l = Math.hypot(dx, dz) || 1;
  const sx = -dz / l, sz = dx / l;
  const at = (i: number, j: number): V3 => {
    const t = i / n, bell = Math.sin(Math.PI * t);
    const wd = width * (0.1 + 0.9 * Math.pow(bell, 0.6)), k = j / m - 0.5;
    return [a[0] + dx * t + sx * wd * k, a[1] + (c[1] - a[1]) * t - sag * Math.pow(bell, 0.85) + 4 * k * k * wd * 0.5, a[2] + dz * t + sz * wd * k];
  };
  const rows = Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => at(i, j)));
  loft(b, 'fabric', rows, { color: (j) => cols[j], flip: true });
  if (fringe) for (const j of [0, m]) for (let i = 2; i < n - 2; i++) {
    const p = at(i, j), q = at(i + 1, j);
    b.quad('fabric', [p[0], p[1] - 0.17, p[2]], [q[0], q[1] - 0.17, q[2]], q, p, { color: C.white });
  }
}

export const HAMMOCKS: number[][] = [
  [0xd7141a, 0xfff6e6, 0xd7141a, 0xfff6e6, 0xd7141a], [0x0f4fc4, 0x52b4e0, 0xfff6e6, 0x52b4e0, 0x0f4fc4], [0xffc21c, 0xf07a1a, 0xd7141a, 0xf07a1a, 0xffc21c],
  [0x1f7a3a, 0x9ed23a, 0xffc21c, 0x9ed23a, 0x1f7a3a], [0xf0609a, 0xfff6e6, 0x9a6ad0, 0xfff6e6, 0xf0609a], [0x1f8a78, 0xfff6e6, 0xf07a1a, 0xfff6e6, 0x1f8a78],
  [0xfff6e6, 0xe8d8b4, 0xfff6e6, 0xe8d8b4, 0xfff6e6], [0x7a35b0, 0xf0609a, 0xffc21c, 0xf0609a, 0x7a35b0],
];

export function torus(b: Batcher, name: MatName, x: number, y: number, z: number, R: number, r: number, axis: 'x' | 'y' | 'z', color: number, o: { seg?: number; tube?: number } = {}) {
  const n = o.seg ?? 12, m = o.tube ?? 6;
  const pts: V3[] = Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * TAU, c = Math.cos(a) * R, s = Math.sin(a) * R;
    return axis === 'z' ? [x + c, y + s, z] : axis === 'x' ? [x, y + s, z + c] : [x + c, y, z + s];
  });
  pipe(b, name, pts, r, m, { color });
}

/** Red and white ring hung flat against a rail; `axis` is the direction it faces. */
export function lifebuoy(b: Batcher, x: number, y: number, z: number, axis: 'x' | 'z', color = 0xf04a1c) {
  const R = 0.27, r = 0.075, n = 16;
  for (let k = 0; k < 8; k++) {
    const pts: V3[] = [0, 1, 2].map((i) => {
      const a = ((k * 2 + i) / n) * TAU, c = Math.cos(a) * R, s = Math.sin(a) * R;
      return axis === 'z' ? [x + c, y + s, z] : [x, y + s, z + c];
    });
    pipe(b, 'metalPaint', pts, r, 5, { color: k % 2 ? 0xfffaf0 : color });
  }
}

export const tyre = (b: Batcher, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'x', R = 0.27) => torus(b, 'plastic', x, y, z, R, R * 0.4, axis, 0x1d1d1f, { seg: 9, tube: 5 });

/** Travelling clutter: cases, tied boxes, a rolled mat. */
export function luggage(b: Batcher, x: number, y: number, z: number, rng: Rng, n = 5) {
  for (let i = 0; i < n; i++) {
    const X = x + rng.range(-0.8, 0.8), Z = z + rng.range(-0.6, 0.6), rot = rng.range(0, 3), k = rng.next();
    b.push(X, y, Z, rot);
    if (k < 0.4) {
      const c = rng.pick(VIVID), h = rng.range(0.45, 0.65);
      b.box('plastic', 0, 0.04, 0, 0.42, h, 0.24, { color: c });
      for (const q of [-0.1, 0.1]) b.box('plastic', q, 0.05, 0, 0.03, h + 0.005, 0.25, { color: shade(c, 0.7) });
      b.tube('metalPaint', [-0.08, h + 0.04, 0], [-0.08, h + 0.14, 0], 0.01, 4, { color: C.black });
      b.tube('metalPaint', [0.08, h + 0.04, 0], [0.08, h + 0.14, 0], 0.01, 4, { color: C.black });
      b.box('metalPaint', 0, h + 0.13, 0, 0.19, 0.03, 0.03, { color: C.black, bottom: true });
    } else if (k < 0.7) {
      const w = rng.range(0.4, 0.6), h = rng.range(0.3, 0.45);
      b.box('plastic', 0, 0, 0, w, h, w * 0.75, { color: 0xb98d5c });
      b.box('plastic', 0, 0, 0, w + 0.01, h + 0.006, 0.05, { color: 0xe8dcb4 });
    } else {
      const c = rng.pick(VIVID);
      b.sphere('fabric', 0, 0.2, 0, 0.36, 0.2, 0.2, 9, { color: c });
      pipe(b, 'fabric', [[-0.14, 0.34, 0.05], [0, 0.5, 0], [0.14, 0.34, 0.05]], 0.016, 4, { color: shade(c, 0.6) });
    }
    b.pop();
  }
}

/** Oil drum. */
export function drum(b: Batcher, x: number, y: number, z: number, color: number, lying: 'x' | 'z' | null = null, r = 0.3, h = 0.9, seg = 10) {
  b.push(x, y, z, 0, lying === 'z' ? Math.PI / 2 : 0, lying === 'x' ? Math.PI / 2 : 0);
  const o = lying ? -h / 2 : 0;
  b.lathe('metalPaint', 0, o, 0, [[0, 0], [r, 0], [r, h * 0.32], [r * 1.05, h * 0.335], [r, h * 0.35], [r, h * 0.65], [r * 1.05, h * 0.665], [r, h * 0.68], [r, h], [0, h]], seg, { color });
  b.pop();
}

/** Plant growing in an old paint tin. */
export function tinPlant(b: Batcher, x: number, y: number, z: number, rng: Rng, k = 1) {
  const c = rng.pick(VIVID), r = 0.1 * k, h = 0.19 * k;
  b.cyl('metalPaint', x, y, z, r, r * 1.05, h, 8, { color: c });
  b.cyl('matte', x, y + h * 0.9, z, r * 0.9, r * 0.9, h * 0.12, 8, { color: 0x4a3524 });
  if (rng.chance(0.5)) flowers(b, x, y + h * 1.25, z, r * 1.5, rng.pick([C.red, C.pink, C.gold, C.white, C.orange]), rng, 6);
  else tuft(b, x, y + h, z, 7, 0.36 * k, rng.pick([0x4f9a3a, 0x7ab83e, 0x2f7a3a, 0xb0304a]), rng, { width: 0.035 * k });
}

/** Terrestrial TV aerial on a bent pole. */
export function antenna(b: Batcher, x: number, y: number, z: number, h: number, rot: number) {
  b.push(x, y, z, rot);
  b.tube('metalPaint', [0, 0, 0], [0.05, h, 0], 0.018, 4, { color: 0xb8bcc0 });
  b.tube('metalPaint', [-0.45, h - 0.06, 0], [0.55, h - 0.02, 0], 0.012, 4, { color: 0xb8bcc0 });
  for (let i = 0; i < 6; i++) b.tube('metalPaint', [-0.4 + i * 0.17, h - 0.06, -0.34 + i * 0.035], [-0.4 + i * 0.17, h - 0.06, 0.34 - i * 0.035], 0.008, 3, { color: 0xd0d4d8 });
  b.pop();
}

export function dish(b: Batcher, x: number, y: number, z: number, rot: number, r = 0.42) {
  b.push(x, y, z, rot);
  b.tube('metalPaint', [0, 0, 0], [0, 0.45, 0], 0.025, 5, { color: 0x9aa0a4 });
  b.push(0, 0.55, 0.05, 0, 0.75);
  b.lathe('metalPaint', 0, 0, 0, [[0, 0.02], [r * 0.6, 0.06], [r, 0.16]], 12, { color: 0xe6e6e2 });
  b.lathe('metalPaint', 0, 0, 0, [[r, 0.16], [r * 0.6, 0.045], [0, 0]], 12, { color: 0xc6c8c6 });
  b.tube('metalPaint', [0, 0.02, 0], [0, 0.42, 0], 0.012, 3, { color: 0x6a6e70 });
  b.pop();
  b.pop();
}

/** Round blue cistern. */
export function cistern(b: Batcher, x: number, y: number, z: number, r = 0.62, color = 0x2a72c8) {
  b.lathe('plastic', x, y, z, [[r * 0.82, 0], [r, r * 1.05], [r * 1.06, r * 1.08], [r * 1.04, r * 1.18], [r * 0.5, r * 1.36], [0, r * 1.38]], 14, { color });
}

/** Clothes on a line; every garment is a flat cut-out. */
export function laundry(b: Batcher, a: V3, c: V3, rng: Rng, sag = 0.18) {
  const len = Math.hypot(c[0] - a[0], c[2] - a[2]);
  const ux = (c[0] - a[0]) / len, uz = (c[2] - a[2]) / len;
  pipe(b, ROPE, sagging(a, c, sag, 6), 0.008, 3, { color: 0xffffff });
  let s = 0.25;
  while (s < len - 0.5) {
    const t = s / len, y = a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t);
    const w = rng.range(0.38, 0.62), h = rng.range(0.4, 0.75), col = rng.pick([...VIVID, C.white, C.white, 0x8fc0e8]);
    const p = (u: number, v: number): V3 => [a[0] + ux * (s + u * w), y - v * h, a[2] + uz * (s + u * w)];
    const q = (u0: number, v0: number, u1: number, v1: number) => b.quad('flag', p(u1, v0), p(u0, v0), p(u0, v1), p(u1, v1), { color: col, uv: [u1 * 0.4, v0 * 0.35, u0 * 0.4, v1 * 0.35] });
    const kind = rng.next();
    if (kind < 0.45) {
      q(0.2, 0, 0.8, 1);
      q(0, 0, 0.2, 0.36);
      q(0.8, 0, 1, 0.36);
    } else if (kind < 0.7) {
      q(0.1, 0, 0.9, 0.35);
      q(0.1, 0.35, 0.45, 1);
      q(0.55, 0.35, 0.9, 1);
    } else q(0, 0, 1, 1.1);
    s += w + rng.range(0.06, 0.2);
  }
}
