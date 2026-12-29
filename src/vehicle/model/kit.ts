/**
 * Hard-surface modelling kit. Every primitive writes rest-pose vertices (model space) carrying their own surface
 * parameters and bone weights, so a whole motocar collapses into a handful of skinned meshes.
 */
import * as THREE from 'three';
import type { Loadout } from '../contracts';

export type V3 = readonly [number, number, number];
export type P2 = readonly [number, number];

/** Which merged mesh a primitive lands in. The roof comes off for tall loads, and the lashing gear leaves its place to go over them. */
export type Layer = 'solid' | 'paint' | 'glass' | 'roof' | 'gear';
export const LAYERS: readonly Layer[] = ['solid', 'paint', 'glass', 'roof', 'gear'];

/**
 * What a surface is made of. The shader draws prints from the atlas, twists strands (see `Kit.laid`) and lets wood rot instead of
 * rust; UVD marks authored UVs (metres). `face` paints the features of the portrait. `strand` and `webbing` are too thin for full outlines, which would leave nothing but ink.
 */
export const D = { fine: 0, brushed: 1, cast: 2, wood: 3, chequer: 4, weave: 5, leather: 6, rope: 7, atlas: 16, strand: 17, webbing: 18, face: 20 } as const;
export const UVD = 8;

export const GLOW = { none: 0, head: 1, tail: 2, reverse: 3, indL: 4, indR: 5, ledA: 6, ledB: 7, heat: 8, guarana: 9, dial: 10, spot: 11 } as const;
export const SOFT = { none: 0, hang: 1, flag: 2, cone: 3, curtain: 4, hair: 5, thrown: 6 } as const;

export interface Surf {
  /** Roughness, which the flat look ignores, and metalness. */
  r: number;
  m: number;
  /** Kind of surface, see D. */
  d: number;
  /** Default sRGB colour. */
  c: number;
  /** 0..1 rust on metals, bleaching on everything else. */
  w?: number;
}

export const S = {
  chrome: { r: 0.06, m: 1, d: D.fine, c: 0xe6eaee },
  polished: { r: 0.2, m: 1, d: D.brushed, c: 0xced2d6 },
  steel: { r: 0.36, m: 1, d: D.brushed, c: 0xa3a8ae },
  alu: { r: 0.44, m: 1, d: D.cast, c: 0xb4b7ba },
  darkSteel: { r: 0.42, m: 1, d: D.brushed, c: 0x5b5f66 },
  gold: { r: 0.22, m: 1, d: D.brushed, c: 0xe9b04a },
  frame: { r: 0.38, m: 0, d: D.cast, c: 0x1d1f23 },
  coat: { r: 0.32, m: 0, d: D.fine, c: 0xffffff },
  gloss: { r: 0.2, m: 0, d: D.fine, c: 0x131416 },
  plastic: { r: 0.55, m: 0, d: D.leather, c: 0x202226 },
  rubber: { r: 0.86, m: 0, d: D.cast, c: 0x1b1b1d },
  tyre: { r: 0.88, m: 0, d: D.cast, c: 0x18181a },
  wood: { r: 0.78, m: 0, d: D.wood, c: 0xa97f52 },
  chequer: { r: 0.42, m: 0.9, d: D.chequer, c: 0x9da2a7 },
  leather: { r: 0.5, m: 0, d: D.leather, c: 0x1c1a1b },
  cloth: { r: 0.9, m: 0, d: D.weave, c: 0xffffff },
  rope: { r: 0.95, m: 0, d: D.rope + UVD, c: 0xc8a86a },
  sisal: { r: 0.95, m: 0, d: D.strand, c: 0xe2c07c, w: 0.2 },
  cable: { r: 0.3, m: 1, d: D.strand, c: 0xd4d9de },
  webbing: { r: 0.9, m: 0, d: D.webbing, c: 0xff8a12 },
  skin: { r: 0.55, m: 0, d: D.fine, c: 0x9a5a34 },
  face: { r: 0.55, m: 0, d: D.face, c: 0x9a5a34 },
  lens: { r: 0.12, m: 0, d: D.fine, c: 0xffffff },
  decal: { r: 0.5, m: 0, d: D.atlas, c: 0xffffff },
} as const satisfies Record<string, Surf>;

export interface Chunk {
  n: number;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  col: Uint16Array;
  mat: Uint8Array;
  fx: Uint8Array;
  si: Uint8Array;
  sw: Uint8Array;
  idx: Uint32Array;
}

class Soup {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  mat: number[] = [];
  fx: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  idx: number[] = [];
  get n() {
    return this.pos.length / 3;
  }
  freeze(): Chunk {
    return {
      n: this.n, pos: Float32Array.from(this.pos), nor: Float32Array.from(this.nor), uv: Float32Array.from(this.uv), col: Uint16Array.from(this.col),
      mat: Uint8Array.from(this.mat), fx: Uint8Array.from(this.fx), si: Uint8Array.from(this.si), sw: Uint8Array.from(this.sw), idx: Uint32Array.from(this.idx),
    };
  }
}

/** Second bone and its weight for a rest-pose point: [boneA, boneB, weightOfB]. */
export type SkinFn = (p: THREE.Vector3) => readonly [number, number, number];
/** Maps a rest-pose point and the primitive's metric UV to texture coordinates. */
export type UvFn = (p: THREE.Vector3, u: number, v: number) => readonly [number, number];

export interface Frame {
  c: THREE.Vector3;
  u: THREE.Vector3;
  v: THREE.Vector3;
  s?: number;
}

/** A bolt-on assembly: rebuilt only when its key changes. */
export interface Part {
  id: string;
  /** Too small or too hidden to matter in the shadow map. */
  noShadow?: boolean;
  key(l: Loadout): string;
  build(k: Kit, l: Loadout): void;
}

interface ProfileSeg {
  a: P2;
  b: P2;
  na: P2;
  nb: P2;
  l0: number;
  l1: number;
}

/** Splits a profile into segments whose normals are shared across soft corners and split at hard ones. */
function profileSegs(pts: readonly P2[], closed: boolean, crease: number): ProfileSeg[] {
  const segs: { a: P2; b: P2; n: P2; l: number }[] = [];
  const count = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > 1e-6) segs.push({ a, b, n: [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], l });
  }
  const cos = Math.cos(crease);
  const join = (p: P2, q: P2 | undefined): P2 => {
    if (!q || p[0] * q[0] + p[1] * q[1] < cos) return p;
    const x = p[0] + q[0], y = p[1] + q[1], l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  let len = 0;
  return segs.map((s, i) => {
    const prev = i > 0 ? segs[i - 1] : closed ? segs[segs.length - 1] : undefined;
    const next = i < segs.length - 1 ? segs[i + 1] : closed ? segs[0] : undefined;
    const l0 = len;
    len += s.l;
    return { a: s.a, b: s.b, na: join(s.n, prev?.n), nb: join(s.n, next?.n), l0, l1: len };
  });
}

const area2 = (r: readonly P2[]) => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a;
};

/** Moves every corner of a ring into the material by `d` (mitred). */
function inset(r: readonly P2[], d: number): P2[] {
  const n = r.length;
  return r.map((p, i) => {
    const a = r[(i + n - 1) % n], b = r[(i + 1) % n];
    const l0 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l1 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
    const n0x = (p[1] - a[1]) / l0, n0y = -(p[0] - a[0]) / l0, n1x = (b[1] - p[1]) / l1, n1y = -(b[0] - p[0]) / l1;
    const k = d / Math.max(0.35, 1 + n0x * n1x + n0y * n1y);
    return [p[0] - (n0x + n1x) * k, p[1] - (n0y + n1y) * k];
  });
}

/** Segments worth spending on a curve of radius r (metres): nobody counts the facets of a bolt. */
const cap = (n: number, r: number) => Math.min(n, r < 0.004 ? 4 : r < 0.008 ? 5 : r < 0.013 ? 6 : r < 0.024 ? 8 : r < 0.04 ? 11 : r < 0.06 ? 14 : r < 0.09 ? 18 : r < 0.14 ? 22 : 40);

export const rrect = (w: number, h: number, r: number, seg = 3, cx = 0, cy = 0): P2[] => {
  const out: P2[] = [];
  const R = Math.min(r, w / 2, h / 2);
  for (let q = 0; q < 4; q++) {
    const sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1;
    for (let i = 0; i <= seg; i++) {
      const a = (q + i / seg) * Math.PI / 2;
      out.push([cx + sx * (w / 2 - R) + Math.cos(a) * R, cy + sy * (h / 2 - R) + Math.sin(a) * R]);
    }
  }
  return out;
};

export const circle = (r: number, n: number, cx = 0, cy = 0, a0 = 0): P2[] =>
  Array.from({ length: n }, (_, i) => [cx + Math.cos(a0 + (i / n) * Math.PI * 2) * r, cy + Math.sin(a0 + (i / n) * Math.PI * 2) * r] as P2);

/** Convex outline around a set of discs [x, y, radius]: brackets, levers, crankcases. */
export function hull(discs: readonly (readonly [number, number, number])[], seg = 12): P2[] {
  const pts: P2[] = discs.flatMap(([x, y, r]) => (r > 0 ? circle(r, cap(seg, r), x, y, Math.PI / cap(seg, r)) : [[x, y] as P2]));
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]) => {
    const h: P2[] = [];
    for (const p of list) {
      while (h.length > 1) {
        const a = h[h.length - 2], b = h[h.length - 1];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break;
        h.pop();
      }
      h.push(p);
    }
    h.pop();
    return h;
  };
  return [...half(pts), ...half(pts.slice().reverse())];
}

export const vec = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

/** Straight runs joined by bends, the way real tubes are formed. */
export function fillet(pts: readonly V3[], radius: number, loop = false, step = 0.42): THREE.Vector3[] {
  const v = pts.map(vec), n = v.length, out: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    if (!loop && (i === 0 || i === n - 1)) {
      out.push(v[i]);
      continue;
    }
    const p = v[i], d0 = v[(i + n - 1) % n].clone().sub(p), d1 = v[(i + 1) % n].clone().sub(p);
    const l0 = d0.length(), l1 = d1.length();
    d0.divideScalar(l0);
    d1.divideScalar(l1);
    const turn = Math.PI - Math.acos(THREE.MathUtils.clamp(d0.dot(d1), -1, 1));
    if (turn < 0.03) {
      out.push(p);
      continue;
    }
    const t = Math.min(radius * Math.tan(Math.min(turn, 2.6) / 2), l0 * 0.48, l1 * 0.48);
    const a = p.clone().addScaledVector(d0, t), b = p.clone().addScaledVector(d1, t);
    const k = Math.max(2, Math.ceil(turn / step));
    for (let j = 0; j <= k; j++) {
      const s = j / k;
      out.push(new THREE.Vector3().addScaledVector(a, (1 - s) * (1 - s)).addScaledVector(p, 2 * s * (1 - s)).addScaledVector(b, s * s));
    }
  }
  return out;
}

/** Super-elliptic ring around `c` spanned by the (already scaled) half axes `a` and `b`. */
export function oval(c: V3, a: V3, b: V3, seg = 16, n = 2): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < seg; i++) {
    const t = (i / seg) * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t);
    const x = Math.sign(ct) * Math.abs(ct) ** (2 / n), y = Math.sign(st) * Math.abs(st) ** (2 / n);
    out.push(new THREE.Vector3(c[0] + a[0] * x + b[0] * y, c[1] + a[1] * x + b[1] * y, c[2] + a[2] * x + b[2] * y));
  }
  return out;
}

export class Kit {
  private soups: Record<Layer, Soup> = { solid: new Soup(), paint: new Soup(), glass: new Soup(), roof: new Soup(), gear: new Soup() };
  private cur = this.soups.solid;
  private m = new THREE.Matrix4();
  private nm = new THREE.Matrix3();
  private flipped = false;
  private stack: THREE.Matrix4[] = [];
  private p = new THREE.Vector3();
  private q = new THREE.Vector3();
  private rgb = new THREE.Color();
  private surf: Surf = S.steel;
  private wear = 0;
  private glowId = 0;
  private boneId = 0;
  private softKind = 0;
  private softFn: ((p: THREE.Vector3) => number) | null = null;
  private skinFn: SkinFn | null = null;
  private uvFn: UvFn | null = null;

  // ---------------------------------------------------------------- state

  into(layer: Layer): this {
    this.cur = this.soups[layer];
    return this;
  }

  /** Bone that drives the following primitives. */
  on(bone: number): this {
    this.boneId = bone;
    this.skinFn = null;
    return this;
  }

  /** Blends two bones per vertex: cables, leaf springs, limbs. */
  skin(fn: SkinFn | null): this {
    this.skinFn = fn;
    return this;
  }

  use(surf: Surf, color = surf.c, o: { wear?: number; glow?: number } = {}): this {
    this.surf = surf;
    this.rgb.set(color);
    this.wear = o.wear ?? surf.w ?? 0;
    this.glowId = o.glow ?? 0;
    return this;
  }

  /** Vertex-shader motion; `fn` returns the 0..1 amount for a rest-pose point. */
  soft(kind: number, fn: ((p: THREE.Vector3) => number) | null = null): this {
    this.softKind = kind;
    this.softFn = fn;
    return this;
  }

  map(fn: UvFn | null): this {
    this.uvFn = fn;
    return this;
  }

  private sync() {
    this.nm.getNormalMatrix(this.m);
    this.flipped = this.m.determinant() < 0;
  }

  push(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this {
    return this.pushM(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z));
  }

  pushM(m: THREE.Matrix4): this {
    this.stack.push(this.m.clone());
    this.m.multiply(m);
    this.sync();
    return this;
  }

  /** Nested frame with its origin at `a` and +Y pointing at `b`. */
  aim(a: V3, b: V3, front: V3 = [0, 0, 1]): this {
    const y = vec(b).sub(vec(a)).normalize();
    const z = vec(front).addScaledVector(y, -vec(front).dot(y));
    if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
    z.normalize();
    return this.pushM(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).setPosition(a[0], a[1], a[2]));
  }

  pop(): this {
    this.m.copy(this.stack.pop()!);
    this.sync();
    return this;
  }

  /** The current frame, for whoever has to tell where a local point ends up. Read-only. */
  get frame(): THREE.Matrix4 {
    return this.m;
  }

  build(): Record<Layer, Chunk> {
    return { solid: this.soups.solid.freeze(), paint: this.soups.paint.freeze(), glass: this.soups.glass.freeze(), roof: this.soups.roof.freeze(), gear: this.soups.gear.freeze() };
  }

  // ---------------------------------------------------------------- vertices

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number {
    const s = this.cur, p = this.p.set(x, y, z).applyMatrix4(this.m), n = this.q.set(nx, ny, nz).applyMatrix3(this.nm).normalize();
    s.pos.push(p.x, p.y, p.z);
    s.nor.push(n.x, n.y, n.z);
    if (this.uvFn) {
      const r = this.uvFn(p, u, v);
      s.uv.push(r[0], r[1]);
    } else s.uv.push(u, v);
    s.col.push(this.rgb.r * 65535, this.rgb.g * 65535, this.rgb.b * 65535, 65535);
    s.mat.push(this.surf.r * 255, this.surf.m * 255, Math.min(1, this.wear) * 255, 255);
    s.fx.push(this.surf.d, this.glowId, this.softKind, this.softFn ? THREE.MathUtils.clamp(this.softFn(p), 0, 1) * 255 : 0);
    if (this.skinFn) {
      const [a, b, w] = this.skinFn(p);
      const wb = Math.round(THREE.MathUtils.clamp(w, 0, 1) * 255);
      s.si.push(a, b, 0, 0);
      s.sw.push(255 - wb, wb, 0, 0);
    } else {
      s.si.push(this.boneId, 0, 0, 0);
      s.sw.push(255, 0, 0, 0);
    }
    return s.pos.length / 3 - 1;
  }

  private tri(a: number, b: number, c: number) {
    if (this.flipped) this.cur.idx.push(a, c, b);
    else this.cur.idx.push(a, b, c);
  }

  /** Two triangles for the quad a-b-c-d (counter-clockwise), or clockwise when `cw`. */
  private face(a: number, b: number, c: number, d: number, cw = false) {
    if (cw) {
      this.tri(a, c, b);
      this.tri(a, d, c);
    } else {
      this.tri(a, b, c);
      this.tri(a, c, d);
    }
  }

  // ---------------------------------------------------------------- primitives

  /** Box centred on (x, y, z) with softly shaded chamfers. The grain (u) follows the longest side of each face. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, o: { b?: number; rx?: number; ry?: number; rz?: number; div?: number } = {}): this {
    const b = Math.min(o.b ?? 0.005, w * 0.42, h * 0.42, d * 0.42);
    this.push(x, y, z, o.rx, o.ry, o.rz);
    const half = [w / 2, h / 2, d / 2];
    const id = new Map<number, number>();
    const key = (axis: number, sx: number, sy: number, sz: number) => axis * 8 + (sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0);
    const at = (axis: number, c: readonly number[]) => id.get(key(axis, c[0], c[1], c[2]))!;
    for (let axis = 0; axis < 3; axis++) {
      const t0 = (axis + 1) % 3, t1 = (axis + 2) % 3;
      const [lu, lv] = half[t0] >= half[t1] ? [t0, t1] : [t1, t0];
      const div = o.div ? [Math.max(1, Math.round((2 * half[t0]) / o.div)), Math.max(1, Math.round((2 * half[t1]) / o.div))] : [1, 1];
      for (const s of [1, -1]) {
        const n = [0, 0, 0];
        n[axis] = s;
        const rows: number[][] = [];
        for (let i = 0; i <= div[0]; i++) {
          const row: number[] = [];
          for (let j = 0; j <= div[1]; j++) {
            const c = [0, 0, 0];
            c[axis] = s * half[axis];
            c[t0] = (half[t0] - b) * ((i / div[0]) * 2 - 1);
            c[t1] = (half[t1] - b) * ((j / div[1]) * 2 - 1);
            const k = this.vert(c[0], c[1], c[2], n[0], n[1], n[2], c[lu], c[lv]);
            row.push(k);
            if (i % div[0] === 0 && j % div[1] === 0) {
              const sg = [0, 0, 0];
              sg[axis] = s;
              sg[t0] = i ? 1 : -1;
              sg[t1] = j ? 1 : -1;
              id.set(key(axis, sg[0], sg[1], sg[2]), k);
            }
          }
          rows.push(row);
        }
        for (let i = 0; i < div[0]; i++) for (let j = 0; j < div[1]; j++) this.face(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1], s < 0);
      }
    }
    if (b > 0) {
      for (let c = 0; c < 3; c++) {
        const a0 = (c + 1) % 3, a1 = (c + 2) % 3;
        for (const s0 of [1, -1]) for (const s1 of [1, -1]) {
          const lo = [0, 0, 0], hi = [0, 0, 0];
          lo[a0] = hi[a0] = s0;
          lo[a1] = hi[a1] = s1;
          lo[c] = -1;
          hi[c] = 1;
          this.face(at(a0, lo), at(a1, lo), at(a1, hi), at(a0, hi), s0 * s1 < 0);
        }
      }
      for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
        const c = [sx, sy, sz];
        if (sx * sy * sz > 0) this.tri(at(0, c), at(1, c), at(2, c));
        else this.tri(at(0, c), at(2, c), at(1, c));
      }
    }
    return this.pop();
  }

  /** Surface of revolution. `profile` lists [radius, height] from bottom to top along `axis`, starting at `at`. */
  lathe(at: V3, axis: V3, profile: readonly P2[], o: { seg?: number; crease?: number; arc?: number; from?: V3 } = {}): this {
    const seg = cap(o.seg ?? 16, Math.max(...profile.map((p) => p[0]))), arc = o.arc ?? Math.PI * 2;
    const A = vec(axis).normalize();
    const U = o.from ? vec(o.from) : Math.abs(A.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    U.addScaledVector(A, -U.dot(A)).normalize();
    const T = new THREE.Vector3().crossVectors(U, A);
    for (const s of profileSegs(profile, false, o.crease ?? 0.72)) {
      const base = this.cur.n;
      const rm = (s.a[0] + s.b[0]) / 2;
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * arc, c = Math.cos(t), sn = Math.sin(t);
        const rx = U.x * c + T.x * sn, ry = U.y * c + T.y * sn, rz = U.z * c + T.z * sn;
        this.vert(at[0] + rx * s.a[0] + A.x * s.a[1], at[1] + ry * s.a[0] + A.y * s.a[1], at[2] + rz * s.a[0] + A.z * s.a[1],
          rx * s.na[0] + A.x * s.na[1], ry * s.na[0] + A.y * s.na[1], rz * s.na[0] + A.z * s.na[1], t * rm, s.l0);
        this.vert(at[0] + rx * s.b[0] + A.x * s.b[1], at[1] + ry * s.b[0] + A.y * s.b[1], at[2] + rz * s.b[0] + A.z * s.b[1],
          rx * s.nb[0] + A.x * s.nb[1], ry * s.nb[0] + A.y * s.nb[1], rz * s.nb[0] + A.z * s.nb[1], t * rm, s.l1);
      }
      for (let i = 0; i < seg; i++) {
        const a = base + i * 2;
        if (s.a[0] > 1e-6) this.tri(a, a + 1, a + 2);
        if (s.b[0] > 1e-6) this.tri(a + 2, a + 1, a + 3);
      }
    }
    return this;
  }

  /** Capped cylinder or cone between two points, edges chamfered. */
  cyl(a: V3, b: V3, r0: number, r1 = r0, o: { seg?: number; b?: number; open?: boolean } = {}): this {
    const d = vec(b).sub(vec(a)), h = d.length();
    const e = Math.min(o.b ?? 0.0025, r0 * 0.4, r1 * 0.4, h * 0.3);
    const body: P2[] = e > 0 ? [[r0 - e, 0], [r0, e], [r1, h - e], [r1 - e, h]] : [[r0, 0], [r1, h]];
    return this.lathe(a, [d.x, d.y, d.z], o.open ? body : [[0, 0], ...body, [0, h]], { seg: o.seg ?? 12, crease: 1 });
  }

  /** Extrudes a 2D profile along frames; counter-clockwise profiles face outwards. */
  sweep(profile: readonly P2[], frames: readonly Frame[], o: { closed?: boolean; loop?: boolean; caps?: boolean; crease?: number } = {}): this {
    const n = frames.length, count = o.loop ? n + 1 : n;
    const T = new THREE.Vector3().subVectors(frames[1].c, frames[0].c);
    const cw = new THREE.Vector3().crossVectors(frames[0].u, frames[0].v).dot(T) < 0;
    const along = [0];
    for (let i = 1; i < count; i++) along.push(along[i - 1] + frames[i % n].c.distanceTo(frames[i - 1].c));
    for (const s of profileSegs(profile, !!o.closed, o.crease ?? 0.72)) {
      const base = this.cur.n;
      for (let i = 0; i < count; i++) {
        const { c, u, v, s: k = 1 } = frames[i % n];
        for (const [p, m, l] of [[s.a, s.na, s.l0], [s.b, s.nb, s.l1]] as const) {
          const x = p[0] * k, y = p[1] * k;
          this.vert(c.x + u.x * x + v.x * y, c.y + u.y * x + v.y * y, c.z + u.z * x + v.z * y,
            u.x * m[0] + v.x * m[1], u.y * m[0] + v.y * m[1], u.z * m[0] + v.z * m[1], along[i], l);
        }
      }
      for (let i = 0; i < count - 1; i++) {
        const a = base + i * 2;
        this.face(a, a + 1, a + 3, a + 2, cw);
      }
    }
    if (o.caps && o.closed && !o.loop) {
      const faces = THREE.ShapeUtils.triangulateShape(profile.map(([x, y]) => new THREE.Vector2(x, y)), []);
      for (const end of [0, n - 1]) {
        const { c, u, v, s: k = 1 } = frames[end];
        const nx = new THREE.Vector3().crossVectors(u, v).multiplyScalar(cw ? -1 : 1).multiplyScalar(end ? 1 : -1);
        const base = this.cur.n;
        for (const [px, py] of profile) this.vert(c.x + (u.x * px + v.x * py) * k, c.y + (u.y * px + v.y * py) * k, c.z + (u.z * px + v.z * py) * k, nx.x, nx.y, nx.z, px, py);
        const ccw = area2(profile) > 0;
        for (const [i, j, l] of faces) {
          const A = profile[i], B = profile[j], C = profile[l];
          const pos = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
          if ((pos === ccw) !== ((end > 0) === cw)) this.tri(base + i, base + j, base + l);
          else this.tri(base + i, base + l, base + j);
        }
      }
    }
    return this;
  }

  /** Round tube along explicit points (parallel-transported, so it never twists). */
  path(pts: readonly THREE.Vector3[], r: number | ((t: number) => number), o: { sides?: number; loop?: boolean; caps?: boolean | 'start' } = {}): this {
    const n = pts.length, sides = cap(o.sides ?? 8, typeof r === 'number' ? r : Math.max(r(0), r(0.5), r(1))), count = o.loop ? n + 1 : n;
    const tan = pts.map((_, i) => {
      const a = o.loop ? pts[(i + n - 1) % n] : pts[Math.max(0, i - 1)], b = o.loop ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
      return new THREE.Vector3().subVectors(b, a).normalize();
    });
    const N: THREE.Vector3[] = [];
    const first = Math.abs(tan[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    N.push(first.addScaledVector(tan[0], -first.dot(tan[0])).normalize());
    const q = new THREE.Quaternion();
    for (let i = 1; i < n; i++) N.push(N[i - 1].clone().applyQuaternion(q.setFromUnitVectors(tan[i - 1], tan[i])).normalize());
    let twist = 0;
    if (o.loop) {
      const last = N[n - 1].clone().applyQuaternion(q.setFromUnitVectors(tan[n - 1], tan[0]));
      twist = Math.atan2(new THREE.Vector3().crossVectors(last, N[0]).dot(tan[0]), last.dot(N[0]));
    }
    const base = this.cur.n, B = new THREE.Vector3();
    let len = 0;
    for (let i = 0; i < count; i++) {
      const k = i % n, p = pts[k], t = tan[k], nn = N[k];
      if (i) len += p.distanceTo(pts[i - 1]);
      const R = typeof r === 'number' ? r : r(i / (count - 1));
      B.crossVectors(t, nn);
      const tw = (i / n) * twist;
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2 + tw, c = Math.cos(a), s = Math.sin(a);
        const nx = nn.x * c + B.x * s, ny = nn.y * c + B.y * s, nz = nn.z * c + B.z * s;
        this.vert(p.x + nx * R, p.y + ny * R, p.z + nz * R, nx, ny, nz, len, (j / sides) * Math.PI * 2 * R);
      }
    }
    for (let i = 0; i < count - 1; i++) for (let j = 0; j < sides; j++) {
      const a = base + i * (sides + 1) + j, b = a + sides + 1;
      this.face(a, a + 1, b + 1, b);
    }
    if (o.caps && !o.loop) for (const end of o.caps === 'start' ? [0] : [0, n - 1]) {
      const p = pts[end], t = tan[end], d = end ? 1 : -1;
      const c0 = this.vert(p.x, p.y, p.z, t.x * d, t.y * d, t.z * d, 0, 0);
      const R = typeof r === 'number' ? r : r(end ? 1 : 0);
      B.crossVectors(t, N[end]);
      const ring: number[] = [];
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2, c = Math.cos(a) * R, s = Math.sin(a) * R;
        ring.push(this.vert(p.x + N[end].x * c + B.x * s, p.y + N[end].y * c + B.y * s, p.z + N[end].z * c + B.z * s, t.x * d, t.y * d, t.z * d, c, s));
      }
      for (let j = 0; j < sides; j++) end ? this.tri(c0, ring[j], ring[j + 1]) : this.tri(c0, ring[j + 1], ring[j]);
    }
    return this;
  }

  /** Bent steel tube: straight runs with rounded corners. */
  pipe(pts: readonly V3[], r: number, o: { bend?: number; sides?: number; loop?: boolean; caps?: boolean | 'start' } = {}): this {
    return this.path(fillet(pts, o.bend ?? 0.045, o.loop, r < 0.01 ? 0.75 : 0.42), r, o);
  }

  /** The same, laid out of strands like a rope or a steel cable. */
  laid(pts: readonly V3[], r: number, o: { bend?: number; sides?: number; caps?: boolean } = {}): this {
    return this.map((_, u, v) => [u / (r * 6), v / (r * Math.PI * 2)]).pipe(pts, r, o).map(null);
  }

  /** Flat band `w` wide and `t` thick, bent over corners; `side` is the direction of its width. */
  band(pts: readonly V3[], side: V3, w: number, t: number, bend = 0.02): this {
    const way = fillet(pts, bend, false, 0.55), u = vec(side).normalize(), x = w / 2, y = t / 2;
    return this.sweep([[x, -y], [x, y], [-x, y], [-x, -y]], way.map((c, i) => {
      const along = way[Math.min(way.length - 1, i + 1)].clone().sub(way[Math.max(0, i - 1)]);
      return { c, u, v: along.cross(u).normalize() };
    }), { closed: true, caps: true });
  }

  /** Free-flowing tube through control points: cables, hoses, handlebars. */
  tube(pts: readonly V3[], r: number | ((t: number) => number), o: { seg?: number; sides?: number; loop?: boolean; caps?: boolean } = {}): this {
    const curve = new THREE.CatmullRomCurve3(pts.map(vec), !!o.loop, 'centripetal');
    const seg = o.seg ?? Math.max(4, Math.ceil(curve.getLength() / 0.035));
    const s = curve.getSpacedPoints(seg);
    if (o.loop) s.pop();
    return this.path(s, r, o);
  }

  spring(a: V3, b: V3, R: number, wire: number, turns: number, o: { sides?: number; per?: number; r1?: number } = {}): this {
    const h = vec(b).distanceTo(vec(a)), per = o.per ?? 12, n = Math.round(turns * per);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      // Closed end coils, like a real compression spring.
      const y = THREE.MathUtils.smoothstep(t, 0, 1) * 0.35 + t * 0.65;
      const rad = R + ((o.r1 ?? R) - R) * t;
      pts.push(new THREE.Vector3(Math.cos(t * turns * Math.PI * 2) * rad, wire + y * (h - wire * 2), Math.sin(t * turns * Math.PI * 2) * rad));
    }
    return this.aim(a, b).path(pts, wire, { sides: o.sides ?? 6, caps: true }).pop();
  }

  /** Flat plate in the local XY plane, centred on z = 0, with chamfered edges and optional holes. */
  plate(outline: readonly P2[], t: number, o: { b?: number; holes?: readonly (readonly P2[])[]; crease?: number } = {}): this {
    // Sheet metal needs no visible chamfer.
    const b = Math.min(o.b ?? (t < 0.0065 ? 0 : 0.003), t * 0.45);
    const orient = (r: readonly P2[], ccw: boolean) => (area2(r) > 0 === ccw ? r.slice() : r.slice().reverse());
    const rings = [orient(outline, true), ...(o.holes ?? []).map((h) => orient(h, false))];
    const ins = rings.map((r) => inset(r, b));
    const toV2 = (r: readonly P2[]) => r.map(([x, y]) => new THREE.Vector2(x, y));
    const faces = THREE.ShapeUtils.triangulateShape(toV2(ins[0]), ins.slice(1).map(toV2));
    const all = ins.flat();
    for (const s of [1, -1]) {
      const base = this.cur.n;
      for (const [x, y] of all) this.vert(x, y, (s * t) / 2, 0, 0, s, x, y);
      for (const [i, j, k] of faces) {
        const A = all[i], B = all[j], C = all[k];
        const pos = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
        if (pos === s > 0) this.tri(base + i, base + j, base + k);
        else this.tri(base + i, base + k, base + j);
      }
    }
    rings.forEach((r, ri) => {
      const segs = profileSegs(r, true, o.crease ?? 0.72), I = ins[ri], n = r.length;
      let e = 0;
      let last: number[] | undefined;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (Math.hypot(r[j][0] - r[i][0], r[j][1] - r[i][1]) <= 1e-6) {
          last = undefined;
          continue;
        }
        const prev = segs[e - 1], g = segs[e++];
        const col = (p: P2, q: P2, m: P2, u: number) => b === 0 ? [this.vert(p[0], p[1], -t / 2, m[0], m[1], 0, u, 0), this.vert(p[0], p[1], t / 2, m[0], m[1], 0, u, t)] : [
          this.vert(q[0], q[1], -t / 2, 0, 0, -1, u, 0), this.vert(p[0], p[1], -t / 2 + b, m[0], m[1], 0, u, b),
          this.vert(p[0], p[1], t / 2 - b, m[0], m[1], 0, u, t - b), this.vert(q[0], q[1], t / 2, 0, 0, 1, u, t)];
        // Adjacent smooth edges share a column, but not across a crease, skipped point or UV seam.
        const A = last && prev.nb[0] === g.na[0] && prev.nb[1] === g.na[1] ? last : col(r[i], I[i], g.na, g.l0);
        const B = col(r[j], I[j], g.nb, g.l1);
        for (let k = 0; k < A.length - 1; k++) this.face(A[k], B[k], B[k + 1], A[k + 1]);
        last = B;
      }
    });
    return this;
  }

  /** Smooth skin over a stack of rings. Closed rings face outwards as seen at the first step, unless `flip` settles it; later ones may fold in. */
  loft(rings: readonly (readonly THREE.Vector3[])[], o: { open?: boolean; cap0?: boolean; cap1?: boolean; flip?: boolean; /** Halves meeting on x = 0 share a normal there. */ sym?: boolean } = {}): this {
    const R = rings.length, C = rings[0].length, cols = o.open ? C : C + 1;
    const du = new THREE.Vector3(), dv = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();
    const P = (i: number, j: number) => rings[i][o.open ? Math.min(C - 1, Math.max(0, j)) : (j + C) % C];
    const normal = (i: number, j: number) => {
      du.subVectors(P(i, j + 1), P(i, j - 1));
      dv.subVectors(P(Math.min(R - 1, i + 1), j), P(Math.max(0, i - 1), j));
      n.crossVectors(du, dv);
      if (n.lengthSq() < 1e-16) n.copy(dv);
      return n.normalize();
    };
    let cw = !!o.flip;
    if (!o.open && o.flip === undefined) {
      let vote = 0;
      const mid = Math.min(1, R - 1);
      c.set(0, 0, 0);
      for (const p of rings[mid]) c.addScaledVector(p, 1 / C);
      for (let j = 0; j < C; j++) vote += Math.sign(normal(mid, j).dot(this.p.subVectors(P(mid, j), c)));
      cw = vote < 0;
    }
    const base = this.cur.n, sg = cw ? -1 : 1;
    let len = 0;
    for (let i = 0; i < R; i++) {
      if (i) len += P(i, 0).distanceTo(P(i - 1, 0));
      let w = 0;
      for (let j = 0; j < cols; j++) {
        if (j) w += P(i, j).distanceTo(P(i, j - 1));
        const m = normal(i, j), p = P(i, j);
        if (o.sym && Math.abs(p.x) < 1e-5) m.setX(0).normalize();
        this.vert(p.x, p.y, p.z, m.x * sg, m.y * sg, m.z * sg, len, w);
      }
    }
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < cols - 1; j++) {
      const a = base + i * cols + j;
      this.face(a, a + 1, a + cols + 1, a + cols, cw);
    }
    for (const end of [0, 1]) {
      if (!(end ? o.cap1 : o.cap0)) continue;
      const ring = rings[end ? R - 1 : 0], other = rings[end ? R - 2 : 1];
      c.set(0, 0, 0);
      dv.set(0, 0, 0);
      for (let j = 0; j < C; j++) {
        c.addScaledVector(ring[j], 1 / C);
        dv.addScaledVector(other[j], 1 / C);
      }
      dv.subVectors(c, dv).normalize();
      const c0 = this.vert(c.x, c.y, c.z, dv.x, dv.y, dv.z, 0, 0);
      const ids = ring.map((p) => this.vert(p.x, p.y, p.z, dv.x, dv.y, dv.z, 0, 0));
      for (let j = 0; j < C; j++) {
        const k = (j + 1) % C;
        if ((end === 1) !== cw) this.tri(c0, ids[j], ids[k]);
        else this.tri(c0, ids[k], ids[j]);
      }
    }
    return this;
  }

  /** Ellipsoid, or the band of it between polar angles `from`..`to` (0 = top). */
  ball(x: number, y: number, z: number, rx: number, ry = rx, rz = rx, o: { seg?: number; rows?: number; from?: number; to?: number } = {}): this {
    const seg = cap(o.seg ?? 14, Math.max(rx, ry, rz)), rows = o.rows ?? Math.max(4, Math.round(seg * 0.55)), f = o.from ?? 0, t = o.to ?? Math.PI;
    // At each pole one triangle per cell collapses. Keep each surviving triangle's own pole UV.
    const north = f === 0, south = t === Math.PI;
    const base = this.cur.n - (north ? 1 : 0);
    for (let j = 0; j <= rows; j++) {
      const p = f + ((t - f) * j) / rows, sp = Math.sin(p), cp = Math.cos(p);
      const first = north && j === 0 ? 1 : 0, last = south && j === rows ? seg - 1 : seg;
      for (let i = first; i <= last; i++) {
        const a = (i / seg) * Math.PI * 2, nx = sp * Math.sin(a), nz = sp * Math.cos(a);
        this.vert(x + nx * rx, y + cp * ry, z + nz * rz, nx / rx, cp / ry, nz / rz, a * rx, p * ry);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + seg + 1;
      if (!north || j > 0) this.tri(a, b, a + 1);
      if (!south || j < rows - 1) this.tri(a + 1, b, b + 1);
    }
    return this;
  }

  /** Subdivided quad, corners counter-clockwise from the front. UVs are metric, or remapped into [u0, v0, u1, v1]. */
  quad(a: V3, b: V3, c: V3, d: V3, o: { nu?: number; nv?: number; uv?: readonly [number, number, number, number]; two?: boolean } = {}): this {
    const nu = o.nu ?? 1, nv = o.nv ?? 1;
    const lu = vec(a).distanceTo(vec(b)), lv = vec(a).distanceTo(vec(d));
    const [u0, v0, u1, v1] = o.uv ?? [0, 0, lu, lv];
    const n = vec(b).sub(vec(a)).cross(vec(d).sub(vec(a))).normalize();
    for (const s of o.two ? [1, -1] : [1]) {
      const base = this.cur.n;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const s0 = i / nu, t = j / nv;
        const f = (k: number) => (a[k] * (1 - s0) + b[k] * s0) * (1 - t) + (d[k] * (1 - s0) + c[k] * s0) * t;
        this.vert(f(0), f(1), f(2), n.x * s, n.y * s, n.z * s, u0 + (u1 - u0) * s0, v0 + (v1 - v0) * t);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const p = base + j * (nu + 1) + i;
        this.face(p, p + 1, p + nu + 2, p + nu + 1, s < 0);
      }
    }
    return this;
  }

  /** Flat printed card in the local XY plane facing +Z; `uv` spans its bounding box. */
  card(outline: readonly P2[], uv: readonly [number, number, number, number], z = 0): this {
    const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const base = this.cur.n;
    for (const [x, y] of outline) this.vert(x, y, z, 0, 0, 1, uv[0] + ((uv[2] - uv[0]) * (x - x0)) / w, uv[1] + ((uv[3] - uv[1]) * (y - y0)) / h);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
      const A = outline[a], Q = outline[b], C = outline[c];
      if ((Q[0] - A[0]) * (C[1] - A[1]) - (Q[1] - A[1]) * (C[0] - A[0]) > 0) this.tri(base + a, base + b, base + c);
      else this.tri(base + a, base + c, base + b);
    }
    return this;
  }

  /** Two-sided ribbon following points; `side` is the direction of its width. */
  ribbon(pts: readonly V3[], side: V3, w: number, o: { seg?: number; one?: boolean } = {}): this {
    const curve = new THREE.CatmullRomCurve3(pts.map(vec), false, 'centripetal');
    const P = pts.length === 2 && !o.seg ? pts.map(vec) : curve.getSpacedPoints(o.seg ?? pts.length * 4);
    const S0 = vec(side).normalize(), n = new THREE.Vector3(), t = new THREE.Vector3();
    for (const s of o.one ? [1] : [1, -1]) {
      const base = this.cur.n;
      let len = 0;
      P.forEach((p, i) => {
        if (i) len += p.distanceTo(P[i - 1]);
        t.subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]);
        n.crossVectors(S0, t).normalize().multiplyScalar(s);
        for (const e of [-1, 1]) this.vert(p.x + S0.x * e * w * 0.5, p.y + S0.y * e * w * 0.5, p.z + S0.z * e * w * 0.5, n.x, n.y, n.z, len, (e + 1) * 0.5 * w);
      });
      for (let i = 0; i < P.length - 1; i++) {
        const a = base + i * 2;
        this.face(a, a + 1, a + 3, a + 2, s < 0);
      }
    }
    return this;
  }

  /** Hexagonal bolt head standing on `p`. */
  bolt(p: V3, axis: V3, r = 0.007): this {
    return this.lathe(p, axis, [[r, 0], [r, r * 0.8], [r * 0.72, r * 1.1], [0, r * 1.1]], { seg: 6, crease: 0.4 });
  }

  /** Curved sheet with rolled edges wrapped around the X axis (mudguards). Angle 0 is up, positive leans towards +z. */
  fender(c: V3, R: number, a0: number, a1: number, halfW: number, o: { crown?: number; t?: number; seg?: number; lip?: number } = {}): this {
    const crown = o.crown ?? 0.014, t = o.t ?? 0.003, lip = o.lip ?? 0.008, seg = o.seg ?? 18;
    const outer: P2[] = [];
    const k = 4;
    outer.push([-lip - crown, -halfW]);
    for (let i = 0; i <= k; i++) {
      const s = (i / k) * 2 - 1;
      outer.push([-crown * s * s, s * halfW]);
    }
    outer.push([-lip - crown, halfW]);
    const profile: P2[] = [...outer, ...outer.slice().reverse().map(([r, x]) => [r - t, x * (1 - t / halfW)] as P2)];
    const frames: Frame[] = [];
    for (let i = 0; i <= seg; i++) {
      const a = a0 + ((a1 - a0) * i) / seg, u = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
      frames.push({ c: new THREE.Vector3(c[0], c[1], c[2]).addScaledVector(u, R), u, v: new THREE.Vector3(1, 0, 0) });
    }
    return this.sweep(profile, frames, { closed: true, caps: true, crease: 1 });
  }
}
