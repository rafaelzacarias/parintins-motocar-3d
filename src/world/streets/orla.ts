/** The riverfront: promenade, stone retaining wall, balustrade with hearts and stars, stairs, thatched kiosks. */
import * as THREE from 'three';
import { hash, Rng } from '../../core/rng';
import { CURB_H, type Layout, type P2 } from '../layout';
import { bankZ, terrainHeight } from '../terrain';
import type { Ground } from './ground';
import { groundY } from './ground';
import { type Kit, QUAY, TEAM, colors, quayY, standY } from './kit';
import type { Batcher, V3 } from '../../gfx/batcher';
import { type Rgb, rgb } from './meshbuf';
import { bench, parasol, plaque, shrub } from './models';
import { heartShape, starShape, strokeText } from './painter';
import { lampPost } from './poles';
import { curbStone } from './sidewalks';
import type { Food } from './signs';
import { offsetLine } from './util';

const X0 = -459;
const X1 = 459;
/** Half width of the gap left for the port ramp, and its centre. */
const RAMP = { x: -170, half: 6 };
const STAIRS = [-318, 0, 262];
const STAIR_W = 5;
/** Quay fronts left open for boats: port and market. */
const OPEN: P2[] = [[-230, -110], [54, 114]];

const topZ = (x: number) => bankZ(x) - QUAY;
const isOpen = (x: number) => OPEN.some(([a, b]) => x > a && x < b);
const atStairs = (x: number, pad = 0) => STAIRS.some((s) => Math.abs(x - s) < STAIR_W / 2 + pad);

/** River-side curb line of the avenue as a function of x. */
function curbLine(layout: Layout): P2[] {
  const pts: P2[] = [];
  for (const e of layout.edges.filter((o) => o.name === 'Av. Beira-Rio').sort((a, b) => a.pts[0][0] - b.pts[0][0])) pts.push(...(pts.length ? e.pts.slice(1) : e.pts));
  const line = offsetLine(pts, -5.5);
  line[0] = [X0, line[0][1]];
  line[line.length - 1] = [X1, line[line.length - 1][1]];
  return line;
}

const zAt = (line: P2[], x: number) => {
  for (let i = 1; i < line.length; i++) if (x <= line[i][0] || i === line.length - 1) {
    const [a, b] = [line[i - 1], line[i]];
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  }
  return line[0][1];
};

export function buildOrla(k: Kit, g: Ground) {
  const line = curbLine(k.layout);
  pavement(k, g, line);
  wall(k, g);
  balustrade(k);
  for (const x of STAIRS) stairs(k, x);
  furnish(k, line);
}

/** Every x where the outline bends, so columns share their edges. */
function columns(line: P2[], step: number): number[] {
  const xs = new Set<number>([X0, X1, RAMP.x - RAMP.half, RAMP.x + RAMP.half]);
  for (const p of line) if (p[0] > X0 && p[0] < X1) xs.add(p[0]);
  for (let x = X0; x < X1; x += step) xs.add(x);
  const s = [...xs].sort((a, b) => a - b);
  return s.filter((x, i) => i === 0 || x - s[i - 1] > 0.05);
}

function pavement(k: Kit, g: Ground, line: P2[]) {
  const xs = columns(line, 3);
  const verts: number[] = [];
  const idx: number[] = [];
  const white = rgb(0xffffff);
  // The same rows feed the drawn pavement and its collider, so wheels touch what you see.
  const rows = (x: number, ramp: boolean): number[] => {
    const a = topZ(x), b = bankZ(x) + 0.05, c = ramp ? -8 : zAt(line, x) - 0.13;
    const n = 4;
    return [a, ...Array.from({ length: n + 1 }, (_, i) => b + ((c - b) * i) / n)];
  };
  for (let i = 0; i < xs.length - 1; i++) {
    const [x0, x1] = [xs[i], xs[i + 1]];
    // The port ramp stays at road level down to its end node.
    const ramp = Math.abs((x0 + x1) / 2 - RAMP.x) < RAMP.half;
    const r0 = rows(x0, ramp), r1 = rows(x1, ramp);
    const m = r0.length;
    const buf = g.chunks.at('calcadao', (x0 + x1) / 2, r0[m - 1]);
    const base = verts.length / 3;
    let first = 0;
    for (const [x, r] of [[x0, r0], [x1, r1]] as const) for (let q = 0; q < m; q++) {
      const y = q === m - 1 ? groundY(x, r[q]) + CURB_H : quayY(x, r[q]);
      const sx = (quayY(x + 1, r[q]) - quayY(x - 1, r[q])) / 2, sz = (quayY(x, r[q] + 1) - quayY(x, r[q])) / 1;
      const l = 1 / Math.hypot(sx, 1, sz);
      const v = buf.v(x, y, r[q], -sx * l, l, -sz * l, x, r[q], white);
      if (!q && x === x0) first = v;
      verts.push(x, y, r[q]);
    }
    for (let q = 0; q < m - 1; q++) {
      const a = first + q;
      buf.q(a, a + 1, a + m + 1, a + m);
      idx.push(base + q, base + q + 1, base + m + q, base + m + q, base + q + 1, base + m + q + 1);
    }
    // Bevelled curb in the collider so wheels climb it.
    if (!ramp) {
      const c = verts.length / 3;
      for (const [x, r] of [[x0, r0], [x1, r1]] as const) verts.push(x, groundY(x, r[m - 1]) + CURB_H, r[m - 1], x, groundY(x, r[m - 1]) - 0.25, r[m - 1] + 0.26);
      idx.push(c, c + 1, c + 2, c + 2, c + 1, c + 3);
    }
  }
  k.colliders.push({ kind: 'mesh', verts: new Float32Array(verts), idx: new Uint32Array(idx), surface: 'concrete', tag: 'orla' });

  // Curb stones along the avenue and round the ramp.
  const buf = (x: number, z: number) => g.chunks.at('curb', x, z);
  const [red, blue, pale] = [rgb(0xc9202a), rgb(0x1a52c0), rgb(0xf4ede0)];
  const stone = (a: P2, b: P2, n: P2) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const marks: number[] = [];
    for (let s = 1.5; s < len; s += 1.5) marks.push(s / len);
    const main = (a[0] + b[0]) / 2 < 0 ? red : blue;
    curbStone(buf((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), a, b, n, n, CURB_H, (t) => (Math.floor((t * len) / 1.5) % 2 ? pale : main), marks);
  };
  const L = RAMP.x - RAMP.half, R = RAMP.x + RAMP.half;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const cutA: P2 = [Math.max(a[0], R), zAt(line, Math.max(a[0], R))], cutB: P2 = [Math.min(b[0], L), zAt(line, Math.min(b[0], L))];
    if (a[0] < L) stone(a, cutB, [0, 1]);
    if (b[0] > R) stone(cutA, b, [0, 1]);
  }
  stone([L, zAt(line, L)], [L, -8], [1, 0]);
  stone([R, -8], [R, zAt(line, R)], [-1, 0]);
  stone([L, -8], [R, -8], [0, 1]);
}

/** Battered stone revetment: leans out far enough to cover the natural slope of the bank. */
function wall(k: Kit, g: Ground) {
  const xs: number[] = [];
  for (let x = X0; x < X1; x += 2.4) xs.push(x);
  xs.push(X1);
  const rows = 5;
  const section = (x: number): [number, number][] => {
    const b = bankZ(x);
    const h = quayY(x, b) - 0.2;
    // Distance at which the bank dips below the water, plus a margin.
    let d = 4;
    while (terrainHeight(x, b - d) > -0.4 && d < 9) d += 0.25;
    d += 0.8;
    const out: [number, number][] = [];
    for (let i = 0; i <= rows; i++) { const t = i / rows; out.push([b - QUAY - 0.02 - (d - QUAY) * t, h + (-0.7 - h) * t]); }
    out.push([b - d - 1.2, -2.6]);
    return out;
  };
  const tone = (y: number, x: number): Rgb => {
    const n = 0.82 + 0.3 * hash(Math.floor(x / 5), Math.floor(y));
    const wet = Math.max(0, Math.min(1, (1.7 - y) / 1.6));
    return [n * (0.86 - 0.52 * wet), n * (0.82 - 0.42 * wet), n * (0.74 - 0.5 * wet)];
  };
  const cv: number[] = [], ci: number[] = [];
  let u = 0;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const s = section(x);
    for (const [z, y] of s) cv.push(x, y, z);
    if (i === xs.length - 1) break;
    const x1 = xs[i + 1], t = section(x1);
    const len = Math.hypot(x1 - x, t[0][0] - s[0][0]);
    const buf = g.chunks.at('cobble', (x + x1) / 2, s[0][0]);
    const nx = (t[0][0] - s[0][0]) / len, nz = -(x1 - x) / len;
    let v = 0;
    for (let r = 0; r < s.length - 1; r++) {
      const dz = Math.hypot(s[r + 1][0] - s[r][0], s[r + 1][1] - s[r][1]);
      const up = (s[r][0] - s[r + 1][0]) / dz, out = (s[r][1] - s[r + 1][1]) / dz;
      const n = [nx * out, up, nz * out] as const;
      const a = buf.v(x, s[r][1], s[r][0], ...n, u, -v, tone(s[r][1], x));
      buf.v(x1, t[r][1], t[r][0], ...n, u + len, -v, tone(t[r][1], x));
      buf.v(x1, t[r + 1][1], t[r + 1][0], ...n, u + len, -v - dz, tone(t[r + 1][1], x));
      buf.v(x, s[r + 1][1], s[r + 1][0], ...n, u, -v - dz, tone(s[r + 1][1], x));
      buf.q(a, a + 1, a + 2, a + 3);
      v += dz;
      const m = s.length;
      const c0 = i * m + r, c1 = (i + 1) * m + r;
      ci.push(c0, c1, c0 + 1, c0 + 1, c1, c1 + 1);
    }
    u += len;

    // Coping stone with a dark shadow gap below it.
    const b = k.tall;
    const [z0, z1] = [topZ(x), topZ(x1)];
    const [h0, h1] = [quayY(x, z0), quayY(x1, z1)];
    b.at(x, 0, z0);
    const dx = x1 - x, dzz = z1 - z0;
    const paint = atStairs((x + x1) / 2) ? 0xf4ede0 : Math.floor(i / 2) % 2 ? 0xf4ede0 : colors(x).main;
    const lip = 0.13;
    b.quad('concrete', [dx, h1 - 0.24, dzz - lip], [0, h0 - 0.24, -lip], [0, h0 + 0.02, -lip], [dx, h1 + 0.02, dzz - lip], { color: paint });
    b.quad('concrete', [0, h0 + 0.02, 0.42], [dx, h1 + 0.02, dzz + 0.42], [dx, h1 + 0.02, dzz - lip], [0, h0 + 0.02, -lip], { color: 0xe3dccc });
    b.quad('concrete', [0, h0 - 0.24, -lip], [dx, h1 - 0.24, dzz - lip], [dx, h1 - 0.24, dzz + 0.1], [0, h0 - 0.24, 0.1], { color: 0x6a645a });
    if (i % 6 === 3 && !atStairs(x, 1.5)) buttress(b, s, nx, nz, colors(x).main);
  }
  k.colliders.push({ kind: 'mesh', verts: new Float32Array(cv), idx: new Uint32Array(ci), surface: 'concrete', tag: 'seawall' });
}

/** Concrete rib up the face of the wall, painted at the top; the frame origin is (x, 0, z0) of the section `s`. */
function buttress(b: Batcher, s: [number, number][], nx: number, nz: number, paint: number) {
  const w = 0.38, out = 0.32, z0 = s[0][0];
  const tx = -nz, tz = nx;
  const [t, m, e] = [s[0], s[1], s[s.length - 2]];
  const P = (p: [number, number], u: number, o: number): V3 => [tx * u + nx * o, p[1], p[0] - z0 + tz * u + nz * o];
  for (const [a, c, color] of [[t, m, paint], [m, e, 0xcfc6b4]] as [[number, number], [number, number], number][]) {
    b.quad('concrete', P(c, w, out), P(c, -w, out), P(a, -w, out), P(a, w, out), { color });
    b.quad('concrete', P(c, -w, out), P(c, -w, -0.3), P(a, -w, -0.3), P(a, -w, out), { color });
    b.quad('concrete', P(c, w, -0.3), P(c, w, out), P(a, w, out), P(a, w, -0.3), { color });
  }
}

const RAIL_IN = 0.18;

/** Ironwork bays between painted posts: hearts in the west, stars in the east. */
function balustrade(k: Kit) {
  const bay = 2.9;
  let x = X0 + 0.3;
  let run: P2[] = [];
  const flush = () => {
    // One box per few bays, as long as the wall is straight.
    for (let i = 0; i < run.length - 1;) {
      let j = i + 1;
      const h = Math.atan2(run[j][0] - run[i][0], run[j][1] - run[i][1]);
      while (j < run.length - 1 && j - i < 4 && Math.abs(Math.atan2(run[j + 1][0] - run[j][0], run[j + 1][1] - run[j][1]) - h) < 0.03) j++;
      const [a, b] = [run[i], run[j]];
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      k.colliders.push({ kind: 'box', pos: [mx, quayY(mx, mz) + 0.6, mz], half: [0.14, 0.75, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.1], rotY: h, surface: 'metal', tag: 'railing' });
      i = j;
    }
    run = [];
  };
  const place = (px: number): P2 => [px, topZ(px) + RAIL_IN];
  while (x < X1 - 0.3) {
    const slope = (bankZ(x + 1) - bankZ(x - 1)) / 2;
    const nx = Math.min(X1 - 0.3, x + bay / Math.hypot(1, slope));
    const mid = (x + nx) / 2;
    if (isOpen(x) || isOpen(nx) || atStairs(mid, 0.4)) {
      if (run.length) { post(k, run[run.length - 1]); flush(); }
      // Resume exactly at the far side of the gap.
      const stair = STAIRS.find((s) => Math.abs(mid - s) < STAIR_W / 2 + 0.4 + bay);
      const gap = OPEN.find(([a, b]) => nx > a && x < b);
      x = gap ? gap[1] + 0.02 : stair !== undefined && x < stair ? stair + STAIR_W / 2 + 0.25 : nx;
      continue;
    }
    const a = place(x), b = place(nx);
    if (!run.length) run.push(a);
    run.push(b);
    post(k, a);
    panel(k, a, b, Math.round(x / bay));
    x = nx;
  }
  if (run.length) { post(k, run[run.length - 1]); flush(); }
}

function post(k: Kit, p: P2) {
  const c = colors(p[0]);
  const y = quayY(p[0], p[1]);
  const b = k.small.at(p[0], y, p[1]);
  b.box('concrete', 0, 0, 0, 0.24, 1.04, 0.24, { color: 0xf6f0e2, skip: '+y' });
  b.box('concrete', 0, 1.04, 0, 0.32, 0.07, 0.32, { color: 0xf6f0e2, bottom: true });
  b.box('concrete', 0, 1.11, 0, 0.2, 0.09, 0.2, { color: c.main });
}

function panel(k: Kit, a: P2, b: P2, i: number) {
  const c = colors(a[0]);
  const ya = quayY(a[0], a[1]), yb = quayY(b[0], b[1]);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const h = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2;
  const s = k.small.at((a[0] + b[0]) / 2, (ya + yb) / 2, (a[1] + b[1]) / 2, h);
  const slope = (yb - ya) / len;
  const L = len / 2;
  const iron = { color: c.dark };
  for (const [y, r] of [[0.14, 0.024], [0.8, 0.024], [0.97, 0.042]] as const) s.tube('metalPaint', [-L, y - slope * L, 0], [L, y + slope * L, 0], r, y > 0.9 ? 5 : 4, y > 0.9 ? { color: c.main } : iron);
  const bars = 10;
  for (let j = 1; j < bars; j++) {
    const u = -L + (j / bars) * len;
    if (i % 2 === 0 && Math.abs(u) < 0.36) continue;
    s.box('metalPaint', u, 0.14 + slope * u, 0, 0.024, 0.66, 0.02, { ...iron, skip: '+x-x+y' });
  }
  if (i % 2 === 0) plaque(s, a[0] < 0 ? heartShape(0.52, 12) : starShape(0.3), 0, 0.46, -0.015, 0.03, a[0] < 0 ? 0xe01b24 : 0x2a6ae8, { both: true });
}

function stairs(k: Kit, x: number) {
  const z0 = topZ(x) + 0.42;
  const top = quayY(x, z0);
  const c = colors(x === 0 ? -1 : x);
  const c2 = colors(x === 0 ? 1 : x);
  const rise = 0.19, run = 0.34;
  const n = Math.ceil((top + 1.0) / rise);
  const w = STAIR_W;
  const b = k.tall.at(x, 0, z0, Math.PI);
  // Local +z now points at the river.
  for (let i = 0; i < n; i++) {
    const y = top - i * rise, z = i * run;
    const wet = Math.max(0, Math.min(1, (1.4 - y) / 1.4));
    const tread = wet > 0.5 ? 0x7d7a62 : wet > 0 ? 0xaaa48e : 0xd8d0be;
    b.quad('concrete', [-w / 2, y - rise, z + run], [w / 2, y - rise, z + run], [w / 2, y - rise, z], [-w / 2, y - rise, z], { color: tread });
    b.quad('concrete', [-w / 2, y - rise, z], [w / 2, y - rise, z], [w / 2, y, z], [-w / 2, y, z], { color: wet > 0 ? 0x8a8468 : i % 2 ? 0xf4ede0 : i % 4 === 0 ? c.main : c2.main });
  }
  const D = n * run, yEnd = top - n * rise;
  for (const s of [-1, 1]) {
    const X = s * (w / 2 + 0.2);
    // Solid cheek walls down to the river bed.
    const f = (p: [number, number, number][]) => (s > 0 ? p : [p[1], p[0], p[3], p[2]]) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]];
    b.quad('concrete', ...f([[X + s * 0.2, -3, D], [X + s * 0.2, -3, 0], [X + s * 0.2, top + 0.45, 0], [X + s * 0.2, yEnd + 0.45, D]]), { color: 0xc9bfa8 });
    b.quad('concrete', ...f([[X - s * 0.2, top - 1, 0], [X - s * 0.2, yEnd - 1, D], [X - s * 0.2, yEnd + 0.45, D], [X - s * 0.2, top + 0.45, 0]]), { color: 0xe9e1d0 });
    b.quad('concrete', [X - 0.2, yEnd + 0.45, D], [X + 0.2, yEnd + 0.45, D], [X + 0.2, top + 0.45, 0], [X - 0.2, top + 0.45, 0], { color: s < 0 ? c2.main : c.main });
    b.box('concrete', X, top - 0.1, -0.1, 0.5, 1.15, 0.5, { color: 0xf6f0e2 }).sphere('concrete', X, top + 1.24, -0.1, 0.24, 0.24, 0.24, 10, { color: s < 0 ? c2.main : c.main });
    const q = b.world(X, top + 0.2, D / 2);
    k.colliders.push({ kind: 'box', pos: [q.x, top - (n * rise) / 2, q.z], half: [0.2, 0.75, Math.hypot(D, n * rise) / 2], quat: tilt(Math.atan2(n * rise, D)), surface: 'concrete', tag: 'stairs' });
    k.colliders.push({ kind: 'box', pos: [b.world(X, 0, -0.1).x, top + 0.5, z0 + 0.1], half: [0.25, 0.6, 0.25], surface: 'concrete', tag: 'stairs' });
  }
  const r0 = b.world(-w / 2, top, 0), r1 = b.world(w / 2, top, 0), r2 = b.world(w / 2, yEnd, D), r3 = b.world(-w / 2, yEnd, D);
  k.colliders.push({ kind: 'mesh', verts: new Float32Array([...r0.toArray(), ...r1.toArray(), ...r2.toArray(), ...r3.toArray()]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]), surface: 'concrete', tag: 'stairs' });
  // Bollards keep motocars out of the river.
  for (const u of [-1.5, 0, 1.5]) {
    const q = b.world(u, top, -0.75);
    k.small.at(q.x, top, q.z).lathe('concrete', 0, 0, 0, [[0.17, 0], [0.17, 0.08], [0.12, 0.12], [0.11, 0.6], [0.15, 0.66], [0.13, 0.78], [0, 0.84]], 12, { color: u ? 0xf6f0e2 : 0xffc21c });
    k.colliders.push({ kind: 'cyl', pos: [q.x, top + 0.5, q.z], halfH: 0.5, r: 0.17, surface: 'concrete', tag: 'bollard' });
  }
}

/** Rotation about X that leans a z-aligned box down towards -z. */
function tilt(a: number): [number, number, number, number] {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
  return [q.x, q.y, q.z, q.w];
}

// ------------------------------------------------------------ furniture

function furnish(k: Kit, line: P2[]) {
  const rng = new Rng(k.layout.seed + 909);
  const width = (x: number) => zAt(line, x) - topZ(x);
  const free = (x: number, z: number, r: number) => (Math.abs(x - RAMP.x) > RAMP.half + r + 0.5 || z < -10) && k.occ.take(x, z, r);

  // Twin-globe lamp posts along the rail.
  for (let x = X0 + 10; x < X1; x += 21) {
    const z = topZ(x) + 1.15;
    if ((isOpen(x) && !atStairs(x)) || atStairs(x, 1.6) || !free(x, z, 0.5)) continue;
    lampPost(k, x, z, 0, [-1.6, 0, 3, 6].map((q) => ({ z: q, y: (a: number, w: number) => quayY(a, w) + 0.03 })));
  }

  const kiosks: [number, Food, string][] = [[-392, 'PEIXE FRITO', 'fish'], [-282, 'ÁGUA DE COCO', 'coco'], [-52, 'TACACÁ', 'snack'], [152, 'GUARANÁ', 'coco'], [226, 'PEIXE FRITO', 'fish'], [322, 'X-CABOQUINHO', 'snack'], [414, 'ÁGUA DE COCO', 'coco']];
  for (const [x, food, menu] of kiosks) {
    const z = topZ(x) + width(x) * 0.42;
    if (free(x, z, 3.4)) kiosk(k, x, z, food, menu, rng);
  }

  letters(k, line);

  for (let x = X0 + 5; x < X1 - 4; x += rng.range(8, 15)) {
    const w = width(x);
    const c = colors(x);
    const r = rng.next();
    if (atStairs(x, 2.5) || (isOpen(x) && w > 26)) continue;
    // Benches face the river; planters break up the open pavement.
    if (r < 0.62) {
      const z = topZ(x) + 2.0;
      if (!free(x, z, 1.1)) continue;
      bench(k.small.at(x, standY(k.layout, x, z), z, Math.PI), c, rng.next());
      k.colliders.push({ kind: 'box', pos: [x, standY(k.layout, x, z) + 0.42, z], half: [0.85, 0.42, 0.26], surface: 'wood', tag: 'bench' });
    } else {
      const z = zAt(line, x) - rng.range(2.2, 3.2);
      if (!free(x, z, 1.2)) continue;
      const y = standY(k.layout, x, z);
      const b = k.small.at(x, y, z);
      b.lathe('concrete', 0, 0, 0, [[0.97, 0], [1.0, 0.42], [0.93, 0.47], [0.8, 0.46], [0.78, 0.36], [0, 0.36]], 16, { color: 0xf0e8d8 });
      b.lathe('concrete', 0, 0.16, 0, [[1.0, 0], [1.02, 0.07], [1.0, 0.14]], 16, { color: c.main });
      const blooms = x < 0 ? [0xe8242c, 0xff6a4a, 0xfff0e8] : [0x4a6cf0, 0x9a58d8, 0xf4f4ff];
      for (let i = 0; i < 3; i++) { const a = i * 2.09 + rng.next(); b.push(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42); shrub(b, 0.36, rng.range(0.36, 0.46), rng.pick(blooms), rng); b.pop(); }
      k.colliders.push({ kind: 'cyl', pos: [x, y + 0.25, z], halfH: 0.25, r: 1, surface: 'concrete', tag: 'planter' });
    }
  }
}

/** Round thatched kiosk with counter, stools, menu and a string of bulbs. */
function kiosk(k: Kit, x: number, z: number, food: Food, menu: string, rng: Rng) {
  const y = standY(k.layout, x, z);
  const c = colors(x);
  const b = k.small.at(x, y, z);
  const N = 8, R = 1.75;
  b.cyl('concrete', 0, 0, 0, 2.5, 2.5, 0.09, 20, { color: 0xcdbfa6 });
  // Boarded counter with an opening at the back.
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2;
    const back = i === 5;
    b.push(Math.sin(a) * R * 0.924, 0.09, Math.cos(a) * R * 0.924, a);
    const w = 2 * R * Math.tan(Math.PI / N) * 0.95;
    if (!back) {
      for (let p = 0; p < 5; p++) b.box('woodPainted', -w / 2 + (p + 0.5) * (w / 5), 0, 0, w / 5 - 0.012, 0.95, 0.05, { color: p % 2 ? c.pale : c.main });
      b.box('woodPainted', 0, 0.95, 0.04, w + 0.14, 0.055, 0.42, { color: 0x9a6c40, bottom: true });
    }
    b.pop();
    const q = (i / N) * Math.PI * 2;
    b.tube('woodPainted', [Math.sin(q) * R, 0.09, Math.cos(q) * R], [Math.sin(q) * R * 1.02, 2.55, Math.cos(q) * R * 1.02], 0.065, 6, { r1: 0.055, color: 0x6a452a });
  }
  // Two tiers of palm thatch with ragged eaves.
  const thatch = (y0: number, r0: number, y1: number, r1: number, tint: number) => {
    const M = 26;
    for (let i = 0; i < M; i++) {
      const a = (i / M) * Math.PI * 2, q = ((i + 1) / M) * Math.PI * 2;
      const p = (t: number, r: number, h: number): [number, number, number] => [Math.sin(t) * r, h, Math.cos(t) * r];
      const j = 0.9 + 0.13 * hash(i, x, r0), drop = 0.1 + 0.2 * hash(i, r0);
      b.quad('thatch', p(a, r0, y0), p(q, r0, y0), p(q, r1, y1), p(a, r1, y1), { color: tint });
      b.triangle('thatch', p((a + q) / 2 + 0.02, r0 * (1.02 + 0.05 * j), y0 - drop), p(q, r0, y0), p(a, r0, y0), { color: 0xe6cf9c });
      b.quad('thatch', p(q, r0, y0 - 0.03), p(a, r0, y0 - 0.03), p(a, r1, y1 - 0.12), p(q, r1, y1 - 0.12), { color: 0x9a7c4c });
    }
  };
  thatch(2.36, 3.05, 3.5, 1.1, 0xffffff);
  thatch(3.32, 1.55, 4.45, 0.06, 0xf2e2bc);
  b.lathe('thatch', 0, 4.36, 0, [[0.16, 0], [0.12, 0.1], [0.2, 0.22], [0.05, 0.42], [0, 0.44]], 8, { color: 0xd9bc82 });
  // Fruit, bottles and a cool box on the counter.
  for (let i = 0; i < 20; i++) {
    const a = rng.range(-1.9, 1.9);
    const [px, pz] = [Math.sin(a) * 1.72, Math.cos(a) * 1.72];
    if (i % 3) b.sphere('matte', px, 1.18, pz, 0.1, 0.095, 0.1, 6, { color: rng.pick([0x5f9a3a, 0x6fae44, 0xf2a21c, 0x8a5a2c]) });
    else b.cyl('plastic', px, 1.095, pz, 0.036, 0.02, 0.26, 6, { color: rng.pick([0x5a3010, 0x1f6a30, 0xc8501c]), caps: false });
  }
  k.signs.board(b, `fd:${food}`, 0, 1.96, 1.92, 1.9, 0.44, { both: true, tilt: 0.06 });
  k.signs.board(b, `fd:${food}`, 0, 1.96, -1.92, 1.9, 0.44, { both: true });
  for (const [mx, mz, r] of [[1.42, 1.42, Math.PI / 4], [-1.5, 1.36, -Math.PI / 4]] as const) k.signs.board(b, `mn:${menu}`, mx, 1.92, mz, 0.56, 0.7, { rotY: r, both: true });
  for (let i = 0; i < 7; i++) {
    const a = -1.7 + i * 0.56;
    b.push(Math.sin(a) * 2.32, 0.09, Math.cos(a) * 2.32);
    b.tube('metalPaint', [0, 0, 0], [0, 0.62, 0], 0.03, 5, { color: 0x3a3f42 }).cyl('woodPainted', 0, 0.62, 0, 0.17, 0.17, 0.05, 10, { color: i % 2 ? c.main : 0xffc21c, bottomCap: true });
    b.pop();
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const l = b.world(Math.sin(a) * 2.75, 2.42, Math.cos(a) * 2.75);
    k.lights.halo(l.x, l.y, l.z, 0.34, [0xffd27a, 0xff7a5a, 0x7ab4ff, 0x9affa0][i % 4], 0.05, 0.9);
  }
  k.lights.halo(x, y + 2.3, z, 2.2, 0xffcf96, 0.05, 0.8);
  k.lights.pool(x, z, 0, [-4.4, -1.5, 1.5, 4.4].map((q) => ({ z: q, y: (a: number, w: number) => quayY(a, w) + 0.12 })), 0, 4.8, 4.8, 0xffcf96, 0.05, 1);
  k.colliders.push({ kind: 'cyl', pos: [x, y + 0.6, z], halfH: 0.6, r: 1.95, surface: 'wood', tag: 'kiosk' });
  // Two parasol tables in the shade.
  for (const s of [-1, 1]) {
    const px = x + s * 4.6, pz = z + rng.range(-0.8, 0.8);
    if (!k.occ.take(px, pz, 1.1)) continue;
    const py = standY(k.layout, px, pz);
    const t = k.small.at(px, py, pz, rng.next() * 3);
    t.cyl('concrete', 0, 0, 0, 0.26, 0.24, 0.08, 10, { color: 0x8f8a80 }).tube('metalPaint', [0, 0.08, 0], [0, 2.36, 0], 0.026, 6, { color: 0xe8e8e8 });
    t.push(0, 0, 0);
    parasol(t, 2.12, 1.4, c.main, 0xfff8ec, 0.04);
    t.pop();
    k.props.push({ kind: 'table', x: px + 0.45, y: py, z: pz, rotY: 0.2, color: 0xffffff });
    for (let i = 0; i < 3; i++) {
      const a = -1.1 + i * 1.1;
      const cx = px + 0.45 + Math.sin(a + 1.57) * 0.82, cz = pz + Math.cos(a + 1.57) * 0.82;
      k.props.push({ kind: 'chair', x: cx, y: standY(k.layout, cx, cz), z: cz, rotY: a + 1.57 + Math.PI, color: 0xffffff });
    }
  }
}

/** "EU ♥ PARINTINS": the letters every tourist poses with. */
function letters(k: Kit, line: P2[]) {
  const x = -24, z = topZ(x) + (zAt(line, x) - topZ(x)) * 0.5;
  const y = standY(k.layout, x, z);
  k.occ.add(x, z, 5);
  for (const dx of [-7, -3.5, 3.5, 7]) k.occ.add(x + dx, z, 2);
  const b = k.tall.at(x, y, z, 0);
  b.box('concrete', 0, 0, 0, 15.4, 0.28, 1.1, { color: 0xf4ecdc }).box('concrete', 0, 0.28, 0, 15, 0.08, 0.9, { color: 0xffc21c });
  const word = (t: string, cx: number, h: number, paint: (u: number) => number) => {
    for (const q of strokeText(t, h, h * 0.52, h * 0.17)) {
      const u = (q[0][0] + q[2][0]) / 2;
      plaque(b, q.map(([a, v]): P2 => [cx + a, 0.36 + v]), 0, 0, -0.2, 0.4, paint(u), { both: true });
    }
  };
  word('EU', -5.95, 1.7, () => 0xffffff);
  plaque(b, heartShape(1.7), -3.95, 1.3, -0.2, 0.4, 0xe01b24, { both: true });
  word('PARINTINS', 1.95, 1.7, (u) => (u < -0.35 ? TEAM.garantido.main : u > 0.35 ? TEAM.caprichoso.main : 0xffc21c));
  k.colliders.push({ kind: 'box', pos: [x, y + 1.0, z], half: [7.7, 1.05, 0.5], surface: 'concrete', tag: 'letters' });
  for (const u of [-6, -2, 2, 6]) k.lights.halo(x + u, y + 0.5, z + 0.8, 1.4, u < 0 ? 0xff9a7a : 0x9ac0ff, 0.1, 0.5);
}
