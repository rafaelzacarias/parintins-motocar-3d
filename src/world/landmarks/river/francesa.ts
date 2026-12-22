/**
 * Porto da Francesa: a timber boardwalk looping over the lagoon and the stilt village that grew along it.
 * World coordinates throughout; the walking surface is deckHeight(), lifted onto the bank wherever the ground is higher.
 */
import { clamp, TAU } from '../../../core/math';
import { hash, Rng } from '../../../core/rng';
import type { Batcher, V3 } from '../../../gfx/batcher';
import { DECK_Y, deckHeight, terrainHeight } from '../../terrain';
import type { Fleet } from './fleet';
import { antenna, bananas, bottles, bulb, bunting, C, cistern, coolbox, crate, dish, drum, fishCrate, flowers, fruitPile, HAMMOCKS, hammock, laundry, ROPE, sackPile, tinPlant, tuft, tyre, VIVID } from './goods';
import { arcature, archPath, ball, loft, ngon, type P2, panel, pipe, railing, sagging, shade, trim } from './kit';
import type { Site } from './site';
import type { SignKey } from './signs';

/** Collision height of the edge beams: taller than they look so the chassis meets them instead of climbing over. */
const KERB_STOP = 0.95;

/** Half width of the decking, and where the edge beams sit. */
const W = 3.4, BEAM = 3.22;
/** Half width of a pedestrian opening in the kerb. */
const GATE = 0.64;
const NE: P2 = [496, 104], SE: P2 = [496, 184];
const NW: P2 = [450.5, 110.1], SW: P2 = [444, 186.4];

/** Walking surface: the contract height, or the ground itself where the bank is still above it. */
function deckTop(x: number, z: number): number {
  const g = Math.max(terrainHeight(x, z), (terrainHeight(x - 1.5, z) + terrainHeight(x + 1.5, z)) / 2);
  return Math.max(deckHeight(x, z), g + 0.06);
}

interface Arm {
  from: P2;
  to: P2;
  /** Distance along the arm where planking starts, clear of the street. */
  start: number;
  /** +1 when the outer (open water) side is to the left of the walking direction. */
  outer: 1 | -1;
}

/** One sloping arm from the street to the main walk. */
function arm(s: Site, a: Arm) {
  const b = s.main;
  const L = Math.hypot(a.to[0] - a.from[0], a.to[1] - a.from[1]);
  const ux = (a.to[0] - a.from[0]) / L, uz = (a.to[1] - a.from[1]) / L;
  // Left normal of the walking direction.
  const nx = uz, nz = -ux;
  const end = L - W / Math.abs(ux) + 0.02;
  const n = Math.round((end - a.start) / 1.05);
  const verts: number[] = [], idx: number[] = [];
  const at = (t: number, o: number): V3 => { const x = a.from[0] + ux * t + nx * o, z = a.from[1] + uz * t + nz * o; return [x, deckTop(x, z), z]; };
  const level = (t: number) => { const c = at(t, 0); return Math.max(c[1], at(t, W)[1], at(t, -W)[1]); };
  const rng = new Rng(9);
  for (let i = 0; i <= n; i++) {
    const t = a.start + ((end - a.start) * i) / n, y = level(t) - (i === 0 ? 0.05 : 0);
    const l = at(t, W), r = at(t, -W);
    verts.push(l[0], y, l[2], r[0], y, r[2]);
    if (!i) continue;
    const k = (i - 1) * 6, p = (q: number): V3 => [verts[k + q * 3], verts[k + q * 3 + 1], verts[k + q * 3 + 2]];
    const v = (i * (end - a.start)) / n;
    b.quad('woodDeck', p(0), p(1), p(3), p(2), { uv: [0, v - (end - a.start) / n, W * 2, v], color: shade(0xffffff, rng.range(0.92, 1)) });
    idx.push(k / 3, k / 3 + 1, k / 3 + 2, k / 3 + 1, k / 3 + 3, k / 3 + 2);
    for (const [q, w] of [[0, 2], [3, 1]]) {
      const [c, d] = [p(q), p(w)];
      b.quad('woodPlank', [d[0], d[1] - 0.24, d[2]], [c[0], c[1] - 0.24, c[2]], c, d, { color: 0xb59a78 });
    }
  }
  s.mesh(verts, idx, { surface: 'wood', tag: 'deck' });

  // Beams, rope and piles only once the walk has left the bank.
  const free = (t: number) => { const [x, , z] = at(t, 0); return deckHeight(x, z) > terrainHeight(x, z) + 0.1; };
  let t0 = a.start;
  while (t0 < end && !free(t0)) t0 += 0.5;
  for (const sd of [-1, 1]) {
    const stop = sd === a.outer ? L + (W - 0.18) : end - 0.05;
    for (let t = t0; t < stop - 0.2; t += 4) {
      const q = Math.min(stop, t + 4);
      edgeBeam(s, at(t, sd * BEAM), at(q, sd * BEAM), Math.round(t / 4));
    }
    if (sd === a.outer) ropeRail(s, at(t0, sd * (W - 0.02)), at(stop, sd * (W - 0.02)));
  }
  for (let t = t0 + 0.8; t < end; t += 4.2) pileBent(s, at(t, 0), Math.atan2(nx, nz), level(t));
  for (const o of [-2.4, 0, 2.4]) for (let t = t0; t < end - 0.5; t += 6) {
    const q = Math.min(end, t + 6), [c, d] = [at(t, o), at(q, o)];
    b.tube('woodPlank', [c[0], level(t) - 0.36, c[2]], [d[0], level(q) - 0.36, d[2]], 0.12, 4, { color: 0x7d6850 });
  }
}

/** Solid kerb of squared timber, a hand's breadth high. */
function edgeBeam(s: Site, p: V3, q: V3, i: number) {
  const len = Math.hypot(q[0] - p[0], q[2] - p[2]), rot = Math.atan2(q[0] - p[0], q[2] - p[2]);
  const b = s.main;
  b.push((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, rot, -Math.atan2(q[1] - p[1], len));
  b.box('woodPlank', 0, 0.03, 0, 0.22, 0.22, len - 0.06, { color: i % 2 ? 0xe0cba8 : 0xcdb48e });
  for (const e of [-1, 1]) b.box('woodPlank', 0, -0.02, e * (len / 2 - 0.5), 0.3, 0.06, 0.24, { color: 0x8a7050 });
  b.pop();
  s.solid((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.05, (p[2] + q[2]) / 2, 0.24, KERB_STOP, len, { rotY: rot, surface: 'wood', tag: 'beam' });
}

/** Waist-high posts with two slack ropes; purely on the lagoon side. */
function ropeRail(s: Site, p: V3, q: V3) {
  const b = s.fine, len = Math.hypot(q[0] - p[0], q[2] - p[2]), n = Math.max(1, Math.round(len / 2.6));
  const at = (t: number): V3 => [p[0] + (q[0] - p[0]) * t, deckTop(p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t), p[2] + (q[2] - p[2]) * t];
  for (let i = 0; i <= n; i++) {
    const c = at(i / n);
    s.main.tube('woodPlank', [c[0], c[1] - 0.3, c[2]], [c[0], c[1] + 1.02, c[2]], 0.07, 6, { color: 0xc4a67c, caps: true, r1: 0.06 });
    b.cyl('metalPaint', c[0], c[1] + 0.9, c[2], 0.078, 0.078, 0.1, 6, { color: i % 2 ? C.red : C.blue });
    s.post(c[0], c[1], c[2], 0.07, 1, { surface: 'wood', tag: 'post' });
    if (i === n) break;
    const d = at((i + 1) / n);
    for (const h of [0.86, 0.48]) pipe(b, ROPE, sagging([c[0], c[1] + h, c[2]], [d[0], d[1] + h, d[2]], 0.1, 4), 0.024, 4, { color: 0xd8c08a });
  }
}

/** Two raking piles with a cap beam and cross bracing. */
function pileBent(s: Site, c: V3, rot: number, top: number) {
  const b = s.main;
  b.push(c[0], 0, c[2], rot);
  for (const sd of [-1, 1]) {
    b.tube('woodPlank', [sd * 2.95, -1.5, 0], [sd * 2.7, top - 0.42, 0], 0.15, 7, { color: 0x8d7358 });
    b.cyl('woodPlank', sd * 2.9, -0.35, 0, 0.17, 0.165, 0.62, 7, { color: 0x4a4a34, caps: false });
    b.tube('woodPlank', [sd * 2.8, 0.25, 0.1], [-sd * 2.75, top - 0.7, 0.1], 0.06, 4, { color: 0x84694c });
  }
  b.box('woodPlank', 0, top - 0.5, 0, 6.6, 0.18, 0.24, { color: 0x9a8060, bottom: true });
  b.pop();
}

/** The straight north-south walk, level over the water. Gaps list footbridges [z, half width, side]. */
function mainWalk(s: Site, gaps: [number, number, number][]) {
  const b = s.main, x = NE[0], z0 = NE[1] - W, z1 = SE[1] + W, y = DECK_Y, rng = new Rng(17);
  for (let z = z0; z < z1 - 0.01; z += 4.2) {
    const q = Math.min(z1, z + 4.2);
    b.quad('woodDeck', [x - W, y, q], [x + W, y, q], [x + W, y, z], [x - W, y, z], { uv: [0, z0 - q, W * 2, z0 - z], color: shade(0xffffff, rng.range(0.9, 1)) });
  }
  for (const sd of [-1, 1]) {
    b.push(x + sd * W, 0, (z0 + z1) / 2, (sd * Math.PI) / 2);
    b.box('woodPlank', 0, y - 0.26, -0.03, z1 - z0, 0.25, 0.08, { color: 0xb59a78 });
    b.pop();
    // Plank ends of uneven length break the straight edge.
    for (let z = z0 + 0.3; z < z1; z += rng.range(0.45, 1.3)) b.box('woodPlank', x + sd * (W + 0.06), y - 0.05, z, rng.range(0.14, 0.34), 0.05, 0.145, { color: shade(0xb8a184, rng.range(0.8, 1.1)), bottom: true });
  }
  b.poly('woodPlank', [[x - W, z0], [x + W, z0], [x + W, z1], [x - W, z1]], y - 0.26, { color: 0x4a3c2e, down: true });
  s.solid(x, y - 0.4, (z0 + z1) / 2, W * 2, 0.4, z1 - z0, { surface: 'wood', tag: 'deck' });
  for (let z = z0 + 1.2; z < z1; z += 4.1) pileBent(s, [x, y, z], 0, y);
  for (const o of [-2.4, 0, 2.4]) b.tube('woodPlank', [x + o, y - 0.36, z0], [x + o, y - 0.36, z1], 0.12, 4, { color: 0x7d6850 });

  for (const sd of [-1, 1]) {
    // Where the arms join, the inner beam stops.
    const lo = sd > 0 ? z0 + 0.1 : NE[1] + W + 0.5, hi = sd > 0 ? z1 - 0.1 : SE[1] - W - 0.2;
    const cuts = gaps.filter((g) => g[2] === sd).sort((p, q) => p[0] - q[0]);
    let from = lo;
    const run = (a: number, c: number) => {
      if (c - a < 0.4) return;
      const n = Math.max(1, Math.round((c - a) / 4));
      for (let i = 0; i < n; i++) edgeBeam(s, [x + sd * BEAM, y, a + ((c - a) * i) / n], [x + sd * BEAM, y, a + ((c - a) * (i + 1)) / n], i);
      if (sd > 0) ropeRail(s, [x + W - 0.02, y, a], [x + W - 0.02, y, c]);
    };
    for (const [z, h] of cuts) {
      run(from, z - h);
      from = z + h;
    }
    run(from, hi);
  }
}

// ---------------------------------------------------------------- houses

interface House {
  /** Middle of the porch edge that faces the walk. */
  x: number;
  z: number;
  /** Heading of the facade. */
  rot: number;
  w: number;
  d: number;
  wall: number;
  trim: number;
  roof: 'zinc' | 'thatch';
  /** Ridge across (0) or towards the walk (1). */
  gable: 0 | 1;
  /** Offset of the door, and of the plank bridge in front of it, from the middle of the facade. */
  door: number;
  /** Length of the plank bridge to the walk. */
  bridge: number;
  sign?: SignKey;
  seed: number;
}

const FLOOR = DECK_Y + 0.12;

function stiltHouse(s: Site, h: House) {
  const rng = new Rng(h.seed);
  s.in(h.x, FLOOR, h.z, h.rot, () => {
    const b = s.main, f = s.fine;
    const { w, d } = h, P = 1.75, wallH = 2.55, zf = -P, zb = -P - d;
    const pale = 0xfff4de;
    // Platform on piles.
    b.box('woodPlank', 0, -0.12, (zb + 0.1) / 2, w + 0.5, 0.12, P + d + 0.4, { color: 0xd9c2a0, bottom: true });
    for (const x of [-w / 2 + 0.2, 0, w / 2 - 0.2]) for (const z of [-0.2, (zf + zb) / 2, zb + 0.3]) {
      b.tube('woodPlank', [x * 1.03, -FLOOR - 1.3, z], [x, -0.12, z], 0.12, 6, { color: 0x8f755a });
      if (x) b.tube('woodPlank', [x, -FLOOR + 0.35, z], [-x * 0.1, -0.3, z], 0.045, 3, { color: 0x7d654c });
    }
    for (const z of [-0.2, zb + 0.3]) b.box('woodPlank', 0, -0.32, z, w + 0.3, 0.2, 0.14, { color: 0x8f755a, bottom: true });

    // Walls with corner boards and a skirting colour.
    b.box('woodPainted', 0, 0, (zf + zb) / 2, w, wallH, d, { color: h.wall, skip: '+y' });
    for (const i of [-1, 1]) for (const z of [zf, zb]) b.box('woodPainted', i * (w / 2 - 0.02), 0, z, 0.15, wallH, 0.15, { color: pale });
    b.box('woodPainted', 0, 0, (zf + zb) / 2, w + 0.05, 0.24, d + 0.05, { color: h.trim, skip: '+y' });
    b.box('woodPainted', 0, wallH - 0.14, (zf + zb) / 2, w + 0.06, 0.14, d + 0.06, { color: pale, skip: '+y' });

    const win = (x: number, ww: number, face: () => void) => {
      face();
      b.quad('windowDark', [x - ww / 2, 0.95, 0.02], [x + ww / 2, 0.95, 0.02], [x + ww / 2, 1.95, 0.02], [x - ww / 2, 1.95, 0.02], { color: Math.floor(rng.next() * 0xffffff) });
      trim(b, 'woodPainted', [[x - ww / 2, 0.95], [x - ww / 2, 1.95], [x + ww / 2, 1.95], [x + ww / 2, 0.95]], 0.09, 0.07, { color: pale, closed: true });
      b.box('woodPainted', x, 0.95, 0.05, 0.05, 1, 0.04, { color: pale });
      b.box('woodPainted', x, 0.8, 0.1, ww + 0.3, 0.07, 0.24, { color: pale, bottom: true });
      for (const q of [-1, 1]) {
        b.push(x + q * (ww / 2 + 0.06), 0.93, 0.06, -q * rng.range(0.1, 0.7));
        b.box('woodPainted', q * ww * 0.27, 0, 0, ww * 0.5, 1.04, 0.045, { color: h.trim, bottom: true });
        for (const yy of [0.18, 0.76]) b.box('woodPainted', q * ww * 0.27, yy, 0.03, ww * 0.42, 0.07, 0.03, { color: shade(h.trim, 0.78), bottom: true });
        b.pop();
      }
      b.pop();
    };
    const doorX = h.door, winX = -Math.sign(doorX) * w * 0.24;
    win(winX, 1, () => b.push(0, 0, zf, 0));
    win(-d * 0.18, 0.9, () => b.push(w / 2, 0, (zf + zb) / 2, Math.PI / 2));
    win(d * 0.18, 0.9, () => b.push(-w / 2, 0, (zf + zb) / 2, -Math.PI / 2));
    for (const q of [-0.25, 0.25]) win(q * w, 0.9, () => b.push(0, 0, zb, Math.PI));
    // Half-open stable door.
    b.quad('windowDark', [doorX - 0.45, 0, zf + 0.02], [doorX + 0.45, 0, zf + 0.02], [doorX + 0.45, 2.02, zf + 0.02], [doorX - 0.45, 2.02, zf + 0.02], { color: 0xd8a040 });
    trim(b, 'woodPainted', archPath(0.9, 1.99, 2, doorX, 0, 0.03), 0.1, 0.07, { color: pale, z: zf });
    b.box('woodPainted', doorX, 0.02, zf + 0.04, 0.88, 0.95, 0.05, { color: h.trim });
    b.push(doorX - 0.45, 1, zf + 0.06, -1.1);
    b.box('woodPainted', 0.44, 0, 0, 0.86, 0.98, 0.045, { color: h.trim, bottom: true });
    b.pop();

    // Roof: main gable plus a lower porch slope.
    const rise = h.roof === 'thatch' ? 2.1 : 1.35, tint = h.roof === 'zinc' ? rng.pick([0xffffff, 0xf0d8c4, 0xc8dce8, 0xe8b8a4]) : 0xffffff;
    const over = h.roof === 'thatch' ? 0.6 : 0.42, thick = h.roof === 'thatch' ? 0.2 : 0.06;
    b.gable(h.roof, 0, wallH, (zf + zb) / 2, w, rise, d, { alongZ: h.gable === 1, over, thick, color: tint, end: 'woodPainted', endColor: shade(h.wall, 0.95) });
    const y0 = wallH - 0.32, y1 = h.gable ? wallH + 0.02 : wallH - 0.02;
    panel(b, h.roof, [[-w / 2 - 0.35, y0, 0.35], [w / 2 + 0.35, y0, 0.35], [w / 2 + 0.35, y1 + 0.1, zf - 0.02], [-w / 2 - 0.35, y1 + 0.1, zf - 0.02]], thick, { color: tint });
    f.push(0, 0, 0.36);
    arcature(f, 'woodPainted', -w / 2 - 0.35, w / 2 + 0.35, y0 - 0.28, Math.round((w + 0.7) / 0.34), { h: 0.24, depth: 0.03, color: pale, seg: 3, back: true });
    f.pop();
    if (h.gable) {
      trim(b, 'woodPainted', ngon(12, 0.3).map(([p, q]): P2 => [p, wallH + rise * 0.42 + q]).reverse(), 0.09, 0.08, { color: h.trim, closed: true, z: zf });
      b.push(0, wallH + rise * 0.42, zf + 0.03, 0, Math.PI / 2);
      b.cyl('windowDark', 0, 0, 0, 0.28, 0.28, 0.01, 10, { color: 0x4488cc });
      b.pop();
    }

    // Porch posts, rail, step gap in front of the door.
    const n = w > 6 ? 4 : 3;
    for (let i = 0; i < n; i++) b.box('woodPainted', -w / 2 + 0.1 + (i * (w - 0.2)) / (n - 1), 0, -0.08, 0.12, y0 - 0.04, 0.12, { color: i % 2 ? h.trim : pale });
    const rail = (x0: number, x1: number) => x1 - x0 > 0.4 && railing(f, 'woodPainted', [[x0, 0, -0.08], [x1, 0, -0.08]], { h: 0.86, color: pale, top: h.trim, post: 0, gap: 0.24, r: 0.032 });
    rail(-w / 2 + 0.1, doorX - 0.62);
    rail(doorX + 0.62, w / 2 - 0.1);
    for (const sd of [-1, 1]) railing(f, 'woodPainted', [[sd * (w / 2 - 0.04), 0, -0.08], [sd * (w / 2 - 0.04), 0, zf]], { h: 0.86, color: pale, top: h.trim, post: 0, gap: 0.24, r: 0.032 });
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + 0.45 + rng.next() * (w - 0.9);
      if (Math.abs(x - doorX) > 0.85) tinPlant(f, x, 0.89, -0.08, rng, 1.05);
    }

    // Plank bridge to the walk.
    if (h.bridge > 0) {
      const L = h.bridge + 0.2;
      for (let i = 0; i < Math.round(L / 0.19); i++) b.box('woodPlank', doorX + rng.range(-0.03, 0.03), -0.1 + rng.range(-0.008, 0.008), 0.18 + i * 0.19, 1.15, 0.05, 0.17, { color: shade(0xd0b690, rng.range(0.82, 1.05)), bottom: true });
      for (const q of [-0.45, 0.45]) b.box('woodPlank', doorX + q, -0.22, L / 2 + 0.05, 0.1, 0.13, L, { color: 0x8f755a, bottom: true });
      s.solid(doorX, -0.22, L / 2, 1.2, 0.17, L + 0.2, { surface: 'wood', tag: 'bridge' });
    }
    s.solid(0, -0.2, (zb + 0.1) / 2, w + 0.5, 0.2, P + d + 0.4, { surface: 'wood', tag: 'house' });
    s.solid(0, 0, (zf + zb) / 2, w, 3.4, d, { surface: 'wood', tag: 'house' });
    s.solid((doorX - 0.62 - w / 2) / 2, 0, -0.08, Math.max(0.2, doorX - 0.62 + w / 2), 0.9, 0.12, { surface: 'wood', tag: 'house' });
    s.solid((doorX + 0.62 + w / 2) / 2, 0, -0.08, Math.max(0.2, w / 2 - doorX - 0.62), 0.9, 0.12, { surface: 'wood', tag: 'house' });

    // Life on the porch and the roof.
    if (rng.chance(0.62)) hammock(f, [winX - Math.sign(winX) * 0.9, 1.85, -0.35], [winX + Math.sign(winX) * 0.75, 1.85, zf + 0.3], 0.95, 0.85, rng.pick(HAMMOCKS));
    else {
      f.box('woodPlank', winX, 0.42, zf + 0.35, 1.3, 0.05, 0.34, { color: h.trim, bottom: true });
      for (const q of [-0.55, 0.55]) f.box('woodPlank', winX + q, 0, zf + 0.35, 0.06, 0.42, 0.3, { color: C.darkWood });
    }
    const top = wallH + rise;
    if (rng.chance(0.7)) antenna(f, w * 0.2 * rng.sign(), top - 0.45, (zf + zb) / 2 + 0.2, rng.range(1.4, 2.4), rng.next() * 3);
    if (rng.chance(0.4)) dish(f, -w * 0.3, wallH + rise * 0.35, zf - d * 0.2, 0.4 - h.rot, 0.38);
    if (rng.chance(0.5)) {
      const x = (w / 2 + 0.75) * rng.sign(), z = zb + 0.9;
      for (const i of [-0.45, 0.45]) for (const k of [-0.45, 0.45]) b.tube('woodPlank', [x + i * 1.2, -FLOOR - 1, z + k * 1.2], [x + i, 1.75, z + k], 0.06, 4, { color: 0x8f755a });
      b.box('woodPlank', x, 1.75, z, 1.25, 0.08, 1.25, { color: 0xb59a78, bottom: true });
      cistern(b, x, 1.83, z, 0.52, rng.pick([0x2a72c8, 0x2a72c8, 0x2f8aa0]));
    }
    if (h.sign) {
      f.box('woodPlank', winX * 0.2, y0 + 0.28, 0.5, 3.1, 0.86, 0.06, { color: C.darkWood, bottom: true });
      s.signs.quad(f, h.sign, winX * 0.2, y0 + 0.32, 0.54, 3);
    }
    const lamp = doorX + Math.sign(doorX) * 0.75;
    bulb(s, f, lamp, 2.0, -0.35, 0.075, 1.3);
    f.tube('metalPaint', [lamp, 2.05, -0.35], [lamp, y0 + 0.05, -0.35], 0.01, 3, { color: C.black });
  });
}

/** White and blue chapel of the fishermen with a bell gable. */
function chapel(s: Site, x: number, z: number, rot: number) {
  s.in(x, FLOOR, z, rot, () => {
    const b = s.main, w = 4.6, d = 6.4, h = 3.1, blue = 0x2a6fd0, white = 0xffffff;
    b.box('woodPlank', 0, -0.12, -d / 2 + 0.7, w + 1.2, 0.12, d + 2.2, { color: 0xd9c2a0, bottom: true });
    for (const i of [-1, 0, 1]) for (const k of [0.9, -d / 2, -d + 0.2]) b.tube('woodPlank', [i * 2.3, -FLOOR - 1.3, k], [i * 2.1, -0.12, k], 0.12, 6, { color: 0x8f755a });
    b.box('woodPainted', 0, 0, -d / 2, w, h, d, { color: white, skip: '+y' });
    b.box('woodPainted', 0, 0, -d / 2, w + 0.06, 0.5, d + 0.06, { color: blue, skip: '+y' });
    for (const i of [-1, 1]) for (const k of [0, -d]) b.box('woodPainted', i * (w / 2), 0, k, 0.2, h, 0.2, { color: blue });
    b.gable('zinc', 0, h, -d / 2, w, 1.9, d, { alongZ: true, over: 0.35, color: 0xd8604a, end: 'woodPainted', endColor: white });
    trim(b, 'woodPainted', [[-w / 2 - 0.35, h - 0.28], [0, h + 1.9], [w / 2 + 0.35, h - 0.28]], -0.2, 0.1, { color: blue, z: 0.02 });
    b.quad('windowDark', [-0.62, 0, 0.03], [0.62, 0, 0.03], [0.62, 2.3, 0.03], [-0.62, 2.3, 0.03], { color: 0xffc040 });
    trim(b, 'woodPainted', archPath(1.24, 1.75, 9, 0, 0), 0.16, 0.12, { color: blue });
    for (const q of [-1, 1]) {
      b.push(q * 0.62, 0, 0.08, q * 1.9);
      b.box('woodPainted', -q * 0.31, 0, 0, 0.6, 2.1, 0.05, { color: blue });
      b.pop();
      s.signs.quad(b, q < 0 ? 'lancet0' : 'lancet1', q * 1.55, 1.15, 0.03, 0.62, 1.5);
      trim(b, 'woodPainted', archPath(0.62, 1.22, 7, q * 1.55, 1.15), 0.12, 0.08, { color: blue });
      b.push((q * w) / 2, 0, -d / 2, (q * Math.PI) / 2);
      for (const u of [-1.7, 0, 1.7]) {
        s.signs.quad(b, u ? 'lancet2' : 'lancet3', u, 1.15, 0.03, 0.62, 1.4);
        trim(b, 'woodPainted', archPath(0.62, 1.12, 7, u, 1.15), 0.12, 0.08, { color: blue });
      }
      b.pop();
    }
    s.signs.quad(b, 'rose', 0, 3.05, 0.05, 0.9, 0.9);
    trim(b, 'woodPainted', ngon(16, 0.45).map(([p, q]): P2 => [p, 3.5 + q]).reverse(), 0.1, 0.09, { color: blue, closed: true });
    // Bell cote.
    b.box('woodPainted', 0, h + 1.55, -0.7, 1.3, 0.5, 1.3, { color: white });
    for (const i of [-1, 1]) for (const k of [-1, 1]) b.box('woodPainted', i * 0.52, h + 2.05, -0.7 + k * 0.52, 0.14, 1.05, 0.14, { color: blue });
    b.hip('zinc', 0, h + 3.1, -0.7, 1.3, 1.25, 1.3, { over: 0.24, color: 0xd8604a });
    b.lathe('metalPaint', 0, h + 2.3, -0.7, [[0.27, 0], [0.22, 0.16], [0.17, 0.36], [0.06, 0.46], [0, 0.48]], 10, { color: C.gold });
    b.box('metalPaint', 0, h + 4.3, -0.7, 0.07, 0.85, 0.07, { color: C.gold });
    b.box('metalPaint', 0, h + 4.75, -0.7, 0.5, 0.07, 0.07, { color: C.gold });
    s.signs.quad(s.fine, 'capela', 0, 2.52, 0.13, 1.9);
    railing(b, 'woodPainted', [[-w / 2 - 0.5, 0, 1.2], [-w / 2 - 0.5, 0, -d]], { h: 0.85, color: white, top: blue, post: 1.6, r: 0.035 });
    s.solid(0, -0.2, -d / 2 + 0.7, w + 1.2, 0.2, d + 2.2, { surface: 'wood', tag: 'chapel' });
    s.solid(0, 0, -d / 2, w, 5, d, { surface: 'wood', tag: 'chapel' });
    bulb(s, s.fine, 0, 2.15, 0.45, 0.09, 1.6);
    s.lamp(0, 2.3, 1.2, 8, 0xffc27a, 1.2);
  });
}

// ---------------------------------------------------------------- floating things

/** Pontão do Jacaré: fuel for canoes and the village mascot on the roof. */
function fuelPontoon(s: Site, x: number, z: number, rot: number) {
  s.in(x, 0, z, rot, () => {
    const b = s.main, f = s.fine, T = 0.62, w = 11, d = 8, rng = new Rng(5);
    for (let i = 0; i < 9; i++) for (const k of [-1, 1]) {
      b.push(-w / 2 + 0.7 + i * 1.2, 0.18, k * (d / 2 - 1.2), 0, (k * Math.PI) / 2);
      b.cyl('metalPaint', 0, 0, 0, 0.36, 0.36, 1.15, 9, { color: i % 3 ? 0x2f74b8 : 0xd23a2a });
      b.pop();
    }
    b.box('woodDeck', 0, T - 0.16, 0, w, 0.16, d, { bottom: true });
    b.box('woodPlank', 0, T - 0.2, d / 2 + 0.03, w + 0.1, 0.24, 0.08, { color: C.gold });
    // Hut.
    b.box('woodPainted', 0, T, -1.7, 6.4, 2.6, 3.2, { color: 0xffd84a, skip: '+y' });
    b.box('woodPainted', 0, T, -1.7, 6.46, 0.7, 3.26, { color: 0x17803f, skip: '+y' });
    for (const i of [-1, 1]) for (const k of [-0.1, -3.3]) b.box('woodPainted', i * 3.2, T, k, 0.16, 2.6, 0.16, { color: C.white });
    b.quad('windowDark', [-2.4, T + 1, -0.08], [0.2, T + 1, -0.08], [0.2, T + 2.05, -0.08], [-2.4, T + 2.05, -0.08], { color: 0xffa040 });
    b.box('woodPlank', -1.1, T + 0.95, 0.08, 2.9, 0.07, 0.5, { color: C.wood, bottom: true });
    b.box('woodPainted', 1.9, T, -0.06, 0.95, 2.05, 0.06, { color: 0x17803f });
    b.gable('zinc', 0, T + 2.6, -0.9, 7, 1.05, 5.4, { over: 0.45, color: 0xf0e8dc, end: 'woodPainted', endColor: 0xffd84a });
    for (const i of [-1, 1]) b.box('woodPainted', i * 3.3, T, 1.6, 0.14, 2.62, 0.14, { color: C.red });
    s.signs.quad(b, 'jacare', 0, T + 2.42, 2.34, 6.2);
    b.box('woodPlank', 0, T + 2.38, 2.28, 6.4, 1.78, 0.08, { color: C.darkWood, bottom: true });
    b.push(0, 0, 2.27, Math.PI);
    s.signs.quad(b, 'jacare', 0, T + 2.42, 0.06, 6.2);
    b.pop();
    alligator(b, 0.2, T + 3.72, -0.9, Math.PI / 2, 1.15);
    // Pumps.
    for (const [px, c] of [[-1.6, C.red], [1.6, C.blue]]) {
      b.box('metalPaint', px, T, 2.7, 0.75, 0.16, 0.6, { color: 0x9aa0a4 });
      b.box('metalPaint', px, T + 0.16, 2.7, 0.62, 1.35, 0.44, { color: c });
      b.box('metalPaint', px, T + 0.95, 2.7, 0.5, 0.42, 0.47, { color: C.white });
      b.box('metalPaint', px, T + 1.02, 2.95, 0.36, 0.12, 0.01, { color: 0x20262a });
      b.push(px, T + 1.5, 2.7, 0, Math.PI / 2);
      b.cyl('metalPaint', 0, -0.2, 0, 0.31, 0.31, 0.4, 14, { color: c, bottomCap: true });
      b.pop();
      ball(b, 'lampGlow', px, T + 1.98, 2.7, 0.15, 0xffffff, 1);
      s.halo(px, T + 1.98, 2.7, 1.6);
      pipe(f, 'plastic', [[px + 0.32, T + 0.9, 2.7], [px + 0.62, T + 0.75, 2.72], [px + 0.58, T + 0.3, 2.74], [px + 0.4, T + 0.62, 2.8], [px + 0.33, T + 1.05, 2.82]], 0.022, 5, { color: 0x1d1d1f });
    }
    for (let i = 0; i < 7; i++) drum(f, -4.6 + (i % 2) * 0.66, T, -3.2 + Math.floor(i / 2) * 0.68, rng.pick([C.red, C.blue, C.gold]));
    coolbox(f, 4.5, T, -2.6, 0.1, 1.25);
    coolbox(f, 4.5, T + 0.54, -2.6, -0.06, 1.1);
    s.signs.quad(f, 'gelo', 4.55, T + 1.18, -2.3, 1.1, undefined, { back: true });
    for (const i of [-1, 1]) for (const k of [-2.4, 1.2]) tyre(f, i * (w / 2 + 0.12), 0.45, k, 'x', 0.3);
    for (const q of [-4, 0, 4]) tyre(f, q, 0.42, d / 2 + 0.16, 'z', 0.3);
    s.solid(0, -0.4, 0, w, 0.4 + T, d, { surface: 'wood', tag: 'pontoon' });
    s.solid(0, T, -1.7, 6.6, 3.2, 3.3, { surface: 'wood', tag: 'pontoon' });
    s.lamp(0, T + 2.3, 2.6, 13, 0xffd080, 1.6);
  });
}

/** Painted plywood-and-fibre alligator, grinning; faces +z. */
function alligator(b: Batcher, x: number, y: number, z: number, rot: number, k: number) {
  b.push(x, y, z, rot);
  const green = 0x3fae3a, belly = 0xf2e87a;
  const st: [z: number, r: number, h: number, y: number][] = [[-2.6, 0.03, 0.03, 0.12], [-2, 0.12, 0.13, 0.12], [-1.3, 0.26, 0.24, 0.2], [-0.5, 0.42, 0.34, 0.3], [0.3, 0.42, 0.34, 0.32], [0.75, 0.3, 0.28, 0.36], [1.1, 0.32, 0.26, 0.42], [1.35, 0.26, 0.16, 0.44], [2.05, 0.2, 0.1, 0.42], [2.2, 0.04, 0.04, 0.42]];
  const rows = Array.from({ length: 9 }, (_, j) => st.map(([zz, r, h, yy]): V3 => { const a = (j / 8) * TAU; return [Math.sin(a) * r * k, (yy - Math.cos(a) * h) * k, zz * k]; }));
  loft(b, 'metalPaint', rows, { color: (j) => (j === 0 || j === 7 ? belly : j % 2 ? green : shade(green, 0.86)), flip: true });
  // Lower jaw hangs open, teeth on both.
  b.push(0, 0.3 * k, 1.15 * k, 0, 0.28);
  b.box('metalPaint', 0, -0.1 * k, 0.45 * k, 0.4 * k, 0.09 * k, 1.05 * k, { color: green, top: 'metalPaint', topColor: 0xd8485a, bottom: true });
  for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) b.cyl('metalPaint', sd * 0.17 * k, -0.01 * k, (0.1 + i * 0.15) * k, 0.03 * k, 0, 0.1 * k, 4, { color: C.white, caps: false });
  b.pop();
  for (const sd of [-1, 1]) {
    ball(b, 'metalPaint', sd * 0.17 * k, 0.72 * k, 1.08 * k, 0.13 * k, green, 1);
    ball(b, 'metalPaint', sd * 0.19 * k, 0.76 * k, 1.17 * k, 0.085 * k, C.white, 1);
    ball(b, 'metalPaint', sd * 0.2 * k, 0.77 * k, 1.24 * k, 0.04 * k, 0x111111);
    for (const zz of [0.4, -0.7]) {
      pipe(b, 'metalPaint', [[sd * 0.3 * k, 0.25 * k, zz * k], [sd * 0.62 * k, 0.12 * k, (zz + 0.1) * k], [sd * 0.68 * k, -0.02 * k, (zz + 0.3) * k]], 0.09 * k, 5, { color: shade(green, 0.9) });
    }
  }
  for (let i = 0; i < 9; i++) b.cyl('metalPaint', 0, (0.55 - Math.abs(i - 5) * 0.045) * k, (-1.9 + i * 0.32) * k, 0.07 * k, 0, 0.15 * k, 4, { color: 0xd8e04a, caps: false });
  b.pop();
}

/** Floating vegetable garden with a scarecrow in a festival shirt. */
function garden(s: Site, x: number, z: number, rot: number) {
  s.in(x, 0, z, rot, () => {
    const b = s.main, f = s.fine, T = 0.42, w = 11, d = 5.6, rng = new Rng(66);
    for (let i = 0; i < 6; i++) b.tube('woodPlank', [-w / 2 - 0.4, 0.1, -d / 2 + 0.3 + i], [w / 2 + 0.4, 0.1, -d / 2 + 0.3 + i], 0.33, 7, { caps: true, color: 0xb79a78 });
    b.box('woodDeck', 0, T - 0.06, 0, w, 0.06, d, { bottom: true });
    for (let i = 0; i < 4; i++) {
      const cx = -4 + i * 2.65;
      b.box('woodPlank', cx, T, 0, 1.75, 0.42, 4.7, { color: 0xd0b088, skip: '+y' });
      b.poly('dirt', [[cx - 0.82, -2.3], [cx + 0.82, -2.3], [cx + 0.82, 2.3], [cx - 0.82, 2.3]], T + 0.36, { color: 0x7a5a44 });
      for (let k = 0; k < 7; k++) for (const q of [-0.42, 0.1, 0.55]) {
        const [px, pz] = [cx + q + rng.range(-0.06, 0.06), -2 + k * 0.66 + rng.range(-0.08, 0.08)];
        if (i === 0) tuft(f, px, T + 0.34, pz, 5, 0.42, 0x5fae4a, rng, { width: 0.02, droop: 0.05 });
        else if (i === 1) { if (q < 0.5) ball(f, 'matte', px + 0.12, T + 0.44, pz, 0.19, rng.pick([0x8fce5a, 0x6fb24a, 0x9a5a9a]), 0, 0.72); }
        else if (i === 2) {
          if (q !== 0.1) continue;
          f.tube('woodPlank', [px, T + 0.3, pz], [px, T + 1.45, pz], 0.016, 3, { color: C.wood });
          ball(f, 'matte', px, T + 0.95, pz, 0.27, 0x3f8a34, 0, 1.6);
          for (let m = 0; m < 4; m++) ball(f, 'plastic', px + Math.cos(m * 1.7) * 0.25, T + 0.7 + m * 0.15, pz + Math.sin(m * 1.7) * 0.25, 0.055, 0xe0301e);
        } else flowers(f, px, T + 0.4, pz, 0.2, rng.pick([C.gold, C.orange, C.pink]), rng, 5);
      }
    }
    // Scarecrow, half Garantido, half Caprichoso.
    f.tube('woodPlank', [5, T, 1.9], [5, T + 1.75, 1.9], 0.035, 5, { color: C.wood });
    f.tube('woodPlank', [4.25, T + 1.35, 1.9], [5.75, T + 1.35, 1.9], 0.03, 5, { color: C.wood });
    for (const [sd, c] of [[-1, C.red], [1, C.blue]]) {
      f.box('fabric', 5 + sd * 0.17, T + 0.75, 1.9, 0.34, 0.68, 0.24, { color: c, bottom: true });
      f.box('fabric', 5 + sd * 0.52, T + 1.24, 1.9, 0.44, 0.2, 0.18, { color: c, bottom: true });
    }
    ball(f, 'fabric', 5, T + 1.72, 1.9, 0.17, 0xe8d4a0, 1);
    f.lathe('matte', 5, T + 1.78, 1.9, [[0.4, 0], [0.38, 0.03], [0.17, 0.05], [0.13, 0.22], [0, 0.25]], 10, { color: 0xe0c070 });
    s.signs.quad(f, 'horta', 0, T + 0.95, d / 2 + 0.06, 2.7, undefined, { back: true });
    for (const q of [-1.2, 1.2]) f.tube('woodPlank', [q, T, d / 2 + 0.02], [q, T + 1.62, d / 2 + 0.02], 0.03, 4, { color: C.wood });
    s.solid(0, -0.3, 0, w, 0.3 + T + 0.4, d, { surface: 'wood', tag: 'garden' });
  });
}

/** Net spread over a rail to dry: a slack diagonal mesh with floats along the head rope. */
function dryingNet(s: Site, x: number, y: number, z: number, rot: number, L: number, color: number) {
  s.in(x, y, z, rot, () => {
    const b = s.fine, H = 1.9, n = Math.round(L / 0.2);
    for (const sd of [-1, 1]) b.tube('woodPlank', [(sd * L) / 2, -0.1, 0], [(sd * L) / 2, H + 0.12, 0], 0.055, 5, { color: C.wood });
    b.tube('woodPlank', [-L / 2 - 0.2, H, 0], [L / 2 + 0.2, H, 0], 0.045, 5, { color: C.wood });
    const at = (u: number, v: number): V3 => [-L / 2 + u * L, H - v * (1.35 + 0.22 * Math.sin(u * 9)), 0.07 + 0.42 * v * v + 0.06 * Math.sin(u * 21)];
    const strand = (u0: number, v0: number, u1: number, v1: number) => {
      const N = 4;
      for (let i = 0; i < N; i++) {
        const p = at(u0 + ((u1 - u0) * i) / N, v0 + ((v1 - v0) * i) / N), q = at(u0 + ((u1 - u0) * (i + 1)) / N, v0 + ((v1 - v0) * (i + 1)) / N), t = 0.011;
        b.quad('fabric', [p[0] - t, p[1], p[2]], [p[0] + t, p[1], p[2]], [q[0] + t, q[1], q[2]], [q[0] - t, q[1], q[2]], { color });
      }
    };
    const span = 1.35 / L;
    for (let i = -Math.round(span * n); i <= n; i++) {
      const u = i / n;
      const c0 = clamp(-u / span), c1 = clamp((1 - u) / span);
      if (c1 > c0) { strand(u + c0 * span, c0, u + c1 * span, c1); strand(1 - u - c0 * span, c0, 1 - u - c1 * span, c1); }
    }
    for (let i = 0; i <= 10; i++) { const p = at(i / 10, 1); ball(b, 'plastic', p[0], p[1], p[2], 0.05, i % 2 ? 0xf07a1a : C.white); }
  });
}

/** Victoria regia: rimmed pads, some in flower. */
function lilies(s: Site, x: number, z: number, n: number, spread: number, seed: number) {
  const b = s.fine, rng = new Rng(seed);
  const placed: [number, number, number][] = [];
  for (let i = 0; i < n * 3 && placed.length < n; i++) {
    const a = rng.next() * TAU, q = Math.sqrt(rng.next()) * spread, r = rng.range(0.45, 1.05);
    const px = x + Math.cos(a) * q * 1.4, pz = z + Math.sin(a) * q;
    if (terrainHeight(px, pz) > -0.7 || placed.some(([u, w, t]) => Math.hypot(px - u, pz - w) < r + t + 0.06)) continue;
    placed.push([px, pz, r]);
    const g = shade(0x5f9a3a, rng.range(0.85, 1.12));
    b.lathe('matte', px, 0.03, pz, [[r * 0.94, 0], [r, 0.09], [r * 0.96, 0.09], [r * 0.9, 0.025], [r * 0.45, 0.03], [0, 0.02]], 14, { color: g, rotY: rng.next() });
    for (let k = 0; k < 7; k++) {
      const t = (k / 7) * TAU + rng.next() * 0.2;
      b.quad('matte', [px + Math.sin(t) * 0.012, 0.062, pz - Math.cos(t) * 0.012], [px - Math.sin(t) * 0.012, 0.062, pz + Math.cos(t) * 0.012], [px + Math.cos(t) * r * 0.86 - Math.sin(t) * 0.006, 0.06, pz + Math.sin(t) * r * 0.86 + Math.cos(t) * 0.006], [px + Math.cos(t) * r * 0.86 + Math.sin(t) * 0.006, 0.06, pz + Math.sin(t) * r * 0.86 - Math.cos(t) * 0.006], { color: 0xa8c86a });
    }
    if (rng.chance(0.4)) flowerCup(b, px + rng.range(-0.4, 0.4) * r + r * 0.9, 0.06, pz, rng.pick([0xfff4f8, 0xf49ac0, 0xfff4f8]), rng);
  }
}

function flowerCup(b: Batcher, x: number, y: number, z: number, color: number, rng: Rng) {
  for (const [n, r, h, k] of [[8, 0.24, 0.1, 1], [6, 0.13, 0.2, 0.92]]) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng.next() * 0.2, c = Math.cos(a), s = Math.sin(a), w = 0.055;
    b.triangle('matte', [x - s * w, y, z + c * w], [x + s * w, y, z - c * w], [x + c * r, y + h, z + s * r], { color: shade(color, k) });
    b.triangle('matte', [x + s * w, y, z - c * w], [x - s * w, y, z + c * w], [x + c * r, y + h, z + s * r], { color: shade(color, k) });
  }
  ball(b, 'matte', x, y + 0.08, z, 0.05, C.gold);
}

/** Springboard pier: the one place where the edge is left open on purpose. */
function springboard(s: Site, z: number) {
  const b = s.main, x0 = NE[0] + W - 0.02, L = 11, w = 5.2, rise = 1.15, y = (t: number) => DECK_Y - 0.01 + rise * t * t, n = 8;
  const verts: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + L * t;
    verts.push(x, y(t), z - w / 2, x, y(t), z + w / 2);
    if (i === n) break;
    const q = (i + 1) / n, x1 = x0 + L * q;
    b.quad('woodDeck', [x, y(t), z - w / 2], [x, y(t), z + w / 2], [x1, y(q), z + w / 2], [x1, y(q), z - w / 2], { uv: [0, L * t, w, L * q], color: i % 2 ? 0xffffff : 0xf0e6d8 });
    b.quad('woodPlank', [x, y(t) - 0.2, z + w / 2], [x1, y(q) - 0.2, z + w / 2], [x1, y(q), z + w / 2], [x, y(t), z + w / 2], { color: i % 2 ? C.red : C.white });
    b.quad('woodPlank', [x1, y(q) - 0.2, z - w / 2], [x, y(t) - 0.2, z - w / 2], [x, y(t), z - w / 2], [x1, y(q), z - w / 2], { color: i % 2 ? C.blue : C.white });
    b.quad('woodPlank', [x, y(t) - 0.2, z - w / 2], [x1, y(q) - 0.2, z - w / 2], [x1, y(q) - 0.2, z + w / 2], [x, y(t) - 0.2, z + w / 2], { color: 0x4a3c2e });
    idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  b.quad('woodPlank', [x0 + L, y(1) - 0.2, z + w / 2], [x0 + L, y(1) - 0.2, z - w / 2], [x0 + L, y(1), z - w / 2], [x0 + L, y(1), z + w / 2], { color: C.gold });
  s.mesh(verts, idx, { surface: 'wood', tag: 'deck' });
  for (const t of [0.35, 0.68, 0.97]) for (const sd of [-1, 1]) {
    b.tube('woodPlank', [x0 + L * t, -1.4, z + sd * (w / 2 - 0.1)], [x0 + L * t, y(t) - 0.2, z + sd * (w / 2 - 0.3)], 0.14, 6, { color: 0x8d7358 });
    b.tube('woodPlank', [x0 + L * t, 0.2, z + sd * (w / 2 - 0.2)], [x0 + L * t, y(t) - 0.5, z - sd * (w / 2 - 0.3)], 0.055, 4, { color: 0x84694c });
  }
  // Painted arrows invite the brave.
  for (let i = 0; i < 3; i++) {
    const t = 0.3 + i * 0.2, x = x0 + L * t, yy = y(t + 0.05) + 0.03;
    for (const sd of [-1, 1]) {
      const p: [V3, V3, V3, V3] = [[x + 0.9, yy + 0.06, z], [x + 0.35, yy + 0.06, z], [x - 0.35, yy, z + sd * 1.3], [x + 0.2, yy, z + sd * 1.3]];
      b.quad('woodPainted', ...(sd > 0 ? p : [p[1], p[0], p[3], p[2]] as typeof p), { color: C.gold });
    }
  }
}

function streetLamp(s: Site, x: number, z: number, dir: number) {
  const b = s.fine, y = DECK_Y;
  s.main.tube('woodPlank', [x, y - 0.4, z], [x, y + 4.1, z], 0.085, 6, { color: 0xb89a70, caps: true, r1: 0.065 });
  pipe(b, 'metalPaint', [[x, y + 3.85, z], [x + dir * 0.5, y + 4.15, z], [x + dir * 0.95, y + 4.0, z]], 0.025, 4, { color: C.iron });
  b.lathe('metalPaint', x + dir * 0.95, y + 3.78, z, [[0.24, 0], [0.2, 0.06], [0.05, 0.2]], 9, { color: C.forest });
  bulb(s, b, x + dir * 0.95, y + 3.77, z, 0.1, 2.3);
  s.lamp(x + dir * 1.2, y + 3.6, z, 13.5, 0xffbf73, 1.7);
  s.post(x, y, z, 0.1, 4, { surface: 'wood', tag: 'pole' });
}

export function buildFrancesa(s: Site, fleet: Fleet) {
  const f = s.fine, rng = new Rng(1965);
  const outerX = NE[0] + W, innerX = NE[0] - W;
  const PAL: [number, number][] = [
    [0x2fb5a8, 0xffc83a], [0xffcf3f, 0x1f6fc4], [0xf47a9a, 0x1f8a6a], [0x4f9fe8, 0xf4f0e0], [0xf08a3a, 0x1c5fa8], [0x9ad04a, 0xc8302a], [0xe84a3a, 0xffe9b0], [0xb58ae0, 0xffb03a],
    [0xfff2d0, 0x1f7fb8], [0x5fd0c0, 0xe0404a], [0xffa0b8, 0x2a62b8], [0x7ac0f0, 0xf07a1a], [0xf4e04a, 0x2f8a4a], [0xff8a6a, 0x2a7a8a], [0xa8d8a0, 0x8a3fa0], [0x3f8fd8, 0xffd23f],
  ];
  const houses: House[] = [];
  const gaps: [number, number, number][] = [];
  let k = 0;
  const add = (x: number, z: number, rot: number, w: number, d: number, bridge: number, sign?: SignKey) => {
    const [wall, tr] = PAL[k % PAL.length];
    houses.push({ x, z, rot, w, d, wall, trim: tr, roof: k % 5 === 3 ? 'thatch' : 'zinc', gable: (k * 7) % 3 === 0 ? 1 : 0, door: (hash(k, 3) < 0.5 ? -1 : 1) * w * 0.17, bridge, sign, seed: 700 + k * 13 });
    k++;
  };
  // Lagoon side, looking back at the walk.
  const east: [number, number, number, SignKey?][] = [[110.6, 6.4, 5.4], [119.6, 7, 6, 'taberna'], [128.4, 5.8, 5.2], [147.4, 6.6, 5.8], [156.4, 6.2, 5.2, 'rabeta'], [165.4, 6.4, 6]];
  for (const [z, w, d, sign] of east) add(outerX + 2 + rng.range(0, 0.5), z, -Math.PI / 2, w, d, 2.2, sign);
  // Town side.
  const west: [number, number, number, SignKey?][] = [[114.4, 6.2, 5.2], [123, 6.8, 5.6], [132.2, 6, 5.4, 'dindin'], [141.2, 6.8, 5.8], [150.4, 6, 5], [159.4, 6.6, 5.6], [171.6, 6.2, 5.4]];
  for (const [z, w, d, sign] of west) add(innerX - 1.9 - rng.range(0, 0.5), z, Math.PI / 2, w, d, 2.1, sign);
  // Along the two arms, and a second row reached by footbridges.
  add(476.5, 101.6, 0.133, 6.2, 5.2, 1.6);
  add(486.6, 98.9, 0.133, 6.4, 5.4, 2.9);
  add(472.5, 190.4, Math.PI, 6.4, 5.4, 1.8);
  add(483, 190.9, Math.PI, 6, 5.2, 2.6);
  add(520.5, 137.6, -Math.PI / 2, 6.6, 5.6, 0);
  for (const h of houses) {
    stiltHouse(s, h);
    // The kerb opens only as wide as the footbridge: people pass, a motocar does not.
    const z = h.z - h.door * Math.sin(h.rot);
    if (h.x > 499 && h.x < 505) gaps.push([z, GATE, 1]);
    else if (h.x > 486 && h.x < 492 && h.z > 110 && h.z < 180) gaps.push([z, GATE, -1]);
  }

  const pier = 176.6;
  gaps.push([pier, 2.6, 1], [139, GATE, 1], [185.6, GATE, 1]);
  mainWalk(s, gaps);
  arm(s, { from: NW, to: NE, start: 4.3, outer: 1 });
  arm(s, { from: SW, to: SE, start: 4.3, outer: -1 });
  springboard(s, pier);
  chapel(s, outerX + 2.4, 186.6, -Math.PI / 2);
  for (let i = 0; i < 13; i++) s.main.box('woodPlank', outerX + 0.12 + i * 0.19, DECK_Y - 0.02, 185.6, 0.17, 0.05, 1.4, { color: shade(0xd0b690, rng.range(0.82, 1.05)), bottom: true });

  s.solid(outerX + 1.25, DECK_Y - 0.2, 185.6, 2.6, 0.2, 1.4, { surface: 'wood', tag: 'bridge' });

  // Footbridge to the back row, with a landing for canoes.
  const plankway = (x0: number, z0: number, x1: number, z1: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(x1 - x0, z1 - z0), b = s.main;
    b.push((x0 + x1) / 2, FLOOR - 0.12, (z0 + z1) / 2, rot);
    b.quad('woodDeck', [-0.65, 0, L / 2], [0.65, 0, L / 2], [0.65, 0, -L / 2], [-0.65, 0, -L / 2], { uv: [0, 0, 1.3, L] });
    for (const sd of [-1, 1]) b.box('woodPlank', sd * 0.62, -0.18, 0, 0.1, 0.18, L, { color: 0x9a8060, bottom: true });
    railing(b, 'woodPlank', [[0.62, 0, -L / 2], [0.62, 0, L / 2]], { h: 0.95, color: 0xcdb48e, post: 1.8, r: 0.035 });
    for (let t = -L / 2 + 0.6; t < L / 2; t += 2.6) for (const sd of [-1, 1]) b.tube('woodPlank', [sd * 0.7, -FLOOR - 1.2, t], [sd * 0.55, 0, t], 0.075, 5, { color: 0x8d7358 });
    b.pop();
    s.in((x0 + x1) / 2, FLOOR - 0.12, (z0 + z1) / 2, rot, () => s.solid(0, -0.2, 0, 1.4, 0.2, L, { surface: 'wood', tag: 'bridge' }));
  };
  plankway(outerX, 139, 518.4, 139);

  fuelPontoon(s, 512.2, 99.6, -Math.PI / 2 - 0.12);
  garden(s, 515.5, 196.5, -0.5);
  for (const z of [107.2, 124.1, 142.6, 161, 181.4]) streetLamp(s, outerX + 0.28, z, -1);
  streetLamp(s, innerX - 0.3, 116.9 + 1.6, 1);
  streetLamp(s, innerX - 0.3, 154.9, 1);

  // Pennants across the walk, higher than any load.
  const flags = [C.red, C.white, C.blue, C.gold];
  for (const [z, d] of [[112.6, 1.6], [126, -1.4], [136.4, 1.2], [152.8, -1.5], [162.2, 1.6], [169.4, -1]]) {
    for (const [x, zz] of [[innerX - 0.55, z], [outerX + 0.45, z + d]]) s.main.tube('woodPlank', [x, DECK_Y - 1.2, zz], [x, DECK_Y + 5.6, zz], 0.055, 5, { color: 0xc4a67c });
    bunting(f, [innerX - 0.55, DECK_Y + 5.5, z], [outerX + 0.45, DECK_Y + 5.5, z + d], 0.6, flags, 0.4);
  }

  // Washing between neighbours.
  const line = (x: number, z0: number, z1: number, y = FLOOR + 2.15) => laundry(f, [x, y, z0], [x, y - 0.1, z1], rng);
  line(outerX + 3.4, 113.9, 116);
  line(outerX + 6.4, 123.2, 125.5);
  line(innerX - 4.4, 117.6, 119.6);
  line(innerX - 5.4, 126.5, 129.2);
  line(innerX - 4.2, 135.3, 137.7);
  line(innerX - 4.6, 144.7, 147.4);
  line(innerX - 4.4, 153.5, 156);
  line(innerX - 4.6, 162.8, 168.4);
  line(outerX + 4.4, 150.8, 153.2);
  line(outerX + 4.4, 159.6, 162.1);
  laundry(f, [480.2, FLOOR + 2.1, 98.6], [482.8, FLOOR + 2.1, 98], rng);
  laundry(f, [475.9, FLOOR + 2.1, 193.6], [479.7, FLOOR + 2.1, 193.8], rng);

  // Working platform between the houses: nets, fish, bananas.
  s.main.box('woodPlank', outerX + 3.4, FLOOR - 0.24, 142.4, 6, 0.12, 4.6, { color: 0xcdb48e, bottom: true });
  for (const i of [0.7, 3.4, 6.1]) for (const q of [140.4, 144.4]) s.main.tube('woodPlank', [outerX + i, -1.2, q], [outerX + i, FLOOR - 0.24, q], 0.1, 5, { color: 0x8d7358 });
  s.solid(outerX + 3.4, FLOOR - 0.3, 142.4, 6, 0.18, 4.6, { surface: 'wood', tag: 'bridge' });
  dryingNet(s, outerX + 3.4, FLOOR - 0.12, 144.3, Math.PI, 5, 0x2f9a8a);
  dryingNet(s, innerX - 3.6, FLOOR, 177.4, Math.PI / 2, 4.4, 0x3f7fc8);
  s.main.box('woodPlank', innerX - 2.9, FLOOR - 0.24, 177.4, 5.4, 0.12, 5, { color: 0xcdb48e, bottom: true });
  for (const i of [0.6, 5]) for (const q of [175.4, 179.4]) s.main.tube('woodPlank', [innerX - i, -1.2, q], [innerX - i, FLOOR - 0.24, q], 0.1, 5, { color: 0x8d7358 });
  fishCrate(f, outerX + 1.6, FLOOR - 0.12, 141.4, 0.1, 1, rng, 0xd23a2a);
  fishCrate(f, outerX + 2.8, FLOOR - 0.12, 141.5, -0.1, 0, rng, 0x2f86d0);
  coolbox(f, outerX + 4.2, FLOOR - 0.12, 141.4, 0.1, 1.1);
  crate(f, innerX - 1, FLOOR - 0.12, 176, 0.3);
  fruitPile(f, innerX - 1, FLOOR + 0.06, 176, 0.5, 0.34, 'tucuma', rng, 2);
  crate(f, innerX - 1.1, FLOOR - 0.12, 176.8, -0.1);
  sackPile(f, innerX - 1.4, FLOOR - 0.12, 178.8, 2, 1, 2, rng, 0xf0e4c4);
  // Taberna shelf on its porch.
  s.in(outerX + 2.9, FLOOR, 121.6, -Math.PI / 2, () => {
    f.box('woodPlank', 0, 0.85, -0.7, 2.2, 0.06, 0.5, { color: C.wood, bottom: true });
    f.box('woodPainted', 0, 0, -0.62, 2.1, 0.85, 0.08, { color: VIVID[3] });
    bottles(f, -0.4, 0.91, -0.7, 8, 0.15, rng);
    fruitPile(f, 0.65, 0.91, -0.7, 0.6, 0.4, 'manga', rng, 2);
    bananas(f, -0.95, 2.1, -0.5, 0.75, rng, 0.9);
  });

  for (const [x, z, n, r] of [[480, 120.6, 9, 4.6], [477, 136, 10, 5], [476.5, 160, 10, 5.4], [507.5, 137.2, 5, 2.4], [521, 118, 11, 5], [524, 158, 12, 6], [509.5, 172, 6, 3], [500, 199, 9, 5], [484, 200.5, 7, 4], [505, 88.5, 9, 5]] as const) lilies(s, x, z, n, r, Math.round(x + z));

  // Canoes nose up to every porch.
  const moor: [string, number, number, number][] = [
    ['canoe0', 508.6, 115.2, 0.1], ['canoe1', 509.8, 124.2, 0.4], ['canoe2', 506.8, 133.4, 1.35], ['canoe3', 512.4, 141.8, 1.5], ['canoe4', 509.6, 152, -0.1], ['canoe5', 509.2, 161, 0.25], ['canoe1', 507, 171, 1.4],
    ['canoe2', 481.6, 118.7, 0.15], ['canoe5', 481, 127.6, -0.1], ['canoe0', 480.4, 146, 0.05], ['canoe3', 480.8, 155.2, 0.2], ['canoe4', 481.6, 166.4, -0.3], ['canoe1', 490.6, 97, 1.7], ['canoe3', 477.8, 200.4, 1.5], ['canoe0', 521.6, 146.6, 0.2],
    ['voadeira0', 517.6, 107.8, 1.9], ['voadeira1', 519.6, 95.4, 0.1], ['canoe4', 506.2, 93, 1.2], ['canoe2', 512.6, 203.6, 1.1],
  ];
  for (const [m, x, z, a] of moor) fleet.add(m, { x, z, heading: a, heave: 0.035, roll: 0.03, range: 230 });
}
