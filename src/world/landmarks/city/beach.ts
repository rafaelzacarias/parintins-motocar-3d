/** Balneário Cantagalo: thatched bar, palapas, pier with swan boats, hammocks and volleyball on a sandy bowl. */
import { lerp } from '../../../core/math';
import type { V3 } from '../../../gfx/batcher';
import { WATER_Y } from '../../terrain';
import { railing } from './joinery';
import { canoe, paddle, swanBoat } from './parked';
import { acaiClump, bush, palm } from './plants';
import { bottle, bulbs, bunting, chair, crate, FESTA, PAL, parasol, pendant, plasticTable, speaker } from './props';
import { type B, cloth, pipe, rbox, ringSolid, shade, turn } from './shapes';
import type { Site } from './site';
import { hammock } from './garage';

const WOOD = 0xb08a5e, POST = 0x7d5f3f;

export function buildCantagalo(s: Site) {
  bar(s);
  terrace(s);
  for (const [x, z, r] of [[14, 6.5, 1.7], [20.5, 3.6, 1.6], [26, 7, 1.75], [2.6, 0.6, 1.55], [-25, 9.5, 1.7]] as const) palapa(s, x, z, r);
  pier(s);
  hammocks(s);
  volley(s);
  shore(s);
  for (const [x, z, h] of [[24, 13, 7.5], [30, 9, 6.6], [-20, 11.2, 7.2], [-31, 4, 6.8], [8.6, 11.6, 7.6], [33, 1, 6.2], [-34, 13, 7.8]] as const) palm(s, x, z, h, { lean: s.rng.range(-1.4, 1.4) });
  acaiClump(s, -23.4, 22.8, 8);
  acaiClump(s, 21, 14.2, 7.4);
  for (const [x, z, r] of [[12, 13.6, 0.9], [27, 14.6, 1], [-17, 11.8, 0.9], [-28, 12, 1.1]] as const) bush(s, x, z, r, { flowers: [PAL.pink, PAL.gold] });
}

/** Ragged palm-straw roof: overlapping skirts with frayed hems. */
export function straw(s: Site, x: number, y: number, z: number, w: number, h: number, dd: number, over = 0.7) {
  const b = s.a, layers = 4;
  for (let i = 0; i < layers; i++) {
    const t0 = i / layers, t1 = (i + 1) / layers + 0.05;
    const k = (t: number) => 1 - t * 0.94;
    const hx0 = (w / 2 + over) * k(t0) + 0.12, hz0 = (dd / 2 + over) * k(t0) + 0.12, hx1 = Math.max((w / 2 + over) * k(t1), (w - dd) / 2), hz1 = (dd / 2 + over) * k(Math.min(1, t1));
    const y0 = y + h * t0 - 0.12, y1 = y + h * Math.min(1, t1);
    const c = { color: shade(0xffffff, 0.86 + ((i * 3) % 4) * 0.06) };
    b.quad('thatch', [x - hx0, y0, z + hz0], [x + hx0, y0, z + hz0], [x + hx1, y1, z + hz1], [x - hx1, y1, z + hz1], c);
    b.quad('thatch', [x + hx0, y0, z - hz0], [x - hx0, y0, z - hz0], [x - hx1, y1, z - hz1], [x + hx1, y1, z - hz1], c);
    b.quad('thatch', [x + hx0, y0, z + hz0], [x + hx0, y0, z - hz0], [x + hx1, y1, z - hz1], [x + hx1, y1, z + hz1], c);
    b.quad('thatch', [x - hx0, y0, z - hz0], [x - hx0, y0, z + hz0], [x - hx1, y1, z + hz1], [x - hx1, y1, z - hz1], c);
    fringe(s, x, y0, z, hx0, hz0, i === 0 ? 0.34 : 0.18);
  }
  // Underside and ridge roll.
  const ux = w / 2 + over, uz = dd / 2 + over;
  b.quad('thatch', [x - ux, y - 0.14, z - uz], [x + ux, y - 0.14, z - uz], [x + ux, y - 0.14, z + uz], [x - ux, y - 0.14, z + uz], { color: 0x9a8a68 });
  const r = Math.max(0.2, (w - dd) / 2);
  s.d.push(x, y + h + 0.02, z, Math.PI / 2);
  pipe(s.d, 'woodPainted', [[0, 0, -r - 0.3], [0, 0.03, 0], [0, 0, r + 0.3]], 0.17, 7, { color: 0xb59a62, caps: true });
  s.d.pop();
}

/** Hanging straw ends around a rectangle. */
function fringe(s: Site, x: number, y: number, z: number, hx: number, hz: number, l: number) {
  const step = 0.36, b = s.a;
  const side = (n: number, p: (t: number) => [number, number], ox: number, oz: number) => {
    for (let i = 0; i < n; i++) {
      const [ax, az] = p(i / n), [bx, bz] = p((i + 1) / n), k = l * s.rng.range(0.6, 1.2), mx = (ax + bx) / 2 + ox * 0.05, mz = (az + bz) / 2 + oz * 0.05;
      const c = { color: shade(0xffffff, s.rng.range(0.7, 1)) };
      b.triangle('thatch', [ax, y + 0.02, az], [mx, y - k, mz], [bx, y + 0.02, bz], c);
      b.triangle('thatch', [bx, y + 0.02, bz], [mx, y - k, mz], [ax, y + 0.02, az], c);
    }
  };
  const nx = Math.round((hx * 2) / step), nz = Math.round((hz * 2) / step);
  side(nx, (t) => [x - hx + t * hx * 2, z + hz], 0, 1);
  side(nx, (t) => [x + hx - t * hx * 2, z - hz], 0, -1);
  side(nz, (t) => [x + hx, z + hz - t * hz * 2], 1, 0);
  side(nz, (t) => [x - hx, z - hz + t * hz * 2], -1, 0);
}

/** Level timber deck on stilts over the slope. */
function deck(s: Site, x0: number, z0: number, x1: number, z1: number, y: number, color = WOOD) {
  const { a, d } = s, w = x1 - x0, l = z1 - z0, n = Math.max(1, Math.round(l / 0.28));
  for (let i = 0; i < n; i++) a.box('woodPainted', (x0 + x1) / 2, y - 0.07, z0 + ((i + 0.5) * l) / n, w, 0.07, l / n - 0.025, { color: shade(color, 0.86 + ((i * 7) % 5) * 0.05), bottom: true });
  a.box('woodPainted', (x0 + x1) / 2, y - 0.3, z1 - 0.06, w, 0.23, 0.1, { color: POST });
  a.box('woodPainted', (x0 + x1) / 2, y - 0.3, z0 + 0.06, w, 0.23, 0.1, { color: POST });
  s.solid((x0 + x1) / 2, y - 0.3, (z0 + z1) / 2, w, 0.3, l, 0, 'wood');
  const nx = Math.max(1, Math.round(w / 2.6)), nz = Math.max(1, Math.round(l / 2.6));
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
    const x = lerp(x0 + 0.15, x1 - 0.15, i / nx), z = lerp(z0 + 0.15, z1 - 0.15, k / nz), g = Math.max(s.g(x, z) - 0.4, -6);
    if (y - g > 0.3) d.tube('woodPainted', [x, g, z], [x, y - 0.1, z], 0.085, 6, { color: POST });
  }
}

const BAR: [number, number, number, number] = [-17.5, 4.5, -5.5, 11.5];

function bar(s: Site) {
  const { a, d } = s, [x0, z0, x1, z1] = BAR, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const y = Math.max(s.g(x0, z1), s.g(x1, z1)) + 0.12, H = 2.75;
  deck(s, x0, z0, x1, z1, y);
  for (let i = 0; i <= 3; i++) for (const z of [z0 + 0.3, z1 - 0.3]) {
    const x = lerp(x0 + 0.3, x1 - 0.3, i / 3);
    pipe(d, 'woodPainted', [[x, y, z], [x + 0.03, y + H * 0.5, z], [x, y + H, z]], 0.11, 7, { color: 0x9a7650 });
    s.pillar(x, y, z, 0.13, H, 'wood');
  }
  for (const z of [z0 + 0.3, z1 - 0.3]) d.tube('woodPainted', [x0, y + H, z], [x1, y + H, z], 0.1, 6, { color: 0x9a7650 });
  straw(s, cx, y + H + 0.1, cz, x1 - x0, 3.1, z1 - z0, 1.1);
  // Back wall with shelves, long counter towards the lake.
  a.box('woodPainted', cx, y, z1 - 1.7, 6.4, 2.6, 0.12, { color: 0x1f9fb5 });
  s.solid(cx, y, z1 - 1.7, 6.4, 2.6, 0.2, 0, 'wood');
  for (const h of [1.25, 1.75, 2.2]) {
    d.box('woodPainted', cx, y + h, z1 - 1.92, 5.8, 0.04, 0.26, { color: 0xffe0a0, bottom: true });
    for (let i = 0; i < 22; i++) if (!s.rng.chance(0.15)) bottle(d, cx - 2.75 + i * 0.26, y + h + 0.04, z1 - 1.92, s.rng.pick([0x2f7d3a, 0x6b3a12, PAL.gold, PAL.red, 0xe8f4f0, 0x2f7fd0]), s.rng.range(0.22, 0.34));
  }
  for (let i = 0; i < 16; i++) a.box('woodPainted', cx - 3 + i * 0.4, y, z1 - 3.4, 0.37, 1.02, 0.09, { color: FESTA[i % 5] });
  rbox(a, 'woodPainted', cx, y + 1.02, z1 - 3.36, 6.7, 0.08, 0.66, 0.03, { color: 0xe0b878 });
  s.solid(cx, y, z1 - 3.36, 6.7, 1.1, 0.66, 0, 'wood');
  for (let i = 0; i < 6; i++) stool(d, cx - 2.7 + i * 1.08, y, z1 - 4.15, FESTA[(i * 2 + 1) % 6]);
  // Coconuts, blender, till.
  for (let i = 0; i < 7; i++) d.sphere('matte', cx + 1.7 + (i % 3) * 0.24, y + 1.21 + (i > 4 ? 0.18 : 0), z1 - 3.4 + Math.floor(i / 3) * 0.2 - 0.1, 0.12, 0.13, 0.12, 9, { color: i % 2 ? 0x5a9a34 : 0x76ab3a });
  rbox(d, 'metalPaint', cx - 2.6, y + 1.1, z1 - 3.3, 0.34, 0.24, 0.3, 0.03, { color: 0x3a4148 });
  s.sign('canta.main', cx, y + H + 0.62, z1 + 1.42, 5.8, 1.81, { glow: 0.45 });
  s.sign('canta.main', cx, y + H + 0.62, z0 - 1.42, 5.8, 1.81, { rotY: Math.PI, glow: 0.45 });
  for (const q of [1, -1]) d.box('woodPainted', cx, y + H - 0.33, q > 0 ? z1 + 1.36 : z0 - 1.36, 6, 1.9, 0.07, { color: 0x14606e, bottom: true });
  s.sign('canta.menu', x0 + 2.0, y + 1.55, z1 - 1.62, 1.1, 1.4, { glow: 0.4 });
  s.sign('canta.menu', x1 - 2.0, y + 1.55, z1 - 1.78, 1.1, 1.4, { rotY: Math.PI, glow: 0.4 });
  for (const x of [cx - 3.4, cx, cx + 3.4]) pendant(s, x, y + H + 0.2, cz - 0.6, 0.55, 0xc9a15c, 0.34, 1.9);
  speaker(d, x0 + 0.9, y, z0 + 0.9, 0.55, 1.05, 0.5, 2.6);
  chair(d, x0 + 1.9, y, z0 + 1.5, 2.8, PAL.gold);
  plasticTable(d, x0 + 2.7, y, z0 + 1.6, 0.2, PAL.gold);
  chair(d, x0 + 3.5, y, z0 + 1.7, -1.7, PAL.gold);
  railing(d, 'woodPainted', [[x0 + 2.2, z0 + 0.1], [x1 - 0.1, z0 + 0.1], [x1 - 0.1, z1 - 0.1]], y, 0.95, { color: 0xffe0a0, rail: 0x1f9fb5, cross: true });
  // Flight down to the terrace.
  const low = s.g(-11.5, 4.2) + 0.1, n = Math.max(3, Math.round((y - low) / 0.2));
  for (let i = 1; i < n; i++) {
    const top = lerp(y, low, i / n), z = z0 - i * 0.28;
    a.box('woodPainted', x0 + 1.15, top - 0.07, z + 0.14, 1.7, 0.07, 0.32, { color: i % 2 ? 0xc49a68 : 0xb08a5e, bottom: true });
    s.solid(x0 + 1.15, low, z + 0.14, 1.7, top - low, 0.28, 0, 'wood');
  }
  // Steps from the road side.
  for (let i = 0; i < 4; i++) {
    const z = z1 + 0.25 + i * 0.36, top = lerp(y, s.g(cx + 3.6, z1 + 1.9), (i + 1) / 5);
    a.box('woodPainted', cx + 3.6, top - 0.5, z, 2.2, 0.5, 0.38, { color: 0xa9835a });
    s.solid(cx + 3.6, top - 0.5, z, 2.2, 0.5, 0.38, 0, 'wood');
  }
  bulbs(s, [x0 - 0.6, y + H - 0.1, z0 - 0.8], [x1 + 0.6, y + H - 0.1, z0 - 0.8], 0.25, 0.5, [0xffd9a0, 0xff8a7a, 0x8ad0ff, 0xffe27a]);
  bunting(d, [x1 + 0.6, y + H, z0 - 0.6], [5.6, s.g(5.6, -1) + 3.0, -1.6], FESTA, 0.7, 0.32);
  s.pool(cx, y + 0.02, cz - 1, 7, 4.2, 0x6a4420);
}

function stool(b: B, x: number, y: number, z: number, color: number) {
  turn(b, 'metalPaint', x, y + 0.66, z, [[0.15, 0], [0.18, 0.03], [0.18, 0.07], [0, 0.08]], 11, { color });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.09 + 0.4;
    b.tube('metalPaint', [x + Math.cos(a) * 0.19, y, z + Math.sin(a) * 0.19], [x + Math.cos(a) * 0.1, y + 0.67, z + Math.sin(a) * 0.1], 0.014, 5, { color: 0xc9d0d6 });
  }
  ringSolid(b, 'metalPaint', x, y + 0.26, z, 0.16, 0.01, { seg: 11, sides: 4, color: 0xc9d0d6 });
}

function terrace(s: Site) {
  // Lower deck in front of the bar with tables under parasols.
  const y = s.g(-11.5, 4.2) + 0.1, x0 = -18, x1 = -5, z0 = -0.2, z1 = 4.3;
  deck(s, x0, z0, x1, z1, y, 0xc49a68);
  railing(s.d, 'woodPainted', [[x0 + 0.1, z1 - 0.2], [x0 + 0.1, z0 + 0.1], [x0 + 5, z0 + 0.1]], y, 0.92, { color: 0xffe0a0, rail: 0x1f9fb5, cross: true });
  railing(s.d, 'woodPainted', [[x1 - 4.6, z0 + 0.1], [x1 - 0.1, z0 + 0.1], [x1 - 0.1, z1 - 0.2]], y, 0.92, { color: 0xffe0a0, rail: 0x1f9fb5, cross: true });
  const set = (x: number, z: number, c: number, k0: number, k1: number) => {
    plasticTable(s.d, x, y, z, 0.1, c);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + s.rng.range(-0.2, 0.2);
      chair(s.d, x + Math.sin(a) * 0.76, y, z + Math.cos(a) * 0.76, a + Math.PI, c);
    }
    bottle(s.d, x + 0.1, y + 0.735, z, 0x6b3a12);
    s.d.cyl('metalPaint', x - 0.15, y + 0.735, z + 0.1, 0.16, 0.18, 0.03, 12, { color: 0xffffff });
    parasol(s, x, y, z, 1.5, 2.35, k0, k1);
    s.solid(x, y, z, 1, 0.75, 1, 0, 'metal');
  };
  set(-15.4, 2.1, 0xffffff, PAL.red, 0xffffff);
  set(-11.6, 2.2, PAL.gold, PAL.blue, 0xffffff);
  set(-7.6, 2.1, 0xffffff, 0x1fa85a, PAL.gold);
  for (let i = 0; i < 5; i++) {
    const z = z0 - 0.2 - i * 0.36, top = y - 0.16 * (i + 1);
    if (top < s.g(-11.4, z) - 0.05) break;
    s.a.box('woodPainted', -11.2, top - 0.08, z, 2.6, 0.08, 0.36, { color: 0xb08a5e, bottom: true });
    s.solid(-11.2, top - 0.5, z, 2.6, 0.5, 0.36, 0, 'wood');
  }
}

/** Round straw parasol over a small level stand. */
function palapa(s: Site, x: number, z: number, r: number) {
  const { a, d } = s, y = s.g(x, z) + 0.34, h = 2.35;
  turn(a, 'woodPainted', x, y - 1.1, z, [[1.5, 0], [1.5, 1.02], [1.44, 1.08], [0, 1.08]], 14, { color: WOOD });
  s.pillar(x, y - 1.1, z, 1.5, 1.08, 'wood');
  pipe(d, 'woodPainted', [[x, y, z], [x + 0.04, y + 1.4, z], [x, y + h + 0.6, z]], 0.075, 7, { color: 0x9a7650 });
  s.pillar(x, y, z, 0.1, h, 'wood');
  for (let i = 0; i < 3; i++) {
    const k = 1 - i * 0.28, yy = y + h - 0.12 + i * 0.36;
    turn(a, 'thatch', x, yy, z, [[r * 0.5 * k, 0.12], [r * k + 0.04, -0.04], [r * k * 0.52, 0.42], [0.06, 0.62]], 16, { color: shade(0xffffff, 0.84 + i * 0.08) });
    const n = Math.round(22 * k);
    for (let q = 0; q < n; q++) {
      const t0 = (q / n) * Math.PI * 2, t1 = ((q + 1) / n) * Math.PI * 2, tm = (t0 + t1) / 2, R = r * k + 0.03;
      const A: V3 = [x + Math.cos(t0) * R, yy - 0.02, z + Math.sin(t0) * R], C: V3 = [x + Math.cos(t1) * R, yy - 0.02, z + Math.sin(t1) * R], M: V3 = [x + Math.cos(tm) * R * 1.03, yy - 0.18 - s.rng.range(0, 0.16), z + Math.sin(tm) * R * 1.03];
      const c = { color: shade(0xffffff, s.rng.range(0.68, 0.96)) };
      a.triangle('thatch', A, C, M, c);
      a.triangle('thatch', C, A, M, c);
    }
  }
  const c = s.rng.pick([PAL.gold, 0xffffff, PAL.red, 0x1f9fb5]);
  plasticTable(d, x + 0.62, y, z, 0.3, c);
  for (const [q, e, t] of [[-0.35, 0.8, 2.4], [-0.55, -0.6, 0.9], [0.8, 0.86, 3.3]]) chair(d, x + q, y, z + e, t, c);
  d.sphere('matte', x + 0.55, y + 0.86, z - 0.1, 0.12, 0.13, 0.12, 9, { color: 0x6aa338 });
  d.tube('metalPaint', [x + 0.55, y + 0.95, z - 0.1], [x + 0.62, y + 1.14, z - 0.06], 0.008, 4, { color: PAL.red });
}

function pier(s: Site) {
  const { a, d } = s, water = WATER_Y - s.place.y, y = water + 0.72, X = 6.5, z0 = -31, W = 2.2;
  // The head of the pier meets the sand exactly where the bank is at deck height.
  let z1 = 0;
  while (z1 > -14 && s.g(X, z1) > y + 0.03) z1 -= 0.1;
  deck(s, X - W / 2, z0, X + W / 2, z1, y);
  deck(s, X - 4.2, z0 - 5.4, X + 4.2, z0, y);
  for (let i = 0; i <= 8; i++) for (const q of [-1, 1]) {
    const z = lerp(z0 + 0.8, z1 - 0.8, i / 8);
    d.tube('woodPainted', [X + q * (W / 2 + 0.06), y - 0.4, z], [X + q * (W / 2 + 0.06), y + 0.95, z], 0.075, 7, { color: i % 2 ? 0xfaf6ea : 0x2f7fd0, caps: true });
    if (i === 8) continue;
    const zb = lerp(z0 + 0.8, z1 - 0.8, (i + 1) / 8);
    pipe(d, 'metalPaint', [[X + q * (W / 2 + 0.06), y + 0.82, z], [X + q * (W / 2 + 0.06), y + 0.62, (z + zb) / 2], [X + q * (W / 2 + 0.06), y + 0.82, zb]], 0.022, 5, { color: 0xe8dcb8 });
  }
  // Shelter at the end with benches and a ladder into the lake.
  const cz = z0 - 2.7, H = 2.5;
  for (const [q, e] of [[-3.6, -2.2], [3.6, -2.2], [-3.6, 2.2], [3.6, 2.2]]) {
    d.tube('woodPainted', [X + q, y, cz + e], [X + q, y + H, cz + e], 0.09, 7, { color: 0x9a7650 });
    s.pillar(X + q, y, cz + e, 0.1, H, 'wood');
  }
  straw(s, X, y + H + 0.05, cz, 7.2, 2.1, 4.4, 0.7);
  hammock(s, [X - 3.6, y + 1.7, cz - 2.1], [X + 3.6, y + 1.7, cz - 2.1], [PAL.red, 0xffe0a0, PAL.blue]);
  for (const q of [-3.2, 3.2]) {
    a.box('woodPainted', X + q, y + 0.4, cz + 0.3, 0.45, 0.07, 3, { color: 0xffe0a0, bottom: true });
    for (const e of [-1, 1.6]) d.box('woodPainted', X + q, y, cz + e, 0.36, 0.4, 0.1, { color: POST });
  }
  for (const q of [-0.3, 0.3]) d.tube('metal', [X + 1.6 + q, y + 0.9, z0 - 5.45], [X + 1.6 + q, water - 1.2, z0 - 5.5], 0.03, 6, { color: 0xd8dde2 });
  for (let i = 0; i < 5; i++) d.tube('metal', [X + 1.3, y - 0.25 - i * 0.3, z0 - 5.5], [X + 1.9, y - 0.25 - i * 0.3, z0 - 5.5], 0.022, 5, { color: 0xd8dde2 });
  pendant(s, X, y + H + 0.1, cz, 0.4, 0xc9a15c, 0.3, 1.8);
  s.pool(X, y + 0.02, cz, 5, 3, 0x5a3a1c);
  bulbs(s, [X - 1.16, y + 2.3, z1 - 0.8], [X - 1.16, y + 2.4, z0], 0.5, 0.8, [0xffd9a0, 0x8ad0ff, 0xff9a8a]);
  for (const z of [z1 - 0.8, (z0 + z1) / 2]) d.tube('woodPainted', [X - 1.16, y, z], [X - 1.16, y + 2.4, z], 0.05, 6, { color: 0xfaf6ea });
  // Life buoy and boards at the entrance.
  s.in(X + 2.5, s.g(X + 2.5, z1 + 1.6), z1 + 1.6, 0.25, () => {
    for (const q of [-0.8, 0.8]) d.box('woodPainted', q, -0.3, -0.05, 0.09, 2.2, 0.09, { color: POST });
    d.box('woodPainted', 0, 0.85, 0, 1.9, 1.2, 0.05, { color: 0x8f2456, bottom: true });
    s.sign('canta.pedalinho', 0, 1.45, 0.035, 1.8, 1.16, { glow: 0.25 });
    s.sign('canta.pedalinho', 0, 1.45, -0.035, 1.8, 1.16, { rotY: Math.PI, glow: 0.25 });
  });
  d.push(X - 1.2, y + 1.35, z1 - 0.72, 0, Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const c = i % 2 ? 0xffffff : 0xe8352b, t = (i / 8) * Math.PI * 2;
    pipe(d, 'metalPaint', Array.from({ length: 4 }, (_, k) => [Math.cos(t + (k / 3) * 0.785) * 0.3, 0, Math.sin(t + (k / 3) * 0.785) * 0.3] as V3), 0.075, 7, { color: c });
  }
  d.pop();

  // Fleet: swans on both sides, canoes tied to the posts.
  swanBoat(d, X - 2.5, water - 0.16, -12.5, 2.9, 0xffffff, PAL.red);
  swanBoat(d, X - 2.7, water - 0.16, -17.2, 3.5, 0xffd3e2, PAL.blue);
  swanBoat(d, X + 2.7, water - 0.16, -15, -2.8, 0xfff2c8, 0x1fa85a);
  canoe(d, X + 2.3, water - 0.2, -21.5, 0.12, 5.2, 0x2f7fd0, PAL.gold);
  canoe(d, X - 2.2, water - 0.2, -23.5, -0.08, 4.6, 0xd7141a, 0xffffff);
  for (const [x, z, l] of [[X - 2.5, -12.5, 2.6], [X - 2.7, -17.2, 2.6], [X + 2.7, -15, 2.6], [X + 2.3, -21.5, 5], [X - 2.2, -23.5, 4.4]]) s.solid(x, water - 0.3, z, 1.5, 0.9, l, 0, 'wood');
}

function hammocks(s: Site) {
  // Long straw shelter with a row of hammocks facing the water.
  const { d } = s, x0 = 13, x1 = 25, z = -0.6, y = Math.max(s.g(x0, z + 1.4), s.g(x1, z + 1.4)) + 0.05, H = 2.5, n = 4;
  deck(s, x0 - 0.4, z - 1.5, x1 + 0.4, z + 1.7, y, 0xbf9464);
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n);
    for (const e of [-1.1, 1.3]) {
      pipe(d, 'woodPainted', [[x, y, z + e], [x + 0.04, y + 1.2, z + e], [x, y + H, z + e]], 0.085, 6, { color: 0x9a7650 });
      s.pillar(x, y, z + e, 0.1, H, 'wood');
    }
    if (i < n) hammock(s, [x + 0.1, y + 1.75, z - 0.9 + (i % 2) * 0.3], [x + (x1 - x0) / n - 0.1, y + 1.75, z + 0.4 + (i % 2) * 0.3], [[PAL.red, 0xffffff, PAL.red], [PAL.blue, 0xffc21c, PAL.blue], [0x1fa85a, 0xffe0a0, PAL.orange], [PAL.purple, 0xffffff, PAL.pink]][i]);
  }
  straw(s, (x0 + x1) / 2, y + H + 0.05, z + 0.1, x1 - x0 + 0.6, 1.9, 3.4, 0.7);
  bulbs(s, [x0, y + H - 0.1, z - 1.9], [x1, y + H - 0.1, z - 1.9], 0.2, 0.6);
}

function volley(s: Site) {
  const d = s.d, x = -26.5, z = 1.2;
  // Court along the contour line; the net leans the way every beach net leans.
  const p: V3[] = [-4.2, 4.2].map((q) => [x + q, s.g(x + q, z), z]);
  p.forEach((v, i) => {
    d.tube('woodPainted', v, [v[0] + (i ? 0.1 : -0.12), v[1] + 2.6, v[2]], 0.055, 6, { color: 0xffc21c });
    s.pillar(v[0], v[1], v[2], 0.08, 2.5, 'wood');
    d.tube('metalPaint', [v[0], v[1] + 2.5, v[2]], [v[0] + (i ? 1.5 : -1.5), s.g(v[0] + (i ? 1.5 : -1.5), z), z], 0.01, 3, { color: 0xffffff });
  });
  const y0 = p[0][1], y1 = p[1][1];
  s.net([[p[0][0], y0 + 1.5, z], [p[1][0], y1 + 1.5, z], [p[1][0], y1 + 2.42, z], [p[0][0], y0 + 2.42, z]], 0.16, 0xffffff);
  for (const h of [1.5, 2.42]) cloth(d, [p[0][0], y0 + h - 0.05, z + 0.01], [p[1][0], y1 + h - 0.05, z + 0.01], [p[1][0], y1 + h + 0.05, z + 0.01], [p[0][0], y0 + h + 0.05, z + 0.01], 0xffffff);
  const bx = x + 1.6, bz = z + 2.2;
  d.sphere('matte', bx, s.g(bx, bz) + 0.11, bz, 0.12, 0.12, 0.12, 12, { color: 0xffe27a });
  for (const q of [-0.4, 0.4]) ringSolid(d, 'matte', bx, s.g(bx, bz) + 0.11 + q * 0.12, bz, 0.105, 0.012, { seg: 12, sides: 4, color: PAL.blue });
}

function shore(s: Site) {
  const d = s.d;
  // Canoes drawn up on the sand, towels, coolers, a bored lifeguard's chair.
  const beached = (x: number, z: number, rot: number, L: number, c: number, k: number) => {
    d.push(x, s.g(x, z) + 0.02, z, rot);
    const slope = Math.atan2(s.g(x + Math.sin(rot), z + Math.cos(rot)) - s.g(x - Math.sin(rot), z - Math.cos(rot)), 2);
    d.push(0, 0, 0, 0, -slope);
    canoe(d, 0, 0, 0, 0, L, c, k, 0.12);
    paddle(d, 0.35, 0.44, -0.9, 0.1);
    d.pop();
    d.pop();
    s.solid(x, s.g(x, z) - 0.3, z, 0.9, 0.9, L * 0.8, rot, 'wood');
  };
  beached(-3.0, -1.6, 0.25, 5, 0x1fa85a, 0xffffff);
  beached(-0.6, -1.9, 0.05, 4.7, PAL.gold, PAL.red);
  beached(28.6, -0.8, -0.3, 5.2, 0x8a5a34, 0xffe0a0);
  swanBoat(d, 11.2, s.g(11.2, -2.0) - 0.12, -2.0, 2.6, 0xffffff, PAL.purple);
  s.solid(11.2, s.g(11.2, -2), -2, 1.5, 1.6, 2.4, 2.6, 'metal');
  for (const [x, z, c, k] of [[-8.6, -2.4, PAL.red, 0xffffff], [-13.8, -2.6, PAL.blue, PAL.gold], [17, 2.8, 0xff6fae, 0xffffff], [-20.4, 0.6, 0x1fa85a, 0xffffff]] as const) {
    const P = (u: number, v: number): V3 => [x + u, s.g(x + u, z + v) + 0.03, z + v];
    for (let i = 0; i < 6; i++) cloth(d, P(-0.4, 0.85 - i * 0.28), P(0.4, 0.85 - i * 0.28), P(0.4, 0.57 - i * 0.28), P(-0.4, 0.57 - i * 0.28), i % 2 ? k : c);
  }
  for (const [x, z, c0, c1] of [[-9.8, -2.0, PAL.gold, PAL.red], [18.4, 3.0, PAL.blue, 0xffffff]] as const) parasol(s, x, s.g(x, z), z, 1.35, 2.2, c0, c1, { tilt: 0.12 });
  crate(d, -8.0, s.g(-8, -1.4), -1.4, 0.4, 0.6, 0.36, 0.42, 0xe8352b);
  // Lifeguard chair.
  s.in(-20.4, s.g(-20.4, -2.6), -2.6, Math.PI, () => {
    for (const q of [-0.5, 0.5]) for (const e of [-0.45, 0.45]) d.tube('woodPainted', [q * 1.25, -0.3, e * 1.3], [q, 2.0, e], 0.05, 6, { color: 0xffffff });
    d.box('woodPainted', 0, 1.95, 0, 1.15, 0.08, 1.05, { color: PAL.red, bottom: true });
    d.box('woodPainted', 0, 2.03, -0.45, 1.15, 0.8, 0.07, { color: PAL.red });
    for (let i = 0; i < 5; i++) d.box('woodPainted', 0, 0.2 + i * 0.36, 0.6 - i * 0.025, 1.05, 0.06, 0.07, { color: 0xffffff, bottom: true });
    s.sign('canta.agua', 0, 1.25, 0.68, 1.15, 0.66);
    s.solid(0, -0.2, 0, 1.2, 2.9, 1.2, 0, 'wood');
  });
}
