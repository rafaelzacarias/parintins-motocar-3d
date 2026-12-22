/** Authoring kit: four parallel batches sharing one local frame, plus the low-level shapes everything is built from. */
import * as THREE from 'three';
import type { ColliderSpec, Surface } from '../../core/contracts';
import { TAU } from '../../core/math';
import { Batcher, type V3 } from '../../gfx/batcher';
import type { MatName } from '../../gfx/materials';
import type { Cell } from './art';

export const CHUNK = 160;
/** Bare metal bits share the painted-metal material to save draw calls. */
export const STEEL = 0xb4babf;

/** Wall opening. `x` is its centre, `y` its bottom; `arch` is the rise of a curved head above `h`. */
export interface Hole {
  x: number;
  y: number;
  w: number;
  h: number;
  arch?: number;
}

/** Straight street-facing stretch of a building, left to right as seen from the street, in lot space. */
export interface Seg {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  len: number;
  yaw: number;
}

export function seg(x0: number, z0: number, x1: number, z1: number): Seg {
  return { x0, z0, x1, z1, len: Math.hypot(x1 - x0, z1 - z0), yaw: Math.atan2(z0 - z1, x1 - x0) };
}

export class Kit {
  /** Seen from any distance. */
  readonly base = new Batcher(CHUNK);
  /** Hidden beyond the detail radius. */
  readonly det = new Batcher(CHUNK);
  /** Atlas quads seen from any distance. The material name is a placeholder replaced after the build. */
  readonly board = new Batcher(CHUNK);
  /** Atlas quads that fade with the details. */
  readonly mural = new Batcher(CHUNK);
  readonly solids: ColliderSpec[] = [];
  yaw = 0;
  private yaws: number[] = [];

  at(x: number, y: number, z: number, rotY: number): this {
    this.base.at(x, y, z, rotY);
    this.det.at(x, y, z, rotY);
    this.yaw = rotY;
    this.yaws.length = 0;
    return this;
  }

  push(x: number, y: number, z: number, rotY = 0): this {
    this.base.push(x, y, z, rotY);
    this.det.push(x, y, z, rotY);
    this.yaws.push(this.yaw);
    this.yaw += rotY;
    return this;
  }

  /** Frame of a street segment: +z outwards, x from -len/2 to len/2. */
  onSeg(s: Seg, y = 0): this {
    return this.push((s.x0 + s.x1) / 2, y, (s.z0 + s.z1) / 2, s.yaw);
  }

  pop(): this {
    this.base.pop();
    this.det.pop();
    this.yaw = this.yaws.pop()!;
    return this;
  }

  /** Box collider; (x, y, z) is the centre of its base. */
  solid(x: number, y: number, z: number, w: number, h: number, d: number, surface: Surface = 'concrete') {
    const p = this.base.world(x, y + h / 2, z);
    this.solids.push({ kind: 'box', pos: [p.x, p.y, p.z], half: [w / 2, h / 2, d / 2], rotY: this.yaw, surface, tag: 'building' });
  }

  /** Atlas picture facing +z, bottom-left at (x0, y0). */
  art(far: boolean, c: Cell, x0: number, y0: number, z: number, w: number, h: number, color = 0xffffff, uv: [number, number, number, number] = [c.u0, c.v0, c.u1, c.v1]) {
    const b = far ? this.board : this.mural;
    const p = this.base.world(x0, y0, z);
    b.at(p.x, p.y, p.z, this.yaw).quad('matte', [0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0], { color, uv });
  }
}

// ---------------------------------------------------------------- flat shapes

/** Vertical rectangle facing +z with metric UVs measured from the local origin, so split walls keep a continuous texture. */
export function face(b: Batcher, m: MatName, x0: number, x1: number, y0: number, y1: number, z: number, color: number) {
  if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3) return;
  b.quad(m, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], { color, uv: [x0, y0, x1, y1] });
}

/** Min/max box. `faces`: f front, k back, l left, r right, t top, b bottom. */
export function bx(b: Batcher, m: MatName, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number, faces = 'flrt', top?: MatName, topColor?: number) {
  if (faces.includes('f')) b.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], { color, uv: [x0, y0, x1, y1] });
  if (faces.includes('k')) b.quad(m, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], { color, uv: [-x1, y0, -x0, y1] });
  if (faces.includes('l')) b.quad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], { color, uv: [z0, y0, z1, y1] });
  if (faces.includes('r')) b.quad(m, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], { color, uv: [-z1, y0, -z0, y1] });
  if (faces.includes('t')) b.quad(top ?? m, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], { color: topColor ?? color, uv: [x0, -z1, x1, -z0] });
  if (faces.includes('b')) b.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], { color, uv: [x0, z0, x1, z1] });
}

/** Bevelled bar lying on a vertical plane: two facets that catch the light differently. r = half width, q = how far it stands out. */
export function rod(b: Batcher, m: MatName, x0: number, y0: number, x1: number, y1: number, z: number, r: number, q: number, color: number) {
  const l = Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) || 1;
  const nx = (-(y1 - y0) / l) * r, ny = ((x1 - x0) / l) * r;
  const o = { color, uv: [0, 0, r, l] as [number, number, number, number] };
  b.quad(m, [x0 + nx, y0 + ny, z], [x0, y0, z + q], [x1, y1, z + q], [x1 + nx, y1 + ny, z], o);
  b.quad(m, [x0, y0, z + q], [x0 - nx, y0 - ny, z], [x1 - nx, y1 - ny, z], [x1, y1, z + q], o);
}

/** Flat bar for thin ironwork: half the cost of a rod. */
export function strip(b: Batcher, m: MatName, x0: number, y0: number, x1: number, y1: number, z: number, r: number, color: number) {
  const l = Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) || 1;
  const nx = (-(y1 - y0) / l) * r, ny = ((x1 - x0) / l) * r;
  b.quad(m, [x0 + nx, y0 + ny, z], [x0 - nx, y0 - ny, z], [x1 - nx, y1 - ny, z], [x1 + nx, y1 + ny, z], { color, uv: [0, 0, r * 2, l] });
}

export function stripPath(b: Batcher, m: MatName, pts: [number, number][], z: number, r: number, color: number, close = false) {
  for (let i = 0; i < pts.length - (close ? 0 : 1); i++) {
    const p = pts[i], n = pts[(i + 1) % pts.length];
    strip(b, m, p[0], p[1], n[0], n[1], z, r, color);
  }
}

export function rodPath(b: Batcher, m: MatName, pts: [number, number][], z: number, r: number, q: number, color: number, close = false) {
  for (let i = 0; i < pts.length - (close ? 0 : 1); i++) {
    const p = pts[i], n = pts[(i + 1) % pts.length];
    rod(b, m, p[0], p[1], n[0], n[1], z, r, q, color);
  }
}

export function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as [number, number];
  });
}

/** Closed circle for rodPath. */
export const ringOf = (cx: number, cy: number, r: number, n: number) => arc(cx, cy, r, r, 0, (TAU * (n - 1)) / n, n - 1);

/** Height of a hole's curved head at local offset dx from its centre. */
export const archY = (h: Hole, dx: number) => h.y + h.h + (h.arch ?? 0) * Math.sqrt(Math.max(0, 1 - (dx / (h.w / 2)) ** 2));

export interface WallOpts {
  /** Painted base band ("barrado"). */
  band?: { h: number; color: number; mat?: MatName };
  /** Reveal depth of the openings and its colour. */
  depth?: number;
  jamb?: number;
}

/** Wall facing +z with real openings and reveals. Holes must not overlap in x. */
export function wall(b: Batcher, m: MatName, x0: number, x1: number, y0: number, y1: number, z: number, holes: Hole[], color: number, o: WallOpts = {}) {
  const band = o.band;
  const rect = (a: number, c: number, y: number, t: number) => {
    if (band && y < band.h) {
      face(b, band.mat ?? m, a, c, y, Math.min(t, band.h), z, band.color);
      y = band.h;
    }
    face(b, m, a, c, y, t, z, color);
  };
  const d = o.depth ?? 0.14;
  const j = { color: o.jamb ?? color, uv: [0, 0, d, 1] as [number, number, number, number] };
  let cur = x0;
  for (const h of [...holes].sort((p, q) => p.x - q.x)) {
    const l = h.x - h.w / 2, r = h.x + h.w / 2, t = h.y + h.h;
    rect(cur, l, y0, y1);
    rect(l, r, y0, h.y);
    cur = r;
    b.quad(m, [l, h.y, z], [l, h.y, z - d], [l, t, z - d], [l, t, z], j);
    b.quad(m, [r, h.y, z - d], [r, h.y, z], [r, t, z], [r, t, z - d], j);
    if (h.y > y0 + 0.01) b.quad(m, [l, h.y, z], [r, h.y, z], [r, h.y, z - d], [l, h.y, z - d], j);
    if (!h.arch) {
      rect(l, r, t, y1);
      b.quad(m, [l, t, z - d], [r, t, z - d], [r, t, z], [l, t, z], j);
      continue;
    }
    const n = h.w > 1.5 ? 10 : 7;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1 - i / n), c = Math.PI * (1 - (i + 1) / n);
      const xa = h.x + (Math.cos(a) * h.w) / 2, xb = h.x + (Math.cos(c) * h.w) / 2;
      const ya = t + Math.sin(a) * h.arch, yb = t + Math.sin(c) * h.arch;
      b.quad(m, [xa, ya, z], [xb, yb, z], [xb, y1, z], [xa, y1, z], { color, uv: [xa, (ya + yb) / 2, xb, y1] });
      b.quad(m, [xb, yb, z], [xa, ya, z], [xa, ya, z - d], [xb, yb, z - d], j);
    }
  }
  rect(cur, x1, y0, y1);
}

/** Moulded surround of an opening. `jambs` can be dropped when open shutters hide them. */
export function surround(b: Batcher, m: MatName, h: Hole, z: number, color: number, r = 0.07, q = 0.045, sill = true, jambs = true) {
  const l = h.x - h.w / 2 - r * 0.8, rr = h.x + h.w / 2 + r * 0.8, t = h.y + h.h;
  if (jambs) for (const x of [l, rr]) strip(b, m, x, h.y - (sill ? 0 : 0.02), x, t, z + q * 0.8, r, color);
  if (h.arch) stripPath(b, m, arc(h.x, t, h.w / 2 + r * 0.8, h.arch + r * 0.8, Math.PI, 0, 6), z + q * 0.8, r, color);
  else strip(b, m, l - r, t + r * 0.8, rr + r, t + r * 0.8, z + q * 0.8, r, color);
  if (sill) bx(b, m, l - r, rr + r, h.y - 0.09, h.y, z, z + 0.1, color, 'ft');
}

// ---------------------------------------------------------------- cached solids

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();

/** Unit outline extruded from z = 0 to z = 1. */
function extrude(pts: [number, number][]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const tri = (v: V3[], n: V3) => { for (const p of v) { pos.push(...p); nor.push(...n); uv.push(p[0], p[1]); } };
  const v2 = pts.map(([x, y]) => new THREE.Vector2(x, y));
  if (THREE.ShapeUtils.isClockWise(v2)) { v2.reverse(); pts = [...pts].reverse(); }
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v2, [])) tri([[...pts[a], 1], [...pts[b], 1], [...pts[c], 1]] as V3[], [0, 0, 1]);
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const n: V3 = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, 0];
    tri([[p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], 1]], n);
    tri([[p[0], p[1], 0], [q[0], q[1], 1], [p[0], p[1], 1]], n);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Front face only, at z = 1. */
function flat(pts: [number, number][]): THREE.BufferGeometry {
  const g = extrude(pts), n = (pts.length - 2) * 3;
  for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, new THREE.Float32BufferAttribute((g.getAttribute(a).array as Float32Array).slice(0, n * g.getAttribute(a).itemSize), g.getAttribute(a).itemSize));
  return g;
}

const heartPts = (): [number, number][] => [[0, -0.48], [-0.3, -0.18], [-0.49, 0.08], [-0.46, 0.32], [-0.28, 0.44], [-0.1, 0.4], [0, 0.24], [0.1, 0.4], [0.28, 0.44], [0.46, 0.32], [0.49, 0.08], [0.3, -0.18]];
const starPts = (): [number, number][] => Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? 0.215 : 0.52;
  return [Math.cos(a) * r, Math.sin(a) * r] as [number, number];
});

export const SHAPES = {
  heart: extrude(heartPts()),
  star: extrude(starPts()),
  diamond: extrude([[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]]),
  disc: extrude(arc(0, 0, 0.5, 0.5, 0, TAU * 0.9, 9)),
  /** Flat octagon without sides, for small round parts. */
  dot: new THREE.CircleGeometry(0.5, 8).toNonIndexed().translate(0, 0, 1) as THREE.BufferGeometry,
  /** Emblems without sides, for ironwork. */
  heartFlat: flat(heartPts()),
  starFlat: flat(starPts()),
  /** Half disc, flat side down. */
  fan: extrude(arc(0, 0, 0.5, 0.5, 0, Math.PI, 8)),
};
export type ShapeName = keyof typeof SHAPES;

/** Raised emblem on a wall. */
export function plate(b: Batcher, m: MatName, shape: ShapeName, x: number, y: number, z: number, w: number, h: number, depth: number, color: number) {
  b.add(m, SHAPES[shape], M.makeScale(w, h, depth).setPosition(x, y, z), { color });
}

const lathe = (p: [number, number][], n: number) => new THREE.LatheGeometry(p.map(([r, h]) => new THREE.Vector2(r, h)), n);

/** Unit-height turned pieces; the radius is relative and gets scaled separately. */
const TURNED = {
  post: lathe([[1, 0], [1, 0.11], [0.62, 0.16], [0.88, 0.36], [0.58, 0.8], [1.05, 0.9], [1.05, 1]], 4),
  column: lathe([[1.25, 0], [1.25, 0.06], [0.95, 0.09], [0.8, 0.9], [1.2, 1]], 7),
};
export type TurnedName = keyof typeof TURNED;

export function turned(b: Batcher, m: MatName, kind: TurnedName, x: number, y: number, z: number, r: number, h: number, color: number) {
  b.add(m, TURNED[kind], M.makeScale(r, h, r).setPosition(x, y, z), { color });
}

/** Front-only baluster: three facets with a turned silhouette. */
const BALUSTER = (() => {
  const prof: [number, number][] = [[0.75, 0], [1, 0.36], [0.42, 0.74], [0.8, 1]];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const [r, y] of prof) for (const s of [-1, 0, 1]) { pos.push(s * r, y, s === 0 ? r : 0); uv.push(s * 0.1, y); }
  for (let i = 0; i < prof.length - 1; i++) for (const c of [0, 1]) { const a = i * 3 + c; idx.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
})();

export function balustrade(k: Kit, x0: number, x1: number, y: number, h: number, z: number, color: number, cap = color) {
  bx(k.base, 'plaster', x0, x1, y, y + 0.12, z - 0.09, z + 0.09, color, 'fkt');
  bx(k.base, 'plaster', x0 - 0.03, x1 + 0.03, y + h - 0.12, y + h, z - 0.12, z + 0.12, cap, 'fkt');
  const n = Math.max(2, Math.round((x1 - x0) / 0.5));
  for (let i = 0; i < n; i++) k.det.add('plaster', BALUSTER, M.makeScale(0.11, h - 0.24, 0.09).setPosition(x0 + ((i + 0.5) * (x1 - x0)) / n, y + 0.12, z - 0.03), { color });
}

export function scaled(b: Batcher, m: MatName, g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, rx = 0, ry = 0, rz = 0) {
  b.add(m, g, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz)), { color });
}

// ---------------------------------------------------------------- roofs

/** Sloped slab. a, b: eave left/right as seen from its low side; c, d: top right/left. */
export function slope(b: Batcher, m: MatName, a: V3, p: V3, c: V3, d: V3, color: number, t = 0.09, under = 0xb8a68c) {
  const dn = (v: V3): V3 => [v[0], v[1] - t, v[2]];
  const o = { color };
  const [a1, p1, c1, d1] = [dn(a), dn(p), dn(c), dn(d)];
  b.quad(m, a, p, c, d, o);
  b.quad(m, p1, a1, d1, c1, { color: under });
  b.quad(m, a1, p1, p, a, o);
  b.quad(m, d1, a1, a, d, o);
  b.quad(m, p1, c1, c, p, o);
}

export interface RoofBox {
  x0: number;
  x1: number;
  zb: number;
  zf: number;
  /** Wall top. */
  y: number;
  pitch: number;
  mat: 'roofTile' | 'zinc';
  color: number;
  /** Overhangs. */
  of?: number;
  ob?: number;
  ol?: number;
  or?: number;
  gable?: MatName;
  gableColor?: number;
  sideColor?: number;
  sideMat?: MatName;
}

const cap = (b: Batcher, r: RoofBox, p: V3, q: V3) => b.tube(r.mat, p, q, r.mat === 'zinc' ? 0.09 : 0.13, 5, { color: r.color });

/** Ridge parallel to the street. Returns the ridge height. */
export function roofX(b: Batcher, r: RoofBox, shift = 0): number {
  const zr = (r.zb + r.zf) / 2 + shift;
  const rise = r.pitch * (r.zf - zr);
  const back = rise / (zr - r.zb);
  const { of = 0.45, ob = 0.3, ol = 0.02, or = 0.02 } = r;
  const xl = r.x0 - ol, xr = r.x1 + or, yr = r.y + rise;
  slope(b, r.mat, [xl, r.y - r.pitch * of, r.zf + of], [xr, r.y - r.pitch * of, r.zf + of], [xr, yr, zr], [xl, yr, zr], r.color);
  slope(b, r.mat, [xr, r.y - back * ob, r.zb - ob], [xl, r.y - back * ob, r.zb - ob], [xl, yr, zr], [xr, yr, zr], r.color);
  const g = r.sideMat ?? r.gable ?? 'plaster', o = { color: r.sideColor ?? r.gableColor };
  b.triangle(g, [r.x1, r.y, r.zf], [r.x1, r.y, r.zb], [r.x1, yr - 0.09, zr], o);
  b.triangle(g, [r.x0, r.y, r.zb], [r.x0, r.y, r.zf], [r.x0, yr - 0.09, zr], o);
  cap(b, r, [xl, yr, zr], [xr, yr, zr]);
  return yr;
}

/** Gable facing the street. Returns the ridge height. */
export function roofZ(b: Batcher, r: RoofBox, shift = 0): number {
  const xc = (r.x0 + r.x1) / 2 + shift;
  const { of = 0.5, ob = 0.3, ol = 0.35, or = 0.35 } = r;
  const rise = (r.pitch * (r.x1 - r.x0)) / 2;
  const pl = rise / (xc - r.x0), pr = rise / (r.x1 - xc);
  const zf = r.zf + of, zb = r.zb - ob, yr = r.y + rise;
  slope(b, r.mat, [r.x0 - ol, r.y - pl * ol, zb], [r.x0 - ol, r.y - pl * ol, zf], [xc, yr, zf], [xc, yr, zb], r.color);
  slope(b, r.mat, [r.x1 + or, r.y - pr * or, zf], [r.x1 + or, r.y - pr * or, zb], [xc, yr, zb], [xc, yr, zf], r.color);
  const o = { color: r.gableColor };
  b.triangle(r.gable ?? 'plaster', [r.x0, r.y, r.zf], [r.x1, r.y, r.zf], [xc, yr - 0.09, r.zf], o);
  b.triangle(r.sideMat ?? r.gable ?? 'plaster', [r.x1, r.y, r.zb], [r.x0, r.y, r.zb], [xc, yr - 0.09, r.zb], { color: r.sideColor ?? r.gableColor });
  cap(b, r, [xc, yr, zf], [xc, yr, zb]);
  return yr;
}

/** Four slopes. Returns the ridge height. */
export function roofHip(b: Batcher, r: RoofBox): number {
  const { of = 0.5, ob = 0.4, ol = 0.04, or = 0.04 } = r;
  const x0 = r.x0 - ol, x1 = r.x1 + or, z0 = r.zb - ob, z1 = r.zf + of;
  const w = x1 - x0, d = z1 - z0, half = Math.min(w, d) / 2;
  const ye = r.y - r.pitch * Math.min(of, 0.5), yr = ye + r.pitch * half;
  const c = { color: r.color };
  const A: V3 = [x0, ye, z1], B: V3 = [x1, ye, z1], C: V3 = [x1, ye, z0], D: V3 = [x0, ye, z0];
  const p: V3 = w >= d ? [x0 + half, yr, (z0 + z1) / 2] : [(x0 + x1) / 2, yr, z1 - half];
  const q: V3 = w >= d ? [x1 - half, yr, (z0 + z1) / 2] : [(x0 + x1) / 2, yr, z0 + half];
  if (w >= d) {
    b.quad(r.mat, A, B, q, p, c).quad(r.mat, C, D, p, q, c).triangle(r.mat, B, C, q, c).triangle(r.mat, D, A, p, c);
    for (const [s, e] of [[A, p], [D, p], [B, q], [C, q]]) cap(b, r, s, e);
  } else {
    b.quad(r.mat, B, C, q, p, c).quad(r.mat, D, A, p, q, c).triangle(r.mat, A, B, p, c).triangle(r.mat, C, D, q, c);
    for (const [s, e] of [[A, p], [B, p], [D, q], [C, q]]) cap(b, r, s, e);
  }
  if (Math.abs(w - d) > 0.3) cap(b, r, p, q);
  bx(b, r.mat, x0, x1, ye - 0.1, ye, z0, z1, r.color, 'flrk');
  b.quad('woodPainted', [x0, ye - 0.1, z0], [x1, ye - 0.1, z0], [x1, ye - 0.1, z1], [x0, ye - 0.1, z1], { color: 0xd9ccb4 });
  return yr;
}

/** Single slope falling towards the street between two depths. */
export function leanTo(b: Batcher, m: 'roofTile' | 'zinc', x0: number, x1: number, zHigh: number, yHigh: number, zLow: number, yLow: number, color: number) {
  slope(b, m, [x0, yLow, zLow], [x1, yLow, zLow], [x1, yHigh, zHigh], [x0, yHigh, zHigh], color);
}

// ---------------------------------------------------------------- parapets

export type Profile = 'flat' | 'step' | 'gable' | 'curve' | 'bell' | 'crest' | 'slant' | 'deco';

/** Parapet outline from left to right: heights relative to the lowest shoulder (0) up to h. */
export function profile(kind: Profile, w: number, h: number): [number, number][] {
  const e = w / 2, s = 0.02;
  switch (kind) {
    case 'flat': return [[-e, h * 0.55], [e, h * 0.55]];
    case 'step': return [[-e, 0], [-w * 0.36 - s, 0], [-w * 0.36, h * 0.45], [-w * 0.2 - s, h * 0.45], [-w * 0.2, h], [w * 0.2, h], [w * 0.2 + s, h * 0.45], [w * 0.36, h * 0.45], [w * 0.36 + s, 0], [e, 0]];
    case 'gable': return [[-e, 0.05], [-w * 0.34, 0.05], [0, h], [w * 0.34, 0.05], [e, 0.05]];
    case 'curve': return [[-e, 0], [-w * 0.27 - s, 0], ...arc(0, h * 0.35, w * 0.27, h * 0.65, Math.PI, 0, 7), [w * 0.27 + s, 0], [e, 0]];
    case 'bell': return [[-e, h * 0.3], ...Array.from({ length: 9 }, (_, i) => { const t = -0.8 + i * 0.2; return [t * e, h * (0.12 + 0.88 * (0.5 + 0.5 * Math.cos(t * Math.PI * 1.25)) ** 1.2)] as [number, number]; }), [e, h * 0.3]];
    case 'crest': {
      const n = Math.max(3, Math.round(w / 2.2)), out: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const x = -e + (w * i) / n, u = w / n;
        out.push([x + s, h * 0.75], [x + u * 0.45, h * 0.75], [x + u * 0.45 + s, h * 0.35], [x + u - s, h * 0.35]);
      }
      out[0][0] = -e;
      out.push([e, h * 0.75]);
      return out;
    }
    case 'slant': return [[-e, h], [-w * 0.1, h * 0.55], [e, h * 0.2]];
    case 'deco': return [[-e, 0], [-w * 0.24, 0], [-w * 0.16, h * 0.55], [-w * 0.1 - s, h * 0.55], [-w * 0.1, h], [w * 0.1, h], [w * 0.1 + s, h * 0.55], [w * 0.16, h * 0.55], [w * 0.24, 0], [e, 0]];
  }
}

/** Solid parapet following a profile, with a projecting coping. Stands on y at plane z. */
export function parapet(b: Batcher, m: MatName, pts: [number, number][], y: number, z: number, color: number, coping: number, t = 0.18, over = 0.07, cw = 0.13) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [xa, ha] = pts[i], [xb, hb] = pts[i + 1];
    const ya = y + ha, yb = y + hb;
    if (xb - xa > 0.03) {
      b.quad(m, [xa, y, z], [xb, y, z], [xb, yb, z], [xa, ya, z], { color, uv: [xa, y, xb, (ya + yb) / 2] });
      b.quad(m, [xb, y, z - t], [xa, y, z - t], [xa, ya, z - t], [xb, yb, z - t], { color, uv: [-xb, y, -xa, (ya + yb) / 2] });
    }
    const l = Math.hypot(xb - xa, yb - ya) || 1;
    const nx = (-(yb - ya) / l) * cw, ny = ((xb - xa) / l) * cw;
    const f = z + over, k = z - t - 0.03, o = { color: coping };
    b.quad(m, [xa - nx, ya - ny, f], [xb - nx, yb - ny, f], [xb, yb, f], [xa, ya, f], o);
    b.quad(m, [xa, ya, f], [xb, yb, f], [xb, yb, k], [xa, ya, k], o);
  }
}
