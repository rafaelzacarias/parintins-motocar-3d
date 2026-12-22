/** Facade composers. Each one fills a street segment; the kit frame must already be the segment's (Kit.onSeg). */
import { clamp } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { MatName } from '../../gfx/materials';
import { BANDS, type Cell, FAIXAS, FLAGS, MURALS, SHELVES, type Sign, UNLIT } from './art';
import { acUnit, downpipe, lamp, meter, plant, steps } from './clutter';
import { counter, goods } from './goods';
import { balustrade, bx, face, type Hole, type Kit, parapet, plate, type Profile, profile, type Seg, strip, stripPath, wall } from './kit';
import { awning, doorAt, type DoorStyle, gate, glazingAt, railing, shutterAt, windowAt, type WinOpts, type WinStyle } from './openings';
import { type Look, luma, mix } from './palette';
import { groundOf, type Site } from './site';

/** Ground height under a point of a segment. */
export const segGround = (s: Site, g: Seg, x: number, z = 0) => {
  const t = x / g.len + 0.5, nx = Math.sin(g.yaw), nz = Math.cos(g.yaw);
  return groundOf(s, g.x0 + (g.x1 - g.x0) * t + nx * z, g.z0 + (g.z1 - g.z0) * t + nz * z);
};

/** Centres for a row of openings, evenly spaced with a little human error. */
export function spread(rng: Rng, L: number, widths: number[]): number[] {
  const free = L - widths.reduce((a, b) => a + b, 0), gap = free / (widths.length + 1);
  let x = -L / 2;
  return widths.map((w) => {
    x += gap + w;
    return x - w / 2 + rng.range(-0.18, 0.18) * Math.min(gap, 0.9);
  });
}

export const emblemOf = (lk: Look) => (lk.team === 'garantido' ? 'heart' : 'star');
export const teamColor = (lk: Look) => (lk.team === 'garantido' ? 0xd7141a : 0x0f4fc4);

export function winOpts(rng: Rng): WinOpts {
  const style = rng.pick<WinStyle>(['louver', 'louver', 'casement', 'slide', 'slide', 'grid', 'closed']);
  const o: WinOpts = { style, trim: rng.pick([0.05, 0.07, 0.09]) };
  if (style !== 'louver' && style !== 'closed' && rng.chance(0.32)) o.grille = rng.int(0, 4);
  o.hood = rng.chance(0.14);
  o.flowers = rng.chance(0.08);
  return o;
}

// ---------------------------------------------------------------- homes

const PATTERNS: [max: number, plain: string[], garage: string[]][] = [
  [3.6, ['D', 'W'], ['D']],
  [5.3, ['DW', 'WD'], ['DW', 'GD']],
  [7.4, ['WDW', 'DWW', 'WWD'], ['GD', 'DG']],
  [9.8, ['WDWW', 'WWDW', 'DWWW'], ['GDW', 'GWD', 'WDG']],
  [99, ['WWDWW', 'WDWWD', 'WWWDW'], ['GWDW', 'GDWW', 'WWDG']],
];

export interface HomeOpts {
  /** Floor level, top of the wall, bottom of the wall. */
  y0: number;
  y1: number;
  low: number;
  win: WinOpts;
  door: DoorStyle;
  garage?: boolean;
  /** Tall colonial openings. */
  tall?: boolean;
  arch?: number;
  band?: boolean;
  pattern?: string;
  mat?: MatName;
  /** Bare walls (raw brick) skip trims and paint. */
  bare?: boolean;
}

export function homeFront(k: Kit, s: Site, g: Seg, o: HomeOpts, lk = s.look) {
  const rng = s.rng, L = g.len;
  const row = PATTERNS.find((p) => L < p[0])!;
  const pattern = o.pattern ?? rng.pick(o.garage ? row[2] : row[1]);
  const ww = o.tall ? 1.05 : rng.pick([1.15, 1.3, 1.5]);
  const widths = [...pattern].map((c) => (c === 'D' ? (o.tall ? 1.1 : 0.95) : c === 'G' ? Math.min(2.7, L * 0.44) : Math.min(ww, L * 0.42)));
  const xs = spread(rng, L, widths);
  const holes: Hole[] = [...pattern].map((c, i) => {
    if (c === 'D') return { x: xs[i], y: o.y0, w: widths[i], h: o.tall ? 2.7 : 2.15, arch: o.arch ? o.arch * widths[i] : 0 };
    if (c === 'G') { const y = segGround(s, g, xs[i]) + 0.04; return { x: xs[i], y, w: widths[i], h: Math.min(2.45, o.y1 - y - 0.4) }; }
    return o.tall ? { x: xs[i], y: o.y0 + 0.75, w: widths[i], h: 1.95, arch: o.arch ? o.arch * widths[i] : 0 } : { x: xs[i], y: o.y0 + 0.95, w: widths[i], h: 1.22 };
  });
  const m = o.mat ?? 'plaster';
  const band = o.band ? { h: o.y0 + 0.92, color: lk.base } : undefined;
  wall(k.base, m, -L / 2, L / 2, o.low, o.y1, 0, holes, lk.wall, { band, depth: 0.16, jamb: o.bare ? lk.wall : lk.trim });
  if (band) bx(k.det, 'plaster', -L / 2, L / 2, band.h, band.h + 0.07, 0, 0.035, lk.trim, 'ftb');
  [...pattern].forEach((c, i) => {
    const h = holes[i];
    if (c === 'W') windowAt(k, rng, h, 0, lk, o.bare ? { ...o.win, trim: 0, hood: false } : o.win, 0.16);
    else if (c === 'G') {
      face(k.base, 'plaster', h.x - h.w / 2, h.x + h.w / 2, h.y, h.y + h.h, -0.3, 0x2b2724);
      gate(k, h.x - h.w / 2 + 0.03, h.x + h.w / 2 - 0.03, h.y + 0.04, h.y + h.h - 0.05, -0.1, lk, rng.pick([0, 1, 2, 4]), rng.pick([1.1, 1.5, 2.15]));
    } else {
      doorAt(k, rng, h, 0, lk, o.door, 0.16, !o.bare);
      const gy = segGround(s, g, h.x);
      if (o.y0 - gy > 0.08) steps(k, h.x, h.w + 0.36, gy, o.y0, 0);
      const side = h.x > 0 ? -1 : 1;
      lamp(k, h.x + side * (h.w / 2 + 0.26), o.y0 + 1.85, 0);
      bx(k.det, 'fabric', h.x - 0.35, h.x + 0.35, o.y0, o.y0 + 0.02, -0.14, 0.24, rng.pick([0x7a3a1c, 0x1f6b50, 0xa3271a]), 'ft');
    }
  });
  return holes;
}

/** Second storey: windows, optional balcony, optional hanging AC. */
export function upperFront(k: Kit, s: Site, g: Seg, y0: number, y1: number, win: WinOpts, balcony: 'none' | 'rail' | 'masonry' | 'juliet', o: { arch?: number; tall?: boolean; ac?: number; margin?: number } = {}) {
  const rng = s.rng, lk = s.look, L = g.len;
  const n = Math.max(1, Math.round((L - 0.4) / 2.35));
  const door = balcony === 'rail' || balcony === 'masonry' ? rng.int(0, n - 1) : -1;
  const ww = Math.min(L * 0.5, rng.pick([1.1, 1.25, 1.45]));
  const widths = Array.from({ length: n }, (_, i) => (i === door ? 1.25 : ww));
  const xs = spread(rng, L, widths);
  const french = balcony === 'juliet';
  const holes: Hole[] = xs.map((x, i) => {
    const arch = o.arch ? o.arch * widths[i] : 0;
    return i === door || french ? { x, y: y0 + 0.04, w: widths[i], h: 2.15, arch } : { x, y: y0 + (o.tall ? 0.6 : 0.92), w: widths[i], h: o.tall ? 1.6 : 1.2, arch };
  });
  wall(k.base, 'plaster', -L / 2, L / 2, y0, y1, 0, holes, lk.wall, { depth: 0.16, jamb: lk.trim });
  holes.forEach((h, i) => {
    if (i === door || french) doorAt(k, rng, h, 0, lk, rng.pick(['double', 'louver']), 0.16);
    else windowAt(k, rng, h, 0, lk, win, 0.16);
    if (french) { railing(k.det, h.x - h.w / 2 - 0.1, h.x + h.w / 2 + 0.1, y0, 1, 0.24, lk.iron, 2); bx(k.base, 'plaster', h.x - h.w / 2 - 0.15, h.x + h.w / 2 + 0.15, y0 - 0.12, y0, 0, 0.3, lk.trim, 'flrtb'); }
    else if (o.ac && i !== door && rng.chance(o.ac)) acUnit(k, h.x, y0 + 0.14, 0.02);
    else if (balcony === 'none' && rng.chance(0.22)) k.art(false, FLAGS[lk.team === 'garantido' ? 0 : 1], h.x - 0.32, h.y - 1.3, 0.14, 0.64, 1.28, UNLIT);
  });
  if (balcony === 'none' || french) return;
  const e = L / 2 - (o.margin ?? 0.12), out = 1;
  bx(k.base, 'plaster', -e, e, y0 - 0.16, y0, 0, out, lk.trim, 'flrtb', 'concrete', 0xd8cbb8);
  for (let x = -e + 0.3, st = (2 * e - 0.6) / Math.max(1, Math.round((2 * e) / 2.4)); x <= e - 0.29; x += st) bx(k.det, 'plaster', x - 0.09, x + 0.09, y0 - 0.42, y0 - 0.16, 0, out * 0.7, lk.trim, 'flrb');
  if (balcony === 'masonry') balustrade(k, -e, e, y0, 0.95, out - 0.1, lk.trim, lk.trim);
  else railing(k.det, -e, e, y0, 1, out - 0.05, lk.iron, rng.int(0, 2));
  for (const q of [-1, 1]) {
    k.push(q * (e - 0.05), 0, out / 2, (q * Math.PI) / 2);
    if (balcony === 'masonry') bx(k.base, 'plaster', -out / 2, out / 2, y0, y0 + 0.95, -0.06, 0.05, lk.trim, 'fkt');
    else railing(k.det, -out / 2, out / 2, y0, 1, 0, lk.iron, 0);
    k.pop();
  }
  const fest = rng.next(), own = lk.team === 'garantido' ? 0 : 1, fw = Math.min(3.2, e * 1.5);
  if (fest < 0.25) k.art(false, FAIXAS[rng.chance(0.7) ? own : rng.int(2, 3)], -fw / 2, y0 + 0.2, out + 0.03, fw, fw / FAIXAS[0].aspect, UNLIT);
  else if (fest < 0.5) for (const x of [-e * 0.55, e * 0.55 - 0.64]) k.art(false, FLAGS[own], x, y0 - 0.32, out + 0.03, 0.64, 1.26, UNLIT);
  if (rng.chance(0.45)) for (let i = 0, m = rng.int(1, 2); i < m; i++) plant(k, rng, -e + 0.4 + rng.next() * (2 * e - 0.8), y0, 0.68, rng.range(0.8, 1.2));
}

/** Quiet side of a corner building: a window or two, a mural or a frieze. */
export function flankFront(k: Kit, s: Site, g: Seg, o: HomeOpts, art: boolean) {
  const rng = s.rng, lk = s.look, L = g.len;
  const n = Math.max(1, Math.round(L / 3.4));
  const xs = spread(rng, L, Array(n).fill(1.3));
  const m = art && n > 1 ? rng.int(0, n - 1) : -1;
  const holes: Hole[] = [];
  xs.forEach((x, i) => { if (i !== m) holes.push(o.tall ? { x, y: o.y0 + 0.75, w: 1.05, h: 1.95, arch: o.arch ? o.arch * 1.05 : 0 } : { x, y: o.y0 + 0.95, w: 1.3, h: 1.22 }); });
  const band = o.band ? { h: o.y0 + 0.92, color: lk.base } : undefined;
  wall(k.base, o.mat ?? 'plaster', -L / 2, L / 2, o.low, o.y1, 0, holes, lk.wall, { band, depth: 0.16, jamb: lk.trim });
  for (const h of holes) {
    windowAt(k, rng, h, 0, lk, o.win, 0.16);
    if (rng.chance(0.3)) acUnit(k, h.x + rng.sign() * 1.25, o.y0 + 2.5, 0);
  }
  if (m >= 0) muralOn(k, rng, lk, xs[m], o.y0 + 0.35, 0.035, Math.min(2.5, o.y1 - o.y0 - 0.8));
  downpipe(k, -L / 2 + 0.25, o.low + 1, o.y1, 0, lk.trim);
  if (rng.chance(0.5)) meter(k, L / 2 - 0.5, o.y0 + 1.1, 0, o.y1);
}

/** Square mural matching the owner's boi, framed with a painted border. */
export function muralOn(k: Kit, rng: Rng, lk: Look, x: number, y: number, z: number, size: number) {
  const own = lk.team === 'garantido' ? [0, 2] : [1, 3];
  const c = MURALS[rng.chance(0.6) ? rng.pick(own) : rng.int(4, 7)];
  k.art(false, c, x - size / 2, y, z, size, size, UNLIT);
}

/** Geometric frieze running along a wall, cropped to keep its proportions. */
export function frieze(k: Kit, rng: Rng, lk: Look, x0: number, x1: number, y: number, h: number, z: number) {
  const c: Cell = BANDS[rng.chance(0.55) ? (lk.team === 'garantido' ? 0 : 1) : rng.int(2, 3)];
  const w = x1 - x0, part = Math.min(1, w / (h * c.aspect));
  k.art(false, c, x0, y, z, w, h, UNLIT, [c.u0, c.v0, c.u0 + (c.u1 - c.u0) * part, c.v1]);
}

// ---------------------------------------------------------------- crowns

export interface Crown {
  kind: Profile;
  h: number;
  relief: number;
  color: number;
  coping: number;
}

/** Relief drawn on a parapet, hand-made geometry in the taste of the 1950s. */
function relief(k: Kit, L: number, y: number, h: number, kind: number, lk: Look, c: Crown) {
  const b = k.det, m = 'plaster' as const, a = c.coping, d = luma(c.color) > 0.62 ? lk.accent : mix(c.color, 0xffffff, 0.55), cy = y + h * 0.42;
  const e = L * 0.42;
  switch (kind) {
    case 0: {
      const n = Math.max(3, Math.floor(e / 0.55) | 1), st = (2 * e) / n, q = Math.min(0.5, h * 0.6);
      for (let i = 0; i < n; i++) plate(b, m, 'diamond', -e + (i + 0.5) * st, cy - h * 0.08, 0, st * 0.8, q, 0.05, i % 2 ? a : d);
      break;
    }
    case 1: {
      const r = Math.min(h * 0.8, L * 0.2);
      plate(b, m, 'fan', 0, y + 0.02, 0, r * 0.9, r * 0.9, 0.07, d);
      for (let i = 1; i < 8; i++) { const t = (i / 8) * Math.PI, q = r * (i % 2 ? 0.95 : 1.1); strip(b, m, Math.cos(t) * r * 0.58, y + Math.sin(t) * r * 0.58, Math.cos(t) * q, y + 0.02 + Math.sin(t) * q, 0.045, 0.045, a); }
      for (const q of [-1, 1]) for (let i = 0; i < 3; i++) strip(b, m, q * (r * 1.3), y + 0.08 + i * 0.1, q * e * 1.05, y + 0.08 + i * 0.1, 0.035, 0.025, a);
      break;
    }
    case 2:
      for (let i = -3; i < 4; i++) { const t = h * (0.8 - Math.abs(i) * 0.13); bx(b, m, i * 0.24 - 0.07, i * 0.24 + 0.07, y - 0.1, y + t, 0, 0.06, i % 2 ? a : d, 'ft'); }
      for (const q of [-1, 1]) strip(b, m, q * 1.05, y + 0.12, q * e * 1.05, y + 0.12, 0.04, 0.04, a);
      break;
    case 3:
      for (let i = 0; i < 3; i++) { const w = e * (0.95 - i * 0.27), t = h * (0.62 - i * 0.15); stripPath(b, m, [[-w, y + 0.02], [-w, y + t * 0.55], [-w * 0.5, y + t * 0.55], [-w * 0.5, y + t], [w * 0.5, y + t], [w * 0.5, y + t * 0.55], [w, y + t * 0.55], [w, y + 0.02]], 0.045, 0.035, i % 2 ? d : a); }
      break;
    case 4: {
      const q = Math.min(0.75, h * 0.72);
      plate(b, m, 'dot', 0, y + h * 0.45, 0, q * 1.4, q * 1.4, 0.035, luma(c.color) > 0.75 ? lk.base : 0xfff6e6);
      plate(b, m, emblemOf(lk), 0, y + h * 0.45, 0.04, q, q, 0.05, teamColor(lk));
      for (const r of [-1, 1]) for (let i = 0; i < 2; i++) strip(b, m, r * q * 0.95, y + 0.1 + i * 0.13, r * e * 1.08, y + 0.1 + i * 0.13, 0.038, 0.032, a);
      break;
    }
    case 5: {
      const n = Math.max(3, Math.round(L / 1.1));
      for (let i = 0; i < n; i++) plate(b, m, 'dot', -e + (i * 2 * e) / (n - 1), y + 0.14, 0, 0.36, 0.36, 0.05, i % 2 ? d : a);
      break;
    }
    default: {
      const n = Math.max(6, Math.round(L / 0.7)), t = Math.min(0.34, h * 0.4);
      stripPath(b, m, Array.from({ length: n + 1 }, (_, i) => [-e + (i * 2 * e) / n, y - 0.02 + (i % 2 ? t : 0)] as [number, number]), 0.04, 0.04, a);
      strip(b, m, -e, y + t + 0.12, e, y + t + 0.12, 0.04, 0.03, d);
    }
  }
}

export function makeCrown(rng: Rng, lk: Look): Crown {
  return {
    kind: rng.pick<Profile>(['step', 'step', 'gable', 'curve', 'bell', 'crest', 'slant', 'deco', 'deco', 'flat']),
    h: rng.range(0.75, 1.35), relief: rng.int(0, 7),
    color: rng.chance(0.55) ? lk.wall : rng.chance(0.5) ? lk.base : lk.trim,
    coping: rng.chance(0.7) ? lk.trim : lk.accent,
  };
}

/** Cornice plus shaped parapet above a facade whose wall ends at y. */
export function crown(k: Kit, g: Seg, y: number, c: Crown, lk: Look, main: boolean) {
  const L = g.len;
  bx(k.base, 'plaster', -L / 2, L / 2, y - 0.14, y + 0.02, 0, 0.13, c.coping, 'ftb');
  const h = main ? c.h : c.h * 0.6;
  parapet(k.base, 'plaster', profile(main ? c.kind : 'flat', L, h), y, 0, c.color, c.coping);
  if (main && L > 3 && c.relief < 7) relief(k, L, y + 0.06, c.kind === 'flat' ? h * 0.5 : h, c.relief, lk, c);
}

/** Closes the back and sides of a flush building and lays its flat roof at y, hidden behind low copings. */
export function closeFlush(k: Kit, s: Site, y: number, low: number, roof: 'slab' | 'zinc', lip = 0.3) {
  const lk = s.look;
  for (const g of s.blind) {
    k.onSeg(g);
    face(k.base, lk.sideMat, -g.len / 2, g.len / 2, low, y + lip, 0, lk.side);
    bx(k.base, 'concrete', -g.len / 2, g.len / 2, y, y + lip, -0.14, 0.02, 0xcfc8ba, 'kt');
    k.pop();
  }
  k.base.poly(roof === 'zinc' ? 'zinc' : 'concrete', s.ring, y + 0.01, { color: roof === 'zinc' ? lk.zinc : 0xc9c2b4 });
}

/** Colliders of a flush building: the main box plus slabs behind the corner facades. */
export function solidFlush(k: Kit, s: Site, h: number) {
  const base = s.lo - 0.5;
  k.solid(0, base, -s.D / 2, s.W, h - base, s.D);
  if (!s.corner) return;
  for (const g of s.segs) {
    k.onSeg(g);
    k.solid(0, base, -0.3, g.len, h - base, 0.6);
    k.pop();
  }
}

// ---------------------------------------------------------------- shops

/** Board spanning x0..x1: the lettering keeps its proportions, the plain edge column fills the rest. */
export function signboard(k: Kit, sg: Sign, x0: number, x1: number, y: number, h: number, z: number, box: number) {
  const w = x1 - x0, aw = Math.min(w, h * sg.cell.aspect), a = (x0 + x1 - aw) / 2, c = sg.cell, e = 0.0008;
  k.art(true, c, a, y, z + box, aw, h);
  if (w - aw > 0.02) {
    k.art(true, c, x0, y, z + box, a - x0, h, 0xffffff, [c.u0 + e, c.v0, c.u0 + e, c.v1]);
    k.art(true, c, a + aw, y, z + box, a - x0, h, 0xffffff, [c.u1 - e, c.v0, c.u1 - e, c.v1]);
  }
  if (box > 0) bx(k.base, 'metalPaint', x0, x1, y, y + h, z, z + box, sg.bg, 'lrtb');
}

/** Square pictogram board sticking out over the pavement. */
export function bladeSign(k: Kit, sg: Sign, x: number, y: number, s = 0.78) {
  bx(k.det, 'metalPaint', x - 0.02, x + 0.02, y + s, y + s + 0.05, 0, s + 0.3, 0x2a2a2e, 'flrb');
  for (const q of [-1, 1]) {
    k.push(x, y, 0.25 + s / 2, (q * Math.PI) / 2);
    k.art(false, sg.badge, -s / 2, 0, 0.05, s, s);
    if (q > 0) bx(k.det, 'metalPaint', -s / 2 - 0.03, s / 2 + 0.03, -0.03, s + 0.03, -0.045, 0.045, sg.accent, 'fklrb');
    k.pop();
  }
}

export interface ShopOpts {
  y0: number;
  /** Top of the wall. */
  y1: number;
  low: number;
  sign: Sign;
  style: 'rollup' | 'glazed' | 'bar' | 'arcade';
  awning: number;
  main: boolean;
  /** Painted straight on the wall instead of a boxed board. */
  painted: boolean;
  lamps?: boolean;
}

/** Height of the openings, of the sign's lower edge and of the sign itself. */
export function shopHeights(L: number, sign: Sign, awn: number) {
  const ho = 2.75, hs = clamp((L - 0.3) / sign.cell.aspect, 0.72, 1.3);
  return { ho, ys: ho + (awn ? 0.56 : 0.2), hs };
}

function interior(k: Kit, h: Hole, sg: Sign, depth: number) {
  const a = h.x - h.w / 2 - 0.25, c = h.x + h.w / 2 + 0.25, t = h.y + h.h + 0.02, z1 = -0.16, z0 = -depth;
  k.art(true, SHELVES[sg.shelf], a, h.y, z0, c - a, t - h.y);
  const b = k.base;
  const u = SHELVES[sg.shelf], part: [number, number, number, number] = [u.u0, u.v0, u.u0 + (u.u1 - u.u0) * Math.min(1, (depth - 0.16) / (t - h.y)), u.v1];
  for (const q of [-1, 1]) {
    k.push(q < 0 ? a : c, 0, (z0 + z1) / 2, (-q * Math.PI) / 2);
    k.art(true, u, (z0 - z1) / 2, h.y, 0, z1 - z0, t - h.y, 0xe2e2e2, part);
    k.pop();
  }
  b.quad('plaster', [a, t, z0], [c, t, z0], [c, t, z1], [a, t, z1], { color: 0xcfc4ae });
  b.quad('tileWall', [a, h.y + 0.01, z1], [c, h.y + 0.01, z1], [c, h.y + 0.01, z0], [a, h.y + 0.01, z0], { color: 0xd8c0a0 });
}

export function shopFront(k: Kit, s: Site, g: Seg, o: ShopOpts) {
  const rng = s.rng, lk = s.look, L = g.len, sg = o.sign;
  const { ho, ys, hs } = shopHeights(L, sg, o.awning);
  const n = clamp(Math.round(L / (o.style === 'arcade' ? 2.5 : 3.3)), 1, 6);
  const pier = L < 4 ? 0.42 : rng.range(0.42, 0.62), w = (L - pier * (n + 1)) / n;
  const arch = o.style === 'arcade' ? Math.min(0.5, w * 0.3) : 0;
  const holes: Hole[] = Array.from({ length: n }, (_, i) => ({ x: -L / 2 + pier + w / 2 + i * (w + pier), y: o.y0, w, h: ho - arch, arch }));
  const tiled = rng.chance(0.3);
  const band = { h: o.y0 + (tiled ? 1.05 : 0.7), color: tiled ? rng.pick([0xf4f1e6, 0xbfe0ea, 0xf2d9b0, lk.trim]) : lk.base, mat: tiled ? ('tileWall' as const) : undefined };
  const yb = o.y0 + ys, wide = o.painted && o.main;
  wall(k.base, 'plaster', -L / 2, L / 2, o.low, wide ? yb : o.y1, 0, holes, lk.wall, { band, depth: 0.2, jamb: lk.trim });
  if (wide) { face(k.base, 'plaster', -L / 2, L / 2, yb + hs, o.y1, 0, lk.wall); signboard(k, sg, -L / 2, L / 2, yb, hs, 0, 0); }
  else signboard(k, sg, -L / 2 + 0.12, L / 2 - 0.12, yb, hs, 0.02, 0.13);

  const shut = rng.chance(0.4) ? mix(sg.bg, 0xffffff, 0.1) : rng.pick([0xd8dcde, lk.accent, lk.base, 0xb8c4cc]);
  const openAt = rng.int(0, n - 1);
  const free: Hole[] = [];
  holes.forEach((h, i) => {
    const r = rng.next();
    if (o.style === 'glazed' && !(n > 2 && r < 0.25)) { glazingAt(k, rng, h, 0, rng.chance(0.5) ? 0xe9ecee : 0x3a3a3e, i === openAt, 0.18); return; }
    if (o.style === 'arcade' && i !== openAt) { doorAt(k, rng, h, 0, lk, r < 0.5 ? 'double' : 'louver', 0.2, true); return; }
    const open = i === openAt || o.style === 'bar' ? (r < 0.3 ? rng.range(0.42, 0.6) : 1) : r < 0.45 ? 0 : r < 0.7 ? rng.range(0.38, 0.62) : 1;
    if (open > 0) {
      interior(k, h, sg, 1.75);
      counter(k, rng, h.x - h.w / 2, h.x + h.w / 2, h.y, -0.68, -0.2, rng.pick([lk.base, sg.bg, 0xf4f1e6, lk.accent]));
    } else free.push(h);
    if (arch) return;
    shutterAt(k, h, 0, shut, open, 0.16);
  });

  if (o.awning) {
    const c1 = rng.chance(0.6) ? sg.bg : lk.accent, c2 = luma(c1) > 0.8 ? sg.accent : 0xfff6e6, y = o.y0 + ho + 0.5;
    const out = L < 4.5 ? 0.9 : rng.range(1.15, 1.45);
    const e = L / 2 - (s.corner ? 0.35 : 0.12);
    awning(k.base, -e, e, y, 0.02, out, 0.36, c1, c2, o.awning > 1);
    for (const x of [-e + 0.05, e - 0.05]) k.det.tube('metalPaint', [x, y - 0.36, out], [x, y - 0.55, 0.02], 0.014, 4, { color: 0x4a4a4e });
  }
  if (o.lamps) for (let i = 0, m = Math.max(2, Math.round(L / 3)); i < m; i++) {
    const x = -L / 2 + ((i + 0.5) * L) / m, y = yb + hs;
    k.det.tube('metalPaint', [x, y + 0.02, 0.05], [x, y + 0.22, 0.5], 0.016, 3, { color: 0x2a2a2e });
    bx(k.det, 'lampGlow', x - 0.09, x + 0.09, y + 0.12, y + 0.16, 0.42, 0.56, 0xffffff, 'fb');
    bx(k.det, 'metalPaint', x - 0.11, x + 0.11, y + 0.16, y + 0.23, 0.4, 0.58, 0x2a2a2e, 'ft');
  }
  // Goods stand in front of closed bays and piers, never across an open counter.
  if (o.main && sg.goods !== 'none') {
    const spots = free.length ? free.map((h) => ({ x: h.x, w: Math.min(h.w, 2.2) })) : holes.slice(1).map((h) => ({ x: h.x - h.w / 2 - pier / 2, w: 1.3 }));
    if (!spots.length) spots.push({ x: L / 2 - 0.85, w: 1.3 });
    for (const q of rng.shuffle(spots).slice(0, L > 11 ? 2 : 1)) {
      const y = segGround(s, g, q.x, 0.4), top = goods(k, rng, sg.goods, q.x, y, q.w);
      if (top > 0) k.solid(q.x, y - 0.2, 0.42, q.w, top + 0.2, 0.8);
    }
  }
  if (o.main && L > 5 && rng.chance(0.45)) bladeSign(k, sg, rng.sign() * (L / 2 - 0.25), yb + hs * 0.05, 0.8);
  if (rng.chance(0.4)) meter(k, L / 2 - 0.2, o.y0 + 1.15, 0, yb);
}
