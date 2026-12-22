/** Gelo Iceberg do Norte: insulated blue-white factory with a berg on the roofline, loading dock and an ice chute. */
import { lerp } from '../../../core/math';
import type { V3 } from '../../../gfx/batcher';
import { doorway, windowUnit } from './joinery';
import { banana, palm, weeds } from './plants';
import { condenser, drum, extinguisher, PAL, pallet, tyre } from './props';
import { type B, circlePts, mix, pipe, prism, rbox, ringSolid, shade, turn } from './shapes';
import type { Site } from './site';

const WHITE = 0xf4f8fa, BLUE = 0x1688d8, NAVY = 0x0b4f98, ICE = 0xd9f2ff;

export function buildIceFactory(s: Site) {
  const { a, d } = s;
  s.pad('concrete', -12, -9, 12, 9.25, 0.02, { cell: 1.6, surface: 'concrete', tint: (x, z) => {
    // Permanent puddle of meltwater in front of the dock.
    const wet = Math.exp(-((x + 3.5) ** 2 / 20 + (z - 6.4) ** 2 / 5));
    return shade(mix(0xcfcabf, 0x7f98a6, wet * 0.75), 0.96 + 0.05 * Math.sin(x * 1.6) * Math.sin(z * 1.9));
  } });
  const x0 = -11.6, x1 = 11.6, z0 = -8.7, z1 = 3.6, cx = 0, cz = (z0 + z1) / 2, w = x1 - x0, l = z1 - z0, H = 5.6;
  const F = Math.max(s.g(x0, z1), s.g(x1, z1), s.g(0, z0)) + 0.95;
  // Dock level body: panelled cold store on a stout plinth.
  a.box('concrete', cx, F - 1.9, cz, w + 0.1, 1.9, l + 0.1, { color: 0xb9b3a6 });
  a.box('plaster', cx, F, cz, w, H, l, { color: WHITE, skip: '+y' });
  a.box('plaster', cx, F, cz, w + 0.05, 0.55, l + 0.05, { color: NAVY, skip: '+y' });
  a.box('plaster', cx, F + H - 0.5, cz, w + 0.08, 0.5, l + 0.08, { color: BLUE, topColor: 0xaeb8bd });
  s.solid(cx, F - 1.9, cz, w, H + 2, l);
  for (let i = 0; i <= 14; i++) d.box('metalPaint', x0 + (i * w) / 14, F + 0.55, z1 + 0.02, 0.07, H - 1.05, 0.05, { color: 0xc9d8e0, skip: '+y' });

  // Jagged berg along the parapet, two depths of ice and hanging icicles.
  const crest = (seed: number, k: number): [number, number][] => {
    const p: [number, number][] = [[x0 - 0.1, 0]];
    const n = 19;
    for (let i = 0; i <= n; i++) {
      const t = i / n, m = Math.sin(t * Math.PI) ** 0.8;
      p.push([lerp(x0, x1, t), 0.25 + k * m * (0.6 + 0.75 * (((i * 37 + seed * 11) % 10) / 10)) + (i % 2 ? 0.45 * k * m : 0)]);
    }
    p.push([x1 + 0.1, 0]);
    return p;
  };
  prism(a, 'plaster', 0, F + H - 0.05, z1 - 0.1, crest(3, 1.5), 0.45, { color: 0xffffff, side: 0xbfe6fa, bevel: 0.05 });
  prism(a, 'plaster', 0, F + H - 0.05, z1 - 0.9, crest(8, 2.5), 0.5, { color: 0xc4e9fb, side: 0x9fd4ee, bevel: 0.05 });
  for (let i = 0; i < 44; i++) {
    const x = x0 + 0.2 + i * ((w - 0.4) / 43), h = 0.22 + ((i * 17) % 7) * 0.1;
    d.push(x, F + H - 0.48, z1 + 0.1, 0, Math.PI);
    d.cyl('metalPaint', 0, 0, 0, 0.075, 0.004, h, 5, { color: i % 3 ? 0xe4f6ff : 0xbfe6fa });
    d.pop();
  }
  s.sign('gelo.main', 3.4, F + H + 0.42, z1 + 0.42, 9.4, 1.71, { glow: 0.75 });
  d.box('metalPaint', 3.4, F + H - 0.5, z1 + 0.3, 9.6, 1.84, 0.14, { color: 0xffffff, bottom: true });
  // The mural everybody photographs.
  s.sign('gelo.mural', 6.4, F + 2.62, z1 + 0.05, 9.0, 4.0, { glow: 0.16 });
  for (const x of [3.2, 6.4, 9.6]) {
    pipe(d, 'metalPaint', [[x, F + 4.75, z1], [x, F + 4.98, z1 + 0.4], [x, F + 4.88, z1 + 0.85]], 0.022, 5, { color: NAVY });
    d.push(x, F + 4.78, z1 + 0.9, 0, 0.5);
    turn(d, 'metalPaint', 0, 0, 0, [[0.18, 0], [0.1, 0.1], [0, 0.13]], 10, { color: NAVY });
    d.sphere('lampGlow', 0, 0.02, 0, 0.09, 0.04, 0.09, 6, { color: 0xeaf6ff });
    d.pop();
    s.halo(x, F + 4.75, z1 + 0.9, 0.9, 0x6a8090);
  }
  dock(s, F);
  chute(s, F);
  roofPlant(s, F + H);

  // Right-hand corner: office door, thermometer, price list.
  const gy = s.g(10.4, 4.2);
  doorway(s, 10.5, F - 0.95 + 0.0, z1 + 0.06, 0.95, 2.1, { color: BLUE, frame: 0xffffff });
  s.sign('gelo.temp', 1.15, F + 1.95, z1 + 0.05, 1.25, 1.75, { glow: 0.4 });
  s.sign('gelo.price', 8.4, F - 0.42, z1 + 0.08, 1.9, 0.81, { glow: 0.3 });
  penguin(d, 8.6, gy, 5.3, 1.0, 0.35);
  s.pillar(8.6, gy, 5.3, 0.42, 1.7, 'metal');
  extinguisher(d, 11.35, gy + 0.6, z1 + 0.06);
  // Side elevations keep their rhythm.
  for (const [x, q] of [[x0, -1], [x1, 1]] as const) s.in(x, 0, cz, (q * Math.PI) / 2, () => {
    for (const u of [-3.8, 0, 3.8]) windowUnit(s, u, F + 3.6, 0, 1.6, 0.8, { frame: 0xffffff, bars: 2 });
    condenser(d, -2, F + 1.4, 0);
    condenser(d, 2, F + 1.4, 0);
  });
  palm(s, 11.2, 8.0, 6.2);
  banana(s, 11.4, -8.4, 1);
  weeds(s, [[11.6, 6.4], [-11.6, 8.4], [11.4, 0]], 9, 0.5);
}

function dock(s: Site, F: number) {
  const { a, d } = s, x0 = -11.2, x1 = 0.4, cx = (x0 + x1) / 2, z0 = 3.6, z1 = 5.6;
  a.box('concrete', cx, F - 1.9, (z0 + z1) / 2, x1 - x0, 1.9, z1 - z0, { color: 0xc4beb1 });
  s.solid(cx, F - 1.9, (z0 + z1) / 2, x1 - x0, 1.9, z1 - z0);
  for (let i = 0; i < 20; i++) d.box('metalPaint', x0 + 0.29 + i * 0.58, F - 0.22, z1 + 0.012, 0.58, 0.22, 0.03, { color: i % 2 ? 0x1a1a1a : PAL.gold });
  for (const x of [-10, -7.4, -4.6, -1.4]) tyre(d, x, F - 0.72, z1 + 0.12, 0.28, 0.09, { stand: Math.PI / 2 });
  for (let i = 0; i < 4; i++) s.block(a, 'concrete', x1 + 0.2 + i * 0.32, F - 1.9, 4.5, 0.34, 1.9 - (i + 1) * 0.2, 1.6, { color: 0xb5ae9f });
  // Two cold-room doors with strip curtains, vapour rolling out.
  for (const x of [-9.0, -5.4]) {
    d.box('metalPaint', x, F, z0 + 0.02, 2.3, 2.7, 0.06, { color: NAVY });
    d.box('metalPaint', x, F, z0 + 0.055, 1.96, 2.5, 0.02, { color: 0x0a1c2c });
    for (let i = 0; i < 9; i++) cloth9(d, x - 0.94 + i * 0.21, F + 0.04, z0 + 0.09 + (i % 2) * 0.02, 0.23, 2.42, i % 2 ? 0xbfe6f4 : 0xa4d4e8);
    rbox(d, 'metalPaint', x + 2.1, F, z0 + 0.16, 1.9, 2.6, 0.16, 0.04, { color: 0xf4f8fa });
    d.box('metalPaint', x + 1.4, F + 1.1, z0 + 0.27, 0.07, 0.5, 0.08, { color: 0x8a9299 });
    d.tube('metalPaint', [x - 1.2, F + 2.78, z0 + 0.14], [x + 3.1, F + 2.78, z0 + 0.14], 0.035, 6, { color: 0x8a9299 });
    for (let i = 0; i < 9; i++) s.puff([x + s.rng.range(-0.8, 0.8), F + 0.15, z0 + 0.25], [0, 0.04, 0.42], { phase: s.rng.next(), life: 3.2, from: 0.25, to: 0.85, gravity: 0.02, alpha: 0.2 });
    d.box('lampGlow', x, F + 2.95, z0 + 0.2, 1.4, 0.07, 0.1, { color: 0xdff2ff, bottom: true });
    s.halo(x, F + 2.9, z0 + 0.35, 1.5, 0x5a7a8a);
  }
  // Cantilevered canopy with tie rods.
  rbox(a, 'plaster', -6.0, F + 3.35, 5.0, 11.2, 0.22, 3.0, 0.04, { color: BLUE, topColor: 0xaeb8bd, under: true });
  for (const x of [-11, -7.7, -4.3, -1]) d.tube('metalPaint', [x, F + 3.5, 6.2], [x, F + 4.7, 3.65], 0.025, 5, { color: 0x8a9299 });
  s.solid(-6.0, F + 3.35, 5.0, 11.2, 0.22, 3.0);
  s.pool(-5.6, F + 0.03, 5, 6.4, 2.2, 0x33505e);
  s.pool(-4, s.g(-4, 7.6) + 0.05, 7.6, 8, 2.4, 0x26404c);
  // Pallets of block ice.
  for (const [x, z, n, r] of [[-10.3, 4.9, 3, 0.1], [-7.1, 4.8, 2, -0.08], [-1.9, 4.75, 3, 0.05]] as const) {
    pallet(d, x, F, z, r, 1.2, 0.95);
    for (let k = 0; k < n; k++) for (const [u, v] of [[-0.3, -0.22], [0.3, -0.22], [-0.3, 0.22], [0.3, 0.22]]) block(d, x + u, F + 0.115 + k * 0.31, z + v, 0.57, 0.3, 0.41, r + s.rng.range(-0.03, 0.03));
    s.solid(x, F, z, 1.2, 0.12 + n * 0.31, 0.95, r);
  }
}

const cloth9 = (d: B, x: number, y: number, z: number, w: number, h: number, color: number) =>
  d.quad('flag', [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], { color, uv: [0, 0.22, 1, 0] });

/** Clear block of ice: cloudy core inside a glassy, bevelled skin. */
function block(b: B, x: number, y: number, z: number, w: number, h: number, dd: number, rot: number) {
  rbox(b, 'metalPaint', x, y + h * 0.16, z, w * 0.62, h * 0.66, dd * 0.6, 0.05, { color: 0xffffff, rotY: rot, under: true });
  rbox(b, 'glass', x, y, z, w, h, dd, 0.045, { color: ICE, rotY: rot });
}

function chute(s: Site, F: number) {
  const { d } = s;
  // Stainless slide from the upstairs hatch down to a receiving table in the yard.
  const top: V3 = [-3.3, F + 3.0 - 0.55, 3.7], x = -3.3, end = 8.0, yEnd = s.g(x, end) + 0.95;
  d.box('metalPaint', x, F + 2.3, 3.62, 1.3, 1.0, 0.08, { color: NAVY });
  d.box('metalPaint', x, F + 2.42, 3.67, 1.06, 0.78, 0.02, { color: 0x0a1c2c });
  const n = 9, P: V3[] = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [x, lerp(top[1], yEnd, t ** 0.86 * 0.55 + t * 0.45), lerp(top[2], end - 0.7, t)];
  });
  P.push([x, yEnd, end + 0.5]);
  for (let i = 1; i < P.length; i++) {
    const A = P[i - 1], C = P[i];
    const c = { color: i % 2 ? 0xd4dce2 : 0xc4cdd4 };
    d.quad('metal', [x - 0.42, C[1], C[2]], [x + 0.42, C[1], C[2]], [x + 0.42, A[1], A[2]], [x - 0.42, A[1], A[2]], c);
    d.quad('metal', [x + 0.42, C[1] - 0.03, C[2]], [x - 0.42, C[1] - 0.03, C[2]], [x - 0.42, A[1] - 0.03, A[2]], [x + 0.42, A[1] - 0.03, A[2]], c);
    for (const q of [-1, 1]) for (const e of [1, -1]) {
      const X = x + q * 0.42 + e * 0.012;
      const p: [V3, V3, V3, V3] = [[X, C[1] - 0.03, C[2]], [X, A[1] - 0.03, A[2]], [X, A[1] + 0.24, A[2]], [X, C[1] + 0.24, C[2]]];
      d.quad('metal', ...((e > 0 ? p : [p[1], p[0], p[3], p[2]]) as [V3, V3, V3, V3]), c);
    }
  }
  for (const q of [-0.44, 0.44]) pipe(d, 'metal', P.map(([px, py, pz]) => [px + q, py + 0.25, pz] as V3), 0.024, 5, { color: 0xe4eaee });
  for (const [z, i] of [[6.4, 6], [8.2, 10]]) {
    const y = P[i][1];
    for (const q of [-0.42, 0.42]) d.tube('metal', [x + q * 1.15, s.g(x, z), z], [x + q, y, z], 0.03, 6, { color: 0xaab2b8 });
    s.solid(x, s.g(x, z), z, 0.95, y - s.g(x, z), 0.12, 0, 'metal');
  }
  s.solid(x, yEnd - 0.12, 7.9, 0.95, 0.4, 1.3, 0, 'metal');
  // Blocks caught mid-slide.
  for (const i of [2, 5, 9]) {
    const A = P[i], C = P[Math.min(i + 1, P.length - 1)], a = Math.atan2(A[1] - C[1], C[2] - A[2]);
    d.push(x, A[1] + 0.02, A[2], 0, a);
    block(d, 0, 0, 0.1, 0.55, 0.3, 0.5, 0);
    d.pop();
  }
  for (let i = 0; i < 7; i++) s.puff([x, F + 2.7, 3.9], [0, -0.1, 0.5], { phase: i / 7, life: 2.8, from: 0.2, to: 0.7, alpha: 0.22 });
  // Barrow loaded and dripping.
  s.in(-0.4, s.g(-0.4, 7.6), 7.5, 0.7, () => {
    for (const q of [-0.4, 0.4]) {
      d.tube('metalPaint', [q, 0.42, -0.9], [q, 0.42, 0.7], 0.022, 5, { color: PAL.red });
      d.tube('metalPaint', [q, 0, -0.45], [q, 0.42, -0.45], 0.02, 5, { color: PAL.red });
      d.push(q * 1.12, 0.24, 0.35, 0, 0, Math.PI / 2);
      ringSolid(d, 'matte', 0, 0, 0, 0.2, 0.04, { seg: 16, sides: 5, color: 0x1f1f21 });
      d.pop();
    }
    d.box('woodPainted', 0, 0.42, 0.1, 0.8, 0.04, 1.15, { color: 0xb98a58, bottom: true });
    for (const e of [-0.18, 0.32]) block(d, 0, 0.46, e, 0.6, 0.3, 0.44, 0.04);
    block(d, 0.02, 0.76, 0.06, 0.6, 0.3, 0.44, -0.1);
    s.solid(0, 0, 0.05, 0.9, 1.05, 1.5, 0, 'metal');
  });
}

function roofPlant(s: Site, y: number) {
  const { a, d } = s;
  // Cooling tower with a slatted belly, ammonia receiver and frosted pipes.
  a.box('plaster', 7.4, y, -4.6, 3.2, 2.3, 3.2, { color: 0xdfe8ec, topColor: 0x8fa0a8 });
  for (let i = 0; i < 6; i++) d.box('metalPaint', 7.4, y + 0.3 + i * 0.3, -4.6, 3.26, 0.09, 3.26, { color: BLUE, skip: '+y' });
  turn(d, 'metalPaint', 7.4, y + 2.3, -4.6, [[1.25, 0], [1.15, 0.5], [1.25, 0.8], [1.18, 0.8], [1.08, 0.5]], 18, { color: 0xc9d8e0 });
  for (let i = 0; i < 5; i++) d.box('metalPaint', 7.4, y + 2.72, -4.6, 2.1, 0.03, 0.2, { rotY: (i / 5) * Math.PI, color: 0x5a6a72 });
  for (let i = 0; i < 12; i++) s.puff([7.4 + s.rng.range(-0.6, 0.6), y + 3.1, -4.6 + s.rng.range(-0.6, 0.6)], [0.1, 1.1, 0], { phase: i / 12, life: 4, from: 0.5, to: 1.7, alpha: 0.24 });
  d.push(-6, y + 0.75, -5, 0, 0, Math.PI / 2);
  turn(d, 'metalPaint', 0, -2, 0, [[0, 0], [0.4, 0.08], [0.6, 0.35], [0.6, 3.65], [0.4, 3.92], [0, 4]], 16, { color: 0xffffff, tint: (_, h) => (Math.abs(h - 2) < 0.4 ? 0xffb03a : 0xffffff) });
  d.pop();
  for (const x of [-7.2, -4.8]) d.box('metalPaint', x, y, -5, 0.2, 0.4, 1.1, { color: 0x5a6a72 });
  pipe(d, 'metalPaint', [[-4, y + 0.75, -5], [-2, y + 0.75, -5], [-2, y + 0.4, -3], [4, y + 0.4, -3], [5.6, y + 0.4, -4], [5.8, y + 0.9, -4.6]], 0.11, 8, { color: 0xe4f6ff });
  pipe(d, 'metalPaint', [[-8, y + 0.75, -5], [-9.4, y + 0.75, -5], [-9.4, y + 0.3, -2], [-9.4, y + 0.3, 2.4]], 0.08, 7, { color: PAL.gold });
  drum(s, -10, y, -7.4, 0x2f7fd0, { solid: false });
}

/** Fibreglass penguin in shades and flip-flops, greeting customers. */
function penguin(b: B, x: number, y: number, z: number, k: number, rot: number) {
  b.push(x, y, z, rot);
  const m = 'metalPaint' as const, blk = 0x1b2130;
  b.cyl('metalPaint', 0, 0, 0, 0.5 * k, 0.46 * k, 0.14 * k, 14, { color: 0xffffff });
  const p = (r: number, h: number): [number, number] => [r * k, h * k];
  turn(b, m, 0, 0.14 * k, 0, [p(0.24, 0), p(0.37, 0.16), p(0.41, 0.5), p(0.35, 0.86), p(0.24, 1.06), p(0.27, 1.2), p(0.25, 1.38), p(0.14, 1.5), p(0, 1.53)], 16, { color: blk });
  b.sphere(m, 0, 0.62 * k, 0.12 * k, 0.31 * k, 0.44 * k, 0.32 * k, 14, { color: 0xffffff });
  b.sphere(m, 0, 1.4 * k, 0.09 * k, 0.2 * k, 0.15 * k, 0.19 * k, 12, { color: 0xffffff });
  b.push(0, 1.37 * k, 0.25 * k, 0, Math.PI / 2);
  b.cyl(m, 0, 0, 0, 0.07 * k, 0.01 * k, 0.2 * k, 8, { color: 0xff9a2e });
  b.pop();
  for (const q of [1, -1]) {
    rbox(b, m, q * 0.105 * k, 1.42 * k, 0.26 * k, 0.17 * k, 0.11 * k, 0.05 * k, 0.02 * k, { color: 0x0a0a0c, under: true });
    b.push(q * 0.37 * k, 1.02 * k, 0.02 * k, 0, 0, q * (q > 0 ? 2.35 : 0.35));
    b.sphere(m, 0, -0.26 * k, 0, 0.055 * k, 0.32 * k, 0.13 * k, 10, { color: blk });
    b.pop();
    prism(b, m, q * 0.15 * k, 0.17 * k, 0.32 * k, circlePts(0.12, 10), 0.05, { rotX: Math.PI / 2, scale: k, color: 0xff9a2e });
    b.box(m, q * 0.15 * k, 0.2 * k, 0.32 * k, 0.17 * k, 0.03 * k, 0.05 * k, { color: PAL.red });
  }
  // Towel over the shoulder, ice pop in the raised flipper.
  for (const [i, c] of [[0, PAL.blue], [1, 0xffffff], [2, PAL.blue]] as const) b.box(m, (-0.36 + i * 0.07) * k, 0.72 * k, 0.12 * k, 0.07 * k, 0.4 * k, 0.32 * k, { color: c });
  b.push(0.62 * k, 1.28 * k, 0.05 * k, 0, 0, -0.25);
  rbox(b, m, 0, 0.12 * k, 0, 0.15 * k, 0.3 * k, 0.07 * k, 0.04 * k, { color: 0x8d3bd1 });
  b.box(m, 0, 0, 0, 0.03 * k, 0.14 * k, 0.02 * k, { color: 0xe8c890 });
  b.pop();
  b.pop();
}
