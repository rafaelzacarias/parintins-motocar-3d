/** Signed distance modelling for organic shapes (heads, bodies), polygonised with surface nets. */
import { clamp } from '../../core/math';
import type { Raw, V3 } from './sculpt';

export type Field = (x: number, y: number, z: number) => number;

/** Smooth union: blends over roughly `k` metres. */
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** Smooth subtraction of b from a. */
export const carve = (a: number, b: number, k: number) => -smin(-a, b, k);

export function ellipsoid(x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): number {
  x -= cx;
  y -= cy;
  z -= cz;
  const a = x / rx, b = y / ry, c = z / rz;
  const k0 = Math.sqrt(a * a + b * b + c * c);
  const d = a / rx, e = b / ry, f = c / rz;
  const k1 = Math.sqrt(d * d + e * e + f * f);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

/** Capsule with a different radius at each end. */
export function bone(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number): number {
  const px = x - ax, py = y - ay, pz = z - az;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  const ex = px - dx * h, ey = py - dy * h, ez = pz - dz * h;
  return Math.sqrt(ex * ex + ey * ey + ez * ez) - (ra + (rb - ra) * h);
}

/** Marches from a point inside the shape along `d` and returns the distance to the skin. */
export function hit(f: Field, o: V3, dx: number, dy: number, dz: number, max = 2): number {
  let a = 0, b = max;
  const step = max / 48;
  for (let t = step; t <= max; t += step) {
    if (f(o[0] + dx * t, o[1] + dy * t, o[2] + dz * t) > 0) {
      a = t - step;
      b = t;
      break;
    }
  }
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2;
    if (f(o[0] + dx * m, o[1] + dy * m, o[2] + dz * m) > 0) b = m;
    else a = m;
  }
  return (a + b) / 2;
}

const BLOCK = 4;

export function polygonise(f: Field, lo: V3, hi: V3, cell: number): Raw {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const S = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const far = cell * BLOCK * 1.45;
  // Blocks whose centre is far from the skin are filled with their sign only.
  for (let bk = 0; bk < nz; bk += BLOCK) for (let bj = 0; bj < ny; bj += BLOCK) for (let bi = 0; bi < nx; bi += BLOCK) {
    const h = (BLOCK - 1) / 2;
    const d = f(lo[0] + (bi + h) * cell, lo[1] + (bj + h) * cell, lo[2] + (bk + h) * cell);
    const skip = Math.abs(d) > far;
    for (let k = bk; k < Math.min(nz, bk + BLOCK); k++) for (let j = bj; j < Math.min(ny, bj + BLOCK); j++) for (let i = bi; i < Math.min(nx, bi + BLOCK); i++) {
      S[at(i, j, k)] = skip ? d : f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
    }
  }

  const P: number[] = [];
  const N: number[] = [];
  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const e = cell * 0.4;
  const g: V3 = [0, 0, 0];
  const grad = (x: number, y: number, z: number) => {
    const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
    g[0] = a - b - c + d;
    g[1] = -a - b + c + d;
    g[2] = -a + b - c + d;
    const l = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]) || 1;
    g[0] /= l;
    g[1] /= l;
    g[2] /= l;
  };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) if (S[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (let a = 0; a < 8; a++) for (let ax = 0; ax < 3; ax++) {
      const b = a | (1 << ax);
      if (b === a || ((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const da = S[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))], db = S[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))];
      const t = da / (da - db);
      x += (a & 1) + (ax === 0 ? t : 0);
      y += ((a >> 1) & 1) + (ax === 1 ? t : 0);
      z += (a >> 2) + (ax === 2 ? t : 0);
      n++;
    }
    x = lo[0] + (i + x / n) * cell;
    y = lo[1] + (j + y / n) * cell;
    z = lo[2] + (k + z / n) * cell;
    // Projecting onto the true skin removes the voxel staircase.
    grad(x, y, z);
    const d = clamp(f(x, y, z), -cell * 0.5, cell * 0.5);
    x -= g[0] * d;
    y -= g[1] * d;
    z -= g[2] * d;
    grad(x, y, z);
    cellVert[at(i, j, k)] = P.length / 3;
    P.push(x, y, z);
    N.push(g[0], g[1], g[2]);
  }

  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = S[at(i, j, k)] < 0;
    const V = (a: number, b: number, c: number) => cellVert[at(i - a, j - b, k - c)];
    if (s !== S[at(i + 1, j, k)] < 0) quad(V(0, 1, 1), V(0, 0, 1), V(0, 0, 0), V(0, 1, 0), !s);
    if (s !== S[at(i, j + 1, k)] < 0) quad(V(1, 0, 1), V(1, 0, 0), V(0, 0, 0), V(0, 0, 1), !s);
    if (s !== S[at(i, j, k + 1)] < 0) quad(V(1, 1, 0), V(0, 1, 0), V(0, 0, 0), V(1, 0, 0), !s);
  }
  const p = Float32Array.from(P);
  const uv = new Float32Array((P.length / 3) * 2);
  for (let i = 0; i < uv.length / 2; i++) {
    uv[i * 2] = p[i * 3];
    uv[i * 2 + 1] = p[i * 3 + 2];
  }
  return { p, uv, idx, nrm: Float32Array.from(N), ext: [1, 1] };
}
