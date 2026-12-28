/** Praça Digital and Praça dos Bois. */
import { lerp } from '../../../core/math';
import type { P2 } from '../../layout';
import { insetRing, runs } from './blocks';
import { railing } from './joinery';
import { bush, flowerRing, hedge, palm, tree } from './plants';
import { bench, bulbs, bunting, chair, FESTA, lampPost, litterBin, PAL, parasol, potPlant, speaker } from './props';
import { circlePts, heartPts, mix, pipe, prism, rbox, ringSolid, shade, starPts, turn } from './shapes';
import type { Site } from './site';
import { christ, ox } from './statues';

const SAND = 0xe9dcc0;

// -------------------------------------------------------------------------------------------- Praça Digital

const CX = 1, CZ = -5;

export function buildPracaDigital(s: Site, inner: P2[]) {
  s.drape('grass', inner, 0, { surface: 'grass' });
  walks(s);
  monument(s);
  playground(s);
  bandstand(s, 23.5, 15.5);
  popcorn(s, 9.6, 20.5);
  const gate = (x: number, z: number) => (z > 20 && x > -7.4 && x < 9.4) || (z < -25 && Math.abs(x - CX) < 3.4) || (Math.abs(z - CZ) < 3.4 && Math.abs(x) > 20);
  for (const r of runs(insetRing(inner, 0.6), (x, z) => !gate(x, z))) hedge(s, r, 0.7, 0.6, { flowers: [PAL.red, 0xff8fb8] });

  for (const [x, z, k] of [[-26, -30, 1.25], [-15, -27, 1.05], [-27, -16, 1.1], [17, -30, 1.2], [31, -27, 1.1], [33, -14, 1.2], [21, -18, 1.0], [34, 3, 1.05], [-28, 28, 0.95], [35, 27, 1.0]] as const) tree(s, x, z, k);
  tree(s, -14, -14, 0.9, { blossom: [0xffc21c, 0xffd95a] });
  tree(s, 13.4, 9.6, 0.85, { blossom: [0xff6fae, 0xffa0cc] });
  for (const z of [10, 17, 24]) for (const x of [-7.6, 9.6]) if (!(x > 0 && z === 17)) palm(s, x, z, 6.4);
  for (const [x, z, r] of [[-20, -8, 0.8], [-22, 4, 0.7], [16, -9, 0.8], [28, -4, 0.7], [12, -24, 0.8], [-9, -25, 0.8]] as const) bush(s, x, z, r, { flowers: [0xffffff, PAL.pink] });
  for (const [x, z, a] of [[-9.6, 7.4, 2.2], [11.4, 6.0, -2.4], [-13.6, -4, Math.PI / 2], [15.6, -4, -Math.PI / 2], [-8, -17, 0.6], [10, -17, -0.6], [-7.2, 13.6, Math.PI / 2], [-7.2, 20.4, Math.PI / 2], [9.2, 13.6, -Math.PI / 2]] as const) bench(s, x, z, a);
  for (const [x, z] of [[-5.4, 28.4], [7.6, 28.4], [-5.8, 14], [7.8, 15.2], [-14.6, 2.2], [16.4, 2.6], [-14.4, -12.6], [15.8, -12.8], [-1.6, -24], [-26, -2.6], [29.5, -2.6]]) lampPost(s, x, z, { globes: z > 25 ? 3 : 1 });
  for (const [x, z] of [[-6.4, 27], [13.6, -10.6], [-12.4, -10.4]]) litterBin(s, x, z, PAL.forest);
  s.in(-9.6, s.g(-9.6, 28.6), 28.6, 0.12, () => {
    for (const q of [-1.7, 1.7]) s.d.box('woodPainted', q, 0, -0.08, 0.14, 2.1, 0.14, { color: 0x6e4a2c });
    s.d.box('woodPainted', 0, 1.0, -0.06, 4.3, 1.1, 0.1, { color: 0x14503a, bottom: true });
    s.sign('cristo.sign', 0, 1.55, 0.01, 4.2, 0.92, { glow: 0.3 });
    s.solid(0, 0, -0.06, 4, 2.1, 0.2, 0, 'wood');
  });
}

function walks(s: Site) {
  const lay = (ring: P2[], color: number, lift = 0.03) => s.drape('sidewalk', ring, lift, { color, surface: 'concrete', cell: 3 });
  lay(circlePts(13.4, 40).map(([a, b]) => [CX + a, CZ + b] as P2), SAND);
  lay([[-4.6, 5.8], [6.6, 5.8], [6.6, 31], [-4.6, 31]], SAND);
  lay([[-33.4, CZ - 1.9], [-11.4, CZ - 1.9], [-11.4, CZ + 1.9], [-33.4, CZ + 1.9]], SAND);
  lay([[13.4, CZ - 1.9], [39.8, CZ - 1.9], [39.6, CZ + 1.9], [13.4, CZ + 1.9]], SAND);
  lay([[-0.9, -38.6], [2.9, -38.6], [2.9, -17.4], [-0.9, -17.4]], SAND);
  lay([[5.6, 13.6], [19.6, 13.6], [19.6, 17.2], [5.6, 17.2]], SAND);
  // Terracotta bands: a compass rose around the monument and stripes down the avenue.
  const band = (r0: number, r1: number, color: number) => {
    const n = 40;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      const p = (r: number, q: number): P2 => [CX + Math.cos(q) * r, CZ + Math.sin(q) * r];
      s.drape('sidewalk', [p(r0, a), p(r1, a), p(r1, b), p(r0, b)], 0.042, { color, cell: 30 });
    }
  };
  band(12.5, 13.1, 0xc06a44);
  band(8.4, 8.8, 0xc06a44);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, w = 0.16, r = i % 2 ? 11.2 : 12.4;
    const p = (q: number, l: number): P2 => [CX + Math.cos(q) * l, CZ + Math.sin(q) * l];
    s.drape('sidewalk', [p(a, r), p(a + w, 8.9), p(a - w, 8.9)], 0.044, { color: i % 4 === 0 ? 0xb5452a : i % 2 ? 0xd9b07a : 0xcf8a5a, cell: 30 });
  }
  for (let i = 0; i < 8; i++) {
    const z = 9 + i * 2.9;
    s.drape('sidewalk', [[-4.4, z], [1, z - 1.1], [6.4, z], [6.4, z + 0.5], [1, z - 0.6], [-4.4, z + 0.5]], 0.042, { color: i % 2 ? 0xc06a44 : 0xd9b07a, cell: 30 });
  }
  const c = { color: 0xf4efe2 };
  for (const x of [-4.7, 6.7]) s.kerb('sidewalk', [[x, x > 0 ? 17.3 : 7.2], [x, 30.8]], 0.14, 0.18, c);
  s.kerb('sidewalk', [[6.7, 8.0], [6.7, 13.5]], 0.14, 0.18, c);
}

function monument(s: Site) {
  const { a, d } = s, gold = 0xffbb17, green = 0x147249;
  const rays = [0xffefdf, 0x219cd2, 0x29a361, gold, 0xffffff, 0xce4934];
  s.in(CX, 0.18, CZ, 0, () => {
    a.cyl('concrete', 0, -0.35, 0, 2.12, 2.12, 0.5, 32, { color: 0xa55d45 });
    a.cyl('metalPaint', 0, 0.15, 0, 0.4, 0.4, 3.1, 20, { color: green });
    for (const y of [0.28, 0.76, 1.18]) ringSolid(d, 'metalPaint', 0, y, 0, 2.04, 0.045, { color: 0xc4d0be, seg: 32 });
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      d.cyl('metalPaint', 2.04 * Math.sin(angle), 0.13, 2.04 * Math.cos(angle), 0.05, 0.05, 1.08, 6, { color: green });
    }
    s.sign('cristo.plaque', 0, 0.74, 2.13, 1.38, 0.89, { glow: 0.2 });
    a.cyl('metalPaint', 0, 3.15, 0, 1.02, 1.02, 8.82, 32, { color: green });
    for (const [y, r] of [[2.94, 4.35], [7.74, 2], [11.78, 2.04]]) {
      a.cyl('metalPaint', 0, y, 0, r, r, 0.56, 40, { color: gold, bottomCap: true });
      ringSolid(d, 'lampGlow', 0, y + 0.08, 0, r, 0.028, { color: 0xffb83a, seg: 40 });
    }
    for (let i = 0; i < 30; i++) {
      a.push(0, 12.04, 0, i * Math.PI / 15);
      const color = rays[i % rays.length];
      a.tube('metalPaint', [0, 0, 1.95], [0, 0, 5.82], 0.067, 6, { color });
      a.tube('metalPaint', [0, 0, 5.74], [0, 0, 6.52], 0.16, 7, { color, r1: 0.012, caps: true });
      a.pop();
    }
    a.cyl('concrete', 0, 12.34, 0, 0.58, 0.41, 0.22, 14);
    christ(a, 'plaster', 0, 12.56, 0, 0.18);
    s.pillar(0, 0, 0, 2.1, 1.2);
    s.pillar(0, 2.94, 0, 4.35, 0.56);
    s.pillar(0, 3.5, 0, 1.02, 8.82);
  });
  for (let i = 0; i < 4; i++) {
    const q = Math.PI / 4 + (i * Math.PI) / 2, x = CX + Math.cos(q) * 6.6, z = CZ + Math.sin(q) * 6.6;
    d.push(x, s.g(x, z), z, Math.atan2(CX - x, CZ - z));
    d.push(0, 0.3, 0, 0, -0.9);
    rbox(d, 'metalPaint', 0, -0.16, 0, 0.5, 0.36, 0.26, 0.04, { color: 0x2b3238, under: true });
    d.quad('lampGlow', [-0.2, -0.1, 0.135], [0.2, -0.1, 0.135], [0.2, 0.14, 0.135], [-0.2, 0.14, 0.135], { color: 0xfff0d0 });
    d.pop();
    d.pop();
    s.halo(x, 0.7, z, 1.3, 0xa07a48);
  }
  s.halo(CX, 13, CZ + 0.5, 6, 0x3a3222);
  s.groundPool(CX, CZ, 14, 14, 0x3a2c1a);
  // Rings of flowers around the monument, with gaps for the paths.
  for (let i = 0; i < 4; i++) flowerRing(s, CX, CZ, 6.2, 8.1, [0xffffff, PAL.gold, PAL.red], 3.6, { arc: [(i * Math.PI) / 2 + 0.28, ((i + 1) * Math.PI) / 2 - 0.28] });
  for (const r of [6.1, 8.2]) for (let i = 0; i < 4; i++) {
    const p: P2[] = Array.from({ length: 11 }, (_, k) => {
      const q = (i * Math.PI) / 2 + 0.26 + (k / 10) * (Math.PI / 2 - 0.52);
      return [CX + Math.cos(q) * r, CZ + Math.sin(q) * r];
    });
    s.kerb('sidewalk', p, 0.17, 0.16, { color: 0xf4efe2 });
  }
}

function playground(s: Site) {
  const d = s.d, x0 = -27, x1 = -11, z0 = 7, z1 = 24;
  s.pad('sidewalk', x0, z0, x1, z1, 0.03, { color: 0xf0c98a, surface: 'sand', cell: 4 });
  // Border of half-buried tyres, painted by the neighbourhood.
  let n = 0;
  const border = (ax: number, az: number, bx: number, bz: number) => {
    const c = Math.round(Math.hypot(bx - ax, bz - az) / 0.66), rot = Math.atan2(bx - ax, bz - az) + Math.PI / 2;
    for (let i = 0; i < c; i++) {
      const x = lerp(ax, bx, (i + 0.5) / c), z = lerp(az, bz, (i + 0.5) / c);
      d.push(x, s.g(x, z), z, rot);
      d.push(0, 0, 0, 0, Math.PI / 2);
      turn(d, 'metalPaint', 0, -0.08, 0, [[0.14, 0], [0.3, 0], [0.31, 0.08], [0.3, 0.16], [0.14, 0.16]], 8, { arc: -Math.PI, color: FESTA[n++ % FESTA.length] });
      d.pop();
      d.pop();
    }
  };
  border(x0, z0, x0, z1);
  border(x0, z1, x1, z1);
  border(x0, z0, x1 - 6, z0);
  const G = (x: number, z: number) => s.g(x, z) + 0.03;
  // Swings.
  s.in(-23, G(-23, 11), 11, 0.1, () => {
    for (const q of [-2.1, 2.1]) for (const e of [-0.9, 0.9]) d.tube('metalPaint', [q, 0, e], [q, 2.5, 0], 0.05, 6, { color: PAL.red });
    d.tube('metalPaint', [-2.2, 2.5, 0], [2.2, 2.5, 0], 0.055, 7, { color: PAL.gold });
    [-1.2, 0, 1.2].forEach((q, i) => {
      const a = [0.25, -0.12, 0.05][i], sy = 2.5 - 2 * Math.cos(a), sz = 2 * Math.sin(a);
      for (const e of [-0.22, 0.22]) d.tube('metalPaint', [q + e, 2.48, 0], [q + e, sy, sz], 0.012, 3, { color: 0x8a9299 });
      rbox(d, 'metalPaint', q, sy - 0.03, sz, 0.52, 0.05, 0.22, 0.02, { color: [PAL.blue, 0x1fa85a, PAL.pink][i], under: true });
    });
    s.solid(-2.1, 0, 0, 0.2, 2.4, 1.6, 0, 'metal');
    s.solid(2.1, 0, 0, 0.2, 2.4, 1.6, 0, 'metal');
  });
  // Slide tower with a striped roof.
  s.in(-15.2, G(-15.2, 12), 12, -0.5, () => {
    for (const q of [-0.6, 0.6]) for (const e of [-0.6, 0.6]) d.tube('woodPainted', [q, 0, e], [q, 2.7, e], 0.055, 6, { color: PAL.gold });
    d.box('woodPainted', 0, 1.4, 0, 1.3, 0.08, 1.3, { color: 0xc49a6a, bottom: true });
    d.gable('woodPainted', 0, 2.7, 0, 1.4, 0.7, 1.4, { color: PAL.red, over: 0.2, end: 'woodPainted', endColor: PAL.gold });
    for (let i = 0; i < 5; i++) d.tube('metalPaint', [-0.4, 0.25 + i * 0.27, -0.95 + i * 0.07], [0.4, 0.25 + i * 0.27, -0.95 + i * 0.07], 0.022, 5, { color: PAL.blue });
    for (const q of [-0.4, 0.4]) d.tube('metalPaint', [q, 0, -1.02], [q, 2.1, -0.5], 0.028, 5, { color: PAL.blue });
    const P: [number, number][] = [[0.65, 1.46], [1.2, 1.3], [2.4, 0.62], [3.1, 0.36], [3.6, 0.33]];
    for (let i = 1; i < P.length; i++) {
      const [z2, y2] = P[i - 1], [z3, y3] = P[i];
      d.quad('metalPaint', [-0.27, y3, z3], [0.27, y3, z3], [0.27, y2, z2], [-0.27, y2, z2], { color: 0x38b0d8 });
      d.quad('metalPaint', [0.27, y3 - 0.03, z3], [-0.27, y3 - 0.03, z3], [-0.27, y2 - 0.03, z2], [0.27, y2 - 0.03, z2], { color: 0x2a86a8 });
    }
    for (const q of [-0.28, 0.28]) pipe(d, 'metalPaint', P.map(([z, y]) => [q, y + 0.12, z] as [number, number, number]), 0.035, 5, { color: PAL.red });
    s.solid(0, 0, 0, 1.4, 2.9, 1.4, 0, 'wood');
    s.solid(0, 0, 2.2, 0.6, 0.8, 2.8, 0, 'metal');
  });
  // Seesaws.
  for (const [x, z, a, c] of [[-22.5, 18.5, 0.3, PAL.blue], [-20.4, 19.2, 0.22, 0x1fa85a]] as const) s.in(x, G(x, z), z, a, () => {
    d.push(0, 0.55, 0, 0, 0.16);
    d.box('woodPainted', 0, 0, 0, 0.26, 0.06, 3.1, { color: c, bottom: true });
    for (const e of [-1.2, 1.2]) pipe(d, 'metalPaint', [[-0.14, 0.05, e], [-0.14, 0.32, e], [0.14, 0.32, e], [0.14, 0.05, e]], 0.018, 4, { color: PAL.gold });
    d.pop();
    prism(d, 'metalPaint', 0, 0, 0, [[-0.3, 0], [0.3, 0], [0.05, 0.56], [-0.05, 0.56]], 0.12, { rotY: Math.PI / 2, color: PAL.red });
    s.solid(0, 0, 0, 0.4, 0.7, 3, 0, 'wood');
  });
  // Roundabout.
  s.in(-15.4, G(-15.4, 19.6), 19.6, 0, () => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, b = ((i + 1) / 6) * Math.PI * 2;
      d.poly('metalPaint', [[0, 0], [Math.cos(a) * 1.3, Math.sin(a) * 1.3], [Math.cos(b) * 1.3, Math.sin(b) * 1.3]], 0.3, { color: FESTA[i] });
      pipe(d, 'metalPaint', [[Math.cos(a) * 0.2, 0.3, Math.sin(a) * 0.2], [Math.cos(a) * 0.4, 1.0, Math.sin(a) * 0.4], [Math.cos(a) * 1.1, 1.0, Math.sin(a) * 1.1], [Math.cos(a) * 1.22, 0.3, Math.sin(a) * 1.22]], 0.022, 5, { color: 0xffffff });
    }
    turn(d, 'metalPaint', 0, 0, 0, [[0.3, 0], [0.3, 0.2], [1.3, 0.22], [1.32, 0.3]], 18, { color: 0x3a4148 });
    s.pillar(0, 0, 0, 1.3, 0.9, 'metal');
  });
  s.in(-10.6, s.g(-10.6, 25.4), 25.4, 0.5, () => {
    d.box('woodPainted', 0, 0, -0.06, 0.12, 1.9, 0.1, { color: 0x6e4a2c });
    s.sign('play', 0, 1.6, 0.02, 1.35, 0.87);
    d.box('woodPainted', 0, 1.14, -0.02, 1.4, 0.92, 0.05, { color: PAL.gold, bottom: true });
  });
}

function bandstand(s: Site, x: number, z: number) {
  const { a, d } = s;
  s.in(x, s.g(x, z), z, 0, () => {
    const R = 4.1, F = 0.95, n = 8, off = Math.PI / 8;
    const v = (i: number, r: number): P2 => [Math.cos((i / n) * Math.PI * 2 + off) * r, Math.sin((i / n) * Math.PI * 2 + off) * r];
    const ring = Array.from({ length: n }, (_, i) => v(i, R));
    a.walls('plaster', ring, -0.3, F, { color: 0xf0dfc0 });
    a.walls('plaster', Array.from({ length: n }, (_, i) => v(i, R + 0.12)), F - 0.14, F + 0.02, { color: PAL.forest });
    a.poly('sidewalk', Array.from({ length: n }, (_, i) => v(i, R + 0.12)), F + 0.02, { color: 0xc98a62 });
    s.pillar(0, -0.3, 0, R * 0.97, F + 0.32);
    for (let i = 0; i < n; i++) {
      const [px, pz] = v(i, R - 0.2);
      turn(d, 'metalPaint', px, F, pz, [[0.14, 0], [0.14, 0.14], [0.08, 0.22], [0.065, 1.5], [0.065, 2.35], [0.14, 2.5], [0.14, 2.62]], 8, { color: 0xffffff });
      s.pillar(px, F, pz, 0.12, 2.6, 'metal');
      const q = v(i + 1, R - 0.2);
      // Railing everywhere but the steps, scalloped valance all round.
      if (i !== 3) railing(d, 'metalPaint', [[px, pz], q], F, 0.85, { color: PAL.forest, rail: 0xffffff, gap: 0.2 });
      const mx = (px + q[0]) / 2, mz = (pz + q[1]) / 2, rot = Math.atan2(mx, mz), l = Math.hypot(q[0] - px, q[1] - pz);
      d.push(mx, F + 2.3, mz, rot);
      const c = 7;
      for (let k = 0; k < c; k++) prism(d, 'metalPaint', -l / 2 + (l * (k + 0.5)) / c, 0.16, 0, [[-l / c / 2, 0.16], [-l / c / 2, 0], [-l / c / 4, -0.12], [l / c / 4, -0.12], [l / c / 2, 0], [l / c / 2, 0.16]], 0.03, { color: k % 2 ? 0xffffff : PAL.forest });
      d.pop();
    }
    // Two-stage tent roof with a lantern.
    turn(d, 'metalPaint', 0, F + 2.6, 0, [[R + 0.45, 0], [R + 0.45, 0.1], [2.6, 0.95], [1.25, 1.7]], n, { color: 0xc8452e, rotY: off });
    turn(d, 'metalPaint', 0, F + 2.6, 0, [[1.2, 1.55], [0, 0.4], [R + 0.4, 0.02]], n, { color: 0xf4e4c4, rotY: off });
    turn(d, 'metalPaint', 0, F + 4.25, 0, [[1.1, 0], [1.1, 0.55], [1.45, 0.58], [1.45, 0.68], [0.5, 1.2], [0.12, 1.75], [0.12, 2.0], [0, 2.1]], n, { color: PAL.forest, rotY: off });
    d.sphere('lampGlow', 0, F + 2.75, 0, 0.24, 0.2, 0.24, 9, { color: 0xffe9c0 });
    s.halo(0, F + 2.6, 0, 3, 0x8a6a3c);
    s.pool(0, F + 0.06, 0, 4.2, 4.2, 0x5a4222);
    s.in(-R * Math.cos(off) + 0.02, 0, 0, -Math.PI / 2, () => {
      for (let i = 0; i < 4; i++) s.block(a, 'sidewalk', 0, -0.2, 0.95 - i * 0.3, 2.5, 0.2 + ((i + 1) * F) / 5, 0.32, { color: 0xd3c8b2 });
    });
    for (let i = 0; i < 5; i++) chair(d, -1.6 + i * 0.8, F + 0.02, -1.3 - Math.abs(i - 2) * -0.25, 0, 0xffffff);
    speaker(d, 2.3, F + 0.02, 1.6, 0.5, 0.95, 0.42, 0.8);
    speaker(d, -2.3, F + 0.02, 1.9, 0.5, 0.95, 0.42, -0.8);
  });
  flowerRing(s, x, z, 5.0, 6.1, [PAL.gold, PAL.pink], 3, { arc: [-2.6, 2.6] });
  for (const [dx, dz] of [[4.4, 8.4], [-4.6, 7.8]]) lampPost(s, x + dx, z + dz, { globes: 1 });
  bulbs(s, [x - 3.6, 4.4, z + 2], [7.8, 4.0, 15.2], 0.7, 0.7, [0xffd9a0, 0xff9a8a, 0x9ad0ff]);
}

function popcorn(s: Site, x: number, z: number) {
  const d = s.d;
  s.in(x, s.g(x, z) + 0.03, z, -Math.PI / 2, () => {
    rbox(d, 'metalPaint', 0, 0.5, 0, 1.3, 0.62, 0.75, 0.04, { color: PAL.red, under: true });
    s.sign('pipoca', 0, 0.82, 0.385, 1.2, 0.4);
    d.box('metalPaint', 0, 1.12, 0, 1.36, 0.05, 0.8, { color: PAL.gold, bottom: true });
    // Glass case brimming with popcorn.
    for (const [q, e] of [[-0.6, -0.33], [0.6, -0.33], [-0.6, 0.33], [0.6, 0.33]]) d.box('metalPaint', q, 1.17, e, 0.035, 0.66, 0.035, { color: PAL.gold });
    d.sphere('metalPaint', 0, 1.17, 0, 0.56, 0.36, 0.3, 12, { color: 0xfff3c8, half: true });
    for (let i = 0; i < 40; i++) {
      const a = s.rng.range(0, 6.28), r = Math.sqrt(s.rng.next()), px = Math.cos(a) * r * 0.54, pz = Math.sin(a) * r * 0.29;
      d.sphere('metalPaint', px, 1.18 + 0.35 * Math.sqrt(Math.max(0, 1 - r * r)), pz, 0.035, 0.03, 0.035, 5, { color: i % 4 ? 0xfffbe8 : 0xffd76a });
    }
    d.sphere('lampGlow', 0, 1.72, 0, 0.06, 0.05, 0.06, 6, { color: 0xffe9b8 });
    s.halo(0, 1.6, 0.2, 1.4, 0x9a6a34);
    d.gable('metalPaint', 0, 1.83, 0, 1.45, 0.26, 0.9, { color: PAL.red, over: 0.06, end: 'metalPaint', endColor: PAL.gold });
    for (const q of [-0.72, 0.72]) {
      d.push(q, 0.34, -0.05, 0, 0, Math.PI / 2);
      ringSolid(d, 'matte', 0, 0, 0, 0.31, 0.03, { seg: 18, sides: 5, color: 0x1f1f21 });
      for (let i = 0; i < 4; i++) d.tube('metalPaint', [Math.cos(i * 0.785) * 0.3, 0, Math.sin(i * 0.785) * 0.3], [-Math.cos(i * 0.785) * 0.3, 0, -Math.sin(i * 0.785) * 0.3], 0.008, 3, { color: 0xd8dcdf });
      d.pop();
    }
    pipe(d, 'metalPaint', [[-0.4, 1.0, -0.4], [-0.4, 1.05, -0.85], [0.4, 1.05, -0.85], [0.4, 1.0, -0.4]], 0.02, 5, { color: 0xd8dcdf });
    s.solid(0, 0, 0, 1.4, 1.9, 0.9, 0, 'metal');
    parasol(s, -1.3, 0, 0.3, 1.2, 2.4, PAL.red, 0xfff6e6, { tilt: 0.06 });
  });
}

// -------------------------------------------------------------------------------------------- Praça dos Bois

const BX = -2, BZ = 3;

export function buildPracaBois(s: Site, inner: P2[]) {
  s.drape('sidewalk', inner, 0, { color: 0xded2b8, surface: 'concrete' });
  mosaic(s, inner);
  plinth(s, 'garantido', BX - 11.5, BZ - 1);
  plinth(s, 'caprichoso', BX + 11.5, BZ - 1);
  stage(s, BX, -22);
  fountain(s, BX - 20.5, 17, PAL.red);
  fountain(s, BX + 20.5, 17, PAL.blue);
  arch(s, 0, 28.2);
  for (const r of runs(insetRing(inner, 0.7), (_, z) => z < 22 && !(Math.abs(z - BZ) < 4))) hedge(s, r, 0.75, 0.65, { flowers: r[0][0] < 0 ? [PAL.red] : [0x5a8cff], core: s.d });
  for (const x of [-32, -25, 21, 28]) for (const z of [-24, -13]) palm(s, x, z, 7.4);
  for (const [x, z, q] of [[-31, 11, 1], [-31, -4, 1], [27, 11, -1], [27, -4, -1]] as const) {
    bench(s, x, z, (q * Math.PI) / 2, x < 0 ? PAL.red : PAL.blue);
    bench(s, x, z + 2.2, (q * Math.PI) / 2, x < 0 ? PAL.red : PAL.blue);
    potPlant(s, x, s.g(x, z) + 0.02, z - 1.6, 1.7, x < 0 ? PAL.red : PAL.blue, 'fern');
  }
  for (const [x, z] of [[-14, 25], [10.6, 25], [-32, 24], [28, 24], [-30, 4], [26, 4], [-17, -9], [13, -9]]) lampPost(s, x, z, { globes: 3, h: 4.6, color: x < BX ? 0x6a1216 : 0x122f6e, pool: 6.5 });
  for (const [x, z] of [[-13, 22], [9, 22], [-19, -10], [15, -10]]) litterBin(s, x, z, x < BX ? PAL.red : PAL.blue);
  bunting(s.d, [-14, 4.9, 25], [BX - 7.8, 8.2, -18.4], [PAL.red, 0xffffff, PAL.gold], 2.6, 0.42, 0.2);
  bunting(s.d, [10.6, 4.9, 25], [BX + 7.8, 8.2, -18.4], [PAL.blue, 0xffffff, PAL.gold], 2.6, 0.42, 0.2);
}

function mosaic(s: Site, inner: P2[]) {
  const T = 'tileWall' as const;
  const lay = (ring: P2[], color: number, lift: number) => s.drape(T, ring, lift, { color, cell: 60 });
  const p = (r: number, a: number): P2 => [BX + Math.cos(a) * r, BZ + Math.sin(a) * r];
  const side = (a: number) => (Math.cos(a) < 0 ? PAL.red : PAL.blue);
  // Sunburst: long wedges, chequered ring, then the split disc with both emblems.
  const n = 32;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2, h = Math.PI / n;
    lay([p(9.2, a - h), p(i % 2 ? 17.5 : 14.2, a), p(9.2, a + h)], i % 2 ? side(a) : PAL.gold, 0.025);
    lay([p(8.1, a - h), p(9.2, a - h), p(9.2, a + h), p(8.1, a + h)], i % 2 ? 0xffffff : side(a), 0.03);
  }
  for (const q of [0, 1]) {
    const from = q ? -Math.PI / 2 : Math.PI / 2;
    lay(Array.from({ length: 21 }, (_, i) => p(8.1, from + (i / 20) * Math.PI)), q ? PAL.blue : PAL.red, 0.03);
  }
  lay(heartPts(30).map(([x, y]) => [BX - 3.9 + x * 2.3, BZ - y * 2.3]), 0xffffff, 0.045);
  lay(starPts(0.44).map(([x, y]) => [BX + 3.9 + x * 2.7, BZ - y * 2.7]), 0xffffff, 0.045);
  lay([[BX - 0.14, BZ - 8.1], [BX + 0.14, BZ - 8.1], [BX + 0.14, BZ + 8.1], [BX - 0.14, BZ + 8.1]], PAL.gold, 0.045);
  // Triangle frieze along the edge, red to the west and blue to the east.
  for (const r of runs(insetRing(inner, 2.1), () => true)) for (let i = 1; i < r.length; i++) {
    const [ax, az] = r[i - 1], [bx, bz] = r[i], l = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(l / 1.6));
    const cx = -(BX - (ax + bx) / 2), cz = -(BZ - (az + bz) / 2), q = Math.sign(cx * -(bz - az) + cz * (bx - ax));
    const nx = ((bz - az) / l) * q * 1.1, nz = (-(bx - ax) / l) * q * 1.1;
    for (let k = 0; k < m; k++) {
      const x0 = lerp(ax, bx, k / m), z0 = lerp(az, bz, k / m), x1 = lerp(ax, bx, (k + 1) / m), z1 = lerp(az, bz, (k + 1) / m);
      const tri: P2[] = [[x0, z0], [x1, z1], [(x0 + x1) / 2 + nx, (z0 + z1) / 2 + nz]];
      s.drape(T, tri, 0.025, { color: k % 2 ? 0xffffff : x0 < BX ? PAL.red : PAL.blue, cell: 60 });
    }
  }
  // Paths from the arch to the disc, striped in both colours.
  for (let i = 0; i < 9; i++) for (const q of [-1, 1]) {
    const z = BZ + 15 + i * 1.35;
    lay([[BX + 2, z], [BX + 2 + q * 5.2, z + 1.1], [BX + 2 + q * 5.2, z + 1.75], [BX + 2, z + 0.65]], i % 2 ? 0xffffff : q < 0 ? PAL.red : PAL.blue, 0.025);
  }
}

function plinth(s: Site, team: 'garantido' | 'caprichoso', x: number, z: number) {
  const { a, d } = s, red = team === 'garantido', main = red ? PAL.red : PAL.blue;
  s.in(x, s.g(x, z), z, red ? Math.PI / 2 : -Math.PI / 2, () => {
    // Tiled plinth, long axis along the ox.
    for (const [w, l, y, h, c] of [[5.2, 8.4, -0.3, 0.55, 0xffffff], [4.6, 7.8, 0.25, 0.3, main], [3.7, 6.9, 0.55, 1.25, 0xffffff]] as const) a.box('tileWall', 0, y, 0, w, h, l, { color: c });
    a.box('tileWall', 0, 1.75, 0, 4.0, 0.22, 7.2, { color: main, bottom: true });
    for (let i = 0; i < 12; i++) for (const q of [1, -1]) prism(d, 'metalPaint', q * 1.86, 1.15, -3.1 + i * 0.565, [[-0.22, 0], [0, -0.34], [0.22, 0], [0, 0.34]], 0.03, { rotY: Math.PI / 2, color: i % 2 ? PAL.gold : main });
    s.solid(0, -0.3, 0, 4.9, 0.85, 8.1);
    s.solid(0, 0.5, 0, 3.8, 1.5, 7);
    for (const q of [1, -1]) s.sign(red ? 'bois.garantido' : 'bois.caprichoso', q * 1.905, 1.15, 0, 3.2, 1.0, { rotY: (q * Math.PI) / 2, glow: 0.6 });
    s.sign(red ? 'bois.garantido' : 'bois.caprichoso', 0, 1.15, 3.47, 2.6, 0.81, { glow: 0.6 });
    ox(d, team, 0, 1.97, 0.4, 3.3, 0);
    s.solid(0, 1.97, 0, 2.4, 4.6, 6.4);
    for (const [px, pz] of [[2.3, 3.7], [-2.3, 3.7], [2.3, -3.7], [-2.3, -3.7]]) {
      turn(d, 'metalPaint', px, 0.55, pz, [[0.13, 0], [0.16, 0.2], [0.1, 0.2]], 9, { color: 0x2b3238 });
      d.sphere('lampGlow', px, 0.74, pz, 0.11, 0.04, 0.11, 7, { color: red ? 0xffd9c0 : 0xc8dcff });
      s.halo(px, 0.85, pz, 1.2, red ? 0x9a4030 : 0x3a5fb0);
    }
    s.halo(0, 4.4, 1.2, 6, red ? 0x22100c : 0x0a142c);
  });
}

function stage(s: Site, x: number, z: number) {
  const { a, d } = s;
  s.in(x, s.g(x, z), z, 0, () => {
    const W = 17, D = 8, H = 1.15;
    a.box('sidewalk', 0, -0.3, 0, W, H + 0.3, D, { color: 0xcfc4ae });
    s.solid(0, -0.3, 0, W, H + 0.3, D);
    for (let i = 0; i < 17; i++) prism(d, 'metalPaint', -W / 2 + 0.5 + i, 0.6, D / 2 + 0.02, [[-0.5, -0.45], [0.5, -0.45], [0, 0.45]], 0.03, { color: i < 8 ? PAL.red : i > 8 ? PAL.blue : PAL.gold });
    d.box('woodPainted', 0, H, 0, W - 0.1, 0.05, D - 0.1, { color: 0x9a6f42 });
    for (const q of [-1, 1]) for (let i = 0; i < 4; i++) s.block(a, 'sidewalk', q * 6.6, -0.2, D / 2 + 1.05 - i * 0.3, 2, 0.2 + ((i + 1) * H) / 5, 0.32, { color: 0xbfb39c });
    // Backdrop inside a lighting truss.
    d.box('woodPainted', 0, H, -D / 2 + 0.3, 14.4, 6.7, 0.2, { color: 0x2a1a30 });
    s.sign('bois.stage', 0, H + 3.4, -D / 2 + 0.42, 14, 6.36, { glow: 0.55 });
    s.solid(0, H, -D / 2 + 0.3, 14.4, 6.7, 0.3, 0, 'wood');
    const truss = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, n: number) => {
      const horizontal = Math.abs(y1 - y0) < 0.1, e = 0.17;
      const off = horizontal ? [[0, e, e], [0, e, -e], [0, -e, e], [0, -e, -e]] : [[e, 0, e], [e, 0, -e], [-e, 0, e], [-e, 0, -e]];
      for (const o of off) d.tube('metal', [x0 + o[0], y0 + o[1], z0 + o[2]], [x1 + o[0], y1 + o[1], z1 + o[2]], 0.028, 5, { color: 0xc9d0d6 });
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, A = off[i % 4], B = off[(i + 1) % 4];
        d.tube('metal', [lerp(x0, x1, t0) + A[0], lerp(y0, y1, t0) + A[1], lerp(z0, z1, t0) + A[2]], [lerp(x0, x1, t1) + B[0], lerp(y0, y1, t1) + B[1], lerp(z0, z1, t1) + B[2]], 0.014, 4, { color: 0xaab2b8 });
      }
    };
    for (const q of [-7.8, 7.8]) for (const e of [-3.2, 3.6]) {
      truss(q, H, e, q, 8.2, e, 14);
      s.solid(q, H, e, 0.4, 7, 0.4, 0, 'metal');
    }
    truss(-7.8, 8.2, 3.6, 7.8, 8.2, 3.6, 26);
    truss(-7.8, 8.2, -3.2, 7.8, 8.2, -3.2, 26);
    for (const q of [-7.8, 7.8]) truss(q, 8.2, -3.2, q, 8.2, 3.6, 11);
    // Curved canvas roof.
    for (let i = 0; i < 12; i++) {
      const f = (k: number): [number, number] => [lerp(-8.4, 8.4, k / 12), 8.5 + 1.7 * Math.sin((Math.PI * k) / 12)];
      const [x0, y0] = f(i), [x1, y1] = f(i + 1), c = i < 6 ? PAL.red : PAL.blue;
      d.quad('flag', [x0, y0, 4.4], [x1, y1, 4.4], [x1, y1 + 0.3, -3.9], [x0, y0 + 0.3, -3.9], { color: i % 2 ? 0xfff6e6 : c, uv: [0, 0, 1, 0] });
    }
    // Lamps, stacks and monitors.
    for (let i = 0; i < 8; i++) {
      const px = -6.6 + i * 1.88, c = i < 4 ? 0xff5a48 : 0x4a88ff;
      d.push(px, 7.9, 3.6, 0, 2.5);
      d.cyl('metalPaint', 0, 0, 0, 0.13, 0.16, 0.34, 10, { color: 0x1d1f24, bottomCap: true, caps: false });
      d.cyl('lampGlow', 0, 0.33, 0, 0.15, 0.15, 0.02, 10, { color: c });
      d.pop();
      s.halo(px, 7.55, 3.4, 1.2, shade(c, 0.45));
    }
    for (const q of [-1, 1]) for (let i = 0; i < 3; i++) speaker(d, q * 9.5, i * 1.25 - (i ? 0.02 : 0), 1.6, 1.3, 1.24, 1.0, q * -0.12);
    for (const q of [-1, 1]) s.solid(q * 9.5, 0, 1.6, 1.4, 3.8, 1.1);
    for (const q of [-3, 0, 3]) speaker(d, q, H + 0.05, 3.3, 0.7, 0.4, 0.45, Math.PI);
    // Row of ritual drums waiting for the batucada.
    for (let i = 0; i < 5; i++) {
      const px = -2.6 + i * 1.3, c = i < 2 ? PAL.red : i > 2 ? PAL.blue : PAL.gold;
      turn(d, 'metalPaint', px, H + 0.05, -0.6 - Math.abs(i - 2) * 0.25, [[0.3, 0], [0.33, 0.06], [0.33, 0.62], [0.3, 0.68], [0, 0.68]], 14, { color: c, tint: (r, h) => (r < 0.31 && h > 0.6 ? 0xfff3dc : h < 0.07 || h > 0.6 ? 0xd8dcdf : 0xffffff) });
    }
    s.pool(0, H + 0.1, 0.4, 9, 4.4, 0x5a3a2a);
    s.wash(-3.6, H + 3.4, -D / 2 + 0.5, 5, 4, 0x4a1410);
    s.wash(3.6, H + 3.4, -D / 2 + 0.5, 5, 4, 0x10265a);
  });
}

function fountain(s: Site, x: number, z: number, color: number) {
  const { a, d } = s, R = 3.1;
  s.in(x, s.g(x, z), z, 0, () => {
    turn(a, 'tileWall', 0, -0.3, 0, [[R, 0], [R, 0.8], [R + 0.12, 0.82], [R + 0.12, 0.94], [R - 0.38, 0.94], [R - 0.4, 0.5]], 28, { color: 0xffffff });
    for (let i = 0; i < 28; i++) {
      const q = ((i + 0.5) / 28) * Math.PI * 2;
      if (i % 2) prism(d, 'metalPaint', Math.cos(q) * (R + 0.005), 0.25, Math.sin(q) * (R + 0.005), [[-0.2, 0], [0, -0.2], [0.2, 0], [0, 0.2]], 0.04, { rotY: Math.PI / 2 - q, color });
    }
    a.poly('tileWall', circlePts(R - 0.36, 28), 0.42, { color: 0x4fb8cc });
    turn(a, 'tileWall', 0, 0.2, 0, [[0.5, 0], [0.3, 0.3], [0.24, 0.9], [1.25, 1.25], [1.3, 1.34], [1.18, 1.34], [0.2, 1.1]], 20, { color: 0xffffff });
    a.poly('tileWall', circlePts(1.14, 20), 1.5, { color: 0x6fd0e0 });
    turn(d, 'metalPaint', 0, 1.45, 0, [[0.16, 0], [0.1, 0.4], [0.22, 0.5], [0.05, 0.7], [0, 0.72]], 12, { color: PAL.gold });
    s.pillar(0, -0.3, 0, R + 0.1, 1.24);
    const rng = s.rng;
    for (let i = 0; i < 46; i++) {
      const q = rng.range(0, 6.28), v = rng.range(0.5, 0.9);
      s.puff([0, 2.15, 0], [Math.cos(q) * v, rng.range(3.6, 4.4), Math.sin(q) * v], { phase: rng.next(), life: rng.range(1.0, 1.2), from: 0.05, to: 0.16, gravity: 9.8, alpha: 0.6 });
    }
    for (let i = 0; i < 72; i++) {
      const q = ((i % 12) / 12) * Math.PI * 2;
      s.puff([Math.cos(q) * (R - 0.6), 0.55, Math.sin(q) * (R - 0.6)], [-Math.cos(q) * 1.45, 4.1, -Math.sin(q) * 1.45], { phase: rng.next(), life: 0.92, from: 0.035, to: 0.1, gravity: 9.8, alpha: 0.65 });
    }
    s.halo(0, 1.6, 0, 3.4, mix(0x000000, color, 0.3));
    for (let i = 0; i < 6; i++) {
      const q = (i / 6) * Math.PI * 2;
      d.sphere('lampGlow', Math.cos(q) * 2.1, 0.44, Math.sin(q) * 2.1, 0.09, 0.03, 0.09, 6, { color: mix(color, 0xffffff, 0.5) });
    }
  });
}

/** Festival gate: two painted pylons with emblems and the name between them, 12 m clear. */
function arch(s: Site, x: number, z: number) {
  const { a, d } = s;
  const y = s.g(x, z);
  for (const q of [-1, 1]) {
    const c = q < 0 ? PAL.red : PAL.blue, px = x + q * 7;
    a.box('tileWall', px, y - 0.4, z, 1.7, 1.2, 1.7, { color: 0xffffff });
    rbox(a, 'tileWall', px, y + 0.8, z, 1.15, 5.6, 1.15, 0.12, { color: c });
    s.solid(px, y - 0.4, z, 1.7, 7, 1.7);
    for (let i = 0; i < 6; i++) for (const e of [1, -1]) prism(d, 'metalPaint', px, y + 1.4 + i * 0.86, z + e * 0.59, [[-0.42, 0], [0, -0.36], [0.42, 0], [0, 0.36]], 0.04, { color: i % 2 ? PAL.gold : 0xffffff });
    const pts = q < 0 ? heartPts(26) : starPts(0.44);
    prism(d, 'metalPaint', px, y + 7.35, z, pts, 0.42, { scale: 0.95, bevel: 0.08, color: c });
    prism(d, 'metalPaint', px, y + 7.35, z, pts, 0.3, { scale: 1.12, color: PAL.gold });
    s.halo(px, y + 7.35, z + 0.4, 2.2, shade(c, 0.4));
  }
  for (const h of [5.0, 6.15]) d.tube('metal', [x - 6.4, y + h, z], [x + 6.4, y + h, z], 0.07, 7, { color: 0xc9d0d6 });
  for (const q of [1, -1]) s.sign('bois.sign', x, y + 5.58, z + q * 0.14, 8.6, 1.61, { rotY: q > 0 ? 0 : Math.PI, glow: 0.8 });
  d.box('metalPaint', x, y + 4.75, z, 8.8, 1.66, 0.2, { color: PAL.gold, bottom: true });
  s.solid(x, y + 4.8, z, 13, 1.6, 0.4);
  bunting(d, [x - 6.4, y + 4.7, z + 0.2], [x + 6.4, y + 4.7, z + 0.2], [PAL.red, 0xffffff, PAL.blue, PAL.gold], 0.5, 0.32);
}
