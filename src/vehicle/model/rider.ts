/** The driver: one smooth skinned mesh, sculpted directly in the riding pose so joints deform cleanly. */
import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import type { Team } from '../../core/contracts';
import type { MotocarPose } from '../contracts';
import { decalUv } from './atlas';
import { bakeOcclusion, skinnedMesh, toGeometry } from './assemble';
import { TEAM_PAINT } from './canvas';
import { Kit, S, type V3, hull, oval } from './kit';
import { HAND_DROP, HAND_REACH, J, JOINTS, restState, RiderPose } from './riderPose';

type Sec = readonly [t: number, side: number, out: number];

const ss = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const arr = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];

/** Skin over a bent limb: t in 0..1 along the first bone, 1..2 along the second. `out` is the elbow / kneecap side. */
function limb(k: Kit, A: THREE.Vector3, M: THREE.Vector3, C: THREE.Vector3, sec: readonly Sec[], o: { seg?: number; cap0?: boolean; cap1?: boolean } = {}) {
  const e = 0.22;
  const line = (t: number) => (t <= 1 ? A.clone().lerp(M, t) : M.clone().lerp(C, t - 1));
  const p0 = line(1 - e), p2 = line(1 + e), ctrl = M.clone().addScaledVector(p0.clone().add(p2).multiplyScalar(0.5).sub(M), -0.55);
  const at = (t: number) => {
    if (t < 1 - e || t > 1 + e) return line(t);
    const s = (t - 1 + e) / (2 * e);
    return p0.clone().multiplyScalar((1 - s) ** 2).addScaledVector(ctrl, 2 * s * (1 - s)).addScaledVector(p2, s * s);
  };
  const bend = M.clone().sub(A.clone().add(C).multiplyScalar(0.5));
  const rings = sec.map(([t, a, b]) => {
    const c = at(t), tan = at(t + 0.02).sub(at(t - 0.02)).normalize();
    const out = bend.clone().addScaledVector(tan, -bend.dot(tan)).normalize(), side = new THREE.Vector3().crossVectors(tan, out);
    return oval(arr(c), arr(side.multiplyScalar(a)), arr(out.multiplyScalar(b)), o.seg ?? 14);
  });
  k.loft(rings, { cap0: o.cap0, cap1: o.cap1 });
}

/** Weight across the plane that halves a joint. */
const jointSkin = (A: THREE.Vector3, M: THREE.Vector3, C: THREE.Vector3, a: number, b: number, r = 0.06) => {
  const n = M.clone().sub(A).normalize().add(C.clone().sub(M).normalize()).normalize(), v = new THREE.Vector3();
  return (p: THREE.Vector3) => [a, b, ss(-r, r, v.subVectors(p, M).dot(n))] as const;
};

function torso(k: Kit, R: RiderPose, team: Team) {
  const T = TEAM_PAINT[team];
  const hip = R.pos[J.pelvis], chest = R.pos[J.chest], neck = R.pos[J.head];
  const spine = (d: number) => {
    const c = d < 0.205 ? hip.clone().lerp(chest, d / 0.205) : chest.clone().lerp(neck, (d - 0.205) / 0.318);
    return c;
  };
  const skin = (p: THREE.Vector3) => [J.pelvis, J.chest, ss(hip.y + 0.04, hip.y + 0.3, p.y)] as const;
  k.skin(skin);
  // Shirt: front and back halves each carry their own print.
  const sec: readonly (readonly [number, number, number, number])[] = [
    [-0.045, 0.166, 0.13, 0.004], [-0.01, 0.168, 0.132, 0.004], [0.05, 0.156, 0.122, 0.002], [0.12, 0.148, 0.114, 0.0], [0.2, 0.156, 0.116, 0.002], [0.28, 0.172, 0.12, 0.006], [0.345, 0.183, 0.118, 0.006],
    [0.395, 0.19, 0.11, 0.002], [0.435, 0.19, 0.097, -0.002], [0.464, 0.168, 0.083, -0.003], [0.49, 0.112, 0.071, -0.001], [0.508, 0.076, 0.064, 0.002]];
  for (const f of [1, -1]) {
    const rings = sec.map(([d, a, b, z]) => {
      const c = spine(d);
      return Array.from({ length: 13 }, (_, j) => {
        const t = (j / 12) * Math.PI, ct = Math.cos(t), st = Math.sin(t);
        const crease = d < 0.18 ? Math.sin(t * 7 + d * 60) * 0.0022 : 0;
        return new THREE.Vector3(c.x + Math.sign(ct) * Math.abs(ct) ** 0.84 * a, c.y - f * st * b * 0.12, c.z + z + f * st ** 0.9 * (b + crease));
      });
    });
    k.map((p) => decalUv(f > 0 ? 'shirtF' : 'shirtB', 0.5 + (f * p.x) / 0.43, (p.y - 0.825) / 0.565));
    k.use({ ...S.decal, d: 16, r: 0.86 }).loft(rings, { open: true, flip: f > 0 });
  }
  k.map(null);
  // Hem turned under, collar and neck.
  const hem = spine(-0.045);
  k.use(S.cloth, T.darkHex).loft([oval([hem.x, hem.y, hem.z + 0.004], [0.166, 0, 0], [0, -0.0156, 0.13], 24, 2.2), oval([hem.x, hem.y + 0.012, hem.z + 0.004], [0.15, 0, 0], [0, -0.0156, 0.115], 24, 2.2)]);
  const col = spine(0.508), up = neck.clone().sub(chest).normalize();
  k.use(S.cloth, 0xffffff).loft([[0.079, 0.069, -0.004], [0.077, 0.068, 0.008], [0.068, 0.06, 0.011], [0.062, 0.055, 0.0]].map(([a, b, h]) => oval([col.x, col.y + up.y * h, col.z + 0.002 + up.z * h], [a, 0, 0], [0, -b * up.z, b * up.y], 20)));
  k.skin((p) => [J.chest, J.head, ss(neck.y - 0.02, neck.y + 0.07, p.y)]);
  const nk = (h: number) => neck.clone().addScaledVector(up, h);
  k.use(S.skin, SKIN[team]).loft(([[-0.05, 0.062, 0.058], [-0.015, 0.053, 0.053], [0.02, 0.049, 0.052], [0.06, 0.05, 0.055], [0.09, 0.052, 0.058]] as const).map(([h, a, b]) => {
    const c = nk(h);
    return oval([c.x, c.y, c.z + h * 0.1], [a, 0, 0], [0, 0, b], 16);
  }));
  // Shorts waist and seat.
  k.skin(null).on(J.pelvis).use(S.cloth, SHORTS[team]);
  k.loft(([[-0.105, 0.09, 0.075], [-0.09, 0.128, 0.105], [-0.055, 0.156, 0.124], [0.0, 0.156, 0.122], [0.05, 0.148, 0.114]] as const).map(([d, a, b]) => {
    const c = spine(d);
    return oval([c.x, c.y, c.z + 0.002], [a, 0, 0], [0, 0, b], 20, 2.3);
  }), { cap0: true });
}

const SKIN: Record<Team, number> = { garantido: 0xa9673c, caprichoso: 0x8f5430 };
const SHORTS: Record<Team, number> = { garantido: 0xf3efe6, caprichoso: 0x16181f };

function arm(k: Kit, R: RiderPose, s: 1 | -1, team: Team) {
  const T = TEAM_PAINT[team], i = s > 0 ? J.armL : J.armR;
  const S0 = R.pos[i], E = R.pos[i + 1], H = R.pos[i + 2];
  k.skin(jointSkin(S0, E, H, i, i + 1, 0.05)).use(S.skin, SKIN[team]);
  limb(k, S0, E, H, [[0.25, 0.046, 0.047], [0.45, 0.047, 0.049], [0.65, 0.044, 0.046], [0.82, 0.039, 0.041], [0.93, 0.0385, 0.041], [1, 0.039, 0.0425], [1.08, 0.041, 0.042], [1.22, 0.0435, 0.041], [1.4, 0.042, 0.038], [1.62, 0.035, 0.032], [1.82, 0.0295, 0.0245], [1.98, 0.0285, 0.0215], [2.08, 0.0285, 0.02]], { cap1: true });
  // Sleeve grows out of the shoulder.
  const dir = E.clone().sub(S0).normalize(), v = new THREE.Vector3();
  k.skin((p) => [J.chest, i, ss(-0.055, 0.075, v.subVectors(p, S0).dot(dir))]);
  k.use(S.cloth, T.hex);
  const M = S0.clone().lerp(E, 1), C = E.clone().add(dir);
  limb(k, S0, M, C, [[-0.3, 0.026, 0.024], [-0.22, 0.045, 0.042], [-0.1, 0.0575, 0.056], [0.05, 0.0625, 0.0625], [0.2, 0.0615, 0.063], [0.36, 0.0595, 0.0625], [0.5, 0.0605, 0.064]], { seg: 16, cap0: true });
  k.use(S.cloth, 0xffffff);
  limb(k, S0, M, C, [[0.5, 0.0608, 0.0643], [0.56, 0.0615, 0.065], [0.572, 0.0585, 0.062], [0.55, 0.0515, 0.0535], [0.42, 0.0485, 0.05]], { seg: 16 });
  k.skin(null).on(i + 1);
  // Bracelets: braided team colours left, a loud gold watch right.
  const fd = H.clone().sub(E).normalize(), at = (t: number) => arr(E.clone().lerp(H, t));
  if (s > 0) for (const [t, c] of [[0.84, T.hex], [0.875, 0xffc62e]] as const) k.use(S.cloth, c).lathe(at(t), arr(fd), [[0.0285, -0.005], [0.0325, -0.002], [0.0325, 0.002], [0.0285, 0.005]], { seg: 14, crease: 1.2 });
  else {
    k.use(S.gold).lathe(at(0.86), arr(fd), [[0.0275, -0.009], [0.0325, -0.007], [0.0325, 0.007], [0.0275, 0.009]], { seg: 14, crease: 0.8 });
    const w = E.clone().lerp(H, 0.86), z = new THREE.Vector3(0, 1, 0).addScaledVector(fd, -fd.y).normalize();
    k.push(0, 0, 0).lathe(arr(w.addScaledVector(z, 0.027)), arr(z), [[0.017, 0], [0.0185, 0.003], [0.0175, 0.008], [0.014, 0.0085]], { seg: 14 }).use(S.lens, 0x0e2a3c).lathe(arr(w), arr(z), [[0.0145, 0.0082], [0, 0.0084]], { seg: 14 }).pop();
  }

  // Fist closed around the grip.
  k.on(i + 2).pushM(R.matrix(i + 2)).use(S.skin, SKIN[team]);
  k.loft(([[-0.012, 0.027, 0.0195, 0], [0.012, 0.03, 0.0185, 0.001], [0.035, 0.037, 0.0175, 0.003], [0.058, 0.041, 0.0165, 0.005], [0.076, 0.041, 0.0145, 0.0045], [0.09, 0.037, 0.0105, 0.001]] as const).map(([y, a, b, z]) => oval([0, y, z], [a, 0, 0], [0, 0, b], 14, 2.5)), { cap0: true, cap1: true });
  const r = 0.0272;
  for (let f = 0; f < 4; f++) {
    const x = -s * (-0.0295 + f * 0.0197), fr = [0.0091, 0.0096, 0.0093, 0.0082][f];
    const pts: V3[] = [];
    for (let j = 0; j <= 6; j++) {
      const a = -0.25 + (j / 6) * 3.35;
      pts.push([x, HAND_REACH + Math.sin(a) * r, -HAND_DROP + Math.cos(a) * r]);
    }
    k.tube(pts, (t) => fr * (1 - t * 0.18), { sides: 8, seg: 9, caps: true });
  }
  k.tube([[s * 0.03, 0.022, -0.004], [s * 0.043, 0.05, -0.016], [s * 0.041, 0.078, -0.034], [s * 0.03, 0.094, -0.05]], (t) => 0.0125 - t * 0.0035, { sides: 8, seg: 7, caps: true });
  k.pop();
}

function leg(k: Kit, R: RiderPose, s: 1 | -1, team: Team) {
  const T = TEAM_PAINT[team], i = s > 0 ? J.thighL : J.thighR;
  const H = R.pos[i], K = R.pos[i + 1], A = R.pos[i + 2];
  k.skin(jointSkin(H, K, A, i, i + 1, 0.065)).use(S.skin, SKIN[team]);
  limb(k, H, K, A, [[0.45, 0.068, 0.07], [0.65, 0.0625, 0.066], [0.8, 0.057, 0.061], [0.9, 0.0545, 0.0595], [1, 0.054, 0.0605], [1.07, 0.053, 0.057], [1.16, 0.052, 0.052], [1.3, 0.055, 0.054], [1.42, 0.0545, 0.0545], [1.58, 0.047, 0.0465], [1.75, 0.037, 0.037], [1.9, 0.031, 0.034], [2.02, 0.031, 0.036], [2.1, 0.026, 0.03]], { seg: 16, cap1: true });
  const dir = K.clone().sub(H).normalize(), v = new THREE.Vector3(), C = K.clone().add(dir);
  k.skin((p) => [J.pelvis, i, ss(-0.05, 0.09, v.subVectors(p, H).dot(dir))]).use(S.cloth, SHORTS[team]);
  limb(k, H, K, C, [[-0.12, 0.05, 0.05], [-0.06, 0.078, 0.078], [0.05, 0.09, 0.09], [0.2, 0.0895, 0.09], [0.4, 0.083, 0.086], [0.58, 0.081, 0.084], [0.7, 0.0825, 0.0855]], { seg: 18, cap0: true });
  k.use(S.cloth, T.hex);
  limb(k, H, K, C, [[0.7, 0.083, 0.086], [0.745, 0.084, 0.087], [0.75, 0.078, 0.081], [0.72, 0.069, 0.072], [0.6, 0.064, 0.067]], { seg: 18 });

  // Foot in a flip-flop.
  k.skin(null).on(i + 2).push(A.x, A.y, A.z, 0, s * 0.14).use(S.skin, SKIN[team]);
  k.loft(([[-0.052, 0.016, 0.018, -0.036], [-0.042, 0.027, 0.031, -0.03], [-0.018, 0.031, 0.043, -0.018], [0.012, 0.0315, 0.043, -0.018], [0.045, 0.034, 0.031, -0.03], [0.085, 0.0395, 0.0215, -0.0395], [0.122, 0.0425, 0.0155, -0.0455], [0.142, 0.04, 0.012, -0.0485]] as const).map(([z, a, b, y]) => oval([-s * 0.004 * (z > 0.08 ? 1 : 0), y, z], [a, 0, 0], [0, b, 0], 14, 2.3)), { cap0: true, cap1: true });
  for (let t = 0; t < 5; t++) {
    const big = t === 0, x = -s * (0.031 - t * 0.0168) - s * 0.002, z = 0.155 - t * t * 0.0022 + (big ? 0.004 : 0);
    k.use(S.skin, SKIN[team]).ball(x, -0.0485, z, big ? 0.0135 : 0.0092, big ? 0.0115 : 0.0088, big ? 0.021 : 0.0165, { seg: 9 });
    k.use(S.lens, 0xe0b596).ball(x, -0.041 + (big ? 0.0015 : 0), z + (big ? 0.0105 : 0.008), big ? 0.008 : 0.005, 0.003, big ? 0.0075 : 0.005, { seg: 7 });
  }
  const sole = hull([[0, -0.034, 0.033], [-s * 0.004, 0.1, 0.0445], [-s * 0.012, 0.142, 0.036]], 12);
  k.push(0, -0.0665, 0, Math.PI / 2).use(S.rubber, T.hex).plate(sole, 0.0125, { b: 0.003 }).push(0, 0, -0.0068).use(S.rubber, 0xf2efe6).plate(sole.map(([x, y]) => [x * 0.95, 0.055 + (y - 0.055) * 0.97]), 0.0035, { b: 0.001 }).pop().pop();
  for (const e of [1, -1]) k.use(S.rubber, T.hex).tube([[-s * 0.0215, -0.05, 0.142], [-s * 0.018 + e * 0.013, -0.027, 0.118], [e * 0.035, -0.022, 0.07], [e * 0.0415, -0.052, 0.03]], (t) => 0.0048 + t * 0.0016, { sides: 6, seg: 9 });
  k.pop();
}

function head(k: Kit, R: RiderPose, team: Team) {
  const tone = SKIN[team], T = TEAM_PAINT[team];
  // A slightly generous head keeps him readable from the chase camera.
  const M = R.matrix(J.head).multiply(new THREE.Matrix4().makeScale(1.09, 1.07, 1.09)), inv = M.clone().invert(), v = new THREE.Vector3();
  k.skin(null).on(J.head).pushM(M);
  // Face: an egg with cheeks, a firm jaw and a chin.
  const cy = 0.147, cz = 0.016, rows = 16, cols = 24, face: THREE.Vector3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const p = 0.03 + (i / rows) * (Math.PI - 0.06), sp = Math.sin(p), cp = Math.cos(p), low = Math.max(0, -cp);
    face.push(Array.from({ length: cols }, (_, j) => {
      const a = (j / cols) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a), front = Math.max(0, sz);
      const jaw = 1 - 0.24 * low ** 1.6;
      const cheek = 0.006 * Math.exp(-((cp + 0.12) ** 2) / 0.05) * Math.exp(-((Math.abs(sx) - 0.55) ** 2) / 0.05) * (sz > 0 ? 1 : 0);
      const chin = 0.012 * Math.exp(-((cp + 0.8) ** 2) / 0.03) * front ** 4;
      const brow = 0.004 * Math.exp(-((cp - 0.3) ** 2) / 0.01) * front ** 2 - 0.0055 * Math.exp(-((cp - 0.12) ** 2) / 0.014) * Math.exp(-((Math.abs(sx) - 0.33) ** 2) / 0.02) * front;
      return new THREE.Vector3((0.079 * jaw + cheek) * sp * sx, cy + 0.108 * cp, cz + (0.092 + cheek + chin + brow) * sp * sz);
    }));
  }
  k.use(S.skin, tone).loft(face, { cap0: true, cap1: true });
  k.use(S.skin, tone).loft(([[0.012, 0.0085, 0.006, 0.094], [0.0, 0.0095, 0.009, 0.098], [-0.014, 0.0115, 0.0135, 0.1015], [-0.024, 0.0135, 0.0165, 0.1015], [-0.0315, 0.0115, 0.0125, 0.0985], [-0.036, 0.005, 0.005, 0.095]] as const).map(([y, a, b, z]) => oval([0, cy + 0.006 + y, z + 0.004], [a, 0, 0], [0, 0, b], 12)), { cap0: true, cap1: true });
  for (const s of [1, -1]) {
    k.use(S.skin, tone).ball(s * 0.0125, cy - 0.0205, 0.1, 0.0085, 0.0075, 0.0095, { seg: 9 });
    // Eyes: bright, slightly mischievous.
    const x = s * 0.0305, y = cy + 0.0155, z = 0.0905;
    k.use(S.lens, 0xfbf8f2).ball(x, y, z, 0.0158, 0.0135, 0.0098, { seg: 14 });
    k.use(S.lens, 0x3b1d0c).ball(x - s * 0.001, y - 0.0005, z + 0.0068, 0.0074, 0.0078, 0.0037, { seg: 12 });
    k.use(S.gloss, 0x050505).ball(x - s * 0.001, y - 0.0005, z + 0.0086, 0.0038, 0.0041, 0.0023, { seg: 10 });
    k.use(S.lens, 0xffffff).ball(x + 0.0028, y + 0.0034, z + 0.0102, 0.0015, 0.0016, 0.0008, { seg: 6 });
    k.use(S.skin, 0x7d4526).push(x, y, z, 0.12, 0, s * -0.1).ball(0, 0, 0, 0.0172, 0.0152, 0.0112, { seg: 14, rows: 5, from: 0, to: 1.12 }).pop();
    k.use(S.skin, tone).push(x, y, z, 0, 0, 0).ball(0, 0, 0, 0.0168, 0.0146, 0.0106, { seg: 14, rows: 4, from: 2.25, to: Math.PI }).pop();
    k.use(S.cloth, 0x120c09).tube([[s * 0.0135, cy + 0.0365, 0.1035], [s * 0.028, cy + 0.0445, 0.1005], [s * 0.0455, cy + 0.0405, 0.0865]], (t) => 0.0042 * (1 - t * 0.55), { sides: 6, seg: 7, caps: true });
    // Sideburns below the helmet padding.
    k.use(S.cloth, 0x120c09).ball(s * 0.0735, cy - 0.002, 0.042, 0.006, 0.026, 0.012, { seg: 8 });
  }
  // The grin: dark mouth, white teeth, one gold.
  const curve = (x: number, lift: number) => {
    const u = x / 0.029;
    return [x, cy - 0.047 + lift + u * u * 0.0085, 0.1035 - u * u * 0.0135 - Math.max(0, -lift) * 0.25] as V3;
  };
  const strip = (c: number, surf: typeof S.lens | typeof S.gold, x0: number, x1: number, top: (u: number) => number, bot: (u: number) => number, dz: number) => {
    const n = 8;
    k.use(surf, c);
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n;
      const f = (x: number, g: (u: number) => number) => {
        const q = curve(x, g(x / 0.029));
        return [q[0], q[1], q[2] + dz] as V3;
      };
      k.quad(f(a, bot), f(b, bot), f(b, top), f(a, top));
    }
  };
  const lipT = (u: number) => 0.0035 * (1 - u * u), lipB = (u: number) => -0.0165 * Math.sqrt(Math.max(0, 1 - u * u));
  strip(0x3a0d0c, S.lens, -0.029, 0.029, lipT, lipB, -0.0012);
  strip(0xfffaf0, S.lens, -0.0265, 0.0265, (u) => lipT(u) - 0.0004, (u) => Math.max(lipB(u) + 0.001, lipT(u) - 0.0088), 0.0004);
  strip(0xffc030, S.gold, 0.0075, 0.0135, (u) => lipT(u) - 0.0006, (u) => lipT(u) - 0.0086, 0.0011);
  k.use(S.skin, 0x7e3f2c);
  const lip = (g: (u: number) => number, r: number) => k.tube([-1, -0.6, -0.2, 0.2, 0.6, 1].map((u) => curve(u * 0.0295, g(u))), (t) => r * (0.45 + 0.55 * Math.sin(t * Math.PI)), { sides: 6, seg: 12 });
  lip((u) => lipT(u) + 0.0014, 0.0034);
  lip((u) => lipB(u) - 0.0012, 0.0042);

  helmet(k, inv, v, T.hex);
  k.pop();
}

function helmet(k: Kit, inv: THREE.Matrix4, v: THREE.Vector3, team: number) {
  const C = [0, 0.168, 0.004] as const, rad = [0.121, 0.127, 0.139] as const, LIM = 2.18;
  // Edge polar angle: high over the brow, low over ears and nape.
  const edge = (a: number) => 1.06 + (2.07 - 1.06) * ss(0.66, 1.2, a) + 0.08 * ss(1.6, Math.PI, a);
  const at = (a: number, p: number, s: number, f = 1) => new THREE.Vector3(C[0] + s * Math.sin(p) * Math.sin(a) * rad[0] * f, C[1] + Math.cos(p) * rad[1] * f, C[2] + Math.sin(p) * Math.cos(a) * rad[2] * f);
  const N = 11, H = 20;
  for (const s of [1, -1]) {
    const grid = (f: number, from: number) => Array.from({ length: N + 1 }, (_, i) => Array.from({ length: H + 1 }, (_, j) => {
      const a = (j / H) * Math.PI, e = edge(a);
      const q = at(a, 0.0001 + (from + (1 - from) * (i / N)) * e, s, f * (1 + 0.012 * ss(0.8, 1, i / N)));
      if (j === 0 || j === H) q.x = 0;
      return q;
    }));
    k.map((p) => {
      v.copy(p).applyMatrix4(inv);
      const a = Math.atan2(Math.abs(v.x - C[0]) / rad[0], (v.z - C[2]) / rad[2]);
      const pol = Math.acos(clamp((v.y - C[1]) / (rad[1] * 1.012), -1, 1));
      return decalUv('helmet', 0.5 + (s * a) / (2 * Math.PI), 1 - pol / LIM);
    });
    k.use({ ...S.decal, r: 0.16 }).loft(grid(1, 0), { open: true, sym: true, flip: s > 0 }).map(null);
    k.use(S.cloth, 0x1a1a1c).loft(grid(0.93, 0.62), { open: true, sym: true, flip: s < 0 });
  }
  const rim: V3[] = [];
  for (let j = 0; j < 36; j++) {
    const a = (j / 36) * Math.PI * 2, b = a > Math.PI ? 2 * Math.PI - a : a;
    const q = at(b, edge(b), a > Math.PI ? -1 : 1, 0.99);
    rim.push([q.x, q.y, q.z]);
  }
  k.use(S.rubber).tube(rim, 0.0062, { loop: true, seg: 48, sides: 6 });
  // Smoked visor flipped up, with its pivots and peak.
  const vis = (f: number) => Array.from({ length: 6 }, (_, i) => Array.from({ length: 17 }, (_, j) => {
    const u = (j / 16) * 2 - 1, a = u * 1.28;
    return at(Math.abs(a), 0.5 + (i / 5) * 0.62 + Math.abs(u) ** 3 * 0.34, Math.sign(a) || 1, f + 0.055 * (1 - Math.abs(u) ** 4) * (0.45 + (i / 5) * 0.55));
  }));
  const smoke = { r: 0.07, m: 0.55, d: 0, c: 0x3b2a4a };
  k.use(smoke).loft(vis(1.035), { open: true, flip: true }).loft(vis(1.018), { open: true });
  for (const s of [1, -1]) {
    const q = at(1.42, 1.46, s, 1.0);
    k.use(S.gloss).lathe([q.x - s * 0.003, q.y, q.z], [s, 0.05, 0.12], [[0.0165, 0], [0.0165, 0.006], [0.0125, 0.0095], [0, 0.0095]], { seg: 16 }).use(S.chrome).lathe([q.x + s * 0.0065, q.y, q.z], [s, 0.05, 0.12], [[0.005, 0], [0.004, 0.002], [0, 0.002]], { seg: 8 });
    // Chin strap, casually loose.
    k.use(S.cloth, 0x17181a).ribbon([[s * 0.094, 0.115, 0.035], [s * 0.074, 0.062, 0.056], [s * 0.034, 0.032, 0.078], [0, 0.026, 0.082]], [0.2 * s, 0.25, -0.9], 0.0145, { seg: 10 });
  }
  k.use(S.coat, team).box(0, 0.0265, 0.083, 0.021, 0.013, 0.015, { b: 0.004 });
  // Black hair escaping at the nape.
  k.use(S.cloth, 0x120c09);
  for (let i = 0; i < 13; i++) {
    const a = Math.PI + (i - 6) * 0.17, x = Math.sin(a) * 0.082, z = Math.cos(a) * 0.09 + 0.004;
    k.tube([[x, 0.118, z], [x * 1.05, 0.085, z * 1.04 - 0.002], [x * 1.06 + 0.004 * ((i % 3) - 1), 0.058 - (i % 2) * 0.007, z * 1.05 - 0.007]], (t) => 0.0125 * (1 - t * 0.8), { sides: 6, seg: 4, caps: true });
  }
}

export class Rider {
  readonly mesh: THREE.SkinnedMesh;
  private readonly pose = new RiderPose();
  private readonly bones = Array.from({ length: JOINTS }, () => new THREE.Bone());
  private readonly state = restState();
  private t = 0;
  private vel = 0;
  private travel = 0;

  constructor(body: THREE.Object3D, material: THREE.Material, bounds: THREE.Sphere) {
    const inv = this.bones.map((_, i) => this.pose.matrix(i).invert());
    for (const b of this.bones) body.add(b);
    this.mesh = skinnedMesh('rider', material, new THREE.Skeleton(this.bones, inv), bounds);
    this.mesh.visible = true;
  }

  dress(team: Team) {
    const k = new Kit(), rest = new RiderPose();
    torso(k, rest, team);
    for (const s of [1, -1] as const) {
      arm(k, rest, s, team);
      leg(k, rest, s, team);
    }
    head(k, rest, team);
    const { solid } = k.build();
    bakeOcclusion([solid], [solid], false);
    this.mesh.geometry.dispose();
    this.mesh.geometry = toGeometry([solid]);
  }

  /** `steer` is the steering bone in the body frame; `groove` 0..1 lets him nod along to the speakers. */
  update(p: MotocarPose, dt: number, steer: THREE.Matrix4, groove: number, beat: number) {
    const s = this.state, h = Math.min(dt, 1 / 30);
    this.t += dt;
    const v = Math.abs(p.speed), fast = clamp(v / 24), idle = 1 - clamp(v / 4);
    s.lean = damp(s.lean, clamp(p.lean, -1, 1), 7, dt);
    s.steer = damp(s.steer, p.steer, 12, dt);
    s.crouch = damp(s.crouch, clamp(fast * 0.62 + (p.boost ? 0.55 : 0)), p.boost ? 7 : 3, dt);
    s.stand = damp(s.stand, p.airborne ? 1 : 0, p.airborne ? 9 : 6, dt);
    s.back = damp(s.back, p.reverse ? 1 : 0, 5, dt);
    s.brace = damp(s.brace, p.brake * clamp(v / 6), 8, dt);
    s.look = damp(s.look, (1 - s.back) * clamp(p.steer * 0.95 + p.lean * 0.3, -0.85, 0.85), 6, dt);
    s.twist = damp(s.twist, p.throttle, 14, dt);
    s.tap = damp(s.tap, p.horn ? 1 : 0, 18, dt);
    // Seat of the pants: hips lag behind the suspension and settle.
    const tr = (p.wheels[0].travel + p.wheels[1].travel + p.wheels[2].travel) / 3;
    if (dt > 0) this.vel += clamp((tr - this.travel) / dt, -2, 2) * 0.3;
    this.travel = tr;
    this.vel += (-s.bounce * 170 - this.vel * 13) * h;
    s.bounce = clamp(s.bounce + this.vel * h, -0.035, 0.06);
    s.breath = Math.sin(this.t * 1.9) * (0.5 + idle * 0.5);
    s.nod = idle * groove * beat * 0.09 + s.tap * 0.07 + Math.sin(this.t * 0.7) * idle * 0.03;
    this.pose.solve(s, steer);
    for (let i = 0; i < JOINTS; i++) {
      this.bones[i].position.copy(this.pose.pos[i]);
      this.bones[i].quaternion.copy(this.pose.rot[i]);
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.skeleton.dispose();
  }
}
