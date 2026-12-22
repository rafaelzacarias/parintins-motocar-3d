/** Street and shop furniture shared by the city landmarks. Every prop stands on (x, y, z) and faces +z. */
import { type V3 } from '../../../gfx/batcher';
import { type Rng } from '../../../core/rng';
import { type B, circlePts, cloth, mix, pipe, prism, rbox, ringSolid, sagging, shade, turn, vary } from './shapes';
import type { Site } from './site';

export const PAL = {
  red: 0xd7141a, blue: 0x0f4fc4, gold: 0xffc21c, forest: 0x1f7a3a, river: 0x7a5a34, clay: 0xa5623a, cream: 0xfff6e6,
  white: 0xf7f4ea, teal: 0x178f8a, orange: 0xf07a1a, pink: 0xff8fb8, purple: 0x6a1f8f, steel: 0x9aa3ab, dark: 0x23262b, wood: 0xb98552, darkWood: 0x6e4a2c,
};
export const RUBBER = 0x1f1f21;
export const FESTA = [PAL.red, PAL.blue, PAL.gold, 0xffffff, 0x1fa85a, 0xff6fae];

/** Rope of cut-paper flags ("bandeirinhas") between two points. */
export function bunting(b: B, a: V3, c: V3, colors = FESTA, sag = 0.5, size = 0.3, gap = 0.12) {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const n = Math.max(2, Math.floor(len / (size + gap)));
  const P = sagging(a, c, sag, n);
  pipe(b, 'metalPaint', P.filter((_, i) => i % 2 === 0 || i === n), 0.008, 3, { color: 0xe8e2d0 });
  for (let i = 0; i < n; i++) {
    const p = P[i], q = P[i + 1];
    const t = size / (size + gap);
    const r: V3 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    const h = size * 1.15, col = colors[i % colors.length];
    const m: V3 = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, (p[2] + r[2]) / 2];
    // Swallow-tail cut: two quads that meet at a raised notch.
    b.quad('flag', [p[0], p[1] - h, p[2]], [m[0], m[1] - h * 0.68, m[2]], m, p, { color: col, uv: [0, 1, 0.5, 0] });
    b.quad('flag', [m[0], m[1] - h * 0.68, m[2]], [r[0], r[1] - h, r[2]], r, m, { color: col, uv: [0.5, 1, 1, 0] });
  }
}

/** String of warm bulbs. */
export function bulbs(s: Site, a: V3, c: V3, sag = 0.4, gap = 0.6, colors = [0xffd9a0]) {
  const n = Math.max(2, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) / gap));
  const P = sagging(a, c, sag, n);
  pipe(s.d, 'metalPaint', P, 0.009, 3, { color: 0x222222 });
  for (let i = 1; i < n; i++) {
    const [x, y, z] = P[i];
    s.d.sphere('lampGlow', x, y - 0.07, z, 0.045, 0.06, 0.045, 5, { color: colors[i % colors.length] });
    if (i % 2) s.halo(x, y - 0.07, z, 0.3, mix(0x000000, colors[i % colors.length], 0.5));
  }
}

/** Monobloc plastic chair, the national seat. */
export function chair(b: B, x: number, y: number, z: number, rot: number, color: number) {
  b.push(x, y, z, rot);
  const c = { color }, k = { color: shade(color, 0.82) };
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.tube('metalPaint', [sx * 0.25, 0, sz * 0.24], [sx * 0.2, 0.43, sz * 0.18], 0.026, 4, k);
  rbox(b, 'metalPaint', 0, 0.42, 0.02, 0.48, 0.04, 0.46, 0.015, c);
  b.push(0, 0.46, -0.2, 0, -0.2);
  for (const sx of [-0.17, 0, 0.17]) b.box('metalPaint', sx, 0, 0, 0.09, 0.38, 0.02, c);
  rbox(b, 'metalPaint', 0, 0.34, 0, 0.48, 0.1, 0.03, 0.012, c);
  b.pop();
  for (const sx of [1, -1]) {
    b.box('metalPaint', sx * 0.25, 0.63, -0.02, 0.05, 0.03, 0.42, c);
    b.box('metalPaint', sx * 0.25, 0.44, 0.17, 0.045, 0.2, 0.035, k);
  }
  b.pop();
}

export function plasticTable(b: B, x: number, y: number, z: number, rot: number, color: number, cloth?: number) {
  b.push(x, y, z, rot);
  rbox(b, 'metalPaint', 0, 0.69, 0, 0.82, 0.045, 0.82, 0.02, { color: cloth ?? color });
  if (cloth !== undefined) b.box('metalPaint', 0, 0.5, 0, 0.8, 0.2, 0.8, { color: shade(cloth, 0.9), skip: '+y' });
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.tube('metalPaint', [sx * 0.35, 0, sz * 0.35], [sx * 0.3, 0.7, sz * 0.3], 0.028, 5, { color: shade(color, 0.85) });
  b.pop();
}

/** Table for four with things left on it. */
export function tableSet(s: Site, x: number, z: number, rng: Rng, color: number, o: { y?: number; chairs?: number; cloth?: number; solid?: boolean } = {}) {
  const y = o.y ?? s.g(x, z);
  const rot = rng.range(-0.3, 0.3);
  plasticTable(s.d, x, y, z, rot, color, o.cloth);
  const n = o.chairs ?? 4;
  for (let i = 0; i < n; i++) {
    const a = rot + (i * Math.PI) / 2 + rng.range(-0.18, 0.18), r = rng.range(0.68, 0.86);
    chair(s.d, x + Math.sin(a) * r, y, z + Math.cos(a) * r, a + Math.PI + rng.range(-0.25, 0.25), color);
  }
  bottle(s.d, x + rng.range(-0.2, 0.2), y + 0.735, z + rng.range(-0.2, 0.2), rng.pick([0x6b3a12, 0x2f7d3a, PAL.orange]));
  s.d.cyl('metalPaint', x + 0.22, y + 0.735, z - 0.16, 0.035, 0.04, 0.1, 7, { color: 0xf3efe2 });
  s.d.cyl('metalPaint', x - 0.2, y + 0.735, z + 0.18, 0.13, 0.15, 0.025, 10, { color: 0xf3efe2 });
  if (o.solid !== false) s.solid(x, y, z, 1.1, 0.74, 1.1, rot, 'metal');
}

export function bottle(b: B, x: number, y: number, z: number, color: number, h = 0.27) {
  turn(b, 'metalPaint', x, y, z, [[0, 0], [0.036, 0], [0.036, h * 0.55], [0.014, h * 0.8], [0.014, h], [0, h]], 7, { color });
}

/** Market parasol with alternating gores. */
export function parasol(s: Site, x: number, y: number, z: number, r: number, h: number, c0: number, c1: number, o: { solid?: boolean; tilt?: number } = {}) {
  const b = s.d;
  b.push(x, y, z, 0, 0, o.tilt ?? 0);
  b.cyl('metalPaint', 0, 0, 0, 0.26, 0.2, 0.1, 10, { color: 0x8d8d88 });
  b.tube('metalPaint', [0, 0, 0], [0, h + 0.12, 0], 0.025, 6, { color: 0xe9e6dc });
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p = (a: number, q: number, dy: number): V3 => [Math.cos(a) * r * q, h - dy, Math.sin(a) * r * q];
    const color = i % 2 ? c0 : c1;
    const top: V3 = [0, h, 0];
    cloth(b, p(a1, 0.55, r * 0.16), p(a0, 0.55, r * 0.16), top, top, color);
    cloth(b, p(a1, 1, r * 0.42), p(a0, 1, r * 0.42), p(a0, 0.55, r * 0.16), p(a1, 0.55, r * 0.16), color);
    cloth(b, p(a1, 1.01, r * 0.42 + 0.17), p(a0, 1.01, r * 0.42 + 0.17), p(a0, 1, r * 0.42), p(a1, 1, r * 0.42), shade(color, 0.85));
    b.tube('metalPaint', [0, h - r * 0.36, 0], p(a0, 0.93, r * 0.4), 0.008, 3, { color: 0xd8d4c8 });
  }
  b.pop();
  if (o.solid !== false) s.pillar(x, y, z, 0.12, h, 'metal');
}

/** Slatted bench with cast-iron legs. */
export function bench(s: Site, x: number, z: number, rot: number, color: number = PAL.wood, y = s.g(x, z)) {
  const b = s.d;
  b.push(x, y, z, rot);
  for (const sx of [-0.7, 0.7]) {
    pipe(b, 'metalPaint', [[sx, 0, 0.24], [sx, 0.22, 0.19], [sx, 0.4, 0.22], [sx, 0.42, -0.14], [sx, 0.86, -0.3]], 0.026, 5, { color: 0x1d2b26 });
    pipe(b, 'metalPaint', [[sx, 0, -0.26], [sx, 0.24, -0.2], [sx, 0.42, -0.14]], 0.026, 5, { color: 0x1d2b26 });
    pipe(b, 'metalPaint', [[sx, 0.42, 0.2], [sx, 0.62, 0.2], [sx, 0.64, -0.2]], 0.02, 5, { color: 0x1d2b26 });
  }
  for (let i = 0; i < 4; i++) b.box('woodPainted', 0, 0.42, 0.17 - i * 0.1, 1.7, 0.032, 0.08, { color: shade(color, i % 2 ? 0.92 : 1) });
  for (let i = 0; i < 3; i++) {
    b.push(0, 0.52 + i * 0.12, -0.17 - i * 0.045, 0, -0.33);
    b.box('woodPainted', 0, 0, 0, 1.7, 0.09, 0.028, { color: shade(color, i % 2 ? 1 : 0.9) });
    b.pop();
  }
  b.pop();
  s.in(x, y, z, rot, () => s.solid(0, 0, -0.03, 1.7, 0.7, 0.55, 0, 'wood'));
}

/** Plaza lamp: fluted post, scrolls and one to three globes. */
export function lampPost(s: Site, x: number, z: number, o: { globes?: number; h?: number; color?: number; y?: number; pool?: number } = {}) {
  const b = s.d, y = o.y ?? s.g(x, z), h = o.h ?? 4, color = o.color ?? 0x1c3a30, n = o.globes ?? 1;
  turn(b, 'metalPaint', x, y, z, [[0.24, 0], [0.24, 0.12], [0.17, 0.2], [0.15, 0.55], [0.18, 0.62], [0.09, 0.72], [0.055, h * 0.55], [0.08, h * 0.56], [0.08, h * 0.59], [0.05, h * 0.62], [0.045, h - 0.1], [0.1, h - 0.04], [0.1, h], [0, h]], 8, { color });
  const globe = (gx: number, gy: number, gz: number) => {
    turn(b, 'metalPaint', gx, gy, gz, [[0.05, 0], [0.11, 0.06], [0.11, 0.09], [0, 0.09]], 8, { color });
    b.sphere('lampGlow', gx, gy + 0.27, gz, 0.2, 0.2, 0.2, 9, { color: 0xfff1d0 });
    b.cyl('metalPaint', gx, gy + 0.45, gz, 0.08, 0.01, 0.09, 6, { color });
    s.halo(gx, gy + 0.27, gz, 1.5, 0xb87a38);
  };
  if (n === 1) globe(x, y + h, z);
  else for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4, r = 0.55;
    const cx = Math.cos(a), cz = Math.sin(a);
    pipe(b, 'metalPaint', [[x, y + h - 0.5, z], [x + cx * r * 0.6, y + h - 0.62, z + cz * r * 0.6], [x + cx * r, y + h - 0.4, z + cz * r], [x + cx * r, y + h - 0.2, z + cz * r]], 0.025, 5, { color });
    globe(x + cx * r, y + h - 0.22, z + cz * r);
  }
  s.pool(x, y + 0.07, z, o.pool ?? 5.5, o.pool ?? 5.5);
  s.pillar(x, y, z, 0.17, h, 'metal');
}

export function litterBin(s: Site, x: number, z: number, color: number, y = s.g(x, z)) {
  turn(s.d, 'metalPaint', x, y, z, [[0.2, 0], [0.22, 0.04], [0.26, 0.66], [0.29, 0.68], [0.29, 0.74], [0.22, 0.74], [0.2, 0.6], [0, 0.55]], 10, { color });
  s.pillar(x, y, z, 0.27, 0.74, 'metal');
}

export function tyre(b: B, x: number, y: number, z: number, R = 0.3, r = 0.09, o: { rim?: number; stand?: number; lean?: number } = {}) {
  const lay = () => {
    ringSolid(b, 'matte', 0, 0, 0, R - r, r, { seg: 13, sides: 6, squash: 0.55, h: r * 1.05, color: RUBBER });
    if (o.rim !== undefined) {
      ringSolid(b, 'metalPaint', 0, 0, 0, R - r * 2.05, 0.022, { seg: 14, sides: 5, h: r * 0.8, color: o.rim });
      b.cyl('metalPaint', 0, -0.05, 0, 0.05, 0.05, 0.1, 8, { color: shade(o.rim, 0.7), bottomCap: true });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.tube('metalPaint', [Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04], [Math.cos(a + 0.3) * (R - r * 2.05), 0, Math.sin(a + 0.3) * (R - r * 2.05)], 0.009, 3, { color: o.rim });
      }
    }
  };
  if (o.stand === undefined) {
    b.push(x, y + r * 1.05, z);
    lay();
    b.pop();
  } else {
    b.push(x, y + R, z, o.stand);
    b.push(0, 0, 0, 0, 0, Math.PI / 2 + (o.lean ?? 0));
    lay();
    b.pop();
    b.pop();
  }
}

export function tyreStack(s: Site, x: number, y: number, z: number, n: number, R = 0.32, r = 0.1) {
  for (let i = 0; i < n; i++) {
    const j = 0.035;
    tyre(s.d, x + s.rng.range(-j, j), y + i * r * 2.05, z + s.rng.range(-j, j), R, r);
  }
  s.pillar(x, y, z, R, n * r * 2.05, 'concrete');
}

/** 200 litre drum with rolling hoops. */
export function drum(s: Site, x: number, y: number, z: number, color: number, o: { solid?: boolean; h?: number; lid?: number } = {}) {
  const h = o.h ?? 0.88, r = h * 0.33;
  turn(s.d, 'metalPaint', x, y, z, [
    [r * 0.97, 0], [r, 0.02], [r * 0.97, 0.05], [r * 0.97, h * 0.32], [r * 1.03, h * 0.345], [r * 0.97, h * 0.37], [r * 0.97, h * 0.63], [r * 1.03, h * 0.655],
    [r * 0.97, h * 0.68], [r * 0.97, h - 0.05], [r * 1.02, h - 0.02], [r * 0.98, h], [r * 0.93, h - 0.03], [0, h - 0.03],
  ], 14, { color, tint: (_, q) => (q < 0.12 ? 0x9a7a62 : 0xffffff) });
  if (o.lid !== undefined) s.d.cyl('metalPaint', x + r * 0.5, y + h - 0.03, z, 0.04, 0.04, 0.03, 7, { color: o.lid });
  if (o.solid !== false) s.pillar(x, y, z, r, h, 'metal');
}

/** P13 propane canister, 0.36 m wide and 0.5 m tall at scale 1. */
export function canister(b: B, x: number, y: number, z: number, color: number, o: { rot?: number; scale?: number; seg?: number; seal?: number; lite?: boolean } = {}) {
  const k = o.scale ?? 1, seg = o.seg ?? 9;
  const s = (r: number, h: number): [number, number] => [r * k, h * k];
  if (o.lite) {
    // Stacked ones: same silhouette for a quarter of the triangles.
    turn(b, 'metalPaint', x, y, z, [s(0.14, 0), s(0.18, 0.09), s(0.182, 0.27), s(0.15, 0.36), s(0.04, 0.4)], 7, { color, rotY: o.rot, tint: (_, h) => (h < 0.01 ? 0x8d8d8d : 0xffffff) });
    turn(b, 'metalPaint', x, y, z, [s(0.112, 0.37), s(0.118, 0.495), s(0.1, 0.495), s(0.1, 0.38)], 7, { color: shade(color, 0.92), rotY: o.rot });
    return;
  }
  turn(b, 'metalPaint', x, y, z, [s(0.13, 0), s(0.13, 0.035), s(0.15, 0.05), s(0.18, 0.1), s(0.182, 0.27), s(0.165, 0.34), s(0.11, 0.385), s(0.04, 0.4), s(0.035, 0.43), s(0, 0.43)], seg, { color, rotY: o.rot, tint: (_, h) => (h < 0.05 * k ? 0x8d8d8d : Math.abs(h - 0.185 * k) < 0.02 * k ? 0xdadada : 0xffffff) });
  // Collar handle: three uprights and a rolled rim.
  const rot = o.rot ?? 0;
  for (let i = 0; i < 3; i++) {
    const a = rot + (i / 3) * Math.PI * 2;
    b.push(x + Math.cos(a) * 0.112 * k, y + 0.375 * k, z + Math.sin(a) * 0.112 * k, -a + Math.PI / 2);
    b.box('metalPaint', 0, 0, 0, 0.11 * k, 0.105 * k, 0.012 * k, { color: shade(color, 0.92) });
    b.pop();
  }
  ringSolid(b, 'metalPaint', x, y + 0.485 * k, z, 0.115 * k, 0.012 * k, { seg, sides: 4, color });
  b.cyl('metalPaint', x, y + 0.42 * k, z, 0.022 * k, 0.018 * k, 0.045 * k, 5, { color: o.seal ?? 0xd9a520 });
}

/** Slatted market crate, open on top. */
export function crate(b: B, x: number, y: number, z: number, rot: number, w = 0.55, h = 0.32, d = 0.38, color: number = PAL.wood) {
  b.push(x, y, z, rot);
  for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) b.box('woodPainted', 0, 0.02 + (i * h) / 3, (sz * d) / 2, w, h / 3 - 0.025, 0.014, { color: shade(color, 0.85 + ((i * 7) % 5) * 0.06) });
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) b.box('woodPainted', (sx * w) / 2, 0.02 + (i * h) / 3, 0, 0.014, h / 3 - 0.025, d, { color: shade(color, 0.8 + ((i * 5) % 4) * 0.07) });
  b.box('woodPainted', 0, 0.01, 0, w, 0.015, d, { color: shade(color, 0.7) });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('woodPainted', sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02), 0.03, h, 0.03, { color: shade(color, 0.75) });
  b.pop();
}

export function pallet(b: B, x: number, y: number, z: number, rot = 0, w = 1.2, d = 1) {
  b.push(x, y, z, rot);
  for (let i = 0; i < 3; i++) b.box('woodPainted', 0, 0, -d / 2 + 0.06 + (i * (d - 0.12)) / 2, w, 0.09, 0.09, { color: 0xb08a5c });
  for (let i = 0; i < 6; i++) b.box('woodPainted', -w / 2 + 0.07 + (i * (w - 0.14)) / 5, 0.09, 0, 0.13, 0.022, d, { color: i % 2 ? 0xc9a274 : 0xb8905f });
  b.pop();
}

/** Blue polyethylene roof tank with ribbed lid. */
export function waterTank(b: B, x: number, y: number, z: number, r = 0.65, color = 0x2a6fd0) {
  turn(b, 'metalPaint', x, y, z, [[r * 0.82, 0], [r * 0.95, r * 0.9], [r * 1.02, r * 0.92], [r * 1.02, r * 1.02], [r * 0.95, r * 1.06], [r * 0.5, r * 1.26], [r * 0.22, r * 1.28], [r * 0.2, r * 1.36], [0, r * 1.36]], 14, { color });
}

/** Split air-conditioner condenser on brackets. */
export function condenser(b: B, x: number, y: number, z: number, rot = 0) {
  b.push(x, y, z, rot);
  rbox(b, 'metalPaint', 0, 0, 0.2, 0.8, 0.56, 0.3, 0.025, { color: 0xeae7dd, under: true });
  b.push(-0.12, 0.28, 0.352, 0, Math.PI / 2);
  b.cyl('metalPaint', 0, 0, 0, 0.22, 0.22, 0.012, 14, { color: 0x3b3f42 });
  for (const r of [0.08, 0.15, 0.22]) ringSolid(b, 'metalPaint', 0, 0.018, 0, r, 0.007, { seg: 14, sides: 3, color: 0xcfcbbf });
  b.pop();
  for (const sx of [-0.3, 0.3]) b.box('metalPaint', sx, -0.05, 0.17, 0.04, 0.05, 0.36, { color: 0x6c6c68 });
  pipe(b, 'metalPaint', [[0.33, 0.1, 0.05], [0.42, 0.05, 0.03], [0.42, -0.6, 0.03]], 0.02, 4, { color: 0xd9d6cc });
  b.pop();
}

/** Industrial pendant: enamel shade over a glowing bulb. */
export function pendant(s: Site, x: number, y: number, z: number, drop: number, color = 0x1f5f4a, size = 0.3, halo = 1.6) {
  const b = s.d;
  b.tube('metalPaint', [x, y, z], [x, y - drop, z], 0.009, 3, { color: 0x1a1a1a });
  const t = y - drop;
  turn(b, 'metalPaint', x, t - size * 0.55, z, [[size, 0], [size * 0.97, size * 0.06], [size * 0.55, size * 0.34], [size * 0.2, size * 0.5], [size * 0.16, size * 0.7], [0, size * 0.72]], 12, { color });
  turn(b, 'lampGlow', x, t - size * 0.52, z, [[0, 0], [size * 0.62, 0.012], [size * 0.9, 0.03]], 12, { color: 0xfff0cc });
  b.sphere('lampGlow', x, t - size * 0.6, z, size * 0.24, size * 0.28, size * 0.24, 7, { color: 0xfff6e0 });
  s.halo(x, t - size * 0.62, z, halo, 0xd08a40);
}

export function extinguisher(b: B, x: number, y: number, z: number, rot = 0) {
  b.push(x, y, z, rot);
  turn(b, 'metalPaint', 0, 0, 0.1, [[0.07, 0], [0.075, 0.02], [0.075, 0.36], [0.03, 0.44], [0.025, 0.48], [0, 0.48]], 9, { color: 0xd01818 });
  b.box('metalPaint', 0, 0.47, 0.12, 0.03, 0.05, 0.13, { color: 0x1b1b1b });
  pipe(b, 'metalPaint', [[0.02, 0.48, 0.1], [0.12, 0.42, 0.12], [0.1, 0.12, 0.13]], 0.011, 4, { color: 0x111111 });
  b.pop();
}

/** Bicycle leaning at an angle. */
export function bicycle(b: B, x: number, y: number, z: number, rot: number, color: number, lean = 0.14, k = 1) {
  b.push(x, y, z, rot, 0, lean);
  const R = 0.31 * k, wb = 0.52 * k;
  for (const zz of [wb, -wb]) {
    b.push(0, R, zz, 0, 0, Math.PI / 2);
    ringSolid(b, 'matte', 0, 0, 0, R - 0.022, 0.022, { seg: 16, sides: 5, color: RUBBER });
    ringSolid(b, 'metalPaint', 0, 0, 0, R - 0.05, 0.01, { seg: 16, sides: 3, color: 0xcfd4d8 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI;
      b.tube('metalPaint', [Math.cos(a) * (R - 0.05), 0, Math.sin(a) * (R - 0.05)], [-Math.cos(a) * (R - 0.05), 0, -Math.sin(a) * (R - 0.05)], 0.003, 3, { color: 0xb8bec4 });
    }
    b.pop();
  }
  const t = (p: V3, q: V3, r = 0.014, c = color) => b.tube('metalPaint', p, q, r * k, 5, { color: c });
  const bb: V3 = [0, R * 0.95, -0.02 * k], seat: V3 = [0, 0.72 * k, -0.17 * k], head: V3 = [0, 0.76 * k, 0.33 * k], fr: V3 = [0, 0.62 * k, 0.37 * k];
  t(bb, seat); t(seat, head); t(bb, fr, 0.017); t(bb, [0, R, -wb], 0.01); t(seat, [0, R, -wb], 0.009); t(head, fr, 0.018);
  for (const sx of [-0.035, 0.035]) t([sx * k, 0.62 * k, 0.37 * k], [sx * k, R, wb], 0.01);
  t(head, [0, 0.86 * k, 0.29 * k], 0.012, 0xcfd4d8);
  pipe(b, 'metalPaint', [[-0.27 * k, 0.86 * k, 0.17 * k], [-0.15 * k, 0.88 * k, 0.29 * k], [0.15 * k, 0.88 * k, 0.29 * k], [0.27 * k, 0.86 * k, 0.17 * k]], 0.011, 4, { color: 0xcfd4d8 });
  t(seat, [0, 0.8 * k, -0.2 * k], 0.012, 0xcfd4d8);
  rbox(b, 'matte', 0, 0.79 * k, -0.2 * k, 0.14 * k, 0.05 * k, 0.24 * k, 0.02, { color: RUBBER });
  b.pop();
}

/** Ceramic or tin pot with a leafy plant. */
export function potPlant(s: Site, x: number, y: number, z: number, scale: number, pot: number, kind: 'fern' | 'sword' | 'flower' = 'fern') {
  const b = s.d, k = scale, rng = s.rng;
  turn(b, 'metalPaint', x, y, z, [[0.12 * k, 0], [0.17 * k, 0.24 * k], [0.19 * k, 0.24 * k], [0.19 * k, 0.29 * k], [0.15 * k, 0.29 * k], [0.14 * k, 0.24 * k], [0, 0.24 * k]], 9, { color: pot, tint: (_, h) => (h > 0.235 * k && h < 0.25 * k ? 0x5a3c26 : 0xffffff) });
  const n = kind === 'sword' ? 9 : 13;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.3, 0.3);
    const out = kind === 'sword' ? rng.range(0.05, 0.14) : rng.range(0.2, 0.36), up = kind === 'sword' ? rng.range(0.45, 0.8) : rng.range(0.22, 0.5);
    leaf(b, [x + Math.cos(a) * 0.05 * k, y + 0.24 * k, z + Math.sin(a) * 0.05 * k], a, out * k, up * k, (kind === 'sword' ? 0.05 : 0.085) * k, vary(kind === 'sword' ? 0x3f7d3a : 0x3c8f36, rng, 0.25));
  }
  if (kind === 'flower') for (let i = 0; i < 6; i++) {
    const a = rng.range(0, 6.3), r = rng.range(0.03, 0.2) * k;
    b.sphere('matte', x + Math.cos(a) * r, y + rng.range(0.5, 0.68) * k, z + Math.sin(a) * r, 0.05 * k, 0.04 * k, 0.05 * k, 6, { color: rng.pick([PAL.red, PAL.pink, PAL.gold, 0xffffff]) });
  }
}

/** Arching leaf blade: two bent segments, visible from both sides. */
export function leaf(b: B, root: V3, a: number, out: number, up: number, w: number, color: number) {
  const dx = Math.cos(a), dz = Math.sin(a), sx = -dz * w, sz = dx * w;
  const p = (t: number, s: number): V3 => {
    const h = up * Math.sin(t * 2.1) , r = out * t * (0.6 + 0.6 * t);
    return [root[0] + dx * r + sx * s, root[1] + h, root[2] + dz * r + sz * s];
  };
  const q0: V3[] = [p(0, 0.3), p(0.5, 1), p(1, 0)], q1: V3[] = [p(0, -0.3), p(0.5, -1)];
  const lite = shade(color, 1.25);
  for (const f of [0, 1]) {
    const flip = f === 1;
    const Q = (A: V3, C: V3, D: V3, E: V3, c: number) => (flip ? b.quad('matte', C, A, E, D, { color: c }) : b.quad('matte', A, C, D, E, { color: c }));
    Q(q0[0], q1[0], q1[1], q0[1], color);
    if (flip) b.triangle('matte', q1[1], q0[1], q0[2], { color: lite });
    else b.triangle('matte', q0[1], q1[1], q0[2], { color: lite });
  }
}

/** Mounted loudspeaker, radio, box fan... all small boxes with a grille. */
export function speaker(b: B, x: number, y: number, z: number, w: number, h: number, d: number, rot = 0, color = 0x1b1b1f) {
  b.push(x, y, z, rot);
  rbox(b, 'metalPaint', 0, 0, 0, w, h, d, 0.02, { color });
  const r = Math.min(w, h * 0.6) * 0.38;
  for (const [cy, rr] of [[h * 0.34, r], [h * 0.8, r * 0.45]]) {
    b.push(0, cy, d / 2 + 0.004, 0, Math.PI / 2);
    turn(b, 'metalPaint', 0, 0, 0, [[rr, 0], [rr, 0.012], [rr * 0.85, 0.014], [rr * 0.3, -0.01], [rr * 0.28, 0.014], [0, 0.02]], 14, { color: 0x4a4d55 });
    b.pop();
  }
  b.pop();
}

/** Small flat disc or medallion facing +z. */
export function disc(b: B, m: Parameters<typeof prism>[1], x: number, y: number, z: number, r: number, t: number, color: number, side?: number) {
  prism(b, m, x, y, z, circlePts(r), t, { color, side });
}
