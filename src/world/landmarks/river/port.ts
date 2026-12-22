/**
 * Porto de Parintins. Local frame: origin on the axis of the port ramp at promenade level, -z towards the river.
 * Forecourt with gate, passenger terminal and look-out tower on the west, hammock sellers on the east; a steel gangway
 * drops to the floating dock where the riverboats lie.
 */
import { clamp, TAU } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { Batcher, V3 } from '../../../gfx/batcher';
import {
  awning, bananas, bench, bulb, bulbs, bunting, C, coolbox, crate, drum, HAMMOCKS, lampPost, luggage, ROPE, sackPile, stall, tinPlant, tyre, bottles, fruitPile,
} from './goods';
import { arcature, archPath, ball, ngon, type P2, panel, pipe, pyramid, railing, shade, thickWall, trim } from './kit';
import type { Site } from './site';

const WALL = 0xffd98a, WHITE = 0xfff6e4, BLUE = 0x2467c4, ROOF = 0xffe2cc, F = 0.16;

/** Dock geometry in local coordinates; world water level is `water`. */
export const DOCK = { x0: -56, x1: 56, z0: -68.6, z1: -59, top: 1.25 };

export interface PortFrame {
  /** Local z of the quay edge at local x. */
  edge: (x: number) => number;
  /** Local y of the river surface. */
  water: number;
}

function gate(s: Site) {
  const b = s.main, z = -9.6;
  s.in(0, 0, z, 0, () => {
    for (const sd of [-1, 1]) {
      const team = sd < 0 ? C.red : C.blue, x = sd * 7.7;
      b.box('concrete', x, 0, 0, 2.1, 0.7, 2.1, { color: 0xd9d0be });
      b.box('plaster', x, 0.7, 0, 1.6, 6.4, 1.6, { color: WHITE });
      for (const k of [-1, 1]) for (const q of [-1, 1]) b.box('plaster', x + k * 0.74, 0.7, q * 0.74, 0.3, 6.4, 0.3, { color: team });
      for (const y of [2.1, 6.6]) b.box('plaster', x, y, 0, 1.9, 0.22, 1.9, { color: team, bottom: true });
      b.box('plaster', x, 7.1, 0, 2.2, 0.3, 2.2, { color: WHITE, bottom: true });
      pyramid(b, 'roofTile', ngon(4, 1.5, Math.PI / 4).map(([p, q]): P2 => [p + x, q]), 7.4, 8.5, { color: ROOF, top: [x, 0] });
      ball(b, 'metalPaint', x, 8.62, 0, 0.2, C.gold, 1);
      for (const f of [0, Math.PI]) {
        b.push(x, 0, 0, f);
        s.signs.quad(b, sd < 0 ? 'heart' : 'star', 0, 4.4, 0.83, 1.3);
        s.signs.quad(b, (sd < 0) === (f === 0) ? 'poster0' : 'poster1', 0, 2.45, 0.82, 1.18);
        b.pop();
      }
      s.solid(x, 0, 0, 2, 8, 2);
      lampBracket(s, x - sd * 1.05, 5.4, 0, -sd);
    }
    // Lattice arch carrying the name on both faces.
    const N = 16, w = 6.9;
    for (const zz of [-0.45, 0.45]) {
      const up = Array.from({ length: N + 1 }, (_, i): V3 => { const t = i / N; return [-w + 2 * w * t, 7.35 + 1.35 * Math.sin(Math.PI * t), zz]; });
      const lo = Array.from({ length: N + 1 }, (_, i): V3 => { const t = i / N; return [-w + 2 * w * t, 5.55 + 0.5 * Math.sin(Math.PI * t), zz]; });
      pipe(b, 'metalPaint', up, 0.07, 5, { color: BLUE });
      pipe(b, 'metalPaint', lo, 0.07, 5, { color: BLUE });
      for (let i = 0; i < N; i++) b.tube('metalPaint', i % 2 ? up[i] : lo[i], i % 2 ? lo[i + 1] : up[i + 1], 0.032, 4, { color: BLUE });
      if (zz > 0) for (let i = 0; i <= N; i += 2) {
        b.tube('metalPaint', up[i], [up[i][0], up[i][1], -0.45], 0.028, 4, { color: BLUE });
        b.tube('metalPaint', lo[i], [lo[i][0], lo[i][1], -0.45], 0.028, 4, { color: BLUE });
      }
    }
    for (const f of [0, Math.PI]) {
      b.push(0, 0, 0, f);
      b.box('metalPaint', 0, 6.02, 0.5, 12.9, 1.44, 0.1, { color: C.gold, bottom: true });
      s.signs.quad(b, 'porto', 0, 6.06, 0.565, 12.7);
      b.pop();
    }
    s.lamp(0, 5.2, 3, 14, 0xffd9a0, 1.3);
    s.lamp(0, 5.2, -4, 13, 0xffd9a0, 1);
  });
  // String of pennants and bulbs from the gate over the forecourt.
  for (const sd of [-1, 1]) {
    const m: V3 = [sd * 21, 6.4, 0.4];
    s.fine.tube('metalPaint', [m[0], 0, m[2]], m, 0.06, 6, { color: C.white });
    ball(s.fine, 'metalPaint', m[0], 6.5, m[2], 0.12, C.gold, 1);
    s.post(m[0], 0, m[2], 0.12, 5);
    bunting(s.fine, [sd * 8.6, 6.9, z + 0.6], m, 0.8, sd < 0 ? [C.red, C.white, C.gold, C.white] : [C.blue, C.white, C.gold, C.white]);
    bulbs(s, [sd * 8.6, 6.3, z + 0.6], [m[0], 5.8, m[2]], 0.9, 1);
  }
}

function lampBracket(s: Site, x: number, y: number, z: number, dir: number) {
  const b = s.fine;
  pipe(b, 'metalPaint', [[x - dir * 0.2, y, z], [x + dir * 0.2, y + 0.35, z], [x + dir * 0.45, y + 0.25, z]], 0.025, 4, { color: C.black });
  bulb(s, b, x + dir * 0.45, y + 0.05, z, 0.17, 1.8);
}

/** Arcaded long side of the terminal; faces +z. */
function arcadeSide(s: Site, x0: number, x1: number, n: number, h: number, w: number, spring: number, base = F) {
  const b = s.main, p = (x1 - x0) / n, t = 0.5;
  const xs = Array.from({ length: n }, (_, i) => x0 + (i + 0.5) * p);
  thickWall(b, 'plaster', [[x0, base], [x1, base], [x1, h], [x0, h]], xs.map((x) => archPath(w, spring, 12, x, base)), t, { color: WALL, backColor: 0xfff0cc, reveal: 'plaster', revealColor: WHITE });
  for (const x of xs) {
    trim(b, 'plaster', archPath(w, spring, 14, x, base), 0.24, 0.1, { color: WHITE, z: t / 2 });
    b.box('plaster', x, base + spring + w / 2 - 0.08, t / 2 + 0.07, 0.36, 0.5, 0.2, { color: WHITE, bottom: true });
  }
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * p, pw = p - w - 0.5;
    b.box('plaster', x, base, t / 2 + 0.03, Math.max(0.4, i === 0 || i === n ? pw / 2 + 0.2 : pw), 0.85, 0.12, { color: BLUE });
    s.solid(x, 0, 0, i === 0 || i === n ? pw / 2 + 0.3 : p - w, 3, t + 0.2);
  }
  b.box('plaster', (x0 + x1) / 2, h - 0.32, t / 2 + 0.06, x1 - x0, 0.32, 0.26, { color: WHITE, bottom: true });
}

function terminal(s: Site) {
  const b = s.main, f = s.fine;
  const X0 = -58, X1 = -17.5, Z0 = -26.6, Z1 = -12.8, M0 = -46, M1 = -29.5, zc = (Z0 + Z1) / 2, mc = (M0 + M1) / 2;
  const D = Z1 - Z0;
  b.box('concrete', (X0 + X1) / 2, -0.2, zc, X1 - X0 + 1.6, 0.2 + F, D + 1.6, { color: 0xe3dac8 });
  s.solid((X0 + X1) / 2, -0.2, zc, X1 - X0 + 1.6, 0.2 + F, D + 1.6, { tag: 'floor' });
  // Wings, then the two-storey middle standing proud of them.
  for (const [z, r] of [[Z1, 0], [Z0, Math.PI]] as const) {
    const m = r ? -1 : 1;
    s.in(0, 0, z, r, () => {
      const span = (a: number, c: number): [number, number] => (m > 0 ? [a, c] : [-c, -a]);
      arcadeSide(s, ...span(X0, M0), 3, 4.6, 2.9, 2.1);
      arcadeSide(s, ...span(M1, X1), 3, 4.6, 2.9, 2.1);
    });
    s.in(mc, 0, z + m * 0.7, r, () => {
      const w = (M1 - M0) / 2;
      arcadeSide(s, -w, w, 3, 5.1, 3.9, 2.5);
      thickWall(b, 'plaster', [[-w, 5.1], [w, 5.1], [w, 9.2], [-w, 9.2]], [-2, -1, 0, 1, 2].map((i) => archPath(1.5, 1.7, 9, i * 3, 5.75)), 0.5, { color: WALL, backColor: 0xfff0cc, reveal: 'plaster', revealColor: WHITE });
      for (let i = -2; i <= 2; i++) {
        trim(b, 'plaster', archPath(1.5, 1.7, 10, i * 3, 5.75), 0.18, 0.1, { color: WHITE, z: 0.25 });
        b.quad('windowDark', [i * 3 - 0.76, 5.75, 0.02], [i * 3 + 0.76, 5.75, 0.02], [i * 3 + 0.76, 8.25, 0.02], [i * 3 - 0.76, 8.25, 0.02], { color: 0x35603a + (i + 3) * 0x281a07 + (r ? 0x400000 : 0) });
        for (const q of [-1, 1]) {
          b.push(i * 3 + q * 0.76, 5.75, 0.3, q * 0.35);
          b.box('woodPainted', q * 0.36, 0, 0, 0.7, 1.75, 0.05, { color: BLUE });
          b.pop();
        }
      }
      // Balcony on brackets.
      b.box('woodDeck', 0, 5.32, 0.95, w * 2 - 0.4, 0.14, 1.5, { bottom: true });
      for (let i = 0; i <= 5; i++) b.tube('woodPlank', [-w + 0.6 + i * ((2 * w - 1.2) / 5), 4.55, 0.28], [-w + 0.6 + i * ((2 * w - 1.2) / 5), 5.34, 1.5], 0.07, 4, { color: C.darkWood });
      railing(b, 'metalPaint', [[-w + 0.25, 5.46, 0.3], [-w + 0.25, 5.46, 1.62], [w - 0.25, 5.46, 1.62], [w - 0.25, 5.46, 0.3]], { h: 0.95, color: WHITE, top: BLUE, post: 2.6, gap: 0.2, r: 0.026 });
      b.box('plaster', 0, 8.9, 0.3, w * 2 + 0.3, 0.3, 0.4, { color: WHITE, bottom: true });
      if (r) {
        b.box('metalPaint', 0, 9.75, 0.9, 13.4, 1.5, 0.12, { color: C.gold, bottom: true });
        s.signs.quad(b, 'porto', 0, 9.79, 0.97, 13.1);
        for (const q of [-5.6, 0, 5.6]) b.tube('metalPaint', [q, 9.2, 0.2], [q, 11, 0.84], 0.05, 4, { color: 0x55595c });
      } else {
        s.signs.quad(b, 'embarque', 0, 4.18, 1.36, 3.6);
        b.box('metalPaint', 0, 4.12, 1.31, 3.8, 0.94, 0.08, { color: 0x1b2a52, bottom: true });
        s.signs.quad(f, 'horarios', -5.05, 1.15, 0.36, 1.5);
        f.box('woodPlank', -5.05, 1.1, 0.31, 1.62, 1.26, 0.06, { color: C.darkWood, bottom: true });
      }
    });
  }
  // End walls.
  for (const [x, r, h, d] of [[X0, -Math.PI / 2, 4.6, D], [X1, Math.PI / 2, 4.6, D], [M0, -Math.PI / 2, 9.2, D + 1.4], [M1, Math.PI / 2, 9.2, D + 1.4]] as const) {
    s.in(x, 0, zc, r, () => {
      const up = h > 5, y0 = up ? 4.7 : F;
      const holes = up ? [archPath(1.4, 1.7, 9, -3, 6.6), archPath(1.4, 1.7, 9, 3, 6.6)] : [archPath(1.6, 1.6, 9, -3.4, 1.4), archPath(1.6, 1.6, 9, 3.4, 1.4)];
      thickWall(b, 'plaster', [[-d / 2, y0], [d / 2, y0], [d / 2, h], [-d / 2, h]], holes, 0.4, { color: WALL, backColor: 0xfff0cc, reveal: 'plaster', revealColor: WHITE });
      for (const [i, q] of [-1, 1].entries()) {
        const [cx, y, w] = up ? [q * 3, 6.6, 1.4] : [q * 3.4, 1.4, 1.6];
        trim(b, 'plaster', archPath(w, up ? 1.7 : 1.6, 9, cx, y), 0.18, 0.1, { color: WHITE, z: 0.2 });
        b.quad('windowDark', [cx - w / 2, y, 0], [cx + w / 2, y, 0], [cx + w / 2, y + 2.4, 0], [cx - w / 2, y + 2.4, 0], { color: 0x804020 + i * 0x1244 });
      }
      if (!up) {
        b.box('plaster', 0, F, 0.24, d, 0.85, 0.1, { color: BLUE });
        s.solid(0, 0, 0, d, 4, 0.5);
      }
    });
  }
  // Tiled hips with deep eaves on rafters.
  for (const [a, c] of [[X0, M0 + 0.2], [M1 - 0.2, X1]]) b.hip('roofTile', (a + c) / 2, 4.62, zc, c - a, 2.7, D, { over: 1.25, color: ROOF });
  b.hip('roofTile', mc, 9.22, zc, M1 - M0, 3.6, D + 1.4, { over: 1.3, color: ROOF });
  for (let x = X0 - 0.6; x < X1 + 0.8; x += 1.35) {
    if (x > M0 - 0.9 && x < M1 + 0.9) continue;
    for (const z of [Z1 + 0.7, Z0 - 0.7]) b.box('woodPlank', x, 4.42, z, 0.1, 0.16, 1.3, { color: C.darkWood, bottom: true });
  }

  // Waiting hall seen through the arches.
  for (let i = 0; i < 4; i++) for (const x of [-55.6, -52, -26.6, -21]) bench(s, x, zc - 4 + i * 2.6, 0, { y: F, color: i % 2 ? C.red : C.blue, w: 2.2 });
  s.in(mc, F, zc, 0, () => {
    f.box('woodPainted', 0, 0, -1.6, 8, 1.1, 0.7, { color: BLUE });
    f.box('woodPlank', 0, 1.1, -1.6, 8.3, 0.07, 0.95, { color: C.wood, bottom: true });
    for (let i = -1; i <= 1; i++) s.signs.quad(f, 'bilhetes', i * 2.7, 2.35, -1.5, 2.3, undefined, { back: true });
    f.box('woodPlank', 0, 2.3, -1.56, 8.2, 0.08, 0.1, { color: C.darkWood, bottom: true });
    for (const q of [-4, 4]) f.box('woodPlank', q, 0, -1.56, 0.12, 3, 0.12, { color: C.darkWood });
    s.solid(0, 0, -1.6, 8.2, 1.3, 0.9, { surface: 'wood', tag: 'counter' });
  });
  for (const x of [-52, mc, -23.5]) {
    bulb(s, f, x, 3.7, zc, 0.24, 2.6);
    f.tube('metalPaint', [x, 3.9, zc], [x, 5, zc], 0.02, 3, { color: C.black });
    s.lamp(x, 3.6, zc, 13, 0xffc784, 1.5);
  }
  s.lamp(mc, 6.6, Z1 + 5, 13, 0xffc784, 1);
  const rng = new Rng(31);
  for (const x of [M0 + 0.7, M1 - 0.7, X0 + 0.6, X1 - 4.2]) for (const z of [Z1 + 1.6]) if (x < X1 - 5) tinPlant(f, x, 0.02, z, rng, 3.2);
}

/** Look-out tower with a harbour light at the river end of the terminal. */
function tower(s: Site) {
  const b = s.main;
  s.in(-14.6, 0, -19.7, 0, () => {
    const w = 4.6, h = w / 2, top = 12.4;
    b.box('concrete', 0, 0, 0, w + 0.5, 0.9, w + 0.5, { color: 0xd9d0be });
    const bands = [C.red, WHITE, C.blue, WHITE, C.red, WHITE, C.blue];
    bands.forEach((c, i) => {
      const k = 1 - i * 0.028, y = 0.9 + (i * (top - 0.9)) / bands.length, hh = (top - 0.9) / bands.length;
      b.box('plaster', 0, y, 0, w * k, hh, w * k, { color: c });
      if (i) b.box('plaster', 0, y - 0.07, 0, w * k + 0.16, 0.14, w * k + 0.16, { color: WHITE, bottom: true });
    });
    for (let f = 0; f < 4; f++) {
      b.push(0, 0, 0, (f * Math.PI) / 2);
      for (const [y, k] of [[4.6, 1], [8, 0.95]]) {
        const z = h * (k - 0.03) + 0.03;
        b.quad('windowDark', [-0.42, y, z], [0.42, y, z], [0.42, y + 1.35, z], [-0.42, y + 1.35, z], { color: 0x4a2a10 + f * 0x201505 });
        trim(b, 'plaster', archPath(0.84, 0.95, 8, 0, y), 0.16, 0.14, { color: C.gold, z: z - 0.03 });
      }
      b.pop();
    }
    b.box('metalPaint', 0, 0.9, h + 0.02, 1.1, 2.2, 0.06, { color: BLUE });
    // Gallery.
    b.box('concrete', 0, top, 0, w + 1.7, 0.28, w + 1.7, { color: WHITE, bottom: true });
    for (let i = 0; i < 4; i++) {
      b.push(0, 0, 0, (i * Math.PI) / 2);
      for (const q of [-1.5, 0, 1.5]) b.box('plaster', q, top - 0.5, h + 0.2, 0.24, 0.5, 0.7, { color: WHITE, bottom: true });
      b.pop();
    }
    const g = h + 0.72, y = top + 0.28;
    railing(b, 'metalPaint', [[-g, y, -g], [g, y, -g], [g, y, g], [-g, y, g], [-g, y, -g]], { h: 1, color: BLUE, top: C.gold, post: 1.4, gap: 0.2, r: 0.028 });
    // Lantern room.
    const oct = ngon(8, 1.35, Math.PI / 8);
    b.walls('metalPaint', oct, y, y + 0.8, { color: WHITE });
    b.walls('windowDark', oct, y + 0.8, y + 2.2, { color: 0xfff4d0 });
    for (const [p, q] of oct) b.tube('metalPaint', [p, y + 0.8, q], [p, y + 2.25, q], 0.06, 4, { color: C.red });
    bulb(s, b, 0, y + 1.5, 0, 0.42, 7, 0xfff0c8);
    b.walls('metalPaint', ngon(8, 1.6, Math.PI / 8), y + 2.2, y + 2.4, { color: C.red });
    pyramid(b, 'metalPaint', ngon(8, 1.75, Math.PI / 8), y + 2.4, y + 4.1, { color: C.red });
    ball(b, 'metalPaint', 0, y + 4.2, 0, 0.17, C.gold, 1);
    // Weathervane: a jaraqui.
    b.tube('metalPaint', [0, y + 4.2, 0], [0, y + 5.5, 0], 0.03, 5, { color: C.gold });
    b.push(0, y + 5.35, 0, 0.6);
    for (const zz of [0.02, -0.02]) for (const [p, q, r2, t] of [[[-0.5, 0], [0, -0.17], [0.45, 0], [0, 0.17]], [[-0.8, -0.2], [-0.48, 0], [-0.48, 0.01], [-0.8, 0.2]]] as [P2, P2, P2, P2][]) {
      const v = ([a, c]: P2): V3 => [a, c, zz];
      if (zz > 0) b.quad('metalPaint', v(p), v(q), v(r2), v(t), { color: C.gold });
      else b.quad('metalPaint', v(q), v(p), v(t), v(r2), { color: C.gold });
    }
    b.pop();
    s.lamp(0, y + 1.5, 0, 16, 0xfff0c0, 1.2);
    s.solid(0, 0, 0, w + 0.5, 14, w + 0.5);
  });
}

/** Hammocks hung for sale: one long frame, colours shoulder to shoulder. */
function hammockStand(s: Site, x: number, z: number, rot: number, w: number, seed: number) {
  s.in(x, 0, z, rot, () => {
    const b = s.fine, rng = new Rng(seed), H = 2.5;
    for (const sd of [-1, 1]) {
      for (const q of [-0.7, 0.7]) b.tube('woodPlank', [(sd * w) / 2, 0, q * 1.3], [(sd * w) / 2, H, 0], 0.045, 5, { color: C.wood });
      b.tube('woodPlank', [(sd * w) / 2, 1, -0.55], [(sd * w) / 2, 1, 0.55], 0.03, 4, { color: C.wood });
    }
    b.tube('woodPlank', [-w / 2 - 0.2, H, 0], [w / 2 + 0.2, H, 0], 0.05, 6, { color: C.wood });
    b.tube('woodPlank', [-w / 2, 1.95, 0.42], [w / 2, 1.95, 0.42], 0.035, 5, { color: C.wood });
    // Folded over the rails, stripes running down, crochet fringe at the hem.
    for (const [y, zz, drop, n] of [[H, 0, 1.55, Math.round(w / 0.62)], [1.95, 0.42, 1.2, Math.round(w / 0.62) - 1]] as const) for (let i = 0; i < n; i++) {
      const cols = HAMMOCKS[(i + seed) % HAMMOCKS.length], pw = 0.56, x0 = (i - (n - 1) / 2) * (w / Math.max(n, 1)), d = drop * rng.range(0.9, 1.05);
      cols.forEach((c, k) => {
        const u0 = x0 - pw / 2 + (k * pw) / cols.length, u1 = u0 + pw / cols.length, bulge = 0.09 + 0.05 * Math.sin((k + 0.5) * 0.63 * 2);
        b.quad('fabric', [u0, y - d, zz + bulge * 0.7], [u1, y - d, zz + bulge * 0.7], [u1, y - d * 0.4, zz + bulge], [u0, y - d * 0.4, zz + bulge], { color: c });
        b.quad('fabric', [u0, y - d * 0.4, zz + bulge], [u1, y - d * 0.4, zz + bulge], [u1, y + 0.05, zz + 0.03], [u0, y + 0.05, zz + 0.03], { color: c });
        b.quad('fabric', [u1, y - d * 0.8, zz - 0.09], [u0, y - d * 0.8, zz - 0.09], [u0, y + 0.05, zz], [u1, y + 0.05, zz], { color: shade(c, 0.92) });
      });
      b.quad('fabric', [x0 - pw / 2, y - d - 0.16, zz + 0.06], [x0 + pw / 2, y - d - 0.16, zz + 0.06], [x0 + pw / 2, y - d, zz + 0.07], [x0 - pw / 2, y - d, zz + 0.07], { color: C.white });
    }
    s.solid(0, 0, 0.1, w + 0.2, 1.6, 0.9, { surface: 'wood', tag: 'stall' });
  });
}

function forecourt(s: Site) {
  const f = s.fine, b = s.main, rng = new Rng(202);
  // East side: hammock quarter under a big canvas.
  hammockStand(s, 17.5, -12.8, 0, 6.2, 0);
  hammockStand(s, 26.4, -12.8, 0, 6.2, 3);
  hammockStand(s, 22, -18.4, 0, 6.2, 5);
  s.in(22, 0, -15.6, 0, () => {
    for (const x of [-9.6, 0, 9.6]) for (const z of [-4.2, 4.2]) {
      f.tube('metalPaint', [x, 0, z], [x, 3.5, z], 0.045, 6, { color: C.white });
      s.post(x, 0, z, 0.1, 3);
    }
    const cols = [C.red, 0xfff6e6, C.gold, 0xfff6e6, C.blue, 0xfff6e6], n = 24;
    for (let i = 0; i < n; i++) {
      const a = -10.2 + (i * 20.4) / n, c = a + 20.4 / n, sag = (t: number) => 0.22 * Math.sin(Math.PI * (((t + 10.2) / 10.2) % 1));
      for (const sd of [-1, 1]) f.quad('fabric', [sd > 0 ? a : c, 3.35 - sag(sd > 0 ? a : c) * 0.4, sd * 4.7], [sd > 0 ? c : a, 3.35 - sag(sd > 0 ? c : a) * 0.4, sd * 4.7], [sd > 0 ? c : a, 4.35 - sag(sd > 0 ? c : a), 0], [sd > 0 ? a : c, 4.35 - sag(sd > 0 ? a : c), 0], { color: cols[i % 6] });
    }
    s.signs.quad(f, 'redes', 0, 2.95, 4.78, 4.2);
    f.box('woodPlank', 0, 2.9, 4.72, 4.36, 1.28, 0.06, { color: C.darkWood, bottom: true });
    s.lamp(0, 3, 1, 12, 0xffc27a, 1.5);
    bulb(s, f, 0, 3.7, 0, 0.16, 2);
  });
  stall(s, 38.6, -12.6, 0, 3.4, 1.7, C.forest, C.white, (g, T) => {
    fruitPile(g, -0.9, T, 0.05, 1.1, 0.8, 'laranja', rng, 3);
    bottles(g, 0.75, T, 0.3, 9, 0.16, rng);
    bottles(g, 0.75, T, 0.05, 9, 0.16, rng);
    for (let i = 0; i < 2; i++) bananas(g, -0.9 + i * 1.7, 2.35, -0.45, 0.7, rng, 0.9);
  });
  stall(s, 45.4, -12.6, 0, 3.4, 1.7, 0xd8502a, C.gold, (g, T) => {
    coolbox(g, -0.8, T, 0, 0.1, 1.1);
    coolbox(g, 0.5, T, 0, -0.1, 1);
    for (let i = 0; i < 4; i++) g.cyl('plastic', 1.15, T, -0.3 + i * 0.2, 0.05, 0.05, 0.22, 6, { color: [C.red, C.gold, C.forest, C.orange][i] });
  });
  // Snack kiosk, luggage, waiting benches, hand carts.
  s.in(52, 0, -20.4, -0.35, () => {
    b.box('woodPainted', 0, 0, 0, 4.2, 2.6, 3, { color: 0xf07a1a });
    b.box('woodPainted', 0, 0, 1.52, 4.24, 1.02, 0.06, { color: C.white });
    b.box('woodPainted', 0, 1.02, 1.62, 4.3, 0.07, 0.6, { color: 0xc98a52, bottom: true });
    b.quad('windowDark', [-1.6, 1.12, 1.53], [1.6, 1.12, 1.53], [1.6, 2.15, 1.53], [-1.6, 2.15, 1.53], { color: 0xc0a050 });
    s.signs.quad(f, 'boto', 0, 2.72, 1.6, 2.7);
    b.hip('zinc', 0, 2.6, 0, 4.2, 0.95, 3, { over: 0.5 });
    awning(f, 0, 2.5, 1.52, 4.1, 1.3, 0.4, C.pink, C.white);
    for (let i = -1; i <= 1; i++) {
      f.cyl('woodPainted', i * 1.2, 0.68, 2.35, 0.19, 0.19, 0.06, 9, { color: C.gold, bottomCap: true });
      f.tube('metalPaint', [i * 1.2, 0, 2.35], [i * 1.2, 0.68, 2.35], 0.03, 5, { color: C.black });
    }
    s.solid(0, 0, 0.1, 4.3, 3, 3.3);
    s.lamp(0, 2.4, 3, 8, 0xff9ac8, 1.2);
  });
  for (const [x, z, n] of [[-9.6, -15.6, 6], [12.4, -21.6, 5], [33.4, -10.4, 5]] as const) {
    luggage(f, x, 0, z, rng, n);
    s.solid(x, 0, z, 1.7, 0.5, 1.3, { surface: 'wood', tag: 'luggage' });
  }
  for (const [x, z, r] of [[33.5, -23.6, 0], [38.2, -23.6, 0], [43, -23.6, 0], [35.8, -17.8, 0]] as const) bench(s, x, z, r, { color: x % 2 > 1 ? C.red : C.blue, w: 2.2 });
  cart(s, 9.4, -24.8, 2.6);
  cart(s, 31.2, -6.6, 1.2);
  sackPile(f, 13.4, 0, -28.4, 3, 2, 3, rng);
  s.solid(13.4, 0, -28.4, 1.9, 0.7, 1.9, { surface: 'dirt', tag: 'sacks' });
  for (let i = 0; i < 6; i++) crate(f, 16.4 + (i % 3) * 0.72, Math.floor(i / 3) * 0.36, -28.6, rng.range(-0.1, 0.1), 0.64, 0.34, 0.46);
  s.solid(17.1, 0, -28.6, 2.2, 0.75, 0.6, { surface: 'wood', tag: 'crate' });
  for (const [x, z] of [[-10.4, -29.8], [10.4, -29.8], [30, -29.4], [50, -28.6], [-30, -31], [-50, -31.4], [48, -4], [-48, -4.6], [-26, -4.2], [28.5, -4]] as const) lampPost(s, x, z, { power: 1.35, radius: 14, color: 0x1f3f6a });
}

/** Two-wheeled hand cart loaded with cases. */
function cart(s: Site, x: number, z: number, rot: number) {
  s.in(x, 0, z, rot, () => {
    const f = s.fine;
    for (const sd of [-1, 1]) {
      f.push(sd * 0.55, 0.32, 0, 0, 0, Math.PI / 2);
      f.cyl('plastic', 0, -0.04, 0, 0.32, 0.32, 0.08, 12, { bottomCap: true, color: 0x1d1d1f });
      f.cyl('metalPaint', 0, -0.05, 0, 0.16, 0.16, 0.1, 8, { color: C.gold, bottomCap: true });
      f.pop();
      f.tube('metalPaint', [sd * 0.4, 0.5, -0.9], [sd * 0.4, 0.86, 1.6], 0.028, 5, { color: C.blue });
    }
    f.box('woodPlank', 0, 0.52, -0.1, 0.95, 0.06, 1.6, { color: C.wood, bottom: true });
    f.box('plastic', -0.1, 0.58, -0.4, 0.62, 0.42, 0.5, { color: 0xc39a66 });
    f.box('plastic', 0.08, 0.58, 0.25, 0.6, 0.36, 0.44, { color: C.red });
    f.box('plastic', -0.05, 1, -0.38, 0.5, 0.32, 0.42, { color: 0xb98d5a });
    s.solid(0, 0, 0, 1.1, 1.2, 2, { surface: 'metal', tag: 'cart' });
  });
}

/** Height of the gangway at local z: straight fall with eased ends. */
function gangwayY(z: number, z0: number, z1: number, drop: number): number {
  const t = clamp((z0 - z) / (z0 - z1)), e = 0.09;
  const ease = t < e ? (t * t) / (2 * e) : t > 1 - e ? 1 - e - ((1 - t) * (1 - t)) / (2 * e) : t - e / 2;
  return (-drop * ease) / (1 - e);
}

function gangway(s: Site, fr: PortFrame) {
  const b = s.main, W = 3.25;
  const z0 = fr.edge(0) + 0.5, z1 = DOCK.z1 - 0.7, drop = -(fr.water + DOCK.top) - 0.02;
  const n = 22, y = (z: number) => 0.03 + gangwayY(z, z0, z1, drop);
  const verts: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const z = z0 + ((z1 - z0) * i) / n;
    verts.push(-W, y(z), z, W, y(z), z);
    if (i === n) break;
    const q = z0 + ((z1 - z0) * (i + 1)) / n, u = i * 1.2;
    b.quad('woodDeck', [-W, y(z), z], [W, y(z), z], [W, y(q), q], [-W, y(q), q], { uv: [0, u, W * 2, u + 1.2] });
    b.quad('metalPaint', [W, y(z) - 0.12, z], [-W, y(z) - 0.12, z], [-W, y(q) - 0.12, q], [W, y(q) - 0.12, q], { color: 0x6a7076 });
    // Grip battens and painted kerbs lie in the slope.
    b.push(0, (y(z) + y(q)) / 2, (z + q) / 2, 0, -Math.atan2(y(z) - y(q), z - q));
    b.box('woodPlank', 0, 0.005, 0, W * 2 - 0.5, 0.025, 0.07, { color: 0xb09a7c });
    for (const sd of [-1, 1]) b.box('metalPaint', sd * (W - 0.09), -0.02, 0, 0.14, 0.2, Math.hypot(q - z, y(z) - y(q)) + 0.02, { color: i % 2 ? C.gold : 0x2a2c30 });
    b.pop();
    idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    // Lattice girders double as railings.
    for (const sd of [-1, 1]) {
      const X = sd * (W + 0.08), lo = -0.42, hi = 1.12;
      b.tube('metalPaint', [X, y(z) + hi, z], [X, y(q) + hi, q], 0.065, 6, { color: C.gold });
      b.tube('metalPaint', [X, y(z) + lo, z], [X, y(q) + lo, q], 0.085, 5, { color: 0x2a5a9a });
      b.tube('metalPaint', [X, y(z) + 0.5, z], [X, y(q) + 0.5, q], 0.03, 4, { color: WHITE });
      b.tube('metalPaint', [X, y(z) + lo, z], [X, y(z) + hi, z], 0.045, 4, { color: 0x2a5a9a });
      b.tube('metalPaint', i % 2 ? [X, y(z) + hi, z] : [X, y(z) + lo, z], i % 2 ? [X, y(q) + lo, q] : [X, y(q) + hi, q], 0.032, 4, { color: 0x2a5a9a });
    }
  }
  s.mesh(verts, idx, { surface: 'wood', tag: 'gangway' });
  // Side walls follow the slope in four straight runs.
  for (let k = 0; k < 4; k++) {
    const a = z0 + ((z1 - z0) * k) / 4, c = z0 + ((z1 - z0) * (k + 1)) / 4;
    for (const sd of [-1, 1]) {
      const X = sd * (W + 0.1), v = [X, y(a) - 0.3, a, X, y(c) - 0.3, c, X, y(c) + 1.15, c, X, y(a) + 1.15, a, X + sd * 0.2, y(a) - 0.3, a, X + sd * 0.2, y(c) - 0.3, c, X + sd * 0.2, y(c) + 1.15, c, X + sd * 0.2, y(a) + 1.15, a];
      s.mesh(v, [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 3, 2, 6, 3, 6, 7], { surface: 'metal', tag: 'railing' });
    }
  }
  // Portal frame with pulleys where the ramp hinges.
  for (const sd of [-1, 1]) {
    const x = sd * (W + 0.75);
    b.box('concrete', x, -0.1, z0 + 0.6, 0.9, 0.6, 0.9, { color: 0xd9d0be });
    b.box('metalPaint', x, 0.5, z0 + 0.6, 0.36, 5.3, 0.36, { color: C.gold });
    b.tube('metalPaint', [x, 5.6, z0 + 0.6], [sd * (W + 0.1), y(z0 - 9) + 1.1, z0 - 9], 0.03, 4, { color: 0x3a3e42 });
    for (let i = 0; i < 4; i++) b.box('metalPaint', x, 0.9 + i * 1.1, z0 + 0.6, 0.38, 0.4, 0.38, { color: 0x2a2c30 });
    s.solid(x, 0, z0 + 0.6, 0.9, 5, 0.9);
  }
  b.box('metalPaint', 0, 5.5, z0 + 0.6, W * 2 + 2, 0.4, 0.36, { color: C.gold, bottom: true });
  s.signs.quad(b, 'embarque', 0, 5.05, z0 + 0.86, 4.6);
  b.push(0, 0, z0 + 0.6, Math.PI);
  s.signs.quad(b, 'bemvindo', 0, 5.1, 0.26, 7);
  b.pop();
  // Piles beside the ramp.
  for (const zz of [z0 - 8.5, z0 - 17]) for (const sd of [-1, 1]) b.tube('metalPaint', [sd * (W + 0.55), fr.water - 1.6, zz], [sd * (W + 0.55), y(zz) + 1.9, zz], 0.17, 7, { color: 0x7a5a44, caps: true });
}

function railingQuay(s: Site, fr: PortFrame) {
  const b = s.main;
  const run = (x0: number, x1: number) => {
    const n = Math.max(1, Math.round((x1 - x0) / 5));
    const pts = Array.from({ length: n + 1 }, (_, i): V3 => { const x = x0 + ((x1 - x0) * i) / n; return [x, 0, fr.edge(x) + 0.3]; });
    railing(b, 'metalPaint', pts, { h: 1.02, color: 0x1f3f6a, top: C.gold, post: 2.5, gap: 0.5, r: 0.032 });
    for (let i = 0; i < n; i++) {
      const [p, q] = [pts[i], pts[i + 1]];
      s.solid((p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2, Math.hypot(q[0] - p[0], q[2] - p[2]), 1.4, 0.2, { rotY: Math.atan2(p[2] - q[2], q[0] - p[0]), surface: 'metal', tag: 'railing' });
    }
  };
  run(-60, -4.5);
  run(4.5, 60);
}

function dock(s: Site, fr: PortFrame) {
  const b = s.main, f = s.fine, { x0, x1, z0, z1 } = DOCK, zc = (z0 + z1) / 2, W = z1 - z0;
  const rng = new Rng(909);
  s.in(0, fr.water, 0, 0, () => {
    const T = DOCK.top;
    // Decking in bays, planks across the dock.
    for (let x = x0; x < x1 - 0.1; x += 8) b.quad('woodDeck', [x, T, z0], [x, T, z1], [x + 8, T, z1], [x + 8, T, z0], { uv: [0, x - x0, W, x - x0 + 8], color: Math.round((x - x0) / 8) % 2 ? 0xffffff : 0xeee4d6 });
    for (const [z, r] of [[z1, 0], [z0, Math.PI]] as const) {
      b.push(0, 0, z, r);
      b.box('woodPlank', 0, T - 0.34, 0.03, x1 - x0, 0.34, 0.1, { color: 0xb59a78 });
      b.pop();
    }
    for (const sd of [-1, 1]) b.box('woodPlank', sd * (x1 + 0.03), T - 0.34, zc, 0.1, 0.34, W, { color: 0xb59a78 });
    b.poly('woodPlank', [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], T - 0.3, { color: 0x4a3a2c, down: true });
    s.solid((x0 + x1) / 2, T - 0.5, zc, x1 - x0, 0.5, W, { surface: 'wood', tag: 'dock' });
    for (let x = x0 + 0.55; x < x1; x += 1.12) for (const sd of [-1, 1]) {
      // Floats: only the outer ends ever show.
      b.push(x, 0.42, sd > 0 ? z1 - 1.3 : z0 + 1.3, 0, (sd * Math.PI) / 2);
      b.cyl('metalPaint', 0, 0, 0, 0.42, 0.42, 1.25, 10, { color: Math.round(x * 3) % 7 === 0 ? 0x3f7fc0 : 0xf2b81c });
      b.pop();
    }
    for (let i = 0; i < 9; i++) b.box('woodPlank', x0 + 4 + i * 13, T - 0.6, zc, 0.3, 0.28, W - 0.6, { color: 0x8a7050 });
    // Kick beams: low on the river side, a proper rail towards the bank.
    b.box('woodPlank', 0, T, z0 + 0.14, x1 - x0, 0.24, 0.24, { color: C.gold });
    s.solid(0, T, z0 + 0.14, x1 - x0, 0.3, 0.24, { surface: 'wood', tag: 'beam' });
    for (const [a, c] of [[x0 + 0.1, -4.2], [4.2, x1 - 0.1]]) {
      railing(b, 'metalPaint', [[a, T, z1 - 0.14], [c, T, z1 - 0.14]], { h: 0.98, color: WHITE, top: C.gold, post: 2.6, mid: 2, r: 0.034 });
      s.solid((a + c) / 2, T, z1 - 0.14, c - a, 1.3, 0.2, { surface: 'metal', tag: 'railing' });
    }
    for (const sd of [-1, 1]) {
      railing(b, 'metalPaint', [[sd * (x1 - 0.12), T, z0 + 0.3], [sd * (x1 - 0.12), T, z1 - 0.2]], { h: 0.98, color: WHITE, top: C.gold, post: 2.6, mid: 2, r: 0.034 });
      s.solid(sd * (x1 - 0.12), T, zc, 0.2, 1.3, W, { surface: 'metal', tag: 'railing' });
    }
    for (let x = x0 + 3; x < x1; x += 7) {
      b.lathe('metalPaint', x, T, z0 + 0.62, [[0.2, 0], [0.2, 0.08], [0.13, 0.12], [0.12, 0.42], [0.24, 0.5], [0.24, 0.58], [0, 0.62]], 8, { color: C.black });
      s.post(x, T, z0 + 0.62, 0.22, 0.62, { surface: 'metal', tag: 'bollard' });
      tyre(f, x + 1.4, 0.8, z0 - 0.12, 'z', 0.34);
      tyre(f, x + 4.4, 0.8, z0 - 0.12, 'z', 0.34);
    }
    // Shelter for people and freight.
    s.in(29, T, zc + 1.95, 0, () => {
      const w = 26, d = 4.6, h = 2.9;
      for (let i = 0; i <= 5; i++) for (const q of [-1, 1]) {
        const x = -w / 2 + 0.5 + (i * (w - 1)) / 5;
        b.box('woodPainted', x, 0, q * (d / 2 - 0.3), 0.18, h, 0.18, { color: i % 2 ? C.red : C.blue });
        b.tube('woodPainted', [x, h - 0.75, q * (d / 2 - 0.3)], [x + 0.65, h, q * (d / 2 - 0.3)], 0.045, 4, { color: WHITE });
        b.tube('woodPainted', [x, h - 0.75, q * (d / 2 - 0.3)], [x - 0.65, h, q * (d / 2 - 0.3)], 0.045, 4, { color: WHITE });
        s.post(x, 0, q * (d / 2 - 0.3), 0.18, h, { surface: 'wood' });
      }
      b.gable('zinc', 0, h, 0, w, 1.15, d, { over: 0.55, end: 'woodPainted', endColor: 0xfff0cc });
      for (const q of [-1, 1]) {
        b.push(0, 0, q * (d / 2 + 0.55), q > 0 ? 0 : Math.PI);
        arcature(b, 'woodPainted', -w / 2 - 0.5, w / 2 + 0.5, h - 0.56, 44, { h: 0.3, depth: 0.03, color: WHITE, seg: 3, back: true });
        b.pop();
      }
      for (const x of [-7.8, -2.6, 2.6]) bench(s, x, -0.9, 0, { color: x > 0 ? C.red : C.blue, w: 2.2 });
      sackPile(f, 9.8, 0, 0.2, 3, 2, 3, rng);
      s.solid(9.8, 0, 0.2, 1.9, 0.8, 1.9, { surface: 'dirt', tag: 'sacks' });
      for (let i = 0; i < 9; i++) crate(f, 6 + (i % 3) * 0.72, Math.floor(i / 3) * 0.35, -0.9, rng.range(-0.08, 0.08), 0.64, 0.33, 0.46);
      s.solid(6.7, 0, -0.9, 2.2, 1.1, 0.6, { surface: 'wood', tag: 'crate' });
      for (let i = 0; i < 3; i++) bananas(f, 4.2 + i * 0.7, h - 0.05, 0.6, 1.1, rng, 0.35);
      s.lamp(-6, 2.5, 0, 13, 0xffc27a, 1.4);
      s.lamp(7, 2.5, 0, 13, 0xffc27a, 1.4);
      for (const x of [-6, 7]) bulb(s, f, x, 2.6, 0, 0.14, 1.8);
    });
    // Freight on the open half; the lane under the gangway stays clear.
    luggage(f, -12.4, T, z1 - 1.8, rng, 6);
    s.solid(-12.4, T, z1 - 1.8, 1.7, 0.5, 1.3, { surface: 'wood', tag: 'luggage' });
    for (let i = 0; i < 5; i++) drum(f, -20 + (i % 3) * 0.68, T, z1 - 1.2 - Math.floor(i / 3) * 0.68, [C.blue, C.red, C.blue, C.gold, C.red][i]);
    s.solid(-19.3, T, z1 - 1.5, 2.1, 1, 1.5, { surface: 'metal', tag: 'drums' });
    for (let i = 0; i < 4; i++) coolbox(f, -28 + (i % 2) * 0.85, T + Math.floor(i / 2) * 0.47, z1 - 1.3, rng.range(-0.1, 0.1), 1.1);
    s.solid(-27.6, T, z1 - 1.3, 1.8, 0.9, 0.7, { surface: 'wood', tag: 'coolbox' });
    sackPile(f, -36, T, z1 - 1.6, 4, 2, 2, rng);
    s.solid(-36, T, z1 - 1.6, 2.5, 0.55, 1.9, { surface: 'dirt', tag: 'sacks' });
    for (const x of [-46, -24, -8, 11, 48]) lampPost(s, x, z1 - 0.75, { y: T, arms: 1, h: 3.4, power: 1.35, radius: 13, color: 0x1f3f6a });
  });
}

/** Boarding planks from the dock to each boat; x in local coordinates. */
export function boardingPlank(s: Site, fr: PortFrame, x: number) {
  const b = s.main, y0 = fr.water + DOCK.top + 0.26, y1 = fr.water + 1.34;
  panel(b, 'woodPlank', [[x - 0.45, y0, DOCK.z0 + 0.5], [x + 0.45, y0, DOCK.z0 + 0.5], [x + 0.45, y1, DOCK.z0 - 1], [x - 0.45, y1, DOCK.z0 - 1]], 0.07, { color: 0xe6d2b0 });
  for (let i = 0; i < 4; i++) b.box('woodPlank', x, y0 + 0.01 + ((y1 - y0) * (i + 0.5)) / 4, DOCK.z0 + 0.32 - i * 0.36, 0.84, 0.03, 0.05, { color: 0x8a7050 });
}

/** Mooring rope between a bollard on the dock and a point on a boat (local coordinates). */
export function mooringRope(b: Batcher, a: V3, c: V3) {
  pipe(b, ROPE, Array.from({ length: 6 }, (_, i): V3 => { const t = i / 5; return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - 0.7 * t * (1 - t), a[2] + (c[2] - a[2]) * t]; }), 0.03, 4);
}

export function buildPort(s: Site, fr: PortFrame) {
  gate(s);
  terminal(s);
  tower(s);
  forecourt(s);
  gangway(s, fr);
  railingQuay(s, fr);
  dock(s, fr);
  // Compass rose of coloured stone at the end of the drive.
  const f = s.main;
  s.in(0, 0.012, -17.4, 0, () => {
    f.poly('concrete', ngon(40, 3.4), 0, { color: 0xf2e6cc });
    f.poly('concrete', ngon(40, 3.1), 0.008, { color: 0x2f5f9a });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, r = i % 2 ? 1.9 : 2.9, k = 0.42;
      for (const sd of [-1, 1]) f.triangle('concrete', ...((p: [V3, V3, V3]) => (sd > 0 ? p : [p[1], p[0], p[2]] as [V3, V3, V3]))([[0, 0.016, 0], [Math.cos(a + sd * k) * r * 0.3, 0.016, Math.sin(a + sd * k) * r * 0.3], [Math.cos(a) * r, 0.016, Math.sin(a) * r]] as [V3, V3, V3]), { color: sd > 0 ? 0xffc21c : 0xfff6e6 });
    }
  });
}
