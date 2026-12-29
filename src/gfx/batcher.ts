/**
 * Accumulates primitives into large merged meshes, one per (map chunk, material). Names that differ only in colour share
 * the `flat` material and therefore one mesh.
 *
 * All primitives write UVs in metres, a vertex colour and correct normals. Coordinates are local to the current
 * frame (`at()` / `setMatrix()`), so a house can be authored around its own origin and stamped anywhere.
 */
import * as THREE from 'three';
import { packGeometry, type SoupPart } from './geometry';
import { flatColor, mat, type MatName } from './materials';
import { prepare, SlicedMesh } from './slices';
import type { Visibility } from './visibility';

export type V3 = [number, number, number];

export interface PrimOpts {
  /** sRGB hex tint. Default white. */
  color?: number;
  /** Extra rotation around the primitive's own Y axis. */
  rotY?: number;
  /** Multiplies UVs (metres) before writing. */
  uvScale?: number;
  uvOffset?: [number, number];
}

const tmpC = new THREE.Color();
const v = new THREE.Vector3();
const nm = new THREE.Matrix3();
/** sRGB hex to linear 16-bit channels. */
const linear = new Map<number, [number, number, number]>();

class Bucket {
  nv = 0;
  ni = 0;
  pos = new Float32Array(3 * 1024);
  nor = new Float32Array(3 * 1024);
  uv = new Float32Array(2 * 1024);
  col = new Uint16Array(4 * 1024);
  idx = new Uint32Array(6 * 1024);

  reserve(verts: number, inds: number) {
    let cap = this.pos.length / 3;
    if (this.nv + verts > cap) {
      while (cap < this.nv + verts) cap *= 2;
      const g = <T extends Float32Array | Uint16Array>(a: T, n: number): T => {
        const b = new (a.constructor as new (n: number) => T)(cap * n);
        b.set(a);
        return b;
      };
      this.pos = g(this.pos, 3);
      this.nor = g(this.nor, 3);
      this.uv = g(this.uv, 2);
      this.col = g(this.col, 4);
    }
    let ci = this.idx.length;
    if (this.ni + inds > ci) {
      while (ci < this.ni + inds) ci *= 2;
      const b = new Uint32Array(ci);
      b.set(this.idx);
      this.idx = b;
    }
  }
}

export class Batcher {
  occluders?: Visibility;
  private buckets = new Map<string, Bucket>();
  private m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private chunkKey = '0,0';
  private r = 65535;
  private g = 65535;
  private b = 65535;

  /** @param chunk size in metres of the culling grid; 0 merges everything into a single chunk. */
  constructor(private chunk = 96) {
    this.updateChunk();
  }

  /** Sets the local frame: translate then rotate around Y. */
  at(x: number, y: number, z: number, rotY = 0): this {
    this.m.makeRotationY(rotY).setPosition(x, y, z);
    this.updateChunk();
    return this;
  }

  setMatrix(m: THREE.Matrix4): this {
    this.m.copy(m);
    this.updateChunk();
    return this;
  }

  /** Pushes a nested frame relative to the current one. */
  push(x: number, y: number, z: number, rotY = 0, rotX = 0, rotZ = 0): this {
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ')).setPosition(x, y, z));
    return this;
  }

  pop(): this {
    this.m.copy(this.stack.pop()!);
    return this;
  }

  /** World position of a local point. */
  world(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.m);
  }

  private updateChunk() {
    const e = this.m.elements;
    const k = this.chunk > 0 ? `${Math.floor(e[12] / this.chunk)},${Math.floor(e[14] / this.chunk)}` : '0,0';
    if (k === this.chunkKey) return;
    this.chunkKey = k;
    this.recent.clear();
  }

  private bucket(name: MatName): Bucket {
    let b = this.recent.get(name);
    if (b) return b;
    const k = `${this.chunkKey}|${name}`;
    b = this.buckets.get(k);
    if (!b) this.buckets.set(k, (b = new Bucket()));
    this.recent.set(name, b);
    return b;
  }
  /** Buckets of the current chunk by material, so the hot path never builds string keys. */
  private recent = new Map<MatName, Bucket>();

  private tint(hex = 0xffffff) {
    let c = linear.get(hex);
    if (!c) {
      tmpC.set(hex);
      linear.set(hex, (c = [tmpC.r * 65535, tmpC.g * 65535, tmpC.b * 65535]));
    }
    this.r = c[0];
    this.g = c[1];
    this.b = c[2];
  }

  private vert(b: Bucket, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number) {
    const i = b.nv++;
    v.set(x, y, z).applyMatrix4(this.m);
    b.pos[i * 3] = v.x;
    b.pos[i * 3 + 1] = v.y;
    b.pos[i * 3 + 2] = v.z;
    v.set(nx, ny, nz).applyMatrix3(nm).normalize();
    b.nor[i * 3] = v.x;
    b.nor[i * 3 + 1] = v.y;
    b.nor[i * 3 + 2] = v.z;
    b.uv[i * 2] = u;
    b.uv[i * 2 + 1] = w;
    b.col[i * 4] = this.r;
    b.col[i * 4 + 1] = this.g;
    b.col[i * 4 + 2] = this.b;
    b.col[i * 4 + 3] = 65535;
    return i;
  }

  private tri(b: Bucket, i: number, j: number, k: number) {
    b.idx[b.ni++] = i;
    b.idx[b.ni++] = j;
    b.idx[b.ni++] = k;
  }

  /** Planar quad, corners counter-clockwise seen from the front. u runs a->b, v runs a->d, in metres unless `uv` is given. */
  quad(name: MatName, a: V3, b: V3, c: V3, d: V3, o: PrimOpts & { uv?: [number, number, number, number]; color2?: number } = {}): this {
    const B = this.bucket(name);
    B.reserve(4, 6);
    nm.getNormalMatrix(this.m);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
    // Normal from the diagonals: stays valid when one edge has collapsed to a point.
    const px = c[0] - a[0], py = c[1] - a[1], pz = c[2] - a[2];
    const qx = d[0] - b[0], qy = d[1] - b[1], qz = d[2] - b[2];
    const nx = py * qz - pz * qy, ny = pz * qx - px * qz, nz = px * qy - py * qx;
    if (nx * nx + ny * ny + nz * nz < 1e-14) return this;
    const s = o.uvScale ?? 1;
    const [ou, ov] = o.uvOffset ?? [0, 0];
    const [u0, v0, u1, v1] = o.uv ?? [ou, ov, ou + Math.hypot(ux, uy, uz) * s, ov + Math.hypot(wx, wy, wz) * s];
    this.tint(o.color);
    const i = this.vert(B, a[0], a[1], a[2], nx, ny, nz, u0, v0);
    this.vert(B, b[0], b[1], b[2], nx, ny, nz, u1, v0);
    if (o.color2 !== undefined) this.tint(o.color2);
    this.vert(B, c[0], c[1], c[2], nx, ny, nz, u1, v1);
    this.vert(B, d[0], d[1], d[2], nx, ny, nz, u0, v1);
    if (this.occluders && flatColor(name)) {
      const p = B.pos, j = 3 * i;
      if (p[j + 1] === p[j + 4] && p[j + 7] === p[j + 10] &&
          p[j] === p[j + 9] && p[j + 2] === p[j + 11] && p[j + 3] === p[j + 6] && p[j + 5] === p[j + 8]) {
        this.occluders.addWall(p[j], p[j + 2], p[j + 3], p[j + 5], p[j + 1], p[j + 7]);
      }
    }
    this.tri(B, i, i + 1, i + 2);
    this.tri(B, i, i + 2, i + 3);
    return this;
  }

  triangle(name: MatName, a: V3, b: V3, c: V3, o: PrimOpts = {}): this {
    const B = this.bucket(name);
    B.reserve(3, 3);
    nm.getNormalMatrix(this.m);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    if (nx * nx + ny * ny + nz * nz < 1e-14) return this;
    const lu = Math.hypot(ux, uy, uz) || 1;
    const proj = (ux * wx + uy * wy + uz * wz) / lu;
    const h = Math.sqrt(Math.max(0, wx * wx + wy * wy + wz * wz - proj * proj));
    const s = o.uvScale ?? 1;
    this.tint(o.color);
    const i = this.vert(B, a[0], a[1], a[2], nx, ny, nz, 0, 0);
    this.vert(B, b[0], b[1], b[2], nx, ny, nz, lu * s, 0);
    this.vert(B, c[0], c[1], c[2], nx, ny, nz, proj * s, h * s);
    this.tri(B, i, i + 1, i + 2);
    return this;
  }

  /**
   * Box whose BASE centre sits at (x, y, z); size w (x) by h (y) by d (z).
   * `skip` omits faces: any of "+x -x +y -y +z -z". The bottom face is omitted unless `bottom` is set.
   */
  box(name: MatName, x: number, y: number, z: number, w: number, h: number, d: number, o: PrimOpts & { skip?: string; bottom?: boolean; top?: MatName; topColor?: number } = {}): this {
    const hx = w / 2, hz = d / 2;
    if (o.rotY) this.push(x, y, z, o.rotY);
    else this.push(x, y, z);
    const sk = o.skip ?? '';
    const q = { ...o, rotY: undefined };
    if (!sk.includes('+z')) this.quad(name, [-hx, 0, hz], [hx, 0, hz], [hx, h, hz], [-hx, h, hz], q);
    if (!sk.includes('-z')) this.quad(name, [hx, 0, -hz], [-hx, 0, -hz], [-hx, h, -hz], [hx, h, -hz], q);
    if (!sk.includes('+x')) this.quad(name, [hx, 0, hz], [hx, 0, -hz], [hx, h, -hz], [hx, h, hz], q);
    if (!sk.includes('-x')) this.quad(name, [-hx, 0, -hz], [-hx, 0, hz], [-hx, h, hz], [-hx, h, -hz], q);
    if (!sk.includes('+y')) this.quad(o.top ?? name, [-hx, h, hz], [hx, h, hz], [hx, h, -hz], [-hx, h, -hz], o.topColor !== undefined ? { ...q, color: o.topColor } : q);
    if (o.bottom && !sk.includes('-y')) this.quad(name, [-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], q);
    return this.pop();
  }

  /** Gable roof: ridge along local X, eaves at y, ridge at y + h. `over` extends the slopes past w/d. Gable ends use `end`. */
  gable(name: MatName, x: number, y: number, z: number, w: number, h: number, d: number, o: PrimOpts & { over?: number; end?: MatName; endColor?: number; thick?: number; alongZ?: boolean } = {}): this {
    this.push(x, y, z, (o.rotY ?? 0) + (o.alongZ ? Math.PI / 2 : 0));
    if (o.alongZ) [w, d] = [d, w];
    const ov = o.over ?? 0.35;
    const hx = w / 2 + ov;
    const hz = d / 2;
    const drop = (h / hz) * ov;
    const ez = hz + ov;
    const t = o.thick ?? 0.07;
    const c = { color: o.color, uvScale: o.uvScale };
    this.quad(name, [-hx, -drop, ez], [hx, -drop, ez], [hx, h, 0], [-hx, h, 0], c);
    this.quad(name, [hx, -drop, -ez], [-hx, -drop, -ez], [-hx, h, 0], [hx, h, 0], c);
    this.quad(name, [hx, -drop - t, ez], [-hx, -drop - t, ez], [-hx, h - t, 0], [hx, h - t, 0], c);
    this.quad(name, [-hx, -drop - t, -ez], [hx, -drop - t, -ez], [hx, h - t, 0], [-hx, h - t, 0], c);
    this.quad(name, [-hx, -drop - t, ez], [hx, -drop - t, ez], [hx, -drop, ez], [-hx, -drop, ez], c);
    this.quad(name, [hx, -drop - t, -ez], [-hx, -drop - t, -ez], [-hx, -drop, -ez], [hx, -drop, -ez], c);
    for (const s of [1, -1]) {
      const X = s * hx;
      const f = (p: V3[]) => (s > 0 ? p : [p[1], p[0], p[3], p[2]]) as [V3, V3, V3, V3];
      this.quad(name, ...f([[X, -drop - t, ez], [X, h - t, 0], [X, h, 0], [X, -drop, ez]]), c);
      this.quad(name, ...f([[X, h - t, 0], [X, -drop - t, -ez], [X, -drop, -ez], [X, h, 0]]), c);
    }
    if (o.end) {
      const ex = w / 2;
      const e = { color: o.endColor };
      this.triangle(o.end, [ex, 0, hz], [ex, 0, -hz], [ex, h - t, 0], e);
      this.triangle(o.end, [-ex, 0, -hz], [-ex, 0, hz], [-ex, h - t, 0], e);
    }
    return this.pop();
  }

  /** Hip roof (four slopes). Eaves at y, apex/ridge at y + h. */
  hip(name: MatName, x: number, y: number, z: number, w: number, h: number, d: number, o: PrimOpts & { over?: number } = {}): this {
    this.push(x, y, z, o.rotY ?? 0);
    const ov = o.over ?? 0.35;
    const hx = w / 2 + ov, hz = d / 2 + ov;
    const r = Math.max(0, Math.abs(hx) - hz);
    const rz = Math.max(0, hz - hx);
    const c = { color: o.color, uvScale: o.uvScale };
    if (hx >= hz) {
      this.quad(name, [-hx, 0, hz], [hx, 0, hz], [r, h, 0], [-r, h, 0], c);
      this.quad(name, [hx, 0, -hz], [-hx, 0, -hz], [-r, h, 0], [r, h, 0], c);
      this.triangle(name, [hx, 0, hz], [hx, 0, -hz], [r, h, 0], c);
      this.triangle(name, [-hx, 0, -hz], [-hx, 0, hz], [-r, h, 0], c);
    } else {
      this.quad(name, [hx, 0, hz], [hx, 0, -hz], [0, h, -rz], [0, h, rz], c);
      this.quad(name, [-hx, 0, -hz], [-hx, 0, hz], [0, h, rz], [0, h, -rz], c);
      this.triangle(name, [-hx, 0, hz], [hx, 0, hz], [0, h, rz], c);
      this.triangle(name, [hx, 0, -hz], [-hx, 0, -hz], [0, h, -rz], c);
    }
    this.quad(name, [-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], c);
    return this.pop();
  }

  /** Cylinder / cone frustum standing on (x, y, z). */
  cyl(name: MatName, x: number, y: number, z: number, r0: number, r1: number, h: number, seg = 10, o: PrimOpts & { caps?: boolean; bottomCap?: boolean } = {}): this {
    const B = this.bucket(name);
    B.reserve((seg + 1) * 2 + (seg + 2) * 2, seg * 12);
    nm.getNormalMatrix(this.m);
    this.tint(o.color);
    const sl = (r0 - r1) / (h || 1);
    const base = B.nv;
    const circ = Math.PI * (r0 + r1);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2 + (o.rotY ?? 0);
      const c = Math.cos(a), s = Math.sin(a);
      this.vert(B, x + c * r0, y, z + s * r0, c, sl, s, (i / seg) * circ, 0);
      this.vert(B, x + c * r1, y + h, z + s * r1, c, sl, s, (i / seg) * circ, h);
    }
    for (let i = 0; i < seg; i++) {
      const k = base + i * 2;
      if (r0 !== 0) this.tri(B, k, k + 1, k + 2);
      if (r1 !== 0) this.tri(B, k + 2, k + 1, k + 3);
    }
    const cap = (cy: number, r: number, up: number) => {
      const c0 = this.vert(B, x, cy, z, 0, up, 0, 0, 0);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2 + (o.rotY ?? 0);
        this.vert(B, x + Math.cos(a) * r, cy, z + Math.sin(a) * r, 0, up, 0, Math.cos(a) * r, Math.sin(a) * r);
      }
      for (let i = 1; i <= seg; i++) up > 0 ? this.tri(B, c0, c0 + i + 1, c0 + i) : this.tri(B, c0, c0 + i, c0 + i + 1);
    };
    if (o.caps !== false && r1 > 0.001) cap(y + h, r1, 1);
    if (o.bottomCap) cap(y, r0, -1);
    return this;
  }

  /** Cylinder between two arbitrary points. */
  tube(name: MatName, a: V3, b: V3, r: number, seg = 6, o: PrimOpts & { r1?: number; caps?: boolean } = {}): this {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    if (len < 1e-5) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len));
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1)));
    this.cyl(name, 0, 0, 0, r, o.r1 ?? r, len, seg, { ...o, caps: o.caps ?? false });
    return this.pop();
  }

  /** Ellipsoid centred at (x, y, z). */
  sphere(name: MatName, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, seg = 12, o: PrimOpts & { half?: boolean } = {}): this {
    const rows = Math.max(3, Math.round(seg * (o.half ? 0.25 : 0.5)));
    const B = this.bucket(name);
    B.reserve((rows + 1) * (seg + 1), rows * seg * 6);
    nm.getNormalMatrix(this.m);
    this.tint(o.color);
    const base = B.nv;
    const max = o.half ? Math.PI / 2 : Math.PI;
    for (let j = 0; j <= rows; j++) {
      const p = (j / rows) * max;
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        const nx = Math.sin(p) * Math.cos(t), ny = Math.cos(p), nz = Math.sin(p) * Math.sin(t);
        this.vert(B, x + nx * rx, y + ny * ry, z + nz * rz, nx / rx, ny / ry, nz / rz, (i / seg) * Math.PI * 2 * rx, (1 - j / rows) * Math.PI * ry);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i;
      const b = a + seg + 1;
      // Each pole is a single point. Keep both triangles at the equator of a dome.
      if (j > 0) this.tri(B, a, a + 1, b);
      if (o.half || j < rows - 1) this.tri(B, b, a + 1, b + 1);
    }
    return this;
  }

  /** Surface of revolution around local Y at (x, y, z). `profile` is [radius, height][] from bottom to top. */
  lathe(name: MatName, x: number, y: number, z: number, profile: [number, number][], seg = 14, o: PrimOpts = {}): this {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    return this.add(name, g, new THREE.Matrix4().makeRotationY(o.rotY ?? 0).setPosition(x, y, z), o);
  }

  /** Horizontal polygon. `y` may be a height function of the (local) x, z. UVs are planar metres. */
  poly(name: MatName, ring: [number, number][], y: number | ((x: number, z: number) => number), o: PrimOpts & { holes?: [number, number][][]; down?: boolean } = {}): this {
    const holes = (o.holes ?? []).map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
    const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
    const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
    const all = contour.concat(...holes);
    const B = this.bucket(name);
    B.reserve(all.length, faces.length * 3);
    nm.getNormalMatrix(this.m);
    this.tint(o.color);
    const s = o.uvScale ?? 1;
    const base = B.nv;
    for (const p of all) this.vert(B, p.x, typeof y === 'number' ? y : y(p.x, p.y), p.y, 0, o.down ? -1 : 1, 0, p.x * s, p.y * s);
    for (const [a, b, c] of faces) {
      const A = all[a], Q = all[b], C = all[c];
      const area = (Q.x - A.x) * (C.y - A.y) - (Q.y - A.y) * (C.x - A.x);
      if (area < 0 !== !!o.down) this.tri(B, base + a, base + b, base + c);
      else this.tri(B, base + a, base + c, base + b);
    }
    return this;
  }

  /** Vertical walls around a closed ring, facing outwards. */
  walls(name: MatName, ring: [number, number][], y0: number | ((x: number, z: number) => number), y1: number | ((x: number, z: number) => number), o: PrimOpts & { inward?: boolean; open?: boolean } = {}): this {
    let area = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    const flip = area > 0 !== !!o.inward;
    const f = (y: typeof y0, p: [number, number]) => (typeof y === 'number' ? y : y(p[0], p[1]));
    let u = 0;
    const n = o.open ? ring.length - 1 : ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-4) continue;
      const [p, q] = flip ? [b, a] : [a, b];
      this.quad(name, [p[0], f(y0, p), p[1]], [q[0], f(y0, q), q[1]], [q[0], f(y1, q), q[1]], [p[0], f(y1, p), p[1]], { ...o, uvOffset: [u, 0] });
      u += l;
    }
    return this;
  }

  /** Bakes any BufferGeometry (indexed or not) into the batch. */
  add(name: MatName, geo: THREE.BufferGeometry, matrix?: THREE.Matrix4, o: PrimOpts = {}): this {
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    const t = geo.getAttribute('uv');
    const c = geo.getAttribute('color');
    const idx = geo.getIndex();
    const B = this.bucket(name);
    B.reserve(p.count, idx ? idx.count : p.count);
    if (matrix) {
      this.stack.push(this.m.clone());
      this.m.multiply(matrix);
    }
    nm.getNormalMatrix(this.m);
    const flip = this.m.determinant() < 0;
    this.tint(o.color);
    const [r, g, b] = [this.r, this.g, this.b];
    const s = o.uvScale ?? 1;
    const base = B.nv;
    for (let i = 0; i < p.count; i++) {
      if (c) {
        this.r = r * c.getX(i);
        this.g = g * c.getY(i);
        this.b = b * c.getZ(i);
      }
      this.vert(B, p.getX(i), p.getY(i), p.getZ(i), n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0, t ? t.getX(i) * s : 0, t ? t.getY(i) * s : 0);
    }
    const cnt = idx ? idx.count : p.count;
    for (let i = 0; i < cnt; i += 3) {
      const a = idx ? idx.getX(i) : i, d = idx ? idx.getX(i + 1) : i + 1, e = idx ? idx.getX(i + 2) : i + 2;
      if (flip) this.tri(B, base + a, base + e, base + d);
      else this.tri(B, base + a, base + d, base + e);
    }
    if (matrix) this.pop();
    return this;
  }

  /**
   * Geometry by material across every chunk, for props that will be instanced or stamped into another batcher.
   * `merge` bakes the palette and returns everything flat as one entry.
   */
  geometries(merge = false): Map<MatName, THREE.BufferGeometry> {
    const out = new Map<MatName, THREE.BufferGeometry>();
    const flat: SoupPart[] = [];
    for (const [k, soup] of this.buckets) {
      const name = k.split('|')[1] as MatName, tint = flatColor(name);
      if (merge && tint) flat.push({ soup, tint });
      else out.set(name, packGeometry([{ soup }], !tint));
    }
    if (flat.length) out.set('flat', packGeometry(flat, false));
    return out;
  }

  /** Creates the meshes, named `chunk|material`. The batcher can be discarded afterwards. */
  build(o: { cast?: boolean | ((m: MatName) => boolean); receive?: boolean; directional?: boolean } = {}): THREE.Group {
    const group = new THREE.Group();
    const add = (chunk: string, name: MatName, parts: SoupPart[], cast: boolean) => {
      const mesh = new SlicedMesh(prepare(packGeometry(parts, name !== 'flat'), o.directional && name === 'flat'), mat(name));
      mesh.name = `${chunk}|${name}`;
      mesh.castShadow = cast;
      mesh.receiveShadow = o.receive ?? true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    };
    // Per chunk: flat surfaces that cast a shadow, and those that do not.
    const flat = new Map<string, [SoupPart[], SoupPart[]]>();
    for (const [k, soup] of this.buckets) {
      if (!soup.ni) continue;
      const [chunk, name] = k.split('|') as [string, MatName];
      const cast = typeof o.cast === 'function' ? o.cast(name) : (o.cast ?? true);
      const tint = flatColor(name);
      if (!tint) {
        add(chunk, name, [{ soup }], cast);
        continue;
      }
      let f = flat.get(chunk);
      if (!f) flat.set(chunk, (f = [[], []]));
      f[cast ? 0 : 1].push({ soup, tint });
    }
    for (const [chunk, [casting, plain]] of flat) {
      if (casting.length) add(chunk, 'flat', casting, true);
      if (plain.length) add(chunk, 'flat', plain, false);
    }
    this.buckets.clear();
    this.recent.clear();
    return group;
  }
}
