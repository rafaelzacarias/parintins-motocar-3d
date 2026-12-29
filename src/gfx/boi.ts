/**
 * Garantido and Caprichoso, modelled once and shared by every float, statue, prop and phone booth in town. The flat
 * drawings live in boiface.ts and use the same proportions.
 *
 * They follow the real festival oxen, which are costumes: a zebu head as wide as its neck, thick horns that darken to the
 * tip, drooping trumpet ears with a coloured hollow, and a short satin skirt. What stands on the ground are the legs of the
 * dancer inside (the "tripa"), in white trousers and trainers: NEVER give the ox legs of its own. About a third of the
 * height is dancer, a quarter is head. The only ornament on the head is the small emblem at the top of the brow.
 *
 * Head space: +Z is the way it looks, +Y up, +X its left side, one unit from chin to poll.
 * Body space: metres, soles on y = 0, about two metres to the tip of the horns.
 */
import * as THREE from 'three';
import type { Team } from '../core/contracts';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { BOI } from './boiface';
import { cap, ell, type Field, meshSdf, smax, smin } from './sdf';

type V2 = [number, number];
type V3 = [number, number, number];

export type BoiStuff = 'hide' | 'nose' | 'horn' | 'lining' | 'eye' | 'lid' | 'emblem' | 'satin' | 'cord' | 'ribbon' | 'dancer';
export interface BoiPart {
  stuff: BoiStuff;
  /** Position, normal, uv and index. */
  geo: THREE.BufferGeometry;
  /** Colour of a vertex, from its position and uv. */
  paint(x: number, y: number, z: number, u: number, v: number): number;
}

// ------------------------------------------------------------ small mesh kit

const steps = (n: number, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** Smooth curve through [position, value] keys, baked to a table because fields read it a hundred thousand times. */
function curve(keys: V2[]): (t: number) => number {
  const n = 128, k = keys.length, t0 = keys[0][0], t1 = keys[k - 1][0];
  const slope = keys.map((_, i) => {
    const a = keys[Math.max(0, i - 1)], b = keys[Math.min(k - 1, i + 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  });
  const T = Float32Array.from({ length: n + 2 }, (_, q) => {
    const t = t0 + ((t1 - t0) * Math.min(q, n)) / n;
    let i = 0;
    while (i < k - 2 && t > keys[i + 1][0]) i++;
    const w = keys[i + 1][0] - keys[i][0], s = (t - keys[i][0]) / w, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * keys[i][1] + (s3 - 2 * s2 + s) * w * slope[i] + (3 * s2 - 2 * s3) * keys[i + 1][1] + (s3 - s2) * w * slope[i + 1];
  });
  return (t) => {
    const q = clamp((t - t0) / (t1 - t0)) * n, i = q | 0;
    return T[i] + (T[i + 1] - T[i]) * (q - i);
  };
}

const p3 = new THREE.Vector3();
/** Grid of points f(u, v) facing Pu x Pv (or away from it when flipped). Coincident points share a normal. */
function patch(us: number[], vs: number[], f: (u: number, v: number, p: THREE.Vector3, i: number, j: number) => void, flip = false): THREE.BufferGeometry {
  const cu = us.length, n = cu * vs.length;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx: number[] = [];
  vs.forEach((v, j) => us.forEach((u, i) => {
    f(u, v, p3.set(0, 0, 0), i, j);
    const k = j * cu + i;
    pos.set([p3.x, p3.y, p3.z], k * 3);
    uv.set([u, v], k * 2);
  }));
  const tri = (a: number, b: number, c: number) => {
    const [A, B, C] = [a * 3, b * 3, c * 3];
    const ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2];
    const wx = pos[C] - pos[A], wy = pos[C + 1] - pos[A + 1], wz = pos[C + 2] - pos[A + 2];
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
    if (Math.hypot(x, y, z) < 1e-10) return;
    idx.push(a, b, c);
    for (const k of [A, B, C]) {
      nor[k] += x;
      nor[k + 1] += y;
      nor[k + 2] += z;
    }
  };
  for (let j = 0; j + 1 < vs.length; j++) for (let i = 0; i + 1 < cu; i++) {
    const a = j * cu + i, b = a + 1, c = a + cu + 1, d = a + cu;
    if (flip) {
      tri(a, c, b);
      tri(a, d, c);
    } else {
      tri(a, b, c);
      tri(a, c, d);
    }
  }
  const same = new Map<string, number[]>();
  for (let k = 0; k < n; k++) {
    const key = `${Math.round(pos[k * 3] * 1e5)},${Math.round(pos[k * 3 + 1] * 1e5)},${Math.round(pos[k * 3 + 2] * 1e5)}`;
    const l = same.get(key);
    if (l) l.push(k);
    else same.set(key, [k]);
  }
  for (const l of same.values()) {
    const s = [0, 1, 2].map((c) => l.reduce((a, k) => a + nor[k * 3 + c], 0)), m = Math.hypot(...s) || 1;
    for (const k of l) nor.set([s[0] / m, s[1] / m, s[2] / m], k * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Round section swept along a curve, both ends closed. v runs along it. */
function sweep(path: V3[], rad: (t: number) => number, seg: number, n: number): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const C = c.getSpacedPoints(n);
  const T = C.map((_, i) => C[Math.min(n, i + 1)].clone().sub(C[Math.max(0, i - 1)]).normalize());
  const N = [new THREE.Vector3(0, 0, 1)];
  N[0].addScaledVector(T[0], -N[0].dot(T[0])).normalize();
  for (let i = 1; i <= n; i++) N.push(N[i - 1].clone().addScaledVector(T[i], -N[i - 1].dot(T[i])).normalize());
  const B = N.map((v, i) => T[i].clone().cross(v));
  const vs = [0, ...steps(n), 1];
  return patch(steps(seg), vs, (u, v, p, _i, j) => {
    const i = clamp(j - 1, 0, n), r = j === 0 || j === n + 2 ? 0 : rad(v), a = u * TAU;
    p.copy(C[i]).addScaledVector(N[i], Math.cos(a) * r).addScaledVector(B[i], Math.sin(a) * r);
  });
}

/** The same part on the other side of the ox. */
function mirrored(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const m = g.clone();
  for (const k of ['position', 'normal']) {
    const a = m.getAttribute(k);
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  const I = m.getIndex()!;
  for (let i = 0; i < I.count; i += 3) {
    const b = I.getX(i + 1);
    I.setX(i + 1, I.getX(i + 2));
    I.setX(i + 2, b);
  }
  return m;
}

const colA = new THREE.Color(), colB = new THREE.Color();
const mix = (a: number, b: number, t: number) => colA.set(a).lerp(colB.set(b), clamp(t)).getHex();

/** Closed outlines, counter-clockwise, in units of their half width. */
const heart = (r: number, n: number): V2[] => steps(n).slice(0, n).map((t) => {
  const a = -t * TAU;
  return [r * Math.sin(a) ** 3, (r * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))) / 15 + r * 0.12];
});
const star = (r: number, sub: number): V2[] => Array.from({ length: 10 * sub }, (_, q) => {
  const at = (i: number): V2 => [Math.cos((i / 10) * TAU + Math.PI / 2) * (i % 2 ? 0.44 : 1), Math.sin((i / 10) * TAU + Math.PI / 2) * (i % 2 ? 0.44 : 1)];
  const [a, b] = [at(Math.floor(q / sub)), at(Math.floor(q / sub) + 1)], t = (q % sub) / sub;
  return [r * lerp(a[0], b[0], t), r * lerp(a[1], b[1], t)];
});
const smooth = (pts: V2[], n: number): V2[] =>
  new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal').getSpacedPoints(n).slice(0, n).map((p) => [p.x, p.y]);

/** Lays an outline on the surface of a field, looking down `n` at `at`, so its edge stays crisp at any mesh size. */
function applique(f: Field, outline: V2[], at: V3, n: V3, lift: number, dome: number, rings: number): THREE.BufferGeometry {
  const N = new THREE.Vector3(...n).normalize();
  const X = new THREE.Vector3(0, 1, 0).cross(N).normalize(), Y = N.clone().cross(X);
  const o = new THREE.Vector3(), c = outline.length;
  return patch(steps(c), steps(rings + 1), (_u, _v, p, i, j) => {
    const [x, y] = outline[i % c], t = Math.max(0, j - 1) / rings, k = 1 - t;
    o.set(...at).addScaledVector(X, x * k).addScaledVector(Y, y * k).addScaledVector(N, 0.3);
    for (let q = 0; q < 24; q++) o.addScaledVector(N, -Math.max(-0.05, f(o.x, o.y, o.z)) * 0.9);
    p.copy(o).addScaledVector(N, j ? lift + dome * Math.sqrt(1 - k * k) : -lift);
  });
}

// ------------------------------------------------------------ head

/** Points on the head: x across, s down the face from the poll (0) to the mouth (1), n out of the face. */
const FY = -0.91, FZ = 0.414;
const onFace = (x: number, s: number, n: number): V3 => [x, 0.44 + s * FY + n * FZ, 0.13 + s * FZ - n * FY];

const halfWidth = curve([[-0.05, 0.225], [0.08, 0.275], [0.22, 0.3], [0.34, 0.288], [0.47, 0.236], [0.6, 0.204], [0.72, 0.194], [0.84, 0.194], [0.95, 0.172], [1.06, 0.14]]);
const profile = curve([[-0.05, -0.06], [0.06, -0.012], [0.18, 0.018], [0.35, 0.014], [0.55, 0.004], [0.7, 0.03], [0.85, 0.07], [0.96, 0.07], [1.06, 0.05]]);
const depth = curve([[-0.05, 0.3], [0.15, 0.48], [0.35, 0.47], [0.5, 0.42], [0.65, 0.37], [0.8, 0.35], [0.94, 0.31], [1.05, 0.24]]);

const EYE = onFace(0.21, 0.345, -0.07);
const EYE_R = 0.069;
const BROW: [V3, V3] = [onFace(0.115, 0.25, -0.012), onFace(0.262, 0.275, -0.1)];
/** The blunt end of the muzzle: a flat pad that looks forward and slightly down. */
const PAD = onFace(0, 0.71, 0.02), PAD_N: V3 = [0, -0.2, 0.98];
const FLARE = onFace(0.115, 0.8, -0.06), LIP: V3 = [0, -0.462, 0.345];

export const headField: Field = (x, y, z) => {
  const a = Math.abs(x), dy = y - 0.44, dz = z - 0.13;
  const s = dy * FY + dz * FZ, n = dy * FZ - dz * FY;
  const w = halfWidth(s), h = depth(s) / 2;
  // Rounded-square section: the flat brow and cheeks of a zebu rather than a ball.
  const q = ((a / w) ** 2.6 + (Math.abs(n - profile(s) + h) / h) ** 2.6) ** (1 / 2.6);
  let d = (q - 1) * Math.min(w, h);
  d = smax(d, s - 1.0, 0.1);
  d = smax(d, -0.05 - s, 0.2);
  d = smin(d, ell(a, y, z, 0.15, 0.4, 0.02, 0.16, 0.085, 0.115), 0.12);
  d = smin(d, ell(a, y, z, 0, 0.42, 0.02, 0.16, 0.075, 0.11), 0.1);
  d = smin(d, ell(a, y, z, FLARE[0], FLARE[1], FLARE[2], 0.082, 0.1, 0.085), 0.07);
  d = smax(d, (y - PAD[1]) * PAD_N[1] + (z - PAD[2]) * PAD_N[2], 0.06);
  d = smin(d, ell(a, y, z, LIP[0], LIP[1], LIP[2], 0.115, 0.05, 0.085), 0.05);
  d = smin(d, cap(a, y, z, ...BROW[0], ...BROW[1], 0.036, 0.048), 0.06);
  return smax(d, -ell(a, y, z, EYE[0] + 0.05, EYE[1], EYE[2] + 0.04, 0.075, 0.062, 0.075), 0.045);
};

const HORN: V3[] = [[0.14, 0.375, 0.02], [0.3, 0.395, 0.01], [0.48, 0.425, 0], [0.65, 0.52, 0.015], [0.745, 0.665, 0.055], [0.735, 0.81, 0.11], [0.645, 0.915, 0.16]];
const hornRadius = (t: number) => 0.004 + 0.114 * (1 - t ** 1.7) ** 0.85;

function ears(k: { hide: number; lining: readonly number[] }, fine: number): BoiPart[] {
  const base = new THREE.Vector3(0.21, 0.215, -0.05);
  const D = new THREE.Vector3(1, -0.4, 0.14).normalize(), F = new THREE.Vector3(0.1, -0.05, 1);
  F.addScaledVector(D, -F.dot(D)).normalize();
  const U = D.clone().cross(F);
  const L = 0.62;
  const width = curve([[0, 0.05], [0.25, 0.066], [0.5, 0.108], [0.72, 0.128], [0.88, 0.106], [0.96, 0.066], [1, 0]]);
  // A rolled tube at the head that opens into a spoon.
  const front = (u: number, t: number) => (1 - u * u) * lerp(0.055, -0.06, smoothstep(0.2, 0.5, t)) * smoothstep(1.02, 0.85, t);
  const at = (u: number, t: number, z: number, p: THREE.Vector3) => {
    p.copy(base).addScaledVector(D, t * L).addScaledVector(U, u * width(t)).addScaledVector(F, z);
    p.y -= 0.07 * t * t;
  };
  const nu = Math.max(4, Math.round(8 * fine)), nv = Math.max(6, Math.round(14 * fine));
  const back = patch(steps(nu, -1, 1), steps(nv), (u, t, p) => at(u, t, -(1 - u * u) * 0.1 * smoothstep(1.02, 0.8, t), p), true);
  const face = patch(steps(nu, -1, 1), steps(nv), (u, t, p) => at(u, t, front(u, t), p));
  const lining = patch(steps(nu, -1, 1), steps(nv), (u, v, p) => {
    const t = lerp(0.3, 0.955, v), w = u * 0.8 * Math.min(1, v * 3) ** 0.6 * Math.sqrt(1 - clamp((v - 0.75) / 0.25) ** 2 * 0.98);
    at(w, t, front(w, t) + 0.007, p);
  });
  const hide = () => k.hide;
  const hollow = (_x: number, _y: number, _z: number, u: number, v: number) => mix(k.lining[0], k.lining[1], smoothstep(0.18, 0.72, v) * (1 - 0.45 * u * u));
  return [back, face, mirrored(back), mirrored(face)].map((geo): BoiPart => ({ stuff: 'hide', geo, paint: hide }))
    .concat([lining, mirrored(lining)].map((geo) => ({ stuff: 'lining', geo, paint: hollow })));
}

/** Height of the resting upper lid above the line of sight, in radians: calm, a little sleepy. */
const LID = 0.42;
export const EYES: V3 = [0, EYE[1], EYE[2]];

function eyes(team: Team, fine: number): BoiPart[] {
  const k = BOI[team], red = team === 'garantido';
  const L = new THREE.Vector3(0.55, -0.04, 0.84).normalize(), X = new THREE.Vector3(0, 1, 0).cross(L).normalize(), Y = L.clone().cross(X);
  const c = new THREE.Vector3(...EYE), pupil = red ? 0.74 : 0.44, iris = red ? 1.1 : 0.98, e = 0.015;
  const seg = Math.max(8, Math.round(18 * fine));
  const ball = patch(steps(seg), [0, pupil - e, pupil + e, iris - e, iris + e, 1.35, 1.8], (u, v, p) => {
    p.copy(c).addScaledVector(X, Math.sin(v) * Math.cos(u * TAU) * EYE_R).addScaledVector(Y, Math.sin(v) * Math.sin(u * TAU) * EYE_R).addScaledVector(L, Math.cos(v) * EYE_R);
  }, true);
  const look = (_x: number, _y: number, _z: number, _u: number, v: number) => (v < pupil ? k.pupil : v < iris ? k.iris : k.white);
  // The light comes from one side, so the glints are placed rather than mirrored.
  const glint = (s: number): BoiPart => {
    const l = new THREE.Vector3(L.x * s, L.y, L.z), x = new THREE.Vector3(0, 1, 0).cross(l).normalize();
    const o = new THREE.Vector3(c.x * s, c.y, c.z).addScaledVector(l, EYE_R * 0.92).addScaledVector(x, -EYE_R * 0.24).addScaledVector(Y, EYE_R * 0.24);
    return { stuff: 'eye', geo: new THREE.SphereGeometry(EYE_R * 0.15, 6, 4).translate(o.x, o.y, o.z), paint: () => 0xffffff };
  };
  const lid = patch(steps(Math.max(6, Math.round(12 * fine)), -1.15, 1.3), steps(Math.max(4, Math.round(7 * fine)), LID, 2.3), (b, t, p) => {
    const r = EYE_R * 1.13;
    p.set(c.x + Math.sin(b) * r, c.y + Math.cos(b) * Math.sin(t) * r, c.z + Math.cos(b) * Math.cos(t) * r);
  });
  const both = (stuff: BoiStuff, geo: THREE.BufferGeometry, paint: BoiPart['paint']): BoiPart[] => [{ stuff, geo, paint }, { stuff, geo: mirrored(geo), paint }];
  return [...both('eye', ball, look), glint(1), glint(-1), ...both('lid', lid, () => k.lid)];
}

const skulls = new Map<number, THREE.BufferGeometry>();

/** The whole head. `cell` is the size of a mesh cell in head units; horns, ears and eyes follow it. */
export function boiHead(team: Team, cell = 0.04): BoiPart[] {
  const k = BOI[team], fine = clamp(0.04 / cell, 0.55, 1.6);
  let skull = skulls.get(cell);
  if (!skull) skulls.set(cell, (skull = meshSdf(headField, [-0.4, -0.62, -0.5], [0.4, 0.56, 0.72], cell)));
  const parts: BoiPart[] = [{
    stuff: 'hide', geo: skull,
    paint: (x, y, z) => mix(k.hide, k.shade, 0.75 * smoothstep(0.0, -0.3, (y - 0.44) * FZ - (z - 0.13) * FY + 0.12 - Math.abs(x) * 0.1)),
  }];
  const horn = sweep(HORN, hornRadius, Math.round(12 * fine), Math.round(26 * fine));
  const stops = [0.1, 0.34, 0.56, 0.74, 0.88];
  const tint: BoiPart['paint'] = (_x, _y, _z, _u, v) => {
    let i = 0;
    while (i < 3 && v > stops[i + 1]) i++;
    return mix(k.horn[i], k.horn[i + 1], (v - stops[i]) / (stops[i + 1] - stops[i]));
  };
  parts.push({ stuff: 'horn', geo: horn, paint: tint }, { stuff: 'horn', geo: mirrored(horn), paint: tint });
  parts.push(...ears(k, fine), ...eyes(team, fine));

  // Squared nose leather, nostrils and the line of the mouth.
  const nose = smooth([[0, 0.105], [-0.09, 0.118], [-0.142, 0.1], [-0.132, 0.03], [-0.113, -0.05], [-0.09, -0.098], [0, -0.108], [0.09, -0.098], [0.113, -0.05], [0.132, 0.03], [0.142, 0.1], [0.09, 0.118]], Math.round(30 * fine));
  parts.push({ stuff: 'nose', geo: applique(headField, nose, [0, -0.3, 0.42], PAD_N, 0.005, 0.006, 6), paint: () => k.nose });
  const hole = smooth([[0.034, 0.004], [0.004, 0.024], [-0.03, 0.008], [-0.012, -0.018], [0.02, -0.016]], Math.max(6, Math.round(10 * fine)));
  for (const s of [1, -1]) parts.push({ stuff: 'nose', geo: applique(headField, s > 0 ? hole : hole.map(([x, y]): V2 => [-x, y]).reverse(), [s * 0.072, -0.275, 0.42], PAD_N, 0.013, 0.001, 1), paint: () => k.nostril });

  // The one ornament: a heart, or a star piped in silver.
  const brow = onFace(0, 0.12, 0), up: V3 = [0, 0.6, 0.8];
  if (team === 'garantido') parts.push({ stuff: 'emblem', geo: applique(headField, heart(0.116, Math.round(30 * fine)), brow, up, 0.01, 0.012, 4), paint: () => k.emblem });
  else {
    parts.push({ stuff: 'cord', geo: applique(headField, star(0.156, 3), brow, up, 0.007, 0.002, 4), paint: () => k.edge });
    parts.push({ stuff: 'emblem', geo: applique(headField, star(0.134, 3), brow, up, 0.013, 0.011, 4), paint: () => k.emblem });
  }
  return parts;
}

/** Neck and dewlap in head space, cut level `length` below the middle of the head to plant a bust on something. */
export function boiNeck(team: Team, length: number, cell = 0.07): BoiPart[] {
  const k = BOI[team];
  const f: Field = (x, y, z) => {
    const a = Math.abs(x);
    const d = smin(cap(a, y, z, 0, 0, -0.17, 0, -1.5, -0.62, 0.3, 0.56), cap(a * 1.9, y, z, 0, -0.42, 0.02, 0, -1.5, -0.12, 0.09, 0.2), 0.14);
    return smax(d, -length - y, 0.02);
  };
  return [{ stuff: 'hide', geo: meshSdf(f, [-0.75, -length - 0.15, -1.35], [0.75, 0.3, 0.4], cell), paint: () => k.hide }];
}

// ------------------------------------------------------------ body

/** Where the head sits on the dancing ox. */
export const HEAD_ON_BODY = { at: [0, 1.52, 0.46] as V3, tilt: 0.02, scale: 0.5 };

const MID = -0.16;
/** Upper edge of the skirt, higher at the chest than at the rump. `c` is the cosine of the angle from the front. */
const waist = (c: number) => 0.93 + 0.06 * c;

const torso: Field = (x, y, z) => {
  const a = Math.abs(x);
  let d = ell(a, y, z, 0, 1.06, -0.22, 0.345, 0.27, 0.46);
  d = smin(d, ell(a, y, z, 0.03, 1.01, -0.48, 0.28, 0.27, 0.25), 0.14);
  d = smin(d, ell(a, y, z, 0, 1.09, 0.08, 0.32, 0.33, 0.29), 0.14);
  // Hump, and a neck as thick as the head.
  d = smin(d, ell(a, y, z, 0, 1.37, -0.1, 0.12, 0.13, 0.17), 0.14);
  return smin(d, cap(a, y, z, 0, 1.1, 0.12, 0, 1.52, 0.32, 0.3, 0.2), 0.12);
};
/** The dewlap: a thin keel from the throat that melts into the chest above the skirt. */
const bodyField: Field = (x, y, z) => smin(torso(x, y, z), cap(Math.abs(x) * 1.7, y, z, 0, 1.36, 0.43, 0, 1.06, 0.36, 0.06, 0.13), 0.1);

/** Marches outwards from a point inside the field. */
function reach(f: Field, x: number, y: number, z: number, dx: number, dz: number): number {
  let t = 0;
  for (let i = 0; i < 60; i++) t += Math.max(0.0005, -f(x + dx * t, y, z + dz * t) * 0.8);
  return t;
}

const FOLDS = 13;
/** Short gathered skirt with the ribbons of Caprichoso. Everything hangs from one cord. */
function skirt(team: Team): BoiPart[] {
  const k = BOI[team], cols = FOLDS * 8, us = steps(cols);
  const edge = us.map((u) => reach(torso, 0, waist(Math.cos(u * TAU)), MID, Math.sin(u * TAU), Math.cos(u * TAU)));
  /** Point on the cloth: t runs from the cord (0) to the hem (1). */
  const at = (u: number, t: number, out: number, p: THREE.Vector3) => {
    const a = u * TAU, q = clamp(u) * cols, i = Math.min(cols - 1, q | 0), wave = Math.sin(a * FOLDS);
    const r = lerp(edge[i], edge[i + 1], q - i) + 0.014 + out + 0.135 * t ** 0.8 + (0.008 + 0.034 * t) * wave;
    p.set(Math.sin(a) * r, waist(Math.cos(a)) - 0.33 * t + 0.022 * t * wave, MID + Math.cos(a) * r);
  };
  const shade = (dark: number): BoiPart['paint'] => (_x, _y, _z, u) => mix(k.satin, k.fold, dark + (1 - dark) * smoothstep(0.1, -1, Math.sin(u * TAU * FOLDS)));
  const cloth = (u: number, t: number, p: THREE.Vector3) => at(u, t, 0, p);
  const parts: BoiPart[] = [
    { stuff: 'satin', geo: patch(us, steps(5, 1, 0), cloth), paint: shade(0) },
    // The lining shows behind the legs of the dancer.
    { stuff: 'satin', geo: patch(us, steps(2, 1, 0), (u, t, p) => at(u, t, -0.012, p), true), paint: shade(0.75) },
  ];
  const c = new THREE.Vector3();
  for (const [t, r, tint] of [[0, 0.013, k.cord], [1, 0.008, k.hem]]) parts.push({ stuff: 'cord', paint: () => tint, geo: patch(us, steps(3), (u, v, p) => {
    at(u, t, 0, c);
    const o = Math.cos(v * TAU) * r;
    p.set(c.x + Math.sin(u * TAU) * o, c.y + Math.sin(v * TAU) * r, c.z + Math.cos(u * TAU) * o);
  }) });
  if ('ribbons' in k) {
    const n = 38, w = 0.0165;
    for (let i = 0; i < n; i++) {
      const u0 = (i + 0.5) / n, long = [0.94, 0.7, 0.84, 0.62, 0.78][i % 5], tint = k.ribbons[i % k.ribbons.length];
      const strip = (flip: boolean) => patch([-1, 0, 1], steps(5, 1, 0), (u, t, p) => at(u0 + (u * w) / 2 + 0.009 * t * Math.sin(i * 2.4), t * long, 0.012 + (0.025 + 0.02 * Math.sin(i * 1.7)) * t, p), flip);
      parts.push({ stuff: 'ribbon', geo: strip(false), paint: () => tint }, { stuff: 'ribbon', geo: strip(true), paint: () => tint });
    }
  }
  return parts;
}

/** Separate shoes and trouser legs let the tripa step underneath the skirt. */
export function tripaLeg(team: Team, s: 1 | -1): BoiPart[] {
  const k = BOI[team], z = s === 1 ? 0.15 : -0.13;
  const foot: V3 = [s * 0.19, 0.09, MID + z];
  const leg = sweep([[s * 0.09, 0.86, MID], [s * 0.13, 0.64, MID + z * 0.4 + 0.02], [s * 0.168, 0.4, MID + z * 0.8 + 0.05], [s * 0.185, 0.2, MID + z], foot], (t) => 0.108 - 0.038 * smoothstep(0, 0.85, t) + 0.006 * Math.sin(t * 26) * t, 9, 14);
  const shoe = (y: number, w: number, h: number, l: number) => new THREE.SphereGeometry(1, 12, 8).scale(w * 1.15, h * 1.1, l * 1.1).rotateY(s * 0.22).translate(foot[0] + s * 0.012, y, foot[2] + 0.055);
  return [
    { stuff: 'dancer', geo: leg, paint: () => k.trousers },
    { stuff: 'dancer', geo: shoe(0.062, 0.054, 0.05, 0.128), paint: () => k.shoe },
    { stuff: 'dancer', geo: shoe(0.026, 0.06, 0.026, 0.138), paint: () => k.band },
  ];
}

export function boiCostume(team: Team, cell = 0.05): BoiPart[] {
  const k = BOI[team];
  const tail: V3[] = [[0, 1.09, -0.67], [0, 1.09, -0.75], [0.004, 0.97, -0.86], [0.01, 0.8, -0.94], [0.016, 0.64, -0.99]];
  const tuft: V3[] = [[0.015, 0.67, -0.98], [0.018, 0.56, -1.015], [0.02, 0.43, -1.05]];
  return [
    { stuff: 'hide', geo: meshSdf(bodyField, [-0.5, 0.62, -0.9], [0.5, 1.85, 0.75], cell), paint: (_x, y) => mix(k.hide, k.shade, 0.7 * smoothstep(1.04, 0.86, y)) },
    { stuff: 'hide', geo: sweep(tail, (t) => 0.034 * (1 - t) ** 1.4 + 0.017, 8, 16), paint: () => k.hide },
    { stuff: 'hide', geo: sweep(tuft, (t) => 0.018 + 0.036 * t, 8, 6), paint: () => k.tuft },
    ...skirt(team),
  ];
}

/** Everything below the head: hide, tail, skirt and dancer. `cell` is in metres. */
export function boiBody(team: Team, cell = 0.05): BoiPart[] {
  return [...boiCostume(team, cell), ...tripaLeg(team, 1), ...tripaLeg(team, -1)];
}

// ------------------------------------------------------------ for plain vertex-coloured batches

/** Every part in one geometry with a linear `color` attribute, ready for Batcher.add. */
export function boiGeometry(parts: BoiPart[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  for (const { geo, paint } of parts) {
    const base = pos.length / 3, P = geo.getAttribute('position'), N = geo.getAttribute('normal'), T = geo.getAttribute('uv'), I = geo.getIndex()!;
    for (let i = 0; i < P.count; i++) {
      c.set(paint(P.getX(i), P.getY(i), P.getZ(i), T ? T.getX(i) : 0, T ? T.getY(i) : 0));
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < I.count; i++) idx.push(base + I.getX(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
