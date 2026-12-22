/** Tileable noise shared (read-only) by every motocar: outlines of rust, scratches and mud. */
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
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

let shared: THREE.DataTexture | undefined;

/** Built once on first use, immutable afterwards. */
export const grunge = () => (shared ??= buildNoise());
