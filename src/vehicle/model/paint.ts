/** Liveries. One atlas per motocar, including the daily tailgate lettering. */
import { type Sex, tr } from '../../core/lang';
import { Rng } from '../../core/rng';
import type { Loadout, PaintId } from '../contracts';
import { type Ctx, emblem, flourish, HEAD_FONT, Painter, type Rect, star, TEAM_PAINT, text, uvOf } from './canvas';

export const PAINT_W = 2048;
export const PAINT_H = 1024;

export const REG = {
  /** Tailgate, 1.32 x 0.34 m. */
  tail: [0, 0, 1024, 272],
  /** Bed sides, 1.62 x 0.34 m. */
  sideL: [1024, 0, 1024, 272],
  sideR: [1024, 752, 1024, 272],
  tankL: [0, 272, 640, 376],
  tankR: [0, 648, 640, 376],
  /** Everything else, 1.5 x 0.512 m at 938 px/m: fenders and headboard. The stripe runs along t = 0.5. */
  gen: [640, 272, 1408, 480],
  /** Side covers under the saddle, 0.34 x 0.24 m. */
  cover: [640, 752, 384, 272],
} as const satisfies Record<string, Rect>;

export const paintUv = (r: keyof typeof REG, s: number, t: number) => uvOf(REG[r], PAINT_W, PAINT_H, s, t);

interface Finish {
  /** 1 for polished metal. */
  metal: number;
  rust: number;
  /** Lettering: fill, outline, shadow. */
  ink: readonly [string, string, string];
}

export const FINISH: Record<PaintId, Finish> = {
  ferrugem: { metal: 0, rust: 1, ink: ['#efe2bd', '#3b2316', 'rgba(20,10,5,.5)'] },
  vermelho: { metal: 0, rust: 0, ink: ['#ffffff', '#6d0a0e', 'rgba(50,0,0,.55)'] },
  azul: { metal: 0, rust: 0, ink: ['#ffffff', '#07235f', 'rgba(0,8,40,.55)'] },
  amarelo: { metal: 0, rust: 0, ink: ['#1a1714', '#fff2c4', 'rgba(120,70,0,.4)'] },
  verde: { metal: 0, rust: 0, ink: ['#f7ecc9', '#0b3d1d', 'rgba(0,25,8,.55)'] },
  boto: { metal: 0, rust: 0, ink: ['#ffffff', '#c22a72', 'rgba(110,10,60,.45)'] },
  onca: { metal: 0, rust: 0, ink: ['#fff3d0', '#25140a', 'rgba(20,8,0,.6)'] },
  arara: { metal: 0, rust: 0, ink: ['#ffffff', '#121b3c', 'rgba(0,0,20,.55)'] },
  festival: { metal: 0, rust: 0, ink: ['#ffe27a', '#30084f', 'rgba(20,0,40,.6)'] },
  ouro: { metal: 1, rust: 0, ink: ['#7a1410', '#fff0b8', 'rgba(70,30,0,.45)'] },
};

const SLOGANS = [
  ['Foi Deus que me deu', 'Comecei no pedal', 'A bênção, vô!', 'Se couber, eu levo', 'Devagar, mas chego', 'Deus guia, eu acelero', 'Pequeno, mas tá pago'],
  ['Já tô chegando', 'Se cair, me avisa', 'Fiado só amanhã', 'Chapa dura, coração mole', 'Mais fé do que freio', 'Na descida eu voo', 'O lucro foi pro posto', 'Tô pagando ainda'],
  ['Levo até saudade', 'Se amarrar, cabe', 'Só não levo desaforo', 'Cabe mais um!', 'Cuidado com o fio', 'A laje vai depois', 'Segura aí, parente!', 'Até o vento vai preso'],
  ['Só alegria', 'Do pedal à arena', 'Vô, olha eu aqui!', 'O contrário que lute', 'Respeita minha história', 'Meu motor bate toada', 'Da ilha pro mundo', 'Acabou o carnê!'],
] as const;
const SIDES = ['FRETE & MUDANÇA', 'CARGA PESADA', '{REI|RAINHA} DA RAMPA', 'FESTA NO GALPÃO'];

export function tailgateSlogan(bed: number, day: number): string {
  const lines = SLOGANS[bed] ?? SLOGANS[0];
  return lines[(day - 1) % lines.length] ?? lines[0];
}

type Region = keyof typeof REG;
/** Pattern family of a region. */
type Part = 'tail' | 'side' | 'tank' | 'gen' | 'cover';
const FAMILY: Record<Region, Part> = { tail: 'tail', sideL: 'side', sideR: 'side', tankL: 'tank', tankR: 'tank', gen: 'gen', cover: 'cover' };

const SOLID: Partial<Record<PaintId, readonly [string, string, string, string]>> = {
  // base, lit, shade, stripe
  vermelho: ['#d2131a', '#e8262a', '#a80c13', '#fff7ec'],
  azul: ['#0f4cc0', '#1f66e6', '#0a3590', '#f4f8ff'],
  amarelo: ['#ffbd14', '#ffd048', '#e89c00', '#1b1917'],
  verde: ['#1c7f3f', '#2a9a51', '#115c2b', '#f3e7c5'],
};

function solid(c: Ctx, w: number, h: number, id: PaintId, part: Part) {
  const [base, lit, shade, stripe] = SOLID[id]!;
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, lit);
  g.addColorStop(0.5, base);
  g.addColorStop(1, shade);
  c.fillStyle = part === 'gen' ? base : g;
  c.fillRect(0, 0, w, h);
  c.fillStyle = c.strokeStyle = stripe;
  if (part === 'gen') {
    c.fillRect(0, h * 0.5 - 17, w, 34);
    c.fillRect(0, h * 0.5 - 29, w, 5);
    c.fillRect(0, h * 0.5 + 24, w, 5);
  } else if (part === 'side') {
    // Speed swoosh climbing towards the tailgate.
    c.beginPath();
    c.moveTo(0, h * 0.86);
    c.bezierCurveTo(w * 0.35, h * 0.9, w * 0.62, h * 0.72, w, h * 0.12);
    c.lineTo(w, h * 0.42);
    c.bezierCurveTo(w * 0.66, h * 0.9, w * 0.35, h * 0.98, 0, h * 0.96);
    c.fill();
    c.globalAlpha = 0.85;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(0, h * 0.78);
    c.bezierCurveTo(w * 0.35, h * 0.82, w * 0.6, h * 0.62, w, h * 0.0);
    c.stroke();
    c.globalAlpha = 1;
  } else if (part === 'tail') {
    c.lineWidth = 7;
    c.strokeRect(17, 17, w - 34, h - 34);
    c.lineWidth = 2.5;
    c.strokeRect(29, 29, w - 58, h - 58);
  } else {
    c.beginPath();
    c.moveTo(0, h * 0.74);
    c.bezierCurveTo(w * 0.3, h * 0.72, w * 0.55, h * 0.5, w, h * 0.42);
    c.lineTo(w, h * 0.66);
    c.bezierCurveTo(w * 0.6, h * 0.66, w * 0.32, h * 0.86, 0, h * 0.84);
    c.fill();
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(0, h * 0.66);
    c.bezierCurveTo(w * 0.3, h * 0.64, w * 0.55, h * 0.42, w, h * 0.35);
    c.stroke();
  }
}

function ferrugem(c: Ctx, w: number, h: number, part: Part) {
  const r = new Rng(11 + part.length);
  // The original coat was a proud orange-red; decades of sun turned it chalky.
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#b98062');
  g.addColorStop(0.45, '#a35f42');
  g.addColorStop(1, '#8a4a33');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const s = r.range(20, 130);
    c.fillStyle = r.chance(0.5) ? `rgba(214,168,136,${r.range(0.03, 0.12)})` : `rgba(96,48,30,${r.range(0.03, 0.12)})`;
    c.beginPath();
    c.ellipse(r.range(0, w), r.range(0, h), s, s * r.range(0.2, 0.7), r.range(-0.4, 0.4), 0, 7);
    c.fill();
  }
  c.fillStyle = 'rgba(232,214,180,.62)';
  if (part === 'gen') c.fillRect(0, h * 0.5 - 16, w, 32);
  else {
    c.fillRect(0, h * 0.1, w, h * 0.05);
    c.fillRect(0, h * 0.84, w, h * 0.05);
  }
  // Primer patch from a repair somebody never finished.
  if (part === 'side' || part === 'tank') {
    c.fillStyle = 'rgba(128,122,112,.55)';
    c.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 7, d = r.range(0.75, 1.1);
      c.lineTo(w * 0.79 + Math.cos(a) * w * 0.09 * d, h * 0.42 + Math.sin(a) * h * 0.26 * d);
    }
    c.fill();
  }
}

function boto(c: Ctx, w: number, h: number, part: Part) {
  const r = new Rng(29);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f0569a');
  g.addColorStop(0.55, '#ff86b8');
  g.addColorStop(1, '#ffc0da');
  c.fillStyle = part === 'gen' ? '#fa6faa' : g;
  c.fillRect(0, 0, w, h);
  const wave = (y: number, amp: number, col: string, ph: number) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) c.lineTo(x, y + Math.sin(x / 62 + ph) * amp + Math.sin(x / 27 + ph * 2) * amp * 0.35);
    c.lineTo(w, h);
    c.fill();
  };
  if (part === 'gen') {
    c.fillStyle = '#fff1f7';
    c.fillRect(0, h * 0.5 - 15, w, 30);
    return;
  }
  wave(h * 0.68, 13, '#ffd3e5', 0.4);
  wave(h * 0.78, 12, '#fff4f9', 1.7);
  wave(h * 0.9, 9, '#7fd8e6', 0.9);
  const dolphin = (x: number, y: number, s: number, rot: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(s, s);
    c.beginPath();
    c.moveTo(-1.25, 0.1);
    c.bezierCurveTo(-0.7, -0.5, 0.1, -0.62, 0.62, -0.32);
    c.bezierCurveTo(0.78, -0.24, 0.9, -0.16, 1.25, -0.14);
    c.bezierCurveTo(1.32, -0.1, 1.28, 0, 1.18, 0.0);
    c.bezierCurveTo(0.85, 0.04, 0.6, 0.2, 0.2, 0.24);
    c.bezierCurveTo(-0.4, 0.3, -0.85, 0.26, -1.25, 0.1);
    c.moveTo(-0.15, -0.52);
    c.lineTo(-0.42, -0.86);
    c.lineTo(0.18, -0.52);
    c.moveTo(-1.15, 0.1);
    c.lineTo(-1.72, -0.22);
    c.lineTo(-1.5, 0.12);
    c.lineTo(-1.76, 0.42);
    c.closePath();
    c.moveTo(0.12, 0.18);
    c.lineTo(-0.12, 0.62);
    c.lineTo(-0.2, 0.22);
    c.fillStyle = '#e23c86';
    c.fill();
    c.fillStyle = '#ffe3ef';
    c.beginPath();
    c.ellipse(0.12, 0.13, 0.75, 0.1, -0.08, 0, 7);
    c.fill();
    c.fillStyle = '#2b0f1d';
    c.beginPath();
    c.arc(0.68, -0.14, 0.05, 0, 7);
    c.fill();
    c.restore();
  };
  if (part === 'side') {
    dolphin(w * 0.86, h * 0.36, 74, -0.32);
    dolphin(w * 0.1, h * 0.42, 52, 0.28);
  } else if (part !== 'tail') dolphin(w * 0.36, h * 0.42, 108, -0.22);
  for (let i = 0; i < 34; i++) {
    c.fillStyle = `rgba(255,255,255,${r.range(0.4, 0.9)})`;
    c.beginPath();
    c.arc(r.range(0, w), r.range(h * 0.1, h * 0.7), r.range(2, 7), 0, 7);
    c.fill();
  }
}

function onca(c: Ctx, w: number, h: number, part: Part) {
  const r = new Rng(37 + part.length);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#d98a1f');
  g.addColorStop(0.55, '#efae3c');
  g.addColorStop(1, '#fbe3ab');
  c.fillStyle = part === 'gen' ? '#e9a231' : g;
  c.fillRect(0, 0, w, h);
  const ppm = part === 'gen' ? 938 : part === 'tail' ? 776 : part === 'side' ? 632 : 1000;
  const cell = ppm * (part === 'tank' || part === 'cover' ? 0.066 : 0.088);
  for (let row = 0; row * cell * 0.86 < h + cell; row++) for (let col = -1; col * cell < w + cell; col++) {
    const x = (col + (row % 2) * 0.5 + r.range(-0.12, 0.12)) * cell, y = (row * 0.86 + r.range(-0.12, 0.12)) * cell;
    const s = cell * r.range(0.3, 0.42), rot = r.range(0, 7);
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(1, r.range(0.72, 0.95));
    c.fillStyle = 'rgba(150,78,16,.62)';
    c.beginPath();
    c.arc(0, 0, s * 0.8, 0, 7);
    c.fill();
    c.strokeStyle = '#1e1008';
    c.lineCap = 'round';
    const n = r.int(4, 6);
    for (let i = 0; i < n; i++) {
      const a = ((i + r.range(-0.15, 0.15)) / n) * Math.PI * 2;
      c.lineWidth = s * r.range(0.34, 0.52);
      c.beginPath();
      c.arc(0, 0, s * r.range(0.84, 1), a, a + (Math.PI * 2 * r.range(0.45, 0.62)) / n);
      c.stroke();
    }
    c.fillStyle = '#1e1008';
    for (let i = 0; i < r.int(0, 2); i++) {
      c.beginPath();
      c.arc(r.range(-0.35, 0.35) * s, r.range(-0.35, 0.35) * s, s * 0.15, 0, 7);
      c.fill();
    }
    c.restore();
    if (r.chance(0.7)) {
      c.fillStyle = '#1e1008';
      c.beginPath();
      c.ellipse(x + cell * 0.5, y + cell * r.range(-0.2, 0.2), cell * 0.07, cell * 0.05, r.range(0, 3), 0, 7);
      c.fill();
    }
  }
}

const mix = (a: readonly number[], b: readonly number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
const MACAW: readonly (readonly number[])[] = [[206, 18, 30], [226, 38, 34], [255, 140, 20], [255, 206, 40], [64, 168, 92], [16, 116, 208], [16, 52, 150]];
const macaw = (t: number, d = 0) => {
  const u = Math.min(0.999, Math.max(0, t)) * (MACAW.length - 1), i = Math.floor(u);
  const c = MACAW[i].map((v, k) => v + (MACAW[i + 1][k] - v) * (u - i));
  return mix(c, d > 0 ? [255, 255, 255] : [8, 6, 30], Math.abs(d));
};

function arara(c: Ctx, w: number, h: number, part: Part) {
  const r = new Rng(43);
  const vertical = part === 'tail';
  const fw = part === 'gen' ? 74 : part === 'side' ? 54 : 60, fl = fw * 1.55;
  c.fillStyle = macaw(vertical ? 1 : 0.95);
  c.fillRect(0, 0, w, h);
  const feather = (x: number, y: number, t: number, rot: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    const g = c.createLinearGradient(0, -fl * 0.5, 0, fl * 0.62);
    g.addColorStop(0, macaw(t, -0.45));
    g.addColorStop(0.55, macaw(t));
    g.addColorStop(1, macaw(t + 0.05, 0.22));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-fw * 0.5, -fl * 0.6);
    c.lineTo(-fw * 0.5, fl * 0.1);
    c.quadraticCurveTo(-fw * 0.46, fl * 0.56, 0, fl * 0.64);
    c.quadraticCurveTo(fw * 0.46, fl * 0.56, fw * 0.5, fl * 0.1);
    c.lineTo(fw * 0.5, -fl * 0.6);
    c.fill();
    c.strokeStyle = 'rgba(0,0,20,.32)';
    c.lineWidth = 2.4;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.4)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, -fl * 0.4);
    c.lineTo(0, fl * 0.56);
    c.stroke();
    c.strokeStyle = 'rgba(0,0,30,.14)';
    c.lineWidth = 1.4;
    for (let i = -3; i < 6; i++) {
      c.beginPath();
      c.moveTo(-fw * 0.4, i * fl * 0.09 + 5);
      c.lineTo(0, i * fl * 0.09 + 17);
      c.lineTo(fw * 0.4, i * fl * 0.09 + 5);
      c.stroke();
    }
    c.restore();
  };
  if (vertical) {
    for (let y = h + fl; y > -fl; y -= fl * 0.52) {
      const row = Math.round(y / (fl * 0.52));
      for (let x = -fw; x < w + fw; x += fw) feather(x + (row % 2 ? fw / 2 : 0), y, y / h + r.range(-0.05, 0.05), 0);
    }
  } else {
    // Feather tips point to the tail end of the vehicle (+u).
    for (let x = w + fl; x > -fl; x -= fl * 0.52) {
      const row = Math.round(x / (fl * 0.52));
      for (let y = -fw; y < h + fw; y += fw) feather(x, y + (row % 2 ? fw / 2 : 0), x / w + r.range(-0.05, 0.05), -Math.PI / 2);
    }
  }
}

function festival(c: Ctx, w: number, h: number, part: Part) {
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#5b16b4');
  g.addColorStop(0.5, '#7a1fd1');
  g.addColorStop(1, '#a3189c');
  c.fillStyle = part === 'gen' ? '#6a1ac2' : g;
  c.fillRect(0, 0, w, h);
  const gold = '#ffc62e', pink = '#ff3d9a', teal = '#1fd1c4';
  const zig = (y: number, s: number, col: string, lw: number) => {
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.lineJoin = 'miter';
    c.beginPath();
    for (let x = -s, i = 0; x < w + s; x += s / 2, i++) c.lineTo(x, y + (i % 2 ? s / 2 : 0));
    c.stroke();
  };
  const fret = (y: number, s: number, col: string) => {
    c.strokeStyle = col;
    c.lineWidth = s * 0.115;
    c.lineCap = 'butt';
    for (let x = s * 0.1, i = 0; x < w; x += s * 1.12, i++) {
      c.save();
      c.translate(x, y);
      if (i % 2) c.transform(1, 0, 0, -1, 0, s);
      c.beginPath();
      c.moveTo(0, s);
      for (const [a, b] of [[0, 0.06], [0.94, 0.06], [0.94, 0.78], [0.3, 0.78], [0.3, 0.36], [0.64, 0.36], [0.64, 0.56]]) c.lineTo(a * s, b * s);
      c.stroke();
      c.restore();
    }
  };
  const diamonds = (y: number, s: number, a: string, b: string) => {
    for (let x = s * 0.6, i = 0; x < w + s; x += s * 1.2, i++) {
      for (const [k, col] of [[1, i % 2 ? a : b], [0.62, '#33095c'], [0.34, i % 2 ? b : a]] as const) {
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(x - s * 0.5 * k, y);
        c.lineTo(x, y - s * 0.5 * k);
        c.lineTo(x + s * 0.5 * k, y);
        c.lineTo(x, y + s * 0.5 * k);
        c.fill();
      }
    }
  };
  const teeth = (y: number, s: number, up: boolean, col: string) => {
    c.fillStyle = col;
    for (let x = 0; x < w; x += s) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + s, y);
      c.lineTo(x + s / 2, y + (up ? -s * 0.8 : s * 0.8));
      c.fill();
    }
  };
  if (part === 'gen') {
    for (let y = 0; y < h; y += 188) {
      fret(y + 22, 50, gold);
      diamonds(y + 124, 52, pink, teal);
      zig(y + 84, 26, gold, 4);
      zig(y + 154, 26, gold, 4);
    }
    return;
  }
  if (part === 'tail') {
    teeth(0, 34, false, gold);
    teeth(h, 34, true, gold);
    zig(h * 0.16, 28, pink, 5);
    zig(h * 0.74, 28, teal, 5);
  } else {
    fret(h * 0.05, h * 0.21, gold);
    zig(h * 0.31, h * 0.09, pink, 5);
    diamonds(h * 0.84, h * 0.2, gold, teal);
    zig(h * 0.63, h * 0.09, pink, 5);
  }
}

function ouro(c: Ctx, w: number, h: number, part: Part) {
  const g = c.createLinearGradient(0, 0, w * 0.4, h);
  ['#ffd964', '#e9a92c', '#ffe48c', '#dd9a22', '#ffd35a'].forEach((s, i, a) => g.addColorStop(i / (a.length - 1), s));
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const dark = 'rgba(134,72,8,.62)';
  if (part === 'gen') {
    c.fillStyle = dark;
    c.fillRect(0, h * 0.5 - 22, w, 4);
    c.fillRect(0, h * 0.5 + 18, w, 4);
    return;
  }
  c.strokeStyle = dark;
  c.lineWidth = 5;
  c.strokeRect(16, 16, w - 32, h - 32);
  const s = h * 0.2;
  for (const [x, y, d] of [[34, h * 0.3, 1], [34, h * 0.72, 1], [w - 34, h * 0.3, -1], [w - 34, h * 0.72, -1]] as const) flourish(c, x, y, s, d, dark, 5);
}

/**
 * Hand-painted trim in the colours of urucum and jenipapo, the dyes of indigenous body painting. Plain triangles and diamonds:
 * the drawings that belong to a people or a clan are theirs to use.
 */
function grafismo(c: Ctx, w: number, h: number, part: Part, bed: number) {
  const cream = '#f6e6c4', red = '#c8351b', black = '#17131f';
  const shape = (color: string, pts: readonly (readonly [number, number])[]) => {
    c.fillStyle = color;
    c.beginPath();
    for (const [x, y] of pts) c.lineTo(x, y);
    c.fill();
  };
  const band = (y: number, b: number) => {
    c.fillStyle = black;
    c.fillRect(0, y, w, b);
    c.fillStyle = cream;
    c.fillRect(0, y + b * 0.11, w, b * 0.78);
    const n = Math.round(w / (b * 1.3)), s = w / n, m = y + b / 2;
    for (let i = 0; i <= n; i++) {
      const x = i * s, q = x + s / 2;
      for (const d of [-1, 1]) shape(black, [[x - s * 0.24, m + d * b * 0.4], [x + s * 0.24, m + d * b * 0.4], [x, m + d * b * 0.07]]);
      for (const [k, color] of [[1, red], [0.42, cream]] as const) shape(color, [[q - s * 0.36 * k, m], [q, m - b * 0.36 * k], [q + s * 0.36 * k, m], [q, m + b * 0.36 * k]]);
    }
  };
  if (part === 'gen') return band(h * 0.5 - 33, 66);
  if (part === 'tank') return band(h * 0.68, h * 0.15);
  if (part === 'cover') return band(h * 0.72, h * 0.18);
  band(h * 0.825, h * 0.175);
  // The boards of the wooden bed end lower than the steel panels, and its sides leave no room above the lettering.
  if (bed) band(0, h * 0.175);
  else if (part === 'tail') band(h * 0.185, h * 0.14);
}

const PATTERN: Record<PaintId, (c: Ctx, w: number, h: number, part: Part, id: PaintId) => void> = {
  ferrugem: (c, w, h, p) => ferrugem(c, w, h, p),
  vermelho: (c, w, h, p, id) => solid(c, w, h, id, p),
  azul: (c, w, h, p, id) => solid(c, w, h, id, p),
  amarelo: (c, w, h, p, id) => solid(c, w, h, id, p),
  verde: (c, w, h, p, id) => solid(c, w, h, id, p),
  boto, onca, arara, festival, ouro,
};

export function drawPaint(p: Painter, { paint: id, team, bed, accessories }: Pick<Loadout, 'paint' | 'team' | 'bed' | 'accessories'>, sex: Sex, slogan = tailgateSlogan(bed, 1)) {
  const trim = accessories.includes('grafismo');
  const [fill, line, shade] = FINISH[id].ink;
  const T = TEAM_PAINT[team];
  const busy = id === 'onca' || id === 'arara' || id === 'festival';
  const ink = { fill, stroke: line, shadow: shade };
  for (const part of Object.keys(REG) as Region[]) {
    p.region(REG[part], (c, w, h) => {
      c.save();
      // Right-hand panels are seen from the other side: mirror the pattern so both flanks match.
      if (part === 'tankR' || part === 'sideR') {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      PATTERN[id](c, w, h, FAMILY[part], id);
      if (trim) grafismo(c, w, h, FAMILY[part], bed);
      c.restore();
    });
  }
  p.region(REG.tail, (c, w, h) => {
    if (busy) {
      c.fillStyle = id === 'onca' ? 'rgba(38,18,6,.55)' : 'rgba(10,6,40,.42)';
      c.beginPath();
      c.roundRect(w * 0.12, h * 0.2, w * 0.76, h * 0.6, h * 0.3);
      c.fill();
    }
    const tw = text(c, slogan, w / 2, h * 0.52, h * 0.5, w * 0.66, { ...ink, lw: 7, slant: 0.16, drop: 0.09, weight: 800 });
    for (const d of [-1, 1] as const) {
      emblem(c, team, w / 2 + d * w * 0.42, h * 0.5, h * 0.15, T.main, '#fff8ea', 5);
      if (!busy) flourish(c, w / 2 + d * (tw / 2 + 12), h * 0.78, h * 0.13, d, fill, 4);
    }
  });
  for (const part of ['sideL', 'sideR'] as const) p.region(REG[part], (c, w, h) => {
    if (busy) {
      c.fillStyle = id === 'onca' ? 'rgba(38,18,6,.5)' : 'rgba(10,6,40,.4)';
      c.beginPath();
      c.roundRect(w * 0.2, h * 0.24, w * 0.56, h * 0.46, h * 0.22);
      c.fill();
    }
    text(c, tr(SIDES[bed] ?? SIDES[0], undefined, sex), w * 0.48, h * 0.4, h * 0.27, w * 0.5, { ...ink, font: HEAD_FONT, weight: 400, lw: 5, drop: 0.08 });
    text(c, 'PARINTINS • AM', w * 0.48, h * 0.6, h * 0.12, w * 0.4, { ...ink, lw: 3, drop: 0.05, spacing: 3 });
  });
  for (const part of ['tankL', 'tankR'] as const) p.region(REG[part], (c, w, h) => {
    const x = part === 'tankL' ? w * 0.56 : w * 0.44;
    if (id === 'boto') return;
    if (busy) {
      c.fillStyle = id === 'onca' ? 'rgba(38,18,6,.6)' : 'rgba(10,6,40,.5)';
      c.beginPath();
      c.ellipse(x, h * 0.52, w * 0.25, h * 0.15, 0, 0, 7);
      c.fill();
    }
    text(c, 'BOIÚNA', x, h * 0.53, h * 0.17, w * 0.42, { ...ink, font: HEAD_FONT, weight: 400, lw: 5, slant: 0.2 });
    c.fillStyle = fill;
    star(c, x, h * 0.36, h * 0.05);
    c.fill();
  });
  p.region(REG.cover, (c, w, h) => {
    if (busy) {
      c.fillStyle = id === 'onca' ? 'rgba(38,18,6,.6)' : 'rgba(10,6,40,.5)';
      c.beginPath();
      c.ellipse(w * 0.5, h * 0.44, w * 0.3, h * 0.24, 0, 0, 7);
      c.fill();
    }
    text(c, '1913', w * 0.5, h * 0.45, h * 0.34, w * 0.56, { ...ink, font: HEAD_FONT, weight: 400, lw: 5, slant: 0.14 });
  });
  p.texture.needsUpdate = true;
}
