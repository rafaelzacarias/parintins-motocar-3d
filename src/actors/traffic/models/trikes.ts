/** The local three-wheelers: cargo / taxi motocar and the pedal tricycle with its bench in front. */
import { PART } from '../looks';
import { licencePlate, moto, motoFront, sidePlate, wire } from './bikes';
import { type Kit, RIG, S, SLOT, type Surf, type V3 } from './kit';
import { body, head, headOf, type Headgear, type Pose } from './person';

const WHITE: Surf = { color: 0xf3eee0, rough: 0.85 };
const ROPE: Surf = { color: 0xcaa65a, rough: 0.92 };
const CANVAS: Surf = { slot: SLOT.paint2, rough: 0.82 };

/** Striped awning stretched over hoops, with a scalloped valance. Runs along z from z0 (back) to z1. */
function awning(k: Kit, hw: number, y: number, z0: number, z1: number, crown: number, stripes: number) {
  const roof = (u: number, v: number, lift = 0): V3 => {
    const a = (u - 0.5) * 2;
    return [-a * hw, y + crown * (1 - a * a) + lift, z0 + (z1 - z0) * v];
  };
  for (let i = 0; i < stripes; i++) {
    k.use(i % 2 ? WHITE : CANVAS);
    k.patch((u, v) => roof(1 - u, (i + v) / stripes), 10, 1, { double: true });
    for (const side of [0, 1]) {
      // Valance: one scallop per stripe.
      k.patch((u, v) => {
        const p = roof(side, (i + u) / stripes);
        return [p[0] + (side ? -1 : 1) * 0.012 * v, p[1] - v * (0.075 + 0.05 * Math.sin(u * Math.PI)), p[2]];
      }, k.near ? 5 : 2, 1, { double: true });
    }
  }
  for (const z of [z0, z1]) k.use(WHITE).patch((u, v) => {
    const p = roof(u, z === z0 ? 0 : 1);
    return [p[0], p[1] - v * (0.07 + 0.035 * Math.abs(Math.sin(u * Math.PI * 6))), p[2]];
  }, 24, 1, { double: true });
  k.use(S.chrome);
  for (const z of [z0 + 0.03, (z0 + z1) / 2, z1 - 0.03]) k.tube([0, 0.25, 0.5, 0.75, 1].map((u) => {
    const p = roof(u, 0, -0.018);
    return [p[0], p[1], z];
  }), 0.011, { seg: 6, steps: 10 });
}

const seated = (x: number, y: number, z: number): Pose => ({ hip: [x, y, z], lean: -0.06, hands: [[x + 0.13, y + 0.06, z + 0.27], [x - 0.13, y + 0.06, z + 0.27]], feet: [[x + 0.11, y - 0.36, z + 0.4], [x - 0.11, y - 0.36, z + 0.4]] });

/** Passenger sitting at (x, y, z) facing `heading`, dressed from fixed colours so neighbours differ. */
function passenger(k: Kit, x: number, y: number, z: number, heading: number, shirt: Surf, gear: Headgear, o: { shorts?: boolean; dark?: number; pants?: number; scale?: number } = {}) {
  const p: Pose = { ...seated(0, 0, 0), shirt, pants: { color: o.pants ?? 0x3a4f70, rough: 0.92 }, skin: { slot: SLOT.skin, color: o.dark ?? 0xffffff, rough: 0.6 }, shorts: o.shorts, scale: o.scale ?? 0.97 };
  k.push(x, y, z, 0, heading);
  body(k, p);
  head(k, headOf(p), gear, { shell: S.shirt2, skin: p.skin, scale: p.scale });
  k.pop();
}

export function motocar(k: Kit) {
  const o = 0.46;
  motoFront(k, o);
  const RZ = -0.93, RX = 0.62, RR = 0.28;
  for (const s of [1, -1]) moto(k, s * RX, RR, RZ, RR, 0.125, RIG.wheel, { spokes: 5 });

  // Chassis rails, axle, leaf springs, driver's saddle.
  k.use(S.dark);
  k.sides(() => {
    k.box(0.3, 0.52, -0.6, 0.05, 0.085, 2.1, 0.012);
    k.tube([[0.09, 0.62, 0.3 + o], [0.16, 0.6, 0.2], [0.3, 0.54, -0.1]], 0.02, { seg: 7 });
    k.use(S.dark).box(0.4, 0.4, RZ, 0.055, 0.022, 0.78, 0.004).box(0.4, 0.375, RZ, 0.055, 0.018, 0.52, 0.004);
    k.tube([[0.4, 0.4, RZ - 0.38], [0.36, 0.5, RZ - 0.4]], 0.014, { seg: 5 }).tube([[0.4, 0.4, RZ + 0.38], [0.36, 0.5, RZ + 0.4]], 0.014, { seg: 5 });
    k.use(S.rubber).cyl('x', [0.17, 0.3, 0.42], 0.014, 0.13, 8);
  });
  k.use(S.engine).cyl('x', [0, RR, RZ], 0.034, 1.1, 10).ball(0, RR, RZ, 0.105, 0.1, 0.11, 12);
  k.use(S.dark).tube([[0, 0.36, 0.3], [0, 0.32, -0.3], [0, RR, RZ + 0.08]], 0.02, { seg: 7 });
  k.use(S.seat).sweep([[0, 0.815, 0.4], [0, 0.825, 0.28], [0, 0.835, 0.12], [0, 0.84, 0.0]], [[0.08, 0.032], [0.13, 0.05], [0.145, 0.055], [0.12, 0.045]], { seg: 14, up: [0, 1, 0], pow: 3 });
  k.use(S.paint).sweep([[0, 0.72, 0.36], [0, 0.72, 0.1], [0, 0.7, -0.02]], [[0.1, 0.05], [0.12, 0.06], [0.1, 0.05]], { seg: 12, up: [0, 1, 0], pow: 3 });
  k.use(S.chrome).tube([[-0.04, 0.6, 0.2 + o], [-0.09, 0.5, 0.3 + o], [-0.12, 0.3, 0.24 + o], [-0.15, 0.235, 0.05 + o], [-0.2, 0.25, -0.1], [-0.24, 0.3, -0.3]], 0.018, { seg: 8, steps: 16 });
  k.sweep([[-0.24, 0.3, -0.28], [-0.25, 0.31, -0.4], [-0.26, 0.33, -0.62], [-0.26, 0.335, -0.72]], [0.022, 0.045, 0.045, 0.024], { seg: 12, cap1: 'flat' });

  // Pressed-steel bed: planked floor, ribbed walls, chrome rail.
  const W = 0.7, y0 = 0.63, h = 0.36, z1 = -0.03, z0 = -1.69;
  k.use(S.dark).box(0, y0 - 0.02, (z0 + z1) / 2, W * 2, 0.04, z1 - z0, 0.006);
  const planks = k.near ? 6 : 1;
  k.use(S.wood);
  for (let i = 0; i < planks; i++) k.box(0, y0 + 0.012, z0 + ((i + 0.5) * (z1 - z0)) / planks, W * 2 - 0.05, 0.024, (z1 - z0) / planks - 0.008, 0.004);
  const wall = (len: number) => {
    k.use(S.paint).box(0, h / 2, 0, len, h, 0.028, 0.006);
    k.box(0, h - 0.012, 0.006, len, 0.036, 0.05, 0.01);
    const n = Math.round(len / 0.21);
    for (let i = 0; i < (k.near ? n : 0); i++) k.box(-len / 2 + ((i + 0.5) * len) / n, h * 0.46, 0.021, 0.05, h * 0.68, 0.0158, 0);
  };
  k.sides(() => {
    k.push(W, y0, (z0 + z1) / 2, 0, Math.PI / 2);
    wall(z1 - z0);
    k.pop();
  });
  k.push(0, y0, z0, 0, Math.PI);
  wall(W * 2);
  k.pop().push(0, y0, z1);
  wall(W * 2);
  k.pop();
  k.sides((s) => {
    // Curved mudguard, lamp cluster, reflector, rail.
    k.use(S.paint).lathe('x', [RX + 0.02, RR, RZ], [[0.315, -0.09], [0.33, -0.08], [0.336, 0.06], [0.326, 0.1], [0.3, 0.108]], 14, { from: -1.35, to: 1.35, crease: 0.9 });
    k.use(S.plastic).box(W - 0.13, 0.69, z0 - 0.035, 0.2, 0.085, 0.03, 0.01);
    k.use(S.taillight).box(W - 0.1, 0.69, z0 - 0.052, 0.09, 0.062, 0.02, 0.008);
    k.use(s > 0 ? S.blinkL : S.blinkR).box(W - 0.19, 0.69, z0 - 0.052, 0.055, 0.062, 0.02, 0.008);
    k.use(S.chrome).tube([[W, y0 + h, z0 + 0.03], [W + 0.005, y0 + h + 0.13, z0 + 0.06], [W + 0.005, y0 + h + 0.13, z1 - 0.06], [W, y0 + h, z1 - 0.03]], 0.0135, { seg: 7, steps: 18, tension: 0.12 });
    k.use(S.rubber).box(RX, 0.2, z0 - 0.0, 0.17, 0.2, 0.012, 0.003);
  });
  licencePlate(k, 0, 0.55, z0 - 0.02, 0.22, 0.13);

  const rider: Pose = { hip: [0, 0.9, 0.22], lean: 0.1, hands: [[0.292, 1.045, 0.205 + o], [-0.292, 1.045, 0.205 + o]], feet: [[0.175, 0.385, 0.4], [-0.175, 0.385, 0.4]], shorts: true };
  k.part(PART.driver);
  body(k, rider);
  k.part(PART.headA);
  head(k, headOf(rider), 'open');
  k.part(PART.headB);
  head(k, headOf(rider), 'cap');

  // Taxi: awning, benches, three passengers.
  k.part(PART.x1);
  k.use(S.chrome);
  k.sides(() => {
    for (const z of [z0 + 0.04, z1 - 0.04]) k.tube([[W, y0 + h - 0.02, z], [W + 0.01, 1.96, z]], 0.014, { seg: 7 });
    k.tube([[W + 0.01, 1.94, z1 - 0.04], [0.5, 1.95, 0.62]], 0.011, { seg: 6 });
    k.use(S.woodDark).box(W - 0.19, y0 + 0.24, (z0 + z1) / 2, 0.3, 0.035, 1.5, 0.008);
    k.use(S.paint2).box(W - 0.19, y0 + 0.285, (z0 + z1) / 2, 0.31, 0.065, 1.48, 0.025);
    k.box(W - 0.045, y0 + 0.52, (z0 + z1) / 2, 0.05, 0.2, 1.42, 0.022);
    k.use(S.chrome);
  });
  awning(k, W + 0.06, 1.93, z0 - 0.06, 0.5, 0.13, 10);
  k.part(PART.x2);
  const by = y0 + 0.4;
  passenger(k, 0.49, by, -0.5, -Math.PI / 2, S.shirt2, 'pony', { pants: 0x7a3550, shorts: true });
  passenger(k, -0.49, by, -0.72, Math.PI / 2, { color: 0xffc21c, rough: 0.9 }, 'straw', { dark: 0xd8b49a, shorts: true, pants: 0x55624a });
  passenger(k, 0.49, by, -1.22, -Math.PI / 2 - 0.2, { color: 0x2fae5a, rough: 0.9 }, 'hair', { dark: 0xf2c8a8, pants: 0x26324a });
  // Gas run: canisters stood in rows.
  k.part(PART.x3);
  gas(k, y0 + 0.024, z0, z1);
  // Market run: crates of fruit, sacks of flour, a bunch of bananas.
  k.part(PART.x4);
  market(k, y0 + 0.024);
  // House move: fridge, mattress and a floor lamp, all under one rope.
  k.part(PART.x5);
  move(k, y0 + 0.024);
  k.part(0);
}

export function canister(k: Kit, x: number, y: number, z: number, paint: Surf) {
  k.use(paint).lathe('y', [x, y, z], [[0.12, 0], [0.13, 0.03], [0.165, 0.05], [0.18, 0.1], [0.18, 0.28], [0.165, 0.335], [0.1, 0.375], [0, 0.385]], 14, { crease: 0.9 });
  k.lathe('y', [x, y, z], [[0.105, 0.355], [0.11, 0.46], [0.1, 0.46], [0.095, 0.37]], 12, { crease: 0.5 });
  k.use(S.steel).cyl('y', [x, y + 0.405, z], 0.022, 0.05, 7);
}

function gas(k: Kit, y: number, z0: number, z1: number) {
  const paints: Surf[] = [{ color: 0x2b6fb3, rough: 0.42, metal: 0.2 }, { color: 0x9ea6ad, rough: 0.4, metal: 0.5 }, { color: 0x2b6fb3, rough: 0.5, metal: 0.2 }];
  let n = 0;
  for (const x of [-0.45, 0, 0.45]) for (let i = 0; i < 4; i++) {
    if (n++ === 9) continue;
    canister(k, x, y, z0 + 0.23 + (i * (z1 - z0 - 0.46)) / 3, paints[n % 3]);
  }
  k.use(ROPE).tube([[0.7, 0.99, -0.5], [0.4, 1.12, -0.55], [0, 1.13, -0.6], [-0.4, 1.12, -0.55], [-0.7, 0.99, -0.5]], 0.009, { seg: 5, steps: 12 });
}

export function crate(k: Kit, x: number, y: number, z: number, fruit: number, ry = 0) {
  k.push(x, y, z, 0, ry);
  const w = 0.5, d = 0.34, h = 0.24;
  k.use(S.wood);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) k.box(0, 0.045 + i * 0.08, s * d * 0.5, w, 0.06, 0.012, 0.002).box(s * w * 0.5, 0.045 + i * 0.08, 0, 0.012, 0.06, d, 0.002);
    for (const t of [-1, 1]) k.box(s * (w / 2 - 0.018), h / 2, t * (d / 2 - 0.018), 0.024, h, 0.024, 0.002);
  }
  k.box(0, 0.12, 0, w - 0.03, 0.02, d - 0.03, 0);
  k.use({ color: fruit, rough: 0.45 });
  if (k.near) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.ball(-w / 2 + ((i + 0.5) * w) / 4, 0.2 + 0.018 * ((i * 7 + j * 3) % 3), -d / 2 + ((j + 0.5) * d) / 3, 0.062, 0.055, 0.058, 6);
  else k.ball(0, 0.2, 0, w * 0.47, 0.06, d * 0.47, 12);
  k.pop();
}

export function sack(k: Kit, x: number, y: number, z: number, ry: number, color = 0xe4dac2) {
  k.push(x, y, z, 0, ry);
  k.use({ color, rough: 0.95 }).sweep([[-0.33, 0.1, 0], [-0.24, 0.115, 0], [0, 0.12, 0], [0.22, 0.115, 0], [0.32, 0.1, 0], [0.4, 0.1, 0]], [[0.12, 0.05], [0.2, 0.11], [0.215, 0.12], [0.19, 0.11], [0.09, 0.055], [0.1, 0.03]], { seg: 12, up: [0, 1, 0], pow: 2.5 });
  k.pop();
}

export function bananas(k: Kit, x: number, y: number, z: number, ry = 0) {
  k.push(x, y, z, 0, ry);
  k.use({ color: 0x6b5a2a, rough: 0.85 }).sweep([[-0.36, 0.16, 0], [0, 0.15, 0], [0.34, 0.17, 0]], 0.022, { seg: 6 });
  if (!k.near) {
    k.use({ color: 0x86a035, rough: 0.6 }).sweep([[-0.28, 0.155, 0], [-0.1, 0.155, 0], [0.15, 0.155, 0], [0.32, 0.155, 0]], [0.09, 0.14, 0.14, 0.08], { seg: 12 }).pop();
    return;
  }
  const rows = 5, ring = 8;
  for (let j = 0; j < rows; j++) for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2 + j * 0.35, c = Math.cos(a), s = Math.sin(a), px = -0.28 + (j * 0.52) / (rows - 1);
    k.use({ color: (i + j) % 4 ? 0x7fa331 : 0xd9bd35, rough: 0.55 });
    k.sweep([[px, 0.155 + c * 0.03, s * 0.03], [px + 0.05, 0.155 + c * 0.11, s * 0.11], [px + 0.12, 0.155 + c * 0.13, s * 0.13]], [0.012, 0.023, 0.004], { seg: 5, cap0: 'open', cap1: 'open' });
  }
  k.pop();
}

function market(k: Kit, y: number) {
  crate(k, -0.4, y, -0.25, 0xf08a1c);
  crate(k, 0.38, y, -0.26, 0xd7321a, 0.06);
  crate(k, -0.4, y + 0.25, -0.27, 0x5c9a2e, -0.08);
  crate(k, 0.38, y, -0.65, 0x3a1238);
  sack(k, -0.32, y, -0.78, 0.1);
  sack(k, -0.3, y + 0.21, -0.72, -0.15, 0xd9c79a);
  sack(k, -0.3, y, -1.26, 0.05, 0xd2c4a0);
  sack(k, 0.34, y, -1.12, -0.1, 0xe9e2d0);
  bananas(k, 0.32, y + 0.2, -1.1, 0.25);
  bananas(k, -0.28, y + 0.2, -1.3, -0.2);
}

function move(k: Kit, y: number) {
  k.use({ color: 0xf2f3f0, rough: 0.22 }).box(0.3, y + 0.8, -0.42, 0.62, 1.6, 0.62, 0.035);
  k.use({ color: 0x2a2c30, rough: 0.6 }).box(0.3, y + 1.08, -0.42, 0.628, 0.012, 0.628, 0).box(0.3, y + 0.06, -0.42, 0.63, 0.06, 0.6, 0.004);
  k.use(S.chrome).box(0.03, y + 1.2, -0.095, 0.022, 0.2, 0.03, 0.006).box(0.03, y + 0.86, -0.095, 0.022, 0.26, 0.03, 0.006);
  // Flowery mattress leaning over the tailgate, wicker chair on top of everything.
  k.push(-0.38, y + 0.72, -0.82, 0, 0, 0.12);
  k.use({ color: 0xe58fb0, rough: 0.92 }).box(0, 0, 0, 0.2, 1.36, 1.7, 0.07);
  k.use({ color: 0xfaf3e2, rough: 0.92 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box(s * 0.101, 0, -0.68 + i * 0.34, 0.008, 1.24, 0.1, 0.003);
  k.pop();
  k.use(S.woodDark);
  const cx = 0.3, cy = y + 0.02, cz = -1.2;
  k.box(cx, cy + 0.44, cz, 0.46, 0.05, 0.46, 0.012).box(cx, cy + 0.78, cz - 0.21, 0.44, 0.1, 0.03, 0.01).box(cx, cy + 0.94, cz - 0.21, 0.44, 0.07, 0.03, 0.01);
  for (const sx of [-1, 1]) {
    k.box(cx + sx * 0.2, cy + 0.21, cz + 0.2, 0.04, 0.42, 0.04, 0.006).box(cx + sx * 0.2, cy + 0.5, cz - 0.21, 0.04, 1.0, 0.04, 0.006);
  }
  k.use(ROPE).tube([[0.71, 0.98, -0.62], [0.63, 1.7, -0.66], [0.55, 2.27, -0.6], [-0.1, 2.05, -0.72], [-0.52, 2.02, -0.8], [-0.71, 0.98, -0.82]], 0.011, { seg: 5, steps: 22, tension: 0.15 });
}

export const PEDALLER = { leg: [1.01, -0.62, 0.42, 0.43] as [number, number, number, number], crank: [0.36, -0.3, 0.16, 0.5] as [number, number, number, number] };

export function tricycle(k: Kit) {
  const FZ = 0.7, FX = 0.5, FR = 0.32, BZ = -0.8, BR = 0.32;
  for (const s of [1, -1]) wire(k, s * FX, FR, FZ, FR, 0.05, RIG.wheel, 18);
  wire(k, 0, BR, BZ, BR, 0.05, RIG.wheel, 18);

  // Welded frame under the bench, spine back to the rear wheel.
  k.use(S.paint);
  k.cyl('x', [0, FR, FZ], 0.018, FX * 2 - 0.08, 8);
  k.sides(() => {
    k.tube([[0.4, 0.36, 0.2], [0.42, 0.36, 0.62], [0.4, 0.3, 1.06], [0.3, 0.27, 1.14]], 0.017, { seg: 7, steps: 10 });
    k.tube([[0.41, 0.36, 0.24], [0.41, 0.66, 0.22], [0.42, 1.13, 0.08]], 0.017, { seg: 7 });
    k.tube([[0.42, 0.36, 0.6], [0.42, 0.62, 0.62]], 0.015, { seg: 7 });
    k.tube([[0.03, 0.36, -0.3], [0.055, BR, BZ]], 0.011, { seg: 6 }).tube([[0.02, 0.86, -0.62], [0.055, BR, BZ]], 0.01, { seg: 6 });
    // Mudguards over the front wheels double as armrests.
    k.lathe('x', [FX, FR, FZ], [[FR + 0.012, -0.05], [FR + 0.03, -0.036], [FR + 0.036, 0], [FR + 0.03, 0.036], [FR + 0.012, 0.05]], 18, { from: -1.6, to: 1.35, crease: 1.2 });
  });
  k.tube([[0, 0.38, 0.2], [0, 0.35, -0.05], [0, 0.36, -0.3], [0, 0.62, -0.5], [0, 0.9, -0.63]], 0.022, { seg: 8, steps: 14 });
  k.box(0, 0.36, 0.2, 0.82, 0.04, 0.04, 0.01);
  k.lathe('x', [0, BR, BZ], [[BR + 0.01, -0.034], [BR + 0.026, -0.022], [BR + 0.03, 0], [BR + 0.026, 0.022], [BR + 0.01, 0.034]], 16, { from: -1.7, to: 0.8, crease: 1.2 });
  // Footboard, seat box, padded bench.
  k.use(S.wood);
  for (let i = 0; i < (k.near ? 4 : 1); i++) k.box(0, 0.345, (k.near ? 0.73 : 0.88) + i * 0.105, 0.76, 0.02, k.near ? 0.095 : 0.4, 0.004);
  k.use(S.paint).box(0, 0.5, 0.36, 0.82, 0.24, 0.46, 0.02);
  k.use({ color: 0xffffff, rough: 0.35 }).box(0, 0.5, 0.594, 0.5, 0.13, 0.01, 0.003);
  k.use(S.paint2);
  for (let i = 0; i < 5; i++) k.box(-0.32 + i * 0.16, 0.5, 0.602, 0.075, 0.075, 0.008, 0.003, { rz: Math.PI / 4 });
  k.use(S.paint2);
  k.box(0, 0.665, 0.38, 0.86, 0.1, 0.5, 0.045);
  k.push(0, 0.93, 0.13, -0.17);
  for (let i = 0; i < 4; i++) k.box(-0.3225 + i * 0.215, 0, 0, 0.212, 0.5, 0.09, 0.04);
  k.use(S.paint).box(0, 0, -0.05, 0.88, 0.52, 0.02, 0.008);
  k.pop();
  // Push bar the driver steers with.
  k.use(S.chrome).tube([[0.33, 1.12, -0.12], [0.32, 1.17, 0.0], [0.2, 1.18, 0.04], [-0.2, 1.18, 0.04], [-0.32, 1.17, 0.0], [-0.33, 1.12, -0.12]], 0.014, { seg: 7, steps: 18, tension: 0.2 });
  k.sides(() => k.use(S.rubber).sweep([[0.33, 1.12, -0.13], [0.326, 1.145, -0.04]], 0.019, { seg: 8 }));
  k.sides(() => k.use(S.headlight).lathe('z', [0.3, 0.5, 0.605], [[0.035, 0], [0.024, 0.014], [0, 0.018]], 10));
  k.use(S.taillight).box(0, 0.7, -1.09, 0.06, 0.04, 0.02, 0.006);
  k.use(S.seat).sweep([[0, 0.965, -0.78], [0, 0.975, -0.68], [0, 0.965, -0.56], [0, 0.955, -0.48]], [[0.1, 0.024], [0.108, 0.038], [0.05, 0.03], [0.024, 0.02]], { seg: 10, up: [0, 1, 0] });

  const [cy, cz, cr] = PEDALLER.crank;
  k.use(S.paint);
  sidePlate(k, 0.062, [[cz + 0.09, cy + 0.03], [cz, cy + 0.1], [BZ, BR + 0.05], [BZ - 0.05, BR], [BZ, BR - 0.05], [cz, cy - 0.1], [cz + 0.09, cy - 0.04]], 0.012, 0.004);
  k.rig(RIG.crank, 0, cy, cz).use(S.steel).cyl('x', [0.045, cy, cz], 0.078, 0.006, 16).cyl('x', [0, cy, cz], 0.02, 0.14, 8);
  k.box(0.078, cy + cr / 2, cz, 0.014, cr, 0.022, 0.004).box(-0.078, cy - cr / 2, cz, 0.014, cr, 0.022, 0.004);
  k.use(S.rubber).box(0.125, cy + cr, cz, 0.085, 0.022, 0.07, 0.006).box(-0.125, cy - cr, cz, 0.085, 0.022, 0.07, 0.006).rig(RIG.none);

  const pose: Pose = { hip: [0, 1.05, -0.62], lean: 0.24, hands: [[0.33, 1.15, -0.1], [-0.33, 1.15, -0.1]], feet: [[0, 0, 0], [0, 0, 0]], shorts: true, pedal: { thigh: PEDALLER.leg[2], shin: PEDALLER.leg[3] } };
  k.part(PART.driver);
  body(k, pose);
  k.part(PART.headA);
  head(k, headOf(pose), 'cap');
  k.part(PART.headB);
  head(k, headOf(pose), 'straw');

  k.part(PART.x1);
  k.use(S.chrome).sides(() => k.tube([[0.41, 1.1, 0.08], [0.43, 1.86, 0.02]], 0.012, { seg: 6 }).tube([[0.43, 0.62, 0.62], [0.45, 1.3, 0.82], [0.44, 1.86, 0.86]], 0.012, { seg: 6 }));
  awning(k, 0.52, 1.85, -0.12, 1.0, 0.15, 8);
  k.part(PART.x2);
  passenger(k, 0.21, 0.79, 0.3, 0.06, S.shirt2, 'straw', { dark: 0xffe2cc, shorts: true, pants: 0xcbb68c });
  passenger(k, -0.22, 0.79, 0.3, -0.08, { color: 0xf6f0e2, rough: 0.9 }, 'pony', { dark: 0xf3cba8, shorts: true, pants: 0x2f7f92 });
  k.part(PART.x3);
  crate(k, -0.12, 0.715, 0.4, 0xf08a1c, 0.05);
  crate(k, -0.1, 0.965, 0.38, 0x5c9a2e, -0.06);
  sack(k, 0.02, 0.36, 0.86, 0.04);
  k.part(0);
}
