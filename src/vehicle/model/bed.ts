/** Cargo beds: worn planks, pressed steel, wide stake rack, festival chrome. Nothing here enters the inner volume. */
import { Vector3 } from 'three';
import { Rng } from '../../core/rng';
import type { Loadout } from '../contracts';
import { MOTOCAR as M } from '../spec';
import { decalRect } from './atlas';
import { D, GLOW, type Kit, type Part, S, type Surf, type V3, circle, rrect } from './kit';
import { paintUv } from './paint';
import { B, PLATE_PIN } from './rig';

const SIDES = [1, -1] as const;
export const W = M.bed.w / 2;
export const ZF = M.bed.z + M.bed.l / 2;
export const ZR = M.bed.z - M.bed.l / 2;
export const Y0 = M.bed.floorY;
const LEN = ZF - ZR;
const MID = M.bed.z;
const PANEL_H = 0.34;

/** With a canopy the uprights stand outside the benches, so passengers lean on them. */
export const uprightX = (l: Loadout) => (l.canopy > 0 ? 0.785 : 0.705);

const sideMap = (s: number) => (p: { y: number; z: number }) => paintUv(s > 0 ? 'sideL' : 'sideR', s > 0 ? (ZF - p.z) / LEN : (p.z - ZR) / LEN, (p.y - Y0 - 0.005) / PANEL_H);
const tailMap = (p: { x: number; y: number }) => paintUv('tail', (W - p.x) / (2 * W), (p.y - Y0 - 0.005) / PANEL_H);
/** Unlettered paint for the faces that look into the bed. */
const plainMap = (p: { x: number; y: number; z: number }) => paintUv('gen', 0.05 + (Math.abs(p.x) > W ? ZF - p.z : W - p.x) / 1.85, 0.1 + (p.y - Y0) / 1.15);
const headMap = (p: { x: number; y: number }) => paintUv('gen', 0.06 + (p.x + 0.7) / 1.5, 0.5 + (p.y - Y0 - 0.17) / 0.512);

const WORN_BOARD: Surf = { r: 0.74, m: 0, d: D.wood, c: 0xffffff, w: 0.16 };

function wooden(k: Kit) {
  const r = new Rng(1913);
  const tone = () => [0xa27a4e, 0x8f6b45, 0xb08a5c, 0x7f6142, 0x9c7f5c][r.int(0, 4)];
  const plank = (x: number, y: number, z: number, w: number, h: number, d: number, o: { rx?: number; rz?: number } = {}) => k.use(S.wood, tone(), { wear: r.range(0.1, 0.5) }).box(x, y, z, w, h, d, { b: 0.004, ...o });
  const n = 9, pw = (2 * W + 0.02) / n;
  for (let i = 0; i < n; i++) {
    const x = -W - 0.01 + pw * (i + 0.5), f = r.range(-0.012, 0.006), e = r.range(-0.006, 0.02);
    plank(x, Y0 - 0.0125 - r.range(0, 0.0015), MID + (f - e) / 2, pw - 0.006, 0.022, LEN + 0.03 + f + e);
  }
  // Nail heads and a flattened tin patch over the worst gap.
  k.use(S.steel, 0x6b5a4c, { wear: 0.6 });
  for (let i = 0; i < n; i++) for (const z of [-0.09, -0.5, -1.36, -1.6]) k.lathe([-W - 0.01 + pw * (i + 0.3 + 0.4 * r.next()), Y0 - 0.0016, z + r.range(-0.008, 0.008)], [0, 1, 0], [[0.004, 0], [0, 0.0014]], { seg: 5 });
  k.use(S.steel, 0x9a5b36, { wear: 0.4 }).box(0.3, Y0 - 0.001, -1.22, 0.19, 0.0016, 0.15, { b: 0.0004, ry: 0.06 });

  for (const s of SIDES) {
    for (const z of [ZF - 0.02, -0.58, -1.14, ZR + 0.02]) {
      plank(s * (W + 0.034), Y0 + 0.13, z, 0.028, 0.36, 0.05);
      k.use(S.steel, 0x54483f, { wear: 0.5 });
      for (const y of [0.075, 0.2]) k.bolt([s * (W + 0.048), Y0 + y, z], [s, 0, 0], 0.0075);
    }
    k.into('paint').use(WORN_BOARD).map(sideMap(s));
    k.box(s * (W + 0.0155), Y0 + 0.076, MID, 0.01, 0.122, LEN + 0.012, { b: 0.003, div: 0.27 });
    k.box(s * (W + 0.0155), Y0 + 0.211, MID - 0.006, 0.01, 0.118, LEN + 0.0, { b: 0.003, div: 0.27, rx: 0.004 });
    k.map(null).into('solid');
    plank(s * (W + 0.0055), Y0 + 0.076, MID, 0.0098, 0.122, LEN + 0.012);
    plank(s * (W + 0.0055), Y0 + 0.211, MID - 0.006, 0.0098, 0.118, LEN, { rx: 0.004 });
    k.use(S.steel, 0x5c4a3d, { wear: 0.55 }).box(s * (W + 0.0225), Y0 + 0.14, -0.86, 0.004, 0.27, 0.035).bolt([s * (W + 0.0245), Y0 + 0.23, -0.86], [s, 0, 0], 0.007).bolt([s * (W + 0.0245), Y0 + 0.06, -0.86], [s, 0, 0], 0.007);
  }
  // Tailgate boards, strap hinges, hooks, and the rope that actually holds it shut.
  k.into('paint').use(WORN_BOARD).map(tailMap);
  k.box(0, Y0 + 0.078, ZR - 0.02, 2 * W + 0.02, 0.128, 0.011, { b: 0.003, div: 0.27 });
  k.box(0, Y0 + 0.219, ZR - 0.02, 2 * W + 0.016, 0.126, 0.011, { b: 0.003, div: 0.27, rz: 0.004 });
  k.map(null).into('solid');
  plank(0, Y0 + 0.078, ZR - 0.0085, 2 * W + 0.02, 0.128, 0.011);
  plank(0, Y0 + 0.219, ZR - 0.0085, 2 * W + 0.016, 0.126, 0.011, { rz: 0.004 });
  for (const s of SIDES) {
    k.use(S.steel, 0x54463b, { wear: 0.6 }).box(s * 0.53, Y0 + 0.12, ZR - 0.027, 0.034, 0.27, 0.004).cyl([s * 0.53 - 0.03, Y0 - 0.004, ZR - 0.03], [s * 0.53 + 0.03, Y0 - 0.004, ZR - 0.03], 0.0085, undefined, { seg: 8 });
    for (const y of [0.05, 0.11, 0.2]) k.bolt([s * 0.53, Y0 + y, ZR - 0.029], [0, 0, -1], 0.006);
    k.use(S.rope).tube([[s * (W + 0.05), Y0 + 0.25, ZR + 0.03], [s * (W + 0.052), Y0 + 0.262, ZR - 0.02], [s * (W - 0.03), Y0 + 0.268, ZR - 0.035], [s * (W - 0.1), Y0 + 0.25, ZR - 0.036]], 0.0065, { sides: 7 });
    k.tube([[s * (W - 0.035), Y0 + 0.268, ZR - 0.036], [s * (W - 0.045), Y0 + 0.2, ZR - 0.045], [s * (W - 0.03), Y0 + 0.13, ZR - 0.04]], 0.006, { sides: 6 });
    k.ball(s * (W - 0.035), Y0 + 0.266, ZR - 0.038, 0.014, 0.013, 0.012, { seg: 8 });
  }
  // Headboard.
  for (let i = 0; i < 3; i++) plank(0, Y0 + 0.062 + i * 0.125, ZF + 0.014, 2 * W + 0.04 - r.range(0, 0.02), 0.112, 0.02, { rz: r.range(-0.004, 0.004) });
  for (const x of [-0.6, 0, 0.6]) plank(x, Y0 + 0.21, ZF + 0.033, 0.05, 0.44, 0.022);
  plank(0, Y0 + 0.43, ZF + 0.022, 2 * W + 0.06, 0.05, 0.045);
}

function steelFloor(k: Kit, chrome: boolean) {
  k.use(S.chequer, chrome ? 0xd3d7db : undefined, { wear: chrome ? 0 : 0.06 }).box(0, Y0 - 0.0105, MID, 2 * W + 0.02, 0.021, LEN + 0.02, { b: 0.002, div: 0.2 });
  if (!chrome) return;
  k.use(S.rubber);
  for (let i = 0; i < 6; i++) k.box(-0.5 + i * 0.2, Y0 - 0.0008, MID, 0.022, 0.0036, LEN - 0.06, { b: 0.001 });
}

function steelSides(k: Kit, l: Loadout) {
  const chrome = l.bed === 3;
  const trim = chrome ? S.chrome : S.frame;
  for (const s of SIDES) {
    const x = s * (W + 0.012);
    k.into('paint').use(S.coat).map(sideMap(s));
    k.box(x + s * 0.0045, Y0 + 0.165, MID, 0.0095, 0.33, LEN + 0.01, { b: 0.002, div: 0.16 });
    k.map(plainMap).box(x - s * 0.0045, Y0 + 0.165, MID, 0.0085, 0.33, LEN + 0.01, { b: 0.002, div: 0.27 }).map(sideMap(s));
    // Pressed ribs either side of the lettering, plus a swage line.
    for (const z of [ZF - 0.06, ZF - 0.27, ZR + 0.27, ZR + 0.06]) k.box(x + s * 0.0125, Y0 + 0.165, z, 0.013, 0.27, 0.05, { b: 0.006, div: 0.1 });
    k.box(x + s * 0.011, Y0 + 0.022, MID, 0.012, 0.03, LEN, { b: 0.005, div: 0.3 });
    k.map(null).into('solid');
    k.use(trim).pipe([[s * (W + 0.02), Y0 + 0.345, ZF + 0.01], [s * (W + 0.02), Y0 + 0.345, ZR - 0.01]], chrome ? 0.021 : 0.017, { sides: 12, caps: true });
    k.use(trim).box(s * (W + 0.022), Y0 + 0.17, ZF + 0.005, 0.042, 0.37, 0.042, { b: 0.006 }).box(s * (W + 0.022), Y0 + 0.17, ZR - 0.004, 0.042, 0.37, 0.042, { b: 0.006 });
    // Rope hooks.
    k.use(chrome ? S.chrome : S.steel);
    for (const z of [ZF - 0.165, ZF - 0.52, ZR + 0.52, ZR + 0.165]) k.pipe([[x + s * 0.008, Y0 + 0.058, z], [x + s * 0.03, Y0 + 0.056, z], [x + s * 0.034, Y0 + 0.024, z], [x + s * 0.014, Y0 + 0.018, z]], 0.0046, { bend: 0.012, sides: 6, caps: true });
    if (chrome) {
      k.use(S.chrome).box(x + s * 0.0145, Y0 + 0.302, MID, 0.007, 0.012, LEN - 0.02, { b: 0.003 }).box(x + s * 0.016, Y0 + 0.046, MID, 0.007, 0.01, LEN - 0.02, { b: 0.003 });
      k.use(S.lens, 0xffd36a, { glow: GLOW.ledA }).box(x + s * 0.02, Y0 + 0.0, MID, 0.012, 0.012, LEN - 0.02, { b: 0.004, div: 0.2 });
      for (const z of [ZF + 0.005, ZR - 0.004]) k.use(S.gold).ball(s * (W + 0.022), Y0 + 0.385, z, 0.024, 0.024, 0.024, { seg: 14 }).use(S.chrome).lathe([s * (W + 0.022), Y0 + 0.352, z], [0, 1, 0], [[0.024, 0], [0.024, 0.006], [0.014, 0.014]], { seg: 14 });
    }
  }
}

function steelTail(k: Kit, l: Loadout) {
  const chrome = l.bed === 3, z = ZR - 0.016;
  k.into('paint').use(S.coat).map(plainMap).box(0, Y0 + 0.165, z + 0.0045, 2 * W - 0.015, 0.32, 0.0085, { b: 0.002, div: 0.27 });
  k.map(tailMap).box(0, Y0 + 0.165, z - 0.0045, 2 * W - 0.015, 0.32, 0.0095, { b: 0.002, div: 0.16 });
  for (const s of SIDES) k.box(s * 0.615, Y0 + 0.165, z - 0.011, 0.045, 0.26, 0.012, { b: 0.005, div: 0.1 });
  k.map(null).into('solid');
  k.use(chrome ? S.chrome : S.frame);
  k.pipe([[-W + 0.01, Y0 + 0.335, z], [W - 0.01, Y0 + 0.335, z]], chrome ? 0.0175 : 0.014, { sides: 12, caps: true });
  k.box(0, Y0 + 0.012, z - 0.008, 2 * W - 0.02, 0.022, 0.02);
  // Barrel hinges, over-centre latches and safety chains.
  k.use(chrome ? S.chrome : S.steel);
  for (const x of [-0.45, 0, 0.45]) k.cyl([x - 0.045, Y0 - 0.002, z - 0.016], [x + 0.045, Y0 - 0.002, z - 0.016], 0.0105, undefined, { seg: 10 }).box(x, Y0 + 0.022, z - 0.012, 0.07, 0.036, 0.005);
  for (const s of SIDES) {
    k.push(s * (W + 0.006), Y0 + 0.25, z - 0.026).box(0, 0, 0, 0.075, 0.026, 0.014).box(s * -0.022, 0, -0.012, 0.024, 0.05, 0.01, { rz: s * 0.4 }).cyl([s * 0.02, 0, -0.006], [s * 0.02, 0, -0.018], 0.011, undefined, { seg: 10 }).pop();
    const a: V3 = [s * (W - 0.05), Y0 + 0.315, z - 0.014], b: V3 = [s * (W + 0.03), Y0 + 0.13, z - 0.028];
    for (let i = 0; i < 7; i++) {
      const t = i / 6, dip = Math.sin(t * Math.PI) * 0.018;
      k.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - dip, a[2] + (b[2] - a[2]) * t - dip * 0.3, 0, i % 2 ? 1.3 : 0.15, s * 0.42).path(circle(1, 8).map(([x, y]) => new Vector3(x * 0.0085, y * 0.0165, 0)), 0.0026, { loop: true, sides: 4 }).pop();
    }
  }
  if (chrome) {
    // LED frame round the painted panel.
    k.use(S.lens, 0xffffff, { glow: GLOW.ledB });
    k.box(0, Y0 + 0.309, z - 0.0115, 2 * W - 0.15, 0.009, 0.007, { b: 0.002, div: 0.2 }).box(0, Y0 + 0.032, z - 0.0115, 2 * W - 0.15, 0.009, 0.007, { b: 0.002, div: 0.2 });
    for (const s of SIDES) k.box(s * 0.585, Y0 + 0.17, z - 0.0115, 0.009, 0.27, 0.007, { b: 0.002 });
  }
  // Stickers every motocarreiro collects.
  k.push(0, 0, z - 0.0098, 0, Math.PI).use(S.decal);
  k.push(0.5, Y0 + 0.068, 0, 0, 0, 0.07).card(rrect(0.115, 0.057, 0.006), decalRect('crew')).pop();
  k.push(-0.5, Y0 + 0.07, 0, 0, 0, -0.06).card(rrect(0.088, 0.058, 0.006), decalRect('local')).pop().pop();
}

function steelHead(k: Kit, l: Loadout) {
  const chrome = l.bed === 3, z = ZF + 0.013;
  k.into('paint').use(S.coat).map(headMap).box(0, Y0 + 0.17, z, 2 * W, 0.34, 0.018, { b: 0.003, div: 0.13 });
  for (const x of [-0.5, -0.25, 0.25, 0.5]) k.box(x, Y0 + 0.17, z + 0.012, 0.045, 0.28, 0.012, { b: 0.005 });
  k.map(null).into('solid').use(chrome ? S.chrome : S.frame);
  // Hoop that keeps cargo off the rider's back.
  const y = Y0 + 0.5;
  k.pipe([[-W + 0.02, Y0 + 0.3, z], [-W + 0.02, y, z], [W - 0.02, y, z], [W - 0.02, Y0 + 0.3, z]], 0.0155, { bend: 0.09, sides: 10 });
  k.pipe([[-W, Y0 + 0.348, z], [W, Y0 + 0.348, z]], 0.0135, { sides: 10 });
  for (const x of [-0.44, -0.22, 0, 0.22, 0.44]) k.cyl([x, Y0 + 0.345, z], [x, y, z], 0.0085, undefined, { seg: 8, open: true, b: 0 });
}

/** Stakes and slats above the rails: outside the cargo box and flared, for tall or wide loads. */
function rack(k: Kit, l: Loadout) {
  const x0 = uprightX(l), flare = l.canopy > 0 ? 0 : 0.05, top = 0.66;
  const zs = [ZF - 0.03, ZF - 0.42, MID, ZR + 0.42, ZR + 0.03];
  for (const s of SIDES) {
    const at = (y: number) => s * (x0 + flare * Math.max(0, (y - 0.3) / (top - 0.3)));
    for (const z of zs) {
      k.use(S.steel, 0x8e9399);
      // The top is enclosed by the yellow fitting on the same rigid post.
      k.pipe([[s * (W + 0.028), Y0 + 0.06, z], [s * (W + 0.034), Y0 + 0.3, z], [at(0.36), Y0 + 0.37, z], [at(top), Y0 + top, z]], 0.0145, { bend: 0.03, sides: 8, caps: 'start' });
      k.use(S.coat, 0xffc21c).lathe([at(top), Y0 + top - 0.01, z], [0, 1, 0], [[0.0165, 0], [0.0185, 0.004], [0.0185, 0.024], [0.012, 0.032], [0, 0.033]], { seg: 10 });
    }
    const slats: readonly (readonly [number, number])[] = [[0.435, 0xc98f4e], [0.525, 0xb97f43], [0.615, 0xc98f4e]];
    for (const [y, c] of slats) {
      const x = at(y) + s * 0.022;
      k.use({ ...S.wood, r: 0.42 }, c).box(x, Y0 + y, MID, 0.018, 0.064, LEN + 0.05, { b: 0.005 });
      k.use(S.steel);
      for (const z of zs) k.lathe([x + s * 0.009, Y0 + y, z], [s, 0, 0], [[0.0105, 0], [0.0085, 0.004], [0, 0.0055]], { seg: 8, crease: 1.2 });
    }
  }
}

function lights(k: Kit, l: Loadout) {
  // The festival bed grows a step: its lamps ride on the outer edge, clear of the tread plate.
  const t = l.bed, z = ZR - (l.bed === 3 ? 0.1 : 0.03);
  const back = (x: number, y: number, dz = 0) => k.push(x, y, z - dz, 0, Math.PI);
  // Rear crossmember carrying lamps, hazard tape and plate.
  k.use(t === 3 ? S.chrome : S.frame, undefined, { wear: t === 0 ? 0.32 : 0 }).box(0, 0.6, z + (t === 3 ? 0.05 : 0.016), 1.38, 0.082, t === 3 ? 0.1 : 0.032, { b: 0.006, div: 0.25 });
  for (const s of SIDES) back(s * 0.2, 0.6, 0.0006).use(S.decal).card(rrect(0.37, 0.034, 0.002), decalRect('arrows')).pop();
  const lamp = (x: number, r: number, glow: number, color: number, dome = 0.5) => {
    back(x, 0.6);
    k.use(t === 3 ? S.chrome : S.gloss, undefined, { wear: t === 0 ? 0.3 : 0 }).lathe([0, 0, 0], [0, 0, 1], [[r * 1.18, 0], [r * 1.2, 0.012], [r * 1.08, 0.018], [r, 0.014]], { seg: 22, crease: 0.8 });
    k.use(S.lens, color, { glow }).lathe([0, 0, 0.012], [0, 0, 1], [[r, 0], [r * 0.82, r * 0.3 * dome * 2], [r * 0.4, r * 0.42 * dome * 2], [0, r * 0.45 * dome * 2]], { seg: 22, crease: 1.4 });
    k.use(S.lens, color, { glow }).lathe([0, 0, 0.012 + r * 0.38 * dome * 2], [0, 0, 1], [[r * 0.5, 0], [r * 0.44, 0.003], [r * 0.38, 0.002]], { seg: 18 }).pop();
  };
  for (const s of SIDES) {
    const ind = s > 0 ? GLOW.indL : GLOW.indR;
    if (t === 0) {
      lamp(s * 0.585, 0.036, GLOW.tail, 0xc41a18);
      lamp(s * 0.495, 0.021, ind, 0xe07b18);
      if (s < 0) lamp(-0.43, 0.018, GLOW.reverse, 0xe9e6da);
    } else if (t < 3) {
      back(s * 0.53, 0.6).use(S.gloss).plate(rrect(0.27, 0.08, 0.02), 0.02, { b: 0.006 });
      const m = -s;
      for (const [x, w, g, c] of [[m * 0.07, 0.104, GLOW.tail, 0xc91a1c], [m * -0.021, 0.066, ind, 0xf08a1c], [m * -0.088, 0.058, GLOW.reverse, 0xf2f1ea]] as const) {
        k.use(S.lens, c, { glow: g }).push(x, 0, 0.012).plate(rrect(w, 0.058, 0.014), 0.012, { b: 0.005 });
        for (let i = -1; i <= 1; i++) k.box(0, i * 0.016, 0.0065, w * 0.84, 0.004, 0.002, { b: 0.0008 });
        k.pop();
      }
      k.pop();
    } else {
      lamp(s * 0.612, 0.036, GLOW.tail, 0xd31a1c);
      lamp(s * 0.518, 0.036, ind, 0xff951f);
      lamp(s * 0.424, 0.036, GLOW.tail, 0xd31a1c);
      lamp(s * 0.345, 0.024, GLOW.reverse, 0xf5f4ee);
    }
  }
  // Plate, its lamp and bracket.
  k.use(S.frame);
  for (const s of SIDES) k.box(s * 0.12, 0.535, z + 0.0, 0.022, 0.09, 0.006);
  k.use(t === 3 ? S.chrome : S.gloss).box(0, 0.571, z - 0.016, 0.07, 0.014, 0.024, { b: 0.004 }).use(S.lens, 0xfff3d8, { glow: GLOW.dial }).box(0, 0.5625, z - 0.018, 0.05, 0.004, 0.014);
  const pz = PLATE_PIN[2] - (t === 3 ? 0.042 : 0);
  k.on(B.plate).push(0, PLATE_PIN[1] - 0.045, pz, 0, Math.PI);
  k.use(S.alu, undefined, { wear: t === 0 ? 0.25 : 0 }).plate(rrect(0.35, 0.128, 0.01), 0.003).use(S.decal).card(rrect(0.342, 0.12, 0.008), decalRect('plate'), 0.0018).pop();
  k.use(S.steel).bolt([PLATE_PIN[0], PLATE_PIN[1], pz - 0.0015], [0, 0, -1], 0.0068).on(B.body).bolt([-PLATE_PIN[0], PLATE_PIN[1], pz - 0.0015], [0, 0, -1], 0.0068);
}

function bumper(k: Kit, l: Loadout) {
  const t = l.bed;
  k.use(t === 3 ? S.chrome : t === 0 ? S.steel : S.frame, t === 0 ? 0x7f6a58 : undefined, { wear: t === 0 ? 0.68 : 0 });
  const r = t === 3 ? 0.021 : 0.0165, x = 0.36, y = 0.425, z = ZR - (t === 3 ? 0.125 : 0.085);
  const lift = t === 0 ? 0.018 : 0;
  k.pipe([[x - 0.02, 0.575, ZR + 0.04], [x, 0.54, z + 0.02], [x, y + lift, z], [-x, y, z], [-x, 0.54, z + 0.02], [-x + 0.02, 0.575, ZR + 0.04]], r, { bend: 0.055, sides: 10 });
  if (t === 3) {
    k.pipe([[x - 0.09, y - 0.052, z + 0.012], [-x + 0.09, y - 0.052, z + 0.012]], 0.012, { sides: 10 });
    for (const s of SIDES) k.cyl([s * 0.24, y, z], [s * 0.24, y - 0.052, z + 0.012], 0.009, undefined, { seg: 8 });
    // Step plate and tow ball.
    k.use(S.chequer, 0xd3d7db).box(0, 0.6455, ZR - 0.058, 1.3, 0.009, 0.076, { b: 0.003 });
    k.use(S.gold).ball(0, y + 0.012, z - 0.04, 0.021, 0.021, 0.021, { seg: 14 }).cyl([0, y, z - 0.01], [0, y - 0.002, z - 0.042], 0.012, undefined, { seg: 10 });
  } else if (t > 0) {
    k.use(S.steel).tube([[-0.02, y, z - 0.014], [-0.02, y - 0.03, z - 0.045], [0.0, y - 0.045, z - 0.052], [0.02, y - 0.03, z - 0.045], [0.02, y, z - 0.014]], 0.006, { sides: 7 });
  }
}

export const BED_PARTS: readonly Part[] = [
  {
    id: 'bed', key: (l) => `${l.bed}`,
    build(k, l) {
      k.on(B.body);
      if (l.bed === 0) return wooden(k);
      steelFloor(k, l.bed === 3);
      steelSides(k, l);
      steelTail(k, l);
      steelHead(k, l);
    },
  },
  { id: 'rack', key: (l) => `${l.bed === 2}|${l.canopy > 0}`, build: (k, l) => { if (l.bed === 2) rack(k.on(B.body), l); } },
  { id: 'rearLights', noShadow: true, key: (l) => `${l.bed}`, build: (k, l) => lights(k.on(B.body), l) },
  { id: 'bumper', key: (l) => `${l.bed}`, build: (k, l) => bumper(k.on(B.body), l) },
];

