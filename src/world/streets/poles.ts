/** Concrete utility poles, their gloriously messy cables, and the street lamps they carry. */
import { hash, Rng } from '../../core/rng';
import type { Batcher } from '../../gfx/batcher';
import { CURB_H, ENSAIO_END, SIDEWALK_W, type P2, type RoadEdge, alongPoly } from '../layout';
import { teamBias } from '../terrain';
import { groundY } from './ground';
import { BLACK, type Kit, colors, standY, wire } from './kit';
import { rgb } from './meshbuf';
import { POSTER_COUNT } from './signs';
import { frontage, roadUnder } from './util';

const H = 9.3;
const SODIUM = 0xffa646;
const LED = 0xffe2b4;

interface Pole {
  x: number;
  y: number;
  z: number;
  heading: number;
  edge: RoadEdge;
  s: number;
  seed: number;
  /** Direction from the pole to the road. */
  fx: number;
  fz: number;
}

/** Tapered square shaft with optional paint bands near the foot. */
function shaft(b: Batcher, h: number, w0: number, w1: number, bands: [number, number][], color: number) {
  const w = (y: number) => (w0 + ((w1 - w0) * y) / h) / 2;
  const seg = (y0: number, y1: number, c: number) => {
    const p = w(y0), q = w(y1);
    b.quad('concrete', [-p, y0, p], [p, y0, p], [q, y1, q], [-q, y1, q], { color: c });
    b.quad('concrete', [p, y0, -p], [-p, y0, -p], [-q, y1, -q], [q, y1, -q], { color: c });
    b.quad('concrete', [p, y0, p], [p, y0, -p], [q, y1, -q], [q, y1, q], { color: c });
    b.quad('concrete', [-p, y0, -p], [-p, y0, p], [-q, y1, q], [-q, y1, -q], { color: c });
  };
  let y = -0.1;
  for (const [top, c] of bands) {
    seg(y, top, c);
    y = top;
  }
  seg(y, h, color);
  b.quad('concrete', [-w1 / 2, h, w1 / 2], [w1 / 2, h, w1 / 2], [w1 / 2, h, -w1 / 2], [-w1 / 2, h, -w1 / 2], { color });
}

export function buildPoles(k: Kit) {
  const byEdge = new Map<number, Pole[]>();
  for (const p of k.layout.poles) {
    const pole = settle(k, p.x, p.z, p.edge);
    if (!pole) continue;
    const a = byEdge.get(p.edge);
    if (a) a.push(pole);
    else byEdge.set(p.edge, [pole]);
  }
  for (const list of byEdge.values()) {
    list.sort((a, b) => a.s - b.s);
    for (const p of list) {
      k.occ.add(p.x, p.z, 0.45);
      standPole(k, p);
    }
    for (let i = 1; i < list.length; i++) if (list[i].s - list[i - 1].s < 46) span(k, list[i - 1], list[i], true);
  }
  // Lines carry on across the junctions of the same street.
  for (const n of k.layout.nodes) {
    const ends = n.edges.map((id) => byEdge.get(id)).filter((l) => l !== undefined).map((l) => (Math.hypot(l[0].x - n.x, l[0].z - n.z) < Math.hypot(l[l.length - 1].x - n.x, l[l.length - 1].z - n.z) ? l[0] : l[l.length - 1]));
    for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
      const [a, b] = [ends[i], ends[j]];
      if (a.edge.name === b.edge.name && Math.hypot(a.x - b.x, a.z - b.z) < 48) span(k, a, b, false);
    }
  }
}

/** Keeps poles off crossing roads and driveways by sliding them along their street. */
function settle(k: Kit, x: number, z: number, edgeId: number): Pole | null {
  const edge = k.layout.edges[edgeId];
  if (edge.length < 20) return null;
  const hit = k.layout.nearestEdge(x, z, (e) => e.id === edgeId);
  const off = edge.width / 2 + (k.layout.rehearsalEdges.has(edgeId) ? SIDEWALK_W - 0.3 : 0.55);
  for (const d of [0, 2, -2, 4, -4, 7, -7, 10, -10, 13, -13, 17, -17]) {
    const s = hit.s + d;
    if (s < 10 || s > edge.length - 10) continue;
    const q = alongPoly(edge.pts, s);
    const px = q.x - q.dz * hit.side * off, pz = q.z + q.dx * hit.side * off;
    if (frontage(k.layout, px, pz, 0.5) || roadUnder(k.layout, [px, pz], edgeId, 0.3) || (edge.name === 'Av. Beira-Rio' && Math.abs(px + 170) < 8 && hit.side < 0)) continue;
    if (d !== 0 && !k.occ.free(px, pz, 0.6)) continue;
    const fx = q.dz * hit.side, fz = -q.dx * hit.side;
    return { x: px, z: pz, y: standY(k.layout, px, pz), heading: Math.atan2(fx, fz), edge, s, seed: hash(px, pz), fx, fz };
  }
  return null;
}

function standPole(k: Kit, p: Pole) {
  const b = k.tall;
  const team = colors(p.x);
  const r = (n: number) => hash(p.seed * 1000, n);
  const tone = [0xcfc8ba, 0xbdb7ab, 0xd8d2c4, 0xb2aca2][Math.floor(r(1) * 4)];
  const painted = r(2) < 0.3 + 0.35 * Math.abs(teamBias(p.x));
  b.at(p.x, p.y, p.z, p.heading);
  shaft(b, H, 0.31, 0.19, painted ? [[0.38, team.main], [0.72, team.pale], [1.06, team.main], [1.4, team.pale]] : [[0.5, 0x8d8069]], tone);
  // Cast recess of a double-T pole.
  for (const s of [-1, 1]) b.push(0, 0, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2).quad('concrete', [-0.06, 1.9, 0.151], [0.06, 1.9, 0.151], [0.045, 8.3, 0.111], [-0.045, 8.3, 0.111], { color: 0x8f897e }).pop();

  // Crossarm, insulators, braces.
  b.box('concrete', 0, H - 0.42, 0.12, 0.1, 0.12, 2.0, { color: 0xb8ad98, bottom: true });
  for (const z of [-0.76, 0.24, 1.0]) b.cyl('metalPaint', 0, H - 0.3, z, 0.065, 0.032, 0.17, 3, { color: r(3) < 0.5 ? 0x6e3a20 : 0xd9ded8, caps: false });
  b.box('metalPaint', 0.02, 6.55, 0.17, 0.07, 1.05, 0.12, { color: 0xb9b6ac, skip: '-z' });

  if (r(4) < 0.17) transformer(b, r(5));

  // Lamp arm and head.
  const g = { color: 0x9da2a6 };
  b.tube('metalPaint', [0, 7.75, 0.1], [0, 8.18, 0.85], 0.034, 4, g);
  b.tube('metalPaint', [0, 8.18, 0.85], [0, 8.32, 1.75], 0.03, 4, g);
  b.push(0, 8.34, 2.05, 0, -0.1);
  b.box('metalPaint', 0, -0.05, 0, 0.23, 0.1, 0.66, { color: 0xc6cacc, bottom: true });
  b.box('lampGlow', 0, -0.095, 0.06, 0.17, 0.05, 0.42, { bottom: true, skip: '+y+z-z' });
  b.pop();

  const led = Math.abs(p.x) < 130 || p.edge.width > 10;
  const color = led ? LED : SODIUM;
  const lamp = b.world(0, 8.2, 2.1);
  k.lamps.push(lamp);
  const flat = k.layout.blockAt(p.x, p.z) || standY(k.layout, p.x, p.z) > groundY(p.x, p.z);
  const far = Math.min(9.4, 0.5 + p.edge.width);
  k.lights.pool(p.x, p.z, p.heading, flat ? steppedRows(0.55, 2.4, far) : [-3, 0.6, 5, far].map((z) => ({ z, y: (x: number, w: number) => groundY(x, w) + 0.055 })), 2.1, 8, 7.4, color, p.seed, led ? 1.05 : 1.2);
  k.lights.cone(lamp.x, lamp.y - 0.1, lamp.z, 7, 0.16, 3.1, color, p.seed, 0.8);
  k.lights.halo(lamp.x, lamp.y - 0.06, lamp.z, 1.25, color, p.seed, 1.1);

  // Life at eye level: posters, meter boxes, a coil of spare cable, danger plate.
  const s = k.small;
  s.at(p.x, p.y, p.z, p.heading);
  if (r(6) < 0.4) {
    const n = r(7) < 0.4 ? 2 : 1;
    for (let i = 0; i < n; i++) k.signs.board(s, `ps:${Math.floor(r(8 + i) * POSTER_COUNT)}`, 0, 1.75 - i * 0.02, i ? -0.152 : 0.152, 0.27, 0.36, { rotY: i ? Math.PI : 0 });
  }
  if (r(10) < 0.3) s.box('metalPaint', 0.2, 1.7, 0, 0.12, 0.42, 0.26, { color: 0x9b9f9a, bottom: true }).tube('metalPaint', [0.19, 2.1, 0], [0.13, 6.4, 0], 0.018, 4, { color: 0x3a3a3c });
  if (r(11) < 0.34) coil(k, p, r(12));

  k.colliders.push({ kind: 'box', pos: [p.x, p.y + 2.5, p.z], half: [0.15, 2.6, 0.15], rotY: p.heading, surface: 'concrete', tag: 'pole' });
}

function transformer(b: Batcher, r: number) {
  const c = { color: r < 0.5 ? 0x9aa4a6 : 0x7f8d86 };
  b.push(0.5, 6.0, 0);
  b.cyl('metalPaint', 0, 0, 0, 0.27, 0.27, 0.82, 9, { ...c, caps: false }).cyl('metalPaint', 0, 0.82, 0, 0.3, 0.26, 0.07, 9, c);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.5;
    b.box('metalPaint', Math.cos(a) * 0.31, 0.12, Math.sin(a) * 0.31, 0.12, 0.56, 0.025, { ...c, rotY: -a, skip: '-x' });
  }
  for (const x of [-0.12, 0.02, 0.14]) b.cyl('metalPaint', x, 0.89, 0.04, 0.035, 0.022, 0.19, 4, { color: 0x6e3a20, caps: false });
  b.box('metalPaint', -0.32, 0.2, 0, 0.14, 0.4, 0.16, { color: 0x72787a, bottom: true });
  b.pop();
}

/** Spare telephone cable hung in loops, as on every pole in Brazil. */
function coil(k: Kit, p: Pole, r: number) {
  const N = 9, R = 0.26 + r * 0.1;
  const c = BLACK;
  for (let q = 0; q < 2; q++) {
    let a: [number, number, number] | null = null;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2;
      const u = Math.sin(t) * (R + q * 0.05), y = 5.35 + Math.cos(t) * (R * 1.15 + q * 0.04);
      const b: [number, number, number] = [p.x + p.fz * u + p.fx * (0.2 + q * 0.03), p.y + y, p.z - p.fx * u + p.fz * (0.2 + q * 0.03)];
      if (a) wire(k.fine, a, b, 0, 0.02, 1, c);
      a = b;
    }
  }
}

const ALU = rgb(0x8d9296);
const DARKS = [0x17171a, 0x202024, 0x2a2622, 0x121215].map(rgb);

function span(k: Kit, a: Pole, b: Pole, full: boolean) {
  // Buried crossing at the mouth of Av. Amazonas: leave the cathedral's three arches in view.
  if (!full && a.x * b.x < 0 && Math.abs((a.z + b.z) / 2 - k.layout.place('catedral').stop.z) < 10) return;
  const rng = new Rng(Math.floor(hash(a.x, b.z, a.z) * 1e9));
  const at = (p: Pole, y: number, off: number): [number, number, number] => [p.x + p.fx * off, p.y + y, p.z + p.fz * off];
  // Keep phases in order when the line swaps sides of the street.
  const flip = a.fx * b.fx + a.fz * b.fz < 0 ? -1 : 1;
  if (full || flip > 0) for (const z of [-0.76, 0.24, 1.0]) wire(k.fine, at(a, H - 0.13, z), at(b, H - 0.13, 0.12 + (z - 0.12) * flip), rng.range(0.28, 0.42), 0.012, 3, ALU);
  for (let i = 0; i < 3; i++) if (k.dense || i !== 1) wire(k.fine, at(a, 6.75 + i * 0.32, 0.24), at(b, 6.75 + i * 0.32, 0.24), rng.range(0.4, 0.62), 0.013, 4, DARKS[i]);
  // The telecom bundle: thick, uneven, some of it nearly falling off.
  const n = k.dense ? rng.int(2, 3) : 2;
  for (let i = 0; i < n; i++) {
    const y0 = 5.75 + rng.range(-0.22, 0.22), y1 = 5.75 + rng.range(-0.22, 0.22);
    wire(k.fine, at(a, y0, 0.18 + i * 0.03), at(b, y1, 0.18 + i * 0.03), rng.range(0.35, i === n - 1 ? 1.05 : 0.7), rng.range(0.014, 0.036), 5, DARKS[i % 4]);
  }
  if (!full) return;
  // Service drops to the houses.
  const mid: P2 = [(a.x + b.x) / 2 - a.fx * 4, (a.z + b.z) / 2 - a.fz * 4];
  const near = k.layout.lots.filter((l) => l.kind !== 'vacant' && Math.hypot(l.x - mid[0], l.z - mid[1]) < 16);
  for (const l of near.slice(0, k.dense ? 2 : 1)) {
    const p = Math.hypot(a.x - l.x, a.z - l.z) < Math.hypot(b.x - l.x, b.z - l.z) ? a : b;
    const u = (rng.next() - 0.5) * l.width * 0.7;
    const ex = l.x + Math.cos(l.heading) * u - Math.sin(l.heading) * 0.35, ez = l.z - Math.sin(l.heading) * u - Math.cos(l.heading) * 0.35;
    wire(k.fine, at(p, 6.6 + rng.range(-0.2, 0.3), 0), [ex, standY(k.layout, ex, ez) + 3.05, ez], rng.range(0.15, 0.4), 0.011, 3, DARKS[1]);
  }
}

type PoolRow = { z: number; y: (x: number, z: number) => number; cut?: boolean };

/** Ornamental twin-globe post. `heading` points at what it lights; `rows` shape the pool on the ground. */
export function lampPost(k: Kit, x: number, z: number, heading: number, rows: PoolRow[]) {
  const y = standY(k.layout, x, z);
  const c = colors(x);
  const b = k.tall.at(x, y, z, heading);
  b.cyl('concrete', 0, 0, 0, 0.2, 0.17, 0.3, 10, { color: 0xe8e0d0 });
  b.cyl('metalPaint', 0, 0.3, 0, 0.075, 0.05, 3.5, 7, { color: 0x1f3a34, caps: false });
  for (const h of [0.55, 1.0, 3.1]) b.cyl('metalPaint', 0, h, 0, 0.1, 0.1, 0.07, 7, { color: h < 3 ? c.main : 0xd8a531 });
  b.tube('metalPaint', [-0.62, 3.72, 0], [0.62, 3.72, 0], 0.028, 5, { color: 0x1f3a34 });
  for (const s of [-1, 1]) {
    b.tube('metalPaint', [s * 0.08, 3.3, 0], [s * 0.52, 3.7, 0], 0.02, 4, { color: 0x1f3a34 });
    b.cyl('metalPaint', s * 0.6, 3.72, 0, 0.09, 0.12, 0.09, 7, { color: 0xd8a531 });
    b.sphere('lampGlow', s * 0.6, 3.97, 0, 0.19, 0.19, 0.19, 8);
    const l = b.world(s * 0.6, 3.97, 0);
    k.lights.halo(l.x, l.y, l.z, 1.15, 0xffdca8, hash(x, s), 0.8);
  }
  b.sphere('metalPaint', 0, 3.9, 0, 0.07, 0.11, 0.07, 6, { color: 0xd8a531 });
  k.lamps.push(b.world(0, 3.9, 0));
  k.lights.pool(x, z, heading, rows, 0, 6.5, 6.5, 0xffdca8, hash(x, 1), 0.95);
  k.colliders.push({ kind: 'cyl', pos: [x, y + 1.9, z], halfH: 1.9, r: 0.14, surface: 'metal', tag: 'pole' });
}

/** Rows of a light pool that steps down a curb `d` metres in front of the lamp. */
const steppedRows = (d: number, back: number, far: number): PoolRow[] => {
  const walk = (x: number, z: number) => groundY(x, z) + CURB_H + 0.03, road = (x: number, z: number) => groundY(x, z) + 0.045;
  return [{ z: -back, y: walk }, { z: d - 0.05, y: walk }, { z: d + 0.05, y: road, cut: true }, { z: d + (far - d) / 2, y: road }, { z: far, y: road }];
};

/** Globe lamps on the side of Av. Amazonas that has no utility line. */
export function lightAvenue(k: Kit) {
  for (const e of k.layout.edges) {
    if (!e.median) continue;
    const taken = k.layout.poles.find((p) => p.edge === e.id);
    const sd = taken && taken.x > e.pts[0][0] ? -1 : 1;
    for (let s = 16; s < e.length - 12; s += 15.4) {
      const q = alongPoly(e.pts, s);
      const x = q.x + sd * (e.width / 2 + 0.6), z = q.z;
      if (frontage(k.layout, x, z) || !k.occ.take(x, z, 0.5)) continue;
      lampPost(k, x, z, (-sd * Math.PI) / 2, steppedRows(0.6, 1.9, 7.2));
    }
  }
}

/** Street trees and waiting passengers keep their spots. */
export function reserveSpots(k: Kit) {
  // Both sidewalks beside the ensaio must stay clear of carts, benches and other props.
  for (const id of k.layout.rehearsalEdges) {
    const e = k.layout.edges[id];
    for (let i = -ENSAIO_END - 6; i <= ENSAIO_END + 6; i++) {
      const p = alongPoly(e.pts, e.length / 2 + i);
      for (const side of [-1, 1]) {
        const off = side * (e.width / 2 + 1.05);
        k.occ.add(p.x - p.dz * off, p.z + p.dx * off, 0.94);
      }
    }
  }
  for (const t of k.layout.trees) k.occ.add(t.x, t.z, 0.7);
  for (const h of k.layout.hails) k.occ.add(h.px, h.pz, 0.8);
}
