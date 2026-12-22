/** Stands of the Bumbódromo: two mirrored tiers, VIP boxes, cantilever roofs, street facades and light towers. */
import * as THREE from 'three';
import type { CrowdPoint, Team } from '../../core/contracts';
import { hash, type Rng } from '../../core/rng';
import type { Batcher, V3 } from '../../gfx/batcher';
import { type ArtName, artAspect, artUv } from './art';
import type { BeamSpec } from './fx';
import { face, HUE, mix, type Sculpt, teamShape } from './kit';
import {
  type Aisle, aisleAt, aisleS, DEG, endWall, FACADE, LOWER, LOWER_AISLES, northArc, outward, pt, rowAt, rowLength, type Side, type Solids, southArc, type St, stations,
  sweep, TOWER, UPPER, UPPER_AISLES, VIP,
} from './plan';

/** Accumulators shared by all the pieces of the arena (everything in arena space). */
export interface Parts {
  b: Batcher;
  /** Rigid sculpted pieces: emblems, letters, trims. */
  art: Sculpt;
  led: Sculpt;
  sign: Sculpt;
  screen: Sculpt;
  solids: Solids;
  beams: BeamSpec[];
  rng: Rng;
}

export interface Seat {
  x: number;
  y: number;
  z: number;
  heading: number;
  color: number;
}

interface Livery {
  team: Team;
  main: number;
  deep: number;
  hot: number;
  art: { word: ArtName; band: ArtName; mural: ArtName; banner: ArtName };
}
export const LIVERY: Record<Side, Livery> = {
  [-1]: { team: 'garantido', main: HUE.red, deep: HUE.redDeep, hot: HUE.redHot, art: { word: 'garantido', band: 'bandG', mural: 'muralG', banner: 'bannerG' } },
  [1]: { team: 'caprichoso', main: HUE.blue, deep: HUE.blueDeep, hot: HUE.blueHot, art: { word: 'caprichoso', band: 'bandC', mural: 'muralC', banner: 'bannerC' } },
} as Record<Side, Livery>;

const CREAM = HUE.white;
const SEAT_PITCH = 0.6;

/** 5 x 7 pixel capitals for the seat mosaic, one 5-bit number per row from the top. */
const PIXELS: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], C: [15, 16, 16, 16, 16, 16, 15], D: [30, 17, 17, 17, 17, 17, 30], G: [15, 16, 16, 19, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], N: [17, 25, 25, 21, 19, 19, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
};

const heartIn = (x: number, y: number) => {
  const ax = Math.abs(x) * 1.15, q = y * 1.15 + 0.08 - Math.sqrt(ax) * 0.42;
  return ax * ax + q * q < 0.15;
};
const starIn = (x: number, y: number) => {
  const r = Math.hypot(x, y), a = Math.atan2(x, y);
  const k = Math.abs((((a / (Math.PI * 0.4)) % 1) + 1.5) % 1 - 0.5) * 2;
  return r < 0.53 / (1 + (1 - k) * 1.35);
};

function lowerSeat(side: Side, s: number, row: number): number {
  const c = LIVERY[side];
  const x = (s * -side) / 13.5, y = (row - 6.6) / 13.5;
  if (side < 0 ? heartIn(x, y) : starIn(x, y)) return CREAM;
  if (Math.abs(row - 6.6) < 0.7 && Math.abs(s) > 9.5) return HUE.gold;
  const k = Math.floor((Math.abs(s) * 0.21 + row * 0.42) % 2);
  return k ? c.main : mix(c.main, c.deep, 0.55);
}

function upperSeat(side: Side, s: number, row: number): number {
  const c = LIVERY[side];
  const word = side < 0 ? 'GARANTIDO' : 'CAPRICHOSO';
  const px = Math.floor((s * side) / (SEAT_PITCH * 2) + (word.length * 6 - 1) / 2);
  const g = PIXELS[word[Math.floor(px / 6)]];
  const line = 9 - row;
  if (g && line >= 0 && line < 7 && px % 6 < 5 && px >= 0 && (g[line] >> (4 - (px % 6))) & 1) return CREAM;
  return row === 0 || row === 10 ? HUE.gold : row % 2 ? c.main : mix(c.main, c.deep, 0.28);
}

export function buildBowl(p: Parts): Record<Side, Seat[]> {
  const seats = { [-1]: [], [1]: [] } as unknown as Record<Side, Seat[]>;
  for (const side of [-1, 1] as Side[]) {
    lowerTier(p, side, seats[side]);
    upperTier(p, side, seats[side]);
    vip(p, side);
    roof(p, side);
    facade(p, side);
    for (const k of [-1, 1] as Side[]) lightTower(p, side, k);
  }
  return seats;
}

/** Picks a natural-looking crowd out of the seats. */
export function pickCrowd(seats: Record<Side, Seat[]>, count: number): CrowdPoint[] {
  const out: CrowdPoint[] = [];
  for (const side of [-1, 1] as Side[]) {
    const all = seats[side];
    const keep = Math.min(1, count / 2 / all.length);
    for (const s of all) {
      // Clumps of empty seats read better than uniform noise.
      const clump = hash(Math.floor(s.x / 2.5), Math.floor(s.z / 2.5), 3);
      if (hash(s.x, s.z, 7) * 0.65 + clump * 0.35 > keep * 0.93) continue;
      const f = Math.atan2(-s.x, 12 - s.z);
      const d = Math.atan2(Math.sin(f - s.heading), Math.cos(f - s.heading));
      out.push({ x: s.x, y: s.y, z: s.z, heading: s.heading + d * 0.55, team: LIVERY[side].team });
    }
  }
  return out;
}

// ------------------------------------------------------------ tiers

function rows(p: Parts, side: Side, t: { d0: number; y0: number; rows: number; pitch: number; rise: number; thN: number; thS: number }, st: St[], aisles: Aisle[], seats: Seat[], color: (side: Side, s: number, row: number) => number) {
  const c = LIVERY[side];
  const prof: [number, number][] = [[t.d0, t.y0]];
  for (let i = 0; i < t.rows; i++) {
    prof.push([t.d0 + i * t.pitch, t.y0 + (i + 1) * t.rise], [t.d0 + (i + 1) * t.pitch, t.y0 + (i + 1) * t.rise]);
  }
  const riser = mix(c.main, 0xb9b2a6, 0.35);
  sweep(p.b, 'concrete', side, st, prof, (k) => (k % 2 ? 0xd9d2c6 : riser));
  for (let i = 0; i < t.rows; i++) {
    const d = t.d0 + (i + 0.62) * t.pitch, y = t.y0 + (i + 1) * t.rise;
    const L = rowLength(d, t.thN, t.thS);
    const mid = aisleS(['M', 0], d, t.thN);
    const cuts = aisles.map((a) => aisleS(a, d, t.thN));
    for (let s = mid - Math.floor((mid - 0.7) / SEAT_PITCH) * SEAT_PITCH; s < L - 0.6; s += SEAT_PITCH) {
      if (cuts.some((q) => Math.abs(q - s) < 0.95)) continue;
      const q = rowAt(d, s, t.thN);
      const [x, , z] = pt(side, q, d, 0);
      const shade = 0.9 + 0.16 * hash(x, z);
      const col = color(side, s - mid, i);
      seats.push({ x, y, z, heading: outward(side, q) + Math.PI, color: mix(0x000000, col, Math.min(1, shade)) });
    }
  }
  for (const a of aisles) {
    const s = aisleAt(a);
    for (let i = 0; i < t.rows; i++) {
      const d = t.d0 + i * t.pitch, y = t.y0 + i * t.rise;
      p.b.at(...pt(side, s, d - t.pitch * 0.25, y), outward(side, s));
      p.b.box('concrete', 0, 0, 0, 1.36, t.rise / 2, t.pitch / 2, { color: 0xeae3d6, skip: '-z +z' });
      face(p.b, 'metalPaint', [[-0.68, 0, -t.pitch / 4 - 0.004], [0.68, 0, -t.pitch / 4 - 0.004], [0.68, t.rise / 2, -t.pitch / 4 - 0.004], [-0.68, t.rise / 2, -t.pitch / 4 - 0.004]], [0, 0, -1], { color: HUE.gold });
      if (i % 3 === 1) p.b.cyl('metal', 0, t.rise / 2, 0, 0.03, 0.03, 0.95, 5);
    }
    const lo = pt(side, s, t.d0 + t.pitch * 0.75, t.y0 + t.rise * 1.5 + 0.95), hi = pt(side, s, t.d0 + (t.rows - 1.25) * t.pitch, t.y0 + (t.rows - 0.5) * t.rise + 0.95);
    p.b.at(0, 0, 0).tube('metalPaint', lo, hi, 0.035, 5, { color: HUE.gold });
  }
}

/** Glass balustrade with a steel handrail and posts. */
function balustrade(p: Parts, side: Side, st: St[], d: number, y: number, h = 1.05) {
  const b = p.b.at(0, 0, 0);
  for (let i = 0; i < st.length; i++) {
    const a = pt(side, st[i], d, y);
    b.box('metal', a[0], a[1], a[2], 0.06, h, 0.06);
    if (i === st.length - 1) break;
    const c = pt(side, st[i + 1], d, y);
    b.tube('metal', [a[0], y + h, a[2]], [c[0], y + h, c[2]], 0.045, 5);
    const g: [V3, V3, V3, V3] = [[a[0], y + 0.1, a[2]], [c[0], y + 0.1, c[2]], [c[0], y + h - 0.08, c[2]], [a[0], y + h - 0.08, a[2]]];
    face(b, 'glass', g, [-side * st[i].nx, 0, -st[i].nz], { color: 0xd8f0ff });
  }
}

function ledLine(p: Parts, side: Side, st: St[], d: number, y: number, r: number, color: number, chase = 1) {
  p.led.line(st.map((s) => pt(side, s, d, y)), r, { c: color, glow: chase });
}

function lowerTier(p: Parts, side: Side, seats: Seat[]) {
  const c = LIVERY[side];
  const st = stations(LOWER.thN, LOWER.thS);
  const b = p.b.at(0, 0, 0);
  sweep(b, 'concrete', side, st, [[0.35, 0], [0.35, 0.42], [0.55, 0.42]], 0xe6dfd2);
  sweep(b, 'metalPaint', side, st, [[0.55, 0.42], [0.55, 2.62], [0.98, 2.62], [0.98, LOWER.y0]], (k) => (k === 1 ? CREAM : c.deep));
  sweep(b, 'concrete', side, st, [[0.98, LOWER.y0], [LOWER.d0, LOWER.y0]], 0xc9c1b4);
  rows(p, side, LOWER, st, LOWER_AISLES, seats, lowerSeat);
  b.at(0, 0, 0);
  sweep(b, 'concrete', side, st, [[LOWER.end, LOWER.top], [UPPER.wall, LOWER.top]], 0xbdb5a8);

  const ends: [number, number][] = [[0.35, 2.62], [LOWER.d0, 2.62]];
  for (let i = 0; i < LOWER.rows; i++) {
    const y = LOWER.y0 + (i + 1) * LOWER.rise + 0.55;
    ends.push([LOWER.d0 + i * LOWER.pitch, y], [LOWER.d0 + (i + 1) * LOWER.pitch, y]);
  }
  ends.push([LOWER.end, 8.9], [UPPER.wall, 8.9]);
  for (const at of [0, 1] as const) {
    const s = st[at ? st.length - 1 : 0];
    endWall(b, 'plaster', side, s, at, ends, 0, c.main);
    // Coping seen from the seats side.
    endWall(b, 'plaster', side, s, at ? 0 : 1, ends, 1.6, c.deep);
    p.led.line(ends.map(([d, y]) => pt(side, s, d, y + 0.05)), 0.07, { c: at ? c.hot : HUE.gold, glow: 1 });
  }

  // Sponsor boards all around the floor.
  const L = rowLength(0.5, LOWER.thN, LOWER.thS);
  const ads: ArtName[] = side < 0 ? ['garantido', 'lanche', 'guarana', 'tacaca', 'garantido', 'kikao', 'acai', 'agua'] : ['caprichoso', 'acai', 'agua', 'cafe', 'caprichoso', 'guarana', 'lanche', 'artesanato'];
  let k = 0;
  for (let s = 2.4; s < L - 2; k++) {
    const n = ads[k % ads.length];
    const w = Math.min(5.4, 1.36 * artAspect(n));
    const q = rowAt(0.5, s + w / 2, LOWER.thN);
    if (s + w > L - 0.6) break;
    const sag = Math.abs(q.nz) > 0.02 ? (w * w) / 196 + 0.03 : 0;
    p.sign.push(...pt(side, q, 0.48 - sag, 1.52), outward(side, q) + Math.PI).poster(w, 1.36, artUv(n), { c: 0xffffff, glow: 0.75 }).pop();
    s += w + 0.32;
  }
  ledLine(p, side, st, 0.5, 2.66, 0.06, c.hot);
  ledLine(p, side, st, 0.33, 0.44, 0.045, HUE.gold, 0.6);

  // Outer wall of the low wings beside the gate, and the short return next to the stage.
  for (const [arc, dir] of [[northArc(LOWER.thN, UPPER.thN - 1 * DEG, 5), 0], [southArc(UPPER.thS - 1 * DEG, LOWER.thS, 1), 1]] as [St[], number][]) {
    const d = UPPER.wall;
    sweep(b, 'plaster', side, arc, [[d - 0.3, LOWER.top], [d - 0.3, 9], [d + 0.1, 9], [d + 0.1, 7.2]], (q) => (q === 1 ? CREAM : c.main));
    sweep(b, 'plaster', side, arc, [[d + 0.1, 7.2], [d + 0.1, 1.2]], (_q, i) => (i % 2 ? c.deep : c.main));
    sweep(b, 'tileWall', side, arc, [[d + 0.1, 1.2], [d + 0.22, 1.2], [d + 0.22, 0]], c.deep);
    ledLine(p, side, arc, d + 0.18, 9.05, 0.08, c.hot);
    if (dir) continue;
    for (let i = 0; i < arc.length; i++) buttress(p, side, arc[i], d, 9.4, 1.7, c.hot);
    for (let i = 0; i < arc.length - 1; i++) {
      const m: St = { x: (arc[i].x + arc[i + 1].x) / 2, z: (arc[i].z + arc[i + 1].z) / 2, nx: (arc[i].nx + arc[i + 1].nx) / 2, nz: (arc[i].nz + arc[i + 1].nz) / 2 };
      const at = pt(side, m, d + 0.16, 0);
      const rot = outward(side, m);
      p.sign.push(at[0], 8.1, at[2], rot).poster(3.3, 1.25, bandUv(c.art.band, 2), { c: 0xffffff, glow: 0.35 }).pop();
      if (i % 2) {
        p.sign.push(at[0], 4.3, at[2], rot).poster(2.6, 3.5, artUv((['posterC', 'posterA', 'posterB'] as ArtName[])[(i + (side > 0 ? 1 : 0)) % 3]), { c: 0xffffff, glow: 0.3 }).pop();
      } else doorway(p, at, rot, 2.5, 3.2, i === 0 ? 'bilheteria' : 'entrada');
    }
  }
}

/** Slice of a tileable ornament band with n motifs. */
export function bandUv(n: ArtName, motifs: number): [number, number, number, number] {
  const [u0, v0, u1, v1] = artUv(n);
  return [u0, v0, u0 + ((u1 - u0) * motifs) / 8, v1];
}

/** Recessed dark opening with a gold frame and a lit sign above it. */
export function doorway(p: Parts, at: V3, rot: number, w: number, h: number, label: ArtName | null) {
  const b = p.b.at(at[0], at[1], at[2], rot);
  b.box('matte', 0, 0, -0.02, w, h, 0.08, { color: 0x12141a });
  for (const k of [-1, 1]) b.box('metalPaint', (k * (w + 0.22)) / 2, 0, 0.06, 0.22, h + 0.22, 0.34, { color: HUE.gold });
  b.box('metalPaint', 0, h, 0.06, w, 0.22, 0.34, { color: HUE.gold, bottom: true });
  for (let i = 0; i < 4; i++) b.box('metal', -w / 2 + ((i + 0.5) * w) / 4, 0.1, 0.05, 0.05, h - 0.3, 0.04);
  if (label) p.sign.push(at[0], at[1] + h + 0.72, at[2], rot).push(0, 0, 0.14).poster(Math.min(w + 0.7, 3.4), Math.min(w + 0.7, 3.4) / 4, artUv(label), { c: 0xffffff, glow: 1 }).pop().pop();
  b.at(0, 0, 0);
}

function upperTier(p: Parts, side: Side, seats: Seat[]) {
  const c = LIVERY[side];
  const st = stations(UPPER.thN, UPPER.thS);
  const b = p.b.at(0, 0, 0);
  sweep(b, 'plaster', side, st, [[UPPER.wall, LOWER.top], [UPPER.wall, 9.2]], c.main);
  sweep(b, 'concrete', side, st, [[UPPER.wall, 9.2], [18.5, 9.2]].map((q) => q as [number, number]), 0x8d867b);
  sweep(b, 'metalPaint', side, st, [[18.5, 9.2], [18.5, UPPER.y0 + 0.1], [UPPER.wall + 0.1, UPPER.y0 + 0.1]], 0x1a1c22);
  sweep(b, 'concrete', side, st, [[UPPER.wall, UPPER.y0], [UPPER.d0, UPPER.y0]], 0xc9c1b4);
  rows(p, side, UPPER, st, UPPER_AISLES, seats, upperSeat);
  balustrade(p, side, st, 18.72, UPPER.y0 + 0.1);

  // Running LED board on the lip of the upper tier.
  const total = st.slice(1).reduce((l, s, i) => l + Math.hypot(...([0, 2].map((k) => pt(side, s, 18.46, 0)[k] - pt(side, st[i], 18.46, 0)[k]) as [number, number])), 0);
  let u = 0;
  const asp = total / 1.02;
  const uv0 = side > 0 ? 0 : 1;
  for (let i = 0; i < st.length - 1; i++) {
    const A = pt(side, st[i], 18.46, 9.28), B = pt(side, st[i + 1], 18.46, 9.28);
    const l = Math.hypot(B[0] - A[0], B[2] - A[2]) / total;
    const paint = { c: 0xffffff, glow: side < 0 ? 0 : 1, metal: asp };
    const up = (v: V3): V3 => [v[0], 10.3, v[2]];
    if (side > 0) p.screen.panel(A, B, up(B), up(A), [u, 0, u + l, 1], paint);
    else p.screen.panel(B, A, up(A), up(B), [uv0 - u - l, 0, uv0 - u, 1], paint);
    u += l;
  }

  for (const [i, a] of ([['N', 0.31], ['M', -14.5], ['M', -5], ['M', 5], ['M', 14.5], ['S', 0.31]] as Aisle[]).entries()) {
    const s = aisleAt(a);
    doorway(p, pt(side, s, UPPER.wall - 0.06, LOWER.top), outward(side, s) + Math.PI, 1.5, 1.25, null);
    if (i % 2) p.b.at(...pt(side, s, 17.9, LOWER.top), outward(side, s)).box('plastic', 1.7, 0, 0.3, 0.5, 0.8, 0.5, { color: 0x2f8f4a });
  }
  // Drinks and snack counters along the concourse.
  for (const [a, n] of [[['M', -10], 'lanche'], [['M', 10], 'guarana'], [['N', 0.52], 'acai'], [['S', 0.52], 'agua']] as [Aisle, ArtName][]) {
    const s = aisleAt(a);
    if (a[0] !== 'M') continue;
    const o = pt(side, s, 18.1, LOWER.top), r = outward(side, s);
    p.b.at(...o, r + Math.PI).box('woodPainted', 0, 0, 0, 3, 1.02, 0.7, { color: HUE.gold, top: 'metal' });
    p.sign.push(o[0], o[1] + 0.52, o[2], r + Math.PI).push(0, 0, 0.36).poster(2.7, 0.67, artUv(n), { c: 0xffffff, glow: 0.6 }).pop().pop();
  }
  b.at(0, 0, 0);
}

// ------------------------------------------------------------ boxes and roof

function vip(p: Parts, side: Side) {
  const c = LIVERY[side];
  const st = stations(UPPER.thN, UPPER.thS);
  const b = p.b.at(0, 0, 0);
  const D = UPPER.end;
  sweep(b, 'metalPaint', side, st, [[D, UPPER.top], [D, VIP.floor]], c.deep);
  sweep(b, 'woodDeck', side, st, [[D, VIP.floor], [VIP.d1, VIP.floor]], 0xd9b98a);
  sweep(b, 'plaster', side, st, [[VIP.d1, VIP.floor], [VIP.d1, VIP.ceil]], (_k, i) => (i % 2 ? mix(c.main, CREAM, 0.12) : CREAM));
  sweep(b, 'plaster', side, st, [[VIP.d1, VIP.ceil], [D - 0.5, VIP.ceil]], CREAM);
  sweep(b, 'metalPaint', side, st, [[D - 0.5, VIP.ceil], [D - 0.5, VIP.ceil + 1.15], [VIP.d1, VIP.ceil + 1.15]], (k) => (k ? 0x5c5f66 : c.main));
  ledLine(p, side, st, D - 0.56, VIP.ceil + 0.06, 0.05, HUE.gold, 0.5);
  balustrade(p, side, st, D + 0.1, VIP.floor, 1);
  for (let i = 0; i < st.length; i++) {
    const r = outward(side, st[i]);
    b.at(...pt(side, st[i], (D + VIP.d1) / 2, VIP.floor), r).box('plaster', 0, 0, 0, 0.18, VIP.ceil - VIP.floor, VIP.d1 - D, { color: i === 0 || i === st.length - 1 ? c.main : i % 2 ? c.deep : CREAM });
    if (i === st.length - 1) break;
    const m: St = { x: (st[i].x + st[i + 1].x) / 2, z: (st[i].z + st[i + 1].z) / 2, nx: (st[i].nx + st[i + 1].nx) / 2, nz: (st[i].nz + st[i + 1].nz) / 2 };
    b.at(...pt(side, m, D, VIP.floor), outward(side, m));
    b.box('lampGlow', 0, 3.68, 2.4, 3.4, 0.08, 0.24, { bottom: true, color: 0xffe2b0 });
    b.box('windowLit', 0, 1.15, 6.45, 3.2, 1.5, 0.08, { color: i % 3 ? 0xffd9a0 : 0xffb870 });
    b.box('woodPainted', 0, 0, 5.5, 3, 1.08, 0.55, { color: HUE.gold, top: 'metal' });
    for (const x of [-1.6, 0, 1.6]) {
      b.box('fabric', x, 0.12, 1.2, 1.15, 0.34, 0.7, { color: c.main });
      b.box('fabric', x, 0.46, 1.5, 1.15, 0.42, 0.16, { color: c.deep });
    }
  }
  // Team name on the fascia, dead centre.
  const w = 23, h = w / artAspect(c.art.word);
  p.sign.push(side * (32 + D - 0.75), VIP.ceil + 0.3, 0, -side * Math.PI / 2).push(0, h / 2 - 1.7, 0).poster(w, h, artUv(c.art.word), { c: 0xffffff, glow: 1.15 }).pop().pop();
  b.at(side * (32 + D - 0.62), VIP.ceil - 1.7, 0, 0).box('metalPaint', 0, 0, 0, 0.18, h + 0.1, w + 0.4, { color: HUE.gold, bottom: true });
  b.at(0, 0, 0);
}

const ROOF: [number, number][] = [[41.7, 22.2], [17.2, 26.2], [17.2, 27.5], [41.7, 22.75], [41.7, 22.2]];

function roof(p: Parts, side: Side) {
  const c = LIVERY[side];
  const st = stations(UPPER.thN, UPPER.thS);
  const b = p.b.at(0, 0, 0);
  sweep(b, 'metalPaint', side, st, ROOF.slice(0, 2), 0xe9e4da);
  sweep(b, 'metalPaint', side, st, ROOF.slice(1, 3), c.main);
  sweep(b, 'zinc', side, st, ROOF.slice(2, 4), (_k, i) => (i % 3 === 1 ? 0xfff6e6 : c.main));
  sweep(b, 'metalPaint', side, st, ROOF.slice(3, 5), HUE.gold);
  for (const at of [0, 1] as const) {
    const s = st[at ? st.length - 1 : 0];
    const k = at ? 1 : -1;
    face(b, 'metalPaint', [pt(side, s, 41.7, 22.2), pt(side, s, 17.2, 26.2), pt(side, s, 17.2, 27.5), pt(side, s, 41.7, 22.75)], [-side * s.nz * k, 0, s.nx * k], { color: HUE.gold });
  }
  ledLine(p, side, st, 17.1, 26.2, 0.09, c.hot);
  ledLine(p, side, st, 17.1, 27.55, 0.09, HUE.gold);
  ledLine(p, side, st, 41.8, 22.5, 0.09, c.hot);

  const at = (d: number, y: number, s: St) => pt(side, s, d, y);
  const under = (d: number) => 22.2 + ((41.7 - d) / 24.5) * 4;
  for (const [i, s] of st.entries()) {
    const chord = (d: number) => 21.6 + ((36.6 - d) / 18.6) * 4;
    b.tube('metalPaint', at(36.6, chord(36.6), s), at(18, chord(18), s), 0.13, 5, { color: CREAM });
    for (let q = 0; q < 7; q++) {
      const d = 36.6 - q * 2.65;
      b.tube('metalPaint', at(d, chord(d), s), at(d - 1.32, under(d - 1.32), s), 0.07, 4, { color: CREAM });
      b.tube('metalPaint', at(d - 1.32, under(d - 1.32), s), at(d - 2.65, chord(d - 2.65), s), 0.07, 4, { color: CREAM });
    }
    // Moving heads and par cans hang from the leading edge.
    const r = outward(side, s) + Math.PI;
    b.at(...at(17.6, 25.35, s), r).box('metalPaint', 0, 0, 0, 0.5, 0.62, 0.44, { color: 0x1a1c22, bottom: true }).box('lampGlow', 0, 0.12, 0.24, 0.36, 0.36, 0.04, { color: i % 2 ? 0xfff2d8 : c.hot });
    if (i % 2 === 0) p.beams.push({ p: at(17.6, 25.4, s), yaw: r, pitch: -0.62, sweep: 0.42, color: c.hot, len: 58, speed: 0.8 + (i % 3) * 0.25 });
    if (i % 4 === 2) speaker(b, at(18.6, 25.2, s), r, 6);
    b.at(0, 0, 0);
    flagpole(b, at(41.2, 22.6, s), outward(side, s), i % 3 === 0 ? CREAM : i % 3 === 1 ? c.main : HUE.gold, 3.6);
  }
}

/** Curved line array of loudspeakers hanging from y. */
export function speaker(b: Batcher, at: V3, rot: number, n: number) {
  b.at(at[0], at[1], at[2], rot);
  b.tube('metal', [0, 0.2, 0], [0, 1.2, 0], 0.03, 4);
  let y = 0, z = 0;
  for (let i = 0; i < n; i++) {
    const t = i * 0.085;
    b.push(0, y, z, 0, t);
    b.box('plastic', 0, -0.36, 0, 1.25, 0.34, 0.62, { color: 0x15161a, bottom: true });
    b.box('metal', 0, -0.33, 0.315, 1.16, 0.28, 0.02, { color: 0x55585f });
    b.pop();
    y -= 0.36 * Math.cos(t);
    z -= 0.36 * Math.sin(t);
  }
  b.at(0, 0, 0);
}

export function flagpole(b: Batcher, at: V3, rot: number, color: number, h: number, w = 2.3, hh = 1.35) {
  b.at(at[0], at[1], at[2], rot);
  b.cyl('metal', 0, 0, 0, 0.055, 0.035, h, 5).sphere('metalPaint', 0, h, 0, 0.1, 0.1, 0.1, 6, { color: HUE.gold });
  b.quad('flag', [0, h - 0.1 - hh, 0.04], [0, h - 0.1, 0.04], [0, h - 0.22, w], [0, h + 0.02 - hh, w], { color, uv: [0, 0, hh, 1] });
  b.at(0, 0, 0);
}

// ------------------------------------------------------------ street side

/** Raking concrete rib that carries the stand, with a light line up its spine. */
function buttress(p: Parts, side: Side, s: St, d: number, h: number, depth: number, led: number) {
  const b = p.b.at(...pt(side, s, d, 0), outward(side, s));
  const w = 0.42;
  const prof: [number, number][] = [[depth, 0], [depth * 0.82, h * 0.3], [depth * 0.32, h * 0.82], [depth * 0.32, h]];
  for (let i = 0; i < 3; i++) {
    const [z0, y0] = prof[i], [z1, y1] = prof[i + 1];
    b.quad('concrete', [-w, y0, z0], [w, y0, z0], [w, y1, z1], [-w, y1, z1], { color: 0xefe8da, uvOffset: [0, y0] });
    for (const k of [-1, 1]) face(b, 'concrete', [[k * w, y0, 0], [k * w, y0, z0], [k * w, y1, z1], [k * w, y1, 0]], [k, 0, 0], { color: 0xe2dacb });
  }
  b.quad('concrete', [-w, h, prof[3][0]], [w, h, prof[3][0]], [w, h, 0], [-w, h, 0], { color: 0xefe8da });
  b.at(0, 0, 0);
  p.led.line(prof.map(([z, y]) => pt(side, s, d + z + 0.05, y + 0.05)), 0.07, { c: led, glow: 1 });
}

function facade(p: Parts, side: Side) {
  const c = LIVERY[side];
  const st = stations(UPPER.thN, UPPER.thS);
  const b = p.b.at(0, 0, 0);
  const d = FACADE.d;
  sweep(b, 'plaster', side, st, [[d, FACADE.h + 0.3], [d, 19.2]], c.main);
  sweep(b, 'plaster', side, st, [[d - 0.25, 19.2], [d - 0.25, 17.4]], c.deep);
  sweep(b, 'plaster', side, st, [[d, 17.4], [d, 5.5]], (_k, i) => [c.main, mix(c.main, c.deep, 0.7), CREAM][i % 3]);
  sweep(b, 'concrete', side, st, [[d + 0.35, 5.5], [d + 0.35, 4.4], [d - 2.3, 4.4]], CREAM);
  sweep(b, 'concrete', side, st, [[d, 5.5], [d + 0.35, 5.5]], CREAM);
  sweep(b, 'tileWall', side, st, [[d - 2.3, 4.4], [d - 2.3, 0]], (_k, i) => (i % 2 ? CREAM : mix(c.main, CREAM, 0.25)));
  ledLine(p, side, st, d + 0.42, 5.45, 0.07, HUE.gold);
  ledLine(p, side, st, d + 0.08, 19.2, 0.07, c.hot);
  const shops: ArtName[] = side < 0 ? ['lanche', 'tacaca', 'bilheteria', 'guarana', 'kikao', 'artesanato', 'acai'] : ['cafe', 'agua', 'artesanato', 'bilheteria', 'acai', 'guarana', 'tacaca'];
  for (let i = 0; i < st.length; i++) {
    buttress(p, side, st[i], d, 23, 2.6, i % 2 ? c.hot : HUE.gold);
    if (i === st.length - 1) break;
    const m: St = { x: (st[i].x + st[i + 1].x) / 2, z: (st[i].z + st[i + 1].z) / 2, nx: (st[i].nx + st[i + 1].nx) / 2, nz: (st[i].nz + st[i + 1].nz) / 2 };
    const r = outward(side, m);
    const at = (dd: number, y: number) => pt(side, m, dd, y);
    p.sign.push(...at(d + 0.04, 20.75), r).poster(5.2, 1.6, bandUv(c.art.band, 3), { c: 0xffffff, glow: 0.5 }).pop();
    b.at(...at(d - 0.2, 17.55), r);
    for (let k = 0; k < 4; k++) b.quad('windowDark', [-2.4 + k * 1.22, 0, 0], [-1.3 + k * 1.22, 0, 0], [-1.3 + k * 1.22, 1.5, 0], [-2.4 + k * 1.22, 1.5, 0], { color: Math.floor(hash(i, k, side) * 0xffffff) });
    const kind = i % 3;
    if (kind === 0) {
      for (let k = 0; k < 9; k++) b.box('metalPaint', -2.2 + k * 0.55, -11.9, 0.25, 0.14, 11.4, 0.5, { color: k % 3 === 1 ? HUE.gold : CREAM, bottom: true });
    } else if (kind === 1) {
      p.art.push(...at(d + 0.02, 11.4), r).emblem(teamShape(c.team, 4.4), 0.3, 0.12, { c: CREAM, glow: 0.5 }, { c: HUE.gold, metal: 1 }).push(0, 0, 0.4).emblem(teamShape(c.team, 3.3), 0.2, 0.08, { c: c.main, glow: 0.7 }, { c: HUE.gold, metal: 1 }).pop().pop();
    } else {
      p.sign.push(...at(d + 0.06, 11.4), r).poster(2.6, 10.4, artUv(c.art.banner), { c: 0xffffff, glow: 0.25 }).pop();
      for (const x of [-2.1, 2.1]) b.box('metalPaint', x, -11.9, 0.06, 0.5, 11.6, 0.12, { color: c.main, bottom: true });
    }
    // Ground floor: shuttered kiosks, posters and doors under the arcade.
    if (i % 2) {
      const n = shops[(i >> 1) % shops.length];
      b.at(...at(d - 2.26, 0), r);
      b.box('matte', 0, 1.05, 0, 3.6, 1.75, 0.06, { color: 0x1c1814 }).box('windowLit', 0, 1.25, 0.04, 3.2, 1.3, 0.03, { color: 0xffc98a });
      b.box('woodPainted', 0, 0, 0.3, 3.8, 1.05, 0.6, { color: i % 4 === 1 ? HUE.green : HUE.gold, top: 'metal' });
      for (let k = 0; k < 5; k++) b.quad('fabric', [-1.95 + k * 0.78, 2.85, 1.15], [-1.17 + k * 0.78, 2.85, 1.15], [-1.17 + k * 0.78, 3.2, 0.04], [-1.95 + k * 0.78, 3.2, 0.04], { color: k % 2 ? CREAM : c.main });
      p.sign.push(...at(d - 2.2, 3.72), r).poster(3.3, 0.82, artUv(n), { c: 0xffffff, glow: 1 }).pop();
    } else {
      doorway(p, at(d - 2.24, 0), r, 2.2, 2.6, 'entrada');
      for (const x of [-2.05, 2.05]) p.sign.push(...at(d - 2.24, 1.9), r).push(x, 0, 0).poster(1.05, 1.42, artUv((['posterA', 'posterB', 'posterC', 'posterD'] as ArtName[])[(i + (x > 0 ? 1 : 0)) % 4]), { c: 0xffffff, glow: 0.15 }).pop().pop();
    }
    b.at(0, 0, 0);
  }

  // Gable walls where the big stand stops.
  const steps: [number, number][] = [[UPPER.wall - 0.3, UPPER.y0 + 1.1], [UPPER.d0, UPPER.y0 + 1.1]];
  for (let i = 0; i < UPPER.rows; i++) {
    const y = UPPER.y0 + (i + 1) * UPPER.rise + 0.7;
    steps.push([UPPER.d0 + i * UPPER.pitch, y], [UPPER.d0 + (i + 1) * UPPER.pitch, y]);
  }
  steps.push([UPPER.end, FACADE.h], [d, FACADE.h]);
  for (const at of [0, 1] as const) {
    const s = st[at ? st.length - 1 : 0];
    endWall(b, 'plaster', side, s, at, steps, 0, c.main);
    endWall(b, 'plaster', side, s, at ? 0 : 1, steps.slice(0, -2), LOWER.top, c.deep);
    p.led.line(steps.map(([q, y]) => pt(side, s, q, y + 0.06)), 0.08, { c: HUE.gold, glow: 1 });
    // Outward along the wall normal.
    const k = at ? 1 : -1;
    const rot = Math.atan2(-side * s.nz * k, s.nx * k);
    const e = pt(side, s, 33.6, 12.6);
    p.art.push(e[0], e[1], e[2], rot).emblem(teamShape(c.team, 8.6), 0.4, 0.2, { c: CREAM, glow: 0.55 }, { c: HUE.gold, metal: 1 }).push(0, 0, 0.55).emblem(teamShape(c.team, 6.6), 0.3, 0.16, { c: c.main, glow: 0.8 }, { c: HUE.gold, metal: 1 }).pop().pop();
    const q = pt(side, s, 33, 4.9);
    p.sign.push(q[0], q[1], q[2], rot).push(0, 0, 0.08).poster(14, 14 / artAspect(c.art.word), artUv(c.art.word), { c: 0xffffff, glow: 0.8 }).pop().pop();
  }

  // Colliders: front wall as solid blocks, seating as a slope, thick outer wall.
  const lo = stations(LOWER.thN, LOWER.thS, 8 * DEG, 2), up = stations(UPPER.thN, UPPER.thS, 9 * DEG, 2);
  const slab = (list: St[], dd: number, h: number, t: number) => {
    for (let i = 0; i < list.length - 1; i++) {
      const A = pt(side, list[i], dd, 0), B = pt(side, list[i + 1], dd, 0);
      p.solids.wall(A[0], A[2], B[0], B[2], 0, h, t);
    }
  };
  slab(lo, 1.5, 2.6, 2);
  slab(lo, UPPER.wall - 0.9, 8.9, 2);
  slab(up, d - 1, FACADE.h, 2.4);
  p.solids.sweep(side, lo, [[0.5, 2.6], [LOWER.d0, LOWER.y0 + 0.3], [LOWER.end, LOWER.top], [UPPER.wall, LOWER.top]]);
  p.solids.sweep(side, up, [[UPPER.wall, LOWER.top], [UPPER.wall, UPPER.y0], [UPPER.end, UPPER.top + 0.2], [d, FACADE.h + 1]]);
  for (const [list, a, z] of [[lo, 1.2, UPPER.wall], [up, UPPER.wall, d]] as [St[], number, number][]) for (const s of [list[0], list[list.length - 1]]) {
    const A = pt(side, s, a, 0), B = pt(side, s, z, 0);
    p.solids.wall(A[0], A[2], B[0], B[2], 0, list === lo ? 6 : 12, 0.9);
  }
  for (const s of st) {
    const A = pt(side, s, d + 1.1, 0);
    p.solids.box(A[0], 0, A[2], 0.84, 6, 2.4, outward(side, s));
  }
}

/** Lattice mast with a floodlight rack aimed at the field. */
function lightTower(p: Parts, side: Side, north: Side) {
  const c = LIVERY[side];
  const x = side * TOWER.x, z = -north * TOWER.z;
  const H = 34;
  const rot = Math.atan2(-x, -z * 0.7);
  const b = p.b.at(x, 0, z, rot);
  b.box('concrete', 0, 0, 0, 4.6, 0.7, 4.6, { color: 0xd9d2c4 }).box('plaster', 0, 0.7, 0, 3.8, 2.6, 3.8, { color: c.main }).box('metalPaint', 0, 3.3, 0, 4.1, 0.25, 4.1, { color: HUE.gold });
  b.box('metalPaint', 0, 0.7, 1.92, 1.1, 2.1, 0.06, { color: 0x4a4d55 });
  const leg = (y: number) => 1.55 - 0.72 * ((y - 3.5) / (H - 3.5));
  const corners: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const N = 9;
  for (let i = 0; i < N; i++) {
    const y0 = 3.5 + ((H - 3.5) * i) / N, y1 = 3.5 + ((H - 3.5) * (i + 1)) / N;
    const r0 = leg(y0), r1 = leg(y1);
    for (let k = 0; k < 4; k++) {
      const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4];
      b.tube('metalPaint', [ax * r0, y0, az * r0], [ax * r1, y1, az * r1], 0.13, 5, { color: CREAM });
      b.tube('metalPaint', [ax * r0, y0, az * r0], [bx * r1, y1, bz * r1], 0.06, 4, { color: c.main });
      b.tube('metalPaint', [ax * r1, y1, az * r1], [bx * r1, y1, bz * r1], 0.07, 4, { color: CREAM });
    }
  }
  b.box('metal', 0, H, 0, 2.6, 0.16, 2.6, { bottom: true });
  // Rack: tilted frame with four rows of lamps.
  b.push(0, H - 0.6, 1.15, 0, 0.32);
  b.box('metalPaint', 0, 0, 0, 9.6, 5.4, 0.22, { color: 0x3a3d45, bottom: true });
  for (let r = 0; r < 4; r++) for (let q = 0; q < 7; q++) {
    b.push(-3.96 + q * 1.32, 0.72 + r * 1.3, 0.12, 0, Math.PI / 2);
    b.cyl('metal', 0, 0, 0, 0.44, 0.54, 0.34, 9, { caps: false });
    b.pop();
    b.box('lampGlow', -3.96 + q * 1.32, 0.38 + r * 1.3, 0.42, 0.74, 0.74, 0.04, { color: 0xfffaf0 });
  }
  b.pop();
  b.cyl('metal', 0, H, 0, 0.08, 0.05, 6.4, 5).sphere('lampGlow', 0, H + 6.5, 0, 0.24, 0.24, 0.24, 8, { color: 0xff3020 });
  for (const k of [-1, 1]) {
    p.sign.push(x, 17.5, z, rot + (k > 0 ? 0 : Math.PI)).push(0, 0, 1.75).poster(3.1, 12.4, artUv(c.art.banner), { c: 0xffffff, glow: 0.45 }).pop().pop();
  }
  p.led.push(x, 0, z, rot);
  for (const [ax, az] of corners) p.led.line([[ax * 1.7, 3.6, az * 1.7], [ax * leg(H) * 1.1, H, az * leg(H) * 1.1]], 0.07, { c: c.hot, glow: 1 });
  p.led.pop();
  for (const k of [-1, 1]) p.beams.push({ p: [x + k, H + 3, z], yaw: rot + k * 0.6, pitch: k > 0 ? 0.95 : 0.55, sweep: 0.35, color: k > 0 ? c.hot : 0xfff0d0, len: 110, speed: 0.6 });
  p.solids.box(x, 0, z, 4.6, 12, 4.6, rot);
  b.at(0, 0, 0);
}

/** Compact stadium seat facing +Z, origin on the tread below its front edge. */
export function seatGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const q = (a: V3, b: V3, c: V3, d: V3) => {
    const i = pos.length / 3;
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize();
    pos.push(...a, ...b, ...c, ...d);
    for (let k = 0; k < 4; k++) nor.push(n.x, n.y, n.z);
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const w = 0.24;
  q([-w, 0.4, 0.22], [w, 0.4, 0.22], [w, 0.38, -0.2], [-w, 0.38, -0.2]);
  q([-w, 0.12, 0.17], [w, 0.12, 0.17], [w, 0.4, 0.22], [-w, 0.4, 0.22]);
  q([-w, 0.38, -0.2], [w, 0.38, -0.2], [w * 0.92, 0.84, -0.3], [-w * 0.92, 0.84, -0.3]);
  q([-w * 0.92, 0.84, -0.3], [w * 0.92, 0.84, -0.3], [w * 0.92, 0.82, -0.37], [-w * 0.92, 0.82, -0.37]);
  q([w, 0.2, -0.27], [-w, 0.2, -0.27], [-w * 0.92, 0.82, -0.37], [w * 0.92, 0.82, -0.37]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  g.setIndex(idx);
  return g;
}
