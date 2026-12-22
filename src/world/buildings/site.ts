/**
 * Turns the abstract lots of the city plan into buildable sites. Corner lots grow sideways until they reach the
 * second street, with a chamfer on the corner; whatever frontage is left over is reported as gaps to be walled.
 */
import { clamp } from '../../core/math';
import { Rng } from '../../core/rng';
import { type Block, CURB_H, type Layout, type Lot, lotCorners, type P2, type Place, pointInPoly } from '../layout';
import { terrainHeight } from '../terrain';
import { type Seg, seg } from './kit';
import { type Look, makeLook } from './palette';

export interface Site {
  lot: Lot;
  /** Frame origin: middle of the facade at sidewalk level. */
  x: number;
  y: number;
  z: number;
  heading: number;
  W: number;
  D: number;
  /** Side of the second street as seen from the first one: +1 right, -1 left, 0 mid-block. */
  corner: -1 | 0 | 1;
  /** Street-facing walls from left to right; `front` is the index of the main facade. */
  segs: Seg[];
  /** Party and back walls. */
  blind: Seg[];
  front: number;
  /** Local footprint, front-left first, running left to right as seen from outside. */
  ring: P2[];
  /** Sidewalk-level ground relative to y: over the footprint (hi, lo) and along the facades (fhi). */
  hi: number;
  lo: number;
  fhi: number;
  rng: Rng;
  look: Look;
  dirt: boolean;
  /** Nearest utility pole in local coordinates. */
  pole: [x: number, y: number, z: number] | null;
}

export interface BlockPlan {
  block: Block;
  /** Building line, left to right as seen from the street. */
  ring: P2[];
  sites: Site[];
  /** Open frontage as world polylines, left to right. */
  gaps: P2[][];
  /** Footprints built by other modules. */
  places: { place: Place; poly: P2[] }[];
}

export const groundY = (x: number, z: number) => terrainHeight(x, z) + CURB_H;

export const toLocal = (o: { x: number; z: number; heading: number }, x: number, z: number): P2 => {
  const c = Math.cos(o.heading), s = Math.sin(o.heading), dx = x - o.x, dz = z - o.z;
  return [dx * c - dz * s, dx * s + dz * c];
};
export const toWorld = (o: { x: number; z: number; heading: number }, lx: number, lz: number): P2 => {
  const c = Math.cos(o.heading), s = Math.sin(o.heading);
  return [o.x + lx * c + lz * s, o.z - lx * s + lz * c];
};
export const groundOf = (s: Site, lx: number, lz: number) => {
  const [x, z] = toWorld(s, lx, lz);
  return groundY(x, z) - s.y;
};

/** Separating-axis test for convex polygons that may touch by `slack`. */
export function overlaps(a: P2[], b: P2[], slack = 0.04): boolean {
  for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i], [x2, z2] = poly[(i + 1) % poly.length];
    const l = Math.hypot(x2 - x1, z2 - z1);
    if (l < 1e-4) continue;
    const nx = (z2 - z1) / l, nz = (x1 - x2) / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of a) { const d = x * nx + z * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
    for (const [x, z] of b) { const d = x * nx + z * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 <= b0 + slack || b1 <= a0 + slack) return false;
  }
  return true;
}

export const placePoly = (p: Place, grow = 0) =>
  lotCorners({ x: p.x + Math.sin(p.heading) * (p.d / 2), z: p.z + Math.cos(p.heading) * (p.d / 2), heading: p.heading, width: p.w, depth: p.d }, grow);

/** Drops self-overlapping spikes of the building line (a junction can sit inside a corner) and rounds the corner again. */
function cleanRing(src: P2[]): P2[] {
  const p = src.map((q) => [...q] as P2);
  for (let i = 0; i < p.length; i++) {
    const n = p.length, a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n];
    if ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > -0.1) continue;
    const r = [...p.slice(i), ...p.slice(0, i)];
    let k = 1;
    while (k < r.length - 4 && Math.hypot(r[k + 1][0] - r[k][0], r[k + 1][1] - r[k][1]) < 2) k++;
    const [ux, uz] = [a[0] - r[r.length - 2][0], a[1] - r[r.length - 2][1]];
    const [vx, vz] = [r[k + 1][0] - r[k][0], r[k + 1][1] - r[k][1]];
    const t = ((r[k][0] - a[0]) * vz - (r[k][1] - a[1]) * vx) / (ux * vz - uz * vx);
    const x = a[0] + ux * t, z = a[1] + uz * t, lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz), R = 2.6;
    const arc: P2[] = Array.from({ length: 7 }, (_, j) => {
      const s = j / 6, w0 = (1 - s) ** 2 * R, w1 = s * s * R;
      return [x - (ux / lu) * w0 + (vx / lv) * w1, z - (uz / lu) * w0 + (vz / lv) * w1];
    });
    return cleanRing([...arc, ...r.slice(k + 1)]);
  }
  return p;
}

class Line {
  readonly cum: number[] = [0];
  readonly L: number;
  constructor(readonly p: P2[]) {
    for (let i = 0; i < p.length; i++) {
      const q = p[(i + 1) % p.length];
      this.cum.push(this.cum[i] + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]));
    }
    this.L = this.cum[p.length];
  }
  /** Arc length of the closest point. */
  at(x: number, z: number): number {
    let best = Infinity, s = 0;
    for (let i = 0; i < this.p.length; i++) {
      const a = this.p[i], b = this.p[(i + 1) % this.p.length], l = this.cum[i + 1] - this.cum[i];
      if (l < 1e-6) continue;
      const t = clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (l * l));
      const d = Math.hypot(x - a[0] - (b[0] - a[0]) * t, z - a[1] - (b[1] - a[1]) * t);
      if (d < best) { best = d; s = this.cum[i] + l * t; }
    }
    return s;
  }
  /** Signed distance walked from a to b, the short way round. */
  gap(a: number, b: number): number {
    const d = (((b - a) % this.L) + this.L) % this.L;
    return d > this.L / 2 ? d - this.L : d;
  }
  /** Same, always forwards. */
  ahead(a: number, b: number): number {
    return (((b - a) % this.L) + this.L) % this.L;
  }
}

/** Index pairs of the building line where a rounded street corner starts and ends. */
function corners(p: P2[]): [number, number][] {
  const n = p.length;
  const hot = p.map((b, i) => {
    const a = p[(i + n - 1) % n], c = p[(i + 1) % n];
    const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1];
    return Math.abs(ux * vz - uz * vx) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1) > 0.12;
  });
  const out: [number, number][] = [];
  const near = (i: number, j: number) => Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]) < 1.4;
  for (let i = 0; i < n; i++) {
    if (!hot[i] || hot[(i + n - 1) % n]) continue;
    let j = i;
    while (hot[(j + 1) % n] && j - i < n) j++;
    const a = (i + n - 1) % n, b = (j + 1) % n;
    out.push([near(a, i) ? a : i, near(b, j % n) ? b : j % n]);
  }
  return out;
}

export function planBlock(layout: Layout, block: Block): BlockPlan {
  const ring = cleanRing(block.inner);
  const n = ring.length;
  const line = new Line(ring);
  const lots = layout.lots.filter((l) => l.blockId === block.id);
  const places = layout.places.filter((p) => pointInPoly(p.x, p.z, block.inner)).map((place) => ({ place, poly: placePoly(place) }));
  const solid = [...lots.map((l) => ({ id: l.id, poly: lotCorners(l) })), ...places.map((p) => ({ id: -1, poly: placePoly(p.place, 0.35) }))];
  const arcs = corners(ring).map(([a, b]) => ({ a, b, taken: false }));

  const sites: Site[] = [];
  const near: number[] = [];
  const ordered = lots.map((lot) => ({ lot, s: line.at(lot.x, lot.z) })).sort((p, q) => p.s - q.s);
  for (const { lot, s: mid } of ordered) {
    // A lot whose middle fell outside the block (corner under a road junction) becomes plain wall.
    if (!pointInPoly(...toWorld(lot, 0, -0.6), ring)) continue;
    let x0 = -lot.width / 2 - 0.05, x1 = lot.width / 2 + 0.05;
    let D = lot.depth;
    let corner: -1 | 0 | 1 = 0;
    let ext: { p: P2; c: P2; b: P2 } | null = null;
    for (const arc of arcs) {
      const right = line.gap(mid, line.cum[arc.a]) > 0;
      const [i, j] = right ? [arc.a, arc.b] : [arc.b, arc.a];
      const end = toLocal(lot, ...ring[i]);
      if (Math.abs(end[1]) > 1.5 || (right ? end[0] - x1 : x0 - end[0]) > 1 || Math.abs(end[0]) > 14 || Math.sign(end[0]) !== (right ? 1 : -1)) continue;
      if (right) x1 = Math.min(x1, end[0]); else x0 = Math.max(x0, end[0]);
      if (lot.kind === 'vacant' || arc.taken || corner) continue;
      const step = right ? 1 : n - 1;
      const c = toLocal(lot, ...ring[j]);
      for (let depth = D; depth > 7 && !ext; depth -= 0.5) {
        let a = c, q = j, b: P2 | null = null;
        for (let g = 0; g < 8 && !b; g++) {
          q = (q + step) % n;
          const v = toLocal(lot, ...ring[q]);
          if (v[1] <= -depth) { const t = (a[1] + depth) / (a[1] - v[1]); b = [a[0] + (v[0] - a[0]) * t, -depth]; }
          a = v;
        }
        if (!b) break;
        const edge = right ? x1 : x0;
        const poly = [[edge, 0], end, c, b, [edge, -depth]].map((v) => toWorld(lot, v[0], v[1]));
        if (solid.some((o) => o.id !== lot.id && overlaps(poly, o.poly))) continue;
        ext = { p: [end[0], 0], c, b };
        D = depth;
      }
      if (ext) { corner = right ? 1 : -1; arc.taken = true; }
    }

    const cx = (x0 + x1) / 2, W = x1 - x0;
    const [ox, oz] = toWorld(lot, cx, 0);
    const o = { x: ox, z: oz, heading: lot.heading };
    const sh = (v: P2): P2 => [v[0] - cx, v[1]];
    const l: P2 = [-W / 2, 0], r: P2 = [W / 2, 0], bl: P2 = [-W / 2, -D], br: P2 = [W / 2, -D];
    let segs: Seg[], blind: Seg[], foot: P2[], front = 0;
    if (ext) {
      const p = sh(ext.p), c = sh(ext.c), b = sh(ext.b);
      if (corner > 0) { segs = [seg(...l, ...p), seg(...p, ...c), seg(...c, ...b)]; blind = [seg(...b, ...bl), seg(...bl, ...l)]; foot = [l, p, c, b, bl]; }
      else { segs = [seg(...b, ...c), seg(...c, ...p), seg(...p, ...r)]; blind = [seg(...r, ...br), seg(...br, ...b)]; foot = [p, r, br, b, c]; front = 2; }
    } else { segs = [seg(...l, ...r)]; blind = [seg(...r, ...br), seg(...br, ...bl), seg(...bl, ...l)]; foot = [l, r, br, bl]; }

    const y = groundY(ox, oz);
    let hi = -Infinity, lo = Infinity, fhi = -Infinity;
    const probe = (a: P2, b: P2, isFront: boolean) => {
      for (let k = 0; k <= 4; k++) {
        const [wx, wz] = toWorld(o, a[0] + ((b[0] - a[0]) * k) / 4, a[1] + ((b[1] - a[1]) * k) / 4);
        const g = groundY(wx, wz) - y;
        hi = Math.max(hi, g);
        lo = Math.min(lo, g);
        if (isFront) fhi = Math.max(fhi, g);
      }
    };
    foot.forEach((a, k) => probe(a, foot[(k + 1) % foot.length], false));
    for (const g of segs) probe([g.x0, g.z0], [g.x1, g.z1], true);
    probe([0, 0], [0, -D], false);

    const rng = new Rng(lot.seed);
    const look = makeLook(rng, lot.team, near.slice(-2));
    near.push(look.wall);
    let pole: Site['pole'] = null, best = 21;
    for (const q of layout.poles) {
      const d = Math.hypot(q.x - ox, q.z - oz);
      if (d < best) { best = d; const v = toLocal(o, q.x, q.z); pole = [v[0], groundY(q.x, q.z) - y, v[1]]; }
    }
    sites.push({ lot, ...o, y, W, D, corner, segs, blind, front, ring: foot, hi, lo, fhi, rng, look, dirt: layout.edges[lot.edge].surface === 'dirt', pole });
  }

  // Frontage already taken, in walking order.
  const spans = [
    ...sites.map((s) => ({ a: toWorld(s, s.segs[0].x0, s.segs[0].z0), b: toWorld(s, s.segs[s.segs.length - 1].x1, s.segs[s.segs.length - 1].z1) })),
    ...places.map((p) => ({ a: p.poly[0], b: p.poly[1] })),
  ].map((v) => ({ ...v, s0: line.at(...v.a), s1: line.at(...v.b) })).sort((p, q) => p.s0 - q.s0);
  const gaps: P2[][] = [];
  spans.forEach((v, i) => {
    const w = spans[(i + 1) % spans.length];
    const d = line.ahead(v.s1, w.s0);
    if (d > line.L / 2 || Math.hypot(w.a[0] - v.b[0], w.a[1] - v.b[1]) < 0.22) return;
    const pts: P2[] = [v.b];
    const inside = ring.map((p, k) => ({ p, d: line.ahead(v.s1, line.cum[k]) })).filter((q) => q.d > 0.35 && q.d < d - 0.35).sort((p, q) => p.d - q.d);
    pts.push(...inside.map((q) => q.p), w.a);
    gaps.push(pts);
  });
  return { block, ring, sites, gaps, places };
}
