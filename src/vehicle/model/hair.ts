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
import { CY, CZ, skull } from './riderHead';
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

/** Hairlines: |azimuth| to the angle from the crown, both in degrees. */
const SHORT: Keys = [[0, 47], [25, 48], [44, 54], [60, 64], [72, 83], [81, 103], [88, 103], [96, 82], [108, 86], [124, 111], [142, 126], [180, 131]];
const SLEEK: Keys = [[0, 44], [28, 46], [48, 55], [64, 74], [76, 94], [90, 90], [102, 88], [122, 112], [180, 129]];
const BOB: Keys = [[0, 66], [28, 67], [41, 72], [52, 100], [63, 121], [80, 127], [110, 129], [180, 131]];
/** Where a cap or a straw hat sits. */
export const RIM: Keys = [[0, 58], [60, 66], [90, 74], [130, 83], [180, 87]];

interface Shell {
  line: Keys;
  /** Thickness over the skull at `d` degrees from the front and `w` = 0 crown .. 1 hairline. */
  t(d: number, w: number): number;
  rows?: number;
  cols?: number;
  hang?: number;
}

export type Cover = 'helmet' | 'hat' | null;

function shell(k: Kit, o: Shell, color: number, cover: Cover) {
  const C = o.cols ?? 40, R = o.rows ?? 9, rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= R + 1; i++) rings.push(Array.from({ length: C }, (_, j) => {
    const a = (j / C) * TAU, d = deg(a), w = Math.min(1, i / R), lip = i > R;
    const p = Math.max(1.5, key(Math.abs(d), o.line) * w ** 0.92 + (lip ? 0.8 : 0));
    let t = lip ? -0.007 : o.t(d, w);
    // Pressed flat by a hat, free again below its rim.
    if (cover) t = lip ? t : lerp(Math.min(t, 0.005), t, ss(-2, 14, p - key(Math.abs(d), RIM)));
    return skull(a, p * RAD, t, lip ? 0 : o.hang);
  }));
  k.use(S.cloth, color).loft(rings, { cap0: true });
}

/** The strip of hair a helmet leaves in sight above the neck. */
function nape(k: Kit, color: number, line: Keys, t: number) {
  const rows = 4, cols = 18;
  k.use(S.cloth, color).loft(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => {
    const d = 100 + (j / cols) * 160, end = key(d > 180 ? 360 - d : d, line);
    return skull(d * RAD, lerp(84, end, Math.min(1, i / (rows - 1))) * RAD + (i === rows ? 0.02 : 0), i === rows ? -0.006 : t);
  })), { open: true, flip: true });
}

/** Loose hair: held by the head at the top, by the back further down. `Y` is the height of the neck in the body's frame. */
function loose(k: Kit, Y: number, root: number, tip: number) {
  k.skin((p) => [J.head, J.chest, ss(Y + 0.03, Y - 0.16, p.y)]).soft(SOFT.hair, (p) => clamp((Y + root - p.y) / (root - tip)) ** 1.6);
}
const fixed = (k: Kit) => k.skin(null).on(J.head).soft(SOFT.none);

const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
/** Where the light catches it: a touch over the base tone, whatever that is. */
const lit = (c: number) => { const l = new THREE.Color(c); return l.setRGB(Math.min(1, l.r * 1.5 + 0.006), Math.min(1, l.g * 1.5 + 0.005), Math.min(1, l.b * 1.5 + 0.0045)).getHex(); };

const curls = (k: Kit, color: number, list: readonly (readonly [d: number, p: number, t: number, r: number])[]) => {
  list.forEach(([d, p, t, r], i) => {
    const q = skull(d * RAD, p * RAD, t);
    k.use(S.cloth, i % 3 ? color : lit(color)).ball(q.x, q.y, q.z, r, r, r, { seg: 6, rows: 4 });
  });
};

/** Locks swept up and over from the forehead. */
function quiff(k: Kit, color: number) {
  for (let i = 0; i < 9; i++) {
    const d = -34 + i * 8.6, back = 0.55 + 0.45 * Math.cos((d - 4) * 0.045), at = (p: number, t: number, turn: number) => { const v = skull((d + turn) * RAD, p * RAD, t); return [v.x, v.y, v.z] as V3; };
    k.use(S.cloth, i % 3 === 1 ? lit(color) : color).tube([at(47, 0.001, 0), at(43, 0.019 * back + 0.006, 3), at(33, 0.031 * back + 0.006, 9), at(18, 0.027 * back + 0.006, 17), at(8, 0.014, 26)], (t) => 0.0135 * Math.sin(Math.PI * (0.16 + t * 0.78)) ** 0.8, { sides: 6, seg: 7, caps: true });
  }
}

function mane(k: Kit, color: number, Y: number, her: boolean) {
  // Height, half width, depth behind and ahead of a centre that moves back to clear the shoulders.
  const M: readonly (readonly [number, number, number, number, number])[] = [
    [0.045, 0.086, 0.098, 0.0, 0.006], [0.0, 0.0935, 0.1, 0.012, -0.002], [-0.045, 0.0955, 0.088, 0.012, -0.014], [-0.09, 0.0955, 0.066, 0.014, -0.034], [-0.135, 0.096, 0.047, 0.016, -0.056],
    [-0.185, 0.096, 0.035, 0.016, -0.075], [-0.24, 0.093, 0.029, 0.014, -0.089], [-0.295, 0.086, 0.025, 0.012, -0.098], [-0.35, 0.073, 0.02, 0.01, -0.104], [-0.395, 0.052, 0.012, 0.006, -0.107],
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
  for (const [x, len] of [[-0.055, 0.9], [-0.018, 1], [0.026, 0.94], [0.062, 0.86]] as const) {
    const pts = M.slice(1, n).filter((_, i) => i % 2 === 0 || i === n - 2).map(([y, w, b, , z]) => {
      const u = x / 0.09;
      return [u * w * 0.94, CY + y * len, CZ + z - Math.sqrt(1 - u * u) * b - 0.001] as V3;
    });
    k.use(S.cloth, lit(color)).tube(pts, (t) => 0.0062 * Math.sin(Math.PI * (0.08 + t * 0.9)), { sides: 5, seg: 12 });
  }
  fixed(k);
}

function tail(k: Kit, color: number, tie: number, Y: number, high: boolean) {
  const [y, z, up] = high ? [0.045, -0.088, 0.03] : [-0.068, -0.06, -0.012];
  k.use(S.cloth, tie).tube([[0, CY + y - up * 0.1, CZ + z + 0.008], [0, CY + y + up * 0.35, CZ + z - 0.012]], 0.0175, { sides: 10, seg: 1, caps: true });
  const drop = high ? 0.27 : 0.25;
  const pts: V3[] = [[0, 0, -0.004], [0, up, -0.032], [0.003, up * 0.7 - 0.02, -0.056], [-0.003, -drop * 0.35, -0.066], [0.004, -drop * 0.7, -0.062], [0, -drop, -0.052]].map(([a, b, c]) => [a, CY + y + b, CZ + z + c]);
  loose(k, Y, CY + y, CY + y - drop);
  k.use(S.cloth, color).tube(pts, (t) => 0.0125 + 0.019 * Math.sin(Math.PI * Math.min(1, t * 1.02) ** 0.62) * (1 - t * 0.25) - 0.0115 * ss(0.75, 1, t), { sides: 9, seg: 15, caps: true });
  k.use(S.cloth, lit(color)).tube(pts.slice(1, 5).map(([a, b, c], i) => [a + 0.012 - i * 0.002, b, c - 0.0185 + i * 0.002]), (t) => 0.0068 * Math.sin(Math.PI * (0.06 + t * 0.9)), { sides: 5, seg: 9 });
  fixed(k);
}

function braids(k: Kit, color: number, tie: number, Y: number) {
  for (const s of [1, -1]) {
    // From behind the ears over the front of the shoulders.
    const pts: V3[] = [[0.07, -0.035, -0.04], [0.088, -0.075, -0.012], [0.098, -0.125, 0.03], [0.095, -0.185, 0.06], [0.086, -0.245, 0.068], [0.078, -0.3, 0.066]].map(([x, y, z]) => [s * x, CY + y, CZ + z]);
    loose(k, Y, 0.1, CY - 0.4);
    k.use(S.cloth, color).tube(pts, (t) => (0.0175 - t * 0.005) * (0.76 + 0.26 * Math.abs(Math.sin(t * 7.5 * Math.PI))), { sides: 6, seg: 27, caps: true });
    const e = pts[pts.length - 1];
    k.use(S.cloth, tie).ball(e[0], e[1], e[2], 0.0165, 0.0115, 0.0165, { seg: 8 });
    k.use(S.cloth, color).tube([[e[0], e[1] - 0.004, e[2]], [e[0] - s * 0.002, e[1] - 0.028, e[2]], [e[0] - s * 0.004, e[1] - 0.054, e[2] - 0.003]], (t) => 0.0115 * (1 - t * 0.8), { sides: 6, seg: 4, caps: true });
    fixed(k);
  }
}

function bun(k: Kit, color: number, tie: number, high: boolean) {
  const c: V3 = high ? [0, CY + 0.112, CZ - 0.058] : [0, CY - 0.056, CZ - 0.103], up: V3 = high ? [0, 0.82, -0.57] : [0, -0.25, -1];
  k.use(S.cloth, tie).lathe([c[0], c[1] - up[1] * 0.022, c[2] - up[2] * 0.022], up, [[0.0285, -0.007], [0.033, 0], [0.0285, 0.008]], { seg: 14, crease: 1.4 });
  k.use(S.cloth, color).ball(c[0], c[1], c[2], 0.0445, 0.041, 0.042, { seg: 14, rows: 8 });
  const swirl = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14, a = t * TAU * 1.35, r = 0.0365 * (1 - t * 0.62);
    const v = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...up).normalize()));
    return [c[0] + v.x + up[0] * (0.018 + t * 0.021), c[1] + v.y + up[1] * (0.018 + t * 0.021), c[2] + v.z + up[2] * (0.018 + t * 0.021)] as V3;
  });
  k.use(S.cloth, lit(color)).tube(swirl, 0.0052, { sides: 5, seg: 22, caps: true });
}

const SLEEK_T = (_d: number, w: number) => 0.0115 + 0.005 * ss(0.5, 0.15, w) - 0.003 * ss(0.8, 1, w);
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
export const PAD: Record<DriverLook['hair'], number> = { curto: 0.012, raspado: 0.007, cacheado: 0.02, black: 0.016, chanel: 0.02, liso: 0.016, rabo: 0.016, trancas: 0.016, coque: 0.016, careca: 0.004 };

/** `tie` colours whatever holds the hair together. */
export function hair(k: Kit, l: DriverLook, color: number, tie: number, Y: number, cover: Cover) {
  const helmet = cover === 'helmet', her = l.sex === 'f', high = !cover;
  const cap = (o: Shell) => shell(k, o, color, cover);
  switch (l.hair) {
    case 'careca': return;
    case 'raspado':
      if (helmet) nape(k, color, SHORT, 0.0025);
      else cap({ line: SHORT, t: (_d, w) => 0.0044 - 0.002 * w });
      break;
    case 'curto':
      if (helmet) {
        k.use(S.cloth, color);
        for (let i = 0; i < 11; i++) {
          const a = Math.PI + (i - 5) * 0.2, x = Math.sin(a) * 0.082, z = Math.cos(a) * 0.09 + 0.004;
          k.tube([[x, 0.118, z], [x * 1.05, 0.085, z * 1.04 - 0.002], [x * 1.06 + 0.004 * ((i % 3) - 1), 0.058 - (i % 2) * 0.007, z * 1.05 - 0.007]], (t) => 0.0125 * (1 - t * 0.8), { sides: 5, seg: 3, caps: true });
        }
      } else {
        cap({
          line: SHORT, t: (d, w) => {
            const side = ss(34, 70, Math.abs(d)) * ss(0.3, 0.7, w);
            return lerp(0.02, 0.0055, side) * (1 - 0.45 * ss(0.75, 1, w)) + 0.0045 * Math.sin(d * 0.2 + w * 6) * ss(0.15, 0.5, w) * (1 - side);
          },
        });
        if (!cover) quiff(k, color);
      }
      break;
    case 'cacheado':
      if (helmet) curls(k, color, Array.from({ length: 26 }, (_, i) => [92 + (i / 25) * 176 + (i % 2) * 3, 110 + (i % 2) * 15 + (i % 3) * 2, 0.012, 0.0195] as const));
      else {
        cap({ line: SHORT, t: (_d, w) => 0.017 * (1 - 0.4 * ss(0.8, 1, w)) });
        curls(k, color, spread(58, SHORT).filter(([d, p]) => !cover || p > key(Math.abs(d), RIM) + 3).map(([d, p], i) => [d, p, 0.015 + (i % 4) * 0.0015, 0.0235] as const));
      }
      break;
    case 'black':
      if (helmet) curls(k, color, [...Array.from({ length: 13 }, (_, i) => [86 + (i / 12) * 188, 106, 0.017, 0.0305] as const), ...Array.from({ length: 9 }, (_, i) => [116 + (i / 8) * 128, 125, 0.012, 0.027] as const)]);
      else cap({
        line: SHORT, rows: 11, cols: 44, t: (d, w) => {
          const puff = lerp(0.066, 0.05, ss(0.5, 1, w)) * (1 - 0.3 * ss(0.9, 1, w)) * (0.72 + 0.28 * ss(20, 75, Math.abs(d) + 40 * (1 - w)));
          return puff + 0.004 * Math.sin(d * 0.42 + Math.sin(w * 14) * 2) * Math.sin(w * 26 + d * 0.13) * ss(0, 0.15, w);
        },
      });
      break;
    case 'chanel':
      cap({ line: BOB, rows: 11, hang: helmet ? 0.0985 : 0.107, t: (d, w) => 0.0155 + 0.004 * ss(0.4, 0.1, w) + 0.002 * Math.sin(d * 0.35) * ss(0.5, 0.95, w) - 0.003 * ss(0.85, 1, w) * (Math.abs(d) < 46 ? 1 : 0) });
      break;
    case 'liso':
      if (!helmet) cap({ line: SLEEK, t: parted(9) });
      mane(k, color, Y, her);
      break;
    case 'rabo':
      if (helmet) nape(k, color, SLEEK, 0.007);
      else cap({ line: SLEEK, t: SLEEK_T });
      tail(k, color, tie, Y, high);
      break;
    case 'trancas':
      if (helmet) nape(k, color, SLEEK, 0.007);
      else cap({ line: SLEEK, t: parted(0) });
      braids(k, color, tie, Y);
      break;
    case 'coque':
      if (helmet) nape(k, color, SLEEK, 0.007);
      else cap({ line: SLEEK, t: SLEEK_T });
      bun(k, color, tie, high);
      break;
  }
  // Sideburns below the helmet padding.
  if (helmet && !her && l.hair !== 'chanel') for (const s of [1, -1]) k.use(S.cloth, color).ball(s * 0.0825, CY - 0.002, 0.038, 0.006, 0.024, 0.012, { seg: 8 });
  // Hair pulled back leaves a loose strand by the cheek.
  if (her && (l.hair === 'rabo' || l.hair === 'coque')) for (const s of [1, -1]) k.use(S.cloth, shade(color, 0.92)).tube([[s * 0.079, CY + 0.035, 0.052], [s * 0.0885, CY - 0.002, 0.05], [s * 0.0835, CY - 0.042, 0.052]], (t) => 0.0052 * (1 - t * 0.7), { sides: 5, seg: 6, caps: true });
}
