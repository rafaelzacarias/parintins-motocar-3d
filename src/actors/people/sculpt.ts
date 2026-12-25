/**
 * Mesh sculpting kit for the characters: signed-distance shapes, lofts and tubes that carry everything the people
 * shader needs per vertex (joint weights, colour slot, body-part bit, morph targets, baked occlusion).
 *
 * A model is authored once as code and evaluated three times with different `shape` values; the differences become
 * the "feminine" and "heavy" morph targets.
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep as ss } from '../../core/math';
import { RIG, type V3 } from './rig';

const TAU = Math.PI * 2;

/** Morph state while authoring: F 0 masculine .. 1 feminine, G 0 slim .. 1 heavy. */
export const shape = { F: 0, G: 0 };
export const fx = (masc: number, fem: number) => masc + (fem - masc) * shape.F;
export const ft = (v: number) => v * shape.G;

// ---------------------------------------------------------------- distance functions

export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
export const ell = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
  x -= cx;
  y -= cy;
  z -= cz;
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
};
export const sph = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) => Math.hypot(x - cx, y - cy, z - cz) - r;
export const cap = (x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r0: number, r1 = r0) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - lerp(r0, r1, t);
};

export type Sdf = (x: number, y: number, z: number) => number;

/** Distance along a ray (from an inside point) to the outermost surface, marching inwards from `far`. */
export function cast(sdf: Sdf, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far = 0.42): number {
  let r = far;
  for (let i = 0; i < 48; i++) {
    const d = sdf(ox + dx * r, oy + dy * r, oz + dz * r);
    if (d < 1e-4) break;
    r -= d * 0.92;
    if (r <= 0) return 0;
  }
  return r;
}

export function gradient(sdf: Sdf, x: number, y: number, z: number, e = 0.0015): V3 {
  const gx = sdf(x + e, y, z) - sdf(x - e, y, z);
  const gy = sdf(x, y + e, z) - sdf(x, y - e, z);
  const gz = sdf(x, y, z + e) - sdf(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}

/** Smooth interpolation through sorted [x, y] keys, clamped at the ends. */
export function key(x: number, k: readonly (readonly [number, number])[]): number {
  if (x <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (x > k[i][0]) continue;
    const slope = (j: number) => {
      if (j <= 0 || j >= k.length - 1) return 0;
      const a = (k[j][1] - k[j - 1][1]) / (k[j][0] - k[j - 1][0]);
      const b = (k[j + 1][1] - k[j][1]) / (k[j + 1][0] - k[j][0]);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    const h = k[i][0] - k[i - 1][0];
    const t = (x - k[i - 1][0]) / h;
    const t2 = t * t, t3 = t2 * t;
    return k[i - 1][1] * (2 * t3 - 3 * t2 + 1) + slope(i - 1) * h * (t3 - 2 * t2 + t) + k[i][1] * (3 * t2 - 2 * t3) + slope(i) * h * (t3 - t2);
  }
  return k[k.length - 1][1];
}

// ---------------------------------------------------------------- skinning

/** limb: 0 torso, 1/2 left/right arm, 3/4 left/right leg, 5 head, 6 blend of both hips. */
export interface Skin {
  limb: number;
  /** Follows the owner's arm-length or head-size setting. */
  own: number;
  /** Weights along the chain, root joint first. For limb 6: [weight, 0 = left hip .. 1 = right hip]. */
  w: [number, number, number, number];
  spine: number;
}
export type SkinFn = (x: number, y: number, z: number) => Skin;

const armW = (ax: number): [number, number, number, number] => [ss(0.115, 0.235, ax), ss(0.375, 0.47, ax), ss(0.622, 0.668, ax), 0];

export const SKIN = {
  torso: (x, y) =>
    y > 1.12
      ? { limb: x > 0 ? 1 : 2, own: 0, w: [0.34 * ss(0.07, 0.18, Math.abs(x)) * ss(1.17, 1.32, y), 0, 0, 0], spine: ss(0.93, 1.17, y) }
      : { limb: 6, own: 0, w: [0.42 * (1 - ss(0.8, 1.0, y)), ss(0.07, -0.07, x), 0, 0], spine: ss(0.93, 1.17, y) },
  arm: (x) => ({ limb: x > 0 ? 1 : 2, own: 1, w: armW(Math.abs(x)), spine: 1 }),
  /** Rigidly held in a hand. */
  grip: (x) => ({ limb: x > 0 ? 1 : 2, own: 1, w: [1, 1, 1, 0], spine: 1 }),
  leg: (x, y) => ({ limb: x > 0 ? 3 : 4, own: 0, w: [1 - ss(0.76, 0.93, y), 1 - ss(0.41, 0.515, y), 1 - ss(0.07, 0.125, y), 0], spine: 0 }),
  foot: (x) => ({ limb: x > 0 ? 3 : 4, own: 0, w: [1, 1, 1, 0], spine: 0 }),
  pants: (x, y) =>
    y > 0.785
      ? { limb: 6, own: 0, w: [1 - ss(0.76, 0.93, y), ss(0.05, -0.05, x), 0, 0], spine: 0 }
      : { limb: x > 0 ? 3 : 4, own: 0, w: [1 - ss(0.76, 0.93, y), 1 - ss(0.41, 0.515, y), 1 - ss(0.07, 0.125, y), 0], spine: 0 },
  skirt: (x, y) => ({ limb: 6, own: 0, w: [1 - ss(0.74, 0.965, y), ss(0.1, -0.1, x), 0, 0], spine: 0 }),
  head: () => ({ limb: 5, own: 1, w: [1, 0, 0, 0], spine: 1 }),
  neck: (_x, y) => ({ limb: 5, own: 0, w: [ss(1.37, 1.465, y), 0, 0, 0], spine: 1 }),
  /** Hair that rests on the shoulders. */
  mane: (_x, y) => ({ limb: 5, own: 1, w: [lerp(0.3, 1, ss(1.3, 1.5, y)), 0, 0, 0], spine: 1 }),
  chest: () => ({ limb: 0, own: 0, w: [0, 0, 0, 0], spine: 1 }),
} satisfies Record<string, SkinFn>;

// ---------------------------------------------------------------- mesh builder

export interface GridOpts {
  /** u runs around a closed ring. */
  wrap?: boolean;
  /** Closes the v = 0 (bit 1) and v = 1 (bit 2) ends. */
  caps?: number;
  flip?: boolean;
  /** Adds the back side of an open sheet. */
  two?: boolean;
  normal?: Sdf;
  /** Light that gets there, 0..1. Zero or less is ink, and the further below the wider the line grows into the next row. */
  ao?: (u: number, v: number) => number;
  uv?: (u: number, v: number) => [number, number];
  skin?: SkinFn;
}

export class Sculpt {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly uv: number[] = [];
  readonly ao: number[] = [];
  readonly skins: Skin[] = [];
  readonly part: number[] = [];
  readonly slot: number[] = [];
  readonly idx: number[] = [];
  private curPart = 0;
  private curSlot = 0;
  private curSkin: SkinFn = SKIN.torso;

  /** @param q density of the segment counts, @param fine keeps fingers, folds and trinkets. */
  constructor(readonly q: number, readonly fine: boolean) {}

  /** Selects the body-part bit, material slot and skinning of what follows. */
  use(part: number, slot: number, skin: SkinFn): this {
    this.curPart = part;
    this.curSlot = slot;
    this.curSkin = skin;
    return this;
  }

  /** Scales a segment count by the mesh density. */
  n(count: number, min = 3): number {
    return Math.max(min, Math.round(count * this.q));
  }

  /** Smooth parametric patch with nu x nv cells. */
  grid(nu: number, nv: number, f: (u: number, v: number) => V3, o: GridOpts = {}): this {
    const cols = nu + 1;
    const P: V3[] = [];
    const uv: [number, number][] = [];
    const ao: number[] = [];
    const rep: number[] = [];
    for (let j = 0; j <= nv; j++) {
      const row = P.length;
      let flat = true;
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv;
        const p = o.wrap && i === nu ? P[row] : f(u, v);
        P.push(p);
        uv.push(o.uv ? o.uv(u, v) : [u, v]);
        ao.push(o.ao ? o.ao(u, v) : 1);
        rep.push(o.wrap && i === nu ? row : row + i);
        if (Math.hypot(p[0] - P[row][0], p[1] - P[row][1], p[2] - P[row][2]) > 1e-5) flat = false;
      }
      if (flat) for (let i = 0; i <= nu; i++) rep[row + i] = row;
    }
    const tri: number[] = [];
    const add = (a: number, b: number, c: number) => {
      if (rep[a] !== rep[b] && rep[b] !== rep[c] && rep[a] !== rep[c]) tri.push(a, b, c);
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * cols + i;
      add(a, a + 1, a + cols);
      add(a + 1, a + cols + 1, a + cols);
    }
    const centre = (row: number): V3 => {
      const c: V3 = [0, 0, 0];
      for (let i = 0; i < nu; i++) for (let k = 0; k < 3; k++) c[k] += P[row * cols + i][k] / nu;
      return c;
    };
    for (const end of [0, nv]) {
      if (!((o.caps ?? 0) & (end ? 2 : 1))) continue;
      const c = P.length;
      P.push(centre(end));
      uv.push([0.5, end ? 1 : 0]);
      ao.push(ao[end * cols]);
      rep.push(c);
      for (let i = 0; i < nu; i++) end ? add(end * cols + i, end * cols + i + 1, c) : add(i + 1, i, c);
    }

    let flip = !!o.flip;
    if (o.wrap) {
      // Closed surfaces orient themselves by the sign of their volume.
      let vol = 0;
      const o0 = centre(Math.floor(nv / 2));
      const s = (i: number, k: number) => P[i][k] - o0[k];
      for (let t = 0; t < tri.length; t += 3) {
        const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]];
        vol += s(a, 0) * (s(b, 1) * s(c, 2) - s(b, 2) * s(c, 1)) - s(a, 1) * (s(b, 0) * s(c, 2) - s(b, 2) * s(c, 0)) + s(a, 2) * (s(b, 0) * s(c, 1) - s(b, 1) * s(c, 0));
      }
      flip = vol < 0;
    }
    if (flip) for (let t = 0; t < tri.length; t += 3) [tri[t + 1], tri[t + 2]] = [tri[t + 2], tri[t + 1]];

    const N: V3[] = P.map(() => [0, 0, 0]);
    for (let t = 0; t < tri.length; t += 3) {
      const a = P[tri[t]], b = P[tri[t + 1]], c = P[tri[t + 2]];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      const n: V3 = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
      for (let k = 0; k < 3; k++) {
        const r = N[rep[tri[t + k]]];
        r[0] += n[0];
        r[1] += n[1];
        r[2] += n[2];
      }
    }
    const base = this.pos.length / 3;
    P.forEach((p, i) => {
      let n = N[rep[i]];
      if (o.normal) n = gradient(o.normal, p[0], p[1], p[2]);
      this.vert(p, n, uv[i], ao[i], o.skin);
    });
    for (const t of tri) this.idx.push(base + t);
    if (o.two) {
      const back = this.pos.length / 3;
      P.forEach((p, i) => this.vert(p, [-N[rep[i]][0], -N[rep[i]][1], -N[rep[i]][2]], uv[i], ao[i], o.skin));
      for (let t = 0; t < tri.length; t += 3) this.idx.push(back + tri[t], back + tri[t + 2], back + tri[t + 1]);
    }
    return this;
  }

  private vert(p: V3, n: V3, uv: [number, number], ao: number, skin = this.curSkin) {
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0] / l, n[1] / l, n[2] / l);
    this.uv.push(uv[0], uv[1]);
    this.ao.push(ao);
    this.skins.push(skin(p[0], p[1], p[2]));
    this.part.push(this.curPart);
    this.slot.push(this.curSlot);
  }

  /** Tube along a path. `r` may be a list of [across, along-up] radii; `up` fixes the roll of the cross-section. */
  tube(path: V3[], r: (number | [number, number])[], seg: number, o: GridOpts & { up?: V3 } = {}): this {
    const P = path.map((p) => new THREE.Vector3(...p));
    const n = new THREE.Vector3(...(o.up ?? [0.13, 0.31, 0.94]));
    const frames = P.map((_, i) => {
      const t = new THREE.Vector3().subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
      n.addScaledVector(t, -n.dot(t)).normalize();
      return { a: new THREE.Vector3().crossVectors(t, n), b: n.clone() };
    });
    return this.grid(seg, path.length - 1, (u, v) => {
      const i = Math.round(v * (path.length - 1));
      const R = r[i];
      const [ra, rb] = typeof R === 'number' ? [R, R] : R;
      const c = Math.cos(u * TAU) * ra, s = Math.sin(u * TAU) * rb;
      const { a, b } = frames[i];
      return [P[i].x + a.x * c + b.x * s, P[i].y + a.y * c + b.y * s, P[i].z + a.z * c + b.z * s];
    }, { wrap: true, caps: 3, ...o });
  }

  ball(c: V3, rx: number, ry: number, rz: number, nu: number, nv: number, o: GridOpts = {}): this {
    return this.grid(nu, nv, (u, v) => {
      const a = u * TAU, p = v * Math.PI;
      return [c[0] + Math.sin(p) * Math.sin(a) * rx, c[1] + Math.cos(p) * ry, c[2] + Math.sin(p) * Math.cos(a) * rz];
    }, { wrap: true, ...o });
  }

  /** Box with flat faces; `m` optionally transforms its corners. */
  box(c: V3, w: number, h: number, d: number, m?: THREE.Matrix4): this {
    const v = new THREE.Vector3();
    const at = (x: number, y: number, z: number): V3 => {
      v.set((x * w) / 2, (y * h) / 2, (z * d) / 2);
      if (m) v.applyMatrix4(m);
      return [c[0] + v.x, c[1] + v.y, c[2] + v.z];
    };
    const face = (f: (a: number, b: number) => V3) => this.grid(1, 1, (a, b) => f(a * 2 - 1, b * 2 - 1));
    face((a, b) => at(a, b, 1));
    face((a, b) => at(-a, b, -1));
    face((a, b) => at(1, b, -a));
    face((a, b) => at(-1, b, a));
    face((a, b) => at(a, 1, -b));
    face((a, b) => at(a, -1, b));
    return this;
  }

  /** Runs `fn` for the left side and adds its mirror image on the right. */
  mirror(fn: () => void): this {
    const v0 = this.pos.length / 3, i0 = this.idx.length;
    fn();
    const v1 = this.pos.length / 3, i1 = this.idx.length;
    const swap = [0, 2, 1, 4, 3, 5, 6];
    for (let i = v0; i < v1; i++) {
      this.pos.push(-this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      this.nor.push(-this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]);
      this.uv.push(this.uv[i * 2], this.uv[i * 2 + 1]);
      this.ao.push(this.ao[i]);
      const s = this.skins[i];
      this.skins.push({ ...s, limb: swap[s.limb], w: s.limb === 6 ? [s.w[0], 1 - s.w[1], 0, 0] : s.w });
      this.part.push(this.part[i]);
      this.slot.push(this.slot[i]);
    }
    for (let i = i0; i < i1; i += 3) this.idx.push(this.idx[i] + v1 - v0, this.idx[i + 2] + v1 - v0, this.idx[i + 1] + v1 - v0);
    return this;
  }
}

// ---------------------------------------------------------------- packing

/** Coarse body used only to bake ambient occlusion. */
const proxy: Sdf = (x, y, z) => {
  const ax = Math.abs(x), k = 0.03;
  let d = ell(x, y, z, 0, RIG.headY + 0.005, 0, 0.118, 0.14, 0.115);
  d = smin(d, cap(x, y, z, 0, 1.33, -0.012, 0, 1.48, -0.006, 0.048), k);
  d = smin(d, smin(ell(x, y, z, 0, 1.19, -0.005, 0.15, 0.17, 0.1), ell(x, y, z, 0, 0.94, -0.004, 0.148, 0.16, 0.1), 0.08), k);
  d = smin(d, cap(ax, y, z, RIG.shX, RIG.shY, RIG.shZ, 0.64, RIG.shY, RIG.shZ, 0.05, 0.028), k);
  return smin(d, cap(ax, y, z, 0.088, 0.82, 0, 0.094, 0.1, 0, 0.075, 0.04), k);
};

/** Openness of a surface point: how much slower than in free space the distance grows along its normal. */
function occlusion(p: V3, n: V3): number {
  const d0 = proxy(p[0], p[1], p[2]);
  let o = 0;
  let w = 0.5;
  for (const d of [0.03, 0.07, 0.13]) {
    o += w * clamp(1 - (proxy(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d) - d0) / d, 0, 1.6);
    w *= 0.7;
  }
  return clamp(1.04 - o * 0.55, 0.3, 1);
}

/** Octahedral encoding, two components in -1..1. */
function oct(n: ArrayLike<number>, i: number): [number, number] {
  const x = n[i], y = n[i + 1], z = n[i + 2];
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  const u = x / l, v = y / l;
  return z >= 0 ? [u, v] : [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1)];
}

/** Evaluates the author function for each morph target and packs the vertex buffers described in material.ts. */
export function buildGeometry(author: (s: Sculpt) => void, q: number, fine: boolean): THREE.InstancedBufferGeometry {
  const run = (F: number, G: number) => {
    shape.F = F;
    shape.G = G;
    const s = new Sculpt(q, fine);
    author(s);
    return s;
  };
  const fem = run(1, 0);
  const fat = run(0, 1);
  const base = run(0, 0);
  const n = base.pos.length / 3;
  const pos = new Float32Array(base.pos);
  const nor = new Int16Array(n * 4);
  const nor2 = new Int16Array(n * 2);
  const dFem = new Float32Array(n * 4);
  const dFat = new Float32Array(n * 4);
  const w = new Float32Array(n * 4);
  const code = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const k = i * 3;
    const [a, b] = oct(fem.nor, k);
    for (let j = 0; j < 3; j++) nor[i * 4 + j] = base.nor[k + j] * 32767;
    nor2[i * 2] = a * 32767;
    nor2[i * 2 + 1] = b * 32767;
    for (let j = 0; j < 3; j++) {
      dFem[i * 4 + j] = fem.pos[k + j] - base.pos[k + j];
      dFat[i * 4 + j] = fat.pos[k + j] - base.pos[k + j];
    }
    const s = base.skins[i];
    // Nothing gets less light than an inked edge: see `ao` in GridOpts.
    dFem[i * 4 + 3] = base.ao[i] <= 0 ? base.ao[i] : base.ao[i] * occlusion([base.pos[k], base.pos[k + 1], base.pos[k + 2]], [base.nor[k], base.nor[k + 1], base.nor[k + 2]]);
    dFat[i * 4 + 3] = s.spine;
    w.set(s.w, i * 4);
    code.set([base.part[i] + 64 * base.slot[i] + 4096 * s.limb, s.own, base.uv[i * 2], base.uv[i * 2 + 1]], i * 4);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // three falls back to flat shading when there is no attribute called `normal`.
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aNor', new THREE.BufferAttribute(nor2, 2, true));
  g.setAttribute('aFem', new THREE.BufferAttribute(dFem, 4));
  g.setAttribute('aFat', new THREE.BufferAttribute(dFat, 4));
  g.setAttribute('aW', new THREE.BufferAttribute(w, 4));
  g.setAttribute('aCode', new THREE.BufferAttribute(code, 4));
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(base.idx) : new Uint32Array(base.idx), 1));
  return g;
}

/** Index buffer holding only the triangles of some body parts, over the same vertices. */
export function subset(g: THREE.BufferGeometry, keep: (part: number) => boolean): THREE.BufferAttribute {
  const code = g.getAttribute('aCode'), idx = g.getIndex()!;
  const out: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    if (keep(code.getX(a) % 64)) out.push(a, idx.getX(i + 1), idx.getX(i + 2));
  }
  return new THREE.BufferAttribute(new Uint16Array(out), 1);
}
