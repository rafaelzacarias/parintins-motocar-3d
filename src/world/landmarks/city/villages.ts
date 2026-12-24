/** The farming communities on the dirt roads: Aninga's chapel and flour oven, Parananema's herb beds, Macurany's Brazil nut trees. */
import { lerp } from '../../../core/math';
import type { V3 } from '../../../gfx/batcher';
import type { P2 } from '../../layout';
import { straw } from './beach';
import { hammock } from './garage';
import { doorway, railing, windowUnit } from './joinery';
import { canoe } from './parked';
import { banana, bush, foliage, tree } from './plants';
import { bench, bicycle, bulbs, bunting, crate, drum, FESTA, leaf, PAL, pendant, waterTank } from './props';
import { cloth, mix, pipe, prism, rbox, ringSolid, shade, turn, vary } from './shapes';
import type { SignKey } from './signs';
import type { Site } from './site';

const POST = 0x7d5f3f, TIMBER = 0xb08a5e, WHITE = 0xfaf6ea, ROSE = 0xe86a92, CLAY = 0xb5703f, NUT = 0x6b3f1f;

/** Swept earth from the edge of the road to the last building: nobody lets grass, or a snake, near the door. */
function yard(s: Site) {
  const n = 40, p = s.rng.range(0, 6);
  const ring = Array.from({ length: n }, (_, i): P2 => {
    const a = (i / n) * Math.PI * 2, r = 1 + 0.045 * Math.sin(a * 3 + p) + 0.03 * Math.sin(a * 7 + p * 2);
    const c = Math.cos(a), q = Math.sin(a);
    // Rounded rectangle, open towards the road.
    return [Math.sign(c) * Math.abs(c) ** 0.55 * 17.4 * r, Math.min(13.3, 1.6 + Math.sign(q) * Math.abs(q) ** 0.6 * (q > 0 ? 12.6 : 11.4) * r)];
  });
  s.drape('dirt', ring, 0.03, { surface: 'dirt', cell: 3, tint: (x, z) => mix(0xfff0dc, 0xffd3a6, 0.5 + 0.5 * Math.sin(x * 0.42 + p) * Math.sin(z * 0.55 + p)) });
}

/** The name of the place on two posts, turned towards whoever is coming down the road. */
function board(s: Site, key: SignKey, x: number, z: number, w: number, h: number, rot: number, lift = 1) {
  s.in(x, s.g(x, z), z, rot, () => {
    for (const q of [-1, 1]) s.d.box('woodPainted', q * (w / 2 - 0.12), -0.2, 0, 0.14, lift + h + 0.4, 0.14, { color: POST });
    s.a.box('woodPainted', 0, lift - 0.05, 0, w + 0.12, h + 0.1, 0.07, { color: POST, bottom: true });
    for (const r of [0, Math.PI]) s.sign(key, 0, lift + h / 2, r ? -0.045 : 0.045, w, h, { rotY: r, glow: 0.4 });
    s.solid(0, 0, 0, w, lift + h, 0.2, 0, 'wood');
  });
}

/** Lamp on a leaning pole, the only street light for miles. */
function pole(s: Site, x: number, z: number, h = 4.6) {
  const y = s.g(x, z);
  s.d.tube('woodPainted', [x, y - 0.2, z], [x + 0.12, y + h, z], 0.075, 6, { color: 0x8a6a44 });
  s.pillar(x, y, z, 0.1, h, 'wood');
  pendant(s, x + 0.12, y + h - 0.1, z + 0.25, 0.3, 0x1f5f4a, 0.28, 2.4);
  s.groundPool(x, z + 0.8, 7, 6, 0x5a3c1c);
}

/** Plank house on stilts with a porch across the front; (x, z) is its middle. */
function stiltHouse(s: Site, x: number, z: number, rot: number, wall: number, trim: number, roof: number) {
  const { a, d } = s, y = s.g(x, z);
  s.in(x, y, z, rot, () => {
    const W = 6.4, D = 4.6, P = 1.9, F = 0.95, H = 2.6, z1 = D / 2, zp = z1 + P;
    for (const px of [-W / 2 + 0.2, 0, W / 2 - 0.2]) for (const pz of [-D / 2 + 0.2, 0, z1 - 0.1, zp - 0.12]) d.box('woodPainted', px, -0.3, pz, 0.2, F + 0.3, 0.2, { color: POST });
    a.box('woodPainted', 0, F - 0.12, P / 2, W + 0.1, 0.12, D + P, { color: TIMBER, bottom: true });
    s.solid(0, 0, P / 2, W, F, D + P, 0, 'wood');
    // Boards in two alternating shades, whitewashed corners.
    const n = 16;
    for (let i = 0; i < n; i++) {
      const u = -W / 2 + ((i + 0.5) * W) / n, c = { color: shade(wall, i % 2 ? 0.9 : 1), skip: '+y' };
      for (const q of [1, -1]) a.box('woodPainted', u, F, q * (D / 2 - 0.05), W / n - 0.015, H, 0.1, c);
    }
    for (let i = 0; i < 12; i++) for (const q of [1, -1]) a.box('woodPainted', q * (W / 2 - 0.05), F, -D / 2 + ((i + 0.5) * D) / 12, 0.1, H, D / 12 - 0.015, { color: shade(wall, i % 2 ? 0.86 : 0.96), skip: '+y' });
    for (const qx of [1, -1]) for (const qz of [1, -1]) d.box('woodPainted', qx * (W / 2 - 0.03), F, qz * (D / 2 - 0.03), 0.16, H, 0.16, { color: WHITE });
    s.solid(0, F, 0, W, H, D, 0, 'wood');
    a.gable('zinc', 0, F + H, 0, W, 1.5, D, { color: roof, over: 0.45, end: 'woodPainted', endColor: shade(wall, 0.94) });
    // The porch roof carries on at a lower pitch.
    a.quad('zinc', [-W / 2 - 0.45, F + H - 0.62, zp + 0.3], [W / 2 + 0.45, F + H - 0.62, zp + 0.3], [W / 2 + 0.45, F + H - 0.12, z1], [-W / 2 - 0.45, F + H - 0.12, z1], { color: shade(roof, 0.94) });
    a.quad('zinc', [W / 2 + 0.45, F + H - 0.68, zp + 0.3], [-W / 2 - 0.45, F + H - 0.68, zp + 0.3], [-W / 2 - 0.45, F + H - 0.18, z1], [W / 2 + 0.45, F + H - 0.18, z1], { color: shade(roof, 0.7) });
    for (const px of [-W / 2 + 0.12, -0.9, W / 2 - 0.12]) d.box('woodPainted', px, F, zp - 0.12, 0.12, H - 0.62, 0.12, { color: WHITE });
    doorway(s, -1.6, F, z1, 0.95, 2.05, { color: trim, frame: WHITE, ajar: 0.7 });
    windowUnit(s, 1.2, F + 0.95, z1, 1.1, 1.05, { frame: WHITE, shutters: trim, bars: 1 });
    for (const q of [1, -1]) windowUnit(s, q * (W / 2), F + 0.95, -0.2, 1, 1.05, { frame: WHITE, shutters: trim, bars: 1, rotY: (q * Math.PI) / 2 });
    railing(d, 'woodPainted', [[-0.95, zp - 0.12], [W / 2 - 0.12, zp - 0.12], [W / 2 - 0.12, z1]], F, 0.85, { color: WHITE, rail: trim, cross: true });
    railing(d, 'woodPainted', [[-W / 2 + 0.12, z1], [-W / 2 + 0.12, zp - 0.12]], F, 0.85, { color: WHITE, rail: trim, cross: true });
    hammock(s, [-0.7, F + 1.75, z1 + 1.15], [W / 2 - 0.25, F + 1.75, z1 + 0.95], [trim, 0xffe9b8, trim]);
    for (let i = 1; i < 4; i++) s.block(a, 'woodPainted', -2, 0, zp + i * 0.3 - 0.12, 1.3, F * (1 - i / 4), 0.32, { color: i % 2 ? 0xc49a68 : TIMBER });
    pendant(s, -1.4, F + H - 0.4, z1 + 0.9, 0.2, trim, 0.22, 1.5);
    s.pool(0, F + 0.02, z1 + 0.9, 3.4, 1.4, 0x6a4420);
  });
}

/** Palm-fibre basket, brim-full of something round. */
function basket(s: Site, x: number, y: number, z: number, r: number, color: number, long = 1) {
  turn(s.d, 'thatch', x, y, z, [[r * 0.72, 0], [r * 0.95, r * 0.9], [r, r * 1.05], [r * 0.9, r * 1.05]], 12, { color: 0xffffff, tint: (_, h) => (Math.floor((h / r) * 6) % 2 ? 0xffffff : 0xc98f55) });
  s.d.cyl('matte', x, y + r * 0.9, z, r * 0.92, r * 0.9, 0.03, 12, { color: shade(color, 0.6) });
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, q = r * 0.74 * Math.sqrt(i / 12);
    s.d.push(x + Math.cos(a) * q, y + r * 1.05 + 0.05 * (1 - i / 12), z + Math.sin(a) * q, a);
    s.d.sphere('matte', 0, 0, 0, r * 0.2 * long, r * 0.2, r * 0.2, 7, { color: vary(color, s.rng, 0.18) });
    s.d.pop();
  }
}

const sack = (s: Site, x: number, y: number, z: number, rot: number) => rbox(s.d, 'cardboard', x, y, z, 0.62, 0.3, 0.42, 0.12, { color: vary(0xfff0d8, s.rng, 0.08), rotY: rot, under: true });

/** Washing line between two forked sticks. The shirts keep the peace: one of each colour. */
function washing(s: Site, ax: number, az: number, bx: number, bz: number) {
  const at = (t: number): V3 => [lerp(ax, bx, t), lerp(s.g(ax, az), s.g(bx, bz), t) + 1.95 - 0.5 * t * (1 - t), lerp(az, bz, t)];
  for (const [x, z] of [[ax, az], [bx, bz]]) s.d.tube('woodPainted', [x, s.g(x, z) - 0.2, z], [x, s.g(x, z) + 2.05, z], 0.045, 5, { color: POST });
  pipe(s.d, 'metalPaint', [0, 0.25, 0.5, 0.75, 1].map(at), 0.008, 3, { color: 0xe8e2d0 });
  [PAL.red, 0xffffff, PAL.blue, 0xffe27a, 0x9fd8c8].forEach((c, i) => {
    const p = at(0.12 + i * 0.17), q = at(0.12 + i * 0.17 + 0.11), h = 0.62 + (i % 2) * 0.2;
    cloth(s.d, [p[0], p[1] - h, p[2]], [q[0], q[1] - h, q[2]], q, p, c, 0.8);
  });
}

// ---------------------------------------------------------------- Aninga

export function buildAninga(s: Site) {
  yard(s);
  board(s, 'vila.aninga', -15.2, 9.8, 4.4, 1.26, 0.62);
  chapel(s, -8.6, -2.4);
  flourHouse(s, 8.8, -2.6);
  tree(s, 0.6, -7.2, 1.35);
  bench(s, 0.4, -4.9, 0, ROSE);
  // Bunting left over from the feast of the patron saint.
  const y = s.g(0, 2);
  bunting(s.d, [-5.7, y + 3.3, 2.1], [4.7, y + 3.1, 0.9], [ROSE, 0xffffff, PAL.gold], 0.55, 0.3);
  bunting(s.d, [-5.7, y + 3.3, 2.1], [13.6, y + 4, 9.4], [0xffffff, PAL.gold, ROSE], 1, 0.3);
  pole(s, 13.6, 9.4);
  bicycle(s.d, -4.9, s.g(-4.9, -1.5), -1.5, 0.1, 0x1fa85a, 0.16);
  banana(s, -14.4, -6.4, 1.1);
  banana(s, 15.4, -5.8, 1.2);
  banana(s, 16, -3.6, 0.9);
  for (const [x, z] of [[-14.8, 1.2], [15.6, 3.4]]) bush(s, x, z, 0.9, { flowers: [ROSE, 0xffffff] });
}

/** Santa Terezinha, the little flower: whitewash, roses and one good bell. */
function chapel(s: Site, x: number, z: number) {
  const { a, d } = s, W = 5.2, L = 8, H = 3.1, F = s.g(x, z + L / 2) + 0.32;
  a.box('concrete', x, F - 0.9, z, W + 0.8, 0.9, L + 0.8, { color: 0xd9cbb0 });
  a.box('plaster', x, F, z, W, H, L, { color: WHITE, skip: '+y' });
  a.box('plaster', x, F, z, W + 0.06, 0.75, L + 0.06, { color: ROSE, skip: '+y' });
  a.gable('roofTile', x, F + H, z - 0.3, W, 2, L - 0.4, { alongZ: true, over: 0.4, end: 'plaster', endColor: WHITE });
  s.solid(x, F - 0.9, z, W + 0.8, 0.9, L + 0.8);
  s.solid(x, F, z, W, H + 1.4, L);
  s.in(x, F, z + L / 2, 0, () => {
    // Front wall rising into a little belfry.
    const half: P2[] = [[W / 2 + 0.18, 0], [W / 2 + 0.18, 3.35], [W / 2 - 0.35, 3.6], [0.85, 4.95], [0.85, 6.35], [0, 7]];
    prism(a, 'plaster', 0, 0, 0.06, [...half, ...half.slice(0, -1).reverse().map(([u, v]): P2 => [-u, v])], 0.34, { color: WHITE });
    for (const q of [1, -1]) pipe(d, 'plaster', half.slice(1).map(([u, v]): V3 => [q * u, v + 0.03, 0.06]), 0.11, 6, { color: ROSE });
    a.box('plaster', 0, 0, 0.09, W + 0.4, 0.75, 0.36, { color: ROSE });
    doorway(s, 0, 0, 0.23, 1.35, 2.25, { double: true, color: ROSE, frame: PAL.gold, ajar: 0.9, lit: 0xffc870 });
    for (const q of [1, -1]) windowUnit(s, q * 1.75, 1.05, 0.23, 0.62, 1.2, { frame: PAL.gold, bars: 1 });
    // Rose window over the door, bell in its arch, cross on top.
    for (let i = 0; i < 8; i++) d.push(Math.cos(i * 0.785) * 0.34, 3.3 + Math.sin(i * 0.785) * 0.34, 0.25).sphere('matte', 0, 0, 0, 0.2, 0.2, 0.05, 8, { color: i % 2 ? ROSE : 0xffb3c9 }).pop();
    d.sphere('matte', 0, 3.3, 0.27, 0.17, 0.17, 0.06, 9, { color: PAL.gold });
    s.sign('vila.capela', 0, 2.62, 0.245, 2.9, 0.44, { glow: 0.5 });
    prism(d, 'matte', 0, 5.1, 0.225, [[-0.42, 0], [0.42, 0], [0.42, 0.62], [0.3, 0.88], [0, 1], [-0.3, 0.88], [-0.42, 0.62]], 0.03, { color: 0x4a2f3a });
    turn(d, 'metalPaint', 0, 5.32, 0.3, [[0.27, 0], [0.24, 0.07], [0.17, 0.26], [0.13, 0.4], [0, 0.46]], 12, { color: PAL.gold });
    d.tube('metalPaint', [-0.4, 5.86, 0.3], [0.4, 5.86, 0.3], 0.035, 5, { color: 0x6e4a2c });
    d.box('woodPainted', 0, 6.95, 0.06, 0.12, 1.15, 0.12, { color: PAL.gold });
    d.box('woodPainted', 0, 7.55, 0.06, 0.7, 0.12, 0.12, { color: PAL.gold, bottom: true });
    s.halo(0, 2.6, 0.9, 2.2, 0x9a6a3a);
    for (const i of [1, 2]) s.block(a, 'concrete', 0, -0.32, 0.26 + i * 0.36, 2.4, 0.32 * (1 - i / 3), 0.38, { color: 0xe6d9bf });
  });
  for (const q of [1, -1]) for (const w of [-2.4, 0, 2.4]) windowUnit(s, x + (q * W) / 2, F + 1.1, z + w, 0.7, 1.15, { frame: PAL.gold, bars: 1, rotY: (q * Math.PI) / 2 });
  for (const q of [-1.9, 1.9]) bush(s, x + q, z + L / 2 + 1, 0.62, { flowers: [ROSE, 0xff9fbb, 0xd7143c] });
}

/** Casa de farinha: under one straw roof, everything that turns poison root into lunch. */
function flourHouse(s: Site, x: number, z: number) {
  const { a, d } = s, W = 8, D = 5.8, H = 2.55, y = Math.max(s.g(x - W / 2, z + D / 2), s.g(x + W / 2, z - D / 2)) + 0.02;
  for (const u of [-W / 2, 0, W / 2]) for (const v of [-D / 2, D / 2]) {
    if (u === 0 && v > 0) continue;
    pipe(d, 'woodPainted', [[x + u, y - 0.3, z + v], [x + u + 0.05, y + 1.3, z + v], [x + u, y + H, z + v]], 0.105, 7, { color: 0x9a7650 });
    s.pillar(x + u, y, z + v, 0.13, H, 'wood');
  }
  for (const v of [-D / 2, D / 2]) d.tube('woodPainted', [x - W / 2 - 0.3, y + H, z + v], [x + W / 2 + 0.3, y + H, z + v], 0.09, 6, { color: 0x9a7650 });
  straw(s, x, y + H + 0.08, z, W, 2.3, D, 0.8);
  s.pool(x, y + 0.05, z, 5, 3.6, 0x6a4420);

  // The oven: a ring of clay, a pan you could bathe in, flour the colour of gold.
  const ox = x - 1.5, oz = z + 0.2;
  turn(a, 'plaster', ox, y, oz, [[1.42, 0], [1.36, 0.45], [1.24, 0.78], [1.1, 0.78]], 20, { color: CLAY });
  turn(d, 'metalPaint', ox, y + 0.74, oz, [[1.1, 0], [1.24, 0.06], [1.28, 0.2], [1.24, 0.22], [1.16, 0.08]], 22, { color: 0xc97a45 });
  d.cyl('matte', ox, y + 0.79, oz, 1.17, 1.14, 0.05, 20, { color: 0xf2c84b });
  for (let i = 0; i < 9; i++) d.sphere('matte', ox + Math.cos(i * 2.4) * 0.3 * Math.sqrt(i), y + 0.84, oz + Math.sin(i * 2.4) * 0.3 * Math.sqrt(i), 0.3, 0.07, 0.24, 7, { color: i % 2 ? 0xffd968 : 0xeebc3c });
  s.pillar(ox, y, oz, 1.4, 0.95);
  s.in(ox, y, oz, 0.35, () => {
    prism(d, 'matte', 0, 0.02, 1.36, [[-0.34, 0], [0.34, 0], [0.3, 0.38], [0, 0.52], [-0.3, 0.38]], 0.1, { color: 0x1f1512, rotX: -0.12 });
    for (let i = 0; i < 4; i++) d.sphere('lampGlow', -0.18 + i * 0.12, 0.13 + (i % 2) * 0.07, 1.42, 0.09, 0.1, 0.05, 6, { color: i % 2 ? 0xff7a1c : 0xffc23c });
    s.halo(0, 0.3, 1.6, 1.5, 0xb8561a);
    for (let i = 0; i < 6; i++) d.tube('woodPainted', [-0.3 + (i % 3) * 0.24, 0.07 + (i > 2 ? 0.13 : 0), 1.3], [-0.22 + (i % 3) * 0.2, 0.07 + (i > 2 ? 0.14 : 0), 2.5], 0.065, 6, { color: vary(0x8a6238, s.rng), caps: true });
    d.tube('woodPainted', [0.2, 0.9, 0.3], [1.1, 1.75, 1.9], 0.022, 5, { color: 0xd9b07a });
    d.box('woodPainted', 0.12, 0.84, 0.16, 0.55, 0.12, 0.04, { color: 0xd9b07a, rotY: 0.6, bottom: true });
  });
  for (let i = 0; i < 9; i++) s.puff([ox, y + 1, oz], [0.12, 0.8, 0.1], { phase: i / 9, life: 3.6, from: 0.3, to: 1.3, alpha: 0.2 });

  // Old canoe full of grated root, the tipiti that wrings it, tucupi dripping into the basin.
  const cx = x + 2.4, cz = z - 1.7;
  canoe(d, cx, y + 0.42, cz, Math.PI / 2, 3, 0x8a6238, 0x9a7650);
  for (const q of [-0.8, 0.8]) d.box('woodPainted', cx + q, y, cz, 0.12, 0.45, 0.6, { color: POST });
  d.sphere('matte', cx, y + 0.66, cz, 1.05, 0.17, 0.27, 10, { color: 0xfff6dc });
  s.solid(cx, y, cz, 2.8, 0.8, 0.8, 0, 'wood');
  const tx = x + 1.7, tz = z + 1.35;
  d.tube('woodPainted', [tx - 1, y + 2.2, tz], [tx + 2.2, y + 2.32, tz], 0.05, 6, { color: POST });
  pipe(d, 'thatch', [[tx, y + 2.15, tz], [tx, y + 1.9, tz], [tx, y + 1.3, tz], [tx, y + 0.78, tz], [tx, y + 0.6, tz]], (t) => 0.03 + 0.085 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.5, 9, { color: 0xffffff, tint: (t) => (Math.floor(t * 9) % 2 ? 0xffffff : 0xd9a05c) });
  turn(d, 'metalPaint', tx, y, tz, [[0.24, 0], [0.4, 0.24], [0.42, 0.26], [0.36, 0.2]], 14, { color: 0xf7f4ea });
  d.cyl('metalPaint', tx, y + 0.17, tz, 0.34, 0.35, 0.02, 14, { color: 0xf0c02c });
  basket(s, x + 3.3, y, z + 0.5, 0.4, 0x8a5226, 1.9);
  basket(s, x + 2.6, y, z + 0.1, 0.36, 0x8a5226, 1.9);
  sack(s, x + 3.1, y, z + 2.2, 0.1);
  sack(s, x + 2.4, y, z + 2.3, -0.12);
  sack(s, x + 2.75, y + 0.28, z + 2.25, 0.05);
  sack(s, x - 3.5, y, z - 2.1, 1.5);
  sack(s, x - 3.45, y + 0.28, z - 2.1, 1.6);
  pendant(s, x + 0.6, y + H + 0.2, z, 0.35, 0xc9a15c, 0.3, 1.8);
}

// ---------------------------------------------------------------- Parananema

export function buildParananema(s: Site) {
  yard(s);
  board(s, 'vila.parananema', 14.9, 10, 4.6, 1.32, -0.62);
  stiltHouse(s, -9.6, -3.4, 0.06, 0xf2c14e, 0x1f8f7a, 0xb8c4c4);

  // Raised beds, out of reach of floods and hens. The cheapest one is a canoe that no longer floats.
  const crops = ['chives', 'kale', 'coriander'] as const;
  for (let i = 0; i < 6; i++) {
    const x = 3.6 + (i % 2) * 6.6, z = -7.2 + Math.floor(i / 2) * 3.5;
    if (i === 5) boatBed(s, x, z, 5);
    else bed(s, x, z, 5.2, 1.3, crops[(i + 1) % 3]);
  }
  // Shade cloth over the back rows.
  const y = s.g(7, -5), H = 2.5;
  for (const x of [0.6, 6.9, 13.2]) for (const z of [-8.5, -1.9]) {
    s.d.tube('woodPainted', [x, y - 0.2, z], [x, y + H, z], 0.055, 6, { color: POST });
    s.pillar(x, y, z, 0.08, H, 'wood');
  }
  for (const x of [0.6, 6.9]) s.net([[x, y + H, -1.9], [x + 6.3, y + H, -1.9], [x + 6.3, y + H, -8.5], [x, y + H, -8.5]], 0.07, 0x24503a);
  for (const z of [-8.5, -1.9]) s.d.tube('metalPaint', [0.6, y + H, z], [13.2, y + H, z], 0.02, 4, { color: 0x3a4a40 });

  scarecrow(s, -0.9, 2.2);
  stand(s, 8.4, 5.8);
  // Water tower.
  const tx = -15, tz = -7.4, ty = s.g(tx, tz);
  for (const [u, v] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) s.d.tube('woodPainted', [tx + u * 1.15, ty - 0.2, tz + v * 1.15], [tx + u * 0.9, ty + 2.6, tz + v * 0.9], 0.08, 6, { color: POST });
  s.d.box('woodPainted', tx, ty + 2.55, tz, 1.9, 0.12, 1.9, { color: TIMBER, bottom: true });
  waterTank(s.d, tx, ty + 2.67, tz, 0.8);
  pipe(s.d, 'metalPaint', [[tx + 0.75, ty + 2.7, tz], [tx + 1, ty + 2.5, tz], [tx + 1, ty + 0.05, tz], [-5, ty + 0.05, -8.2], [0.8, ty + 0.05, -5.6]], 0.03, 5, { color: 0xe8e4d8 });
  s.solid(tx, ty, tz, 1.7, 3.8, 1.7, 0, 'wood');
  washing(s, -14.6, 3.6, -11.2, 5.4);
  pole(s, -13.4, 9.6);
  banana(s, 15.4, -6.6, 1.1);
  banana(s, 15.8, -3.6, 0.95);
  bush(s, -15.6, 6.8, 0.8, { flowers: [PAL.gold, PAL.orange] });
}

/** A row of whatever goes in the broth. */
function crop(s: Site, kind: 'chives' | 'kale' | 'coriander', x: number, y: number, z: number, len: number, wid: number) {
  const { d, rng } = s, n = Math.round(len / 0.34), rows = kind === 'kale' ? 2 : 3;
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    const px = x - len / 2 + ((i + 0.5) * len) / n + rng.range(-0.05, 0.05), pz = z + ((r + 0.5) / rows - 0.5) * wid * 0.92, a = rng.range(0, 6.3);
    if (kind === 'chives') for (let k = 0; k < 3; k++) leaf(d, [px, y, pz], a + k * 2.1, rng.range(0.05, 0.14), rng.range(0.34, 0.5), 0.016, vary(0x3f8f34, rng, 0.2));
    else if (kind === 'kale') for (let k = 0; k < 5; k++) leaf(d, [px, y, pz], a + k * 1.257, rng.range(0.18, 0.26), rng.range(0.24, 0.36), 0.1, vary(0x2f7f52, rng, 0.2));
    else d.sphere('matte', px, y + 0.13, pz, 0.16, 0.17, 0.15, 5, { color: vary(0x4fa23a, rng, 0.25) });
  }
}

function bed(s: Site, x: number, z: number, len: number, wid: number, kind: Parameters<typeof crop>[1]) {
  const { a, d } = s, y = s.g(x, z), T = 0.78;
  for (const u of [-len / 2 + 0.2, 0, len / 2 - 0.2]) for (const v of [-wid / 2 + 0.1, wid / 2 - 0.1]) d.box('woodPainted', x + u, y - 0.2, z + v, 0.11, T + 0.2, 0.11, { color: POST });
  a.box('woodPainted', x, y + T - 0.08, z, len, 0.36, wid, { color: 0x9a7650, bottom: true });
  a.box('dirt', x, y + T + 0.24, z, len - 0.1, 0.05, wid - 0.1, { color: 0x8a5a3c });
  s.solid(x, y, z, len, T + 0.28, wid, 0, 'wood');
  crop(s, kind, x, y + T + 0.28, z, len - 0.3, wid);
}

function boatBed(s: Site, x: number, z: number, len: number) {
  const y = s.g(x, z);
  canoe(s.d, x, y + 0.5, z, Math.PI / 2, len, 0x1f8f7a, PAL.gold);
  for (const u of [-len * 0.28, len * 0.28]) s.d.box('woodPainted', x + u, y - 0.1, z, 0.14, 0.64, 0.8, { color: POST });
  s.d.sphere('matte', x, y + 0.7, z, len * 0.38, 0.1, 0.3, 10, { color: 0x6a4028 });
  s.solid(x, y, z, len * 0.92, 0.85, 0.8, 0, 'wood');
  crop(s, 'chives', x, y + 0.76, z, len * 0.6, 0.45);
}

/** Half red, half blue: the only neutral citizen on the island. */
function scarecrow(s: Site, x: number, z: number) {
  const { d } = s, y = s.g(x, z);
  s.in(x, y, z, 0.25, () => {
    d.tube('woodPainted', [0, -0.2, 0], [0, 1.75, 0], 0.045, 6, { color: POST });
    d.tube('woodPainted', [-0.82, 1.36, 0], [0.82, 1.42, 0], 0.035, 6, { color: POST });
    for (const [q, c] of [[-1, PAL.red], [1, PAL.blue]] as const) {
      rbox(d, 'fabric', q * 0.15, 0.78, 0, 0.3, 0.68, 0.26, 0.06, { color: c, under: true });
      rbox(d, 'fabric', q * 0.5, 1.28, 0, 0.46, 0.2, 0.22, 0.06, { color: c, under: true });
      for (let i = 0; i < 5; i++) d.tube('thatch', [q * 0.72, 1.38 + i * 0.012, 0.02 * i - 0.04], [q * 0.94, 1.28 + ((i * 7) % 5) * 0.05, 0.05 * i - 0.1], 0.012, 3, { color: 0xffffff });
    }
    d.sphere('cardboard', 0, 1.72, 0, 0.17, 0.2, 0.17, 10, { color: 0xffe9c4 });
    for (const q of [-0.065, 0.065]) d.sphere('matte', q, 1.76, 0.155, 0.022, 0.022, 0.015, 6, { color: 0x1f1512 });
    pipe(d, 'matte', [[-0.07, 1.67, 0.155], [0, 1.635, 0.17], [0.07, 1.67, 0.155]], 0.009, 4, { color: 0x7a1f1a });
    turn(d, 'thatch', 0, 1.84, 0, [[0.36, 0], [0.17, 0.04], [0.15, 0.2], [0, 0.22]], 14, { color: 0xffffff });
    ringSolid(d, 'metalPaint', 0, 1.89, 0, 0.165, 0.02, { seg: 14, sides: 5, color: PAL.gold });
    s.solid(0, 0, 0, 0.6, 1.9, 0.3, 0, 'wood');
  });
}

/** Roadside table under a scrap of straw. Payment goes in the tin, on trust. */
function stand(s: Site, x: number, z: number) {
  const { a, d } = s, y = s.g(x, z), W = 3.6;
  s.in(x, y, z, -0.05, () => {
    for (const u of [-W / 2, W / 2]) for (const v of [-0.8, 0.8]) {
      d.tube('woodPainted', [u, -0.2, v], [u, 2.3, v], 0.06, 6, { color: 0x9a7650 });
      s.pillar(u, 0, v, 0.08, 2.3, 'wood');
    }
    straw(s, 0, 2.35, 0, W, 1, 1.6, 0.5);
    a.box('woodPainted', 0, 0.72, 0.1, W - 0.2, 0.08, 1.1, { color: TIMBER, bottom: true });
    for (const u of [-1.5, 1.5]) d.box('woodPainted', u, 0, 0.1, 0.1, 0.72, 0.9, { color: POST });
    s.solid(0, 0, 0.1, W - 0.2, 0.85, 1.1, 0, 'wood');
    for (let i = 0; i < 4; i++) {
      const u = -1.25 + i * 0.72;
      crate(d, u, 0.8, 0.2, 0, 0.62, 0.2, 0.7, [PAL.gold, 0xd9b07a][i % 2]);
      crop(s, (['chives', 'coriander', 'kale', 'chives'] as const)[i], u, 0.88, 0.2, 0.5, 0.56);
    }
    drum(s, 1.55, 0.8, 0.35, PAL.red, { h: 0.3, solid: false });
    s.sign('vila.preco', 0, 0.36, 0.68, 1.7, 0.72, { glow: 0.3 });
    bulbs(s, [-W / 2, 2.2, 0.95], [W / 2, 2.2, 0.95], 0.12, 0.45);
  });
}

// ---------------------------------------------------------------- Macurany

export function buildMacurany(s: Site) {
  yard(s);
  board(s, 'vila.macurany', -15, 10, 4.6, 1.32, 0.62);
  castanheira(s, -13.4, -6.6, 17);
  castanheira(s, 2.2, -7.8, 19.5);
  castanheira(s, 14.2, -5.4, 16);
  stiltHouse(s, -6, -3.6, -0.08, 0x7fc4b8, 0xd9622b, 0xc9b8a4);
  nutStall(s, 8.4, 2);
  board(s, 'vila.castanha', 3.6, -2.6, 1.9, 1.07, 0.1, 0.8);
  washing(s, -14.8, 1.4, -11.4, 3);
  pole(s, 13.9, 9.2);
  // Pods all over the place: that is what the warning is about.
  for (const [x, z] of [[-12, -3.8], [-13.9, -3.2], [0.9, -5.4], [3.4, -5.6], [2, -4.9], [12.6, -3.6], [14.9, -2.8]]) pod(s, x, s.g(x, z) + 0.12, z, 0.14);
  bush(s, 16, 1.2, 0.85, { flowers: [PAL.gold, 0xffffff] });
  banana(s, -16, -2.4, 0.95);
}

const pod = (s: Site, x: number, y: number, z: number, r: number) => {
  s.d.sphere('matte', x, y, z, r, r * 0.94, r, 9, { color: vary(0x6b4a30, s.rng, 0.2) });
  s.d.cyl('matte', x, y + r * 0.86, z, r * 0.24, r * 0.2, r * 0.12, 7, { color: 0x3a2416 });
};

/** Brazil nut tree: a bare grey column with its whole crown up in the sun, above everybody else's. */
function castanheira(s: Site, x: number, z: number, h: number) {
  const { d, rng } = s, y = s.g(x, z) - 0.1, lean = rng.range(-0.5, 0.5), top: V3 = [x + lean, y + h * 0.76, z];
  pipe(d, 'woodPainted', [[x, y, z], [x + lean * 0.1, y + 0.7, z], [x + lean * 0.4, y + h * 0.4, z], top], (t) => 0.62 - 0.24 * t + (t < 0.05 ? 0.3 : 0), 10, { color: 0xb5a48e, tint: (_, a) => (Math.floor(a * 3.2) % 2 ? 0xffffff : 0xc9bdac) });
  s.pillar(x, y, z, 0.7, h * 0.6, 'wood');
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + rng.range(-0.25, 0.25), r = i ? rng.range(2.1, 3) : 0, c: V3 = [top[0] + Math.cos(a) * r, y + h * (i ? rng.range(0.86, 0.94) : 0.99), top[2] + Math.sin(a) * r];
    pipe(d, 'woodPainted', [[top[0], top[1] - 0.3, top[2]], [(top[0] + c[0]) / 2, (top[1] + c[1]) / 2 - 0.3, (top[2] + c[2]) / 2], c], (t) => 0.26 - 0.17 * t, 5, { color: 0xa08f7a });
    foliage(d, ...c, 2.1, 1.25, 2.1, 70, 0.95, 0x1f4f24, 0x5d9238, rng);
  }
}

/** Stall of the nut gatherers: tins by the row, pods by the heap, helmets for hire. */
function nutStall(s: Site, x: number, z: number) {
  const { a, d } = s, y = s.g(x, z), W = 5.6, D = 3.2;
  s.in(x, y, z, 0.05, () => {
    for (const u of [-W / 2, W / 2]) for (const v of [-D / 2, D / 2]) {
      pipe(d, 'woodPainted', [[u, -0.3, v], [u + 0.04, 1.2, v], [u, 2.5, v]], 0.095, 7, { color: 0x9a7650 });
      s.pillar(u, 0, v, 0.12, 2.5, 'wood');
    }
    straw(s, 0, 2.55, 0, W, 1.8, D, 0.7);
    for (let i = 0; i < 14; i++) a.box('woodPainted', -W / 2 + 0.36 + i * 0.375, 0, 1.05, 0.35, 0.92, 0.08, { color: [0xd9622b, 0xffe0a0][i % 2] });
    rbox(a, 'woodPainted', 0, 0.92, 0.85, W - 0.3, 0.08, 0.72, 0.03, { color: 0xe0b878 });
    s.solid(0, 0, 0.85, W - 0.3, 1, 0.72, 0, 'wood');
    // Square tins, heaped.
    for (let i = 0; i < 5; i++) {
      const u = -2.1 + i * 0.62;
      d.box('metalPaint', u, 1, 0.85, 0.36, 0.42, 0.36, { color: [0xe8b52a, 0x2f8f57][i % 2] });
      d.sphere('matte', u, 1.42, 0.85, 0.19, 0.1, 0.19, 8, { color: NUT });
      for (let k = 0; k < 9; k++) d.sphere('matte', u + Math.cos(k * 2.4) * 0.05 * Math.sqrt(k), 1.5 - k * 0.006, 0.85 + Math.sin(k * 2.4) * 0.05 * Math.sqrt(k), 0.055, 0.03, 0.03, 5, { color: vary(0x8a5a30, s.rng, 0.2) });
    }
    // Helmets, one dented.
    [PAL.gold, 0xffffff, 0x1fa85a].forEach((c, i) => {
      const u = 1.25 + i * 0.44;
      d.sphere('metalPaint', u, 1, 0.8, 0.17, 0.2, 0.19, 12, { color: c, half: true });
      d.box('matte', u, 1.02, 0.975, 0.24, 0.09, 0.03, { color: 0x23262b, bottom: true });
    });
    basket(s, -1.9, 0, -0.7, 0.42, 0x5a3a20);
    basket(s, -0.9, 0, -0.9, 0.38, 0x5a3a20);
    sack(s, 1.5, 0, -0.9, 0.1);
    sack(s, 2.1, 0, -0.75, -0.2);
    sack(s, 1.8, 0.28, -0.82, 0.05);
    pendant(s, 0, 2.7, 0.2, 0.35, 0xc9a15c, 0.3, 1.9);
    s.pool(0, 0.06, 0.6, 4, 2.8, 0x6a4420);
    bunting(d, [-W / 2, 2.45, D / 2 + 0.1], [W / 2, 2.45, D / 2 + 0.1], FESTA, 0.12, 0.22);
  });
  // The heap, and the stump where they get opened.
  const hx = x + 4, hz = z + 1.6, hy = s.g(hx, hz);
  for (let l = 0; l < 3; l++) for (let i = 0; i < [8, 4, 1][l]; i++) {
    const q = (i / [8, 4, 1][l]) * 6.283 + l, r = [0.38, 0.17, 0][l];
    pod(s, hx + Math.cos(q) * r, hy + 0.13 + l * 0.2, hz + Math.sin(q) * r, 0.145);
  }
  pod(s, hx, hy + 0.13, hz, 0.145);
  s.pillar(hx, hy, hz, 0.5, 0.6, 'wood');
  const cx = x - 4.2, cz = z + 2, cy = s.g(cx, cz);
  turn(d, 'woodPainted', cx, cy, cz, [[0.34, 0], [0.3, 0.12], [0.28, 0.48], [0, 0.49]], 12, { color: 0x8a6a48 });
  s.pillar(cx, cy, cz, 0.3, 0.5, 'wood');
  s.in(cx + 0.06, cy + 0.49, cz, 0.8, () => {
    d.push(0, 0.2, 0, 0, 0, 0.5);
    prism(d, 'metalPaint', 0, 0, 0, [[-0.03, -0.22], [0.03, -0.22], [0.06, 0.2], [-0.02, 0.24]], 0.012, { color: 0xc9d0d6 });
    d.box('woodPainted', 0.02, 0.22, 0, 0.05, 0.16, 0.04, { color: 0x3a2416 });
    d.pop();
  });
  pod(s, cx - 0.12, cy + 0.6, cz + 0.08, 0.12);
}
