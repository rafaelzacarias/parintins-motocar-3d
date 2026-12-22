/**
 * Catedral do Carmo: a brick-and-plaster neo-romanesque basilica facing Av. Amazonas, with a 41 m campanile that
 * works as the skyline landmark of the whole island. World axes, y measured from the plaza.
 */
import * as THREE from 'three';
import { TAU } from '../../../core/math';
import type { FrameCtx } from '../../../core/contracts';
import type { V3 } from '../../../gfx/batcher';
import { mat } from '../../../gfx/materials';
import { C } from './goods';
import { arcature, archPath, ball, circlePath, column, ngon, type P2, panel, pipe, pyramid, shade, trim, wall } from './kit';
import type { Site } from './site';
import type { SignKey } from './signs';

const BRICK = 0xffe6d2, PALE = 0xfff3dc, STONE = 0xe9e0cd, ROOF = 0xffe2cc, COPPER = 0x6fb8a0, GOLD = 0xe8b43a, DOOR = 0x5d3a22;
/** Church floor above the plaza: seven steps. */
export const FLOOR = 1.19;

const NAVE = { x: 7.5, z0: 118, z1: 150, eave: 15.4, ridge: 21.8 };
const AISLE = { x: 12.6, z0: 131.5, z1: 150, low: 8.6, high: 11.2 };
const ARM = { x: 18.6, z0: 121, z1: 131, eave: 14.4, ridge: 19.9 };
const FRONT = 150.8;
const TOWER = { x: -16.9, z: 147.4, w: 5.8 };

/** Arched stained-glass window with a plaster surround, centred at x on the current wall plane. */
function window_(s: Site, key: SignKey, x: number, y: number, w: number, h: number, sill = true) {
  const b = s.main;
  s.signs.quad(b, key, x, y, -0.34, w, h);
  trim(b, 'plaster', archPath(w, h - w / 2, 8, x, y), 0.2, 0.1, { color: PALE });
  if (sill) b.box('plaster', x, y - 0.2, 0.09, w + 0.62, 0.2, 0.3, { color: PALE, bottom: true });
}
const hole = (x: number, y: number, w: number, h: number, seg = 8): P2[] => archPath(w, h - w / 2, seg, x, y);

/** Horizontal plaster course around a rectangular shaft. */
const course = (s: Site, x: number, y: number, z: number, w: number, d: number, h: number, color = PALE) => s.main.box('plaster', x, y, z, w, h, d, { color, bottom: true });

function nave(s: Site) {
  const b = s.main;
  const len = NAVE.z1 - NAVE.z0;
  // Clerestory: paired windows over the aisles.
  for (const sd of [-1, 1]) {
    s.in(sd * NAVE.x, 0, (NAVE.z0 + NAVE.z1) / 2, (sd * Math.PI) / 2, () => {
      const holes: P2[][] = [], xs: number[] = [];
      for (let i = 0; i < 4; i++) {
        // Local x runs along -z on the east side and +z on the west side.
        const zc = 133.8 + i * 4.62, lx = -sd * (zc - 134);
        for (const q of [-0.72, 0.72]) {
          holes.push(hole(lx + q, 11.7, 0.95, 2.6));
          xs.push(lx + q);
        }
      }
      wall(b, 'brick', [[-len / 2, 8], [len / 2, 8], [len / 2, NAVE.eave], [-len / 2, NAVE.eave]], holes, { color: BRICK });
      xs.forEach((x, i) => window_(s, (['lancet0', 'lancet1', 'lancet2', 'lancet3'] as const)[(i + (sd > 0 ? 2 : 0)) % 4], x, 11.7, 0.95, 2.6, false));
      for (let i = 0; i < 5; i++) b.box('plaster', -sd * (131.5 + i * 4.62 - 134), 10.6, 0.1, 0.5, 4.2, 0.24, { color: PALE });
      arcature(b, 'plaster', -len / 2, len / 2, NAVE.eave - 0.75, 34, { color: PALE, depth: 0.22 });
      b.box('plaster', 0, NAVE.eave, 0.05, len, 0.28, 0.75, { color: PALE, bottom: true });
    });
  }
  b.gable('roofTile', 0, NAVE.eave + 0.28, (NAVE.z0 + NAVE.z1) / 2 - 0.3, NAVE.x * 2, NAVE.ridge - NAVE.eave, len - 0.6, { alongZ: true, over: 0.55, end: 'brick', endColor: BRICK, color: ROOF, thick: 0.16 });
  b.tube('roofTile', [0, NAVE.ridge + 0.24, NAVE.z0 - 0.2], [0, NAVE.ridge + 0.24, NAVE.z1], 0.17, 6, { color: 0xd8b8a0 });
  // North gable above the apse.
  s.in(0, 0, NAVE.z0, Math.PI, () => wall(b, 'brick', [[-NAVE.x, 0], [NAVE.x, 0], [NAVE.x, NAVE.eave + 0.2], [-NAVE.x, NAVE.eave + 0.2]], [], { color: BRICK, depth: 0 }));
}

function aisles(s: Site) {
  const b = s.main;
  for (const sd of [-1, 1]) {
    const len = AISLE.z1 - AISLE.z0;
    s.in(sd * AISLE.x, 0, (AISLE.z0 + AISLE.z1) / 2, (sd * Math.PI) / 2, () => {
      const holes: P2[][] = [], xs = [0, 1, 2, 3].map((i) => -sd * (i - 1.5) * 4.62);
      for (const x of xs) holes.push(hole(x, 2.9, 1.5, 4));
      wall(b, 'brick', [[-len / 2, 0], [len / 2, 0], [len / 2, AISLE.low], [-len / 2, AISLE.low]], holes, { color: BRICK });
      b.box('concrete', 0, 0, 0.08, len, FLOOR, 0.36, { color: STONE });
      b.box('plaster', 0, FLOOR, 0.05, len, 0.16, 0.3, { color: PALE });
      xs.forEach((x, i) => {
        window_(s, (['lancet2', 'lancet0', 'lancet3', 'lancet1'] as const)[i], x, 2.9, 1.5, 4);
        // Blind arch framing the bay.
        trim(b, 'brick', archPath(3.2, 5.3, 10, x, 1.4), 0.32, 0.14, { color: shade(BRICK, 0.86) });
      });
      arcature(b, 'plaster', -len / 2, len / 2, AISLE.low - 0.62, 22, { h: 0.6, color: PALE, depth: 0.2 });
      b.box('plaster', 0, AISLE.low - 0.04, 0.12, len + 0.2, 0.24, 0.62, { color: PALE, bottom: true });
      // Stepped buttresses with sloping caps.
      for (let i = 0; i < 5; i++) {
        const x = -sd * (i - 2) * 4.62;
        if (sd < 0 && i > 2) continue;
        b.box('brick', x, 0, 0.62, 0.95, 4.4, 1.24, { color: shade(BRICK, 0.94) });
        panel(b, 'plaster', [[x - 0.55, 4.4, 1.32], [x + 0.55, 4.4, 1.32], [x + 0.55, 5.05, 0.62], [x - 0.55, 5.05, 0.62]], 0.16, { color: PALE });
        b.box('brick', x, 4.4, 0.34, 0.8, 2.5, 0.68, { color: shade(BRICK, 0.94) });
        panel(b, 'plaster', [[x - 0.48, 6.9, 0.74], [x + 0.48, 6.9, 0.74], [x + 0.48, 7.6, 0], [x - 0.48, 7.6, 0]], 0.16, { color: PALE });
        s.solid(x, 0, 0.62, 0.95, 6, 1.3);
      }
    });
    // Lean-to roof.
    const xo = sd * (AISLE.x + 0.55), xi = sd * NAVE.x, yo = AISLE.low + 0.12, yi = AISLE.high;
    const p: [V3, V3, V3, V3] = sd > 0
      ? [[xo, yo, AISLE.z1 + 0.1], [xo, yo, AISLE.z0], [xi, yi, AISLE.z0], [xi, yi, AISLE.z1 + 0.1]]
      : [[xo, yo, AISLE.z0], [xo, yo, AISLE.z1 + 0.1], [xi, yi, AISLE.z1 + 0.1], [xi, yi, AISLE.z0]];
    panel(b, 'roofTile', p, 0.16, { color: ROOF });
    b.box('plaster', sd * (NAVE.x + 0.1), yi - 0.12, (AISLE.z0 + AISLE.z1) / 2, 0.34, 0.26, len, { color: PALE });
  }
  // Low sacristies fill the corners behind the transept.
  for (const sd of [-1, 1]) {
    const x0 = 7.4, x1 = 12.8, zf = 117.4;
    s.in(sd * 10.1, 0, zf, Math.PI, () => {
      const w = x1 - x0;
      wall(b, 'brick', [[-w / 2, 0], [w / 2, 0], [w / 2, 5.6], [-w / 2, 5.6]], [hole(0, 2.5, 1.2, 2.4)], { color: BRICK, depth: 0.35 });
      window_(s, sd > 0 ? 'lancet3' : 'lancet2', 0, 2.5, 1.2, 2.4);
      arcature(b, 'plaster', -w / 2, w / 2, 5.0, 7, { color: PALE, h: 0.6, depth: 0.18 });
      b.box('concrete', 0, 0, 0.06, w + 0.1, FLOOR, 0.3, { color: STONE });
    });
    s.in(sd * x1, 0, (zf + 121) / 2, (sd * Math.PI) / 2, () => {
      wall(b, 'brick', [[-1.8, 0], [1.8, 0], [1.8, 5.6], [-1.8, 5.6]], [], { color: BRICK, depth: 0 });
      b.box('concrete', 0, 0, 0.06, 3.6, FLOOR, 0.3, { color: STONE });
    });
    const o = 0.45, y0 = 5.6, y1 = 7.9;
    const p: [V3, V3, V3, V3] = [[sd * 10.1 + 3.1, y0, zf - o], [sd * 10.1 - 3.1, y0, zf - o], [sd * 10.1 - 3.1, y1, 121], [sd * 10.1 + 3.1, y1, 121]];
    panel(b, 'roofTile', p, 0.16, { color: ROOF });
    s.solid(sd * 10.1, 0, 119.2, 5.6, 6, 3.7);
  }
}

function transept(s: Site) {
  const b = s.main;
  const w = ARM.z1 - ARM.z0, zc = (ARM.z0 + ARM.z1) / 2;
  for (const sd of [-1, 1]) {
    s.in(sd * ARM.x, 0, zc, (sd * Math.PI) / 2, () => {
      const R = 1.95;
      wall(b, 'brick', [[-w / 2, 0], [w / 2, 0], [w / 2, ARM.eave + 0.4], [0, ARM.ridge + 0.75], [-w / 2, ARM.eave + 0.4]],
        [circlePath(R, 20, 0, 12.2), hole(0, FLOOR, 2.3, 4.4, 12), hole(-3, 3.4, 1.05, 4.2), hole(3, 3.4, 1.05, 4.2)], { color: BRICK, depth: 0.5 });
      s.signs.quad(b, 'rose', 0, 12.2 - R, -0.4, R * 2, R * 2);
      trim(b, 'plaster', circlePath(R, 24, 0, 12.2).reverse(), 0.34, 0.16, { color: PALE, closed: true });
      for (const x of [-3, 3]) window_(s, x < 0 ? 'lancet0' : 'lancet1', x, 3.4, 1.05, 4.2);
      trim(b, 'plaster', archPath(2.3, 3.25, 12, 0, FLOOR), 0.42, 0.24, { color: PALE });
      doors(s, 0, FLOOR, -0.42, 2.3, 3.25);
      b.box('concrete', 0, 0, 1.1, 4.4, FLOOR / 2, 2.2, { color: STONE });
      b.box('concrete', 0, FLOOR / 2, 0.75, 3.8, FLOOR / 2, 1.5, { color: STONE });
      s.solid(0, 0, 1.1, 4.4, FLOOR / 2, 2.2);
      s.solid(0, 0, 0.75, 3.8, FLOOR, 1.5);
      gableTrim(s, w / 2, ARM.eave + 0.4, ARM.ridge + 0.75, 9);
      for (const x of [-w / 2 + 0.45, w / 2 - 0.45]) b.box('brick', x, FLOOR, 0.1, 0.9, ARM.eave - FLOOR - 0.6, 0.2, { color: shade(BRICK, 0.94) });
      course(s, 0, 9.2, 0.06, w + 0.1, 0.26, 0.22);
      cross(s, 0, ARM.ridge + 1.1, -0.1, 1.5, 0.12, PALE);
    });
    for (const f of [-1, 1]) {
      const L = ARM.x - NAVE.x;
      s.in(sd * (NAVE.x + L / 2), 0, f > 0 ? ARM.z1 : ARM.z0, f > 0 ? 0 : Math.PI, () => {
        const xs = [-2.9, 0, 2.9];
        wall(b, 'brick', [[-L / 2, 0], [L / 2, 0], [L / 2, ARM.eave], [-L / 2, ARM.eave]], xs.map((x) => hole(x, f > 0 ? 9.7 : 6, 1.05, f > 0 ? 3.2 : 5)), { color: BRICK });
        for (const x of xs) window_(s, x ? 'lancet2' : 'lancet3', x, f > 0 ? 9.7 : 6, 1.05, f > 0 ? 3.2 : 5);
        arcature(b, 'plaster', -L / 2, L / 2, ARM.eave - 0.72, 12, { color: PALE, depth: 0.22 });
        b.box('plaster', 0, ARM.eave, 0.05, L, 0.28, 0.75, { color: PALE, bottom: true });
        b.box('concrete', 0, 0, 0.08, L, FLOOR, 0.36, { color: STONE });
      });
    }
  }
  b.gable('roofTile', 0, ARM.eave + 0.28, zc, ARM.x * 2 - 0.5, ARM.ridge - ARM.eave, w, { over: 0.5, color: ROOF, thick: 0.16 });
  b.tube('roofTile', [-ARM.x, ARM.ridge + 0.24, zc], [ARM.x, ARM.ridge + 0.24, zc], 0.16, 6, { color: 0xd8b8a0 });

  // Octagonal lantern over the crossing.
  const zl = zc, r = 4.7, y0 = 17.6, y1 = 24.6;
  b.push(0, 0, zl);
  const ring = ngon(8, r, Math.PI / 8);
  b.walls('brick', ring, y0, y1, { color: BRICK });
  const side = 2 * r * Math.sin(Math.PI / 8), apo = r * Math.cos(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    b.push(Math.sin((i * TAU) / 8) * apo, 0, Math.cos((i * TAU) / 8) * apo, (i * TAU) / 8);
    s.signs.quad(b, i % 2 ? 'lancet1' : 'lancet0', 0, 20.6, 0.03, 1.1, 2.6);
    trim(b, 'plaster', archPath(1.1, 2.05, 7, 0, 20.6), 0.24, 0.16, { color: PALE });
    b.box('plaster', 0, 20.36, 0.1, 1.8, 0.22, 0.26, { color: PALE, bottom: true });
    for (const q of [-1, 1]) b.box('plaster', q * (side / 2 - 0.16), 19.9, 0.04, 0.34, y1 - 20.5, 0.18, { color: PALE });
    arcature(b, 'plaster', -side / 2, side / 2, y1 - 0.66, 5, { color: PALE, depth: 0.18, h: 0.66 });
    b.pop();
  }
  b.walls('plaster', ngon(8, r + 0.45, Math.PI / 8), y1, y1 + 0.34, { color: PALE });
  b.poly('plaster', ngon(8, r + 0.45, Math.PI / 8), y1, { color: PALE, down: true });
  pyramid(b, 'metalPaint', ngon(8, r + 0.55, Math.PI / 8), y1 + 0.32, y1 + 5.2, { color: COPPER });
  for (let i = 0; i < 8; i++) {
    const [x, z] = ngon(8, r + 0.55, Math.PI / 8)[i];
    b.tube('metalPaint', [x, y1 + 0.34, z], [0, y1 + 5.22, 0], 0.07, 4, { color: shade(COPPER, 1.14) });
  }
  ball(b, 'metalPaint', 0, y1 + 5.35, 0, 0.3, GOLD, 1);
  b.pop();
  cross(s, 0, y1 + 5.5, zl, 1.9, 0.11, GOLD, 'metalPaint');
}

function apse(s: Site) {
  const b = s.main;
  const r = 6.5, top = 11.6, n = 10;
  b.push(0, 0, NAVE.z0);
  // Half drum opening south, drawn as flat facets so the lesenes sit cleanly.
  for (let i = 0; i < n; i++) {
    const a = Math.PI + ((i + 0.5) / n) * Math.PI, half = r * Math.tan(Math.PI / n / 2);
    b.push(Math.cos(a) * r, 0, Math.sin(a) * r, Math.atan2(Math.cos(a), Math.sin(a)));
    const glazed = i % 2 === 1 || i === 4;
    wall(b, 'brick', [[-half, 0], [half, 0], [half, top], [-half, top]], glazed ? [hole(0, 4.4, 1, 4.2)] : [], { color: BRICK, depth: 0.35 });
    if (glazed) window_(s, i % 4 === 1 ? 'lancet0' : 'lancet1', 0, 4.4, 1, 4.2);
    b.box('plaster', -half, FLOOR, 0.02, 0.36, top - FLOOR, 0.2, { color: PALE });
    b.box('concrete', 0, 0, 0.05, half * 2 + 0.05, FLOOR, 0.3, { color: STONE });
    arcature(b, 'plaster', -half, half, top - 0.66, 3, { color: PALE, h: 0.66, depth: 0.18 });
    b.box('plaster', 0, top, 0.1, half * 2 + 0.2, 0.28, 0.6, { color: PALE, bottom: true });
    b.pop();
  }
  const ring = Array.from({ length: n + 1 }, (_, i): P2 => [Math.cos(Math.PI + (i / n) * Math.PI) * (r + 0.55), Math.sin(Math.PI + (i / n) * Math.PI) * (r + 0.55)]);
  for (let i = 0; i < n; i++) b.triangle('roofTile', [ring[i + 1][0], top + 0.26, ring[i + 1][1]], [ring[i][0], top + 0.26, ring[i][1]], [0, top + 3.6, 0], { color: ROOF });
  b.pop();
  s.post(0, 0, NAVE.z0, r + 0.2, 10);
}

/** Pair of panelled doors under a lintel; (x, y) is the middle of the threshold. */
function doors(s: Site, x: number, y: number, z: number, w: number, h: number, tympanum = false) {
  const b = s.main;
  b.box('plaster', x, y + h - 0.05, z, w + 0.1, 0.34, 0.16, { color: PALE, bottom: true });
  if (tympanum) s.signs.quad(b, 'tympanum', x, y + h + 0.26, z + 0.03, w, w / 2);
  else b.quad('windowDark', [x - w / 2, y + h, z], [x + w / 2, y + h, z], [x + w / 2, y + h + w / 2 + 0.1, z], [x - w / 2, y + h + w / 2 + 0.1, z], { color: 0x9b6bd0 });
  for (const k of [-1, 1]) {
    const cx = x + (k * w) / 4, lw = w / 2 - 0.03;
    b.box('woodPainted', cx, y, z, lw, h, 0.12, { color: DOOR });
    const rows = h > 3.6 ? 4 : 3;
    for (let r = 0; r < rows; r++) for (const q of [-1, 1]) {
      const ph = (h - 0.4) / rows;
      b.box('woodPainted', cx + (q * lw) / 4, y + 0.16 + r * ph, z + 0.08, lw / 2 - 0.12, ph - 0.12, 0.07, { color: shade(DOOR, 1.35), bottom: true });
    }
    for (const yy of [0.5, h - 0.7]) b.box('metalPaint', cx + k * 0.05, y + yy, z + 0.12, lw * 0.86, 0.07, 0.04, { color: 0x2a2622, bottom: true });
    b.tube('metalPaint', [x + k * 0.12, y + 1.05, z + 0.12], [x + k * 0.12, y + 1.45, z + 0.12], 0.03, 5, { color: GOLD });
  }
}

function cross(s: Site, x: number, y: number, z: number, h: number, t: number, color: number, m: 'plaster' | 'metalPaint' = 'plaster') {
  s.main.box(m, x, y, z, t * 1.6, h, t * 1.6, { color, bottom: true });
  s.main.box(m, x, y + h * 0.58, z, h * 0.62, t * 1.6, t * 1.5, { color, bottom: true });
}

/** Raking cornice with its climbing arcade, on the wall plane z = 0. */
function gableTrim(s: Site, half: number, eave: number, peak: number, n: number, over = 0.25) {
  const b = s.main, k = (peak - eave) / half;
  trim(b, 'plaster', [[half + over, eave - k * over], [0, peak], [-half - over, eave - k * over]], -0.42, 0.42, { color: PALE });
  trim(b, 'plaster', [[-half - over, eave - k * over + 0.02], [0, peak + 0.02], [half + over, eave - k * over + 0.02]], 0.16, 0.6, { color: STONE, z: -0.12 });
  arcature(b, 'plaster', -half, 0, eave - 0.98, n, { color: PALE, depth: 0.24, slope: k, h: 0.6 });
  arcature(b, 'plaster', 0, half, peak - 0.98, n, { color: PALE, depth: 0.24, slope: -k, h: 0.6 });
}

function facade(s: Site) {
  const b = s.main;
  s.in(0, 0, FRONT, 0, () => {
    const hw = 8.3, eave = 16.2, peak = 24, k = (peak - eave) / hw;
    const R = 2.75, ry = 13.2;
    const loggia = [-1.5, 0, 1.5].map((x) => hole(x, 17.6, 0.95, x ? 2.3 : 3.2));
    const slits = [-5.75, 5.75];
    wall(b, 'brick', [[-hw, 0], [hw, 0], [hw, eave], [0, peak], [-hw, eave]],
      [circlePath(R, 32, 0, ry), ...loggia, ...slits.map((x) => hole(x, 3.2, 1.25, 9.4)), hole(0, FLOOR, 4.3, 7.0, 16)], { color: BRICK, depth: 0.55, revealColor: shade(BRICK, 0.9) });
    // Return walls: the front stands proud of the nave roof.
    for (const sd of [-1, 1]) s.in(sd * hw, 0, -0.5, (sd * Math.PI) / 2, () => wall(b, 'brick', [[-0.5, 0], [0.5, 0], [0.5, eave], [-0.5, eave]], [], { color: BRICK, depth: 0 }));
    s.in(0, 0, -1, Math.PI, () => wall(b, 'brick', [[-hw, 10], [hw, 10], [hw, eave], [0, peak], [-hw, eave]], [], { color: BRICK, depth: 0 }));
    for (const sd of [-1, 1]) {
      const q: [V3, V3, V3, V3] = sd > 0 ? [[hw, eave, 0], [hw, eave, -1], [0, peak, -1], [0, peak, 0]] : [[-hw, eave, -1], [-hw, eave, 0], [0, peak, 0], [0, peak, -1]];
      b.quad('plaster', ...q, { color: STONE });
    }

    // Rose window: glass, stone spokes, double ring.
    s.signs.quad(b, 'rose', 0, ry - R, -0.42, R * 2, R * 2);
    trim(b, 'plaster', circlePath(R, 40, 0, ry).reverse(), 0.3, 0.3, { color: PALE, closed: true });
    trim(b, 'plaster', circlePath(R + 0.3, 40, 0, ry).reverse(), 0.3, 0.16, { color: STONE, closed: true });
    trim(b, 'brick', circlePath(R + 0.6, 40, 0, ry).reverse(), 0.28, 0.1, { color: shade(BRICK, 0.84), closed: true });
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * TAU;
      b.tube('plaster', [Math.cos(a) * 0.8, ry + Math.sin(a) * 0.8, -0.32], [Math.cos(a) * 2.2, ry + Math.sin(a) * 2.2, -0.32], 0.055, 5, { color: PALE });
      const [cx, cy] = [Math.cos(a) * 2.42, ry + Math.sin(a) * 2.42];
      trim(b, 'plaster', circlePath(0.24, 8, cx, cy).reverse(), 0.07, 0.08, { color: PALE, closed: true, z: -0.38 });
    }
    trim(b, 'plaster', circlePath(0.72, 16, 0, ry).reverse(), 0.12, 0.12, { color: PALE, closed: true, z: -0.38 });

    // Stepped gallery in the gable.
    loggia.forEach((_, i) => {
      const x = (i - 1) * 1.5, h = i === 1 ? 3.2 : 2.3;
      b.quad('windowDark', [x - 0.5, 17.6, -0.5], [x + 0.5, 17.6, -0.5], [x + 0.5, 17.6 + h, -0.5], [x - 0.5, 17.6 + h, -0.5], { color: 0x30c070 + i * 0x101010 });
      trim(b, 'plaster', archPath(0.95, h - 0.475, 8, x, 17.6), 0.17, 0.16, { color: PALE });
    });
    b.box('plaster', 0, 17.32, 0.1, 5, 0.28, 0.4, { color: PALE, bottom: true });
    for (const x of slits) window_(s, x < 0 ? 'lancet0' : 'lancet1', x, 3.2, 1.25, 9.4);

    // Pilasters, courses and the raking cornice.
    for (const x of [-7.75, -3.75, 3.75, 7.75]) {
      const top = Math.min(eave, peak - Math.abs(x) * k) - (Math.abs(x) < 5 ? 1.2 : 0.8);
      b.box('brick', x, FLOOR, 0.14, 0.9, top - FLOOR, 0.28, { color: shade(BRICK, 0.95) });
      b.box('plaster', x, top - 0.1, 0.18, 1.08, 0.36, 0.4, { color: PALE, bottom: true });
    }
    for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) b.box('plaster', sd * 7.75, 2.4 + i * 2.2, 0.16, 0.94, 0.42, 0.32, { color: PALE, bottom: true });
    gableTrim(s, hw, eave, peak, 11, 0.3);
    b.box('concrete', 0, 0, 0.14, hw * 2 + 0.4, FLOOR + 0.35, 0.42, { color: STONE });
    cross(s, 0, peak + 0.1, -0.4, 2.3, 0.16, PALE);

    portal(s);

    // Aisle fronts.
    for (const sd of [-1, 1]) {
      const x0 = hw, x1 = AISLE.x + 0.55, yi = AISLE.high + 1.1, yo = AISLE.low + 0.7;
      const X = (x: number) => sd * x;
      const cx = X((x0 + x1) / 2);
      wall(b, 'brick', [[X(x0), 0], [X(x1), 0], [X(x1), yo], [X(x0), yi]], [hole(cx, FLOOR, 1.9, 3.9, 12), circlePath(0.72, 16, cx, 7.2)], { color: BRICK, z: -0.5, depth: 0.45 });
      s.in(X(x1), 0, -0.9, (sd * Math.PI) / 2, () => wall(b, 'brick', [[-0.4, 0], [0.4, 0], [0.4, yo], [-0.4, yo]], [], { color: BRICK, depth: 0 }));
      s.signs.quad(b, 'rose', cx, 7.2 - 0.72, -0.85, 1.44, 1.44);
      trim(b, 'plaster', circlePath(0.72, 20, cx, 7.2).reverse(), 0.2, 0.14, { color: PALE, closed: true, z: -0.5 });
      trim(b, 'plaster', archPath(1.9, 2.95, 12, cx, FLOOR), 0.36, 0.26, { color: PALE, z: -0.5 });
      trim(b, 'brick', archPath(2.62, 2.95, 12, cx, FLOOR), 0.3, 0.16, { color: shade(BRICK, 0.84), z: -0.5 });
      doors(s, cx, FLOOR, -0.92, 1.9, 2.95);
      const slope = (yo - yi) / (x1 - x0);
      const run: P2[] = sd > 0 ? [[x0, yi], [x1 + 0.2, yo + slope * 0.2]] : [[-x1 - 0.2, yo + slope * 0.2], [-x0, yi]];
      trim(b, 'plaster', run, 0.18, 0.95, { color: STONE, z: -1.1 });
      arcature(b, 'plaster', run[0][0], run[1][0], run[0][1] - 0.62, 6, { color: PALE, depth: 0.2, h: 0.62, z: -0.5, slope: (run[1][1] - run[0][1]) / (run[1][0] - run[0][0]) });
      b.box('concrete', cx, 0, -0.38, x1 - x0 + 0.3, FLOOR, 0.42, { color: STONE });
      b.box('brick', X(x1 - 0.35), FLOOR, -0.4, 0.7, yo - FLOOR - 0.8, 0.22, { color: shade(BRICK, 0.95) });
    }
  });
}

/** Deep round-arched portal: three receding orders on colonnettes under a small gable. */
function portal(s: Site) {
  const b = s.main, w = 4.3, spring = 4.85, deep = 1.35, half = 4.55, eave = 6.7, peak = 10.6;
  const orders = 3, step = 0.4;
  const y = FLOOR;
  const arch = (k: number) => archPath(w + 2 * step * k, spring, 16, 0, y);
  wall(b, 'plaster', [[-half, 0], [half, 0], [half, y + eave - 0.6], [0, peak], [-half, y + eave - 0.6]], [arch(orders)], { color: PALE, z: deep, depth: 0.45 });
  for (const sd of [-1, 1]) {
    s.in(sd * half, 0, deep / 2, (sd * Math.PI) / 2, () => wall(b, 'plaster', [[-deep / 2, 0], [deep / 2, 0], [deep / 2, y + eave - 0.6], [-deep / 2, y + eave - 0.6]], [], { color: PALE, depth: 0 }));
    s.solid(sd * (half - 0.48), 0, deep / 2, 0.96, 7, deep);
  }
  for (let k = orders - 1; k >= 0; k--) {
    const z = deep - (orders - k) * 0.45;
    const m = k % 2 ? 'plaster' : 'brick', col = k % 2 ? PALE : shade(BRICK, 0.92);
    // Each order is a flat ring between two arches, one step further back.
    const outer = arch(k + 1), inner = arch(k);
    trim(b, m, inner, step + 0.02, 0.45, { color: col, z: z - 0.45 });
    for (const sd of [-1, 1]) {
      const X = sd * (w / 2 + step * k + step * 0.52);
      column(b, 'plaster', X, y, z + 0.17, 0.125, spring, { color: k === 1 ? 0xd9a27a : STONE, cap: PALE, seg: 8 });
    }
    // Zigzag bosses on the middle order.
    if (k === 1) for (let i = 1; i < 16; i++) {
      const a = (i / 16) * Math.PI, r = (outer[1][0] - inner[1][0]) * 0 + w / 2 + step * 1.5;
      ball(b, 'plaster', Math.cos(a) * r, y + spring + Math.sin(a) * r, z + 0.02, 0.1, GOLD);
    }
  }
  doors(s, 0, y, deep - orders * 0.45 - 0.4, w, spring - 0.2, true);
  trim(b, 'plaster', archPath(w + 2 * step * orders, spring, 20, 0, y), 0.22, 0.12, { color: STONE, z: deep });
  const kk = (peak - (y + eave - 0.6)) / half;
  trim(b, 'plaster', [[-half - 0.3, y + eave - 0.6 - 0.3 * kk], [0, peak], [half + 0.3, y + eave - 0.6 - 0.3 * kk]], 0.2, deep + 0.35, { color: STONE, z: -0.05 });
  for (const sd of [-1, 1]) {
    const q: [V3, V3, V3, V3] = sd > 0
      ? [[half + 0.4, y + eave - 0.45 - 0.4 * kk, deep + 0.25], [half + 0.4, y + eave - 0.45 - 0.4 * kk, 0], [0, peak + 0.28, 0], [0, peak + 0.28, deep + 0.25]]
      : [[-half - 0.4, y + eave - 0.45 - 0.4 * kk, 0], [-half - 0.4, y + eave - 0.45 - 0.4 * kk, deep + 0.25], [0, peak + 0.28, deep + 0.25], [0, peak + 0.28, 0]];
    panel(b, 'roofTile', q, 0.1, { color: ROOF });
  }
  // Marian star over the arch.
  b.push(0, peak - 1.35, deep + 0.06, 0, Math.PI / 2);
  b.cyl('metalPaint', 0, 0, 0, 0.42, 0.42, 0.08, 16, { color: C.blue });
  b.pop();
  ball(b, 'metalPaint', 0, peak - 1.35, deep + 0.12, 0.2, GOLD, 1);
}

/** Church steps on three sides, climbable at a run. */
function steps(s: Site) {
  const b = s.main, n = 7, rise = FLOOR / n, tread = 0.42;
  const x = 14.2, z0 = 149.4, z1 = 157.2;
  for (let i = 0; i < n; i++) {
    const g = (n - 1 - i) * tread;
    const zz = z1 - 2.9 + g;
    b.box('concrete', 0, i * rise, (z0 + zz) / 2, (x - 2.9 + g) * 2, rise, zz - z0, { color: i % 2 ? 0xf2ead8 : 0xe6dcc6, uvScale: 0.7 });
  }
  const [a, c] = [x, x - 2.95], [d, e] = [z1, z1 - 2.95];
  s.mesh(
    [-a, 0, z0, -a, 0, d, a, 0, d, a, 0, z0, -c, FLOOR, z0, -c, FLOOR, e, c, FLOOR, e, c, FLOOR, z0],
    [0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 4, 5, 6, 4, 6, 7], { tag: 'steps' },
  );
}

function tower(s: Site) {
  const b = s.main;
  const { x, z, w } = TOWER, h = w / 2;
  const Y = { plinth: 1.7, a: 11, b: 19.4, c: 24.6, d: 32.2, spire: 40 };
  s.in(x, 0, z, 0, () => {
    b.box('concrete', 0, 0, 0, w + 0.7, Y.plinth, w + 0.7, { color: STONE });
    b.box('plaster', 0, Y.plinth, 0, w + 0.5, 0.22, w + 0.5, { color: PALE });
    for (let f = 0; f < 4; f++) {
      b.push(Math.sin((f * Math.PI) / 2) * h, 0, Math.cos((f * Math.PI) / 2) * h, (f * Math.PI) / 2);
      const inner = 1.25;
      // Shaft with slit windows; the corner lesenes stand proud of the recessed field.
      const slits: P2[][] = [];
      for (const y of [4.6, 7.6]) slits.push(hole(0, y, 0.5, 1.7, 6));
      for (const y of [13, 16]) for (const q of [-0.62, 0.62]) slits.push(hole(q, y, 0.55, 1.9, 6));
      wall(b, 'brick', [[-h, Y.plinth], [h, Y.plinth], [h, Y.c], [-h, Y.c]], slits, { color: BRICK, depth: 0.4 });
      for (const y of [4.6, 7.6]) {
        b.quad('windowDark', [-0.26, y, -0.3], [0.26, y, -0.3], [0.26, y + 1.7, -0.3], [-0.26, y + 1.7, -0.3], { color: 0x202020 + f * 0x331100 });
        trim(b, 'plaster', archPath(0.5, 1.45, 6, 0, y), 0.16, 0.08, { color: PALE });
      }
      for (const y of [13, 16]) {
        for (const q of [-0.62, 0.62]) {
          b.quad('windowDark', [q - 0.28, y, -0.3], [q + 0.28, y, -0.3], [q + 0.28, y + 1.9, -0.3], [q - 0.28, y + 1.9, -0.3], { color: 0x402010 + f * 0x112233 });
          trim(b, 'plaster', archPath(0.55, 1.62, 6, q, y), 0.15, 0.08, { color: PALE });
        }
        b.box('plaster', 0, y - 0.18, 0.08, 2.2, 0.18, 0.24, { color: PALE, bottom: true });
      }
      for (const sd of [-1, 1]) {
        b.box('brick', sd * (h - 0.5), Y.plinth + 0.2, 0.12, 1, Y.c - Y.plinth, 0.24, { color: shade(BRICK, 0.95) });
        // Quoins.
        for (let i = 0; i < 13; i++) b.box('plaster', sd * (h - (i % 2 ? 0.34 : 0.46)), Y.plinth + 0.5 + i * 1.7, 0.16, i % 2 ? 0.7 : 0.94, 0.62, 0.26, { color: PALE, bottom: true });
      }
      // Diamond brickwork.
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        if (Math.abs(i) + Math.abs(j) !== 3 && Math.abs(i) + Math.abs(j) !== 1) continue;
        b.box('brick', i * 0.36, 11.95 - 1.95 + j * 0.2 - 0.09, 0.05, 0.34, 0.18, 0.1, { color: shade(BRICK, 0.72), bottom: true });
      }
      for (const y of [Y.a, Y.b]) {
        arcature(b, 'plaster', -h + 1, h - 1, y - 0.62, 5, { color: PALE, depth: 0.22, h: 0.62 });
        b.box('plaster', 0, y, 0.1, w + 0.3, 0.32, 0.5, { color: PALE, bottom: true });
      }
      // Clock storey.
      const cy = 22;
      trim(b, 'plaster', circlePath(1.42, 28, 0, cy).reverse(), 0.28, 0.24, { color: PALE, closed: true });
      s.signs.quad(b, 'clock', 0, cy - 1.42, 0.05, 2.84, 2.84);
      for (const q of [-1, 1]) b.box('plaster', q * 1.95, cy - 0.12, 0.1, 0.3, 0.3, 0.2, { color: STONE, bottom: true });
      b.box('plaster', 0, Y.c - 0.05, 0.16, w + 0.6, 0.36, 0.72, { color: PALE, bottom: true });

      // Belfry: two tall arches per face with a shared column and a balustrade.
      const bw = 1.55, yb = Y.c + 0.3;
      const open = [-1.02, 1.02].map((q) => hole(q, yb + 0.35, bw, 5.1, 12));
      wall(b, 'brick', [[-h + 0.1, yb], [h - 0.1, yb], [h - 0.1, Y.d], [-h + 0.1, Y.d]], open, { color: BRICK, z: -0.1, depth: 0.6, reveal: 'plaster', revealColor: PALE });
      for (const q of [-1.02, 1.02]) trim(b, 'plaster', archPath(bw, 5.1 - bw / 2, 12, q, yb + 0.35), 0.24, 0.12, { color: PALE, z: -0.1 });
      column(b, 'plaster', 0, yb + 0.3, -0.05, 0.17, 4.4, { color: STONE, cap: PALE });
      for (const q of [-1.02, 1.02]) {
        for (let i = -2; i <= 2; i++) b.lathe('plaster', q + i * 0.3, yb + 0.35, -0.2, [[0.07, 0], [0.05, 0.1], [0.1, 0.32], [0.045, 0.62], [0.07, 0.7]], 6, { color: PALE });
        b.box('plaster', q, yb + 1.05, -0.2, bw, 0.13, 0.26, { color: PALE, bottom: true });
      }
      arcature(b, 'plaster', -h + 0.1, h - 0.1, Y.d - 0.72, 8, { color: PALE, depth: 0.3, h: 0.72, z: -0.1 });
      // Back of the parapet wall, seen through the opposite arches.
      b.push(0, 0, -0.7, Math.PI);
      wall(b, 'plaster', [[-h + 0.7, yb], [h - 0.7, yb], [h - 0.7, Y.d], [-h + 0.7, Y.d]], open.map((o) => o.map(([p, q]): P2 => [-p, q])), { color: 0xe8d8b8, depth: 0 });
      b.pop();
      b.pop();
    }
    b.box('plaster', 0, Y.c + 0.2, 0, w - 0.1, 0.14, w - 0.1, { color: 0xb8a88c });
    b.poly('plaster', [[-h, -h], [h, -h], [h, h], [-h, h]], Y.d - 0.05, { color: 0xd8c8a8, down: true });
    // Crown: two cornices, corner pinnacles, copper spire.
    course(s, 0, Y.d, 0, w + 0.7, w + 0.7, 0.3);
    course(s, 0, Y.d + 0.3, 0, w + 1.15, w + 1.15, 0.34, STONE);
    b.box('brick', 0, Y.d + 0.64, 0, w - 0.1, 0.75, w - 0.1, { color: BRICK });
    course(s, 0, Y.d + 1.39, 0, w + 0.25, w + 0.25, 0.2);
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const px = i * (h - 0.05), pz = j * (h - 0.05);
      b.box('plaster', px, Y.d + 0.64, pz, 0.8, 1.35, 0.8, { color: PALE });
      b.box('plaster', px, Y.d + 1.99, pz, 0.98, 0.16, 0.98, { color: STONE, bottom: true });
      pyramid(b, 'metalPaint', ngon(4, 0.62, Math.PI / 4).map(([a, c]): P2 => [px + a, pz + c]), Y.d + 2.15, Y.d + 3.7, { color: COPPER, top: [px, pz] });
      ball(b, 'metalPaint', px, Y.d + 3.75, pz, 0.12, GOLD);
    }
    const base = ngon(8, h * 1.02, Math.PI / 8);
    pyramid(b, 'metalPaint', base, Y.d + 1.55, Y.spire, { color: COPPER });
    for (const [a, c] of base) b.tube('metalPaint', [a, Y.d + 1.55, c], [0, Y.spire, 0], 0.07, 4, { color: shade(COPPER, 1.16), r1: 0.03 });
    // Little dormers on the spire.
    for (let f = 0; f < 4; f++) {
      b.push(0, Y.d + 2.6, 0, (f * Math.PI) / 2);
      b.box('metalPaint', 0, 0, 2.0, 0.8, 0.95, 0.9, { color: shade(COPPER, 0.9) });
      b.box('metalPaint', 0, 0.12, 2.46, 0.42, 0.66, 0.02, { color: 0x1d2a26 });
      b.gable('metalPaint', 0, 0.95, 2.05, 0.8, 0.5, 0.95, { alongZ: true, over: 0.1, color: shade(COPPER, 1.1), end: 'metalPaint', endColor: COPPER, thick: 0.05 });
      b.pop();
    }
    ball(b, 'metalPaint', 0, Y.spire + 0.12, 0, 0.34, GOLD, 1);
    b.tube('metalPaint', [0, Y.spire, 0], [0, Y.spire + 2.9, 0], 0.075, 6, { color: GOLD });
    b.box('metalPaint', 0, Y.spire + 1.85, 0, 1.5, 0.15, 0.15, { color: GOLD, bottom: true });
    for (const [a, c] of [[-0.75, 1.92], [0.75, 1.92], [0, 2.95]]) ball(b, 'metalPaint', a, Y.spire + c, 0, 0.12, GOLD);
    s.solid(0, 0, 0, w + 0.7, 30, w + 0.7);
    // Arched link between campanile and aisle.
    const gap = -AISLE.x - 0.55 - (x + h);
    b.box('brick', h + gap / 2, 0, 0.6, gap, 5.4, 2.2, { color: shade(BRICK, 0.96) });
    b.box('roofTile', h + gap / 2, 5.4, 0.6, gap, 0.3, 2.6, { color: ROOF });
    s.solid(h + gap / 2, 0, 0.6, gap + 0.2, 5, 2.2);
  });
}

/** Three bells on a timber frame; the largest one swings. */
function belfry(s: Site): THREE.Mesh {
  const b = s.main, { x, z } = TOWER, y = 30.2;
  s.in(x, 0, z, 0, () => {
    for (const q of [-1.6, 1.6]) b.box('woodPainted', 0, y + 0.1, q, 4.9, 0.28, 0.3, { color: DOOR, bottom: true });
    b.box('woodPainted', 0, y + 0.36, 0, 0.32, 0.3, 4, { color: DOOR, bottom: true });
    for (const [bx, bz, r] of [[-1.4, -0.9, 0.42], [1.4, 0.9, 0.36]]) {
      b.lathe('metalPaint', bx, y - r * 2.1, bz, bellProfile(r), 14, { color: 0xc8963a });
      b.tube('woodPainted', [bx, y + 0.2, bz], [bx, y - 0.2, bz], 0.05, 5, { color: DOOR });
    }
  });
  const g = new THREE.LatheGeometry(bellProfile(0.95).map(([r, h]) => new THREE.Vector2(r, h - 2.1)), 20);
  const n = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => [0.6, 0.32, 0.07][i % 3]), 3));
  const bell = new THREE.Mesh(g, mat('metalPaint'));
  bell.position.set(x, 9.76 + y + 0.25, z);
  bell.castShadow = false;
  return bell;
}

const bellProfile = (r: number): P2[] => [[r * 0.78, 0.06 * r], [r, 0], [r * 1.02, r * 0.1], [r * 0.8, r * 0.5], [r * 0.62, r * 1.1], [r * 0.56, r * 1.6], [r * 0.4, r * 1.85], [0.001, r * 1.95]];

/** Eight brass hands that show the game's own time. */
function clockHands(y: number): { mesh: THREE.InstancedMesh; set(hour: number): void } {
  const g = new THREE.BoxGeometry(1, 1, 0.05).translate(0, 0.36, 0);
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(0.015), 3));
  const mesh = new THREE.InstancedMesh(g, mat('metalPaint'), 8);
  mesh.castShadow = false;
  const face = new THREE.Matrix4(), hand = new THREE.Matrix4(), sc = new THREE.Vector3();
  let last = -1;
  const set = (hour: number) => {
    const minute = Math.floor(hour * 60);
    if (minute === last) return;
    last = minute;
    for (let f = 0; f < 4; f++) {
      const a = (f * Math.PI) / 2, r = TOWER.w / 2 + 0.1;
      face.makeRotationY(a).setPosition(TOWER.x + Math.sin(a) * r, y, TOWER.z + Math.cos(a) * r);
      hand.makeRotationZ(-((hour % 12) / 12) * TAU).scale(sc.set(0.13, 0.72, 1));
      mesh.setMatrixAt(f * 2, hand.premultiply(face));
      hand.makeRotationZ(-(hour % 1) * TAU).scale(sc.set(0.08, 1.12, 1.5));
      mesh.setMatrixAt(f * 2 + 1, hand.premultiply(face));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };
  set(10.17);
  return { mesh, set };
}

/** Builds the church into the site; returns its moving parts. */
export function buildCathedral(s: Site): { group: THREE.Group; update(ctx: FrameCtx): void } {
  nave(s);
  aisles(s);
  transept(s);
  apse(s);
  facade(s);
  steps(s);
  tower(s);
  // Solid bodies.
  s.solid(0, 0, (NAVE.z0 + FRONT) / 2, 26.4, 12, FRONT - NAVE.z0 - 0.4);
  s.solid(0, 0, (ARM.z0 + ARM.z1) / 2, ARM.x * 2, 12, ARM.z1 - ARM.z0);
  // Conductor from the spire: a small honest detail that breaks the silhouette.
  pipe(s.main, 'metalPaint', [[TOWER.x + 2.95, 1.5, TOWER.z - 2], [TOWER.x + 3.04, 24, TOWER.z - 2]], 0.03, 4, { color: 0x4a4038 });

  const group = new THREE.Group();
  const bell = belfry(s), hands = clockHands(9.76 + 22);
  group.add(bell, hands.mesh);
  return {
    group,
    update(ctx) {
      hands.set(ctx.hour);
      // Rings for the first minutes of every hour.
      const past = (ctx.hour % 1) * 60;
      const amp = past < 6 ? Math.min(1, past * 2) * Math.min(1, (6 - past) / 2) : 0;
      bell.rotation.x = Math.sin(ctx.time * 2.6) * 0.62 * amp;
    },
  };
}
