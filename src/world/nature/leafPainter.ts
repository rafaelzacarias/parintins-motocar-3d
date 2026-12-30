/** Canvas painting of the leaf atlas. Coordinates are 256 units per atlas cell; the light comes from the top left. */
import { TAU, clamp, lerp } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { CellName } from './leafAtlas';

type G = CanvasRenderingContext2D;
type RGB = readonly [number, number, number];
type CellPainter = (name: CellName, fn: (g: G, w: number, h: number, rng: Rng) => void) => void;

const css = (c: RGB, k = 1, a = 1) => `rgba(${clamp(c[0] * k, 0, 255) | 0},${clamp(c[1] * k, 0, 255) | 0},${clamp(c[2] * k, 0, 255) | 0},${a})`;
const blend = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const RIB: RGB = [196, 206, 128];

/** One blade from (x, y) towards `ang`: two halves in different tones and a midrib read as a folded leaf. */
export function leaf(g: G, x: number, y: number, ang: number, len: number, wid: number, bend: number, col: RGB, rib = 0, contrast = 0.17) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const tx = x + c * len - s * bend * len, ty = y + s * len + c * bend * len;
  const mx = x + c * len * 0.52, my = y + s * len * 0.52;
  for (const side of [-1, 1]) {
    const nx = -s * side * wid * 1.35, ny = c * side * wid * 1.35;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + c * len * 0.16 + nx, y + s * len * 0.16 + ny, lerp(mx, tx, 0.4) + nx * 0.85, lerp(my, ty, 0.4) + ny * 0.85, tx, ty);
    g.quadraticCurveTo(mx, my, x, y);
    g.closePath();
    const lit = side * (s * 0.55 - c * 0.83);
    g.fillStyle = css(col, 1 + lit * contrast);
    g.fill();
  }
  if (rib > 0) {
    g.strokeStyle = css(blend(col, RIB, 0.42), 1, 0.85);
    g.lineWidth = rib;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(mx, my, lerp(mx, tx, 0.94), lerp(my, ty, 0.94));
    g.stroke();
  }
}

/** Darkens what is already painted, so older layers sink back. */
function shade(g: G, x: number, y: number, r: number, a: number, col = '10,18,8') {
  g.globalCompositeOperation = 'source-atop';
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${col},${a})`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalCompositeOperation = 'source-over';
}

function twig(g: G, x: number, y: number, tx: number, ty: number, w: number, col: RGB = [84, 66, 44]) {
  g.strokeStyle = css(col);
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(tx, ty);
  g.stroke();
}

// ------------------------------------------------------------ crown clusters

function mango(g: G, S: number, rng: Rng, count: number) {
  const spots = Array.from({ length: count }, (_, i) => {
    const a = i * 2.4 + rng.range(-0.4, 0.4), r = Math.sqrt((i + 0.4) / count) * 0.32 * S;
    return [S * 0.5 + Math.cos(a) * r, S * 0.46 + Math.sin(a) * r * 0.94] as const;
  });
  rng.shuffle(spots);
  for (const [x, y] of spots) twig(g, S * 0.5, S * 0.52, x, y, 4);
  spots.forEach(([x, y], i) => {
    const d = i / (count - 1);
    const n = rng.int(11, 15);
    const a0 = rng.range(0, TAU);
    for (let j = 0; j < n; j++) {
      const a = a0 + (j / n) * TAU + rng.range(-0.2, 0.2);
      // Mango leaves hang from the whorl.
      const ang = Math.atan2(Math.sin(a) + 0.55, Math.cos(a));
      const len = S * rng.range(0.125, 0.195);
      const col: RGB = rng.chance(0.045) ? [164, 132, 70] : blend([38, 68, 30], [104, 142, 58], Math.pow(rng.next(), 1.5) * 0.7 + d * 0.25);
      leaf(g, x, y, ang, len, len * 0.115, rng.range(-0.16, 0.16), blend([18, 34, 16], col, 0.45 + d * 0.55), 1.7);
    }
    shade(g, x, y, S * 0.075, 0.4);
  });
}

interface BroadStyle {
  twigs: number;
  len: number;
  ratio: number;
  reach: number;
  dark: RGB;
  light: RGB;
}

function broad(g: G, S: number, rng: Rng, o: BroadStyle) {
  for (let i = 0; i < o.twigs; i++) {
    const d = i / (o.twigs - 1);
    const a = i * 2.4 + rng.range(-0.35, 0.35);
    const L = S * o.reach * rng.range(0.72, 1);
    const sx = S * 0.5 + Math.cos(a) * S * 0.03, sy = S * 0.51 + Math.sin(a) * S * 0.03;
    const bend = rng.range(-0.35, 0.35);
    const px = (t: number) => sx + Math.cos(a + bend * t) * L * t;
    const py = (t: number) => sy + Math.sin(a + bend * t) * L * t;
    twig(g, sx, sy, px(1), py(1), 3);
    const m = Math.max(3, Math.round(L / (S * o.len * 0.44)));
    for (let j = 1; j <= m; j++) {
      const t = j / m;
      for (const side of j === m ? [-1, 0, 1] : [-1, 1]) {
        const w = a + bend * t + side * rng.range(0.55, 1.15);
        const ang = Math.atan2(Math.sin(w) + 0.22, Math.cos(w));
        const len = S * o.len * rng.range(0.78, 1.12) * (1 - 0.22 * t);
        const col = blend(o.dark, o.light, Math.pow(rng.next(), 1.3) * 0.75 + d * 0.25);
        leaf(g, px(t), py(t), ang, len, len * o.ratio, rng.range(-0.12, 0.12), blend([20, 36, 16], col, 0.5 + d * 0.5), 1.4, 0.2);
      }
    }
    if (i % 3 === 2) shade(g, S * 0.5, S * 0.51, S * 0.24, 0.3);
  }
  // A last rosette covers the point where the twigs meet.
  const n = Math.round(1.5 / o.len);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = S * 0.075 * Math.sqrt(i / n);
    const len = S * o.len * rng.range(0.8, 1.1);
    leaf(g, S * 0.5 + Math.cos(a) * r, S * 0.5 + Math.sin(a) * r, Math.atan2(Math.sin(a) + 0.2, Math.cos(a)), len, len * o.ratio, rng.range(-0.1, 0.1), blend(o.dark, o.light, 0.25 + rng.next() * 0.6), 1.4, 0.2);
  }
}

/** Feathery bipinnate foliage of flamboyants and rain trees. */
function feathery(g: G, S: number, rng: Rng) {
  const n = 17;
  for (let i = 0; i < n; i++) {
    const d = i / (n - 1);
    const a = i * 2.4 + rng.range(-0.3, 0.3);
    const L = S * rng.range(0.34, 0.47);
    const droop = rng.range(0.1, 0.4) * (Math.cos(a) >= 0 ? 1 : -1);
    const col = blend([44, 84, 34], [128, 164, 70], rng.next() * 0.65 + d * 0.3);
    let x = S * 0.5, y = S * 0.5;
    const steps = 13;
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const w = a + droop * t;
      const nx = x + (Math.cos(w) * L) / steps, ny = y + (Math.sin(w) * L) / steps;
      twig(g, x, y, nx, ny, 1.8, [96, 104, 50]);
      if (j > 1) {
        const pl = S * 0.1 * Math.sin(Math.PI * clamp(t * 0.95 + 0.08));
        for (const side of [-1, 1]) {
          const pa = w + side * 1.05;
          g.strokeStyle = css(col, (0.62 + d * 0.38) * rng.range(0.85, 1.12));
          g.lineWidth = 2.7;
          g.lineCap = 'round';
          g.beginPath();
          for (let q = 0; q < 8; q++) {
            const bx = x + (Math.cos(pa) * pl * (q + 0.6)) / 8, by = y + (Math.sin(pa) * pl * (q + 0.6)) / 8;
            for (const e of [-1, 1]) {
              g.moveTo(bx, by);
              g.lineTo(bx + Math.cos(pa + e * 0.95) * 5.4, by + Math.sin(pa + e * 0.95) * 5.4);
            }
          }
          g.stroke();
        }
      }
      x = nx;
      y = ny;
    }
  }
  shade(g, S * 0.5, S * 0.52, S * 0.22, 0.25);
}

/** Near-white blossom trusses: the plant's tint gives them their colour. */
function blossoms(g: G, S: number, rng: Rng) {
  const heads = 25;
  for (let i = 0; i < heads; i++) {
    const a = i * 2.4 + rng.range(-0.3, 0.3), r = Math.sqrt((i + 0.3) / heads) * S * 0.38;
    const cx = S * 0.5 + Math.cos(a) * r, cy = S * 0.5 + Math.sin(a) * r;
    for (let j = 0; j < 9; j++) {
      const b = rng.range(0, TAU), q = Math.sqrt(rng.next()) * S * 0.078;
      const x = cx + Math.cos(b) * q, y = cy + Math.sin(b) * q;
      const k = (0.72 + 0.28 * (j / 8)) * rng.range(0.88, 1);
      const R = S * rng.range(0.022, 0.034);
      const turn = rng.range(0, TAU);
      for (let p = 0; p < 5; p++) {
        const w = turn + (p / 5) * TAU;
        g.fillStyle = css([255, 250, 246], k * (0.86 + 0.14 * Math.cos(w + 2.2)));
        g.beginPath();
        g.ellipse(x + Math.cos(w) * R * 0.62, y + Math.sin(w) * R * 0.62, R * 0.62, R * 0.43, w, 0, TAU);
        g.fill();
      }
      g.fillStyle = css([176, 150, 128], k);
      g.beginPath();
      g.arc(x, y, R * 0.24, 0, TAU);
      g.fill();
    }
  }
}

export function paintClusters(cell: CellPainter) {
  cell('mangoA', (g, S, _h, rng) => mango(g, S, rng, 15));
  cell('mangoB', (g, S, _h, rng) => mango(g, S, rng, 11));
  cell('broadA', (g, S, _h, rng) => broad(g, S, rng, { twigs: 19, len: 0.115, ratio: 0.25, reach: 0.4, dark: [42, 76, 34], light: [122, 156, 66] }));
  cell('broadB', (g, S, _h, rng) => broad(g, S, rng, { twigs: 22, len: 0.078, ratio: 0.3, reach: 0.43, dark: [48, 84, 36], light: [138, 168, 76] }));
  cell('fine', (g, S, _h, rng) => feathery(g, S, rng));
  cell('flowers', (g, S, _h, rng) => blossoms(g, S, rng));
  cell('bush', (g, S, _h, rng) => broad(g, S, rng, { twigs: 13, len: 0.2, ratio: 0.21, reach: 0.3, dark: [40, 78, 36], light: [116, 158, 66] }));
  cell('mass', (g, S, _h, rng) => {
    g.fillStyle = css([38, 64, 30]);
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 560; i++) {
      const d = i / 560;
      const len = S * rng.range(0.055, 0.1);
      const col = blend([54, 92, 42], [132, 168, 74], Math.pow(rng.next(), 1.3) * 0.75 + d * 0.25);
      leaf(g, rng.range(-8, S + 8), rng.range(-8, S + 8), rng.range(0, TAU), len, len * 0.22, 0, blend([26, 46, 22], col, 0.5 + d * 0.5), 0, 0.22);
    }
  });
  // On top of `mass`.
  cell('flat', (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
  });
}

// ------------------------------------------------------------ fronds

interface FrondStyle {
  pairs: number;
  /** Leaflet angle from the rachis at the base and at the tip. */
  open: [number, number];
  width: number;
  bend: number;
  dark: RGB;
  light: RGB;
}

function frond(g: G, W: number, H: number, rng: Rng, o: FrondStyle) {
  const cx = W / 2;
  const top = 10, bottom = H - 4;
  const half = W / 2 - 6;
  for (const side of [-1, 1]) {
    for (let i = 0; i < o.pairs; i++) {
      const t = i / (o.pairs - 1);
      const y = lerp(bottom - H * 0.055, top + H * 0.045, t);
      const open = lerp(o.open[0], o.open[1], t * t) + rng.range(-0.06, 0.06);
      const profile = Math.pow(Math.sin(Math.PI * clamp(0.13 + t * 0.8)), 0.62);
      const len = Math.min((half * profile) / Math.sin(open), H * 0.2, (y - 6) / Math.cos(open)) * rng.range(0.92, 1);
      const col = blend(o.dark, o.light, rng.next() * 0.75 + 0.25 * t);
      const ang = -Math.PI / 2 + side * open;
      leaf(g, cx + side * 1.5, y, ang, len, o.width * (0.75 + 0.4 * profile), side * o.bend * rng.range(0.5, 1.3), col, 1.2, 0.26);
    }
  }
  const gr = g.createLinearGradient(0, bottom, 0, top);
  gr.addColorStop(0, css([158, 142, 78]));
  gr.addColorStop(0.35, css([146, 154, 78]));
  gr.addColorStop(1, css([124, 148, 70]));
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(cx - W * 0.018, H);
  g.lineTo(cx - 1, top);
  g.lineTo(cx + 1, top);
  g.lineTo(cx + W * 0.018, H);
  g.fill();
}

function fernFrond(g: G, W: number, H: number, rng: Rng) {
  const cx = W / 2;
  const pairs = 25;
  for (const side of [-1, 1]) {
    for (let i = 0; i < pairs; i++) {
      const t = i / (pairs - 1);
      const y = lerp(H - 34, 14, t);
      const len = (W / 2 - 8) * Math.pow(1 - t, 0.75) * clamp(0.5 + t * 3.5) + 6;
      const ang = -Math.PI / 2 + side * lerp(1.35, 0.8, t);
      const col = blend([52, 92, 36], [134, 172, 74], rng.next() * 0.6 + 0.35 * t);
      const n = Math.max(3, Math.round(len / 9));
      for (let k = n; k >= 0; k--) {
        const u = k / n;
        const x = cx + Math.cos(ang) * len * u, yy = y + Math.sin(ang) * len * u + u * u * 5;
        const l = 14 * (1 - u * 0.6);
        for (const e of [-1, 1]) leaf(g, x, yy, ang + e * 1.05, l, l * 0.34, 0, col, 0, 0.2);
      }
      twig(g, cx, y, cx + Math.cos(ang) * len, y + Math.sin(ang) * len + 5, 1.4, [118, 132, 62]);
    }
  }
  twig(g, cx, H, cx, 12, 3, [122, 112, 58]);
}

export function paintFronds(cell: CellPainter) {
  cell('palm', (g, w, h, rng) => frond(g, w, h, rng, { pairs: 62, open: [1.12, 0.42], width: 8.4, bend: 0.1, dark: [54, 92, 38], light: [138, 170, 74] }));
  cell('acai', (g, w, h, rng) => frond(g, w, h, rng, { pairs: 46, open: [1.4, 0.6], width: 6.2, bend: 0.2, dark: [44, 86, 40], light: [120, 162, 72] }));
  cell('fern', (g, w, h, rng) => fernFrond(g, w, h, rng));
  cell('vine', (g, w, h, rng) => {
    for (let i = 0; i < 8; i++) {
      const x0 = w * (0.1 + (0.8 * i) / 7) + rng.range(-8, 8);
      const L = h * rng.range(0.45, 0.97);
      const sway = rng.range(-0.5, 0.5), f = rng.range(0.008, 0.016);
      const at = (y: number) => x0 + Math.sin(y * f + sway * 6) * 9;
      g.strokeStyle = css([92, 88, 52]);
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(at(0), 0);
      for (let y = 8; y <= L; y += 8) g.lineTo(at(y), y);
      g.stroke();
      for (let y = 6; y < L; y += rng.range(8, 13)) {
        for (const side of [-1, 1]) {
          const len = rng.range(15, 25);
          leaf(g, at(y), y, Math.PI / 2 - side * rng.range(0.4, 1.2), len, len * 0.32, 0, blend([42, 82, 36], [124, 164, 72], rng.next()), 1, 0.2);
        }
      }
    }
  });
}

// ------------------------------------------------------------ big single leaves

function paddle(g: G, W: number, H: number, rng: Rng, o: { half: number; stalk: number; tears: number; dark: RGB; light: RGB; tip: number }) {
  const cx = W / 2;
  const y0 = H * (1 - o.stalk), y1 = 8;
  const prof = (t: number) => o.half * Math.pow(Math.sin(Math.PI * clamp(Math.pow(t, o.tip), 0, 1)), 0.55);
  const at = (t: number) => lerp(y0, y1, t);
  g.beginPath();
  g.moveTo(cx, y0);
  for (let i = 0; i <= 40; i++) g.lineTo(cx - prof(i / 40), at(i / 40));
  for (let i = 40; i >= 0; i--) g.lineTo(cx + prof(i / 40), at(i / 40));
  g.closePath();
  const gr = g.createLinearGradient(cx - o.half, 0, cx + o.half, 0);
  gr.addColorStop(0, css(o.dark, 1.08));
  gr.addColorStop(0.42, css(o.light, 1.06));
  gr.addColorStop(0.5, css(o.light, 1.12));
  gr.addColorStop(0.58, css(o.light, 0.86));
  gr.addColorStop(1, css(o.dark, 0.88));
  g.fillStyle = gr;
  g.fill();
  g.globalCompositeOperation = 'source-atop';
  const veins = Math.round(H / 8);
  for (const side of [-1, 1]) {
    for (let i = 0; i < veins; i++) {
      const t = i / veins;
      const y = at(t);
      g.strokeStyle = rng.chance(0.5) ? css(o.dark, 0.7, 0.35) : css(o.light, 1.3, 0.28);
      g.lineWidth = rng.range(1, 3.2);
      g.beginPath();
      g.moveTo(cx, y);
      g.quadraticCurveTo(cx + side * o.half * 0.5, y - 9, cx + side * o.half, y - 30);
      g.stroke();
    }
  }
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000';
  for (let i = 0; i < o.tears; i++) {
    const side = rng.sign();
    const t = rng.range(0.12, 0.9);
    const y = at(t) - 16;
    const depth = rng.range(0.25, 0.86);
    const w = rng.range(3, 9);
    g.beginPath();
    g.moveTo(cx + side * o.half * (1 - depth), y + 20 * (1 - depth));
    g.lineTo(cx + side * (o.half + 6), y - 22 - w);
    g.lineTo(cx + side * (o.half + 6), y - 22 + w);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  const rib = g.createLinearGradient(0, H, 0, y1);
  rib.addColorStop(0, css([150, 160, 84]));
  rib.addColorStop(1, css([184, 198, 116]));
  g.fillStyle = rib;
  g.beginPath();
  g.moveTo(cx - 6, H);
  g.lineTo(cx - 1, y1 + 4);
  g.lineTo(cx + 1, y1 + 4);
  g.lineTo(cx + 6, H);
  g.fill();
}

export function paintBigLeaves(cell: CellPainter) {
  cell('banana', (g, w, h, rng) => paddle(g, w, h, rng, { half: 112, stalk: 0.1, tears: 17, dark: [58, 100, 40], light: [124, 160, 66], tip: 0.86 }));
  cell('heliLeaf', (g, w, h, rng) => paddle(g, w, h, rng, { half: 84, stalk: 0.14, tears: 4, dark: [44, 88, 40], light: [104, 148, 62], tip: 0.72 }));
  cell('philo', (g, w, h, rng) => {
    const cx = w / 2;
    const base = h - 40;
    g.beginPath();
    g.moveTo(cx, base);
    g.bezierCurveTo(cx - 40, h - 2, cx - 118, h - 24, cx - 116, h * 0.55);
    g.bezierCurveTo(cx - 108, h * 0.28, cx - 40, h * 0.14, cx, 6);
    g.bezierCurveTo(cx + 40, h * 0.14, cx + 108, h * 0.28, cx + 116, h * 0.55);
    g.bezierCurveTo(cx + 118, h - 24, cx + 40, h - 2, cx, base);
    const gr = g.createLinearGradient(20, 0, w - 20, h);
    gr.addColorStop(0, css([112, 160, 70]));
    gr.addColorStop(1, css([46, 92, 42]));
    g.fillStyle = gr;
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
      const y = lerp(base - 18, 52, i / 4.4);
      const reach = rng.range(0.34, 0.5);
      g.beginPath();
      g.moveTo(cx + side * 118 * reach, y - 12);
      g.quadraticCurveTo(cx + side * 96, y - 30, cx + side * 128, y - 20);
      g.lineTo(cx + side * 128, y - 34);
      g.quadraticCurveTo(cx + side * 90, y - 38, cx + side * 118 * reach, y - 12);
      g.fill();
    }
    g.globalCompositeOperation = 'source-atop';
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
      const y = lerp(base, 40, i / 6);
      g.strokeStyle = css([176, 200, 118], 1, 0.75);
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(cx, y);
      g.quadraticCurveTo(cx + side * 50, y - 12, cx + side * 112, y - 8);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    twig(g, cx, h, cx, 16, 4.5, [164, 186, 104]);
  });
  cell('heliFlower', (g, w, h, rng) => {
    const cx = w / 2;
    for (let i = 0; i < 7; i++) {
      const y = lerp(h - 58, 34, i / 6);
      const side = i % 2 ? 1 : -1;
      const len = lerp(96, 44, i / 6);
      const a = -Math.PI / 2 + side * lerp(1.12, 0.5, i / 6);
      leaf(g, cx - side * 3, y + 10, a, len, len * 0.2, -side * 0.14, [214, 38, 26], 0, 0.24);
      const tx = cx + Math.cos(a) * len * 0.62, ty = y + 10 + Math.sin(a) * len * 0.62;
      leaf(g, tx, ty, a - side * 0.12, len * 0.42, len * 0.08, -side * 0.1, [250, 194, 40], 0, 0.1);
      leaf(g, cx + side * 6, y + 2, a + side * 0.35, len * 0.36, 5, 0, [120, 158, 60], 0, 0.1);
    }
    twig(g, cx, h, cx, 40, 7, [196, 60, 34]);
    shade(g, cx, h * 0.5, 40, 0.12 + rng.next() * 0.02, '60,0,0');
  });
  cell('lily', (g, w, _h, rng) => {
    const c = w / 2, R = c - 7;
    const gr = g.createRadialGradient(c - 20, c - 24, 10, c, c, R);
    gr.addColorStop(0, css([142, 172, 82]));
    gr.addColorStop(0.75, css([102, 142, 62]));
    gr.addColorStop(1, css([84, 118, 52]));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(c, c, R, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + rng.range(-0.05, 0.05);
      g.strokeStyle = css([176, 198, 112], 1, 0.6);
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(c, c);
      g.lineTo(c + Math.cos(a) * R, c + Math.sin(a) * R);
      g.stroke();
    }
    for (let i = 1; i < 9; i++) {
      g.strokeStyle = css([70, 104, 46], 1, 0.4);
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(c, c, (R * i) / 9 + rng.range(-3, 3), 0, TAU);
      g.stroke();
    }
    g.strokeStyle = css([156, 78, 62], 1, 0.9);
    g.lineWidth = 8;
    g.beginPath();
    g.arc(c, c, R - 2, 0, TAU);
    g.stroke();
    g.globalCompositeOperation = 'source-over';
  });
  cell('lilyFlower', (g, w, h) => {
    const cx = w / 2, by = h * 0.86;
    for (let layer = 0; layer < 4; layer++) {
      const n = 11 - layer * 2;
      const len = (h * 0.66) * (1 - layer * 0.1);
      const col = blend([232, 140, 172], [255, 246, 240], layer / 2.4);
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i / (n - 1) : 0.5;
        const a = -Math.PI / 2 + (t - 0.5) * lerp(2.9, 1.1, layer / 3);
        leaf(g, cx, by, a, len * (0.82 + 0.18 * Math.cos((t - 0.5) * 3)), len * 0.13, 0, col, 0, 0.1);
      }
    }
    leaf(g, cx, by + 4, -Math.PI / 2, 40, 14, 0, [246, 206, 96], 0, 0.1);
  });
}

// ------------------------------------------------------------ grasses

function blade(g: G, x: number, y: number, h: number, lean: number, w: number, lo: RGB, hi: RGB) {
  const tx = x + lean * h, ty = y - h;
  const gr = g.createLinearGradient(0, y, 0, ty);
  gr.addColorStop(0, css(lo));
  gr.addColorStop(0.45, css(blend(lo, hi, 0.6)));
  gr.addColorStop(1, css(hi));
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(x - w / 2, y);
  g.quadraticCurveTo(x - w / 2 + lean * h * 0.16, y - h * 0.62, tx, ty);
  g.quadraticCurveTo(x + w / 2 + lean * h * 0.16, y - h * 0.62, x + w / 2, y);
  g.fill();
}

export function paintGrasses(cell: CellPainter) {
  cell('grass', (g, w, h, rng) => {
    for (let i = 0; i < 170; i++) {
      const d = i / 170;
      const k = rng.range(-1, 1);
      // Blades spring from a narrow foot and fan out, so a tuft never shows a straight bottom edge.
      const x = w * (0.5 + k * 0.17), lean = clamp(k * 0.6 + rng.range(-0.4, 0.4), -0.85, 0.85);
      const H = Math.min((h - 8) * rng.range(0.42, 1) * (1 - Math.abs(lean) * 0.36) * lerp(1, 0.82, d), (w * 0.5 - Math.abs(k) * w * 0.17 - 8) / Math.max(0.05, Math.abs(lean)));
      const dry = rng.chance(0.13);
      const hi: RGB = dry ? [196, 178, 104] : blend([92, 134, 50], [152, 178, 80], rng.next());
      blade(g, x, h + 2 - k * k * 20, H, lean, rng.range(5, 9), blend([24, 40, 15], [58, 80, 28], d), blend([50, 76, 28], hi, 0.4 + d * 0.6));
    }
    for (let i = 0; i < 5; i++) {
      const x = w * rng.range(0.36, 0.64), H = h * rng.range(0.74, 0.95), lean = rng.range(-0.3, 0.3);
      blade(g, x, h, H, lean, 2.6, [96, 104, 48], [190, 170, 104]);
      for (let k = 0; k < 9; k++) {
        const t = 1 - k * 0.022;
        const hx = x + lean * H * t * t, hy = h - H * t;
        leaf(g, hx, hy, -Math.PI / 2 + (k % 2 ? 0.7 : -0.7), 9, 2.2, 0, [204, 182, 118], 0, 0.1);
      }
    }
  });
  cell('meadow', (g, w, h, rng) => {
    for (let i = 0; i < 90; i++) {
      const d = i / 90;
      const k = rng.range(-1, 1);
      const x = w * (0.5 + k * 0.26), lean = clamp(k * 0.5 + rng.range(-0.4, 0.4), -0.75, 0.75);
      blade(g, x, h + 2 - k * k * 18, h * rng.range(0.3, 0.6), lean, rng.range(5, 9), blend([24, 42, 16], [62, 86, 30], d), blend([98, 140, 54], [148, 176, 78], rng.next()));
    }
    const petals: RGB[] = [[255, 206, 52], [250, 246, 236], [236, 122, 176], [255, 150, 48], [186, 142, 228]];
    for (let i = 0; i < 17; i++) {
      const k = ((i + rng.next()) / 17) * 2 - 1;
      const x = w * (0.5 + k * 0.24), H = h * rng.range(0.42, 0.86), lean = k * 0.55 + rng.range(-0.12, 0.12);
      blade(g, x, h, H, lean, 3.4, [58, 86, 32], [120, 150, 66]);
      const fx = x + lean * H, fy = h - H;
      const col = petals[Math.floor(i / 3.5) % petals.length];
      const R = rng.range(8, 13);
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * TAU + i;
        g.fillStyle = css(col, 0.86 + 0.14 * Math.cos(a + 2.2));
        g.beginPath();
        g.ellipse(fx + Math.cos(a) * R * 0.6, fy + Math.sin(a) * R * 0.5, R * 0.52, R * 0.27, a, 0, TAU);
        g.fill();
      }
      g.fillStyle = css([196, 128, 30]);
      g.beginPath();
      g.arc(fx, fy, R * 0.3, 0, TAU);
      g.fill();
    }
  });
}

// ------------------------------------------------------------ barks (tile horizontally)

function mottle(g: G, w: number, h: number, rng: Rng, n: number, cols: RGB[], r: [number, number], a: number, stretch = 1) {
  for (let i = 0; i < n; i++) {
    const x = rng.range(0, w), y = rng.range(0, h), R = rng.range(r[0], r[1]);
    g.fillStyle = css(rng.pick(cols), 1, a * rng.range(0.4, 1));
    for (const o of [-w, 0, w]) {
      g.beginPath();
      g.ellipse(x + o, y, R, R * stretch, 0, 0, TAU);
      g.fill();
    }
  }
}

export function paintBarks(cell: CellPainter) {
  cell('bark', (g, w, h, rng) => {
    g.fillStyle = css([104, 88, 68]);
    g.fillRect(0, 0, w, h);
    mottle(g, w, h, rng, 60, [[124, 108, 84], [82, 68, 52]], [14, 44], 0.35, 1.8);
    for (let i = 0; i < 260; i++) {
      const x = rng.range(0, w), y = rng.range(-40, h), L = rng.range(40, 150);
      const lightTone = i % 3 === 2;
      g.strokeStyle = lightTone ? css([156, 138, 110], 1, 0.5) : css([46, 37, 28], 1, 0.62);
      g.lineWidth = lightTone ? rng.range(1.5, 4) : rng.range(2, 6);
      const f = rng.range(-8, 8), q = rng.range(-8, 8);
      for (const o of [-w, 0, w]) {
        g.beginPath();
        g.moveTo(x + o, y);
        g.bezierCurveTo(x + o + f, y + L * 0.33, x + o + q, y + L * 0.66, x + o + f * 0.4, y + L);
        g.stroke();
      }
    }
    mottle(g, w, h, rng, 26, [[150, 156, 128], [172, 172, 150]], [4, 14], 0.4);
    mottle(g, w, h, rng, 46, [[74, 98, 44], [92, 112, 52]], [5, 20], 0.34);
  });
  cell('barkPalm', (g, w, h, rng) => {
    g.fillStyle = css([150, 140, 122]);
    g.fillRect(0, 0, w, h);
    mottle(g, w, h, rng, 50, [[172, 164, 146], [122, 110, 92]], [8, 30], 0.35, 0.5);
    for (let i = 0; i < 70; i++) {
      const x = rng.range(4, w - 4), y = rng.range(0, h);
      twig(g, x, y, x + rng.range(-3, 3), y + rng.range(10, 28), 1.2, [112, 100, 84]);
    }
    for (let k = 0; k < 8; k++) {
      const y = (k + 0.5) * (h / 8);
      const wob = (x: number) => y + Math.sin((x / w) * TAU + k) * 2.4;
      for (const [off, col, lw, a] of [[0, [92, 80, 66], 3.4, 0.62], [-4, [186, 177, 158], 3, 0.42], [4, [118, 106, 90], 5, 0.3]] as const) {
        g.strokeStyle = css(col, 1, a);
        g.lineWidth = lw;
        g.beginPath();
        for (let x = 0; x <= w; x += 16) x ? g.lineTo(x, wob(x) + off) : g.moveTo(x, wob(x) + off);
        g.stroke();
      }
    }
    mottle(g, w, h, rng, 18, [[118, 128, 92], [206, 200, 184]], [3, 10], 0.4);
  });
  cell('barkPale', (g, w, h, rng) => {
    g.fillStyle = css([168, 160, 142]);
    g.fillRect(0, 0, w, h);
    mottle(g, w, h, rng, 60, [[188, 182, 166], [140, 130, 112], [152, 158, 134]], [10, 36], 0.32, 1.2);
    for (let i = 0; i < 70; i++) {
      const x = rng.range(0, w), y = rng.range(0, h), L = rng.range(8, 34);
      g.strokeStyle = css([104, 94, 80], 1, 0.5);
      g.lineWidth = rng.range(1, 2.6);
      for (const o of [-w, 0, w]) {
        g.beginPath();
        g.moveTo(x + o, y);
        g.quadraticCurveTo(x + o + L / 2, y + 2.5, x + o + L, y);
        g.stroke();
      }
    }
    mottle(g, w, h, rng, 26, [[94, 116, 64], [198, 194, 180]], [4, 13], 0.36);
  });
  cell('limewash', (g, w, h, rng) => {
    g.fillStyle = css([232, 228, 216]);
    g.fillRect(0, 0, w, h);
    mottle(g, w, h, rng, 60, [[246, 244, 236], [206, 198, 180], [190, 180, 160]], [6, 28], 0.4, 1.6);
    for (let i = 0; i < 46; i++) {
      const x = rng.range(0, w), y = rng.range(0, h), L = rng.range(16, 70);
      g.strokeStyle = css([140, 122, 98], 1, 0.34);
      g.lineWidth = rng.range(1, 3);
      for (const o of [-w, 0, w]) {
        g.beginPath();
        g.moveTo(x + o, y);
        g.lineTo(x + o + rng.range(-3, 3), y + L);
        g.stroke();
      }
    }
  });
}
