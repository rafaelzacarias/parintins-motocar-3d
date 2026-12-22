/** Motorcycle half: frame, tank, saddle, side covers and foot controls. */
import { Vector3 } from 'three';
import type { Loadout } from '../contracts';
import { decalRect } from './atlas';
import { TEAM_PAINT } from './canvas';
import { type Kit, type P2, type Part, S, type V3, circle, hull, rrect } from './kit';
import { paintUv } from './paint';
import { B, steerPt } from './rig';

const SIDES = [1, -1] as const;

function frame(k: Kit, l: Loadout) {
  const wear = l.engine === 0 ? 0.34 : 0;
  k.on(B.body).use(S.frame, l.engine === 4 ? 0x8d1016 : undefined, { wear });
  const h0 = steerPt(0, 0.018, 0), h1 = steerPt(0, 0.15, 0);
  k.cyl(h0, h1, 0.029, undefined, { seg: 18 });
  k.use(S.steel, undefined, { wear });
  const axis: V3 = [0, h1[1] - h0[1], h1[2] - h0[2]];
  k.lathe(h0, axis, [[0.024, -0.002], [0.033, 0], [0.033, 0.012], [0.029, 0.014]], { seg: 18 }).lathe(steerPt(0, 0.138, 0), axis, [[0.029, 0], [0.033, 0.002], [0.033, 0.014], [0.02, 0.016]], { seg: 18 });
  k.use(S.frame, l.engine === 4 ? 0x8d1016 : undefined, { wear });
  // Backbone, downtube and split cradle.
  k.pipe([[0, 0.925, 0.76], [0, 0.835, 0.5], [0, 0.755, 0.32]], 0.019, { bend: 0.1, sides: 10 });
  k.pipe([[0, 0.862, 0.79], [0, 0.5, 0.668]], 0.0175, { sides: 10 });
  k.push(0, 0.845, 0.735, 0, -Math.PI / 2).plate([[0.045, 0.045], [-0.12, 0.035], [0.02, -0.12]], 0.007, { holes: [circle(0.013, 10, -0.005, 0.0)] }).pop();
  for (const s of SIDES) {
    k.pipe([[0, 0.53, 0.676], [s * 0.06, 0.44, 0.655], [s * 0.085, 0.24, 0.6], [s * 0.088, 0.228, 0.22], [s * 0.1, 0.34, 0.08], [s * 0.118, 0.69, 0.05]], 0.0135, { bend: 0.06 });
    k.pipe([[0, 0.775, 0.37], [s * 0.085, 0.735, 0.28], [s * 0.118, 0.715, 0.08], [s * 0.12, 0.712, -0.03]], 0.0135, { bend: 0.06 });
    k.pipe([[s * 0.09, 0.725, 0.24], [s * 0.094, 0.5, 0.13], [s * 0.095, 0.33, 0.09]], 0.011);
    k.push(s * 0.086, 0.27, 0.245, 0, -Math.PI / 2).plate(hull([[0, 0, 0.03], [0.05, 0.06, 0.018], [-0.06, -0.03, 0.02]]), 0.006).pop();
    k.use(S.steel, undefined, { wear }).bolt([s * 0.09, 0.27, 0.245], [s, 0, 0], 0.009).use(S.frame, l.engine === 4 ? 0x8d1016 : undefined, { wear });
  }
  k.pipe([[-0.118, 0.7, -0.02], [0.118, 0.7, -0.02]], 0.012);

  // Battery box, airbox and wiring loom between the covers.
  k.use(S.plastic).box(0, 0.6, 0.15, 0.17, 0.17, 0.19, { b: 0.014 }).box(0, 0.6, 0.29, 0.13, 0.13, 0.1, { b: 0.02 });
  k.use(S.rubber, 0x141416).tube([[0.05, 0.86, 0.74], [0.045, 0.8, 0.5], [0.06, 0.73, 0.33], [0.07, 0.67, 0.18]], 0.0065, { sides: 6 });
  k.use(S.gloss).lathe([-0.03, 0.735, 0.62], [1, 0, 0], [[0, 0], [0.02, 0], [0.02, 0.052], [0, 0.052]], { seg: 14 });

  // Pegs, rear brake pedal, gear lever.
  k.use(S.steel, undefined, { wear }).cyl([-0.2, 0.312, 0.3], [0.2, 0.312, 0.3], 0.0105, undefined, { seg: 8 });
  for (const s of SIDES) {
    const ribs: P2[] = [[0.011, 0]];
    for (let i = 0; i < 6; i++) ribs.push([0.0185, 0.004 + i * 0.016], [0.0185, 0.013 + i * 0.016], [0.0155, 0.0145 + i * 0.016]);
    ribs.push([0.0185, 0.1], [0, 0.102]);
    k.use(S.rubber).lathe([s * 0.165, 0.318, 0.3], [s, 0.04, 0], ribs, { seg: 10, crease: 0.5 }).use(S.steel, undefined, { wear });
  }
  k.tube([[-0.15, 0.312, 0.27], [-0.165, 0.29, 0.34], [-0.185, 0.285, 0.43]], 0.0065, { sides: 6, caps: true }).box(-0.195, 0.292, 0.445, 0.05, 0.012, 0.028, { b: 0.004 });
  k.tube([[0.142, 0.345, 0.42], [0.155, 0.35, 0.46], [0.16, 0.345, 0.5]], 0.0055, { sides: 6 }).use(S.rubber).cyl([0.148, 0.345, 0.5], [0.2, 0.345, 0.5], 0.0095, undefined, { seg: 10 });
}

interface Section {
  z: number;
  w: number;
  y0: number;
  y1: number;
  n: number;
}

function tank(k: Kit, l: Loadout) {
  const big = l.tank >= 1;
  const sec: Section[] = big
    ? [{ z: 0.292, w: 0.05, y0: 0.765, y1: 0.83, n: 2.1 }, { z: 0.31, w: 0.088, y0: 0.752, y1: 0.868, n: 2.2 }, { z: 0.37, w: 0.13, y0: 0.742, y1: 0.922, n: 2.4 }, { z: 0.45, w: 0.158, y0: 0.742, y1: 0.968, n: 2.5 },
      { z: 0.54, w: 0.176, y0: 0.748, y1: 1.0, n: 2.6 }, { z: 0.62, w: 0.178, y0: 0.77, y1: 1.012, n: 2.6 }, { z: 0.685, w: 0.158, y0: 0.798, y1: 1.0, n: 2.5 }, { z: 0.73, w: 0.12, y0: 0.828, y1: 0.97, n: 2.4 }, { z: 0.752, w: 0.074, y0: 0.855, y1: 0.94, n: 2.2 }, { z: 0.757, w: 0.03, y0: 0.88, y1: 0.915, n: 2 }]
    : [{ z: 0.325, w: 0.036, y0: 0.78, y1: 0.825, n: 2 }, { z: 0.34, w: 0.066, y0: 0.762, y1: 0.85, n: 2.1 }, { z: 0.395, w: 0.1, y0: 0.752, y1: 0.89, n: 2.3 }, { z: 0.47, w: 0.128, y0: 0.752, y1: 0.93, n: 2.4 },
      { z: 0.55, w: 0.146, y0: 0.762, y1: 0.96, n: 2.5 }, { z: 0.625, w: 0.148, y0: 0.782, y1: 0.974, n: 2.5 }, { z: 0.685, w: 0.132, y0: 0.805, y1: 0.968, n: 2.4 }, { z: 0.73, w: 0.1, y0: 0.832, y1: 0.945, n: 2.3 }, { z: 0.75, w: 0.06, y0: 0.858, y1: 0.922, n: 2.1 }, { z: 0.755, w: 0.024, y0: 0.878, y1: 0.902, n: 2 }];
  // Smooth the control sections into a fine stack.
  const curve = (f: (s: Section) => number, t: number) => {
    const i = Math.min(sec.length - 2, Math.floor(t)), u = t - i;
    const p = (j: number) => f(sec[Math.min(sec.length - 1, Math.max(0, j))]);
    const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  };
  const N = 22, C = 12;
  const z0 = sec[0].z, z1 = sec[sec.length - 1].z;
  k.on(B.body).into('paint').use(S.coat);
  for (const s of SIDES) {
    const rings: Vector3[][] = [];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * (sec.length - 1);
      const z = curve((q) => q.z, t), w = curve((q) => q.w, t), y0 = curve((q) => q.y0, t), y1 = curve((q) => q.y1, t), n = curve((q) => q.n, t);
      const cy = (y0 + y1) / 2, hy = (y1 - y0) / 2;
      rings.push(Array.from({ length: C }, (_, j) => {
        const a = (j / (C - 1)) * Math.PI - Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
        // Belly pinched for the knees, widest just above the middle.
        const x = j === 0 || j === C - 1 ? 0 : s * w * Math.abs(ca) ** (2 / n) * (1 - 0.1 * Math.max(0, -sa));
        return new Vector3(x, cy + hy * Math.sign(sa) * Math.abs(sa) ** (2 / n), z);
      }));
    }
    k.map((p) => {
      const cy = 0.86;
      const t = (Math.atan2(p.y - cy, Math.abs(p.x)) + Math.PI / 2) / Math.PI;
      const u = (z1 - p.z) / (z1 - z0);
      return s > 0 ? paintUv('tankL', u, t) : paintUv('tankR', 1 - u, t);
    });
    k.loft(rings, { open: true, flip: s < 0, sym: true, });
  }
  k.map(null).into('solid');
  const top = big ? 1.008 : 0.971, zc = 0.6;
  k.use(S.chrome, undefined, { wear: l.engine === 0 && !big ? 0.3 : 0 }).lathe([0, top - 0.004, zc], [0, 1, -0.06], [[0.034, 0], [0.036, 0.006], [0.031, 0.012], [0.028, 0.012], [0.026, 0.017], [0.01, 0.02], [0, 0.02]], { seg: 20, crease: 0.8 });
  k.use(S.gloss).lathe([0, top + 0.015, zc], [0, 1, -0.06], [[0.007, 0], [0.006, 0.003], [0, 0.003]], { seg: 10 });
  // Chrome belt along the weld seam, knee rubbers and petcock.
  k.use(S.rubber);
  for (const s of SIDES) k.push(s * (big ? 0.142 : 0.112), big ? 0.838 : 0.828, 0.41, 0, s * (Math.PI / 2 - (big ? 0.33 : 0.36)), 0).plate(hull([[-0.05, -0.012, 0.024], [0.035, 0.004, 0.034]]), 0.014, { b: 0.006 }).pop();
  k.use(S.alu).box(0.06, 0.74, 0.42, 0.02, 0.03, 0.022).use(S.rubber, 0x221c16).tube([[0.06, 0.728, 0.42], [0.066, 0.68, 0.41], [0.035, 0.645, 0.38]], 0.005, { sides: 6 });
  if (big) {
    // Leather strap and buckle over the long-range tank.
    k.use(S.leather, 0x4a2a17).ribbon([[0.172, 0.83, 0.5], [0.178, 0.9, 0.5], [0.15, 0.965, 0.5], [0.08, 0.997, 0.5], [0, 1.0, 0.5], [-0.08, 0.997, 0.5], [-0.15, 0.965, 0.5], [-0.178, 0.9, 0.5], [-0.172, 0.83, 0.5]], [0, 0, 1], 0.026, { seg: 26 });
    k.use(S.chrome).box(0.11, 0.991, 0.5, 0.03, 0.006, 0.036, { rz: -0.42 });
  }
}

/** Extra fuel: strapped jerrycan, then an outboard boat tank with an alloy side tank. */
function reserves(k: Kit, l: Loadout) {
  if (l.tank < 2) return;
  k.on(B.body);
  // The speaker wall owns the shelf beside the rider, so the can moves down to the frame.
  const low = l.sound === 3, y = low ? 0.33 : 0.735, z = 0.065;
  k.use(S.frame).box(0.47, y - 0.012, z, 0.34, 0.012, 0.17).pipe([[0.32, y - 0.02, z], [0.24, y - 0.05, z], [0.13, 0.36, z]], 0.01);
  if (!low) k.pipe([[0.6, y - 0.02, z], [0.6, 0.62, -0.03]], 0.01);
  else k.pipe([[0.6, y - 0.02, z], [0.6, 0.6, -0.06]], 0.01);
  if (l.tank === 2) {
    k.push(0.47, y, z);
    k.use(S.coat, 0xc3211b, { wear: 0.12 }).plate([[-0.14, 0], [0.14, 0], [0.14, 0.3], [0.09, 0.345], [-0.14, 0.345]], 0.12, { b: 0.018 });
    for (const s of SIDES) {
      // Pressed cross in the flanks.
      k.push(0, 0.165, s * 0.0605, 0, s < 0 ? Math.PI : 0).box(0, 0, 0, 0.27, 0.016, 0.007, { rz: 0.78, b: 0.003 }).box(0, 0, 0, 0.27, 0.016, 0.007, { rz: -0.78, b: 0.003 });
      k.use(S.decal).card(rrect(0.13, 0.05, 0.008), decalRect('fuel'), 0.0048).use(S.coat, 0xc3211b, { wear: 0.12 }).pop();
    }
    for (const x of [-0.05, -0.02, 0.01]) k.pipe([[x - 0.045, 0.335, 0], [x - 0.045, 0.375, 0], [x + 0.045, 0.375, 0], [x + 0.045, 0.335, 0]], 0.0065, { bend: 0.015, sides: 6 });
    k.use(S.steel).cyl([0.112, 0.31, 0], [0.13, 0.35, 0], 0.019, undefined, { seg: 12 });
    k.use(S.rubber).ribbon([[-0.145, 0.2, 0.064], [0.145, 0.2, 0.064]], [0, 1, 0], 0.025, { seg: 1 }).ribbon([[0.145, 0.2, -0.064], [-0.145, 0.2, -0.064]], [0, 1, 0], 0.025, { seg: 1 });
    k.pop();
    return;
  }
  k.push(0.47, y, z);
  k.use(S.coat, 0xe2431b);
  const body: [number, number][] = [[1, 0], [1.02, 0.03], [1.02, 0.12], [0.96, 0.2], [0.7, 0.25], [0.35, 0.262]];
  k.loft(body.map(([f, h]) => rrect(0.33 * f, 0.155 * Math.min(1, f + 0.05), 0.05 * f, 4).map(([x, zz]) => new Vector3(x, h, zz))), { cap0: true, cap1: true });
  k.use(S.gloss).lathe([0.07, 0.25, 0], [0, 1, 0], [[0.026, 0], [0.028, 0.012], [0.024, 0.02], [0, 0.02]], { seg: 14 });
  k.pipe([[-0.1, 0.235, 0], [-0.1, 0.285, 0], [0.01, 0.285, 0], [0.01, 0.25, 0]], 0.009, { bend: 0.02 });
  for (const s of SIDES) k.push(0, 0.095, s * 0.0795, 0, s < 0 ? Math.PI : 0).use(S.decal).card(rrect(0.17, 0.064, 0.008), decalRect('fuel')).pop();
  k.pop();
  // Hose with its primer bulb.
  k.use(S.rubber, 0x1a1a1c).tube([[0.5, y + 0.255, z], [0.42, y + 0.29, z + 0.05], [0.28, y + 0.12, z + 0.1], [0.15, 0.68, 0.3], [0.06, 0.66, 0.38]], 0.0065, { sides: 7 });
  k.use(S.rubber, 0x26282c).ball(0.35, y + 0.215, z + 0.078, 0.019, 0.034, 0.019, { seg: 12 });
  // Polished side tank opposite.
  k.use(S.polished).lathe([-0.27, 0.49, 0.06], [-1, 0, 0], [[0, 0], [0.08, 0.004], [0.095, 0.02], [0.095, 0.3], [0.08, 0.316], [0, 0.32]], { seg: 26, crease: 0.9 });
  k.use(S.frame);
  for (const x of [-0.34, -0.52]) k.lathe([x, 0.49, 0.06], [-1, 0, 0], [[0.0955, 0], [0.099, 0.001], [0.099, 0.022], [0.0955, 0.023]], { seg: 26 }).pipe([[x - 0.01, 0.58, 0.05], [x - 0.01, 0.605, -0.08]], 0.009);
  k.use(S.chrome).cyl([-0.43, 0.58, 0.06], [-0.43, 0.603, 0.06], 0.022, undefined, { seg: 14 });
  k.use(S.rubber).tube([[-0.28, 0.45, 0.08], [-0.2, 0.47, 0.18], [-0.08, 0.6, 0.33]], 0.0055, { sides: 6 });
}

function saddle(k: Kit, l: Loadout) {
  const T = TEAM_PAINT[l.team];
  k.on(B.body).use(S.leather, l.engine === 0 ? 0x2b2320 : undefined, { wear: l.engine === 0 ? 0.22 : 0 });
  const N = 28, seg = 16, rings: Vector3[][] = [];
  const top: P2[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = 0.395 - t * 0.418;
    const end = Math.min(1, Math.min(t, 1 - t) * 9), e = Math.sqrt(1 - (1 - end) ** 2) * 0.97 + 0.03;
    const w = (0.074 + 0.068 * Math.min(1, t * 1.9) ** 0.8) * (0.8 + 0.2 * e);
    const rib = t > 0.16 && t < 0.9 ? Math.abs(Math.sin((t - 0.16) * Math.PI * 7.45)) ** 0.6 * 0.005 : 0;
    const y1 = 0.778 + 0.012 * Math.cos(t * 5.2) + 0.03 * Math.max(0, t - 0.72) * 3 + rib - (1 - e) * 0.035, y0 = 0.715 + (1 - e) * 0.015;
    top.push([z, w]);
    const cy = (y0 + y1) / 2, hy = (y1 - y0) / 2;
    rings.push(Array.from({ length: seg }, (_, j) => {
      const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      return new Vector3(Math.sign(c) * Math.abs(c) ** 0.72 * w * (s < 0 ? 0.94 : 1), cy + Math.sign(s) * Math.abs(s) ** 0.72 * hy, z);
    }));
  }
  k.loft(rings, { cap0: true, cap1: true });
  // Piping in team colour and a chrome trim rail with studs.
  k.use(S.coat, T.hex);
  for (const s of SIDES) k.tube(top.filter((_, i) => i % 4 === 1).map(([z, w]) => [s * w * 0.985, 0.752, z] as V3), 0.0034, { sides: 4, seg: 12 });
  k.use(S.chrome, undefined, { wear: l.engine === 0 ? 0.45 : 0 });
  for (const s of SIDES) {
    k.tube(top.filter((_, i) => i % 4 === 1).map(([z, w]) => [s * w * 0.965, 0.722, z] as V3), 0.0048, { sides: 5, seg: 12 });
    for (let i = 5; i < N - 3; i += 5) k.lathe([s * top[i][1] * 0.985, 0.737, top[i][0]], [s, 0, 0], [[0.005, 0], [0.004, 0.0025], [0, 0.003]], { seg: 7, crease: 1.2 });
  }
}

function covers(k: Kit, l: Loadout) {
  const shape: P2[] = [[0.335, 0.7], [0.03, 0.704], [0.0, 0.655], [0.035, 0.545], [0.12, 0.488], [0.27, 0.47], [0.335, 0.54]];
  // Rounded corners.
  const round: P2[] = hull(shape.map(([z, y]) => [z, y, 0.02]), 14);
  const zs = round.map((p) => p[0]), ys = round.map((p) => p[1]);
  const z0 = Math.min(...zs), z1 = Math.max(...zs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  for (const s of SIDES) {
    k.on(s > 0 ? B.body : B.cover).into('paint').use(S.coat, 0xffffff, { wear: l.engine === 0 ? 0.1 : 0 });
    k.map((p) => paintUv('cover', s > 0 ? (z1 - p.z) / (z1 - z0) : (p.z - z0) / (z1 - z0), (p.y - y0) / (y1 - y0)));
    k.push(s * 0.124, 0, 0, 0, -Math.PI / 2).plate(round, 0.018, { b: 0.008 }).map(null).into('solid').pop();
    k.use(S.steel).bolt([s * 0.132, 0.565, 0.31], [s, 0, 0], 0.0085).bolt([s * 0.132, 0.675, 0.06], [s, 0, 0], 0.0085);
  }
  // Grab rail wrapping the tail of the saddle.
  k.on(B.body).use(S.chrome, undefined, { wear: l.engine === 0 ? 0.35 : 0 });
  k.pipe([[0.128, 0.7, 0.14], [0.16, 0.742, 0.06], [0.162, 0.765, -0.02], [-0.162, 0.765, -0.02], [-0.16, 0.742, 0.06], [-0.128, 0.7, 0.14]], 0.0075, { bend: 0.04 });
}

export const BIKE_PARTS: readonly Part[] = [
  { id: 'frame', key: (l) => `${l.engine === 0}|${l.engine === 4}`, build: frame },
  { id: 'tank', key: (l) => `${l.tank >= 1}|${l.engine === 0}`, build: tank },
  { id: 'reserves', key: (l) => `${l.tank}|${l.sound === 3}`, build: reserves },
  { id: 'saddle', key: (l) => `${l.team}|${l.engine === 0}`, build: saddle },
  { id: 'covers', key: (l) => `${l.engine === 0}`, build: covers },
];
