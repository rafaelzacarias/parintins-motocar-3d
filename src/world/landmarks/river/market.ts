/**
 * Mercado Municipal: a rubber-boom market of three iron pavilions behind a brick street front. Local frame: origin in
 * the middle of the plot on the promenade paving, +z towards the avenue, -z towards the river.
 */
import { Rng } from '../../../core/rng';
import type { V3 } from '../../../gfx/batcher';
import { MARKET_FLOOR as F } from '../../terrain';
import {
  awning, bananas, bottles, bulb, bulbs, bunting, C, coolbox, crate, FISH, fish, fishCrate, fruitPile, HAMMOCKS, hammock, ice, priceTag, sack, sackPile, scale,
  stall, tinPlant, VIVID,
} from './goods';
import { arcature, archPath, ball, circlePath, column, ngon, type P2, panel, pipe, railing, shade, trim, wall } from './kit';
import type { Site } from './site';
import type { SignKey } from './signs';

const IRON = 0x14573f, CREAM = 0xf7ead0, RED = 0xb8322a, GOLD = 0xe3ac34, BRICK = 0xffe2cc, PALE = 0xfff3dc;
const Z0 = -6.6, Z1 = 18.4;
const BAY = (Z1 - Z0) / 6;

interface Pavilion {
  x: number;
  w: number;
  eave: number;
  ridge: number;
}
const WEST: Pavilion = { x: -19.75, w: 18.5, eave: 5.2, ridge: 10 };
const MID: Pavilion = { x: 0, w: 21, eave: 6.4, ridge: 12.4 };
const EAST: Pavilion = { x: 19.75, w: 18.5, eave: 5.2, ridge: 10 };

/** Quarter-round iron bracket with a ring, in the plane of the current frame. `sd` is the side it springs from. */
function bracket(s: Site, x: number, y: number, z: number, r: number, sd: number, color = IRON) {
  const b = s.fine;
  pipe(b, 'metalPaint', Array.from({ length: 6 }, (_, i): V3 => {
    const a = (i / 5) * (Math.PI / 2);
    return [x + sd * (r - Math.cos(a) * r), y - r + Math.sin(a) * r, z];
  }), 0.045, 4, { color });
  const k = r * 0.29;
  pipe(b, 'metalPaint', ngon(9, k).concat([[k, 0]]).map(([p, q]): V3 => [x + sd * k * 1.12 + p, y - k * 1.12 + q, z]), 0.028, 4, { color: GOLD });
}

/** Cast-iron column on a stone plinth. */
function castColumn(s: Site, x: number, z: number, h: number, r = 0.13) {
  const b = s.main;
  b.box('concrete', x, F, z, r * 4.2, 0.5, r * 4.2, { color: 0xd8cfbd });
  column(b, 'metalPaint', x, F + 0.5, z, r, h - 0.5, { color: IRON, cap: GOLD, seg: 8 });
  b.cyl('metalPaint', x, F + 1.5, z, r * 1.25, r * 1.25, 0.09, 8, { color: GOLD });
  s.post(x, F, z, r * 2, h, { surface: 'metal' });
}

/** Sloping slats filling x0..x1 between two heights given as functions of y. */
function louvres(s: Site, y0: number, y1: number, z: number, span: (y: number) => [number, number] | null, color = CREAM, step = 0.24) {
  for (let y = y0; y < y1; y += step) {
    const q = span(y + step * 0.5);
    if (!q || q[1] - q[0] < 0.12) continue;
    const [a, c] = q;
    s.main.quad('metalPaint', [a, y, z + 0.09], [c, y, z + 0.09], [c, y + step * 0.95, z - 0.05], [a, y + step * 0.95, z - 0.05], { color });
    s.main.quad('metalPaint', [c, y, z + 0.08], [a, y, z + 0.08], [a, y + step * 0.95, z - 0.06], [c, y + step * 0.95, z - 0.06], { color: shade(color, 0.8) });
  }
}

/** Iron end of a pavilion: fanlight of coloured glass in a great arch, louvred spandrels, open entrance. Faces +z. */
function ironFront(s: Site, p: Pavilion, z: number, flip: boolean, entry = 4.6) {
  const b = s.main;
  s.in(p.x, 0, z, flip ? Math.PI : 0, () => {
    const h = p.w / 2, slope = (p.ridge - p.eave) / h, y0 = p.eave - 1.15;
    // Largest arch that stays under the rakes, moulding included.
    const R = (p.ridge - y0 - 0.16) / Math.hypot(1, slope) - 0.78;
    const gable = (y: number) => (y <= p.eave ? h : (p.ridge - y) / slope) - 0.1;
    // Louvres between the arch and the gable.
    for (const sd of [-1, 1]) louvres(s, y0 + 0.2, p.ridge - 0.5, 0, (y) => {
      const dy = y - y0, a = dy < R + 0.35 ? Math.sqrt(Math.max(0, (R + 0.35) ** 2 - dy * dy)) : 0.04;
      return gable(y) > a ? (sd > 0 ? [a, gable(y)] : [-gable(y), -a]) : null;
    });
    s.signs.quad(b, 'fan', 0, y0 + 0.16, 0.03, R * 2, R);
    s.signs.quad(b, 'fan', 0, y0 + 0.16, -0.03, -R * 2, R);
    const arch = archPath(R * 2, 0, 22, 0, y0 + 0.16);
    trim(b, 'metalPaint', arch, 0.36, 0.3, { color: IRON, z: -0.12 });
    trim(b, 'metalPaint', archPath(R * 2 + 0.72, 0, 22, 0, y0 + 0.16), 0.1, 0.36, { color: GOLD, z: -0.12 });
    for (let i = 1; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      b.tube('metalPaint', [Math.cos(a) * R * 0.15, y0 + 0.16 + Math.sin(a) * R * 0.15, 0.06], [Math.cos(a) * R, y0 + 0.16 + Math.sin(a) * R, 0.06], 0.045, 5, { color: CREAM });
    }
    // Transom, rosettes, name band.
    b.box('metalPaint', 0, y0 - 0.2, 0, p.w, 0.36, 0.34, { color: IRON, bottom: true });
    b.box('metalPaint', 0, y0 - 0.05, 0, p.w + 0.04, 0.07, 0.4, { color: GOLD, bottom: true });
    arcature(s.fine, 'metalPaint', -h + 0.2, h - 0.2, y0 - 0.52, Math.round(p.w / 0.5), { h: 0.32, depth: 0.04, color: CREAM, seg: 3, z: 0.05, back: true });
    // Rakes with lace and a finial.
    const over = 0.55;
    for (const [k, w, d, col, zz] of [[-0.3, 0.3, 0.16, IRON, 0.1], [0.02, 0.1, 0.42, RED, -0.1]] as const)
      trim(b, 'metalPaint', [[-h - over, p.eave - slope * over + k], [0, p.ridge + k], [h + over, p.eave - slope * over + k]], w, d, { color: col, z: zz });
    const n = Math.round(h / 0.42);
    arcature(s.fine, 'metalPaint', -h - over, 0, p.eave - slope * over - 0.62, n, { h: 0.34, depth: 0.03, slope, color: CREAM, seg: 3, z: 0.2, back: true });
    arcature(s.fine, 'metalPaint', 0, h + over, p.ridge - 0.62, n, { h: 0.34, depth: 0.03, slope: -slope, color: CREAM, seg: 3, z: 0.2, back: true });
    b.lathe('metalPaint', 0, p.ridge + 0.1, 0.1, [[0.12, 0], [0.12, 0.25], [0.2, 0.32], [0.08, 0.42], [0.18, 0.62], [0.1, 0.86], [0.02, 1.3], [0, 1.5]], 8, { color: GOLD });
    trim(b, 'metalPaint', circlePath(0.32, 14, 0, p.ridge - 0.86).reverse(), 0.1, 0.1, { color: GOLD, closed: true, z: 0.1 });

    // Corner columns and entrance jambs carry the transom on brackets.
    const jamb = entry / 2;
    for (const sd of [-1, 1]) {
      castColumn(s, sd * jamb, 0, y0 - F - 0.2);
      bracket(s, sd * (jamb - 0.12), y0 - 0.2, 0, 1.05, -sd);
      bracket(s, sd * (jamb + 0.12), y0 - 0.2, 0, 0.8, sd);
      bracket(s, sd * (h - 0.14), y0 - 0.2, 0, 0.8, -sd);
      // Low brick wall, coping, iron grille.
      const x0 = jamb + 0.28, x1 = h - 0.28, c = (sd * (x0 + x1)) / 2, w = x1 - x0;
      b.box('brick', c, F, 0, w, 1.05, 0.32, { color: BRICK });
      b.box('plaster', c, F + 1.05, 0, w, 0.12, 0.44, { color: PALE, bottom: true });
      b.box('plaster', c, F, 0, w + 0.02, 0.18, 0.38, { color: PALE });
      s.solid(c, F, 0, w, 1.2, 0.36);
      const bars = Math.round(w / 0.24);
      for (let i = 1; i < bars; i++) s.fine.tube('metalPaint', [c - w / 2 + (i * w) / bars, F + 1.17, 0], [c - w / 2 + (i * w) / bars, F + 2.05 + (i % 2) * 0.16, 0], 0.016, 3, { color: IRON });
      b.tube('metalPaint', [c - w / 2, F + 1.95, 0], [c + w / 2, F + 1.95, 0], 0.024, 4, { color: IRON });
    }
  });
}

/** Long outer side of a wing: columns, low wall, grille, louvre band under the eaves. */
function flank(s: Site, sd: number) {
  const b = s.main, x = sd * (EAST.x + EAST.w / 2), h = EAST.eave;
  for (let i = 0; i <= 6; i++) castColumn(s, x, Z0 + i * BAY, h - F - 0.2);
  s.in(x, 0, (Z0 + Z1) / 2, (sd * Math.PI) / 2, () => {
    const L = Z1 - Z0;
    b.box('metalPaint', 0, h - 0.24, 0, L, 0.3, 0.26, { color: IRON, bottom: true });
    for (let i = 0; i < 6; i++) {
      const c = -L / 2 + (i + 0.5) * BAY, w = BAY - 0.56;
      b.box('brick', c, F, 0, w, 1.05, 0.32, { color: BRICK });
      b.box('plaster', c, F + 1.05, 0, w, 0.12, 0.44, { color: PALE, bottom: true });
      louvres(s, h - 1.4, h - 0.3, 0, () => [c - w / 2 - 0.1, c + w / 2 + 0.1]);
      b.box('metalPaint', c, h - 1.5, 0, BAY, 0.1, 0.16, { color: IRON, bottom: true });
      for (const q of [-1, 1]) bracket(s, c + q * (BAY / 2 - 0.13), h - 1.5, 0, 0.8, -q);
      for (let k = 1; k < 12; k++) s.fine.tube('metalPaint', [c - w / 2 + (k * w) / 12, F + 1.17, 0], [c - w / 2 + (k * w) / 12, F + 2.05 + (k % 2) * 0.16, 0], 0.016, 3, { color: IRON });
      b.tube('metalPaint', [c - w / 2, F + 1.95, 0], [c + w / 2, F + 1.95, 0], 0.024, 4, { color: IRON });
    }
    s.solid(0, F, 0, L, 1.2, 0.36);
    arcature(s.fine, 'metalPaint', -L / 2, L / 2, h - 0.42, 56, { h: 0.3, depth: 0.03, color: CREAM, seg: 3, z: 0.52, back: true });
  });
}

/** Zinc roof with a louvred lantern along the ridge, plus the trusses seen from inside. */
function roof(s: Site, p: Pavilion, tint: number) {
  const b = s.main, L = Z1 - Z0 - 0.3, zc = (Z0 + Z1) / 2;
  const slope = (p.ridge - p.eave) / (p.w / 2);
  b.gable('zinc', p.x, p.eave + 0.05, zc, p.w - 0.3, p.ridge - p.eave - 0.1, L, { alongZ: true, over: 0.42, color: tint, thick: 0.09 });
  const lw = 3.1, ly = p.ridge - (slope * lw) / 2, ll = L - 4.6;
  for (const sd of [-1, 1]) s.in(p.x + (sd * lw) / 2, 0, zc, (sd * Math.PI) / 2, () => {
    louvres(s, ly - 0.1, ly + 1.15, 0, () => [-ll / 2, ll / 2], CREAM, 0.27);
    for (let i = 0; i <= 5; i++) b.box('metalPaint', -ll / 2 + (i * ll) / 5, ly - 0.1, 0.02, 0.14, 1.32, 0.2, { color: IRON });
  });
  for (const f of [-1, 1]) s.in(p.x, 0, zc + (f * ll) / 2, f > 0 ? 0 : Math.PI, () => {
    wall(b, 'metalPaint', [[-lw / 2, ly - 0.2], [lw / 2, ly - 0.2], [lw / 2, ly + 1.2], [0, ly + 2.2], [-lw / 2, ly + 1.2]], [], { color: CREAM, depth: 0 });
    trim(b, 'metalPaint', circlePath(0.36, 12, 0, ly + 1.1).reverse(), 0.1, 0.06, { color: IRON, closed: true });
  });
  b.gable('zinc', p.x, ly + 1.2, zc, lw, 1.05, ll, { alongZ: true, over: 0.38, color: tint, thick: 0.07 });
  b.tube('metalPaint', [p.x, ly + 2.3, zc - ll / 2 - 0.4], [p.x, ly + 2.3, zc + ll / 2 + 0.4], 0.09, 5, { color: RED });
  for (let i = 1; i < 6; i++) {
    const z = Z0 + i * BAY, h = p.w / 2, y = p.eave - 0.05;
    const t = (a: V3, c: V3, r = 0.045) => b.tube('metalPaint', a, c, r, 4, { color: IRON });
    t([p.x - h, y, z], [p.x + h, y, z], 0.05);
    for (const sd of [-1, 1]) {
      t([p.x + sd * h, y, z], [p.x, p.ridge - 0.2, z], 0.06);
      t([p.x + (sd * h) / 2, y, z], [p.x + (sd * h) / 2, (y + p.ridge - 0.2) / 2, z]);
      t([p.x + (sd * h) / 2, (y + p.ridge - 0.2) / 2, z], [p.x, y, z]);
    }
    t([p.x, y, z], [p.x, p.ridge - 0.2, z]);
  }
}

/** Brick-and-plaster street front of the middle pavilion, with the great fanlight and the name. */
function streetFront(s: Site) {
  const b = s.main;
  s.in(0, 0, Z1 + 0.25, 0, () => {
    const h = 10.7, eave = 8, R = 3.5, ry = 8.05;
    const door: P2[] = archPath(5.4, 3.5, 18, 0, 0, 2.5), side = (x: number) => archPath(3, 3.1, 12, x, 0);
    const xs = [-7, 7];
    // Curvilinear pediment.
    const crown: P2[] = [[h, eave], [h - 1.2, eave + 0.2], [h - 2.2, eave + 1.2], [h - 3.7, eave + 1.7], [h - 4.9, eave + 2.9], [4.2, 12.2], [2.4, 13], [0, 13.3]];
    const top: P2[] = [...crown, ...crown.slice(0, -1).reverse().map(([x, y]): P2 => [-x, y])];
    wall(b, 'brick', [[-h, 0], [h, 0], ...top], [door, ...xs.map(side), archPath(R * 2, 0, 24, 0, ry)], { color: BRICK, depth: 0.55, reveal: 'plaster', revealColor: PALE });
    b.push(0, 0, -0.55, Math.PI);
    wall(b, 'plaster', [[-h, 0], [h, 0], ...top], [door, ...xs.map(side), archPath(R * 2, 0, 24, 0, ry)].map((o) => o.map(([x, y]): P2 => [-x, y])), { color: 0xf3e2c0, depth: 0 });
    b.pop();
    trim(b, 'plaster', [...top].reverse(), 0.26, 0.95, { color: PALE, z: -0.75 });
    trim(b, 'plaster', [...top], 0.3, 0.12, { color: PALE });

    s.signs.quad(b, 'fan', 0, ry, -0.2, R * 2, R);
    trim(b, 'plaster', archPath(R * 2, 0, 24, 0, ry), 0.42, 0.2, { color: PALE });
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI;
      b.push(Math.cos(a) * (R + 0.42), ry + Math.sin(a) * (R + 0.42), 0.16, 0, 0, a - Math.PI / 2);
      b.box('plaster', 0, 0, 0, 0.3, i === 6 ? 0.62 : 0.34, 0.2, { color: i % 2 ? PALE : 0xf0c890, bottom: true });
      b.pop();
    }
    b.box('plaster', 0, ry - 0.34, 0.14, R * 2 + 1.6, 0.34, 0.42, { color: PALE, bottom: true });
    // Name board carried in front of the pilasters.
    b.box('plaster', 0, 6.3, 0.2, 12.1, 1.36, 0.42, { color: 0xe6dbc4, bottom: true });
    s.signs.quad(b, 'mercado', 0, 6.4, 0.43, 11.6, 1.18);
    trim(b, 'plaster', [[-5.85, 6.38], [5.85, 6.38], [5.85, 7.6], [-5.85, 7.6]].reverse() as P2[], 0.16, 0.12, { color: PALE, closed: true, z: 0.38 });
    b.box('plaster', 0, 12.12, 0.06, 1.5, 0.66, 0.16, { color: PALE, bottom: true });
    s.signs.quad(b, 'data', 0, 12.17, 0.15, 1.24, 0.56);

    trim(b, 'plaster', door, 0.4, 0.22, { color: PALE });
    b.box('plaster', 0, 5.86, 0.2, 0.62, 0.66, 0.42, { color: PALE, bottom: true });
    for (const x of xs) {
      trim(b, 'plaster', side(x), 0.34, 0.2, { color: PALE });
      b.box('plaster', x, 4.48, 0.16, 0.5, 0.55, 0.34, { color: PALE, bottom: true });
      // Oval medallion with a fish.
      trim(b, 'plaster', ngon(20, 0.78, 0, 0.56).map(([p, q]): P2 => [x + p, 7 + q]).reverse(), 0.16, 0.14, { color: PALE, closed: true });
      b.push(x, 7, 0.02, 0, Math.PI / 2);
      b.cyl('metalPaint', 0, 0, 0, 0.7, 0.7, 0.03, 18, { color: 0x1f6a8a });
      fish(b, 0.05, 0.03, 0, 1.05, 0, GOLD, 0xffe49a, GOLD, 1.3);
      b.pop();
      // Iron gates folded back.
      for (const q of [-1, 1]) for (let i = 0; i < 4; i++) b.tube('metalPaint', [x + q * 1.42, 0.2, 0.1 + i * 0.2], [x + q * 1.42, 3.2 - i * 0.1, 0.1 + i * 0.2], 0.022, 4, { color: IRON });
    }
    for (const x of [-10.2, -4.1, 4.1, 10.2]) {
      b.box('plaster', x, 0, 0.16, 1, 0.85, 0.42, { color: 0xe6dbc4 });
      b.box('brick', x, 0.85, 0.12, 0.78, eave - 1.3, 0.26, { color: shade(BRICK, 0.93) });
      for (let i = 0; i < 4; i++) b.box('plaster', x, 1.4 + i * 1.45, 0.15, 0.82, 0.3, 0.3, { color: PALE, bottom: true });
      b.box('plaster', x, eave - 0.48, 0.2, 1.04, 0.4, 0.46, { color: PALE, bottom: true });
    }
    b.box('plaster', 0, 5.98, 0.1, 2 * h - 0.1, 0.2, 0.26, { color: PALE, bottom: true });
    // Pineapple finials on the shoulders, flagpoles, city crest.
    for (const [x, y] of [[10.2, eave + 0.3], [-10.2, eave + 0.3], [7, 9.96], [-7, 9.96], [0, 13.5]]) {
      b.box('plaster', x, y, -0.25, 0.6, 0.35, 0.6, { color: PALE });
      b.lathe('plaster', x, y + 0.35, -0.25, [[0.16, 0], [0.1, 0.12], [0.3, 0.34], [0.33, 0.62], [0.2, 0.95], [0.05, 1.1], [0, 1.12]], 10, { color: 0xf2dcae });
    }
    for (const [x, c1, c2] of [[-3.4, C.red, C.white], [3.4, C.blue, C.white]]) {
      b.tube('metalPaint', [x, 11.6, 0.1], [x, 16.4, 0.5], 0.04, 5, { color: 0xe8e8e8 });
      for (const [k, c] of [[0, c1], [1, c2], [2, c1]]) b.quad('flag', [x, 15.1 + k * 0.4, 0.42], [x, 15.5 + k * 0.4, 0.45], [x + 1.9, 15.5 + k * 0.4, 0.55], [x + 1.9, 15.1 + k * 0.4, 0.52], { color: c, uv: [k * 0.4, 0, k * 0.4 + 0.4, 1] });
    }
    s.solid(-4.1, 0, -0.2, 2.8, 7, 0.9);
    s.solid(4.1, 0, -0.2, 2.8, 7, 0.9);
    s.solid(-9.6, 0, -0.2, 2.2, 7, 0.9);
    s.solid(9.6, 0, -0.2, 2.2, 7, 0.9);
    // Carry the wheels over the front lip of the raised market floor.
    const ramp: [V3, V3, V3, V3] = [[-10.6, 0.01, 2.4], [10.6, 0.01, 2.4], [10.6, F + 0.005, 0.3], [-10.6, F + 0.005, 0.3]];
    panel(b, 'concrete', ramp, 0.06, { color: 0xcfc6b4 });
    s.mesh(ramp.flat(), [0, 1, 2, 0, 2, 3], { surface: 'concrete', tag: 'marketRamp' });
  });
}

/** Tiled island with goods on top, long axis along z. */
function counter(s: Site, x: number, z: number, w: number, len: number, trimColor: number) {
  const b = s.main;
  b.box('tileWall', x, F, z, w, 0.82, len, { color: 0xffffff });
  b.box('tileWall', x, F + 0.5, z, w + 0.02, 0.12, len + 0.02, { color: trimColor });
  b.box('concrete', x, F + 0.82, z, w + 0.14, 0.07, len + 0.14, { color: 0xe9e6de, bottom: true });
  s.solid(x, F, z, w + 0.1, 1.1, len + 0.1, { tag: 'counter' });
}

function interior(s: Site) {
  const f = s.fine, rng = new Rng(4711);
  // West hall: fish.
  for (const [x, n] of [[-24.4, 5], [-15.2, 5]]) for (let i = 0; i < 2; i++) {
    const z = 10.6 - i * 9.6;
    counter(s, x, z, 1.5, 6.4, 0x2a86c8);
    const T = F + 0.9;
    ice(f, x, T + 0.04, z, 1.36, 6.2, rng);
    for (let k = 0; k < n * 2; k++) {
      const kind = (k + i) % 5 === 3 ? 3 : [0, 1, 2, 4][(k + i * 2) % 4], q = FISH[kind];
      fish(f, x + (kind === 3 ? 0 : (k % 2 ? 0.34 : -0.34)), T + 0.07, z - 2.8 + (k + 0.5) * (5.6 / (n * 2)), q[3], rng.range(-0.25, 0.25) + (k % 2 ? 0 : Math.PI), q[0], q[1], q[2], q[4]);
    }
    scale(f, x, T + 0.03, z + 3, Math.PI / 2);
    (['tambaqui', 'jaraqui', 'pirarucu'] as SignKey[]).forEach((t, k) => priceTag(s, t, x + 0.5, T + 0.2, z - 2 + k * 2, 0, 0.42));
  }
  // Middle hall: fruit under iron rails hung with banana stems.
  for (const x of [-5.9, 5.9]) {
    counter(s, x, 9.4, 2, 8, 0xd8503a);
    const T = F + 0.89;
    const kinds = ['laranja', 'manga', 'limao', 'tomate'] as const;
    kinds.forEach((k, i) => {
      fruitPile(f, x + (i % 2 ? 0.45 : -0.45), T, 12.4 - i * 1.9, 0.88, 0.82, k, rng, 3);
      crate(f, x + (i % 2 ? -0.55 : 0.55), T, 12.3 - i * 1.9, rng.range(-0.1, 0.1), 0.7, 0.26, 0.5);
      fruitPile(f, x + (i % 2 ? -0.55 : 0.55), T + 0.14, 12.3 - i * 1.9, 0.6, 0.4, kinds[(i + 2) % 4], rng, 2);
    });
    f.tube('metalPaint', [x, F + 3.05, 5.4], [x, F + 3.05, 13.6], 0.035, 5, { color: IRON });
    for (const z of [5.4, 13.6]) f.tube('metalPaint', [x, F, z], [x, MID.eave - 0.1, z], 0.035, 5, { color: IRON });
    for (let i = 0; i < 5; i++) bananas(f, x + rng.range(-0.05, 0.05), F + 3, 6.2 + i * 1.65, rng.range(0.85, 1.15), rng, i % 2 ? 0.95 : 0.55);
    priceTag(s, 'banana', x - Math.sign(x) * 1.05, T + 0.2, 10.4, 0, 0.42);
    priceTag(s, 'cupuacu', x - Math.sign(x) * 1.05, T + 0.2, 7.4, 0, 0.42);
  }
  // Painted booths line the arcades.
  const booth = (x: number, z: number, sd: number, col: number, second: number) => s.in(x, F, z, (sd * Math.PI) / 2, () => {
    f.box('woodPainted', 0, 0, -0.45, 2.7, 2.35, 0.1, { color: col });
    for (const q of [-1.3, 1.3]) f.box('woodPainted', q, 0, 0, 0.1, 2.35, 1, { color: col });
    f.box('woodPainted', 0, 0, 0.42, 2.6, 0.95, 0.08, { color: second });
    f.box('woodPlank', 0, 0.95, 0.4, 2.8, 0.06, 0.42, { color: C.wood, bottom: true });
    f.box('woodPlank', 0, 1.5, -0.26, 2.5, 0.04, 0.32, { color: C.wood, bottom: true });
    bottles(f, -0.55, 1.54, -0.26, 9, 0.13, rng);
    for (let i = 0; i < 5; i++) f.cyl('metalPaint', 0.32 + i * 0.2, 1.54, -0.26, 0.08, 0.08, 0.2, 7, { color: rng.pick(VIVID) });
    for (let i = 0; i < 4; i++) sack(f, -0.95 + i * 0.55, 1.01, 0.4, 0.17, rng.pick([0xf0cf6a, 0x4a2438, 0x8a4a2a, 0xc83a2a]), rng);
    awning(f, 0, 2.62, -0.3, 2.9, 1.15, 0.3, col, C.white);
    s.solid(0, 0, 0, 2.7, 2.3, 1, { surface: 'wood', tag: 'booth' });
  });
  [[C.teal, C.gold], [C.red, C.white], [C.blue, C.sky]].forEach(([c1, c2], i) => {
    booth(-9.3, 1.9 - i * 3.1, 1, c1, c2);
    booth(9.3, 1.9 - i * 3.1, -1, [C.orange, C.forest, C.pink][i], [C.white, C.gold, C.white][i]);
  });
  // Island of loose sacks and baskets under the first lamp.
  for (let i = 0; i < 7; i++) sack(f, Math.cos(i * 0.9) * (i ? 0.95 : 0), F, -1.6 + Math.sin(i * 0.9) * (i ? 0.95 : 0), 0.4, [0xf0cf6a, 0xe6b84a, 0x4a2438, 0xf3e4b4, 0x8a4a2a][i % 5], rng);
  s.post(0, F, -1.6, 1.35, 0.9, { surface: 'dirt', tag: 'sacks' });

  // East hall: flour, pepper, hammocks.
  counter(s, 15.2, 9.6, 1.4, 7.4, 0xe0a020);
  for (let r = 0; r < 3; r++) bottles(f, 14.8 + r * 0.38, F + 0.89, 9.6, 24, 0.28, rng, true);
  priceTag(s, 'pimenta', 15.9, F + 1.15, 11.8, 0, 0.42);
  priceTag(s, 'tucupi', 15.9, F + 1.15, 8.6, 0, 0.42);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) sack(f, 22.6 + i * 1.02, F, 13.6 - j * 1.05, 0.42, [0xf0cf6a, 0xe6b84a, 0xf3e4b4, 0x4a2438, 0x8a4a2a][(i + j * 2) % 5], rng);
  s.solid(23.6, F, 12, 3.2, 0.9, 4.4, { surface: 'dirt', tag: 'sacks' });
  priceTag(s, 'farinha', 22.4, F + 1.05, 14.1, 0, 0.44);
  sackPile(f, 25.6, F, 3, 3, 4, 3, rng);
  s.solid(25.6, F, 3, 2, 0.8, 3.8, { surface: 'dirt', tag: 'sacks' });
  for (let i = 0; i < 6; i++) hammock(f, [13.2, F + 2.9, 3.4 - i * 0.5], [18, F + 2.9, 3.4 - i * 0.5], 1.05, 0.5, HAMMOCKS[i % HAMMOCKS.length]);
  for (const x of [13.2, 18]) f.tube('metalPaint', [x, F + 2.9, 3.8], [x, F + 2.9, 0.6], 0.03, 4, { color: IRON });
  // Enamel pendant lamps.
  for (const p of [WEST, MID, EAST]) for (const z of [2, 11]) {
    const y = p.eave - 1.1;
    f.tube('metalPaint', [p.x, y + 0.3, z], [p.x, p.ridge - 0.3, z], 0.015, 3, { color: C.black });
    f.lathe('metalPaint', p.x, y, z, [[0.42, 0], [0.38, 0.08], [0.1, 0.24], [0.05, 0.36]], 12, { color: IRON });
    f.lathe('metalPaint', p.x, y, z, [[0.1, 0.22], [0.37, 0.07], [0.41, 0]], 12, { color: 0xfff6e0 });
    bulb(s, f, p.x, y + 0.03, z, 0.13, 2.2);
    s.lamp(p.x, y - 0.2, z, 11.5, 0xffc784, 1.7);
  }
}

function outside(s: Site) {
  const f = s.fine, rng = new Rng(88);
  const z = 21.7;
  stall(s, -26.4, z, 0, 3.6, 1.7, C.blue, C.white, (b, T) => {
    fishCrate(b, -1.15, T, 0.05, 0.03, 1, rng, 0x2f86d0);
    fishCrate(b, 0, T, 0.05, -0.05, 0, rng, 0xf0a020);
    fishCrate(b, 1.15, T, 0.05, 0.02, 2, rng, 0xd23a2a);
    scale(b, 0.55, T, -0.5);
  });
  stall(s, -14.2, z, 0, 3.6, 1.7, C.red, C.white, (b, T) => {
    fruitPile(b, -1.15, T, 0.05, 0.92, 0.8, 'laranja', rng, 3);
    fruitPile(b, -0.05, T, 0.05, 0.98, 0.8, 'cupuacu', rng, 3);
    fruitPile(b, 1.15, T, 0.05, 0.92, 0.8, 'tomate', rng, 3);
    for (let i = 0; i < 3; i++) bananas(b, -1.2 + i * 1.2, 2.35, -0.45, 0.75, rng, 0.9);
  });
  stall(s, 14.2, z, 0, 3.6, 1.7, C.gold, 0xd8502a, (b, T) => {
    for (let i = 0; i < 4; i++) bottles(b, -0.75, T + i * 0.001, 0.38 - i * 0.24, 9, 0.17, rng);
    fruitPile(b, 1, T, 0.05, 1.1, 0.8, 'manga', rng, 3);
  });
  stall(s, 26.4, z, 0, 3.6, 1.7, C.forest, C.white, (b, T) => {
    fruitPile(b, -1.05, T, 0.05, 1.05, 0.85, 'graviola', rng, 3);
    fruitPile(b, 0.6, T, 0.05, 1.7, 0.9, 'melancia', rng, 2);
  });
  priceTag(s, 'jaraqui', -27.5, 1.25, z + 0.62, 0, 0.46);
  priceTag(s, 'tambaqui', -26.4, 1.25, z + 0.62, 0, 0.46);
  priceTag(s, 'cupuacu', -14.2, 1.3, z + 0.62, 0, 0.46);
  priceTag(s, 'pimenta', 13.4, 1.25, z + 0.62, 0, 0.46);
  // Overflow on the pavement beside the stalls.
  for (const [x, zz, k] of [[-22.9, 22.1, 0], [-22.9, 21.3, 4], [-29.2, 22, 2]] as const) fishCrate(f, x, 0, zz, rng.range(-0.1, 0.1), k, rng, rng.pick([0x2f86d0, 0xd23a2a, 0x2f9a5a]));
  s.solid(-22.9, 0, 21.7, 1, 0.45, 1.6, { surface: 'wood', tag: 'crate' });
  for (const [x, zz, r] of [[-10.6, 21.3, 0.2], [-10.7, 22, -0.1], [23, 21.4, 0.1]]) {
    crate(f, x, 0, zz, r);
    fruitPile(f, x, 0.18, zz, 0.52, 0.36, rng.pick(['laranja', 'limao', 'manga'] as const), rng, 2);
  }
  crate(f, -10.6, 0.36, 21.35, 0.35);
  for (let i = 0; i < 3; i++) sack(f, 10.4 + (i % 2) * 0.7, 0, 21 + i * 0.62, 0.36, [0xf0cf6a, 0x4a2438, 0xf3e4b4][i], rng);
  coolbox(f, -29.6, 0, 20.9, 0.2, 1.1);
  coolbox(f, -29.5, 0.47, 20.95, 0.05, 0.95);
  // Awnings on the iron fronts, flags over the forecourt, plants on the coping.
  for (const [x, a, c] of [[-26, C.red, C.white], [-13.5, C.forest, C.white], [13.5, C.blue, C.white], [26, C.gold, C.white]]) awning(f, x, 3.35, Z1 + 0.15, 4.6, 1.5, 0.55, a, c);
  for (const sd of [-1, 1]) {
    const pole: V3 = [sd * 30, 0, 24.9];
    f.tube('metalPaint', pole, [pole[0], 6.6, pole[2]], 0.06, 6, { color: sd < 0 ? C.red : C.blue });
    ball(f, 'metalPaint', pole[0], 6.7, pole[2], 0.12, C.gold, 1);
    s.post(pole[0], 0, pole[2], 0.12, 5);
    bunting(f, [sd * 10.6, 8.6, Z1 + 0.6], [pole[0], 6.5, pole[2]], 1, [C.red, C.white, C.blue, C.gold]);
    bulbs(s, [sd * 9.6, 5.8, Z1 + 0.6], [pole[0], 5.6, pole[2]], 0.8, 1);
    s.lamp(sd * 19, 4.6, 22.6, 14, 0xffb866, 1.3);
    for (const x of [11.6, 15, 24.4, 27.6]) tinPlant(f, sd * x, F + 1.17, Z1, rng, 1.25);
  }
  s.lamp(0, 5.6, 22.4, 14, 0xffc784, 1.7);
}

/** River terrace: railing, gutting tables, timber stairs down to a raft for the fishing canoes. */
function quay(s: Site, edge: (x: number) => number) {
  const b = s.main, f = s.fine, rng = new Rng(77);
  const gap: [number, number] = [9.6, 12.8];
  const run = (x0: number, x1: number) => {
    const n = Math.max(1, Math.round((x1 - x0) / 4));
    const pts = Array.from({ length: n + 1 }, (_, i): V3 => {
      const x = x0 + ((x1 - x0) * i) / n;
      return [x, 0, edge(x) + 0.3];
    });
    railing(b, 'metalPaint', pts, { h: 1.02, color: IRON, top: GOLD, post: 2, gap: 0.33, r: 0.03 });
    for (let i = 0; i < n; i++) {
      const [p, q] = [pts[i], pts[i + 1]];
      s.solid((p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2, Math.hypot(q[0] - p[0], q[2] - p[2]), 1.4, 0.2, { rotY: Math.atan2(p[2] - q[2], q[0] - p[0]), surface: 'metal', tag: 'railing' });
    }
  };
  run(-30.2, gap[0]);
  run(gap[1], 30.2);
  const cx = (gap[0] + gap[1]) / 2, zt = edge(cx) + 0.1;
  // Stairs clear the revetment and land on the raft.
  const n = 32, rise = 6.62 / n, tread = 0.33;
  for (let i = 0; i < n; i++) b.box('woodPlank', cx, -rise * (i + 1) - 0.06, zt - (i + 0.5) * tread, 2.6, 0.07, tread + 0.05, { color: i % 2 ? 0xffffff : 0xe6dccb, bottom: true });
  const D = n * tread;
  for (const sd of [-1, 1]) {
    const x = cx + sd * 1.36;
    b.tube('woodPlank', [x, -0.15, zt + 0.1], [x, -6.75, zt - D], 0.11, 4);
    railing(b, 'metalPaint', [[x, 0, zt], [x, -6.62, zt - D]], { h: 0.95, color: CREAM, top: RED, post: 2.4, r: 0.032, mid: 1 });
    for (const t of [0.45, 0.78]) b.tube('woodPlank', [x, -6.62 * t - 0.2, zt - D * t], [x, -8.6, zt - D * t], 0.12, 6);
  }
  // Two chained bollards keep vehicles off the stairs.
  for (const x of [cx - 0.9, cx + 0.9]) {
    b.lathe('metalPaint', x, 0, zt + 0.55, [[0.16, 0], [0.16, 0.1], [0.1, 0.16], [0.1, 0.72], [0.15, 0.8], [0.1, 0.95], [0, 0.98]], 8, { color: x < cx ? C.red : C.blue });
    s.post(x, 0, zt + 0.55, 0.2, 1.2, { tag: 'bollard' });
  }
  // Raft on logs with fish boxes and a table.
  const rz = zt - D - 2.2, ry = -6.78;
  for (let i = 0; i < 6; i++) b.tube('woodPlank', [cx - 4.4, ry - 0.34, rz - 2.2 + i * 0.88], [cx + 4.4, ry - 0.34, rz - 2.2 + i * 0.88], 0.36, 7, { caps: true, color: 0xb79a78 });
  b.box('woodDeck', cx, ry - 0.06, rz, 8.4, 0.1, 4.9, { bottom: true });
  for (let i = 0; i < 4; i++) fishCrate(f, cx - 3 + i * 1.15, ry + 0.04, rz - 1.6 + (i % 2) * 0.2, rng.range(-0.2, 0.2), [1, 0, 2, 4][i], rng, rng.pick([0x2f86d0, 0xd23a2a, 0x2f9a5a]));
  coolbox(f, cx + 3.2, ry + 0.04, rz + 0.9, 0.3, 1.2);
  // Gutting tables with basins under a tarpaulin.
  for (const x of [-20, -13]) {
    f.box('woodPlank', x, 0.78, -10.6, 3.2, 0.06, 1, { color: 0xd9b88a, bottom: true });
    for (const i of [-1, 1]) for (const k of [-1, 1]) f.box('woodPlank', x + i * 1.45, 0, -10.6 + k * 0.4, 0.08, 0.78, 0.08, { color: C.darkWood });
    for (let i = 0; i < 4; i++) fish(f, x - 1.1 + i * 0.7, 0.86, -10.6 + rng.range(-0.2, 0.2), FISH[(i + 1) % 5][3] * 0.8, rng.range(-0.5, 0.5), FISH[(i + 1) % 5][0], FISH[(i + 1) % 5][1], FISH[(i + 1) % 5][2]);
    s.solid(x, 0, -10.6, 3.2, 0.95, 1, { surface: 'wood', tag: 'table' });
    for (const i of [-1.9, 1.9]) for (const k of [-1.3, 1.3]) f.tube('metalPaint', [x + i, 0, -10.6 + k], [x + i, 2.7, -10.6 + k], 0.03, 5, { color: 0xc8ccce });
    f.quad('fabric', [x - 2.1, 2.55, -9.1], [x + 2.1, 2.55, -9.1], [x + 2.1, 2.95, -10.6], [x - 2.1, 2.95, -10.6], { color: x < -15 ? 0x2a7fd0 : 0xf07a1a });
    f.quad('fabric', [x - 2.1, 2.95, -10.6], [x + 2.1, 2.95, -10.6], [x + 2.1, 2.5, -12.1], [x - 2.1, 2.5, -12.1], { color: x < -15 ? 0x2a7fd0 : 0xf07a1a });
  }
  for (let i = 0; i < 5; i++) crate(f, -4 + (i % 3) * 0.75, i > 2 ? 0.36 : 0, -10 - (i % 2) * 0.1, rng.range(-0.15, 0.15), 0.62, 0.34, 0.44, rng.pick([C.wood, 0xd8b48a, VIVID[4]]));
  s.solid(-3.2, 0, -10, 2.4, 0.7, 0.7, { surface: 'wood', tag: 'crate' });
  s.lamp(0, 4, -10, 13, 0xffc27a, 1.1);
}

/** `edge(x)` gives the local z of the quay for a local x. */
export function buildMarket(s: Site, edge: (x: number) => number) {
  const b = s.main;
  const w = EAST.x + EAST.w / 2 + 0.55, zc = (Z0 + Z1) / 2, d = Z1 - Z0 + 1.1;
  b.box('concrete', 0, -0.25, zc, w * 2, 0.25 + F - 0.012, d, { color: 0xd9d0be });
  b.poly('tileWall', [[-w + 0.35, Z0 - 0.2], [w - 0.35, Z0 - 0.2], [w - 0.35, Z1 + 0.2], [-w + 0.35, Z1 + 0.2]], F, { color: 0xe9d7bb, uvScale: 0.4 });
  s.solid(0, -0.3, zc, w * 2, 0.3 + F, d, { tag: 'floor' });

  roof(s, WEST, 0xe6ece8);
  roof(s, MID, 0xf2f4f0);
  roof(s, EAST, 0xe6ece8);
  for (const p of [WEST, EAST]) {
    ironFront(s, p, Z1, false);
    ironFront(s, p, Z0, true);
  }
  ironFront(s, MID, Z0, true, 5.6);
  streetFront(s);
  for (const sd of [-1, 1]) {
    flank(s, sd);
    // Arcade between the halls carries the valley gutter.
    const x = sd * (MID.w / 2);
    for (let i = 1; i < 6; i++) {
      const z = Z0 + i * BAY;
      castColumn(s, x, z, MID.eave - F - 0.25, 0.15);
    }
    s.in(x, 0, zc, Math.PI / 2, () => {
      const L = Z1 - Z0;
      b.box('metalPaint', 0, EAST.eave - 0.3, 0, L, 0.34, 0.3, { color: IRON, bottom: true });
      b.box('metalPaint', 0, MID.eave - 0.3, 0, L, 0.34, 0.3, { color: IRON, bottom: true });
      louvres(s, EAST.eave + 0.06, MID.eave - 0.3, 0, () => [-L / 2, L / 2]);
      for (let i = 0; i < 6; i++) for (const q of [-1, 1]) bracket(s, -L / 2 + (i + 0.5) * BAY + q * (BAY / 2 - 0.15), EAST.eave - 0.3, 0, 1, -q);
    });
  }
  interior(s);
  outside(s);
  quay(s, edge);
}
