/**
 * The one texture behind every plant: leaf clusters, fronds, single leaves, flowers and barks, painted with a 2D
 * canvas. Mip levels are built by hand so that alpha-tested foliage keeps its coverage far away and never shows a
 * dark fringe.
 */
import * as THREE from 'three';
import type { Quality } from '../../core/contracts';
import { clamp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { paintBarks, paintBigLeaves, paintClusters, paintFronds, paintGrasses } from './leafPainter';

const GRID = 8;

/** Cells in eighths of the texture: column, row, width, height. The canvas top is the tip of the plant part. */
export const CELLS = {
  mangoA: [0, 0, 2, 2], mangoB: [2, 0, 2, 2], broadA: [4, 0, 2, 2], broadB: [6, 0, 2, 2],
  fine: [0, 2, 2, 2], flowers: [2, 2, 2, 2], bush: [4, 2, 2, 2], grass: [6, 2, 2, 1], meadow: [6, 3, 2, 1],
  palm: [0, 4, 2, 4], acai: [2, 4, 1, 4], banana: [3, 4, 1, 4],
  heliLeaf: [4, 4, 1, 2], fern: [5, 4, 1, 2], vine: [6, 4, 1, 2], bark: [7, 4, 1, 2],
  heliFlower: [4, 6, 1, 1], philo: [5, 6, 1, 1], lily: [6, 6, 1, 1], lilyFlower: [7, 6, 1, 1],
  barkPalm: [4, 7, 1, 1], barkPale: [5, 7, 1, 1], limewash: [6, 7, 1, 1], mass: [7, 7, 1, 1],
  /** Plain white, in a corner of `mass` that nothing maps to: the colour comes from the vertex tint alone. */
  flat: [7, 7.95, 0.05, 0.05],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export type CellName = keyof typeof CELLS;

const INSET = 3 / 256;

/** Texture coordinates of a point in a cell: s runs left to right, t from base (0) to tip (1). */
export function cellUV(name: CellName, s: number, t: number): [number, number] {
  const [c, r, w, h] = CELLS[name];
  // Always the same texel: with no gradient, the smaller mip levels never bleed into it.
  if (name === 'flat') s = t = 0.5;
  return [(c + clamp(s, INSET / w, 1 - INSET / w) * w) / GRID, (r + clamp(1 - t, INSET / h, 1 - INSET / h) * h) / GRID];
}

const cache = new Map<number, THREE.DataTexture>();

export function leafAtlas(quality: Quality): THREE.DataTexture {
  const size = quality === 'high' || quality === 'ultra' ? 2048 : 1024;
  let tex = cache.get(size);
  if (!tex) cache.set(size, (tex = bake(size)));
  return tex;
}

export function paintAtlas(size: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const u = size / GRID;
  // Every painter works in a 256-units-per-cell space and is clipped to its own rectangle.
  const cell = (name: CellName, fn: (g: CanvasRenderingContext2D, w: number, h: number, rng: Rng) => void) => {
    const [c, r, w, h] = CELLS[name];
    g.save();
    g.beginPath();
    g.rect(c * u, r * u, w * u, h * u);
    g.clip();
    g.translate(c * u, r * u);
    g.scale(u / 256, u / 256);
    fn(g, w * 256, h * 256, new Rng(c * 97 + r * 31 + 5));
    g.restore();
  };
  paintClusters(cell);
  paintFronds(cell);
  paintBigLeaves(cell);
  paintGrasses(cell);
  paintBarks(cell);
  return cv;
}

interface Level {
  data: Uint8Array;
  width: number;
  height: number;
}

const CUTOFF = 128;

function bake(size: number): THREE.DataTexture {
  const cv = paintAtlas(size);
  const src = cv.getContext('2d')!.getImageData(0, 0, size, size).data;
  const levels: Level[] = [{ data: new Uint8Array(src.buffer), width: size, height: size }];
  const units = GRID * GRID;
  const target = coverageOf(levels[0]);

  for (let s = size >> 1; s >= GRID * 4; s >>= 1) {
    const up = levels[levels.length - 1].data;
    const packed = new Uint32Array(up.buffer);
    const out = new Uint8Array(s * s * 4);
    const w2 = s * 2;
    for (let y = 0; y < s; y++) {
      let q = y * 2 * w2, o = y * s * 4;
      for (let x = 0; x < s; x++, q += 2, o += 4) {
        // Most of the sheet is empty: skip blank quads outright.
        if (!(packed[q] | packed[q + 1] | packed[q + w2] | packed[q + w2 + 1])) continue;
        const a = q * 4, b = a + 4, c = a + w2 * 4, d = c + 4;
        const wa = up[a + 3], wb = up[b + 3], wc = up[c + 3], wd = up[d + 3];
        const sum = wa + wb + wc + wd;
        if (!sum) continue;
        out[o] = (up[a] * wa + up[b] * wb + up[c] * wc + up[d] * wd) / sum;
        out[o + 1] = (up[a + 1] * wa + up[b + 1] * wb + up[c + 1] * wc + up[d + 1] * wd) / sum;
        out[o + 2] = (up[a + 2] * wa + up[b + 2] * wb + up[c + 2] * wc + up[d + 2] * wd) / sum;
        out[o + 3] = sum >> 2;
      }
    }
    levels.push({ data: out, width: s, height: s });
  }

  // Leaf colour bleeds outwards from the coarse levels so filtering never picks up black.
  for (let i = levels.length - 2; i >= 0; i--) {
    const { data, width } = levels[i];
    const px = new Uint32Array(data.buffer), up = new Uint32Array(levels[i + 1].data.buffer);
    const half = width >> 1;
    for (let y = 0; y < half; y++) {
      for (let x = 0; x < half; x++) {
        // Little-endian ABGR: keep the colour, drop the alpha.
        const c = up[y * half + x] & 0xffffff;
        if (!c) continue;
        const o = (y * width + x) * 2;
        if (px[o] < 0x1000000) px[o] = c;
        if (px[o + 1] < 0x1000000) px[o + 1] = c;
        if (px[o + width] < 0x1000000) px[o + width] = c;
        if (px[o + width + 1] < 0x1000000) px[o + width + 1] = c;
      }
    }
  }

  // Rescale alpha per atlas unit so the share of pixels passing the alpha test matches the full-size painting.
  const hist = new Uint32Array(256);
  for (let i = 1; i < levels.length; i++) {
    const { data, width } = levels[i];
    const n = width / GRID;
    for (let q = 0; q < units; q++) {
      const x0 = (q % GRID) * n, y0 = Math.floor(q / GRID) * n;
      hist.fill(0);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) hist[data[((y0 + y) * width + x0 + x) * 4 + 3]]++;
      const want = target[q] * n * n;
      let t = 255, acc = 0;
      while (t > 8 && acc + hist[t] < want) acc += hist[t--];
      const k = lerp(1, CUTOFF / t, target[q] > 0.98 ? 0 : 1);
      if (Math.abs(k - 1) < 0.02) continue;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = ((y0 + y) * width + x0 + x) * 4 + 3;
        data[o] = Math.min(255, data[o] * k);
      }
    }
  }

  const tex = new THREE.DataTexture(levels[0].data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.mipmaps = levels as unknown as THREE.DataTexture['mipmaps'];
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  tex.name = 'leaf-atlas';
  tex.needsUpdate = true;
  return tex;
}

function coverageOf(l: Level): Float32Array {
  const n = l.width / GRID;
  const out = new Float32Array(GRID * GRID);
  for (let q = 0; q < out.length; q++) {
    const x0 = (q % GRID) * n, y0 = Math.floor(q / GRID) * n;
    let c = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (l.data[((y0 + y) * l.width + x0 + x) * 4 + 3] >= CUTOFF) c++;
    out[q] = c / (n * n);
  }
  return out;
}
