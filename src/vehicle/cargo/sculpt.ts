/**
 * Sculpting toolkit for cargo props. Every part is appended to ONE geometry whose vertices carry their own finish
 * (metalness, glow, sheen; the flat look ignores roughness) and a pattern, so a whole prop renders in a single draw call.
 */
import * as THREE from 'three';
import { clamp, lerp, TAU } from '../../core/math';
import { labelRect, type LabelName } from './labels';
import { polygonise, type Field } from './sdf';

export type V2 = [number, number];
export type V3 = [number, number, number];
/** Lathe profile row [radius, y]; a third element marks a hard edge. */
export type Row = [number, number] | [number, number, 1];

/** Procedural patterns implemented by the shader in material.ts. */
export const D = { none: 0, scuff: 1, wood: 2, cloth: 3, velvet: 4, scales: 5, barbs: 6, straw: 7, grain: 8, floral: 9, rosette: 10, sequin: 11, rope: 12, stripe: 13, snake: 14 } as const;

/** Raw grid or polygon soup. `ext` converts uv into metres. */
export interface Raw {
  p: Float32Array;
  uv: Float32Array;
  idx: number[];
  nrm?: Float32Array;
  ext: V2;
}

export interface Skin {
  color?: number;
  /** Second colour: pattern ink, bare metal under scuffs, or sheen colour. */
  tint?: number;
  rough?: number;
  metal?: number;
  /** Emission of the base colour; much brighter at night. */
  glow?: number;
  /** Velvet rim light in the tint colour. */
  sheen?: number;
  /** Opacity on the translucent material. On the solid one, 0 cuts a decal out along its ink. */
  alpha?: number;
  det?: number;
  amt?: number;
  /** Pattern cells across the surface (u, v). Omitted: pattern coordinates are metres. */
  rep?: V2;
  /** Size of a pattern cell in metres; scales its relief. */
  cell?: number;
  /** Runs the pattern along v instead of u. */
  turn?: boolean;
  /** 0..1, how freely the wind moves the vertex. */
  sway?: number | ((p: Vtx) => number);
  phase?: number;
  /** 0..1 depth of the light pulse on glowing parts. */
  pulse?: number;
  /** Metalness of the printed or embroidered artwork. */
  ink?: number;
  flat?: boolean;
  paint?: (p: Vtx) => void;
}

/**
 * Orientation of a surface: away from its centre, towards it, two-sided, or as parametrised (Pu x Pv).
 * Nearly flat open patches have no meaningful centre: use 'keep' for those.
 */
export type Side = 'out' | 'in' | 'both' | 'keep';

const tmpC = new THREE.Color();
const linear = new Map<number, V3>();
export function rgb(hex: number): V3 {
  let c = linear.get(hex);
  if (!c) {
    tmpC.set(hex);
    linear.set(hex, (c = [tmpC.r, tmpC.g, tmpC.b]));
  }
  return c;
}

/** Vertex under the brush of a `paint` callback. Colours are linear. */
export class Vtx {
  x = 0; y = 0; z = 0;
  nx = 0; ny = 0; nz = 0;
  /** Position in the part's own frame. */
  lx = 0; ly = 0; lz = 0;
  u = 0; v = 0;
  r = 1; g = 1; b = 1; a = 1;
  tr = 0; tg = 0; tb = 0;
  rough = 0.6; metal = 0; glow = 0; sheen = 0;
  dx = 0; dy = 0; det = 0; amt = 0;
  sway = 0; phase = 0; pulse = 0;
  set(hex: number): this {
    [this.r, this.g, this.b] = rgb(hex);
    return this;
  }
  mix(hex: number, t: number): this {
    const c = rgb(hex);
    t = clamp(t);
    this.r += (c[0] - this.r) * t;
    this.g += (c[1] - this.g) * t;
    this.b += (c[2] - this.b) * t;
    return this;
  }
  mul(k: number): this {
    this.r *= k;
    this.g *= k;
    this.b *= k;
    return this;
  }
  tint(hex: number): this {
    [this.tr, this.tg, this.tb] = rgb(hex);
    return this;
  }
}

const h3 = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth value noise in 0..1. */
export function noise(x: number, y: number, z = 0): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let a = x - i, b = y - j, c = z - k;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  c = c * c * (3 - 2 * c);
  const l = (q: number) => lerp(lerp(h3(i, j, q), h3(i + 1, j, q), a), lerp(h3(i, j + 1, q), h3(i + 1, j + 1, q), a), b);
  return lerp(l(k), l(k + 1), c);
}

/** Smooth curve through [position, value] keys. */
export function curve(...keys: V2[]): (t: number) => number {
  const n = keys.length;
  const slope = keys.map((_, i) => {
    const a = keys[Math.max(0, i - 1)], b = keys[Math.min(n - 1, i + 1)];
    return (b[1] - a[1]) / (b[0] - a[0] || 1);
  });
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (t > keys[i + 1][0]) i++;
    const w = keys[i + 1][0] - keys[i][0], s = (t - keys[i][0]) / w, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * keys[i][1] + (s3 - 2 * s2 + s) * w * slope[i] + (3 * s2 - 2 * s3) * keys[i + 1][1] + (s3 - s2) * w * slope[i + 1];
  };
}

export const steps = (n: number, a = 0, b = 1): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** Closed outlines in the XY plane, counter-clockwise, about 2 units wide. */
export function heart(n = 36): V2[] {
  return steps(n).slice(0, n).map((t): V2 => {
    const a = -t * TAU;
    return [Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16 + 0.16];
  });
}
export function star(points = 5, inner = 0.44, sub = 3): V2[] {
  const out: V2[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU + Math.PI / 2, b = ((i + 1) / (points * 2)) * TAU + Math.PI / 2;
    const ra = i % 2 ? inner : 1, rb = i % 2 ? 1 : inner;
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      out.push([lerp(Math.cos(a) * ra, Math.cos(b) * rb, t), lerp(Math.sin(a) * ra, Math.sin(b) * rb, t)]);
    }
  }
  return out;
}
export const scaled = (o: V2[], sx: number, sy = sx): V2[] => o.map(([x, y]) => [x * sx, y * sy]);

export interface TubeOpts {
  seg?: number;
  n?: number;
  closed?: boolean;
  /** Thickness of the second cross-section axis relative to the first. */
  flat?: number;
  /** Direction of the first cross-section axis at the start. */
  up?: V3;
  caps?: boolean;
  side?: Side;
}

const q = new THREE.Vector3();
const nm = new THREE.Matrix3();

/** Segments that keep facets of a circle of radius r near `facet` metres; small parts need very few. */
const facets = (r: number, want: number, least: number, facet = 0.0075) => Math.min(want, Math.max(least, Math.ceil((TAU * r) / facet)));

class Grow {
  n = 0;
  a = new Float32Array(1 << 14);
  add(count: number): number {
    const at = this.n;
    this.n += count;
    if (this.n > this.a.length) {
      const b = new Float32Array(Math.max(this.a.length * 2, this.n));
      b.set(this.a);
      this.a = b;
    }
    return at;
  }
}

export class Sculpt {
  private pos = new Grow();
  private nor = new Grow();
  private lab = new Grow();
  private col = new Grow();
  private tin = new Grow();
  private sur = new Grow();
  private det = new Grow();
  private aux = new Grow();
  private idx: number[] = [];
  /** One entry per part: first index, occlusion weight, size. */
  private runs: { at: number; weight: number; size: number }[] = [];
  private m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private vtx = new Vtx();
  /** Bends the local frame (e.g. to wrap an emblem around a drum) before placing the part. */
  warp: ((p: THREE.Vector3) => void) | null = null;

  // ------------------------------------------------------------ frames

  push(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | V3 = 1): this {
    this.stack.push(this.m.clone());
    const k = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), k));
    return this;
  }

  /** Nested frame whose +z looks along `z` and whose +y stays close to `up`. */
  aim(o: V3, z: V3, up: V3 = [0, 1, 0], s = 1): this {
    this.stack.push(this.m.clone());
    const Z = new THREE.Vector3(...z).normalize();
    const X = new THREE.Vector3(...up).cross(Z).normalize();
    this.m.multiply(new THREE.Matrix4().makeBasis(X, Z.clone().cross(X), Z).scale(new THREE.Vector3(s, s, s)).setPosition(...o));
    return this;
  }

  pop(): this {
    this.m.copy(this.stack.pop()!);
    return this;
  }

  /** Runs `fn` twice, the second time mirrored across the local x = 0 plane. */
  twin(fn: (side: 1 | -1) => void): this {
    fn(1);
    this.stack.push(this.m.clone());
    this.m.scale(new THREE.Vector3(-1, 1, 1));
    fn(-1);
    return this.pop();
  }

  // ------------------------------------------------------------ surfaces

  /** Parametric patch. `us` / `vs` place the grid lines, which lets colour boundaries fall exactly on an edge. */
  grid(us: number[], vs: number[], f: (u: number, v: number, o: THREE.Vector3, i: number, j: number) => void, s: Skin = {}, side: Side = 'out', label?: LabelName): this {
    const cu = us.length, cv = vs.length;
    const p = new Float32Array(cu * cv * 3), uv = new Float32Array(cu * cv * 2);
    let k = 0;
    for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++, k++) {
      f(us[i], vs[j], q.set(0, 0, 0), i, j);
      p[k * 3] = q.x;
      p[k * 3 + 1] = q.y;
      p[k * 3 + 2] = q.z;
      uv[k * 2] = us[i];
      uv[k * 2 + 1] = vs[j];
    }
    const gap = (a: number, b: number) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
    let lu = 0, lv = 0;
    const idx: number[] = [];
    const tri = (a: number, b: number, c: number) => {
      if (gap(a, b) > 1e-6 && gap(b, c) > 1e-6 && gap(a, c) > 1e-6) idx.push(a, b, c);
    };
    for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) {
      const a = j * cu + i;
      if (i + 1 < cu) lu += gap(a, a + 1);
      if (j + 1 < cv) lv += gap(a, a + cu);
      if (i + 1 < cu && j + 1 < cv) {
        tri(a, a + 1, a + cu + 1);
        tri(a, a + cu + 1, a + cu);
      }
    }
    return this.emit({ p, uv, idx, ext: [lu / cv / (us[cu - 1] - us[0] || 1), lv / cu / (vs[cv - 1] - vs[0] || 1)] }, s, side, label);
  }

  surf(nu: number, nv: number, f: (u: number, v: number, o: THREE.Vector3) => void, s: Skin = {}, side: Side = 'out'): this {
    return this.grid(steps(nu), steps(nv), f, s, side);
  }

  /**
   * Surface of revolution around local y. Walk the profile from the bottom centre, up the outside, to the top centre: normals then face outwards.
   */
  lathe(rows: Row[], seg: number, s: Skin = {}, o: { a0?: number; a1?: number; side?: Side } = {}): this {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU;
    if (!s.flat) seg = facets(Math.max(...rows.map((r) => r[0])), seg, 8, 0.013);
    const len = [0];
    for (let i = 1; i < rows.length; i++) len.push(len[i - 1] + Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1]));
    const L = len[len.length - 1] || 1;
    let start = 0;
    for (let i = 1; i < rows.length; i++) {
      if (i < rows.length - 1 && !rows[i][2]) continue;
      const from = start;
      const vs: number[] = [];
      for (let k = from; k <= i; k++) vs.push(len[k] / L);
      this.grid(steps(seg), vs, (u, _v, p, _i, j) => {
        const a = a0 + (a1 - a0) * u, r = rows[from + j][0];
        p.set(Math.sin(a) * r, rows[from + j][1], Math.cos(a) * r);
      }, s, o.side ?? 'keep');
      start = i;
    }
    return this;
  }

  /** Ellipsoid, optionally reshaped by `warp`. v runs from the bottom pole to the top pole. */
  ell(x: number, y: number, z: number, rx: number, ry: number, rz: number, s: Skin = {}, o: { seg?: number; rows?: number; warp?: (p: THREE.Vector3, u: number, v: number) => void; v0?: number; v1?: number } = {}): this {
    const seg = facets(Math.max(rx, rz), o.seg ?? 14, 6, 0.0105);
    return this.grid(steps(seg), steps(o.rows ?? Math.max(4, Math.round(seg * 0.6)), o.v0 ?? 0, o.v1 ?? 1), (u, v, p) => {
      const a = u * TAU, h = v * Math.PI, k = Math.sin(h);
      p.set(Math.sin(a) * k * rx, -Math.cos(h) * ry, Math.cos(a) * k * rz);
      o.warp?.(p, u, v);
      p.x += x;
      p.y += y;
      p.z += z;
    }, s);
  }

  /** Rounded box standing on (x, y, z). `div` subdivides the flat faces so they can be painted or warped. */
  rbox(x: number, y: number, z: number, w: number, h: number, d: number, r: number, s: Skin = {}, o: { round?: number; div?: V3; warp?: (p: THREE.Vector3) => void } = {}): this {
    const K = o.round ?? 2, H: V3 = [w / 2, h / 2, d / 2];
    r = Math.min(r, H[0], H[1], H[2]);
    const I = H.map((v) => v - r);
    const lines = I.map((c, ax) => {
      const n = o.div?.[ax] ?? 1;
      const e = steps(K).map((t) => c + r * Math.tan((Math.PI / 4) * t));
      return [...e.map((v) => -v).reverse(), ...steps(n, -c, c).slice(1, -1), ...e].filter((v, i, a) => i === 0 || v - a[i - 1] > 1e-7);
    });
    const P: number[] = [], UV: number[] = [], idx: number[] = [];
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
      const [a, b] = [(ax + 1) % 3, (ax + 2) % 3];
      const base = P.length / 3, A = lines[a], B = lines[b];
      const c: V3 = [0, 0, 0];
      for (const vb of B) for (const va of A) {
        c[ax] = sg * H[ax];
        c[a] = va;
        c[b] = vb;
        const k = c.map((v, i) => clamp(v, -I[i], I[i]));
        const n = Math.hypot(c[0] - k[0], c[1] - k[1], c[2] - k[2]) || 1;
        q.set(k[0] + ((c[0] - k[0]) / n) * r, k[1] + ((c[1] - k[1]) / n) * r, k[2] + ((c[2] - k[2]) / n) * r);
        o.warp?.(q);
        P.push(q.x + x, q.y + y + H[1], q.z + z);
        // Pattern u follows the longest horizontal direction of the face.
        if (ax === 1) UV.push(q.x, q.z);
        else UV.push(ax === 0 ? q.z : q.x, q.y);
      }
      for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < A.length - 1; i++) {
        const t = base + j * A.length + i, u = t + A.length;
        if (sg > 0) idx.push(t, t + 1, u + 1, t, u + 1, u);
        else idx.push(t, u + 1, t + 1, t, u, u + 1);
      }
    }
    return this.emit({ p: Float32Array.from(P), uv: Float32Array.from(UV), idx, ext: [1, 1] }, s, 'keep');
  }

  /** Round (or flattened) section swept along a smooth curve through `path`. */
  tube(path: V3[], r: number | ((t: number) => number), s: Skin = {}, o: TubeOpts = {}): this {
    const rad = typeof r === 'number' ? () => r : r;
    const thick = Math.max(rad(0), rad(0.5));
    const seg = facets(thick, o.seg ?? 8, 5, 0.0065);
    const pts = path.map((p) => new THREE.Vector3(...p));
    let long = o.closed ? pts[0].distanceTo(pts[pts.length - 1]) : 0;
    for (let i = 1; i < pts.length; i++) long += pts[i].distanceTo(pts[i - 1]);
    const n = Math.min(o.n ?? (path.length === 2 ? 1 : (path.length - (o.closed ? 0 : 1)) * 5), Math.max(o.closed ? 10 : path.length - 1, Math.ceil(long / Math.max(0.011, thick * 0.9))));
    const c = path.length > 2 ? new THREE.CatmullRomCurve3(pts, !!o.closed, 'centripetal') : null;
    const C = steps(n).map((t) => (c ? c.getPoint(t) : pts[0].clone().lerp(pts[1], t)));
    const T = C.map((_, i) => {
      const a = C[i === 0 ? (o.closed ? n - 1 : 0) : i - 1], b = C[i === n ? (o.closed ? 1 : n) : i + 1];
      return b.clone().sub(a).normalize();
    });
    const N0 = o.up ? new THREE.Vector3(...o.up) : Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    N0.addScaledVector(T[0], -N0.dot(T[0])).normalize();
    const N = [N0];
    const rot = new THREE.Quaternion();
    for (let i = 1; i <= n; i++) N.push(N[i - 1].clone().applyQuaternion(rot.setFromUnitVectors(T[i - 1], T[i])));
    if (o.closed) {
      const twist = Math.atan2(N[n].clone().cross(N[0]).dot(T[0]), N[n].dot(N[0]));
      N.forEach((v, i) => v.applyAxisAngle(T[i], (twist * i) / n));
    }
    const rows: { i: number; k: number; back: number }[] = C.map((_, i) => ({ i, k: 1, back: 0 }));
    if (!o.closed && o.caps !== false) {
      rows.unshift({ i: 0, k: 0, back: -0.62 }, { i: 0, k: 0.72, back: -0.44 });
      rows.push({ i: n, k: 0.72, back: 0.44 }, { i: n, k: 0, back: 0.62 });
    }
    const vs = rows.map((w) => w.i / n);
    const B = new THREE.Vector3();
    return this.grid(steps(seg), vs, (u, _v, p, _i, j) => {
      const { i, k, back } = rows[j], R = rad(i / n), a = u * TAU;
      B.crossVectors(T[i], N[i]);
      p.copy(C[i]).addScaledVector(N[i], Math.cos(a) * R * k).addScaledVector(B, Math.sin(a) * R * k * (o.flat ?? 1)).addScaledVector(T[i], back * R);
    }, s, o.side ?? 'out');
  }

  /** Domed emblem cut from a CCW outline in local XY, bulging towards +z. `skirt` extends its rim backwards. */
  puff(outline: V2[], depth: number, s: Skin = {}, o: { rings?: number; skirt?: number; c?: V2 } = {}): this {
    const n = outline.length, rings = o.rings ?? 4, [cx, cy] = o.c ?? [0, 0];
    return this.grid(steps(n), steps(rings + 1), (_u, _v, p, i, j) => {
      const [x, y] = outline[i % n];
      const t = j === 0 ? 0 : ((j - 1) / rings) * (Math.PI / 2);
      const k = Math.cos(t);
      p.set(cx + (x - cx) * k, cy + (y - cy) * k, j === 0 ? -(o.skirt ?? depth) : Math.sin(t) * depth);
    }, s, 'keep');
  }

  /** Two-sided ribbon along `path`; `side` is its width direction. */
  ribbon(path: V3[], side: V3, w: number | ((t: number) => number), s: Skin = {}, n = 10): this {
    const c = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    const pts = steps(n).map((t) => c.getPoint(t));
    const width = typeof w === 'number' ? () => w : w;
    const S = new THREE.Vector3(...side).normalize();
    return this.grid([0, 0.5, 1], steps(n), (u, v, p, _i, j) => p.copy(pts[j]).addScaledVector(S, (u - 0.5) * width(v)), s, 'both');
  }

  /** Two-sided leaf or feather growing along +y from the origin and facing +z. `bend` curls it towards +z. */
  blade(len: number, wid: number, s: Skin = {}, o: { bend?: number; cup?: number; nu?: number; nv?: number; shape?: (t: number) => number; wave?: number } = {}): this {
    const bend = o.bend ?? 0, cup = o.cup ?? 0.25, shape = o.shape ?? ((t) => Math.sin(Math.PI * Math.pow(t, 0.72)) ** 0.7);
    const nu = o.nu ?? 4;
    return this.grid(steps(nu, -1, 1), steps(o.nv ?? 8), (u, v, p) => {
      const a = bend * v, w = (wid / 2) * Math.max(0.0001, shape(v));
      const y = Math.abs(bend) < 1e-3 ? len * v : (len * Math.sin(a)) / bend;
      const z = Math.abs(bend) < 1e-3 ? 0 : (len * (1 - Math.cos(a))) / bend;
      const h = Math.abs(u) * w * cup + (o.wave ? Math.sin(v * 9 + Math.sign(u) * 1.4) * Math.abs(u) * o.wave * wid : 0);
      p.set(u * w, y - Math.sin(a) * h, z + Math.cos(a) * h);
    }, { det: D.barbs, amt: 0.6, ...s, rep: s.rep ?? [1, len] }, 'both');
  }

  /** Faceted jewel standing on local y = 0, pointing to +y. */
  gem(r: number, h: number, color: number, seg = 8, phase = 0): this {
    return this.lathe([[r, 0], [r, h * 0.2], [r * 0.62, h * 0.86], [0, h]], seg, { color, rough: 0.06, metal: 0.1, glow: 0.22, pulse: 0.35, phase, sheen: 0.5, tint: 0xffffff, flat: true });
  }

  /** Small dome looking along `dir`: berries, pearls, studs, dew. */
  bead(c: V3, dir: V3, r: number, s: Skin = {}, o: { seg?: number; reach?: number; rows?: number } = {}): this {
    this.aim(c, dir, Math.abs(dir[1]) > 0.95 * Math.hypot(...dir) ? [0, 0, 1] : [0, 1, 0]);
    this.grid(steps(facets(r, o.seg ?? 7, 6, 0.007)), steps(o.rows ?? 3, 0, o.reach ?? 1.75), (u, v, p) => p.set(Math.sin(v) * Math.sin(u * TAU) * r, Math.sin(v) * Math.cos(u * TAU) * r, Math.cos(v) * r), s, 'keep');
    return this.pop();
  }

  /** Glossy eyeball looking along `dir`; iris and pupil edges are real grid lines, so they stay crisp. */
  eye(c: V3, r: number, dir: V3, o: { iris: number; rim?: number; white?: number; pupil?: number; size?: number; glow?: number; slit?: number; hot?: number }): this {
    const pu = o.pupil ?? 0.34, ir = o.size ?? 0.66, e = 0.012, glow = o.glow ?? 0;
    const rows = [0, pu - e, pu + e, (pu + ir) / 2, ir - 0.07, ir - e, ir + e, ir + 0.3, 1.45, 2];
    this.aim(c, dir);
    this.grid(steps(20), rows, (u, v, p) => {
      const a = u * TAU;
      p.set(Math.sin(v) * Math.cos(a) * r * (v < pu && o.slit ? o.slit : 1), Math.sin(v) * Math.sin(a) * r, Math.cos(v) * r);
    }, {
      rough: 0.07,
      paint: (p) => {
        if (p.v < pu) p.set(0x050403);
        else if (p.v < ir) {
          p.set(o.iris).mix(o.rim ?? 0x120a06, p.v > ir - 0.09 ? 0.85 : 0).mul(0.75 + 0.5 * clamp(0.5 - Math.sin(p.u * TAU) * 0.8));
          p.glow = glow;
        } else p.set(o.white ?? 0xfff4e6).mix(0x9c6a5a, clamp((p.v - 1) * 0.9));
      },
    });
    const spot = (ax: number, ay: number, k: number) => {
      const z = Math.sqrt(1 - ax * ax - ay * ay);
      this.ell(ax * r, ay * r, z * r, r * k, r * k, r * k * 0.5, { color: 0xffffff, rough: 0.1, glow: o.hot ?? 0.45 }, { seg: 8, rows: 5 });
    };
    spot(0.24, 0.36, 0.17);
    spot(-0.22, -0.2, 0.08);
    return this.pop();
  }

  /** Flat printed label centred on the local origin, facing +z. */
  decal(name: LabelName, w: number, h: number, s: Skin = {}, nu = 1, nv = 1): this {
    return this.grid(steps(nu), steps(nv), (u, v, p) => p.set((u - 0.5) * w, (v - 0.5) * h, 0), s, 'keep', name);
  }

  /** Label wrapped on a vertical cylinder; `a` is its centre angle (0 faces +z). */
  decalCyl(name: LabelName, r: number, y0: number, y1: number, a: number, w: number, s: Skin = {}, seg = 12): this {
    return this.grid(steps(seg), [0, 1], (u, v, p) => {
      const t = a + ((u - 0.5) * w) / r;
      p.set(Math.sin(t) * r, lerp(y0, y1, v), Math.cos(t) * r);
    }, s, 'keep', name);
  }

  field(f: Field, lo: V3, hi: V3, cell: number, s: Skin = {}): this {
    return this.emit(polygonise(f, lo, hi, cell), s, 'keep');
  }

  /** Any three.js geometry. */
  geo(g: THREE.BufferGeometry, s: Skin = {}, side: Side = 'keep'): this {
    const p = Float32Array.from(g.getAttribute('position').array);
    const t = g.getAttribute('uv');
    const i = g.getIndex();
    return this.emit({ p, uv: t ? Float32Array.from(t.array) : new Float32Array((p.length / 3) * 2), idx: i ? Array.from(i.array) : Array.from({ length: p.length / 3 }, (_, k) => k), ext: [1, 1] }, s, side);
  }

  // ------------------------------------------------------------ assembly

  private emit(raw: Raw, s: Skin, side: Side, label?: LabelName): this {
    let { p, uv, idx } = raw;
    if (s.flat) {
      p = Float32Array.from(idx.flatMap((i) => [raw.p[i * 3], raw.p[i * 3 + 1], raw.p[i * 3 + 2]]));
      uv = Float32Array.from(idx.flatMap((i) => [raw.uv[i * 2], raw.uv[i * 2 + 1]]));
      idx = Array.from({ length: idx.length }, (_, i) => i);
    }
    const n = p.length / 3;
    const W = new Float32Array(n * 3), N = new Float32Array(n * 3);
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < n; i++) {
      q.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      this.warp?.(q);
      q.applyMatrix4(this.m);
      W[i * 3] = q.x;
      W[i * 3 + 1] = q.y;
      W[i * 3 + 2] = q.z;
      cx += q.x / n;
      cy += q.y / n;
      cz += q.z / n;
    }
    const given = raw.nrm && !s.flat ? raw.nrm : null;
    if (given) {
      nm.getNormalMatrix(this.m);
      for (let i = 0; i < n; i++) {
        q.set(given[i * 3], given[i * 3 + 1], given[i * 3 + 2]).applyMatrix3(nm).normalize();
        N.set([q.x, q.y, q.z], i * 3);
      }
    }
    let outward = 0, agree = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = W[b] - W[a], uy = W[b + 1] - W[a + 1], uz = W[b + 2] - W[a + 2];
      const vx = W[c] - W[a], vy = W[c + 1] - W[a + 1], vz = W[c + 2] - W[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      outward += x * ((W[a] + W[b] + W[c]) / 3 - cx) + y * ((W[a + 1] + W[b + 1] + W[c + 1]) / 3 - cy) + z * ((W[a + 2] + W[b + 2] + W[c + 2]) / 3 - cz);
      if (given) agree += x * N[a] + y * N[a + 1] + z * N[a + 2];
      else for (const k of [a, b, c]) {
        N[k] += x;
        N[k + 1] += y;
        N[k + 2] += z;
      }
    }
    if (!given) {
      if (!s.flat) weld(W, N, n);
      for (let i = 0; i < n * 3; i += 3) {
        const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
        N[i] /= l;
        N[i + 1] /= l;
        N[i + 2] /= l;
      }
    }
    const wind = given ? agree < 0 : side === 'keep' ? this.m.determinant() < 0 : side === 'both' ? false : outward < 0 !== (side === 'in');
    const rect = label ? labelRect(label) : null;
    let far = 0;
    for (let i = 0; i < n * 3; i += 3) far = Math.max(far, (W[i] - cx) ** 2 + (W[i + 1] - cy) ** 2 + (W[i + 2] - cz) ** 2);
    this.runs.push({ at: this.idx.length, weight: side === 'both' ? 0.5 : 1, size: 2 * Math.sqrt(far) });
    const eu = s.rep ? s.rep[0] : raw.ext[0], ev = s.rep ? s.rep[1] : raw.ext[1];
    const base = rgb(s.color ?? 0xffffff), tint = rgb(s.tint ?? 0x000000);
    const P = this.vtx;
    for (let pass = 0; pass < (side === 'both' ? 2 : 1); pass++) {
      const flip = wind !== (pass === 1);
      const sg = !given && flip ? -1 : 1;
      const first = this.pos.n / 3;
      let i3 = this.pos.add(n * 3), i2 = this.lab.add(n * 2), i4 = this.col.add(n * 4);
      this.nor.add(n * 3);
      for (const g of [this.tin, this.sur, this.det, this.aux]) g.add(n * 4);
      const pos = this.pos.a, nor = this.nor.a, lab = this.lab.a, col = this.col.a, tin = this.tin.a, sur = this.sur.a, det = this.det.a, aux = this.aux.a;
      const cell = clamp((s.cell ?? 0.03) / 0.2), ink = s.ink ?? 0;
      for (let i = 0; i < n; i++, i3 += 3, i2 += 2, i4 += 4) {
        const k = i * 3, u = uv[i * 2], v = uv[i * 2 + 1];
        P.x = W[k]; P.y = W[k + 1]; P.z = W[k + 2];
        P.nx = N[k] * sg; P.ny = N[k + 1] * sg; P.nz = N[k + 2] * sg;
        P.lx = p[k]; P.ly = p[k + 1]; P.lz = p[k + 2];
        P.u = u; P.v = v;
        P.r = base[0]; P.g = base[1]; P.b = base[2];
        P.a = s.alpha ?? 1;
        P.tr = tint[0]; P.tg = tint[1]; P.tb = tint[2];
        P.rough = s.rough ?? 0.6; P.metal = s.metal ?? 0; P.glow = s.glow ?? 0; P.sheen = s.sheen ?? 0;
        P.dx = s.turn ? v * ev : u * eu;
        P.dy = s.turn ? u * eu : v * ev;
        P.det = s.det ?? 0; P.amt = s.amt ?? 1;
        P.phase = s.phase ?? 0; P.pulse = s.pulse ?? 0;
        P.sway = typeof s.sway === 'number' ? s.sway : 0;
        if (typeof s.sway === 'function') P.sway = s.sway(P);
        s.paint?.(P);
        pos[i3] = P.x; pos[i3 + 1] = P.y; pos[i3 + 2] = P.z;
        nor[i3] = P.nx; nor[i3 + 1] = P.ny; nor[i3 + 2] = P.nz;
        if (rect) {
          lab[i2] = lerp(rect.u0, rect.u1, u);
          lab[i2 + 1] = lerp(rect.v0, rect.v1, v);
        }
        col[i4] = P.r; col[i4 + 1] = P.g; col[i4 + 2] = P.b; col[i4 + 3] = P.a;
        tin[i4] = P.tr; tin[i4 + 1] = P.tg; tin[i4 + 2] = P.tb; tin[i4 + 3] = cell;
        sur[i4] = P.rough; sur[i4 + 1] = P.metal; sur[i4 + 2] = P.glow; sur[i4 + 3] = P.sheen;
        det[i4] = P.dx; det[i4 + 1] = P.dy; det[i4 + 2] = P.det; det[i4 + 3] = P.amt;
        aux[i4] = P.sway; aux[i4 + 1] = P.phase; aux[i4 + 2] = P.pulse; aux[i4 + 3] = ink;
      }
      for (let t = 0; t < idx.length; t += 3) {
        if (flip) this.idx.push(first + idx[t], first + idx[t + 2], first + idx[t + 1]);
        else this.idx.push(first + idx[t], first + idx[t + 1], first + idx[t + 2]);
      }
    }
    return this;
  }

  /**
   * Multiplies ambient occlusion into the vertex colours. The prop is splatted into a blurred voxel grid of surface
   * density, which is then sampled one radius away from each vertex: crevices and overlaps go dark, open skin stays clean.
   */
  private occlude(strength: number, R: number) {
    const { idx } = this, pos = this.pos.a, nor = this.nor.a, col = this.col.a, tin = this.tin.a, count = this.pos.n / 3;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) {
      const v = pos[i * 3 + c];
      if (v < lo[c]) lo[c] = v;
      if (v > hi[c]) hi[c] = v;
    }
    const g = R / 2;
    const dim = lo.map((v, i) => Math.ceil((hi[i] - v) / g) + 7);
    const [nx, ny, nz] = dim;
    let A = new Float32Array(nx * ny * nz);
    const put = (x: number, y: number, z: number, w: number) => {
      A[Math.round((x - lo[0]) / g) + 3 + nx * (Math.round((y - lo[1]) / g) + 3 + ny * (Math.round((z - lo[2]) / g) + 3))] += w;
    };
    for (let r = 0; r < this.runs.length; r++) {
      const w = this.runs[r].weight;
      for (let t = this.runs[r].at; t < (this.runs[r + 1]?.at ?? idx.length); t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
        const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
        const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, area = Math.sqrt(nx * nx + ny * ny + nz * nz) / 2;
        const k = clamp(Math.ceil(area / (g * g * 0.4)), 1, 400);
        for (let i = 0; i < k; i++) {
          let s = (i + 0.5) / k, l = (i * 0.618034 + 0.31) % 1;
          if (s + l > 1) {
            s = 1 - s;
            l = 1 - l;
          }
          put(pos[a] + ux * s + vx * l, pos[a + 1] + uy * s + vy * l, pos[a + 2] + uz * s + vz * l, (area / k / (g * g)) * w);
        }
      }
    }
    for (const st of [1, nx, nx * ny, 1, nx, nx * ny]) {
      const B = new Float32Array(A.length);
      for (let i = st; i < A.length - st; i++) B[i] = A[i] * 0.5 + (A[i - st] + A[i + st]) * 0.25;
      A = B;
    }
    const sample = (x: number, y: number, z: number) => {
      x = clamp((x - lo[0]) / g + 3, 0, nx - 1.001);
      y = clamp((y - lo[1]) / g + 3, 0, ny - 1.001);
      z = clamp((z - lo[2]) / g + 3, 0, nz - 1.001);
      const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = x - i, b = y - j, c = z - k;
      const o = i + nx * (j + ny * k);
      const l = (p: number) => lerp(lerp(A[p], A[p + 1], a), lerp(A[p + nx], A[p + nx + 1], a), b);
      return lerp(l(o), l(o + nx * ny), c);
    };
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      const d = sample(pos[k] + nor[k] * R, pos[k + 1] + nor[k + 1] * R, pos[k + 2] + nor[k + 2] * R);
      // An isolated plane reads about 0.07 at this distance.
      const ao = 1 - strength * clamp((d - 0.09) * 1.7, 0, 0.8);
      for (let c = 0; c < 3; c++) {
        col[i * 4 + c] *= ao;
        tin[i * 4 + c] *= ao;
      }
    }
  }

  /**
   * `ao` 0..1 bakes occlusion with a reach of `reach` metres. Parts smaller than `shadow` metres go to the end of the
   * index buffer and are left out of the shadow pass (see `userData.shadowCount`).
   */
  build(o: { ao?: number; reach?: number; shadow?: number } = {}): THREE.BufferGeometry {
    if ((o.ao ?? 1) > 0) this.occlude(o.ao ?? 1, o.reach ?? 0.05);
    const g = new THREE.BufferGeometry();
    const n = this.pos.n / 3;
    const pack = (src: Grow, out: Uint8Array | Uint16Array, max: number, root = false) => {
      const a = src.a;
      for (let i = 0; i < out.length; i++) {
        const v = a[i] <= 0 ? 0 : a[i] >= 1 ? 1 : a[i];
        out[i] = (root ? Math.sqrt(v) : v) * max + 0.5;
      }
      return new THREE.BufferAttribute(out, 4, true);
    };
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.a.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.a.slice(0, n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.lab.a.slice(0, n * 2), 2));
    g.setAttribute('color', pack(this.col, new Uint16Array(n * 4), 65535));
    // Square-root encoding keeps dark pattern colours precise in 8 bits.
    g.setAttribute('aTint', pack(this.tin, new Uint8Array(n * 4), 255, true));
    g.setAttribute('aSurf', pack(this.sur, new Uint8Array(n * 4), 255));
    g.setAttribute('aDet', new THREE.BufferAttribute(this.det.a.slice(0, n * 4), 4));
    g.setAttribute('aAux', pack(this.aux, new Uint8Array(n * 4), 255));

    const index = n < 65536 ? new Uint16Array(this.idx.length) : new Uint32Array(this.idx.length);
    const least = o.shadow ?? 0.09;
    let at = 0;
    for (const big of [true, false]) {
      this.runs.forEach((r, i) => {
        if (r.size >= least !== big) return;
        for (let t = r.at, end = this.runs[i + 1]?.at ?? this.idx.length; t < end; t++) index[at++] = this.idx[t];
      });
      if (big) g.userData.shadowCount = at;
    }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Shares normals between coincident vertices (seams, poles, rounded-box edges). */
function weld(W: Float32Array, N: Float32Array, n: number) {
  const first = new Map<number, number>();
  const rep = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = i * 3;
    const key = ((Math.round(W[k] * 8192) + 65536) * 131072 + Math.round(W[k + 1] * 8192) + 65536) * 131072 + Math.round(W[k + 2] * 8192) + 65536;
    const f = first.get(key);
    if (f === undefined) {
      first.set(key, i);
      rep[i] = i;
    } else {
      rep[i] = f;
      for (let c = 0; c < 3; c++) N[f * 3 + c] += N[k + c];
    }
  }
  for (let i = 0; i < n; i++) if (rep[i] !== i) for (let c = 0; c < 3; c++) N[i * 3 + c] = N[rep[i] * 3 + c];
}
