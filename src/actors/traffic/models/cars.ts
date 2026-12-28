/** Four-wheelers: a 90s hatchback, a round-nosed old pickup and the minibus. Bodies are lofted from sections along z. */
import { clamp, lerp } from '../../../core/math';
import { PART } from '../looks';
import { licencePlate, sidePlate } from './bikes';
import { type Kit, RIG, S, type Surf, type V3 } from './kit';
import { bananas, crate, sack } from './trikes';

interface Key {
  z: number;
  /** Half width at the waist. */
  hw: number;
  /** Shoulder height. */
  belt: number;
  /** Half width and height of the roof (or bonnet) edge, height at the centre line. */
  tw: number;
  te: number;
  top: number;
}

interface Arch {
  z: number;
  y: number;
  r: number;
}

type P2 = [number, number];

/** Rounds the corners of a polygon. */
function rounded(poly: P2[], r: number, steps = 3): P2[] {
  const out: P2[] = [];
  poly.forEach((p, i) => {
    const a = poly[(i + poly.length - 1) % poly.length], b = poly[(i + 1) % poly.length];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const t = Math.min(r, la * 0.45, lb * 0.45);
    const p0: P2 = [p[0] + ((a[0] - p[0]) * t) / la, p[1] + ((a[1] - p[1]) * t) / la], p1: P2 = [p[0] + ((b[0] - p[0]) * t) / lb, p[1] + ((b[1] - p[1]) * t) / lb];
    for (let k = 0; k <= steps; k++) {
      const u = k / steps, v = 1 - u;
      out.push([p0[0] * v * v + p[0] * 2 * u * v + p1[0] * u * u, p0[1] * v * v + p[1] * 2 * u * v + p1[1] * u * u]);
    }
  });
  return out;
}

const grow = (poly: P2[], d: number): P2[] => {
  const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  return poly.map(([x, y]) => {
    const l = Math.hypot(x - cx, y - cy) || 1;
    return [x + ((x - cx) / l) * d, y + ((y - cy) / l) * d];
  });
};

class Coach {
  constructor(private keys: Key[], private sill: number, private arches: Arch[]) {}

  at(z: number): Key {
    const k = this.keys;
    let i = 1;
    while (i < k.length - 1 && k[i].z > z) i++;
    const a = k[i - 1], b = k[i];
    const t = clamp((z - a.z) / (b.z - a.z));
    return { z, hw: lerp(a.hw, b.hw, t), belt: lerp(a.belt, b.belt, t), tw: lerp(a.tw, b.tw, t), te: lerp(a.te, b.te, t), top: lerp(a.top, b.top, t) };
  }

  bottom(z: number): number {
    let y = this.sill;
    for (const a of this.arches) {
      const d = Math.abs(z - a.z);
      if (d < a.r) y = Math.max(y, a.y + Math.sqrt(a.r * a.r - d * d));
    }
    return y;
  }

  /** Left half of the section at z, from the sill up to the centre line. */
  half(z: number): P2[] {
    const s = this.at(z), b = Math.min(this.bottom(z), s.belt - 0.1);
    const mid = lerp(b, s.belt, 0.5);
    return [
      [s.hw - 0.06, b], [s.hw - 0.012, b + 0.04], [s.hw, mid], [s.hw - 0.008, s.belt - 0.05], [s.hw - 0.035, s.belt],
      [lerp(s.hw - 0.035, s.tw + 0.018, 0.5), lerp(s.belt, s.te - 0.045, 0.5)], [s.tw + 0.018, s.te - 0.045],
      [s.tw - 0.03, s.te], [s.tw * 0.55, lerp(s.te, s.top, 0.72)], [0, s.top],
    ];
  }

  /** x of the left flank at height y. */
  side(z: number, y: number): number {
    const h = this.half(z);
    for (let i = 1; i < 7; i++) if (y <= h[i][1] || i === 6) return lerp(h[i - 1][0], h[i][0], clamp((y - h[i - 1][1]) / (h[i][1] - h[i - 1][1] || 1)));
    return h[0][0];
  }

  /** Height of the upper surface at x. */
  over(z: number, x: number): number {
    const h = this.half(z), a = Math.abs(x);
    for (let i = h.length - 1; i > 6; i--) if (a <= h[i - 1][0]) return lerp(h[i][1], h[i - 1][1], clamp((a - h[i][0]) / (h[i - 1][0] - h[i][0] || 1)));
    return h[6][1];
  }

  build(k: Kit) {
    const zs = new Set(this.keys.map((q) => q.z));
    const n = k.near ? 10 : 5;
    for (const a of this.arches) for (let i = 0; i <= n; i++) {
      const z = a.z + a.r * Math.cos((i / n) * Math.PI) * 0.999;
      if (z < this.keys[0].z && z > this.keys[this.keys.length - 1].z) zs.add(z);
    }
    const order = [...zs].sort((a, b) => a - b);
    const ring = (z: number): V3[] => {
      const h = this.half(z);
      return [...h.map(([x, y]): V3 => [x, y, z]), ...h.slice(0, -1).reverse().map(([x, y]): V3 => [-x, y, z])];
    };
    k.use(S.paint).shell(order.map(ring), 0.5);
    const cap = (z: number, dir: number) => k.decal(ring(z).map(([x, y]): P2 => [x, y]), (x, y) => [x, y, z], [0, 0, dir]);
    cap(order[0], -1);
    cap(order[order.length - 1], 1);
    // Wheel tubs and arch lips.
    k.sides(() => {
      for (const a of this.arches) {
        const w = this.at(a.z).hw;
        k.use(S.rubber).lathe('x', [w - 0.14, a.y, a.z], [[a.r - 0.004, 0.12], [a.r - 0.004, -0.16], [0.06, -0.16]], 18, { from: -1.75, to: 1.75, crease: 0.4 });
        k.use(S.plastic).lathe('x', [w, a.y, a.z], [[a.r - 0.012, -0.03], [a.r - 0.012, -0.004], [a.r + 0.004, 0.012], [a.r + 0.026, 0.006], [a.r + 0.034, -0.02]], 20, { from: -1.5, to: 1.5, crease: 1.2 });
      }
    });
    const first = this.keys[0].z, last = this.keys[this.keys.length - 1].z;
    k.use(S.rubber).box(0, this.sill + 0.07, (first + last) / 2, this.at(0).hw * 2 - 0.16, 0.14, first - last - 0.1, 0.01);
  }

  /** Window or panel on the left flank, outline in (z, y). */
  flank(k: Kit, s: Surf, outline: P2[], lift: number) {
    k.use(s).decal(outline, (z, y) => [this.side(z, y) + lift, y, z], [1, 0, 0]);
  }

  /** Window with a rubber seal around it. */
  window(k: Kit, outline: P2[], r = 0.04) {
    const o = rounded(outline, r);
    this.flank(k, S.rubber, grow(o, 0.014), 0.004);
    this.flank(k, S.glass, o, 0.008);
  }

  /** Dark gap along a polyline on the flank. */
  seam(k: Kit, pts: P2[], w = 0.007) {
    if (!k.near) return;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = (-(b[1] - a[1]) / l) * w * 0.5, ny = ((b[0] - a[0]) / l) * w * 0.5;
      this.flank(k, { color: 0x0b0b0d, rough: 0.9 }, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], 0.0025);
    }
  }

  /** Front or rear screen: x across, t from the bottom (z0) to the top (z1). */
  screen(k: Kit, z0: number, z1: number, x0: number, x1: number, t0: number, t1: number, dir: 1 | -1) {
    const rise = this.over(z1, 0) - this.over(z0, 0);
    const n: V3 = [0, Math.abs(z1 - z0), rise * dir];
    const l = Math.hypot(...n);
    const lay = (x: number, t: number, lift: number): V3 => {
      const z = lerp(z0, z1, t);
      return [x, this.over(z, x) + (n[1] / l) * lift, z + (n[2] / l) * lift];
    };
    const sheet = (s: Surf, pad: number, lift: number) => k.use(s).patch((u, v) => {
      const t = lerp(t0 - pad, t1 + pad, v);
      // Rounded corners: pull the ends in near the top and bottom edges.
      const edge = Math.max(0, 1 - Math.min(v, 1 - v) / 0.12);
      const w = lerp(x0, x1, t) + pad * 0.6 - 0.035 * edge * edge;
      return lay((u - 0.5) * 2 * w * dir, t, lift);
    }, 10, 8);
    sheet(S.rubber, 0.045, 0.004);
    sheet(S.glass, 0, 0.009);
  }
}

function carWheel(k: Kit, x: number, y: number, z: number, r: number, w: number, rig: number, cap: Surf = S.alloy) {
  const h = w / 2, s = Math.sign(x);
  k.rig(rig, x, y, z);
  const at: V3 = [x, y, z];
  k.use(S.rubber).lathe('x', at, [[r * 0.64, -h * 0.86], [r * 0.8, -h], [r * 0.95, -h * 0.94], [r, -h * 0.7], [r, h * 0.7], [r * 0.95, h * 0.94], [r * 0.8, h], [r * 0.64, h * 0.86]], 26, { crease: 0.62 });
  k.push(x, y, z, 0, s > 0 ? 0 : Math.PI);
  k.use(S.dark).lathe('x', [0, 0, 0], [[r * 0.65, h * 0.84], [r * 0.6, h * 0.86], [r * 0.56, h * 0.5], [0, h * 0.42]], 22, { crease: 0.6 });
  k.use(cap).lathe('x', [0, 0, 0], [[r * 0.65, h * 0.88], [r * 0.61, h * 0.96], [r * 0.57, h * 0.9]], 22, { crease: 1 });
  k.lathe('x', [0, 0, 0], [[r * 0.2, h * 0.5], [r * 0.19, h * 0.92], [r * 0.1, h * 0.98], [0, h * 0.98]], 14, { crease: 0.8 });
  const n = k.near ? 7 : 5;
  for (let i = 0; i < n; i++) {
    k.push(0, 0, 0, (i / n) * Math.PI * 2);
    k.box(h * 0.72, r * 0.39, 0, 0.022, r * 0.44, r * 0.17, 0.007);
    k.pop();
  }
  k.pop().rig(RIG.none);
}

const bar = (path: V3[]): V3[] => [...path, ...path.slice(0, -1).reverse().map(([x, y, z]): V3 => [-x, y, z])];

/** Left arm hanging out of the window: it is hot in here. */
function elbowOut(k: Kit, x: number, y: number, z: number) {
  k.part(PART.driver);
  k.use(S.shirt).sweep([[x - 0.1, y + 0.05, z + 0.02], [x + 0.02, y + 0.035, z - 0.02], [x + 0.07, y + 0.03, z - 0.05]], [0.058, 0.056, 0.053], { seg: 9, cap1: 'flat' });
  k.use(S.skin).sweep([[x + 0.05, y + 0.03, z - 0.04], [x + 0.11, y + 0.02, z - 0.08], [x + 0.1, y + 0.01, z + 0.04], [x + 0.085, y - 0.02, z + 0.17], [x + 0.08, y - 0.05, z + 0.24]], [0.044, 0.044, 0.04, 0.032, 0.036], { seg: 9 });
  k.part(0);
}

export function hatchback(k: Kit) {
  const R = 0.29, ax = 1.16;
  const c = new Coach([
    { z: 1.83, hw: 0.71, belt: 0.6, tw: 0.58, te: 0.655, top: 0.665 },
    { z: 1.78, hw: 0.752, belt: 0.68, tw: 0.64, te: 0.725, top: 0.738 },
    { z: 1.58, hw: 0.785, belt: 0.745, tw: 0.69, te: 0.79, top: 0.808 },
    { z: 1.0, hw: 0.802, belt: 0.825, tw: 0.71, te: 0.87, top: 0.892 },
    { z: 0.72, hw: 0.805, belt: 0.87, tw: 0.7, te: 0.925, top: 0.945 },
    { z: 0.12, hw: 0.805, belt: 0.9, tw: 0.585, te: 1.355, top: 1.392 },
    { z: -0.35, hw: 0.805, belt: 0.905, tw: 0.592, te: 1.392, top: 1.436 },
    { z: -1.1, hw: 0.8, belt: 0.91, tw: 0.585, te: 1.382, top: 1.424 },
    { z: -1.4, hw: 0.79, belt: 0.915, tw: 0.565, te: 1.345, top: 1.378 },
    { z: -1.68, hw: 0.77, belt: 0.88, tw: 0.63, te: 0.935, top: 0.95 },
    { z: -1.78, hw: 0.752, belt: 0.79, tw: 0.63, te: 0.84, top: 0.852 },
    { z: -1.82, hw: 0.72, belt: 0.7, tw: 0.58, te: 0.75, top: 0.76 },
  ], 0.235, [{ z: ax, y: R, r: 0.345 }, { z: -ax, y: R, r: 0.345 }]);
  c.build(k);
  for (const s of [1, -1]) {
    carWheel(k, s * 0.7, R, ax, R, 0.175, RIG.carWheel);
    carWheel(k, s * 0.7, R, -ax, R, 0.175, RIG.wheel);
  }
  c.screen(k, 0.72, 0.12, 0.64, 0.555, 0.07, 0.93, 1);
  c.screen(k, -1.68, -1.4, 0.58, 0.53, 0.12, 0.88, -1);
  k.sides((s) => {
    c.window(k, [[0.57, 0.955], [0.14, 1.3], [-0.35, 1.336], [-0.35, 0.955]]);
    c.window(k, [[-0.45, 0.955], [-0.45, 1.338], [-1.0, 1.326], [-1.24, 1.02], [-1.24, 0.955]]);
    c.seam(k, [[0.63, 0.92], [0.7, 0.62], [0.68, 0.3], [-0.38, 0.29], [-0.4, 0.92], [-0.4, 1.36], [0.12, 1.33]]);
    c.seam(k, [[0.72, 0.9], [1.1, 0.84], [1.6, 0.76]]);
    k.use(S.plastic).box(c.side(-0.27, 0.83) + 0.008, 0.83, -0.27, 0.022, 0.03, 0.14, 0.008);
    const rub = (z0: number, z1: number) => k.use(S.plastic).sweep([[c.side(z0, 0.56) + 0.006, 0.56, z0], [c.side((z0 + z1) / 2, 0.56) + 0.006, 0.56, (z0 + z1) / 2], [c.side(z1, 0.56) + 0.006, 0.56, z1]], [[0.014, 0.036], [0.014, 0.036], [0.014, 0.036]], { seg: 8, up: [0, 1, 0], pow: 3 });
    rub(0.77, -0.77);
    // Door mirror.
    k.use(S.plastic).sweep([[0.77, 0.96, 0.52], [0.86, 0.985, 0.5]], 0.018, { seg: 6 });
    k.sweep([[0.875, 1.0, 0.54], [0.885, 1.0, 0.49], [0.885, 1.0, 0.455]], [[0.045, 0.035], [0.078, 0.058], [0.076, 0.056]], { seg: 12, up: [0, 1, 0], pow: 3, cap1: 'flat' });
    k.use(S.chrome).box(0.885, 1.0, 0.452, 0.125, 0.085, 0.004, 0.001);
    // Lamps.
    k.use(S.dark).box(0.525, 0.655, 1.812, 0.33, 0.155, 0.06, 0.02);
    k.use(S.chrome).box(0.525, 0.655, 1.83, 0.3, 0.128, 0.04, 0.012);
    k.use(S.headlight).box(0.52, 0.655, 1.846, 0.275, 0.108, 0.03, 0.013);
    k.use(s > 0 ? S.blinkL : S.blinkR).box(0.7, 0.655, 1.79, 0.06, 0.11, 0.07, 0.014);
    k.use(S.taillight).box(0.665, 0.755, -1.79, 0.15, 0.13, 0.07, 0.018);
    k.use(s > 0 ? S.blinkL : S.blinkR).box(0.665, 0.655, -1.795, 0.15, 0.062, 0.07, 0.014);
    k.use(S.plate).box(0.55, 0.655, -1.8, 0.075, 0.055, 0.06, 0.01);
  });
  // Grille, bumpers, trim.
  k.use(S.plastic).box(0, 0.655, 1.822, 0.74, 0.12, 0.04, 0.012);
  k.use(S.grey);
  for (let i = 0; i < 4; i++) k.box(0, 0.614 + i * 0.027, 1.844, 0.7, 0.011, 0.014, 0.003);
  k.use(S.chrome).box(0, 0.655, 1.854, 0.085, 0.05, 0.012, 0.012);
  k.use(S.grey);
  const fat = (n: number): P2[] => Array.from({ length: n }, () => [0.045, 0.1]);
  k.sweep(bar([[0.785, 0.41, 1.5], [0.785, 0.41, 1.68], [0.7, 0.41, 1.83], [0.45, 0.41, 1.885], [0, 0.41, 1.9]]), fat(9), { seg: 12, up: [0, 1, 0], pow: 3.6 });
  k.sweep(bar([[0.785, 0.43, -1.5], [0.785, 0.43, -1.66], [0.7, 0.43, -1.81], [0.45, 0.43, -1.86], [0, 0.43, -1.87]]), fat(9), { seg: 12, up: [0, 1, 0], pow: 3.6 });
  k.use(S.plastic).box(0, 0.39, 1.94, 0.62, 0.06, 0.012, 0.004);
  licencePlate(k, 0, 0.4, -1.925, 0.36, 0.11);
  k.push(0, 0, 0, 0, Math.PI);
  licencePlate(k, 0, 0.44, -1.955, 0.36, 0.11);
  k.pop();
  if (k.near) {
    k.use(S.rubber);
    for (const x of [0.08, -0.42]) k.tube([[x, 0.955, 0.77], [x + 0.28, 1.0, 0.66], [x + 0.42, 1.07, 0.575]], 0.008, { seg: 4, steps: 4 });
    k.tube([[0, 0.965, -1.71], [0.22, 1.05, -1.665]], 0.007, { seg: 4 });
    k.box(0, 0.79, -1.815, 0.3, 0.026, 0.02, 0.008);
    k.use(S.dark).tube([[0.3, 1.4, 0.18], [0.28, 1.56, 0.02], [0.24, 1.86, -0.3]], 0.0035, { seg: 4, steps: 4 });
  }
  k.use(S.steel).cyl('z', [-0.46, 0.25, -1.8], 0.026, 0.18, 10);
  elbowOut(k, 0.74, 0.955, -0.02);

  k.part(PART.x1);
  roofRack(k, 0.5, 1.43, 0.0, -1.1);
  k.push(0, 1.585, -0.52, 0.02, 0.06);
  k.use({ color: 0xd8dfe8, rough: 0.92 }).box(0, 0, 0, 1.2, 0.19, 1.75, 0.07);
  k.use({ color: 0x3f7fc0, rough: 0.92 });
  for (let i = 0; i < 6; i++) k.box(-0.5 + i * 0.2, 0, 0, 0.055, 0.194, 1.62, 0.004);
  k.use(S.woodDark).box(0.1, 0.26, -0.2, 0.42, 0.045, 0.42, 0.01).box(0.1, 0.44, -0.01, 0.42, 0.34, 0.035, 0.01);
  for (const [x, z] of [[-0.08, -0.38], [0.28, -0.38], [-0.08, -0.02], [0.28, -0.02]]) k.box(x, 0.46, z, 0.035, 0.4, 0.035, 0.006);
  k.pop();
  k.use({ color: 0xcaa65a, rough: 0.92 });
  for (const z of [-0.1, -0.95]) k.tube([[0.58, 1.33, z], [0.63, 1.6, z], [0.55, 1.7, z], [-0.55, 1.7, z], [-0.63, 1.6, z], [-0.58, 1.33, z]], 0.011, { seg: 5, steps: 18, tension: 0.12 });
  // The loudspeaker car that sells everything to everybody.
  k.part(PART.x2);
  roofRack(k, 0.5, 1.43, 0.0, -1.1);
  k.use(S.plastic).box(0, 1.78, -0.45, 1.15, 0.52, 0.55, 0.03);
  k.sides(() => {
    for (const dir of [1, -1]) {
      k.push(0.29, 1.78, -0.45, 0, dir > 0 ? 0 : Math.PI);
      k.use(S.steel).lathe('z', [0, 0, 0.275], [[0.215, 0], [0.225, 0.012], [0.205, 0.02], [0.19, 0.008]], 22, { crease: 1 });
      k.use(S.rubber).lathe('z', [0, 0, 0.275], [[0.19, 0.008], [0.165, 0.014], [0.05, -0.045], [0, -0.04]], 22, { crease: 0.7 });
      k.use(S.paint2).ball(0, 0, 0.246, 0.05, 0.05, 0.03, 10);
      k.pop();
    }
    k.use(S.plate).lathe('z', [0.28, 2.17, -0.38], [[0.03, -0.2], [0.04, -0.05], [0.09, 0.09], [0.17, 0.2]], 18, { crease: 1 });
    k.lathe('z', [0.28, 2.17, -0.38], [[0.165, 0.2], [0.085, 0.09], [0.035, -0.05], [0, -0.06]], 18, { crease: 1 });
  });
  k.part(0);
}

function roofRack(k: Kit, hw: number, y: number, z0: number, z1: number) {
  k.use(S.steel);
  for (const z of [z0, (z0 + z1) / 2, z1]) k.tube([[hw + 0.05, y - 0.06, z], [hw, y + 0.05, z], [-hw, y + 0.05, z], [-hw - 0.05, y - 0.06, z]], 0.013, { seg: 6, steps: 8, tension: 0.1 });
  k.sides(() => k.sweep([[hw - 0.03, y + 0.062, z0 + 0.12], [hw - 0.03, y + 0.062, z1 - 0.12]], 0.012, { seg: 6 }));
}

export function pickup(k: Kit) {
  const R = 0.36, ax = 1.42;
  const front: Arch = { z: ax, y: R, r: 0.43 };
  const c = new Coach([
    { z: 2.28, hw: 0.74, belt: 0.78, tw: 0.56, te: 0.86, top: 0.89 },
    { z: 2.2, hw: 0.84, belt: 0.88, tw: 0.66, te: 0.97, top: 1.0 },
    { z: 1.98, hw: 0.9, belt: 0.95, tw: 0.72, te: 1.045, top: 1.085 },
    { z: 1.1, hw: 0.925, belt: 1.0, tw: 0.75, te: 1.115, top: 1.16 },
    { z: 0.84, hw: 0.93, belt: 1.02, tw: 0.76, te: 1.15, top: 1.185 },
    { z: 0.38, hw: 0.93, belt: 1.05, tw: 0.665, te: 1.655, top: 1.7 },
    { z: 0.1, hw: 0.93, belt: 1.055, tw: 0.68, te: 1.705, top: 1.76 },
    { z: -0.28, hw: 0.925, belt: 1.055, tw: 0.68, te: 1.69, top: 1.742 },
    { z: -0.44, hw: 0.915, belt: 1.05, tw: 0.68, te: 1.58, top: 1.62 },
  ], 0.4, [front]);
  c.build(k);
  for (const s of [1, -1]) {
    carWheel(k, s * 0.79, R, ax, R, 0.21, RIG.carWheel, S.plate);
    carWheel(k, s * 0.79, R, -ax, R, 0.21, RIG.wheel, S.plate);
  }
  c.screen(k, 0.84, 0.38, 0.69, 0.635, 0.1, 0.9, 1);
  k.use(S.rubber).decal(rounded([[-0.56, 1.14], [0.56, 1.14], [0.52, 1.52], [-0.52, 1.52]], 0.06), (x, y) => [x, y, -0.444], [0, 0, -1]);
  k.use(S.glass).decal(rounded([[-0.53, 1.17], [0.53, 1.17], [0.49, 1.49], [-0.49, 1.49]], 0.05), (x, y) => [x, y, -0.449], [0, 0, -1]);
  k.sides((s) => {
    c.window(k, [[0.66, 1.12], [0.42, 1.585], [-0.26, 1.61], [-0.26, 1.12]], 0.06);
    c.seam(k, [[0.74, 1.08], [0.76, 0.62], [0.72, 0.48], [-0.32, 0.47], [-0.33, 1.08], [-0.33, 1.64], [0.38, 1.62]]);
    k.use(S.chrome).box(c.side(-0.18, 0.95) + 0.012, 0.95, -0.18, 0.02, 0.028, 0.15, 0.009);
    k.sweep([[c.side(1.9, 0.86) + 0.004, 0.86, 1.86], [c.side(0.8, 0.88) + 0.005, 0.88, 0.8], [c.side(-0.3, 0.88) + 0.005, 0.88, -0.4]], [[0.008, 0.013], [0.008, 0.013], [0.008, 0.013]], { seg: 6, up: [0, 1, 0] });
    k.use(S.chrome).sweep([[0.9, 1.13, 0.62], [1.02, 1.2, 0.64]], 0.011, { seg: 5 }).ball(1.04, 1.24, 0.63, 0.085, 0.085, 0.022, 14);
    k.use(S.glass).ball(1.04, 1.24, 0.618, 0.074, 0.074, 0.018, 12);
    // Round lamps in deep chrome bezels.
    k.use(S.chrome).lathe('z', [0.6, 0.815, 2.2], [[0.15, 0], [0.152, 0.07], [0.14, 0.095], [0.118, 0.085]], 24, { crease: 1 });
    k.use(S.headlight).lathe('z', [0.6, 0.815, 2.2], [[0.12, 0.08], [0.09, 0.105], [0.045, 0.118], [0, 0.122]], 20);
    k.use(s > 0 ? S.blinkL : S.blinkR).ball(0.6, 0.62, 2.27, 0.055, 0.032, 0.03, 10);
    k.use(S.rubber).box(0.86, 0.4, -0.48, 0.1, 0.05, 0.3, 0.01);
  });
  // Grille of polished bars, heavy bumpers.
  k.use(S.dark).box(0, 0.805, 2.262, 0.86, 0.2, 0.05, 0.02);
  k.use(S.chrome);
  for (let i = 0; i < 5; i++) k.box(0, 0.73 + i * 0.038, 2.294, 0.84, 0.016, 0.022, 0.006);
  k.box(0, 0.806, 2.3, 0.03, 0.2, 0.026, 0.006);
  k.sweep(bar([[0.9, 0.5, 2.1], [0.86, 0.5, 2.28], [0.6, 0.5, 2.36], [0, 0.5, 2.385]]), Array.from({ length: 7 }, (): P2 => [0.03, 0.085]), { seg: 10, up: [0, 1, 0], pow: 3.4 });
  k.push(0, 0, 0, 0, Math.PI);
  licencePlate(k, 0, 0.5, -2.425, 0.36, 0.11);
  k.pop();

  // Load bed with its own arches, stake pockets and tailgate.
  const z0 = -2.34, z1 = -0.53, y0 = 0.5, y1 = 1.08, W = 0.93;
  const edge: P2[] = [[z1, y0], [z1, y1], [z0, y1], [z0, y0 + 0.04]];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI - (i / 10) * Math.PI;
    edge.push([-ax + Math.cos(a) * 0.43, Math.max(y0, R + Math.sin(a) * 0.43)]);
  }
  k.use(S.dark).box(0, 0.6, (z0 + z1) / 2, 1.0, 0.12, z1 - z0, 0.02);
  k.use(S.wood);
  for (let i = 0; i < (k.near ? 7 : 1); i++) k.box((i - (k.near ? 3 : 0)) * 0.245, 0.735, (z0 + z1) / 2, k.near ? 0.236 : 1.7, 0.03, z1 - z0 - 0.02, 0.005);
  k.sides(() => {
    k.use(S.paint);
    sidePlate(k, W, edge, 0.05, 0.012);
    k.box(W - 0.035, y1 + 0.008, (z0 + z1) / 2, 0.095, 0.05, z1 - z0, 0.018);
    if (k.near) for (const z of [-0.75, -2.1]) k.box(W + 0.004, 0.86, z, 0.02, 0.36, 0.05, 0.008);
    k.lathe('x', [W - 0.02, R, -ax], [[0.425, -0.02], [0.445, 0.03], [0.47, 0.034], [0.482, 0.0]], 20, { from: -1.5, to: 1.5, crease: 1.1 });
    k.use(S.rubber).lathe('x', [W - 0.16, R, -ax], [[0.426, 0.13], [0.426, -0.14], [0.06, -0.14]], 16, { from: -1.7, to: 1.7, crease: 0.4 });
    k.use(S.taillight).box(W - 0.045, 0.86, z0 - 0.012, 0.075, 0.17, 0.035, 0.012);
  });
  k.sides((s) => k.use(s > 0 ? S.blinkL : S.blinkR).box(W - 0.045, 0.73, z0 - 0.012, 0.075, 0.07, 0.035, 0.012));
  k.use(S.paint).box(0, (y0 + y1) / 2 + 0.06, z1 - 0.02, W * 2 - 0.1, y1 - y0 - 0.12, 0.045, 0.01);
  k.box(0, 0.84, z0 + 0.01, W * 2 - 0.19, 0.48, 0.05, 0.014).box(0, 0.86, z0 - 0.017, 1.3, 0.24, 0.014, 0.006);
  k.use(S.paint2).box(0, 0.86, z0 - 0.026, 1.1, 0.055, 0.008, 0.003);
  k.use(S.chrome).box(0, 0.47, z0 - 0.07, 1.7, 0.13, 0.07, 0.02);
  licencePlate(k, 0.42, 0.62, z0 - 0.04, 0.34, 0.11);
  elbowOut(k, 0.86, 1.115, 0.12);

  k.part(PART.x1);
  const fy = 0.752;
  for (const [x, z, r] of [[-0.45, -0.85, 0.05], [0.42, -0.82, -0.06], [-0.44, -1.95, 0.02], [0.45, -1.35, 0.1]]) sack(k, x, fy, z, r, x > 0 ? 0xe9e2d0 : 0xd2c4a0);
  sack(k, -0.4, fy + 0.21, -0.88, -0.12, 0xe4dac2);
  crate(k, -0.45, fy, -1.38, 0xf08a1c);
  crate(k, -0.44, fy + 0.25, -1.4, 0xd7321a, 0.08);
  crate(k, 0.45, fy, -1.9, 0x3a1238);
  bananas(k, 0.4, fy + 0.21, -0.84, 0.1);
  bananas(k, 0.42, fy + 0.2, -1.36, -0.15);
  bananas(k, 0.0, fy, -1.1, 1.4);
  bananas(k, 0.02, fy, -1.75, 1.7);
  k.part(PART.x2);
  jaguar(k, 0, 0.75, -1.4);
  k.part(PART.x3);
  andor(k);
  k.part(0);
}

/** Flowered processional litter on the first truck behind the sound car. */
function andor(k: Kit) {
  const gold: Surf = { color: 0xffba21, rough: 0.35 }, ivory: Surf = { color: 0xfff6de, rough: 0.8 };
  k.push(0, 0.75, -1.4);
  k.use(ivory).box(0, 0.28, 0, 1.58, 0.56, 1.58, 0.04);
  k.use(gold).box(0, 0.59, 0, 1.66, 0.1, 1.66, 0.025);
  for (let i = 0; i < 20; i++) {
    const a = i * Math.PI / 10;
    k.use(i % 2 ? gold : ivory).ball(0.72 * Math.cos(a), 0.73, 0.72 * Math.sin(a), 0.16, 0.13, 0.16, 6);
  }
  k.use({ color: 0x76412d, rough: 0.8 }).cyl('y', [0, 1.25, 0], 0.43, 1.2, 12, 0.17);
  k.use(ivory).ball(0, 1.87, -0.06, 0.24, 0.32, 0.2, 10);
  k.use({ color: 0xd69b6f, rough: 0.8 }).ball(0, 1.91, 0.09, 0.14, 0.17, 0.14, 10);
  k.use(gold).cyl('y', [0, 2.17, 0], 0.17, 0.2, 10, 0.23);
  k.box(0, 2.37, 0, 0.045, 0.23, 0.05).box(0, 2.4, 0, 0.16, 0.045, 0.05);
  for (const side of [-1, 1]) {
    k.use(ivory).cyl('y', [side * 0.69, 1.57, -0.5], 0.026, 1.95, 6);
    k.use(gold).box(side * 0.69, 2.18, -0.79, 0.04, 0.6, 0.61);
    k.use(ivory).box(side * 0.69, 2.18, -1.35, 0.04, 0.6, 0.53);
  }
  k.pop();
}

/** Papier-mache jaguar head on its way to a festival float. */
function jaguar(k: Kit, x: number, y: number, z: number) {
  k.push(x, y, z, -0.12, 0.35);
  const fur: Surf = { color: 0xf0a21e, rough: 0.5 }, cream: Surf = { color: 0xfbeecb, rough: 0.55 }, ink: Surf = { color: 0x16110d, rough: 0.35 };
  k.use(fur).ball(0, 0.62, 0, 0.6, 0.56, 0.56, 22);
  k.ball(0, 0.5, 0.42, 0.34, 0.27, 0.3, 16);
  k.use(cream).sides(() => k.ball(0.14, 0.42, 0.6, 0.18, 0.14, 0.15, 12)).ball(0, 0.27, 0.48, 0.2, 0.1, 0.2, 12);
  k.use({ color: 0xb8222a, rough: 0.4 }).ball(0, 0.33, 0.56, 0.17, 0.07, 0.16, 12);
  k.use(ink).ball(0, 0.56, 0.72, 0.085, 0.055, 0.05, 10);
  k.sides(() => {
    k.use(fur).ball(0.4, 1.08, -0.05, 0.17, 0.17, 0.08, 12);
    k.use({ color: 0xe88f8a, rough: 0.6 }).ball(0.4, 1.07, 0.02, 0.11, 0.11, 0.04, 10);
    k.use(ink).ball(0.24, 0.76, 0.455, 0.13, 0.1, 0.07, 12);
    k.use({ color: 0x7ed957, rough: 0.12 }).ball(0.24, 0.76, 0.485, 0.1, 0.077, 0.055, 12);
    k.use(ink).ball(0.235, 0.76, 0.53, 0.03, 0.06, 0.02, 8);
    k.use(cream).sweep([[0.1, 0.34, 0.66], [0.1, 0.25, 0.68], [0.1, 0.17, 0.67]], [0.032, 0.024, 0.004], { seg: 7 });
    if (k.near) {
      k.use(ink);
      for (const [a, b, r] of [[0.4, 0.95, 0.05], [0.8, 0.75, 0.06], [1.15, 0.95, 0.06], [1.5, 0.7, 0.07], [1.0, 1.3, 0.055], [1.5, 1.2, 0.07], [0.62, 1.25, 0.045], [2.0, 0.9, 0.075], [2.4, 1.2, 0.075], [1.9, 1.4, 0.06], [2.7, 0.8, 0.07]]) {
        const sx = Math.sin(b) * Math.sin(a), sy = Math.cos(b), sz = Math.sin(b) * Math.cos(a);
        k.ball(sx * 0.59, 0.62 + sy * 0.55, sz * 0.55, r, r, r * 0.7, 7);
      }
    }
  });
  k.pop();
  k.use({ color: 0xcaa65a, rough: 0.92 }).tube([[0.93, 1.1, z - 0.1], [0.5, 1.75, z - 0.18], [0, 2.0, z - 0.2], [-0.5, 1.75, z - 0.18], [-0.93, 1.1, z - 0.1]], 0.012, { seg: 5, steps: 16 });
}

/** 5 x 7 dot-matrix glyphs, one row per string character pair (bits left to right). */
const LED: Record<string, number[]> = {
  B: [30, 17, 17, 30, 17, 17, 30], U: [17, 17, 17, 17, 17, 17, 14], M: [17, 27, 21, 21, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30], R: [30, 17, 17, 30, 20, 18, 17],
};

function ledSign(k: Kit, text: string, x: number, y: number, z: number, dot: number) {
  k.use({ color: 0xffb52e, rough: 0.5, glow: S.headlight.glow });
  const w = text.length * 6 - 1;
  [...text].forEach((ch, i) => LED[ch].forEach((row, j) => {
    for (let b = 0; b < 5; b++) if (row & (16 >> b)) k.box(x + (i * 6 + b + 0.5 - w / 2) * dot, y + (3 - j) * dot, z, dot * 0.78, dot * 0.78, 0.004, 0);
  }));
}

export function minibus(k: Kit) {
  const R = 0.38, ax = 1.75;
  const c = new Coach([
    { z: 3.1, hw: 0.86, belt: 1.02, tw: 0.76, te: 1.12, top: 1.14 },
    { z: 3.05, hw: 0.96, belt: 1.14, tw: 0.87, te: 1.26, top: 1.29 },
    { z: 2.74, hw: 1.015, belt: 1.26, tw: 0.885, te: 2.3, top: 2.37 },
    { z: 2.5, hw: 1.02, belt: 1.27, tw: 0.895, te: 2.4, top: 2.5 },
    { z: 0, hw: 1.02, belt: 1.27, tw: 0.9, te: 2.42, top: 2.53 },
    { z: -2.75, hw: 1.02, belt: 1.27, tw: 0.895, te: 2.4, top: 2.5 },
    { z: -2.98, hw: 1.005, belt: 1.27, tw: 0.875, te: 2.28, top: 2.35 },
    { z: -3.1, hw: 0.97, belt: 1.2, tw: 0.86, te: 2.0, top: 2.04 },
  ], 0.4, [{ z: ax, y: R, r: 0.46 }, { z: -ax, y: R, r: 0.46 }]);
  c.build(k);
  for (const s of [1, -1]) {
    carWheel(k, s * 0.87, R, ax, R, 0.22, RIG.carWheel, S.plate);
    carWheel(k, s * 0.86, R, -ax, R, 0.26, RIG.wheel, S.plate);
  }
  c.screen(k, 3.05, 2.74, 0.84, 0.82, 0.05, 0.8, 1);
  k.use(S.rubber).box(0, 1.76, 2.945, 0.03, 0.84, 0.02, 0.004, { rx: 0.29 });
  // Destination: where else.
  k.push(0, 2.285, 2.79, -0.28);
  k.use(S.plastic).box(0, 0, 0, 1.36, 0.2, 0.05, 0.015);
  ledSign(k, 'BUMBODROMO', 0, 0, 0.028, 0.0205);
  k.pop();
  const cabin: Surf = { ...S.glass, glow: 5 };
  k.sides((s) => {
    const n = 5, a = 2.2, b = -2.72, w = (a - b) / n;
    for (let i = 0; i < n; i++) {
      const hi = a - i * w - 0.045, lo = hi - w + 0.09;
      const o = rounded([[hi, 1.38], [hi, 2.12], [lo, 2.12], [lo, 1.38]], 0.09);
      c.flank(k, S.rubber, grow(o, 0.018), 0.004);
      c.flank(k, cabin, o, 0.008);
      c.flank(k, S.steel, [[hi - 0.03, 1.83], [hi - 0.03, 1.85], [lo + 0.03, 1.85], [lo + 0.03, 1.83]], 0.012);
    }
    // Skirt panels, long mirror arm, marker lamps.
    c.seam(k, [[1.2, 1.24], [1.2, 0.42]]);
    c.seam(k, [[-1.2, 1.24], [-1.2, 0.42]]);
    c.seam(k, [[0, 1.24], [0, 0.42]]);
    c.seam(k, [[2.95, 1.25], [-2.95, 1.25]], 0.012);
    k.use(S.plastic).tube([[0.98, 1.95, 2.86], [1.16, 2.0, 3.02], [1.2, 1.86, 3.05]], 0.013, { seg: 6, steps: 8 });
    k.box(1.2, 1.7, 3.05, 0.15, 0.3, 0.055, 0.022);
    k.use(S.chrome).box(1.2, 1.7, 3.02, 0.12, 0.26, 0.006, 0.002);
    k.use({ color: 0xf08a1c, rough: 0.2, glow: S.taillight.glow }).box(0.8, 2.385, 2.66, 0.1, 0.035, 0.05, 0.01);
    k.use(S.taillight).box(0.8, 2.36, -2.92, 0.1, 0.035, 0.05, 0.01);
    // Lamps.
    k.use(S.chrome).lathe('z', [0.66, 0.79, 3.06], [[0.135, 0], [0.137, 0.05], [0.125, 0.07], [0.105, 0.06]], 22, { crease: 1 });
    k.use(S.headlight).lathe('z', [0.66, 0.79, 3.06], [[0.107, 0.056], [0.08, 0.078], [0.04, 0.09], [0, 0.094]], 18);
    k.use(s > 0 ? S.blinkL : S.blinkR).box(0.86, 0.79, 3.055, 0.08, 0.13, 0.07, 0.02);
    k.use(S.taillight).box(0.82, 0.88, -3.1, 0.15, 0.24, 0.05, 0.02);
    k.use(s > 0 ? S.blinkL : S.blinkR).box(0.82, 0.7, -3.1, 0.15, 0.09, 0.05, 0.02);
  });
  // Folding door on the kerb side, ahead of the front wheel; the driver has a window there.
  k.push(0, 0, 0, 0, 0, 0, -1);
  c.flank(k, S.rubber, rounded([[2.88, 0.47], [2.74, 2.14], [2.26, 2.14], [2.26, 0.47]], 0.05), 0.005);
  c.flank(k, cabin, rounded([[2.83, 0.62], [2.71, 2.08], [2.51, 2.08], [2.51, 0.62]], 0.04), 0.01);
  c.flank(k, cabin, rounded([[2.48, 0.62], [2.48, 2.08], [2.29, 2.08], [2.29, 0.62]], 0.04), 0.01);
  k.use(S.steel).box(c.side(2.5, 1.3) + 0.03, 1.25, 2.5, 0.02, 0.5, 0.02, 0.006);
  k.pop();
  c.window(k, [[2.86, 1.36], [2.72, 2.1], [2.28, 2.1], [2.28, 1.36]], 0.06);
  elbowOut(k, 0.93, 1.37, 2.55);
  // Nose: grille, badge, bumper. Tail: window, ladder.
  k.use(S.plastic).box(0, 0.8, 3.1, 0.92, 0.17, 0.035, 0.02);
  k.use(S.chrome);
  for (let i = 0; i < 4; i++) k.box(0, 0.74 + i * 0.04, 3.12, 0.88, 0.014, 0.016, 0.004);
  k.use(S.paint2).ball(0, 1.02, 3.1, 0.09, 0.09, 0.022, 14);
  k.use(S.grey);
  const wide = Array.from({ length: 9 }, (): P2 => [0.05, 0.12]);
  k.sweep(bar([[1.0, 0.5, 2.6], [1.0, 0.5, 2.92], [0.9, 0.5, 3.1], [0.6, 0.5, 3.16], [0, 0.5, 3.18]]), wide, { seg: 12, up: [0, 1, 0], pow: 3.6 });
  k.sweep(bar([[1.0, 0.5, -2.6], [1.0, 0.5, -2.95], [0.9, 0.5, -3.12], [0.6, 0.5, -3.17], [0, 0.5, -3.18]]), wide, { seg: 12, up: [0, 1, 0], pow: 3.6 });
  k.push(0, 0, 0, 0, Math.PI);
  licencePlate(k, 0, 0.5, -3.24, 0.38, 0.12);
  k.pop();
  licencePlate(k, 0, 0.5, -3.24, 0.38, 0.12);
  k.use(S.rubber).decal(rounded([[-0.62, 1.36], [0.62, 1.36], [0.58, 1.95], [-0.58, 1.95]], 0.09), (x, y) => [x, y, -3.104], [0, 0, -1]);
  k.use(cabin).decal(rounded([[-0.59, 1.39], [0.59, 1.39], [0.55, 1.92], [-0.55, 1.92]], 0.08), (x, y) => [x, y, -3.11], [0, 0, -1]);
  if (k.near) {
    k.use(S.rubber);
    for (const x of [0.12, -0.62]) k.tube([[x, 1.32, 3.075], [x + 0.36, 1.42, 3.05], [x + 0.5, 1.6, 2.985]], 0.01, { seg: 4, steps: 4 });
    k.use(S.steel).sides(() => k.tube([[0.74, 0.66, -3.17], [0.74, 2.0, -3.17], [0.74, 2.5, -2.95]], 0.012, { seg: 5, steps: 6 }));
  }

  k.part(PART.x1);
  busRack(k);
  k.use({ color: 0x8c3b2a, rough: 0.7 }).box(0.35, 2.82, 1.3, 0.75, 0.3, 0.5, 0.05);
  k.use({ color: 0x2f5f8c, rough: 0.7 }).box(-0.42, 2.79, 1.15, 0.6, 0.24, 0.8, 0.05);
  k.use({ color: 0x5b6b3a, rough: 0.92 }).sweep([[-0.62, 2.8, 0.45], [0, 2.82, 0.42], [0.62, 2.8, 0.47]], [0.14, 0.17, 0.14], { seg: 12 });
  k.use({ color: 0xe0a83a, rough: 0.92 }).sweep([[-0.6, 2.8, 0.1], [0, 2.82, 0.12], [0.6, 2.8, 0.08]], [0.13, 0.15, 0.13], { seg: 12 });
  sack(k, 0.35, 2.67, -0.35, 0.2);
  sack(k, -0.38, 2.67, -0.4, -0.2, 0xd2c4a0);
  crate(k, 0.4, 2.67, -1.0, 0x5c9a2e);
  bananas(k, -0.35, 2.68, -1.05, 0.2);
  k.use({ color: 0x3a6ea5, rough: 0.85 }).box(0.0, 2.78, -1.75, 1.3, 0.22, 0.7, 0.08);
  k.part(PART.x2);
  busRack(k);
  // Somebody's canoe.
  k.push(0, 2.68, -0.2);
  const hull = (inner: boolean) => k.patch((u, v) => {
    const t = u * 2 - 1, a = (v - 0.5) * Math.PI;
    const w = 0.42 * (1 - Math.abs(t) ** 2.6) + 0.012, d = 0.34 * (1 - 0.35 * t * t);
    const q = inner ? 0.93 : 1;
    return [Math.sin(a) * w * q * (inner ? -1 : 1), 0.36 + 0.16 * t * t * t * t - Math.cos(a) * d * q, t * 2.35 * (inner ? 0.985 : 1)];
  }, 18, 10);
  k.use({ color: 0x2f8f6a, rough: 0.55 });
  hull(true);
  k.use(S.woodDark);
  hull(false);
  for (const z of [-1.1, 0, 1.1]) k.box(0, 0.32, z, 0.72, 0.025, 0.16, 0.006);
  k.pop();
  k.part(0);
}

function busRack(k: Kit) {
  k.use(S.steel);
  for (const z of [1.7, 0.6, -0.5, -1.6, -2.3]) k.tube([[0.84, 2.42, z], [0.84, 2.64, z], [-0.84, 2.64, z], [-0.84, 2.42, z]], 0.014, { seg: 6, steps: 8, tension: 0.05 });
  k.sides(() => {
    for (const y of [2.64, 2.78]) k.sweep([[0.84, y, 1.72], [0.84, y, -2.32]], 0.012, { seg: 6 });
    for (const z of [1.7, 0.6, -0.5, -1.6, -2.3]) k.sweep([[0.84, 2.62, z], [0.84, 2.78, z]], 0.012, { seg: 6 });
  });
}
