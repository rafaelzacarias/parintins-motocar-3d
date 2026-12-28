/**
 * One painted atlas for every sign, stained-glass window, clock face and boat name of the riverfront.
 * The upper part of the sheet shines at night (glass, neon, lit letters), the lower part is ordinary paint.
 */
import * as THREE from 'three';
import { TAU } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { Batcher, V3 } from '../../../gfx/batcher';
import { releaseCanvas } from '../../../gfx/canvas';
import { G } from '../../../gfx/globals';
import type { Quality } from '../../../core/contracts';
import type { NightLights } from './lights';
import { SIGN } from './site';

type Ctx = CanvasRenderingContext2D;
type Uv = [number, number, number, number];
type Paint = (g: Ctx, w: number, h: number, rng: Rng) => void;

const SIZE = 2048;
const PAD = 6;
const HEAD = `Bungee, 'Baloo 2 Variable', sans-serif`;
const TEXT = `'Baloo 2 Variable', 'Trebuchet MS', sans-serif`;

export type SignKey =
  | 'rose' | 'lancet0' | 'lancet1' | 'lancet2' | 'lancet3' | 'fan' | 'clock' | 'tympanum' | 'cobogo' | 'portaSanta' | 'porto' | 'mercado' | 'jacare' | 'boto'
  | 'rainha' | 'comandante' | 'estrela' | 'boiuna' | 'andira' | 'tracaja'
  | 'embarque' | 'bilhetes' | 'redes' | 'horarios' | 'bemvindo' | 'heart' | 'star' | 'navega' | 'cargas' | 'gelo'
  | 'tambaqui' | 'jaraqui' | 'pirarucu' | 'banana' | 'farinha' | 'tucupi' | 'pimenta' | 'cupuacu'
  | 'taberna' | 'dindin' | 'horta' | 'rabeta' | 'capela' | 'plaque' | 'festa' | 'poster0' | 'poster1' | 'data';

// ---------------------------------------------------------------- brushes

/** Largest font size (px) at which `s` fits the box; squeezes up to 20 % before shrinking. */
function write(g: Ctx, s: string, x: number, y: number, maxW: number, px: number, font: string, weight = 400): number {
  g.font = `${weight} ${px}px ${font}`;
  const w = g.measureText(s).width;
  const k = Math.min(1, maxW / w);
  g.save();
  g.translate(x, y);
  if (k < 0.8) g.scale(k / 0.8, k / 0.8);
  g.scale(Math.max(k, 0.8), 1);
  g.fillText(s, 0, 0);
  g.restore();
  return k;
}

function centred(g: Ctx) {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
}

/** Brush marks, sun fading and scratches over a finished board. */
function wear(g: Ctx, w: number, h: number, rng: Rng, amount = 1) {
  g.save();
  for (let i = 0; i < 60 * amount; i++) {
    g.globalAlpha = rng.range(0.02, 0.07);
    g.fillStyle = rng.chance(0.5) ? '#fff6dc' : '#3a2412';
    const l = rng.range(0.1, 0.5) * w;
    g.fillRect(rng.range(-0.1, 1) * w, rng.next() * h, l, rng.range(1, 5));
  }
  g.globalAlpha = 0.16;
  const e = g.createLinearGradient(0, 0, 0, h);
  e.addColorStop(0, 'rgba(60,35,15,.9)');
  e.addColorStop(0.12, 'rgba(60,35,15,0)');
  e.addColorStop(0.85, 'rgba(60,35,15,0)');
  e.addColorStop(1, 'rgba(60,35,15,1)');
  g.fillStyle = e;
  g.fillRect(0, 0, w, h);
  g.restore();
}

function board(g: Ctx, w: number, h: number, bg: string, rim: string, inset = 0.07) {
  g.fillStyle = rim;
  g.fillRect(0, 0, w, h);
  const m = h * inset;
  g.fillStyle = bg;
  g.fillRect(m, m, w - 2 * m, h - 2 * m);
}

const poly = (g: Ctx, p: [number, number][]) => {
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
};

function heart(g: Ctx, x: number, y: number, r: number) {
  g.beginPath();
  g.moveTo(x, y + r);
  g.bezierCurveTo(x - r * 1.7, y - r * 0.15, x - r * 0.95, y - r * 1.25, x, y - r * 0.45);
  g.bezierCurveTo(x + r * 0.95, y - r * 1.25, x + r * 1.7, y - r * 0.15, x, y + r);
  g.fill();
}

function star(g: Ctx, x: number, y: number, r: number, n = 5, k = 0.42) {
  poly(g, Array.from({ length: n * 2 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / n, q = i % 2 ? r * k : r;
    return [x + Math.cos(a) * q, y + Math.sin(a) * q];
  }));
  g.fill();
}

interface Letters {
  top: string;
  low: string;
  edge: string;
  glow: string;
  accent: string;
}

/**
 * The ornate two-tone lettering painted on Amazon riverboats: split fill, bright keyline, dark outline,
 * drop shade and a flourish at each end. Transparent background.
 */
function boatLetters(text: string, p: Letters): Paint {
  return (g, w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const t = c.getContext('2d')!;
    const px = h * 0.62;
    t.font = `400 ${px}px ${HEAD}`;
    const room = w - h * 1.75;
    const k = Math.min(1.15, room / t.measureText(text).width);
    const half = (t.measureText(text).width * k) / 2;
    centred(t);
    centred(g);
    // Fill on its own layer so the bands stay inside the glyphs.
    t.save();
    t.translate(w / 2, h * 0.53);
    t.scale(k, 1);
    t.fillStyle = p.top;
    t.fillText(text, 0, 0);
    t.restore();
    t.globalCompositeOperation = 'source-atop';
    t.fillStyle = p.low;
    t.beginPath();
    t.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) t.lineTo(x, h * 0.55 + Math.sin(x / (h * 0.16)) * h * 0.035);
    t.lineTo(w, h);
    t.fill();
    t.strokeStyle = p.glow;
    t.lineWidth = h * 0.018;
    t.beginPath();
    for (let x = 0; x <= w; x += 4) t.lineTo(x, h * 0.515 + Math.sin(x / (h * 0.16)) * h * 0.035);
    t.stroke();
    t.globalAlpha = 0.6;
    t.fillStyle = '#fff';
    t.fillRect(0, h * 0.33, w, h * 0.028);
    t.globalAlpha = 1;

    g.lineJoin = 'round';
    const pass = (dx: number, dy: number, style: string, lw: number) => {
      g.save();
      g.translate(w / 2 + dx, h * 0.53 + dy);
      g.scale(k, 1);
      g.font = `400 ${px}px ${HEAD}`;
      g.strokeStyle = style;
      g.lineWidth = lw;
      g.strokeText(text, 0, 0);
      g.restore();
    };
    pass(h * 0.04, h * 0.05, p.edge, h * 0.2);
    pass(0, 0, p.edge, h * 0.21);
    pass(0, 0, p.glow, h * 0.145);
    pass(0, 0, p.edge, h * 0.075);
    g.drawImage(c, 0, 0);
    // Flourishes: a curl, a leaf and a diamond.
    for (const s of [-1, 1]) {
      const x0 = w / 2 + s * (half + h * 0.18);
      g.strokeStyle = p.edge;
      g.lineWidth = h * 0.06;
      g.lineCap = 'round';
      for (const [col, lw] of [[p.edge, 0.09], [p.accent, 0.045]] as const) {
        g.strokeStyle = col;
        g.lineWidth = h * lw;
        g.beginPath();
        g.moveTo(x0, h * 0.72);
        g.bezierCurveTo(x0 + s * h * 0.5, h * 0.86, x0 + s * h * 0.62, h * 0.3, x0 + s * h * 0.3, h * 0.34);
        g.bezierCurveTo(x0 + s * h * 0.1, h * 0.38, x0 + s * h * 0.2, h * 0.6, x0 + s * h * 0.34, h * 0.52);
        g.stroke();
      }
      g.fillStyle = p.top;
      poly(g, [[x0 + s * h * 0.05, h * 0.3], [x0 + s * h * 0.13, h * 0.18], [x0 + s * h * 0.21, h * 0.3], [x0 + s * h * 0.13, h * 0.42]]);
      g.fill();
      g.strokeStyle = p.edge;
      g.lineWidth = h * 0.025;
      g.stroke();
    }
  };
}

/** Painted shop board: title, optional second line. */
function plate(title: string, bg: string, fg: string, rim: string, o: { sub?: string; font?: string; subFg?: string; shade?: string } = {}): Paint {
  return (g, w, h, rng) => {
    board(g, w, h, bg, rim);
    centred(g);
    const y = o.sub ? h * 0.4 : h * 0.54;
    const px = h * (o.sub ? 0.42 : 0.56);
    if (o.shade) {
      g.fillStyle = o.shade;
      write(g, title, w / 2 + h * 0.025, y + h * 0.03, w * 0.88, px, o.font ?? HEAD);
    }
    g.fillStyle = fg;
    write(g, title, w / 2, y, w * 0.88, px, o.font ?? HEAD);
    if (o.sub) {
      g.fillStyle = o.subFg ?? fg;
      write(g, o.sub, w / 2, h * 0.76, w * 0.86, h * 0.24, TEXT, 700);
    }
    wear(g, w, h, rng);
  };
}

/** Chalk-and-cardboard price tag stuck in the produce. */
function tag(name: string, price: string, bg: string): Paint {
  return (g, w, h, rng) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    centred(g);
    g.fillStyle = '#1d1a17';
    write(g, name, w / 2, h * 0.27, w * 0.92, h * 0.28, TEXT, 800);
    g.fillStyle = '#c3151b';
    write(g, price, w / 2, h * 0.68, w * 0.9, h * 0.5, HEAD);
    wear(g, w, h, rng, 0.4);
  };
}

// ---------------------------------------------------------------- stained glass

const GLASS = ['#d4232f', '#1f5fd0', '#f4b41f', '#1f9a57', '#e8641c', '#7a35b0', '#2aa9c9'];
const LEAD = '#17100c';

function pane(g: Ctx, color: string, rng: Rng, lw: number) {
  g.fillStyle = color;
  g.fill();
  g.save();
  g.clip();
  g.globalAlpha = 0.25 * rng.next();
  g.fillStyle = rng.chance(0.6) ? '#fff' : '#000';
  g.fillRect(-2000, -2000, 6000, 6000);
  g.restore();
  g.strokeStyle = LEAD;
  g.lineWidth = lw;
  g.stroke();
}

const rose: Paint = (g, w, _h, rng) => {
  const c = w / 2;
  g.fillStyle = LEAD;
  g.beginPath();
  g.arc(c, c, c, 0, TAU);
  g.fill();
  g.translate(c, c);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    g.beginPath();
    g.arc(Math.cos(a) * c * 0.88, Math.sin(a) * c * 0.88, c * 0.088, 0, TAU);
    pane(g, GLASS[i % 2 ? 2 : 0], rng, 4);
  }
  for (let i = 0; i < 12; i++) {
    g.save();
    g.rotate((i / 12) * TAU);
    const col = [GLASS[1], GLASS[0], GLASS[6], GLASS[2]][i % 4];
    g.beginPath();
    g.moveTo(-c * 0.07, -c * 0.3);
    g.lineTo(-c * 0.165, -c * 0.62);
    g.arc(0, -c * 0.62, c * 0.165, Math.PI, 0);
    g.lineTo(c * 0.07, -c * 0.3);
    g.closePath();
    pane(g, col, rng, 5);
    g.beginPath();
    g.arc(0, -c * 0.62, c * 0.085, 0, TAU);
    pane(g, '#fff1c4', rng, 4);
    poly(g, [[0, -c * 0.34], [-c * 0.05, -c * 0.43], [0, -c * 0.52], [c * 0.05, -c * 0.43]]);
    pane(g, GLASS[3], rng, 3);
    g.restore();
  }
  g.beginPath();
  g.arc(0, 0, c * 0.29, 0, TAU);
  pane(g, '#1748b8', rng, 6);
  g.fillStyle = '#ffd34a';
  star(g, 0, 0, c * 0.24, 8, 0.5);
  g.beginPath();
  g.arc(0, 0, c * 0.1, 0, TAU);
  pane(g, '#fff8e0', rng, 4);
};

/** Tall window: a mosaic running from river blue to sunset gold with a regional emblem in the middle. */
function lancet(kind: number): Paint {
  return (g, w, h, rng) => {
    g.fillStyle = LEAD;
    g.fillRect(0, 0, w, h);
    const ramp = [['#173f9e', '#1f74c9', '#27a6b8', '#f0b52a', '#e2541e', '#b81d34'], ['#0f6a48', '#23a05a', '#8dc63f', '#f7c933', '#ee7d1a', '#c4242c'], ['#4b2a92', '#7a3fb8', '#d0408a', '#f0902a', '#f9cf45', '#fff0b8'], ['#124a8f', '#2a86d8', '#79c7e8', '#ffe9a0', '#f5b52b', '#d6452a']][kind];
    const cols = 4, rows = 15, m = w * 0.13;
    const cw = (w - 2 * m) / cols, rh = (h - 2 * m) / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const j = (n: number) => (rng.next() - 0.5) * n;
      const x = m + c * cw, y = h - m - (r + 1) * rh;
      const t = (r / rows) * (ramp.length - 1) + j(1.1);
      poly(g, [[x + (c ? j(6) : 0), y + j(6)], [x + cw + (c < cols - 1 ? j(6) : 0), y + j(6)], [x + cw, y + rh + j(4)], [x, y + rh + j(4)]]);
      pane(g, ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(t)))], rng, 3.5);
    }
    for (let r = 0; r < 22; r++) for (const x of [2, w - m + 2]) {
      g.beginPath();
      g.rect(x, 2 + (r * (h - 4)) / 22, m - 5, (h - 4) / 22 - 3);
      pane(g, r % 2 ? GLASS[2] : GLASS[kind % 2], rng, 2);
    }
    const cx = w / 2, cy = h * 0.46, R = w * 0.33;
    g.beginPath();
    g.arc(cx, cy, R, 0, TAU);
    pane(g, '#fff0c0', rng, 6);
    g.fillStyle = ['#b81d34', '#1748b8', '#0f7a4a', '#c4242c'][kind];
    if (kind === 0) heart(g, cx, cy, R * 0.6);
    else if (kind === 1) star(g, cx, cy, R * 0.8);
    else if (kind === 2) {
      // Pirarucu leaping.
      g.beginPath();
      g.ellipse(cx, cy, R * 0.72, R * 0.3, -0.5, 0, TAU);
      g.fill();
      poly(g, [[cx - R * 0.45, cy + R * 0.2], [cx - R * 0.9, cy + R * 0.12], [cx - R * 0.62, cy + R * 0.72]]);
      g.fill();
    } else for (let i = 0; i < 9; i++) {
      // Victoria regia flower.
      g.beginPath();
      g.ellipse(cx + Math.cos((i / 9) * TAU) * R * 0.42, cy + Math.sin((i / 9) * TAU) * R * 0.42, R * 0.42, R * 0.17, (i / 9) * TAU, 0, TAU);
      g.fill();
    }
  };
}

/** Market fanlight: three rings of coloured glass between white iron ribs. */
const fan: Paint = (g, w, h, rng) => {
  g.fillStyle = '#f3efe2';
  g.beginPath();
  g.arc(w / 2, h, w / 2, Math.PI, TAU);
  g.fill();
  const cols = ['#f0a81e', '#1f9a57', '#d4232f', '#2a86d8', '#f6d65a', '#e8641c'];
  const N = 12, rings: [number, number][] = [[0.16, 0.46], [0.49, 0.75], [0.78, 0.97]];
  g.translate(w / 2, h);
  rings.forEach(([a, b], k) => {
    const n = N * (k === 2 ? 2 : 1);
    for (let i = 0; i < n; i++) {
      const t0 = Math.PI + ((i + 0.06) / n) * Math.PI, t1 = Math.PI + ((i + 0.94) / n) * Math.PI;
      g.beginPath();
      g.arc(0, 0, (b * w) / 2, t0, t1);
      g.arc(0, 0, (a * w) / 2, t1, t0, true);
      g.closePath();
      pane(g, cols[(i * (k === 1 ? 1 : 5) + k * 2) % cols.length], rng, 1.5);
    }
  });
  g.beginPath();
  g.arc(0, 0, w * 0.075, Math.PI, TAU);
  pane(g, '#fff3cf', rng, 3);
};

const clock: Paint = (g, w) => {
  const c = w / 2;
  g.translate(c, c);
  g.strokeStyle = g.fillStyle = '#43241c';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, c * 0.77, 0, TAU);
  g.stroke();
  centred(g);
  g.font = `800 ${c * 0.29}px ${TEXT}`;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.fillText(String(i || 12), Math.sin(a) * c * 0.87, -Math.cos(a) * c * 0.87);
  }
};

/** Perforated blocks in the cross and the flanking screens of the cathedral. */
const cobogo: Paint = (g, w, h) => {
  g.fillStyle = '#765044';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#21191c';
  const dx = w / 6, dy = h / 8;
  for (let j = 0; j <= 16; j++) for (let i = 0; i <= 6; i++) {
    const x = (i + (j % 2) / 2) * dx, y = j * dy / 2;
    poly(g, [[x - dx * 0.41, y], [x, y - dy * 0.43], [x + dx * 0.41, y], [x, y + dy * 0.43]]);
    g.fill();
  }
};

/** Mosaic over the portal: Our Lady of Mount Carmel on a gold ground, river waves at her feet. */
const tympanum: Paint = (g, w, h, rng) => {
  g.fillStyle = '#e0a92c';
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(w / 2, h * 0.5);
  for (let i = 0; i < 36; i++) {
    g.rotate(TAU / 36);
    g.fillStyle = i % 2 ? '#f6cf5c' : '#d3931f';
    poly(g, [[0, 0], [-w * 0.05, -w], [w * 0.05, -w]]);
    g.fill();
  }
  g.restore();
  const x = w / 2;
  for (let i = 0; i < 4; i++) {
    g.fillStyle = ['#1c4fae', '#2f7fd0', '#1a4595', '#5fb0e0'][i];
    g.beginPath();
    g.moveTo(0, h);
    for (let q = 0; q <= w; q += 6) g.lineTo(q, h * (0.8 + i * 0.055) + Math.sin(q / 13 + i * 2) * h * 0.022);
    g.lineTo(w, h);
    g.fill();
  }
  // Brown habit, cream mantle edged in gold, two haloed and crowned heads.
  g.fillStyle = '#ffdf8a';
  g.beginPath();
  g.ellipse(x, h * 0.56, h * 0.44, h * 0.5, 0, 0, TAU);
  g.fill();
  const robe = (k: number, col: string) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x, h * 0.2);
    g.bezierCurveTo(x - h * 0.2 * k, h * 0.26, x - h * 0.24 * k, h * 0.5, x - h * 0.33 * k, h * 0.93);
    g.lineTo(x + h * 0.33 * k, h * 0.93);
    g.bezierCurveTo(x + h * 0.24 * k, h * 0.5, x + h * 0.2 * k, h * 0.26, x, h * 0.2);
    g.fill();
  };
  robe(1.06, '#b98a1e');
  robe(1, '#fdf6e4');
  robe(0.56, '#6b3d1f');
  g.fillStyle = '#4e2a14';
  g.fillRect(x - h * 0.05, h * 0.5, h * 0.1, h * 0.43);
  const face = (fx: number, fy: number, r: number) => {
    g.fillStyle = '#fff0b8';
    g.beginPath();
    g.arc(fx, fy, r * 1.7, 0, TAU);
    g.fill();
    g.fillStyle = '#c98a5c';
    g.beginPath();
    g.ellipse(fx, fy, r * 0.82, r, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#c3151b';
    poly(g, [[fx - r, fy - r * 0.75], [fx - r * 1.1, fy - r * 1.7], [fx - r * 0.4, fy - r * 1.25], [fx, fy - r * 1.9], [fx + r * 0.4, fy - r * 1.25], [fx + r * 1.1, fy - r * 1.7], [fx + r, fy - r * 0.75]]);
    g.fill();
  };
  face(x, h * 0.34, h * 0.1);
  face(x + h * 0.15, h * 0.58, h * 0.062);
  g.fillStyle = '#fff6d0';
  for (let i = 0; i < 10; i++) star(g, w * (0.12 + 0.76 * (i / 9)), h * (0.62 - Math.sin((i / 9) * Math.PI) * 0.5), h * 0.035);
  // Tessera grid.
  g.strokeStyle = 'rgba(70,40,10,.22)';
  g.lineWidth = 1;
  g.beginPath();
  for (let q = 0; q < w; q += 6) { g.moveTo(q + rng.range(-1, 1), 0); g.lineTo(q, h); }
  for (let q = 0; q < h; q += 6) { g.moveTo(0, q); g.lineTo(w, q + rng.range(-1, 1)); }
  g.stroke();
};

// ---------------------------------------------------------------- lit letters

const porto: Paint = (g, w, h) => {
  const e = g.createLinearGradient(0, 0, 0, h);
  e.addColorStop(0, '#0f3f8f');
  e.addColorStop(1, '#0a2a66');
  g.fillStyle = '#ffc21c';
  g.fillRect(0, 0, w, h);
  g.fillStyle = e;
  g.fillRect(7, 7, w - 14, h - 14);
  centred(g);
  g.fillStyle = '#06183c';
  write(g, 'PORTO DE PARINTINS', w / 2 + 6, h * 0.56 + 6, w * 0.8, h * 0.66, HEAD);
  g.fillStyle = '#fff7e2';
  write(g, 'PORTO DE PARINTINS', w / 2, h * 0.56, w * 0.8, h * 0.66, HEAD);
  g.fillStyle = '#e3202a';
  heart(g, h * 0.6, h * 0.52, h * 0.24);
  g.fillStyle = '#4c97ff';
  star(g, w - h * 0.6, h * 0.53, h * 0.32);
};

const mercado: Paint = (g, w, h) => {
  g.fillStyle = '#0e5a3c';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#ffd35a';
  g.lineWidth = 5;
  g.strokeRect(9, 9, w - 18, h - 18);
  g.lineWidth = 2;
  g.strokeRect(17, 17, w - 34, h - 34);
  centred(g);
  g.fillStyle = '#06301f';
  write(g, 'MERCADO MUNICIPAL', w / 2 + 5, h * 0.42 + 5, w * 0.84, h * 0.5, HEAD);
  g.fillStyle = '#ffe9a8';
  write(g, 'MERCADO MUNICIPAL', w / 2, h * 0.42, w * 0.84, h * 0.5, HEAD);
  write(g, 'Leopoldo Neves', w / 2, h * 0.77, w * 0.6, h * 0.26, TEXT, 700);
};

const jacare: Paint = (g, w, h) => {
  g.fillStyle = '#ffcb2e';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#17803f';
  g.fillRect(6, 6, w - 12, h * 0.68);
  // Grinning alligator.
  const x = h * 0.2, y = h * 0.4;
  g.fillStyle = '#9be23c';
  poly(g, [[x, y - 16], [x + 120, y - 6], [x + 132, y + 6], [x + 10, y + 14]]);
  g.fill();
  poly(g, [[x + 8, y + 22], [x + 126, y + 14], [x + 120, y + 26], [x + 12, y + 40]]);
  g.fill();
  g.beginPath();
  g.arc(x + 26, y - 20, 13, 0, TAU);
  g.fill();
  g.fillStyle = '#fff';
  for (let i = 0; i < 8; i++) { poly(g, [[x + 24 + i * 12, y + 8], [x + 30 + i * 12, y + 20], [x + 36 + i * 12, y + 8]]); g.fill(); }
  g.beginPath();
  g.arc(x + 28, y - 21, 6, 0, TAU);
  g.fill();
  g.fillStyle = '#111';
  g.beginPath();
  g.arc(x + 30, y - 20, 3, 0, TAU);
  g.fill();
  centred(g);
  g.fillStyle = '#fff6d8';
  write(g, 'PONTÃO DO JACARÉ', w * 0.6, h * 0.39, w * 0.7, h * 0.36, HEAD);
  g.fillStyle = '#7a1610';
  write(g, 'GASOLINA • DIESEL • GELO • ISCA', w / 2, h * 0.86, w * 0.9, h * 0.18, TEXT, 800);
};

const boto: Paint = (g, w, h) => {
  g.fillStyle = '#2a0d33';
  g.fillRect(0, 0, w, h);
  g.shadowColor = '#ff4fa8';
  g.shadowBlur = 14;
  g.strokeStyle = '#ff7cc0';
  g.lineWidth = 5;
  g.strokeRect(10, 10, w - 20, h - 20);
  centred(g);
  g.fillStyle = '#ffd3ec';
  write(g, 'BAR DO BOTO', w / 2, h * 0.55, w * 0.82, h * 0.48, HEAD);
  g.shadowBlur = 0;
};

// ---------------------------------------------------------------- paint

const timetable: Paint = (g, w, h, rng) => {
  board(g, w, h, '#123b2a', '#c99a4a', 0.03);
  centred(g);
  g.fillStyle = '#ffd35a';
  write(g, 'SAÍDAS', w / 2, h * 0.13, w * 0.8, h * 0.15, HEAD);
  g.textAlign = 'left';
  const rows = [['Manaus', '18h'], ['Santarém', '07h'], ['Juruti', '14h'], ['Barreirinha', '13h'], ['Nhamundá', '09h'], ['Mocambo', 'quando encher']];
  rows.forEach(([a, b], i) => {
    const y = h * (0.29 + i * 0.125);
    g.fillStyle = '#f4f1e2';
    g.font = `600 ${h * 0.095}px ${TEXT}`;
    g.fillText(a, w * 0.09, y);
    g.fillStyle = '#ffb347';
    g.textAlign = 'right';
    g.fillText(b, w * 0.92, y);
    g.textAlign = 'left';
  });
  wear(g, w, h, rng, 0.5);
};

function poster(red: boolean): Paint {
  return (g, w, h, rng) => {
    const e = g.createLinearGradient(0, 0, 0, h);
    e.addColorStop(0, red ? '#d7141a' : '#0f4fc4');
    e.addColorStop(1, red ? '#7a0a12' : '#08265f');
    g.fillStyle = e;
    g.fillRect(0, 0, w, h);
    g.fillStyle = red ? '#fff' : '#15151a';
    // Ox head.
    g.beginPath();
    g.ellipse(w / 2, h * 0.42, w * 0.22, h * 0.15, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(w / 2, h * 0.52, w * 0.13, h * 0.09, 0, 0, TAU);
    g.fill();
    g.strokeStyle = '#ffd35a';
    g.lineWidth = w * 0.06;
    g.beginPath();
    g.arc(w / 2, h * 0.22, w * 0.27, 0.25, Math.PI - 0.25);
    g.stroke();
    g.fillStyle = red ? '#d7141a' : '#2f7bff';
    if (red) heart(g, w / 2, h * 0.38, w * 0.09);
    else star(g, w / 2, h * 0.38, w * 0.11);
    centred(g);
    g.fillStyle = '#ffd35a';
    write(g, 'FESTIVAL', w / 2, h * 0.75, w * 0.86, h * 0.12, HEAD);
    g.fillStyle = '#fff';
    write(g, 'JUNHO', w / 2, h * 0.88, w * 0.86, h * 0.09, HEAD);
    wear(g, w, h, rng, 0.6);
  };
}

const crest = (bg: string, fn: (g: Ctx, c: number) => void): Paint => (g, w, h) => {
  g.fillStyle = '#ffc21c';
  g.fillRect(0, 0, w, h);
  g.fillStyle = bg;
  g.fillRect(7, 7, w - 14, h - 14);
  g.fillStyle = '#fff';
  fn(g, w / 2);
};

const GLOW: [SignKey, number, number, Paint][] = [
  ['rose', 420, 420, rose],
  ['lancet0', 112, 336, lancet(0)], ['lancet1', 112, 336, lancet(1)], ['lancet2', 112, 336, lancet(2)], ['lancet3', 112, 336, lancet(3)],
  ['fan', 460, 230, fan], ['clock', 256, 256, clock], ['tympanum', 204, 118, tympanum],
  ['cobogo', 112, 200, cobogo], ['portaSanta', 240, 54, plate('PORTA SANTA', '#f6e8ce', '#40251e', '#a6795e')],
  ['jacare', 620, 170, jacare], ['porto', 1380, 150, porto],
  ['mercado', 1180, 130, mercado], ['boto', 320, 110, boto],
];

const PAINT: [SignKey, number, number, Paint][] = [
  ['horarios', 340, 260, timetable], ['poster0', 180, 250, poster(true)], ['poster1', 180, 250, poster(false)],
  ['heart', 150, 150, crest('#d7141a', (g, c) => heart(g, c, c * 1.02, c * 0.5))], ['star', 150, 150, crest('#0f4fc4', (g, c) => star(g, c, c * 1.04, c * 0.66))],
  ['dindin', 220, 140, plate('DINDIN', '#fff3d6', '#d0218a', '#2aa9c9', { sub: 'cupuaçu • taperebá • R$ 2', subFg: '#0e6a4a' })],
  ['plaque', 240, 130, plate('N. SRA. DO CARMO', '#8a6a34', '#ffe9b0', '#5d4420', { sub: 'Padroeira de Parintins', font: TEXT })],
  ['rainha', 1080, 130, boatLetters('Rainha do Baixo Amazonas', { top: '#ffb400', low: '#d8201a', edge: '#0e1f52', glow: '#fff3c4', accent: '#2f9a4a' })],
  ['comandante', 860, 130, boatLetters('Comandante Jaraqui', { top: '#25a7ea', low: '#0f3f9c', edge: '#130d28', glow: '#fff0c0', accent: '#f2a31c' })],
  ['estrela', 860, 130, boatLetters('Estrela de Parintins', { top: '#f4452e', low: '#9c0d18', edge: '#22090e', glow: '#ffe9b0', accent: '#1f6fd0' })],
  ['andira', 760, 130, boatLetters('Flor do Andirá', { top: '#f45aa6', low: '#a8125f', edge: '#0a3a2e', glow: '#ffeec8', accent: '#ffc21c' })],
  ['boiuna', 520, 130, boatLetters('Boiúna II', { top: '#7cc82a', low: '#0f6a32', edge: '#171005', glow: '#fff2b8', accent: '#e8641c' })],
  ['tracaja', 520, 110, boatLetters('Balsa Tracajá', { top: '#ffffff', low: '#f2b632', edge: '#0c2a1c', glow: '#ffffff', accent: '#ffffff' })],
  ['festa', 980, 120, (g, w, h, rng) => {
    board(g, w, h, '#f8efd8', '#7a4a22', 0.09);
    centred(g);
    g.fillStyle = '#7a4a22';
    write(g, 'FESTA DE NOSSA SENHORA DO CARMO', w / 2, h * 0.41, w * 0.9, h * 0.42, HEAD);
    g.fillStyle = '#b01c24';
    write(g, '6 a 16 de julho  •  novena, arraial e procissão fluvial', w / 2, h * 0.76, w * 0.86, h * 0.25, TEXT, 700);
    wear(g, w, h, rng, 0.5);
  }],
  ['bemvindo', 860, 120, plate('BEM-VINDO À ILHA', '#0e5a3c', '#fff6d8', '#ffc21c', { sub: 'aqui o boi é quem manda' })],
  ['embarque', 440, 100, plate('EMBARQUE', '#ffc21c', '#1b2a52', '#1b2a52')],
  ['bilhetes', 440, 100, plate('PASSAGENS', '#fff6e6', '#b3121c', '#b3121c')],
  ['redes', 460, 130, plate('REDES DA NAZA', '#7a1f6a', '#ffe27a', '#ff8a3a', { sub: 'casal • solteiro • varanda de crochê', subFg: '#ffd3ec' })],
  ['navega', 460, 120, plate('NAVEGA NORTE', '#c4361e', '#fff1da', '#c4361e', { sub: 'transportes que boiam', shade: '#5c140a' })],
  ['cargas', 460, 120, plate('BOTO CARGAS', '#1c6fb8', '#ffffff', '#1c6fb8', { sub: 'entrega antes da cheia', shade: '#0a2a4f' })],
  ['gelo', 260, 110, plate('GELO', '#e9fbff', '#1677c4', '#1677c4', { shade: '#9fd8f2' })],
  ['taberna', 460, 120, plate('TABERNA DA CURICA', '#1f8a78', '#fff3cf', '#ffc21c', { sub: 'secos, molhados e fofoca' })],
  ['rabeta', 460, 120, plate('CONSERTA-SE RABETA', '#fff0cf', '#14406e', '#d0541e', { sub: 'motor, hélice e orgulho', subFg: '#d0541e' })],
  ['horta', 420, 100, plate('HORTA FLUTUANTE', '#fdf6df', '#1f7a3a', '#1f7a3a')],
  ['capela', 380, 90, plate('CAPELA S. PEDRO', '#ffffff', '#1a52a8', '#1a52a8', { font: TEXT })],
  ['data', 200, 90, plate('1913', '#f7ecd2', '#8a3a1e', '#e2cfa4')],
  ['tambaqui', 200, 116, tag('TAMBAQUI', '14,00', '#fff6d8')], ['jaraqui', 200, 116, tag('JARAQUI', '8,00', '#e9f6d8')],
  ['pirarucu', 200, 116, tag('PIRARUCU', '28,00', '#fff6d8')], ['banana', 200, 116, tag('PACOVÃ', '6,00', '#ffef9a')],
  ['farinha', 200, 116, tag('FARINHA', '9,00', '#fff6d8')], ['tucupi', 200, 116, tag('TUCUPI', '12,00', '#ffe28a')],
  ['pimenta', 200, 116, tag('MURUPI', '5,00', '#ffd9c4')], ['cupuacu', 200, 116, tag('CUPUAÇU', '7,00', '#eef0d0')],
];

interface Slot {
  x: number;
  y: number;
  w: number;
  h: number;
  paint: Paint;
}

/** Shelf packer; keeps the glowing group in the upper part of the sheet. */
function pack(): { slots: Map<SignKey, Slot>; split: number } {
  const slots = new Map<SignKey, Slot>();
  let y = PAD, split = 0;
  for (const group of [GLOW, PAINT]) {
    let x = PAD, row = 0;
    for (const [key, w, h, paint] of [...group].sort((a, b) => b[2] - a[2])) {
      if (x + w + PAD > SIZE) {
        x = PAD;
        y += row + PAD * 2;
        row = 0;
      }
      slots.set(key, { x, y, w, h, paint });
      x += w + PAD * 2;
      row = Math.max(row, h);
    }
    y += row + PAD * 2;
    split ||= y - PAD;
  }
  if (y > SIZE) throw new Error(`Sign atlas overflow: ${y}`);
  return { slots, split };
}

export class Signs {
  readonly material: THREE.MeshStandardMaterial;
  private slots: Map<SignKey, Slot>;

  constructor(quality: Quality, night: NightLights) {
    const { slots, split } = pack();
    this.slots = slots;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, alphaTest: 0.45 });
    m.name = 'river-signs';
    const glow = { value: 1 - split / SIZE };
    m.onBeforeCompile = (s) => {
      s.uniforms.uNight = G.uNight;
      s.uniforms.uGlow = glow;
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform float uGlow;')
        .replace('#include <emissivemap_fragment>', `#ifdef USE_MAP
  totalEmissiveRadiance += diffuseColor.rgb * uNight * ( vMapUv.y > uGlow ? 1.05 : 0.05 );
#endif`);
    };
    m.customProgramCacheKey = () => 'river-signs';
    this.material = quality === 'low' ? m : night.inject(m);
    // Headless callers (tests) only need geometry.
    if (typeof document === 'undefined') return;

    const k = quality === 'low' ? 0.5 : 1;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE * k;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    m.map = tex;
    const draw = () => {
      const g = canvas.getContext('2d')!;
      g.setTransform(k, 0, 0, k, 0, 0);
      g.clearRect(0, 0, SIZE, SIZE);
      let seed = 1;
      for (const s of slots.values()) {
        g.save();
        g.translate(s.x, s.y);
        g.beginPath();
        g.rect(0, 0, s.w, s.h);
        g.clip();
        s.paint(g, s.w, s.h, new Rng(seed++));
        g.restore();
      }
      tex.needsUpdate = true;
    };
    draw();
    // Paint again once the web fonts are in, in case they arrive after the city.
    if (!document.fonts.check(`40px Bungee`) || !document.fonts.check(`700 40px 'Baloo 2 Variable'`)) {
      Promise.all([document.fonts.load('40px Bungee'), document.fonts.load(`700 40px 'Baloo 2 Variable'`)]).then(() => {
        draw();
        releaseCanvas(tex);
      }, () => {});
    } else releaseCanvas(tex);
  }

  uv(key: SignKey): Uv {
    const s = this.slots.get(key)!;
    const e = 0.75;
    return [(s.x + e) / SIZE, 1 - (s.y + s.h - e) / SIZE, (s.x + s.w - e) / SIZE, 1 - (s.y + e) / SIZE];
  }

  aspect(key: SignKey): number {
    const s = this.slots.get(key)!;
    return s.w / s.h;
  }

  /** Upright sign facing +z; (x, y) is the middle of its lower edge. Height follows the artwork unless given. */
  quad(b: Batcher, key: SignKey, x: number, y: number, z: number, w: number, h = w / this.aspect(key), o: { color?: number; back?: boolean } = {}) {
    const uv = this.uv(key);
    b.quad(SIGN, [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], { uv, color: o.color });
    if (o.back) b.quad(SIGN, [x + w / 2, y, z - 0.01], [x - w / 2, y, z - 0.01], [x - w / 2, y + h, z - 0.01], [x + w / 2, y + h, z - 0.01], { uv, color: o.color });
  }

  /** Free quad, corners counter-clockwise from the lower left of the artwork. */
  patch(b: Batcher, key: SignKey, p: [V3, V3, V3, V3], color?: number) {
    b.quad(SIGN, p[0], p[1], p[2], p[3], { uv: this.uv(key), color });
  }
}
