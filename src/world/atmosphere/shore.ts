/** Ground height and distance to the waterline baked into a small texture, shared by the water and the rain. */
import * as THREE from 'three';
import { terrainHeight, WATER_Y } from '../terrain';

const X0 = -720, X1 = 680, Z0 = -170, Z1 = 960;
const W = 401, H = 325;
/** Distances are only needed close to the shore. */
const MAX_D = 80;

/** r: terrain height; g: metres to the waterline, positive on the water side. */
export const shoreGlsl = /* glsl */ `
uniform sampler2D uShore;
vec2 shoreAt( vec2 xz ) {
	return textureLod( uShore, ( xz - vec2( ${X0}.0, ${Z0}.0 ) ) / vec2( ${X1 - X0}.0, ${Z1 - Z0}.0 ), 0.0 ).rg;
}
`;

const SX = (X1 - X0) / W, SZ = (Z1 - Z0) / H;

/** Ground height above the water per texel: exact on every other row and column, on steep ground and around the shore, interpolated elsewhere. */
function heights(): Float32Array {
  const h = new Float32Array(W * H);
  const at = (k: number, j: number) => terrainHeight(X0 + (k + 0.5) * SX, Z0 + (j + 0.5) * SZ) - WATER_Y;
  for (let j = 0; j < H; j += 2) for (let k = 0; k < W; k += 2) h[j * W + k] = at(k, j);
  for (let j = 0; j + 2 < H; j += 2) for (let k = 0; k + 2 < W; k += 2) {
    const i = j * W + k;
    const a = h[i], b = h[i + 2], c = h[i + 2 * W], d = h[i + 2 * W + 2];
    const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    const exact = (lo < 2 && hi > -1.5) || hi - lo > 1.2;
    h[i + 1] = exact ? at(k + 1, j) : (a + b) / 2;
    h[i + W] = exact ? at(k, j + 1) : (a + c) / 2;
    h[i + W + 1] = exact ? at(k + 1, j + 1) : (a + b + c + d) / 4;
    if (k + 3 === W) h[i + W + 2] = (b + d) / 2;
    if (j + 3 === H) h[i + 2 * W + 1] = (c + d) / 2;
  }
  return h;
}

/** Metres to the waterline per texel: nearest crossing seeded on grid edges and spread by two sweeps. */
function distances(h: Float32Array): Float32Array {
  const nx = new Float32Array(W * H).fill(1e4), nz = new Float32Array(W * H).fill(1e4);
  const best = new Float32Array(W * H).fill(1e8);
  const offer = (i: number, k: number, j: number, x: number, z: number) => {
    const dx = x - k * SX, dz = z - j * SZ, d = dx * dx + dz * dz;
    if (d < best[i]) {
      best[i] = d;
      nx[i] = x;
      nz[i] = z;
    }
  };
  const cross = (k: number, j: number, k2: number, j2: number) => {
    const i = j * W + k, o = j2 * W + k2;
    if (h[i] < 0 === h[o] < 0) return;
    const t = h[i] / (h[i] - h[o]);
    const x = (k + (k2 - k) * t) * SX, z = (j + (j2 - j) * t) * SZ;
    offer(i, k, j, x, z);
    offer(o, k2, j2, x, z);
  };
  for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) {
    if (k + 1 < W) cross(k, j, k + 1, j);
    if (j + 1 < H) cross(k, j, k, j + 1);
  }
  /** Takes over the nearest point of a neighbour if it is closer. */
  const pull = (i: number, k: number, j: number, dk: number, dj: number) => {
    if (k + dk < 0 || k + dk >= W || j + dj < 0 || j + dj >= H) return;
    const o = i + dj * W + dk;
    if (best[o] < 1e8) offer(i, k, j, nx[o], nz[o]);
  };
  for (let s = 1; s >= -1; s -= 2) {
    for (let j = s > 0 ? 0 : H - 1; j >= 0 && j < H; j += s) {
      for (let k = 0; k < W; k++) {
        const i = j * W + k;
        pull(i, k, j, -1, 0);
        pull(i, k, j, -1, -s);
        pull(i, k, j, 0, -s);
        pull(i, k, j, 1, -s);
      }
      for (let k = W - 1; k >= 0; k--) pull(j * W + k, k, j, 1, 0);
    }
  }
  return best.map(Math.sqrt);
}

let cached: THREE.DataTexture | null = null;

export function shoreTexture(): THREE.DataTexture {
  if (cached) return cached;
  const h = heights();
  const d = distances(h);
  const data = new Uint16Array(W * H * 2);
  for (let i = 0; i < h.length; i++) {
    const m = Math.min(MAX_D, d[i]);
    data[i * 2] = THREE.DataUtils.toHalfFloat(h[i]);
    data[i * 2 + 1] = THREE.DataUtils.toHalfFloat(h[i] < 0 ? m : -m);
  }
  cached = new THREE.DataTexture(data, W, H, THREE.RGFormat, THREE.HalfFloatType);
  cached.minFilter = cached.magFilter = THREE.LinearFilter;
  cached.needsUpdate = true;
  return cached;
}
