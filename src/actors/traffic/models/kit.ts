/**
 * Mesh builder for traffic: everything about a vehicle goes into ONE geometry with per-vertex material data, so a whole
 * fleet of one kind is a single instanced draw call. See ../material.ts for the shader that reads these attributes.
 */
import * as THREE from 'three';
import { EGG_Y, egg } from '../../../gfx/face';

export type V3 = [number, number, number];

/**
 * Where the final colour comes from: the vertex colour alone, or multiplied by one of the instance's colours. A face is skin
 * with the features of gfx/face.ts painted on it, see `face()`.
 */
export const SLOT = { none: 0, paint: 1, paint2: 2, shirt: 3, helmet: 4, pants: 5, skin: 6, shirt2: 7, face: 8 } as const;
export const GLOW = { none: 0, head: 1, tail: 2, left: 3, right: 4, cabin: 5 } as const;
/** How a vertex moves. Pivots are given to rig(). */
export const RIG = {
  none: 0,
  /** Rolling wheel. */
  wheel: 1,
  /** Rolling and steering: raked fork (bikes) or upright kingpin (cars). */
  forkWheel: 2,
  fork: 3,
  carWheel: 4,
  fan: 5,
  balloon: 6,
  /** Pedalling legs, authored hanging straight down from the hip / knee / ankle at the origin. */
  thighL: 7, thighR: 8, shinL: 9, shinR: 10, footL: 11, footR: 12,
  crank: 13,
  /** Shaken fist. */
  fist: 14,
} as const;

export interface Surf {
  color?: number;
  rough?: number;
  metal?: number;
  slot?: number;
  glow?: number;
}

/** Common finishes. */
export const S = {
  paint: { slot: SLOT.paint, rough: 0.24, metal: 0.05 },
  paint2: { slot: SLOT.paint2, rough: 0.3, metal: 0.02 },
  plastic: { color: 0x1b1c1f, rough: 0.55 },
  grey: { color: 0x55595f, rough: 0.6 },
  rubber: { color: 0x17171a, rough: 0.92 },
  tread: { color: 0x202022, rough: 0.97 },
  chrome: { color: 0xdfe3e8, rough: 0.13, metal: 1 },
  steel: { color: 0xa8adb4, rough: 0.34, metal: 0.95 },
  alloy: { color: 0xb9bdc3, rough: 0.42, metal: 0.85 },
  engine: { color: 0x6b6f76, rough: 0.46, metal: 0.8 },
  dark: { color: 0x2d2f34, rough: 0.5, metal: 0.6 },
  seat: { color: 0x1d1b1c, rough: 0.58 },
  glass: { color: 0x0c1216, rough: 0.05 },
  rust: { color: 0x7a4226, rough: 0.9, metal: 0.25 },
  wood: { color: 0x9a6c3f, rough: 0.82 },
  woodDark: { color: 0x6d4726, rough: 0.86 },
  headlight: { color: 0xf4f1e6, rough: 0.08, glow: GLOW.head },
  taillight: { color: 0xb31212, rough: 0.16, glow: GLOW.tail },
  blinkL: { color: 0xf08a1c, rough: 0.2, glow: GLOW.left },
  blinkR: { color: 0xf08a1c, rough: 0.2, glow: GLOW.right },
  plate: { color: 0xeeeee8, rough: 0.5 },
  shirt: { slot: SLOT.shirt, rough: 0.9 },
  shirt2: { slot: SLOT.shirt2, rough: 0.9 },
  pants: { slot: SLOT.pants, rough: 0.93 },
  skin: { slot: SLOT.skin, rough: 0.6 },
  helmet: { slot: SLOT.helmet, rough: 0.2 },
  hair: { color: 0x15100e, rough: 0.7 },
} satisfies Record<string, Surf>;

/** Slice of the index buffer holding one optional part (0 = the core model). */
export interface Range {
  part: number;
  start: number;
  count: number;
}

export interface SweepOpts {
  seg?: number;
  /** Direction of the second radius. Without it the frame is transported along the path. */
  up?: V3;
  cap0?: 'round' | 'flat' | 'open';
  cap1?: 'round' | 'flat' | 'open';
  /** Superellipse exponent: 2 = ellipse, 4 = rounded rectangle. */
  pow?: number;
}

const tmp = new THREE.Vector3();
const col = new THREE.Color();

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3, fallback: V3 = [0, 1, 0]): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : fallback;
};
export const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Kit {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private mat: number[] = [];
  private rigs: number[] = [];
  private idx: number[] = [];
  private m = new THREE.Matrix4();
  private nm = new THREE.Matrix3();
  private stack: THREE.Matrix4[] = [];
  private flip = false;
  private rgb: V3 = [1, 1, 1];
  private surf = [0.5, 0, 0, 0];
  private rigNow = [0, 0, 0, 0];
  private partNow = 0;

  /** `near` = full detail; otherwise the distant version with coarser curves and no trinkets. */
  constructor(readonly near = true) {}

  get triangles() {
    return this.idx.length / 3;
  }

  seg(n: number, min = 5) {
    return Math.max(min, Math.round(n * (this.near ? 0.8 : 0.4)));
  }

  /** Distant version of a control-point list: every other point, ends kept. */
  private thin<T>(list: T[]): T[] {
    return this.near || list.length < 5 ? list : list.filter((_, i) => i % 2 === 0 || i === list.length - 1);
  }

  use(s: Surf): this {
    col.set(s.color ?? 0xffffff);
    this.rgb = [col.r, col.g, col.b];
    this.surf = [s.rough ?? 0.5, s.metal ?? 0, (s.slot ?? 0) / 255, (s.glow ?? 0) / 255];
    return this;
  }

  /** Following geometry only shows on vehicles that carry this part (0 = always). */
  part(p: number): this {
    this.partNow = p;
    this.rigNow[0] = (this.rigNow[0] % 32) + p * 32;
    return this;
  }

  /** Following geometry moves around the pivot (model space). */
  rig(type: number, x = 0, y = 0, z = 0): this {
    this.rigNow = [type + this.partNow * 32, x, y, z];
    return this;
  }

  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): this {
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)));
    return this.reframe();
  }

  private reframe(): this {
    this.nm.getNormalMatrix(this.m);
    this.flip = this.m.determinant() < 0;
    return this;
  }

  pop(): this {
    this.m.copy(this.stack.pop()!);
    return this.reframe();
  }

  /** Runs `fn` for the left side (+x) and again mirrored for the right. */
  sides(fn: (side: 1 | -1) => void): this {
    for (const s of [1, -1] as const) {
      this.push(0, 0, 0, 0, 0, 0, s);
      fn(s);
      this.pop();
    }
    return this;
  }

  private vert(p: V3, n: V3): number {
    tmp.set(p[0], p[1], p[2]).applyMatrix4(this.m);
    this.pos.push(tmp.x, tmp.y, tmp.z);
    tmp.set(n[0], n[1], n[2]).applyMatrix3(this.nm).normalize();
    this.nor.push(tmp.x, tmp.y, tmp.z);
    this.col.push(this.rgb[0], this.rgb[1], this.rgb[2], 1);
    this.mat.push(this.surf[0], this.surf[1], this.surf[2], this.surf[3]);
    this.rigs.push(this.rigNow[0], this.rigNow[1], this.rigNow[2], this.rigNow[3]);
    return this.pos.length / 3 - 1;
  }

  private tri(a: number, b: number, c: number) {
    if (this.flip) this.idx.push(a, c, b);
    else this.idx.push(a, b, c);
  }

  /** Bevelled box centred at (x, y, z). Flat faces keep their normals, so the bevels read as soft edges. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, bevel = Math.min(w, h, d) * 0.14, o: { rx?: number; ry?: number; rz?: number; taper?: number } = {}): this {
    this.push(x, y, z, o.rx, o.ry, o.rz);
    // Bevels on slivers would never be seen.
    const b = this.near && Math.min(w, h, d) > 0.016 ? Math.min(bevel, w * 0.49, h * 0.49, d * 0.49) : 0;
    const half: V3 = [w / 2, h / 2, d / 2];
    const ids: number[][][] = [];
    // ids[axis][sign][corner]: four corners per face, inset by the bevel.
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      ids.push([]);
      for (const s of [-1, 1]) {
        const face: number[] = [];
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const p: V3 = [0, 0, 0], n: V3 = [0, 0, 0];
          p[a] = s * half[a];
          p[u] = i * (half[u] - b);
          p[v] = j * (half[v] - b);
          n[a] = s;
          // Taper narrows the top along x and z.
          if (o.taper !== undefined && p[1] > 0) {
            p[0] *= o.taper;
            p[2] *= o.taper;
          }
          face.push(this.vert(p, n));
        }
        ids[a].push(face);
        if (s > 0) {
          this.tri(face[0], face[1], face[2]);
          this.tri(face[0], face[2], face[3]);
        } else {
          this.tri(face[0], face[2], face[1]);
          this.tri(face[0], face[3], face[2]);
        }
      }
    }
    if (b > 0) {
      const at = (axis: number, sx: number, sy: number, sz: number) => {
        const sg = [sx, sy, sz];
        const i = sg[(axis + 1) % 3], j = sg[(axis + 2) % 3];
        return ids[axis][sg[axis] > 0 ? 1 : 0][j < 0 ? (i < 0 ? 0 : 1) : i > 0 ? 2 : 3];
      };
      const orient = (p: number, q: number, r: number, nx: number, ny: number, nz: number) => {
        const P = this.pos;
        const a: V3 = [P[p * 3], P[p * 3 + 1], P[p * 3 + 2]], e = sub([P[q * 3], P[q * 3 + 1], P[q * 3 + 2]], a), f = sub([P[r * 3], P[r * 3 + 1], P[r * 3 + 2]], a);
        tmp.set(nx, ny, nz).transformDirection(this.m);
        if (dot(cross(e, f), [tmp.x, tmp.y, tmp.z]) > 0) this.idx.push(p, q, r);
        else this.idx.push(p, r, q);
      };
      for (let a = 0; a < 3; a++) for (const i of [-1, 1]) for (const j of [-1, 1]) {
        // Edge parallel to axis a between the faces of the two other axes.
        const u = (a + 1) % 3, v = (a + 2) % 3;
        const c = (k: number): [number, number, number] => {
          const r: V3 = [0, 0, 0];
          r[a] = k; r[u] = i; r[v] = j;
          return r;
        };
        const p0 = at(u, ...c(-1)), p1 = at(u, ...c(1)), q0 = at(v, ...c(-1)), q1 = at(v, ...c(1));
        const n = c(0);
        orient(p0, p1, q1, ...n);
        orient(p0, q1, q0, ...n);
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) orient(at(0, sx, sy, sz), at(1, sx, sy, sz), at(2, sx, sy, sz), sx, sy, sz);
    }
    return this.pop();
  }

  /**
   * Surface of revolution. `profile` is [radius, position along the axis][]; walk it with increasing position for an
   * outward-facing surface. Corners sharper than `crease` stay hard.
   */
  lathe(axis: 'x' | 'y' | 'z', at: V3, profile: [number, number][], seg = 16, o: { from?: number; to?: number; crease?: number } = {}): this {
    profile = this.thin(profile);
    const n = this.seg(seg);
    const a0 = o.from ?? 0, a1 = o.to ?? Math.PI * 2;
    const full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
    const cos = Math.cos(o.crease ?? 0.7);
    const dirs = profile.slice(1).map((p, i): [number, number] => {
      const dr = p[0] - profile[i][0], da = p[1] - profile[i][1];
      const l = Math.hypot(dr, da) || 1;
      return [da / l, -dr / l];
    });
    const place = (r: number, a: number, c: number, s: number): V3 => (axis === 'x' ? [a, r * c, r * s] : axis === 'y' ? [r * s, a, r * c] : [r * c, r * s, a]);
    const ring = (j: number, nn: [number, number]) => {
      const out: number[] = [];
      for (let i = 0; i <= n; i++) {
        const f = a0 + ((a1 - a0) * (full && i === n ? 0 : i)) / n;
        const c = Math.cos(f), s = Math.sin(f);
        const p = place(profile[j][0], profile[j][1], c, s);
        out.push(full && i === n ? out[0] : this.vert([p[0] + at[0], p[1] + at[1], p[2] + at[2]], place(nn[0], nn[1], c, s)));
      }
      return out;
    };
    let prev: number[] | null = null;
    for (let j = 0; j < dirs.length; j++) {
      const smoothA = j > 0 && dirs[j][0] * dirs[j - 1][0] + dirs[j][1] * dirs[j - 1][1] > cos;
      const smoothB = j < dirs.length - 1 && dirs[j][0] * dirs[j + 1][0] + dirs[j][1] * dirs[j + 1][1] > cos;
      const a = smoothA && prev ? prev : ring(j, dirs[j]);
      const b = ring(j + 1, smoothB ? [dirs[j][0] + dirs[j + 1][0], dirs[j][1] + dirs[j + 1][1]] : dirs[j]);
      for (let i = 0; i < n; i++) {
        if (profile[j][0] > 1e-5) this.tri(a[i], a[i + 1], b[i + 1]);
        if (profile[j + 1][0] > 1e-5) this.tri(a[i], b[i + 1], b[i]);
      }
      prev = b;
    }
    return this;
  }

  /** Solid cylinder along an axis with softened rims. */
  cyl(axis: 'x' | 'y' | 'z', at: V3, r: number, len: number, seg = 14, r1 = r): this {
    const h = len / 2, e = this.near && r > 0.03 ? Math.min(r, len) * 0.12 : 0;
    const p: [number, number][] = e ? [[0, -h], [r - e, -h], [r, -h + e], [r1, h - e], [r1 - e, h], [0, h]] : [[0, -h], [r, -h], [r1, h], [0, h]];
    return this.lathe(axis, at, p, seg, { crease: 0.9 });
  }

  /** Elliptical cross-section swept along a path; radii are per point ([across, along up]). */
  sweep(path: V3[], radii: number | (number | [number, number])[], o: SweepOpts = {}): this {
    const n = this.seg(o.seg ?? 10, o.seg === 3 ? 3 : 4);
    const rad = this.thin(path.map((_, i): [number, number] => {
      const r = typeof radii === 'number' ? radii : radii[i];
      return typeof r === 'number' ? [r, r] : r;
    }));
    path = this.thin(path);
    const count = path.length;
    const tan = path.map((_, i) => unit(sub(path[Math.min(count - 1, i + 1)], path[Math.max(0, i - 1)])));
    const frames: { p: V3; s: V3; u: V3; t: V3; r: [number, number] }[] = [];
    let ref: V3 = o.up ?? (Math.abs(tan[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    for (let i = 0; i < count; i++) {
      let s = cross(ref, tan[i]);
      if (Math.hypot(...s) < 1e-3) s = frames[i - 1]?.s ?? [1, 0, 0];
      s = unit(s, [1, 0, 0]);
      const u = unit(cross(tan[i], s));
      if (!o.up) ref = u;
      frames.push({ p: path[i], s, u, t: tan[i], r: rad[i] });
    }
    // Rounded ends are extra, shrinking rings.
    const cap = (f: (typeof frames)[0], dir: number) => {
      const h = Math.min(f.r[0], f.r[1]);
      return (this.near ? [0.55, 1.1] : [0.75]).map((a) => ({
        ...f,
        p: [f.p[0] + f.t[0] * dir * h * Math.sin(a), f.p[1] + f.t[1] * dir * h * Math.sin(a), f.p[2] + f.t[2] * dir * h * Math.sin(a)] as V3,
        r: [f.r[0] - h * (1 - Math.cos(a)), f.r[1] - h * (1 - Math.cos(a))] as [number, number],
      }));
    };
    const c0 = o.cap0 ?? 'round', c1 = o.cap1 ?? 'round';
    const all = [...(c0 === 'round' ? cap(frames[0], -1).reverse() : []), ...frames, ...(c1 === 'round' ? cap(frames[count - 1], 1) : [])];
    const e = 2 / (o.pow ?? 2);
    const grid: V3[][] = all.map((f) => {
      const row: V3[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a);
        const x = Math.sign(c) * Math.abs(c) ** e * f.r[0], y = Math.sign(s) * Math.abs(s) ** e * f.r[1];
        row.push([f.p[0] + f.s[0] * x + f.u[0] * y, f.p[1] + f.s[1] * x + f.u[1] * y, f.p[2] + f.s[2] * x + f.u[2] * y]);
      }
      return row;
    });
    const rows = grid.map((row, j) => {
      const a = grid[Math.max(0, j - 1)], b = grid[Math.min(grid.length - 1, j + 1)];
      return row.map((p, i) => this.vert(p, unit(cross(sub(row[(i + 1) % n], row[(i + n - 1) % n]), sub(b[i], a[i])), unit(sub(p, all[j].p)))));
    });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      this.tri(rows[j][i], rows[j][k], rows[j + 1][k]);
      this.tri(rows[j][i], rows[j + 1][k], rows[j + 1][i]);
    }
    const close = (j: number, dir: number, kind: string) => {
      if (kind === 'open') return;
      const f = all[j];
      const nn: V3 = [f.t[0] * dir, f.t[1] * dir, f.t[2] * dir];
      const h = kind === 'round' ? Math.min(f.r[0], f.r[1]) * 0.12 : 0;
      const c = this.vert([f.p[0] + nn[0] * h, f.p[1] + nn[1] * h, f.p[2] + nn[2] * h], nn);
      const ring = kind === 'flat' ? grid[j].map((p) => this.vert(p, nn)) : rows[j];
      for (let i = 0; i < n; i++) dir > 0 ? this.tri(c, ring[i], ring[(i + 1) % n]) : this.tri(c, ring[(i + 1) % n], ring[i]);
    };
    close(0, -1, c0);
    close(all.length - 1, 1, c1);
    return this;
  }

  /** Round bar through control points, softened with a spline. */
  tube(points: V3[], r: number, o: { seg?: number; steps?: number; tension?: number; cap?: 'round' | 'flat' | 'open' } = {}): this {
    let path = points;
    if (points.length > 2) {
      const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', o.tension ?? 0.35);
      const n = Math.max(points.length - 1, Math.round((o.steps ?? (points.length - 1) * 4) * (this.near ? 0.75 : 0.6)));
      path = c.getPoints(n).map((v): V3 => [v.x, v.y, v.z]);
    }
    const cap = o.cap ?? 'flat';
    return this.sweep(path, r, { seg: o.seg ?? 7, cap0: cap, cap1: cap });
  }

  ball(x: number, y: number, z: number, rx: number, ry = rx, rz = rx, seg = 12): this {
    const n = this.seg(seg), rows = Math.max(3, Math.round(n * 0.55));
    const ids: number[][] = [];
    for (let j = 0; j <= rows; j++) {
      const p = (j / rows) * Math.PI;
      const row: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const nx = Math.sin(p) * Math.sin(a), ny = -Math.cos(p), nz = Math.sin(p) * Math.cos(a);
        row.push(this.vert([x + nx * rx, y + ny * ry, z + nz * rz], [nx / rx, ny / ry, nz / rz]));
      }
      ids.push(row);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      if (j > 0) this.tri(ids[j][i], ids[j][k], ids[j + 1][k]);
      if (j < rows - 1) this.tri(ids[j][i], ids[j + 1][k], ids[j + 1][i]);
    }
    return this;
  }

  /**
   * The egg of the portraits, `u` metres to a unit, with a face painted on it. `her` gives it lashes. Its colour says where on
   * the portrait each vertex is, and the tint of the skin goes where other surfaces keep roughness and metal.
   */
  face(x: number, y: number, z: number, u: number, her = false): this {
    const n = this.seg(16), rows = this.near ? 10 : 4, at = (j: number, i: number): V3 => {
      const a = (i / n) * Math.PI * 2, p = (j / rows) * Math.PI, r = egg(a, p);
      return [Math.sin(p) * Math.sin(a) * r, Math.cos(p) * r, Math.sin(p) * Math.cos(a) * r];
    };
    const { surf, rgb } = this, ids: number[][] = [];
    this.surf = [rgb[0], rgb[1], SLOT.face / 255, 0];
    for (let j = 0; j <= rows; j++) ids.push(Array.from({ length: n }, (_, i) => {
      const q = at(j, i);
      // The back of the head is off the drawing.
      this.rgb = [(q[0] / 200 + 0.5 + (her ? 1 : 0)) / 2, q[2] < -1 ? 0 : (q[1] + EGG_Y) / 200 + 0.5, rgb[2]];
      return this.vert([x + q[0] * u, y + q[1] * u, z + q[2] * u], [q[0] / 49, q[1] / 60, q[2] / 46]);
    }));
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      if (j > 0) this.tri(ids[j][i], ids[j + 1][k], ids[j][k]);
      if (j < rows - 1) this.tri(ids[j][i], ids[j + 1][i], ids[j + 1][k]);
    }
    this.surf = surf;
    this.rgb = rgb;
    return this;
  }

  /** Smooth parametric patch; the visible side is d/du x d/dv. */
  patch(f: (u: number, v: number) => V3, nu: number, nv: number, o: { double?: boolean } = {}): this {
    const U = this.near ? nu : Math.max(1, Math.round(nu / 2)), W = this.near ? nv : Math.max(1, Math.round(nv / 2));
    for (const side of o.double ? [1, -1] : [1]) {
      const ids: number[][] = [];
      for (let j = 0; j <= W; j++) {
        const row: number[] = [];
        for (let i = 0; i <= U; i++) {
          const u = i / U, v = j / W, e = 1e-3;
          const n = unit(cross(sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)))));
          row.push(this.vert(f(u, v), [n[0] * side, n[1] * side, n[2] * side]));
        }
        ids.push(row);
      }
      for (let j = 0; j < W; j++) for (let i = 0; i < U; i++) {
        const [a, b, c, d] = [ids[j][i], ids[j][i + 1], ids[j + 1][i + 1], ids[j + 1][i]];
        if (side > 0) {
          this.tri(a, b, c);
          this.tri(a, c, d);
        } else {
          this.tri(a, c, b);
          this.tri(a, d, c);
        }
      }
    }
    return this;
  }

  /** Grid of points with hard edges wherever neighbouring faces meet at more than `crease` radians. Visible side: along i x along j. */
  shell(P: V3[][], crease = 0.55): this {
    const nj = P.length - 1, ni = P[0].length - 1;
    const face = (j: number, i: number): V3 | null => (j < 0 || i < 0 || j >= nj || i >= ni ? null : cross(sub(P[j + 1][i + 1], P[j][i]), sub(P[j + 1][i], P[j][i + 1])));
    const cos = Math.cos(crease);
    const cache = new Map<string, number>();
    const corner = (j: number, i: number, fn: V3) => {
      const n: V3 = [0, 0, 0];
      for (const [dj, di] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
        const o = face(j + dj, i + di);
        if (o && dot(unit(o), fn) > cos) for (let k = 0; k < 3; k++) n[k] += o[k];
      }
      const u = unit(n, fn);
      const key = `${j},${i},${u.map((q) => Math.round(q * 40)).join()}`;
      let id = cache.get(key);
      if (id === undefined) cache.set(key, (id = this.vert(P[j][i], u)));
      return id;
    };
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      const f = face(j, i)!;
      if (Math.hypot(...f) < 1e-9) continue;
      const fn = unit(f);
      const a = corner(j, i, fn), b = corner(j, i + 1, fn), c = corner(j + 1, i + 1, fn), d = corner(j + 1, i, fn);
      this.tri(a, b, c);
      this.tri(a, c, d);
    }
    return this;
  }

  /** Flat polygon (x, y plane, facing +z) extruded backwards by `depth` with a small bevel. */
  plate(outline: [number, number][], depth: number, o: { holes?: [number, number][][]; bevel?: number } = {}): this {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const h of o.holes ?? []) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
    const b = this.near ? (o.bevel ?? depth * 0.2) : 0;
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-4, depth - 2 * b), bevelEnabled: b > 0, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: 1, curveSegments: 4 });
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    this.push(0, 0, -(depth - b));
    const base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) this.vert([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)]);
    for (let i = 0; i < p.count; i += 3) this.tri(base + i, base + i + 1, base + i + 2);
    g.dispose();
    return this.pop();
  }

  /** Thin polygon laid on a curved surface: `map` turns outline coordinates into model space, `out` tells which side is visible. */
  decal(outline: [number, number][], map: (a: number, b: number) => V3, out: V3): this {
    const faces = THREE.ShapeUtils.triangulateShape(outline.map(([a, b]) => new THREE.Vector2(a, b)), []);
    const ids = outline.map(([a, b]) => {
      const e = 0.01;
      const n = unit(cross(sub(map(a + e, b), map(a - e, b)), sub(map(a, b + e), map(a, b - e))), out);
      const s = dot(n, out) < 0 ? -1 : 1;
      return this.vert(map(a, b), [n[0] * s, n[1] * s, n[2] * s]);
    });
    for (const [a, b, c] of faces) {
      const [p, q, r] = [a, b, c].map((i) => map(...outline[i]));
      if (dot(cross(sub(q, p), sub(r, p)), out) > 0) this.tri(ids[a], ids[b], ids[c]);
      else this.tri(ids[a], ids[c], ids[b]);
    }
    return this;
  }

  /**
   * Bakes ambient occlusion into the colour alpha and returns the finished geometry. Triangles are sorted so that each of
   * the `extras` parts is one index range (see ranges()); everything else forms the core range.
   */
  finish(cell = 0.05, extras: readonly number[] = []): THREE.BufferGeometry {
    this.occlude(cell);
    const g = new THREE.BufferGeometry();
    const buckets = new Map<number, number[]>([0, ...extras].map((p) => [p, []]));
    for (let f = 0; f < this.idx.length; f += 3) {
      const b = buckets.get(Math.floor(this.rigs[this.idx[f] * 4] / 32)) ?? buckets.get(0)!;
      b.push(this.idx[f], this.idx[f + 1], this.idx[f + 2]);
    }
    const index = this.pos.length / 3 < 65536 ? new Uint16Array(this.idx.length) : new Uint32Array(this.idx.length);
    const ranges: Range[] = [];
    let start = 0;
    for (const [part, list] of buckets) {
      if (!list.length) continue;
      index.set(list, start);
      ranges.push({ part, start, count: list.length });
      start += list.length;
    }
    g.userData.ranges = ranges;
    const col = new Uint16Array(this.col.length), mat = new Uint8Array(this.mat.length);
    for (let i = 0; i < col.length; i++) {
      col[i] = Math.min(1, this.col[i]) * 65535 + 0.5;
      mat[i] = this.mat[i] * 255 + 0.5;
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, true));
    g.setAttribute('aRig', new THREE.BufferAttribute(new Float32Array(this.rigs), 4));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    return g;
  }

  /** Voxelises the model and marches a few rays per vertex: cheap, and it grounds every overlapping part. */
  private occlude(cell: number) {
    const P = this.pos, N = this.nor, R = this.rigs;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i++) {
      lo[i % 3] = Math.min(lo[i % 3], P[i]);
      hi[i % 3] = Math.max(hi[i % 3], P[i]);
    }
    const [nx0, ny0, nz0] = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 1);
    const solid = new Uint8Array(nx0 * ny0 * nz0);
    /** Cell index, or -1 outside the model's box. */
    const key = (x: number, y: number, z: number) => {
      const i = Math.floor((x - lo[0]) / cell), j = Math.floor((y - lo[1]) / cell), k = Math.floor((z - lo[2]) / cell);
      return i < 0 || j < 0 || k < 0 || i >= nx0 || j >= ny0 || k >= nz0 ? -1 : (i * ny0 + j) * nz0 + k;
    };
    const skip = (i: number) => {
      const t = R[i * 4] % 32;
      return t >= RIG.thighL && t <= RIG.footR;
    };
    for (let f = 0; f < this.idx.length; f += 3) {
      const [a, b, c] = [this.idx[f], this.idx[f + 1], this.idx[f + 2]];
      // Optional cargo must not leave a shadow on vehicles that do not carry it.
      if (R[a * 4] >= 64 || skip(a)) continue;
      const ab = Math.hypot(P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]);
      const ac = Math.hypot(P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]);
      const n = Math.max(1, Math.ceil(Math.max(ab, ac) / cell));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n, v = j / n, w = 1 - u - v;
        solid[key(P[a * 3] * w + P[b * 3] * u + P[c * 3] * v, P[a * 3 + 1] * w + P[b * 3 + 1] * u + P[c * 3 + 1] * v, P[a * 3 + 2] * w + P[b * 3 + 2] * u + P[c * 3 + 2] * v)] = 1;
      }
    }
    const rays: V3[] = [];
    const count = this.near ? 16 : 10;
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count, r = Math.sqrt(1 - y * y), a = i * 2.39996;
      rays.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    const steps = this.near ? 5 : 4;
    for (let i = 0; i < P.length / 3; i++) {
      if (skip(i)) continue;
      const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
      const x = P[i * 3] + nx * cell * 1.3, y = P[i * 3 + 1] + ny * cell * 1.3, z = P[i * 3 + 2] + nz * cell * 1.3;
      let open = 0, sum = 0;
      for (const [rx, ry, rz] of rays) {
        const w = rx * nx + ry * ny + rz * nz;
        if (w < 0.1) continue;
        sum += w;
        let light = 1;
        for (let k = 1; k <= steps; k++) {
          const d = k * cell * 1.6;
          const at = key(x + rx * d, y + ry * d, z + rz * d);
          if (at >= 0 && solid[at]) {
            light = (k - 1) / steps;
            break;
          }
          if (y + ry * d < 0) {
            light = 0.35 + (0.5 * k) / steps;
            break;
          }
        }
        open += w * light;
      }
      this.col[i * 4 + 3] = sum > 0 ? Math.min(1, 0.22 + 0.86 * (open / sum)) : 1;
    }
  }
}
