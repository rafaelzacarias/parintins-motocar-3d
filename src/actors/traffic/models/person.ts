/** Riders, passengers and the ones who jumped off: jointed figures posed by inverse kinematics. */
import { Kit, mix3, RIG, S, type Surf, type V3 } from './kit';

export type Headgear = 'full' | 'open' | 'cap' | 'straw' | 'hair' | 'pony';

export interface Pose {
  hip: V3;
  /** Forward pitch of the back, radians. */
  lean?: number;
  /** Wrists and ankles, left then right. */
  hands: [V3, V3];
  feet: [V3, V3];
  shirt?: Surf;
  pants?: Surf;
  skin?: Surf;
  /** Bare shins and flip-flops. */
  shorts?: boolean;
  /** Legs follow the crank instead of `feet`. */
  pedal?: { thigh: number; shin: number };
  scale?: number;
  /** Elbows out instead of down. */
  elbows?: number;
  /** The right arm is modelled separately. */
  oneArm?: boolean;
}

const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

/** Middle joint of a two-bone limb bending towards `hint`. */
export function joint(a: V3, b: V3, l1: number, l2: number, hint: V3): V3 {
  const d = add(b, a, -1);
  const full = len(d) || 1e-6;
  const l = Math.min(full, (l1 + l2) * 0.995);
  const u: V3 = [d[0] / full, d[1] / full, d[2] / full];
  const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const k = hint[0] * u[0] + hint[1] * u[1] + hint[2] * u[2];
  const n: V3 = [hint[0] - u[0] * k, hint[1] - u[1] * k, hint[2] - u[2] * k];
  const nl = len(n) || 1;
  return [a[0] + u[0] * x + (n[0] / nl) * h, a[1] + u[1] * x + (n[1] / nl) * h, a[2] + u[2] * x + (n[2] / nl) * h];
}

/** Centre of the head for a pose. */
export const headOf = (p: Pose): V3 => {
  const c = p.scale ?? 1, l = p.lean ?? 0;
  return [p.hip[0], p.hip[1] + (Math.cos(l) * 0.52 + 0.145) * c, p.hip[2] + (Math.sin(l) * 0.52 + 0.025) * c];
};

export function body(k: Kit, p: Pose) {
  const c = p.scale ?? 1;
  const l = p.lean ?? 0;
  const spine = (t: number, x = 0): V3 => [p.hip[0] + x * c, p.hip[1] + Math.cos(l) * t * c, p.hip[2] + Math.sin(l) * t * c];
  const shirt = p.shirt ?? S.shirt, pants = p.pants ?? S.pants, skin = p.skin ?? S.skin;
  const r = (a: number, b: number): [number, number] => [a * c, b * c];

  k.use(shirt).sweep(
    [spine(-0.09), spine(0.0), spine(0.14), spine(0.3), spine(0.41), spine(0.475), spine(0.515)],
    [r(0.188, 0.15), r(0.186, 0.148), r(0.16, 0.121), r(0.176, 0.127), r(0.18, 0.112), r(0.128, 0.09), r(0.066, 0.064)],
    { seg: 13, up: [0, 0, 1], cap0: 'flat', cap1: 'flat', pow: 2.35 },
  );
  k.use(skin).sweep([spine(0.48), spine(0.6)], [0.052 * c, 0.05 * c], { seg: 8, cap0: 'open', cap1: 'open' });
  // Hips and thighs stay inside the shirt so its hem is a clean line.
  k.use(pants).ball(p.hip[0], p.hip[1] - 0.055 * c, p.hip[2], 0.15 * c, 0.1 * c, 0.122 * c, 12);

  [1, -1].forEach((side, i) => {
    if (side > 0 || !p.oneArm) {
      const sh = spine(0.415, side * 0.178);
      const hand = p.hands[i];
      const el = joint(sh, hand, 0.275 * c, 0.26 * c, [side * (p.elbows ?? 0.7), -1, -0.45]);
      k.use(skin).sweep([mix3(sh, el, 0.35), mix3(sh, el, 0.75), el, mix3(el, hand, 0.4), hand], [0.047 * c, 0.045 * c, 0.041 * c, 0.041 * c, 0.029 * c], { seg: 8, cap0: 'open' });
      k.use(shirt).sweep([add(sh, [-side * 0.03 * c, -0.01 * c, 0]), mix3(sh, el, 0.3), mix3(sh, el, 0.62)], [0.07 * c, 0.066 * c, 0.061 * c], { seg: 9, cap1: 'flat' });
      const d = add(hand, el, -1), dl = len(d) || 1;
      if (k.near) k.use(skin).ball(hand[0] + (d[0] / dl) * 0.035, hand[1] + (d[1] / dl) * 0.035, hand[2] + (d[2] / dl) * 0.035, 0.037 * c, 0.034 * c, 0.045 * c, 8);
    }

    const lower = p.shorts ? skin : pants;
    if (p.pedal) {
      const { thigh, shin } = p.pedal;
      const x = side * 0.09;
      k.rig(side > 0 ? RIG.thighL : RIG.thighR).use(pants).sweep([[x, 0, 0], [x * 1.05, -thigh * 0.55, 0], [x * 1.1, -thigh, 0]], [0.086, 0.076, 0.062], { seg: 10 });
      k.rig(side > 0 ? RIG.shinL : RIG.shinR).use(lower).sweep([[x * 1.1, 0, 0], [x * 1.1, -shin * 0.35, -0.012], [x * 1.1, -shin, 0]], [0.058, 0.054, 0.036], { seg: 9 });
      k.rig(side > 0 ? RIG.footL : RIG.footR);
      shoe(k, [x * 1.12, 0, 0], p.shorts ? skin : null, 1);
      k.rig(RIG.none);
      return;
    }
    const hj: V3 = [p.hip[0] + side * 0.081 * c, p.hip[1] - 0.05 * c, p.hip[2] + 0.005];
    const foot = p.feet[i];
    const kn = joint(hj, foot, 0.42 * c, 0.42 * c, [side * 0.28, 0.6, 1]);
    k.use(pants).sweep([hj, mix3(hj, kn, 0.5), mix3(hj, kn, 0.9), ...(p.shorts ? [] : [kn])], [0.084 * c, 0.081 * c, 0.068 * c, ...(p.shorts ? [] : [0.065 * c])], { seg: 10, cap1: p.shorts ? 'flat' : 'round' });
    k.use(lower).sweep([mix3(hj, kn, 0.86), kn, mix3(kn, foot, 0.35), foot], [0.058 * c, 0.061 * c, 0.057 * c, 0.038 * c], { seg: 9 });
    shoe(k, foot, p.shorts ? skin : null, c);
  });
}

/** Trainer, or a bare foot in a flip-flop when `skin` is given. Origin at the ankle, sole 7 cm below. */
function shoe(k: Kit, a: V3, skin: Surf | null, c: number) {
  if (skin) {
    k.use(skin).sweep([[a[0], a[1] - 0.03 * c, a[2] - 0.045 * c], [a[0], a[1] - 0.034 * c, a[2] + 0.06 * c], [a[0], a[1] - 0.045 * c, a[2] + 0.15 * c]], [[0.034 * c, 0.036 * c], [0.041 * c, 0.03 * c], [0.043 * c, 0.016 * c]], { seg: 8, up: [0, 1, 0] });
    k.use(S.shirt).box(a[0], a[1] - 0.066 * c, a[2] + 0.055 * c, 0.092 * c, 0.016 * c, 0.27 * c, 0.006);
  } else {
    k.use({ color: 0x2a2c31, rough: 0.7 }).sweep([[a[0], a[1] - 0.015 * c, a[2] - 0.045 * c], [a[0], a[1] - 0.025 * c, a[2] + 0.05 * c], [a[0], a[1] - 0.04 * c, a[2] + 0.155 * c]], [[0.043 * c, 0.05 * c], [0.047 * c, 0.042 * c], [0.043 * c, 0.024 * c]], { seg: 8, up: [0, 1, 0], pow: 2.6 });
    if (k.near) k.use({ color: 0xe8e6e0, rough: 0.75 }).box(a[0], a[1] - 0.066 * c, a[2] + 0.055 * c, 0.096 * c, 0.022 * c, 0.285 * c, 0.009);
  }
}

function face(k: Kit, h: V3, c: number, skin: Surf) {
  const [x, y, z] = h;
  k.use(skin).ball(x, y + 0.012 * c, z, 0.089 * c, 0.108 * c, 0.1 * c, 14);
  k.ball(x, y - 0.052 * c, z + 0.02 * c, 0.066 * c, 0.058 * c, 0.07 * c, 10);
  if (!k.near) return;
  k.ball(x, y - 0.008 * c, z + 0.103 * c, 0.014 * c, 0.02 * c, 0.016 * c, 6);
  k.sides((s) => {
    k.use(skin).ball(s * x + 0.088 * c, y - 0.002 * c, z - 0.005 * c, 0.013 * c, 0.026 * c, 0.018 * c, 6);
    k.use({ color: 0xf4f1ec, rough: 0.3 }).ball(s * x + 0.034 * c, y + 0.022 * c, z + 0.086 * c, 0.016 * c, 0.011 * c, 0.01 * c, 6);
    k.use({ color: 0x120c0a, rough: 0.2 }).ball(s * x + 0.034 * c, y + 0.022 * c, z + 0.093 * c, 0.008 * c, 0.009 * c, 0.006 * c, 6);
    k.use(S.hair).box(s * x + 0.035 * c, y + 0.043 * c, z + 0.09 * c, 0.036 * c, 0.008 * c, 0.012 * c, 0.003);
  });
  k.use({ color: 0x8a3b34, rough: 0.6 }).box(x, y - 0.052 * c, z + 0.09 * c, 0.042 * c, 0.009 * c, 0.01 * c, 0.003);
}

export function head(k: Kit, h: V3, gear: Headgear, o: { shell?: Surf; skin?: Surf; scale?: number } = {}) {
  const [x, y, z] = h;
  const c = o.scale ?? 1;
  const shell = o.shell ?? S.helmet, skin = o.skin ?? S.skin;
  const dome = (rx: number, ry: number, rz: number, from: number, to: number, a0: number, a1: number, oy = 0) =>
    k.patch((u, v) => {
      const a = a0 + (a1 - a0) * u, p = to + (from - to) * v;
      return [x + Math.sin(p) * Math.sin(a) * rx * c, y + (oy + Math.cos(p) * ry) * c, z + Math.sin(p) * Math.cos(a) * rz * c];
    }, 10, 5);

  if (gear === 'full') {
    k.use(shell).ball(x, y + 0.012 * c, z - 0.004 * c, 0.132 * c, 0.146 * c, 0.152 * c, 17);
    // Chin bar and visor.
    k.sweep([[x - 0.112 * c, y - 0.06 * c, z + 0.03 * c], [x - 0.08 * c, y - 0.078 * c, z + 0.115 * c], [x, y - 0.082 * c, z + 0.155 * c], [x + 0.08 * c, y - 0.078 * c, z + 0.115 * c], [x + 0.112 * c, y - 0.06 * c, z + 0.03 * c]], [0, 1, 2, 3, 4].map((): [number, number] => [0.022 * c, 0.036 * c]), { seg: 8, up: [0, 1, 0] });
    k.use(S.glass);
    dome(0.137, 0.15, 0.158, 1.16, 1.78, -1.22, 1.22, 0.012);
    if (k.near) {
      k.use(S.paint2);
      dome(0.134, 0.149, 0.1545, 0.05, 1.12, -0.17, 0.17, 0.012);
      k.use(S.plastic).box(x, y - 0.085 * c, z + 0.176 * c, 0.05 * c, 0.022 * c, 0.012 * c);
      k.sides((s) => k.cyl('x', [s * x + 0.134 * c, y + 0.01 * c, z + 0.035 * c], 0.018 * c, 0.01 * c, 10));
    }
    return;
  }
  face(k, h, c, skin);
  k.use(S.hair);
  if (gear === 'open') {
    dome(0.098, 0.115, 0.108, 1.2, 2.2, 1.3, 4.98, 0.0);
    k.use(shell);
    dome(0.128, 0.14, 0.142, 0, 1.52, 0, Math.PI * 2, 0.012);
    dome(0.128, 0.14, 0.142, 1.52, 1.95, 1.25, 5.03, 0.012);
    // Peak and rim.
    k.use(S.plastic).patch((u, v) => {
      const a = -1.05 + 2.1 * u;
      const r = 1 + 0.42 * v * Math.cos(a) ** 0.6;
      return [x + Math.sin(a) * 0.129 * c * (1 + 0.05 * v), y + (0.03 - 0.018 * v) * c, z + Math.cos(a) * 0.143 * c * r];
    }, 10, 1, { double: true });
    if (k.near) k.use(S.plastic).tube([[x + 0.118 * c, y + 0.0 * c, z + 0.02 * c], [x + 0.085 * c, y - 0.085 * c, z + 0.045 * c], [x, y - 0.118 * c, z + 0.055 * c], [x - 0.085 * c, y - 0.085 * c, z + 0.045 * c], [x - 0.118 * c, y, z + 0.02 * c]], 0.006 * c, { seg: 5, steps: 8 });
  } else if (gear === 'cap') {
    dome(0.095, 0.112, 0.106, 1.1, 2.05, 1.35, 4.93, 0.004);
    k.use(shell);
    dome(0.097, 0.118, 0.11, 0, 1.42, 0, Math.PI * 2, 0.012);
    k.patch((u, v) => {
      const a = -0.95 + 1.9 * u;
      return [x + Math.sin(a) * (0.096 + 0.01 * v) * c, y + (0.033 - 0.022 * v) * c, z + (Math.cos(a) * 0.108 + 0.085 * v * Math.cos(a * 0.9)) * c];
    }, 8, 2, { double: true });
  } else if (gear === 'straw') {
    dome(0.095, 0.112, 0.106, 1.1, 2.05, 1.35, 4.93, 0.004);
    k.use({ color: 0xd9b96f, rough: 0.92 }).lathe('y', [x, y + 0.035 * c, z], [[0.2 * c, -0.022 * c], [0.215 * c, -0.012 * c], [0.17 * c, 0.002 * c], [0.108 * c, 0.008 * c], [0.1 * c, 0.055 * c], [0.075 * c, 0.092 * c], [0, 0.1 * c]], 18, { crease: 0.6 });
    k.lathe('y', [x, y + 0.03 * c, z], [[0.09 * c, 0.004 * c], [0.2 * c, -0.02 * c]].reverse() as [number, number][], 18);
    k.use(S.shirt).lathe('y', [x, y + 0.045 * c, z], [[0.108 * c, 0], [0.104 * c, 0.022 * c]], 18);
  } else {
    dome(0.099, 0.122, 0.112, 0, 0.95, 0, Math.PI * 2, 0.008);
    dome(0.099, 0.122, 0.112, 0.95, 2.25, 1.15, 5.13, 0.008);
    if (gear === 'pony') k.sweep([[x, y + 0.03 * c, z - 0.1 * c], [x, y - 0.03 * c, z - 0.16 * c], [x, y - 0.16 * c, z - 0.155 * c], [x, y - 0.27 * c, z - 0.13 * c]], [0.025 * c, 0.042 * c, 0.036 * c, 0.012 * c], { seg: 8 });
  }
}

/** Someone who jumped off and is having words with the player: one fist up, one on the hip. Origin at the feet. */
export function complainer(): Kit {
  const k = new Kit(true);
  const pose: Pose = { hip: [0, 0.92, 0], lean: 0.05, hands: [[0.27, 0.98, 0.08], [0, 0, 0]], feet: [[0.13, 0.075, 0.04], [-0.12, 0.075, -0.06]], elbows: 1.6, oneArm: true };
  body(k, pose);
  const sh: V3 = [-0.178, 1.33, 0.02], el: V3 = [-0.36, 1.5, 0.13], fist: V3 = [-0.31, 1.76, 0.2];
  k.rig(RIG.fist, sh[0], sh[1], sh[2]);
  k.use(S.skin).sweep([mix3(sh, el, 0.35), el, mix3(el, fist, 0.5), fist], [0.047, 0.042, 0.04, 0.03], { seg: 9 }).ball(fist[0], fist[1] + 0.045, fist[2] + 0.01, 0.045, 0.047, 0.045, 10);
  k.use(S.shirt).sweep([[sh[0] + 0.03, sh[1] - 0.01, sh[2]], mix3(sh, el, 0.35), mix3(sh, el, 0.68)], [0.07, 0.066, 0.061], { seg: 9, cap1: 'flat' });
  k.rig(RIG.none);
  k.part(3);
  head(k, headOf(pose), 'full');
  k.part(4);
  head(k, headOf(pose), 'open');
  k.part(0);
  return k;
}
