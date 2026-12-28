/**
 * Lane graph for the AI, derived from the city plan: one offset polyline per direction of every open street, joined
 * by bezier connectors through the junctions. Everything is sampled at a fixed step so that motion is a table lookup.
 */
import { angleDiff, clamp } from '../../core/math';
import { MEDIAN_W, type Layout, type P2, type RoadEdge, parkingWidth } from '../../world/layout';
import { terrainHeight } from '../../world/terrain';

export interface Seg {
  id: number;
  /** Junction connector (true) or street lane (false). */
  conn: boolean;
  /** Lane: city-plan edge. */
  edge: number;
  /** Lane: the opposite lane. */
  rev: number;
  /** Junction this segment leads into (lane) or crosses (connector). */
  node: number;
  /** Connector: lanes it joins. */
  from: number;
  to: number;
  /** Lane: connectors leaving its end, with their route-choice weights. */
  next: number[];
  weight: number[];
  /** Connector: index inside the junction and bit set of the connectors whose paths touch it. */
  bit: number;
  conflict: number;
  /** Connector: signed heading change, positive = left. */
  turn: number;
  /** Samples run 0..n, `ds` metres apart. */
  n: number;
  ds: number;
  len: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** Unwrapped heading. */
  h: Float32Array;
  grade: Float32Array;
  /** Rise per metre towards the right. */
  bank: Float32Array;
  /** Comfortable speed at each sample, already braking for whatever comes next inside the segment. */
  vlim: Float32Array;
  /** Street-type speed factor. */
  speed: number;
  /** Clear width right of the lane middle (to the curb), left of it (to the centre line) and beyond that line. */
  roomR: number;
  roomL: number;
  oppo: number;
  dirt: boolean;
}

export interface Spot {
  seg: number;
  s: number;
  x: number;
  z: number;
  dirt: boolean;
  /** How readily vehicles appear here: main streets are busier. */
  busy: number;
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  h: number;
  grade: number;
  bank: number;
}

/** Runway, port ramp and the tracks that only lead there. */
const CLOSED = new Set(['Pista de Pouso', 'Ramal da Pista', 'Rampa do Porto']);
const STEP = 1.5;
const LATERAL_G = 3;
const COMFORT_BRAKE = 2;
/** Speed over a lombada or through a valeta. */
const BUMP_SPEED = 5.5;

interface Leg {
  e: RoadEdge;
  /** The street starts (node a) at this junction. */
  start: boolean;
  dx: number;
  dz: number;
}

export function sample(g: Seg, s: number, out: Pose): Pose {
  const f = s / g.ds;
  let i = Math.floor(f);
  if (i < 0) i = 0;
  else if (i >= g.n) i = g.n - 1;
  const t = f - i;
  out.x = g.x[i] + (g.x[i + 1] - g.x[i]) * t;
  out.y = g.y[i] + (g.y[i + 1] - g.y[i]) * t;
  out.z = g.z[i] + (g.z[i + 1] - g.z[i]) * t;
  out.h = g.h[i] + (g.h[i + 1] - g.h[i]) * t;
  out.grade = g.grade[i] + (g.grade[i + 1] - g.grade[i]) * t;
  out.bank = g.bank[i] + (g.bank[i + 1] - g.bank[i]) * t;
  return out;
}

export const speedLimit = (g: Seg, s: number) => g.vlim[clamp(Math.round(s / g.ds), 0, g.n)];

export class Network {
  readonly segs: Seg[] = [];
  /** Places where a vehicle may be created. */
  readonly spots: Spot[] = [];

  constructor(readonly layout: Layout) {
    // Nodes joined by a very short street behave as a single junction.
    const parent = layout.nodes.map((n) => n.id);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (const e of layout.edges) if (e.length < 16) parent[find(e.a)] = find(e.b);

    let open = layout.edges.filter((e) => e.length >= 16 && e.surface !== 'wood' && !CLOSED.has(e.name));
    for (;;) {
      const degree = new Map<number, number>();
      for (const e of open) for (const n of [e.a, e.b]) degree.set(find(n), (degree.get(find(n)) ?? 0) + 1);
      const kept = open.filter((e) => degree.get(find(e.a))! > 1 && degree.get(find(e.b))! > 1);
      if (kept.length === open.length) break;
      open = kept;
    }

    const legs = new Map<number, Leg[]>();
    const addLeg = (node: number, e: RoadEdge, start: boolean) => {
      const p = start ? e.pts : [...e.pts].reverse();
      const q = pointAt(p, 8);
      const l = Math.hypot(q[0] - p[0][0], q[1] - p[0][1]) || 1;
      const k = find(node);
      const list = legs.get(k) ?? [];
      list.push({ e, start, dx: (q[0] - p[0][0]) / l, dz: (q[1] - p[0][1]) / l });
      legs.set(k, list);
    };
    for (const e of open) {
      addLeg(e.a, e, true);
      addLeg(e.b, e, false);
    }

    // Stop lines sit where the crossing street ends plus the corner radius.
    const trim = (node: number, e: RoadEdge, start: boolean) => {
      const all = legs.get(find(node))!;
      const me = all.find((l) => l.e === e && l.start === start)!;
      let t = 0;
      for (const o of all) {
        const sin = Math.abs(me.dx * o.dz - me.dz * o.dx);
        if (o === me || sin < 0.3) continue;
        t = Math.max(t, (o.e.width / 2 + (e.width / 2) * (me.dx * o.dx + me.dz * o.dz)) / sin);
      }
      return clamp(t + 3.4, 5, Math.min(24, e.length * 0.4));
    };

    const laneOut = new Map<string, number>();
    for (const e of open) {
      const off = layout.laneOffset(e);
      const ta = trim(e.a, e, true), tb = trim(e.b, e, false);
      const fwd = this.addLane(e, off, offsetPath(e.pts, off, ta, e.length - tb), find(e.b));
      const back = this.addLane(e, off, offsetPath([...e.pts].reverse(), off, tb, e.length - ta), find(e.a));
      fwd.rev = back.id;
      back.rev = fwd.id;
      laneOut.set(`${e.id}:a`, fwd.id);
      laneOut.set(`${e.id}:b`, back.id);
    }

    for (const [node, list] of legs) {
      const conns: Seg[] = [];
      for (const a of list) {
        const inn = this.segs[laneOut.get(`${a.e.id}:${a.start ? 'b' : 'a'}`)!];
        const outs = list.filter((b) => b.e !== a.e).map((b) => this.segs[laneOut.get(`${b.e.id}:${b.start ? 'a' : 'b'}`)!]);
        const sharp = (o: Seg) => Math.abs(angleDiff(inn.h[inn.n], o.h[0]));
        const usable = outs.filter((o) => sharp(o) < 2.4);
        for (const out of usable.length ? usable : outs) conns.push(this.addConnector(node, inn, out));
      }
      conns.forEach((c, i) => (c.bit = i));
      for (const a of conns) for (const b of conns) {
        if (a.from !== b.from && (a.to === b.to || touch(a, b))) a.conflict |= 1 << b.bit;
      }
    }

    for (const g of this.segs) {
      if (g.conn) continue;
      for (let s = 9; s < g.len - 20; s += 9) {
        const i = Math.round(s / g.ds);
        this.spots.push({ seg: g.id, s, x: g.x[i], z: g.z[i], dirt: g.dirt, busy: g.dirt ? 0.25 : g.speed > 1 ? 1 : 0.5 });
      }
    }
  }

  private add(path: P2[]): Seg {
    const { x, z, h, n, ds } = resample(path);
    const y = new Float32Array(n + 1), grade = new Float32Array(n + 1), bank = new Float32Array(n + 1), vlim = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) {
      y[i] = terrainHeight(x[i], z[i]);
      // The camber changes slowly: sample it every fourth point and hold.
      bank[i] = i % 4 ? bank[i - 1] : terrainHeight(x[i] - Math.cos(h[i]), z[i] + Math.sin(h[i])) - y[i];
    }
    for (let i = n; i > 0; i--) bank[i] = (bank[i] + bank[Math.max(0, i - 2)] + bank[Math.max(0, i - 4)]) / 3;
    for (let i = n; i >= 0; i--) {
      const a = Math.max(0, i - 1), b = Math.min(n, i + 1);
      grade[i] = (y[b] - y[a]) / ((b - a) * ds);
      const a2 = Math.max(0, i - 2), b2 = Math.min(n, i + 2);
      const k = Math.abs(h[b2] - h[a2]) / ((b2 - a2) * ds);
      vlim[i] = Math.min(this.layout.bumpAt(x[i], z[i]) ? BUMP_SPEED : 30, Math.sqrt(LATERAL_G / Math.max(k, 1e-4)));
      if (i < n) vlim[i] = Math.min(vlim[i], Math.sqrt(vlim[i + 1] ** 2 + 2 * COMFORT_BRAKE * ds));
    }
    const g: Seg = {
      id: this.segs.length, conn: false, edge: -1, rev: -1, node: -1, from: -1, to: -1, next: [], weight: [], bit: 0, conflict: 0, turn: 0,
      n, ds, len: n * ds, x, y, z, h, grade, bank, vlim, speed: 1, roomR: 1.6, roomL: 1.6, oppo: 0, dirt: false,
    };
    this.segs.push(g);
    return g;
  }

  private addLane(e: RoadEdge, off: number, path: P2[], node: number): Seg {
    const g = this.add(path);
    g.edge = e.id;
    g.node = node;
    g.dirt = e.surface === 'dirt';
    g.speed = g.dirt ? (e.city ? 0.72 : 0.85) : e.width >= 11 ? 1.14 : 1;
    const clear = e.width / 2 - parkingWidth(e);
    g.roomR = clear - off;
    g.roomL = e.median ? off - MEDIAN_W / 2 : off;
    g.oppo = e.median ? 0 : clear;
    return g;
  }

  private addConnector(node: number, a: Seg, b: Seg): Seg {
    const x0 = a.x[a.n], z0 = a.z[a.n], h0 = a.h[a.n];
    const x3 = b.x[0], z3 = b.z[0], h3 = b.h[0];
    const turn = angleDiff(h0, h3);
    const k = Math.hypot(x3 - x0, z3 - z0) * (1 / 3 + 0.06 * Math.min(1, Math.abs(turn)));
    const x1 = x0 + Math.sin(h0) * k, z1 = z0 + Math.cos(h0) * k;
    const x2 = x3 - Math.sin(h3) * k, z2 = z3 - Math.cos(h3) * k;
    const path: P2[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, u = 1 - t;
      const w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
      path.push([x0 * w0 + x1 * w1 + x2 * w2 + x3 * w3, z0 * w0 + z1 * w1 + z2 * w2 + z3 * w3]);
    }
    const g = this.add(path);
    g.conn = true;
    g.node = node;
    g.from = a.id;
    g.to = b.id;
    g.turn = turn;
    g.speed = Math.min(a.speed, b.speed);
    g.dirt = b.dirt;
    // Keep headings continuous with the lane that feeds the connector.
    g.h[0] = h0;
    g.h[g.n] = h0 + turn;
    a.next.push(g.id);
    a.weight.push((b.dirt && !a.dirt ? 0.1 : b.dirt ? 0.5 : 1) * (Math.abs(turn) < 0.5 ? 1.7 : 1) * (b.speed > 1 ? 2 : 1));
    return g;
  }
}

function pointAt(p: P2[], s: number): P2 {
  for (let i = 1; i < p.length; i++) {
    const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (s <= l || i === p.length - 1) {
      const t = l > 0 ? clamp(s / l) : 0;
      return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t];
    }
    s -= l;
  }
  return p[0];
}

/** Part of a centre line between arc lengths s0 and s1, shifted to the right with smoothly blended normals. */
function offsetPath(pts: P2[], off: number, s0: number, s1: number): P2[] {
  const n = pts.length;
  const seg = pts.slice(1).map((p, i): [number, number, number] => {
    const dx = p[0] - pts[i][0], dz = p[1] - pts[i][1];
    const l = Math.hypot(dx, dz) || 1e-6;
    return [dx / l, dz / l, l];
  });
  const tan = pts.map((_, i): P2 => {
    const a = seg[Math.max(0, i - 1)], b = seg[Math.min(n - 2, i)];
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  });
  const out: P2[] = [];
  const steps = Math.max(2, Math.ceil((s1 - s0) / STEP));
  let i = 0, base = 0;
  for (let k = 0; k <= steps; k++) {
    const s = s0 + ((s1 - s0) * k) / steps;
    while (i < seg.length - 1 && s > base + seg[i][2]) base += seg[i++][2];
    const t = clamp((s - base) / seg[i][2]);
    const tx = tan[i][0] + (tan[i + 1][0] - tan[i][0]) * t, tz = tan[i][1] + (tan[i + 1][1] - tan[i][1]) * t;
    const l = Math.hypot(tx, tz) || 1;
    out.push([
      pts[i][0] + seg[i][0] * seg[i][2] * t - (tz / l) * off,
      pts[i][1] + seg[i][1] * seg[i][2] * t + (tx / l) * off,
    ]);
  }
  return out;
}

function resample(p: P2[]) {
  let len = 0;
  for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  const n = Math.max(4, Math.round(len / STEP));
  const ds = len / n;
  const x = new Float32Array(n + 1), z = new Float32Array(n + 1), h = new Float32Array(n + 1);
  let i = 1, base = 0;
  let l = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]);
  for (let k = 0; k <= n; k++) {
    const s = k * ds;
    while (i < p.length - 1 && s > base + l) {
      base += l;
      i++;
      l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    }
    const t = l > 0 ? clamp((s - base) / l) : 0;
    x[k] = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t;
    z[k] = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t;
  }
  for (let k = 0; k <= n; k++) {
    const a = Math.max(0, k - 1), b = Math.min(n, k + 1);
    const a0 = Math.atan2(x[b] - x[a], z[b] - z[a]);
    h[k] = k ? h[k - 1] + angleDiff(h[k - 1], a0) : a0;
  }
  return { x, z, h, n, ds };
}

/** Two paths come close enough for their vehicles to touch. */
function touch(a: Seg, b: Seg): boolean {
  for (let i = 0; i <= a.n; i++) for (let j = 0; j <= b.n; j++) if ((a.x[i] - b.x[j]) ** 2 + (a.z[i] - b.z[j]) ** 2 < 5.3) return true;
  return false;
}
