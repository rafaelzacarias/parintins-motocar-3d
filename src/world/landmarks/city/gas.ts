/** Depósito Boto Gás: walled yard, canister cages, covered loading platform and the dolphin on the office roof. */
import type { V3 } from '../../../gfx/batcher';
import { doorway, windowUnit } from './joinery';
import { banana, tree, weeds } from './plants';
import { bulbs, bunting, canister, chair, condenser, drum, extinguisher, PAL, pallet, pendant, potPlant, tyre } from './props';
import { cloth, mix, pipe, rbox, shade, turn } from './shapes';
import type { Site } from './site';
import { boto } from './statues';

const BLUE = 0x1763c9, ORANGE = 0xff7a1a, SILVER = 0xc3c9cf, WHITE = 0xfaf6ea;
const CANS = [BLUE, ORANGE, SILVER];

export function buildGasDepot(s: Site) {
  s.pad('concrete', -15, -11, 15, 11.2, 0.02, { cell: 1.6, surface: 'concrete', tint: (x, z) => {
    let k = 0.92 + 0.07 * Math.sin(x * 0.9 + 1) * Math.sin(z * 1.1);
    k -= 0.3 * Math.exp(-(x * x) / 5) * (0.5 + 0.5 * Math.sin(z * 0.7)) * 0.6;
    return shade(0xcfc6b6, k);
  } });
  walls(s);
  office(s);
  platform(s);
  for (const [x, z, r] of [[-12.6, 5.6, Math.PI / 2], [-12.6, 1.2, Math.PI / 2], [-12.6, -3.2, Math.PI / 2]] as const) cage(s, x, z, r, 3.9);
  cage(s, 9.2, -9.1, 0, 4.4);
  yard(s);
}

function walls(s: Site) {
  const { a, d } = s;
  const wall = (x0: number, z0: number, x1: number, z1: number, h: number) => {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 4);
    for (let i = 0; i < n; i++) {
      const ax = x0 + ((x1 - x0) * i) / n, az = z0 + ((z1 - z0) * i) / n, bx = x0 + ((x1 - x0) * (i + 1)) / n, bz = z0 + ((z1 - z0) * (i + 1)) / n;
      const cx = (ax + bx) / 2, cz = (az + bz) / 2, y = Math.max(s.g(ax, az), s.g(bx, bz)), l = Math.hypot(bx - ax, bz - az);
      const alongX = Math.abs(bx - ax) > 0.1;
      const box = (yy: number, hh: number, t: number, color: number) => a.box('plaster', cx, y + yy, cz, alongX ? l : t, hh, alongX ? t : l, { color });
      box(-0.6, 1.5, 0.22, BLUE);
      box(0.9, h - 0.9, 0.2, WHITE);
      box(h, 0.12, 0.32, ORANGE);
      s.solid(cx, y - 0.6, cz, alongX ? l : 0.24, h + 0.7, alongX ? 0.24 : l);
    }
  };
  wall(-14.9, -10.9, 14.9, -10.9, 2.5);
  wall(-14.9, -10.9, -14.9, 10.8, 2.5);
  wall(14.9, -10.9, 14.9, 3.4, 2.5);
  wall(-14.9, 10.8, -5.6, 10.8, 1.1);
  // Railing on the low front wall.
  for (let i = 0; i < 23; i++) {
    const x = -14.6 + i * 0.4, y = s.g(x, 10.8) + 1.2;
    d.box('metalPaint', x, y, 10.8, 0.03, 1.05, 0.03, { color: ORANGE });
    d.cyl('metalPaint', x, y + 1.05, 10.8, 0.04, 0, 0.1, 4, { color: ORANGE });
  }
  for (const h of [1.35, 2.15]) d.box('metalPaint', -10.2, s.g(-10.2, 10.8) + h, 10.8, 9, 0.05, 0.05, { color: ORANGE, bottom: true });

  // Gate pillars, sliding gate parked behind the wall and the flag line across.
  for (const x of [-5.4, 5.6]) {
    const y = s.g(x, 10.7);
    rbox(a, 'plaster', x, y - 0.4, 10.7, 0.7, 4.0, 0.7, 0.05, { color: x < 0 ? BLUE : ORANGE });
    rbox(a, 'plaster', x, y + 3.6, 10.7, 0.95, 0.22, 0.95, 0.05, { color: WHITE });
    canister(d, x, y + 3.82, 10.7, x < 0 ? ORANGE : BLUE, { scale: 1.9, seg: 14 });
    s.sign('gas.nofume', x, y + 2.35, 11.07, 0.95, 0.65, { glow: 0.2 });
    s.sign('gas.flame', x, y + 1.35, 11.07, 0.6, 0.6);
    for (let i = 0; i < 3; i++) d.box('metalPaint', x, y + 0.08 + i * 0.26, 10.7, 0.72, 0.13, 0.72, { color: i % 2 ? 0x1a1a1a : PAL.gold, skip: '+y' });
    s.solid(x, y - 0.4, 10.7, 0.74, 4.4, 0.74);
  }
  const gy = s.g(-9.4, 10.3);
  for (let i = 0; i < 19; i++) d.box('metalPaint', -13.9 + i * 0.46, gy + 0.12, 10.35, 0.035, 1.9, 0.035, { color: 0x2f7fd0 });
  for (const h of [0.1, 1.0, 1.98]) d.box('metalPaint', -9.7, gy + h, 10.35, 8.5, 0.07, 0.06, { color: 0x2f7fd0, bottom: true });
  bunting(d, [-5.4, s.g(-5.4, 10.7) + 4.5, 10.7], [5.6, s.g(5.6, 10.7) + 4.5, 10.7], [BLUE, WHITE, ORANGE, 0xff8fb8], 0.6, 0.34);
}

function office(s: Site) {
  const { a, d } = s;
  const x0 = 7, x1 = 14.7, z0 = 3.4, z1 = 10.7, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, dd = z1 - z0;
  const F = s.g(x0, cz) + 0.18, H = 3.35;
  a.box('concrete', cx, F - 1.2, cz, w + 0.4, 1.2, dd + 0.5, { color: 0xb3a996 });
  a.box('plaster', cx, F, cz, w, 1.05, dd, { color: BLUE, skip: '+y' });
  a.box('plaster', cx, F + 1.05, cz, w, H - 1.05, dd, { color: WHITE, skip: '+y' });
  a.box('plaster', cx, F + H, cz, w + 0.5, 0.16, dd + 0.5, { color: ORANGE, bottom: true });
  // Tall front parapet carrying the board, low ones behind it.
  a.box('plaster', cx, F + H + 0.16, z1 + 0.02, w + 0.3, 1.75, 0.26, { color: BLUE });
  for (const [x, z, ww, zz] of [[x0, cz, 0.2, dd], [x1, cz, 0.2, dd], [cx, z0, w, 0.2]] as const) a.box('plaster', x, F + H + 0.16, z, ww, 0.55, zz, { color: WHITE });
  a.quad('concrete', [x0, F + H + 0.2, z1], [x1, F + H + 0.2, z1], [x1, F + H + 0.2, z0], [x0, F + H + 0.2, z0], { color: 0xc4bba9 });
  s.solid(cx, F - 1.2, cz, w, H + 2.4, dd);
  s.sign('gas.main', cx, F + H + 1.05, z1 + 0.18, 7.7, 1.6, { glow: 0.5 });
  for (const x of [cx - 2.6, cx, cx + 2.6]) {
    pipe(d, 'metalPaint', [[x, F + H + 1.9, z1], [x, F + H + 2.15, z1 + 0.3], [x, F + H + 2.05, z1 + 0.75]], 0.025, 5, { color: 0x24303a });
    d.push(x, F + H + 1.95, z1 + 0.8, 0, 0.5);
    turn(d, 'metalPaint', 0, 0, 0, [[0.17, 0], [0.1, 0.09], [0, 0.12]], 10, { color: 0x24303a });
    d.sphere('lampGlow', 0, 0.02, 0, 0.09, 0.04, 0.09, 6, { color: 0xffedc4 });
    d.pop();
    s.halo(x, F + H + 1.92, z1 + 0.82, 0.9, 0xb98444);
  }

  // The mascot, waving nobody goodbye.
  a.box('plaster', cx, F + H + 0.2, z1 - 1.9, 2.4, 1.15, 3.6, { color: 0xffd76a });
  boto(a, d, 'plaster', cx, F + H + 1.33, z1 - 1.7, 1.18, 0);
  s.halo(cx, F + H + 2.7, z1 - 0.4, 2.6, 0x4a2433);

  // Service window with a deep counter and striped awning.
  windowUnit(s, 9.6, F + 1.05, z1, 2.6, 1.3, { frame: 0xffffff, sill: true, bars: 3 });
  for (let i = 0; i < 8; i++) {
    const x = 8.1 + i * 0.38, c = i % 2 ? WHITE : ORANGE;
    cloth(d, [x, F + 2.42, z1 + 0.95], [x + 0.38, F + 2.42, z1 + 0.95], [x + 0.38, F + 2.85, z1 + 0.05], [x, F + 2.85, z1 + 0.05], c);
    cloth(d, [x, F + 2.24, z1 + 0.95], [x + 0.38, F + 2.24, z1 + 0.95], [x + 0.38, F + 2.42, z1 + 0.95], [x, F + 2.42, z1 + 0.95], shade(c, 0.85), 0.12);
  }
  doorway(s, 12.7, F, z1, 1.0, 2.2, { color: ORANGE, frame: 0xffffff });
  s.sign('gas.office', 12.7, F + 2.65, z1 + 0.05, 1.7, 0.42, { glow: 0.6 });
  s.sign('gas.price', 14.05, F + 1.7, z1 + 0.05, 0.8, 1.12, { glow: 0.2 });
  s.block(a, 'concrete', 12.7, F - 0.9, z1 + 0.5, 1.5, 0.75, 0.55, { color: 0xc9bfae });
  // Mural on the wall you see from the gate.
  s.sign('gas.mural', x0 - 0.02, F + 1.95, cz - 0.4, 4.9, 2.8, { rotY: -Math.PI / 2, glow: 0.12 });
  extinguisher(d, x0, F + 0.9, z1 - 0.5, -Math.PI / 2);
  condenser(d, x0, F + 2.55, z0 + 0.9, -Math.PI / 2);
  windowUnit(s, cx, F + 1.2, z0, 1.6, 1.1, { rotY: Math.PI, grid: true, frame: 0xffffff });
  chair(d, 8.0, s.g(8, 11) + 0.0, 11.3, 0.4, WHITE);
}

/** Welded cage with two tiers of canisters. */
function cage(s: Site, x: number, z: number, rot: number, w: number) {
  const y = s.g(x, z) + 0.03, D = 1.25, H = 2.0;
  s.in(x, y, z, rot, () => {
    const d = s.d, c = { color: 0xe8e3d4 };
    d.box('metalPaint', 0, 0, 0, w, 0.12, D, { color: 0x5a6168 });
    const n = Math.round(w / 1.3);
    for (let i = 0; i <= n; i++) for (const q of [-1, 1]) d.box('metalPaint', -w / 2 + (w * i) / n, 0, (q * D) / 2, 0.06, H, 0.06, c);
    for (const h of [1.05, H]) {
      for (const q of [-1, 1]) d.box('metalPaint', 0, h - 0.05, (q * D) / 2, w, 0.06, 0.06, { ...c, bottom: true });
      for (const q of [-1, 1]) d.box('metalPaint', (q * w) / 2, h - 0.05, 0, 0.06, 0.06, D, { ...c, bottom: true });
    }
    d.box('metalPaint', 0, 1.0, 0, w, 0.04, D, { color: 0x7c848b, bottom: true });
    d.box('metalPaint', 0, H + 0.02, 0, w + 0.3, 0.05, D + 0.35, { color: ORANGE, bottom: true });
    const cols = Math.floor((w - 0.2) / 0.41);
    const base = s.rng.int(0, 2);
    for (let r = 0; r < 2; r++) for (let i = 0; i < cols; i++) for (let k = 0; k < 2; k++) {
      if (s.rng.chance(0.07)) continue;
      const full = s.rng.chance(0.86) ? CANS[(base + r) % 3] : s.rng.pick(CANS);
      canister(d, -w / 2 + 0.33 + i * ((w - 0.66) / (cols - 1)), 0.12 + r * 0.92, 0.33 - k * 0.52, full, { rot: s.rng.range(0, 2), lite: true });
    }
    s.net([[-w / 2, 0.12, D / 2 + 0.035], [w / 2, 0.12, D / 2 + 0.035], [w / 2, H, D / 2 + 0.035], [-w / 2, H, D / 2 + 0.035]], 0.13, 0xd5d9dc);
    for (const q of [-1, 1]) s.net([[(q * w) / 2, 0.12, q * D * 0.5], [(q * w) / 2, 0.12, -q * D * 0.5], [(q * w) / 2, H, -q * D * 0.5], [(q * w) / 2, H, q * D * 0.5]], 0.13, 0xd5d9dc);
    s.sign('gas.flame', -w / 2 + 0.55, 1.5, D / 2 + 0.06, 0.55, 0.55);
    s.sign('gas.nofume', w / 2 - 0.65, 1.52, D / 2 + 0.06, 0.85, 0.58);
    s.solid(0, 0, 0, w + 0.05, H + 0.05, D + 0.1, 0, 'metal');
  });
}

function platform(s: Site) {
  const { a, d } = s;
  const x0 = -9.6, x1 = 5.4, z0 = -10.6, z1 = -5.4, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0;
  const T = Math.max(s.g(x0, z1), s.g(x1, z1)) + 0.82;
  a.box('concrete', cx, T - 1.8, cz, w, 1.8, z1 - z0, { color: 0xc2b8a5 });
  s.solid(cx, T - 1.8, cz, w, 1.8, z1 - z0);
  for (let i = 0; i < 25; i++) d.box('metalPaint', x0 + 0.3 + i * 0.6, T - 0.24, z1 + 0.012, 0.6, 0.24, 0.03, { color: i % 2 ? 0x1a1a1a : PAL.gold });
  for (let i = 0; i < 5; i++) {
    const x = x0 + 1.6 + i * 2.95;
    tyre(d, x, T - 0.75, z1 + 0.12, 0.29, 0.09, { stand: Math.PI / 2 });
  }
  for (let i = 0; i < 3; i++) s.block(a, 'concrete', x1 + 0.2 + i * 0.32, T - 1.5, -6.4, 0.34, 1.5 - (i + 1) * 0.22, 1.5, { color: 0xb5ab99 });

  // Shed: tapered steel columns under a long zinc slope.
  const H = 3.3;
  for (const x of [x0 + 0.4, x0 + 5.1, x0 + 9.9, x1 - 0.4]) {
    d.box('metalPaint', x, T, z1 + -0.35, 0.16, H - 0.1, 0.16, { color: ORANGE });
    d.box('metalPaint', x, T, z0 + 0.4, 0.16, H + 0.75, 0.16, { color: ORANGE });
    d.push(x, T + H - 0.12, z1 + 0.6, 0, 0.176);
    d.box('metalPaint', 0, 0, -3.05, 0.12, 0.2, 6.2, { color: BLUE, bottom: true });
    d.pop();
    s.pillar(x, T, z1 - 0.35, 0.12, H, 'metal');
  }
  const front: [V3, V3] = [[x0 - 0.5, T + H + 0.06, z1 + 1.0], [x1 + 0.5, T + H + 0.06, z1 + 1.0]];
  const back: [V3, V3] = [[x1 + 0.5, T + H + 1.16, z0 - 0.2], [x0 - 0.5, T + H + 1.16, z0 - 0.2]];
  a.quad('zinc', front[0], front[1], back[0], back[1], { color: 0xe4e8e8 });
  a.quad('zinc', [x1 + 0.5, T + H + 0.01, z1 + 1.0], [x0 - 0.5, T + H + 0.01, z1 + 1.0], [x0 - 0.5, T + H + 1.11, z0 - 0.2], [x1 + 0.5, T + H + 1.11, z0 - 0.2], { color: 0x9aa09f });
  d.box('metalPaint', cx, T + H - 0.1, z1 + 1.02, w + 1.1, 0.3, 0.05, { color: ORANGE, bottom: true });
  s.sign('gas.nofume', cx - 4.4, T + H - 0.75, z1 + 0.02, 1.5, 1.03, { glow: 0.15 });

  // Rows of canisters by colour, pallets, scale and hand truck.
  for (let q = 0; q < 3; q++) for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) {
    const x = x0 + 0.75 + q * 3.6 + i * 0.38, z = z0 + 0.7 + r * 0.42;
    if (s.rng.chance(0.05)) continue;
    canister(d, x, T, z, CANS[q], { rot: s.rng.range(0, 2), lite: true });
    if (r === 0 || i % 4 !== 3) canister(d, x, T + 0.5, z, CANS[q], { rot: s.rng.range(0, 2), lite: true });
  }
  for (let i = 0; i < 7; i++) canister(d, x0 + 1.0 + (i % 4) * 0.42, T, z1 - 0.75 - Math.floor(i / 4) * 0.42, ORANGE, { rot: i, seg: 9 });
  pallet(d, x1 - 1.3, T, z0 + 1.2, 0.1);
  for (let i = 0; i < 6; i++) canister(d, x1 - 1.7 + (i % 3) * 0.4, T + 0.115, z0 + 1.0 + Math.floor(i / 3) * 0.42, BLUE, { rot: i * 0.7, seg: 9 });
  handTruck(s, x1 - 1.0, T, z1 - 1.3, 0.5);
  // Platform scale.
  rbox(d, 'metalPaint', 0.4, T, z1 - 1.1, 0.6, 0.12, 0.6, 0.03, { color: 0x3b8f5a });
  d.box('metalPaint', 0.4, T + 0.1, z1 - 1.38, 0.07, 0.95, 0.07, { color: 0x3b8f5a });
  rbox(d, 'metalPaint', 0.4, T + 1.0, z1 - 1.36, 0.38, 0.26, 0.12, 0.03, { color: WHITE, under: true });
  canister(d, 0.4, T + 0.12, z1 - 1.05, SILVER, { seg: 9 });
  for (const x of [x0 + 2.7, x0 + 7.5, x0 + 12.3]) pendant(s, x, T + H + 0.25, z1 - 1.6, 0.5, BLUE, 0.32, 1.8);
  s.pool(cx, T + 0.03, cz + 1, 7, 2.6, 0x4a3014);
  s.wash(cx, T + 1.6, z0 + 0.1, 7.5, 2, 0x3a2610);
}

function handTruck(s: Site, x: number, y: number, z: number, rot: number) {
  const d = s.d;
  d.push(x, y, z, rot);
  for (const q of [-0.17, 0.17]) {
    pipe(d, 'metalPaint', [[q, 0.05, 0.02], [q, 1.05, -0.32], [q, 1.2, -0.45]], 0.018, 5, { color: PAL.red });
    d.push(q * 1.45, 0.13, -0.08, 0, 0, Math.PI / 2);
    d.cyl('matte', 0, -0.03, 0, 0.13, 0.13, 0.06, 12, { color: 0x1f1f21, bottomCap: true });
    d.pop();
  }
  for (const h of [0.3, 0.7, 1.05]) d.tube('metalPaint', [-0.17, h, 0.02 - h * 0.33], [0.17, h, 0.02 - h * 0.33], 0.014, 5, { color: PAL.red });
  d.box('metalPaint', 0, 0.02, 0.15, 0.36, 0.025, 0.3, { color: 0x8a9299, bottom: true });
  canister(d, 0, 0.05, 0.16, ORANGE, { seg: 9 });
  d.pop();
}

function yard(s: Site) {
  const d = s.d;
  // Painted loading bay and arrows leading in from the gate.
  for (let i = 0; i < 6; i++) for (const x of [-3.6, 3.8]) s.pad('plaster', x - 0.07, -3.6 + i * 2.2, x + 0.07, -2.4 + i * 2.2, 0.035, { color: mix(PAL.gold, 0xcfc6b6, 0.25) });
  for (const z of [7.4, 3.2]) s.drape('plaster', [[-0.16, z + 1.0], [-0.16, z], [-0.5, z], [0, z - 0.8], [0.5, z], [0.16, z], [0.16, z + 1.0]], 0.035, { color: 0xf6f1e2 });
  // Loose canisters queueing for refill.
  for (let i = 0; i < 10; i++) {
    const x = 6.2 - (i % 5) * 0.43, z = -4.2 - Math.floor(i / 5) * 0.44;
    canister(d, x, s.g(x, z) + 0.02, z, CANS[(i * 7) % 3], { rot: i, seg: 9 });
    s.pillar(x, s.g(x, z), z, 0.18, 0.5, 'metal');
  }
  // Sand buckets on a rack: every depot has them, nobody has ever used one.
  const y = s.g(6.3, 5.2);
  for (const q of [-0.8, 0.8]) d.box('metalPaint', 6.3, y, 6.4 + q, 0.05, 1.5, 0.05, { color: WHITE });
  d.box('metalPaint', 6.3, y + 1.45, 6.4, 0.06, 0.06, 1.8, { color: WHITE, bottom: true });
  for (const q of [-0.55, 0, 0.55]) {
    turn(d, 'metalPaint', 6.3, y + 0.92, 6.4 + q, [[0.09, 0], [0.14, 0.28], [0.145, 0.3], [0.12, 0.27], [0, 0.26]], 10, { color: PAL.red });
    pipe(d, 'metalPaint', [[6.3, y + 1.2, 6.4 + q - 0.14], [6.3, y + 1.43, 6.4 + q], [6.3, y + 1.2, 6.4 + q + 0.14]], 0.007, 3, { color: 0x888e92 });
  }
  s.solid(6.3, y, 6.4, 0.3, 1.5, 1.7, 0, 'metal');
  drum(s, 13.6, s.g(13.6, -5) + 0.02, -5, PAL.red);
  drum(s, 13.6, s.g(13.6, -4.2) + 0.02, -4.2, 0x6b747b);
  potPlant(s, 6.4, s.g(6.4, 10.2), 9.6, 1.4, PAL.blue, 'sword');
  tree(s, 12.4, -7.6, 1.0);
  banana(s, 13.6, 1.6, 1);
  weeds(s, [[-14.3, 9.8], [-14.2, -7], [-11, -9.9], [13.9, -9.8], [14.2, -1.4], [6.6, -9.6]], 9, 0.7);
  // Floodlights over the yard.
  for (const [x, z, r] of [[-14.2, 8.2, 1.9], [6.6, -5, -2.4]] as const) {
    const g = s.g(x, z);
    d.tube('metalPaint', [x, g, z], [x, g + 5.6, z], 0.06, 7, { color: 0x8a9299 });
    s.pillar(x, g, z, 0.09, 5.6, 'metal');
    for (const q of [-0.32, 0.32]) {
      d.push(x, g + 5.5, z, r);
      d.push(q, 0, 0.12, 0, 0.7);
      rbox(d, 'metalPaint', 0, -0.13, 0, 0.46, 0.3, 0.16, 0.03, { color: 0x2b3238, under: true });
      d.quad('lampGlow', [-0.19, -0.09, 0.083], [0.19, -0.09, 0.083], [0.19, 0.13, 0.083], [-0.19, 0.13, 0.083], { color: 0xf4f7ff });
      d.pop();
      d.pop();
    }
    s.halo(x, g + 5.5, z, 1.9, 0x8a90a0);
  }
  s.pool(-1, s.g(-1, 2) + 0.05, 2, 9, 7.5, 0x3a3830);
  s.pool(10, s.g(10, 11) + 0.1, 11.2, 4.6, 1.8, 0x4a3014);
  bulbs(s, [-5.4, s.g(-5.4, 10.7) + 3.7, 11.1], [5.6, s.g(5.6, 10.7) + 3.7, 11.1], 0.35, 0.6);
}
