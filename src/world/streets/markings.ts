/** Traffic paint: centre lines, crosswalks, stop lines, PARE, speed bumps and the airstrip. */
import type { ColliderSpec } from '../../core/contracts';
import { hash, Rng } from '../../core/rng';
import { type Layout, type P2, type RoadEdge, type RoadNode, alongPoly } from '../layout';
import { teamBias } from '../terrain';
import type { Ground } from './ground';
import { groundY } from './ground';
import { rgb } from './meshbuf';
import { Painter } from './painter';
import { clearOfStops, frontage, junctionInset, side, stations } from './util';

const YELLOW = 0xf0b429;
const WHITE = 0xf3efe2;
/** Curb corner radius: straight curb begins this far beyond the crossing street. */
const CORNER = 5;

export interface Bump {
  x: number;
  z: number;
  heading: number;
  width: number;
}

const painted = (e: RoadEdge) => e.surface === 'asphalt' && e.city && e.length > 30;

export function buildMarkings(layout: Layout, g: Ground, colliders: ColliderSpec[]): Bump[] {
  for (const e of layout.edges) if (painted(e)) laneLines(layout, g, e);
  for (const n of layout.nodes) for (const id of n.edges) if (painted(layout.edges[id])) approach(layout, g, layout.edges[id], n);
  airstrip(layout, g);
  return speedBumps(layout, g, colliders);
}

function laneLines(layout: Layout, g: Ground, e: RoadEdge) {
  const s0 = junctionInset(layout, e, layout.nodes[e.a]) + CORNER + 5.5;
  const s1 = e.length - junctionInset(layout, e, layout.nodes[e.b]) - CORNER - 5.5;
  const bar = (a: number, b: number, o: number, w: number, color: number) => {
    const p = { s: a, ...alongPoly(e.pts, a) }, q = { s: b, ...alongPoly(e.pts, b) };
    if (hash(e.id, a, o) < 0.05) return;
    g.drape('roadPaint', [side(p, o - w / 2), side(p, o + w / 2), side(q, o + w / 2), side(q, o - w / 2)], 0.01, { color });
  };
  if (e.median) return;
  const wide = e.width >= 11;
  if (wide) {
    for (let s = s0; s < s1; s += 3) for (const o of [-0.14, 0.14]) bar(s, Math.min(s1, s + 3), o, 0.1, YELLOW);
    // Parking lanes with tick marks.
    for (const sd of [-1, 1]) for (let s = s0 + 3; s < s1 - 3; s += 5.6) {
      bar(s, s + 0.12, sd * (e.width / 2 - 1.15), 2.1, WHITE);
      bar(s, s + 1.1, sd * (e.width / 2 - 2.2), 0.1, WHITE);
      bar(s + 2.2, s + 3.3, sd * (e.width / 2 - 2.2), 0.1, WHITE);
      bar(s + 4.4, s + 5.5, sd * (e.width / 2 - 2.2), 0.1, WHITE);
    }
  } else if (Math.abs(teamBias((layout.nodes[e.a].x + layout.nodes[e.b].x) / 2)) < 1 || hash(e.id, 2) < 0.7) {
    for (let s = s0; s < s1 - 1; s += 4.4) bar(s, s + 1.9, 0, 0.12, YELLOW);
  }
}

/** Everything painted where `e` runs into node `n`. */
function approach(layout: Layout, g: Ground, e: RoadEdge, n: RoadNode) {
  const cross = n.edges.map((id) => layout.edges[id]).filter((o) => o.id !== e.id && o.city && o.length > 4);
  if (cross.length < 2) return;
  const inset = junctionInset(layout, e, n, (o) => o.city);
  if (inset === 0) return;
  const big = Math.max(e.width, ...cross.map((o) => o.width));
  const start = inset + CORNER + 0.4;
  const s = e.a === n.id ? start : e.length - start;
  const q = alongPoly(e.pts, s);
  const toNode = e.a === n.id ? Math.atan2(-q.dx, -q.dz) : Math.atan2(q.dx, q.dz);
  const p = new Painter(g, q.x, q.z, toNode);
  const h = e.width / 2;
  const zebra = big >= 11 || (big >= 9 && Math.abs(n.x) < 200) || (Math.abs(n.x) < 100 && n.z < 200);
  if (zebra) {
    const pitch = 0.95;
    const k = Math.floor((h - 0.35) / pitch);
    for (let i = -k; i <= k; i++) if (hash(n.id, e.id, i) > 0.03) p.rect(i * pitch - 0.24, -3, i * pitch + 0.24, 0, WHITE);
  }
  const line = zebra ? -4.3 : -1.2;
  const yields = big > e.width || (big === e.width && hash(n.id, 7) < 0.6 === Math.abs(Math.cos(toNode)) > 0.7);
  if (!zebra && !yields) return;
  const u0 = e.median ? 1.4 : 0.15;
  p.rect(u0, line, h - 0.3, line + 0.38, WHITE);
  if (yields && !e.median) p.text('PARE', (u0 + h) / 2, line - 2.6, 1.9, 0.5, 0.15, WHITE);
}

// ------------------------------------------------------------ speed bumps

const BUMP_H = 0.09;
const BUMP_L = 2.4;

function speedBumps(layout: Layout, g: Ground, colliders: ColliderSpec[]): Bump[] {
  const rng = new Rng(layout.seed + 61);
  const near = (e: RoadEdge) => {
    const m = alongPoly(e.pts, e.length / 2);
    return Math.min(...layout.places.filter((p) => ['hospital', 'park', 'curral', 'warehouse', 'market', 'pitch', 'arena'].includes(p.kind)).map((p) => Math.hypot(p.x - m.x, p.z - m.z) - Math.max(p.w, p.d) / 2));
  };
  const cand = rng.shuffle(layout.edges.filter((e) => painted(e) && !e.median && e.length > 60)).sort((a, b) => near(a) - near(b));
  const out: Bump[] = [];
  for (const e of cand) {
    if (out.length >= 16) break;
    const s = e.length * rng.range(0.42, 0.58);
    const q = { s, ...alongPoly(e.pts, s) };
    if (out.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 105) || !clearOfStops(layout, q.x, q.z, 14)) continue;
    if (frontage(layout, ...side(q, e.width / 2 + 1), 3) || frontage(layout, ...side(q, -e.width / 2 - 1), 3)) continue;
    const b = { x: q.x, z: q.z, heading: Math.atan2(q.dx, q.dz), width: e.width };
    out.push(b);
    bump(g, colliders, b);
  }
  return out;
}

const profile = (t: number) => BUMP_H * (1 - t * t);

function bump(g: Ground, colliders: ColliderSpec[], b: Bump) {
  const buf = g.chunks.at('roadPaint', b.x, b.z);
  const base = g.chunks.at('asphalt', b.x, b.z);
  const fx = Math.sin(b.heading), fz = Math.cos(b.heading);
  const w = b.width / 2 - 0.3;
  const N = 6;
  const at = (u: number, t: number): [number, number, number] => {
    const v = (t * BUMP_L) / 2;
    const x = b.x - fz * u + fx * v, z = b.z + fx * u + fz * v;
    const end = Math.min(1, (w - Math.abs(u)) / 0.35 + 0.02);
    return [x, groundY(x, z) + profile(t) * end + 0.013, z];
  };
  // Diagonal stripes: the strips are sheared, not stacked, so nothing overlaps.
  const pitch = 0.55, shear = 0.42;
  const cols = Math.ceil((2 * w + 2 * shear) / pitch);
  for (let c = 0; c < cols; c++) {
    const yellow = c % 2 === 0;
    const m = yellow ? buf : base;
    const tint = rgb(yellow ? YELLOW : 0xb8b8bc);
    const edge = (u: number, t: number) => Math.max(-w, Math.min(w, u + t * shear));
    const u0 = -w - shear + c * pitch, u1 = u0 + pitch;
    for (let k = 0; k < N; k++) {
      const t0 = -1 + (2 * k) / N, t1 = -1 + (2 * (k + 1)) / N;
      const quad = [[edge(u0, t0), t0], [edge(u1, t0), t0], [edge(u1, t1), t1], [edge(u0, t1), t1]] as const;
      if (Math.abs(quad[1][0] - quad[0][0]) + Math.abs(quad[2][0] - quad[3][0]) < 0.01) continue;
      const ids = quad.map(([u, t]) => {
        const [x, y, z] = at(u, t);
        const sl = (BUMP_H * 2 * t) / (BUMP_L / 2);
        const l = 1 / Math.hypot(sl, 1);
        return m.v(x, y, z, fx * sl * l, l, fz * sl * l, x, z, tint);
      });
      m.q(ids[0], ids[1], ids[2], ids[3]);
    }
  }
  const verts: number[] = [], idx: number[] = [];
  const cols2 = 4;
  for (let c = 0; c <= cols2; c++) for (let k = 0; k <= N; k++) {
    const u = -w + (2 * w * c) / cols2, t = -1 + (2 * k) / N;
    const [x, y, z] = at(u * 0.96, t);
    const lip = k === 0 || k === N ? 0.02 : 0;
    verts.push(x, y - 0.013 - lip, z);
  }
  for (let c = 0; c < cols2; c++) for (let k = 0; k < N; k++) {
    const a = c * (N + 1) + k, d = a + N + 1;
    idx.push(a, d, a + 1, a + 1, d, d + 1);
  }
  colliders.push({ kind: 'mesh', verts: new Float32Array(verts), idx: new Uint32Array(idx), surface: 'asphalt', tag: 'lombada' });
}

// ------------------------------------------------------------ airstrip

export function runwaySpan(layout: Layout): { x0: number; x1: number; z: number; half: number } {
  const es = layout.edges.filter((e) => e.name === 'Pista de Pouso');
  const xs = es.flatMap((e) => e.pts.map((p) => p[0]));
  return { x0: Math.min(...xs), x1: Math.max(...xs), z: es[0].pts[0][1], half: es[0].width / 2 };
}

function airstrip(layout: Layout, g: Ground) {
  const r = runwaySpan(layout);
  const L = r.x1 - r.x0;
  for (const [x, heading, num] of [[r.x0, Math.PI / 2, '06'], [r.x1, -Math.PI / 2, '24']] as const) {
    const p = new Painter(g, x, r.z, heading);
    p.rect(-r.half + 1, 1.2, r.half - 1, 2, WHITE);
    for (let i = -5; i <= 5; i++) if (i) p.rect((i - Math.sign(i) * 0.5) * 1.95 - 0.6, 4, (i - Math.sign(i) * 0.5) * 1.95 + 0.6, 15, WHITE);
    p.text(num, 0, 19, 8, 2.9, 0.85, WHITE);
    for (const sd of [-1, 1]) {
      p.rect(sd * 6.2 - 1.3, 62, sd * 6.2 + 1.3, 76, WHITE);
      for (const v of [40, 98]) for (let k = 0; k < 2; k++) p.rect(sd * (5.2 + k * 1.6) - 0.5, v, sd * (5.2 + k * 1.6) + 0.5, v + 9, WHITE);
    }
    // Rubber laid down by decades of landings.
    for (let k = 0; k < 9; k++) {
      const u = (hash(k, x) - 0.5) * 6, v = 34 + hash(x, k) * 34, len = 16 + 22 * hash(k, 3);
      const a = p.at(u - 0.35, v), b = p.at(u + 0.35, v), c = p.at(u + 0.25, v + len), d = p.at(u - 0.25, v + len);
      g.drape('grime', [a, b, c, d], 0.03, { color: 0x101012, s: [0.5, 0.5, 0, 0] });
    }
  }
  const mid = new Painter(g, r.x0, r.z, Math.PI / 2);
  for (let v = 34; v < L - 40; v += 20) mid.rect(-0.35, v, 0.35, v + 11, WHITE);
  for (const sd of [-1, 1]) for (let v = 3; v < L - 6; v += 12) {
    const p = mid.at(sd * r.half, v + 6);
    if (layout.nearestEdge(p[0], p[1], (e) => e.name !== 'Pista de Pouso').d < 11) continue;
    mid.rect(sd * (r.half - 0.75) - 0.16, v, sd * (r.half - 0.75) + 0.16, v + 12, WHITE);
  }
  // Tar-sealed cracks across the slabs.
  for (let v = 9; v < L; v += 11 + 6 * hash(v)) {
    let a: P2 = [-r.half, v];
    for (let u = -r.half + 3; u <= r.half + 0.1; u += 3) {
      const b: P2 = [u, v + (hash(u, v) - 0.5) * 1.1];
      const [p, q] = [mid.at(a[0], a[1]), mid.at(b[0], b[1])];
      const [p2, q2] = [mid.at(a[0], a[1] + 0.09), mid.at(b[0], b[1] + 0.09)];
      g.drape('grime', [p, q, q2, p2], 0.028, { color: 0x0f0f11, s: [0.95, 0.95, 0.95, 0.95] });
      a = b;
    }
  }
}
