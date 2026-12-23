/** Signed-distance sculpting: smooth blends of simple solids, polygonised with surface nets. */
import * as THREE from 'three';

export type Field = (x: number, y: number, z: number) => number;
type P3 = [number, number, number];

/** Smooth union with blend radius k. */
export const smin = (a: number, b: number, k: number) => {
  const h = k - Math.abs(a - b);
  const m = a < b ? a : b;
  return h <= 0 ? m : m - (h * h) / (4 * k);
};
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

/** Ellipsoid centred at c with radii r (close to a true distance near the surface). */
export const ell = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  const k0 = Math.sqrt(px * px + py * py + pz * pz);
  const qx = px / rx, qy = py / ry, qz = pz / rz;
  const k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};

/** Tapered capsule from a (radius ra) to b (radius rb). */
export const cap = (x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number) => {
  const vx = bx - ax, vy = by - ay, vz = bz - az;
  const wx = x - ax, wy = y - ay, wz = z - az;
  let t = (wx * vx + wy * vy + wz * vz) / (vx * vx + vy * vy + vz * vz);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = wx - vx * t, dy = wy - vy * t, dz = wz - vz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
};

const BLOCK = 4;

/** Polygonises the zero level of `f` inside the box. Blocks far from the surface are skipped. */
export function meshSdf(f: Field, lo: P3, hi: P3, cell: number): THREE.BufferGeometry {
  const B = BLOCK;
  const bn = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / (cell * B)));
  const [nx, ny, nz] = bn.map((n) => n * B + 1);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const val = new Float32Array(nx * ny * nz).fill(NaN);
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const active: number[] = [];
  const reach = cell * B * 1.35;
  for (let bk = 0; bk < bn[2]; bk++) for (let bj = 0; bj < bn[1]; bj++) for (let bi = 0; bi < bn[0]; bi++) {
    const d = f(lo[0] + (bi + 0.5) * B * cell, lo[1] + (bj + 0.5) * B * cell, lo[2] + (bk + 0.5) * B * cell);
    if (Math.abs(d) > reach) continue;
    active.push(bi * B, bj * B, bk * B);
    for (let k = bk * B; k <= bk * B + B; k++) for (let j = bj * B; j <= bj * B + B; j++) for (let i = bi * B; i <= bi * B + B; i++) {
      const q = at(i, j, k);
      if (Number.isNaN(val[q])) val[q] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
    }
  }

  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const eps = cell * 0.3;
  const c = new Float32Array(8);
  const cells = (fn: (i: number, j: number, k: number) => void) => {
    for (let a = 0; a < active.length; a += 3)
      for (let k = active[a + 2]; k < active[a + 2] + B; k++) for (let j = active[a + 1]; j < active[a + 1] + B; j++) for (let i = active[a]; i < active[a] + B; i++) fn(i, j, k);
  };
  cells((i, j, k) => {
    let mask = 0;
    for (let q = 0; q < 8; q++) {
      c[q] = val[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
      if (c[q] < 0) mask |= 1 << q;
    }
    if (mask === 0 || mask === 255) return;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let q = 0; q < 8; q++) for (let ax = 1; ax < 8; ax <<= 1) {
      if (q & ax) continue;
      const a = c[q], b = c[q | ax];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      sx += (q & 1) + (ax === 1 ? t : 0);
      sy += ((q >> 1) & 1) + (ax === 2 ? t : 0);
      sz += (q >> 2) + (ax === 4 ? t : 0);
      n++;
    }
    let x = lo[0] + (i + sx / n) * cell, y = lo[1] + (j + sy / n) * cell, z = lo[2] + (k + sz / n) * cell;
    let gx = f(x + eps, y, z) - f(x - eps, y, z);
    let gy = f(x, y + eps, z) - f(x, y - eps, z);
    let gz = f(x, y, z + eps) - f(x, y, z - eps);
    const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    gx /= l; gy /= l; gz /= l;
    const d = Math.max(-0.5 * cell, Math.min(0.5 * cell, f(x, y, z) / Math.max(0.5, l / (2 * eps))));
    x -= gx * d; y -= gy * d; z -= gz * d;
    vid[at(i, j, k)] = pos.length / 3;
    pos.push(x, y, z);
    nor.push(gx, gy, gz);
  });
  const quad = (a: number, b: number, e: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || e < 0 || d < 0) return;
    if (flip) idx.push(a, e, b, a, d, e);
    else idx.push(a, b, e, a, e, d);
  };
  cells((i, j, k) => {
    const s = val[at(i, j, k)] < 0;
    if (j > 0 && k > 0 && val[at(i + 1, j, k)] < 0 !== s) quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[at(i, j, k)], vid[at(i, j - 1, k)], !s);
    if (i > 0 && k > 0 && val[at(i, j + 1, k)] < 0 !== s) quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[at(i, j, k)], vid[at(i, j, k - 1)], !s);
    if (i > 0 && j > 0 && val[at(i, j, k + 1)] < 0 !== s) quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[at(i, j, k)], vid[at(i - 1, j, k)], !s);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
