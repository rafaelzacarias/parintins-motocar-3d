/** Bolt-ons around the bed: lashing gear, guaraná boost, sound system, show lights and team flags. */
import type { Loadout } from '../contracts';
import { decalRect, decalUv } from './atlas';
import { uprightX, W, Y0, ZF, ZR } from './bed';
import { TEAM_PAINT } from './canvas';
import { GLOW, type Kit, type P2, type Part, S, SOFT, type V3, rrect } from './kit';
import { B, steerPt } from './rig';

const SIDES = [1, -1] as const;
const LEN = ZF - ZR, MID = (ZF + ZR) / 2;
/** Colours of the lashing gear, stowed or at work (lashing.ts). */
export const ELASTIC = 0xff7a18, BLACK = 0x23262b;

/** Side plates, spool and handle, on a band that runs along y; x is away from whatever it holds, towards `s`. */
export function ratchet(k: Kit, s: 1 | -1 = 1) {
  k.use(S.polished).box(0, 0, 0.029, 0.026, 0.085, 0.004).box(0, 0, -0.029, 0.026, 0.085, 0.004).cyl([0, -0.018, -0.03], [0, -0.018, 0.03], 0.0125, undefined, { seg: 12 });
  k.use(S.coat, BLACK).box(s * 0.014, 0.03, 0, 0.008, 0.075, 0.05, { b: 0.003, rz: s * -0.12 }).use(S.coat, 0xffc21c).box(s * 0.018, 0.062, 0, 0.012, 0.02, 0.056, { b: 0.004, rz: s * -0.12 });
  k.use(S.webbing).lathe([0, -0.018, -0.0225], [0, 0, 1], [[0.0125, 0], [0.021, 0.0002], [0.021, 0.0448], [0.0125, 0.045]], { seg: 16 });
}

/** Lashing gear in its place, ready for a load. All of it but the cage goes away when there is one. */
function straps(k: Kit, l: Loadout) {
  k.into(l.straps < 3 ? 'gear' : 'solid').on(B.body);
  const xo = W + 0.052;
  if (l.straps === 0) {
    // Coil of tired sisal on the corner post, tail end dangling.
    const c: V3 = [-(xo + 0.012), Y0 + 0.15, ZR + 0.16];
    k.use(S.rope, 0xb59660);
    const pts: V3[] = [];
    for (let i = 0; i <= 70; i++) {
      const a = (i / 70) * Math.PI * 2 * 5, j = i / 70;
      pts.push([c[0] - 0.006 - 0.014 * Math.sin(a * 0.37) - j * 0.012, c[1] + Math.sin(a) * (0.112 + 0.008 * Math.sin(a * 1.7)) - 0.02, c[2] + Math.cos(a) * (0.078 + 0.007 * Math.cos(a * 1.3))]);
    }
    k.tube(pts, 0.0078, { sides: 5, seg: 70 });
    k.tube([[c[0] + 0.02, c[1] + 0.12, c[2]], [c[0] - 0.03, c[1] + 0.105, c[2] + 0.012], [c[0] - 0.034, c[1] + 0.06, c[2]], [c[0] + 0.01, c[1] + 0.05, c[2] - 0.012]], 0.0078, { sides: 6 });
    k.soft(SOFT.hang, (p) => Math.max(0, c[1] - 0.1 - p.y)).tube([[c[0] - 0.02, c[1] - 0.09, c[2] + 0.05], [c[0] - 0.026, c[1] - 0.2, c[2] + 0.06], [c[0] - 0.02, c[1] - 0.29, c[2] + 0.052]], 0.0075, { sides: 6 }).ball(c[0] - 0.02, c[1] - 0.29, c[2] + 0.052, 0.012, 0.014, 0.012, { seg: 7 }).soft(0);
  } else if (l.straps === 1) {
    // Bungee net stretched from the headboard down to the rails: two bright triangles beside the load.
    const hi = Y0 + (l.bed === 0 ? 0.44 : 0.49), lo = Y0 + (l.bed === 0 ? 0.3 : 0.37), z1 = ZF - 0.72, x = W + 0.03;
    for (const s of SIDES) {
      const top = (t: number): V3 => [s * x, hi + (lo + 0.005 - hi) * t + Math.sin(t * Math.PI) * -0.012, ZF + (z1 - ZF) * t];
      const bot = (t: number): V3 => [s * x, lo, ZF + (z1 - ZF) * t];
      k.use(S.coat, BLACK).tube([top(0), top(0.33), top(0.66), top(1)], 0.0052, { sides: 6, seg: 8 }).tube([bot(0), bot(1)], 0.0052, { sides: 6, seg: 1 });
      k.use(S.cloth, ELASTIC);
      for (let i = 0; i < 10; i++) {
        const a = i / 10, b = Math.min(1, a + 0.12);
        k.cyl(top(a), bot(b), 0.0032, undefined, { seg: 5, b: 0, open: true }).cyl(bot(a), top(b), 0.0032, undefined, { seg: 5, b: 0, open: true });
      }
      k.use(S.steel);
      for (const p of [top(1), top(0)]) k.pipe([[p[0], p[1], p[2]], [p[0] + s * 0.018, p[1] - 0.004, p[2] - 0.01], [p[0] + s * 0.018, p[1] - 0.035, p[2] - 0.01], [p[0] + s * 0.004, p[1] - 0.038, p[2] - 0.01]], 0.0038, { bend: 0.01, sides: 5 });
    }
    // Spare net rolled along the headboard.
    k.use(S.cloth, ELASTIC).tube([[-0.52, hi + 0.018, ZF + 0.034], [-0.2, hi + 0.026, ZF + 0.036], [0.2, hi + 0.022, ZF + 0.034], [0.52, hi + 0.018, ZF + 0.034]], (t) => 0.02 + 0.004 * Math.sin(t * 40), { sides: 8, seg: 26 });
    k.use(S.coat, BLACK);
    for (const xx of [-0.4, -0.13, 0.15, 0.42]) k.lathe([xx, hi + 0.021, ZF + 0.035], [1, 0, 0], [[0.0235, 0], [0.026, 0.002], [0.026, 0.012], [0.0235, 0.014]], { seg: 10 });
  } else if (l.straps === 2) {
    // Ratchet webbing over the rails, ready to throw across.
    for (const s of SIDES) for (const z of [ZF - 0.4, ZR + 0.4]) {
      const x = s * (xo - 0.012), top = Y0 + 0.366;
      k.use(S.cloth, 0xff8a12);
      k.ribbon([[s * (W + 0.002), Y0 + 0.31, z], [s * (W + 0.004), top, z], [s * (W + 0.02), top + 0.012, z], [s * (W + 0.042), top - 0.004, z], [x, Y0 + 0.28, z], [x, Y0 + 0.05, z]], [0, 0, 1], 0.045, { seg: 16 });
      k.use(S.cloth, 0x20242a).ribbon([[x + s * 0.0012, Y0 + 0.31, z], [x + s * 0.0012, Y0 + 0.06, z]], [0, 0, 1], 0.006, { seg: 1 });
      ratchet(k.push(x + s * 0.016, Y0 + 0.19, z), s);
      k.pop();
      k.soft(SOFT.hang, (p) => Math.max(0, Y0 + 0.16 - p.y)).ribbon([[x + s * 0.026, Y0 + 0.165, z], [x + s * 0.03, Y0 + 0.06, z + 0.006], [x + s * 0.027, Y0 - 0.06, z - 0.004]], [0, 0, 1], 0.045, { seg: 5 }).soft(0);
    }
  } else cage(k, l);
}

/** Open-topped roll cage standing outside the cargo box. */
function cage(k: Kit, l: Loadout) {
  const x = uprightX(l) + (l.canopy ? 0.0 : 0.004), hi = Y0 + 0.93, mid = Y0 + 0.62, f = ZF + 0.035, r = ZR - 0.03;
  k.use(l.bed === 3 ? S.polished : S.coat, l.bed === 3 ? undefined : 0xf0b41a);
  const R = 0.0175;
  for (const s of SIDES) {
    const foot = (z: number): V3[] => [[s * (W + 0.026), Y0 + 0.04, z], [s * (W + 0.03), Y0 + 0.31, z], [s * x, Y0 + 0.39, z]];
    k.pipe([...foot(f), [s * x, hi, f], [s * x, hi, r], ...foot(r).reverse()], R, { bend: 0.1, sides: 10 });
    k.pipe([[s * x, mid, f], [s * x, mid, r]], 0.0125, { sides: 8 });
    for (const z of [ZF - 0.52, ZR + 0.52]) k.pipe([[s * x, Y0 + 0.36, z], [s * x, hi, z]], 0.0125, { sides: 8 });
    // Triangulated gussets at every joint.
    for (const [z, d] of [[f, -1], [r, 1]] as const) k.push(s * x, hi - 0.012, z + d * 0.014, 0, d < 0 ? Math.PI / 2 : -Math.PI / 2).plate([[0, 0], [0.1, 0], [0, -0.1]], 0.005, { holes: [rrect(0.02, 0.02, 0.01, 2, 0.03, -0.03)] }).pop();
  }
  k.pipe([[-x, hi, f], [x, hi, f]], R, { sides: 10 }).pipe([[-x, hi, r], [x, hi, r]], 0.0145, { sides: 10 }).pipe([[-x, mid, f], [x, mid, f]], 0.0125, { sides: 8 });
  // Welded mesh protecting the rider, lashing eyes and a warning band.
  k.use(l.bed === 3 ? S.chrome : S.steel);
  for (let i = 1; i < 12; i++) k.cyl([-x + (2 * x * i) / 12, mid, f], [-x + (2 * x * i) / 12, hi, f], 0.0028, undefined, { seg: 5, b: 0, open: true });
  for (let i = 1; i < 5; i++) k.cyl([-x, mid + ((hi - mid) * i) / 5, f], [x, mid + ((hi - mid) * i) / 5, f], 0.0028, undefined, { seg: 5, b: 0, open: true });
  for (const s of SIDES) for (const z of [ZF - 0.27, MID, ZR + 0.27]) {
    const ring: V3[] = Array.from({ length: 10 }, (_, i) => [s * (x + 0.012) + s * 0.014 * Math.cos((i / 10) * 6.283), mid - 0.026 + 0.018 * Math.sin((i / 10) * 6.283), z]);
    k.tube(ring, 0.0036, { loop: true, seg: 9, sides: 4 });
  }
  k.use(S.decal);
  const a = decalUv('arrows', 0, 0), b = decalUv('arrows', 1, 1);
  k.push(0, hi, r - 0.0155, 0, Math.PI).quad([-0.42, -0.0125, 0], [0.42, -0.0125, 0], [0.42, 0.0125, 0], [-0.42, 0.0125, 0], { uv: [a[0], a[1], b[0], b[1]] }).pop();
}

// ---------------------------------------------------------------- guaraná

/** Soda bottle standing at (x, y, z), `R` radius and `h` height, with glowing contents. */
function bottle(k: Kit, x: number, y: number, z: number, R: number, h: number, tilt: number, pet: boolean) {
  k.push(x, y, z, 0, 0, tilt);
  const wall: P2[] = pet
    ? [[R * 0.7, 0], [R, h * 0.05], [R, h * 0.2], [R * 0.93, h * 0.23], [R, h * 0.26], [R, h * 0.56], [R * 0.93, h * 0.59], [R, h * 0.62], [R * 0.9, h * 0.74], [R * 0.55, h * 0.87], [R * 0.29, h * 0.92], [R * 0.29, h * 0.97]]
    : [[R * 0.85, 0], [R, h * 0.04], [R, h * 0.5], [R * 0.86, h * 0.62], [R * 0.42, h * 0.78], [R * 0.36, h * 0.96]];
  const fill = (p: P2): P2 => [p[0] * 0.9, p[1] + 0.003];
  const level = pet ? 9 : 4;
  k.use(S.lens, 0x64ff3c, { glow: GLOW.guarana }).lathe([0, 0, 0], [0, 1, 0], [[0, 0.003], ...wall.slice(0, level).map(fill), [0, wall[level - 1][1] + 0.002]], { seg: 16, crease: 1.1 });
  k.into('glass').use(S.lens, 0x2f9e3f).lathe([0, 0, 0], [0, 1, 0], wall, { seg: 18, crease: 1.1 }).into('solid');
  const n = 14, r = R * 1.02, y0 = h * 0.29, y1 = h * 0.53;
  k.use(S.decal);
  for (let i = 0; i < n; i++) {
    const p = (j: number): P2 => [Math.sin((j / n) * 6.2832) * r, Math.cos((j / n) * 6.2832) * r];
    const [ax, az] = p(i), [bx, bz] = p(i + 1), a = decalUv('soda', i / n, 0), b = decalUv('soda', (i + 1) / n, 1);
    k.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], { uv: [a[0], a[1], b[0], b[1]] });
  }
  k.use(S.coat, 0xd8171e).lathe([0, h * 0.955, 0], [0, 1, 0], [[R * 0.36, 0], [R * 0.36, h * 0.05], [R * 0.3, h * 0.058], [0, h * 0.058]], { seg: 14, crease: 0.8 });
  // Clamp band with thumbscrew.
  k.use(S.polished);
  for (const f of [0.13, 0.66]) k.lathe([0, h * f, 0], [0, 1, 0], [[R * 1.01, 0], [R * 1.07, 0.001], [R * 1.07, 0.012], [R * 1.01, 0.013]], { seg: 18 });
  k.box(0, h * 0.4, -R - 0.012, 0.03, h * 0.62, 0.008).pop();
}

function guarana(k: Kit, l: Loadout) {
  k.on(B.body);
  const g = l.guarana, z = ZF + 0.105, base = 0.9;
  const [R, h, pet] = ([[0.03, 0.2, false], [0.042, 0.28, false], [0.054, 0.335, true], [0.054, 0.335, true]] as const)[g];
  const xs = g === 3 ? [0.262, -0.262] : [0.262];
  const y = base + (g === 0 ? 0.09 : 0.03);
  k.use(S.frame);
  for (const x of xs) {
    k.box(x, y - 0.008, z, R * 2.3, 0.012, R * 2.3, { b: 0.004 }).box(x, y + h * 0.3, ZF + 0.034, 0.026, h * 0.9 + 0.1, 0.012);
    bottle(k, x, y, z, R, h, x > 0 ? -0.05 : 0.05, pet);
  }
  k.use(S.frame);
  // Hoses to the intake: the whole point of the exercise.
  const r = [0.0045, 0.006, 0.0075, 0.0085][g];
  for (const x of xs) {
    const s = Math.sign(x), t = y + h * 1.012;
    k.use(S.gold).cyl([x + s * h * 0.05, t - 0.004, z], [x + s * h * 0.052, t + 0.02, z], r * 1.5, undefined, { seg: 8 });
    k.use(S.lens, 0x7dff4a, { glow: GLOW.guarana }).tube([[x + s * h * 0.052, t + 0.018, z], [x + s * 0.05, t + 0.05, z + 0.035], [x + s * 0.075, t - 0.06, z + 0.075], [x + s * 0.03, 0.86, z + 0.07], [s * 0.2, 0.7, 0.14], [s * 0.15, 0.63, 0.24], [s * 0.06, 0.625, 0.345]], r, { sides: 8, seg: 34 });
    k.use(S.gold).cyl([s * 0.062, 0.624, 0.342], [s * 0.02, 0.622, 0.36], r * 1.6, undefined, { seg: 8 });
  }
  if (g === 3) {
    // Tin of Maués powder feeding both lines.
    const x = 0.365, yy = 0.95;
    k.push(x, yy, z, 0, 0, -0.03).use(S.gold).lathe([0, 0, 0], [0, 1, 0], [[0, 0], [0.041, 0], [0.043, 0.006], [0.043, 0.014], [0.04, 0.018], [0.04, 0.15], [0.043, 0.154], [0.043, 0.17], [0.03, 0.18], [0.012, 0.184], [0.012, 0.2], [0, 0.2]], { seg: 20 });
    k.use(S.decal);
    for (let i = 0; i < 18; i++) {
      const p = (j: number): P2 => [Math.sin((j / 18) * 6.2832) * 0.0406, Math.cos((j / 18) * 6.2832) * 0.0406];
      const [ax, az] = p(i), [bx, bz] = p(i + 1), a = decalUv('powder', i / 18, 0), b = decalUv('powder', (i + 1) / 18, 1);
      k.quad([ax, 0.03, az], [bx, 0.03, bz], [bx, 0.14, bz], [ax, 0.14, az], { uv: [a[0], a[1], b[0], b[1]] });
    }
    k.pop();
    k.use(S.lens, 0xff8a2a, { glow: GLOW.heat }).ball(x - 0.006, yy + 0.205, z, 0.011, 0.011, 0.011, { seg: 8 });
    k.use(S.lens, 0x7dff4a, { glow: GLOW.guarana }).tube([[x - 0.006, yy + 0.2, z], [x - 0.02, yy + 0.3, z], [x - 0.07, yy + 0.33, z + 0.01], [0.285, y + h * 1.02 + 0.02, z]], 0.006, { sides: 7 });
    k.use(S.frame).box(x, yy - 0.008, z - 0.01, 0.09, 0.012, 0.09, { b: 0.004 });
  }
}

// ---------------------------------------------------------------- sound

/** Driver facing the tail (-z): basket, surround, moving cone and dust cap. */
function driver(k: Kit, x: number, y: number, z: number, R: number, cone: number, trim: typeof S.chrome | typeof S.gold | typeof S.gloss, ring: boolean) {
  k.push(x, y, z, 0, Math.PI);
  k.use(trim).lathe([0, 0, 0], [0, 0, 1], [[R * 1.13, 0], [R * 1.13, 0.006], [R * 1.05, 0.01], [R * 0.98, 0.006]], { seg: 26, crease: 0.8 });
  k.use(S.steel);
  for (let i = 0; i < 6; i++) k.bolt([Math.cos((i / 6) * 6.283) * R * 1.075, Math.sin((i / 6) * 6.283) * R * 1.075, 0.008], [0, 0, 1], 0.004);
  const axial = (p: { x: number; y: number }) => 1 - Math.min(1, Math.hypot(p.x - x, p.y - y) / (R * 0.97)) ** 6;
  k.soft(SOFT.cone, axial);
  k.use(S.rubber).lathe([0, 0, 0], [0, 0, 1], [[R * 0.98, 0.006], [R * 0.92, 0.012], [R * 0.85, 0.012], [R * 0.79, 0.004]], { seg: 26, crease: 1.4 });
  k.use(S.cloth, cone).lathe([0, 0, 0], [0, 0, 1], [[R * 0.79, 0.004], [R * 0.55, -0.02], [R * 0.3, -0.036]], { seg: 26, crease: 1.4 });
  k.use(S.gloss).lathe([0, 0, 0], [0, 0, 1], [[R * 0.32, -0.035], [R * 0.24, -0.024], [R * 0.12, -0.018], [0, -0.016]], { seg: 18, crease: 1.4 });
  k.soft(0);
  if (ring) k.use(S.lens, 0xffffff, { glow: GLOW.ledA }).lathe([0, 0, 0], [0, 0, 1], [[R * 1.21, 0], [R * 1.2, 0.007], [R * 1.15, 0.007], [R * 1.14, 0]], { seg: 28 });
  k.pop();
}

function hornTweeter(k: Kit, x: number, y: number, z: number, w: number, h: number) {
  k.push(x, y, z, 0, Math.PI).use(S.gold).plate(rrect(w, h, h * 0.3), 0.008, { b: 0.003, holes: [rrect(w * 0.8, h * 0.68, h * 0.2)] });
  k.use(S.gloss).push(0, 0, -0.018).plate(rrect(w * 0.82, h * 0.7, h * 0.2), 0.004).pop();
  for (let i = -1; i <= 1; i++) k.box(i * w * 0.2, 0, -0.008, 0.004, h * 0.66, 0.018, { b: 0 });
  k.pop();
}

function cabinet(k: Kit, x: number, y0: number, z0: number, w: number, h: number, d: number, color: number) {
  k.use(S.cloth, color).box(x, y0 + h / 2, z0 + d / 2, w, h, d, { b: 0.008, div: 0.2 });
  k.use(S.polished);
  for (const sx of SIDES) for (const sy of SIDES) for (const sz of SIDES) k.box(x + sx * (w / 2 - 0.018), y0 + h / 2 + sy * (h / 2 - 0.018), z0 + d / 2 + sz * (d / 2 - 0.018), 0.042, 0.042, 0.042, { b: 0 });
}

function sound(k: Kit, l: Loadout) {
  const t = l.sound;
  if (t === 0) {
    // Pocket radio taped to the bar, tuned to the morning show.
    k.on(B.steer);
    const p = steerPt(0, 0.322, 0.052);
    k.push(p[0], p[1], p[2], -0.5, Math.PI, 0.05).use(S.coat, 0xd8d2c0, { wear: 0.15 }).box(0, 0, -0.012, 0.118, 0.066, 0.03, { b: 0.007 }).use(S.decal).card(rrect(0.108, 0.056, 0.005), decalRect('radio'), 0.0036);
    k.use(S.rubber, 0xb0432a).box(-0.034, 0, -0.012, 0.009, 0.07, 0.034, { b: 0.002 }).box(0.03, 0, -0.012, 0.009, 0.07, 0.034, { b: 0.002, rz: 0.08 }).pop();
    k.use(S.chrome).cyl([p[0] - 0.05, p[1] + 0.028, p[2] + 0.02], [p[0] - 0.135, p[1] + 0.2, p[2] + 0.05], 0.0018, 0.001, { seg: 5 }).ball(p[0] - 0.135, p[1] + 0.2, p[2] + 0.05, 0.003, 0.003, 0.003, { seg: 6 });
    return;
  }
  k.on(B.body);
  const z = ZF + 0.034;
  if (t === 1) {
    cabinet(k, -0.5, Y0 + 0.36, z, 0.24, 0.2, 0.15, 0x26272b);
    driver(k, -0.5, Y0 + 0.46, z - 0.001, 0.074, 0x2f3136, S.chrome, false);
    k.use(S.lens, 0x35c3ff, { glow: GLOW.dial }).box(-0.405, Y0 + 0.535, z - 0.002, 0.012, 0.006, 0.004);
    k.use(S.frame).box(-0.5, Y0 + 0.355, z + 0.07, 0.3, 0.012, 0.17).use(S.cloth, 0xff8a12).ribbon([[-0.5, Y0 + 0.362, z - 0.003], [-0.5, Y0 + 0.366, z - 0.003]], [1, 0, 0], 0.02, { seg: 1 });
    return;
  }
  const T = TEAM_PAINT[l.team];
  if (t === 2) {
    const y = Y0 + 0.2, w = 0.36, h = 0.58, x = -0.485;
    cabinet(k, x, y, z, w, h, 0.22, 0x1f2024);
    driver(k, x, y + 0.375, z - 0.001, 0.135, 0x34363c, S.chrome, true);
    hornTweeter(k, x, y + 0.545, z - 0.002, 0.24, 0.05);
    hornTweeter(k, x, y + 0.18, z - 0.002, 0.2, 0.05);
    k.use(S.coat, T.hex).box(x, y + h + 0.004, z + 0.11, w * 0.7, 0.01, 0.1, { b: 0.004 });
    k.use(S.rubber).pipe([[x - 0.08, y + h, z + 0.12], [x - 0.08, y + h + 0.04, z + 0.12], [x + 0.08, y + h + 0.04, z + 0.12], [x + 0.08, y + h, z + 0.12]], 0.009, { bend: 0.03 });
    // Front grille so it looks like something from the kerb too.
    k.use(S.gloss).push(x, y + h / 2, z + 0.222).plate(rrect(w * 0.86, h * 0.9, 0.02), 0.006).pop();
    k.use(S.frame).box(x, y - 0.01, z + 0.1, w, 0.02, 0.2);
    return;
  }
  // Paredão: twin towers either side of the rider.
  for (const s of SIDES) {
    const x = s * 0.545, w = 0.29, y = Y0 + 0.02, h = 1.0;
    cabinet(k, x, y, z, w, h, 0.19, 0x1b1c20);
    driver(k, x, Y0 + 0.525, z - 0.001, 0.118, T.hex, S.gold, true);
    driver(k, x, Y0 + 0.79, z - 0.001, 0.085, T.hex, S.gold, true);
    hornTweeter(k, x, Y0 + 0.93, z - 0.002, 0.24, 0.07);
    k.use(S.lens, 0xffffff, { glow: GLOW.ledB });
    for (const e of SIDES) k.box(x + e * (w / 2 - 0.007), Y0 + 0.69, z - 0.003, 0.008, 0.6, 0.006, { b: 0.002 });
    // Kerb side: vented baffle, crest, bass port.
    k.push(x, 0, z + 0.192).use(S.gloss).push(0, y + 0.62, 0).plate(rrect(w * 0.84, 0.66, 0.03), 0.008, { b: 0.003 }).pop();
    k.use(S.decal).push(0, y + 0.74, 0.0).card(rrect(0.15, 0.15, 0.02), decalRect('crest'), 0.0055).pop();
    k.use(S.gold).push(0, y + 0.45, 0.004).lathe([0, 0, 0], [0, 0, 1], [[0.075, 0], [0.075, 0.006], [0.062, 0.009], [0.055, 0.0]], { seg: 24 }).use(S.gloss).lathe([0, 0, 0.001], [0, 0, 1], [[0.056, 0], [0, 0]], { seg: 20 }).pop().pop();
  }
}

// ---------------------------------------------------------------- lights and flags

function showLights(k: Kit, l: Loadout) {
  if (!l.lights) return;
  k.on(B.body);
  // Neon tubes under the ladder frame.
  k.use(S.lens, 0xffffff, { glow: GLOW.ledA });
  for (const s of SIDES) {
    k.cyl([s * 0.46, 0.585, -0.12], [s * 0.46, 0.585, -0.58], 0.011, undefined, { seg: 8 }).cyl([s * 0.46, 0.585, -1.3], [s * 0.46, 0.585, -1.62], 0.011, undefined, { seg: 8 });
    k.cyl([s * 0.112, 0.21, 0.24], [s * 0.112, 0.21, 0.56], 0.0085, undefined, { seg: 8 });
  }
  k.use(S.frame);
  for (const s of SIDES) for (const z of [-0.14, -0.56, -1.32, -1.6]) k.box(s * 0.46, 0.596, z, 0.02, 0.026, 0.02);
  if (l.lights < 2) return;
  const x = W + 0.045, hoop = l.bed === 0 ? 0.455 : 0.5;
  // Chasing LED strips along rails and headboard.
  for (const s of SIDES) k.use(S.lens, s > 0 ? 0xffffff : 0xffffff, { glow: GLOW.ledB }).box(s * (x + (l.bed === 2 ? 0.004 : 0)), Y0 + (l.bed === 0 ? 0.285 : 0.326), MID, 0.008, 0.012, LEN - 0.1, { b: 0.002 });
  k.box(0, Y0 + hoop + 0.02, ZF + 0.012, 2 * W - 0.24, 0.01, 0.012, { b: 0.002 });
  const roof = l.canopy > 0;
  // Rally pods on stalks beside the rider, or a light bar across the roof brow.
  if (!roof) for (const s of SIDES) {
    const px = s * (W + 0.03), py = Y0 + (l.sound === 3 && s ? 1.13 : 0.66), pz = ZF + 0.06;
    k.use(S.frame).pipe([[s * (W + 0.024), Y0 + 0.34, ZF + 0.014], [px, Y0 + 0.4, ZF + 0.02], [px, py - 0.05, pz]], 0.0105, { bend: 0.03 });
    k.use(S.gloss).lathe([px, py, pz - 0.05], [0, -0.05, 1], [[0, 0], [0.03, 0.004], [0.05, 0.03], [0.055, 0.07]], { seg: 20, crease: 1.1 });
    k.use(S.chrome).lathe([px, py - 0.003, pz + 0.018], [0, -0.05, 1], [[0.055, 0], [0.06, 0.004], [0.058, 0.012], [0.051, 0.013]], { seg: 20 });
    k.use(S.lens, 0xfdfbff, { glow: GLOW.spot }).lathe([px, py - 0.004, pz + 0.026], [0, -0.05, 1], [[0.052, 0], [0.038, 0.009], [0, 0.014]], { seg: 20, crease: 1.4 });
  } else {
    const y = Y0 + (l.canopy === 3 ? 1.335 : 1.27), z = ZF + (l.canopy === 3 ? 0.16 : 0.115);
    k.on(B.roof).use(S.gloss).box(0, y - 0.03, z, 0.9, 0.056, 0.05, { b: 0.01 }).use(S.lens, 0xfdfbff, { glow: GLOW.spot });
    for (let i = 0; i < 10; i++) k.push(-0.396 + i * 0.088, y - 0.03, z + 0.025).lathe([0, 0, 0], [0, 0, 1], [[0.021, 0], [0.015, 0.004], [0, 0.006]], { seg: 10, crease: 1.4 }).pop();
  }
}

function flags(k: Kit, l: Loadout) {
  const roof = l.canopy > 0;
  if (l.canopy === 3) return;
  const both = l.bed > 0;
  k.into(roof ? 'roof' : 'solid').on(roof ? B.roof : B.body);
  const rect = decalRect('flag');
  for (const s of both ? SIDES : ([1] as const)) {
    const x0 = s * (roof ? uprightX(l) - 0.02 : W + 0.046), y0 = Y0 + (roof ? 1.32 : 0.3), z0 = roof ? ZR + 0.03 : ZR + 0.045;
    const H = roof ? 0.62 : 1.18, lean = 0.1, top: V3 = [x0 + s * 0.03, y0 + H, z0 - lean];
    k.use(S.lens, 0xf1ede2).tube([[x0, y0, z0], [x0 + s * 0.012, y0 + H * 0.5, z0 - lean * 0.35], top], (t) => 0.0062 - t * 0.0034, { sides: 6, seg: 8 }).use(S.gold).ball(top[0], top[1], top[2], 0.0095, 0.0095, 0.0095, { seg: 8 });
    if (!roof) k.use(S.steel).lathe([x0, y0 - 0.01, z0], [0, 1, 0], [[0.011, 0], [0.011, 0.05], [0.008, 0.07]], { seg: 10 });
    const fw = 0.36, fh = 0.245, yaw = s * 0.2, sy = Math.sin(yaw), cy = Math.cos(yaw);
    const a: V3 = [top[0] - s * 0.002, top[1] - 0.02 - fh, top[2] + 0.02], d: V3 = [top[0], top[1] - 0.02, top[2]];
    const far = (p: V3): V3 => [p[0] + sy * fw, p[1], p[2] - cy * fw];
    k.soft(SOFT.flag, (p) => Math.max(0, d[2] + 0.01 - p.z) * 2).use(S.decal, 0xffffff);
    // Each face carries the crest the right way round.
    k.quad(a, far(a), far(d), d, { nu: 12, nv: 3, uv: rect }).quad(far(a), a, d, far(d), { nu: 12, nv: 3, uv: rect }).soft(0);
  }
}

export const EXTRA_PARTS: readonly Part[] = [
  { id: 'straps', key: (l) => `${l.straps}|${l.bed}|${l.canopy > 0}`, build: straps },
  { id: 'guarana', noShadow: true, key: (l) => `${l.guarana}`, build: guarana },
  { id: 'sound', key: (l) => `${l.sound}|${l.sound > 1 ? l.team : ''}`, build: sound },
  { id: 'showLights', noShadow: true, key: (l) => `${l.lights}|${l.bed}|${l.canopy}|${l.sound === 3}`, build: showLights },
  { id: 'flags', key: (l) => `${l.bed > 0}|${l.canopy}`, build: flags },
];
