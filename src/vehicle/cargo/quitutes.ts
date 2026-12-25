/** Street food and market produce of Parintins: pacovã plantains, tacacá, bolinho de piracuí, live bodó, flau and x-caboquinho. */
import * as THREE from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { plastic, rope, solidOnly, STEEL, wood, type Model } from './model';
import { curve, D, noise, Sculpt, steps, type Skin, type V2, type V3, type Vtx } from './sculpt';

const LEAF: Skin = { color: 0x2f8f35, tint: 0xb9d96a, rough: 0.42, amt: 0.8, paint: (q) => q.mix(0x7ab33a, noise(q.x * 14, q.z * 9) * 0.5 + 0.35 * Math.abs(q.u) ** 4) };

/** Strip of banana leaf lying on the floor, centred on (x, z) and running along `yaw`. */
function leafMat(s: Sculpt, x: number, y: number, z: number, yaw: number, len: number, wid: number) {
  s.push(x, y, z, 0, yaw).push(0, 0, -len / 2, Math.PI / 2).blade(len, wid, LEAF, { nu: 6, nv: 12, cup: -0.1, wave: 0.03, shape: (t) => Math.sin(Math.PI * t ** 0.8) ** 0.5 }).pop().pop();
}

// ---------------------------------------------------------------- banana pacovã

/** One big plantain in the plane x = 0: leaves the stem along +y, then curls towards +z. */
function plantain(s: Sculpt, len: number, green: number) {
  const r = curve([0, 0.009], [0.14, 0.01], [0.24, 0.021], [0.5, 0.0265], [0.82, 0.021], [0.94, 0.0095], [1, 0.008]);
  const path: V3[] = [[0, 0.02, 0], [0, len * 0.22, 0.004], [0, len * 0.44, len * 0.06], [0, len * 0.6, len * 0.22], [0, len * 0.67, len * 0.45], [0, len * 0.66, len * 0.66]];
  s.tube(path, r, {
    color: 0xf6bd1e, tint: 0x5a3a10, rough: 0.42, det: D.grain, amt: 0.3,
    // Pacovã is angular: darker ridges run its whole length.
    paint: (p) => {
      p.mix(0x7ea52c, clamp(green + (1 - smoothstep(0.08, 0.4, p.v)) * 0.8 + smoothstep(0.82, 0.95, p.v) * 0.45));
      p.mul(1 - 0.16 * Math.abs(Math.cos(p.u * TAU * 2.5)) ** 6);
      p.mix(0x3a220c, 0.75 * smoothstep(0.66, 0.74, noise(p.x * 70 + 3, p.y * 70, p.z * 30))).mix(0x1f140a, smoothstep(0.955, 0.985, p.v));
    },
  }, { seg: 7, n: 14 });
}

export function pacova(v: number): Model {
  const s = new Sculpt(), rng = new Rng(1201 + v * 37);
  const y = 0.205;
  leafMat(s, -0.05, 0.012, 0, 0.14, 0.74, 0.32);
  leafMat(s, 0.06, 0.016, 0.01, -0.2, 0.7, 0.3);
  s.tube([[0, y - 0.05, -0.36], [0, y, -0.24], [0, y, 0.05], [0.004, y - 0.01, 0.24], [0.01, y - 0.045, 0.335]], (t) => 0.026 - 0.012 * t, { color: 0x6f8a36, tint: 0x3b2a12, rough: 0.8, det: D.straw, amt: 0.7 }, { seg: 10 });
  s.bead([0, y - 0.05, -0.362], [0, -0.35, -1], 0.026, { color: 0xe6dcb0, rough: 0.7, paint: (p) => p.mix(0x7a5a2c, 0.6 * noise(p.x * 160, p.y * 160)) }, { reach: 1.5 });
  // Hands of fruit spiral around the stem; the ones underneath are cut short by the floor.
  const hands: [number, number, number][] = [[-0.23, 0.245, 9], [-0.1, 0.25, 9], [0.03, 0.235, 8], [0.14, 0.195, 7]];
  hands.forEach(([z, len, n], h) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 * (h % 2)) / n) * TAU + rng.range(-0.05, 0.05), down = -Math.cos(a);
      if (down > 0.8) continue;
      const k = len * rng.range(0.94, 1.04) * (1 - 0.22 * clamp(down));
      s.push(0, y, z + rng.range(-0.008, 0.008), 0, 0, -a).push(0, 0, 0, down > 0.2 ? 0.16 : rng.range(-0.04, 0.05));
      plantain(s, k, (v % 2 ? 0.55 : 0.06) + rng.range(-0.05, 0.14));
      s.pop().pop();
    }
    s.ell(0, y, z, 0.036, 0.036, 0.022, { color: 0x7d8f38, tint: 0x3a2c10, rough: 0.8, det: D.straw, amt: 0.6 }, { seg: 12 });
  });
  // The heart of the bunch, with one bract peeling off.
  s.push(0.012, y - 0.06, 0.345, Math.PI / 2 + 0.35);
  s.ell(0, 0.01, 0, 0.042, 0.066, 0.042, { color: 0x7a1f4a, tint: 0xc98aa8, rough: 0.36, sheen: 0.5, paint: (p) => p.mix(0x3f0f2c, smoothstep(0.55, 1, p.v)).mul(0.9 + 0.2 * Math.abs(Math.sin(p.u * 9))) }, { seg: 14, rows: 9 });
  s.push(0, -0.045, 0.024, 0.55).blade(0.085, 0.06, { color: 0x8e2a56, tint: 0xf2a8b8, rough: 0.35, det: D.none }, { bend: 0.7, cup: 0.4, nv: 5 }).pop();
  s.pop();
  return solidOnly(s, { reach: 0.035 });
}

// ---------------------------------------------------------------- tacacá

/** Lacquered gourd bowl of rim radius r, carved with a flower band and served full. */
function cuia(s: Sculpt, rng: Rng, r: number, hue: number) {
  const h = r * 0.82;
  s.lathe([[0, 0.002], [r * 0.5, 0], [r * 0.78, h * 0.22], [r * 0.95, h * 0.55], [r, h * 0.9], [r * 0.985, h], [r * 0.95, h * 0.985], [r * 0.93, h * 0.84]], 30, {
    color: 0x2a120b, rough: 0.12, sheen: 0.3, tint: 0xffd9a8,
    paint: (p) => {
      if (p.v < 0.28 || p.v > 0.68) return;
      const petal = Math.abs(Math.sin(p.u * TAU * 5)) * 0.15, q = Math.abs(p.v - 0.47);
      p.mix(hue, 1 - smoothstep(petal * 0.7, petal * 0.7 + 0.03, q)).mix(0xfff0cf, smoothstep(0.155, 0.17, q) * (1 - smoothstep(0.185, 0.2, q)));
    },
  });
  const level = h * 0.84;
  s.surf(26, 7, (u, k, p) => {
    const q = (1 - k) * r * 0.945, a = u * TAU;
    p.set(Math.sin(a) * q, level + 0.0022 * noise(Math.sin(a) * q * 60 + hue, Math.cos(a) * q * 60), Math.cos(a) * q);
  }, {
    color: 0xf2b714, rough: 0.05, tint: 0xfff2b0, sheen: 0.4,
    // Cassava gum lurking under the tucupi.
    paint: (p) => p.mix(0xfff0b8, 0.75 * smoothstep(0.5, 0.7, noise(p.lx * 34 + 5, p.lz * 34 + hue * 1e-6))).mix(0xc9820a, 0.5 * smoothstep(0.7, 1, 1 - p.v)),
  }, 'keep');
  // Jambu: dark leaves and the little yellow buds that make the mouth tingle.
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + rng.range(-0.3, 0.3), q = r * rng.range(0.2, 0.6);
    s.push(Math.sin(a) * q, level + 0.004, Math.cos(a) * q, 0, a + rng.range(-1, 1)).push(0, 0, 0, 1.36).blade(r * 0.52, r * 0.34, { color: rng.pick([0x2f7a2c, 0x3f8f34, 0x256325]), tint: 0x9fcf5a, rough: 0.35 }, { bend: -0.35, cup: 0.25, nv: 5 }).pop().pop();
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2 + 0.8, q = r * 0.42;
    s.ell(Math.sin(a) * q, level + 0.007, Math.cos(a) * q, 0.0085, 0.0095, 0.0085, { color: 0xffd52e, rough: 0.7, paint: (p) => p.mix(0xc8541c, smoothstep(0.72, 0.95, p.v)) }, { seg: 7 });
  }
  // Dried shrimp, curled and striped, tails up.
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + rng.range(-0.25, 0.25), q = r * 0.52, k = r * 0.27;
    s.push(Math.sin(a) * q, level + 0.002, Math.cos(a) * q, 0, a + 1.2);
    const arc = steps(6).map((t): V3 => { const b = lerp(-0.4, 3.5, t); return [Math.cos(b) * k, 0.004 + Math.sin(b) * k * 0.72, 0]; });
    s.tube(arc, (t) => 0.0098 * (1 - 0.62 * t), { color: 0xff7a3c, rough: 0.28, paint: (p) => p.mix(0xffd0a0, 0.55 * smoothstep(0.2, 0.7, Math.sin(p.v * 38))) }, { seg: 7, n: 14 });
    const [tx, ty] = arc[6];
    s.push(tx, ty, 0, 0, Math.PI / 2, 0).blade(0.022, 0.024, { color: 0xe2481e, rough: 0.35, det: D.none }, { nv: 3, nu: 2, shape: (t) => 0.3 + 0.7 * t }).pop();
    s.pop();
  }
}

export function tacaca(v: number): Model {
  const s = new Sculpt(), rng = new Rng(541 + v * 23);
  const W = 0.5, H = 0.1;
  // Shallow crate, green like the kiosk, with a warning everybody ignores.
  const paintwork = wood([0x1f8a55, 0xd9541c][v % 2], [0x0d4a2c, 0x7a2408][v % 2], 0.55);
  for (let i = 0; i < 5; i++) s.rbox((i - 2) * 0.098, 0, 0, 0.092, 0.014, W - 0.02, 0.003, { ...wood(0xd0a062), turn: true }, { round: 1 });
  for (const k of [1, -1]) {
    s.rbox(0, 0.004, k * (W / 2 - 0.007), W, H, 0.014, 0.003, paintwork, { round: 1 });
    s.rbox(k * (W / 2 - 0.007), 0.004, 0, 0.014, H, W - 0.03, 0.003, paintwork, { round: 1 });
    s.push(0, H * 0.54, k * (W / 2 + 0.0012), 0, k > 0 ? 0 : Math.PI).decal('tacaca', 0.44, 0.074, { alpha: 0, rough: 0.7 }).pop();
    for (const q of [1, -1]) s.bead([q * (W / 2 - 0.02), H * 0.55, k * (W / 2 + 0.0005)], [0, 0, k], 0.0045, STEEL, { seg: 6, rows: 2 });
    s.tube([[k * (W / 2), H + 0.004, 0.075], [k * (W / 2 + 0.004), H + 0.028, 0.05], [k * (W / 2 + 0.004), H + 0.028, -0.05], [k * (W / 2), H + 0.004, -0.075]], 0.008, rope(0.008, 0.2), { seg: 7 });
  }
  const r = 0.108;
  [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([x, z], i) => {
    s.push(x * 0.122, 0.014, z * 0.122, 0, i * 1.3 + v);
    // Woven ring that keeps the round bowl standing and the fingers unburnt.
    for (const [y, q] of [[0.012, 0.078], [0.03, 0.086], [0.048, 0.094]] as const) {
      s.tube(steps(14).slice(0, 14).map((t): V3 => [Math.sin(t * TAU) * q, y, Math.cos(t * TAU) * q]), 0.0112, rope(0.0112, 0.5, y > 0.02 && y < 0.04 ? 0xc23a1c : 0xe2bd78), { closed: true, seg: 7, n: 36 });
    }
    s.push(0, 0.034, 0);
    cuia(s, rng, r, [0xffb02e, 0xff6a3c, 0xffe27a, 0xf2914a][(i + v) % 4]);
    s.pop();
    // Toothpick for the shrimp.
    s.tube([[0.02, 0.12, 0.05], [0.075, 0.172, 0.098]], 0.0022, { color: 0xe8cf9a, rough: 0.8 }, { seg: 5 });
    s.pop();
  });
  // Bottle of tucupi with chilli in the middle, for the brave.
  s.lathe([[0, 0.014], [0.026, 0.014], [0.028, 0.02], [0.028, 0.125], [0.0245, 0.142], [0.011, 0.166], [0.01, 0.196], [0.0125, 0.198], [0.0125, 0.206], [0, 0.207]], 18, {
    color: 0xf0ae12, rough: 0.07, sheen: 0.5, tint: 0xffffff,
    paint: (p) => { if (p.y > 0.192) p.set(0xd7141a); else p.mix(0xffe08a, smoothstep(0.13, 0.16, p.y)).mix(0xe0311a, smoothstep(0.62, 0.7, noise(p.x * 95, p.y * 70, p.z * 95)) * (1 - smoothstep(0.12, 0.14, p.y))); },
  });
  return { ...solidOnly(s, { reach: 0.024 }), tied: 0.165 };
}

// ---------------------------------------------------------------- bolinho de piracuí

export function piracui(v: number): Model {
  const s = new Sculpt(), rng = new Rng(887 + v * 13);
  const A = 0.235, B = 0.17, H = 0.082;
  /** Superellipse outline of the tray at relative height h. */
  const rim = (u: number, h: number, grow = 0): V2 => {
    const a = u * TAU, sn = Math.sin(a), cs = Math.cos(a), k = 0.86 + 0.14 * h;
    return [Math.sign(sn) * Math.abs(sn) ** 0.62 * (A * k + grow), Math.sign(cs) * Math.abs(cs) ** 0.62 * (B * k + grow)];
  };
  const tin: Skin = { color: 0xdfe5e9, rough: 0.2, metal: 0.85, tint: 0xffffff, sheen: 0.2 };
  s.grid(steps(40), [0, 0.05, 0.5, 1], (u, h, p) => { const [x, z] = rim(u, h); p.set(x, h * H + 0.001, z); }, tin);
  s.grid(steps(40), [0, 1], (u, h, p) => { const [x, z] = rim(u, h, -0.006); p.set(x, 0.004 + h * H, z); }, tin, 'in');
  s.grid(steps(40), [0, 1], (u, k, p) => { const [x, z] = rim(u, 0); p.set(x * k, 0.001, z * k); }, tin, 'keep');
  s.tube(steps(28).slice(0, 28).map((u): V3 => { const [x, z] = rim(u, 1, 0.001); return [x, H + 0.002, z]; }), 0.0062, tin, { closed: true, seg: 7, n: 60 });
  s.twin(() => s.tube([[A - 0.004, H - 0.006, 0.05], [A + 0.022, H + 0.006, 0.042], [A + 0.026, H + 0.008, 0], [A + 0.022, H + 0.006, -0.042], [A - 0.004, H - 0.006, -0.05]], 0.0055, STEEL, { seg: 7 }));
  for (const k of [1, -1]) s.push(0, H * 0.52, k * (B * 0.93 + 0.0035), 0.28, k > 0 ? 0 : Math.PI).decal('piracui', 0.27, 0.052, { color: 0xffffff, rough: 0.45 }).pop();
  // Brown paper with ragged corners, soaked through where the fat has been.
  s.grid(steps(44), steps(5), (u, k, p) => {
    const lift = smoothstep(0.55, 1, k), a = u * TAU, tatter = 0.02 * Math.max(0, Math.cos(a * 4 + 0.6)) + 0.008 * Math.sin(a * 11);
    const [x, z] = rim(u, 1, -0.012 + tatter * lift);
    p.set(x * k * (1 - 0.02 * lift), 0.05 + lift * (0.05 + tatter), z * k * (1 - 0.02 * lift));
  }, { color: 0xd9b27a, tint: 0x9a6f3a, rough: 0.85, det: D.grain, amt: 0.4, paint: (p) => p.mix(0xa8753a, 0.6 * smoothstep(0.5, 0.72, noise(p.x * 24, p.z * 24, 7))) }, 'both');

  const ball = (x: number, y: number, z: number, r: number) => {
    const hue = rng.range(0, 1), o = rng.range(0, 50);
    s.push(x, y, z, rng.range(0, 6), rng.range(0, 6), 0);
    s.ell(0, 0, 0, r, r * 0.94, r, {
      color: 0xd8902c, tint: 0xffd98a, rough: 0.55, det: D.grain, amt: 0.6,
      paint: (p) => {
        const n = noise(p.lx * 130 + o, p.ly * 130, p.lz * 130);
        p.mix(0xf2bb50, hue * 0.55).mix(0x8a4312, 0.75 * smoothstep(0.45, 0.8, n)).mix(0x3f7a2a, 0.8 * smoothstep(0.84, 0.9, noise(p.lx * 210 + o, p.ly * 210, p.lz * 210 + 9)));
      },
    }, { seg: 13, rows: 9, warp: (p) => p.multiplyScalar(0.94 + 0.11 * noise(p.x * 80 + o, p.y * 80, p.z * 80)) });
    s.pop();
  };
  const R = 0.0275;
  [[6, 4, 0.079], [5, 3, 0.122], [3, 2, 0.163], [2, 1, 0.2]].forEach(([nx, nz, y], layer) => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (!layer && (i === 0 || i === nx - 1) && (j === 0 || j === nz - 1)) continue;
      ball((i - (nx - 1) / 2) * 0.0585 + rng.range(-0.004, 0.004) + 0.02, y + rng.range(-0.003, 0.003), (j - (nz - 1) / 2) * 0.0585 + rng.range(-0.004, 0.004), R * rng.range(0.96, 1.07));
    }
  });
  // Lime wedges, chilli sauce, and the flags that mark whose turn it is.
  for (const [x, z, a] of [[-0.168, 0.075, 0.5], [-0.185, 0.015, -0.4], [0.19, -0.09, 2.6]] as const) {
    s.push(x, 0.093, z, 0, a, 0.35).ell(0, 0, 0, 0.032, 0.021, 0.018, { color: 0x4f9a2c, rough: 0.35, paint: (p) => { if (p.lz > 0.001) p.set(0xd6ec8a).mix(0xf6ffd8, 0.7 * smoothstep(0.55, 0.9, Math.abs(Math.sin(p.u * TAU * 4)))); } }, { seg: 12, warp: (p) => { p.z = Math.min(p.z, 0.004); } }).pop();
  }
  s.push(-0.165, 0.062, -0.075);
  s.lathe([[0, 0], [0.027, 0], [0.034, 0.042], [0.031, 0.042], [0.0295, 0.032], [0, 0.032]], 18, { ...plastic(0xffffff, 0.3), paint: (p) => { if (p.v > 0.84) p.set(0xc4200f).mix(0xff7a2c, noise(p.x * 160, p.z * 160) * 0.7); } });
  s.pop();
  [[0.008, 0.002, 0xd7141a], [0.055, -0.006, 0x0f4fc4], [-0.045, 0.026, 0xffc21c]].forEach(([x, z, c], i) => {
    const y = i ? 0.17 : 0.205;
    s.push(x, y, z, 0.12 * (i - 1), i * 0.9, 0.1 - 0.12 * i);
    s.tube([[0, 0, 0], [0, 0.052, 0]], 0.0018, { color: 0xf0dcae, rough: 0.8 }, { seg: 5 });
    s.ribbon([[0, 0.043, 0], [0.013, 0.045, 0.004], [0.028, 0.042, -0.003]], [0, 1, 0], 0.018, { color: c, rough: 0.6 }, 4);
    s.pop();
  });
  return { ...solidOnly(s, { reach: 0.024 }), tied: 0.21 };
}

// ---------------------------------------------------------------- bodó

/** Armoured catfish of length L: head towards +z, belly on local y = 0. The tail starts at `cut` when built apart. */
function catfish(s: Sculpt, L: number, seed: number, part: 'all' | 'front' | 'tail' = 'all', bend = 0) {
  const cut = 0.62;
  const Z = (t: number) => (0.5 - t) * L;
  const X = (t: number) => bend * L * smoothstep(0.3, 1, t) ** 1.6;
  const w = curve([0, 0.05], [0.06, 0.115], [0.16, 0.15], [0.28, 0.152], [0.45, 0.112], [0.65, 0.065], [0.85, 0.035], [1, 0.026]);
  const h = curve([0, 0.035], [0.06, 0.09], [0.16, 0.15], [0.28, 0.178], [0.45, 0.145], [0.65, 0.09], [0.85, 0.055], [1, 0.05]);
  const coat = (p: Vtx) => {
    const top = Math.sin(p.u * TAU);
    // Leopard mesh: light lines around dark blotches, fading to a pale belly.
    const n = noise(p.lx * 66 + seed, p.ly * 66, p.lz * 66), m = Math.abs(n - 0.5);
    p.mix(0xc9a45c, 0.8 * (1 - smoothstep(0.015, 0.07, m)) * smoothstep(-0.4, 0, top)).mix(0xcdb98c, smoothstep(-0.35, -0.85, top) * 0.9);
  };
  const skin: Skin = { color: 0x4a3c26, tint: 0x18110a, rough: 0.26, det: D.scales, amt: 0.75, rep: [12, 15], cell: 0.02, paint: coat };
  const body = (t0: number, t1: number, n: number) => s.grid(steps(18), steps(n, t0, t1), (u, t, p) => {
    const a = u * TAU, c = Math.cos(a), q = Math.sin(a);
    // Flat underside, roof-shaped back with a keel along each flank.
    p.set(X(t) + Math.sign(c) * Math.abs(c) ** 0.72 * w(t) * L, q > 0 ? h(t) * q ** 0.86 * L : h(t) * q * 0.12 * L, Z(t) + (t < 0.02 ? 0.02 * L * (q > 0 ? -q : 0) : 0));
  }, t0 < 0.1 ? { ...skin, paint: (p) => { coat(p); if (p.v < 0.24) p.amt = 0.2; p.mix(0x17110a, 0.7 * (1 - smoothstep(0.004, 0.016, Math.abs(p.v - 0.235)))); } } : skin);
  const fin = (path: V3[], tip: V3[], rays = 7, color = 0x2c2417) => {
    const A = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p))), B = new THREE.CatmullRomCurve3(tip.map((p) => new THREE.Vector3(...p))), a = new THREE.Vector3(), b = new THREE.Vector3();
    s.grid(steps(rays * 2), steps(3), (u, v, p, i) => p.copy(A.getPoint(u, a)).lerp(B.getPoint(u, b), v * (i % 2 ? 0.94 : 1)), {
      color, rough: 0.4, paint: (p) => p.mix(0xc99a4a, 0.75 * smoothstep(0.55, 0.65, noise(p.lx * 90 + seed, p.ly * 90, p.lz * 90))).mul(Math.round(p.u * rays * 2) % 2 ? 0.8 : 1.1),
    }, 'both');
  };
  if (part !== 'tail') {
    body(0, part === 'all' ? 1 : cut + 0.03, part === 'all' ? 24 : 16);
    // Small high-set eyes, nostrils, whiskers by the sucker mouth.
    for (const k of [1, -1]) {
      s.bead([k * 0.088 * L, 0.112 * L, Z(0.145)], [k, 0.75, 0.15], 0.019 * L + 0.001, { color: 0xffd23c, rough: 0.1 }, { seg: 10 });
      s.bead([k * 0.0965 * L, 0.1205 * L, Z(0.142)], [k, 0.75, 0.15], 0.0115 * L + 0.0008, { color: 0x060504, rough: 0.05 }, { seg: 8 });
      s.bead([k * 0.035 * L, 0.082 * L, Z(0.06)], [k * 0.3, 1, 0.4], 0.008 * L, { color: 0x120c06 }, { seg: 6, rows: 2 });
      s.tube([[k * 0.05 * L, 0.012 * L, Z(0.02)], [k * 0.1 * L, 0.008 * L, Z(-0.03)], [k * 0.12 * L, 0.02 * L, Z(-0.05)]], 0.004 * L, { color: 0x8a6a3a, rough: 0.5 }, { seg: 5 });
      // Pectoral spine and its fan.
      const r: V3 = [k * 0.13 * L, 0.03 * L, Z(0.24)];
      s.tube([r, [k * 0.24 * L, 0.026 * L, Z(0.33)], [k * 0.3 * L, 0.02 * L, Z(0.42)]], (t) => 0.013 * L * (1 - 0.6 * t), { color: 0x6a4a22, rough: 0.4 }, { seg: 6 });
      fin([r, [k * 0.13 * L, 0.028 * L, Z(0.3)]], [[k * 0.3 * L, 0.02 * L, Z(0.42)], [k * 0.23 * L, 0.012 * L, Z(0.5)], [k * 0.16 * L, 0.012 * L, Z(0.48)]], 5);
      fin([[k * 0.08 * L, 0.014 * L, Z(0.47)], [k * 0.075 * L, 0.014 * L, Z(0.52)]], [[k * 0.17 * L, 0.008 * L, Z(0.58)], [k * 0.1 * L, 0.008 * L, Z(0.63)]], 4);
    }
    // The sail.
    const back = (t: number): V3 => [X(t), h(t) * 0.97 * L, Z(t)];
    fin([back(0.3), back(0.4), back(0.52)], [[0, 0.36 * L, Z(0.37)], [0, 0.355 * L, Z(0.5)], [0, 0.23 * L, Z(0.63)]], 8);
  }
  if (part !== 'front') {
    if (part === 'tail') body(cut, 1, 9);
    const e = X(1);
    fin([[X(0.7), h(0.7) * 0.95 * L, Z(0.7)], [X(0.77), h(0.77) * 0.95 * L, Z(0.77)]], [[X(0.76), 0.135 * L, Z(0.76)], [X(0.8), 0.1 * L, Z(0.81)]], 3);
    fin([[e, 0.05 * L, Z(0.985)], [e, 0.022 * L, Z(0.99)], [e, -0.002 * L, Z(0.985)]], [[e * 1.1, 0.17 * L, Z(1.24)], [e * 1.1, 0.03 * L, Z(1.13)], [e * 1.1, -0.06 * L, Z(1.26)]], 7);
  }
}

export function bodo(v: number): Model {
  const s = new Sculpt(), tail = new Sculpt(), rng = new Rng(661 + v * 41);
  const R = (y: number) => 0.225 + 0.052 * (y / 0.17) ** 0.8, H = 0.17;
  const tin: Skin = { color: 0xd3dade, tint: 0x8b949b, rough: 0.22, metal: 0.85, det: D.scuff, amt: 0.25 };
  s.lathe([[0, 0.003], [0.21, 0.002], [0.22, 0.004], [R(0.02), 0.014], [R(0.05), 0.05], [R(0.1), 0.1], [R(H), H]], 48, tin);
  s.lathe([[R(H) - 0.004, H], [R(0.1) - 0.005, 0.1], [R(0.05) - 0.005, 0.05]], 48, tin);
  // Two painted hoops: every basin in the market has an owner.
  for (const y of [0.108, 0.132]) s.lathe([[R(y) + 0.0002, y], [R(y + 0.004) + 0.0014, y + 0.004], [R(y + 0.012) + 0.0014, y + 0.012], [R(y + 0.016) + 0.0002, y + 0.016]], 48, { color: v % 2 ? 0x1f63c9 : 0xd7341a, rough: 0.35 });
  s.tube(steps(24).slice(0, 24).map((t): V3 => [Math.sin(t * TAU) * R(H), H + 0.002, Math.cos(t * TAU) * R(H)]), 0.0075, tin, { closed: true, seg: 8, n: 70 });
  s.twin(() => {
    const x = R(0.135);
    s.tube([[x - 0.004, 0.14, 0.048], [x + 0.02, 0.146, 0.042], [x + 0.026, 0.15, 0], [x + 0.02, 0.146, -0.042], [x - 0.004, 0.14, -0.048]], 0.0065, STEEL, { seg: 7 });
  });
  // A palm of lake water, just enough to keep them offended.
  s.surf(40, 5, (u, k, p) => {
    const q = (1 - k) * (R(0.118) - 0.006), a = u * TAU, x = Math.sin(a) * q, z = Math.cos(a) * q;
    p.set(x, 0.116 + 0.004 * noise(x * 26 + v, z * 26), z);
  }, { color: 0x4f7f78, tint: 0xe8fff6, sheen: 0.6, rough: 0.04, paint: (p) => p.mix(0x9cc8b8, 0.55 * smoothstep(0.55, 0.75, noise(p.x * 30, p.z * 30, 3))).mix(0x2c4a44, 0.5 * p.v) }, 'keep');
  // The shoal: nose to tail, on top of each other.
  const lie = (x: number, y: number, z: number, yaw: number, L: number, bend: number, pitch = 0, roll = 0) => {
    s.push(x, y, z, pitch, yaw, roll);
    catfish(s, L, rng.range(0, 90), 'all', bend);
    s.pop();
  };
  lie(-0.108, 0.1, 0.03, 0.05, 0.3, 0.2);
  lie(0.112, 0.1, -0.035, Math.PI + 0.08, 0.3, 0.2);
  lie(-0.03, 0.105, 0.128, 1.5, 0.26, -0.2);
  lie(0.02, 0.105, -0.13, -1.62, 0.26, -0.2);
  lie(-0.035, 0.14, -0.035, 2.7, 0.33, 0.14, -0.05, 0.1);
  // The one who has not accepted his fate: chin on the rim, tail slapping his neighbours.
  const L = 0.38, yaw = 0.5, pitch = -0.2, seat: V3 = [0.055, 0.172, 0.075], q = 7 + v * 11;
  s.push(...seat, pitch, yaw);
  catfish(s, L, q, 'front');
  s.pop();
  const pivot = new THREE.Vector3(0, 0, (0.5 - 0.62) * L).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).add(new THREE.Vector3(...seat));
  tail.push(0, 0, 0, pitch, yaw).push(0, 0, -(0.5 - 0.62) * L);
  catfish(tail, L, q, 'tail');
  tail.pop().pop();
  return {
    parts: [{ geo: s.build({ reach: 0.028 }) }, { geo: tail.build({ ao: 0 }), name: 'tail', pos: [pivot.x, pivot.y, pivot.z] }],
    animate: (rig, time) => {
      // Long sulks, short tantrums.
      const fit = smoothstep(0.62, 0.8, Math.sin(time * 1.1)) + 0.12;
      rig.parts.tail.rotation.set(0, Math.sin(time * 17) * 0.42 * fit, 0);
    },
    tied: 0.2,
  };
}

// ---------------------------------------------------------------- flau

/** Cupuaçu, tucumã, açaí, maracujá, goiaba, abacate, taperebá, groselha. */
const FLAVOURS = [0xfff3d6, 0xf28a1a, 0x5a1f70, 0xffcf2e, 0xff7f95, 0x9ccf5a, 0xffa92e, 0xd81f3a];

/** Plastic tube of frozen juice standing on the origin, knotted at the top. */
function pop(s: Sculpt, len: number, color: number, o: number) {
  s.lathe([[0, 0], [0.013, 0.004], [0.0172, 0.016], [0.0178, len * 0.5], [0.0168, len * 0.84], [0.0085, len * 0.955], [0.0035, len]], 12, {
    color, tint: 0xffffff, sheen: 0.75, rough: 0.12,
    // Frost on the shoulders, darker heart where the juice froze last.
    paint: (p) => p.mix(0xffffff, 0.5 * smoothstep(0.5, 0.78, noise(p.lx * 150 + o, p.ly * 60, p.lz * 150)) + 0.35 * smoothstep(0.78, 0.98, p.v)).mul(0.88 + 0.16 * Math.sin(p.u * TAU + o)),
  });
  s.ell(0, len + 0.002, 0, 0.0052, 0.0042, 0.0052, { color, tint: 0xffffff, sheen: 0.8, rough: 0.2, paint: (p) => p.mix(0xffffff, 0.6) }, { seg: 7 });
  s.push(0, len + 0.003, 0, 0.2, o).blade(0.026, 0.026, { color: 0xf6fbff, tint: 0xffffff, rough: 0.12, sheen: 0.6, det: D.none }, { nv: 3, nu: 4, cup: 0.5, wave: 0.25, shape: (t) => 0.16 + 0.84 * t }).pop();
}

export function flau(v: number): Model {
  const s = new Sculpt(), rng = new Rng(419 + v * 29);
  const W = 0.5, Z = 0.36, H = 0.265, t = 0.032;
  const foam: Skin = { color: 0xf9fbfa, tint: 0xc9d4d4, rough: 0.85, det: D.grain, amt: 0.4, paint: (p) => p.mix(0x9fb0ae, 0.35 * (1 - smoothstep(0, 0.06, p.y)) + 0.2 * smoothstep(0.7, 0.85, noise(p.x * 13, p.y * 13, p.z * 13))) };
  s.rbox(0, 0, 0, W - 0.02, 0.03, Z - 0.02, 0.01, foam);
  for (const k of [1, -1]) {
    s.rbox(0, 0, k * (Z / 2 - t / 2), W, H, t, 0.012, foam, { round: 1, div: [3, 3, 1] });
    s.rbox(k * (W / 2 - t / 2), 0, 0, t, H, Z - 0.02, 0.012, foam, { round: 1, div: [1, 3, 2] });
    s.push(0, 0.128, k * (Z / 2 + 0.0016), 0, k > 0 ? 0 : Math.PI, k * 0.012).decal('flau', 0.43, 0.172, { color: 0xffffff, alpha: 0, rough: 0.8 }).pop();
    // Packing tape on the corners: this cooler has seen things.
    for (const q of [1, -1]) s.rbox(q * (W / 2 - 0.034), 0.03, k * (Z / 2 - 0.0085), 0.072, 0.05, 0.0195, 0.002, { color: 0xc99a52, rough: 0.2, tint: 0xfff0cf, sheen: 0.35 }, { round: 1 });
  }
  // Crushed ice.
  const top = (x: number, z: number) => 0.19 + 0.022 * noise(x * 30, z * 30, v);
  s.surf(18, 12, (u, w, p) => { const x = (u - 0.5) * (W - 0.06), z = (0.5 - w) * (Z - 0.06); p.set(x, top(x, z), z); }, { color: 0xdcf1fc, rough: 0.12, sheen: 0.5, tint: 0xffffff, flat: true, paint: (p) => p.mix(0x9fd2ee, 0.5 * noise(p.x * 30, p.z * 30, 4)) }, 'keep');
  const chip = new THREE.OctahedronGeometry(1, 0);
  for (let i = 0; i < 46; i++) {
    const x = rng.range(-0.21, 0.21), z = rng.range(-0.14, 0.14), r = rng.range(0.008, 0.017);
    s.push(x, top(x, z) + 0.004, z, rng.range(0, 6), rng.range(0, 6), 0, [r, r * rng.range(0.5, 1), r]).geo(chip, { color: rng.pick([0xf2fbff, 0xdff3ff, 0xc6e8fb]), rough: 0.1, sheen: 0.6, tint: 0xffffff, flat: true }).pop();
  }
  // Sorted by flavour for about five minutes, then the children arrived.
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
    if (rng.chance(0.09)) continue;
    const x = (i - 3.5) * 0.0535 + rng.range(-0.006, 0.006), z = (j - 1.5) * 0.066 + rng.range(-0.008, 0.008) + 0.004;
    const mixed = rng.chance(0.24) ? rng.int(0, 7) : (Math.floor((i + (j > 1 ? 1 : 0)) / 1.2) + v * 3) % 8;
    s.push(x, 0.165 + rng.range(-0.012, 0.022), z, rng.range(-0.24, 0.24) - z * 0.6, rng.range(0, 6)).push(0, 0, 0, 0, 0, x * -0.5);
    pop(s, 0.16, FLAVOURS[mixed], i * 1.7 + j);
    s.pop().pop();
  }
  // Lid leaning at the back.
  s.push(0.012, 0.255, -Z / 2 + 0.006, -0.32, 0, 0.03);
  s.rbox(0, 0, -0.014, W - 0.03, 0.165, 0.03, 0.01, foam, { round: 1, div: [3, 2, 1] });
  s.push(0, 0.088, 0.0022).decal('flauLid', 0.4, 0.1, { color: 0xffffff, alpha: 0, rough: 0.8 }).pop();
  s.pop();
  for (let i = 0; i < 22; i++) {
    const k = rng.sign();
    s.bead([rng.range(-0.23, 0.23), rng.range(0.02, 0.24), k * (Z / 2 + 0.0008)], [0, -0.2, k], rng.range(0.002, 0.004), { color: 0xd8f0ff, rough: 0.04 }, { seg: 6, rows: 2 });
  }
  return solidOnly(s, { reach: 0.024 });
}

// ---------------------------------------------------------------- x-caboquinho

/** Bread roll split along its side and overfilled: tucumã, curd cheese, fried pacovã. Lies along x, mouth towards +z. */
function sandwich(s: Sculpt, rng: Rng, L: number) {
  const o = rng.range(0, 60);
  const crust: Skin = {
    color: 0xd9943c, tint: 0x8a4a14, rough: 0.5, det: D.grain, amt: 0.35,
    paint: (p) => p.mix(0xf2c67a, 0.6 * noise(p.lx * 24 + o, p.ly * 40, p.lz * 40)).mix(0x9a5418, 0.6 * smoothstep(0.7, 1, p.v)),
  };
  const half = (up: 1 | -1) => s.ell(0, 0, 0, L / 2, 0.034, 0.041, up > 0 ? {
    // The baker's slash along the top.
    ...crust, paint: (p) => { crust.paint!(p); p.mix(0xffe6b0, 0.85 * (1 - smoothstep(0.004, 0.011, Math.abs(p.lz + 0.006 + 0.006 * Math.sin(p.lx * 40)))) * smoothstep(0.02, 0.028, p.ly) * smoothstep(0.46, 0.34, Math.abs(p.lx) / L)); },
  } : crust, { seg: 18, rows: 9, warp: (p) => { if (p.y * up < 0) p.y = 0; p.y *= up > 0 ? 1.12 : 0.86; } });
  s.push(0, 0.028, 0);
  half(-1);
  s.push(0, 0.021, -0.012, -0.22);
  half(1);
  s.pop();
  // Filling, in the order it falls on your shirt.
  s.rbox(0, 0.0, 0.006, L * 0.82, 0.011, 0.07, 0.004, { color: 0xfff2cf, tint: 0xc98a3a, rough: 0.4, paint: (p) => p.mix(0xc07a2c, 0.8 * smoothstep(0.6, 0.9, Math.sin(p.x * 150))) }, { div: [12, 1, 1], round: 1 });
  for (let i = 0; i < 5; i++) {
    const x = lerp(-0.36, 0.36, i / 4) * L;
    s.push(x, 0.0145, 0.022, 0.2, 0, rng.range(-0.2, 0.2)).ell(0, 0, 0, 0.0155, 0.0052, 0.024, { color: 0xf0b53a, rough: 0.25, paint: (p) => p.mix(0x9a5210, 0.7 * smoothstep(0.55, 0.8, noise(p.lx * 160 + o, p.lz * 160))) }, { seg: 10 }).pop();
  }
  for (let i = 0; i < 11; i++) {
    const x = lerp(-0.4, 0.4, i / 10) * L + rng.range(-0.004, 0.004);
    s.ribbon([[x, 0.021, -0.012], [x + rng.range(-0.006, 0.006), 0.024, 0.024], [x + rng.range(-0.008, 0.008), 0.014 - rng.range(0, 0.012), 0.047]], [1, 0, 0.2], 0.0135, { color: rng.pick([0xff8a12, 0xf57a0a, 0xffa22c]), tint: 0xffd08a, rough: 0.35 }, 3);
  }
  s.pop();
}

export function caboquinho(v: number): Model {
  const s = new Sculpt(), rng = new Rng(277 + v * 53);
  const W = 0.5, Z = 0.38, H = 0.1;
  const crate = plastic([0xe23a2e, 0x1f63c9][v % 2], 0.35);
  s.rbox(0, 0, 0, W - 0.01, 0.01, Z - 0.01, 0.003, crate);
  for (const k of [1, -1]) {
    // Vented bakery crate.
    for (const [y, h] of [[0.0, 0.034], [H - 0.03, 0.03]]) {
      s.rbox(0, y, k * (Z / 2 - 0.006), W, h, 0.012, 0.004, crate);
      s.rbox(k * (W / 2 - 0.006), y, 0, 0.012, h, Z - 0.01, 0.004, crate);
    }
    for (let i = 0; i < 12; i++) s.rbox(lerp(-1, 1, i / 11) * (W / 2 - 0.012), 0.03, k * (Z / 2 - 0.006), 0.014, H - 0.055, 0.009, 0.002, crate, { round: 1 });
    for (let i = 0; i < 9; i++) s.rbox(k * (W / 2 - 0.006), 0.03, lerp(-1, 1, i / 8) * (Z / 2 - 0.02), 0.009, H - 0.055, 0.014, 0.002, crate, { round: 1 });
    s.push(0, H * 0.5, k * (Z / 2 + 0.0022), 0, k > 0 ? 0 : Math.PI).decal('caboquinho', 0.33, 0.074, { color: 0xffffff, rough: 0.5 }).pop();
  }
  // Checked cloth, tucked in badly.
  const edges = (n: number) => steps(n).slice(0, n).flatMap((t) => [t + 1e-4, t + 1 / n - 1e-4]);
  s.grid(edges(16), edges(12), (a, b, p) => {
    const x = (a - 0.5) * (W - 0.02), z = (0.5 - b) * (Z - 0.02), e = Math.max(Math.abs(a - 0.5), Math.abs(b - 0.5)) * 2;
    p.set(x, 0.045 + smoothstep(0.82, 1, e) * 0.058 + 0.007 * noise(x * 22, z * 22, v), z);
  }, {
    color: 0xffffff, tint: 0xd8d2c8, rough: 0.92, det: D.cloth, amt: 0.3,
    paint: (p) => p.mix(v % 2 ? 0x1f63c9 : 0xd7241a, ((Math.floor(p.u * 16) % 2) + (Math.floor(p.v * 12) % 2)) * 0.46),
  }, 'keep');
  const roll = (x: number, z: number, yaw: number, y: number, lean: number) => {
    s.push(x, y, z, lean, yaw);
    sandwich(s, rng, 0.165);
    s.pop();
  };
  roll(-0.145, 0.1, 0.08, 0.058, 0.32);
  roll(0.045, 0.105, -0.06, 0.058, 0.3);
  roll(-0.14, -0.005, -0.05, 0.062, 0.3);
  roll(0.05, 0.0, 0.1, 0.062, 0.34);
  roll(-0.135, -0.11, 0.04, 0.062, 0.26);
  roll(-0.045, 0.05, 0.22, 0.115, 0.24);
  roll(0.055, -0.11, -0.05, 0.062, 0.26);
  // The coffee flask: breakfast is not a sandwich, it is an institution.
  s.push(0.192, 0.045, 0.0);
  s.lathe([[0, 0], [0.038, 0], [0.042, 0.005], [0.042, 0.165], [0.039, 0.18], [0.029, 0.196], [0.029, 0.2], [0.032, 0.202], [0.032, 0.236], [0.028, 0.243], [0, 0.243]], 26, {
    color: [0x1f63c9, 0xd7241a][v % 2], rough: 0.24, sheen: 0.3, tint: 0xffffff,
    paint: (p) => { if (p.ly > 0.2) p.set(0xf4f1e6); else if (p.ly > 0.178) p.set(0xdfe5e9); else if (Math.abs(p.ly - 0.09) < 0.034) p.mix(0xffc21c, 1 - smoothstep(0.5, 0.56, Math.abs((p.u * 9) % 1 - 0.5) + Math.abs(p.ly - 0.09) * 13)); },
  });
  s.tube([[0.04, 0.155, 0], [0.066, 0.15, 0], [0.068, 0.1, 0], [0.066, 0.055, 0], [0.04, 0.05, 0]], 0.0065, plastic(0xf4f1e6), { seg: 7 });
  s.pop();
  // Two paper cups upside down.
  for (const [x, z, h] of [[0.2, 0.115, 0.062], [0.2, -0.12, 0.062]]) s.push(x, 0.048, z).lathe([[0.027, 0], [0.028, 0.003], [0.02, h], [0, h]], 16, { ...plastic(0xffffff, 0.5), paint: (p) => p.mix(0xd7241a, 1 - smoothstep(0.004, 0.006, Math.abs(p.ly - 0.028))) }).pop();
  return solidOnly(s, { reach: 0.024 });
}
