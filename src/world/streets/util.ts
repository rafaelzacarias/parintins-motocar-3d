/** Small helpers shared by the street builders: polylines, noise, occupancy, sidewalk frontage queries. */
import { hash } from '../../core/rng';
import { CORNER_R, type Layout, type P2, type Place, type RoadEdge, type RoadNode, SIDEWALK_W, alongPoly, parkingWidth } from '../layout';

/** Smooth 1D value noise in [0, 1]. */
export function wob(seed: number, s: number): number {
  const i = Math.floor(s);
  const f = s - i;
  const t = f * f * (3 - 2 * f);
  return hash(i, seed) * (1 - t) + hash(i + 1, seed) * t;
}

/** Offsets an open polyline sideways (+ = right of travel) with mitred joints. */
export function offsetLine(pts: readonly P2[], off: number | ((i: number) => number)): P2[] {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx0 = p[0] - a[0], dz0 = p[1] - a[1], dx1 = b[0] - p[0], dz1 = b[1] - p[1];
    if (i === 0) [dx0, dz0] = [dx1, dz1];
    if (i === n - 1) [dx1, dz1] = [dx0, dz0];
    const l0 = Math.hypot(dx0, dz0) || 1, l1 = Math.hypot(dx1, dz1) || 1;
    const nx = -dz0 / l0 - dz1 / l1, nz = dx0 / l0 + dx1 / l1;
    const l = Math.hypot(nx, nz) || 1;
    const o = (typeof off === 'number' ? off : off(i)) * Math.min(1.6, 2 / l);
    return [p[0] + (nx / l) * o, p[1] + (nz / l) * o];
  });
}

export interface Station {
  s: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/** Evenly spaced stations between arc lengths s0 and s1. */
export function stations(pts: P2[], s0: number, s1: number, step: number): Station[] {
  const n = Math.max(1, Math.round((s1 - s0) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = s0 + ((s1 - s0) * i) / n;
    return { s, ...alongPoly(pts, s) };
  });
}

/** The part of a polyline between arc lengths s0 and s1. */
export function slicePoly(pts: P2[], s0: number, s1: number): P2[] {
  const p = alongPoly(pts, s0), q = alongPoly(pts, s1);
  const out: P2[] = [[p.x, p.z]];
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (s > s0 + 0.05 && s < s1 - 0.05) out.push(pts[i]);
  }
  out.push([q.x, q.z]);
  return out;
}

/** Lateral point of a station: + = right of travel. */
export const side = (q: Station, off: number): P2 => [q.x - q.dz * off, q.z + q.dx * off];

export function hull(points: P2[]): P2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]) => {
    const h: P2[] = [];
    for (const q of list) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2], h[h.length - 1]];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half(p.reverse())];
}

/** Largest half width among the streets that meet `edge` at a node: where its own ribbon stops being its own. */
export function junctionInset(layout: Layout, edge: RoadEdge, node: RoadNode, filter: (e: RoadEdge) => boolean = () => true): number {
  let w = 0;
  for (const id of node.edges) if (id !== edge.id && filter(layout.edges[id]) && !sameLine(edge, layout.edges[id], node)) w = Math.max(w, layout.edges[id].width / 2);
  return w;
}

/** Road paint and parked cars share the same bay boundaries between crossings. */
export function laneMarks(layout: Layout, e: RoadEdge) {
  const s0 = junctionInset(layout, e, layout.nodes[e.a]) + CORNER_R + 5.5;
  const s1 = e.length - junctionInset(layout, e, layout.nodes[e.b]) - CORNER_R - 5.5;
  const ticks: number[] = [];
  const parking = parkingWidth(e);
  if (parking) for (let s = s0 + 3; s < s1 - 3; s += 5.6) ticks.push(s);
  return { s0, s1, parking, ticks };
}

/** True when two edges continue each other through a node instead of crossing. */
export function sameLine(a: RoadEdge, b: RoadEdge, n: RoadNode): boolean {
  const dir = (e: RoadEdge) => {
    const p = e.a === n.id ? e.pts : [...e.pts].reverse();
    const l = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) || 1;
    return [(p[1][0] - p[0][0]) / l, (p[1][1] - p[0][1]) / l];
  };
  const [p, q] = [dir(a), dir(b)];
  return p[0] * q[0] + p[1] * q[1] < -0.85;
}

const neighbours = new WeakMap<RoadEdge, RoadEdge[]>();

/** Streets that can overlap `e`: everything meeting it at a node, looking through very short links. */
function around(layout: Layout, e: RoadEdge): RoadEdge[] {
  let list = neighbours.get(e);
  if (!list) {
    const set = new Set<RoadEdge>();
    const visit = (n: number, depth: number) => {
      for (const id of layout.nodes[n].edges) {
        const o = layout.edges[id];
        if (o === e || o.surface === 'wood' || set.has(o)) continue;
        set.add(o);
        if (o.length < 24 && depth < 2) visit(o.a === n ? o.b : o.a, depth + 1);
      }
    };
    visit(e.a, 0);
    visit(e.b, 0);
    neighbours.set(e, (list = [...set]));
  }
  return list;
}

function polyDistance(pts: readonly P2[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const dx = pts[i][0] - ax, dz = pts[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2);
  }
  return Math.sqrt(best);
}

/** A carriageway covers this point; pass the id of the street it belongs to (or -1) to ignore that one. */
export function roadUnder(layout: Layout, p: P2, except: number, pad = 0.6): boolean {
  if (except >= 0) return around(layout, layout.edges[except]).some((o) => polyDistance(o.pts, p[0], p[1]) < o.width / 2 + pad);
  const hit = layout.nearestEdge(p[0], p[1]);
  return hit.edge >= 0 && layout.edges[hit.edge].surface !== 'wood' && hit.d < layout.edges[hit.edge].width / 2 + pad;
}

/** Disc occupancy so street furniture, posts and props never overlap. */
export class Occupancy {
  private cells = new Map<number, number[]>();

  private key(x: number, z: number) {
    return Math.floor(x / 6) * 8192 + Math.floor(z / 6);
  }

  add(x: number, z: number, r: number) {
    const k = this.key(x, z);
    const c = this.cells.get(k);
    if (c) c.push(x, z, r);
    else this.cells.set(k, [x, z, r]);
  }

  free(x: number, z: number, r: number): boolean {
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const c = this.cells.get(this.key(x + i * 6, z + j * 6));
      if (c) for (let k = 0; k < c.length; k += 3) if (Math.hypot(c[k] - x, c[k + 1] - z) < c[k + 2] + r) return false;
    }
    return true;
  }

  take(x: number, z: number, r: number): boolean {
    if (!this.free(x, z, r)) return false;
    this.add(x, z, r);
    return true;
  }
}

/** Places whose frontage vehicles drive across: garages, fuel stations, food fronts. */
const DRIVE_IN = new Set(['garage', 'gasDepot', 'fuel', 'food', 'ice']);

/** The driveway in front of a street-front place that contains (x, z), if any. */
export function frontage(layout: Layout, x: number, z: number, pad = 0.8): Place | null {
  for (const p of layout.places) {
    if (!DRIVE_IN.has(p.kind)) continue;
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const dx = x - p.x, dz = z - p.z;
    const f = dx * fx + dz * fz, u = dx * fz - dz * fx;
    if (Math.abs(u) < p.w / 2 + pad && f > -p.d / 2 - pad && f < p.d / 2 + SIDEWALK_W + 3) return p;
  }
  return null;
}

/** Clear of every parking spot in front of a landmark. */
export const clearOfStops = (layout: Layout, x: number, z: number, r = 12) =>
  layout.places.every((p) => Math.hypot(p.stop.x - x, p.stop.z - z) > r);

/** A straight stretch of sidewalk along a block. */
export interface Walk {
  block: number;
  /** Curb end points and length. */
  a: P2;
  b: P2;
  len: number;
  /** Outward normal (towards the road) and its heading. */
  nx: number;
  nz: number;
  heading: number;
  edge: RoadEdge;
}

/** Straight sidewalk sides of every block, merging the slight bends of the grid. */
export function sidewalks(layout: Layout): Walk[] {
  const out: Walk[] = [];
  for (const b of layout.blocks) {
    const n = b.curb.length;
    for (let i = 0; i < n; i++) {
      const p = b.curb[i], q = b.curb[(i + 1) % n];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 4) continue;
      const dx = (q[0] - p[0]) / len, dz = (q[1] - p[1]) / len;
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      const sg = -dz * (b.cx - mx) + dx * (b.cz - mz) > 0 ? -1 : 1;
      const nx = -dz * sg, nz = dx * sg;
      const hit = layout.nearestEdge(mx + nx, mz + nz);
      out.push({ block: b.id, a: p, b: q, len, nx, nz, heading: Math.atan2(nx, nz), edge: layout.edges[hit.edge] });
    }
  }
  return out;
}

/** Point `s` metres along a sidewalk and `d` metres in from the curb. */
export const onWalk = (w: Walk, s: number, d: number): P2 => [
  w.a[0] + ((w.b[0] - w.a[0]) * s) / w.len - w.nx * d,
  w.a[1] + ((w.b[1] - w.a[1]) * s) / w.len - w.nz * d,
];
