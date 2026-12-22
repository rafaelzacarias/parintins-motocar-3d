/** Festival street painting: Av. Amazonas is red on the west carriageway and blue on the east one. */
import type { Team } from '../../core/contracts';
import { Rng } from '../../core/rng';
import { type Layout, MEDIAN_GAP, MEDIAN_W, type P2, alongPoly } from '../layout';
import type { Ground } from './ground';
import { Painter, heartShape, starShape } from './painter';

interface Palette {
  team: Team;
  base: number;
  deep: number;
  hi: number;
  gold: number;
  accent: number;
  dark: number;
}

export const RED: Palette = { team: 'garantido', base: 0xc4141c, deep: 0x7c0b12, hi: 0xfff1e2, gold: 0xffc21c, accent: 0xee5a2c, dark: 0x1c1010 };
export const BLUE: Palette = { team: 'caprichoso', base: 0x0f4bbd, deep: 0x0a2768, hi: 0xf2f7ff, gold: 0xffc21c, accent: 0x33b1e6, dark: 0x0a0c16 };

/** Paints a module `len` metres long starting at v = 0, within |u| < w. */
type Motif = (p: Painter, c: Palette, w: number, len: number, rng: Rng) => void;

const emblemShape = (c: Palette, size: number): P2[] => (c.team === 'garantido' ? heartShape(size) : starShape(size * 0.56));

/** Heart (red side) or star (blue side) on a sunburst. */
const emblem: Motif = (p, c, w, len) => {
  p.rect(-w, 0, w, len, c.base);
  const cy = len / 2;
  const N = 16;
  const reach = Math.min(w, len / 2) - 0.1;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2;
    const d = 0.13;
    p.convex([[Math.cos(a) * 1.5, cy + Math.sin(a) * 1.5], [Math.cos(a - d) * reach, cy + Math.sin(a - d) * reach], [Math.cos(a + d) * reach, cy + Math.sin(a + d) * reach]], i % 2 ? c.gold : c.accent, 1);
  }
  const m = p.moved(0, cy);
  m.shape(emblemShape(c, 4.5), c.hi, 2);
  m.shape(emblemShape(c, 3.5), c.team === 'garantido' ? 0xe01b24 : c.deep, 3);
  m.shape(emblemShape(c, 1.7), c.team === 'garantido' ? c.hi : c.accent, 4);
};

/** Nested chevrons marching down the lane. */
const chevrons: Motif = (p, c, w, len) => {
  p.rect(-w, 0, w, len, c.deep);
  const cols = [c.hi, c.base, c.gold, c.base, c.hi, c.accent];
  const d = len / 7.2, rise = 1.5;
  for (let i = 0; i < 6; i++) {
    const v = 0.25 + i * d;
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const u0 = (s * w * k) / 2, u1 = (s * w * (k + 1)) / 2;
      const y = (u: number) => (k ? (Math.abs(u) - w / 2) : w / 2 - Math.abs(u)) * (rise / (w / 2));
      p.convex([[u0, v + y(u0)], [u1, v + y(u1)], [u1, v + y(u1) + d * 0.62], [u0, v + y(u0) + d * 0.62]], cols[i], 1);
    }
  }
};

/** Diamond lattice in the manner of Tupi basketwork. */
const diamonds: Motif = (p, c, w, len) => {
  p.rect(-w, 0, w, len, c.hi);
  const nx = 3, ny = Math.max(2, Math.round(len / 2.3));
  const dx = (2 * w) / nx, dy = len / ny;
  const dia = (u: number, v: number, k: number, col: number, coat: number) => p.convex([[u, v - (dy / 2) * k], [u + (dx / 2) * k, v], [u, v + (dy / 2) * k], [u - (dx / 2) * k, v]], col, coat);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const u = -w + (i + 0.5) * dx, v = (j + 0.5) * dy;
    dia(u, v, 0.94, (i + j) % 2 ? c.base : c.deep, 1);
    dia(u, v, 0.58, c.hi, 2);
    dia(u, v, 0.36, (i + j) % 2 ? c.deep : c.gold, 3);
  }
};

/** Stepped meander, the Marajoara "grega". */
const fret: Motif = (p, c, w, len) => {
  p.rect(-w, 0, w, len, c.base);
  const rows = 2, unit = w / 1.5, t = 0.3;
  for (let r = 0; r < rows; r++) {
    const v0 = 0.55 + (r * (len - 0.6)) / rows, h = (len - 0.6) / rows - 0.65;
    for (let i = 0; i < 3; i++) {
      const u0 = -w + i * unit + 0.12, f = r % 2 ? -1 : 1;
      const X = (u: number) => (f > 0 ? u0 + u : u0 + unit - 0.24 - u);
      const W = unit - 0.24;
      const R = (a: number, b: number, d: number, e: number, col: number) => p.rect(Math.min(X(a), X(d)), v0 + b, Math.max(X(a), X(d)), v0 + e, col, 1);
      R(0, 0, W, t, c.hi);
      R(0, t, t, h, c.hi);
      R(0, h, W - 2 * t, h + t, c.hi);
      R(W - 3 * t, h * 0.42, W - 2 * t, h, c.hi);
      R(2 * t, h * 0.42 - t, W - 2 * t, h * 0.42, c.hi);
      R(W - t, t, W, h + t, c.gold);
    }
  }
};

/** The ox himself, seen from the front, horns up the road. */
const ox: Motif = (p, c, w, len) => {
  p.rect(-w, 0, w, len, c.gold);
  p.disc(0, len * 0.5, Math.min(w, len / 2) * 0.98, c.base, 1, 28);
  const white = c.team === 'garantido';
  const coat = white ? 0xfdf6ea : 0x14151d;
  const edge = white ? 0x8a1016 : 0x9fc4ff;
  const m = p.moved(0, len * 0.44);
  const mirror = (pts: P2[]): P2[] => pts.map(([u, v]): P2 => [-u, v]).reverse();
  const both = (pts: P2[], col: number, k: number) => { m.shape(pts, col, k); m.shape(mirror(pts), col, k); };
  const horn: P2[] = [[0.62, 1.3], [1.5, 1.45], [2.1, 2.0], [2.2, 2.75], [2.55, 2.1], [2.5, 1.5], [1.95, 0.95], [0.75, 0.78]];
  both(horn, white ? 0xe9d6a4 : 0xf0ead8, 2);
  both([[0.7, 0.85], [1.75, 0.72], [2.1, 0.25], [1.5, 0.12], [0.8, 0.35]], edge, 2);
  both([[0.75, 0.75], [1.6, 0.62], [1.85, 0.32], [1.45, 0.24], [0.85, 0.45]], coat, 3);
  const head: P2[] = [[-1.0, 1.25], [-0.45, 1.6], [0.45, 1.6], [1.0, 1.25], [1.1, 0.55], [0.8, -0.6], [0.85, -1.35], [0.45, -1.85], [-0.45, -1.85], [-0.85, -1.35], [-0.8, -0.6], [-1.1, 0.55]];
  m.shape(head.map(([u, v]): P2 => [u * 1.13, v * 1.08]), edge, 3);
  m.shape(head, coat, 4);
  m.convex([[-0.72, -1.2], [0.72, -1.2], [0.5, -1.72], [-0.5, -1.72]], white ? 0xf0a79a : 0x3a4157, 5);
  for (const s of [-1, 1]) {
    m.disc(s * 0.32, -1.45, 0.11, 0x20100f, 6, 8);
    m.disc(s * 0.62, 0.32, 0.2, white ? 0x2a1614 : 0xf4f6ff, 5, 10);
    m.disc(s * 0.6, 0.3, 0.09, white ? 0xffffff : 0x0c1030, 6, 8);
  }
  const f = m.moved(0, 0.98);
  f.shape(emblemShape(c, 0.95), white ? 0xe01b24 : 0x2f7bff, 5);
};

/** Feather headdress opening up the road. */
const cocar: Motif = (p, c, w, len) => {
  p.rect(-w, 0, w, len, c.deep);
  const n = 11;
  const cols = [c.hi, c.base, c.gold, c.accent];
  const R = Math.min(w * 1.02, len * 0.8);
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.06 + (0.88 * i) / (n - 1));
    const q = p.moved(0, len * 0.13, a - Math.PI / 2);
    const L = R * (0.78 + 0.22 * Math.sin(a));
    q.convex([[-0.12, 1.1], [0.12, 1.1], [0.36, L * 0.62], [0.24, L * 0.9], [0, L], [-0.24, L * 0.9], [-0.36, L * 0.62]], cols[i % 4], 1);
    q.convex([[-0.05, 1.1], [0.05, 1.1], [0, L * 0.86]], c.dark, 2);
    q.disc(0, L * 0.72, 0.13, cols[(i + 1) % 4], 3, 8);
  }
  p.disc(0, len * 0.13, 1.35, c.gold, 4, 14, 0, Math.PI);
  p.disc(0, len * 0.13, 0.95, c.base, 5, 14, 0, Math.PI);
  p.teeth(-0.8, 0.8, len * 0.13 + 0.06, 0.45, 5, c.hi, 6);
  p.rect(-w * 0.92, len * 0.13 - 0.5, w * 0.92, len * 0.13 - 0.06, c.gold, 2);
  p.teeth(-w * 0.9, w * 0.9, len * 0.13 - 0.46, 0.36, 14, c.dark, 3);
};

/** Boiúna, the great snake, swimming down the lane. */
const snake: Motif = (p, c, w, len) => {
  p.rect(-w, 0, w, len, c.base);
  const N = 34, amp = w * 0.62;
  const mid = (t: number): P2 => [Math.sin(t * Math.PI * 3) * amp, 0.4 + t * (len - 1.7)];
  const rib = (k: number, half: number): [P2, P2] => {
    const t = k / N;
    const a = mid(t - 0.004), b = mid(t + 0.004);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    const h = half * Math.min(1, 0.15 + t * 3.2);
    const m = mid(t);
    return [[m[0] + nx * h, m[1] + ny * h], [m[0] - nx * h, m[1] - ny * h]];
  };
  for (let k = 0; k < N; k++) {
    const [a, b] = rib(k, 0.62), [d, e] = rib(k + 1, 0.62);
    p.convex([a, b, e, d], c.dark, 1);
    const [a2, b2] = rib(k, 0.46), [d2, e2] = rib(k + 1, 0.46);
    p.convex([a2, b2, e2, d2], k % 4 < 2 ? c.gold : c.hi, 2);
    if (k % 4 === 1) {
      const t = (k + 1) / N, m = mid(t);
      p.convex([[m[0], m[1] - 0.32], [m[0] + 0.32, m[1]], [m[0], m[1] + 0.32], [m[0] - 0.32, m[1]]], c.deep, 3);
    }
  }
  const h = mid(1);
  const q = p.moved(h[0], h[1], 0);
  q.convex([[-0.55, -0.35], [0.55, -0.35], [0.72, 0.3], [0.34, 0.95], [-0.34, 0.95], [-0.72, 0.3]], c.dark, 3);
  q.convex([[-0.4, -0.25], [0.4, -0.25], [0.54, 0.28], [0.26, 0.8], [-0.26, 0.8], [-0.54, 0.28]], c.hi, 4);
  for (const s of [-1, 1]) q.disc(s * 0.27, 0.35, 0.11, c.team === 'garantido' ? 0xe01b24 : 0x1a52c0, 5, 8);
};

const RUN: Motif[] = [emblem, chevrons, ox, diamonds, snake, fret, cocar];

/** Row of diamonds between two gold lines. */
function band(p: Painter, c: Palette, w: number, len: number) {
  p.rect(-w, 0, w, len, c.dark);
  p.rect(-w, 0, w, 0.13, c.gold, 1);
  p.rect(-w, len - 0.13, w, len, c.gold, 1);
  const n = Math.round((2 * w) / 0.86), d = (2 * w) / n, m = len / 2, h = m - 0.2;
  for (let i = 0; i < n; i++) {
    const u = -w + (i + 0.5) * d;
    p.convex([[u, m - h], [u + d / 2, m], [u, m + h], [u - d / 2, m]], i % 2 ? c.hi : c.base, 1);
    p.convex([[u, m - h * 0.45], [u + d * 0.22, m], [u, m + h * 0.45], [u - d * 0.22, m]], c.gold, 2);
  }
}

/** Triangle-toothed border down both edges of a carpet. */
function borders(p: Painter, c: Palette, w: number, v0: number, v1: number) {
  for (const s of [-1, 1]) {
    p.rect(Math.min(s * w, s * (w + 0.42)), v0, Math.max(s * w, s * (w + 0.42)), v1, c.hi);
    const n = Math.round((v1 - v0) / 0.62), d = (v1 - v0) / n;
    for (let i = 0; i < n; i++) p.convex([[s * w, v0 + i * d], [s * w, v0 + (i + 1) * d], [s * (w + 0.36), v0 + (i + 0.5) * d]], i % 6 === 0 ? c.gold : c.base, 1);
  }
}

/** Lays a run of motifs of roughly 8 m each from v0 to v1. */
function carpet(p: Painter, c: Palette, w: number, v0: number, v1: number, first: number, rng: Rng) {
  const n = Math.max(1, Math.round((v1 - v0) / 8.6));
  const bandL = 1.05;
  const len = (v1 - v0 - bandL * (n + 1)) / n;
  for (let i = 0; i < n; i++) {
    const v = v0 + i * (len + bandL);
    band(p.moved(0, v), c, w, bandL);
    RUN[(first + i) % RUN.length](p.moved(0, v + bandL), c, w, len, rng);
  }
  band(p.moved(0, v1 - bandL), c, w, bandL);
  borders(p, c, w, v0, v1);
}

/** Where the two halves of the city meet: a red and a blue half-moon round each junction's heart and star. */
function medallion(g: Ground, x: number, z: number, r: number) {
  const p = new Painter(g, x, z, Math.PI);
  for (const [c, a0] of [[RED, Math.PI / 2], [BLUE, -Math.PI / 2]] as const) {
    p.disc(0, 0, r, c.hi, 0, 18, a0, a0 + Math.PI);
    p.disc(0, 0, r - 0.3, c.base, 1, 18, a0, a0 + Math.PI);
    for (let i = 0; i < 9; i++) {
      const a = a0 + ((i + 0.5) / 9) * Math.PI, d = 0.11;
      p.convex([[Math.cos(a - d) * (r - 1.6), Math.sin(a - d) * (r - 1.6)], [Math.cos(a) * (r - 0.4), Math.sin(a) * (r - 0.4)], [Math.cos(a + d) * (r - 1.6), Math.sin(a + d) * (r - 1.6)]], i % 2 ? c.gold : c.hi, 2);
    }
    p.ring(0, 0, r - 2, r - 1.75, c.gold, 2, 12, a0, a0 + Math.PI);
    const m = p.moved(c === RED ? -r * 0.36 : r * 0.36, 0);
    m.shape(emblemShape(c, r * 0.5), c.hi, 3);
    m.shape(emblemShape(c, r * 0.37), c === RED ? 0xe01b24 : 0x2f7bff, 4);
  }
  p.rect(-0.14, -r, 0.14, r, 0xffc21c, 5);
}

export function buildStreetArt(layout: Layout, g: Ground) {
  const rng = new Rng(layout.seed + 77);
  const avenue = layout.edges.filter((e) => e.median);
  const inner = MEDIAN_W / 2 + 0.18;
  avenue.forEach((e, k) => {
    const outer = e.width / 2 - 0.12;
    const w = (outer - inner) / 2 - 0.42;
    const o = (outer + inner) / 2;
    const [ax, az] = e.pts[0];
    const len = e.length;
    const v0 = MEDIAN_GAP + 1.6, v1 = len - MEDIAN_GAP - 1.6;
    // Southbound traffic keeps west, northbound keeps east; each side reads its own mural upright.
    carpet(new Painter(g, ax - o, az, 0), RED, w, v0, v1, k * 2, rng);
    carpet(new Painter(g, ax + o, az + len, Math.PI), BLUE, w, v0, v1, k * 2 + (k === 1 ? 5 : 0), rng);
    if (k > 0) medallion(g, ax, az, 6.6);
  });

  // Smaller murals outside both currais and both float warehouses.
  const club = (id: string, name: string, c: Palette, at: number[], motifs: Motif[]) => {
    const p = layout.place(id);
    const list = layout.edges.filter((e) => e.name === name);
    at.forEach((dx, i) => {
      const x = p.x + dx;
      const e = list.find((o) => { const a = layout.nodes[o.a].x, b = layout.nodes[o.b].x; return x > Math.min(a, b) + 24 && x < Math.max(a, b) - 24; });
      if (!e) return;
      const s = Math.abs(x - layout.nodes[e.a].x);
      const q = alongPoly(e.pts, s);
      const heading = Math.atan2(q.dx, q.dz) + (i % 2 ? Math.PI : 0);
      const w = e.width / 2 - 0.75;
      const m = new Painter(g, q.x, q.z, heading).moved(0, -4.2);
      band(m.moved(0, -1), c, w, 1);
      motifs[i % motifs.length](m, c, w, 8.4, rng);
      band(m.moved(0, 8.4), c, w, 1);
      borders(m, c, w, -1, 9.4);
    });
  };
  club('curral_garantido', 'Rua Clarindo Chaves', RED, [-62, -44, 20, 38], [emblem, ox, diamonds, emblem]);
  club('curral_garantido', 'Rua Jonathas Pedrosa', RED, [-50, 38], [emblem, chevrons]);
  club('curral_caprichoso', 'Rua Clarindo Chaves', BLUE, [-62, -44, 24, 42], [emblem, diamonds, ox, emblem]);
  club('curral_caprichoso', 'Rua Jonathas Pedrosa', BLUE, [-48, 46], [chevrons, emblem]);
  club('galpao_garantido', 'Rua Paraíba', RED, [14], [cocar]);
  club('galpao_caprichoso', 'Rua Paraíba', BLUE, [-14], [cocar]);
}
