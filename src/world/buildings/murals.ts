/** Painters for the square murals, the shop interiors seen through open fronts and the geometric friezes. */
import { TAU } from '../../core/math';
import type { Rng } from '../../core/rng';
import { disc, type G2, heartPath, path, starPath } from './icons';

const fillPoly = (g: G2, c: string, ...p: number[]) => { g.fillStyle = c; path(g, p); g.fill(); };

function rays(g: G2, a: string, b: string, cx = 128, cy = 128, n = 18) {
  g.fillStyle = a;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = b;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU;
    path(g, [cx, cy, cx + Math.cos(t) * 260, cy + Math.sin(t) * 260, cx + Math.cos(t + TAU / n / 2) * 260, cy + Math.sin(t + TAU / n / 2) * 260]);
    g.fill();
  }
}

/** Triangles strip along the bottom, the signature of regional graphic art. */
function hem(g: G2, y: number, h: number, a: string, b: string, step = 32) {
  g.fillStyle = a;
  g.fillRect(0, y, 256, h);
  g.fillStyle = b;
  for (let x = 0; x < 256; x += step) { path(g, [x, y + h, x + step / 2, y + 3, x + step, y + h]); g.fill(); }
}

function feather(g: G2, x: number, y: number, a: number, len: number, w: number, c: string, tip: string) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-w, -len * 0.4, -w * 0.9, -len * 0.92, 0, -len);
  g.bezierCurveTo(w * 0.9, -len * 0.92, w, -len * 0.4, 0, 0);
  g.fill();
  g.fillStyle = tip;
  g.beginPath();
  g.ellipse(0, -len * 0.84, w * 0.5, len * 0.12, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,.35)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -len * 0.9);
  g.stroke();
  g.restore();
}

function ox(g: G2, hide: string, shade: string, muzzle: string, horn: string, eye: string) {
  g.save();
  g.translate(128, 132);
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    g.fillStyle = horn;
    g.beginPath();
    g.moveTo(38, -58);
    g.bezierCurveTo(92, -58, 112, -86, 98, -122);
    g.bezierCurveTo(90, -92, 70, -84, 34, -84);
    g.fill();
    g.fillStyle = shade;
    g.beginPath();
    g.ellipse(78, -36, 34, 14, 0.28, 0, TAU);
    g.fill();
    g.fillStyle = muzzle;
    g.beginPath();
    g.ellipse(80, -35, 22, 7, 0.28, 0, TAU);
    g.fill();
    g.restore();
  }
  g.fillStyle = hide;
  g.beginPath();
  g.moveTo(-52, -70);
  g.bezierCurveTo(-30, -92, 30, -92, 52, -70);
  g.bezierCurveTo(66, -30, 48, 10, 38, 60);
  g.lineTo(-38, 60);
  g.bezierCurveTo(-48, 10, -66, -30, -52, -70);
  g.fill();
  g.fillStyle = shade;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 50, -10); g.quadraticCurveTo(s * 34, 24, s * 38, 60); g.lineTo(s * 26, 60); g.quadraticCurveTo(s * 26, 20, s * 50, -10); g.fill(); }
  g.fillStyle = muzzle;
  g.beginPath();
  g.ellipse(0, 68, 45, 29, 0, 0, TAU);
  g.fill();
  for (const s of [-1, 1]) {
    g.fillStyle = '#2a1512';
    g.beginPath();
    g.ellipse(s * 18, 64, 7, 10, s * 0.4, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(s * 35, -18, 12, 9, s * 0.3, 0, TAU);
    g.fill();
    disc(g, s * 34, -17, 6.5, eye);
    disc(g, s * 36, -19, 2, '#ffffff');
  }
  g.strokeStyle = '#2a1512';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 74, 16, 0.35, Math.PI - 0.35);
  g.stroke();
  g.restore();
}

export const MURAL_PAINTERS: ((g: G2, rng: Rng) => void)[] = [
  (g) => {
    rays(g, '#fff0dc', '#ffc9b8');
    g.fillStyle = '#ffffff'; heartPath(g, 128, 122, 218); g.fill();
    g.fillStyle = '#d7141a'; heartPath(g, 128, 122, 194); g.fill();
    g.fillStyle = '#ff5a4d'; g.beginPath(); g.ellipse(84, 84, 27, 17, -0.7, 0, TAU); g.fill();
    g.fillStyle = '#ffc21c'; for (let i = 0; i < 9; i++) disc(g, 74 + i * 13.5, 122 + Math.abs(i - 4) * -4 + 14, 4.5);
    hem(g, 222, 34, '#d7141a', '#ffffff');
  },
  (g) => {
    rays(g, '#e6f3ff', '#a9d3f7');
    g.fillStyle = '#ffffff'; starPath(g, 128, 122, 112, 0.46); g.fill();
    g.fillStyle = '#0f4fc4'; starPath(g, 128, 122, 97, 0.45); g.fill();
    g.fillStyle = '#4d92f0'; path(g, [128, 25, 151, 87, 128, 122, 105, 87]); g.fill();
    g.fillStyle = '#ffffff'; starPath(g, 128, 124, 24, 0.42); g.fill();
    hem(g, 222, 34, '#0f4fc4', '#ffffff');
  },
  (g) => {
    rays(g, '#c5121a', '#e2352c', 128, 118, 22);
    disc(g, 128, 118, 104, '#ffc21c');
    disc(g, 128, 118, 94, '#ffd95e');
    ox(g, '#fffaf0', '#e4d6c4', '#f2b3a8', '#5b3a22', '#2a1512');
    g.fillStyle = '#d7141a'; heartPath(g, 128, 92, 46); g.fill();
    hem(g, 230, 26, '#fff6e6', '#d7141a');
  },
  (g) => {
    rays(g, '#0c43aa', '#2468d8', 128, 118, 22);
    disc(g, 128, 118, 104, '#ffffff');
    disc(g, 128, 118, 95, '#bfe0ff');
    ox(g, '#17171c', '#34343e', '#5a4a4c', '#e8d9b8', '#ffc21c');
    g.fillStyle = '#ffffff'; starPath(g, 128, 90, 28, 0.45); g.fill();
    g.fillStyle = '#1f6be0'; starPath(g, 128, 90, 22, 0.45); g.fill();
    hem(g, 230, 26, '#ffffff', '#0f4fc4');
  },
  (g) => {
    rays(g, '#0f8f94', '#17a3a3', 128, 200, 20);
    const layers: [number, number, number, string, string][] = [[15, 168, 13, '#d7141a', '#ffc21c'], [13, 134, 12, '#ffc21c', '#1f7a3a'], [11, 100, 11, '#0f4fc4', '#ffffff'], [9, 70, 10, '#1f8a4a', '#ffc21c']];
    for (const [n, len, w, c, t] of layers) for (let i = 0; i < n; i++) feather(g, 128, 196, ((i / (n - 1)) * 2 - 1) * 1.38, len, w, c, t);
    g.fillStyle = '#6b2a12'; g.beginPath(); g.ellipse(128, 200, 52, 22, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff0dc'; for (let i = -3; i < 4; i++) { path(g, [128 + i * 14 - 6, 206, 128 + i * 14, 192, 128 + i * 14 + 6, 206]); g.fill(); }
    hem(g, 226, 30, '#2a1512', '#ffc21c', 21.34);
  },
  (g) => {
    g.fillStyle = '#ffd36a'; g.fillRect(0, 0, 256, 256);
    disc(g, 200, 56, 34, '#ff7a1c');
    ['#7cc7c0', '#2f9fae', '#1c7391', '#134f74'].forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, 256); for (let x = 0; x <= 256; x += 8) g.lineTo(x, 104 + k * 40 + Math.sin(x / 20 + k * 1.7) * 8); g.lineTo(256, 256); g.fill(); });
    g.save(); g.translate(124, 140); g.rotate(-0.16);
    fillPoly(g, '#c8321e', 66, 0, 112, -34, 104, 2, 112, 36);
    g.fillStyle = '#4f6b52'; g.beginPath(); g.ellipse(0, 0, 90, 33, 0, 0, TAU); g.fill();
    g.fillStyle = '#d8d2a8'; g.beginPath(); g.ellipse(-12, 12, 74, 17, 0.04, 0, TAU); g.fill();
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { g.strokeStyle = i > 2 ? '#c8321e' : '#2b4030'; g.lineWidth = 3.4; g.beginPath(); g.arc(-22 + i * 16, -13 + j * 11, 8, -1.1, 1.1); g.stroke(); }
    disc(g, -62, -7, 7, '#ffffff'); disc(g, -63, -7, 3.6, '#17171a');
    fillPoly(g, '#c8321e', -6, -30, 40, -48, 44, -26);
    g.restore();
  },
  (g, rng) => {
    g.fillStyle = '#ffe9b0'; g.fillRect(0, 0, 256, 256);
    disc(g, 128, 120, 96, '#ff9a4a');
    for (let i = 0; i < 16; i++) { const a = rng.range(0, TAU), x = 128 + Math.cos(a) * 122, y = 140 + Math.sin(a) * 116; g.save(); g.translate(x, y); g.rotate(a + rng.range(-0.6, 0.6)); g.fillStyle = rng.pick(['#1f7a3a', '#2f9440', '#12592a', '#56b04a']); g.beginPath(); g.ellipse(0, 0, 46, 15, 0, 0, TAU); g.fill(); g.restore(); }
    g.save(); g.translate(130, 116); g.rotate(0.2);
    fillPoly(g, '#0f4fc4', -8, 40, 16, 40, 8, 138, -10, 138); fillPoly(g, '#d7141a', -22, 36, 0, 40, -8, 126, -20, 122);
    g.fillStyle = '#d7141a'; g.beginPath(); g.ellipse(0, 6, 34, 56, 0.1, 0, TAU); g.fill();
    fillPoly(g, '#ffc21c', 6, -26, 42, 6, 26, 40, 4, 22); fillPoly(g, '#0f4fc4', 10, 6, 34, 30, 14, 74, 0, 40);
    disc(g, -6, -54, 30, '#d7141a'); g.fillStyle = '#fff6e6'; g.beginPath(); g.ellipse(-16, -54, 16, 13, 0, 0, TAU); g.fill(); disc(g, -14, -57, 4.5, '#17171a');
    g.fillStyle = '#17171a'; g.beginPath(); g.moveTo(-28, -66); g.quadraticCurveTo(-62, -58, -44, -26); g.quadraticCurveTo(-40, -44, -24, -44); g.fill();
    g.restore();
    g.fillStyle = '#6b3a12'; g.fillRect(22, 176, 212, 11);
    hem(g, 230, 26, '#1f7a3a', '#ffc21c');
  },
  (g) => {
    ['#ff6a3c', '#ff8a4a', '#ffab58', '#ffcf73'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 34, 256, 36); });
    disc(g, 128, 122, 46, '#fff0b0');
    g.fillStyle = '#25402c'; g.beginPath(); g.moveTo(0, 136); for (let x = 0; x <= 256; x += 8) g.lineTo(x, 122 - Math.abs(Math.sin(x / 13)) * 11 - Math.abs(Math.sin(x / 37)) * 9); g.lineTo(256, 136); g.fill();
    g.fillStyle = '#b3482c'; g.fillRect(0, 134, 256, 122);
    g.fillStyle = '#ffc46a'; for (let i = 0; i < 12; i++) g.fillRect(128 - (46 - i * 2), 140 + i * 8, (46 - i * 2) * 2, 3);
    g.fillStyle = '#1b1210'; g.beginPath(); g.moveTo(52, 158); g.quadraticCurveTo(122, 196, 204, 156); g.quadraticCurveTo(128, 178, 52, 158); g.fill();
    disc(g, 122, 122, 8, '#1b1210'); fillPoly(g, '#1b1210', 112, 132, 132, 132, 136, 170, 108, 170); g.strokeStyle = '#1b1210'; g.lineWidth = 4; g.beginPath(); g.moveTo(98, 118); g.lineTo(154, 196); g.stroke();
    for (const [x, y, r] of [[40, 220, 34], [112, 236, 28], [206, 216, 40]]) { g.fillStyle = '#1f7a3a'; g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0.25, TAU - 0.12); g.lineTo(x, y); g.fill(); g.strokeStyle = '#7fcf5a'; g.lineWidth = 3; g.stroke(); }
    for (let i = 0; i < 9; i++) feather(g, 206, 210, ((i / 8) * 2 - 1) * 1.25, 30, 6, '#ffd3e4', '#ffffff');
  },
];

const PACK = ['#d7141a', '#0f4fc4', '#ffc21c', '#1f8a4a', '#ff7a1c', '#ffffff', '#8a3fb0', '#17a3a3', '#f28ba0', '#7a4a22'];

/** Dim shelving with a lit lamp strip on top. */
function room(g: G2, back: string, lit: string) {
  g.fillStyle = back;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = lit;
  g.fillRect(40, 6, 176, 5);
  const s = g.createLinearGradient(0, 0, 0, 120);
  s.addColorStop(0, 'rgba(255,240,200,.4)');
  s.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, 256, 120);
}
function shelves(g: G2, rng: Rng, y0: number, y1: number, rows: number, board: string, item: (x: number, y: number, h: number) => number) {
  const dy = (y1 - y0) / rows;
  for (let r = 0; r < rows; r++) {
    const y = y0 + dy * (r + 1);
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.fillRect(6, y - dy + 6, 244, dy - 6);
    for (let x = 9; x < 238; ) x += item(x, y - 5, dy - 13) + rng.range(0.5, 2);
    g.fillStyle = board;
    g.fillRect(4, y - 5, 248, 5);
  }
}

export const SHELF_PAINTERS: ((g: G2, rng: Rng) => void)[] = [
  (g, rng) => {
    room(g, '#6d4a2c', '#fff3cc');
    shelves(g, rng, 14, 256, 6, '#c99a5e', (x, y, h) => {
      const c = rng.pick(PACK), k = rng.int(0, 2), hh = h * rng.range(0.6, 1);
      const w = k === 0 ? 9 : k === 1 ? 14 : 18;
      g.fillStyle = c;
      if (k === 0) { g.fillRect(x, y - hh * 0.7, w, hh * 0.7); g.fillRect(x + 3, y - hh, 3, hh * 0.35); } else g.fillRect(x, y - hh, w, hh);
      g.fillStyle = 'rgba(255,255,255,.8)';
      g.fillRect(x + 1, y - hh * 0.5, w - 2, hh * 0.2);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fillRect(x + w - 2, y - hh, 2, hh);
      return w;
    });
  },
  (g, rng) => {
    room(g, '#dfe9e6', '#ffffff');
    shelves(g, rng, 14, 200, 5, '#ffffff', (x, y, h) => {
      const w = rng.range(8, 17), hh = h * rng.range(0.45, 0.95);
      g.fillStyle = '#fdfdf8';
      g.fillRect(x, y - hh, w, hh);
      g.fillStyle = rng.pick(['#0f8a45', '#1f8fd8', '#ff7a8a', '#ffb11f', '#8a3fb0', '#17a3a3']);
      g.fillRect(x, y - hh, w, hh * 0.42);
      return w;
    });
    g.fillStyle = '#f7f7f2'; g.fillRect(0, 200, 256, 56);
    g.fillStyle = '#9fd2c8'; g.fillRect(0, 200, 256, 7);
    g.fillStyle = 'rgba(20,60,60,.25)'; for (let x = 16; x < 250; x += 40) g.fillRect(x, 212, 28, 38);
  },
  (g, rng) => {
    room(g, '#8d6a86', '#ffffff');
    for (const y of [30, 142]) {
      g.fillStyle = '#e8e0d0'; g.fillRect(6, y, 244, 4);
      for (let x = 8; x < 232; x += rng.range(17, 23)) {
        const c = rng.pick(PACK), h = rng.range(66, 92);
        fillPoly(g, 'rgba(0,0,0,.3)', x + 3, y + 10, x + 25, y + 10, x + 23, y + h + 4, x + 5, y + h + 4);
        fillPoly(g, c, x, y + 14, x + 8, y + 7, x + 15, y + 7, x + 23, y + 14, x + 21, y + h, x + 2, y + h);
        if (rng.chance(0.4)) { g.fillStyle = 'rgba(255,255,255,.7)'; for (let k = y + 24; k < y + h - 6; k += 12) g.fillRect(x + 2, k, 19, 4); }
        g.strokeStyle = '#e8e0d0'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 11.5, y + 7); g.lineTo(x + 11.5, y); g.stroke();
      }
    }
  },
  (g, rng) => {
    room(g, '#3e4650', '#e6f6ff');
    g.fillStyle = '#c9b892'; g.fillRect(8, 16, 240, 116);
    g.fillStyle = 'rgba(60,40,20,.35)'; for (let x = 14; x < 246; x += 9) for (let y = 21; y < 130; y += 9) g.fillRect(x, y, 1.6, 1.6);
    for (let i = 0; i < 15; i++) {
      const x = 22 + (i % 8) * 28, y = i < 8 ? 24 : 82;
      g.strokeStyle = rng.pick(['#8c98a3', '#5b646e', '#a34a22']); g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y + 12); g.lineTo(x, y + 42); g.stroke();
      g.fillStyle = rng.pick(PACK); g.fillRect(x - 4, y + 24, 8, 22);
      if (rng.chance(0.5)) g.fillRect(x - 9, y + 4, 18, 9); else { g.lineWidth = 4; g.beginPath(); g.arc(x, y + 8, 7, 0, TAU); g.stroke(); }
    }
    shelves(g, rng, 134, 256, 2, '#8c98a3', (x, y, h) => {
      const w = rng.range(16, 34), hh = h * rng.range(0.55, 1);
      g.fillStyle = rng.pick(PACK); g.fillRect(x, y - hh, w, hh);
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x, y - hh, w, 5); g.fillRect(x + w - 3, y - hh, 3, hh);
      return w;
    });
  },
];

export const BAND_PAINTERS: ((g: G2, w: number, h: number) => void)[] = [
  (g, w, h) => {
    g.fillStyle = '#fff0dc'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      fillPoly(g, '#c8171c', x, h / 2, x + 32, 4, x + 64, h / 2, x + 32, h - 4);
      fillPoly(g, '#1b1210', x + 14, h / 2, x + 32, 14, x + 50, h / 2, x + 32, h - 14);
      fillPoly(g, '#1b1210', x - 14, 4, x + 14, 4, x, 16); fillPoly(g, '#1b1210', x - 14, h - 4, x + 14, h - 4, x, h - 16);
      disc(g, x + 32, h / 2, 5, '#ffc21c');
    }
    g.fillStyle = '#c8171c'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
  },
  (g, w, h) => {
    g.fillStyle = '#0f4fc4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    for (let x = 0; x < w; x += 64) for (let k = 0; k < 4; k++) g.fillRect(x + k * 8, h - 8 - k * 9, 64 - k * 16, 9);
    g.fillStyle = '#0f4fc4'; for (let x = 0; x < w; x += 64) { starPath(g, x + 32, h * 0.66, 9); g.fill(); }
    g.fillStyle = '#ffc21c'; for (let x = 0; x < w; x += 64) { path(g, [x - 14, 4, x + 14, 4, x, 20]); g.fill(); }
    g.fillRect(0, 0, w, 4); g.fillRect(0, h - 5, w, 5);
  },
  (g, w, h) => {
    g.fillStyle = '#a5502a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffe6c0'; g.lineWidth = 5; g.lineJoin = 'miter';
    for (let x = 0; x < w; x += 64) {
      path(g, [x + 2, h - 9, x + 2, 11, x + 46, 11, x + 46, h - 15, x + 18, h - 15, x + 18, 23, x + 32, 23], false); g.stroke();
      path(g, [x + 56, 11, x + 56, h - 9], false); g.stroke();
    }
    g.fillStyle = '#3d1d10'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
  },
  (g, w, h) => {
    g.fillStyle = '#ffc21c'; g.fillRect(0, 0, w, h);
    for (let x = -32; x < w; x += 48) {
      fillPoly(g, '#17a3a3', x, 6, x + 16, 6, x + 34, h / 2, x + 16, h - 6, x, h - 6, x + 18, h / 2);
      fillPoly(g, '#d8421c', x + 20, 6, x + 28, 6, x + 46, h / 2, x + 28, h - 6, x + 20, h - 6, x + 38, h / 2);
    }
    g.fillStyle = '#1f7a3a'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
  },
];
