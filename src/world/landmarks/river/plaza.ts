/** Praça da Catedral: Portuguese paving, parterres, a tiered fountain, the patron saint and a bandstand. */
import * as THREE from 'three';
import { clamp, TAU } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { Block } from '../../layout';
import { fountainWater } from './fountain';
import { bench, bulb, bulbs, bunting, C, flowerBand, flowers, hedge, lampPost, royalPalm, tuft } from './goods';
import { arcature, ball, column, loft, ngon, type P2, pipe, pyramid, railing, shade, trim } from './kit';
import type { NightLights } from './lights';
import type { Site } from './site';
import type { V3 } from '../../../gfx/batcher';

const STONE = 0xe9e0cd, SPRING: V3 = [0, 0, 166.4];

/** Rectangle whose corners give way to a circular clearing. */
function bedRing(x0: number, z0: number, x1: number, z1: number, cut?: [number, number, number]): P2[] {
  const corners: P2[] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  if (!cut) return corners;
  const [cx, cz, r] = cut;
  const out: P2[] = [];
  corners.forEach(([x, z], i) => {
    if (Math.hypot(x - cx, z - cz) >= r) return void out.push([x, z]);
    const sx = x === x0 ? 1 : -1, sz = z === z0 ? 1 : -1;
    const onX: P2 = [cx + sx * Math.sqrt(r * r - (z - cz) ** 2), z], onZ: P2 = [x, cz + sz * Math.sqrt(r * r - (x - cx) ** 2)];
    // Walking order alternates between arriving along x and along z.
    const [p, q] = i % 2 === 0 ? [onZ, onX] : [onX, onZ];
    const a0 = Math.atan2(p[1] - cz, p[0] - cx);
    let da = Math.atan2(q[1] - cz, q[0] - cx) - a0;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    for (let k = 0; k <= 8; k++) out.push([cx + Math.cos(a0 + (da * k) / 8) * r, cz + Math.sin(a0 + (da * k) / 8) * r]);
  });
  return out;
}

const area = (p: P2[]) => p.reduce((a, [x, z], i) => { const [u, w] = p[(i + p.length - 1) % p.length]; return a + u * z - x * w; }, 0);

/** Stone edging of a closed ring lying on the ground; grows inwards. */
function edging(s: Site, ring: P2[], width: number, height: number, color: number) {
  const b = s.main;
  const up = ring.map(([x, z]): P2 => [x, -z]);
  b.push(0, 0, 0, 0, -Math.PI / 2);
  trim(b, 'concrete', area(up) > 0 ? up : up.reverse(), width, height, { color, closed: true });
  b.pop();
}

/** Raised lawn with stone edging and a collider that wheels can climb. */
function bed(s: Site, ring: P2[]) {
  const H = 0.17;
  s.main.poly('grass', ring, H - 0.03, { color: 0xeaf2c8 });
  edging(s, ring, 0.2, H, STONE);
  const n = ring.length, v: number[] = [], idx: number[] = [];
  const sg = Math.sign(area(ring));
  ring.forEach(([x, z], i) => {
    const [ax, az] = ring[(i + n - 1) % n], [bx, bz] = ring[(i + 1) % n];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    v.push(x, H, z, x + ((bz - az) / l) * sg * 0.22, -0.03, z - ((bx - ax) / l) * sg * 0.22);
  });
  for (let i = 0; i < n; i++) {
    const a = i * 2, c = ((i + 1) % n) * 2;
    if (sg > 0) idx.push(a, c, a + 1, c, c + 1, a + 1);
    else idx.push(a, a + 1, c, c, a + 1, c + 1);
  }
  for (const f of THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), [])) idx.push(f[0] * 2, f[2] * 2, f[1] * 2);
  s.mesh(v, idx, { surface: 'grass', tag: 'lawn' });
}

function planting(s: Site, x0: number, z0: number, x1: number, z1: number, rng: Rng, avoid: (x: number, z: number) => boolean) {
  const b = s.fine, y = 0.14;
  // Ribbons of flowers just inside the edging.
  const palettes = [[C.red, 0xff7a5a, C.white], [C.gold, C.orange, 0xfff0a0], [C.pink, C.white, C.lilac], [C.blue, C.lilac, C.white]];
  const pal = rng.pick(palettes);
  const run = (ax: number, az: number, bx: number, bz: number) => {
    // Split where the ribbon would cross the round clearing.
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 1.6);
    let from = -1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, blocked = avoid(ax + (bx - ax) * t, az + (bz - az) * t);
      if (!blocked && from < 0) from = t;
      if (from >= 0 && (blocked || i === n)) {
        const to = blocked ? (i - 1) / n : 1;
        if ((to - from) * L > 1.2) flowerBand(b, ax + (bx - ax) * from, az + (bz - az) * from, ax + (bx - ax) * to, az + (bz - az) * to, y - 0.02, pal, rng);
        from = -1;
      }
    }
  };
  run(x0 + 0.6, z1 - 0.62, x1 - 0.6, z1 - 0.62);
  run(x0 + 0.62, z0 + 0.6, x0 + 0.62, z1 - 1.1);
  run(x1 - 0.62, z0 + 0.6, x1 - 0.62, z1 - 1.1);
  for (let i = 0; i < ((x1 - x0) * (z1 - z0)) / 40; i++) {
    const x = rng.range(x0 + 1.8, x1 - 1.8), z = rng.range(z0 + 1.4, z1 - 1.8);
    if (avoid(x, z)) continue;
    const k = rng.next();
    if (k < 0.4) tuft(b, x, y, z, 9, rng.range(0.7, 1.15), rng.pick([0xa82a3e, 0xd8902a, 0x7aa83a]), rng, { width: 0.085, tip: rng.pick([0xf0c040, 0xf06a4a, 0x9ed23a]) });
    else if (k < 0.75) tuft(b, x, y, z, 10, rng.range(0.5, 0.9), 0x4f8f36, rng, { width: 0.05, droop: 0.5 });
    else for (let q = 0; q < 3; q++) flowers(b, x + rng.range(-0.6, 0.6), y, z + rng.range(-0.6, 0.6), rng.range(0.35, 0.55), rng.pick(pal), rng, 7);
  }
}

function fountain(s: Site, night: NightLights): THREE.Mesh {
  const [fx, , fz] = SPRING;
  s.in(fx, 0, fz, 0, () => {
    const b = s.main, R = 3.7;
    // Lobed basin: octagonal rim with corner piers.
    b.lathe('concrete', 0, 0, 0, [[R + 0.55, 0], [R + 0.55, 0.13], [R + 0.22, 0.13], [R + 0.18, 0.2], [R + 0.05, 0.42], [R + 0.26, 0.52], [R + 0.26, 0.64], [R - 0.12, 0.64], [R - 0.16, 0.52], [R - 0.16, 0.1]], 32, { color: STONE });
    b.cyl('concrete', 0, 0.1, 0, R, R, 0.02, 32, { color: 0x2f9fb0 });
    for (let i = 0; i < 8; i++) {
      const [x, z] = ngon(8, R + 0.1, Math.PI / 8)[i];
      b.push(x, 0, z, Math.PI / 2 - Math.PI / 8 - (i * TAU) / 8);
      b.box('concrete', 0, 0, 0, 0.7, 0.8, 0.6, { color: STONE });
      b.box('concrete', 0, 0.8, 0, 0.84, 0.1, 0.74, { color: 0xf6eedc, bottom: true });
      ball(b, 'concrete', 0, 1.07, 0, 0.2, 0xf6eedc, 1);
      b.pop();
    }
    b.lathe('concrete', 0, 0.1, 0, [[0.95, 0], [0.95, 0.42], [0.6, 0.55], [0.42, 0.9], [0.5, 1.15], [0.34, 1.28], [0.5, 1.38], [1.35, 1.66], [1.62, 1.8], [1.64, 1.9], [1.5, 1.88], [1.2, 1.76], [0.3, 1.68]], 20, { color: 0xf1e8d4 });
    b.lathe('concrete', 0, 1.78, 0, [[0.3, 0], [0.24, 0.35], [0.32, 0.6], [0.2, 0.72], [0.3, 0.8], [0.78, 0.98], [0.95, 1.08], [0.96, 1.16], [0.84, 1.14], [0.6, 1.04], [0.16, 1]], 18, { color: 0xf1e8d4 });
    // Bronze pirarucu standing on its tail, spouting.
    const st: [number, number][] = [[0, 0.05], [0.14, 0.14], [0.34, 0.19], [0.62, 0.17], [0.86, 0.1], [0.98, 0.07]];
    b.lathe('metalPaint', 0, 2.76, 0, st.map(([y, r]): P2 => [r, y]), 9, { color: 0x4f9a86 });
    for (const a of [0, TAU / 3, (2 * TAU) / 3]) {
      const [c, k] = [Math.cos(a), Math.sin(a)];
      b.quad('metalPaint', [c * 0.12, 2.8, k * 0.12], [c * 0.42, 2.72, k * 0.42], [c * 0.36, 3.02, k * 0.36], [c * 0.16, 3.1, k * 0.16], { color: 0x5fae98 });
      b.quad('metalPaint', [c * 0.42, 2.72, k * 0.42], [c * 0.12, 2.8, k * 0.12], [c * 0.16, 3.1, k * 0.16], [c * 0.36, 3.02, k * 0.36], { color: 0x5fae98 });
    }
    s.post(0, -0.1, 0, R + 0.32, 0.74, { tag: 'fountain' });
    s.post(0, 0, 0, 1.1, 2.6, { tag: 'fountain' });
    s.lamp(0, 1.1, 0, 9, 0x8fe0ff, 0.9);
    // Paving rose around the basin.
    for (const [r0, r1, col, h] of [[R + 0.55, R + 1.35, 0xc05a40, 0.02], [R + 1.35, R + 1.55, 0xf6eedc, 0.026], [R + 2.6, R + 2.85, 0x3a5f9a, 0.02]] as const)
      s.fine.poly('concrete', ngon(48, r1), h, { color: col, holes: [ngon(48, r0).reverse()] });
  });
  const water = fountainWater(
    [{ r: 3.56, y: 0.47 }, { r: 1.42, y: 1.95 }, { r: 0.8, y: 2.89 }],
    [
      { r0: 0.02, y0: 3.72, r1: 0.62, y1: 2.9, rise: 0.75, n: 7, width: 0.05 },
      { r0: 0.94, y0: 2.94, r1: 1.24, y1: 1.96, rise: 0.02, n: 16, width: 0.085 },
      { r0: 1.62, y0: 2.0, r1: 2.12, y1: 0.48, rise: 0.02, n: 26, width: 0.1 },
      { r0: 3.35, y0: 0.5, r1: 2.0, y1: 0.48, rise: 1.25, n: 8, width: 0.06, phase: 0.5 },
    ],
    night,
  );
  water.position.copy(s.main.world(fx, 0, fz));
  return water;
}

/** Bronze Our Lady of Mount Carmel, the Child on her arm and a halo of stars. */
function statue(s: Site, x: number, z: number) {
  s.in(x, 0, z, 0, () => {
    const b = s.main, bronze = 0xb98a4a, light = 0xe8c98a;
    b.box('concrete', 0, 0, 0, 3.4, 0.24, 3.4, { color: STONE });
    b.box('concrete', 0, 0.24, 0, 2.7, 0.24, 2.7, { color: 0xf3ead6 });
    b.box('brick', 0, 0.48, 0, 1.75, 1.9, 1.75, { color: 0xffe0cc });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('plaster', sx * 0.8, 0.48, sz * 0.8, 0.28, 1.9, 0.28, { color: 0xfff3dc });
    b.box('plaster', 0, 0.48, 0, 2, 0.26, 2, { color: 0xfff3dc });
    b.box('plaster', 0, 2.38, 0, 2.05, 0.14, 2.05, { color: 0xfff3dc, bottom: true });
    b.box('plaster', 0, 2.52, 0, 2.3, 0.18, 2.3, { color: STONE, bottom: true });
    s.signs.quad(b, 'plaque', 0, 1.05, 0.89, 1.25);
    s.solid(0, 0, 0, 2.7, 2.7, 2.7);

    b.push(0, 2.7, 0);
    b.sphere('metalPaint', 0, 0.02, 0, 0.72, 0.3, 0.72, 14, { color: 0x6fb8a0, half: true });
    // Robe: a folded cone, wider at the hem, leaning into the hip that carries the Child.
    const levels: [number, number, number, number][] = [[0.18, 0.56, 0.5, 0], [0.6, 0.45, 0.4, 0.02], [1.2, 0.36, 0.31, 0.05], [1.62, 0.3, 0.25, 0.03], [1.95, 0.4, 0.24, 0], [2.18, 0.34, 0.2, 0], [2.3, 0.13, 0.13, 0.01]];
    const rows = levels.map(([y, rx, rz, dx], j) => Array.from({ length: 21 }, (_, i): V3 => {
      const a = -(i / 20) * TAU, f = 1 + 0.09 * Math.cos(a * 8 + j * 0.3) * clamp(1 - j / 5);
      return [dx + Math.cos(a) * rx * f, y, Math.sin(a) * rz * f];
    }));
    loft(b, 'metalPaint', rows, { color: (j) => (j < 4 ? bronze : shade(bronze, 1.1)) });
    // Mantle falling from the head to the ground, open at the front.
    const veil: [number, number, number][] = [[0.2, 0.66, 0.58], [1.0, 0.52, 0.44], [1.8, 0.5, 0.34], [2.2, 0.4, 0.28], [2.42, 0.2, 0.22], [2.66, 0.19, 0.2], [2.78, 0.03, 0.03]];
    loft(b, 'metalPaint', veil.map(([y, rx, rz]) => Array.from({ length: 15 }, (_, i): V3 => {
      const a = -(0.8 + (i / 14) * (TAU - 1.6)) + Math.PI / 2;
      return [Math.cos(a) * rx, y, Math.sin(a) * rz - 0.03];
    })), { color: light });
    ball(b, 'metalPaint', 0.01, 2.5, 0.06, 0.145, 0xe0b078, 1, 1.2);
    pipe(b, 'metalPaint', [[-0.36, 2.06, 0.05], [-0.46, 1.72, 0.2], [-0.26, 1.62, 0.42]], (t) => 0.1 - 0.03 * t, 7, { color: bronze });
    pipe(b, 'metalPaint', [[0.36, 2.06, 0.05], [0.5, 1.68, 0.16], [0.3, 1.58, 0.36]], (t) => 0.1 - 0.03 * t, 7, { color: bronze });
    ball(b, 'metalPaint', 0.34, 1.86, 0.28, 0.17, light, 1, 1.4);
    ball(b, 'metalPaint', 0.34, 2.17, 0.3, 0.1, 0xe0b078, 1);
    ball(b, 'metalPaint', -0.24, 1.6, 0.46, 0.05, 0xe0b078);
    // Scapular in the right hand.
    b.box('metalPaint', -0.25, 1.3, 0.48, 0.13, 0.17, 0.03, { color: 0x7a4a24, bottom: true });
    b.tube('metalPaint', [-0.25, 1.46, 0.48], [-0.24, 1.6, 0.47], 0.01, 3, { color: 0x7a4a24 });
    b.lathe('metalPaint', 0.01, 2.7, 0.05, [[0.14, 0], [0.19, 0.2], [0.15, 0.17], [0.12, 0.02]], 8, { color: C.gold });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ball(b, 'metalPaint', 0.01 + Math.cos(a) * 0.46, 2.58 + Math.sin(a) * 0.46, -0.06, 0.05, C.gold);
    }
    pipe(b, 'metalPaint', ngon(16, 0.46).concat([[0.46, 0]]).map(([p, q]): V3 => [0.01 + p, 2.58 + q, -0.06]), 0.014, 4, { color: C.gold });
    b.pop();
  });
  s.lamp(x, 2.4, z + 3.4, 7, 0xffd9a0, 1);
}

/** Iron-lace bandstand on a brick drum. */
function coreto(s: Site, x: number, z: number) {
  s.in(x, 0, z, 0, () => {
    const b = s.main, R = 3.5, F = 0.95, H = 3.3, green = 0x1f6a52, white = 0xfff6e6;
    const oct = (r: number) => ngon(8, r, Math.PI / 8);
    b.walls('brick', oct(R), 0, F, { color: 0xffe6d2 });
    b.walls('plaster', oct(R + 0.1), 0, 0.22, { color: white });
    b.walls('plaster', oct(R + 0.14), F - 0.16, F + 0.02, { color: white });
    b.poly('plaster', oct(R + 0.14), F - 0.16, { color: white, down: true });
    b.poly('concrete', oct(R + 0.14), F + 0.02, { color: 0xe8b98c });
    const p = oct(R - 0.12), side = 2 * R * Math.sin(Math.PI / 8), apo = (R - 0.12) * Math.cos(Math.PI / 8);
    for (let i = 0; i < 8; i++) {
      const [px, pz] = p[i], [qx, qz] = p[(i + 1) % 8];
      column(b, 'metalPaint', px, F, pz, 0.075, H, { color: green, cap: C.gold, seg: 8 });
      // Side 1 faces south (+z): that is where the steps arrive.
      if (i !== 1) railing(b, 'metalPaint', [[px, F, pz], [qx, F, qz]], { h: 0.92, color: green, top: C.gold, post: 0, gap: 0.16, r: 0.024 });
      b.push(Math.sin((i * TAU) / 8) * apo, 0, Math.cos((i * TAU) / 8) * apo, (i * TAU) / 8);
      arcature(b, 'metalPaint', -side / 2 + 0.1, side / 2 - 0.1, F + H - 0.55, 1, { h: 0.55, rise: 0.42, depth: 0.04, color: green, seg: 10, back: true, z: -0.02 });
      arcature(b, 'metalPaint', -side / 2 - 0.12, side / 2 + 0.12, F + H - 0.24, 9, { h: 0.2, depth: 0.03, color: white, seg: 3, z: 0.34, back: true });
      b.pop();
    }
    // Ogee roof: three stacked rings of facets.
    const prof: P2[] = [[R + 0.45, F + H], [R - 0.9, F + H + 0.75], [1.35, F + H + 1.75], [0.85, F + H + 2.35]];
    for (let k = 0; k < prof.length - 1; k++) {
      const lo = oct(prof[k][0]), hi = oct(prof[k + 1][0]);
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        b.quad('metalPaint', [lo[j][0], prof[k][1], lo[j][1]], [lo[i][0], prof[k][1], lo[i][1]], [hi[i][0], prof[k + 1][1], hi[i][1]], [hi[j][0], prof[k + 1][1], hi[j][1]], { color: i % 2 ? 0xd8503a : 0xf0e6d0 });
        b.tube('metalPaint', [lo[i][0], prof[k][1] + 0.03, lo[i][1]], [hi[i][0], prof[k + 1][1] + 0.03, hi[i][1]], 0.05, 4, { color: C.gold });
      }
    }
    b.poly('plaster', oct(R + 0.4), F + H + 0.01, { color: 0xf2e6cc, down: true });
    b.walls('metalPaint', oct(0.8), F + H + 2.35, F + H + 2.85, { color: green });
    pyramid(b, 'metalPaint', oct(1), F + H + 2.85, F + H + 3.7, { color: 0xc8402c });
    ball(b, 'metalPaint', 0, F + H + 3.78, 0, 0.14, C.gold, 1);
    b.tube('metalPaint', [0, F + H + 3.8, 0], [0, F + H + 4.5, 0], 0.025, 4, { color: C.gold });
    for (let i = 0; i < 4; i++) b.box('concrete', 0, 0, apo + 1.36 - i * 0.32, 1.9, 0.24 * (i + 1), 0.34, { color: i % 2 ? STONE : 0xf3ead6 });
    for (const q of [-1, 1]) {
      b.box('brick', q * 1.12, 0, apo + 0.85, 0.34, F + 0.12, 1.5, { color: 0xffe6d2 });
      b.box('plaster', q * 1.12, F + 0.12, apo + 0.85, 0.46, 0.1, 1.62, { color: white });
    }
    bulb(s, b, 0, F + H - 0.35, 0, 0.2, 2.4);
    b.tube('metalPaint', [0, F + H - 0.2, 0], [0, F + H, 0], 0.02, 4, { color: C.black });
    s.lamp(0, F + H - 0.5, 0, 10, 0xffc27a, 1.5);
    s.post(0, 0, 0, R, F + 0.9, { tag: 'coreto' });
    s.solid(0, 0, apo + 0.85, 2.5, F, 1.6);
  });
}

export function buildPlaza(s: Site, block: Block, night: NightLights): THREE.Mesh {
  const rng = new Rng(1613);
  const b = s.main;
  b.poly('calcadao', block.inner, 0, { color: 0xffffff });
  edging(s, block.inner, 0.3, 0.012, 0xcfc6b4);
  const flat: number[] = [], tri: number[] = [];
  block.inner.forEach(([x, z]) => flat.push(x, 0, z));
  for (const f of THREE.ShapeUtils.triangulateShape(block.inner.map(([x, z]) => new THREE.Vector2(x, z)), [])) tri.push(f[0], f[2], f[1]);
  s.mesh(flat, tri, { surface: 'concrete', tag: 'plaza' });

  const water = fountain(s, night);
  statue(s, -47, 160.6);
  coreto(s, 47, 161.6);

  for (const sd of [-1, 1]) {
    const node: [number, number, number] = [sd * 47, sd < 0 ? 160.6 : 161.6, 7.6];
    const south = sd < 0 ? 168.9 : 173.8;
    const north = sd < 0 ? 108.5 : 120.5;
    const nearNode = (x: number, z: number) => Math.hypot(x - node[0], z - node[1]) < node[2] + 0.75;
    const beds: [number, number, number, number, boolean][] = [
      [24, 156.5, 43.8, south, true], [50.2, 156.5, 77, south, true],
      [27, 137, 43.8, 151.5, false], [50.2, 137, 77, 151.5, false],
      [27, north, 43.8, 132, false], [50.2, north, 77, 132, false],
    ];
    for (const [a, z0, c, z1, front] of beds) {
      const [x0, x1] = sd > 0 ? [a, c] : [-c, -a];
      bed(s, bedRing(x0, z0, x1, z1, front ? node : undefined));
      planting(s, x0, z0, x1, z1, rng, nearNode);
    }
    // Hedges close the garden towards the side streets and leave the avenue side open.
    for (const [z0, z1] of [[north + 1.6, 131], [138, 150.5], [157.5, south - 1]]) hedge(s, sd * 78.6, z0, sd * 78.6, z1, { y: 0, h: 0.8, w: 0.7 });
    for (const [x0, x1] of [[28, 43], [51, 76]]) hedge(s, sd * x0, 134.5 + 2, sd * x1, 136.5, { h: 0.55, w: 0.5, color: 0x8ab04e });
    for (const [x, z, h] of [[27.5, south - 3.4, 11.5], [34, south - 3.4, 12.6], [27.5, 159.4, 12], [59.5, south - 3.4, 11], [66.5, south - 3.4, 12.2], [73.5, south - 3.4, 10.8], [30, 140.5, 12.5], [30, 128, 13]] as const) royalPalm(s, sd * x, z, h, rng, 0.12);

    for (const [x, z] of [[8.6, 160.2], [8.6, 172.2], [21.6, 158], [21.6, sd < 0 ? 171.5 : 174.5], [40, 153.9], [54.5, 153.9], [47, 142], [24.6, 144], [24.6, 128], [47, 126]] as const) lampPost(s, sd * x, z, { rot: x === 47 ? Math.PI / 2 : 0, power: 1.2 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.52;
      bench(s, node[0] + Math.sin(a) * 6.6, node[1] + Math.cos(a) * 6.6, a + Math.PI, { color: sd < 0 ? 0xc65a48 : 0x4f7fc0 });
    }
    bench(s, sd * 22.7, 162.5, -sd * Math.PI / 2, {});
    bench(s, sd * 22.7, 167, -sd * Math.PI / 2, {});
    for (const x of [33, 60, 68]) bench(s, sd * x, 152.6, 0, {});

    // Festival strings from the façade corners to two painted masts.
    const mast: V3 = [sd * 19.6, 0, 172.8];
    s.fine.tube('metalPaint', mast, [mast[0], 6.4, mast[2]], 0.07, 7, { color: sd < 0 ? C.red : C.blue, r1: 0.05 });
    ball(s.fine, 'metalPaint', mast[0], 6.45, mast[2], 0.13, C.gold, 1);
    s.post(mast[0], 0, mast[2], 0.12, 5);
    const cols = sd < 0 ? [C.red, C.white, C.gold, C.white] : [C.blue, C.white, C.gold, C.white];
    bunting(s.fine, [sd * 12.9, 8.8, 150.8], [mast[0], 6.2, mast[2]], 1.2, cols);
    bunting(s.fine, [sd * 38.6, 5.2, 172.4], [mast[0], 6.2, mast[2]], 0.9, cols);
    bulbs(s, [sd * 12.9, 8.3, 150.8], [mast[0], 5.8, mast[2]], 1.3);
    s.fine.tube('metalPaint', [sd * 38.6, 0, 172.4], [sd * 38.6, 5.4, 172.4], 0.055, 6, { color: C.white });
    s.post(sd * 38.6, 0, 172.4, 0.1, 5);
  }

  // Parish notice board: the July novena.
  s.in(-13.6, 0, 172.6, 0.25, () => {
    const f = s.fine;
    for (const x of [-1.75, 1.75]) f.box('woodPainted', x, 0, 0, 0.12, 2.35, 0.12, { color: 0x7a4a22 });
    s.signs.quad(f, 'festa', 0, 1.35, 0.07, 3.4, 0.62);
    f.box('woodPainted', 0, 1.3, 0, 3.5, 0.72, 0.08, { color: 0x7a4a22, bottom: true });
    f.gable('woodPainted', 0, 2.3, 0, 3.8, 0.3, 0.5, { over: 0.1, thick: 0.05, color: 0xb4562e });
    s.solid(0, 0, 0, 3.6, 2, 0.25, { surface: 'wood' });
  });
  return water;
}
