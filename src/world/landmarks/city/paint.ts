/** Sign-painter's toolbox: lettering, wear and folk motifs drawn on a 2D canvas. */
import { Rng } from '../../../core/rng';

export type C = CanvasRenderingContext2D;

export const HEAD = 'Bungee, Impact, sans-serif';
export const TEXT = '"Baloo 2 Variable", "Trebuchet MS", sans-serif';

export interface TextOpts {
  font?: string;
  weight?: number;
  color?: string;
  /** Second colour for a vertical gradient. */
  color2?: string;
  stroke?: string;
  sw?: number;
  /** Block shadow. */
  shadow?: string;
  depth?: number;
  max?: number;
  align?: CanvasTextAlign;
  rot?: number;
}

/** Text centred vertically on y; shrinks to fit `max`. */
export function txt(c: C, s: string, x: number, y: number, size: number, o: TextOpts = {}) {
  c.save();
  c.translate(x, y);
  if (o.rot) c.rotate(o.rot);
  const font = o.font ?? HEAD;
  const weight = o.weight ?? (font === TEXT ? 800 : 400);
  c.textAlign = o.align ?? 'center';
  c.textBaseline = 'middle';
  c.font = `${weight} ${size}px ${font}`;
  if (o.max) {
    const w = c.measureText(s).width;
    if (w > o.max) {
      size *= o.max / w;
      c.font = `${weight} ${size}px ${font}`;
    }
  }
  c.lineJoin = 'round';
  if (o.shadow) {
    c.fillStyle = c.strokeStyle = o.shadow;
    c.lineWidth = (o.sw ?? 0) * 2;
    const n = o.depth ?? 6;
    for (let i = n; i > 0; i--) {
      if (o.sw) c.strokeText(s, i, i);
      c.fillText(s, i, i);
    }
  }
  if (o.stroke) {
    c.strokeStyle = o.stroke;
    c.lineWidth = (o.sw ?? 3) * 2;
    c.strokeText(s, 0, 0);
  }
  if (o.color2) {
    const g = c.createLinearGradient(0, -size * 0.45, 0, size * 0.4);
    g.addColorStop(0, o.color ?? '#fff');
    g.addColorStop(1, o.color2);
    c.fillStyle = g;
  } else c.fillStyle = o.color ?? '#fff';
  c.fillText(s, 0, 0);
  c.restore();
}

export function fillBg(c: C, w: number, h: number, a: string, b = a) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

export function border(c: C, w: number, h: number, color: string, t: number, inset = 0, r = 10) {
  c.strokeStyle = color;
  c.lineWidth = t;
  c.beginPath();
  c.roundRect(inset + t / 2, inset + t / 2, w - inset * 2 - t, h - inset * 2 - t, r);
  c.stroke();
}

export function poly(c: C, pts: [number, number][], color: string) {
  c.fillStyle = color;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}

export function disc(c: C, x: number, y: number, r: number, color: string, ry = r) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  c.fill();
}

export function line(c: C, pts: [number, number][], color: string, t: number) {
  c.strokeStyle = color;
  c.lineWidth = t;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}

export function heartPath(c: C, x: number, y: number, s: number) {
  c.beginPath();
  for (let i = 0; i <= 40; i++) {
    const t = (i / 40) * Math.PI * 2;
    const px = x + ((16 * Math.sin(t) ** 3) / 17) * s;
    const py = y - ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17) * s;
    i ? c.lineTo(px, py) : c.moveTo(px, py);
  }
  c.closePath();
}

export function starPath(c: C, x: number, y: number, r: number, inner = 0.45, n = 5) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n, q = i % 2 ? r * inner : r;
    i ? c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
}

export function heart(c: C, x: number, y: number, s: number, color: string, stroke?: string, t = 4) {
  heartPath(c, x, y, s);
  c.fillStyle = color;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = t;
    c.stroke();
  }
}

export function star(c: C, x: number, y: number, s: number, color: string, stroke?: string, t = 4) {
  starPath(c, x, y, s);
  c.fillStyle = color;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = t;
    c.lineJoin = 'round';
    c.stroke();
  }
}

/** Sun rays fanning out of a point. */
export function rays(c: C, x: number, y: number, r: number, n: number, color: string, from = 0, to = Math.PI * 2) {
  for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * (i + 0.25)) / n, b = from + ((to - from) * (i + 0.75)) / n;
    poly(c, [[x, y], [x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(b) * r, y + Math.sin(b) * r]], color);
  }
}

/** Fan of feathers, the headdress motif of the festival. */
export function feathers(c: C, x: number, y: number, r0: number, r1: number, n: number, from: number, to: number, colors: string[]) {
  for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * (i + 0.5)) / n;
    const w = ((to - from) / n) * r1 * 0.42;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.fillStyle = colors[i % colors.length];
    c.beginPath();
    c.moveTo(r0, 0);
    c.quadraticCurveTo((r0 + r1) * 0.55, -w * 1.5, r1, 0);
    c.quadraticCurveTo((r0 + r1) * 0.55, w * 1.5, r0, 0);
    c.fill();
    disc(c, r1 * 0.84, 0, w * 0.55, 'rgba(255,255,255,.85)');
    disc(c, r1 * 0.84, 0, w * 0.3, '#ffc21c');
    line(c, [[r0, 0], [r1 * 0.94, 0]], 'rgba(0,0,0,.35)', 1.5);
    c.restore();
  }
}

/** Painted boards: seams, grain and nail heads. */
export function planks(c: C, w: number, h: number, base: string, n: number, seed: number, vertical = false) {
  const r = new Rng(seed);
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const a = ((vertical ? w : h) * i) / n, t = (vertical ? w : h) / n;
    c.fillStyle = `rgba(${r.chance(0.5) ? '255,255,255' : '0,0,0'},${r.range(0.02, 0.09)})`;
    vertical ? c.fillRect(a, 0, t, h) : c.fillRect(0, a, w, t);
    c.fillStyle = 'rgba(0,0,0,.28)';
    vertical ? c.fillRect(a, 0, 2, h) : c.fillRect(0, a, w, 2);
    for (let k = 0; k < 5; k++) {
      const q = a + r.range(0.1, 0.9) * t, l = vertical ? h : w, s = r.range(0, l * 0.7);
      line(c, vertical ? [[q, s], [q + r.range(-2, 2), s + r.range(30, l * 0.5)]] : [[s, q], [s + r.range(30, l * 0.5), q + r.range(-2, 2)]], 'rgba(0,0,0,.09)', 1);
    }
  }
}

/** Sun, rain and dust: streaks, chips and a dirty lower edge. */
export function wear(c: C, w: number, h: number, seed: number, k = 1) {
  const r = new Rng(seed);
  for (let i = 0; i < 26 * k; i++) {
    const x = r.range(0, w), l = r.range(h * 0.15, h * 0.7), t = r.range(1, 5);
    const g = c.createLinearGradient(0, 0, 0, l);
    g.addColorStop(0, `rgba(60,42,24,${r.range(0.06, 0.18)})`);
    g.addColorStop(1, 'rgba(60,42,24,0)');
    c.fillStyle = g;
    c.fillRect(x, 0, t, l);
  }
  for (let i = 0; i < 40 * k; i++) {
    const x = r.range(0, w), y = r.range(0, h), s = r.range(0.8, 4.2);
    c.fillStyle = r.chance(0.5) ? 'rgba(236,228,206,.5)' : 'rgba(70,50,34,.35)';
    c.beginPath();
    c.moveTo(x - s, y);
    c.lineTo(x + r.range(-1, 1), y - s * r.range(0.4, 1));
    c.lineTo(x + s * r.range(0.6, 1.8), y + r.range(-1, 1));
    c.lineTo(x, y + s * r.range(0.4, 1));
    c.fill();
  }
  const g = c.createLinearGradient(0, h * 0.7, 0, h);
  g.addColorStop(0, 'rgba(80,58,36,0)');
  g.addColorStop(1, `rgba(80,58,36,${0.2 * k})`);
  c.fillStyle = g;
  c.fillRect(0, h * 0.7, w, h * 0.3);
}

/** Small side-view fish. */
export function fish(c: C, x: number, y: number, s: number, body: string, fin: string, dir = 1, bars?: string) {
  c.save();
  c.translate(x, y);
  c.scale(dir, 1);
  poly(c, [[-s * 0.75, 0], [-s * 1.25, -s * 0.42], [-s * 1.1, 0], [-s * 1.25, s * 0.42]], fin);
  poly(c, [[-s * 0.45, -s * 0.28], [-s * 0.1, -s * 0.66], [s * 0.4, -s * 0.3]], fin);
  poly(c, [[-s * 0.2, s * 0.3], [s * 0.05, s * 0.58], [s * 0.25, s * 0.28]], fin);
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(s, s * 0.02);
  c.quadraticCurveTo(s * 0.5, -s * 0.52, -s * 0.85, -s * 0.04);
  c.quadraticCurveTo(s * 0.5, s * 0.52, s, s * 0.02);
  c.fill();
  if (bars) for (const q of [-0.35, -0.05, 0.25]) line(c, [[s * q, -s * 0.2], [s * q - s * 0.03, s * 0.14]], bars, s * 0.08);
  disc(c, s * 0.64, -s * 0.06, s * 0.09, '#fff');
  disc(c, s * 0.66, -s * 0.06, s * 0.045, '#111');
  line(c, [[s * 0.42, -s * 0.2], [s * 0.36, 0], [s * 0.42, s * 0.18]], 'rgba(0,0,0,.35)', s * 0.03);
  c.restore();
}

/** Rows of triangles and lozenges after indigenous basket weaving. */
export function weave(c: C, x: number, y: number, w: number, h: number, colors: [string, string, string]) {
  c.fillStyle = colors[0];
  c.fillRect(x, y, w, h);
  const n = Math.max(1, Math.round(w / h)), s = w / n;
  for (let i = 0; i < n; i++) {
    const q = x + i * s;
    poly(c, [[q, y], [q + s, y], [q + s / 2, y + h / 2]], colors[1]);
    poly(c, [[q, y + h], [q + s, y + h], [q + s / 2, y + h / 2]], colors[1]);
    poly(c, [[q + s / 2, y + h * 0.22], [q + s * 0.78, y + h / 2], [q + s / 2, y + h * 0.78], [q + s * 0.22, y + h / 2]], colors[2]);
    poly(c, [[q + s / 2, y + h * 0.38], [q + s * 0.62, y + h / 2], [q + s / 2, y + h * 0.62], [q + s * 0.38, y + h / 2]], colors[0]);
  }
}

/** Chalkboard or painted menu with dotted leaders. */
export function menu(c: C, w: number, h: number, title: string, rows: [string, string][], o: { bg: string; bg2?: string; head: string; ink: string; price: string; frame: string }) {
  fillBg(c, w, h, o.bg, o.bg2);
  border(c, w, h, o.frame, 7, 0, 4);
  txt(c, title, w / 2, h * 0.115, h * 0.1, { color: o.head, max: w * 0.84 });
  line(c, [[w * 0.12, h * 0.19], [w * 0.88, h * 0.19]], o.head, 2);
  const step = (h * 0.74) / rows.length;
  rows.forEach(([a, b], i) => {
    const y = h * 0.21 + step * (i + 0.5), s = Math.min(step * 0.66, h * 0.085);
    txt(c, a, w * 0.08, y, s, { font: TEXT, weight: 700, color: o.ink, align: 'left', max: w * 0.6 });
    txt(c, b, w * 0.92, y, s, { font: TEXT, weight: 800, color: o.price, align: 'right', max: w * 0.24 });
  });
}
