/** Hand-painted graphics: one atlas with every sign, mural and video-wall frame, plus the arena floor painting. */
import * as THREE from 'three';
import type { Team } from '../../core/contracts';
import { Rng } from '../../core/rng';
import { paintBoi } from '../../gfx/boiface';
import { releaseCanvas } from '../../gfx/canvas';

type G2 = CanvasRenderingContext2D;
const S = 2048;
const HEAD = "Bungee, 'Baloo 2 Variable', sans-serif";
const TEXT = "'Baloo 2 Variable', 'Trebuchet MS', sans-serif";
const RED = '#d7141a', BLUE = '#0f4fc4', GOLD = '#ffc21c', CREAM = '#fff6e6', INK = '#14161c';
const GREEN = '#14763c', WHITE = '#ffffff';

/** Pixel rectangles inside the atlas: x, y, w, h. */
const R = {
  ledG: [0, 0, 1024, 128], ledC: [1024, 0, 1024, 128], ledN: [0, 128, 1024, 128],
  toadaG: [1024, 128, 512, 128], toadaC: [1536, 128, 512, 128],
  garantido: [0, 256, 1024, 192], caprichoso: [1024, 256, 1024, 192],
  festival: [0, 448, 2048, 128],
  bandG: [0, 576, 1024, 128], bandC: [1024, 576, 1024, 128],
  muralG: [0, 704, 680, 512], muralC: [684, 704, 680, 512], muralN: [1368, 704, 680, 512],
  faceG: [0, 1216, 256, 256], faceC: [256, 1216, 256, 256], faceN: [512, 1216, 256, 256],
  posterA: [768, 1216, 190, 256], posterB: [958, 1216, 190, 256], posterC: [1148, 1216, 190, 256], posterD: [1338, 1216, 190, 256],
  bannerG: [1536, 1216, 128, 512], bannerC: [1664, 1216, 128, 512],
  seal: [1792, 1216, 256, 256],
  entrada: [0, 1472, 384, 96], saida: [384, 1472, 384, 96], bilheteria: [768, 1472, 384, 96], camarote: [1152, 1472, 384, 96],
  lanche: [0, 1568, 384, 96], tacaca: [384, 1568, 384, 96], acai: [768, 1568, 384, 96], guarana: [1152, 1568, 384, 96],
  curralG: [0, 1664, 768, 128], curralC: [768, 1664, 768, 128],
  galpaoG: [0, 1792, 768, 128], galpaoC: [768, 1792, 768, 128],
  cuidado: [1536, 1728, 512, 96], silencio: [1536, 1824, 512, 96],
  kikao: [1792, 1472, 256, 64], cafe: [1792, 1536, 256, 64], artesanato: [1792, 1600, 256, 64], agua: [1792, 1664, 256, 64],
  // The last two rows are reserved for the arena. Exterior stalls keep their usual artwork.
  boiG: [0, 1920, 256, 64], lancheG: [256, 1920, 256, 64], guaranaG: [512, 1920, 256, 64], tacacaG: [768, 1920, 256, 64],
  kikaoG: [1024, 1920, 256, 64], acaiG: [1280, 1920, 256, 64], aguaG: [1536, 1920, 256, 64],
  boiC: [0, 1984, 256, 64], acaiC: [256, 1984, 256, 64], aguaC: [512, 1984, 256, 64], cafeC: [768, 1984, 256, 64],
  guaranaC: [1024, 1984, 256, 64], lancheC: [1280, 1984, 256, 64], artesanatoC: [1536, 1984, 256, 64],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type ArtName = keyof typeof R;

const LABELS = {
  lanche: 'X-CABOQUINHO', tacaca: 'TACACÁ QUENTE', acai: 'AÇAÍ NA CUIA', guarana: 'GUARANÁ PURURUCA',
  kikao: 'KIKÃO E BATATA', cafe: 'CAFÉ DA VOVÓ', artesanato: 'ARTESANATO', agua: 'ÁGUA DE COCO',
};

export const ARENA_ADS = {
  garantido: { boi: 'boiG', lanche: 'lancheG', guarana: 'guaranaG', tacaca: 'tacacaG', kikao: 'kikaoG', acai: 'acaiG', agua: 'aguaG' },
  caprichoso: { boi: 'boiC', acai: 'acaiC', agua: 'aguaC', cafe: 'cafeC', guarana: 'guaranaC', lanche: 'lancheC', artesanato: 'artesanatoC' },
} as const satisfies Record<Team, Partial<Record<keyof typeof LABELS | 'boi', ArtName>>>;

/** UV rectangle [u0, v0, u1, v1] of an atlas entry. */
export function artUv(n: ArtName): [number, number, number, number] {
  const [x, y, w, h] = R[n];
  const e = 1.5;
  return [(x + e) / S, 1 - (y + h - e) / S, (x + w - e) / S, 1 - (y + e) / S];
}
export const artAspect = (n: ArtName) => R[n][2] / R[n][3];

const heart = (g: G2, x: number, y: number, s: number) => {
  g.beginPath();
  g.moveTo(x, y + 0.5 * s);
  g.bezierCurveTo(x - 0.16 * s, y + 0.3 * s, x - 0.55 * s, y + 0.12 * s, x - 0.55 * s, y - 0.17 * s);
  g.bezierCurveTo(x - 0.55 * s, y - 0.55 * s, x - 0.08 * s, y - 0.6 * s, x, y - 0.25 * s);
  g.bezierCurveTo(x + 0.08 * s, y - 0.6 * s, x + 0.55 * s, y - 0.55 * s, x + 0.55 * s, y - 0.17 * s);
  g.bezierCurveTo(x + 0.55 * s, y + 0.12 * s, x + 0.16 * s, y + 0.3 * s, x, y + 0.5 * s);
  g.closePath();
};
const star = (g: G2, x: number, y: number, s: number) => {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, r = (i % 2 ? 0.26 : 0.58) * s;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
};
export const emblem = (g: G2, t: Team, x: number, y: number, s: number) => (t === 'garantido' ? heart(g, x, y, s) : star(g, x, y, s));

/** Text squeezed to fit a width, vertically centred. */
function fit(g: G2, s: string, x: number, y: number, w: number, size: number, font = HEAD, align: CanvasTextAlign = 'center') {
  g.font = `${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  const m = g.measureText(s);
  const k = Math.min(1, w / m.width);
  g.save();
  g.translate(x, y + ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * 1);
  g.scale(k, 1);
  g.fillText(s, 0, 0);
  g.restore();
}

/** Front view of a boi, `s` high from horn tips to chin. */
const ox = (g: G2, x: number, y: number, s: number, t: Team) => paintBoi(g, t, x, y - 0.05 * s, s * 1.15);

/** The same in front of a plain disc that sets off his hide. */
function medallion(g: G2, x: number, y: number, s: number, t: Team) {
  g.fillStyle = t === 'garantido' ? GOLD : '#bfe0ff';
  g.beginPath();
  g.arc(x, y - 0.02 * s, 0.44 * s, 0, 7);
  g.fill();
  ox(g, x, y, s, t);
}

/** Fan of feathers behind a mural's centrepiece. */
function fan(g: G2, x: number, y: number, r: number, n: number, colors: string[], a0 = -Math.PI, a1 = 0) {
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / n;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.ellipse(r * 0.62, 0, r * 0.42, (r * (a1 - a0)) / n / 3.1, 0, 0, 7);
    g.fillStyle = colors[i % colors.length];
    g.fill();
    g.beginPath();
    g.ellipse(r * 0.9, 0, r * 0.13, (r * (a1 - a0)) / n / 4, 0, 0, 7);
    g.fillStyle = colors[(i + 1) % colors.length];
    g.fill();
    g.restore();
  }
}

/** Marajoara meander, tileable along x. */
function meander(g: G2, x: number, y: number, w: number, h: number, bg: string, ink: string, edge: string) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = bg;
  g.fillRect(x, y, w, h);
  g.fillStyle = edge;
  g.fillRect(x, y, w, h * 0.09);
  g.fillRect(x, y + h * 0.91, w, h * 0.09);
  const T = h;
  const u = T / 10;
  g.strokeStyle = ink;
  g.lineWidth = u * 1.02;
  g.lineJoin = 'miter';
  for (let i = -1; i <= w / T; i++) {
    const X = x + i * T, P = (a: number, b: number): [number, number] => [X + a * u, y + b * u];
    g.beginPath();
    for (const [a, b] of [[0, 7.8], [1.5, 7.8], [1.5, 2.2], [8.3, 2.2], [8.3, 6.2], [4, 6.2], [4, 4.2], [6.2, 4.2]]) g.lineTo(...P(a, b));
    g.stroke();
    g.beginPath();
    for (const [a, b] of [[1.5, 7.8], [10, 7.8]]) g.lineTo(...P(a, b));
    g.stroke();
  }
  g.restore();
}

function sign(g: G2, n: ArtName, text: string, bg: string, fg: string, o: { edge?: string; font?: string; pad?: number; size?: number; icon?: Team; sub?: string } = {}) {
  const [x, y, w, h] = R[n];
  g.fillStyle = bg;
  g.fillRect(x, y, w, h);
  g.strokeStyle = o.edge ?? fg;
  g.lineWidth = h * 0.05;
  g.strokeRect(x + h * 0.07, y + h * 0.07, w - h * 0.14, h - h * 0.14);
  g.fillStyle = fg;
  const ic = o.icon ? h * 0.62 : 0;
  if (o.icon) for (const k of [0, 1]) {
    emblem(g, o.icon, k ? x + w - h * 0.52 : x + h * 0.52, y + h / 2, h * 0.52);
    g.fill();
  }
  const room = w - h * 0.4 - ic * 2.1;
  fit(g, text, x + w / 2, y + h * (o.sub ? 0.39 : 0.5), room, h * (o.size ?? (o.sub ? 0.44 : 0.58)), o.font ?? HEAD);
  if (!o.sub) return;
  g.fillStyle = o.edge ?? fg;
  fit(g, o.sub, x + w / 2, y + h * 0.75, room, h * 0.25, TEXT);
}

function mural(g: G2, n: ArtName, t: Team) {
  const [x, y, w, h] = R[n];
  const red = t === 'garantido';
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const sky = g.createLinearGradient(0, y, 0, y + h);
  for (const [p, c] of (red ? [[0, '#7a0c1c'], [0.55, '#e2341d'], [1, '#ffb030']] : [[0, '#081a4e'], [0.55, '#1258c9'], [1, '#33b6d9']]) as [number, string][]) sky.addColorStop(p, c);
  g.fillStyle = sky;
  g.fillRect(x, y, w, h);
  const cx = x + w / 2, cy = y + h * 0.56;
  g.fillStyle = red ? 'rgba(255,214,92,.2)' : 'rgba(180,235,255,.16)';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a) * w, cy + Math.sin(a) * w);
    g.lineTo(cx + Math.cos(a + 0.17) * w, cy + Math.sin(a + 0.17) * w);
    g.fill();
  }
  g.fillStyle = red ? '#5c0a14' : '#06163f';
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.moveTo(x, y + h);
    for (let i = 0; i <= 40; i++) g.lineTo(x + (w * i) / 40, y + h * (0.86 + k * 0.05) + Math.sin(i * 0.7 + k * 2) * h * 0.018);
    g.lineTo(x + w, y + h);
    g.fillStyle = red ? ['#a51220', '#7c0d1a', '#4e0912'][k] : ['#0e4aa8', '#0a3480', '#061f55'][k];
    g.fill();
  }
  medallion(g, cx, cy - h * 0.06, h * 0.8, t);
  g.restore();
}

function riverMural(g: G2) {
  const [x, y, w, h] = R.muralN;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.translate(x, y);
  const sky = g.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, '#0f7f8c');
  sky.addColorStop(1, '#ffd36b');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#ff8a2a';
  g.beginPath();
  g.arc(w * 0.62, h * 0.52, h * 0.24, 0, 7);
  g.fill();
  const rng = new Rng(8);
  for (let k = 0; k < 3; k++) {
    g.fillStyle = ['#2f8f4a', '#1f7a3a', '#125128'][k];
    for (let i = 0; i < 26; i++) {
      g.beginPath();
      g.arc(rng.range(0, w), h * (0.52 + k * 0.035) + rng.range(-10, 10), h * rng.range(0.05, 0.1), 0, 7);
      g.fill();
    }
  }
  g.fillStyle = '#7a5a34';
  g.fillRect(0, h * 0.62, w, h);
  g.fillStyle = 'rgba(255,190,90,.55)';
  for (let i = 0; i < 34; i++) g.fillRect(w * 0.62 + rng.range(-1, 1) * w * 0.2, h * rng.range(0.64, 0.98), rng.range(20, 80), 4);
  g.fillStyle = '#fff6e6';
  g.beginPath();
  g.moveTo(w * 0.1, h * 0.72);
  g.lineTo(w * 0.52, h * 0.72);
  g.lineTo(w * 0.47, h * 0.8);
  g.lineTo(w * 0.14, h * 0.8);
  g.fill();
  g.fillRect(w * 0.16, h * 0.62, w * 0.28, h * 0.035);
  g.fillRect(w * 0.18, h * 0.555, w * 0.22, h * 0.03);
  g.fillStyle = '#1f7a3a';
  g.fillRect(w * 0.13, h * 0.775, w * 0.345, h * 0.014);
  g.fillStyle = '#c23a1c';
  for (let i = 0; i < 9; i++) g.fillRect(w * (0.17 + i * 0.031), h * 0.6, 4, h * 0.12);
  g.translate(w * 0.82, h * 0.34);
  g.rotate(-0.25);
  fan(g, 0, 0, h * 0.4, 9, [BLUE, '#ffc21c', '#12b3a6'], -Math.PI * 0.95, -Math.PI * 0.35);
  g.fillStyle = RED;
  g.beginPath();
  g.ellipse(0, h * 0.05, h * 0.07, h * 0.17, 0.2, 0, 7);
  g.fill();
  g.beginPath();
  g.arc(-h * 0.03, -h * 0.13, h * 0.062, 0, 7);
  g.fill();
  g.fillStyle = CREAM;
  g.beginPath();
  g.arc(-h * 0.055, -h * 0.14, h * 0.032, 0, 7);
  g.fill();
  g.fillStyle = INK;
  g.beginPath();
  g.arc(-h * 0.06, -h * 0.145, h * 0.011, 0, 7);
  g.fill();
  g.beginPath();
  g.moveTo(-h * 0.08, -h * 0.17);
  g.quadraticCurveTo(-h * 0.16, -h * 0.13, -h * 0.1, -h * 0.06);
  g.quadraticCurveTo(-h * 0.09, -h * 0.1, -h * 0.07, -h * 0.11);
  g.fill();
  g.restore();
}

function poster(g: G2, n: ArtName, bg: [string, string], t: Team | null, big: string | [string, string], small: string) {
  const [x, y, w, h] = R[n];
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, bg[0]);
  gr.addColorStop(1, bg[1]);
  g.fillStyle = gr;
  g.fillRect(x + 3, y + 3, w - 6, h - 6);
  if (t) medallion(g, x + w / 2, y + h * 0.42, h * 0.54, t);
  else {
    medallion(g, x + w * 0.36, y + h * 0.26, h * 0.38, 'garantido');
    medallion(g, x + w * 0.64, y + h * 0.56, h * 0.38, 'caprichoso');
  }
  g.fillStyle = CREAM;
  if (typeof big === 'string') fit(g, big, x + w / 2, y + h * 0.82, w * 0.86, h * 0.11);
  else big.forEach((s, i) => fit(g, s, x + w / 2, y + h * (0.755 + i * 0.083), w * 0.88, h * 0.083));
  g.fillStyle = GOLD;
  fit(g, small, x + w / 2, y + h * 0.92, w * 0.84, h * 0.065, TEXT);
}

function banner(g: G2, n: ArtName, t: Team, word: string) {
  const [x, y, w, h] = R[n];
  const red = t === 'garantido';
  g.fillStyle = red ? RED : BLUE;
  g.fillRect(x, y, w, h);
  g.fillStyle = red ? '#a30d13' : '#0a3a95';
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.moveTo(x, y + i * 72);
    g.lineTo(x + w / 2, y + i * 72 + 34);
    g.lineTo(x + w, y + i * 72);
    g.lineTo(x + w, y + i * 72 + 22);
    g.lineTo(x + w / 2, y + i * 72 + 56);
    g.lineTo(x, y + i * 72 + 22);
    g.fill();
  }
  g.fillStyle = CREAM;
  emblem(g, t, x + w / 2, y + 66, 84);
  g.fill();
  g.save();
  g.translate(x + w / 2, y + h * 0.6);
  g.rotate(-Math.PI / 2);
  fit(g, word, 0, 0, h * 0.68, 78);
  g.restore();
  g.fillStyle = GOLD;
  g.fillRect(x, y, w, 10);
  g.fillRect(x, y + h - 10, w, 10);
}

function drawAtlas(g: G2) {
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  g.fillStyle = '#fff';
  const led = (n: ArtName, s: string, t?: Team) => {
    const [x, y, w, h] = R[n];
    fit(g, s, x + w * (t ? 0.44 : 0.5), y + h / 2, w * (t ? 0.82 : 0.95), h * 0.86);
    if (t) {
      emblem(g, t, x + w * 0.92, y + h / 2, h * 0.7);
      g.fill();
    }
  };
  led('ledG', 'GARANTIDO', 'garantido');
  led('ledC', 'CAPRICHOSO', 'caprichoso');
  led('ledN', 'PARINTINS É TOADA!');
  for (const [n, t, word] of [['garantido', 'garantido', 'GARANTIDO'], ['caprichoso', 'caprichoso', 'CAPRICHOSO']] as [ArtName, Team, string][]) {
    const [x, y, w, h] = R[n];
    const red = t === 'garantido';
    g.fillStyle = red ? RED : BLUE;
    g.fillRect(x, y, w, h);
    g.fillStyle = red ? '#b01016' : '#0c43a8';
    for (let i = 0; i < 16; i++) {
      emblem(g, t, x + 32 + i * 64, y + (i % 2 ? h * 0.26 : h * 0.74), 54);
      g.fill();
    }
    g.fillStyle = GOLD;
    g.fillRect(x, y + 4, w, 9);
    g.fillRect(x, y + h - 13, w, 9);
    g.fillStyle = 'rgba(0,0,0,.35)';
    fit(g, word, x + w / 2 + 5, y + h / 2 + 6, w * 0.76, h * 0.72);
    g.fillStyle = CREAM;
    fit(g, word, x + w / 2, y + h / 2, w * 0.76, h * 0.72);
    for (const k of [0.06, 0.94]) {
      emblem(g, t, x + w * k, y + h / 2, h * 0.46);
      g.fill();
    }
  }
  {
    const [x, y, w, h] = R.festival;
    g.fillStyle = '#123c22';
    g.fillRect(x, y, w, h);
    meander(g, x, y, 256, h, '#123c22', GOLD, GOLD);
    meander(g, x + w - 256, y, 256, h, '#123c22', GOLD, GOLD);
    g.fillStyle = CREAM;
    fit(g, 'FESTIVAL FOLCLÓRICO DE PARINTINS', x + w / 2, y + h / 2, w - 600, h * 0.62);
  }
  meander(g, ...R.bandG, RED, CREAM, GOLD);
  meander(g, ...R.bandC, BLUE, CREAM, GOLD);
  mural(g, 'muralG', 'garantido');
  mural(g, 'muralC', 'caprichoso');
  riverMural(g);
  for (const [n, t] of [['faceG', 'garantido'], ['faceC', 'caprichoso']] as [ArtName, Team][]) {
    const [x, y, w, h] = R[n];
    medallion(g, x + w / 2, y + h * 0.52, h * 0.8, t);
  }
  {
    const [x, y, w, h] = R.faceN;
    medallion(g, x + w * 0.26, y + h * 0.52, h * 0.44, 'garantido');
    medallion(g, x + w * 0.74, y + h * 0.52, h * 0.44, 'caprichoso');
  }
  poster(g, 'posterA', ['#8f0c14', '#e2341d'], 'garantido', ['PORTAL DO', 'ENCANTAMENTO'], 'as toadas de 2026');
  poster(g, 'posterB', ['#0a2c78', '#1a86d8'], 'caprichoso', ['BRINQUEDO QUE', 'CANTA SEU CHÃO'], 'as toadas de 2026');
  poster(g, 'posterC', ['#1f7a3a', '#0c3f22'], null, 'DUELO DE BOIS', 'três noites de junho');
  poster(g, 'posterD', ['#c2560e', '#7a1650'], null, 'TOADA NO CAIS', 'traga o seu leque!');
  banner(g, 'bannerG', 'garantido', 'GARANTIDO');
  banner(g, 'bannerC', 'caprichoso', 'CAPRICHOSO');
  {
    const [x, y, w, h] = R.seal;
    const cx = x + w / 2, cy = y + h / 2;
    g.fillStyle = '#5a1408';
    g.fillRect(x, y, w, h);
    for (const [r, c] of [[0.49, GOLD], [0.45, '#123c22'], [0.36, CREAM]] as [number, string][]) {
      g.fillStyle = c;
      g.beginPath();
      g.arc(cx, cy, h * r, 0, 7);
      g.fill();
    }
    heart(g, cx - 40, cy, 78);
    g.fillStyle = RED;
    g.fill();
    star(g, cx + 42, cy, 84);
    g.fillStyle = BLUE;
    g.fill();
    g.fillStyle = GOLD;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      g.beginPath();
      g.arc(cx + Math.cos(a) * h * 0.405, cy + Math.sin(a) * h * 0.405, 5, 0, 7);
      g.fill();
    }
  }
  sign(g, 'entrada', 'ENTRADA', '#1f7a3a', CREAM);
  sign(g, 'saida', 'SAÍDA', '#123c22', GOLD);
  sign(g, 'bilheteria', 'BILHETERIA', GOLD, '#5a1010');
  sign(g, 'camarote', 'CAMAROTES', '#241a10', GOLD);
  sign(g, 'lanche', LABELS.lanche, '#ffb52e', '#7a1010');
  sign(g, 'tacaca', LABELS.tacaca, '#fff2d0', '#1f7a3a');
  sign(g, 'acai', LABELS.acai, '#5b1a63', CREAM);
  sign(g, 'guarana', LABELS.guarana, '#c4161c', CREAM);
  sign(g, 'kikao', LABELS.kikao, '#d7141a', '#ffe08a');
  sign(g, 'cafe', LABELS.cafe, '#6b3f1f', CREAM);
  sign(g, 'artesanato', LABELS.artesanato, '#0c7f74', CREAM);
  sign(g, 'agua', LABELS.agua, '#e9ffe6', '#1f7a3a');
  for (const team of ['garantido', 'caprichoso'] as const) {
    const ink = team === 'garantido' ? RED : BLUE;
    for (const [brand, n] of Object.entries(ARENA_ADS[team])) {
      if (brand === 'boi') {
        sign(g, n, team.toUpperCase(), ink, WHITE, { icon: team });
        continue;
      }
      const color = brand === 'agua' || brand === 'tacaca' || brand === 'artesanato' ? GREEN : ink;
      const reverse = brand === 'lanche' || brand === 'cafe' || brand === 'agua';
      sign(g, n, LABELS[brand as keyof typeof LABELS], reverse ? WHITE : color, reverse ? color : WHITE);
    }
  }
  sign(g, 'curralG', 'CIDADE GARANTIDO', RED, CREAM, { edge: GOLD, icon: 'garantido', sub: 'Curral Lindolfo Monteverde' });
  sign(g, 'curralC', 'CURRAL ZECA XIBELÃO', BLUE, CREAM, { edge: GOLD, icon: 'caprichoso', sub: 'Boi Caprichoso' });
  sign(g, 'galpaoG', 'GALPÃO DE ARTES', '#7c0d14', CREAM, { edge: GOLD, icon: 'garantido', sub: 'Cidade Garantido' });
  sign(g, 'galpaoC', 'GALPÃO MESTRE JAIR MENDES', '#0a2c78', CREAM, { edge: GOLD, icon: 'caprichoso', sub: 'Central de Alegorias do Caprichoso' });
  sign(g, 'cuidado', 'CUIDADO: ALEGORIA SAINDO', '#ffc21c', INK, { font: TEXT, size: 0.62 });
  sign(g, 'toadaG', 'PORTAL DO ENCANTAMENTO', '#fff6e6', '#8f0c14', { sub: 'ensaio da Batucada, toda sexta às 20h' });
  sign(g, 'toadaC', 'BRINQUEDO QUE CANTA SEU CHÃO', '#fff6e6', '#0a2c78', { sub: 'ensaio da Marujada de Guerra, todo sábado às 20h' });
  sign(g, 'silencio', 'SEGREDO! NÃO ESPIE A ALEGORIA', '#1b1e28', '#ffd86a', { font: TEXT, size: 0.6 });
}

function canvasTexture(w: number, h: number, draw: (g: G2) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  // Repaint once if the display font arrives after the world was built.
  if (document.fonts && !document.fonts.check(`20px Bungee`)) {
    void document.fonts.load(`20px Bungee`).then((f) => {
      if (!f.length) return;
      g.clearRect(0, 0, w, h);
      draw(g);
      t.needsUpdate = true;
      releaseCanvas(t);
    });
  } else releaseCanvas(t);
  return t;
}

let atlas: THREE.CanvasTexture | null = null;
export const artAtlas = () => (atlas ??= canvasTexture(S, S, drawAtlas));

/** Metres covered by the floor painting, in arena space: x -34..34, z -46..44.67. Canvas right is west, up is south. */
export const FLOOR_ART = { hx: 34, z0: -46, z1: 44.67, cz: -4 };

export function floorArt(outline: [number, number][]): THREE.CanvasTexture {
  const W = 1536, H = 2048;
  const k = W / (FLOOR_ART.hx * 2);
  return canvasTexture(W, H, (g) => {
    g.save();
    g.scale(k, k);
    const X = (x: number) => FLOOR_ART.hx - x, Y = (z: number) => FLOOR_ART.z1 - z;
    const cx = X(0), cy = Y(FLOOR_ART.cz);
    const oval = (grow: number) => {
      g.beginPath();
      for (const [x, z] of outline) {
        const l = Math.hypot(x, z) || 1;
        g.lineTo(X(x + (x / l) * grow), Y(z + (z / l) * grow));
      }
      g.closePath();
    };
    g.save();
    oval(0);
    g.clip();
    for (const [side, base, ray] of [[1, 'rgba(196,30,28,.82)', 'rgba(228,64,40,.8)'], [-1, 'rgba(18,74,180,.82)', 'rgba(36,112,222,.8)']] as [number, string, string][]) {
      g.fillStyle = base;
      g.fillRect(side > 0 ? cx : 0, 0, FLOOR_ART.hx, 100);
      g.fillStyle = ray;
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + side * ((i + 0.25) / 9) * Math.PI, b = a + (side * Math.PI) / 18;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * 80, cy + Math.sin(a) * 80);
        g.lineTo(cx + Math.cos(b) * 80, cy + Math.sin(b) * 80);
        g.fill();
      }
    }
    g.restore();
    g.lineWidth = 2.2;
    g.strokeStyle = CREAM;
    oval(-1.1);
    g.stroke();
    g.lineWidth = 0.5;
    g.strokeStyle = GOLD;
    oval(-2.7);
    g.stroke();
    // Bunting triangles inside the border.
    let acc = 0;
    for (let i = 0; i < outline.length; i++) {
      const [ax, az] = outline[i], [bx, bz] = outline[(i + 1) % outline.length];
      const l = Math.hypot(bx - ax, bz - az);
      for (let s = (1.6 - (acc % 1.6)) % 1.6; s < l; s += 1.6) {
        const x = ax + ((bx - ax) * s) / l, z = az + ((bz - az) * s) / l;
        const r = Math.hypot(x, z) || 1;
        const nx = -x / r, nz = -z / r;
        g.fillStyle = x < 0 ? RED : BLUE;
        g.beginPath();
        g.moveTo(X(x - nz * 0.7 + nx * 0.2), Y(z + nx * 0.7 + nz * 0.2));
        g.lineTo(X(x + nz * 0.7 + nx * 0.2), Y(z - nx * 0.7 + nz * 0.2));
        g.lineTo(X(x + nx * 1.9), Y(z + nz * 1.9));
        g.fill();
      }
      acc += l;
    }
    const disc = (r: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(cx, cy, r, 0, 7);
      g.fill();
    };
    disc(19.2, GOLD);
    disc(18.7, INK);
    // Stepped Marajoara teeth around the centre.
    for (let i = 0; i < 48; i++) {
      g.save();
      g.translate(cx, cy);
      g.rotate((i / 48) * Math.PI * 2);
      g.fillStyle = i % 2 ? CREAM : GOLD;
      g.fillRect(15.9, -0.95, 0.75, 1.9);
      g.fillRect(16.65, -0.62, 0.75, 1.24);
      g.fillRect(17.4, -0.3, 0.75, 0.6);
      g.restore();
    }
    disc(15.8, GOLD);
    for (const [side, c, c2] of [[1, '#c80f16', '#e4322a'], [-1, '#0c45b4', '#2466da']] as [number, string, string][]) {
      g.save();
      g.beginPath();
      g.arc(cx, cy, 15.3, -Math.PI / 2, Math.PI / 2, side < 0);
      g.closePath();
      g.clip();
      g.fillStyle = c;
      g.fillRect(0, 0, 90, 120);
      g.strokeStyle = c2;
      g.lineWidth = 0.55;
      for (let r = 2; r < 16; r += 1.7) {
        g.beginPath();
        g.arc(cx + side * 7.2, cy, r, 0, 7);
        g.stroke();
      }
      g.restore();
    }
    g.fillStyle = 'rgba(0,0,0,.25)';
    heart(g, cx + 7.3 + 0.3, cy + 0.5, 9.6);
    g.fill();
    star(g, cx - 7.3 + 0.3, cy + 0.5, 10);
    g.fill();
    g.fillStyle = CREAM;
    heart(g, cx + 7.3, cy, 9.6);
    g.fill();
    star(g, cx - 7.3, cy, 10);
    g.fill();
    g.fillStyle = '#d7141a';
    heart(g, cx + 7.3, cy, 7.4);
    g.fill();
    g.fillStyle = '#0f4fc4';
    star(g, cx - 7.3, cy, 7);
    g.fill();
    g.fillStyle = GOLD;
    g.fillRect(cx - 0.22, cy - 15.3, 0.44, 30.6);
    for (const [side, word] of [[1, 'GARANTIDO'], [-1, 'CAPRICHOSO']] as [number, string][]) {
      g.save();
      g.translate(cx + side * 24.6, cy);
      g.rotate((side * Math.PI) / 2);
      g.fillStyle = CREAM;
      fit(g, word, 0, 0, 30, 4.4);
      g.restore();
    }
    g.fillStyle = CREAM;
    fit(g, 'PARINTINS', cx, cy + 24.6, 26, 3.8);
    g.restore();
    // Wear: tyre scuffs and faded patches.
    const rng = new Rng(21);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(0,0,0,${rng.range(0.03, 0.16)})`;
      g.save();
      g.translate(rng.range(0, W), rng.range(0, H));
      g.rotate(rng.range(0, 3.14));
      g.beginPath();
      g.ellipse(0, 0, rng.range(2, 46), rng.range(1, 7), 0, 0, 7);
      g.fill();
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';
  });
}
