/** All lettering on the streets lives in one canvas atlas; boards are plain quads batched per chunk. */
import * as THREE from 'three';
import type { Batcher } from '../../gfx/batcher';
import { releaseCanvas } from '../../gfx/canvas';
import { Rng } from '../../core/rng';
import { ChunkSet, rgb } from './meshbuf';

const SIZE = 2048;
const HEAD = "'Bungee', sans-serif";
const TEXT = "'Baloo 2 Variable', 'Baloo 2', sans-serif";
type G2 = CanvasRenderingContext2D;
type Draw = (g: G2, w: number, h: number) => void;

const RED = '#d0151c', BLUE = '#1250c4', GOLD = '#ffc21c', CREAM = '#fff4e0', INK = '#231a18';

function fit(g: G2, text: string, font: (px: number) => string, maxW: number, px: number) {
  g.font = font(px);
  const w = g.measureText(text).width;
  if (w > maxW) g.font = font(Math.floor((px * maxW) / w));
}

function label(g: G2, text: string, x: number, y: number, maxW: number, px: number, color: string, face = HEAD, weight = '') {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fit(g, text, (p) => `${weight} ${p}px ${face}`, maxW, px);
  g.fillStyle = color;
  g.fillText(text, x, y + px * 0.05);
}

function heart(g: G2, x: number, y: number, s: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y + s * 0.45);
  g.bezierCurveTo(x - s * 0.75, y - s * 0.05, x - s * 0.45, y - s * 0.6, x, y - s * 0.2);
  g.bezierCurveTo(x + s * 0.45, y - s * 0.6, x + s * 0.75, y - s * 0.05, x, y + s * 0.45);
  g.fill();
}

function star(g: G2, x: number, y: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, k = i % 2 ? r * 0.42 : r;
    g.lineTo(x + Math.sin(a) * k, y - Math.cos(a) * k);
  }
  g.fill();
}

/** Uneven brush edges and grime so nothing looks freshly printed. */
function wear(g: G2, w: number, h: number, seed: number) {
  const r = new Rng(seed);
  for (let i = 0; i < (w * h) / 1800; i++) {
    g.fillStyle = r.chance(0.5) ? 'rgba(60,40,25,.07)' : 'rgba(255,255,255,.06)';
    g.fillRect(r.range(0, w), r.range(0, h), r.range(2, w * 0.12), r.range(1, 4));
  }
}

const POSTERS: [string, string, string, string, string][] = [
  ['VENDE-SE', 'CHOPP DE CUPUAÇU', 'bata palma', '#fff2b8', RED],
  ['CONSERTA-SE', 'motor de rabeta', 'falar com Bodó', '#e8f1ff', BLUE],
  ['ALUGA-SE', 'QUARTO P/ O FESTIVAL', 'com rede!', '#ffffff', '#1f7a3a'],
  ['PROCURA-SE', 'PAPAGAIO LOURO', 'canta toada', '#ffe9d0', '#7a2a10'],
  ['GRANDE BINGO', '1º prêmio: um boi', 'sábado, 19h', '#ffd43a', RED],
  ['AULA DE', 'MARUJADA', 'traga seu tambor', '#dbe8ff', BLUE],
  ['ENSAIO', 'DA BATUCADA', 'hoje na Baixa', '#ffe0dc', RED],
  ['FRETE DE', 'MOTOCAR', 'leva até geladeira', '#eaffd8', '#2a5a1c'],
];

const FOODS = ['PIPOCA', 'TACACÁ', 'CHURRASQUINHO', 'X-CABOQUINHO', 'MILHO VERDE', 'GUARANÁ', 'ÁGUA DE COCO', 'PEIXE FRITO', 'BANANA FRITA', 'BANCA DO TOURO', 'BOMBOM DE CUPUAÇU', 'SORVETE'] as const;
export type Food = (typeof FOODS)[number];

export class Signs {
  private rects = new Map<string, [number, number, number, number]>();
  private x = 0;
  private y = 0;
  private row = 0;
  private g: G2 | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private boards = new ChunkSet(144);

  constructor(streets: string[]) {
    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = this.canvas.height = SIZE;
      this.g = this.canvas.getContext('2d');
    }
    this.paint(streets);
  }

  private cell(key: string, w: number, h: number, draw: Draw) {
    if (this.x + w > SIZE) {
      this.x = 0;
      this.y += this.row;
      this.row = 0;
    }
    if (this.g) {
      const g = this.g;
      g.save();
      g.translate(this.x, this.y);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      draw(g, w, h);
      g.restore();
    }
    const p = 1.5;
    this.rects.set(key, [(this.x + p) / SIZE, 1 - (this.y + h - p) / SIZE, (this.x + w - p) / SIZE, 1 - (this.y + p) / SIZE]);
    this.x += w;
    this.row = Math.max(this.row, h);
  }

  private paint(streets: string[]) {
    for (const s of streets) this.cell(`st:${s}`, 256, 64, (g, w, h) => {
      g.fillStyle = '#0d3f94';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#f4f6fa';
      g.lineWidth = 3;
      g.strokeRect(5, 5, w - 10, h - 10);
      label(g, s, w / 2, h / 2 + 1, w - 26, 34, '#f8fbff', TEXT, '700');
    });
    FOODS.forEach((f, i) => this.cell(`fd:${f}`, 384, 96, (g, w, h) => {
      const [bg, fg, sh] = [[RED, CREAM, '#6e080c'], ['#ffcf33', '#a3141a', '#fff'], [BLUE, '#fff', '#08235c'], ['#1f7a3a', '#ffe07a', '#0c3a1a'], ['#fff3dc', RED, '#f0b27a']][i % 5];
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      for (let k = 0; k < 24; k++) { g.beginPath(); g.arc(8 + k * 16, 5, 5, 0, 7); g.arc(8 + k * 16, h - 5, 5, 0, 7); g.fill(); }
      label(g, f, w / 2 + 3, h / 2 + 4, w - 34, 54, sh);
      label(g, f, w / 2, h / 2, w - 34, 54, fg);
      wear(g, w, h, i + 5);
    }));
    const banner = (key: string, text: string, bg: string, fg: string, team: number) => this.cell(`bn:${key}`, 1024, 128, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      if (team === 0) { g.fillStyle = BLUE; g.fillRect(w / 2, 0, w / 2, h); }
      g.fillStyle = GOLD;
      g.fillRect(0, 7, w, 5);
      g.fillRect(0, h - 12, w, 5);
      if (team <= 0) { heart(g, 66, 64, 76, CREAM); heart(g, 66, 64, 50, RED); } else star(g, 66, 66, 42, '#fff');
      if (team >= 0) { star(g, w - 66, 66, 44, '#fff'); star(g, w - 66, 66, 26, BLUE); } else heart(g, w - 66, 64, 70, CREAM);
      label(g, text, w / 2, h / 2 + 2, w - 270, 66, fg);
    });
    banner('welcome', 'BEM-VINDOS AO FESTIVAL DE PARINTINS', RED, CREAM, 0);
    banner('one', 'UMA ILHA, DOIS BOIS, UM SÓ CORAÇÃO', RED, CREAM, 0);
    banner('red', 'AQUI É BAIXA! GARANTIDO CAMPEÃO', RED, CREAM, -1);
    banner('blue', 'NAÇÃO AZUL E BRANCA: DÁ-LHE CAPRICHOSO', BLUE, '#fff', 1);
    banner('arena', 'BUMBÓDROMO  ▼  SIGA A TOADA', RED, GOLD, 0);
    banner('contrario', 'O CONTRÁRIO QUE LUTE!', BLUE, '#fff', 1);
    POSTERS.forEach(([a, b, c, bg, fg], i) => this.cell(`ps:${i}`, 192, 256, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      g.fillRect(0, 0, w, 62);
      label(g, a, w / 2, 33, w - 18, 34, bg);
      label(g, b, w / 2, 112, w - 16, 42, fg, TEXT, '800');
      label(g, c, w / 2, 164, w - 20, 27, INK, TEXT, '600');
      if (i % 3 === 0) heart(g, w / 2, 214, 42, RED);
      else if (i % 3 === 1) star(g, w / 2, 214, 24, BLUE);
      else label(g, '(92) 9-BOI-BUMBÁ', w / 2, 216, w - 16, 26, fg, TEXT, '800');
      wear(g, w, h, i + 40);
    }));
    this.cell('pare', 256, 256, (g, w, h) => {
      g.fillStyle = '#c5161d';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#fff';
      g.lineWidth = 10;
      g.beginPath();
      for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; g.lineTo(w / 2 + Math.cos(a) * 119, h / 2 + Math.sin(a) * 119); }
      g.closePath();
      g.stroke();
      label(g, 'PARE', w / 2, h / 2 + 3, 190, 84, '#fff');
    });
    this.cell('bump', 192, 192, (g, w, h) => {
      g.fillStyle = '#f7b51b';
      g.fillRect(0, 0, w, h);
      g.fillStyle = INK;
      g.beginPath();
      g.moveTo(46, 118);
      g.quadraticCurveTo(w / 2, 52, w - 46, 118);
      g.fill();
      g.fillRect(34, 116, w - 68, 10);
    });
    this.cell('bus', 192, 192, (g, w, h) => {
      g.fillStyle = '#0d3f94';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.fillRect(36, 40, 120, 78);
      g.fillStyle = '#0d3f94';
      for (let i = 0; i < 3; i++) g.fillRect(46 + i * 35, 52, 28, 30);
      g.fillStyle = '#fff';
      for (const x of [66, 126]) { g.beginPath(); g.arc(x, 122, 14, 0, 7); g.fill(); }
      label(g, 'PARADA', w / 2, 164, w - 20, 34, '#fff');
    });
    // Two shelter posters.
    this.cell('ad:festival', 256, 352, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, RED); gr.addColorStop(0.49, RED); gr.addColorStop(0.51, BLUE); gr.addColorStop(1, BLUE);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,194,28,.35)';
      for (let i = 0; i < 18; i += 2) { g.beginPath(); g.moveTo(w / 2, 190); g.arc(w / 2, 190, 300, (i / 18) * 6.283, ((i + 1) / 18) * 6.283); g.fill(); }
      heart(g, 74, 180, 96, CREAM); heart(g, 74, 180, 64, RED);
      star(g, 184, 182, 54, '#fff'); star(g, 184, 182, 32, BLUE);
      label(g, 'FESTIVAL', w / 2, 52, w - 24, 48, GOLD);
      label(g, 'FOLCLÓRICO', w / 2, 92, w - 24, 34, '#fff');
      label(g, 'ÚLTIMO FIM DE', w / 2, 282, w - 24, 28, '#fff', TEXT, '800');
      label(g, 'SEMANA DE JUNHO', w / 2, 314, w - 24, 28, '#fff', TEXT, '800');
    });
    this.cell('ad:guarana', 256, 352, (g, w, h) => {
      g.fillStyle = '#0f6b3c';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffd23a';
      g.beginPath(); g.arc(w / 2, 178, 92, 0, 7); g.fill();
      g.fillStyle = RED;
      for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w / 2 + Math.cos(i * 2.1) * 44, 178 + Math.sin(i * 1.7) * 44, 22, 0, 7); g.fill(); }
      g.fillStyle = '#1a0f0c';
      for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w / 2 + Math.cos(i * 2.1) * 44, 178 + Math.sin(i * 1.7) * 44, 9, 0, 7); g.fill(); }
      label(g, 'GUARANÁ', w / 2, 44, w - 20, 48, '#fff');
      label(g, 'TUPINAMBARANA', w / 2, 82, w - 24, 30, GOLD);
      label(g, 'o olho da floresta', w / 2, 306, w - 24, 30, '#fff', TEXT, '700');
    });
    this.cell('covers', 512, 352, (g, w, h) => {
      g.fillStyle = '#3a2c22';
      g.fillRect(0, 0, w, h);
      const r = new Rng(9);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) {
        const x = 6 + i * 56, y = 6 + j * 87;
        g.fillStyle = r.pick([RED, BLUE, '#f2b21b', '#fff5e4', '#1f7a3a', '#c94f9a', '#3aa6c9', '#f0673a']);
        g.fillRect(x, y, 50, 76);
        g.fillStyle = 'rgba(255,255,255,.9)';
        g.fillRect(x + 5, y + 6, 40, 11);
        g.fillStyle = r.pick(['#5a3420', '#c98a5a', '#222', '#7a4a2c']);
        g.beginPath(); g.arc(x + 25, y + 44, 13, 0, 7); g.fill();
        g.fillStyle = 'rgba(0,0,0,.55)';
        g.fillRect(x + 6, y + 62, r.range(20, 38), 3);
        g.fillRect(x + 6, y + 68, r.range(14, 34), 3);
      }
    });
    const menu = (key: string, title: string, items: [string, string][]) => this.cell(`mn:${key}`, 256, 320, (g, w, h) => {
      g.fillStyle = '#5b3a20';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#1f2c26';
      g.fillRect(12, 12, w - 24, h - 24);
      label(g, title, w / 2, 46, w - 48, 34, GOLD);
      items.forEach(([a, b], i) => {
        const y = 92 + i * 41;
        g.textBaseline = 'middle';
        g.font = `600 27px ${TEXT}`;
        g.fillStyle = '#f5f0e2';
        g.textAlign = 'left';
        g.fillText(a, 26, y);
        g.textAlign = 'right';
        g.fillText(b, w - 26, y);
      });
    });
    menu('fish', 'CARDÁPIO', [['Tambaqui', '25'], ['Jaraqui frito', '15'], ['Pirarucu', '28'], ['Bodó assado', '18'], ['Farinha', 'grátis']]);
    menu('snack', 'LANCHES', [['X-caboquinho', '10'], ['Tapioca', '6'], ['Pastel', '7'], ['Suco taperebá', '5'], ['Fiado', 'só amanhã']]);
    menu('coco', 'GELADINHO', [['Coco verde', '6'], ['Guaraná', '5'], ['Açaí 500 ml', '14'], ['Cupuaçu', '8'], ['Água', '3']]);
  }

  has(key: string) {
    return this.rects.has(key);
  }

  /** Board centred at (x, y, z) in the batcher's current frame, facing local +z turned by rotY. */
  board(b: Batcher, key: string, x: number, y: number, z: number, w: number, h: number, o: { rotY?: number; both?: boolean; tilt?: number; color?: number } = {}) {
    const r = this.rects.get(key);
    if (!r) throw new Error(`No sign ${key}`);
    b.push(x, y, z, o.rotY ?? 0, o.tilt ?? 0);
    const tint = rgb(o.color ?? 0xffffff);
    const c = b.world(0, 0, 0);
    const buf = this.boards.at('sign', c.x, c.z);
    for (const s of o.both ? [1, -1] : [1]) {
      const n = b.world(0, 0, s).sub(c);
      const p = (u: number, v: number, tu: number, tv: number) => {
        const q = b.world((u * s * w) / 2, (v * h) / 2, s * 0.006);
        return buf.v(q.x, q.y, q.z, n.x, n.y, n.z, tu, tv, tint);
      };
      const i = p(-1, -1, r[0], r[1]);
      p(1, -1, r[2], r[1]);
      p(1, 1, r[2], r[3]);
      p(-1, 1, r[0], r[3]);
      buf.q(i, i + 1, i + 2, i + 3);
    }
    b.pop();
  }

  build(): THREE.Mesh[] {
    let map: THREE.CanvasTexture | null = null;
    if (this.canvas) {
      map = new THREE.CanvasTexture(this.canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      releaseCanvas(map);
    }
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true });
    m.name = 'streetSigns';
    return this.boards.build(() => m, { receive: true });
  }
}

export const POSTER_COUNT = POSTERS.length;
