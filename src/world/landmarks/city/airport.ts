/** Aeroporto Júlio Belém: wing-roofed terminal, control tower, car park, apron and the island's own airliner. */
import * as THREE from 'three';
import { lerp } from '../../../core/math';
import { Batcher, type V3 } from '../../../gfx/batcher';
import { doorway, railing, windowUnit } from './joinery';
import { airliner, parkedCar } from './parked';
import { bush, flowerRing, palm, tree } from './plants';
import { bench, condenser, lampPost, litterBin, PAL, potPlant } from './props';
import { mix, pipe, prism, rbox, shade, turn } from './shapes';
import type { Site } from './site';

const WHITE = 0xfaf8f0, NAVY = 0x0a3d7c, SAND = 0xead9b4, CLAY = 0xb5452a;
const X0 = -28, X1 = 14, Z0 = -9, Z1 = 7.6, F = 0.18;

export function buildAirport(s: Site) {
  ground(s);
  terminal(s);
  tower(s, 19.4, 1.5);
  parking(s);
  fences(s);
  // Local +x is west and +z is north here; the apron lies behind the terminal, to the east.
  airliner(s, -54.5, -15.5, 1.05);
  apronGear(s);
  windsock(s, 27, -31);
}

function ground(s: Site) {
  const slab = (x: number, z: number) => shade(0xcfcabd, 0.93 + 0.07 * Math.sin(x * 0.35) * Math.sin(z * 0.4 + 1));
  s.pad('concrete', -72, -38, 40, Z0 + 0.2, 0.05, { tint: slab, surface: 'concrete', cell: 4 });
  s.pad('concrete', -31, Z0, 26, 15.4, 0.06, { color: 0xddd2bd, surface: 'concrete', cell: 4 });
  // Slab joints and the yellow taxi line leading to the runway.
  for (let i = 0; i < 28; i++) s.pad('concrete', -72 + i * 4 - 0.04, -38, -72 + i * 4 + 0.04, Z0, 0.058, { color: 0x8d8778, cell: 30 });
  for (let i = 0; i < 8; i++) s.pad('concrete', -72, -37.6 + i * 3.6, 40, -37.52 + i * 3.6, 0.058, { color: 0x8d8778, cell: 120 });
  const line: [number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    line.push([lerp(-54.5, -20, t), -15.5 - 22.5 * t ** 1.8]);
  }
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], l = Math.hypot(bx - ax, bz - az), nx = (-(bz - az) / l) * 0.1, nz = ((bx - ax) / l) * 0.1;
    s.drape('metalPaint', [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]], 0.066, { color: PAL.gold, batch: s.d, cell: 30 });
  }
}

/** Height of the roof's upper skin along the building's depth. */
const roofY = (z: number) => {
  const t = (z - (Z0 - 2)) / (16 - (Z0 - 2));
  return 4.6 + 3.9 * Math.sin(Math.PI * (0.1 + 0.62 * t)) + 1.1 * t;
};

function terminal(s: Site) {
  const { a, d } = s, cx = (X0 + X1) / 2, w = X1 - X0;
  // Aerofoil roof sweeping from the apron to the kerb-side canopy.
  const n = 16, zb = Z0 - 2, zf = 14.6, half = w / 2 + 1.8;
  for (let i = 0; i < n; i++) {
    const z0 = lerp(zb, zf, i / n), z1 = lerp(zb, zf, (i + 1) / n), y0 = roofY(z0), y1 = roofY(z1);
    const t0 = 0.12 + 0.42 * Math.sin((Math.PI * i) / n), t1 = 0.12 + 0.42 * Math.sin((Math.PI * (i + 1)) / n);
    a.quad('metalPaint', [cx - half, y1, z1], [cx + half, y1, z1], [cx + half, y0, z0], [cx - half, y0, z0], { color: i % 4 === 0 ? 0xe6e8e6 : 0xf4f5f1 });
    a.quad('metalPaint', [cx + half, y1 - t1, z1], [cx - half, y1 - t1, z1], [cx - half, y0 - t0, z0], [cx + half, y0 - t0, z0], { color: SAND });
    for (const q of [1, -1]) {
      const p: [V3, V3, V3, V3] = [[cx + q * half, y1 - t1, z1], [cx + q * half, y0 - t0, z0], [cx + q * half, y0, z0], [cx + q * half, y1, z1]];
      a.quad('metalPaint', ...((q > 0 ? p : [p[1], p[0], p[3], p[2]]) as [V3, V3, V3, V3]), { color: NAVY });
    }
  }
  a.quad('metalPaint', [cx - half, roofY(zf) - 0.14, zf], [cx + half, roofY(zf) - 0.14, zf], [cx + half, roofY(zf), zf], [cx - half, roofY(zf), zf], { color: CLAY });
  s.solid(cx, 5.2, 2, w, 2.6, 22);

  // Side walls follow the curve; woven frieze at eye level.
  for (const [x, q] of [[X0, -1], [X1, 1]] as const) {
    const m = 8;
    for (let i = 0; i < m; i++) {
      const z0 = lerp(Z0, Z1, i / m), z1 = lerp(Z0, Z1, (i + 1) / m);
      const p: [V3, V3, V3, V3] = [[x, F, z1], [x, F, z0], [x, roofY(z0) - 0.35, z0], [x, roofY(z1) - 0.35, z1]];
      a.quad('plaster', ...((q > 0 ? p : [p[1], p[0], p[3], p[2]]) as [V3, V3, V3, V3]), { color: WHITE });
    }
    s.in(x, 0, (Z0 + Z1) / 2, (q * Math.PI) / 2, () => {
      for (const u of [-4.1, 4.1]) s.sign('aero.weave', u, F + 1.05, 0.03, 8.2, 1.02);
      for (const u of [-5, 0, 5]) windowUnit(s, u, F + 2.3, 0, 2.6, 1.7, { frame: 0xffffff, bars: 2 });
      condenser(d, 7.2, F + 3.4, 0);
    });
  }
  s.solid(cx, 0, (Z0 + Z1) / 2, w, 6.4, Z1 - Z0);

  // Glazed fronts on both sides of the building.
  for (const [z, q] of [[Z1, 1], [Z0, -1]] as const) s.in(cx, 0, z, q > 0 ? 0 : Math.PI, () => {
    const top = roofY(z) - 0.5, bays = 14, bw = w / bays;
    a.quad('plaster', [-w / 2, F, 0], [w / 2, F, 0], [w / 2, F + 0.6, 0], [-w / 2, F + 0.6, 0], { color: NAVY });
    a.quad('plaster', [-w / 2, F + 3.3, 0], [w / 2, F + 3.3, 0], [w / 2, top, 0], [-w / 2, top, 0], { color: WHITE });
    for (let i = 0; i <= bays; i++) d.box('metalPaint', -w / 2 + i * bw, F, 0.06, 0.16, top - F, 0.2, { color: 0xffffff, skip: '+y' });
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (i + 0.5) * bw;
      if (i === 6 || i === 7) {
        doorway(s, x, F, 0, bw - 0.5, 2.7, { double: true, glass: true, color: NAVY });
        a.quad('plaster', [x - bw / 2, F + 2.6, 0], [x + bw / 2, F + 2.6, 0], [x + bw / 2, F + 3.3, 0], [x - bw / 2, F + 3.3, 0], { color: NAVY });
        continue;
      }
      windowUnit(s, x, F + 0.6, 0, bw - 0.24, 2.7, { frame: 0xffffff, bars: 2 });
      if (q > 0) d.quad('windowDark', [x - bw / 2 + 0.12, F + 3.6, 0.02], [x + bw / 2 - 0.12, F + 3.6, 0.02], [x + bw / 2 - 0.12, top - 0.2, 0.02], [x - bw / 2 + 0.12, top - 0.2, 0.02], { color: s.rng.int(0x202020, 0xffffff) });
    }
    if (q < 0) s.sign('aero.welcome', 0, F + 4.0, 0.12, 8.4, 1.47, { glow: 0.6 });
  });
  // Raking struts carry the canopy.
  for (let i = 0; i < 6; i++) {
    const x = X0 + 2.5 + i * 7.4, y = roofY(12.4) - 0.3;
    rbox(a, 'concrete', x, 0, 11.2, 0.8, 0.55, 0.8, 0.08, { color: 0xe9e2d0 });
    for (const q of [-1, 1]) pipe(d, 'metalPaint', [[x, 0.5, 11.2], [x + q * 1.3, y, 12.6]], 0.095, 8, { color: 0xffffff });
    pipe(d, 'metalPaint', [[x, 0.5, 11.2], [x, roofY(8.6) - 0.4, 8.7]], 0.08, 7, { color: 0xffffff });
    s.pillar(x, 0, 11.2, 0.42, 3.6);
    d.box('lampGlow', x + 3.7, roofY(11) - 0.62, 11, 1.8, 0.04, 0.2, { color: 0xf6f3e4, bottom: true });
    s.halo(x + 3.7, roofY(11) - 0.7, 11, 1.7, 0x7d776a);
  }
  s.groundPool(cx, 10.6, 23, 6.5, 0x5a5444);
  // Free-standing name on the leading edge, readable from the road.
  s.sign('aero.main', cx, roofY(zf) + 0.98, zf - 0.35, 18.4, 2.0, { glow: 0.9 });
  s.sign('aero.main', cx, roofY(zf) + 0.98, zf - 0.37, 18.4, 2.0, { rotY: Math.PI, glow: 0.9 });
  for (let i = 0; i < 9; i++) d.box('metalPaint', cx - 8.8 + i * 2.2, roofY(zf) - 0.1, zf - 0.42, 0.05, 1.2, 0.05, { color: 0x6b747b });
  s.sign('aero.welcome', cx, F + 4.7, Z1 + 0.2, 5.7, 1.0, { glow: 0.6 });
  s.sign('aero.board', X1 - 6.8, F + 1.95, Z1 + 0.16, 2.5, 1.38, { glow: 1 });
  // Benches, trolleys and pots along the kerb.
  for (const x of [-22.5, -17.5, 6.2, 11]) bench(s, x, 8.5, 0, NAVY, 0.06);
  for (const x of [-25.2, -9.8, -4.2, 12.9]) potPlant(s, x, 0.06, 8.5, 1.7, CLAY, 'fern');
  for (let i = 0; i < 4; i++) trolley(s, -13.6 + i * 0.42, 0.06, 9.2, 0.15);
  litterBin(s, 3.4, 8.7, NAVY, 0.06);
  for (const x of [-26, -20, 4, 10]) for (let k = 0; k < 3; k++) d.box('metalPaint', x + k * 1.2, 0.06, 15.0, 0.6, 0.012, 0.18, { color: 0xffffff });
}

function trolley(s: Site, x: number, y: number, z: number, rot: number) {
  const d = s.d;
  d.push(x, y, z, rot);
  for (const q of [-0.26, 0.26]) pipe(d, 'metalPaint', [[q, 0.18, 0.5], [q, 0.2, -0.4], [q, 1.0, -0.55]], 0.018, 5, { color: 0xc3c9cf });
  d.box('metalPaint', 0, 0.2, 0.05, 0.56, 0.03, 0.9, { color: NAVY });
  d.tube('metalPaint', [-0.26, 1.0, -0.55], [0.26, 1.0, -0.55], 0.022, 5, { color: CLAY });
  for (const [q, e] of [[-0.24, -0.35], [0.24, -0.35], [0, 0.45]]) d.cyl('matte', q, 0, e, 0.06, 0.06, 0.14, 8, { color: 0x1f1f21 });
  d.pop();
}

function tower(s: Site, x: number, z: number) {
  const { a, d } = s;
  s.in(x, 0, z, 0, () => {
    a.box('concrete', 0, -0.2, 0, 5.4, 0.7, 5.4, { color: 0xc9c1b0 });
    // Tapering shaft, stair windows and a woven band.
    const H = 10.4, at = (y: number) => lerp(2.05, 1.55, y / H);
    for (let f = 0; f < 4; f++) s.in(0, 0, 0, (f * Math.PI) / 2, () => {
      a.quad('plaster', [-at(0), 0.4, at(0)], [at(0), 0.4, at(0)], [at(H), H, at(H)], [-at(H), H, at(H)], { color: f % 2 ? WHITE : SAND });
      d.push(0, 0, 0);
      for (let k = 0; k < 4; k++) windowUnit(s, 0, 1.7 + k * 2.1, at(1.7 + k * 2.1) + 0.02, 0.8, 1.2, { frame: 0xffffff, bars: 1 });
      d.pop();
      s.sign('aero.weave', 0, H - 0.6, at(H - 0.6) + 0.04, 3.05, 0.6);
    });
    // Gallery and glazed cab with outward-leaning glass.
    a.push(0, H, 0);
    turn(a, 'plaster', 0, 0, 0, [[1.6, 0], [2.9, 0.65], [2.9, 0.9], [2.0, 0.9]], 8, { color: NAVY, rotY: Math.PI / 8 });
    turn(d, 'windowDark', 0, 0.9, 0, [[2.0, 0.55], [2.35, 1.95]], 8, { color: 0x4a90a0, rotY: Math.PI / 8 });
    turn(a, 'plaster', 0, 0.9, 0, [[2.02, 0], [2.02, 0.56], [1.8, 0.56]], 8, { color: WHITE, rotY: Math.PI / 8 });
    turn(a, 'plaster', 0, 2.85, 0, [[2.35, 0], [2.95, 0.06], [2.95, 0.34], [0.6, 0.62], [0, 0.62]], 8, { color: CLAY, rotY: Math.PI / 8 });
    a.pop();
    for (let i = 0; i < 8; i++) {
      const q = (i / 8) * Math.PI * 2 + Math.PI / 8;
      d.tube('metalPaint', [Math.cos(q) * 2.02, H + 1.45, -Math.sin(q) * 2.02], [Math.cos(q) * 2.38, H + 2.86, -Math.sin(q) * 2.38], 0.05, 5, { color: 0xffffff });
    }
    const ring: [number, number][] = Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2 + Math.PI / 8) * 2.8, Math.sin((i / 8) * Math.PI * 2 + Math.PI / 8) * 2.8]);
    railing(d, 'metalPaint', ring, H + 0.9, 0.95, { color: 0xffffff, gap: 0.4 });
    d.tube('metalPaint', [0, H + 3.45, 0], [0, H + 6.2, 0], 0.045, 6, { color: 0xffffff });
    for (const [h, l] of [[4.4, 0.9], [5.0, 0.7], [5.6, 0.5]]) d.tube('metalPaint', [-l / 2, H + h, 0], [l / 2, H + h, 0], 0.018, 4, { color: 0xffffff });
    d.sphere('lampGlow', 0, H + 6.28, 0, 0.12, 0.13, 0.12, 8, { color: 0xff3020 });
    s.halo(0, H + 6.28, 0, 1.6, 0x8a2018);
    s.halo(0, H + 2.2, 0, 4.2, 0x1c3a40);
    turn(d, 'metalPaint', 1.1, H + 3.4, 0.4, [[0.05, 0], [0.05, 0.5], [0.42, 0.62], [0.42, 0.68], [0, 0.6]], 12, { color: 0xe4e6e2 });
    s.solid(0, 0, 0, 4.2, H + 3.4, 4.2);
  });
}

function parking(s: Site) {
  const lot = (x: number, z: number) => shade(0x9d988c, 0.95 + 0.05 * Math.sin(x + z));
  s.pad('concrete', 8.4, 15.4, 42, 28.6, 0.045, { tint: lot, surface: 'concrete', cell: 4 });
  s.kerb('concrete', [[8.4, 28.6], [42, 28.6], [42, 15.6]], 0.16, 0.22, { color: 0xeae4d5 });
  for (let i = 0; i <= 11; i++) s.d.box('metalPaint', 11 + i * 2.7, s.g(11 + i * 2.7, 25.8) + 0.05, 25.8, 0.1, 0.01, 4.8, { color: 0xf6f1e2 });
  const paint = [0xd7141a, 0xf2f0e8, 0x1f5fb0, 0x8a9299, 0x2f7a4a];
  [0, 1, 3, 5, 8].forEach((slot, i) => parkedCar(s, 12.35 + slot * 2.7, 25.9, (i % 2 ? 0 : Math.PI) + s.rng.range(-0.04, 0.04), paint[i], i === 1));
  for (const x of [14.5, 25.5, 36.5]) lampPost(s, x, 29.6, { h: 5.2, globes: 2, color: NAVY });
  for (const [x, k] of [[10, 0.9], [20, 1.05], [31, 0.95], [41, 1.1]]) tree(s, x, 31.8, k);
  for (const x of [15, 26, 36]) bush(s, x, 31.2, 0.9, { flowers: [PAL.red, PAL.gold] });
  // Roundabout bed with a palm in front of the entrance.
  for (const x of [27.5, 33, 38.5]) palm(s, x, 13.6, 6);
  flowerRing(s, 33, 13.6, 0.4, 2.4, [CLAY, PAL.gold, 0xffffff], 4);
}

function fences(s: Site) {
  const run = (pts: [number, number][]) => {
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 3));
      for (let k = 0; k < n; k++) {
        const f = (e: number): [number, number] => [ax + ((bx - ax) * e) / n, az + ((bz - az) * e) / n];
        const p = f(k), q = f(k + 1), y0 = s.g(...p), y1 = s.g(...q), H = 2.3;
        s.d.box('metalPaint', p[0], y0 - 0.2, p[1], 0.11, H + 0.25, 0.11, { color: 0xd8d4c6 });
        s.d.tube('metalPaint', [p[0], y0 + H, p[1]], [p[0], y0 + H + 0.38, p[1] - 0.28], 0.03, 4, { color: 0xd8d4c6 });
        for (const h of [0.08, H - 0.04]) s.d.tube('metalPaint', [p[0], y0 + h, p[1]], [q[0], y1 + h, q[1]], 0.022, 4, { color: 0x9aa3ab });
        for (const h of [0.14, 0.34]) s.d.tube('metalPaint', [p[0], y0 + H + h, p[1] - h * 0.72], [q[0], y1 + H + h, q[1] - h * 0.72], 0.008, 3, { color: 0x6b747b });
        s.net([[p[0], y0 + 0.08, p[1]], [q[0], y1 + 0.08, q[1]], [q[0], y1 + H, q[1]], [p[0], y0 + H, p[1]]], 0.14, 0xc9ced3);
      }
      s.solid((ax + bx) / 2, Math.min(s.g(ax, az), s.g(bx, bz)), (az + bz) / 2, 0.12, 2.6, l, Math.atan2(bx - ax, bz - az), 'metal');
    }
  };
  run([[23.8, Z0 + 1], [46, Z0 + 1], [46, -22]]);
  run([[X0, Z0 + 1], [-37, Z0 + 1]]);
}

function apronGear(s: Site) {
  const d = s.d;
  // Boarding stairs at the rear door.
  s.in(-49.6, s.g(-49, -21) + 0.05, -20.6, 1.05 + Math.PI / 2, () => {
    const n = 8;
    for (let i = 0; i < n; i++) d.box('metalPaint', 0, 0.3 + i * 0.17, 1.2 - i * 0.26, 0.95, 0.05, 0.28, { color: 0xd9dde0, bottom: true });
    for (const q of [-0.5, 0.5]) {
      pipe(d, 'metalPaint', [[q, 0.25, 1.35], [q, 1.62, -0.7], [q, 1.62, -1.3]], 0.05, 5, { color: CLAY });
      pipe(d, 'metalPaint', [[q, 1.2, 1.35], [q, 2.55, -0.7], [q, 2.55, -1.3]], 0.022, 5, { color: 0xffffff });
      for (const [h, z] of [[0.3, 1.3], [0.95, 0.3], [1.6, -0.7]]) d.tube('metalPaint', [q, h, z], [q, h + 0.94, z], 0.018, 4, { color: 0xffffff });
      for (const z of [0.9, -1.1]) d.push(q, 0.16, z, 0, 0, Math.PI / 2).cyl('matte', 0, -0.05, 0, 0.16, 0.16, 0.1, 10, { color: 0x1f1f21, bottomCap: true }).pop();
    }
    d.box('metalPaint', 0, 1.58, -1.0, 1.0, 0.05, 0.7, { color: 0xd9dde0, bottom: true });
    s.solid(0, 0, 0, 1.2, 1.6, 2.8, 0, 'metal');
  });
  // Baggage train: tug plus two carts.
  s.in(-30, 0.06, -17.5, 0.5, () => {
    rbox(d, 'metalPaint', 0, 0.25, 0, 1.2, 0.6, 2.2, 0.08, { color: PAL.gold });
    rbox(d, 'metalPaint', 0, 0.85, -0.5, 1.0, 0.5, 0.2, 0.05, { color: 0x2b2f33 });
    for (const [q, e] of [[-0.5, 0.7], [0.5, 0.7], [-0.5, -0.7], [0.5, -0.7]]) d.push(q, 0.26, e, 0, 0, Math.PI / 2).cyl('matte', 0, -0.12, 0, 0.26, 0.26, 0.24, 12, { color: 0x1f1f21, bottomCap: true }).pop();
    s.solid(0, 0, 0, 1.3, 1.2, 2.3, 0, 'metal');
    for (let c = 0; c < 2; c++) {
      const z = -3 - c * 2.9;
      d.box('metalPaint', 0, 0.42, z, 1.3, 0.08, 2.3, { color: 0x8a9299 });
      d.tube('metalPaint', [0, 0.4, z + 1.15], [0, 0.4, z + 1.9], 0.03, 5, { color: 0x3a4148 });
      for (const [q, e] of [[-0.55, 0.8], [0.55, 0.8], [-0.55, -0.8], [0.55, -0.8]]) d.push(q, 0.2, z + e, 0, 0, Math.PI / 2).cyl('matte', 0, -0.05, 0, 0.2, 0.2, 0.1, 10, { color: 0x1f1f21, bottomCap: true }).pop();
      for (let i = 0; i < 7; i++) rbox(d, 'metalPaint', s.rng.range(-0.35, 0.35), 0.5 + (i > 3 ? 0.36 : 0), z - 0.85 + (i % 4) * 0.52, s.rng.range(0.4, 0.6), s.rng.range(0.28, 0.4), s.rng.range(0.24, 0.4), 0.04, { color: s.rng.pick([0x2f5fa0, 0x8a2f2a, 0x3a3f46, 0xc98a45, 0x2f7a4a, 0xd8b04a]), rotY: s.rng.range(-0.3, 0.3) });
      s.solid(0, 0, z, 1.35, 1.2, 2.3, 0, 'metal');
    }
  });
  for (const [x, z] of [[-40, -10], [-66, -8], [-68, -24], [-42, -30]]) {
    turn(d, 'metalPaint', x, s.g(x, z) + 0.05, z, [[0.22, 0], [0.22, 0.04], [0.15, 0.05], [0.03, 0.62], [0, 0.62]], 10, { tint: (r, h) => (h > 0.26 && r > 0.03 ? 0xffffff : 0xff6a1a) });
  }
}

/** Orange and white sock that swings with the wind. */
function windsock(s: Site, x: number, z: number) {
  const y = s.g(x, z) + 0.04, d = s.d;
  d.tube('metalPaint', [x, y, z], [x, y + 5.4, z], 0.055, 7, { color: 0xffffff });
  for (const h of [1, 3]) d.tube('metalPaint', [x, y + h, z], [x, y + h + 0.9, z], 0.058, 7, { color: 0xff6a1a });
  rbox(s.a, 'concrete', x, y - 0.1, z, 0.9, 0.3, 0.9, 0.05, { color: 0xffffff });
  s.pillar(x, y, z, 0.09, 5.4, 'metal');
  s.halo(x, y + 5.7, z, 1.4, 0x7a4a2a);
  d.sphere('lampGlow', x, y + 5.55, z, 0.07, 0.07, 0.07, 6, { color: 0xffb080 });
  const b = new Batcher(0);
  const n = 5, L = 2.6;
  for (let i = 0; i < n; i++) {
    const r0 = lerp(0.42, 0.2, i / n), r1 = lerp(0.42, 0.2, (i + 1) / n), z0 = (i / n) * L, z1 = ((i + 1) / n) * L;
    for (let k = 0; k < 12; k++) {
      const a0 = (k / 12) * Math.PI * 2, a1 = ((k + 1) / 12) * Math.PI * 2;
      const p = (a: number, r: number, zz: number): V3 => [Math.cos(a) * r, Math.sin(a) * r - zz * zz * 0.035, zz];
      b.quad('flag', p(a0, r0, z0), p(a1, r0, z0), p(a1, r1, z1), p(a0, r1, z1), { color: i % 2 ? 0xffffff : 0xff6a1a, uv: [k / 12, (i / n) * 0.7, (k + 1) / 12, ((i + 1) / n) * 0.7] });
    }
  }
  const g = b.build();
  g.children.forEach((c) => (c.matrixAutoUpdate = true));
  const pivot = new THREE.Group();
  pivot.add(g);
  pivot.position.copy(s.world(x, y + 5.1, z));
  s.attach(pivot);
  s.ticks.push((c) => {
    pivot.rotation.y = s.heading(1.9 + 0.35 * Math.sin(c.time * 0.31) + 0.12 * Math.sin(c.time * 1.7));
    pivot.rotation.x = lerp(1.15, 0.08, Math.min(1, 0.25 + c.wind)) + 0.05 * Math.sin(c.time * 3.1);
  });
  prism(d, 'metalPaint', x, y + 5.1, z, [[-0.05, -0.05], [0.05, -0.05], [0.05, 0.4], [-0.05, 0.4]], 0.05, { color: mix(0xffffff, 0x888888, 0.4) });
}
