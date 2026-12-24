/** Painted pictograms for shop signs. Every icon fills roughly the unit square centred on the origin (y down). */
import { TAU } from '../../core/math';

export type G2 = CanvasRenderingContext2D;

export type IconName =
  | 'cross' | 'basket' | 'bowl' | 'bread' | 'pc' | 'scissors' | 'fish' | 'hook' | 'wrench' | 'hotdog' | 'sack' | 'pencil' | 'steak'
  | 'glasses' | 'tyre' | 'icecream' | 'fan' | 'fruit' | 'pot' | 'bricks' | 'bolt' | 'nut' | 'dumbbell' | 'paw' | 'wheel' | 'feather'
  | 'chair' | 'shirt' | 'hammock' | 'comb' | 'drop' | 'shoe' | 'tooth' | 'moon' | 'camera' | 'heart' | 'star' | 'pastel' | 'cup' | 'banana' | 'icepop' | 'fritters' | 'bottle';

export function path(g: G2, pts: number[], close = true) {
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) i ? g.lineTo(pts[i], pts[i + 1]) : g.moveTo(pts[0], pts[1]);
  if (close) g.closePath();
}
export function disc(g: G2, x: number, y: number, r: number, fill?: string) {
  if (fill) g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
const rect = (g: G2, x: number, y: number, w: number, h: number, fill: string) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
const poly = (g: G2, fill: string, ...pts: number[]) => { g.fillStyle = fill; path(g, pts); g.fill(); };
const ell = (g: G2, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
const line = (g: G2, w: number, stroke: string, ...pts: number[]) => { g.lineWidth = w; g.strokeStyle = stroke; g.lineCap = g.lineJoin = 'round'; path(g, pts, false); g.stroke(); };
const ring = (g: G2, x: number, y: number, r: number, w: number, stroke: string, a0 = 0, a1 = TAU) => { g.lineWidth = w; g.strokeStyle = stroke; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); };

export function heartPath(g: G2, x: number, y: number, s: number) {
  g.beginPath();
  g.moveTo(x, y + s * 0.46);
  g.bezierCurveTo(x - s * 0.72, y - s * 0.02, x - s * 0.46, y - s * 0.56, x, y - s * 0.2);
  g.bezierCurveTo(x + s * 0.46, y - s * 0.56, x + s * 0.72, y - s * 0.02, x, y + s * 0.46);
  g.closePath();
}
export function starPath(g: G2, x: number, y: number, r: number, inner = 0.42, n = 5) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU - Math.PI / 2;
    const q = i % 2 ? r * inner : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
}

const ICONS: Record<IconName, (g: G2, c: string, d: string) => void> = {
  cross: (g, c) => { rect(g, -0.14, -0.44, 0.28, 0.88, c); rect(g, -0.44, -0.14, 0.88, 0.28, c); },
  basket: (g, c, d) => {
    disc(g, -0.16, -0.1, 0.17, '#e8442f'); disc(g, 0.14, -0.14, 0.18, '#ffb11f'); poly(g, '#3c9b3f', -0.02, -0.18, 0.06, -0.48, 0.14, -0.2);
    poly(g, c, -0.46, 0, 0.46, 0, 0.34, 0.42, -0.34, 0.42);
    for (const x of [-0.24, -0.08, 0.08, 0.24]) line(g, 0.04, d, x * 1.15, 0.06, x, 0.36);
    ring(g, 0, 0, 0.4, 0.06, c, Math.PI * 1.08, Math.PI * 1.92);
  },
  bowl: (g, c, d) => {
    ell(g, 0, -0.04, 0.42, 0.24, '#4a1650'); disc(g, -0.15, -0.14, 0.09, '#ffe28a'); disc(g, 0.05, -0.18, 0.09, '#ffe28a'); disc(g, 0.2, -0.08, 0.08, '#ffe28a');
    g.fillStyle = c; g.beginPath(); g.arc(0, 0, 0.46, 0, Math.PI); g.fill(); line(g, 0.05, d, -0.3, 0.14, 0.3, 0.14); line(g, 0.06, '#c98d3f', 0.2, -0.16, 0.42, -0.46);
  },
  bread: (g, c, d) => { ell(g, 0, 0.02, 0.48, 0.25, c, -0.35); for (const x of [-0.24, 0, 0.24]) line(g, 0.055, d, x - 0.07, 0.12 - x * 0.35, x + 0.07, -0.12 - x * 0.35); },
  pc: (g, c, d) => { rect(g, -0.42, -0.38, 0.84, 0.56, c); rect(g, -0.34, -0.3, 0.68, 0.4, d); rect(g, -0.06, 0.18, 0.12, 0.14, c); rect(g, -0.26, 0.3, 0.52, 0.08, c); line(g, 0.05, '#8ff06a', -0.24, -0.1, -0.08, -0.1, 0, -0.22, 0.08, 0.02, 0.16, -0.1, 0.26, -0.1); },
  scissors: (g, c) => { ring(g, -0.22, 0.28, 0.13, 0.07, c); ring(g, 0.22, 0.28, 0.13, 0.07, c); line(g, 0.09, c, -0.14, 0.17, 0.22, -0.44); line(g, 0.09, c, 0.14, 0.17, -0.22, -0.44); },
  fish: (g, c, d) => { ell(g, -0.06, 0, 0.36, 0.2, c); poly(g, c, 0.2, 0, 0.48, -0.22, 0.42, 0, 0.48, 0.22); poly(g, c, -0.14, -0.16, 0.08, -0.32, 0.12, -0.14); disc(g, -0.27, -0.05, 0.045, d); ring(g, -0.2, 0, 0.16, 0.03, d, -0.9, 0.9); ring(g, -0.04, 0, 0.14, 0.03, d, -0.9, 0.9); },
  hook: (g, c) => { ring(g, 0, 0.16, 0.22, 0.09, c, 0, Math.PI); line(g, 0.09, c, 0.22, 0.16, 0.22, -0.34); line(g, 0.08, c, -0.22, 0.16, -0.22, -0.04, -0.1, 0.08); ring(g, 0.22, -0.38, 0.06, 0.05, c); },
  wrench: (g, c, d) => { g.save(); g.rotate(-0.75); rect(g, -0.08, -0.2, 0.16, 0.62, c); disc(g, 0, -0.26, 0.2, c); rect(g, -0.07, -0.5, 0.14, 0.24, d); disc(g, 0, 0.42, 0.09, c); g.restore(); },
  hotdog: (g, c) => { ell(g, 0, 0.02, 0.48, 0.22, '#e8a552', -0.3); ell(g, 0, -0.03, 0.5, 0.11, '#c8321e', -0.3); line(g, 0.045, c, -0.36, 0.08, -0.26, -0.02, -0.16, 0.04, -0.06, -0.08, 0.04, -0.01, 0.14, -0.13, 0.24, -0.07, 0.34, -0.17); },
  sack: (g, c, d) => { g.fillStyle = c; g.beginPath(); g.moveTo(-0.22, -0.3); g.bezierCurveTo(-0.52, 0.1, -0.42, 0.44, -0.3, 0.44); g.lineTo(0.3, 0.44); g.bezierCurveTo(0.42, 0.44, 0.52, 0.1, 0.22, -0.3); g.closePath(); g.fill(); poly(g, c, -0.3, -0.46, 0.3, -0.46, 0.18, -0.28, -0.18, -0.28); line(g, 0.06, d, -0.2, -0.28, 0.2, -0.28); disc(g, 0, 0.12, 0.15, d); },
  pencil: (g, c, d) => { g.save(); g.rotate(0.75); rect(g, -0.1, -0.44, 0.2, 0.62, c); poly(g, '#f3d3a2', -0.1, 0.18, 0.1, 0.18, 0, 0.46); poly(g, d, -0.035, 0.36, 0.035, 0.36, 0, 0.46); rect(g, -0.1, -0.44, 0.2, 0.1, '#f28ba0'); g.restore(); },
  steak: (g, c) => { ell(g, -0.04, 0, 0.42, 0.3, '#fff3e4', -0.35); ell(g, -0.04, 0, 0.34, 0.23, c, -0.35); disc(g, 0.1, -0.08, 0.08, '#fff3e4'); },
  glasses: (g, c) => { ring(g, -0.24, 0.02, 0.19, 0.075, c); ring(g, 0.24, 0.02, 0.19, 0.075, c); ring(g, 0, 0.02, 0.07, 0.06, c, Math.PI, TAU); line(g, 0.06, c, -0.42, -0.06, -0.48, -0.22); line(g, 0.06, c, 0.42, -0.06, 0.48, -0.22); },
  tyre: (g, c, d) => { disc(g, 0, 0, 0.46, c); disc(g, 0, 0, 0.27, d); disc(g, 0, 0, 0.1, c); for (let i = 0; i < 5; i++) line(g, 0.05, c, 0, 0, Math.cos(i * 1.257) * 0.26, Math.sin(i * 1.257) * 0.26); },
  icecream: (g, c) => { poly(g, '#d99a4e', -0.2, 0.02, 0.2, 0.02, 0, 0.48); disc(g, -0.12, -0.08, 0.17, c); disc(g, 0.13, -0.08, 0.17, '#fff2dc'); disc(g, 0, -0.27, 0.17, '#b9e05a'); disc(g, 0.02, -0.45, 0.05, '#d7141a'); },
  fan: (g, c, d) => { ring(g, 0, 0, 0.43, 0.05, c); for (let i = 0; i < 4; i++) ell(g, Math.cos(i * 1.571) * 0.2, Math.sin(i * 1.571) * 0.2, 0.19, 0.1, c, i * 1.571 + 0.35); disc(g, 0, 0, 0.09, d); },
  fruit: (g, c) => { disc(g, -0.12, 0.1, 0.27, c); disc(g, 0.17, 0.14, 0.23, '#e8442f'); ell(g, 0.12, -0.26, 0.2, 0.09, '#2f8f3a', -0.5); line(g, 0.05, '#6b4423', -0.08, -0.16, 0, -0.38); },
  pot: (g, c, d) => { rect(g, -0.36, -0.06, 0.72, 0.4, c); rect(g, -0.48, -0.1, 0.96, 0.1, c); rect(g, -0.28, 0.08, 0.56, 0.06, d); for (const x of [-0.18, 0, 0.18]) { g.lineWidth = 0.05; g.strokeStyle = d; g.beginPath(); g.moveTo(x, -0.16); g.bezierCurveTo(x - 0.1, -0.26, x + 0.1, -0.32, x, -0.46); g.stroke(); } },
  bricks: (g, c, d) => { rect(g, -0.46, -0.34, 0.92, 0.68, d); for (let r = 0; r < 3; r++) for (let i = -1; i < 3; i++) { const x0 = Math.max(-0.46, -0.46 + i * 0.34 + (r % 2) * 0.17); const x1 = Math.min(0.46, -0.46 + i * 0.34 + (r % 2) * 0.17 + 0.3); if (x1 > x0) rect(g, x0, -0.31 + r * 0.22, x1 - x0, 0.18, c); } },
  bolt: (g, c) => poly(g, c, 0.12, -0.48, -0.28, 0.08, -0.03, 0.08, -0.14, 0.48, 0.3, -0.12, 0.04, -0.12),
  nut: (g, c, d) => { g.fillStyle = c; starPath(g, 0, 0, 0.46, 0.88, 6); g.fill(); disc(g, 0, 0, 0.2, d); },
  dumbbell: (g, c) => { rect(g, -0.3, -0.06, 0.6, 0.12, c); for (const s of [-1, 1]) { rect(g, s * 0.3 - 0.07, -0.3, 0.14, 0.6, c); rect(g, s * 0.43 - 0.05, -0.2, 0.1, 0.4, c); } },
  paw: (g, c) => { ell(g, 0, 0.18, 0.25, 0.21, c); for (const [x, y] of [[-0.34, -0.04], [-0.13, -0.26], [0.13, -0.26], [0.34, -0.04]]) ell(g, x, y, 0.1, 0.14, c); },
  wheel: (g, c) => { ring(g, 0, 0, 0.38, 0.11, c); disc(g, 0, 0, 0.11, c); line(g, 0.09, c, -0.36, -0.04, 0.36, -0.04); line(g, 0.09, c, 0, 0, 0, 0.36); },
  feather: (g, c, d) => { g.save(); g.rotate(0.55); ell(g, 0, -0.06, 0.17, 0.42, c); ell(g, 0, -0.16, 0.09, 0.24, '#ffc21c'); line(g, 0.04, d, 0, -0.4, 0, 0.5); g.restore(); },
  chair: (g, c) => { rect(g, -0.28, -0.46, 0.1, 0.92, c); rect(g, -0.28, -0.02, 0.56, 0.12, c); rect(g, 0.18, 0.04, 0.1, 0.42, c); rect(g, -0.24, -0.38, 0.36, 0.09, c); rect(g, -0.24, -0.2, 0.36, 0.09, c); },
  shirt: (g, c, d) => { poly(g, c, -0.2, -0.4, 0.2, -0.4, 0.48, -0.18, 0.34, 0.04, 0.24, -0.04, 0.24, 0.42, -0.24, 0.42, -0.24, -0.04, -0.34, 0.04, -0.48, -0.18); ell(g, 0, -0.4, 0.12, 0.08, d); },
  hammock: (g, c, d) => { line(g, 0.06, '#7a4a22', -0.46, -0.44, -0.46, 0.44); line(g, 0.06, '#7a4a22', 0.46, -0.44, 0.46, 0.44); g.lineWidth = 0.17; g.strokeStyle = c; g.beginPath(); g.moveTo(-0.42, -0.26); g.quadraticCurveTo(0, 0.6, 0.42, -0.26); g.stroke(); g.lineWidth = 0.05; g.strokeStyle = d; g.beginPath(); g.moveTo(-0.42, -0.26); g.quadraticCurveTo(0, 0.6, 0.42, -0.26); g.stroke(); },
  comb: (g, c) => { g.save(); g.rotate(-0.4); rect(g, -0.42, -0.24, 0.84, 0.18, c); for (let i = 0; i < 9; i++) rect(g, -0.42 + i * 0.098, -0.08, 0.05, 0.36, c); g.restore(); },
  drop: (g, c, d) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, -0.48); g.bezierCurveTo(0.2, -0.14, 0.34, 0, 0.34, 0.16); g.arc(0, 0.14, 0.34, 0.05, Math.PI - 0.05); g.bezierCurveTo(-0.34, 0, -0.2, -0.14, 0, -0.48); g.fill(); ring(g, 0, 0.14, 0.2, 0.05, d, 0.6, 1.5); },
  shoe: (g, c, d) => { g.fillStyle = c; g.beginPath(); g.moveTo(-0.46, 0.2); g.lineTo(-0.42, -0.24); g.lineTo(-0.12, -0.2); g.bezierCurveTo(0, 0, 0.44, -0.04, 0.46, 0.2); g.closePath(); g.fill(); rect(g, -0.48, 0.2, 0.96, 0.09, d); },
  tooth: (g, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(-0.34, -0.2); g.bezierCurveTo(-0.32, -0.5, -0.06, -0.4, 0, -0.34); g.bezierCurveTo(0.06, -0.4, 0.32, -0.5, 0.34, -0.2); g.bezierCurveTo(0.36, 0.06, 0.22, 0.1, 0.18, 0.44); g.bezierCurveTo(0.1, 0.5, 0.08, 0.1, 0, 0.1); g.bezierCurveTo(-0.08, 0.1, -0.1, 0.5, -0.18, 0.44); g.bezierCurveTo(-0.22, 0.1, -0.36, 0.06, -0.34, -0.2); g.fill(); },
  moon: (g, c, d) => { disc(g, -0.04, 0.02, 0.4, c); disc(g, 0.14, -0.1, 0.33, d); line(g, 0.05, c, 0.1, -0.2, 0.28, -0.2, 0.1, 0.02, 0.28, 0.02); },
  camera: (g, c, d) => { rect(g, -0.45, -0.24, 0.9, 0.58, c); rect(g, -0.18, -0.38, 0.36, 0.18, c); disc(g, 0, 0.05, 0.21, d); disc(g, 0, 0.05, 0.12, c); },
  heart: (g, c) => { g.fillStyle = c; heartPath(g, 0, 0.02, 0.96); g.fill(); },
  star: (g, c) => { g.fillStyle = c; starPath(g, 0, 0.03, 0.5); g.fill(); },
  pastel: (g, c, d) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0.16, 0.46, Math.PI, TAU); g.closePath(); g.fill(); for (let i = 0; i < 9; i++) disc(g, -0.42 + i * 0.105, 0.18, 0.055, d); disc(g, -0.12, -0.08, 0.04, d); disc(g, 0.14, 0, 0.04, d); },
  cup: (g, c, d) => { poly(g, c, -0.28, -0.32, 0.28, -0.32, 0.2, 0.44, -0.2, 0.44); poly(g, d, -0.25, -0.12, 0.25, -0.12, 0.2, 0.38, -0.2, 0.38); ell(g, 0, -0.34, 0.3, 0.1, '#fffdf4'); line(g, 0.05, '#e8442f', 0.06, -0.3, 0.2, -0.5); },
  banana: (g, _c, d) => {
    for (const [a, tone] of [[-0.42, '#e8b01c'], [0, '#ffd43a'], [0.42, '#ffe57a']] as const) {
      g.save(); g.translate(-0.1, -0.42); g.rotate(a); g.fillStyle = tone; g.strokeStyle = d; g.lineWidth = 0.035; g.beginPath(); g.moveTo(-0.03, 0);
      g.bezierCurveTo(-0.16, 0.3, -0.04, 0.68, 0.26, 0.82); g.lineTo(0.32, 0.76); g.bezierCurveTo(0.12, 0.6, 0.08, 0.3, 0.07, 0); g.closePath(); g.fill(); g.stroke(); g.restore();
    }
    poly(g, '#5a7a22', -0.2, -0.48, 0.06, -0.48, 0.03, -0.34, -0.17, -0.34);
  },
  icepop: (g, c, d) => {
    for (const [x, a, tone] of [[-0.2, -0.24, '#5a1f70'], [0.2, 0.24, '#ff9a1c'], [0, 0, '#ffe27a']] as const) {
      g.save(); g.translate(x, 0.04); g.rotate(a); g.fillStyle = tone; g.strokeStyle = d; g.lineWidth = 0.035; g.beginPath(); g.roundRect(-0.1, -0.28, 0.2, 0.68, 0.09); g.fill(); g.stroke();
      poly(g, c, 0, -0.28, 0.1, -0.46, -0.1, -0.46); line(g, 0.04, 'rgba(255,255,255,.75)', -0.045, -0.16, -0.045, 0.2); g.restore();
    }
  },
  fritters: (g, c, d) => {
    for (const [x, y] of [[-0.24, 0.02], [0.24, 0.02], [0, 0.04], [-0.12, -0.18], [0.12, -0.18], [0, -0.36]]) { disc(g, x, y, 0.145, d); disc(g, x, y, 0.12, '#e09a34'); disc(g, x - 0.035, y - 0.04, 0.04, '#ffd98a'); }
    poly(g, c, -0.46, 0.12, 0.46, 0.12, 0.34, 0.42, -0.34, 0.42); line(g, 0.04, d, -0.34, 0.24, 0.34, 0.24);
  },
  // One bottle on its way to the mouth, and what is left of it.
  bottle: (g, c, d) => {
    g.save(); g.rotate(0.5); g.fillStyle = '#8a4513'; g.strokeStyle = d; g.lineWidth = 0.035; g.beginPath(); g.moveTo(-0.055, -0.42); g.lineTo(0.055, -0.42);
    g.bezierCurveTo(0.055, -0.2, 0.17, -0.18, 0.17, 0); g.lineTo(0.17, 0.4); g.quadraticCurveTo(0.17, 0.46, 0.11, 0.46); g.lineTo(-0.11, 0.46); g.quadraticCurveTo(-0.17, 0.46, -0.17, 0.4); g.lineTo(-0.17, 0);
    g.bezierCurveTo(-0.17, -0.18, -0.055, -0.2, -0.055, -0.42); g.closePath(); g.fill(); g.stroke();
    rect(g, -0.17, 0.06, 0.34, 0.24, '#fff6e6'); rect(g, -0.17, 0.13, 0.34, 0.1, '#d7241a'); rect(g, -0.08, -0.5, 0.16, 0.09, c); line(g, 0.04, 'rgba(255,255,255,.7)', -0.09, -0.02, -0.09, -0.06); g.restore();
    for (const [x, y, r] of [[-0.3, -0.26, 0.075], [-0.36, -0.02, 0.05], [0.36, 0.26, 0.06]] as const) ring(g, x, y, r, 0.04, c);
  },
};

/** Draws an icon of side `s` centred at (x, y) in main colour `c`; `d` is the contrasting detail colour. */
export function icon(g: G2, name: IconName, x: number, y: number, s: number, c: string, d: string) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  ICONS[name](g, c, d);
  g.restore();
}
