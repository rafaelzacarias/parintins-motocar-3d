/** Boat models for the Fleet. Origin amidships on the waterline, bow towards +z. */
import { clamp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { Batcher, V3 } from '../../../gfx/batcher';
import { ball, arcature, corrugated, leaf, loft, ngon, type P2, pipe, railing, shade, trim } from './kit';
import { bananas, bunting, C, cistern, crate, dish, drum, flagPatch, hammock, lifebuoy, luggage, ROPE, sackPile, tyre, VIVID } from './goods';
import type { SignKey, Signs } from './signs';

export interface RecreioSpec {
  name: SignKey;
  L: number;
  B: number;
  decks: 2 | 3;
  hull: number;
  /** Main accent, second accent. */
  trim: number;
  trim2: number;
  roof: number;
  rail: 'slats' | 'panels' | 'cross';
  seed: number;
}

export const RECREIOS: RecreioSpec[] = [
  { name: 'rainha', L: 30, B: 6.8, decks: 3, hull: 0xfffaf0, trim: 0x1a52c0, trim2: 0xffc21c, roof: 0xeaf2f4, rail: 'slats', seed: 11 },
  { name: 'estrela', L: 27, B: 6.4, decks: 3, hull: 0xfff8ec, trim: 0xd0202a, trim2: 0x1a52c0, roof: 0xf6e9d8, rail: 'cross', seed: 23 },
  { name: 'comandante', L: 25, B: 6, decks: 2, hull: 0xf4fbff, trim: 0x128a8a, trim2: 0xf07a1a, roof: 0xe4f1ee, rail: 'panels', seed: 37 },
  { name: 'boiuna', L: 22, B: 5.6, decks: 2, hull: 0xfffbe6, trim: 0x1f8a42, trim2: 0xffc21c, roof: 0xecf4e0, rail: 'slats', seed: 41 },
  { name: 'andira', L: 24, B: 5.8, decks: 2, hull: 0xfff6fa, trim: 0xc8307e, trim2: 0x2f9a4a, roof: 0xf8ecf2, rail: 'cross', seed: 59 },
];

const DECK = 1.2, H = 2.3;

/** Hull lines shared by the big boats. t runs from stern (0) to stem (1). */
function lines(L: number, B: number) {
  const beam = (t: number) => (B / 2) * (0.88 + 0.12 * smoothstep(0, 0.2, t)) * (1 - 0.985 * clamp((t - 0.56) / 0.44) ** 2.05);
  const sheer = (t: number) => DECK + 0.06 + 0.25 * clamp(1 - t / 0.2) ** 2 + 1.8 * clamp((t - 0.5) / 0.5) ** 1.9;
  const zOf = (t: number, f: number) => -L / 2 + L * t - 2.7 * (1 - f) * smoothstep(0.7, 1, t);
  /** Point on the side; f = 0 waterline .. 1 sheer. */
  const side = (t: number, f: number, sd: number, out = 0): V3 => {
    const flare = 1 - (1 - (0.87 + 0.13 * f)) * (1 + 2.2 * smoothstep(0.66, 1, t));
    return [sd * (beam(t) * flare + out), sheer(t) * f, zOf(t, f)];
  };
  return { beam, sheer, zOf, side };
}

export function recreio(b: Batcher, signs: Signs, o: RecreioSpec) {
  const { L, B } = o;
  const rng = new Rng(o.seed);
  const { beam, sheer, zOf, side } = lines(L, B);
  const N = 22;
  const T = Array.from({ length: N + 1 }, (_, i) => i / N);
  const white = o.hull, paint = 'metalPaint' as const;

  // ---- hull
  const fs = [-0.5, 0.0, 0.2, 0.55, 0.8, 1];
  for (const sd of [-1, 1]) {
    const rows = fs.map((f) => T.map((t): V3 => {
      if (f >= 0) return side(t, f, sd);
      const w = side(t, 0, sd);
      return [w[0] * 0.66, -0.62, w[2] - 0.7 * smoothstep(0.7, 1, t)];
    }));
    loft(b, paint, rows, { flip: sd > 0, color: (j) => [0x7a2c20, o.trim2, white, white, o.trim][j] });
    // Bulwark lining and cap rail.
    const from = 13, inner = T.slice(from);
    loft(b, paint, [0.55, 1].map((f) => inner.map((t): V3 => side(t, f, sd, -0.09))), { flip: sd < 0, color: shade(white, 0.9) });
    pipe(b, paint, T.map((t) => side(t, 1.01, sd, -0.02)), 0.075, 5, { color: o.trim });
    pipe(b, paint, T.slice(0, 18).map((t) => side(t, 0.55, sd, 0.03)), 0.05, 4, { color: o.trim2 });
    // Name along the bow, wrapped on the flare.
    const t0 = 0.66, t1 = 0.9, K = 7, cols = Array.from({ length: K + 1 }, (_, i) => t0 + ((t1 - t0) * i) / K);
    const uv = signs.uv(o.name);
    loft(b, 'cardboard', [0.34, 0.86].map((f) => (sd > 0 ? [...cols].reverse() : cols).map((t): V3 => side(t, f, sd, 0.03))), { uv });
  }
  for (let j = 0; j < fs.length - 1; j++) {
    const y = (f: number) => (f < 0 ? -0.62 : sheer(0) * f), w = (f: number) => (f < 0 ? side(0, 0, 1)[0] * 0.66 : side(0, f, 1)[0]);
    const [a, c] = [fs[j], fs[j + 1]];
    b.quad(paint, [w(a), y(a), -L / 2], [-w(a), y(a), -L / 2], [-w(c), y(c), -L / 2], [w(c), y(c), -L / 2], { color: [0x7a2c20, o.trim2, white, white, o.trim][j] });
  }
  pipe(b, paint, [0, 0.35, 0.7, 1.12].map((f): V3 => [0, sheer(1) * f, zOf(1, f) + 0.03]), 0.09, 5, { color: o.trim });
  const deckY = (t: number) => Math.min(sheer(t) - 0.08, DECK + 0.95 * clamp((t - 0.6) / 0.4));
  loft(b, 'woodDeck', [-1, 1].map((sd) => T.map((t): V3 => [sd * (beam(t) - 0.07), deckY(t), zOf(t, 0.9)])));
  // Bollards, hatch, anchor, coil on the foredeck.
  const zb = zOf(0.86, 1), yb = deckY(0.86);
  for (const sd of [-1, 1]) b.cyl(paint, sd * 0.55, yb, zb, 0.09, 0.11, 0.42, 7, { color: C.black });
  b.box(paint, 0, deckY(0.76), zOf(0.76, 1), 1.1, 0.22, 0.9, { color: o.trim2 });
  pipe(b, ROPE, Array.from({ length: 22 }, (_, i): V3 => [Math.cos(i * 0.6) * (0.34 - i * 0.004), yb + 0.03 + i * 0.012, zb + 0.95 + Math.sin(i * 0.6) * (0.34 - i * 0.004)]), 0.035, 4);

  // ---- superstructure
  const zs = -L / 2 + 0.45, zf = L * 0.2, hw = B / 2 - 0.1;
  const plan = (z0: number, z1: number, w: number, bulge: number): P2[] => {
    const arc = Array.from({ length: 9 }, (_, i): P2 => { const a = (i / 8) * Math.PI; return [Math.cos(a) * w, z1 - bulge + Math.sin(a) * bulge]; });
    return [[-w, z0], [w, z0], ...arc];
  };
  for (let k = 1; k <= o.decks; k++) {
    const y = DECK + H * k, roof = k === o.decks;
    const ring = plan(zs - (roof ? 0.5 : 0), zf + (roof ? 0.75 : 0.45), hw + (roof ? 0.22 : 0.06), roof ? 1.5 : 1.3);
    b.poly(roof ? paint : 'woodDeck', ring, y, { color: roof ? o.roof : 0xffffff });
    b.poly(paint, ring, y - 0.2, { color: 0xdcecee, down: true });
    b.walls(paint, ring, y - 0.2, y - 0.08, { color: o.trim });
    b.walls(paint, ring, y - 0.08, y + 0.1, { color: white });
    b.walls(paint, ring, y + 0.1, y + 0.15, { color: o.trim2 });
    b.walls(paint, ring, y, y + 0.15, { color: white, inward: true });
  }
  const bay = 2.12, z0 = zs + 0.12, z1 = zf - 1.15, bays = Math.round((z1 - z0) / bay), bz = (z1 - z0) / bays;
  for (let k = 0; k < o.decks; k++) {
    const y = DECK + H * k, top = y + H - 0.2, zc = (z0 + z1) / 2;
    for (const sd of [-1, 1]) {
      for (let i = 0; i <= bays; i++) b.tube(paint, [sd * hw, y, z0 + i * bz], [sd * hw, top, z0 + i * bz], 0.05, 5, { color: k % 2 ? o.trim : white });
      b.push(sd * hw, 0, zc, (sd * Math.PI) / 2);
      arcature(b, paint, -(z1 - z0) / 2, (z1 - z0) / 2, top - 0.36, bays, { h: 0.36, rise: 0.24, depth: 0.05, z: -0.025, color: k % 2 ? white : o.trim, seg: 6, back: true });
      b.pop();
    }
    for (const a of [0.24, 0.5, 0.76]) b.tube(paint, [Math.cos(a * Math.PI) * hw, y, z1 + Math.sin(a * Math.PI) * 1.2], [Math.cos(a * Math.PI) * hw, top, z1 + Math.sin(a * Math.PI) * 1.2], 0.045, 5, { color: white });
    // Rails: main deck keeps a gap for boarding.
    const front = Array.from({ length: 7 }, (_, i): V3 => { const a = (i / 6) * Math.PI; return [Math.cos(a) * hw, y, z1 + Math.sin(a) * 1.22]; });
    if (k > 0) fence(b, front, o);
    for (const sd of [-1, 1]) {
      const run = (a: number, c: number) => fence(b, [[sd * hw, y, a], [sd * hw, y, c]], o);
      if (k === 0) {
        run(z0, z0 + bz * 3);
        run(z0 + bz * 5, z1);
      } else if (k === 1) {
        // The big name board interrupts the rail amidships.
        const w = Math.min(7.6, bz * 3.6), m = z0 + bz * (bays / 2 + 0.4);
        run(z0, m - w / 2);
        run(m + w / 2, z1);
        b.push(sd * (hw + 0.04), y, m, (sd * Math.PI) / 2);
        b.box(paint, 0, 0.08, -0.05, w, 0.98, 0.08, { color: white, bottom: true });
        trim(b, paint, [[-w / 2, 0.08], [w / 2, 0.08], [w / 2, 1.06], [-w / 2, 1.06]], 0.07, 0.06, { color: o.trim, closed: true });
        signs.quad(b, o.name, 0, 0.17, 0.012, w - 0.3, 0.8);
        b.pop();
      } else run(z0, z1);
    }
    fence(b, [[-hw, y, z0], [hw, y, z0]], o);
  }

  // ---- main deck: engine room aft, cargo amidships
  const eng = L * 0.24, ew = hw * 2 - 0.5;
  house(b, 0, DECK, z0 + 0.15 + eng / 2, ew, H - 0.24, eng, white, o.trim, 3);
  sackPile(b, -hw * 0.42, DECK, z0 + eng + 1.7, 3, 2, 3, rng);
  for (let i = 0; i < 5; i++) crate(b, hw * 0.4 + (i % 2) * 0.7 - 0.3, DECK + Math.floor(i / 2) * 0.36, z0 + eng + 1.4 + (i % 2) * 0.1, rng.range(-0.1, 0.1));
  for (let i = 0; i < 2; i++) bananas(b, -hw * 0.6 + i * 0.8, DECK + H - 0.35, z0 + eng + 3.6, 0.75, rng, 0.4);
  b.box(paint, hw * 0.55, DECK, z0 + eng + 3.6, 0.75, 1.7, 0.7, { color: 0xf4f6f6 });
  b.box(paint, hw * 0.55, DECK + 0.9, z0 + eng + 3.6, 0.77, 0.04, 0.72, { color: 0x9aa4a8, bottom: true });
  luggage(b, 0, DECK, z1 - 1.4, rng, 5);

  // ---- hammock decks
  for (let k = 1; k < o.decks; k++) {
    const y = DECK + H * k, yh = y + H - 0.42;
    const aft = k === 1 ? 3 : 1.6;
    if (k === 1) house(b, 0, y, z0 + 0.2 + aft / 2, hw * 2 - 1.7, H - 0.24, aft, shade(white, 0.98), o.trim2, 2);
    const from = z0 + aft + 0.7, to = z1 - (k === o.decks - 1 ? 2.6 : 0.3), rows = Math.floor((to - from) / 2.55), across = Math.floor((hw * 2 - 0.5) / 0.66);
    for (let r = 0; r < rows; r++) for (let i = 0; i < across; i++) {
      if (rng.chance(0.13)) continue;
      const x = (i - (across - 1) / 2) * 0.66, z = from + r * 2.55, edge = i === 0 || i === across - 1;
      const main = VIVID[(i * 3 + r * 7 + k * 2 + o.seed) % VIVID.length], line = rng.pick([C.white, C.white, C.gold]);
      hammock(b, [x, yh, z], [x, yh, z + 2.38], 0.86 + 0.05 * ((i + r) % 2), 0.66, edge ? [main, line, main, line, main] : [main, line, main], edge, edge ? 8 : 5);
    }
    for (let r = 0; r <= rows; r++) b.tube(paint, [-hw, yh + 0.03, from + r * 2.55 - 0.1], [hw, yh + 0.03, from + r * 2.55 - 0.1], 0.03, 4, { color: 0xc9a27a });
  }

  // ---- wheelhouse on the top deck
  const yw = DECK + H * (o.decks - 1), ww = hw * 2 - 1.7, zw = z1 - 1.05;
  wheelhouse(b, yw, zw, ww, white, o.trim);
  const yr = DECK + H * o.decks;
  b.push(0, yr + 0.12, zf - 0.35, 0, -0.12);
  b.box(paint, 0, 0, 0, 3.7, 0.62, 0.07, { color: o.trim, bottom: true });
  b.box(paint, 0, 0.06, 0.02, 3.56, 0.5, 0.06, { color: white, bottom: true });
  signs.quad(b, o.name, 0, 0.08, 0.056, 3.4, 0.46);
  b.pop();

  // ---- roof gear
  for (const sd of [-1, 1]) b.quad(paint, [sd * hw * 0.62 - 0.22, yr + 0.012, zf - 1.6], [sd * hw * 0.62 + 0.22, yr + 0.012, zf - 1.6], [sd * hw * 0.62 + 0.22, yr + 0.012, zs + 0.2], [sd * hw * 0.62 - 0.22, yr + 0.012, zs + 0.2], { color: sd < 0 ? o.trim : o.trim2 });
  for (let i = 0; i < 2; i++) {
    const z = zf - 4.6 - i * 3.2;
    b.box(paint, 0, yr, z, 1.5, 0.22, 1.1, { color: white });
    b.quad('windowDark', [-0.62, yr + 0.23, z + 0.42], [0.62, yr + 0.23, z + 0.42], [0.62, yr + 0.23, z - 0.42], [-0.62, yr + 0.23, z - 0.42], { color: 0x5a3a20 + i * 0x2211 });
  }
  b.push(0, 0.62, -L / 2 - 0.02, Math.PI);
  signs.quad(b, o.name, 0, 0, 0, Math.min(B * 0.7, 0.5 * signs.aspect(o.name)));
  b.pop();
  const zfun = z0 + eng * 0.75;
  b.lathe(paint, 0, yr, zfun, [[0.52, 0], [0.5, 0.12], [0.42, 0.18], [0.4, 0.95]], 14, { color: white });
  b.lathe(paint, 0, yr + 0.95, zfun, [[0.4, 0], [0.395, 0.22]], 14, { color: o.trim });
  b.lathe(paint, 0, yr + 1.17, zfun, [[0.395, 0], [0.39, 0.16]], 14, { color: o.trim2 });
  b.lathe(paint, 0, yr + 1.33, zfun, [[0.39, 0], [0.38, 0.34], [0.46, 0.37], [0.46, 0.46], [0.3, 0.46], [0.28, 0.1]], 14, { color: 0x23211f });
  for (const sd of [-1, 1]) b.tube(paint, [sd * 0.42, yr + 1, zfun], [sd * 1.5, yr + 0.02, zfun - 0.4], 0.018, 3, { color: 0x55595c });
  cistern(b, 0.9, yr, zfun + 2.4, 0.55, 0x2a72c8);
  b.lathe('plastic', -1.1, yr + 0.3, zfun + 2.2, [[0, 0], [0.32, 0], [0.34, 0.06]], 12, { color: 0xffffff });
  b.push(-1.1, yr + 0.36, zfun + 2.2, 0, 0, Math.PI / 2);
  b.lathe('plastic', 0, -0.6, 0, [[0, 0], [0.26, 0.02], [0.33, 0.14], [0.33, 1.06], [0.26, 1.18], [0, 1.2]], 10, { color: 0xf6f6f2 });
  b.pop();
  dish(b, 1.4, yr, zf - 2.6, 0.7, 0.4);
  // Mast with yard, lamp and strings of pennants fore and aft.
  const zm = zf - 1.9, ym = yr + 3.1;
  b.tube(paint, [0, yr, zm], [0, ym, zm], 0.05, 6, { color: white, r1: 0.03 });
  b.tube(paint, [-0.9, yr + 2.2, zm], [0.9, yr + 2.2, zm], 0.028, 4, { color: white });
  ball(b, 'lampGlow', 0, ym + 0.08, zm, 0.1, 0xffffff);
  const zp = -L / 2 + 0.25;
  const pen = [o.trim, C.white, o.trim2, C.white];
  bunting(b, [0, ym - 0.1, zm], [0, yr + 1.75, zfun], 0.35, pen, 0.45);
  bunting(b, [0, yr + 1.75, zfun], [0, yr + 2.3, zp], 0.25, pen, 0.45);
  bunting(b, [0, ym - 0.1, zm], [0, sheer(1) + 0.5, L / 2 - 0.1], 0.5, pen, 0.45);
  // Flag of Brazil at the stern.
  b.tube(paint, [0, yr - 0.1, zp], [0, yr + 2.5, zp - 0.25], 0.032, 5, { color: white });
  brazil(b, 0, yr + 1.45, zp - 0.17);

  // ---- ship's edge clutter
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 3; i++) lifebuoy(b, sd * (hw + 0.1), DECK + H + 0.62, z0 + bz * (0.6 + i * (bays - 1.2) / 2) + (i === 1 ? -bz * 2.1 : 0), 'x', i === 1 ? o.trim : 0xf04a1c);
    for (let i = 0; i < 6; i++) {
      const t = 0.08 + i * 0.1, q = side(t, 0.62, sd, 0.13);
      tyre(b, q[0], q[1], q[2], 'x');
      b.tube(ROPE, [q[0], q[1] + 0.3, q[2]], [q[0] - sd * 0.1, sheer(t) + 0.02, q[2]], 0.015, 3);
    }
  }
  for (const [x, y, z] of deckLights(o)) ball(b, 'lampGlow', x, y, z, 0.06, 0xffffff);
}

/** Deck lights in boat coordinates, for halos and for the night lighting of moored boats. */
export function deckLights(o: RecreioSpec): V3[] {
  const z0 = -o.L / 2 + 0.57, z1 = o.L * 0.2 - 1.15, bays = Math.round((z1 - z0) / 2.12), out: V3[] = [];
  for (let i = 0; i <= bays; i++) for (let k = 0; k < o.decks; k++) if ((i + k) % 2 === 0) for (const sd of [-1, 1]) out.push([sd * (o.B / 2 - 0.22), DECK + H * (k + 1) - 0.32, z0 + (i * (z1 - z0)) / bays]);
  return out;
}

/** Rail between the first and last of `pts` in the style of the boat. */
function fence(b: Batcher, pts: V3[], o: RecreioSpec) {
  const h = 0.98;
  if (o.rail === 'slats') return railing(b, 'metalPaint', pts, { h, color: o.hull, top: o.trim, post: 0, gap: 0.2, r: 0.034 });
  railing(b, 'metalPaint', pts, { h, color: o.hull, top: o.trim, post: 0, mid: 1, r: 0.034 });
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    const len = Math.hypot(q[0] - p[0], q[2] - p[2]);
    const n = Math.max(1, Math.round(len / 1.05));
    const at = (t: number, y: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + y, p[2] + (q[2] - p[2]) * t];
    if (o.rail === 'panels') {
      leaf(b, 'metalPaint', at(0, 0.05), at(1, 0.05), at(1, 0.5), at(0, 0.5), o.hull);
      leaf(b, 'metalPaint', at(0, 0.2), at(1, 0.2), at(1, 0.34), at(0, 0.34), o.trim);
    } else for (let k = 0; k < n; k++) {
      b.tube('metalPaint', at(k / n, 0.06), at((k + 1) / n, h - 0.04), 0.017, 3, { color: k % 2 ? o.trim : o.trim2 });
      b.tube('metalPaint', at((k + 1) / n, 0.06), at(k / n, h - 0.04), 0.017, 3, { color: k % 2 ? o.trim : o.trim2 });
    }
  }
}

/** Deck house with doors, shutters and a painted dado. */
function house(b: Batcher, x: number, y: number, z: number, w: number, h: number, d: number, wall: number, accent: number, windows: number) {
  b.box('metalPaint', x, y, z, w, h, d, { color: wall, skip: '+y' });
  b.box('metalPaint', x, y, z, w + 0.03, 0.62, d + 0.03, { color: accent, skip: '+y' });
  b.box('metalPaint', x, y + 0.62, z, w + 0.05, 0.07, d + 0.05, { color: 0xffffff });
  for (const sd of [-1, 1]) {
    b.push(x + (sd * w) / 2, y, z, (sd * Math.PI) / 2);
    for (let i = 0; i < windows; i++) {
      const u = (i - (windows - 1) / 2) * (d / windows), ww = Math.min(0.8, (d / windows) * 0.62);
      b.quad('windowDark', [u - ww / 2, 0.95, 0.03], [u + ww / 2, 0.95, 0.03], [u + ww / 2, 1.6, 0.03], [u - ww / 2, 1.6, 0.03], { color: 0x203040 + i * 0x331b0d + (sd > 0 ? 0x5a00 : 0) });
      trim(b, 'metalPaint', [[u - ww / 2, 0.95], [u + ww / 2, 0.95], [u + ww / 2, 1.6], [u - ww / 2, 1.6]].reverse() as P2[], 0.07, 0.05, { color: accent, closed: true, z: 0.01 });
    }
    b.pop();
  }
  for (const f of [-1, 1]) {
    b.push(x, y, z + (f * d) / 2, f > 0 ? 0 : Math.PI);
    b.box('metalPaint', -w * 0.18, 0.04, 0.03, 0.78, 1.82, 0.05, { color: shade(accent, 0.8), bottom: true });
    b.box('metalPaint', -w * 0.18, 1, 0.06, 0.5, 0.6, 0.03, { color: shade(accent, 1.15), bottom: true });
    ball(b, 'metalPaint', -w * 0.18 + 0.28, 0.95, 0.09, 0.035, C.gold);
    b.quad('windowDark', [w * 0.12, 0.95, 0.03], [w * 0.36, 0.95, 0.03], [w * 0.36, 1.6, 0.03], [w * 0.12, 1.6, 0.03], { color: 0x90a0ff });
    b.pop();
  }
}

/** Glazed wheelhouse with a raked, three-sided front. */
function wheelhouse(b: Batcher, y: number, z: number, w: number, wall: number, accent: number) {
  const h = H - 0.24, d = 2.1, c = 0.55;
  const low: P2[] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2 - c], [w / 2 - c, d / 2], [-w / 2 + c, d / 2], [-w / 2, d / 2 - c]];
  const at = ([x, q]: P2, t: number): V3 => [x, y + h * t, z + q + (q > 0 ? 0.22 * (1 - Math.abs(t * 2 - 1)) : 0)];
  for (let i = 0; i < 6; i++) {
    const p = low[(i + 1) % 6], q = low[i];
    b.quad('metalPaint', at(p, 0), at(q, 0), at(q, 0.42), at(p, 0.42), { color: i % 2 ? shade(wall, 0.97) : wall });
    b.quad('metalPaint', at(p, 0.82), at(q, 0.82), at(q, 1), at(p, 1), { color: wall });
    b.quad(i ? 'windowDark' : 'metalPaint', at(p, 0.42), at(q, 0.42), at(q, 0.82), at(p, 0.82), { color: i ? 0x70503a + i * 0x1c2a11 : wall });
    b.tube('metalPaint', at(q, 0), at(q, 0.42), 0.045, 4, { color: accent });
    b.tube('metalPaint', at(q, 0.42), at(q, 0.82), 0.04, 4, { color: accent });
    b.tube('metalPaint', at(p, 0.42), at(q, 0.42), 0.04, 4, { color: accent });
    b.tube('metalPaint', at(p, 0.82), at(q, 0.82), 0.035, 4, { color: accent });
    if (i === 3) for (const t of [1 / 3, 2 / 3]) {
      const m = (k: number): V3 => { const [a, e] = [at(p, k), at(q, k)]; return [a[0] + (e[0] - a[0]) * t, a[1], a[2] + 0.01]; };
      b.tube('metalPaint', m(0.42), m(0.82), 0.025, 4, { color: accent });
    }
  }
  b.box('metalPaint', 0, y + h * 0.12, z + d / 2 + 0.1, 0.5, 0.5, 0.03, { color: accent, bottom: true });
}

/** Auriverde, streaming aft from a staff at the local origin. */
function brazil(b: Batcher, x: number, y: number, z: number) {
  const at = (o: number) => (u: number, v: number): V3 => [x + o, y + v * 1.02, z - u * 1.5];
  flagPatch(b, [[0, 0], [0.33, 0], [0.66, 0], [1, 0], [1, 1], [0.66, 1], [0.33, 1], [0, 1]], at(0), 0x139a45);
  for (const o of [-0.014, 0.014]) {
    flagPatch(b, [[0.1, 0.5], [0.5, 0.1], [0.9, 0.5], [0.5, 0.9]], at(o), 0xffdf1a);
    flagPatch(b, ngon(12, 0.19).map(([p, q]): [number, number] => [0.5 + p, 0.5 + q * 1.45]), at(o * 2), 0x17308a);
  }
}

// ---------------------------------------------------------------- small craft

interface OpenHull {
  L: number;
  B: number;
  depth: number;
  outer: number;
  stripe: number;
  inner: number;
  /** 0 = pointed at both ends, 1 = square transom. */
  transom: number;
}

function openHull(b: Batcher, o: OpenHull) {
  const N = 12, T = Array.from({ length: N + 1 }, (_, i) => i / N), m = 'metalPaint' as const;
  const beam = (t: number) => (o.B / 2) * (o.transom ? (0.9 + 0.1 * smoothstep(0, 0.3, t)) * (1 - 0.97 * clamp((t - 0.5) / 0.5) ** 2.1) : Math.max(0.03, Math.sin(Math.PI * clamp(t, 0.012, 0.988)) ** 0.62));
  const top = (t: number) => o.depth * (0.78 + (o.transom ? 0.62 * clamp((t - 0.45) / 0.55) ** 2 : 0.75 * Math.abs(2 * t - 1) ** 2.6));
  const z = (t: number) => -o.L / 2 + o.L * t;
  for (const sd of [-1, 1]) {
    const at = (t: number, f: number, k: number): V3 => [sd * beam(t) * k, f < 0 ? -0.16 : top(t) * f, z(t)];
    loft(b, m, [T.map((t) => at(t, -1, 0.3)), T.map((t) => at(t, 0, 0.72)), T.map((t) => at(t, 0.55, 0.92)), T.map((t) => at(t, 1, 1))], { flip: sd > 0, color: (j) => [shade(o.outer, 0.6), o.outer, o.stripe][j] });
    loft(b, m, [T.map((t) => at(t, 1, 0.93)), T.map((t) => at(t, 0.4, 0.78)), T.map((t): V3 => [0, 0.03, z(t)])], { flip: sd > 0, color: (j) => shade(o.inner, j ? 0.75 : 0.9) });
    loft(b, m, [T.map((t) => at(t, 1, 1)), T.map((t) => at(t, 1.001, 0.93))], { flip: sd > 0, color: shade(o.stripe, 1.12) });
  }
  if (o.transom) {
    const w = beam(0);
    b.quad(m, [w * 0.72, 0, -o.L / 2], [-w * 0.72, 0, -o.L / 2], [-w, top(0), -o.L / 2], [w, top(0), -o.L / 2], { color: o.outer });
    b.quad(m, [-w * 0.72, 0, -o.L / 2 + 0.02], [w * 0.72, 0, -o.L / 2 + 0.02], [w, top(0), -o.L / 2 + 0.02], [-w, top(0), -o.L / 2 + 0.02], { color: o.inner });
  }
  return { beam, top, z };
}

/** Dugout with painted sheer, thwarts, paddles and whatever its owner left inside. */
export function canoe(b: Batcher, seed: number) {
  const rng = new Rng(seed);
  const L = rng.range(5.2, 7), stripe = rng.pick([C.red, C.blue, C.gold, C.teal, C.white, C.orange]);
  const h = openHull(b, { L, B: 0.98, depth: 0.5, outer: rng.pick([0xc9a27a, 0x8fc0b0, 0xe8d8b0, 0x6f9ac0, 0xb98a60]), stripe, inner: 0xc09a70, transom: 0 });
  for (const t of [0.26, 0.5, 0.74]) b.box('woodPlank', 0, h.top(t) * 0.72, h.z(t), h.beam(t) * 1.75, 0.04, 0.24, { color: 0xd8b48a, bottom: true });
  for (const k of [0, 1]) {
    const x = 0.12 - k * 0.3, z0 = -L * 0.3 + k * 0.4;
    b.tube('woodPlank', [x, 0.42, z0], [x + 0.08, 0.44, z0 + 1.35], 0.017, 4, { color: 0xb98a5c });
    b.box('woodPlank', x + 0.1, 0.42, z0 + 1.52, 0.17, 0.02, 0.4, { color: stripe, bottom: true });
  }
  if (rng.chance(0.55)) {
    // "Rabeta": long-tail motor.
    const z = -L / 2 + 0.5;
    b.box('metalPaint', 0, h.top(0.1) * 0.86, z, 0.32, 0.3, 0.38, { color: 0xd23a2a });
    b.cyl('metalPaint', 0, h.top(0.1) * 0.86 + 0.3, z, 0.09, 0.09, 0.12, 7, { color: 0x2a2a2a });
    b.tube('metalPaint', [0, h.top(0.1) + 0.1, z - 0.15], [0, 0.05, z - 2.3], 0.025, 5, { color: 0xb8bcc0 });
  }
  if (rng.chance(0.6)) {
    b.push(0.05, 0.1, L * 0.12);
    b.sphere('fabric', 0, 0, 0, 0.34, 0.24, 0.5, 8, { color: rng.pick([0x3f8f7a, 0x5fa0c8, 0xe8e0c8]) });
    b.pop();
    b.lathe('plastic', 0, 0.06, -L * 0.13, [[0.17, 0], [0.21, 0.3], [0.19, 0.29], [0.15, 0.02]], 9, { color: rng.pick([C.blue, C.gold, C.red]) });
  }
  b.tube(ROPE, [0, h.top(0.97), h.z(0.97)], [0.3, -0.1, h.z(1) + 0.9], 0.016, 3);
}

/** Aluminium speedboat with an outboard; `canopy` adds the taxi awning. */
export function voadeira(b: Batcher, canopy: number | null, stripe: number) {
  const L = 6.4;
  const h = openHull(b, { L, B: 1.85, depth: 0.72, outer: 0xc4ccd0, stripe, inner: 0x9fb0b6, transom: 1 });
  for (const t of [0.2, 0.38, 0.56]) {
    b.box('metalPaint', 0, 0.3, h.z(t), h.beam(t) * 1.7, 0.07, 0.42, { color: stripe, bottom: true });
    b.box('metalPaint', 0, 0.37, h.z(t) - 0.2, h.beam(t) * 1.6, 0.34, 0.05, { color: shade(stripe, 1.1), bottom: true });
  }
  // Outboard.
  b.box('metalPaint', 0, 0.72, -L / 2 - 0.22, 0.36, 0.42, 0.5, { color: 0x24282c });
  b.box('metalPaint', 0, 0.86, -L / 2 - 0.22, 0.37, 0.07, 0.51, { color: stripe });
  b.box('metalPaint', 0, -0.35, -L / 2 - 0.24, 0.12, 1.08, 0.24, { color: 0x3a4046 });
  b.tube('metalPaint', [0, 0.95, -L / 2 + 0.05], [0.12, 1.02, -L / 2 + 0.55], 0.025, 4, { color: 0x24282c });
  drum(b, 0.5, 0.05, -L / 2 + 0.6, 0xd23a2a, null, 0.15, 0.32, 8);
  // Curved windscreen.
  const wz = h.z(0.68), ww = h.beam(0.68);
  for (const [x0, x1, z0, z1] of [[-ww, -ww * 0.45, wz - 0.25, wz], [-ww * 0.45, ww * 0.45, wz, wz], [ww * 0.45, ww, wz, wz - 0.25]]) leaf(b, 'windowDark', [x0, 0.72, z0], [x1, 0.72, z1], [x1 * 0.94, 1.1, z1 - 0.2], [x0 * 0.94, 1.1, z0 - 0.2], 0x203844);
  if (canopy !== null) {
    for (const sd of [-1, 1]) for (const t of [0.12, 0.62]) b.tube('metalPaint', [sd * h.beam(t) * 0.95, 0.55, h.z(t)], [sd * 0.8, 1.95, h.z(t)], 0.02, 4, { color: 0xdfe3e6 });
    const n = 6;
    for (let i = 0; i < n; i++) {
      const [z0, z1] = [h.z(0.1) + (i * L * 0.55) / n, h.z(0.1) + ((i + 1) * L * 0.55) / n];
      const col = i % 2 ? 0xffffff : canopy;
      b.quad('fabric', [0, 2.12, z0], [0, 2.12, z1], [0.88, 1.93, z1], [0.88, 1.93, z0], { color: col });
      b.quad('fabric', [-0.88, 1.93, z0], [-0.88, 1.93, z1], [0, 2.12, z1], [0, 2.12, z0], { color: col });
    }
  }
}

/** Steel deck barge stacked with containers. */
export function barge(b: Batcher, signs: Signs) {
  const L = 27, B = 9, D = 1.35, rust = 0x8a4a30;
  const side: P2[] = [[-L / 2, D], [-L / 2 + 2.4, -0.6], [L / 2 - 2.4, -0.6], [L / 2, D]];
  for (const sd of [-1, 1]) {
    b.push((sd * B) / 2, 0, 0, (sd * Math.PI) / 2);
    const p = sd > 0 ? side.map(([z, y]): P2 => [-z, y]).reverse() : side;
    b.quad('metalPaint', [p[1][0], p[1][1], 0], [p[2][0], p[2][1], 0], [p[3][0], p[3][1], 0], [p[0][0], p[0][1], 0], { color: rust });
    b.box('metalPaint', 0, D - 0.25, 0.04, L - 0.3, 0.25, 0.1, { color: C.gold, bottom: true });
    for (let i = 0; i < 9; i++) b.box('metalPaint', -L / 2 + 2.6 + i * 2.7, 0, 0.05, 0.12, D, 0.1, { color: shade(rust, 0.8) });
    b.pop();
    for (let i = 0; i < 5; i++) tyre(b, sd * (B / 2 + 0.16), 0.75, -10 + i * 5, 'x', 0.42);
    railing(b, 'metalPaint', [[sd * (B / 2 - 0.15), D, -L / 2 + 0.4], [sd * (B / 2 - 0.15), D, L / 2 - 0.4]], { h: 0.8, color: C.gold, post: 2.6 });
  }
  for (const f of [-1, 1]) b.quad('metalPaint', [f * (B / 2), D, f * (L / 2)], [-f * (B / 2), D, f * (L / 2)], [-f * (B / 2), -0.6, f * (L / 2 - 2.4)], [f * (B / 2), -0.6, f * (L / 2 - 2.4)], { color: shade(rust, 0.9) });
  b.box('metalPaint', 0, D - 0.04, 0, B, 0.04, L, { color: 0x6a4436 });
  for (const sd of [-1, 1]) {
    b.push(sd * (B / 2 + 0.13), 0.32, 5, (sd * Math.PI) / 2);
    signs.quad(b, 'tracaja', 0, 0, 0, 4.2, 0.72);
    b.pop();
  }
  const cols = [0xc4361e, 0x1c6fb8, 0x2f8a4a, 0xe8a51c, 0x1c6fb8, 0xc4361e, 0x8a8f94];
  const spots: [number, number, number][] = [[-2.3, 0, -8.6], [-2.3, 0, -2.2], [-2.3, 0, 4.2], [2.3, 0, -8.6], [2.3, 0, -2.2], [-2.3, 1, -5.6], [2.3, 1, -8.6]];
  spots.forEach(([x, k, z], i) => container(b, signs, x, D + k * 2.6, z, cols[i], i % 7 === 0 || i === 5 ? 'navega' : i === 1 || i === 4 ? 'cargas' : null));
  for (let i = 0; i < 4; i++) drum(b, 1.6 + (i % 2) * 0.7, D, 6.6 + Math.floor(i / 2) * 0.7, [C.blue, C.red, C.gold, C.blue][i]);
  const rng = new Rng(8);
  sackPile(b, 2.6, D, 9.6, 3, 2, 3, rng);
}

function container(b: Batcher, signs: Signs, x: number, y: number, z: number, color: number, logo: SignKey | null) {
  const w = 2.44, h = 2.56, d = 6.06;
  b.push(x, y, z);
  for (const sd of [-1, 1]) {
    b.push((sd * w) / 2, 0, 0, (sd * Math.PI) / 2);
    corrugated(b, 'metalPaint', 0, 0.12, 0, d - 0.2, h - 0.24, 13, color);
    b.box('metalPaint', 0, 0, 0, d, 0.13, 0.06, { color: shade(color, 0.8), bottom: true });
    b.box('metalPaint', 0, h - 0.13, 0, d, 0.13, 0.06, { color: shade(color, 0.85), bottom: true });
    if (logo) signs.quad(b, logo, 0, 0.85, 0.03, 3.6, 0.94);
    b.pop();
  }
  b.push(0, 0, -d / 2, Math.PI);
  corrugated(b, 'metalPaint', 0, 0, 0, w, h, 5, shade(color, 0.95));
  b.pop();
  b.push(0, 0, d / 2);
  b.box('metalPaint', 0, 0, -0.03, w, h, 0.05, { color: shade(color, 0.95), bottom: true });
  for (const q of [-0.85, -0.3, 0.3, 0.85]) b.tube('metalPaint', [q, 0.1, 0.04], [q, h - 0.1, 0.04], 0.025, 4, { color: 0xc8ccd0 });
  b.box('metalPaint', 0, 0.05, 0.01, 0.03, h - 0.1, 0.02, { color: shade(color, 0.6) });
  b.pop();
  b.box('metalPaint', 0, h - 0.03, 0, w, 0.03, d, { color: shade(color, 0.9) });
  for (const i of [-1, 1]) for (const k of [-1, 1]) b.box('metalPaint', i * (w / 2 - 0.06), 0, k * (d / 2 - 0.06), 0.14, h, 0.14, { color: shade(color, 0.78) });
  b.pop();
}
