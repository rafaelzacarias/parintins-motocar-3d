/**
 * The driver's hair, in the head's frame. The scalp is a shell between the crown and a hairline; whatever is long hangs from
 * the head, rests on the back and streams behind with speed (SOFT.hair in shader.ts).
 *
 * Every style has to work three ways: free, under a cap or straw hat, and as what a helmet leaves in sight.
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep as ss } from '../../core/math';
import type { DriverLook } from '../look';
import { type Kit, S, SOFT, type V3 } from './kit';
import { CY, CZ, EDGE, SIZE, skull } from './riderHead';
import { J } from './riderPose';

const RAD = Math.PI / 180, TAU = Math.PI * 2;

export type Keys = readonly (readonly [number, number])[];
/** Straight lines between [x, y] pairs. */
export function key(x: number, ks: Keys): number {
  let i = 1;
  while (i < ks.length - 1 && ks[i][0] < x) i++;
  const [a, b] = [ks[i - 1], ks[i]];
  return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0])));
}
/** Signed azimuth in degrees, -180..180. */
export const deg = (a: number) => { const d = a / RAD; return d > 180 ? d - 360 : d; };

/** Hairlines, as in the portraits (ui/driver.ts): |azimuth| to the angle from the crown, both in degrees. */
const NAPE: Keys = [[97, 88], [108, 88], [126, 112], [148, 124], [180, 127]];
const SHORT: Keys = [[0, 53], [28, 55], [50, 61], [68, 73], [82, 91], [90, 98], ...NAPE];
const SLEEK: Keys = [[0, 44], [28, 48], [48, 58], [64, 73], [80, 92], [90, 98], ...NAPE];
/** Two curtains, open in the middle. */
const CURTAIN: Keys = [[0, 26], [12, 40], [30, 60], [46, 84], [58, 112], [70, 128], [110, 130], [180, 131]];
const BOB: Keys = [[0, 71], [28, 71], [46, 74], [55, 100], [66, 121], [80, 128], [110, 130], [180, 131]];
/** Where a cap or a straw hat sits. */
export const RIM: Keys = [[0, 65], [50, 70], [90, 81], [130, 89], [180, 93]];

interface Shell {
  line: Keys;
  /** Thickness over the skull at `d` degrees from the front and `w` = 0 crown .. 1 hairline. */
  t(d: number, w: number): number;
  rows?: number;
  cols?: number;
  hang?: number;
  /** Strokes of light: from and to which azimuth, and how far down between crown and hairline. */
  shine?: readonly (readonly [number, number, number])[];
}

export type Cover = 'helmet' | 'hat' | null;

function shell(k: Kit, o: Shell, color: number, cover: Cover) {
  const C = o.cols ?? 40, R = o.rows ?? 9, rings: THREE.Vector3[][] = [];
  // The last row is a narrow one, in ink.
  for (let i = 0; i <= R + 1; i++) rings.push(Array.from({ length: C }, (_, j) => {
    const a = (j / C) * TAU, d = deg(a), w = i < R ? (i / (R - 1)) * 0.95 : 1, lip = i > R;
    const p = Math.max(1.5, key(Math.abs(d), o.line) * w ** 0.92 + (lip ? 0.8 : 0));
    let t = lip ? -0.007 : o.t(d, w);
    // Pressed flat by a hat, free again below its rim.
    if (cover) t = lip ? t : lerp(Math.min(t, 0.005), t, ss(-2, 14, p - key(Math.abs(d), RIM)));
    return skull(a, p * RAD, t, lip ? 0 : o.hang);
  }));
  k.use(S.cloth, color).loft(rings.slice(0, R), { cap0: true });
  // Under hair that hangs free one sees its inside: only the edge itself is ink there.
  if (o.hang) k.use(S.cloth, EDGE).loft(rings.slice(R - 1, R + 1)).use(S.cloth, low(color)).loft(rings.slice(R));
  else k.use(S.cloth, EDGE).loft(rings.slice(R - 1));
  if (!cover) for (const [d0, d1, w] of o.shine ?? []) k.use(S.cloth, lit(color)).tube(Array.from({ length: 6 }, (_, i) => {
    const d = lerp(d0, d1, i / 5), v = skull(d * RAD, key(Math.abs(d), o.line) * w ** 0.92 * RAD, o.t(d, w) - 0.0005);
    return [v.x, v.y, v.z] as V3;
  }), (t) => 0.004 * Math.sin(Math.PI * (0.12 + t * 0.76)), { sides: 5, seg: 8, caps: true });
}

/** The strip of hair a helmet leaves in sight above the neck. */
function nape(k: Kit, color: number, line: Keys, t: number) {
  const rows = 4, cols = 18;
  k.use(S.cloth, color).loft(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => {
    const d = 100 + (j / cols) * 160, end = key(d > 180 ? 360 - d : d, line) + 14;
    return skull(d * RAD, lerp(84, end, Math.min(1, i / (rows - 1))) * RAD + (i === rows ? 0.02 : 0), i === rows ? -0.006 : t);
  })), { open: true, flip: true });
}

/** Loose hair: held by the head at the top, by the back further down. `Y` is the height of the neck in the body's frame. */
function loose(k: Kit, Y: number, root: number, tip: number) {
  k.skin((p) => [J.head, J.chest, ss(Y + 0.03, Y - 0.16, p.y)]).soft(SOFT.hair, (p) => clamp((Y + (root * SIZE.f) - p.y) / ((root - tip) * SIZE.f)) ** 1.6);
}
const fixed = (k: Kit) => k.skin(null).on(J.head).soft(SOFT.none);

/** On the side away from the light. */
const low = (c: number) => new THREE.Color(c).multiplyScalar(0.5).getHex();
/** Where the light catches it: a touch over the base tone, whatever that is. */
const lit = (c: number) => { const l = new THREE.Color(c); return l.setRGB(Math.min(1, l.r * 1.5 + 0.006), Math.min(1, l.g * 1.5 + 0.005), Math.min(1, l.b * 1.5 + 0.0045)).getHex(); };

const curls = (k: Kit, color: number, list: readonly (readonly [d: number, p: number, t: number, r: number])[]) => {
  list.forEach(([d, p, t, r], i) => {
    const q = skull(d * RAD, p * RAD, t);
    k.use(S.cloth, i % 3 ? color : lit(color)).ball(q.x, q.y, q.z, r, r, r, { seg: 6, rows: 4 });
  });
};

function mane(k: Kit, color: number, Y: number, her: boolean) {
  // Height, half width, depth behind and ahead of a centre that moves back to clear the shoulders.
  const M: readonly (readonly [number, number, number, number, number])[] = [
    [0.035, 0.093, 0.1, 0.0, 0.004], [-0.005, 0.1, 0.1, 0.012, -0.004], [-0.045, 0.104, 0.09, 0.012, -0.012], [-0.085, 0.108, 0.072, 0.012, -0.026], [-0.12, 0.111, 0.054, 0.012, -0.042],
    [-0.155, 0.111, 0.041, 0.012, -0.056], [-0.19, 0.107, 0.033, 0.01, -0.066], [-0.225, 0.099, 0.027, 0.01, -0.073], [-0.26, 0.084, 0.021, 0.008, -0.078], [-0.29, 0.06, 0.013, 0.005, -0.08],
  ];
  const n = her ? M.length : M.length - 2, C = 22;
  loose(k, Y, 0.06, M[n - 1][0] + CY);
  k.use(S.cloth, color).loft(M.slice(0, n).map(([y, w, b, f, z], i) => Array.from({ length: C }, (_, j) => {
    const a = (j / C) * TAU, c = Math.cos(a), s = Math.sin(a), wave = 1 + 0.05 * Math.sin(a * 6 + y * 30) * ss(0.02, -0.1, y);
    // The ends are cut by nobody in particular.
    const end = i === n - 1 ? 0.018 * Math.sin(a * 5) : 0;
    return new THREE.Vector3(s * w * wave, CY + y + end, CZ + z + (c < 0 ? c * b * wave : c * f));
  })), { cap1: true });
  // A few locks in a lighter tone break up the surface.
  for (const [x, len] of [[-0.05, 0.9], [0.0, 1], [0.052, 0.88]] as const) {
    const pts = M.slice(1, n).filter((_, i) => i % 2 === 0 || i === n - 2).map(([y, w, b, , z]) => {
      const u = x / 0.09;
      return [u * w * 0.94, CY + y * len, CZ + z - Math.sqrt(1 - u * u) * b - 0.001] as V3;
    });
    k.use(S.cloth, lit(color)).tube(pts, (t) => 0.0062 * Math.sin(Math.PI * (0.08 + t * 0.9)), { sides: 5, seg: 12 });
  }
  fixed(k);
}

/** High and a little to one side, where it shows from the front as well; low when there is a hat. */
function tail(k: Kit, color: number, tie: number, Y: number, high: boolean) {
  const [x, y, z, up] = high ? [0.03, 0.058, -0.082, 0.03] : [0, -0.07, -0.078, -0.012], drop = high ? 0.2 : 0.17;
  k.use(S.cloth, tie).tube([[x, CY + y - up * 0.1, CZ + z + 0.008], [x * 1.15, CY + y + up * 0.35, CZ + z - 0.012]], 0.0175, { sides: 10, seg: 1, caps: true });
  const pts: V3[] = [[0, 0, -0.004], [0.012, up, -0.03], [0.026, up * 0.7 - 0.02, -0.052], [0.03, -drop * 0.35, -0.06], [0.026, -drop * 0.7, -0.054], [0.012, -drop, -0.044]].map(([a, b, c]) => [x + a * (high ? 1 : 0.2), CY + y + b, CZ + z + c]);
  loose(k, Y, CY + y, CY + y - drop);
  k.use(S.cloth, color).tube(pts, (t) => 0.0125 + 0.0205 * Math.sin(Math.PI * Math.min(1, t * 1.02) ** 0.62) * (1 - t * 0.25) - 0.0115 * ss(0.75, 1, t), { sides: 9, seg: 13, caps: true });
  k.use(S.cloth, lit(color)).tube(pts.slice(1, 5).map(([a, b, c], i) => [a + 0.012 - i * 0.002, b, c - 0.02 + i * 0.002]), (t) => 0.006 * Math.sin(Math.PI * (0.06 + t * 0.9)), { sides: 5, seg: 8 });
  fixed(k);
}

function braids(k: Kit, color: number, tie: number, Y: number) {
  for (const s of [1, -1]) {
    // From behind the ears over the front of the shoulders.
    const pts: V3[] = [[0.078, -0.02, -0.03], [0.094, -0.052, -0.006], [0.103, -0.088, 0.02], [0.105, -0.125, 0.036], [0.103, -0.162, 0.04], [0.1, -0.196, 0.038]].map(([x, y, z]) => [s * x, CY + y, CZ + z]);
    loose(k, Y, 0.1, CY - 0.28);
    // Six beads, like those in the portrait.
    k.use(S.cloth, color).tube(pts, (t) => (0.0205 - t * 0.004) * (0.62 + 0.4 * Math.abs(Math.sin(t * 6 * Math.PI))), { sides: 7, seg: 24, caps: true });
    const e = pts[pts.length - 1];
    k.use(S.cloth, tie).ball(e[0], e[1] - 0.004, e[2], 0.0165, 0.0095, 0.0165, { seg: 8 });
    k.use(S.cloth, color).tube([[e[0], e[1] - 0.008, e[2]], [e[0] - s * 0.002, e[1] - 0.026, e[2]], [e[0] - s * 0.004, e[1] - 0.044, e[2] - 0.003]], (t) => 0.0125 * (1 - t * 0.75), { sides: 6, seg: 3, caps: true });
    fixed(k);
  }
}

function bun(k: Kit, color: number, tie: number, high: boolean) {
  const c: V3 = high ? [0, CY + 0.121, CZ - 0.034] : [0, CY - 0.058, CZ - 0.108], up: V3 = high ? [0, 0.93, -0.36] : [0, -0.25, -1];
  k.use(S.cloth, tie).lathe([c[0], c[1] - up[1] * 0.022, c[2] - up[2] * 0.022], up, [[0.0285, -0.007], [0.033, 0], [0.0285, 0.008]], { seg: 14, crease: 1.4 });
  k.use(S.cloth, color).ball(c[0], c[1], c[2], 0.0405, 0.038, 0.039, { seg: 14, rows: 8 });
  const swirl = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8, a = 0.4 + t * TAU * 0.7, r = 0.0325 * (1 - t * 0.55);
    const v = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...up).normalize()));
    return [c[0] + v.x + up[0] * (0.018 + t * 0.018), c[1] + v.y + up[1] * (0.018 + t * 0.018), c[2] + v.z + up[2] * (0.018 + t * 0.018)] as V3;
  });
  k.use(S.cloth, lit(color)).tube(swirl, (t) => 0.0045 * Math.sin(Math.PI * (0.1 + t * 0.8)), { sides: 5, seg: 12, caps: true });
}

const SLEEK_T = (_d: number, w: number) => 0.0135 + 0.005 * ss(0.5, 0.15, w) - 0.007 * ss(0.7, 1, w);
/** Parted a little to the left, or down the middle for braids. */
const parted = (at: number) => (d: number, w: number) => SLEEK_T(d, w) - 0.0075 * Math.exp(-(((d - at * w) / 8) ** 2)) * ss(0.02, 0.3, w) * (Math.abs(d) < 90 ? 1 : 0);

/** Evenly spread spots over the scalp, down to the hairline. */
const spread = (n: number, line: Keys, from = 0): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p = Math.acos(1 - (i + 0.5) * (1.66 / n)) / RAD, d = ((i * 137.508) % 360) - 180;
    if (p >= from && p <= key(Math.abs(d), line) - 2) out.push([d, p]);
  }
  return out;
};

/** Room a head band needs over each style. */
export const PAD: Record<DriverLook['hair'], number> = { curto: 0.016, raspado: 0.008, cacheado: 0.026, black: 0.02, chanel: 0.026, liso: 0.022, rabo: 0.018, trancas: 0.018, coque: 0.018, careca: 0.005 };

/** `tie` colours whatever holds the hair together. */
export function hair(k: Kit, l: DriverLook, color: number, tie: number, Y: number, cover: Cover) {
  const helmet = cover === 'helmet', her = l.sex === 'f', high = !cover;
  const cap = (o: Shell) => shell(k, o, color, cover);
  switch (l.hair) {
    case 'careca': return;
    case 'raspado':
      if (helmet) nape(k, color, SHORT, 0.0025);
      else cap({ line: SHORT, t: (_d, w) => 0.0064 - 0.003 * w });
      break;
    case 'curto':
      if (helmet) {
        k.use(S.cloth, color);
        for (let i = 0; i < 11; i++) {
          const a = Math.PI + (i - 5) * 0.2, x = Math.sin(a) * 0.082, z = Math.cos(a) * 0.09 + 0.004;
          k.tube([[x, CY - 0.042, z], [x * 1.05, CY - 0.075, z * 1.04 - 0.002], [x * 1.06 + 0.004 * ((i % 3) - 1), CY - 0.102 - (i % 2) * 0.007, z * 1.05 - 0.007]], (t) => 0.0125 * (1 - t * 0.8), { sides: 5, seg: 3, caps: true });
        }
      } else {
        // Combed up and over to one side.
        cap({
          line: SHORT, shine: [[34, -30, 0.62], [14, -26, 0.4]], t: (d, w) => {
            const side = ss(48, 84, Math.abs(d)) * ss(0.45, 0.9, w), quiff = 0.012 * Math.exp(-(((d + 14) / 40) ** 2)) * ss(0.25, 0.7, w) * (1 - 0.75 * ss(0.85, 1, w));
            return lerp(lerp(0.024, 0.01, ss(0.65, 1, w)), 0.006, side) + quiff + 0.0025 * Math.cos((d + 14) * 0.12) * ss(0.3, 0.6, w) * (1 - side);
          },
        });
      }
      break;
    case 'cacheado':
      if (helmet) curls(k, color, Array.from({ length: 26 }, (_, i) => [92 + (i / 25) * 176 + (i % 2) * 3, 110 + (i % 2) * 15 + (i % 3) * 2, 0.012, 0.0195] as const));
      else {
        cap({ line: SLEEK, t: (_d, w) => 0.017 * (1 - 0.4 * ss(0.8, 1, w)) });
        curls(k, color, spread(52, SLEEK).filter(([d, p]) => !cover || p > key(Math.abs(d), RIM) + 3).map(([d, p], i) => [d, p, 0.016 + (i % 4) * 0.0015, 0.0245] as const));
      }
      break;
    case 'black':
      if (helmet) curls(k, color, [...Array.from({ length: 13 }, (_, i) => [86 + (i / 12) * 188, 106, 0.017, 0.0305] as const), ...Array.from({ length: 9 }, (_, i) => [116 + (i / 8) * 128, 125, 0.012, 0.027] as const)]);
      else cap({
        line: SLEEK, rows: 11, cols: 44, shine: [[50, 8, 0.5]], t: (d, w) => {
          const puff = lerp(0.066, 0.05, ss(0.5, 1, w)) * (1 - 0.3 * ss(0.9, 1, w)) * (0.72 + 0.28 * ss(20, 75, Math.abs(d) + 40 * (1 - w)));
          return puff + 0.004 * Math.sin(d * 0.42 + Math.sin(w * 14) * 2) * Math.sin(w * 26 + d * 0.13) * ss(0, 0.15, w);
        },
      });
      break;
    case 'chanel':
      cap({ line: BOB, rows: 11, hang: helmet ? 0.103 : 0.11, shine: [[34, 2, 0.45]], t: (d, w) => 0.0155 + 0.004 * ss(0.4, 0.1, w) + 0.002 * Math.sin(d * 0.35) * ss(0.5, 0.95, w) - 0.003 * ss(0.85, 1, w) * (Math.abs(d) < 46 ? 1 : 0) });
      break;
    case 'liso':
      if (!helmet) cap({ line: CURTAIN, rows: 11, hang: 0.106, shine: [[64, 30, 0.42], [-34, -56, 0.42]], t: parted(0) });
      mane(k, color, Y, her);
      break;
    case 'rabo':
      if (helmet) nape(k, color, SLEEK, 0.007);
      else cap({ line: SLEEK, shine: [[40, 6, 0.55], [-20, -44, 0.55]], t: SLEEK_T });
      tail(k, color, tie, Y, high);
      break;
    case 'trancas':
      if (helmet) nape(k, color, SLEEK, 0.007);
      else cap({ line: SLEEK, shine: [[46, 20, 0.55]], t: parted(0) });
      braids(k, color, tie, Y);
      break;
    case 'coque':
      if (helmet) nape(k, color, SLEEK, 0.007);
      else cap({ line: SLEEK, shine: [[40, 6, 0.55], [-20, -44, 0.55]], t: SLEEK_T });
      bun(k, color, tie, high);
      break;
  }
  // Sideburns below the helmet padding.
  if (helmet && !her && l.hair !== 'chanel') for (const s of [1, -1]) k.use(S.cloth, color).ball(s * 0.0835, CY - 0.024, 0.034, 0.006, 0.024, 0.012, { seg: 8 });
}
