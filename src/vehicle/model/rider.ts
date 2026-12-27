/** The driver: one smooth skinned mesh, sculpted directly in the riding pose so joints deform cleanly. Rebuilt whenever the look changes. */
import * as THREE from 'three';
import { clamp, damp, smoothstep as ss } from '../../core/math';
import type { Team } from '../../core/contracts';
import type { MotocarPose } from '../contracts';
import { onModel } from '../../gfx/face';
import { colorsOf, type DriverLook } from '../look';
import { decalUv } from './atlas';
import { bakeOcclusion, skinnedMesh, toGeometry } from './assemble';
import { TEAM_PAINT } from './canvas';
import { hair, PAD } from './hair';
import { cap, headband, helmet, straw } from './hats';
import { Kit, S, type V3, hull, oval } from './kit';
import { face, SIZE } from './riderHead';
import { HAND_DROP, HAND_REACH, J, JOINTS, restState, RiderPose, SHOULDER } from './riderPose';
import { createLook, type Look } from './shader';

type Sec = readonly [t: number, side: number, out: number];

const arr = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];

/** Skin over a bent limb: t in 0..1 along the first bone, 1..2 along the second. `out` is the elbow / kneecap side. */
function limb(k: Kit, A: THREE.Vector3, M: THREE.Vector3, C: THREE.Vector3, sec: readonly Sec[], o: { seg?: number; cap0?: boolean; cap1?: boolean; /** Joint side, needed when the limb is straight. */ out?: THREE.Vector3 } = {}) {
  const e = 0.22;
  const line = (t: number) => (t <= 1 ? A.clone().lerp(M, t) : M.clone().lerp(C, t - 1));
  const p0 = line(1 - e), p2 = line(1 + e), ctrl = M.clone().addScaledVector(p0.clone().add(p2).multiplyScalar(0.5).sub(M), -0.55);
  const at = (t: number) => {
    if (t < 1 - e || t > 1 + e) return line(t);
    const s = (t - 1 + e) / (2 * e);
    return p0.clone().multiplyScalar((1 - s) ** 2).addScaledVector(ctrl, 2 * s * (1 - s)).addScaledVector(p2, s * s);
  };
  const bend = o.out ?? M.clone().sub(A.clone().add(C).multiplyScalar(0.5));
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

const darker = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

/** Colours and measures one driver is built from. */
interface Fit {
  look: DriverLook;
  team: Team;
  R: RiderPose;
  her: boolean;
  skin: number;
  hair: number;
  cloth: number;
}

/** [distance along the spine, half width, half depth, offset ahead]: from the hem to the collar. */
type TorsoSec = readonly [number, number, number, number];
const HIS: readonly TorsoSec[] = [
  [-0.045, 0.166, 0.13, 0.004], [-0.01, 0.168, 0.132, 0.004], [0.05, 0.156, 0.122, 0.002], [0.12, 0.148, 0.114, 0.0], [0.2, 0.156, 0.116, 0.002], [0.28, 0.172, 0.12, 0.006], [0.345, 0.183, 0.118, 0.006],
  [0.395, 0.19, 0.11, 0.002], [0.435, 0.19, 0.097, -0.002], [0.464, 0.168, 0.083, -0.003], [0.49, 0.112, 0.071, -0.001], [0.508, 0.076, 0.064, 0.002]];
const HERS: readonly TorsoSec[] = [
  [-0.045, 0.17, 0.132, 0.004], [-0.01, 0.17, 0.133, 0.004], [0.05, 0.154, 0.119, 0.002], [0.12, 0.133, 0.103, 0.001], [0.18, 0.128, 0.099, 0.003], [0.235, 0.136, 0.101, 0.006], [0.285, 0.147, 0.104, 0.007],
  [0.33, 0.156, 0.104, 0.006], [0.375, 0.163, 0.1, 0.003], [0.42, 0.167, 0.091, 0.0], [0.452, 0.152, 0.079, -0.002], [0.484, 0.104, 0.066, -0.001], [0.506, 0.071, 0.059, 0.002]];

const COLLAR: Record<DriverLook['top'], 'ring' | 'fold' | 'high' | null> = { boi: 'ring', camiseta: 'ring', regata: null, florida: 'fold', pesca: 'high', colete: 'ring' };
const SLEEVE: Record<DriverLook['top'], 'short' | 'long' | null> = { boi: 'short', camiseta: 'short', regata: null, florida: 'short', pesca: 'long', colete: 'short' };

function torso(k: Kit, { look, R, her, skin: tone, cloth }: Fit, below: Cut) {
  const hip = R.pos[J.pelvis], chest = R.pos[J.chest], neck = R.pos[J.head];
  const spine = (d: number) => (d < 0.205 ? hip.clone().lerp(chest, d / 0.205) : chest.clone().lerp(neck, (d - 0.205) / 0.306));
  k.skin((p) => [J.pelvis, J.chest, ss(hip.y + 0.04, hip.y + 0.3, p.y)]);
  // Shirt: front and back halves each carry their own print.
  for (const f of [1, -1]) {
    const rings = (her ? HERS : HIS).map(([d, a, b, z]) => {
      const c = spine(d);
      return Array.from({ length: 13 }, (_, j) => {
        const t = (j / 12) * Math.PI, ct = Math.cos(t), st = Math.sin(t), x = Math.sign(ct) * Math.abs(ct) ** 0.84 * a;
        const crease = d < 0.18 ? Math.sin(t * 7 + d * 60) * 0.0022 : 0;
        const bust = her && f > 0 ? 0.03 * Math.exp(-(((d - 0.3) / 0.062) ** 2)) * Math.exp(-(((Math.abs(x) - 0.062) / 0.05) ** 2)) * Math.sqrt(st) : 0;
        return new THREE.Vector3(c.x + x, c.y - f * st * b * 0.12, c.z + z + f * st ** 0.9 * (b + crease) + bust);
      });
    });
    k.map((p) => decalUv(f > 0 ? 'shirtF' : 'shirtB', 0.5 + (f * p.x) / (her ? 0.375 : 0.43), (p.y - 0.825) / 0.565));
    k.use({ ...S.decal, d: 16, r: 0.86 }).loft(rings, { open: true, flip: f > 0 });
  }
  k.map(null);
  // Collar and neck.
  const col = spine(her ? 0.506 : 0.508), up = neck.clone().sub(chest).normalize(), slim = her ? 0.92 : 1, style = COLLAR[look.top];
  if (style) {
    const rows = { ring: [[0.083, 0.073, -0.012], [0.079, 0.07, 0.004], [0.07, 0.063, 0.01], [0.061, 0.056, 0.004]], fold: [[0.106, 0.09, -0.03], [0.104, 0.09, -0.022], [0.08, 0.073, 0.018], [0.069, 0.064, 0.018], [0.062, 0.057, 0.0]], high: [[0.083, 0.073, -0.012], [0.074, 0.067, 0.008], [0.068, 0.063, 0.034], [0.06, 0.055, 0.034], [0.058, 0.053, 0.01]] }[style];
    k.use(S.cloth, look.top === 'boi' ? 0xffffff : style === 'fold' ? cloth : darker(cloth, 0.72));
    k.loft(rows.map(([a, b, h]) => oval([col.x, col.y + up.y * h, col.z + 0.002 + up.z * h], [a * slim, 0, 0], [0, -b * slim * up.z, b * slim * up.y], 20)));
  }
  k.skin((p) => [J.chest, J.head, ss(neck.y - 0.02, neck.y + 0.07, p.y)]);
  const nk = (h: number) => neck.clone().addScaledVector(up, h), thin = her ? 0.86 : 1;
  k.use(S.skin, tone).loft(([[-0.05, 0.062, 0.058], [-0.015, 0.061, 0.056], [0.02, 0.055, 0.053], [0.06, 0.052, 0.054], [0.09, 0.052, 0.056]] as const).map(([h, a, b]) => {
    const c = nk(h);
    return oval([c.x, c.y, c.z + h * 0.1], [a * (h < -0.02 ? 1 : thin), 0, 0], [0, 0, b * (h < -0.02 ? 1 : thin)], 16);
  }));
  // Waist and seat.
  k.skin(null).on(J.pelvis).use(S.cloth, below.color);
  k.loft(([[-0.105, 0.09, 0.075], [-0.09, 0.128, 0.105], [-0.055, 0.156, 0.124], [0.0, 0.156, 0.122], [0.05, 0.148, 0.114]] as const).map(([d, a, b]) => {
    const c = spine(d), wide = her ? 1.02 : 1;
    return oval([c.x, c.y, c.z + 0.002], [a * wide, 0, 0], [0, 0, b], 20, 2.3);
  }), { cap0: true });
}

function arm(k: Kit, { look, team, R, her, skin: tone, cloth }: Fit, s: 1 | -1) {
  const T = TEAM_PAINT[team], i = s > 0 ? J.armL : J.armR, slim = her ? 0.86 : 1, sleeve = SLEEVE[look.top];
  const S0 = R.pos[i], E = R.pos[i + 1], H = R.pos[i + 2];
  // Shoulders slope from the neck into the sleeve: the cloth starts a little below the joint.
  const top = S0.clone();
  top.y -= 0.013;
  const cut = (sec: readonly Sec[], grow = 0): Sec[] => sec.map(([t, a, b]) => [t, a * slim + grow, b * slim + grow]);
  const ARM: readonly Sec[] = [[0.25, 0.046, 0.047], [0.45, 0.047, 0.049], [0.65, 0.044, 0.046], [0.82, 0.039, 0.041], [0.93, 0.0385, 0.041], [1, 0.039, 0.0425], [1.08, 0.041, 0.042], [1.22, 0.0435, 0.041], [1.4, 0.042, 0.038], [1.62, 0.035, 0.032], [1.82, 0.0295, 0.0245], [1.98, 0.0285, 0.0215], [2.08, 0.0285, 0.02]];
  const joint = jointSkin(S0, E, H, i, i + 1, 0.05);
  k.skin(joint).use(S.skin, tone);
  limb(k, S0, E, H, cut(sleeve === 'long' ? ARM.slice(9) : ARM), { cap1: true });
  // Sleeve, or bare shoulder: it grows out of the torso.
  const dir = E.clone().sub(S0).normalize(), v = new THREE.Vector3();
  const socket = (p: THREE.Vector3) => [J.chest, i, ss(-0.055, 0.075, v.subVectors(p, S0).dot(dir))] as const;
  const M = E.clone(), C = E.clone().add(dir), out = E.clone().sub(S0.clone().add(H).multiplyScalar(0.5));
  const CAP: readonly Sec[] = [[-0.3, 0.02, 0.018], [-0.22, 0.036, 0.033], [-0.1, 0.049, 0.046], [0.05, 0.0565, 0.0545], [0.2, 0.058, 0.0585], [0.36, 0.0585, 0.061], [0.5, 0.0605, 0.064]];
  k.skin(socket);
  if (sleeve === 'short') {
    k.use(S.cloth, cloth);
    limb(k, top, M, C, cut(CAP), { seg: 14, cap0: true, out });
    k.use(S.cloth, look.top === 'boi' ? 0xffffff : darker(cloth, look.top === 'florida' ? 0.86 : 0.74));
    limb(k, top, M, C, cut([[0.5, 0.0608, 0.0643], [0.56, 0.0615, 0.065], [0.572, 0.0585, 0.062], [0.55, 0.0515, 0.0535], [0.42, 0.0485, 0.05]]), { seg: 14, out });
  } else if (sleeve === 'long') {
    k.use(S.cloth, darker(cloth, 0.7));
    limb(k, top, M, C, cut([...CAP.slice(0, 4), [0.2, 0.0555, 0.0565], [0.36, 0.0535, 0.0555], [0.5, 0.051, 0.0535]]), { seg: 14, cap0: true, out });
    k.skin(joint).use(S.cloth, cloth);
    limb(k, S0, E, H, cut([[0.4, 0.0475, 0.0495], [0.5, 0.0495, 0.0518], ...ARM.slice(2, 10).map(([t, a, b]): Sec => [t, a + 0.0035, b + 0.0035]), [1.76, 0.0355, 0.0305], [1.8, 0.0365, 0.0315], [1.802, 0.0305, 0.0262], [1.7, 0.0305, 0.0262]]), {});
  } else {
    k.use(S.skin, tone);
    limb(k, top, M, C, cut([[-0.3, 0.02, 0.018], [-0.22, 0.035, 0.032], [-0.1, 0.047, 0.0445], [0.05, 0.0525, 0.051], [0.2, 0.0515, 0.052], [0.34, 0.0488, 0.0503], [0.46, 0.0466, 0.0486]]), { seg: 14, cap0: true, out });
  }
  k.skin(null).on(i + 1);
  // Bracelets: braided team colours left, a loud gold watch right.
  const fd = H.clone().sub(E).normalize(), at = (t: number) => arr(E.clone().lerp(H, t)), w0 = sleeve === 'long' ? 0.06 : 0, r = (x: number) => x * (her ? 0.9 : 1);
  if (s > 0) for (const [t, c] of [[0.84, T.hex], [0.875, 0xffc62e]] as const) k.use(S.cloth, c).lathe(at(t + w0), arr(fd), [[r(0.0285), -0.005], [r(0.0325), -0.002], [r(0.0325), 0.002], [r(0.0285), 0.005]], { seg: 14, crease: 1.2 });
  else {
    k.use(S.gold).lathe(at(0.86 + w0), arr(fd), [[r(0.0275), -0.009], [r(0.0325), -0.007], [r(0.0325), 0.007], [r(0.0275), 0.009]], { seg: 14, crease: 0.8 });
    const w = E.clone().lerp(H, 0.86 + w0), z = new THREE.Vector3(0, 1, 0).addScaledVector(fd, -fd.y).normalize();
    k.push(0, 0, 0).lathe(arr(w.addScaledVector(z, r(0.027))), arr(z), [[0.017, 0], [0.0185, 0.003], [0.0175, 0.008], [0.014, 0.0085]], { seg: 14 }).use(S.lens, 0x0e2a3c).lathe(arr(w), arr(z), [[0.0145, 0.0082], [0, 0.0084]], { seg: 14 }).pop();
  }

  // Fist closed around the grip.
  k.on(i + 2).pushM(R.matrix(i + 2)).use(S.skin, tone);
  k.loft(([[-0.012, 0.027, 0.0195, 0], [0.012, 0.03, 0.0185, 0.001], [0.035, 0.037, 0.0175, 0.003], [0.058, 0.041, 0.0165, 0.005], [0.076, 0.041, 0.0145, 0.0045], [0.09, 0.037, 0.0105, 0.001]] as const).map(([y, a, b, z]) => oval([0, y, z], [a * (her ? 0.92 : 1), 0, 0], [0, 0, b], 14, 2.5)), { cap0: true, cap1: true });
  const g = 0.0272;
  for (let f = 0; f < 4; f++) {
    const x = -s * (-0.0295 + f * 0.0197) * (her ? 0.94 : 1), fr = [0.0091, 0.0096, 0.0093, 0.0082][f] * (her ? 0.9 : 1);
    const pts: V3[] = [];
    for (let j = 0; j <= 6; j++) {
      const a = -0.25 + (j / 6) * 3.35;
      pts.push([x, HAND_REACH + Math.sin(a) * g, -HAND_DROP + Math.cos(a) * g]);
    }
    k.tube(pts, (t) => fr * (1 - t * 0.18), { sides: 6, seg: 7, caps: true });
  }
  k.tube([[s * 0.03, 0.022, -0.004], [s * 0.043, 0.05, -0.016], [s * 0.041, 0.078, -0.034], [s * 0.03, 0.094, -0.05]], (t) => 0.0125 - t * 0.0035, { sides: 6, seg: 5, caps: true });
  k.pop();
}

/** Trousers: the thigh piece ends at `thigh`, whatever covers the knee and below is a second one. */
interface Cut {
  color: number;
  /** Where the leg comes out: 0..1 along the thigh, 1..2 along the shin. */
  bare: number;
  thigh: readonly Sec[];
  shin?: readonly Sec[];
  hem: { color: number; sec: readonly Sec[] };
}

const WAIST: readonly Sec[] = [[-0.12, 0.05, 0.05], [-0.06, 0.078, 0.078], [0.05, 0.09, 0.09]];
function cutOf({ look, team }: Fit): Cut {
  const T = TEAM_PAINT[team];
  switch (look.bottom) {
    case 'bermuda': return {
      color: team === 'garantido' ? 0xf3efe6 : 0x16181f, bare: 0.45, thigh: [...WAIST, [0.2, 0.0895, 0.09], [0.4, 0.083, 0.086], [0.58, 0.081, 0.084], [0.7, 0.0825, 0.0855]],
      hem: { color: T.hex, sec: [[0.7, 0.083, 0.086], [0.745, 0.084, 0.087], [0.75, 0.078, 0.081], [0.72, 0.069, 0.072], [0.6, 0.064, 0.067]] },
    };
    case 'jeans': return {
      color: 0x34507f, bare: 1.8, thigh: [...WAIST, [0.2, 0.087, 0.088], [0.4, 0.079, 0.0815], [0.56, 0.0745, 0.0775], [0.66, 0.0722, 0.0757]],
      shin: [[0.6, 0.068, 0.071], [0.66, 0.0722, 0.0757], [0.8, 0.0685, 0.0722], [0.9, 0.0655, 0.0702], [1, 0.0642, 0.0702], [1.07, 0.0632, 0.0672], [1.16, 0.0618, 0.0625], [1.3, 0.0632, 0.0622], [1.45, 0.0622, 0.0618], [1.6, 0.0585, 0.0582], [1.74, 0.0548, 0.0552]],
      hem: { color: 0x7d9ac6, sec: [[1.74, 0.0556, 0.056], [1.755, 0.0572, 0.0578], [1.85, 0.0575, 0.0584], [1.856, 0.052, 0.053], [1.76, 0.046, 0.047]] },
    };
    case 'short': return {
      color: 0x44679d, bare: 0.2, thigh: [...WAIST, [0.18, 0.0895, 0.09], [0.28, 0.0885, 0.0893], [0.33, 0.089, 0.0898]],
      hem: { color: 0xdfe7f1, sec: [[0.33, 0.0892, 0.09], [0.37, 0.09, 0.0908], [0.374, 0.084, 0.085], [0.34, 0.078, 0.079], [0.26, 0.075, 0.076]] },
    };
    case 'legging': return {
      color: 0x1d1e25, bare: 1.5, thigh: [...WAIST, [0.2, 0.0855, 0.0865], [0.4, 0.0735, 0.0757], [0.54, 0.0685, 0.0712]],
      shin: [[0.48, 0.066, 0.0685], [0.54, 0.0685, 0.0712], [0.65, 0.0652, 0.0687], [0.8, 0.0597, 0.0637], [0.9, 0.0572, 0.0622], [1, 0.0567, 0.0632], [1.07, 0.0557, 0.0597], [1.16, 0.0547, 0.0547], [1.3, 0.0572, 0.0562], [1.42, 0.0567, 0.0567], [1.56, 0.0503, 0.05]],
      hem: { color: T.hex, sec: [[1.56, 0.0507, 0.0504], [1.62, 0.048, 0.0477], [1.625, 0.0445, 0.0442], [1.56, 0.0445, 0.0442]] },
    };
  }
}

function leg(k: Kit, { team, R, her, skin: tone }: Fit, below: Cut, s: 1 | -1) {
  const T = TEAM_PAINT[team], i = s > 0 ? J.thighL : J.thighR;
  const H = R.pos[i], K = R.pos[i + 1], A = R.pos[i + 2];
  // Her knees and calves are a little slimmer.
  const cut = (sec: readonly Sec[]): Sec[] => sec.map(([t, a, b]) => { const f = her ? 1 - 0.08 * ss(0.4, 0.9, t) : 1; return [t, a * f, b * f]; });
  const SKIN: readonly Sec[] = [[0.2, 0.0775, 0.0785], [0.32, 0.0735, 0.0752], [0.45, 0.068, 0.07], [0.65, 0.0625, 0.066], [0.8, 0.057, 0.061], [0.9, 0.0545, 0.0595], [1, 0.054, 0.0605], [1.07, 0.053, 0.057], [1.16, 0.052, 0.052], [1.3, 0.055, 0.054], [1.42, 0.0545, 0.0545], [1.58, 0.047, 0.0465], [1.75, 0.037, 0.037], [1.9, 0.031, 0.034], [2.02, 0.031, 0.036], [2.1, 0.026, 0.03]];
  const knee = jointSkin(H, K, A, i, i + 1, 0.065);
  k.skin(knee).use(S.skin, tone);
  limb(k, H, K, A, cut(SKIN.filter(([t]) => t >= below.bare - 0.12)), { seg: 16, cap1: true });
  const dir = K.clone().sub(H).normalize(), v = new THREE.Vector3(), C = K.clone().add(dir), out = K.clone().sub(H.clone().add(A).multiplyScalar(0.5));
  k.skin((p) => [J.pelvis, i, ss(-0.05, 0.09, v.subVectors(p, H).dot(dir))]).use(S.cloth, below.color);
  limb(k, H, K, C, cut(below.thigh), { seg: 16, cap0: true, out });
  if (below.shin) {
    k.skin(knee);
    limb(k, H, K, A, cut(below.shin), { seg: 16 });
    k.use(S.cloth, below.hem.color);
    limb(k, H, K, A, cut(below.hem.sec), { seg: 16 });
  } else {
    k.use(S.cloth, below.hem.color);
    limb(k, H, K, C, cut(below.hem.sec), { seg: 16, out });
  }

  // Foot in a flip-flop: it is also the spare brake.
  k.skin(null).on(i + 2).push(A.x, A.y, A.z, 0, s * 0.14).use(S.skin, tone);
  k.loft(([[-0.052, 0.016, 0.018, -0.036], [-0.042, 0.027, 0.031, -0.03], [-0.018, 0.031, 0.043, -0.018], [0.012, 0.0315, 0.043, -0.018], [0.045, 0.034, 0.031, -0.03], [0.085, 0.0395, 0.0215, -0.0395], [0.122, 0.0425, 0.0155, -0.0455], [0.142, 0.04, 0.012, -0.0485]] as const).map(([z, a, b, y]) => oval([-s * 0.004 * (z > 0.08 ? 1 : 0), y, z], [a, 0, 0], [0, b, 0], 14, 2.3)), { cap0: true, cap1: true });
  for (let t = 0; t < 5; t++) {
    const big = t === 0, x = -s * (0.031 - t * 0.0168) - s * 0.002, z = 0.155 - t * t * 0.0022 + (big ? 0.004 : 0);
    k.use(S.skin, tone).ball(x, -0.0485, z, big ? 0.0135 : 0.0092, big ? 0.0115 : 0.0088, big ? 0.021 : 0.0165, { seg: 7, rows: 4 });
    if (big) k.use(S.lens, her ? T.hex : 0xe0b596).ball(x, -0.041 + 0.0015, z + 0.0105, 0.008, 0.003, 0.0075, { seg: 7 });
  }
  const sole = hull([[0, -0.034, 0.033], [-s * 0.004, 0.1, 0.0445], [-s * 0.012, 0.142, 0.036]], 12);
  k.push(0, -0.0665, 0, Math.PI / 2).use(S.rubber, T.hex).plate(sole, 0.0125, { b: 0.003 }).push(0, 0, -0.0068).use(S.rubber, 0xf2efe6).plate(sole.map(([x, y]) => [x * 0.95, 0.055 + (y - 0.055) * 0.97]), 0.0035, { b: 0.001 }).pop().pop();
  for (const e of [1, -1]) k.use(S.rubber, T.hex).tube([[-s * 0.0215, -0.05, 0.142], [-s * 0.018 + e * 0.013, -0.027, 0.118], [e * 0.035, -0.022, 0.07], [e * 0.0415, -0.052, 0.03]], (t) => 0.0048 + t * 0.0016, { sides: 6, seg: 9 });
  k.pop();
}

function head(k: Kit, { look, team, R, skin: tone, hair: strands }: Fit) {
  const T = TEAM_PAINT[team], covered = look.hat === 'capacete';
  const big = SIZE[look.sex], M = R.matrix(J.head).multiply(new THREE.Matrix4().makeScale(big, big, big)), inv = M.clone().invert();
  k.skin(null).on(J.head).pushM(M);
  face(k, look, tone, inv, !covered);
  hair(k, look, strands, T.hex, R.pos[J.head].y, covered ? 'helmet' : look.hat === 'bone' || look.hat === 'palha' ? 'hat' : null);
  switch (look.hat) {
    case 'capacete': helmet(k, inv, T.hex); break;
    case 'bone': cap(k, inv, T.hex, T.darkHex); break;
    case 'palha': straw(k, T.hex); break;
    case 'faixa': headband(k, T.hex, T.darkHex, PAD[look.hair]); break;
  }
  k.pop();
}

/** Everything the driver is made of, in the riding pose. */
export function buildDriver(look: DriverLook, team: Team) {
  const k = new Kit(), her = look.sex === 'f', R = new RiderPose(SHOULDER[look.sex]);
  const { skin, hair: strands, cloth } = colorsOf(look, team), fit: Fit = { look, team, R, her, skin: onModel(skin), hair: onModel(strands), cloth }, below = cutOf(fit);
  torso(k, fit, below);
  for (const s of [1, -1] as const) {
    arm(k, fit, s);
    leg(k, fit, below, s);
  }
  head(k, fit);
  return { solid: k.build().solid, rest: R };
}

export class Rider {
  readonly mesh: THREE.SkinnedMesh;
  private readonly pose = new RiderPose();
  private readonly bones = Array.from({ length: JOINTS }, () => new THREE.Bone());
  private readonly state = restState();
  private t = 0;
  private vel = 0;
  private travel = 0;

  constructor(body: THREE.Object3D, material: THREE.Material, bounds: THREE.Sphere, private readonly face: Pick<Look, 'uMood' | 'uBrow'> = createLook()) {
    const inv = this.bones.map((_, i) => this.pose.matrix(i).invert());
    for (const b of this.bones) body.add(b);
    this.mesh = skinnedMesh('rider', material, new THREE.Skeleton(this.bones, inv), bounds);
    this.mesh.visible = true;
  }

  dress(look: DriverLook, team: Team) {
    const { solid, rest } = buildDriver(look, team), brow = colorsOf(look, team).hair;
    // Darker than the hair, unless that is as good as black.
    const { r, g, b } = new THREE.Color(onModel(brow)).multiplyScalar(brow < 0x303030 ? 1 : 0.45);
    this.face.uBrow.value.set(r, g, b, look.sex === 'f' ? 1 : 0);
    // Her shoulders are narrower: the skin was cut for another skeleton.
    this.pose.shoulder = rest.shoulder;
    this.mesh.skeleton.boneInverses.forEach((m, i) => rest.matrix(i, m).invert());
    bakeOcclusion([solid], [solid], false);
    this.mesh.geometry.dispose();
    this.mesh.geometry = toGeometry([solid]);
  }

  /** `steer` is the steering bone in the body frame; `groove` 0..1 lets him nod along to the speakers. */
  update(p: MotocarPose, dt: number, steer: THREE.Matrix4, groove: number, beat: number, crank?: number) {
    const s = this.state, h = Math.min(dt, 1 / 30);
    this.t += dt;
    const v = Math.abs(p.speed), fast = clamp(v / 24), idle = 1 - clamp(v / 4);
    s.lean = damp(s.lean, clamp(p.lean, -1, 1), 7, dt);
    s.steer = damp(s.steer, p.steer, 12, dt);
    s.crouch = damp(s.crouch, clamp(fast * 0.62 + (p.boost ? 0.55 : 0)), p.boost ? 7 : 3, dt);
    s.stand = damp(s.stand, p.airborne ? 1 : 0, p.airborne ? 9 : 6, dt);
    s.back = damp(s.back, p.reverse ? 1 : 0, 5, dt);
    s.brace = damp(s.brace, p.brake * clamp(v / 6), 8, dt);
    const aim = p.gaze ?? (1 - s.back) * clamp(p.steer * 0.95 + p.lean * 0.3, -0.85, 0.85), lid = (this.t * 0.27) % 1;
    // The eyes get there before the head does. A blink every few seconds, and a wider grin at speed or in the air.
    this.face.uMood.value.set(lid < 0.036 ? Math.abs(lid / 0.018 - 1) : 1, clamp((aim - s.look) * 3, -1, 1), 0, 1 + 0.35 * Math.max(s.stand, p.boost ? s.crouch : 0));
    s.look = damp(s.look, aim, 6, dt);
    s.twist = damp(s.twist, crank === undefined ? p.throttle : 0, 14, dt);
    s.tap = damp(s.tap, p.horn ? 1 : 0, 18, dt);
    // Seat of the pants: hips lag behind the suspension and settle.
    const tr = (p.wheels[0].travel + p.wheels[1].travel + p.wheels[2].travel) / 3;
    if (dt > 0) this.vel += clamp((tr - this.travel) / dt, -2, 2) * 0.3;
    this.travel = tr;
    this.vel += (-s.bounce * 170 - this.vel * 13) * h;
    s.bounce = clamp(s.bounce + this.vel * h, -0.035, 0.06);
    s.breath = Math.sin(this.t * 1.9) * (0.5 + idle * 0.5);
    s.nod = idle * groove * beat * 0.09 + s.tap * 0.07 + Math.sin(this.t * 0.7) * idle * 0.03;
    this.pose.solve(s, steer, crank);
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
