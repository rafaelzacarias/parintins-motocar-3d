/** Architectural building blocks. Vertical pieces are drawn in the local XY plane, facing +z, metres everywhere. */
import * as THREE from 'three';
import { TAU } from '../../../core/math';
import type { Batcher, V3 } from '../../../gfx/batcher';
import type { MatName } from '../../../gfx/materials';

export type P2 = [number, number];

const lin = new THREE.Color();

/** Multiplies an sRGB hex colour. */
export function shade(hex: number, k: number): number {
  const f = (s: number) => Math.min(255, Math.round(((hex >> s) & 255) * k)) << s;
  return f(16) | f(8) | f(0);
}

export const ngon = (n: number, r: number, rot = 0, rz = r): P2[] =>
  Array.from({ length: n }, (_, i) => [Math.cos(rot + (i / n) * TAU) * r, Math.sin(rot + (i / n) * TAU) * rz] as P2);

/** Open outline of an arch from the left foot over the crown to the right foot. */
export function archPath(w: number, spring: number, seg = 10, x = 0, y = 0, rise = w / 2): P2[] {
  const r = w / 2;
  const p: P2[] = spring > 1e-3 ? [[x - r, y]] : [];
  for (let i = 0; i <= seg; i++) {
    const a = Math.PI * (1 - i / seg);
    p.push([x + Math.cos(a) * r, y + spring + Math.sin(a) * rise]);
  }
  if (spring > 1e-3) p.push([x + r, y]);
  return p;
}

export const circlePath = (r: number, seg: number, x = 0, y = 0): P2[] => ngon(seg, r, 0).map(([a, b]) => [x + a, y + b]);

const area2 = (p: P2[]) => {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return a;
};
const ccw = (p: P2[]) => (area2(p) > 0 ? p : [...p].reverse());

export interface WallOpts {
  color?: number;
  z?: number;
  /** Depth of the reveals behind each opening; 0 leaves paper-thin edges. */
  depth?: number;
  reveal?: MatName;
  revealColor?: number;
}

/** Wall panel with real openings and reveals. */
export function wall(b: Batcher, name: MatName, outline: P2[], holes: P2[][], o: WallOpts = {}) {
  const v = (p: P2[]) => p.map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.Shape(v(ccw(outline)));
  shape.holes = holes.map((h) => new THREE.Path(v(h)));
  const z = o.z ?? 0;
  b.add(name, new THREE.ShapeGeometry(shape), new THREE.Matrix4().makeTranslation(0, 0, z), { color: o.color });
  const t = o.depth ?? 0.4;
  if (t <= 0) return;
  for (const hole of holes) {
    const h = ccw(hole);
    let u = 0;
    for (let i = 0; i < h.length; i++) {
      const [px, py] = h[i], [qx, qy] = h[(i + 1) % h.length];
      const l = Math.hypot(qx - px, qy - py);
      b.quad(o.reveal ?? name, [px, py, z], [qx, qy, z], [qx, qy, z - t], [px, py, z - t], { color: o.revealColor ?? o.color, uv: [u, 0, u + l, t] });
      u += l;
    }
  }
}

/** Free-standing wall centred on z = 0: both faces, with reveals through its thickness. */
export function thickWall(b: Batcher, name: MatName, outline: P2[], holes: P2[][], t: number, o: WallOpts & { backColor?: number } = {}) {
  wall(b, name, outline, holes, { ...o, z: t / 2, depth: t });
  b.push(0, 0, 0, Math.PI);
  const flip = (p: P2[]) => p.map(([x, y]): P2 => [-x, y]);
  wall(b, name, flip(outline), holes.map(flip), { color: o.backColor ?? o.color, z: t / 2, depth: 0 });
  b.pop();
}

/** Moulding of rectangular section along a polyline: grows `width` to the left of the path and `depth` towards +z. */
export function trim(b: Batcher, name: MatName, path: P2[], width: number, depth: number, o: { color?: number; z?: number; closed?: boolean } = {}) {
  const n = path.length;
  const z0 = o.z ?? 0, z1 = z0 + depth;
  const c = { color: o.color };
  const dir = (p: P2, q: P2): P2 | null => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return l > 1e-5 ? [(q[0] - p[0]) / l, (q[1] - p[1]) / l] : null;
  };
  const out = path.map((p, i): P2 => {
    const a = o.closed ? path[(i + n - 1) % n] : path[Math.max(0, i - 1)];
    const q = o.closed ? path[(i + 1) % n] : path[Math.min(n - 1, i + 1)];
    const d1 = dir(p, q) ?? dir(a, p)!, d0 = dir(a, p) ?? d1;
    const nx = -(d0[1] + d1[1]), ny = d0[0] + d1[0];
    const l = Math.hypot(nx, ny) || 1;
    const k = width / Math.max(0.45, (-d0[1] * nx + d0[0] * ny) / l);
    return [p[0] + (nx / l) * k, p[1] + (ny / l) * k];
  });
  for (let i = 0; i < (o.closed ? n : n - 1); i++) {
    const j = (i + 1) % n;
    const [p, q, r, s] = [path[i], path[j], out[j], out[i]];
    b.quad(name, [p[0], p[1], z1], [q[0], q[1], z1], [r[0], r[1], z1], [s[0], s[1], z1], c);
    b.quad(name, [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1], c);
    b.quad(name, [r[0], r[1], z0], [s[0], s[1], z0], [s[0], s[1], z1], [r[0], r[1], z1], c);
  }
  if (o.closed) return;
  const [p, s, q, r] = [path[0], out[0], path[n - 1], out[n - 1]];
  b.quad(name, [s[0], s[1], z0], [p[0], p[1], z0], [p[0], p[1], z1], [s[0], s[1], z1], c);
  b.quad(name, [q[0], q[1], z0], [r[0], r[1], z0], [r[0], r[1], z1], [q[0], q[1], z1], c);
}

/** Lombard band: a row of small blind arches from x0 to x1 hanging below y + h. `slope` tilts it along a gable. */
export function arcature(b: Batcher, name: MatName, x0: number, x1: number, y: number, n: number, o: { h?: number; depth?: number; color?: number; slope?: number; rise?: number; z?: number; seg?: number; back?: boolean } = {}) {
  const h = o.h ?? 0.7, d = o.depth ?? 0.18, k = o.slope ?? 0, z = o.z ?? 0, seg = o.seg ?? 5;
  const p = (x1 - x0) / n, r = p * 0.39;
  const rise = o.rise ?? r;
  const at = (x: number, dy: number): P2 => [x, y + dy + k * (x - x0)];
  const low: P2[] = [at(x0, 0)];
  for (let i = 0; i < n; i++) {
    const cx = x0 + (i + 0.5) * p;
    for (let s = 0; s <= seg; s++) low.push(at(cx - Math.cos((s / seg) * Math.PI) * r, Math.sin((s / seg) * Math.PI) * rise));
  }
  low.push(at(x1, 0));
  const c = { color: o.color };
  wall(b, name, [...low, at(x1, h), at(x0, h)], [], { color: o.color, z: z + d, depth: 0 });
  if (o.back) b.push(0, 0, z, Math.PI), wall(b, name, [...low, at(x1, h), at(x0, h)].map(([x, q]): P2 => [-x, q]), [], { color: o.color, depth: 0 }), b.pop();
  for (let i = 0; i < low.length - 1; i++) {
    const [px, py] = low[i], [qx, qy] = low[i + 1];
    b.quad(name, [px, py, z], [qx, qy, z], [qx, qy, z + d], [px, py, z + d], c);
  }
  const [a, e] = [at(x0, h), at(x1, h)];
  b.quad(name, [a[0], a[1], z + d], [e[0], e[1], z + d], [e[0], e[1], z], [a[0], a[1], z], c);
}

/** Flat roof or board panel through four points (counter-clockwise seen from above) with thickness. */
export function panel(b: Batcher, name: MatName, p: [V3, V3, V3, V3], t: number, o: { color?: number; under?: MatName; underColor?: number } = {}) {
  const c = { color: o.color };
  const q = p.map(([x, y, z]) => [x, y - t, z] as V3);
  b.quad(name, p[0], p[1], p[2], p[3], c);
  b.quad(o.under ?? name, q[1], q[0], q[3], q[2], { color: o.underColor ?? o.color });
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    b.quad(name, q[i], q[j], p[j], p[i], c);
  }
}

/** Faceted pyramid over a ring (counter-clockwise in the XZ plane seen from below, i.e. ngon order). */
export function pyramid(b: Batcher, name: MatName, ring: P2[], y0: number, y1: number, o: { color?: number; top?: P2 } = {}) {
  const [tx, tz] = o.top ?? [0, 0];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    b.triangle(name, [q[0], y0, q[1]], [p[0], y0, p[1]], [tx, y1, tz], { color: o.color });
  }
}

/**
 * Growable stand-in for a BufferGeometry. Batcher.add() only reads attributes through these accessors, so thousands of
 * small pipes and lofts share one scratch buffer instead of allocating a geometry each.
 */
class Soup {
  private d = new Float32Array(11 * 2048);
  private idx = new Uint32Array(6 * 2048);
  private nv = 0;
  private ni = 0;
  private tinted = false;
  private readonly attr = {
    position: { count: 0, getX: (i: number) => this.d[i * 11], getY: (i: number) => this.d[i * 11 + 1], getZ: (i: number) => this.d[i * 11 + 2] },
    normal: { getX: (i: number) => this.d[i * 11 + 3], getY: (i: number) => this.d[i * 11 + 4], getZ: (i: number) => this.d[i * 11 + 5] },
    uv: { getX: (i: number) => this.d[i * 11 + 6], getY: (i: number) => this.d[i * 11 + 7] },
    color: { getX: (i: number) => this.d[i * 11 + 8], getY: (i: number) => this.d[i * 11 + 9], getZ: (i: number) => this.d[i * 11 + 10] },
  };
  private readonly index = { count: 0, getX: (i: number) => this.idx[i] };

  begin(tinted: boolean): this {
    this.nv = this.ni = 0;
    this.tinted = tinted;
    return this;
  }

  get count() {
    return this.nv;
  }

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, r = 1, g = 1, b = 1) {
    if ((this.nv + 1) * 11 > this.d.length) {
      const n = new Float32Array(this.d.length * 2);
      n.set(this.d);
      this.d = n;
    }
    const o = this.nv++ * 11, d = this.d;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = nx; d[o + 4] = ny; d[o + 5] = nz;
    d[o + 6] = u; d[o + 7] = v;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b;
  }

  tri(a: number, b: number, c: number) {
    if (this.ni + 3 > this.idx.length) {
      const n = new Uint32Array(this.idx.length * 2);
      n.set(this.idx);
      this.idx = n;
    }
    this.idx[this.ni++] = a;
    this.idx[this.ni++] = b;
    this.idx[this.ni++] = c;
  }

  getAttribute(name: 'position' | 'normal' | 'uv' | 'color') {
    return name === 'color' && !this.tinted ? undefined : this.attr[name];
  }

  getIndex() {
    return this.index;
  }

  flush(b: Batcher, name: MatName, color?: number) {
    this.attr.position.count = this.nv;
    this.index.count = this.ni;
    b.add(name, this as unknown as THREE.BufferGeometry, undefined, { color });
  }
}
const soup = new Soup();

export interface LoftOpts {
  /** Colour per strip (between rows j and j + 1). */
  color?: number | ((strip: number) => number);
  flip?: boolean;
  /** Atlas rectangle u0, v0, u1, v1; metres when omitted. */
  uv?: [number, number, number, number];
}

const dist = (a: V3, c: V3) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);

/** Smooth-shaded surface through a grid of points, rows[j][i]. Faces along (d/di x d/dj). */
export function loft(b: Batcher, name: MatName, rows: V3[][], o: LoftOpts = {}) {
  const J = rows.length, I = rows[0].length, s = o.flip ? -1 : 1;
  const q = soup.begin(true);
  let v0 = 0;
  for (let j = 0; j < J - 1; j++) {
    lin.set(typeof o.color === 'function' ? o.color(j) : (o.color ?? 0xffffff));
    const dv = dist(rows[j][I >> 1], rows[j + 1][I >> 1]);
    const base = q.count;
    for (let e = 0; e < 2; e++) {
      const k = j + e, r = rows[k], down = rows[Math.max(0, k - 1)], up = rows[Math.min(J - 1, k + 1)];
      let u = 0;
      for (let i = 0; i < I; i++) {
        const p = r[i], a = r[Math.max(0, i - 1)], c = r[Math.min(I - 1, i + 1)], d = down[i], w = up[i];
        if (i) u += dist(p, a);
        const ax = c[0] - a[0], ay = c[1] - a[1], az = c[2] - a[2], bx = w[0] - d[0], by = w[1] - d[1], bz = w[2] - d[2];
        const nx = (ay * bz - az * by) * s, ny = (az * bx - ax * bz) * s, nz = (ax * by - ay * bx) * s;
        q.vert(p[0], p[1], p[2], nx, ny, nz, o.uv ? o.uv[0] + ((o.uv[2] - o.uv[0]) * i) / (I - 1) : u, o.uv ? o.uv[1] + ((o.uv[3] - o.uv[1]) * k) / (J - 1) : v0 + dv * e, lin.r, lin.g, lin.b);
      }
    }
    for (let i = 0; i < I - 1; i++) {
      const a = base + i, d = a + I;
      if (o.flip) { q.tri(a, d + 1, a + 1); q.tri(a, d, d + 1); }
      else { q.tri(a, a + 1, d + 1); q.tri(a, d + 1, d); }
    }
    v0 += dv;
  }
  q.flush(b, name);
}

const up = new THREE.Vector3(0, 1, 0), tan = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3();

/** Round bar swept along a path. `r` may taper along 0..1. */
export function pipe(b: Batcher, name: MatName, pts: V3[], r: number | ((t: number) => number), seg = 5, o: { color?: number } = {}) {
  const q = soup.begin(false), n = pts.length;
  let v = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)];
    if (i) v += dist(p, a);
    tan.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
    if (i === 0) Math.abs(tan.y) > 0.9 ? n1.set(1, 0, 0) : n1.copy(up);
    // Parallel transport keeps the tube from twisting.
    n1.addScaledVector(tan, -n1.dot(tan)).normalize();
    n2.crossVectors(tan, n1);
    const R = typeof r === 'number' ? r : r(i / (n - 1));
    for (let k = 0; k <= seg; k++) {
      const t = (k / seg) * TAU, x = Math.cos(t), y = Math.sin(t);
      const nx = n1.x * x + n2.x * y, ny = n1.y * x + n2.y * y, nz = n1.z * x + n2.z * y;
      q.vert(p[0] + nx * R, p[1] + ny * R, p[2] + nz * R, nx, ny, nz, k * 0.05, v);
      if (i < n - 1 && k < seg) {
        const e = i * (seg + 1) + k, d = e + seg + 1;
        q.tri(e, e + 1, d + 1);
        q.tri(e, d + 1, d);
      }
    }
  }
  q.flush(b, name, o.color);
}

/** Points of a rope hanging between two ends. */
export const sagging = (a: V3, c: V3, sag: number, n = 8): V3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t];
  });

/** Turned column with base, shaft and cushion capital. */
export function column(b: Batcher, name: MatName, x: number, y: number, z: number, r: number, h: number, o: { color?: number; cap?: number; seg?: number; capName?: MatName } = {}) {
  const seg = o.seg ?? 9, cap = o.cap ?? o.color, cn = o.capName ?? name;
  b.box(cn, x, y, z, r * 3, r * 0.7, r * 3, { color: cap });
  b.lathe(cn, x, y + r * 0.7, z, [[r * 1.42, 0], [r * 1.5, r * 0.3], [r * 1.1, r * 0.75], [r, r]], seg, { color: cap });
  b.cyl(name, x, y + r * 1.7, z, r, r * 0.88, h - r * 4.4, seg, { color: o.color, caps: false });
  b.lathe(cn, x, y + h - r * 2.7, z, [[r * 0.88, 0], [r * 1.15, r * 0.25], [r * 0.95, r * 0.5], [r * 1.25, r * 1.3], [r * 1.65, r * 2]], seg, { color: cap });
  b.box(cn, x, y + h - r * 0.7, z, r * 3.4, r * 0.7, r * 3.4, { color: cap, bottom: true });
}

export interface RailOpts {
  h?: number;
  color?: number;
  /** Colour of the hand rail. */
  top?: number;
  /** Distance between posts; 0 omits them. */
  post?: number;
  /** Distance between balusters; 0 omits them. */
  gap?: number;
  mid?: number;
  r?: number;
}

/** Metal railing along a polyline of floor points. */
export function railing(b: Batcher, name: MatName, pts: V3[], o: RailOpts = {}) {
  const h = o.h ?? 1, r = o.r ?? 0.028, c = { color: o.color };
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    const len = Math.hypot(q[0] - p[0], q[2] - p[2]);
    const at = (t: number, y: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + y, p[2] + (q[2] - p[2]) * t];
    b.tube(name, at(0, h), at(1, h), r * 1.35, 5, { color: o.top ?? o.color });
    for (let k = 1; k <= (o.mid ?? 1); k++) b.tube(name, at(0, (h * k) / ((o.mid ?? 1) + 1) - (o.gap ? h * 0.38 : 0)), at(1, (h * k) / ((o.mid ?? 1) + 1) - (o.gap ? h * 0.38 : 0)), r * 0.8, 4, c);
    if (o.post !== 0) {
      const n = Math.max(1, Math.round(len / (o.post ?? 2)));
      for (let k = i ? 1 : 0; k <= n; k++) b.tube(name, at(k / n, 0), at(k / n, h), r * 1.2, 5, c);
    }
    if (o.gap) {
      const n = Math.round(len / o.gap);
      for (let k = 1; k < n; k++) b.tube(name, at(k / n, h * 0.12), at(k / n, h), r * 0.5, 3, c);
    }
  }
}

/** Corrugated sheet facing +z. */
export function corrugated(b: Batcher, name: MatName, x: number, y: number, z: number, w: number, h: number, n: number, color: number, depth = 0.05) {
  const p = w / n;
  for (let i = 0; i < n; i++) {
    const a = x - w / 2 + i * p;
    const xs = [a, a + p * 0.3, a + p * 0.5, a + p * 0.8, a + p], zs = [z, z, z - depth, z - depth, z];
    for (let k = 0; k < 4; k++) b.quad(name, [xs[k], y, zs[k]], [xs[k + 1], y, zs[k + 1]], [xs[k + 1], y + h, zs[k + 1]], [xs[k], y + h, zs[k]], { color });
  }
}

const icoCache = new Map<number, THREE.BufferGeometry>();

/** Unit icosphere with shared vertices. */
function ico(detail: 0 | 1): THREE.BufferGeometry {
  let g = icoCache.get(detail);
  if (g) return g;
  const src = new THREE.IcosahedronGeometry(1, detail).getAttribute('position');
  const key = new Map<string, number>(), pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < src.count; i++) {
    const k = `${src.getX(i).toFixed(4)},${src.getY(i).toFixed(4)},${src.getZ(i).toFixed(4)}`;
    let n = key.get(k);
    if (n === undefined) {
      key.set(k, (n = pos.length / 3));
      pos.push(src.getX(i), src.getY(i), src.getZ(i));
    }
    idx.push(n);
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  icoCache.set(detail, g);
  return g;
}

/** Cheap smooth ball: 20 or 80 triangles. */
export function ball(b: Batcher, name: MatName, x: number, y: number, z: number, r: number, color: number, detail: 0 | 1 = 0, sy = 1) {
  b.add(name, ico(detail), new THREE.Matrix4().makeScale(r, r * sy, r).setPosition(x, y, z), { color });
}

/** Two-sided quad for leaves, cloth edges and other thin things in single-sided materials. */
export function leaf(b: Batcher, name: MatName, p: V3, q: V3, r: V3, s: V3, color: number, color2?: number) {
  b.quad(name, p, q, r, s, { color, color2 });
  b.quad(name, q, p, s, r, { color, color2 });
}
