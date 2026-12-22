/** Float workshops: big steel sheds with their doors open on half-built allegories, foam, paint and welding sparks. */
import * as THREE from 'three';
import type { Team } from '../../core/contracts';
import type { Rng } from '../../core/rng';
import type { V3 } from '../../gfx/batcher';
import { type ArtName, artUv } from './art';
import { flagpole, type Parts } from './bowl';
import { face, HUE, mix, type Paint, PAT, teamShape } from './kit';
import { oxHead } from './oxhead';
import { fence, lampPost, palm, planter } from './plaza';
import { cap, ell, meshSdf, smin } from './sdf';
import type { Site } from './site';

const HW = 25;
const BACK = -20, FRONT = 7;
const DOOR_H = 6.6;
/** Door bays: centre and half width. */
const BAYS: [number, number][] = [[-16.2, 6.4], [0, 6.6], [16.2, 6.4]];

/** Roof line of the front elevation. */
const ROOF: Record<Team, [number, number][]> = {
  garantido: Array.from({ length: 5 }, (_, i) => [[-HW + i * 10, 7.9], [-HW + (i + 1) * 10 - 0.02, 11.6]] as [number, number][]).flat().concat([[HW, 7.9]]),
  caprichoso: Array.from({ length: 31 }, (_, i) => {
    const t = (i / 10) % 1;
    return [-HW + (i * 2 * HW) / 30, 7.9 + Math.sin(Math.PI * t) ** 0.8 * 4.1] as [number, number];
  }),
};

export function buildGalpao(site: Site, team: Team): V3 {
  const { p, near, ground } = site;
  const red = team === 'garantido';
  const M = red ? 1 : -1;
  const main = red ? HUE.red : HUE.blue, deep = red ? HUE.redDeep : HUE.blueDeep, hot = red ? HUE.redHot : HUE.blueHot;
  const { b, rng } = p;
  b.at(0, 0, 0);
  shed(p, team, main, deep, hot, M);

  // Work in progress.
  const spark: V3 = red ? headFloat(p, M, main) : dolphinFloat(p, M);
  if (red) fishFloat(p, M * 16.2, -4.5, 0.5 * M, [HUE.red, HUE.gold, 0xff7a1c]);
  else lilyFloat(p, M * 16.2, -4.5);
  yardFloat(p, -M * 27, 19, main, red);

  // Yard clutter.
  const n = near;
  foam(n, M * 7.8, 0, 10.6, rng);
  foam(n, -M * 9.4, 0, -14, rng);
  foam(n, -M * 34, ground(-M * 34, -8), -8, rng);
  cans(n, M * 9, 0, 1.5, rng, 12);
  cans(n, -M * 8.6, 0, 11.6, rng, 9);
  rack(n, -M * 6.7, 0, -7, 0.3, rng, main);
  rack(n, M * 24, 0, 11.4, -M * 0.5, rng, main);
  for (let i = 0; i < 5; i++) n.b.at(-M * 14 + i * 0.75, 0.38, 9.6 + (i % 2) * 0.3).push(0, 0, 0, 0.2, 0, Math.PI / 2).cyl('fabric', 0, -1.1, 0, 0.3, 0.3, 2.2, 12, { color: [main, HUE.gold, 0xffffff, 0x2fa05a, 0xff4f8b][i], bottomCap: true }).pop();
  for (let i = 0; i < 3; i++) gas(n, M * (11.5 + i * 0.5), 0, 0.6, [0x2f7a3a, 0x888c94, 0x7a1c1c][i]);
  ladder(n.b, [M * 4.9, 0, -3.4], [M * 3.4, 5.4, -4.6], 0.5);
  ladder(n.b, [-M * 20.4, 0, FRONT + 0.6], [-M * 20.4, 6.4, FRONT + 0.16], 0.5);
  n.b.at(0, 0, 0);

  const inset = site.inner.map(([x, z]) => [x * 0.993, z - Math.sign(z) * 0.3] as [number, number]);
  const sides: [number, number][][] = [];
  const back: [number, number][] = [], left: [number, number][] = [], right: [number, number][] = [];
  for (const q of inset) {
    if (q[1] < -28) back.push(q);
    if (q[0] < -30) left.push(q);
    if (q[0] > 30) right.push(q);
  }
  back.sort((a, c) => a[0] - c[0]);
  left.sort((a, c) => a[1] - c[1]);
  right.sort((a, c) => a[1] - c[1]);
  sides.push(back, left, right);
  const front = inset.filter((q) => q[1] > 30);
  const x0 = Math.min(...front.map((q) => q[0])), x1 = Math.max(...front.map((q) => q[0]));
  sides.push([[x0, 31.9], [-11, 31.9]], [[11, 31.9], [x1, 31.9]]);
  for (const s of sides) if (s.length > 1) fence(p, s, ground, deep, 0xb9c0c8);
  for (const k of [-1, 1]) {
    b.at(k * 11.6, ground(k * 11.6, 31.9), 31.9).box('brick', 0, -0.3, 0, 1.3, 4.6, 1.3).box('concrete', 0, 4.3, 0, 1.6, 0.25, 1.6, { color: 0xe6dccb, bottom: true }).box('lampGlow', 0, 4.55, 0, 0.55, 0.6, 0.55, { color: 0xffe2b0 }).at(0, 0, 0);
    p.solids.box(k * 11.6, 0, 31.9, 1.3, 5, 1.3);
    lampPost(p, k * 28, ground(k * 28, 12), 12, deep);
    flagpole(b, [k * 9.8, 0, 30], (k * Math.PI) / 2, k < 0 ? main : HUE.white, 7.6, 2.4, 1.5);
  }
  for (const f of [0, Math.PI]) p.sign.push(0, 6.5, 31.9, f).push(0, 0, 0.12).poster(12, 2, artUv(red ? 'galpaoG' : 'galpaoC'), { c: 0xffffff, glow: 0.9 }).pop().pop();
  b.box('metalPaint', 0, 5.42, 31.9, 12.3, 2.16, 0.16, { color: HUE.gold, bottom: true });
  for (const zz of [31.6, 32.2]) {
    for (const yy of [5.35, 7.6]) b.tube('metalPaint', [-11.6, yy, zz], [11.6, yy, zz], 0.08, 6, { color: main });
    for (let i = 0; i < 12; i++) b.tube('metalPaint', [-11.6 + (i * 23.2) / 12, i % 2 ? 7.6 : 5.35, zz], [-11.6 + ((i + 1) * 23.2) / 12, i % 2 ? 5.35 : 7.6, zz], 0.045, 5, { color: HUE.white });
  }
  for (const k of [-1, 1]) {
    for (const zz of [31.6, 32.2]) b.tube('metalPaint', [k * 11.6, 4.4, zz], [k * 11.6, 7.6, zz], 0.09, 6, { color: main });
    p.art.push(k * 11.6, 8.5, 31.9).emblem(teamShape(team, 1.5), 0.3, 0.08, { c: main, glow: 1 }, { c: HUE.gold, metal: 1 }).pop();
    p.art.push(k * 11.6, 8.5, 31.9, Math.PI).emblem(teamShape(team, 1.5), 0.02, 0.08, { c: main, glow: 1 }, { c: HUE.gold, metal: 1 }).pop();
  }
  p.led.line([[-11.6, 7.72, 31.9], [11.6, 7.72, 31.9]], 0.06, { c: HUE.gold, glow: 0.8 });
  for (const [x, z] of [[M * 31.5, -24], [-M * 33, -25], [M * 32, 26], [-M * 36.5, 26.5]]) {
    planter(p, x, ground(x, z) - 0.02, z, 1.7, deep, rng);
    palm(b, p.leaf, x, ground(x, z) + 0.4, z, rng.range(6.5, 9), rng);
  }
  return spark;
}

function shed(p: Parts, team: Team, main: number, deep: number, hot: number, M: number) {
  const { b } = p;
  const red = team === 'garantido';
  const prof = ROOF[team];
  b.box('concrete', 0, 0, (BACK + FRONT) / 2, HW * 2, 0.03, FRONT - BACK, { color: 0xb9b1a4 });
  // Roof sheets, liner and trusses.
  for (let i = 0; i < prof.length - 1; i++) {
    const [x0, y0] = prof[i], [x1, y1] = prof[i + 1];
    const steep = Math.abs(x1 - x0) < 0.1;
    const zF = FRONT + 0.9, zB = BACK - 0.5;
    if (steep) {
      for (const f of [1, -1]) for (let k = 0; k < 6; k++) {
        const za = zB + ((zF - zB) * k) / 6 + 0.12, zb = zB + ((zF - zB) * (k + 1)) / 6 - 0.12;
        face(b, 'windowDark', [[x0 + f * 0.03, y1 + 0.5, za], [x0 + f * 0.03, y1 + 0.5, zb], [x0 + f * 0.03, y0 - 0.3, zb], [x0 + f * 0.03, y0 - 0.3, za]], [f, 0, 0], { color: 0x3a6ac0 + k * 0x12345 });
        face(b, 'metalPaint', [[x0, y1, za - 0.24], [x0, y1, za], [x0, y0, za], [x0, y0, za - 0.24]], [f, 0, 0], { color: HUE.white });
      }
      continue;
    }
    face(b, 'zinc', [[x0, y0, zF], [x1, y1, zF], [x1, y1, zB], [x0, y0, zB]], [0, 1, 0], { color: red ? (i % 4 ? 0xf0d8d0 : mix(main, 0xffffff, 0.15)) : i % 10 === 4 || i % 10 === 5 ? 0xffffff : mix(main, 0xffffff, 0.22) });
    face(b, 'zinc', [[x0, y0 - 0.1, zF], [x1, y1 - 0.1, zF], [x1, y1 - 0.1, zB], [x0, y0 - 0.1, zB]], [0, -1, 0], { color: 0xb9b4a8 });
    face(b, 'metalPaint', [[x0, y0 - 0.45, zF], [x1, y1 - 0.45, zF], [x1, y1 + 0.12, zF], [x0, y0 + 0.12, zF]], [0, 0, 1], { color: HUE.gold });
    // Cladding above the doors, front and back.
    face(b, 'zinc', [[x0, DOOR_H, FRONT], [x1, DOOR_H, FRONT], [x1, y1 - 0.08, FRONT], [x0, y0 - 0.08, FRONT]], [0, 0, 1], { color: main });
    face(b, 'zinc', [[x0, DOOR_H, FRONT - 0.2], [x1, DOOR_H, FRONT - 0.2], [x1, y1 - 0.08, FRONT - 0.2], [x0, y0 - 0.08, FRONT - 0.2]], [0, 0, -1], { color: 0xc9c2b4 });
    for (const f of [1, -1]) face(b, 'zinc', [[x0, 3, BACK + f * 0.08], [x1, 3, BACK + f * 0.08], [x1, y1 - 0.08, BACK + f * 0.08], [x0, y0 - 0.08, BACK + f * 0.08]], [0, 0, f], { color: f > 0 ? 0xc9c2b4 : main });
  }
  b.box('metalPaint', 0, DOOR_H - 0.35, FRONT + 0.05, HW * 2, 0.5, 0.45, { color: HUE.gold, bottom: true });
  b.box('brick', 0, 0, BACK, HW * 2, 3, 0.34);
  for (const s of [-1, 1]) {
    b.box('brick', s * HW, 0, (BACK + FRONT) / 2, 0.34, 3, FRONT - BACK).box('zinc', s * HW, 3, (BACK + FRONT) / 2, 0.16, 4.9, FRONT - BACK, { color: main });
    for (let i = 0; i < 5; i++) b.box('metalPaint', s * (HW + 0.1), 0, BACK + 2 + i * 5.7, 0.36, 7.9, 0.36, { color: deep });
    p.solids.box(s * HW, 0, (BACK + FRONT) / 2, 0.6, 8, FRONT - BACK);
    for (let i = 0; i < 4; i++) b.push(s * (HW + 0.1), 4.6, BACK + 4.9 + i * 5.7, (s * Math.PI) / 2).quad('windowDark', [-1.6, 0, 0], [1.6, 0, 0], [1.6, 1.5, 0], [-1.6, 1.5, 0], { color: 0x51c2a0 + i * 0x23417 }).box('metalPaint', 0, -0.12, 0.02, 3.4, 0.12, 0.14, { color: HUE.white, bottom: true }).pop();
  }
  p.solids.box(0, 0, BACK, HW * 2, 9, 0.6);
  // Piers between the doors.
  const edges = [-HW, BAYS[0][0] - BAYS[0][1], BAYS[0][0] + BAYS[0][1], BAYS[1][0] - BAYS[1][1], BAYS[1][0] + BAYS[1][1], BAYS[2][0] - BAYS[2][1], BAYS[2][0] + BAYS[2][1], HW];
  for (let i = 0; i < 8; i += 2) {
    const c = (edges[i] + edges[i + 1]) / 2, w = edges[i + 1] - edges[i];
    b.box('brick', c, 0, FRONT - 0.1, w, 2.2, 0.5).box('zinc', c, 2.2, FRONT - 0.1, w, DOOR_H - 2.4, 0.4, { color: main }).box('metalPaint', c, 0, FRONT + 0.2, w * 0.4, DOOR_H, 0.2, { color: deep });
    p.solids.box(c, 0, FRONT - 0.1, w, 7, 0.7);
  }
  // Closed bay: sliding doors with a stencilled emblem, left ajar.
  const [dx, dw] = BAYS[red ? 0 : 2];
  for (const k of [-1, 1]) {
    const cx = dx + k * (dw / 2 + (k > 0 ? 0.9 : 0));
    b.box('zinc', cx, 0.08, FRONT + 0.32 + (k > 0 ? 0.14 : 0), dw, DOOR_H - 0.4, 0.1, { color: mix(main, 0xffffff, 0.12) });
    for (const e of [-1, 1]) b.box('metalPaint', cx + (e * dw) / 2 - e * 0.12, 0.08, FRONT + 0.36 + (k > 0 ? 0.14 : 0), 0.22, DOOR_H - 0.4, 0.14, { color: HUE.gold });
    b.box('metalPaint', cx, 3.1, FRONT + 0.36 + (k > 0 ? 0.14 : 0), dw, 0.2, 0.14, { color: HUE.gold });
  }
  p.art.push(dx - dw / 2, 3.5, FRONT + 0.44).emblem(teamShape(team, 3), 0.08, 0.04, { c: HUE.white, glow: 0.2 }, { c: HUE.gold, metal: 1 }).pop();
  p.sign.push(dx + dw / 2 + 0.9, 4.5, FRONT + 0.6).poster(5, 0.95, artUv('silencio'), { c: 0xffffff, glow: 0.4 }).pop();
  p.solids.box(dx, 0, FRONT + 0.4, dw * 2, 6, 0.4);
  // Shop sign and symbol over the middle door.
  const w = 17;
  b.box('metalPaint', 0, DOOR_H + 0.55, FRONT + 1.12, w + 0.5, w / 6 + 0.4, 0.2, { color: HUE.gold, bottom: true });
  for (const k of [-1, 1]) b.box('metalPaint', k * w * 0.4, DOOR_H + 0.7, FRONT + 0.55, 0.16, 0.16, 1.1, { color: deep, bottom: true });
  p.sign.push(0, DOOR_H + 0.75 + w / 12, FRONT + 1.26).poster(w, w / 6, artUv(red ? 'galpaoG' : 'galpaoC'), { c: 0xffffff, glow: 1 }).pop();
  p.art.push(M * 18.6, 9.1, FRONT + 0.35).emblem(teamShape(team, 2.7), 0.35, 0.1, { c: HUE.white, glow: 0.8 }, { c: hot, glow: 0.7 }).pop();
  for (const [x, n] of [[BAYS[1][0] - 7.9, 'cuidado'], [BAYS[1][0] + 7.9, 'cuidado']] as [number, ArtName][]) p.sign.push(x, 5.3, FRONT + 0.34).poster(2.6, 0.5, artUv(n), { c: 0xffffff, glow: 0.4 }).pop();
  p.led.line(prof.map(([x, y]) => [x, y + 0.16, FRONT + 0.96] as V3), 0.07, { c: hot, glow: 0.8 });

  // Interior: portal frames and hanging lamps.
  for (let k = 0; k < 4; k++) {
    const z = BACK + 3 + k * 7.2;
    for (const x of [-8.1, 8.1]) {
      b.box('metalPaint', x, 0, z, 0.32, 7.8, 0.32, { color: HUE.gold });
      p.solids.box(x, 0, z, 0.4, 6, 0.4);
    }
    b.tube('metalPaint', [-HW, 7.6, z], [HW, 7.6, z], 0.12, 5, { color: 0x8d949c }).tube('metalPaint', [-HW, 6.7, z], [HW, 6.7, z], 0.1, 5, { color: 0x8d949c });
    for (let i = 0; i < 20; i++) b.tube('metal', [-HW + i * 2.5, i % 2 ? 6.7 : 7.6, z], [-HW + (i + 1) * 2.5, i % 2 ? 7.6 : 6.7, z], 0.05, 4);
    for (const x of [-16, 0, 16]) b.tube('metal', [x, 6.7, z], [x, 6.1, z], 0.02, 4).lathe('metalPaint', x, 5.7, z, [[0.42, 0], [0.34, 0.2], [0.1, 0.4]], 12, { color: 0x2f6a4a }).cyl('lampGlow', x, 5.66, z, 0.3, 0.3, 0.06, 10, { color: 0xfff0d0, bottomCap: true });
  }
  p.sign.push(-M * 16, 4.9, BACK + 0.3).poster(6, 4.5, artUv(red ? 'muralG' : 'muralC'), { c: 0xffffff, glow: 0.1 }).pop();
}

/** Steel trailer under a float: chassis, wheels and drawbar. */
function chassis(p: Parts, x: number, y: number, z: number, w: number, d: number, rot = 0) {
  const { b } = p;
  b.at(x, y, z, rot);
  b.box('metalPaint', 0, 0.62, 0, w, 0.22, d, { color: 0x3a3d45, bottom: true }).box('woodPlank', 0, 0.84, 0, w, 0.08, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.push(sx * (w / 2 - 0.5), 0.42, sz * (d / 2 - 0.9), 0, 0, Math.PI / 2);
    b.cyl('rubber', 0, -0.16, 0, 0.42, 0.42, 0.32, 14, { bottomCap: true }).cyl('metalPaint', 0, -0.18, 0, 0.2, 0.2, 0.36, 10, { color: HUE.gold, bottomCap: true }).pop();
  }
  b.at(0, 0, 0);
  p.solids.box(x, y, z, w, 2.4, d, rot, 'metal', 'float');
}

const TUBE: Paint = { c: 0x8d949c, metal: 0.8 };

/** Ox head with its feather collar only half mounted: bare spokes show what is missing. */
function headFloat(p: Parts, M: number, main: number): V3 {
  const x = 0, z = -4.6;
  chassis(p, x, 0, z, 6.4, 7.4);
  const s = p.art;
  // Raw foam neck, still unpainted, bolted to the deck.
  s.add(new THREE.CylinderGeometry(1.15, 1.75, 3.1, 14, 2), (_px, py) => ({ c: py > 0.6 ? 0xfbf6ea : 0xf1ead6, pat: PAT.velvet }), new THREE.Matrix4().makeRotationX(0.22).setPosition(x, 2.4, z - 1.1));
  s.push(x, 4.5, z + 0.3, 0, 0.06, 0, 4.7);
  oxHead(s, { team: () => 'garantido', cell: 0.04, detail: 0.8, eyeGlow: 0.6, flowers: false });
  s.pop();
  for (let i = 0; i < 25; i++) {
    const a = -0.45 + ((Math.PI + 0.9) * i) / 24;
    const dir = Math.cos(a) * M;
    s.push(x + Math.cos(a) * 1.7, 4.7 + Math.sin(a) * 1.7, z - 1.4, 0, 0, a - Math.PI / 2);
    if (dir < 0.12) s.feather(3.6 + (i % 2) * 0.4, 0.8, [HUE.redDeep, i % 2 ? main : 0xff7a1c, i % 2 ? HUE.gold : HUE.white], { bend: 0.2, seg: 5 });
    else s.tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 3.4, 0)], () => 0.035, 5, () => TUBE);
    s.pop();
  }
  for (const r of [2.6, 4.2]) s.tube(Array.from({ length: 14 }, (_, i) => {
    const a = (i / 13) * 1.9 - 0.4;
    return new THREE.Vector3(x + M * Math.cos(a) * r, 4.7 + Math.sin(a) * r, z - 1.42);
  }), () => 0.04, 5, () => TUBE);
  scaffold(p, x + M * 4.9, z + 0.4, 1.6, 3.4, 5);
  return [x + M * 3.4, 6.2, z - 1.2];
}

/** Pink river dolphin leaping off its trailer, tail end still raw foam. */
function dolphinFloat(p: Parts, M: number): V3 {
  const x = 0, z = -4.6;
  chassis(p, x, 0, z, 6.4, 8);
  const f = (px: number, py: number, pz: number) => {
    const a = Math.abs(px);
    let d = cap(a, py, pz, 0, 2.6, -2.4, 0, 4.4, 0.2, 0.62, 1.15);
    d = smin(d, cap(a, py, pz, 0, 4.4, 0.2, 0, 4.6, 1.9, 1.15, 0.86), 0.5);
    d = smin(d, ell(a, py, pz, 0, 5.15, 2.05, 0.62, 0.55, 0.62), 0.3);
    d = smin(d, cap(a, py, pz, 0, 4.35, 2.4, 0, 4.0, 4.5, 0.36, 0.17), 0.22);
    d = smin(d, ell(a, py, pz, 0, 5.75, -0.7, 0.14, 0.42, 0.95), 0.25);
    d = smin(d, cap(a, py, pz, 0.8, 3.7, 0.8, 2.3, 2.7, 0.4, 0.34, 0.12), 0.25);
    return smin(d, cap(a, py, pz, 0.1, 2.0, -3.0, 1.35, 2.3, -3.9, 0.3, 0.09), 0.3);
  };
  const raw = (pz: number, px: number) => pz < -0.9 + 0.35 * Math.sin(px * 5);
  p.art.push(x, 0, z).add(meshSdf(f, [-2.7, 0.9, -4.4], [2.7, 6.5, 4.9], 0.2), (px, py, pz, _nx, ny) => (raw(pz, px) ? { c: 0xf6f1e2 } : { c: ny < -0.25 ? 0xffd9e2 : mix(0xff6fa6, 0xff9cc2, Math.max(0, Math.min(1, (py - 4) / 2))), pat: PAT.velvet }));
  for (const k of [-1, 1]) p.art.ball(k * 0.62, 4.95, 2.5, 0.17, { c: 0x0c0c12 }, 10).ball(k * 0.7, 5.02, 2.62, 0.055, { c: 0xffffff, glow: 0.5 }, 6);
  p.art.pop();
  // Splash of blue plates around the base.
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * 6.2832;
    p.art.push(x + Math.cos(a) * 2.5, 0.9, z + Math.sin(a) * 3.2, Math.PI / 2 - a, 0.35).feather(1.7 + (i % 3) * 0.5, 0.75, [HUE.blueDeep, i % 2 ? 0x1b8be0 : 0x12a7c0, 0xffffff], { bend: -0.8, seg: 5 }).pop();
  }
  scaffold(p, x + M * 4.6, z - 1.4, 1.6, 3.4, 4);
  return [x + M * 1.9, 3.4, z - 3.2];
}

/** Giant fish: scales on the front half, steel ribs on the rest. */
function fishFloat(p: Parts, x: number, z: number, rot: number, hues: number[]) {
  chassis(p, x, 0, z, 4.4, 9, 0);
  const s = p.art;
  s.push(x, 3.1, z, rot * 0.2);
  const ry = (t: number) => 0.25 + 1.75 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)) ** 0.8, rx = (t: number) => ry(t) * 0.5, zz = (t: number) => 4.3 - t * 8.2;
  for (let r = 0; r < 14; r++) {
    const t = 0.06 + r * 0.066;
    if (t > 0.55) {
      s.tube(Array.from({ length: 17 }, (_, i) => new THREE.Vector3(Math.sin((i / 16) * 6.2832) * rx(t), Math.cos((i / 16) * 6.2832) * ry(t), zz(t))), () => 0.045, 5, () => TUBE);
      continue;
    }
    for (let c = 0; c < 16; c++) {
      const a = ((c + (r % 2) * 0.5) / 16) * 6.2832;
      const n = new THREE.Vector3(Math.sin(a) / rx(t), Math.cos(a) / ry(t), 0.35).normalize();
      const pos = new THREE.Vector3(Math.sin(a) * rx(t), Math.cos(a) * ry(t), zz(t));
      const back = new THREE.Vector3(0, 0, -1).addScaledVector(n, n.z).normalize();
      s.pushMatrix(new THREE.Matrix4().makeBasis(back.clone().cross(n), back, n).setPosition(pos)).plate(0.9, 0.86 * (0.55 + 0.45 * Math.sin(Math.PI * t)), 0.12, { c: mix(hues[(r + c) % 3], 0x000000, 0.25) }, { c: hues[(r + c) % 3], glow: 0.08 }).pop();
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.2832;
    s.tube([0.5, 0.65, 0.8, 0.95].map((t) => new THREE.Vector3(Math.sin(a) * rx(t), Math.cos(a) * ry(t), zz(t))), () => 0.035, 5, () => TUBE);
  }
  s.ball(0, 0, 3.75, 0.9, { c: hues[0] }, 14, 1.25, 0.9);
  for (const k of [-1, 1]) s.ball(k * 0.78, 0.35, 3.8, 0.3, { c: HUE.white, glow: 0.2 }, 12).ball(k * 0.98, 0.37, 3.9, 0.15, { c: 0x08080c }, 9);
  for (let i = 0; i < 7; i++) s.push(0, ry(0.1 + i * 0.06) * 0.95, zz(0.1 + i * 0.06), Math.PI / 2, 0, 0.5).feather(1.5, 0.6, [mix(hues[0], 0x000000, 0.4), hues[2], hues[1]], { bend: 0.1, seg: 4 }).pop();
  for (let i = 0; i < 7; i++) s.push(0, 0, zz(0.97), Math.PI / 2, 0, Math.PI / 2 + (i - 3) * 0.26).tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2.3, 0)], () => 0.035, 5, () => TUBE).pop();
  s.pop();
}

/** Giant water lily with a few petals still to be mounted. */
function lilyFloat(p: Parts, x: number, z: number) {
  chassis(p, x, 0, z, 5.4, 7);
  const s = p.art;
  s.push(x, 1.1, z);
  s.add(new THREE.CylinderGeometry(3.1, 2.9, 0.24, 36), { c: 0x2f8a3c, pat: PAT.velvet });
  s.add(new THREE.TorusGeometry(3.1, 0.2, 7, 36).rotateX(Math.PI / 2), { c: 0x8a2f4a }, new THREE.Matrix4().makeTranslation(0, 0.18, 0));
  for (let r = 0; r < 4; r++) {
    const n = 15 - r * 3;
    for (let i = 0; i < n; i++) {
      if (r === 0 && i > 9) continue;
      s.push(0, 0.2, 0, (i / n) * 6.2832 + r * 0.3, 1.22 - r * 0.32).push(0, 0.5, 0).feather(2.7 - r * 0.32, 1.15 - r * 0.12, [0xffffff, r < 2 ? 0xff8ab8 : 0xffd0e2, r < 2 ? 0xe83a86 : 0xff8ab8], { bend: -0.75, seg: 6, blunt: 0.12, tipGlow: 0.2 }).pop().pop();
    }
  }
  s.ball(0, 1.0, 0, 0.55, { c: HUE.gold, glow: 0.7 }, 12).pop();
}

/** Second trailer in the yard: a tall drum of feathers wrapped for transport. */
function yardFloat(p: Parts, x: number, z: number, main: number, red: boolean) {
  chassis(p, x, 0, z, 5, 5, 0.3);
  const s = p.art;
  s.push(x, 0.92, z, 0.3);
  s.add(new THREE.CylinderGeometry(1.5, 1.9, 1.5, 20), { c: main, pat: PAT.sequin }, new THREE.Matrix4().makeTranslation(0, 0.75, 0));
  for (let r = 0; r < 3; r++) for (let i = 0; i < 16 - r * 3; i++) {
    const n = 16 - r * 3;
    s.push(0, 1.4 + r * 0.8, 0, (i / n) * 6.2832 + r * 0.2, 0.85 - r * 0.28).push(0, 0.7 - r * 0.2, 0).feather(2.5, 0.72, red ? [HUE.redDeep, r % 2 ? HUE.gold : main, HUE.white] : [HUE.blueDeep, r % 2 ? 0x12a7c0 : main, HUE.gold], { bend: -0.8, seg: 5 }).pop().pop();
  }
  s.push(0, 4.5, 0).emblem(teamShape(red ? 'garantido' : 'caprichoso', 1.9), 0.35, 0.1, { c: mix(main, 0xffffff, 0.1), glow: 0.6 }, { c: HUE.gold, metal: 1 }).pop();
  s.pop();
}

function scaffold(p: Parts, x: number, z: number, w: number, d: number, h: number) {
  const { b } = p;
  b.at(x, 0, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.tube('metalPaint', [(sx * w) / 2, 0, (sz * d) / 2], [(sx * w) / 2, h + 1, (sz * d) / 2], 0.05, 6, { color: HUE.gold });
  for (let y = 2.2; y <= h; y += h - 2.2 || 1) {
    b.box('woodPlank', 0, y, 0, w, 0.07, d, { bottom: true });
    for (const sx of [-1, 1]) b.tube('metalPaint', [(sx * w) / 2, y + 0.95, -d / 2], [(sx * w) / 2, y + 0.95, d / 2], 0.035, 5, { color: HUE.gold }).tube('metalPaint', [(sx * w) / 2, y - 2, -d / 2], [(sx * w) / 2, y, d / 2], 0.03, 4, { color: HUE.gold });
  }
  b.at(0, 0, 0);
  p.solids.box(x, 0, z, w, h, d, 0, 'metal', 'scaffold');
}

function ladder(b: Parts['b'], a: V3, c: V3, w: number) {
  b.at(0, 0, 0);
  for (const k of [-1, 1]) b.tube('woodPlank', [a[0] + (k * w) / 2, a[1], a[2]], [c[0] + (k * w) / 2, c[1], c[2]], 0.045, 5);
  for (let i = 1; i < 14; i++) {
    const t = i / 14;
    const q: V3 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
    b.tube('woodPlank', [q[0] - w / 2, q[1], q[2]], [q[0] + w / 2, q[1], q[2]], 0.026, 4);
  }
}

/** Stack of expanded-foam blocks with a few carved offcuts. */
function foam(p: Parts, x: number, y: number, z: number, rng: Rng) {
  for (let i = 0; i < 7; i++) {
    const lv = i < 4 ? 0 : i < 6 ? 1 : 2;
    p.b.at(x + (i % 4) * 1.35 * (lv ? 0.8 : 1) - 1.8 + lv * 0.5 + rng.range(-0.1, 0.1), y + lv * 0.72, z + rng.range(-0.5, 0.5), rng.range(-0.25, 0.25)).box('plastic', 0, 0, 0, 1.25, 0.7, 1.05 + rng.range(0, 0.5), { color: rng.pick([0xfaf6ea, 0xf3efe2, 0xffe9ef, 0xe6f2ff]) });
  }
  for (let i = 0; i < 9; i++) p.b.at(x + rng.range(-2.6, 2.6), y, z + rng.range(0.9, 2), rng.range(0, 3)).box('plastic', 0, 0, 0, rng.range(0.1, 0.4), rng.range(0.08, 0.2), rng.range(0.1, 0.35), { color: 0xfaf6ea });
  p.b.at(0, 0, 0);
  p.solids.box(x, y, z, 5, 1.4, 1.6, 0, 'wood', 'foam');
}

function cans(p: Parts, x: number, y: number, z: number, rng: Rng, n: number) {
  const hues = [0xd7141a, 0x0f4fc4, 0xffc21c, 0x2fa05a, 0xff4f8b, 0xffffff, 0xff7a1c, 0x12a7a0];
  for (let i = 0; i < n; i++) {
    const X = x + (i % 5) * 0.44 + rng.range(-0.08, 0.08), Z = z + Math.floor(i / 5) * 0.46 + rng.range(-0.08, 0.08), c = hues[(i * 3 + Math.floor(rng.range(0, 3))) % 8];
    p.b.at(X, y, Z).cyl('metal', 0, 0, 0, 0.17, 0.17, 0.36, 11, { caps: false, color: 0xffffff }).cyl('plastic', 0, 0.1, 0, 0.174, 0.174, 0.18, 11, { caps: false, color: c }).cyl('plastic', 0, 0.3, 0, 0.16, 0.16, 0.03, 11, { color: c }).cyl('roadPaint', rng.range(-0.3, 0.3), 0.012, rng.range(0.1, 0.4), 0.2, 0.17, 0.006, 9, { color: c });
  }
  p.b.at(0, 0, 0);
}

function gas(p: Parts, x: number, y: number, z: number, color: number) {
  p.b.at(x, y, z).lathe('metalPaint', 0, 0, 0, [[0.16, 0], [0.17, 0.05], [0.17, 1.2], [0.12, 1.36], [0.05, 1.42], [0.05, 1.56], [0, 1.58]], 10, { color }).at(0, 0, 0);
}

/** Clothes rail of plumes waiting to be mounted. */
function rack(p: Parts, x: number, y: number, z: number, rot: number, rng: Rng, main: number) {
  const { b, art } = p;
  b.at(x, y, z, rot);
  for (const k of [-1.7, 1.7]) b.tube('metal', [k, 0, 0], [k, 2.2, 0], 0.035, 5).tube('metal', [k, 0.04, -0.45], [k, 0.04, 0.45], 0.035, 5);
  b.tube('metal', [-1.7, 2.2, 0], [1.7, 2.2, 0], 0.035, 5).at(0, 0, 0);
  const hues = [main, HUE.gold, 0x12a7a0, 0xffffff, 0xff7a1c, 0xff4f8b];
  art.push(x, y, z, rot);
  for (let i = 0; i < 15; i++) {
    const c = hues[i % 6];
    art.push(-1.55 + i * 0.22, 2.17, 0, rng.range(-0.3, 0.3), 0, Math.PI + rng.range(-0.05, 0.05)).feather(1.75, 0.4, [mix(c, 0x000000, 0.3), c, mix(c, 0xffffff, 0.5)], { bend: 0.25, seg: 4 }).pop();
  }
  art.pop();
}

/** Cool work light inside, warm lamps in the yard. Light 7 belongs to the welder. */
export function galpaoLights(site: Site, team: Team, spark: V3) {
  const { rig, ox, oy, oz } = site;
  const c = team === 'garantido' ? 0xff5a40 : 0x4f8aff;
  rig.light(0, ox - 14, oy + 7, oz - 6, 26, 0xffe6c0, 0.95).light(1, ox + 14, oy + 7, oz - 6, 26, 0xffe6c0, 0.95).light(2, ox, oy + 9, oz + 6, 24, 0xfff2dc, 0.6);
  rig.light(3, ox, oy + 9, oz + 34, 38, 0xffe0b4, 0.8).light(4, ox - 32, oy + 8, oz + 16, 30, c, 0.6).light(5, ox + 32, oy + 8, oz + 16, 30, c, 0.6).light(6, ox, oy + 8, oz - 36, 34, c, 0.4);
  rig.light(7, ox + spark[0], oy + spark[1], oz + spark[2] + 0.6, 17, 0xbfe2ff, 2.4);
}
