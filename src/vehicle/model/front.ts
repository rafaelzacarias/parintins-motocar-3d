/** Everything that steers: fork, front mudguard, headlight, handlebar and the trinkets hanging from it. */
import { Vector3 } from 'three';
import type { Loadout } from '../contracts';
import { SOFT, GLOW, type Kit, type P2, type Part, S, type V3, circle, hull, rrect } from './kit';
import { decalRect } from './atlas';
import { TEAM_PAINT } from './canvas';
import { paintUv } from './paint';
import { B, BOOT_LEN, FORK_Y, FORK_Z, GRIP_DIR, MIRROR, RAKE, REST, steerPt } from './rig';
import { MOTOCAR as M } from '../spec';

const LEG = 0.085;
const SIDES = [1, -1] as const;
const ss = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function fork(k: Kit, t: number, brakes: number) {
  k.on(B.steer).pushM(REST[B.steer]);
  const yoke = hull([[LEG, FORK_Z, 0.029], [-LEG, FORK_Z, 0.029], [0, -0.004, 0.03]]);
  k.use(t === 0 ? S.frame : t === 3 ? S.gold : S.alu, undefined, { wear: t === 0 ? 0.3 : 0 });
  for (const [y, h] of [[0, 0.03], [0.165, 0.022]] as const) k.push(0, y, 0, Math.PI / 2).plate(yoke, h, { b: 0.004 }).pop();
  k.use(S.polished).lathe([0, 0.176, 0], [0, 1, 0], [[0.02, 0], [0.02, 0.008], [0.012, 0.012], [0, 0.012]], { seg: 6 });
  k.use(S.steel);
  for (const s of SIDES) {
    k.bolt([s * LEG, 0.176, FORK_Z], [0, 1, 0], 0.011).bolt([s * 0.05, 0.02, FORK_Z + 0.027], [0, 0, 1], 0.006);
    const x = s * LEG;
    if (t < 3) k.use(S.chrome, undefined, { wear: t === 0 ? 0.35 : 0 }).cyl([x, -0.4, FORK_Z], [x, 0.176, FORK_Z], t === 2 ? 0.0175 : 0.0155, undefined, { seg: 14 });
    else {
      // Upside-down rally fork: thick gold tubes above, slim chrome below.
      k.use(S.gold).lathe([x, -0.26, FORK_Z], [0, 1, 0], [[0.02, 0], [0.026, 0.004], [0.026, 0.05], [0.0235, 0.06], [0.0235, 0.43], [0.021, 0.436]], { seg: 16 });
      k.use(S.gloss).lathe([x, -0.275, FORK_Z], [0, 1, 0], [[0.0165, 0], [0.024, 0.003], [0.024, 0.016]], { seg: 14 });
    }
  }
  if (t < 2) {
    const n = 7, ribs: P2[] = [[0.0205, 0]];
    for (let i = 0; i < n; i++) ribs.push([0.0275 - i * 0.0002, ((i + 0.5) / n) * BOOT_LEN], [0.0215, ((i + 1) / n) * BOOT_LEN]);
    k.on(B.boot).use(S.rubber, t === 0 ? 0x34312e : 0x1a1a1c, { wear: t === 0 ? 0.45 : 0 });
    for (const s of SIDES) k.lathe([s * LEG, -0.02, FORK_Z], [0, -1, 0], ribs.map(([r, h]) => [r, h] as P2), { seg: 14, crease: 0.4 });
  }

  // Sliders and axle ride with the wheel.
  k.on(B.fork);
  for (const s of SIDES) {
    const x = s * LEG;
    if (t < 3) {
      k.use(t === 2 ? S.polished : S.alu, t === 2 ? 0x2f6fd8 : t === 0 ? 0x8f8d88 : undefined, { wear: t === 0 ? 0.3 : 0 });
      k.lathe([x, FORK_Y - 0.03, FORK_Z], [0, 1, 0], [[0, 0], [0.018, 0], [0.027, 0.012], [0.027, 0.05], [0.0225, 0.072], [0.0225, 0.31], [0.0255, 0.322], [0.0255, 0.352], [0.019, 0.358]], { seg: 16 });
    } else {
      k.use(S.chrome).cyl([x, FORK_Y + 0.02, FORK_Z], [x, -0.2, FORK_Z], 0.0155, undefined, { seg: 14 });
      k.use(S.polished).lathe([x, FORK_Y - 0.03, FORK_Z], [0, 1, 0], [[0, 0], [0.02, 0], [0.03, 0.014], [0.028, 0.055], [0.019, 0.075], [0.019, 0.095], [0.0155, 0.1]], { seg: 14 });
      k.use(S.plastic, 0x141518).push(x, FORK_Y + 0.17, FORK_Z + 0.017).plate(rrect(0.046, 0.21, 0.016), 0.012, { b: 0.005 }).pop();
    }
    k.use(S.steel).bolt([s * 0.112, FORK_Y, FORK_Z], [s, 0, 0], 0.013);
    k.use(S.steel).bolt([x, FORK_Y + 0.0, FORK_Z + 0.027], [0, 0, 1], 0.006);
  }
  k.use(S.steel).cyl([-0.115, FORK_Y, FORK_Z], [0.115, FORK_Y, FORK_Z], 0.0085, undefined, { seg: 8 });
  k.use(S.frame).pipe([[-LEG, -0.31, 0.06], [-LEG, -0.262, 0.086], [LEG, -0.262, 0.086], [LEG, -0.31, 0.06]], 0.007, { bend: 0.03 });

  if (brakes < 2) {
    // Drum back plate with its actuating arm.
    k.use(brakes ? S.polished : S.alu, brakes ? undefined : 0x7d7a74, { wear: brakes ? 0 : 0.45 });
    const r = brakes ? 0.074 : 0.06;
    k.lathe([-0.036, FORK_Y, FORK_Z], [-1, 0, 0], [[r, 0], [r, 0.006], [r * 0.8, 0.012], [r * 0.3, 0.016], [0, 0.016]], { seg: 22 });
    k.use(S.steel).push(-0.058, FORK_Y + 0.02, FORK_Z - 0.045, 0.5, Math.PI / 2).plate(hull([[0, 0, 0.011], [0.018, 0.06, 0.007]]), 0.005).pop();
    k.box(-0.055, FORK_Y + 0.05, FORK_Z + 0.03, 0.014, 0.07, 0.02);
  } else {
    for (const s of brakes === 3 ? SIDES : ([1] as const)) {
      k.use(S.coat, brakes === 3 ? 0xd8171e : 0xe9b32a).push(s * 0.054, FORK_Y + 0.078, FORK_Z - 0.066, -0.7);
      k.box(s * 0.013, 0, 0, 0.02, 0.092, 0.05, { b: 0.008 }).box(s * -0.012, 0, 0, 0.014, 0.08, 0.044, { b: 0.006 }).box(0, 0.034, 0.012, 0.036, 0.016, 0.022);
      k.use(S.steel);
      for (const y of [-0.022, 0.022]) k.lathe([s * 0.0225, y, 0], [s, 0, 0], [[0.014, 0], [0.014, 0.003], [0.009, 0.004], [0, 0.003]], { seg: 12 });
      k.bolt([s * 0.023, 0.04, 0.012], [s, 0, 0], 0.005).bolt([s * 0.023, -0.04, 0.012], [s, 0, 0], 0.005).pop();
      k.use(S.alu).push(s * 0.066, FORK_Y + 0.085, FORK_Z - 0.03).box(0, 0, 0, 0.012, 0.07, 0.05).pop();
    }
  }
  k.pop();
}

function mudguard(k: Kit, l: Loadout) {
  const c: V3 = [0, M.frontR, M.frontZ], R = M.frontR + 0.03;
  const long = l.engine < 3;
  const a0 = long ? -1.8 : -1.25, a1 = long ? 0.62 : 0.5;
  const w = l.tires === 3 ? 0.062 : 0.057;
  k.on(B.guard).into('paint').use(S.coat).map((p, u) => paintUv('gen', 0.04 + u / 1.5, 0.5 + p.x / 0.8));
  k.fender(c, R, a0, a1, w, { crown: 0.017, seg: 20 });
  k.map(null).into('solid');
  // Wire stays and the rubber flap.
  k.use(S.steel, undefined, { wear: l.engine === 0 ? 0.5 : 0 });
  const at = (a: number, r = R): V3 => [0, c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r];
  for (const s of SIDES) for (const a of long ? [a0 + 0.12, a0 + 0.7] : [a0 + 0.12]) {
    const p = at(a, R - 0.016);
    k.pipe([[s * (w + 0.002), p[1], p[2]], [s * (w + 0.008), p[1] * 0.75 + c[1] * 0.25, p[2] * 0.75 + c[2] * 0.25], [s * 0.106, c[1], c[2]]], 0.0036, { bend: 0.03, sides: 5 });
    k.bolt([s * (w + 0.002), p[1], p[2]], [s, 0, 0], 0.005);
  }
  k.use(S.frame);
  for (const s of SIDES) k.push(s * (w + 0.007), c[1] + R * 0.93, c[2] - 0.045).box(0, -0.02, 0, 0.006, 0.05, 0.045).bolt([s * 0.003, -0.02, 0.01], [s, 0, 0], 0.005).pop();
  const e = at(a0);
  k.push(0, e[1] - 0.034, e[2] - 0.004, 0.1).use(S.rubber).plate([[-w * 0.9, 0.05], [w * 0.9, 0.05], [w * 1.05, -0.055], [-w * 1.05, -0.055]], 0.005);
  k.push(0, 0, -0.0032, 0, Math.PI).use(S.decal).card(rrect(0.066, 0.066, 0.01), decalRect('flap')).pop().pop();
}

function headlight(k: Kit, l: Loadout) {
  const t = l.lights, y = 0.982, z = 0.815;
  const R = t === 0 ? 0.078 : 0.09;
  k.on(B.steer);
  k.use(t === 0 ? S.coat : t === 1 ? S.chrome : S.gloss, t === 0 ? 0x33302d : undefined, { wear: t === 0 ? 0.4 : 0 });
  k.lathe([0, y, z], [0, 0, 1], [[0, 0], [R * 0.34, 0.003], [R * 0.62, 0.022], [R * 0.82, 0.052], [R * 0.94, 0.09], [R * 0.98, 0.122]], { seg: 28, crease: 1.2 });
  k.use(S.chrome, undefined, { wear: t === 0 ? 0.3 : 0 }).lathe([0, y, z + 0.116], [0, 0, 1], [[R * 0.97, 0], [R * 1.07, 0.004], [R * 1.09, 0.012], [R * 1.05, 0.02], [R * 0.95, 0.022]], { seg: 28, crease: 1.2 });
  // Reflector bowl and bulb.
  k.use(S.chrome, t === 0 ? 0x9a8f6a : 0xb9bdc4, { glow: GLOW.head }).lathe([0, y, z + 0.132], [0, 0, 1], [[R * 0.95, 0], [R * 0.75, -0.022], [R * 0.4, -0.044], [0, -0.052]], { seg: 24, crease: 1.2 });
  k.use(S.lens, 0xffffff, { glow: GLOW.head });
  if (t < 2) k.ball(0, y, z + 0.1, 0.015, 0.015, 0.02, { seg: 10 });
  else {
    k.ball(0, y, z + 0.108, 0.034, 0.034, 0.022, { seg: 16 });
    k.lathe([0, y, z + 0.138], [0, 0, 1], [[R * 0.9, 0], [R * 0.86, 0.004], [R * 0.78, 0.004], [R * 0.74, 0]], { seg: 28 });
  }
  k.into('glass').use(S.lens, t === 0 ? 0xf2e6c0 : 0xf4f9ff).lathe([0, y, z + 0.137], [0, 0, 1], [[R * 0.95, 0], [R * 0.72, 0.013], [R * 0.4, 0.021], [0, 0.024]], { seg: 24, crease: 1.4 }).into('solid');
  if (t === 1) k.use(S.chrome).lathe([0, y + R + 0.004, z + 0.09], [0, 0, 1], [[0, 0], [0.012, 0.003], [0.012, 0.03], [0, 0.05]], { seg: 10, crease: 1.2 });

  k.use(S.frame);
  for (const s of SIDES) {
    k.push(s * (R + 0.006), y - 0.004, z + 0.02, 0, Math.PI / 2).plate(hull([[-0.045, 0, 0.012], [0.02, 0.03, 0.016], [0.02, -0.03, 0.016]]), 0.005).pop();
    k.use(S.steel).bolt([s * (R + 0.008), y, z + 0.0], [s, 0, 0], 0.008).use(S.frame);
    // Bullet indicators.
    const ix = s * (R + 0.075), iy = y - 0.055, iz = z + 0.03;
    k.use(S.rubber).cyl([s * (R * 0.9), iy + 0.005, iz], [ix - s * 0.02, iy, iz], 0.007, 0.009, { seg: 8 });
    k.use(l.engine === 0 ? S.gloss : S.chrome).lathe([ix, iy, iz - 0.034], [0, 0, 1], [[0, 0], [0.014, 0.004], [0.024, 0.024], [0.026, 0.04]], { seg: 14, crease: 1.2 });
    k.use(S.lens, 0xff8a14, { glow: s > 0 ? GLOW.indL : GLOW.indR }).lathe([ix, iy, iz + 0.006], [0, 0, 1], [[0.0245, 0], [0.022, 0.012], [0.012, 0.021], [0, 0.023]], { seg: 14, crease: 1.4 });
  }
  if (t === 2) {
    // Twin auxiliary spots under the headlight.
    for (const s of SIDES) {
      k.use(S.gloss).lathe([s * 0.135, 0.868, z + 0.05], [0, 0, 1], [[0, 0], [0.022, 0.004], [0.032, 0.022], [0.034, 0.048]], { seg: 16, crease: 1.2 });
      k.use(S.lens, 0xfdfbff, { glow: GLOW.spot }).lathe([s * 0.135, 0.868, z + 0.098], [0, 0, 1], [[0.033, 0], [0.026, 0.006], [0, 0.01]], { seg: 16, crease: 1.4 });
      k.use(S.frame).pipe([[s * LEG, 0.86, z + 0.05], [s * 0.135, 0.845, z + 0.06]], 0.006);
    }
  }
}

/** Grip-side half of the bar: `s` = +1 left (clutch), -1 right (throttle, front brake). */
function control(k: Kit, s: 1 | -1, l: Loadout) {
  const [dx, dy, dz] = GRIP_DIR;
  const on = (d: number): V3 => [s * (0.27 + dx * d), 0.335 + dy * d, dz * d];
  const dir: V3 = [s * dx, dy, dz];
  const ribs: P2[] = [[0.0125, 0], [0.024, 0.001], [0.024, 0.005], [0.0165, 0.007]];
  for (let i = 0; i < 6; i++) ribs.push([0.0165, 0.012 + i * 0.0175], [0.0146, 0.0155 + i * 0.0175], [0.0165, 0.021 + i * 0.0175]);
  ribs.push([0.0175, 0.118], [0.0165, 0.122], [0, 0.122]);
  k.use(S.rubber, l.engine >= 3 ? 0xb3161c : 0x1b1b1d).lathe(on(0.04), dir, ribs, { seg: 12, crease: 0.5 });
  k.use(S.chrome).lathe(on(0.161), dir, [[0.013, 0], [0.0155, 0.003], [0.0155, 0.014], [0.011, 0.018], [0, 0.018]], { seg: 12 });
  // Switch cluster.
  const c = on(0.018);
  k.use(S.plastic).push(c[0], c[1], c[2], 0, s * 0.5).box(0, 0.002, -0.002, 0.034, 0.036, 0.036, { b: 0.007 });
  k.use(S.plastic, s > 0 ? 0xffc21c : 0xd3161c).box(0, 0.004, -0.022, 0.011, 0.011, 0.007).use(S.plastic, 0xdedbd0).box(0.0, -0.01, -0.021, 0.014, 0.005, 0.006).pop();
  // Perch and lever.
  k.use(S.alu, l.brakes === 0 ? 0x7e7b76 : undefined);
  k.box(s * 0.252, 0.336, 0.018, 0.024, 0.026, 0.034, { b: 0.005, ry: s * 0.35 });
  k.use(l.brakes >= 2 && s < 0 ? S.gold : S.polished, undefined, { wear: l.brakes === 0 ? 0.25 : 0 });
  k.tube([[s * 0.248, 0.333, 0.034], [s * 0.285, 0.332, 0.05], [s * 0.34, 0.324, 0.036], [s * 0.395, 0.314, 0.006], [s * 0.432, 0.31, -0.012]], (t) => 0.0068 - t * 0.0022, { sides: 7, seg: 12 });
  k.ball(s * 0.434, 0.31, -0.013, 0.0078, 0.0078, 0.0078, { seg: 8 });
  if (s < 0 && l.brakes >= 2) {
    k.use(S.gloss).push(-0.236, 0.372, 0.036, -0.3).lathe([0, -0.022, 0], [0, 1, 0], [[0.017, 0], [0.019, 0.004], [0.019, 0.03], [0.021, 0.031], [0.021, 0.038], [0.016, 0.041], [0, 0.041]], { seg: 14 }).pop();
  }
}

function mirror(k: Kit, s: 1 | -1, chrome: boolean) {
  const [mx, my, mz] = MIRROR;
  k.on(s > 0 ? B.mirrorL : B.mirrorR);
  k.use(chrome ? S.chrome : S.gloss, undefined, { wear: chrome ? 0 : 0.2 });
  k.lathe([s * mx, my, mz], [0, 1, 0], [[0.0105, 0], [0.0105, 0.012], [0.006, 0.016]], { seg: 6 });
  k.tube([[s * mx, my, mz], [s * (mx + 0.012), my + 0.07, mz - 0.002], [s * (mx + 0.05), my + 0.14, mz - 0.012], [s * (mx + 0.092), my + 0.176, mz - 0.02]], 0.0052, { sides: 7, seg: 12 });
  k.push(s * (mx + 0.122), my + 0.19, mz - 0.024, RAKE - 0.06, s * 0.16, s * -0.05);
  const shell = [[1, 0], [1, 0.01], [0.86, 0.027], [0.45, 0.038], [0.05, 0.04]].map(([f, d]) => {
    const r = rrect(0.128 * f, 0.082 * f, 0.034 * f, 3);
    return r.map(([x, y]) => new Vector3(x, y, d));
  });
  k.loft(shell);
  k.use(S.gloss).push(0, 0, -0.001).plate(rrect(0.128, 0.082, 0.034, 4), 0.006, { b: 0.002 }).pop();
  k.use({ r: 0.03, m: 1, d: 0, c: 0xd9e2ea }).push(0, 0, -0.0045, 0, Math.PI).card(rrect(0.116, 0.07, 0.029, 4), [0, 0, 1, 1]).pop();
  k.pop();
}

function handlebar(k: Kit, l: Loadout) {
  const good = l.engine > 0;
  k.on(B.steer).pushM(REST[B.steer]);
  const half: V3[] = [[0.085, 0.27, 0.064], [0.17, 0.33, 0.035], [0.27, 0.335, 0], [0.432, 0.3154, -0.0903]];
  k.use(S.chrome, undefined, { wear: good ? 0 : 0.32 });
  k.pipe([...half.slice().reverse().map(([x, y, z]) => [-x, y, z] as V3), ...half], 0.0112, { bend: 0.055, sides: 10, caps: true });
  k.use(S.alu);
  for (const s of SIDES) {
    k.cyl([s * 0.045, 0.172, 0.022], [s * 0.045, 0.262, 0.06], 0.0135, 0.0125, { seg: 12 });
    k.box(s * 0.045, 0.27, 0.064, 0.026, 0.034, 0.034, { b: 0.006 }).use(S.steel).bolt([s * 0.045, 0.287, 0.074], [0, 1, 0], 0.005).bolt([s * 0.045, 0.287, 0.054], [0, 1, 0], 0.005).use(S.alu);
  }
  if (l.engine >= 3) {
    k.use(S.polished).cyl([-0.166, 0.327, 0.037], [0.166, 0.327, 0.037], 0.0065, undefined, { seg: 8 });
    k.use(S.cloth, TEAM_PAINT[l.team].hex).cyl([-0.085, 0.327, 0.037], [0.085, 0.327, 0.037], 0.021, undefined, { seg: 14, b: 0.008 });
  }
  for (const s of SIDES) {
    control(k, s, l);
    mirror(k, s, good);
    k.on(B.steer);
  }
  k.pop();

  // Instrument pod, dials tilted at the rider.
  k.push(0, 1.088, 0.868, -0.86, Math.PI);
  k.use(S.gloss, undefined, { wear: good ? 0 : 0.3 }).push(0, 0, -0.02).plate(hull([[-0.05, 0, 0.049], [0.05, 0, 0.049], [0, -0.045, 0.02]]), 0.04, { b: 0.012 }).pop();
  for (const s of SIDES) {
    k.use(good ? S.chrome : S.gloss).lathe([s * 0.05, 0, -0.004], [0, 0, 1], [[0.045, 0], [0.047, 0.006], [0.046, 0.014], [0.041, 0.017], [0.04, 0.009]], { seg: 22, crease: 1 });
    k.use(S.decal, 0xffffff, { glow: GLOW.dial }).card(circle(0.0405, 22, s * 0.05), decalRect(s < 0 ? 'dial' : 'gauge'), 0.005);
    k.into('glass').use(S.lens, 0xe8f2f8).lathe([s * 0.05, 0, 0.01], [0, 0, 1], [[0.041, 0], [0.024, 0.005], [0, 0.007]], { seg: 16, crease: 1.4 }).into('solid');
  }
  k.use(S.lens, 0x2bff6a, { glow: GLOW.dial }).ball(0, 0.026, 0.002, 0.004).use(S.lens, 0xff3322, { glow: GLOW.dial }).ball(0, 0.012, 0.002, 0.004);
  k.pop();
}

function cables(k: Kit, l: Loadout) {
  // One end steers, the other stays with the frame: weights blend along the way.
  const lever = (s: number) => steerPt(s * 0.246, 0.333, 0.05);
  const flex = (p: { y: number }) => [B.steer, B.body, 1 - ss(0.72, 1.0, p.y)] as const;
  k.use(S.rubber, 0x141416).skin(flex);
  k.tube([lever(1), [0.2, 1.135, 0.945], [0.105, 1.06, 0.975], [0.06, 0.92, 0.9], [0.052, 0.8, 0.77], [0.062, 0.68, 0.64], [0.075, 0.5, 0.52]], 0.0036, { sides: 5 });
  k.tube([steerPt(-0.27, 0.32, 0.01), [-0.21, 1.1, 0.915], [-0.1, 1.04, 0.95], [-0.055, 0.9, 0.86], [-0.05, 0.78, 0.72], [-0.048, 0.66, 0.44]], 0.0036, { sides: 5 });
  k.tube([[0.03, 1.07, 0.9], [0.04, 0.99, 0.82], [0.035, 0.87, 0.76], [0.03, 0.8, 0.66]], 0.006, { sides: 6 });
  k.skin((p) => [B.steer, B.fork, 1 - ss(0.5, 0.86, p.y)]);
  if (l.brakes < 2) k.tube([lever(-1), [-0.19, 1.14, 0.96], [-0.115, 1.04, 1.0], [-0.108, 0.86, 0.98], [-0.114, 0.62, 1.02], [-0.1, 0.42, 1.09], [-0.06, 0.36, 1.1]], 0.0038, { sides: 5 });
  else {
    k.use(S.steel, 0x9aa0a8);
    for (const s of l.brakes === 3 ? SIDES : ([1] as const)) k.tube([lever(-1), [-0.17, 1.13, 0.97], [s * 0.06, 1.0, 1.0], [s * 0.106, 0.84, 0.965], [s * 0.112, 0.62, 0.99], [s * 0.1, 0.44, 1.0], [s * 0.07, 0.4, 1.02]], 0.0042, { sides: 6 });
  }
  k.use(S.rubber, 0x141416).tube([[0.05, 1.05, 0.9], [0.07, 0.95, 0.97], [0.072, 0.75, 0.99], [0.07, 0.5, 1.05], [0.045, 0.33, 1.11]], 0.0034, { sides: 5 });
  k.skin(null);
}

function trinkets(k: Kit, l: Loadout) {
  const T = TEAM_PAINT[l.team];
  // Rosary on the left mirror.
  const p = steerPt(MIRROR[0] + 0.018, MIRROR[1] + 0.085, MIRROR[2] - 0.004);
  k.on(B.mirrorL).soft(SOFT.hang, (v) => p[1] - v.y);
  const bead = (x: number, y: number, r: number) => k.ball(p[0] + x, y, p[2] - 0.004, r, r, r, { seg: 5, rows: 3 });
  k.use(S.wood, 0x7a3d1c);
  const n = 11;
  for (let i = 0; i <= n; i++) for (const s of SIDES) {
    const t = i / n;
    if (i || s > 0) bead(s * 0.022 * Math.sin(t * Math.PI) ** 0.8, p[1] - 0.004 - t * 0.115, i % 4 === 3 ? 0.0058 : 0.0044);
  }
  k.use(S.gold).ball(p[0], p[1] - 0.126, p[2] - 0.004, 0.008, 0.009, 0.004, { seg: 8 });
  k.use(S.wood, 0x7a3d1c);
  for (let i = 0; i < 3; i++) bead(0, p[1] - 0.14 - i * 0.01, 0.0044);
  k.use(S.gold).box(p[0], p[1] - 0.188, p[2] - 0.004, 0.007, 0.042, 0.005, { b: 0.0015 }).box(p[0], p[1] - 0.18, p[2] - 0.004, 0.027, 0.007, 0.005, { b: 0.0015 });

  // Macaw feathers on the right one.
  const q = steerPt(-MIRROR[0] - 0.018, MIRROR[1] + 0.085, MIRROR[2] - 0.004);
  k.on(B.mirrorR).soft(SOFT.hang, (v) => q[1] - v.y);
  k.use(S.rope).tube([[q[0], q[1], q[2]], [q[0], q[1] - 0.05, q[2] - 0.004]], 0.002, { sides: 5, seg: 2 });
  k.use(S.coat, 0xffc62e).ball(q[0], q[1] - 0.05, q[2] - 0.004, 0.007, 0.007, 0.007, { seg: 8 });
  const feather = (dx: number, tilt: number, len: number, colors: readonly number[]) => {
    k.push(q[0] + dx, q[1] - 0.054, q[2] - 0.006, 0.1, 0.35, tilt);
    const w = 0.017, seg = 7;
    for (let i = 0; i < seg; i++) {
      const f = (t: number) => w * Math.sin(Math.min(1, t * 1.06) * Math.PI * 0.93 + 0.1) ** 0.6;
      const t0 = i / seg, t1 = (i + 1) / seg;
      k.use(S.cloth, colors[Math.floor((i / seg) * colors.length)]);
      k.quad([-f(t1), -t1 * len, 0], [0, -t1 * len, 0.004], [0, -t0 * len, 0.004], [-f(t0), -t0 * len, 0], { two: true });
      k.quad([0, -t1 * len, 0.004], [f(t1), -t1 * len, 0], [f(t0), -t0 * len, 0], [0, -t0 * len, 0.004], { two: true });
    }
    k.use(S.coat, 0xf3ead2).cyl([0, 0, 0.0045], [0, -len * 0.97, 0.0045], 0.0016, 0.0006, { seg: 5 });
    k.pop();
  };
  feather(0.004, 0.16, 0.15, [0xe3262b, 0xffb81f, 0x1b6fe0]);
  feather(-0.006, -0.2, 0.125, [0x1b8f4a, 0x1b6fe0, 0x0d3c96]);

  // Streamers on the bar ends.
  k.on(B.steer);
  const cols = [T.hex, 0xffc62e, 0xffffff, 0x22a04c, T.hex];
  for (const s of SIDES) {
    const e = steerPt(s * 0.416, 0.317, -0.082);
    k.soft(SOFT.flag, (v) => Math.hypot(v.x - e[0], v.y - e[1], v.z - e[2]) * 2);
    cols.forEach((c, i) => {
      const a = (i - 2) * 0.16, len = 0.24 + (i % 3) * 0.035;
      k.use(S.cloth, c).ribbon([[e[0], e[1] - 0.004, e[2]], [e[0] + s * 0.02 + a * 0.12, e[1] - 0.015 + a * 0.03, e[2] - len * 0.4], [e[0] + s * 0.035 + a * 0.3, e[1] - 0.045 + a * 0.08, e[2] - len]], [0.35 * s, 0.94, 0], 0.013, { seg: 9 });
    });
  }
  k.soft(0);
}

function horn(k: Kit, l: Loadout) {
  k.on(B.steer);
  if (l.horn === 'bibi') {
    k.use(S.gloss).lathe([0.052, 0.842, 0.9], [0.1, -0.1, 1], [[0, 0], [0.026, 0.002], [0.036, 0.01], [0.038, 0.02], [0.03, 0.026], [0.012, 0.024], [0, 0.026]], { seg: 18 });
    k.use(S.chrome).lathe([0.055, 0.84, 0.924], [0.1, -0.1, 1], [[0.014, 0], [0.012, 0.005], [0, 0.006]], { seg: 12 });
    return;
  }
  if (l.horn === 'boi') {
    // A real ox horn, tips bound in brass, blown by a little compressor.
    for (const s of SIDES) {
      const pts: V3[] = [[s * 0.03, 0.895, 0.955], [s * 0.1, 0.885, 0.985], [s * 0.165, 0.905, 1.01], [s * 0.2, 0.96, 1.02], [s * 0.205, 1.02, 1.0]];
      k.use(S.lens, 0xe9dcc0, { wear: 0.12 }).tube(pts, (t) => 0.024 * (1 - t) ** 0.7 + 0.004, { sides: 12, seg: 14 });
      k.use(S.lens, 0x2a1a12).tube([pts[3], [s * 0.206, 0.992, 1.012], [s * 0.205, 1.024, 0.999]], (t) => 0.0115 * (1 - t) + 0.002, { sides: 10, seg: 5, caps: true });
      k.use(S.gold).lathe([s * 0.026, 0.895, 0.953], [s, -0.1, 0.4], [[0.026, 0], [0.028, 0.004], [0.026, 0.014]], { seg: 14 });
    }
    k.use(S.gloss).cyl([-0.03, 0.895, 0.952], [0.03, 0.895, 0.952], 0.022, undefined, { seg: 14, b: 0.004 });
    return;
  }
  const trumpet = (x: number, y: number, z: number, len: number, r: number, surf: typeof S.chrome | typeof S.gold) =>
    k.use(surf).lathe([x, y, z], [0, 0.03, 1], [[0, 0], [0.012, 0.002], [0.012, 0.02], [0.0065, 0.026], [0.0085, len * 0.55], [r * 0.45, len * 0.82], [r * 0.8, len * 0.95], [r, len], [r * 0.96, len + 0.002], [r * 0.4, len * 0.84], [0, len * 0.6]], { seg: 16, crease: 1 });
  if (l.horn === 'barco') {
    trumpet(0.115, 0.875, 0.76, 0.25, 0.036, S.chrome);
    trumpet(0.165, 0.86, 0.76, 0.19, 0.03, S.chrome);
  } else {
    trumpet(0.112, 0.89, 0.76, 0.24, 0.03, S.gold);
    trumpet(0.158, 0.876, 0.76, 0.2, 0.027, S.gold);
    trumpet(0.135, 0.838, 0.76, 0.17, 0.025, S.gold);
  }
  k.use(S.frame).box(0.12, 0.872, 0.775, 0.09, 0.012, 0.03);
}

export const FRONT_PARTS: readonly Part[] = [
  { id: 'fork', key: (l) => `${l.suspension}|${l.brakes}`, build: (k, l) => fork(k, l.suspension, l.brakes) },
  { id: 'mudguard', key: (l) => `${l.engine}|${l.tires === 3}`, build: mudguard },
  { id: 'headlight', key: (l) => `${l.lights}|${l.engine === 0}`, build: headlight },
  { id: 'handlebar', key: (l) => `${l.engine}|${l.brakes}|${l.team}`, build: handlebar },
  { id: 'cables', noShadow: true, key: (l) => `${l.brakes}`, build: cables },
  { id: 'trinkets', noShadow: true, key: (l) => l.team, build: trinkets },
  { id: 'horn', noShadow: true, key: (l) => l.horn, build: horn },
];
