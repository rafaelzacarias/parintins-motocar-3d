/**
 * One canvas atlas for every printed, stencilled or embroidered artwork on the cargo.
 * Rectangles are packed without touching the DOM; pixels are drawn the first time the texture is needed.
 */
import * as THREE from 'three';
import { releaseCanvas } from '../../gfx/canvas';

type Ctx = CanvasRenderingContext2D;
type Def = [w: number, h: number, draw: (c: Ctx, w: number, h: number) => void];

const HEAD = (px: number) => `${px}px Bungee, "Arial Black", Impact, sans-serif`;
const TEXT = (px: number, weight = 800) => `${weight} ${px}px "Baloo 2 Variable", "Baloo 2", "Trebuchet MS", sans-serif`;

const RED = '#d7141a', BLUE = '#0f4fc4', GOLD = '#ffc21c', INK = '#2a1a12', CREAM = '#fff6e6', GREEN = '#1f7a3a';

// ---------------------------------------------------------------- brushes

/** Centred text, shrunk until it fits `max`. */
function text(c: Ctx, s: string, x: number, y: number, max: number, font: (px: number) => string, px: number, fill: string | CanvasGradient, stroke?: string, lw = 0) {
  c.font = font(px);
  const w = c.measureText(s).width;
  if (w > max) c.font = font((px * max) / w);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.lineJoin = 'round';
    c.strokeText(s, x, y);
  }
  c.fillStyle = fill;
  c.fillText(s, x, y);
}

function panel(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string, lw = 4) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

function heartPath(c: Ctx, x: number, y: number, s: number) {
  c.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const px = x + Math.sin(a) ** 3 * s, py = y - ((13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16 + 0.14) * s;
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  c.closePath();
}

function starPath(c: Ctx, x: number, y: number, s: number, n = 5, inner = 0.45, rot = 0) {
  c.beginPath();
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2 + rot, r = i % 2 ? s * inner : s;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
}

/** Leaping river dolphin, about 2.4 s wide. */
function boto(c: Ctx, x: number, y: number, s: number, fill: string) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(-1.2, 0.34);
  c.bezierCurveTo(-0.95, -0.12, -0.5, -0.5, 0.05, -0.5);
  c.bezierCurveTo(0.08, -0.72, -0.02, -0.82, -0.1, -0.9);
  c.bezierCurveTo(0.2, -0.88, 0.36, -0.7, 0.42, -0.44);
  c.bezierCurveTo(0.62, -0.36, 0.74, -0.24, 0.8, -0.08);
  c.lineTo(1.24, 0.12);
  c.bezierCurveTo(1.28, 0.18, 1.24, 0.22, 1.16, 0.22);
  c.lineTo(0.74, 0.16);
  c.bezierCurveTo(0.5, 0.22, 0.3, 0.18, 0.16, 0.14);
  c.bezierCurveTo(0.16, 0.34, 0.02, 0.48, -0.16, 0.54);
  c.bezierCurveTo(-0.12, 0.38, -0.12, 0.26, -0.08, 0.12);
  c.bezierCurveTo(-0.5, 0.1, -0.8, 0.24, -0.98, 0.5);
  c.bezierCurveTo(-0.96, 0.7, -1.04, 0.86, -1.16, 0.96);
  c.bezierCurveTo(-1.2, 0.8, -1.22, 0.68, -1.3, 0.6);
  c.bezierCurveTo(-1.44, 0.6, -1.54, 0.54, -1.62, 0.44);
  c.bezierCurveTo(-1.46, 0.36, -1.32, 0.34, -1.2, 0.34);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  c.beginPath();
  c.arc(0.62, -0.08, 0.05, 0, 7);
  c.fill();
  c.restore();
}

/** Simple side-view fish with a barred flank. */
function fish(c: Ctx, x: number, y: number, s: number, fill: string, bar: string) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(0, 0, 1, 0.46, 0, 0, 7);
  c.fill();
  c.beginPath();
  c.moveTo(-0.8, 0);
  c.quadraticCurveTo(-1.2, -0.2, -1.45, -0.5);
  c.quadraticCurveTo(-1.3, 0, -1.45, 0.5);
  c.quadraticCurveTo(-1.2, 0.2, -0.8, 0);
  c.moveTo(-0.3, -0.4);
  c.quadraticCurveTo(0, -0.85, 0.35, -0.38);
  c.moveTo(-0.2, 0.4);
  c.quadraticCurveTo(-0.1, 0.72, 0.2, 0.4);
  c.fill();
  c.strokeStyle = bar;
  c.lineWidth = 0.09;
  for (const k of [-0.45, -0.12, 0.2]) {
    c.beginPath();
    c.moveTo(k, -0.32);
    c.quadraticCurveTo(k + 0.08, 0, k, 0.28);
    c.stroke();
  }
  c.fillStyle = bar;
  c.beginPath();
  c.arc(0.66, -0.08, 0.075, 0, 7);
  c.fill();
  c.restore();
}

const gold = (c: Ctx, h: number) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#fff2b0');
  g.addColorStop(0.45, '#ffc935');
  g.addColorStop(0.55, '#e29a12');
  g.addColorStop(1, '#ffe07a');
  return g;
};

/** Metal-thread stroke: dark couching line, gold body, bright highlight. */
function thread(c: Ctx, w: number, path: () => void, body: string | CanvasGradient) {
  for (const [lw, col] of [[w * 1.7, 'rgba(40,14,4,.55)'], [w, body], [w * 0.3, 'rgba(255,250,215,.85)']] as const) {
    c.beginPath();
    path();
    c.lineWidth = lw;
    c.strokeStyle = col;
    c.lineCap = 'round';
    c.stroke();
  }
}

/** Repeatable embroidered band: a central emblem between mirrored scrolls, flowers and pearls. */
function embroidery(c: Ctx, w: number, h: number, emblem: 'heart' | 'star', fill: string, petal: string) {
  const g = gold(c, h), m = w / 2, y = h * 0.5;
  for (const [yy, lw] of [[h * 0.045, h * 0.035], [h * 0.955, h * 0.035]] as const) thread(c, lw, () => { c.moveTo(-9, yy); c.lineTo(w + 9, yy); }, g);
  for (let i = 0; i < 16; i++) for (const yy of [0.13, 0.87]) {
    c.beginPath();
    c.arc(((i + 0.5) / 16) * w, h * yy, h * 0.022, 0, 7);
    c.fillStyle = '#fff8e2';
    c.fill();
  }
  for (const s of [-1, 1]) {
    const X = (k: number) => m + s * k * w;
    thread(c, h * 0.032, () => {
      c.moveTo(X(0.12), y);
      c.bezierCurveTo(X(0.2), y - h * 0.42, X(0.37), y - h * 0.36, X(0.37), y - h * 0.08);
      c.bezierCurveTo(X(0.37), y + h * 0.1, X(0.27), y + h * 0.08, X(0.285), y - h * 0.05);
    }, g);
    thread(c, h * 0.026, () => {
      c.moveTo(X(0.13), y + h * 0.06);
      c.bezierCurveTo(X(0.22), y + h * 0.38, X(0.4), y + h * 0.36, X(0.5), y + h * 0.14);
    }, g);
    thread(c, h * 0.02, () => {
      c.moveTo(X(0.36), y - h * 0.14);
      c.quadraticCurveTo(X(0.42), y - h * 0.34, X(0.5), y - h * 0.2);
    }, g);
    for (const [lx, ly, a] of [[0.23, -0.3, 0.6], [0.33, 0.33, -0.3], [0.43, -0.02, 1.2], [0.19, 0.3, 2.2]]) {
      c.save();
      c.translate(X(lx), y + ly * h);
      c.rotate(s * a);
      c.beginPath();
      c.ellipse(0, 0, h * 0.075, h * 0.03, 0, 0, 7);
      c.fillStyle = g;
      c.fill();
      c.restore();
    }
    for (const [fx, fy, r] of [[0.5, -0.02, 0.085], [0.285, 0.12, 0.055]]) {
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.arc(X(fx) + Math.cos(i * 1.047) * r * h, y + fy * h + Math.sin(i * 1.047) * r * h, r * h * 0.62, 0, 7);
        c.fillStyle = petal;
        c.fill();
      }
      c.beginPath();
      c.arc(X(fx), y + fy * h, r * h * 0.55, 0, 7);
      c.fillStyle = GOLD;
      c.fill();
    }
  }
  const path = (k: number) => (emblem === 'heart' ? heartPath(c, m, y, h * k) : starPath(c, m, y, h * k * 1.12));
  path(0.31);
  c.fillStyle = 'rgba(40,14,4,.5)';
  c.fill();
  path(0.29);
  c.fillStyle = g;
  c.fill();
  path(0.225);
  c.fillStyle = fill;
  c.fill();
}

function lettering(c: Ctx, w: number, h: number, s: string) {
  text(c, s, w / 2, h * 0.55, w * 0.9, HEAD, h * 0.72, '#3a1206', '#3a1206', h * 0.16);
  text(c, s, w / 2, h * 0.53, w * 0.9, HEAD, h * 0.72, gold(c, h), '#fff3c4', h * 0.035);
}

function plaque(c: Ctx, w: number, h: number, s: string, bg: string) {
  panel(c, 4, 4, w - 8, h - 8, h * 0.3, bg, GOLD, h * 0.09);
  text(c, s, w / 2, h * 0.55, w * 0.82, HEAD, h * 0.52, CREAM, 'rgba(0,0,0,.45)', h * 0.09);
  for (const x of [h * 0.36, w - h * 0.36]) {
    starPath(c, x, h / 2, h * 0.17);
    c.fillStyle = GOLD;
    c.fill();
  }
}

function sticker(c: Ctx, w: number, h: number, bg: string, lines: [string, number, string][], round = 0.18) {
  panel(c, 3, 3, w - 6, h - 6, Math.min(w, h) * round, '#ffffff');
  panel(c, 9, 9, w - 18, h - 18, Math.min(w, h) * round * 0.8, bg);
  let y = h / 2 - lines.reduce((a, l) => a + l[1], 0) / 2;
  for (const [s, px, col] of lines) {
    text(c, s, w / 2, y + px * 0.55, w - 34, HEAD, px * 0.86, col);
    y += px;
  }
}

// ---------------------------------------------------------------- artwork

const DEFS = {
  gas: [384, 176, (c, w, h) => {
    text(c, 'GÁS', w / 2, h * 0.56, w * 0.92, HEAD, h * 0.8, '#fdfaf2');
    c.globalCompositeOperation = 'destination-out';
    for (const x of [0.225, 0.485, 0.735]) c.fillRect(w * x, h * 0.2, 7, h * 0.8);
  }],
  boto: [384, 92, (c, w, h) => {
    text(c, 'BOTO GÁS', w * 0.61, h * 0.55, w * 0.72, HEAD, h * 0.66, '#fdfaf2');
    boto(c, w * 0.115, h * 0.52, h * 0.3, '#ff9fc6');
  }],
  igarape: [330, 260, (c, w, h) => {
    panel(c, 3, 3, w - 6, h - 6, 26, '#f4fbff', '#0b63b8', 6);
    c.save();
    c.beginPath();
    c.roundRect(8, 8, w - 16, h - 16, 22);
    c.clip();
    for (const [k, col] of [[0.56, '#8fd3f5'], [0.66, '#3aa3e3'], [0.77, '#0b63b8']] as const) {
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) c.lineTo(x, h * k + Math.sin(x * 0.045 + k * 19) * 9);
      c.lineTo(w, h);
      c.fillStyle = col;
      c.fill();
    }
    c.restore();
    c.beginPath();
    c.arc(w * 0.8, h * 0.2, 24, 0, 7);
    c.fillStyle = GOLD;
    c.fill();
    text(c, 'IGARAPÉ', w / 2, h * 0.42, w * 0.86, HEAD, 58, '#0b4f9c', '#ffffff', 9);
    text(c, 'ÁGUA MINERAL', w * 0.4, h * 0.19, w * 0.56, TEXT, 30, GREEN);
    text(c, '20 LITROS', w / 2, h * 0.87, w * 0.8, TEXT, 40, '#ffffff');
  }],
  fragil: [320, 200, (c, w, h) => {
    panel(c, 2, 2, w - 4, h - 4, 10, '#e2231a');
    panel(c, 12, 12, w - 24, h - 24, 6, '#e2231a', '#ffffff', 5);
    text(c, 'FRÁGIL', w * 0.61, h * 0.42, w * 0.62, HEAD, 66, '#ffffff');
    text(c, 'MANUSEIE COM CARINHO', w * 0.61, h * 0.75, w * 0.62, TEXT, 26, '#ffffff');
    c.strokeStyle = c.fillStyle = '#ffffff';
    c.lineWidth = 7;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(36, 44);
    c.bezierCurveTo(34, 104, 88, 104, 86, 44);
    c.closePath();
    c.moveTo(61, 92);
    c.lineTo(61, 146);
    c.moveTo(40, 150);
    c.lineTo(82, 150);
    c.stroke();
    c.beginPath();
    c.moveTo(66, 44);
    c.lineTo(54, 60);
    c.lineTo(66, 68);
    c.lineTo(58, 84);
    c.lineWidth = 4;
    c.stroke();
  }],
  cima: [160, 200, (c, w) => {
    c.fillStyle = '#4a2c17';
    for (const x of [0.3, 0.7]) {
      c.beginPath();
      c.moveTo(w * x, 10);
      c.lineTo(w * x + 30, 62);
      c.lineTo(w * x + 11, 62);
      c.lineTo(w * x + 11, 128);
      c.lineTo(w * x - 11, 128);
      c.lineTo(w * x - 11, 62);
      c.lineTo(w * x - 30, 62);
      c.fill();
    }
    c.fillRect(14, 138, w - 28, 8);
    text(c, 'ESTE LADO', w / 2, 163, w - 16, TEXT, 26, '#4a2c17');
    text(c, 'PARA CIMA', w / 2, 186, w - 16, TEXT, 26, '#4a2c17');
  }],
  envio: [280, 176, (c, w, h) => {
    panel(c, 1, 1, w - 2, h - 2, 4, '#fffdf6', '#c9bfae', 2);
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = INK;
    c.font = TEXT(22);
    c.fillText('DE: Manaus – AM', 14, 24);
    c.fillText('PARA: Parintins – AM', 14, 52);
    c.font = TEXT(16, 600);
    c.fillText('Ilha Tupinambarana, casa azul da esquina', 14, 76);
    for (let x = 14, i = 0; x < w - 90; i++) {
      const b = 2 + ((i * 7) % 5);
      c.fillRect(x, 96, b, 56);
      x += b + 2 + ((i * 3) % 4);
    }
    c.save();
    c.translate(w - 48, 122);
    c.rotate(-0.25);
    c.strokeStyle = BLUE;
    c.lineWidth = 4;
    c.strokeRect(-36, -20, 72, 40);
    text(c, 'BARCO', 0, 2, 62, HEAD, 20, BLUE);
    c.restore();
  }],
  farinha: [384, 420, (c, w, h) => {
    c.beginPath();
    c.arc(w / 2, h * 0.47, w * 0.46, 0, 7);
    c.strokeStyle = GREEN;
    c.lineWidth = 12;
    c.stroke();
    c.beginPath();
    c.arc(w / 2, h * 0.47, w * 0.42, 0, 7);
    c.strokeStyle = '#d98a14';
    c.lineWidth = 5;
    c.stroke();
    // Manioc plant: palmate leaves over a bundle of roots.
    for (const [x, y, r] of [[0.5, 0.2, 0], [0.4, 0.23, -0.7], [0.6, 0.23, 0.7]]) for (let i = -3; i <= 3; i++) {
      c.save();
      c.translate(w * x, h * y);
      c.rotate(r + i * 0.42);
      c.beginPath();
      c.ellipse(0, -28, 6.5, 26, 0, 0, 7);
      c.fillStyle = i % 2 ? '#2f9a4c' : GREEN;
      c.fill();
      c.restore();
    }
    for (const [x, a] of [[0.4, 0.5], [0.5, 0], [0.6, -0.5]]) {
      c.save();
      c.translate(w * x, h * 0.735);
      c.rotate(a);
      c.beginPath();
      c.moveTo(-13, -30);
      c.bezierCurveTo(-22, 0, -13, 34, 0, 54);
      c.bezierCurveTo(13, 34, 22, 0, 13, -30);
      c.closePath();
      c.fillStyle = '#8a5226';
      c.fill();
      c.restore();
    }
    panel(c, 0, h * 0.35, w, h * 0.265, 14, '#c8231c');
    text(c, 'FARINHA', w / 2, h * 0.435, w * 0.9, HEAD, 66, CREAM);
    text(c, 'DE UARINI', w / 2, h * 0.555, w * 0.8, HEAD, 40, GOLD);
    text(c, 'OVINHA TORRADA · 30 kg', w / 2, h * 0.95, w * 0.94, TEXT, 34, '#8a2a12');
  }],
  peixe: [448, 128, (c, w, h) => {
    text(c, 'PEIXE FRESCO', w * 0.62, h * 0.42, w * 0.7, HEAD, 60, '#0b56ad');
    text(c, 'do lago direto pra brasa', w * 0.62, h * 0.8, w * 0.66, TEXT, 32, '#d7141a');
    fish(c, w * 0.135, h * 0.5, 40, '#0b56ad', '#ffffff');
  }],
  tacaca: [560, 94, (c, w, h) => {
    text(c, 'TACACÁ', w * 0.3, h * 0.55, w * 0.56, HEAD, 78, CREAM, INK, 9);
    text(c, 'segura reto!', w * 0.79, h * 0.36, w * 0.38, TEXT, 42, GOLD);
    text(c, '(sério)', w * 0.79, h * 0.78, w * 0.3, TEXT, 32, CREAM);
  }],
  piracui: [416, 80, (c, w, h) => {
    panel(c, 3, 3, w - 6, h - 6, 12, CREAM, RED, 5);
    text(c, 'BOLINHO DE PIRACUÍ', w / 2, h * 0.4, w * 0.9, HEAD, 34, RED);
    text(c, 'proibido contar quantos comeu', w / 2, h * 0.76, w * 0.88, TEXT, 23, INK, undefined, 0);
  }],
  flau: [520, 208, (c, w, h) => {
    text(c, 'FLAU', w * 0.36, h * 0.36, w * 0.66, HEAD, 124, BLUE);
    text(c, 'R$ 1', w * 0.84, h * 0.34, w * 0.28, HEAD, 58, RED);
    c.strokeStyle = RED;
    c.lineWidth = 6;
    c.beginPath();
    c.ellipse(w * 0.84, h * 0.33, w * 0.14, h * 0.23, -0.1, 0, 7);
    c.stroke();
    text(c, 'cupuaçu · tucumã · açaí', w / 2, h * 0.76, w * 0.92, TEXT, 40, '#d0218a');
    text(c, 'fiado derrete', w / 2, h * 0.93, w * 0.6, TEXT, 26, '#35424a');
  }],
  flauLid: [480, 120, (c, w, h) => {
    text(c, 'ABRIU, FECHOU!', w / 2, h * 0.38, w * 0.94, HEAD, 60, RED);
    text(c, 'o gelo agradece', w / 2, h * 0.82, w * 0.7, TEXT, 38, BLUE);
  }],
  caboquinho: [432, 96, (c, w, h) => {
    panel(c, 3, 3, w - 6, h - 6, 14, GOLD, INK, 5);
    text(c, 'X-CABOQUINHO', w / 2, h * 0.42, w * 0.9, HEAD, 46, RED);
    text(c, 'tucumã, queijo, pacovã e coragem', w / 2, h * 0.78, w * 0.88, TEXT, 26, INK);
  }],
  frutas: [448, 72, (c, w, h) => text(c, 'FRUTAS DA TERRA', w / 2, h * 0.56, w * 0.96, HEAD, 56, '#43210f')],
  remedio: [352, 110, (c, w, h) => {
    text(c, 'MEDICAMENTOS', w / 2, h * 0.33, w * 0.96, HEAD, 46, '#0d7a3c');
    text(c, 'manter entre 2 °C e 8 °C', w / 2, h * 0.76, w * 0.9, TEXT, 34, '#35424a');
  }],
  lcd: [128, 64, (c, w, h) => {
    panel(c, 0, 0, w, h, 6, '#06281a');
    text(c, '4,2 °C', w / 2, h * 0.55, w * 0.86, TEXT, 44, '#6dffb0');
  }],
  stAmazonia: [180, 180, (c, w, h) => {
    c.beginPath();
    c.arc(w / 2, h / 2, w / 2 - 3, 0, 7);
    c.fillStyle = '#ffffff';
    c.fill();
    c.save();
    c.beginPath();
    c.arc(w / 2, h / 2, w / 2 - 10, 0, 7);
    c.clip();
    c.fillStyle = '#ff9d2e';
    c.fillRect(0, 0, w, h);
    c.beginPath();
    c.arc(w / 2, h * 0.46, 36, 0, 7);
    c.fillStyle = '#ffe36b';
    c.fill();
    c.fillStyle = GREEN;
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.arc(i * 24 - 4, h * 0.6 + (i % 3) * 7, 21, 0, 7);
      c.fill();
    }
    c.fillStyle = '#0b63b8';
    c.fillRect(0, h * 0.68, w, h);
    c.restore();
    text(c, 'AMAZÔNIA', w / 2, h * 0.8, w * 0.68, HEAD, 26, '#ffffff');
  }],
  stParintins: [240, 120, (c, w, h) => {
    sticker(c, w, h, CREAM, [['EU      POR', 44, INK], ['PARINTINS', 46, RED]]);
    heartPath(c, w * 0.4, h * 0.32, 20);
    c.fillStyle = RED;
    c.fill();
  }],
  stManaus: [190, 130, (c, w, h) => {
    sticker(c, w, h, '#ffd98a', [['', 58, INK], ['MANAUS', 40, '#8a2a12']], 0.08);
    c.fillStyle = '#c2452d';
    c.fillRect(w * 0.27, 54, w * 0.46, 20);
    c.beginPath();
    c.arc(w / 2, 52, 24, Math.PI, 0);
    c.fillStyle = '#1f8a5a';
    c.fill();
    c.fillStyle = GOLD;
    c.fillRect(w / 2 - 2, 18, 4, 12);
  }],
  stTucano: [130, 150, (c, w, h) => {
    panel(c, 3, 3, w - 6, h - 6, 24, '#ffffff');
    panel(c, 9, 9, w - 18, h - 18, 18, '#23b5a8');
    c.fillStyle = '#16161c';
    c.beginPath();
    c.ellipse(52, 88, 26, 40, -0.25, 0, 7);
    c.arc(56, 52, 23, 0, 7);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(60, 66, 15, 19, 0, 0, 7);
    c.fill();
    c.fillStyle = '#ff9d2e';
    c.beginPath();
    c.moveTo(70, 38);
    c.bezierCurveTo(118, 30, 122, 62, 116, 74);
    c.bezierCurveTo(108, 60, 90, 62, 72, 62);
    c.fill();
    c.fillStyle = '#4fb0ff';
    c.beginPath();
    c.arc(62, 48, 7, 0, 7);
    c.fill();
    c.fillStyle = '#000000';
    c.beginPath();
    c.arc(62, 48, 3.5, 0, 7);
    c.fill();
  }],
  geleira: [224, 56, (c, w, h) => text(c, 'Geleira', w / 2, h * 0.52, w * 0.94, TEXT, 52, '#3b4650')],
  desenho: [150, 180, (c, w, h) => {
    panel(c, 2, 2, w - 4, h - 4, 3, '#fffef8');
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.strokeStyle = '#2b2b34';
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(80, 92, 40, 26, 0, 0, 7);
    c.stroke();
    c.beginPath();
    c.arc(38, 72, 21, 0, 7);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(24, 56);
    c.quadraticCurveTo(12, 42, 20, 32);
    c.moveTo(52, 56);
    c.quadraticCurveTo(64, 42, 56, 32);
    for (const x of [54, 72, 92, 108]) {
      c.moveTo(x, 114);
      c.lineTo(x, 136);
    }
    c.stroke();
    heartPath(c, 38, 62, 9);
    c.fillStyle = RED;
    c.fill();
    c.fillStyle = '#2b2b34';
    c.fillRect(30, 74, 4, 6);
    c.fillRect(43, 74, 4, 6);
    c.fillStyle = '#ffc21c';
    c.beginPath();
    c.arc(126, 24, 13, 0, 7);
    c.fill();
    text(c, 'MEU BOI', w / 2, 158, w - 30, TEXT, 26, BLUE);
  }],
  junho: [150, 140, (c, w, h) => {
    panel(c, 2, 2, w - 4, h - 4, 6, '#ffffff');
    panel(c, 2, 2, w - 4, 38, 6, RED);
    text(c, 'JUNHO', w / 2, 23, w - 30, HEAD, 28, '#ffffff');
    for (let i = 0; i < 28; i++) {
      const x = 17 + (i % 7) * 19.3, y = 54 + Math.floor(i / 7) * 21;
      if (i > 24) {
        c.beginPath();
        c.arc(x, y - 1, 10, 0, 7);
        c.fillStyle = GOLD;
        c.fill();
      }
      text(c, String(i + 1), x, y, 18, TEXT, 15, i > 24 ? RED : INK);
    }
  }],
  tvOn: [512, 320, (c, w, h) => {
    // The festival broadcast: a stage split in two, both oxen facing each other.
    for (const [x, a, b] of [[0, '#7a0a10', '#ff3a30'], [w / 2, '#06245f', '#2f86ff']] as const) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      c.fillStyle = g;
      c.fillRect(x, 0, w / 2, h);
    }
    c.globalAlpha = 0.28;
    c.fillStyle = '#fff3c0';
    for (const [x, d] of [[60, 60], [180, -20], [330, 30], [450, -70]]) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + d - 42, h);
      c.lineTo(x + d + 42, h);
      c.fill();
    }
    c.globalAlpha = 1;
    const ox = (x: number, s: number, body: string, horn: string, star: boolean) => {
      c.save();
      c.translate(x, h * 0.6);
      c.scale(s, 1);
      c.fillStyle = body;
      c.beginPath();
      c.ellipse(-28, 6, 74, 44, 0, 0, 7);
      c.fill();
      c.fillRect(-96, 6, 136, 62);
      c.beginPath();
      c.ellipse(52, -24, 34, 38, 0.3, 0, 7);
      c.fill();
      c.beginPath();
      c.ellipse(70, 4, 22, 18, 0.2, 0, 7);
      c.fill();
      c.strokeStyle = horn;
      c.lineWidth = 9;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(32, -52);
      c.quadraticCurveTo(10, -80, 26, -102);
      c.moveTo(66, -54);
      c.quadraticCurveTo(92, -76, 82, -100);
      c.stroke();
      c.fillStyle = star ? '#4aa3ff' : RED;
      if (star) starPath(c, 54, -34, 17);
      else heartPath(c, 54, -34, 15);
      c.fill();
      c.fillStyle = '#ffc21c';
      c.fillRect(-96, 60, 136, 10);
      c.restore();
    };
    ox(140, 1, '#fff8ee', '#ffdf9a', false);
    ox(w - 140, -1, '#14141c', '#ffdf9a', true);
    panel(c, 18, 16, 122, 38, 8, '#e2231a');
    text(c, 'AO VIVO', 79, 37, 104, HEAD, 24, '#ffffff');
    text(c, 'TV ARARA', w - 82, 37, 130, HEAD, 25, '#ffffff', 'rgba(0,0,0,.5)', 5);
    panel(c, 0, h - 46, w, 46, 0, 'rgba(10,8,24,.82)');
    text(c, 'FESTIVAL DE PARINTINS · É HOJE!', w / 2, h - 21, w - 40, HEAD, 27, GOLD);
  }],
  fogao: [448, 60, (c, w, h) => {
    for (let i = 0; i < 5; i++) {
      const x = w * (0.1 + i * 0.2);
      c.strokeStyle = '#3a3f46';
      c.lineWidth = 3;
      for (let k = 0; k < 9; k++) {
        const a = 2.4 + k * 0.56;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * 24, h / 2 + Math.sin(a) * 24);
        c.lineTo(x + Math.cos(a) * 28, h / 2 + Math.sin(a) * 28);
        c.stroke();
      }
    }
  }],
  fogoBrabo: [224, 48, (c, w, h) => text(c, 'FOGO BRABO', w / 2, h * 0.55, w * 0.96, HEAD, 34, '#c8231c')],
  soneca: [220, 120, (c, w, h) => {
    panel(c, 2, 2, w - 4, h - 4, 12, BLUE, '#ffffff', 5);
    text(c, 'SONECA', w / 2, h * 0.42, w * 0.84, HEAD, 48, '#ffffff');
    text(c, 'densidade D33', w / 2, h * 0.77, w * 0.8, TEXT, 26, GOLD);
  }],
  treme: [320, 72, (c, w, h) => {
    panel(c, 2, 2, w - 4, h - 4, 12, '#15151a', GOLD, 5);
    text(c, 'TREME-TERRA', w / 2, h * 0.56, w * 0.88, HEAD, 38, GOLD);
  }],
  paredao: [360, 180, (c, w, h) => {
    text(c, 'PAREDÃO', w / 2, h * 0.32, w * 0.94, HEAD, 74, '#ffffff', '#ff2f92', 12);
    text(c, 'DO MANINHO', w / 2, h * 0.67, w * 0.86, HEAD, 46, GOLD);
    text(c, 'respeita o grave', w / 2, h * 0.91, w * 0.7, TEXT, 30, '#6fe3ff');
  }],
  batucada: [448, 72, (c, w, h) => lettering(c, w, h, 'BATUCADA')],
  marujada: [448, 72, (c, w, h) => lettering(c, w, h, 'MARUJADA')],
  pOnca: [448, 92, (c, w, h) => plaque(c, w, h, 'ONÇA-PINTADA', '#b3370f')],
  pArara: [448, 92, (c, w, h) => plaque(c, w, h, 'ARARA VERMELHA', '#0f4fc4')],
  pCobra: [448, 92, (c, w, h) => plaque(c, w, h, 'COBRA GRANDE', '#0d6b4a')],
  garantido: [600, 118, (c, w, h) => lettering(c, w, h, 'GARANTIDO')],
  caprichoso: [600, 118, (c, w, h) => lettering(c, w, h, 'CAPRICHOSO')],
  bordadoG: [512, 256, (c, w, h) => embroidery(c, w, h, 'heart', '#e3141c', '#fff4e4')],
  bordadoC: [512, 256, (c, w, h) => embroidery(c, w, h, 'star', '#2f8dff', '#cfe6ff')],
} satisfies Record<string, Def>;

export type LabelName = keyof typeof DEFS;

// ---------------------------------------------------------------- atlas

const W = 2048;
const PAD = 8;
const place = new Map<LabelName, { x: number; y: number; w: number; h: number }>();
let height = PAD;
{
  let x = PAD, shelf = 0;
  for (const name of (Object.keys(DEFS) as LabelName[]).sort((a, b) => DEFS[b][1] - DEFS[a][1])) {
    const [w, h] = DEFS[name];
    if (x + w + PAD > W) {
      x = PAD;
      height += shelf + PAD;
      shelf = 0;
    }
    place.set(name, { x, y: height, w, h });
    shelf = Math.max(shelf, h);
    x += w + PAD;
  }
  // The strip left empty at the bottom is what unlabelled vertices sample (uv 0, 0).
  height = Math.ceil((height + shelf + PAD * 2) / 64) * 64;
}

/** Texture rectangle of an artwork; (u0, v0) is its lower-left corner. */
export function labelRect(name: LabelName) {
  const r = place.get(name)!;
  return { u0: r.x / W, u1: (r.x + r.w) / W, v0: 1 - (r.y + r.h) / height, v1: 1 - r.y / height };
}

let texture: THREE.CanvasTexture | null = null;

/** Premultiplied, sRGB-encoded artwork; the cargo shader decodes it. */
export function labelTexture(): THREE.CanvasTexture {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  const paint = () => {
    c.clearRect(0, 0, W, height);
    for (const [name, r] of place) {
      c.save();
      c.translate(r.x, r.y);
      c.beginPath();
      c.rect(0, 0, r.w, r.h);
      c.clip();
      (DEFS[name] as Def)[2](c, r.w, r.h);
      c.restore();
    }
  };
  paint();
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  t.premultiplyAlpha = true;
  t.anisotropy = 8;
  texture = t;
  // Web fonts may still be loading: repaint once they arrive.
  if (!document.fonts.check(HEAD(40)) || !document.fonts.check(TEXT(40))) {
    void Promise.all([document.fonts.load(HEAD(40), 'GÁSÇÃO'), document.fonts.load(TEXT(40), 'gásção')]).then(() => {
      paint();
      t.needsUpdate = true;
      releaseCanvas(t);
    });
  } else releaseCanvas(t);
  return t;
}
