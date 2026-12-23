/**
 * Front view of Garantido and Caprichoso for everything flat: crests, portraits, murals, posters, icons. Same animal as
 * the model in boi.ts, reduced to a handful of clean shapes. Keep it that sparse; the emblem is the only ornament.
 *
 * Shapes are SVG path data, so one drawing serves both the interface (markup) and the canvases (Path2D). No three.js in
 * here: the menus use it.
 */
import type { Team } from '../core/contracts';

/** Colours of the two oxen. The horns and the hollow of the ears run from root to tip; the last lines dress the skirt and the dancer. */
export const BOI = {
  garantido: {
    hide: 0xfbf7f1, shade: 0xd9cfca, lid: 0xe4d6cd, line: 0xa89a94,
    nose: 0x1d1817, nostril: 0x050404,
    horn: [0xf8eed9, 0xecd3a6, 0xb98350, 0x5a321d, 0x17100e], lining: [0x2b1a13, 0xc0905f],
    pupil: 0x0b0706, iris: 0x43271a, white: 0xeadccf,
    emblem: 0xd5141c, edge: 0x9c0c14, satin: 0xfffaf4, fold: 0xd2c6c4, cord: 0xf1e8e2, hem: 0xe6dad4, band: 0xd5141c, tuft: 0xe9dcd2, trousers: 0xf3f1ee, shoe: 0xffffff,
  },
  caprichoso: {
    hide: 0x22232b, shade: 0x101117, lid: 0x3a3c49, line: 0x050508,
    nose: 0x555864, nostril: 0x121318,
    horn: [0xfff4e0, 0xffd685, 0xff9d1f, 0xc04a10, 0x17100e], lining: [0x1c0f09, 0xff9d24],
    pupil: 0x0b0706, iris: 0xe89a2c, white: 0xf0d6a4,
    emblem: 0x2a5bff, edge: 0xe9eef8, satin: 0xf1f4fa, fold: 0xb9c2d4, cord: 0xdfe5ef, hem: 0x1550d2, band: 0x1550d2, tuft: 0xa9b6bf, trousers: 0xeef1f6, shoe: 0xffffff,
    ribbons: [0x16a35a, 0xff7a1c, 0x28308f, 0xe02a86, 0x9bd93a, 0x18a7d8],
  },
} as const satisfies Record<Team, Record<string, number | readonly number[]>>;

type P2 = [number, number];
export interface Shape {
  d: string;
  fill?: string;
  line?: string;
  /** Width of the line, in the units of the drawing. */
  w?: number;
}
/** Scale and offset from the 400 x 400 master drawing. */
export interface Fit { k: number; x: number; y: number }
const MASTER: Fit = { k: 1, x: 0, y: 0 };

const lerp = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Smooth closed path through points given relative to the middle of the face. `s` mirrors it. */
function blob(f: Fit, pts: P2[], s = 1, tension = 6): string {
  const n = pts.length, at = (i: number) => pts[(i + n) % n];
  const o = ([x, y]: P2) => `${+((200 + x * s) * f.k + f.x).toFixed(2)} ${+(y * f.k + f.y).toFixed(2)}`;
  let d = `M${o(at(0))}`;
  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${o([b[0] + (c[0] - a[0]) / tension, b[1] + (c[1] - a[1]) / tension])} ${o([c[0] - (e[0] - b[0]) / tension, c[1] - (e[1] - b[1]) / tension])} ${o(c)}`;
  }
  return `${d}z`;
}

/** Straight-edged closed path. */
const poly = (f: Fit, pts: P2[]) => `M${pts.map(([x, y]) => `${+((200 + x) * f.k + f.x).toFixed(2)} ${+(y * f.k + f.y).toFixed(2)}`).join('L')}z`;

const HORN: P2[] = [[30, 176], [78, 177], [122, 166], [156, 140], [170, 104], [162, 72], [140, 48]];
/** Slice of the right horn between two fractions of its length. */
function horn(f: Fit, t0: number, t1: number, s: number): string {
  const on = (t: number): P2 => {
    const q = Math.min(HORN.length - 1.0001, t * (HORN.length - 1)), i = Math.floor(q), u = q - i;
    const [a, b, c, e] = [HORN[Math.max(0, i - 1)], HORN[i], HORN[i + 1], HORN[Math.min(HORN.length - 1, i + 2)]];
    const g = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * u ** 3);
    return [g(0), g(1)];
  };
  const left: P2[] = [], right: P2[] = [];
  const n = Math.max(3, Math.round((t1 - t0) * 16));
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n, p = on(t), a = on(Math.max(0, t - 0.02)), b = on(Math.min(1, t + 0.02));
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = 24 * (1 - t ** 1.75) ** 0.85 + 0.6;
    left.push([(p[0] - ((b[1] - a[1]) / l) * r) * s, p[1] + ((b[0] - a[0]) / l) * r]);
    right.unshift([(p[0] + ((b[1] - a[1]) / l) * r) * s, p[1] - ((b[0] - a[0]) / l) * r]);
  }
  return poly(f, [...left, ...right]);
}

const HEAD: P2[] = [[0, 150], [34, 150], [62, 162], [73, 188], [74, 222], [66, 256], [53, 286], [48, 312], [54, 338], [52, 364], [36, 383], [0, 390]];
const EAR: P2[] = [[56, 194], [94, 198], [138, 208], [174, 228], [192, 256], [184, 276], [156, 276], [120, 258], [88, 234], [58, 220]];
const HOLLOW: P2[] = [[100, 214], [134, 217], [166, 233], [182, 255], [174, 266], [154, 264], [124, 246]];
const NOSE: P2[] = [[0, 306], [26, 302], [42, 305], [41, 322], [35, 343], [30, 357], [15, 361], [0, 361]];
const EYE: P2[] = [[35, 226], [42, 216], [54, 213], [65, 218], [67, 227], [56, 233], [44, 233]];
/** The other half of a symmetrical outline. */
const whole = (h: P2[]): P2[] => [...h, ...h.slice(h[h.length - 1][0] === 0 ? 1 : 0, -1).reverse().map(([x, y]): P2 => [-x, y])];

const heart = (f: Fit) => {
  const o = (x: number, y: number) => `${+((200 + x) * f.k + f.x).toFixed(2)} ${+((172 + y) * f.k + f.y).toFixed(2)}`;
  return `M${o(0, 33)}C${o(-8, 24)} ${o(-28, 13)} ${o(-28, -4)}C${o(-28, -19)} ${o(-7, -23)} ${o(0, -8)}C${o(7, -23)} ${o(28, -19)} ${o(28, -4)}C${o(28, 13)} ${o(8, 24)} ${o(0, 33)}z`;
};
const star = (f: Fit, r: number, y = 184) => poly(f, Array.from({ length: 10 }, (_, i): P2 => {
  const a = (i / 10) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * 0.43 : r;
  return [Math.cos(a) * q, y + Math.sin(a) * q];
}));

/** The bare outlines, for icons that bring their own colours. */
export function boiShapes(f: Fit = MASTER) {
  const both = (fn: (s: number) => string) => fn(1) + fn(-1);
  return {
    horns: both((s) => horn(f, 0, 1, s)), tips: both((s) => horn(f, 0.66, 1, s)),
    ears: both((s) => blob(f, EAR, s)), hollows: both((s) => blob(f, HOLLOW, s)),
    head: blob(f, whole(HEAD)), nose: blob(f, whole(NOSE)), eyes: both((s) => blob(f, EYE, s)),
    heart: heart(f), star: star(f, 34),
  };
}

const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const disc = (f: Fit, x: number, y: number, r: number) => {
  const X = (200 + x) * f.k + f.x, Y = y * f.k + f.y, R = r * f.k, n = (v: number) => +v.toFixed(2);
  return `M${n(X - R)} ${n(Y)}a${n(R)} ${n(R)} 0 1 0 ${n(R * 2)} 0a${n(R)} ${n(R)} 0 1 0 ${n(-R * 2)} 0z`;
};

/** The painted face, back to front. `ink` is the outline colour; 0 width leaves the outline out. */
export function boiFace(team: Team, f: Fit = MASTER, ink = '#15100f', w = 8): Shape[] {
  const c = BOI[team], red = team === 'garantido', k = f.k;
  const out: Shape[] = [];
  const line = w ? { line: ink, w: w * k } : {};
  for (const s of [1, -1]) {
    out.push({ d: horn(f, 0, 1, s), fill: css(c.horn[4]), ...line });
    for (const [t, i] of [[0.79, 3], [0.62, 2], [0.42, 1]]) out.push({ d: horn(f, 0, t, s), fill: css(c.horn[i]) });
    out.push({ d: blob(f, EAR, s), fill: css(c.hide), ...line }, { d: blob(f, HOLLOW, s), fill: css(c.lining[1]) });
    out.push({ d: blob(f, HOLLOW.map((p) => lerp(p, [96, 212], 0.42)), s), fill: css(c.lining[0]) });
  }
  out.push({ d: blob(f, whole(HEAD)), fill: css(c.hide), ...line });
  // One plane of shade down the far cheek is all the modelling the face needs.
  out.push({ d: blob(f, [[71, 190], [71, 224], [63, 256], [50, 288], [45, 313], [51, 339], [48, 362], [34, 379], [38, 344], [44, 312], [40, 290], [52, 258], [62, 230]]), fill: css(red ? c.shade : 0x393c4a) });
  for (const s of [1, -1]) {
    out.push({ d: blob(f, EYE, s), fill: css(red ? c.iris : c.white), line: css(red ? c.pupil : c.line), w: 4 * k });
    if (!red) out.push({ d: disc(f, s * 51, 224, 9), fill: css(c.iris) });
    out.push({ d: disc(f, s * 51, 224, red ? 8.5 : 5), fill: css(c.pupil) }, { d: disc(f, s * 51 + 3.5, 220.5, 2.6), fill: '#ffffff' });
    // Heavy upper lid.
    out.push({ d: blob(f, [[31, 221], [40, 208], [55, 203], [69, 211], [71, 221], [62, 216], [52, 214], [42, 217]], s), fill: css(c.lid), line: css(red ? c.line : c.line), w: 2.5 * k });
  }
  out.push({ d: blob(f, whole(NOSE)), fill: css(c.nose) });
  for (const s of [1, -1]) out.push({ d: blob(f, [[15, 327], [21, 321], [29, 323], [26, 332], [18, 333]], s), fill: css(c.nostril) });
  out.push({ d: blob(f, [[-28, 369], [0, 374], [28, 369], [0, 376]]), fill: css(c.line) });
  if (red) out.push({ d: heart(f), fill: css(c.emblem) });
  else out.push({ d: star(f, 40), fill: css(c.edge) }, { d: star(f, 32), fill: css(c.emblem) });
  return out;
}

/** Markup for the interface: the master drawing in a 400 x 400 box. */
export const boiFaceSvg = (team: Team) =>
  `<g stroke-linejoin="round">${boiFace(team).map((s) => `<path d="${s.d}" fill="${s.fill ?? 'none'}"${s.line ? ` stroke="${s.line}" stroke-width="${s.w}" paint-order="stroke"` : ''}/>`).join('')}</g>`;

/** Paints the face centred on (x, y), `size` wide from ear to ear. */
export function paintBoi(g: CanvasRenderingContext2D, team: Team, x: number, y: number, size: number, w = 6) {
  const k = size / 400;
  g.save();
  g.lineJoin = 'round';
  for (const s of boiFace(team, { k, x: x - 200 * k, y: y - 214 * k }, undefined, w)) {
    const p = new Path2D(s.d);
    if (s.line) {
      g.strokeStyle = s.line;
      g.lineWidth = s.w!;
      g.stroke(p);
    }
    if (s.fill) {
      g.fillStyle = s.fill;
      g.fill(p);
    }
  }
  g.restore();
}
