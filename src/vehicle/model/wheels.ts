/** Wheels, tyres and rotating brake parts, one look per tyre / brake tier. */
import { MOTOCAR as M } from '../spec';
import type { Loadout } from '../contracts';
import { decalUv } from './atlas';
import { type Kit, type P2, type Part, S, circle, hull } from './kit';
import { B } from './rig';

const TAU = Math.PI * 2;

interface Tread {
  /** Lateral centre, width, length along the roll and height of each block. */
  x: number;
  w: number;
  l: number;
  h: number;
  n: number;
  phase?: number;
  yaw?: number;
}

/** Tyre around the X axis. `round` is how much the crown drops at the shoulder, relative to the half width. */
function tyre(k: Kit, R: number, w: number, rim: number, round: number, tier: number, seg: number) {
  const h = w / 2;
  const crown = (x: number) => R - round * h * Math.abs(x / h) ** 2.3;
  const base = tier === 2 ? 0.011 : tier === 1 ? 0.0055 : 0;
  const side: P2[] = [[rim, h * 0.7], [rim + 0.01, h * 0.9], [(rim + R) / 2 - 0.004, h], [crown(h * 0.93) - 0.012, h * 0.985]];
  const top: P2[] = [];
  if (tier === 3) {
    // Slick with rain grooves.
    for (const x of [0.86, 0.5, 0.45, 0.44, 0.39, 0.38, 0.06, 0.05, 0]) {
      const groove = x === 0.45 || x === 0.44 || x === 0.05 || x === 0;
      top.push([crown(x * h) - (groove ? 0.006 : 0), x * h]);
    }
  } else for (const x of [0.86, 0.6, 0.3, 0]) top.push([crown(x * h) - base, x * h]);
  const half = [...side, ...top];
  const prof: P2[] = [...half.map(([r, x]) => [r, -x] as P2), ...half.slice(0, -1).reverse()];
  k.use(S.tyre, tier === 0 ? 0x2a2927 : 0x161618, { wear: tier === 0 ? 0.35 : 0 }).lathe([0, 0, 0], [1, 0, 0], prof, { seg, crease: 0.9 });
  const rows: Tread[] = [];
  if (tier === 0) {
    // Worn down to the canvas.
    k.use(S.cloth, 0x6b655b, { wear: 0.4 }).lathe([0, 0, 0], [1, 0, 0], [[crown(h * 0.3) + 0.0006, -h * 0.3], [R + 0.0008, 0], [crown(h * 0.3) + 0.0006, h * 0.3]], { seg });
  } else if (tier === 1) {
    const n = Math.round(R * 100);
    rows.push({ x: 0, w: h * 0.34, l: 0.04, h: base, n, yaw: 0.35 }, { x: h * 0.42, w: h * 0.34, l: 0.036, h: base, n, phase: 0.5, yaw: -0.4 }, { x: -h * 0.42, w: h * 0.34, l: 0.036, h: base, n, phase: 0.5, yaw: 0.4 },
      { x: h * 0.8, w: h * 0.26, l: 0.03, h: base + 0.002, n }, { x: -h * 0.8, w: h * 0.26, l: 0.03, h: base + 0.002, n });
  } else if (tier === 2) {
    const n = Math.round(R * 68);
    rows.push({ x: 0, w: h * 0.44, l: 0.03, h: 0.017, n }, { x: h * 0.24, w: h * 0.32, l: 0.026, h: 0.016, n, phase: 0.5 }, { x: -h * 0.24, w: h * 0.32, l: 0.026, h: 0.016, n, phase: 0.5 },
      { x: h * 0.62, w: h * 0.32, l: 0.032, h: 0.018, n, yaw: 0.25 }, { x: -h * 0.62, w: h * 0.32, l: 0.032, h: 0.018, n, yaw: -0.25 },
      { x: h * 0.96, w: h * 0.22, l: 0.036, h: 0.034, n, phase: 0.5 }, { x: -h * 0.96, w: h * 0.22, l: 0.036, h: 0.034, n, phase: 0.5 });
  }
  k.use(S.tyre, 0x202022);
  for (const t of rows) for (let i = 0; i < t.n; i++) {
    const r = crown(Math.min(h, Math.abs(t.x))) - base;
    k.push(0, 0, 0, ((i + (t.phase ?? 0)) / t.n) * TAU).box(t.x, r + t.h / 2 - 0.004, 0, t.w, t.h + 0.004, t.l, { b: 0, ry: t.yaw }).pop();
  }
}

/** Raised white lettering around a sidewall. */
function lettering(k: Kit, x: number, r0: number, r1: number, s: number) {
  const n = 28;
  k.use(S.decal);
  for (let i = 0; i < n; i++) {
    const p = (j: number, r: number) => [x, Math.cos((j / n) * TAU) * r, -s * Math.sin((j / n) * TAU) * r] as const;
    const a = decalUv('tyre', i / n, 0), b = decalUv('tyre', (i + 1) / n, 1);
    k.quad(p(i, r0), p(i + 1, r0), p(i + 1, r1), p(i, r1), { uv: [a[0], a[1], b[0], b[1]] });
  }
}

function rotor(k: Kit, x: number, R: number, wave: boolean) {
  k.push(x, 0, 0, 0, Math.PI / 2);
  const n = wave ? 40 : 30;
  const out: P2[] = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, r = R - (wave ? 0.007 * (0.5 + 0.5 * Math.cos(a * 10)) : 0);
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const holes: P2[][] = [circle(R * 0.6, 16).reverse()];
  for (let i = 0; i < 16; i++) holes.push(circle(0.0052, 4, Math.cos((i / 16) * TAU) * R * (i % 2 ? 0.86 : 0.72), Math.sin((i / 16) * TAU) * R * (i % 2 ? 0.86 : 0.72)));
  k.use(S.polished, 0xb9bec4).plate(out, 0.0045, { holes });
  k.use(S.gloss).plate(circle(R * 0.28, 16), 0.007, { b: 0.002 });
  for (let i = 0; i < 5; i++) k.push(0, 0, 0, 0, 0, (i / 5) * TAU).plate(hull([[R * 0.2, 0, 0.012], [R * 0.6, 0.012, 0.007]], 6), 0.006).use(S.gold).lathe([R * 0.61, 0.012, -0.005], [0, 0, 1], [[0.007, 0.01], [0, 0.01]], { seg: 6 }).use(S.gloss).pop();
  k.pop();
}

function front(k: Kit, l: Loadout) {
  const t = l.tires, R = M.frontR, rim = 0.232;
  k.on(B.wheelF).push(0, M.frontR, M.frontZ);
  tyre(k, R, [0.072, 0.08, 0.092, 0.098][t], rim, 0.62, t, 40);
  // Rim.
  const rimSurf = [S.steel, S.chrome, S.gloss, S.gold][t];
  k.use(rimSurf, t === 0 ? 0x8b8781 : undefined, { wear: t === 0 ? 0.42 : 0 });
  const w = [0.024, 0.026, 0.03, 0.032][t];
  k.lathe([0, 0, 0], [1, 0, 0], [[rim + 0.014, w], [rim + 0.006, w + 0.0035], [rim - 0.006, w * 0.72], [rim - 0.011, 0], [rim - 0.006, -w * 0.72], [rim + 0.006, -w - 0.0035], [rim + 0.014, -w]], { seg: 44, crease: 1.2 });
  if (t === 3) for (const s of [1, -1]) k.use(S.coat, 0xd6161d).lathe([s * (w + 0.0038), 0, 0], [s, 0, 0], [[rim + 0.0125, -0.001], [rim + 0.007, 0.0006]], { seg: 44 });
  // Crossed wire spokes with their nipples: few and thick, because thinner ones only shimmer between their outlines.
  k.use(t === 0 ? S.steel : t === 3 ? S.gloss : S.chrome, undefined, { wear: t === 0 ? 0.35 : 0 });
  const n = 20;
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, d = i % 4 < 2 ? 1 : -1, a = ((i + 0.5) / n) * TAU, b = a + d * 0.34;
    const h0 = [s * 0.03, Math.cos(b) * 0.042, Math.sin(b) * 0.042] as const, r0 = [s * 0.005, Math.cos(a) * (rim - 0.009), Math.sin(a) * (rim - 0.009)] as const;
    k.cyl(h0, r0, 0.0036, undefined, { seg: 5, b: 0, open: true });
    k.cyl([s * 0.0065, r0[1] * 0.93, r0[2] * 0.93], r0, 0.006, undefined, { seg: 5, b: 0, open: true });
  }
  // Hub, plus drum or discs.
  const drum = l.brakes < 2 ? (l.brakes ? 0.075 : 0.062) : 0;
  k.use(l.brakes === 0 ? S.alu : S.polished, l.brakes === 0 ? 0x85817a : undefined, { wear: l.brakes === 0 ? 0.35 : 0 });
  k.lathe([0, 0, 0], [1, 0, 0], [[0, -0.05], [0.015, -0.05], [0.016, -0.036], [0.046, -0.034], [0.047, -0.027], [0.026, -0.018], [0.022, 0], [0.026, 0.018], [0.047, 0.027], [0.046, 0.034], [0.016, 0.036], [0.015, 0.05], [0, 0.05]], { seg: 20 });
  if (drum) {
    k.lathe([0, 0, 0], [1, 0, 0], [[0.03, -0.034], [drum, -0.034], [drum, 0.004], [drum * 0.94, 0.01], [0.03, 0.014]], { seg: 28 });
    if (l.brakes === 1) for (const x of [-0.026, -0.016, -0.006]) k.lathe([x, 0, 0], [1, 0, 0], [[drum, 0], [drum + 0.006, 0.001], [drum + 0.006, 0.003], [drum, 0.004]], { seg: 28 });
  } else {
    rotor(k, 0.052, l.brakes === 3 ? 0.138 : 0.12, l.brakes === 3);
    if (l.brakes === 3) rotor(k, -0.052, 0.138, true);
  }
  k.use(S.steel).push(0, 0, 0, 1.1).cyl([0, rim - 0.008, 0], [0, rim - 0.036, 0], 0.0035, 0.0028, { seg: 6 }).pop().pop();
}

function rear(k: Kit, s: 1 | -1, l: Loadout) {
  const t = l.tires, R = M.rearR, w = [0.13, 0.148, 0.164, 0.182][t], rim = [0.15, 0.152, 0.152, 0.17][t], h = w / 2;
  k.on(s > 0 ? B.wheelL : B.wheelR).push(s * M.rearX, M.rearR, M.rearZ);
  tyre(k, R, w, rim, t === 3 ? 0.12 : 0.2, t, 36);
  if (t === 3) lettering(k, s * (h + 0.0012), rim + 0.034, R - 0.03, s);
  const X = [s, 0, 0] as const;
  // Barrel seen through the openings, then the outer lip.
  k.use(S.darkSteel, 0x3a3c40, { wear: t === 0 ? 0.4 : 0 }).lathe([0, 0, 0], X, [[rim - 0.006, h * 0.72], [rim - 0.018, 0], [rim - 0.018, -h * 0.72]], { seg: 32 });
  const lip: P2[] = [[rim - 0.012, h * 0.44], [rim - 0.006, h * 0.74], [rim + 0.004, h * 0.82], [rim + 0.009, h * 0.74], [rim + 0.004, h * 0.62]];
  const face = s * h * 0.42;
  if (t < 3) {
    const paint = [0xb8ae97, 0xc3c7cb, 0x17181b][t];
    const surf = t === 1 ? S.polished : S.coat;
    k.use(surf, paint, { wear: t === 0 ? 0.5 : 0 }).lathe([0, 0, 0], X, lip.slice().reverse(), { seg: 36, crease: 1.2 });
    const holes: P2[][] = [];
    const n = t === 2 ? 6 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, c = Math.cos(a), q = Math.sin(a);
      holes.push(circle(1, 9).map(([x, y]) => {
        const u = rim * 0.73 + x * (t === 2 ? 0.021 : 0.013), v = y * (t === 2 ? 0.021 : 0.024);
        return [c * u - q * v, q * u + c * v] as P2;
      }));
    }
    k.push(face, 0, 0, 0, (s * Math.PI) / 2).plate(circle(rim - 0.01, 36), 0.007, { b: 0, holes }).pop();
    k.lathe([face, 0, 0], X, [[rim * 0.55, 0], [rim * 0.5, 0.012], [rim * 0.36, 0.016], [0.03, 0.013]], { seg: 28, crease: 1 });
    k.use(t === 1 ? S.chrome : S.alu, undefined, { wear: t === 0 ? 0.4 : 0 }).lathe([face + s * 0.008, 0, 0], X, [[0.031, 0], [0.03, 0.022], [0.022, 0.032], [0, 0.034]], { seg: 18 });
    k.use(S.steel, undefined, { wear: t === 0 ? 0.6 : 0 });
    for (let i = 0; i < 5; i++) k.bolt([face + s * 0.013, Math.cos((i / 5) * TAU) * rim * 0.42, Math.sin((i / 5) * TAU) * rim * 0.42], X, 0.009);
    if (t === 2) {
      // Bead-lock ring.
      k.use(S.coat, 0xffb21a).lathe([s * h * 0.8, 0, 0], X, [[rim + 0.009, -0.004], [rim + 0.009, 0.006], [rim - 0.014, 0.006], [rim - 0.016, -0.004]], { seg: 36 });
      k.use(S.steel);
      for (let i = 0; i < 16; i++) k.bolt([s * (h * 0.8 + 0.006), Math.cos((i / 16) * TAU) * (rim - 0.003), Math.sin((i / 16) * TAU) * (rim - 0.003)], X, 0.005);
    }
  } else {
    k.use(S.polished).lathe([0, 0, 0], X, lip.slice().reverse(), { seg: 40, crease: 1.2 });
    k.use(S.coat, 0xd6161d).lathe([s * h * 0.79, 0, 0], X, [[rim + 0.0075, -0.0005], [rim + 0.0015, 0.0025]], { seg: 40 });
    k.push(face, 0, 0, 0, (s * Math.PI) / 2);
    for (let i = 0; i < 5; i++) for (const d of [1, -1]) {
      k.push(0, 0, 0, 0, 0, (i / 5) * TAU + d * 0.17).use(S.gold).plate(hull([[0.036, d * -0.006, 0.013], [rim - 0.018, d * 0.004, 0.0095]], 10), 0.024, { b: 0.006 }).pop();
    }
    k.use(S.gold).plate(circle(0.05, 24), 0.03, { b: 0.008 }).pop();
    k.use(S.gloss).lathe([face + s * 0.014, 0, 0], X, [[0.03, 0], [0.027, 0.009], [0, 0.012]], { seg: 18, crease: 1 });
    k.use(S.steel);
    for (let i = 0; i < 5; i++) k.bolt([face + s * 0.014, Math.cos(((i + 0.5) / 5) * TAU) * 0.039, Math.sin(((i + 0.5) / 5) * TAU) * 0.039], X, 0.006);
  }
  // Inboard brake.
  if (l.brakes === 3) rotor(k, -s * 0.03, 0.128, true);
  else {
    k.use(l.brakes === 0 ? S.steel : S.alu, l.brakes === 0 ? 0x6d655c : 0x9fa4a8, { wear: l.brakes === 0 ? 0.6 : 0 });
    k.lathe([-s * 0.078, 0, 0], X, [[0, 0], [0.104, 0], [0.112, 0.006], [0.112, 0.07], [0.1, 0.078], [0, 0.08]], { seg: 28 });
    if (l.brakes > 0) for (const x of [0.012, 0.024, 0.036]) k.lathe([-s * (0.078 - x), 0, 0], X, [[0.112, 0], [0.118, 0.002], [0.118, 0.005], [0.112, 0.007]], { seg: 28 });
  }
  k.pop();
}

export const WHEEL_PARTS: readonly Part[] = [
  { id: 'wheelF', key: (l) => `${l.tires}|${l.brakes}`, build: front },
  { id: 'wheelL', key: (l) => `${l.tires}|${l.brakes}`, build: (k, l) => rear(k, 1, l) },
  { id: 'wheelR', key: (l) => `${l.tires}|${l.brakes}`, build: (k, l) => rear(k, -1, l) },
];
