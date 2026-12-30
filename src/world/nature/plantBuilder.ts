/** Geometry kit for plants: leaf cards, bark tubes, fronds and crowns, all mapped to the shared leaf atlas. */
import * as THREE from 'three';
import { TAU, lerp } from '../../core/math';
import type { Rng } from '../../core/rng';
import { cellUV, type CellName } from './leafAtlas';

export type V3 = [number, number, number];

/** Shading of one vertex. */
export interface Surf {
  /** Baked occlusion: 0 buried in the crown, 1 open sky. */
  ao?: number;
  /** Light shining through the leaf; 0 for wood. */
  glow?: number;
  flutter?: number;
  /** 0 = rigid, 1 = free tip of a tall tree. */
  sway?: number;
  tint?: V3;
  /** Share of the per-plant tint this part takes. */
  dye?: number;
}

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Colour of a surface mapped to the `flat` cell. */
export const paint = (hex: number) => new THREE.Color(hex).toArray() as V3;

export class PlantBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private fol: number[] = [];
  private col: number[] = [];
  private solid: number[] = [];
  /** Triangles left out of the shadow pass: every other leaf card. */
  private extra: number[] = [];
  private cards = 0;

  vert(p: V3, n: V3, uv: readonly [number, number], s: Surf): number {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2], 0);
    this.uv.push(uv[0], uv[1]);
    this.fol.push(s.ao ?? 1, s.glow ?? 0, s.flutter ?? 0, s.sway ?? 0);
    const t = s.tint ?? [1, 1, 1];
    this.col.push(t[0] / 2, t[1] / 2, t[2] / 2, s.dye ?? 0);
    return this.pos.length / 3 - 1;
  }

  tri(a: number, b: number, c: number, list = this.solid) {
    list.push(a, b, c);
  }

  /** Leaf cluster on a quad whose centre bulges along `facing`, so it never reads as a flat sheet. */
  card(c: V3, facing: V3, roll: number, w: number, h: number, cell: CellName, shadeAt: (p: V3) => { n: V3; s: Surf }, bulge = 0.24) {
    const f = norm(facing);
    let up: V3 = Math.abs(f[1]) > 0.96 ? [Math.sin(roll * 9), 0, Math.cos(roll * 9)] : [0, 1, 0];
    up = norm(add(up, f, -dot(up, f)));
    const right = cross(up, f);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const r = add(scale(right, cr), up, sr);
    const u = add(scale(up, cr), right, -sr);
    const list = this.cards++ % 2 ? this.extra : this.solid;
    const ids: number[] = [];
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      const p = add(add(c, r, (s - 0.5) * w), u, (t - 0.5) * h);
      const q = shadeAt(p);
      ids.push(this.vert(p, q.n, cellUV(cell, s, t), { flutter: 1, ...q.s }));
    }
    if (bulge > 0) {
      const p = add(c, f, bulge * Math.min(w, h));
      const q = shadeAt(p);
      const m = this.vert(p, q.n, cellUV(cell, 0.5, 0.5), { flutter: 0.45, ...q.s });
      for (let i = 0; i < 4; i++) this.tri(ids[i], ids[(i + 1) % 4], m, list);
    } else {
      this.tri(ids[0], ids[1], ids[2], list);
      this.tri(ids[0], ids[2], ids[3], list);
    }
  }

  /** A single flat leaf: base, one edge, tip, other edge. Too small to be worth a shadow. */
  blade(corners: [V3, V3, V3, V3], n: V3, s: Surf) {
    const [a, l, t, r] = corners.map((p, i) => this.vert(p, n, cellUV('flat', 0.5, 0.5), { ...s, flutter: [0.12, 0.5, 1, 0.5][i] }));
    this.tri(a, l, t, this.extra);
    this.tri(a, t, r, this.extra);
  }

  /** Bark tube along a polyline. `lobe` ripples the cross-section (root flare, fluted trunks). */
  tube(pts: V3[], radii: number[], sides: number, cell: CellName, surf: (p: V3, t: number) => Surf, o: { metres?: number; lobes?: number; lobe?: (i: number) => number; wraps?: number; cap?: boolean } = {}) {
    const metres = o.metres ?? 1.6;
    const wraps = o.wraps ?? 1;
    let side: V3 = [1, 0, 0];
    let v = 0, dir = 1;
    let prev = -1;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const t = norm(sub(b, a));
      side = norm(add(side, t, -dot(side, t)));
      const other = cross(t, side);
      if (i > 0) {
        let dv = Math.hypot(...sub(pts[i], pts[i - 1])) / metres;
        dv = Math.min(dv, 0.98);
        // The bark cell cannot wrap inside the atlas, so it ping-pongs along the trunk.
        if (v + dir * dv > 1 || v + dir * dv < 0) dir = -dir;
        v += dir * dv;
      }
      const base = this.pos.length / 3;
      const k = i / (pts.length - 1);
      for (let j = 0; j <= sides; j++) {
        const w = (j / sides) * TAU;
        const amp = o.lobe ? o.lobe(i) : 0;
        const r = radii[i] * (1 + amp * Math.cos(w * (o.lobes ?? 5) + 0.7));
        const n = norm(add(scale(side, Math.cos(w)), other, Math.sin(w)));
        const p = add(pts[i], n, r);
        const f = (j / sides) * wraps;
        const s = wraps === 1 ? f : Math.abs(((f + 1) % 2) - 1);
        this.vert(p, n, cellUV(cell, s, v), surf(p, k));
      }
      if (prev >= 0) {
        for (let j = 0; j < sides; j++) {
          this.tri(prev + j, base + j, prev + j + 1);
          this.tri(prev + j + 1, base + j, base + j + 1);
        }
      }
      prev = base;
    }
    if (o.cap) {
      const end = pts[pts.length - 1];
      const t = norm(sub(end, pts[pts.length - 2]));
      const m = this.vert(add(end, t, radii[radii.length - 1] * 0.5), t, cellUV(cell, 0.5, 0.5), surf(end, 1));
      for (let j = 0; j < sides; j++) this.tri(prev + j, m, prev + j + 1);
    }
  }

  /** Arching strip folded along its rib: palm and fern fronds, banana leaves. Returns the tip. */
  frond(o: { base: V3; az: number; pitch: number; droop: number; len: number; half: number; segs: number; cell: CellName; fold: [number, number]; surf: (t: number) => Surf; curl?: number; power?: number; t0?: number }): V3 {
    let p = o.base;
    const sd: V3 = [Math.cos(o.az), 0, -Math.sin(o.az)];
    let prev = -1;
    const n = o.segs;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const e = o.pitch - o.droop * Math.pow(t, o.power ?? 1.3);
      const az = o.az + (o.curl ?? 0) * t;
      const tan: V3 = [Math.cos(e) * Math.sin(az), Math.sin(e), Math.cos(e) * Math.cos(az)];
      if (i > 0) p = add(p, tan, o.len / n);
      const upN = norm(cross(tan, sd));
      const up = upN[1] < -0.2 ? scale(upN, -1) : upN;
      const fold = lerp(o.fold[0], o.fold[1], t);
      const s = o.surf(t);
      const tt = lerp(o.t0 ?? 0, 1, t);
      const base = this.pos.length / 3;
      for (const side of [-1, 0, 1]) {
        const q = side ? add(add(p, sd, side * o.half * Math.cos(fold)), up, o.half * Math.sin(fold)) : p;
        const nn = norm(add(add(scale(up, 0.85), sd, side * (0.35 - fold * 0.4)), [0, 0.25, 0]));
        this.vert(q, nn, cellUV(o.cell, 0.5 + side * 0.5, tt), side ? { ...s, flutter: (s.flutter ?? 0) * 1.25 } : s);
      }
      if (prev >= 0) {
        for (let k = 0; k < 2; k++) {
          this.tri(prev + k, prev + k + 1, base + k);
          this.tri(prev + k + 1, base + k + 1, base + k);
        }
      }
      prev = base;
    }
    return p;
  }

  /** Coarse ellipsoid used for opaque crown cores and fruit. */
  blob(c: V3, r: V3, seg: number, rings: number, cell: CellName, shadeAt: (p: V3, n: V3) => { n: V3; s: Surf }, o: { rough?: number; rng?: Rng; bottom?: number; skip?: (tri: V3[]) => boolean } = {}) {
    const max = Math.PI * (o.bottom ?? 1);
    const face = (...ids: [number, number, number]) => {
      if (!o.skip?.(ids.map((i) => this.pos.slice(i * 3, i * 3 + 3) as V3))) this.tri(...ids);
    };
    const at = (a: number, w: number, k: number): number => {
      const n: V3 = [Math.sin(a) * Math.cos(w), Math.cos(a), Math.sin(a) * Math.sin(w)];
      const p: V3 = [c[0] + n[0] * r[0] * k, c[1] + n[1] * r[1] * k, c[2] + n[2] * r[2] * k];
      const q = shadeAt(p, n);
      const d = (a / Math.PI) * 0.62;
      return this.vert(p, q.n, cellUV(cell, 0.5 + Math.cos(w) * d * 0.8, 0.5 + Math.sin(w) * d * 0.8), q.s);
    };
    const jitter = () => (o.rng && o.rough ? 1 + o.rng.range(-o.rough, o.rough) : 1);
    const top = at(0, 0, jitter());
    let prev: number[] = [];
    for (let i = 1; i <= rings; i++) {
      const closed = i === rings && (o.bottom ?? 1) === 1;
      const a = (i / rings) * max;
      const cur: number[] = [];
      if (closed) {
        const m = at(Math.PI, 0, 1);
        for (let j = 0; j < seg; j++) face(prev[j], prev[(j + 1) % seg], m);
        break;
      }
      for (let j = 0; j < seg; j++) cur.push(at(a, ((j + (i % 2) * 0.5) / seg) * TAU, jitter()));
      for (let j = 0; j < seg; j++) {
        const k = (j + 1) % seg;
        if (i === 1) face(top, cur[k], cur[j]);
        else if (i % 2 === 0) {
          face(prev[j], prev[k], cur[j]);
          face(prev[k], cur[k], cur[j]);
        } else {
          face(prev[j], cur[k], cur[j]);
          face(prev[j], prev[k], cur[k]);
        }
      }
      prev = cur;
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const n = this.pos.length / 3;
    const i8 = Int8Array.from(this.nor, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127));
    const u16 = Uint16Array.from(this.uv, (v) => Math.round(v * 65535));
    const u8 = (a: number[]) => Uint8Array.from(a, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(i8, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(u16, 2, true));
    g.setAttribute('aFol', new THREE.BufferAttribute(u8(this.fol), 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(u8(this.col), 4, true));
    const idx = this.solid.concat(this.extra);
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), 1));
    g.userData.shadowCount = this.solid.length;
    return g;
  }

  get triangles() {
    return (this.solid.length + this.extra.length) / 3;
  }
}

// ------------------------------------------------------------ crowns

/** A clump of foliage at the end of a limb. Crowns are unions of these, which gives them lumpy natural outlines. */
export interface Puff {
  c: V3;
  r: number;
  /** Vertical squash. */
  q?: number;
}

export interface CrownStyle {
  cells: CellName[];
  /** Card size in metres. */
  size: number;
  /** Cards per puff. */
  n: number;
  bulge?: number;
  /** Radius of the opaque core relative to the puff; 0 leaves the crown airy. */
  core?: number;
  coreSeg?: number;
  coreRings?: number;
  sway: number;
  dye?: number;
  /** Lowest card direction (y of the unit vector). */
  floor?: number;
  tint?: V3;
  glow?: number;
  aspect?: number;
}

const RAYS: { d: V3; w: number }[] = [{ d: [0, 1, 0], w: 1.8 }];
for (let i = 0; i < 6; i++) {
  const a = (i / 6) * TAU;
  RAYS.push({ d: [Math.cos(a) * 0.72, 0.694, Math.sin(a) * 0.72], w: 1 });
  RAYS.push({ d: [Math.cos(a + 0.5) * 0.99, 0.12, Math.sin(a + 0.5) * 0.99], w: 0.55 });
}

/** How much sky reaches a point through the puffs, 0..1. */
export function skyAt(p: V3, puffs: Puff[], density = 0.62): number {
  let open = 0, total = 0;
  for (const { d, w } of RAYS) {
    let path = 0;
    for (const f of puffs) {
      const ox = p[0] - f.c[0], oy = p[1] - f.c[1], oz = p[2] - f.c[2];
      const r = f.r * 0.86;
      const b = ox * d[0] + oy * d[1] + oz * d[2];
      const disc = b * b - (ox * ox + oy * oy + oz * oz - r * r);
      if (disc <= 0) continue;
      const s = Math.sqrt(disc);
      if (s > b) path += s - b - Math.max(0, -b - s);
    }
    open += path > 0 ? w * Math.exp(-density * path) : w;
    total += w;
  }
  return open / total;
}

export function crown(b: PlantBuilder, rng: Rng, puffs: Puff[], o: CrownStyle) {
  let cx = 0, cy = 0, cz = 0, m = 0;
  for (const f of puffs) {
    const w = f.r ** 3;
    cx += f.c[0] * w;
    cy += f.c[1] * w;
    cz += f.c[2] * w;
    m += w;
  }
  const C: V3 = [cx / m, cy / m - puffs[0].r * 0.3, cz / m];
  const R = Math.max(...puffs.map((f) => Math.hypot(...sub(f.c, C)) + f.r));
  const floor = o.floor ?? -0.45;
  const glow = o.glow ?? 1;
  for (const f of puffs) {
    const q = f.q ?? 0.8;
    const normalAt = (p: V3): V3 => {
      const a = scale(sub(p, f.c), 0.62 / f.r);
      return norm(add(add(a, sub(p, C), 0.55 / R), [0, 0.2, 0]));
    };
    if (o.core) {
      const k = o.core;
      b.blob(f.c, [f.r * k, f.r * k * q, f.r * k], o.coreSeg ?? 6, o.coreRings ?? 3, 'mass', (p, n) => ({
        n: norm(add(normalAt(p), n, 0.5)),
        s: { ao: 0.36 + 0.5 * lerp(0.15, 0.6, n[1] * 0.5 + 0.5), glow: 0.6, sway: o.sway, tint: scale(o.tint ?? [1, 1, 1], 0.66), dye: o.dye ?? 1, flutter: 0.2 },
      }), { rng, rough: 0.14 });
    }
    const turn = rng.range(0, TAU);
    for (let i = 0; i < o.n; i++) {
      const y = 1 - ((i + 0.5) / o.n) * (1 - floor);
      const a = turn + i * 2.39996 + rng.range(-0.3, 0.3);
      const s = Math.sqrt(1 - y * y);
      const d: V3 = [Math.cos(a) * s, y, Math.sin(a) * s];
      const k = rng.range(0.7, 1.02);
      const p: V3 = [f.c[0] + d[0] * f.r * k, f.c[1] + d[1] * f.r * k * q, f.c[2] + d[2] * f.r * k];
      if (puffs.some((g) => g !== f && Math.hypot(...sub(p, g.c)) < g.r * 0.6)) continue;
      const face = add(add(d, [rng.range(-0.5, 0.5), rng.range(-0.3, 0.5), rng.range(-0.5, 0.5)]), [0, 0.22, 0]);
      const size = o.size * rng.range(0.82, 1.2);
      const tone = rng.range(0.8, 1.2), warm = rng.range(-0.1, 0.14);
      const base = o.tint ?? [1, 1, 1];
      const tint: V3 = [base[0] * tone * (1 + warm), base[1] * tone, base[2] * tone * (1 - warm)];
      const sky = 0.3 + 0.7 * skyAt(p, puffs);
      b.card(p, face, rng.range(-0.6, 0.6), size, size * (o.aspect ?? 1), rng.pick(o.cells), (v) => ({
        n: normalAt(v),
        s: { ao: Math.min(1, sky * (1 + (0.28 * (v[1] - p[1])) / size)), glow, sway: o.sway, tint, dye: o.dye ?? 1 },
      }), o.bulge ?? 0.24);
    }
  }
}

// ------------------------------------------------------------ cartoon crowns

export interface ToonCrown {
  /** Linear colours from the lowest clump to the highest. */
  low: V3;
  high: V3;
  /** Sprigs of pointed leaves per clump. */
  sprigs: number;
  /** Leaf length in metres. */
  leaf: number;
  sway: number;
}

/** Whether a point lies in a clump grown by `k`. */
export const inPuff = (p: V3, f: Puff, k = 1) => {
  const d = sub(p, f.c);
  return d[0] ** 2 + (d[1] / (f.q ?? 0.8)) ** 2 + d[2] ** 2 < (f.r * k) ** 2;
};

/** Sides and rings of a clump for each level of detail. */
const CLUMP = [[12, 6], [8, 4], [6, 3]] as const;

/**
 * Crown of solid, flatly coloured clumps. Clumps, colours and leaves come out the same for every `lod`, which only decides how
 * round the clumps are: nothing moves when a tree changes its model.
 */
export function toonCrown(b: PlantBuilder, rng: Rng, puffs: Puff[], o: ToonCrown, lod: number) {
  const [seg, rings] = CLUMP[lod];
  // A coarse ball lies inside the round one. Growing it by half the gap keeps the outline in place.
  const swell = 1 + (1 - Math.cos(Math.PI / seg)) / 2;
  const ys = puffs.map((f) => f.c[1]);
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  const mid: V3 = [puffs[0].c[0], lerp(y0, y1, 0.3), puffs[0].c[2]];
  for (const f of puffs) {
    const q = f.q ?? 0.8;
    const tone = rng.range(0.92, 1.08);
    const tint = scale(mix3(o.low, o.high, (f.c[1] - y0) / (y1 - y0 || 1)), tone);
    const normalAt = (p: V3): V3 => {
      const d = sub(p, f.c);
      return norm(add(add(norm([d[0], d[1] / q, d[2]]), norm(sub(p, mid)), 0.45), [0, 0.12, 0]));
    };
    b.blob(f.c, [f.r * swell, f.r * q * swell, f.r * swell], seg, rings, 'flat', (p) => ({
      n: normalAt(p), s: { glow: 1, flutter: 0.12, sway: o.sway, tint, dye: 1 },
    // Most of a clump is buried in its neighbours, where nobody will ever see it.
    }), { skip: (t) => puffs.some((g) => g !== f && t.every((p) => inPuff(p, g, 0.94))) });

    const turn = rng.range(0, TAU);
    for (let i = 0; i < o.sprigs; i++) {
      const y = lerp(0.75, -0.5, (i + 0.5) / o.sprigs);
      const a = turn + i * 2.39996 + rng.range(-0.35, 0.35);
      const s = Math.sqrt(1 - y * y);
      const d: V3 = [Math.cos(a) * s, y, Math.sin(a) * s];
      const shade = rng.pick([0.72, 1.22, 1.35]), size = o.leaf * rng.range(0.85, 1.2), spin = rng.range(-0.4, 0.4);
      const p: V3 = [f.c[0] + d[0] * f.r * 0.98, f.c[1] + d[1] * f.r * q * 0.98, f.c[2] + d[2] * f.r * 0.98];
      if (puffs.some((g) => g !== f && inPuff(p, g, 1.02))) continue;
      const n = normalAt(p);
      const side = norm(cross([0, 1, 0], d));
      // Leaves hang from the tip of a twig and spread like the fingers of a hand.
      const down = norm(add(cross(side, d), d, 0.75));
      // Past the last swap a sprig is a few pixels wide: one leaf stands for all three.
      for (const k of lod < 2 ? [-1, 0, 1] : [0]) {
        const w = spin + k * 0.75;
        const along = norm(add(scale(down, Math.cos(w)), side, Math.sin(w)));
        const wide = scale(norm(cross(along, d)), size * 0.17);
        const heart = add(add(p, along, size * 0.45), d, size * 0.06);
        const surf: Surf = { glow: 1, sway: o.sway, tint: scale(tint, shade), dye: 1 };
        b.blade([add(add(p, d, -0.14), along, size * -0.12), add(heart, wide), add(p, along, size * (k ? 0.85 : 1)), add(heart, wide, -1)], n, surf);
      }
    }
  }
}
