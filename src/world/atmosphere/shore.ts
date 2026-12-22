/** Ground height and distance to the waterline baked into a small texture, shared by the water and the rain. */
import * as THREE from 'three';
import { terrainHeight, WATER_Y } from '../terrain';

const X0 = -720, X1 = 680, Z0 = -170, Z1 = 960;
const W = 512, H = 416;
/** Distances are only needed close to the shore. */
const MAX_D = 80;

/** r: terrain height; g: metres to the waterline, positive on the water side. */
export const shoreGlsl = /* glsl */ `
uniform sampler2D uShore;
vec2 shoreAt( vec2 xz ) {
	return textureLod( uShore, ( xz - vec2( ${X0}.0, ${Z0}.0 ) ) / vec2( ${X1 - X0}.0, ${Z1 - Z0}.0 ), 0.0 ).rg;
}
`;

let cached: THREE.DataTexture | null = null;

export function shoreTexture(): THREE.DataTexture {
  if (cached) return cached;
  const h = new Float32Array(W * H);
  const sx = (X1 - X0) / W, sz = (Z1 - Z0) / H;
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) h[i] = terrainHeight(X0 + (k + 0.5) * sx, Z0 + (j + 0.5) * sz) - WATER_Y;

  // Nearest point of the waterline per texel: seeded on grid edges that cross it, spread by two sweeps.
  const nx = new Float32Array(W * H).fill(1e6), nz = new Float32Array(W * H).fill(1e6);
  const seed = (i: number, x: number, z: number, k: number, j: number) => {
    if (Math.hypot(x - k * sx, z - j * sz) < Math.hypot(nx[i] - k * sx, nz[i] - j * sz)) { nx[i] = x; nz[i] = z; }
  };
  for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) {
    const i = j * W + k;
    for (const [dk, dj] of [[1, 0], [0, 1]]) {
      if (k + dk >= W || j + dj >= H) continue;
      const o = i + dj * W + dk;
      if (h[i] < 0 === h[o] < 0) continue;
      const t = h[i] / (h[i] - h[o]);
      const x = (k + dk * t) * sx, z = (j + dj * t) * sz;
      seed(i, x, z, k, j);
      seed(o, x, z, k + dk, j + dj);
    }
  }
  const pull = (i: number, k: number, j: number, dk: number, dj: number) => {
    const a = k + dk, b = j + dj;
    if (a < 0 || b < 0 || a >= W || b >= H) return;
    const o = b * W + a;
    if (nx[o] < 1e5) seed(i, nx[o], nz[o], k, j);
  };
  for (let j = 0; j < H; j++) {
    for (let k = 0; k < W; k++) { const i = j * W + k; pull(i, k, j, -1, 0); pull(i, k, j, 0, -1); pull(i, k, j, -1, -1); pull(i, k, j, 1, -1); }
    for (let k = W - 1; k >= 0; k--) pull(j * W + k, k, j, 1, 0);
  }
  for (let j = H - 1; j >= 0; j--) {
    for (let k = W - 1; k >= 0; k--) { const i = j * W + k; pull(i, k, j, 1, 0); pull(i, k, j, 0, 1); pull(i, k, j, 1, 1); pull(i, k, j, -1, 1); }
    for (let k = 0; k < W; k++) pull(j * W + k, k, j, -1, 0);
  }

  const data = new Uint16Array(W * H * 2);
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) {
    const d = Math.min(MAX_D, Math.hypot(nx[i] - k * sx, nz[i] - j * sz));
    data[i * 2] = THREE.DataUtils.toHalfFloat(h[i]);
    data[i * 2 + 1] = THREE.DataUtils.toHalfFloat(h[i] < 0 ? d : -d);
  }
  cached = new THREE.DataTexture(data, W, H, THREE.RGFormat, THREE.HalfFloatType);
  cached.minFilter = cached.magFilter = THREE.LinearFilter;
  cached.needsUpdate = true;
  return cached;
}
