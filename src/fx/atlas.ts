/**
 * Procedural sprite atlas for particles: a texture array painted once on the CPU.
 *
 * Every layer stores data, not colour, so one shader can tint and light all of them:
 *   RG = tangent-space normal, B = ramp (secondary -> primary colour, or density for puffs), A = shape.
 * Hard-edged sprites keep a signed distance in A (0.5 = outline) and stay crisp at any size; soft ones keep plain coverage.
 */
import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';

export const TILE = {
  puff: 0, glow: 4, streak: 5, flare: 6, flame: 7, ring: 8, boom: 9, drop: 10, crown: 11, bubble: 12, splat: 13, clod: 14,
  leaf: 15, feather: 17, heart: 18, star: 19, coin: 20, ice: 21, wood: 22, card: 23, confetti: 24,
} as const;
export const TILE_COUNT = 27;

/** Texel being painted: height, ramp, alpha. */
interface Texel {
  h: number;
  r: number;
  a: number;
}
type Painter = (x: number, y: number, o: Texel) => void;

/** Math.hypot is an order of magnitude slower, and this runs a few million times. */
const norm = (x: number, y: number) => Math.sqrt(x * x + y * y);
const SDF_RANGE = 0.25;
const sdf = (d: number) => clamp(0.5 - d / (2 * SDF_RANGE));

// ------------------------------------------------------------ noise

function lattice(i: number, j: number, s: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, s: number): number {
  const i = Math.floor(x), j = Math.floor(y);
  const u = x - i, v = y - j;
  const fu = u * u * (3 - 2 * u), fv = v * v * (3 - 2 * v);
  return lerp(lerp(lattice(i, j, s), lattice(i + 1, j, s), fu), lerp(lattice(i, j + 1, s), lattice(i + 1, j + 1, s), fu), fv);
}

function fbm(x: number, y: number, s: number, oct: number): number {
  let sum = 0, amp = 0.5, norm = 0;
  for (let k = 0; k < oct; k++) {
    sum += vnoise(x, y, s + k) * amp;
    norm += amp;
    amp *= 0.5;
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.3;
  }
  return sum / norm;
}

// ------------------------------------------------------------ distance helpers

function smin(a: number, b: number, k: number): number {
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return lerp(b, a, h) - k * h * (1 - h);
}

function sdPolygon(x: number, y: number, p: number[]): number {
  let d = Infinity, s = 1;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const ex = p[j] - p[i], ey = p[j + 1] - p[i + 1];
    const wx = x - p[i], wy = y - p[i + 1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    const c0 = y >= p[i + 1], c1 = y < p[j + 1], c2 = ex * wy > ey * wx;
    if ((c0 && c1 && c2) || (!c0 && !c1 && !c2)) s = -s;
  }
  return s * Math.sqrt(d);
}

function sdHeart(x: number, y: number): number {
  x = Math.abs(x);
  if (x + y > 1) return norm(x - 0.25, y - 0.75) - Math.SQRT2 / 4;
  const m = 0.5 * Math.max(x + y, 0);
  return Math.sqrt(Math.min(x * x + (y - 1) ** 2, (x - m) ** 2 + (y - m) ** 2)) * Math.sign(x - y);
}

function starPolygon(points: number, outer: (k: number) => number, inner: (k: number) => number): number[] {
  const p: number[] = [];
  for (let k = 0; k < points; k++) {
    const a = (k / points) * TAU + Math.PI / 2;
    const b = ((k + 0.5) / points) * TAU + Math.PI / 2;
    p.push(Math.cos(a) * outer(k), Math.sin(a) * outer(k), Math.cos(b) * inner(k), Math.sin(b) * inner(k));
  }
  return p;
}

/** Puffed-up profile from an inside distance: round bevel of the given width. */
const bevel = (inside: number, w: number) => {
  const t = 1 - clamp(inside / w);
  return Math.sqrt(1 - t * t) * w;
};

// ------------------------------------------------------------ painters

function puff(seed: number): Painter {
  const rng = new Rng(seed);
  const COUNT = 18;
  const blobs = new Float64Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    const a = rng.next() * TAU;
    const d = 0.62 * Math.sqrt(rng.next());
    blobs.set([Math.cos(a) * d, Math.sin(a) * d, rng.range(0, 0.25) * (1 - d), rng.range(0.3, 0.5) * (1.12 - d * 0.5)], i * 4);
  }
  return (x, y, o) => {
    const r = norm(x, y);
    o.h = o.r = o.a = 0;
    if (r > 0.99) return;
    const wx = x + (fbm(x * 2.6 + 7, y * 2.6, seed, 2) - 0.5) * 0.3;
    const wy = y + (fbm(x * 2.6, y * 2.6 + 9, seed + 5, 2) - 0.5) * 0.3;
    let field = 0, h = 0;
    for (let i = 0; i < blobs.length; i += 4) {
      const dx = wx - blobs[i], dy = wy - blobs[i + 1], br = blobs[i + 3];
      const q = 1 - (dx * dx + dy * dy) / (br * br);
      if (q <= 0) continue;
      field += q * q;
      h = -smin(-h, -(blobs[i + 2] + br * q ** 0.7), 0.14);
    }
    const n = fbm(x * 4.2 + 3, y * 4.2, seed + 9, 4);
    const rim = 1 - smoothstep(0.6, 0.99, r);
    const body = 0.6 * (1 - smoothstep(0.15, 0.95, r)) + 0.2 * Math.min(field, 2);
    o.h = h + n * 0.12;
    o.a = smoothstep(0.08, 0.86, body * (0.45 + 1.1 * n)) * rim;
    o.r = clamp(0.14 + field * 0.17 + (n - 0.5) * 1.6) * (0.4 + 0.6 * rim);
  };
}

const glow: Painter = (x, y, o) => {
  const q = Math.max(0, 1 - x * x - y * y);
  o.h = 0;
  o.a = q * q * q;
  o.r = q ** 6;
};

const streak: Painter = (x, y, o) => {
  const w = 0.3 + 0.55 * smoothstep(-1, 0.55, y);
  const cap = 1 - smoothstep(0.5, 1, y);
  const body = Math.exp(-((x / w) ** 2) * 5) * (1 - smoothstep(0.75, 1, Math.abs(x)));
  o.h = 0;
  o.a = body * smoothstep(-1, 0.6, y) ** 1.6 * cap;
  o.r = Math.exp(-((x / w) ** 2) * 14) * smoothstep(-0.5, 0.6, y) * cap;
};

const flare: Painter = (x, y, o) => {
  const ax = Math.abs(x), ay = Math.abs(y), r = norm(x, y);
  const ray = (along: number, across: number, len: number) => (0.04 / (across + 0.04)) ** 1.35 * Math.max(0, 1 - along / len) ** 1.7;
  const dx = Math.abs(x + y) * Math.SQRT1_2, dy = Math.abs(x - y) * Math.SQRT1_2;
  const v = ray(ax, ay, 0.98) + ray(ay, ax, 0.98) + 0.45 * (ray(dx, dy, 0.5) + ray(dy, dx, 0.5)) + 0.8 * Math.exp(-r * r * 38);
  o.h = 0;
  o.a = clamp(v) * (1 - smoothstep(0.85, 1, r));
  o.r = clamp(v * 0.8);
};

const flame: Painter = (x, y, o) => {
  const w = 0.62 * Math.max(0, 1 - y * y) ** 0.9 + 1e-3;
  const n = fbm(x * 3.4 + 2, y * 1.5 + 4, 77, 3);
  const k = Math.max(0, 1 - Math.abs(x + (n - 0.5) * 0.35) / w);
  o.h = 0;
  o.a = clamp(smoothstep(0, 0.65, k) * (0.45 + 0.95 * n));
  o.r = clamp(k * k * (0.55 + 0.9 * n));
};

const ring: Painter = (x, y, o) => {
  const r = norm(x, y);
  const n = fbm(x * 4 + 20, y * 4, 31, 3);
  o.h = Math.sin(clamp((r - 0.6) / 0.35) * Math.PI) * 0.12;
  o.a = smoothstep(0.3, 0.82, r) ** 2 * (1 - smoothstep(0.86, 0.985, r)) * (0.55 + 0.75 * n);
  o.r = smoothstep(0.62, 0.86, r) * (1 - smoothstep(0.88, 0.96, r));
};

const boom: Painter = (() => {
  const rng = new Rng(8);
  const tips = Array.from({ length: 12 }, (_, k) => (k % 2 ? rng.range(0.66, 0.78) : rng.range(0.86, 0.97)));
  const poly = starPolygon(12, (k) => tips[k], () => rng.range(0.42, 0.5));
  return (x: number, y: number, o: Texel) => {
    const d = sdPolygon(x, y, poly);
    o.h = 0;
    o.a = sdf(d);
    o.r = smoothstep(0, 0.24, -d);
  };
})();

const drop: Painter = (x, y, o) => {
  const r = norm(x, y) / 0.84;
  o.h = Math.sqrt(Math.max(0, 1 - r * r)) * 0.84;
  o.a = sdf((r - 1) * 0.84);
  o.r = 1 - 0.5 * r * r;
};

const crown: Painter = (x, y, o) => {
  const v = (y + 1) / 2;
  const w = 0.42 + 0.5 * v ** 0.8;
  const u = x / w;
  const phi = Math.asin(clamp(u, -1, 1));
  const k = phi * 2.1 + 0.35 + Math.sin(phi * 3) * 0.12;
  const cell = Math.floor(k);
  const across = k - cell - 0.5;
  const tall = 0.52 + 0.34 * lattice(cell, 2, 9);
  const finger = Math.exp(-((across / 0.27) ** 2));
  const top = 0.34 + (tall - 0.34) * finger;
  const bead = 1 - smoothstep(0.7, 1, norm(across * 1.5 * Math.cos(phi) * w * 0.9, v - tall) / 0.058);
  const sheet = smoothstep(0, 0.06, top - v) * smoothstep(0, 0.12, 1 - Math.abs(u)) * smoothstep(0, 0.08, v);
  const lip = Math.exp(-(((top - v) / 0.07) ** 2));
  const n = vnoise(phi * 10, v * 2.4, 12);
  o.h = Math.sqrt(Math.max(0, 1 - u * u)) * 0.4 + finger * 0.07 + bead * 0.04;
  o.a = clamp(sheet * (0.24 + 0.55 * lip + 0.5 * n * (1 - v)) + (Math.abs(u) < 0.97 ? bead * 0.95 : 0));
  o.r = clamp(0.5 + 0.55 * Math.max(lip, bead));
};

const bubble: Painter = (x, y, o) => {
  const r = norm(x, y);
  const shine = Math.exp(-((x + 0.34) ** 2 + (y - 0.36) ** 2) * 34);
  o.h = Math.sqrt(Math.max(0, 1 - r * r)) * 0.8;
  o.a = clamp(Math.exp(-(((r - 0.8) / 0.075) ** 2)) + (r < 0.8 ? 0.14 : 0) + shine);
  o.r = clamp(0.4 + shine);
};

const splat: Painter = (() => {
  const rng = new Rng(21);
  const arms = Array.from({ length: 10 }, (_, k) => {
    const a = (k / 10) * TAU + rng.range(-0.32, 0.32);
    const d = rng.range(0.4, 0.8);
    return [Math.cos(a), Math.sin(a), d, rng.range(0.08, 0.15) * (1.3 - d * 0.5)];
  });
  return (x: number, y: number, o: Texel) => {
    let d = norm(x, y) - 0.4;
    for (let i = 0; i < arms.length; i++) {
      const cx = arms[i][0], cy = arms[i][1], len = arms[i][2], r = arms[i][3];
      const t = clamp(x * cx + y * cy, 0, len);
      const neck = norm(x - cx * t, y - cy * t) - lerp(0.15, r * 0.6, t / len);
      const bead = norm(x - cx * len, y - cy * len) - r;
      d = smin(d, Math.min(neck, bead), 0.07);
    }
    o.h = bevel(-d, 0.16) + fbm(x * 5, y * 5, 14, 2) * 0.03;
    o.a = sdf(d);
    o.r = 0.35 + 0.65 * fbm(x * 4 + 1, y * 4, 15, 3);
  };
})();

const clod: Painter = (x, y, o) => {
  const a = Math.atan2(y, x), r = norm(x, y);
  const edge = 0.7 + 0.2 * (vnoise(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2 + 5, 41) - 0.35);
  const n = fbm(x * 4 + 8, y * 4, 42, 4);
  o.h = Math.sqrt(Math.max(0, 1 - (r / edge) ** 2)) * 0.62 + n * 0.3;
  o.a = sdf(r - edge);
  o.r = clamp(n * 1.5 - 0.2);
};

function leaf(wide: number, bend: number, teeth: number): Painter {
  return (x, y, o) => {
    const u = (y + 0.72) / 1.62;
    const cx = x - bend * Math.sin(y * 1.7);
    const ax = Math.abs(cx);
    const w = u > 0 && u < 1 ? wide * Math.sin(Math.PI * u ** 0.78) ** 0.85 * (1 + teeth * Math.sin(y * 34)) : 0;
    const blade = Math.max(ax - w, -u * 1.6, (u - 1) * 1.6) * 0.86;
    const stem = Math.max(ax - 0.032, -0.96 - y, y + 0.5);
    const rib = Math.exp(-((cx / 0.03) ** 2));
    const vein = Math.abs((((y - ax * 0.75) * 5.2) % 1 + 1) % 1 - 0.5) * 2;
    o.h = -ax * 0.42 + rib * 0.035 + smoothstep(0.7, 1, vein) * 0.02;
    o.a = sdf(Math.min(blade, stem));
    o.r = clamp(0.72 - rib * 0.5 - smoothstep(0.75, 1, vein) * 0.22 + (vnoise(x * 5, y * 5, 6) - 0.5) * 0.4);
  };
}

const feather: Painter = (x, y, o) => {
  const cx = x - 0.16 * Math.sin(y * 1.7 + 0.5) + 0.05;
  const ax = Math.abs(cx);
  const u = clamp((y + 0.62) / 1.56);
  let w = (cx < 0 ? 0.33 : 0.44) * smoothstep(0, 0.22, u) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.35) / 0.65) ** 3.2));
  // Barbs part here and there along the vane.
  const lean = u - ax * 0.42;
  if (cx > 0) w -= 0.17 * (2 - smoothstep(0, 0.035, Math.abs(lean - 0.36)) - smoothstep(0, 0.035, Math.abs(lean - 0.68)));
  else w -= 0.17 * (1 - smoothstep(0, 0.035, Math.abs(lean - 0.52)));
  const barb = 0.5 + 0.5 * Math.sin((y - ax * 0.85) * 74);
  const vane = u > 0.01 ? ax - w : 1;
  const quill = Math.max(ax - lerp(0.03, 0.014, u), -0.97 - y, y - 0.86);
  const rib = Math.exp(-((cx / 0.028) ** 2));
  o.h = -ax * 0.3 + rib * 0.05 + barb * 0.008;
  o.a = sdf(Math.min(vane, quill));
  o.r = clamp(smoothstep(0.1, 0.52, u + ax * 0.35) * (0.86 + 0.14 * barb)) * (1 - rib * 0.85);
};

const heart: Painter = (x, y, o) => {
  const d = sdHeart(x * 0.66, y * 0.66 + 0.56) / 0.66;
  o.h = bevel(-d, 0.5) * 1.05;
  o.a = sdf(d);
  o.r = smoothstep(0, 0.2, -d);
};

const star: Painter = (() => {
  const poly = starPolygon(5, () => 0.86, () => 0.39);
  return (x: number, y: number, o: Texel) => {
    const d = sdPolygon(x, y + 0.05, poly) - 0.07;
    o.h = -d * 0.95;
    o.a = sdf(d);
    o.r = smoothstep(0, 0.13, -d);
  };
})();

const coin: Painter = (x, y, o) => {
  const r = norm(x, y);
  const hx = Math.abs(x);
  // Embossed ox head: tapered face, ears and a crescent of horns.
  const face = norm(hx * (1.25 + (0.12 - y) * 0.55), (y + 0.16) * 0.78) - 0.27;
  const ears = norm((hx - 0.34) * 0.75, (y - 0.06) * 1.7) - 0.11;
  const horns = Math.max(Math.abs(norm(x, y - 0.42) - 0.33) - 0.075 * (1.15 - clamp((y - 0.1) / 0.5)), y - 0.56);
  const head = smin(smin(face, ears, 0.05), horns, 0.05);
  const relief = smoothstep(0.03, -0.05, head);
  const rim = smoothstep(0.74, 0.79, r) * (1 - smoothstep(0.93, 1, r));
  o.h = relief * 0.075 + rim * 0.085;
  o.a = sdf(r - 0.98);
  o.r = clamp(0.5 + relief * 0.5 + rim * 0.4 - smoothstep(0.06, 0, Math.abs(head)) * 0.15);
};

const ice: Painter = (() => {
  const rng = new Rng(33);
  const poly: number[] = [];
  const planes: number[][] = [];
  for (let k = 0; k < 6; k++) {
    const a = ((k + rng.range(-0.28, 0.28)) / 6) * TAU;
    const r = rng.range(0.6, 0.94);
    poly.push(Math.cos(a) * r * 0.82, Math.sin(a) * r);
    planes.push([Math.cos(a + 0.5), Math.sin(a + 0.5), rng.range(0.5, 1), rng.range(0.42, 0.62)]);
  }
  return (x: number, y: number, o: Texel) => {
    const d = sdPolygon(x, y, poly);
    let h = 0.3, facet = 0;
    for (let k = 0; k < planes.length; k++) {
      const p = planes[k];
      const z = 0.12 + (p[3] - (x * p[0] + y * p[1])) * p[2];
      if (z < h) {
        h = z;
        facet = k + 1;
      }
    }
    o.h = h;
    o.a = sdf(d);
    o.r = clamp(0.45 + 0.5 * lattice(facet, 3, 5) + 0.35 * smoothstep(0.08, 0, -d));
  };
})();

function chip(poly: number[], card: boolean): Painter {
  return (x, y, o) => {
    const rough = (fbm(x * 7, y * 7, 51, 3) - 0.5) * (card ? 0.07 : 0.05);
    const d = sdPolygon(x, y, poly) + rough;
    const grain = card
      ? 0.5 + 0.5 * Math.sin(x * 40) * (1 - smoothstep(0.02, 0.16, -d))
      : fbm(x * 16 + Math.sin(y * 3) * 0.6, y * 1.4, 52, 3);
    o.h = bevel(-d, 0.1) + grain * 0.035;
    o.a = sdf(d);
    o.r = clamp(card ? 0.62 + (grain - 0.5) * 0.5 : grain * 1.4 - 0.15);
  };
}

const paper: Painter[] = [
  (x, y, o) => {
    const d = Math.max(Math.abs(x) - 0.52, Math.abs(y) - 0.86);
    o.h = -y * y * 0.42;
    o.a = sdf(d);
    o.r = 1;
  },
  (x, y, o) => {
    o.h = -(x + y) * (x + y) * 0.2;
    o.a = sdf(norm(x, y) - 0.72);
    o.r = 1;
  },
  (x, y, o) => {
    const cx = 0.42 * Math.sin(y * 4.6);
    const d = Math.max((Math.abs(x - cx) - 0.2) * 0.62, Math.abs(y) - 0.93);
    o.h = 0.2 * Math.sin(y * 4.6);
    o.a = sdf(d);
    o.r = 1;
  },
];

/** One entry per layer: a painter with its relief strength, or the index of a layer to mirror (sprites roll, nobody notices). */
const LAYERS: ([painter: Painter, relief: number, blur?: number] | number)[] = [
  [puff(101), 1.15, 4], [puff(404), 1.15, 4], 0, 1,
  [glow, 0], [streak, 0], [flare, 0], [flame, 0], [ring, 1], [boom, 0], [drop, 1], [crown, 0.9], [bubble, 0.8], [splat, 1], [clod, 1],
  [leaf(0.3, 0.12, 0), 1], [leaf(0.5, -0.06, 0.05), 1], [feather, 1], [heart, 1], [star, 1.1], [coin, 2.2], [ice, 1],
  [chip([-0.16, -0.94, 0.1, -0.8, 0.24, -0.9, 0.3, 0.62, 0.12, 0.94, 0.02, 0.6, -0.12, 0.8, -0.26, 0.4], false), 1],
  [chip([-0.72, -0.6, 0.5, -0.76, 0.8, -0.1, 0.62, 0.66, 0.05, 0.52, -0.5, 0.78, -0.82, 0.2], true), 1],
  [paper[0], 1], [paper[1], 1], [paper[2], 1],
];

/** Box blur along one axis with a running sum: billows need rounder normals than the noise that shapes them. */
function blurAxis(src: Float32Array, dst: Float32Array, size: number, radius: number, step: number, line: number) {
  const k = 1 / (2 * radius + 1);
  for (let j = 0; j < size; j++) {
    const at = j * line;
    let sum = src[at] * (radius + 1);
    for (let q = 1; q <= radius; q++) sum += src[at + q * step];
    for (let i = 0; i < size; i++) {
      dst[at + i * step] = sum * k;
      sum += src[at + Math.min(size - 1, i + radius + 1) * step] - src[at + Math.max(0, i - radius) * step];
    }
  }
}

function mirrorLayer(out: Uint8Array, size: number, from: number, to: number) {
  const src = from * size * size * 4, dst = to * size * size * 4;
  for (let j = 0; j < size; j++) {
    for (let k = 0; k < size; k++) {
      const a = src + (j * size + size - 1 - k) * 4, b = dst + (j * size + k) * 4;
      out[b] = 255 - out[a];
      out[b + 1] = out[a + 1];
      out[b + 2] = out[a + 2];
      out[b + 3] = out[a + 3];
    }
  }
}

/** Paints every layer into one RGBA8 volume of size * size * TILE_COUNT. */
export function paintAtlas(size: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size * size * 4 * TILE_COUNT);
  const height = new Float32Array(size * size);
  const scratch = new Float32Array(size * size);
  const o: Texel = { h: 0, r: 0, a: 0 };
  const texel = 2 / size;
  LAYERS.forEach((entry, layer) => {
    const base = layer * size * size * 4;
    if (typeof entry === 'number') {
      mirrorLayer(out, size, entry, layer);
      return;
    }
    const [paint, relief, blur] = entry;
    for (let j = 0, i = 0; j < size; j++) {
      for (let k = 0; k < size; k++, i++) {
        paint((k + 0.5) * texel - 1, (j + 0.5) * texel - 1, o);
        height[i] = o.h;
        out[base + i * 4 + 2] = (clamp(o.r) * 255 + 0.5) | 0;
        out[base + i * 4 + 3] = (clamp(o.a) * 255 + 0.5) | 0;
      }
    }
    if (blur) {
      const radius = Math.max(1, Math.round((blur * size) / 128));
      for (let pass = 0; pass < 2; pass++) {
        blurAxis(height, scratch, size, radius, 1, size);
        blurAxis(scratch, height, size, radius, size, 1);
      }
    }
    for (let j = 0, i = 0; j < size; j++) {
      for (let k = 0; k < size; k++, i++) {
        const l = height[k > 0 ? i - 1 : i], r = height[k < size - 1 ? i + 1 : i];
        const d = height[j > 0 ? i - size : i], u = height[j < size - 1 ? i + size : i];
        const nx = ((l - r) / (2 * texel)) * relief, ny = ((d - u) / (2 * texel)) * relief;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        out[base + i * 4] = ((nx * inv * 0.5 + 0.5) * 255 + 0.5) | 0;
        out[base + i * 4 + 1] = ((ny * inv * 0.5 + 0.5) * 255 + 0.5) | 0;
      }
    }
  });
  return out;
}

export function createAtlas(size: number): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(paintAtlas(size), size, size, TILE_COUNT);
  t.name = 'fx-atlas';
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 4;
  t.needsUpdate = true;
  return t;
}
