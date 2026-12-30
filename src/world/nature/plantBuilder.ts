/**
 * Geometry kit for plants, drawn like the rest of the game: flat colours and no texture. Crowns are unions of solid clumps,
 * leaves are folded blades with a light and a dark half.
 */
import * as THREE from 'three';
import { TAU, lerp } from '../../core/math';
import type { Rng } from '../../core/rng';

export type V3 = [number, number, number];

/** Shading of one vertex. */
export interface Surf {
  /** Linear colour. */
  tint: V3;
  /** Baked occlusion: 0 buried in the crown, 1 open sky. */
  ao?: number;
  /** Above 0 for leaves, which dissolve in front of the lens; 0 for wood. */
  glow?: number;
  flutter?: number;
  /** 0 = rigid, 1 = free tip of a tall tree. */
  sway?: number;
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

/** sRGB hex to the linear colour of a surface. */
export const paint = (hex: number) => new THREE.Color(hex).toArray() as V3;

/** Level of detail: full plant, reduced one, silhouette. All three share one skeleton and one set of colours. */
export type Lod = 0 | 1 | 2;

export interface LeafStyle {
  base: V3;
  az: number;
  pitch: number;
  /** How far the tip bends down from the pitch at the base, radians. */
  droop: number;
  len: number;
  half: number;
  segs: number;
  /** Angle of the two halves at the base and at the tip. */
  fold: [number, number];
  surf: (t: number) => Surf;
  curl?: number;
  power?: number;
  /** Half width along the leaf, 0..1. */
  shape?: (t: number) => number;
  /** Cuts the leaf into one pointed leaflet per segment and side, as on palms and ferns. */
  comb?: boolean;
}

const LANCE = (t: number) => Math.sin(Math.PI * Math.pow(t, 0.8));
/** Leaflets start short, reach full length early and taper towards the tip. */
const FEATHER = (t: number) => Math.pow(Math.sin(Math.PI * (0.1 + 0.82 * t)), 0.7);

export class PlantBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private fol: number[] = [];
  private col: number[] = [];
  private solid: number[] = [];
  /** Triangles left out of the shadow pass. */
  private extra: number[] = [];

  vert(p: V3, n: V3, s: Surf): number {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2], 0);
    this.fol.push(s.ao ?? 1, s.glow ?? 0, s.flutter ?? 0, s.sway ?? 0);
    this.col.push(s.tint[0] / 2, s.tint[1] / 2, s.tint[2] / 2, s.dye ?? 0);
    return this.pos.length / 3 - 1;
  }

  tri(a: number, b: number, c: number, list = this.solid) {
    list.push(a, b, c);
  }

  /** A single flat leaf: base, one edge, tip, other edge. Too small to be worth a shadow. */
  blade(corners: [V3, V3, V3, V3], n: V3, s: Surf) {
    const [a, l, t, r] = corners.map((p, i) => this.vert(p, n, { ...s, flutter: [0.12, 0.5, 1, 0.5][i] }));
    this.tri(a, l, t, this.extra);
    this.tri(a, t, r, this.extra);
  }

  /** Tube along a polyline. `lobe` ripples the cross-section (root flare, fluted trunks). */
  tube(pts: V3[], radii: number[], sides: number, surf: (p: V3) => Surf, o: { lobes?: number; lobe?: (i: number) => number } = {}) {
    let side: V3 = [1, 0, 0];
    let prev = -1;
    for (let i = 0; i < pts.length; i++) {
      const t = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
      side = norm(add(side, t, -dot(side, t)));
      const other = cross(t, side);
      const base = this.pos.length / 3;
      for (let j = 0; j <= sides; j++) {
        const w = (j / sides) * TAU;
        const r = radii[i] * (1 + (o.lobe ? o.lobe(i) : 0) * Math.cos(w * (o.lobes ?? 5) + 0.7));
        const n = norm(add(scale(side, Math.cos(w)), other, Math.sin(w)));
        const p = add(pts[i], n, r);
        this.vert(p, n, surf(p));
      }
      if (prev >= 0) {
        for (let j = 0; j < sides; j++) {
          this.tri(prev + j, base + j, prev + j + 1);
          this.tri(prev + j + 1, base + j, base + j + 1);
        }
      }
      prev = base;
    }
  }

  /** Arching leaf folded along its rib, one half lighter than the other. */
  leaf(o: LeafStyle) {
    const sd: V3 = [Math.cos(o.az), 0, -Math.sin(o.az)];
    const n = o.segs, shape = o.shape ?? (o.comb ? FEATHER : LANCE);
    const heading = (t: number): V3 => {
      const e = o.pitch - o.droop * Math.pow(t, o.power ?? 1.3), az = o.az + (o.curl ?? 0) * t;
      return [Math.cos(e) * Math.sin(az), Math.sin(e), Math.cos(e) * Math.cos(az)];
    };
    const rib: V3[] = [], ups: V3[] = [];
    // The curve is walked in small steps, so that it comes out the same however few segments are drawn.
    const fine = 12;
    let p = o.base;
    for (let i = 0; i <= n; i++) {
      if (i > 0) for (let k = 0; k < fine; k++) p = add(p, heading((i - 1 + (k + 0.5) / fine) / n), o.len / n / fine);
      const up = norm(cross(heading(i / n), sd));
      rib.push(p);
      ups.push(up[1] < -0.2 ? scale(up, -1) : up);
    }
    for (const side of [-1, 1]) {
      const put = (q: V3, t: number, up: V3, rim: number) => {
        const s = o.surf(t);
        return this.vert(q, norm(add(add(scale(up, 0.85), sd, side * 0.4), [0, 0.25, 0])), { ...s, tint: scale(s.tint, side < 0 ? 0.8 : 1.12), flutter: (s.flutter ?? 0) * rim });
      };
      /** Point on the rim of this half, abreast of `q` on the rib. */
      const rim = (q: V3, t: number, up: V3) => {
        const w = o.half * shape(t), fold = lerp(o.fold[0], o.fold[1], t);
        return add(add(q, sd, side * w * Math.cos(fold)), up, w * Math.sin(fold));
      };
      const mid = rib.map((q, i) => put(q, i / n, ups[i], 1));
      let prev = -1;
      for (let i = 0; i <= n; i++) {
        if (o.comb) {
          if (i === n) break;
          const t = (i + 0.5) / n, up = norm(mix3(ups[i], ups[i + 1], 0.5));
          const tip = add(rim(mix3(rib[i], rib[i + 1], 0.55), t, up), heading(t), (o.len / n) * 0.75);
          this.tri(mid[i], mid[i + 1], put(tip, t, up, 1.25));
          continue;
        }
        const cur = shape(i / n) > 0.02 ? put(rim(rib[i], i / n, ups[i]), i / n, ups[i], 1.25) : -1;
        if (i > 0 && prev >= 0) this.tri(mid[i - 1], mid[i], prev);
        if (i > 0 && cur >= 0) this.tri(prev >= 0 ? prev : mid[i - 1], mid[i], cur);
        prev = cur;
      }
    }
  }

  /** Coarse ellipsoid: clumps of foliage and fruit. */
  blob(c: V3, r: V3, seg: number, rings: number, shadeAt: (p: V3, n: V3) => { n: V3; s: Surf }, o: { rough?: number; rng?: Rng; bottom?: number; skip?: (tri: V3[]) => boolean } = {}) {
    const max = Math.PI * (o.bottom ?? 1);
    const face = (...ids: [number, number, number]) => {
      if (!o.skip?.(ids.map((i) => this.pos.slice(i * 3, i * 3 + 3) as V3))) this.tri(...ids);
    };
    const at = (a: number, w: number, k: number): number => {
      const n: V3 = [Math.sin(a) * Math.cos(w), Math.cos(a), Math.sin(a) * Math.sin(w)];
      const p: V3 = [c[0] + n[0] * r[0] * k, c[1] + n[1] * r[1] * k, c[2] + n[2] * r[2] * k];
      const q = shadeAt(p, n);
      return this.vert(p, q.n, q.s);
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
    const u8 = (a: number[]) => Uint8Array.from(a, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.nor, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127)), 4, true));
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

/** Sides and rings of a clump for each level of detail. */
export type Round = readonly (readonly [number, number])[];
/** Trees that stand alone in a street. */
const ROUND: Round = [[12, 6], [8, 4], [6, 3]];
/** Trees that come by the thousand. */
export const FOREST: Round = [[9, 5], [6, 3], [5, 3]];

export interface CrownStyle {
  /** Linear colours from the lowest clump to the highest. */
  low: V3;
  high: V3;
  /** Sprigs of pointed leaves per clump. */
  sprigs: number;
  /** Leaf length in metres. */
  leaf: number;
  sway: number;
  dye?: number;
  round?: Round;
  /** The silhouette does without sprigs. */
  bare?: boolean;
}

/** Whether a point lies in a clump grown by `k`. */
export const inPuff = (p: V3, f: Puff, k = 1) => {
  const d = sub(p, f.c);
  return d[0] ** 2 + (d[1] / (f.q ?? 0.8)) ** 2 + d[2] ** 2 < (f.r * k) ** 2;
};

/**
 * Crown of solid, flatly coloured clumps. Clumps, colours and leaves come out the same for every `lod`, which only decides how
 * round the clumps are: nothing moves when a tree changes its model.
 */
export function crown(b: PlantBuilder, rng: Rng, puffs: Puff[], o: CrownStyle, lod: Lod) {
  const [seg, rings] = (o.round ?? ROUND)[lod];
  // A coarse ball lies inside the round one. Growing it by half the gap keeps the outline in place.
  const swell = 1 + (1 - Math.cos(Math.PI / seg)) / 2;
  const dye = o.dye ?? 1;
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
    b.blob(f.c, [f.r * swell, f.r * q * swell, f.r * swell], seg, rings, (p) => ({
      n: normalAt(p), s: { glow: 1, flutter: 0.12, sway: o.sway, tint, dye },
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
      // Only after the random numbers: the next clump has to get the same ones at every distance.
      if ((o.bare && lod === 2) || puffs.some((g) => g !== f && inPuff(p, g, 1.02))) continue;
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
        b.blade([add(add(p, d, -0.14), along, size * -0.12), add(heart, wide), add(p, along, size * (k ? 0.85 : 1)), add(heart, wide, -1)], n, { glow: 1, sway: o.sway, tint: scale(tint, shade), dye });
      }
    }
  }
}
