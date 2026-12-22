/** Carriageways: asphalt, clay and concrete ribbons, junction patches, soft shoulders, ruts, grime and verge grass. */
import { hash, Rng } from '../../core/rng';
import { clamp } from '../../core/math';
import { type Layout, type P2, type RoadEdge, type RoadNode, alongPoly } from '../layout';
import { teamBias } from '../terrain';
import type { Ground } from './ground';
import { groundY } from './ground';
import { type ChunkSet, rgb } from './meshbuf';
import { type Station, frontage, hull, junctionInset, offsetLine, roadUnder, sameLine, side, slicePoly, stations, wob } from './util';

/** Asphalt continues this far under the raised sidewalks. */
const UNDER = 0.45;
const DIRT_Y = -0.015;

export function buildRoads(layout: Layout, g: Ground, plants: ChunkSet, dense: boolean) {
  for (const e of layout.edges) {
    if (e.surface === 'wood') continue;
    if (e.name === 'Rampa do Porto') portRamp(g, e);
    else if (e.surface === 'dirt') dirtRoad(layout, g, plants, e, dense);
    else asphaltRoad(layout, g, plants, e, dense);
  }
  for (const n of layout.nodes) junction(layout, g, n);
}

function portRamp(g: Ground, e: RoadEdge) {
  const st = stations(e.pts, 5.4, e.length + 1, 3);
  const w = e.width / 2;
  for (let i = 0; i < st.length - 1; i++) g.drape('concrete', [side(st[i], -w), side(st[i], w), side(st[i + 1], w), side(st[i + 1], -w)], 0.004, { color: 0xd9d2c4 });
}

/** True when a raised block flanks this side of the street at a station. */
const flanked = (layout: Layout, e: RoadEdge, q: Station, sd: number) => {
  const [x, z] = side(q, sd * (e.width / 2 + 1.3));
  return layout.blockAt(x, z) !== null;
};

/** The promenade closes the river side of Av. Beira-Rio. */
const riverside = (e: RoadEdge, sd: number) => e.name === 'Av. Beira-Rio' && sd < 0;

/** Dust, oil and tracks across the full width, fading out where the street enters a junction. */
function wear(layout: Layout, g: Ground, e: RoadEdge, color: number, strength: number, step: number) {
  const clay = e.surface === 'dirt';
  const a = junctionInset(layout, e, layout.nodes[e.a]) + 0.5, b = e.length - junctionInset(layout, e, layout.nodes[e.b]) - 0.5;
  if (b - a < 12) return;
  const st = [...stations(e.pts, a, a + 5, 5), ...stations(e.pts, a + 5, b - 5, step).slice(1), ...stations(e.pts, b - 5, b, 5).slice(1)];
  const f = (i: number) => (i === 0 || i === st.length - 1 ? 0 : strength);
  const w = e.width / 2 + (e.city ? 0.05 : 0.3);
  for (let i = 0; i < st.length - 1; i++) {
    g.wear([side(st[i], -w), side(st[i], w), side(st[i + 1], w), side(st[i + 1], -w)], [-w, w, w, -w], [f(i), f(i), f(i + 1), f(i + 1)], e.width / 2, clay, color);
  }
}

function asphaltRoad(layout: Layout, g: Ground, plants: ChunkSet, e: RoadEdge, dense: boolean) {
  const h = e.width / 2 + UNDER;
  // The junction patches cover the ends of the ribbon.
  const cut = (n: RoadNode) => Math.max(0, patchReach(layout, n) - 0.3);
  const s0 = cut(layout.nodes[e.a]), s1 = e.length - cut(layout.nodes[e.b]);
  if (s1 > s0 + 0.5) {
    const pts = slicePoly(e.pts, s0, s1);
    g.strip('asphalt', offsetLine(pts, -h), offsetLine(pts, h), 0, 0);
  }

  const runway = e.width > 20;
  const st = stations(e.pts, 0, e.length, 4);
  const mid = st[st.length >> 1];
  for (const sd of [-1, 1]) {
    if (riverside(e, sd) || (e.city && flanked(layout, e, mid, sd))) continue;
    shoulder(layout, g, plants, e, st, sd, runway ? 1.4 : 1.9, dense);
  }
  if (e.length < 20 || runway) return;
  // Clay dust colours the gutters of the Baixa, grey grit those of the centre.
  wear(layout, g, e, teamBias(mid.x) < -0.6 || !e.city ? 0x9a6b48 : 0x8c7a62, e.median ? 0.5 : 1, 17);

  const rng = new Rng(e.id * 97 + 5);
  const lane = layout.laneOffset(e);
  // Repairs: rectangles of newer, blacker asphalt and pale trench cuts.
  const n = rng.int(1, 3);
  for (let i = 0; i < n; i++) {
    const s = rng.range(12, e.length - 12);
    const o = rng.range(-0.32, 0.32) * e.width;
    if (e.median && Math.abs(o) < 3.6) continue;
    const trench = rng.chance(0.3) && !e.median;
    const lx = trench ? e.width / 2 : rng.range(0.7, 1.9), ls = trench ? 0.45 : rng.range(0.8, 2.6);
    blotch(g, 'asphalt', e, s, trench ? 0 : o, ls, lx, 0.005, rng, trench ? 0xe9e4dc : 0x9a9aa0, trench ? 0.04 : 0.12);
  }
  for (let i = 0; i < 2; i++) stain(g, e, rng.range(10, e.length - 10), rng.sign() * lane + rng.range(-0.5, 0.5), rng.range(0.4, 0.95), 0x15120f, 0.62, rng);
  // Sand washes out of the gutters at every corner.
  if (e.city) for (const s0 of [6.5, e.length - 6.5]) stain(g, e, s0 + rng.range(-1, 1), rng.sign() * (e.width / 2 - 0.5), rng.range(1.1, 1.9), 0xa58560, 0.75, rng);
}

/** Irregular filled polygon around arc length s, lateral offset o. */
function blotch(g: Ground, key: 'asphalt' | 'dirt' | 'grass', e: RoadEdge, s: number, o: number, rs: number, ro: number, lift: number, rng: Rng, color: number, rough: number) {
  const q = { s, ...alongPoly(e.pts, s) };
  const pts: P2[] = [];
  for (const [u, v] of [[-1, -1], [-0.33, -1], [0.33, -1], [1, -1], [1, 0], [1, 1], [0.33, 1], [-0.33, 1], [-1, 1], [-1, 0]]) {
    const du = u * rs * (1 + rng.range(-rough, rough)), dv = clamp(o + v * ro * (1 + rng.range(-rough, rough)), -e.width / 2, e.width / 2);
    pts.push([q.x + q.dx * du - q.dz * dv, q.z + q.dz * du + q.dx * dv]);
  }
  g.drape(key, hull(pts), lift, { color });
}

/** Soft translucent spot. */
export function stain(g: Ground, e: RoadEdge, s: number, o: number, r: number, color: number, alpha: number, rng: Rng, stretch = 1.6) {
  const q = { s, ...alongPoly(e.pts, clamp(s, 0, e.length)) };
  const N = 7;
  const ring = Array.from({ length: N }, (_, i): P2 => {
    const a = (i / N) * Math.PI * 2;
    const k = r * rng.range(0.75, 1.2);
    const u = Math.cos(a) * k * stretch, v = o + Math.sin(a) * k;
    return [q.x + q.dx * u - q.dz * v, q.z + q.dz * u + q.dx * v];
  });
  const c: P2 = side(q, o);
  for (let i = 0; i < N; i++) g.drape('grime', [c, ring[i], ring[(i + 1) % N]], 0.024, { color, s: [alpha, 0, 0] });
}

/** Broken asphalt edge, clay strip and grass where there is no sidewalk. The outer lip dives below the terrain mesh. */
function shoulder(layout: Layout, g: Ground, plants: ChunkSet, e: RoadEdge, st: Station[], sd: number, width: number, dense: boolean) {
  const w = e.width / 2;
  const seed = e.id * 3.7 + sd;
  const inner = st.map((q) => side(q, sd * (w - 0.35 * wob(seed, q.s / 2.1))));
  const mid = st.map((q) => side(q, sd * (w + 0.75)));
  const outer = st.map((q) => side(q, sd * (w + width * (0.75 + 0.6 * wob(seed + 9, q.s / 4.3)))));
  for (let i = 0; i < st.length - 1; i++) {
    const q = st[i];
    if (roadUnder(layout, side(st[i], sd * (w + 1.2)), e.id) || roadUnder(layout, side(st[i + 1], sd * (w + 1.2)), e.id)) continue;
    g.drape('dirt', [inner[i], inner[i + 1], mid[i + 1], mid[i]], [0.008, 0.008, 0.035, 0.035], { color: 0xf0dcc8 });
    g.drape('dirt', [mid[i], mid[i + 1], outer[i + 1], outer[i]], [0.035, 0.035, -0.14, -0.14], { color: 0xd8c3a6 });
    if (dense || hash(e.id, i) < 0.5) for (let k = 0; k < 2; k++) {
      const r = hash(e.id + 0.31, i + k * 0.37, sd);
      const p = side({ ...q, x: q.x + q.dx * r * 4, z: q.z + q.dz * r * 4 }, sd * (w + 0.5 + width * hash(i, e.id, k + sd)));
      tuft(plants, p[0], groundY(p[0], p[1]) + 0.01, p[1], 0.16 + 0.3 * hash(p[0], p[1]), hash(p[1], p[0]));
    }
  }
}

function dirtRoad(layout: Layout, g: Ground, plants: ChunkSet, e: RoadEdge, dense: boolean) {
  const A = layout.nodes[e.a], B = layout.nodes[e.b];
  // Where clay meets asphalt the ribbon starts at the asphalt's edge instead of running under it.
  const cut = (n: RoadNode) => Math.max(0, ...n.edges.map((id) => layout.edges[id]).filter((o) => o.surface === 'asphalt').map((o) => (sameLine(layout, e, o, n) ? 0.2 : o.width / 2 - 0.15)));
  const s0 = cut(A), s1 = e.length - cut(B);
  const st = stations(e.pts, s0, s1, 4);
  const w = e.width / 2;
  const seed = e.id * 5.3;

  if (e.city) {
    for (let i = 0; i < st.length - 1; i++) {
      const o = (q: Station, sd: number) => side(q, sd * (w + UNDER));
      g.drape('dirt', [o(st[i], -1), o(st[i], 1), o(st[i + 1], 1), o(st[i + 1], -1)], DIRT_Y);
    }
  } else {
    // Rural roads: a crowned ribbon with a ragged edge that dives into the terrain.
    for (let i = 0; i < st.length - 1; i++) {
      const o = (q: Station, sd: number, k: number) => side(q, sd * (w + k * (0.4 + 0.9 * wob(seed + sd, q.s / 5))));
      g.drape('dirt', [o(st[i], -1, 0), o(st[i], 1, 0), o(st[i + 1], 1, 0), o(st[i + 1], -1, 0)], 0.02);
      for (const sd of [-1, 1]) g.drape('dirt', [o(st[i], sd, 0), o(st[i + 1], sd, 0), o(st[i + 1], sd, 1), o(st[i], sd, 1)], [0.02, 0.02, -0.16, -0.16], { color: 0xe6cfae });
    }
  }

  wear(layout, g, e, 0xa5623a, 1, e.city ? 17 : 6);
  const rng = new Rng(e.id * 31 + 7);
  for (let i = 0; i < e.length / 22; i++) stain(g, e, rng.range(s0 + 5, s1 - 5), rng.sign() * w * rng.range(0.3, 0.55), rng.range(0.4, 0.95), 0x33190c, 0.9, rng, 2);

  // Grass fringe: flat ragged mats plus standing tufts.
  for (const sd of [-1, 1]) {
    for (let i = 0; i < st.length - 1; i++) {
      const q = st[i];
      const [x, z] = side(q, sd * w);
      if (frontage(layout, x, z) || roadUnder(layout, side(q, sd * (w + 1)), e.id, 0.2)) continue;
      if (e.city && q.s > 7 && q.s < e.length - 7 && hash(e.id, i, sd) < 0.55) {
        const len = 1.2 + 2.6 * hash(i, sd, e.id), reach = 0.3 + 0.75 * hash(sd, i, e.id);
        const at = (u: number, v: number): P2 => [q.x + q.dx * u - q.dz * sd * v, q.z + q.dz * u + q.dx * sd * v];
        g.drape('grass', [at(0, w + 0.1), at(len, w + 0.1), at(len * 0.8, w - reach * 0.8), at(len * 0.45, w - reach), at(len * 0.15, w - reach * 0.6)], DIRT_Y + 0.008, { color: 0xc9cf9a });
      }
      const n = dense ? (e.city ? 4 : 2) : 1;
      for (let k = 0; k < n; k++) {
        const r = hash(i * 1.7, k + e.id, sd);
        const v = e.city ? w - 0.05 - 0.55 * hash(k, i, e.id) ** 2 : w + 0.1 + 1.3 * hash(k, i, e.id);
        const p = side({ ...q, x: q.x + q.dx * r * 4, z: q.z + q.dz * r * 4 }, sd * v);
        tuft(plants, p[0], groundY(p[0], p[1]) - 0.01, p[1], (e.city ? 0.16 : 0.24) + 0.34 * hash(p[0], p[1]) ** 2, hash(p[1], p[0]));
      }
    }
  }

  // Loose stones kicked to the sides.
  for (let i = 0; i < e.length / 5; i++) {
    const q = { s: 0, ...alongPoly(e.pts, rng.range(s0 + 2, s1 - 2)) };
    const [x, z] = side(q, rng.sign() * w * rng.range(0.62, 0.95));
    stone(plants, x, groundY(x, z) + (e.city ? DIRT_Y : 0.02), z, rng.range(0.04, 0.11), rng);
  }

  // Clay dragged onto the asphalt by tyres.
  for (const [s, dir, n] of [[s0, -1, A], [s1, 1, B]] as [number, number, RoadNode][]) {
    if (!n.edges.some((id) => layout.edges[id].surface === 'asphalt')) continue;
    const q = { s, ...alongPoly(e.pts, s) };
    const at = (u: number, v: number): P2 => [q.x + q.dx * dir * u - q.dz * v, q.z + q.dz * dir * u + q.dx * v];
    const N = 10;
    const inner: P2[] = [], outer: P2[] = [], far: P2[] = [];
    for (let i = 0; i <= N; i++) {
      const v = (i / N - 0.5) * (e.width + 5);
      const bulge = 1 - (2 * i / N - 1) ** 2;
      inner.push(at(-0.6, v));
      outer.push(at(0.25 + bulge * (0.5 + 1.1 * hash(e.id, i, dir)), v));
      far.push(at(1.6 + bulge * (2.6 + 1.6 * hash(i, dir, e.id)), v * 1.15));
    }
    g.strip('dirt', inner, outer, 0.006, 0.006);
    g.strip('grime', outer.map((p, i): P2 => [p[0] * 0.7 + inner[i][0] * 0.3, p[1] * 0.7 + inner[i][1] * 0.3]), far, 0.02, 0.02, { color: 0xa5623a, sa: 0.9, sb: 0 });
  }
}

const paved = (layout: Layout, n: RoadNode) => n.edges.map((id) => layout.edges[id]).filter((e) => e.surface === 'asphalt');

/** How far the asphalt patch of a node reaches along its streets; 0 when it has none. */
function patchReach(layout: Layout, n: RoadNode): number {
  const list = paved(layout, n);
  return list.length < 2 ? 0 : Math.min(Math.max(...list.map((e) => e.width / 2)), 8) + (list[0].city ? 6.4 : 5);
}

/** Fills the corners the ribbons leave open. Asphalt wins over clay. */
function junction(layout: Layout, g: Ground, n: RoadNode) {
  const edges = n.edges.map((id) => layout.edges[id]).filter((e) => e.surface !== 'wood' && e.surface !== 'concrete');
  if (edges.length < 2) return;
  const hard = paved(layout, n);
  const lateral = (e: RoadEdge, dist: number, w: number): P2[] => {
    const q = { s: 0, ...alongPoly(e.pts, e.a === n.id ? dist : e.length - dist) };
    return [side(q, w), side(q, -w)];
  };
  const fill = (list: RoadEdge[], key: 'asphalt' | 'dirt', lift: number) => {
    const r = Math.max(...list.map((e) => e.width / 2));
    const pts: P2[] = [];
    for (let i = 0; i < 14; i++) pts.push([n.x + Math.cos((i / 14) * Math.PI * 2) * r, n.z + Math.sin((i / 14) * Math.PI * 2) * r]);
    const reach = Math.min(r, 8) + (list[0].city ? 6.4 : 5);
    for (const e of list) if (e.length > 4) pts.push(...lateral(e, Math.min(reach, e.length), e.width / 2 + (e.city ? UNDER : 0)));
    g.drape(key, hull(pts), lift);
  };
  if (hard.length > 1) fill(hard, 'asphalt', 0);
  else if (!hard.length) fill(edges, 'dirt', edges.some((e) => e.city) ? DIRT_Y : 0.02);
  if (!hard.length) return;
  // Flared mouths where a clay street joins asphalt.
  const r = Math.max(...hard.map((e) => e.width / 2)) - 0.2;
  for (const e of edges) {
    if (e.surface === 'asphalt') continue;
    const w = e.width / 2;
    const a = lateral(e, r, w + 5.4), b = lateral(e, r + 6.2, w + UNDER);
    g.drape('dirt', hull([...a, ...b]), e.city ? DIRT_Y : 0.004);
  }
}

/** Half-buried four-sided pebble. */
function stone(cs: ChunkSet, x: number, y: number, z: number, r: number, rng: Rng) {
  const b = cs.at('matte', x, z);
  const c = rgb(rng.pick([0xb08a68, 0x9a7a60, 0xc49a74, 0x8a7a6c]));
  const a0 = rng.next() * 6;
  const top = b.v(x + rng.range(-0.3, 0.3) * r, y + r * 0.7, z, 0, 1, 0, 0, 0, c);
  for (let i = 0; i < 4; i++) {
    const a = a0 + (i * Math.PI) / 2, k = r * rng.range(0.8, 1.3);
    b.v(x + Math.cos(a) * k, y - 0.01, z + Math.sin(a) * k, Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8, 0, 0, c);
  }
  for (let i = 0; i < 4; i++) b.t(top, top + 1 + ((i + 1) % 4), top + 1 + i);
}

const GREENS = [0x4d7a2a, 0x5f8a2f, 0x79983a, 0x3f6b28, 0x8a9a48].map(rgb);

/** A few curved-looking blades; lit from above so they never turn black. */
export function tuft(cs: ChunkSet, x: number, y: number, z: number, h: number, r: number) {
  const b = cs.at('matte', x, z);
  const c = GREENS[Math.floor(r * 4.99)];
  const dark = [c[0] * 0.45, c[1] * 0.5, c[2] * 0.45] as const;
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = r * 40 + i * 2.4;
    const ca = Math.cos(a), sa = Math.sin(a);
    const lean = h * (0.25 + 0.5 * hash(r, i));
    const w = 0.022 + h * 0.06;
    const k = h * (0.7 + 0.5 * hash(i, r));
    const i0 = b.v(x - sa * w, y - 0.02, z + ca * w, ca * 0.35, 0.85, sa * 0.35, 0, 0, dark);
    b.v(x + sa * w, y - 0.02, z - ca * w, ca * 0.35, 0.85, sa * 0.35, 1, 0, dark);
    b.v(x + ca * lean, y + k, z + sa * lean, ca * 0.35, 0.9, sa * 0.35, 0.5, 1, c);
    b.t(i0, i0 + 2, i0 + 1);
  }
}
