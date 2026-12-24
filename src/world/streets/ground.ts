/**
 * Ground sheets. Every horizontal street surface is clipped against the triangles of one shared height grid, the same
 * 3 m grid and diagonals as the physics heightfield. Overlapping ribbons are therefore exactly coplanar (no visible
 * z-fighting at junctions) and paint laid a few millimetres above the asphalt can neither sink into it nor float.
 * Where the terrain is nearly flat, 2 x 2 cells collapse into one for every sheet alike. Whatever lies on the carriageway is
 * folded down into the valetas it crosses.
 */
import * as THREE from 'three';
import { mat, type MatName } from '../../gfx/materials';
import { BOUNDS, type Bump, bumpRise, CURB_H, type P2 } from '../layout';
import { terrainHeight } from '../terrain';
import { ChunkSet, type MeshBuf, type Rgb, rgb } from './meshbuf';

export const CELL = 3;
const X0 = BOUNDS.minX - 40;
const Z0 = BOUNDS.minZ - 40;
const NX = Math.round((BOUNDS.maxX + 40 - X0) / CELL);
const NZ = Math.round((BOUNDS.maxZ + 40 - Z0) / CELL);
const ROW = NX + 1;

const heights = new Float32Array(ROW * (NZ + 1)).fill(NaN);
const normals = new Float32Array(ROW * (NZ + 1) * 3).fill(NaN);

function gridH(i: number, j: number): number {
  const k = j * ROW + i;
  const h = heights[k];
  return h === h ? h : (heights[k] = terrainHeight(X0 + i * CELL, Z0 + j * CELL));
}

function gridN(i: number, j: number): number {
  const k = (j * ROW + i) * 3;
  if (normals[k] !== normals[k]) {
    const dx = (gridH(Math.min(NX, i + 1), j) - gridH(Math.max(0, i - 1), j)) / (2 * CELL);
    const dz = (gridH(i, Math.min(NZ, j + 1)) - gridH(i, Math.max(0, j - 1))) / (2 * CELL);
    const l = 1 / Math.hypot(dx, 1, dz);
    normals[k] = -dx * l;
    normals[k + 1] = l;
    normals[k + 2] = -dz * l;
  }
  return k;
}

/** 0 unknown, 1 needs the fine grid, 2 flat enough to be drawn as one 6 m cell. */
const flatness = new Uint8Array((NX / 2) * (NZ / 2));
const FLAT = 0.014;

function isFlat(i2: number, j2: number): boolean {
  const k = j2 * (NX / 2) + i2;
  if (!flatness[k]) {
    const i = i2 * 2, j = j2 * 2;
    const a = gridH(i, j), b = gridH(i + 2, j), c = gridH(i, j + 2), d = gridH(i + 2, j + 2);
    const err = Math.max(
      Math.abs(gridH(i + 1, j) - (a + b) / 2), Math.abs(gridH(i, j + 1) - (a + c) / 2), Math.abs(gridH(i + 1, j + 1) - (b + c) / 2),
      Math.abs(gridH(i + 2, j + 1) - (b + d) / 2), Math.abs(gridH(i + 1, j + 2) - (c + d) / 2),
    );
    flatness[k] = err < FLAT ? 2 : 1;
  }
  return flatness[k] === 2;
}

/** Height of the drawn road surface: piecewise linear over the shared grid. */
export function groundY(x: number, z: number): number {
  let i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL), n = 1;
  if (isFlat(i >> 1, j >> 1)) {
    i &= ~1;
    j &= ~1;
    n = 2;
  }
  const fx = (x - X0 - i * CELL) / (n * CELL), fz = (z - Z0 - j * CELL) / (n * CELL);
  const h10 = gridH(i + n, j), h01 = gridH(i, j + n);
  if (fx + fz <= 1) {
    const h00 = gridH(i, j);
    return h00 + fx * (h10 - h00) + fz * (h01 - h00);
  }
  const h11 = gridH(i + n, j + n);
  return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
}

/**
 * Parameters in [0, 1] at which a segment must be split to follow the ground within a few millimetres. `keep` holds
 * extra parameters that must survive (colour changes).
 */
export function gridCuts(ax: number, az: number, bx: number, bz: number, keep: readonly number[] = []): number[] {
  const all: [number, boolean][] = keep.map((t) => [t, true]);
  const cut = (a: number, b: number) => {
    for (let k = Math.ceil(Math.min(a, b)); k < Math.max(a, b); k++) all.push([(k - a) / (b - a), false]);
  };
  const a0 = (ax - X0) / CELL, b0 = (bx - X0) / CELL, a1 = (az - Z0) / CELL, b1 = (bz - Z0) / CELL;
  cut(a0, b0);
  cut(a1, b1);
  cut(a0 + a1, b0 + b1);
  all.push([1, true]);
  all.sort((p, q) => p[0] - q[0]);
  const y = (t: number) => groundY(ax + (bx - ax) * t, az + (bz - az) * t);
  const min = 0.04 / (Math.hypot(bx - ax, bz - az) || 1);
  const out = [0];
  let from = 0, y0 = y(0);
  const skipped: [number, number][] = [];
  for (const [t, must] of all) {
    if (t < from + min || (t > 1 - min && t < 1)) continue;
    const yt = y(t);
    const miss = skipped.some(([s, h]) => Math.abs(y0 + ((yt - y0) * (s - from)) / (t - from) - h) > 0.008);
    if (miss) {
      const [s, h] = skipped[skipped.length - 1];
      out.push(s);
      [from, y0] = [s, h];
      skipped.length = 0;
    }
    if (must) {
      out.push(t);
      [from, y0] = [t, yt];
      skipped.length = 0;
    } else skipped.push([t, yt]);
  }
  return out;
}

export interface DrapeOpts {
  color?: number;
  /** Per-vertex 0..1 weight: blends color -> color2. */
  s?: readonly number[];
  color2?: number;
  uvScale?: number;
}

interface Sheet {
  key: MatName;
  c0: Rgb;
  c1: Rgb;
  uvs: number;
}

/** Flat facets that make up the round section of a valeta. */
const FOLDS = 6;

const ST = 4, ROOM = ST * 160;
const [A, B, C, D] = [0, 0, 0, 0].map(() => new Float64Array(ROOM));

/** Sutherland-Hodgman against a*x + b*z + c >= 0. Vertices are (x, z, lift, weight). */
function clip(src: Float64Array, n: number, dst: Float64Array, a: number, b: number, c: number): number {
  let m = 0;
  for (let i = 0; i < n; i++) {
    const p = i * ST;
    const q = (i + 1 === n ? 0 : i + 1) * ST;
    const dp = a * src[p] + b * src[p + 1] + c;
    const dq = a * src[q] + b * src[q + 1] + c;
    if (dp >= 0) {
      const o = m++ * ST;
      dst[o] = src[p]; dst[o + 1] = src[p + 1]; dst[o + 2] = src[p + 2]; dst[o + 3] = src[p + 3];
    }
    if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) {
      const t = dp / (dp - dq);
      const o = m++ * ST;
      for (let k = 0; k < ST; k++) dst[o + k] = src[p + k] + (src[q + k] - src[p + k]) * t;
    }
  }
  return m;
}

function bounds(src: Float64Array, n: number): [x0: number, x1: number, z0: number, z1: number] {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n * ST; i += ST) {
    x0 = Math.min(x0, src[i]); x1 = Math.max(x1, src[i]);
    z0 = Math.min(z0, src[i + 1]); z1 = Math.max(z1, src[i + 1]);
  }
  return [x0, x1, z0, z1];
}

/** Everything horizontal, batched per (240 m chunk, material). */
export class Ground {
  readonly chunks = new ChunkSet(80 * CELL, X0, Z0);

  constructor(private readonly valetas: readonly Bump[] = []) {}

  /** Lays a CONVEX polygon on the ground, `lift` metres above it (optionally per vertex). UVs are planar world metres. */
  drape(key: MatName, poly: readonly P2[], lift: number | readonly number[], o: DrapeOpts = {}): void {
    const count = poly.length;
    let area = 0;
    for (let i = 0, j = count - 1; i < count; j = i++) area += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
    if (Math.abs(area) < 1e-5) return;
    for (let i = 0; i < count; i++) {
      const k = area > 0 ? count - 1 - i : i;
      A[i * ST] = poly[k][0];
      A[i * ST + 1] = poly[k][1];
      A[i * ST + 2] = typeof lift === 'number' ? lift : lift[k];
      A[i * ST + 3] = o.s ? o.s[k] : 0;
    }
    const c0 = rgb(o.color ?? 0xffffff);
    const sheet = { key, c0, c1: o.color2 === undefined ? c0 : rgb(o.color2), uvs: o.uvScale ?? 1 };
    // Pavements and planters bridge the valetas.
    const [x0, x1, z0, z1] = bounds(A, count), low = typeof lift === 'number' && lift < CURB_H / 2;
    this.fold(A, count, low ? this.valetas.filter((b) => Math.max(x0 - b.x, b.x - x1, z0 - b.z, b.z - z1) < b.width / 2) : [], sheet);
  }

  /** Cuts a sheet along the facets of each valeta and lowers what lies inside. */
  private fold(src: Float64Array, n: number, [b, ...rest]: readonly Bump[], sheet: Sheet): void {
    if (n < 3) return;
    if (!b) return this.lay(src, n, sheet);
    const fx = Math.sin(b.heading), fz = Math.cos(b.heading), mid = b.x * fx + b.z * fz;
    const cut = new Float64Array(ROOM), piece = new Float64Array(ROOM);
    /** Keeps what lies beyond (side 1) or before (side -1) a line `v` metres past the middle. */
    const keep = (from: Float64Array, m: number, to: Float64Array, side: number, v: number) => clip(from, m, to, side * fx, side * fz, -side * (mid + v));
    for (const side of [-1, 1]) this.fold(piece, keep(src, n, piece, side, (side * b.length) / 2), rest, sheet);
    for (let k = 0; k < FOLDS; k++) {
      const v0 = (k / FOLDS - 0.5) * b.length, v1 = v0 + b.length / FOLDS;
      const m = keep(cut, keep(src, n, cut, 1, v0), piece, -1, v1);
      const y0 = bumpRise(b, 0, v0), slope = (bumpRise(b, 0, v1) - y0) / (v1 - v0);
      for (let q = 0; q < m * ST; q += ST) piece[q + 2] += y0 + slope * (piece[q] * fx + piece[q + 1] * fz - mid - v0);
      this.fold(piece, m, rest, sheet);
    }
  }

  private lay(src: Float64Array, count: number, { key, c0, c1, uvs }: Sheet): void {
    const [x0, x1, z0, z1] = bounds(src, count);
    const i0 = Math.max(0, Math.floor((x0 - X0) / CELL)) >> 1, i1 = Math.min(NX, Math.ceil((x1 - X0) / CELL)) / 2;
    const j0 = Math.max(0, Math.floor((z0 - Z0) / CELL)) >> 1, j1 = Math.min(NZ, Math.ceil((z1 - Z0) / CELL)) / 2;
    const cell = (i: number, j: number, n: number, m: number) => {
      const xa = X0 + i * CELL, za = Z0 + j * CELL, w = n * CELL;
      const k = clip(B, clip(C, m, B, 1, 0, -xa), D, -1, 0, xa + w);
      if (k < 3) return;
      const buf = this.chunks.at(key, xa + 1, za + 1);
      const d = xa + za + w;
      emit(buf, B, clip(D, k, B, -1, -1, d), i, j, n, false, c0, c1, uvs);
      emit(buf, B, clip(D, k, B, 1, 1, -d), i, j, n, true, c0, c1, uvs);
    };
    const row = (j: number, n: number) => clip(B, clip(src, count, B, 0, 1, -(Z0 + j * CELL)), C, 0, -1, Z0 + (j + n) * CELL);
    for (let j2 = j0; j2 < j1; j2++) {
      const m = row(j2 * 2, 2);
      if (m < 3) continue;
      let fine = false;
      for (let i2 = i0; i2 < i1; i2++) {
        if (isFlat(i2, j2)) cell(i2 * 2, j2 * 2, 2, m);
        else fine = true;
      }
      if (fine) for (const j of [j2 * 2, j2 * 2 + 1]) {
        const q = row(j, 1);
        if (q >= 3) for (let i2 = i0; i2 < i1; i2++) if (!isFlat(i2, j2)) for (const i of [i2 * 2, i2 * 2 + 1]) cell(i, j, 1, q);
      }
    }
  }

  /** Lays any simple polygon (triangulated first). */
  drapeAny(key: MatName, poly: readonly P2[], lift: number, o: DrapeOpts = {}): void {
    const v = poly.map(([x, z]) => new THREE.Vector2(x, z));
    for (const f of THREE.ShapeUtils.triangulateShape(v, [])) this.drape(key, f.map((i) => poly[i]), lift, { ...o, s: undefined });
  }

  /** Quad strip between two matched polylines. */
  strip(key: MatName, a: readonly P2[], b: readonly P2[], liftA: number, liftB: number, o: DrapeOpts & { sa?: number; sb?: number } = {}): void {
    for (let i = 0; i < a.length - 1; i++) {
      const s = o.sa === undefined ? undefined : [o.sa, o.sa, o.sb!, o.sb!];
      this.drape(key, [a[i], a[i + 1], b[i + 1], b[i]], liftA === liftB ? liftA : [liftA, liftA, liftB, liftB], { ...o, s });
    }
  }

  build(): THREE.Mesh[] {
    return this.chunks.build((k) => mat(k as MatName));
  }
}

function emit(buf: MeshBuf, p: Float64Array, n: number, i: number, j: number, w: number, upper: boolean, c0: Rgb, c1: Rgb, uvs: number) {
  if (n < 3) return;
  let area = 0;
  for (let a = 0, b = n - 1; a < n; b = a++) area += p[b * ST] * p[a * ST + 1] - p[a * ST] * p[b * ST + 1];
  if (area > -2e-5) return;
  // Corner O carries the right angle; U is its neighbour along x, W along z.
  const h0 = upper ? gridH(i + w, j + w) : gridH(i, j);
  const hu = upper ? gridH(i, j + w) : gridH(i + w, j);
  const hw = upper ? gridH(i + w, j) : gridH(i, j + w);
  const n0 = upper ? gridN(i + w, j + w) : gridN(i, j);
  const nu = upper ? gridN(i, j + w) : gridN(i + w, j);
  const nw = upper ? gridN(i + w, j) : gridN(i, j + w);
  const ox = X0 + (upper ? i + w : i) * CELL, oz = Z0 + (upper ? j + w : j) * CELL;
  const sg = (upper ? -1 : 1) / (CELL * w);
  const first = buf.nv;
  for (let k = 0; k < n; k++) {
    const x = p[k * ST], z = p[k * ST + 1], s = p[k * ST + 3];
    const fu = (x - ox) * sg, fw = (z - oz) * sg, f0 = 1 - fu - fw;
    const lift = p[k * ST + 2];
    const c: Rgb = s === 0 ? c0 : [c0[0] + (c1[0] - c0[0]) * s, c0[1] + (c1[1] - c0[1]) * s, c0[2] + (c1[2] - c0[2]) * s];
    buf.v(
      x, h0 + fu * (hu - h0) + fw * (hw - h0) + lift, z,
      normals[n0] * f0 + normals[nu] * fu + normals[nw] * fw,
      normals[n0 + 1] * f0 + normals[nu + 1] * fu + normals[nw + 1] * fw,
      normals[n0 + 2] * f0 + normals[nu + 2] * fu + normals[nw + 2] * fw,
      x * uvs, z * uvs, c,
    );
  }
  for (let k = 1; k < n - 1; k++) buf.t(first, first + k, first + k + 1);
}
