/** Tileable procedural maps shared (read-only) by every motocar: surface detail array and grunge noise. */
import * as THREE from 'three';
import { Rng } from '../../core/rng';

const N = 256;
type Field = (x: number, y: number) => number;

/** Tileable value noise over the unit square. */
function noise(cx: number, cy: number, seed: number): Field {
  const r = new Rng(seed), g = Float32Array.from({ length: cx * cy }, () => r.next());
  return (x, y) => {
    const u = x * cx, v = y * cy, i = Math.floor(u), j = Math.floor(v);
    const fu = u - i, fv = v - j, a = fu * fu * (3 - 2 * fu), b = fv * fv * (3 - 2 * fv);
    const i0 = ((i % cx) + cx) % cx, i1 = (i0 + 1) % cx, j0 = (((j % cy) + cy) % cy) * cx, j1 = ((((j + 1) % cy) + cy) % cy) * cx;
    return (g[j0 + i0] * (1 - a) + g[j0 + i1] * a) * (1 - b) + (g[j1 + i0] * (1 - a) + g[j1 + i1] * a) * b;
  };
}

function fbm(cx: number, cy: number, oct: number, seed: number): Field {
  const o = Array.from({ length: oct }, (_, i) => noise(cx << i, cy << i, seed + i * 101));
  const norm = 2 - 2 ** (1 - oct);
  return (x, y) => {
    let s = 0;
    for (let i = 0; i < oct; i++) s += o[i](x, y) / (1 << i);
    return s / norm;
  };
}

/** Distance to the nearest feature point of a jittered grid. */
function cells(n: number, seed: number): Field {
  const r = new Rng(seed), p = Float32Array.from({ length: n * n * 2 }, () => r.next());
  return (x, y) => {
    const u = x * n, v = y * n, i = Math.floor(u), j = Math.floor(v);
    let d = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const k = ((((j + b) % n) + n) % n) * n + ((((i + a) % n) + n) % n);
      d = Math.min(d, Math.hypot(i + a + p[k * 2] - u, j + b + p[k * 2 + 1] - v));
    }
    return d;
  };
}

/** One layer: height (metres are irrelevant, it is scaled in the shader), albedo multiplier around 0.5, roughness offset around 0.5. */
interface Layer {
  h: Field;
  a: Field;
  r: Field;
  k: number;
}

function layers(): Layer[] {
  const f16 = fbm(16, 16, 4, 7), f8 = fbm(8, 8, 4, 19), f4 = fbm(4, 4, 4, 23);
  const streak = noise(3, 128, 31), streak2 = noise(8, 64, 37), grit = noise(64, 64, 41), grit2 = noise(128, 128, 43);
  const wob = fbm(2, 6, 3, 53), fibre = noise(5, 160, 59), fibre2 = noise(12, 90, 61);
  const pebble = cells(22, 67);
  const grain: Field = (x, y) => {
    const t = y * 5 + wob(x, y) * 1.7;
    const g = t - Math.floor(t);
    return g < 0.82 ? g / 0.82 : (1 - g) / 0.18;
  };
  const diamond: Field = (x, y) => {
    const u = x * 4, v = y * 4, i = Math.floor(u), j = Math.floor(v), p = u - i - 0.5, q = v - j - 0.5;
    const s = (i + j) % 2 ? 1 : -1, a = (p + s * q) * 0.7071, b = (p - s * q) * 0.7071;
    const e = 1 - (a * a) / 0.2 - (b * b) / 0.0105;
    return Math.max(0, Math.min(1, e * 1.6));
  };
  const weave: Field = (x, y) => {
    const u = x * 24, v = y * 24, i = Math.floor(u), j = Math.floor(v);
    const over = (i + j) % 2 === 0;
    const a = Math.sin((u - i) * Math.PI), b = Math.sin((v - j) * Math.PI);
    return over ? 0.55 + 0.45 * a * (0.6 + 0.4 * b) : 0.5 * b * (0.6 + 0.4 * a);
  };
  const strand: Field = (x, y) => Math.abs(Math.sin(Math.PI * (x * 6 + y * 3)));
  return [
    { h: f16, a: (x, y) => 0.5 + (f8(x, y) - 0.5) * 0.12, r: (x, y) => 0.5 + (f8(y, x) - 0.5) * 0.5, k: 0.35 },
    { h: streak, a: (x, y) => 0.5 + (streak2(x, y) - 0.5) * 0.16, r: (x, y) => 0.5 + (streak(x, y) * 0.5 + f8(x, y) * 0.5 - 0.5) * 0.7, k: 0.5 },
    { h: (x, y) => grit(x, y) * 0.6 + grit2(x, y) * 0.4, a: (x, y) => 0.5 + (f16(x, y) - 0.5) * 0.24, r: (x, y) => 0.5 + (f8(x, y) - 0.5) * 0.5, k: 1.1 },
    { h: (x, y) => grain(x, y) * 0.45 + fibre(x, y) * 0.35 + fibre2(x, y) * 0.2, a: (x, y) => 0.3 + grain(x, y) * 0.16 + fibre(x, y) * 0.12 + f4(x, y) * 0.12, r: (x, y) => 0.5 + (fibre2(x, y) - 0.5) * 0.3, k: 1.6 },
    { h: diamond, a: (x, y) => 0.42 + diamond(x, y) * 0.16 + (f16(x, y) - 0.5) * 0.1, r: (x, y) => 0.62 - diamond(x, y) * 0.3, k: 5 },
    { h: weave, a: (x, y) => 0.4 + weave(x, y) * 0.18, r: () => 0.5, k: 2.2 },
    { h: (x, y) => 1 - Math.min(1, pebble(x, y) * 1.25), a: (x, y) => 0.56 - pebble(x, y) * 0.12, r: (x, y) => 0.44 + pebble(x, y) * 0.16, k: 2 },
    { h: strand, a: (x, y) => 0.3 + strand(x, y) * 0.26, r: () => 0.5, k: 3 },
  ];
}

function buildDetail(): THREE.DataArrayTexture {
  const L = layers(), data = new Uint8Array(N * N * 4 * L.length), h = new Float32Array(N * N);
  L.forEach((l, li) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = l.h((x + 0.5) / N, (y + 0.5) / N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = (li * N * N + y * N + x) * 4;
      const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * l.k, dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * l.k;
      const n = 1 / Math.hypot(dx, dy, 1);
      data[o] = 127.5 - dx * n * 127.5;
      data[o + 1] = 127.5 - dy * n * 127.5;
      data[o + 2] = Math.max(0, Math.min(1, l.a((x + 0.5) / N, (y + 0.5) / N))) * 255;
      data[o + 3] = Math.max(0, Math.min(1, l.r((x + 0.5) / N, (y + 0.5) / N))) * 255;
    }
  });
  return finish(new THREE.DataArrayTexture(data, N, N, L.length));
}

/** Remaps values to their rank, so a threshold of t covers exactly t of the surface. */
function equalise(v: Float32Array) {
  const bins = new Uint32Array(1024);
  let lo = Infinity, hi = -Infinity;
  for (const x of v) {
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  const k = 1023 / (hi - lo);
  for (const x of v) bins[Math.floor((x - lo) * k)]++;
  let sum = 0;
  const cdf = Float32Array.from(bins, (b) => (sum += b) / v.length);
  for (let i = 0; i < v.length; i++) v[i] = cdf[Math.floor((v[i] - lo) * k)];
}

function buildNoise(): THREE.DataTexture {
  const data = new Uint8Array(N * N * 4);
  [fbm(4, 4, 5, 71), fbm(8, 8, 5, 73), null, fbm(48, 48, 2, 79)].forEach((f, c) => {
    const v = new Float32Array(N * N);
    if (f) {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) v[y * N + x] = f((x + 0.5) / N, (y + 0.5) / N);
      equalise(v);
    } else {
      // Scratches: faint long strokes, mostly lengthwise.
      const r = new Rng(83);
      for (let s = 0; s < 120; s++) {
        const a = r.chance(0.7) ? r.range(-0.35, 0.35) : r.range(0, Math.PI), l = r.range(20, 130), g = r.range(0.35, 1);
        let x = r.range(0, N), y = r.range(0, N);
        for (let i = 0; i < l; i++) {
          x += Math.cos(a);
          y += Math.sin(a);
          const k = (((Math.floor(y) % N) + N) % N) * N + (((Math.floor(x) % N) + N) % N);
          v[k] = Math.max(v[k], g * Math.min(1, Math.min(i, l - i) / 12));
        }
      }
    }
    for (let i = 0; i < v.length; i++) data[i * 4 + c] = v[i] * 255;
  });
  return finish(new THREE.DataTexture(data, N, N));
}

function finish<T extends THREE.DataTexture | THREE.DataArrayTexture>(t: T): T {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

let shared: { detail: THREE.DataArrayTexture; noise: THREE.DataTexture } | undefined;

/** Built once on first use, immutable afterwards. */
export const sharedMaps = () => (shared ??= { detail: buildDetail(), noise: buildNoise() });
