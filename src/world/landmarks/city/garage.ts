/** Oficina do Seu Zeca: open workshop hall, tyre shed and the player's home upstairs. */
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../../core/math';
import { Batcher, type V3 } from '../../../gfx/batcher';
import { CURB_H } from '../../layout';
import { doorway, railing, windowUnit } from './joinery';
import { acaiClump, banana, tree } from './plants';
import { bicycle, bottle, bulbs, bunting, chair, condenser, crate, drum, extinguisher, FESTA, PAL, pendant, potPlant, RUBBER, speaker, tyre, tyreStack, waterTank } from './props';
import { type B, circlePts, cloth, litPanel, mix, pipe, prism, rbox, ringSolid, sagging, shade, turn } from './shapes';
import type { Site } from './site';
import { sleepingDog } from './statues';

export interface GarageRig {
  spot: { x: number; y: number; z: number; heading: number };
  camera: { pos: [number, number, number]; look: [number, number, number] };
}

const F = CURB_H;
/** Hall: left, right, back, front and eaves / ridge heights. */
const L = -9, R = 4, BK = -4, FR = 10.2, EAVE = 4.3, RIDGE = 6.75, CX = (L + R) / 2;
const SPOT: [number, number] = [-2.5, 3.4];
const LAMPS: [number, number][] = [[-5.4, -1.6], [-2.5, 3.1], [0.6, -1.4], [-5.4, 6.6], [0.6, 6.6]];

const YELLOW = 0xf2b233, TEAL = 0x1c8f8a, CREAM = 0xf3e4c2, TURQ = 0x43b8ae, BRICKRED = 0xc2553a;

export function buildGarage(s: Site): GarageRig {
  ground(s);
  hall(s);
  facade(s);
  roof(s);
  house(s);
  bench(s);
  leftWall(s);
  rightWall(s);
  machines(s);
  shed(s);
  backyard(s);
  dressing(s);
  fan(s, -2.35, 3.75, BK + 0.32);
  light(s);
  const w = (x: number, y: number, z: number) => s.world(x, y, z).toArray() as [number, number, number];
  const [x, y, z] = w(SPOT[0], F, SPOT[1]);
  return { spot: { x, y, z, heading: s.heading() }, camera: { pos: w(-0.35, 1.72, 8.15), look: w(-2.75, 1.02, 3.0) } };
}

function ground(s: Site) {
  // Oil, tyre marks and dust, darker towards the walls.
  const stain = (x: number, z: number) => {
    let k = 0.96 + 0.08 * Math.sin(x * 1.7) * Math.sin(z * 1.3 + 1);
    for (const [ox, oz, r] of [[-2.2, 2.4, 1.1], [-3.4, 4.6, 0.7], [1.0, -1.6, 1.3], [-6.5, -2.4, 1.6], [2.6, -3, 1.4], [-10.8, 3, 2]]) k -= 0.34 * Math.exp(-((x - ox) ** 2 + (z - oz) ** 2) / (r * r));
    if (x > L && x < R) k *= lerp(0.72, 1, smoothstep(0, 1.6, Math.min(x - L, R - x, z - BK)));
    return shade(0xd9d0c0, clamp(k, 0.35, 1.1));
  };
  s.pad('concrete', -13, BK - 0.1, 4, 10.5, 0, { level: F, cell: 0.85, tint: stain });
  s.a.box('concrete', -4.5, -0.6, 3.25, 17, 0.6 + F - 0.001, 14.5, { color: 0xa99f8e, skip: '+y' });
  s.solid(-4.5, F - 0.6, 3.25, 17, 0.6, 14.5);
  // Slope from the pavement to the slab.
  const x0 = -7.6, x1 = 2.6, n = 6, tris: V3[] = [];
  for (let i = 0; i < n; i++) {
    const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 1) / n);
    const A: V3 = [a, s.g(a, 11.75) + 0.004, 11.75], B2: V3 = [b, s.g(b, 11.75) + 0.004, 11.75], C: V3 = [b, F, 10.45], D: V3 = [a, F, 10.45];
    s.a.quad('concrete', A, B2, C, D, { color: i % 2 ? 0xcfc6b4 : 0xc3b9a6 });
    tris.push(A, B2, C, A, C, D);
  }
  s.soup(tris, 'concrete');
  // Worn yellow bay lines.
  for (const x of [SPOT[0] - 2.35, SPOT[0] + 2.35]) for (let i = 0; i < 5; i++) s.a.box('concrete', x, F, 1.2 + i * 1.12, 0.11, 0.004, 0.9 - (i % 3) * 0.12, { color: 0xffd84a });
}

/** Two-tone workshop paint with soot near the roof, damp near the floor and a warm bloom under each lamp. */
const paintIn = (axis: 'x' | 'z', off: number) => (u: number, v: number) => {
  const h = v + F;
  const x = axis === 'x' ? u + off : off, z = axis === 'x' ? BK : u + 0;
  let k = lerp(0.62, 1, smoothstep(0, 0.7, v)) * lerp(1, 0.72, smoothstep(3.2, 6.2, h));
  const edge = axis === 'x' ? Math.min(x - L, R - x) : 3;
  k *= lerp(0.66, 1, smoothstep(0, 1.3, edge));
  let warm = 0;
  for (const [lx, lz] of LAMPS) warm += Math.exp(-((x - lx) ** 2 + (z - lz) ** 2 + (h - 2.6) ** 2 * 0.7) / 5);
  const base = h < 1.5 ? 0x3d8f86 : h < 1.62 ? 0xd9402a : CREAM;
  return shade(mix(base, 0xffc56a, clamp(warm * 0.3)), k * (0.95 + 0.07 * Math.sin(u * 3.1 + v * 2)));
};

function hall(s: Site) {
  const a = s.a, H = EAVE - F, D = FR - BK;
  // Outer skins.
  for (const [y0, y1, c] of [[0, 1.3, TEAL], [1.3, H, YELLOW]] as const) {
    a.quad('plasterOld', [L - 0.1, F + y0, BK - 0.1], [L - 0.1, F + y0, FR], [L - 0.1, F + y1, FR], [L - 0.1, F + y1, BK - 0.1], { color: shade(c, 0.9), color2: c });
    a.quad('plasterOld', [R + 0.1, F + y0, BK - 0.1], [L - 0.1, F + y0, BK - 0.1], [L - 0.1, F + y1, BK - 0.1], [R + 0.1, F + y1, BK - 0.1], { color: shade(c, 0.88), color2: c });
    a.quad('plasterOld', [R + 0.1, F + y0, 0], [R + 0.1, F + y0, BK - 0.1], [R + 0.1, F + y1, BK - 0.1], [R + 0.1, F + y1, 0], { color: shade(c, 0.9), color2: c });
  }
  a.triangle('plasterOld', [R + 0.1, EAVE, BK - 0.1], [L - 0.1, EAVE, BK - 0.1], [CX, RIDGE - 0.05, BK - 0.1], { color: YELLOW });
  // Inner faces carry the baked light.
  litPanel(a, 'plasterOld', CX, F, BK + 0.1, R - L - 0.2, H, 26, 12, paintIn('x', CX));
  const gable = paintIn('x', CX);
  const g = 10;
  for (let i = 0; i < g; i++) {
    const x0 = lerp(L, R, i / g), x1 = lerp(L, R, (i + 1) / g);
    const top = (x: number) => EAVE + (RIDGE - 0.08 - EAVE) * (1 - Math.abs(x - CX) / ((R - L) / 2));
    a.quad('plasterOld', [x0, EAVE, BK + 0.1], [x1, EAVE, BK + 0.1], [x1, top(x1), BK + 0.1], [x0, top(x0), BK + 0.1], { color: gable((x0 + x1) / 2 - CX, H) });
  }
  litPanel(a, 'plasterOld', L + 0.1, F, (BK + FR) / 2, D, H, 24, 12, (u, v) => paintIn('z', L)(u + (BK + FR) / 2, v), Math.PI / 2);
  litPanel(a, 'plasterOld', R - 0.1, F, (BK + FR) / 2, D, H, 24, 12, (u, v) => paintIn('z', R)(-u + (BK + FR) / 2, v), -Math.PI / 2);
  s.solid(L, F, (BK + FR) / 2, 0.24, H, D);
  s.solid(R, F, (BK + FR) / 2, 0.24, H, D);
  s.solid(CX, F, BK, R - L, H + 1.6, 0.24);
  // Mural beside the tool board.
  s.sign('zeca.mural', 0.55, 3.0, BK + 0.115, 4.9, 3.06, { glow: 0.12 });
}

const OPEN0 = -6.4, OPEN1 = 1.4;

function facade(s: Site) {
  const a = s.a, d = s.d, z = FR;
  const H = 3.55;
  for (const [x0, x1] of [[L - 0.1, OPEN0], [OPEN1, R]] as const) {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    a.box('plasterOld', cx, F, z, w, 1.3, 0.34, { color: TEAL, skip: '+y' });
    a.box('plasterOld', cx, F + 1.3, z, w, H - 1.3 + 0.75, 0.34, { color: YELLOW, skip: '+y' });
    a.box('plasterOld', cx, F + 1.27, z, w + 0.02, 0.09, 0.4, { color: 0xfff4da });
    s.solid(cx, F, z, w, EAVE, 0.36);
  }
  for (const x of [OPEN0 + 0.02, OPEN1 - 0.02]) {
    rbox(a, 'concrete', x, F, z, 0.5, 0.95, 0.52, 0.05, { color: 0xe7ddc9 });
    a.box('plasterOld', x, F + 0.95, z, 0.4, H - 0.95, 0.44, { color: 0xfff1d2, skip: '+y' });
    for (let i = 0; i < 4; i++) d.box('metalPaint', x, F + 0.12 + i * 0.2, z, 0.515, 0.1, 0.535, { color: i % 2 ? 0x18181a : 0xffc21c, skip: '+y' });
  }
  // Lintel, header and gable.
  a.box('plasterOld', CX, F + H, z, R - L + 0.2, EAVE - F - H, 0.34, { color: YELLOW, bottom: true });
  a.triangle('plasterOld', [L - 0.1, EAVE, z + 0.17], [R + 0.1, EAVE, z + 0.17], [CX, RIDGE - 0.05, z + 0.17], { color: YELLOW });
  a.triangle('plasterOld', [R + 0.1, EAVE, z - 0.17], [L - 0.1, EAVE, z - 0.17], [CX, RIDGE - 0.05, z - 0.17], { color: shade(CREAM, 0.7) });
  s.solid(CX, F + H, z, R - L, 1.4, 0.36);
  d.box('metalPaint', CX, F + H - 0.02, z, OPEN1 - OPEN0 + 0.4, 0.16, 0.42, { color: 0x3a4148, bottom: true });

  // Rolled-up shutter with a hand of slats still showing.
  d.push(CX, F + H - 0.26, z - 0.42);
  d.push(-3.8, 0, 0, 0, 0, -Math.PI / 2);
  d.cyl('metalPaint', 0, 0, 0, 0.27, 0.27, 7.6, 14, { color: 0x8c959c, bottomCap: true });
  for (let i = 0; i < 6; i++) ringSolid(d, 'metalPaint', 0, 0.4 + i * 1.36, 0, 0.27, 0.014, { seg: 14, sides: 4, color: 0x5f686f });
  d.pop();
  for (let i = 0; i < 3; i++) d.box('metalPaint', 0, -0.2 - i * 0.075 + 0.1, 0.24, 7.5, 0.066, 0.02, { color: i % 2 ? 0x9aa3aa : 0x868f96, bottom: true });
  d.pop();
  for (const x of [OPEN0 + 0.24, OPEN1 - 0.24]) d.box('metalPaint', x, F, z - 0.2, 0.09, H, 0.07, { color: 0x6b747b });

  // Main board on brackets with gooseneck lamps.
  const sy = 4.42, sz = z + 0.42;
  d.box('woodPainted', CX, sy - 0.75, sz - 0.05, 8.7, 1.5, 0.07, { color: 0x8a5a2c, bottom: true });
  s.sign('zeca.main', CX, sy, sz, 8.55, 1.47, { glow: 0.16 });
  for (const x of [-6, CX, 1]) d.box('metalPaint', x, sy - 0.5, z + 0.26, 0.05, 1, 0.24, { color: 0x2b2f33 });
  for (const x of [-5.4, CX, 0.4]) gooseneck(s, x, sy + 0.76, sz - 0.05);

  // Gear emblem in the gable, one colour per side of town.
  const teeth: [number, number][] = [];
  for (let i = 0; i < 48; i++) {
    const r = Math.floor(i / 2) % 2 ? 0.5 : 0.62, q = (i / 48) * Math.PI * 2;
    teeth.push([Math.cos(q) * r, Math.sin(q) * r]);
  }
  prism(d, 'metalPaint', CX, 5.75, z + 0.24, teeth, 0.12, { color: 0x3a4148, bevel: 0.015 });
  const half = (from: number): [number, number][] => Array.from({ length: 15 }, (_, i) => [Math.cos(from + (i / 14) * Math.PI) * 0.4, Math.sin(from + (i / 14) * Math.PI) * 0.4]);
  prism(d, 'metalPaint', CX - 0.012, 5.75, z + 0.28, half(Math.PI / 2), 0.1, { color: PAL.red });
  prism(d, 'metalPaint', CX + 0.012, 5.75, z + 0.28, half(-Math.PI / 2), 0.1, { color: PAL.blue });
  prism(d, 'metalPaint', CX, 5.75, z + 0.31, circlePts(0.13, 6), 0.1, { color: PAL.gold });

  s.sign('zeca.services', -7.75, 2.62, z + 0.18, 2.3, 1.84);
  s.sign('zeca.mural', 2.72, 2.42, z + 0.18, 2.35, 1.47);
  extinguisher(d, 1.95, 0.75, z + 0.16);
}

function gooseneck(s: Site, x: number, y: number, z: number) {
  pipe(s.d, 'metalPaint', [[x, y - 0.1, z - 0.02], [x, y + 0.22, z + 0.05], [x, y + 0.32, z + 0.3], [x, y + 0.24, z + 0.52]], 0.02, 5, { color: 0x1c3a30 });
  s.d.push(x, y + 0.12, z + 0.56, 0, 0.35);
  turn(s.d, 'metalPaint', 0, 0, 0, [[0.2, 0], [0.12, 0.08], [0.05, 0.16], [0, 0.17]], 10, { color: 0x1c3a30 });
  s.d.sphere('lampGlow', 0, 0.02, 0, 0.09, 0.05, 0.09, 7, { color: 0xffedc4 });
  s.d.pop();
  s.halo(x, y + 0.1, z + 0.58, 0.8, 0xc98a40);
  s.wash(x, y - 0.75, z + 0.1, 1.9, 1.15, 0x5a3d18);
}

function roof(s: Site) {
  const a = s.a, d = s.d, D = FR - BK;
  a.gable('zinc', CX, EAVE, (BK + FR) / 2 + 0.15, R - L + 0.2, RIDGE - EAVE, D + 0.5, { alongZ: true, over: 0.5, thick: 0.05, color: 0xdfe3e2 });
  // Ridge cap and painted barge boards.
  a.box('zinc', CX, RIDGE - 0.02, (BK + FR) / 2 + 0.15, 0.5, 0.07, D + 1.6, { color: 0xc9cdcc });
  const slope = Math.atan2(RIDGE - EAVE, (R - L) / 2), len = Math.hypot(RIDGE - EAVE, (R - L) / 2) + 0.62;
  for (const q of [1, -1]) {
    d.push(CX, RIDGE - 0.02, FR + 0.92, 0, 0, -q * slope);
    d.box('woodPainted', (q * len) / 2, -0.24, 0, len, 0.24, 0.05, { color: q > 0 ? 0x2f7bff : 0xff3b36, bottom: true });
    for (let i = 0; i < 13; i++) d.triangle('woodPainted', [q > 0 ? 0.12 + i * 0.56 : -0.56 - i * 0.56 + 0.12, -0.24, 0.026], [q > 0 ? 0.4 + i * 0.56 : -0.28 - i * 0.56 + 0.12, -0.42, 0.026], [q > 0 ? 0.68 + i * 0.56 : 0.12 - i * 0.56, -0.24, 0.026], { color: 0xfff6e6 });
    d.pop();
  }
  // Timber trusses and purlins.
  const wood = { color: 0xc49a6a };
  for (const z of [-3.6, -0.2, 3.2, 6.6, 9.75]) {
    d.box('woodPainted', CX, EAVE - 0.3, z, R - L - 0.1, 0.22, 0.15, { ...wood, bottom: true });
    const beam = (x0: number, y0: number, x1: number, y1: number, t = 0.16) => {
      const l = Math.hypot(x1 - x0, y1 - y0);
      d.push(x0, y0, z, 0, 0, Math.atan2(y1 - y0, x1 - x0));
      d.box('woodPainted', l / 2, -t / 2, 0, l, t, 0.12, { ...wood, bottom: true });
      d.pop();
    };
    for (const q of [1, -1]) {
      beam(CX, RIDGE - 0.22, CX + q * 6.5, EAVE - 0.18);
      beam(CX, EAVE - 0.1, CX + q * 3.1, EAVE + 1.12, 0.12);
      beam(CX + q * 3.1, EAVE - 0.1, CX + q * 3.1, EAVE + 1.1, 0.1);
    }
    beam(CX, EAVE - 0.1, CX, RIDGE - 0.25, 0.14);
    prism(d, 'metalPaint', CX, EAVE - 0.18, z + 0.075, [[-0.3, -0.05], [0.3, -0.05], [0.12, 0.3], [-0.12, 0.3]], 0.015, { color: 0x4a4f55 });
  }
  for (const q of [1, -1]) for (let i = 0; i < 5; i++) {
    const t = (i + 0.3) / 5;
    d.push(CX + q * 6.6 * t, lerp(RIDGE, EAVE, t) - 0.13, (BK + FR) / 2, 0, 0, -q * slope);
    d.box('woodPainted', 0, 0, 0, 0.1, 0.07, D, { color: 0xb58b5c, bottom: true });
    d.pop();
  }
}

function house(s: Site) {
  const a = s.a, d = s.d, rng = s.rng;
  const P = 0.46, x0 = R + 0.1, x1 = 12.8, cx = (x0 + x1) / 2, w = x1 - x0, z1 = 8.9, H1 = 3.0, H2 = 2.95, y2 = P + H1 + 0.2;
  // Plinth with steps on the street side.
  s.block(a, 'concrete', cx, -0.7, 5.15, w + 0.2, P + 0.7, 10.7, { color: 0xb8ab98 });
  a.box('concrete', cx, P, 9.75, w, 0.02, 1.5, { color: 0xb5503a });
  s.block(a, 'concrete', 5.6, -0.4, 10.75, 1.7, 0.4 + (P + s.g(5.6, 10.9)) / 2, 0.55, { color: 0xc9bfae });
  // Two storeys.
  for (const [y, h, c, c2] of [[P, H1 + 0.2, TURQ, shade(TURQ, 0.86)], [y2, H2, 0xf6e7c6, 0xe9d3a4]] as const) {
    a.box('plasterOld', cx, y, z1 / 2, w, h, z1, { color: c, skip: '+y' });
    a.box('plasterOld', cx, y, z1 / 2, w + 0.06, 0.5, z1 + 0.06, { color: c2, skip: '+y' });
    for (const x of [x0 + 0.12, x1 - 0.12]) a.box('plasterOld', x, y, z1, 0.3, h, 0.14, { color: 0xfffaf0, skip: '+y' });
  }
  a.box('plasterOld', cx, y2 - 0.22, z1 / 2, w + 0.14, 0.2, z1 + 0.14, { color: 0xfffaf0, bottom: true });
  s.solid(cx, 0, z1 / 2, w, y2 + H2, z1);
  a.hip('zinc', cx, y2 + H2, 5.1, w + 0.3, 1.75, 10.6, { over: 0.45, color: 0xd9694a });
  d.box('woodPainted', cx, y2 + H2 - 0.16, 10.78, w + 1, 0.2, 0.05, { color: 0xfff2d6, bottom: true });

  // Balcony on turned posts, right over the pavement.
  a.box('concrete', cx, y2 - 0.2, 9.68, w + 0.1, 0.2, 1.66, { color: 0xcdbfa8, bottom: true });
  s.solid(cx, y2 - 0.2, 9.68, w, 0.2, 1.66);
  for (const x of [x0 + 0.2, 7.05, 9.95, x1 - 0.2]) {
    d.box('woodPainted', x, P, 10.35, 0.17, H1, 0.17, { color: 0xfff2d6 });
    rbox(d, 'woodPainted', x, P, 10.35, 0.26, 0.5, 0.26, 0.03, { color: BRICKRED });
    d.box('woodPainted', x, y2, 10.35, 0.14, H2 - 0.1, 0.14, { color: 0xfff2d6 });
    s.pillar(x, P, 10.35, 0.14, H1, 'wood');
  }
  railing(d, 'woodPainted', [[x0 + 0.2, 10.35], [x1 - 0.2, 10.35]], y2, 0.98, { color: 0x2f7fd0, rail: 0xfff2d6, gap: 0.17 });
  railing(d, 'woodPainted', [[x1 - 0.2, 10.35], [x1 - 0.2, 9]], y2, 0.98, { color: 0x2f7fd0, rail: 0xfff2d6, gap: 0.17 });

  // Upstairs: his and hers louvred doors, one lit window, hammock, plants and laundry.
  doorway(s, 6.4, y2, z1, 1.5, 2.3, { double: true, color: 0x2f7fd0, frame: 0xfffaf0, ajar: 0.7, lit: 0x4a3420 });
  windowUnit(s, 10.6, y2 + 0.85, z1, 1.5, 1.25, { frame: 0xfffaf0, shutters: 0x2f7fd0, sill: true });
  hammock(s, [8.1, y2 + 1.75, 10.2], [11.9, y2 + 1.75, 9.35], [PAL.red, 0xffffff, PAL.blue]);
  potPlant(s, 4.75, y2, 9.5, 1.3, 0xb5623d, 'fern');
  potPlant(s, 7.6, y2, 9.2, 0.95, 0x2f7fd0, 'flower');
  potPlant(s, 12.2, y2, 9.4, 1.1, 0xb5623d, 'sword');
  for (let i = 0; i < 4; i++) {
    const x = 9.0 + i * 0.55, c = rng.pick([0xffffff, PAL.red, PAL.blue, PAL.gold, 0x9fd0b0]);
    d.quad('flag', [x, y2 + 0.3, 10.44], [x + 0.42, y2 + 0.3, 10.44], [x + 0.42, y2 + 1.0, 10.44], [x, y2 + 1.0, 10.44], { color: c, uv: [0, 0.16, 1, 0] });
  }

  // Downstairs: parts counter, door and the famous request.
  const wy = P + 0.95;
  a.box('plasterOld', 9.3, wy - 0.1, z1 + 0.05, 3.5, 0.1, 0.3, { color: 0xfffaf0, bottom: true });
  d.box('metalPaint', 9.3, wy, z1 + 0.012, 3.1, 1.35, 0.02, { color: 0x2a211a });
  for (const y of [0.42, 0.84]) d.box('woodPainted', 9.3, wy + y, z1 + 0.09, 3.1, 0.035, 0.18, { color: 0xc49a6a, bottom: true });
  for (let i = 0; i < 24; i++) {
    const row = i % 3, x = 7.95 + Math.floor(i / 3) * 0.37 + rng.range(-0.05, 0.05), y = wy + [0.02, 0.455, 0.875][row], c = rng.pick(FESTA.concat(0xe0a040, 0x3b8f5a));
    if (rng.chance(0.5)) d.box('metalPaint', x, y, z1 + 0.1, rng.range(0.16, 0.26), rng.range(0.14, 0.32), 0.14, { color: c });
    else bottle(d, x, y, z1 + 0.1, c, rng.range(0.22, 0.34));
  }
  for (const x of [7.72, 10.88]) d.box('woodPainted', x, wy, z1 + 0.05, 0.12, 1.4, 0.16, { color: 0xfffaf0 });
  d.box('woodPainted', 9.3, wy + 1.36, z1 + 0.07, 3.4, 0.14, 0.2, { color: 0xfffaf0, bottom: true });
  // Striped awning over the counter.
  for (let i = 0; i < 9; i++) {
    const x = 7.55 + i * 0.39;
    cloth(d, [x, wy + 1.42, z1 + 1.05], [x + 0.39, wy + 1.42, z1 + 1.05], [x + 0.39, wy + 1.92, z1 + 0.08], [x, wy + 1.92, z1 + 0.08], i % 2 ? 0xfff6e6 : PAL.red);
    cloth(d, [x, wy + 1.22, z1 + 1.05], [x + 0.39, wy + 1.22, z1 + 1.05], [x + 0.39, wy + 1.42, z1 + 1.05], [x, wy + 1.42, z1 + 1.05], i % 2 ? 0xf0e6d2 : 0xb01016);
  }
  doorway(s, 5.6, P, z1, 1.05, 2.25, { color: 0xc2453a, frame: 0xfffaf0 });
  s.sign('zeca.fiado', 11.9, P + 1.55, z1 + 0.05, 1.35, 0.5);
  chair(d, 11.7, P, 9.75, 0.3, 0xf4f0e4);
  condenser(d, x1, y2 + 0.4, 4.2, Math.PI / 2);
  windowUnit(s, x1, y2 + 0.9, 6.8, 1.2, 1.1, { frame: 0xfffaf0, shutters: 0x2f7fd0, rotY: Math.PI / 2 });
  windowUnit(s, x1, P + 1.0, 3.2, 1.2, 1.1, { frame: 0xfffaf0, grid: true, rotY: Math.PI / 2 });
  // Dish and tank on the roof.
  waterTank(d, cx + 1.4, y2 + H2 + 0.75, 2.2, 0.7);
  d.box('woodPainted', cx + 1.4, y2 + H2 + 0.2, 2.2, 1.3, 0.55, 1.3, { color: 0x8a6a44 });
  d.push(x0 + 1.2, y2 + H2 + 0.5, 6.6, 0.7, -0.7);
  d.tube('metalPaint', [0, -0.5, -0.1], [0, 0.4, 0], 0.03, 5, { color: 0x888e92 });
  turn(d, 'metalPaint', 0, 0.4, 0, [[0, 0], [0.35, 0.05], [0.62, 0.18], [0.6, 0.2], [0.33, 0.08], [0, 0.03]], 16, { color: 0xb9c0c4 });
  d.pop();
}

/** Woven hammock hung between two points. */
export function hammock(s: Site, a: V3, c: V3, colors: number[]) {
  const P = sagging(a, c, 0.95, 12);
  const dx = c[0] - a[0], dz = c[2] - a[2], l = Math.hypot(dx, dz) || 1;
  const px = -dz / l, pz = dx / l;
  for (let i = 1; i < 11; i++) {
    const w = (k: number) => 0.42 * Math.sin((Math.PI * (k - 1)) / 10) ** 0.6 + 0.05;
    for (let q = 0; q < 6; q++) {
      const f = (e: number, k: number): V3 => {
        const u = (e / 6) * 2 - 1;
        return [P[k][0] + px * u * w(k), P[k][1] + 0.34 * u * u, P[k][2] + pz * u * w(k)];
      };
      cloth(s.d, f(q, i), f(q + 1, i), f(q + 1, i + 1), f(q, i + 1), colors[q % colors.length]);
    }
  }
  for (const [e, k] of [[a, 1], [c, 11]] as const) for (const u of [-0.12, 0, 0.12]) s.d.tube('metalPaint', e, [P[k][0] + px * u, P[k][1] + 0.05, P[k][2] + pz * u], 0.008, 3, { color: 0xf0e6cf });
}

function bench(s: Site) {
  const d = s.d, z = BK + 0.52, x0 = -8.3, x1 = -2.5, cx = (x0 + x1) / 2, w = x1 - x0, top = F + 0.94, rng = s.rng;
  // Heavy timber bench with drawers and a crowded shelf below.
  for (let i = 0; i < 4; i++) d.box('woodPainted', cx, top - 0.09, z - 0.3 + i * 0.2, w, 0.09, 0.19, { color: i % 2 ? 0xa9794a : 0xb98a58, bottom: true });
  for (const x of [x0 + 0.12, cx - 0.9, cx + 0.95, x1 - 0.12]) for (const q of [-0.3, 0.3]) d.box('woodPainted', x, F, z + q, 0.13, 0.86, 0.13, { color: 0x8a6238 });
  d.box('woodPainted', cx, F + 0.22, z, w - 0.2, 0.05, 0.7, { color: 0x94693d });
  for (let i = 0; i < 3; i++) {
    d.box('woodPainted', x0 + 0.65 + i * 0.68, top - 0.31, z + 0.33, 0.62, 0.2, 0.06, { color: [0xc0392b, 0x2f7fd0, 0xd9a520][i], bottom: true });
    d.box('metalPaint', x0 + 0.65 + i * 0.68, top - 0.22, z + 0.38, 0.16, 0.025, 0.03, { color: 0xd0d4d8 });
  }
  for (let i = 0; i < 6; i++) {
    const x = x0 + 0.55 + i * 0.95;
    if (i % 2) crate(d, x, F + 0.27, z, rng.range(-0.1, 0.1), 0.6, 0.3, 0.45, 0xb0895a);
    else drumLet(d, x, F + 0.27, z, rng.pick([PAL.gold, PAL.red, 0x3b8f5a]), 0.17, 0.36);
  }
  s.solid(cx, F, z, w, 0.94, 0.8, 0, 'wood');

  // Tool board: real tools hang on some of the painted silhouettes.
  const bx = -5.5, by = 2.42, bw = 5.1, bh = 2.23, bz = BK + 0.17;
  d.box('woodPainted', bx, by - bh / 2 - 0.05, bz - 0.04, bw + 0.1, bh + 0.1, 0.05, { color: 0x8a6238, bottom: true });
  s.sign('zeca.tools', bx, by, bz, bw, bh, { glow: 0.1 });
  const px = (u: number) => bx - bw / 2 + (u / 512) * bw, py = (v: number) => by + bh / 2 - (v / 224) * bh;
  const steel = 0xc9d0d6;
  for (const i of [0, 1, 3, 4, 6]) {
    const l = ((50 + i * 9) / 224) * bh, x = px(40 + i * 27);
    d.push(x, py(34) - l, bz + 0.03);
    d.box('metal', 0, 0, 0, 0.045, l, 0.018, { color: steel });
    prism(d, 'metal', 0, l + 0.03, 0, [[-0.075, 0.09], [-0.03, 0.09], [-0.03, 0.03], [0.03, 0.03], [0.03, 0.09], [0.075, 0.09], [0.07, -0.02], [0, -0.06], [-0.07, -0.02]], 0.022, { color: steel });
    ringSolid2(d, 0, -0.03, 0, 0.055, 0.022, steel);
    d.pop();
  }
  // Hammer, saw, brake disc, screwdrivers.
  d.box('woodPainted', px(262), py(120), bz + 0.035, 0.05, 0.86, 0.04, { color: 0xd9b27a });
  rbox(d, 'metal', px(262), py(52), bz + 0.045, 0.56, 0.15, 0.13, 0.03, { color: 0x8a9299 });
  prism(d, 'metal', px(430), py(62), bz + 0.03, [[-0.52, 0.2], [0.34, 0.2], [0.34, 0.02], [-0.4, -0.18]], 0.012, { color: steel });
  rbox(d, 'woodPainted', px(490), py(66), bz + 0.035, 0.24, 0.3, 0.05, 0.02, { color: 0xc0392b, under: true });
  ringSolid2(d, px(416), py(150), bz + 0.05, 0.26, 0.085, 0xaab2b8);
  ringSolid2(d, px(416), py(150), bz + 0.07, 0.12, 0.03, 0x7c848b);
  for (const i of [0, 1, 2, 4]) {
    d.cyl('metalPaint', px(44 + i * 38), py(178), bz + 0.05, 0.035, 0.04, 0.2, 7, { color: [PAL.red, PAL.gold, 0x2f7fd0, 0, 0x3b8f5a][i] });
    d.cyl('metal', px(44 + i * 38), py(200), bz + 0.05, 0.011, 0.011, 0.22, 5, { color: steel });
  }
  pipe(d, 'metal', [[px(320), py(30), bz + 0.04], [px(312), py(90), bz + 0.05], [px(334), py(132), bz + 0.05], [px(352), py(86), bz + 0.05], [px(344), py(30), bz + 0.04]], 0.022, 4, { color: 0x6b7278 });

  // On the bench: vice, tool chest, radio, thermos, a half-dead carburettor.
  const V = x0 + 1.0;
  rbox(d, 'metalPaint', V, top, z + 0.16, 0.2, 0.09, 0.3, 0.02, { color: 0x1f5fb0 });
  rbox(d, 'metalPaint', V, top + 0.09, z + 0.06, 0.24, 0.15, 0.12, 0.02, { color: 0x2468c0 });
  rbox(d, 'metalPaint', V, top + 0.09, z + 0.3, 0.24, 0.15, 0.1, 0.02, { color: 0x2468c0 });
  d.tube('metal', [V, top + 0.12, z + 0.3], [V, top + 0.12, z + 0.56], 0.022, 6, { color: steel });
  d.tube('metal', [V - 0.14, top + 0.05, z + 0.55], [V + 0.14, top + 0.19, z + 0.55], 0.012, 5, { color: steel });
  const T = x0 + 2.3;
  rbox(d, 'metalPaint', T, top, z + 0.02, 0.62, 0.3, 0.34, 0.03, { color: 0xc8201c });
  d.box('metalPaint', T, top + 0.17, z + 0.195, 0.56, 0.02, 0.01, { color: 0x3a0a0a });
  pipe(d, 'metal', [[T - 0.16, top + 0.3, z], [T - 0.16, top + 0.38, z], [T + 0.16, top + 0.38, z], [T + 0.16, top + 0.3, z]], 0.014, 5, { color: steel });
  radio(s, x0 + 3.35, top, z - 0.04);
  turn(d, 'metalPaint', x0 + 3.95, top, z + 0.05, [[0.07, 0], [0.07, 0.26], [0.05, 0.3], [0.045, 0.36], [0, 0.36]], 10, { color: 0xd9402a });
  for (const q of [0, 0.13]) d.cyl('metalPaint', x0 + 4.12 + q, top, z + 0.12 - q, 0.03, 0.035, 0.07, 7, { color: 0xfaf6ea });
  engine(d, x0 + 4.85, top, z + 0.02, 0.5, 0.4);
  for (let i = 0; i < 5; i++) bottle(d, x1 - 0.32 - (i % 3) * 0.12, top, z - 0.2 + Math.floor(i / 3) * 0.14, [0x3a2a1a, PAL.gold, 0x2f7fd0, 0x3b8f5a, 0xc0392b][i], 0.24 + (i % 2) * 0.05);
  s.sign('zeca.calendar', -8.5, 2.3, BK + 0.13, 0.55, 0.76);
  s.sign('zeca.poster', 3.5, 2.55, BK + 0.13, 0.75, 1.03);
}

const drumLet = (d: B, x: number, y: number, z: number, color: number, r: number, h: number) =>
  turn(d, 'metalPaint', x, y, z, [[r, 0], [r, h * 0.9], [r * 0.8, h], [0, h]], 10, { color, tint: (_, q) => (q > h * 0.3 && q < h * 0.7 ? 0xffffff : 0xcfcfcf) });

/** Ring facing +z, for tools hung on a wall. */
function ringSolid2(d: B, x: number, y: number, z: number, R0: number, r: number, color: number) {
  d.push(x, y, z, 0, Math.PI / 2);
  ringSolid(d, 'metal', 0, 0, 0, R0, r, { seg: 16, sides: 5, h: 0.014, color });
  d.pop();
}

function radio(s: Site, x: number, y: number, z: number) {
  const d = s.d;
  rbox(d, 'metalPaint', x, y, z, 0.56, 0.3, 0.17, 0.03, { color: 0x2b2d33 });
  for (const q of [-0.17, 0.17]) {
    d.push(x + q, y + 0.14, z + 0.088, 0, Math.PI / 2);
    turn(d, 'metalPaint', 0, 0, 0, [[0.09, 0], [0.09, 0.012], [0.06, 0.002], [0, 0.012]], 14, { color: 0x9aa3ab });
    d.pop();
  }
  d.box('lampGlow', x, y + 0.2, z + 0.088, 0.14, 0.05, 0.004, { color: 0xffb04a });
  d.box('metalPaint', x, y + 0.08, z + 0.09, 0.12, 0.06, 0.01, { color: 0xd9a520 });
  d.tube('metal', [x + 0.24, y + 0.3, z], [x + 0.44, y + 0.78, z - 0.05], 0.006, 4, { color: 0xe0e4e8 });
}

/** Air-cooled single: crankcase, finned barrel, head and carburettor. */
export function engine(d: B, x: number, y: number, z: number, k: number, rot = 0) {
  d.push(x, y, z, rot);
  const P = (v: number) => v * k;
  rbox(d, 'metal', 0, 0, 0, P(0.42), P(0.36), P(0.62), P(0.06), { color: 0xa7aeb4 });
  d.push(P(0.21), P(0.2), P(-0.06), 0, 0, -Math.PI / 2);
  turn(d, 'metal', 0, 0, 0, [[P(0.17), 0], [P(0.17), P(0.05)], [P(0.13), P(0.08)], [0, P(0.08)]], 16, { color: 0xc3c9ce });
  d.pop();
  d.push(0, P(0.32), P(0.16), 0, 0.3);
  for (let i = 0; i < 7; i++) rbox(d, 'metal', 0, P(i * 0.055), 0, P(0.36 - (i % 2) * 0.02), P(0.03), P(0.36), P(0.015), { color: i % 2 ? 0x8a9198 : 0xb7bdc3 });
  d.cyl('metal', 0, 0, 0, P(0.13), P(0.13), P(0.4), 10, { color: 0x6b7278 });
  rbox(d, 'metal', 0, P(0.38), 0, P(0.34), P(0.17), P(0.34), P(0.04), { color: 0xc3c9ce });
  d.cyl('metalPaint', P(0.05), P(0.54), 0, P(0.025), P(0.02), P(0.12), 6, { color: 0xf5f0e2 });
  d.pop();
  pipe(d, 'metal', [[0, P(0.62), P(0.34)], [0, P(0.6), P(0.5)], [P(0.06), P(0.3), P(0.56)], [P(0.12), P(0.08), P(0.4)]], P(0.035), 7, { color: 0xb87a4a });
  d.push(0, P(0.6), P(-0.12));
  d.cyl('metalPaint', 0, 0, 0, P(0.07), P(0.07), P(0.17), 8, { color: 0xd9a520 });
  d.pop();
  d.pop();
}

function leftWall(s: Site) {
  const d = s.d, rng = s.rng;
  // Steel shelving full of parts.
  s.in(L + 0.42, F, -0.9, Math.PI / 2, () => {
    const w = 3.6, h = 2.5;
    for (const x of [-w / 2, 0, w / 2]) for (const z of [-0.24, 0.24]) d.box('metalPaint', x, 0, z, 0.05, h, 0.05, { color: 0x2f5d8a });
    for (let r = 0; r < 5; r++) {
      const y = 0.12 + r * 0.56;
      d.box('metalPaint', 0, y, 0, w, 0.035, 0.52, { color: 0x3c6d9c, bottom: true });
      let x = -w / 2 + 0.2;
      while (x < w / 2 - 0.2) {
        const q = rng.next(), c = rng.pick([PAL.red, PAL.gold, 0x2f7fd0, 0x3b8f5a, 0xe9e2d0, 0xc98a45, 0x5a6168]);
        if (q < 0.3) {
          const bw = rng.range(0.28, 0.42);
          d.box('woodPainted', x + bw / 2, y + 0.035, 0, bw, rng.range(0.2, 0.36), 0.4, { color: 0xd9b27a, rotY: rng.range(-0.06, 0.06) });
          x += bw + 0.05;
        } else if (q < 0.5) {
          drumLet(d, x + 0.12, y + 0.035, rng.range(-0.05, 0.1), c, 0.11, 0.26);
          x += 0.27;
        } else if (q < 0.65) {
          tyre(d, x + 0.06, y + 0.03, 0, 0.21, 0.055, { stand: 0, lean: 0 });
          x += 0.15;
        } else if (q < 0.82) {
          bottle(d, x + 0.06, y + 0.035, 0.1, c, 0.3);
          bottle(d, x + 0.08, y + 0.035, -0.08, shade(c, 0.7), 0.27);
          x += 0.17;
        } else {
          helmet(d, x + 0.16, y + 0.035, 0.02, c);
          x += 0.38;
        }
      }
    }
    s.solid(0, 0, 0, w + 0.1, h, 0.6, 0, 'metal');
  });
  // Tyres on pegs up high, two fat stacks by the door.
  for (let i = 0; i < 5; i++) tyre(d, L + 0.28, 2.9 + (i % 2) * 0.12, 2.0 + i * 0.52, 0.33, 0.085, { stand: 0.03 * i, lean: 0.05, rim: i === 2 ? 0xc0c6cc : undefined });
  d.tube('metalPaint', [L + 0.25, 3.3, 1.7], [L + 0.25, 3.3, 4.6], 0.03, 5, { color: 0x4a4f55 });
  tyreStack(s, L + 0.62, F, 3.4, 5, 0.36, 0.11);
  tyreStack(s, L + 0.6, F, 4.25, 3, 0.34, 0.1);
  tyreStack(s, L + 1.3, F, 3.85, 2, 0.32, 0.095);
  drum(s, L + 0.6, F, 5.4, 0x2468c0, { lid: 0xd0d4d8 });
  drum(s, L + 0.62, F, 6.1, 0xc8301c, { lid: 0xd0d4d8 });
  // Bed made of an old tyre, occupied.
  ringSolid(d, 'matte', -6.9, F + 0.12, 0.95, 0.5, 0.15, { seg: 20, sides: 8, squash: 0.6, h: 0.13, color: RUBBER });
  turn(d, 'matte', -6.9, F + 0.02, 0.95, [[0, 0.1], [0.42, 0.1], [0.48, 0.16]], 16, { color: 0xc0392b });
  sleepingDog(d, -6.9, F + 0.11, 0.95, 0.9);
  turn(d, 'metalPaint', -6.15, F, 1.5, [[0.13, 0], [0.16, 0.08], [0.13, 0.08], [0.11, 0.04], [0, 0.04]], 12, { color: 0x2f7fd0 });
}

function helmet(d: B, x: number, y: number, z: number, color: number) {
  d.sphere('metalPaint', x, y + 0.15, z, 0.15, 0.16, 0.17, 12, { color });
  d.box('metalPaint', x, y + 0.11, z + 0.09, 0.22, 0.09, 0.09, { color: 0x15181c });
  d.box('metalPaint', x, y + 0.24, z, 0.05, 0.075, 0.24, { color: 0xffffff });
}

function rightWall(s: Site) {
  const d = s.d;
  // Timber staircase to the flat, with cupboard underneath.
  const x = R - 0.72, z0 = 7.4, n = 13, rise = (3.66 - F) / n, run = 0.36;
  for (let i = 0; i < n; i++) {
    const y = F + rise * (i + 1), z = z0 - i * run;
    d.box('woodPainted', x, y - 0.05, z, 1.15, 0.05, run + 0.05, { color: i % 2 ? 0xb98552 : 0xa9774a, bottom: true });
    d.box('woodPainted', x, y - rise, z + run / 2, 1.1, rise - 0.05, 0.025, { color: 0x7d5a36 });
  }
  const zEnd = z0 - n * run;
  for (const q of [-0.6]) {
    d.push(x + q, F, z0 + 0.2);
    const len = Math.hypot(n * run, n * rise);
    d.push(0, 0, 0, Math.PI, -Math.atan2(rise, run));
    d.box('woodPainted', 0, -0.1, len / 2, 0.06, 0.26, len, { color: 0x8a6238, bottom: true });
    d.pop();
    d.pop();
    for (let i = 0; i <= n; i += 2) d.box('woodPainted', x + q, F + rise * i, z0 + 0.15 - i * run, 0.05, 1, 0.05, { color: 0xfff2d6 });
    d.tube('woodPainted', [x + q, F + 1, z0 + 0.15], [x + q, F + 1 + rise * n, zEnd + 0.15], 0.035, 6, { color: 0xc2453a });
  }
  d.box('woodPainted', x, 3.6, zEnd - 0.55, 1.2, 0.07, 1.5, { color: 0xa9774a, bottom: true });
  for (const z of [zEnd - 1.2, zEnd + 0.1]) d.box('woodPainted', x - 0.55, F, z, 0.1, 3.46, 0.1, { color: 0x8a6238 });
  s.solid(x, F, (z0 + zEnd) / 2 - 0.5, 1.25, 3.5, z0 - zEnd + 1.2, 0, 'wood');
  s.in(R - 0.1, 3.67, zEnd - 0.55, -Math.PI / 2, () => doorway(s, 0, 0, 0, 0.9, 2.0, { color: 0x2f7fd0, frame: 0xfffaf0, solid: false }));
  // Cupboard under the flight and a compressor.
  d.box('woodPainted', x, F, 3.2, 1.05, 1.5, 1.6, { color: 0x3d8f86, skip: '+y' });
  d.box('woodPainted', x - 0.535, F + 0.1, 3.2, 0.02, 1.25, 0.72, { color: 0x357d76 });
  compressor(s, 2.95, F, 8.8);
  extinguisher(d, R - 0.12, 1.1, 8.55, -Math.PI / 2);
  s.sign('zeca.poster', R - 0.115, 2.5, 8.8, 0.8, 1.1, { rotY: -Math.PI / 2 });
  // Two festival chairs and a crate table for coffee.
  chair(d, 1.55, F, 8.9, -2.0, PAL.gold);
  crate(d, 2.15, F, 9.45, 0.2, 0.5, 0.42, 0.4);
}

function compressor(s: Site, x: number, y: number, z: number) {
  const d = s.d;
  d.push(x, y + 0.42, z - 0.5, 0, Math.PI / 2);
  turn(d, 'metalPaint', 0, 0, 0, [[0, 0], [0.16, 0.03], [0.22, 0.1], [0.22, 0.9], [0.16, 0.97], [0, 1]], 14, { color: 0xd98a1c });
  d.pop();
  for (const q of [-0.35, 0.3]) d.box('metalPaint', x, y, z + q, 0.36, 0.22, 0.06, { color: 0x33383d });
  engine(d, x, y + 0.62, z - 0.12, 0.7, 1.57);
  d.push(x + 0.24, y + 0.86, z + 0.24, 0, 0, Math.PI / 2);
  ringSolid(d, 'metalPaint', 0, 0, 0, 0.17, 0.025, { seg: 16, sides: 5, color: 0x23262b });
  d.pop();
  pipe(d, 'matte', [[x - 0.2, y + 0.5, z + 0.4], [x - 0.5, y + 0.1, z + 0.5], [x - 0.8, y + 0.03, z + 0.2], [x - 0.6, y + 0.03, z - 0.2], [x - 0.3, y + 0.05, z - 0.4]], 0.016, 5, { color: RUBBER });
  s.solid(x, y, z, 0.55, 1, 1.1, 0, 'metal');
}

function machines(s: Site) {
  const d = s.d;
  // Engine on a rotating stand.
  s.in(0.55, F, -1.35, -0.55, () => {
    for (const q of [-0.32, 0.32]) d.box('metalPaint', q, 0.05, 0.05, 0.07, 0.07, 1.0, { color: 0xc8301c });
    d.box('metalPaint', 0, 0.05, -0.42, 0.7, 0.07, 0.08, { color: 0xc8301c });
    for (const [q, r] of [[-0.32, 0.5], [0.32, 0.5], [-0.32, -0.42], [0.32, -0.42]]) d.cyl('matte', q, 0, r, 0.05, 0.05, 0.05, 8, { color: RUBBER });
    d.box('metalPaint', 0, 0.1, -0.42, 0.09, 0.85, 0.09, { color: 0xc8301c });
    d.tube('metal', [0, 0.85, -0.42], [0, 0.85, -0.1], 0.05, 8, { color: 0x8a9299 });
    engine(d, 0, 0.66, 0.24, 1.05, 0);
    d.cyl('metalPaint', 0.1, 0.0, 0.35, 0.2, 0.24, 0.07, 12, { color: 0x4a4f55 });
    s.solid(0, 0, 0.05, 0.8, 1.6, 1.1, 0, 'metal');
  });
  // Folding crane with a second motor on the chain.
  s.in(2.35, F, -2.5, 2.5, () => {
    const c = { color: 0x1f5fb0 };
    for (const q of [-0.4, 0.4]) d.tube('metalPaint', [q * 0.4, 0.09, -0.5], [q, 0.09, 1.1], 0.05, 5, c);
    for (const [q, r] of [[-0.4, 1.1], [0.4, 1.1], [-0.2, -0.5], [0.2, -0.5]]) d.cyl('matte', q, 0, r, 0.06, 0.06, 0.06, 8, { color: RUBBER });
    d.box('metalPaint', 0, 0.09, -0.45, 0.13, 1.6, 0.13, c);
    d.tube('metalPaint', [0, 1.62, -0.5], [0, 2.2, 1.0], 0.06, 6, c);
    d.tube('metal', [0, 0.75, -0.36], [0, 1.78, 0.02], 0.04, 7, { color: 0xc9d0d6 });
    pipe(d, 'metal', [[0, 2.18, 0.96], [0, 1.6, 0.98]], 0.016, 4, { color: 0x6b7278 });
    s.solid(0, 0, 0.2, 0.9, 1.9, 1.7, 0, 'metal');
  });
  drum(s, 3.3, F, -3.35, 0x2a7a46, { lid: 0xd0d4d8 });
  drum(s, 2.55, F, -3.45, 0x8d5a34, { lid: 0x3a3a3a });
  // Trolley jack and a spill tray left where someone will trip over them.
  d.push(-5.9, F, 5.9, 0.7);
  rbox(d, 'metalPaint', 0, 0.05, 0, 0.26, 0.12, 0.7, 0.03, { color: 0xd9402a });
  d.tube('metal', [0, 0.12, -0.3], [0, 0.85, -1.05], 0.018, 5, { color: 0xc9d0d6 });
  for (const q of [-0.15, 0.15]) d.push(q, 0.06, 0.25, 0, 0, Math.PI / 2).cyl('matte', 0, -0.03, 0, 0.06, 0.06, 0.06, 8, { color: RUBBER }).pop();
  d.pop();
  bicycle(d, -7.9, F, 8.2, 0.12, 0x2f9fd0, 0.16);
}

function shed(s: Site) {
  const { a, d } = s;
  const x0 = -12.8, x1 = L - 0.1, z0 = -0.6, z1 = 9.9;
  a.quad('zinc', [x0 - 0.3, 2.86, z1 + 0.3], [x1, 3.55, z1 + 0.3], [x1, 3.55, z0 - 0.3], [x0 - 0.3, 2.86, z0 - 0.3], { color: 0xc98f6a });
  a.quad('zinc', [x1, 3.51, z1 + 0.3], [x0 - 0.3, 2.82, z1 + 0.3], [x0 - 0.3, 2.82, z0 - 0.3], [x1, 3.51, z0 - 0.3], { color: 0x8f8f8a });
  for (const z of [z1 - 0.2, 4.6, z0 + 0.2]) {
    d.box('woodPainted', x0 + 0.1, F, z, 0.14, 2.62, 0.14, { color: 0x9a6f42 });
    d.push(x0 + 0.1, 2.72, z, 0, 0, Math.atan2(0.69, 3.8));
    d.box('woodPainted', 1.85, 0, 0, 3.8, 0.12, 0.1, { color: 0xa87a4c, bottom: true });
    d.pop();
    s.pillar(x0 + 0.1, F, z, 0.1, 2.7, 'wood');
  }
  // Side and back walls in raw planks.
  for (let i = 0; i < 14; i++) d.box('woodPainted', x0 - 0.02, F, z0 + 0.4 + i * 0.33, 0.035, 2.2 + (i % 3) * 0.05, 0.31, { color: [0xa67c4c, 0x94693d, 0xb98a58][i % 3] });
  s.solid(x0, F, z0 + 2.4, 0.08, 2.2, 4.8, 0, 'wood');
  for (const [x, z, n, R0] of [[-12.2, 0.3, 6, 0.36], [-11.4, 0.2, 5, 0.34], [-12.2, 1.15, 4, 0.33], [-10.5, 0.1, 7, 0.32], [-9.75, 0.35, 5, 0.35]] as const) tyreStack(s, x, F, z, n, R0, R0 * 0.3);
  // Test tub cut from a drum.
  d.push(-11.6, F, 3.9, 0.4);
  d.push(0, 0.32, -0.5, 0, Math.PI / 2);
  turn(d, 'metalPaint', 0, 0, 0, [[0.3, 0], [0.31, 0.5], [0.3, 1]], 12, { color: 0x3a78b8, arc: Math.PI });
  turn(d, 'metalPaint', 0, 0, 0, [[0.29, 1], [0.29, 0]], 12, { color: 0x24507c, arc: Math.PI });
  d.pop();
  d.box('metalPaint', 0, 0.16, 0, 0.5, 0.01, 0.96, { color: 0x3a5a5e });
  d.pop();
  s.solid(-11.6, F, 3.9, 0.7, 0.4, 1.1, 0.4, 'metal');
  drum(s, -9.6, F, 2.1, 0xd9a520);
  drum(s, -9.6, F, 2.85, 0x3f7f4f);
  drum(s, -10.3, F, 2.4, 0x8d5a34);
  // Moped waiting for parts since 2009.
  bicycle(d, -10.0, F, 6.4, Math.PI + 0.2, PAL.red, -0.12);
  // Kerb of half-buried painted tyres along the street.
  for (let i = 0; i < 6; i++) {
    const x = -12.6 + i * 0.62;
    d.push(x, F, 10.25);
    d.push(0, 0, 0, 0, Math.PI / 2);
    turn(d, 'metalPaint', 0, -0.09, 0, [[0.15, 0], [0.3, 0], [0.31, 0.09], [0.3, 0.18], [0.15, 0.18]], 12, { arc: -Math.PI, color: [PAL.red, 0xffffff, PAL.blue][i % 3] });
    d.pop();
    d.pop();
    s.solid(x, F, 10.25, 0.55, 0.3, 0.2, 0, 'concrete');
  }
  pendant(s, -11, 3.1, 4.6, 0.5, 0x2468c0, 0.24, 1.2);
  s.sign('gas.price', x1 - 0.02, 2.05, 7.6, 0.8, 1.12, { rotY: -Math.PI / 2 });
}

function backyard(s: Site) {
  const { a, d } = s;
  s.pad('concrete', -13, -10.5, 13, BK - 0.1, 0.02, { color: 0xb08a62 });
  s.pad('concrete', 4, BK - 0.1, 13, -0.2, 0.02, { color: 0xb08a62 });
  for (const [x, z, w, dd] of [[0, -10.4, 26, 0.18], [-12.9, -7.4, 0.18, 6.4], [12.9, -5.4, 0.18, 10]] as const) {
    a.box('plasterOld', x, -0.4, z, w, 2.6, dd, { color: 0xd9c3a0, topColor: 0xb8a583 });
    s.solid(x, -0.4, z, w, 2.6, dd);
  }
  tree(s, -9.4, -7.6, 1.15);
  banana(s, 10.8, -6.8, 1.1);
  banana(s, 9.4, -8.6, 0.9);
  acaiClump(s, 6.2, -8.2, 7);
  d.tube('woodPainted', [-4, 0, -7], [-4, 2.4, -7], 0.05, 5, { color: 0x8a6238 });
  d.tube('woodPainted', [2.5, 0, -7], [2.5, 2.4, -7], 0.05, 5, { color: 0x8a6238 });
  const line = sagging([-4, 2.3, -7], [2.5, 2.3, -7], 0.2, 8);
  pipe(d, 'metalPaint', line, 0.01, 3, { color: 0xffffff });
  for (let i = 0; i < 7; i++) {
    const p = line[i + 1];
    cloth(d, [p[0] - 0.3, p[1] - 0.8, p[2]], [p[0] + 0.3, p[1] - 0.8, p[2]], [p[0] + 0.3, p[1], p[2]], [p[0] - 0.3, p[1], p[2]], [PAL.red, 0xffffff, PAL.blue, 0xffd76a, 0xffffff, 0x9fd0b0, PAL.red][i]);
  }
}

function dressing(s: Site) {
  const d = s.d;
  for (const [x, z] of LAMPS) pendant(s, x, EAVE - 0.28, z, z === 3.1 ? 0.75 : 0.95, z < 0 ? 0x1f5f4a : 0xc8301c, 0.34, 2.1);
  // Paper flags criss-cross under the trusses.
  bunting(d, [L + 0.2, 4.15, 8.9], [R - 0.2, 4.15, 7.6], FESTA, 0.45, 0.27);
  bunting(d, [L + 0.2, 4.1, 0.4], [R - 0.2, 4.1, 1.5], FESTA, 0.4, 0.27);
  bunting(d, [L + 0.2, 4.2, 5.3], [R - 0.2, 4.2, 4.2], [PAL.red, 0xffffff, PAL.blue], 0.5, 0.27);
  // Bulbs along the eaves of the balcony and the sign.
  bulbs(s, [4.2, 6.3, 10.5], [12.7, 6.3, 10.5], 0.25, 0.55);
  bulbs(s, [L - 0.2, 4.0, FR + 0.6], [R, 4.0, FR + 0.6], 0.2, 0.6);
  speaker(d, OPEN0 - 0.55, 3.3, FR + 0.36, 0.42, 0.62, 0.34, 0.25);
  // Light spilling onto the pavement.
  s.pool(CX, F + 0.02, 10, 5.4, 4.2, 0x5a3a18);
  s.pool(CX, F + 0.02, 2.5, 5.8, 5.4, 0x3a2712);
  s.pool(9, 0.5, 9.8, 4.2, 1.4, 0x33220f);
}

/** Wall fan with real spinning blades. */
function fan(s: Site, x: number, y: number, z: number) {
  const d = s.d;
  d.box('metalPaint', x, y - 0.1, z - 0.24, 0.22, 0.3, 0.05, { color: 0x3a4148 });
  d.tube('metalPaint', [x, y + 0.02, z - 0.24], [x, y + 0.02, z - 0.04], 0.05, 7, { color: 0x3a4148 });
  d.push(x, y, z, 0, Math.PI / 2);
  for (const [r, h] of [[0.46, 0.0], [0.42, 0.14], [0.3, 0.17], [0.16, 0.18]]) ringSolid(d, 'metalPaint', 0, h, 0, r, 0.008, { seg: 22, sides: 3, color: 0xd6dade });
  for (let i = 0; i < 14; i++) {
    const q = (i / 14) * Math.PI * 2, cx = Math.cos(q), cz = Math.sin(q);
    pipe(d, 'metalPaint', [[cx * 0.05, 0.18, cz * 0.05], [cx * 0.3, 0.17, cz * 0.3], [cx * 0.42, 0.13, cz * 0.42], [cx * 0.46, 0, cz * 0.46]], 0.005, 3, { color: 0xd6dade });
  }
  d.pop();
  const b = new Batcher(0);
  for (let i = 0; i < 4; i++) {
    b.push(0, 0, 0, 0, 0, (i * Math.PI) / 2);
    b.push(0, 0.05, 0, 0.5);
    prism(b, 'metalPaint', 0, 0, 0, [[-0.05, 0], [0.05, 0], [0.13, 0.2], [0.1, 0.34], [-0.06, 0.35], [-0.1, 0.18]], 0.012, { color: 0x2f7fd0 });
    b.pop();
    b.pop();
  }
  b.push(0, 0, 0, 0, Math.PI / 2);
  b.cyl('metalPaint', 0, -0.04, 0, 0.07, 0.05, 0.12, 12, { color: 0xc8301c });
  b.pop();
  const g = b.build();
  const spin = new THREE.Group();
  g.children.forEach((c) => (c.matrixAutoUpdate = true));
  spin.add(g);
  spin.position.copy(s.world(x, y, z + 0.06));
  spin.rotation.y = s.heading();
  s.attach(spin);
  s.ticks.push((c) => (g.rotation.z = c.time * 14));
}

/** The only real point light of the module: warm fill by day, hero light by night. */
function light(s: Site) {
  const p = new THREE.PointLight(0xffb469, 9, 14, 1.7);
  p.position.copy(s.world(-2.3, 3.05, 2.4));
  s.group.add(p);
  s.ticks.push((c) => (p.intensity = lerp(9, 34, c.night)));
}
