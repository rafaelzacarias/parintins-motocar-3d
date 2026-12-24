/**
 * The painted side of the city: one canvas atlas holding shop signs, murals, cloth banners and shop interiors,
 * plus the single material that draws all of it (signs glow at night).
 */
import * as THREE from 'three';
import type { Quality } from '../../core/contracts';
import { Rng } from '../../core/rng';
import { releaseCanvas } from '../../gfx/canvas';
import { G } from '../../gfx/globals';
import { disc, type G2, heartPath, icon, type IconName, starPath } from './icons';
import { SHOPS } from '../shops';
import { BAND_PAINTERS, MURAL_PAINTERS, SHELF_PAINTERS } from './murals';

export interface Cell {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** width / height */
  aspect: number;
}

export type Goods =
  | 'none' | 'grocery' | 'fruit' | 'bar' | 'hammock' | 'fishing' | 'clothes' | 'tyre' | 'hardware' | 'appliance' | 'sacks' | 'water' | 'furniture' | 'plants' | 'bike' | 'banana' | 'basin' | 'cooler' | 'fryer' | 'drinks';

export interface Sign {
  cell: Cell;
  /** Square crop around the pictogram, for blade signs. */
  badge: Cell;
  goods: Goods;
  /** Index into SHELVES for open fronts. */
  shelf: number;
  /** Board colour, reused on awnings and shutters. */
  bg: number;
  accent: number;
}

const SIZE = 2048;
const ROWS = 15;
const RH = 96;
/** The boards of the named shops go below everything else, so the atlas grows with them. */
const Y_NAMED = SIZE;
const HEIGHT = Y_NAMED + Math.ceil(SHOPS.length / 2) * RH;

function cell(x: number, y: number, w: number, h: number, pad = 2): Cell {
  return { u0: (x + pad) / SIZE, v0: 1 - (y + h - pad) / HEIGHT, u1: (x + w - pad) / SIZE, v1: 1 - (y + pad) / HEIGHT, aspect: (w - pad * 2) / (h - pad * 2) };
}

export type SignDef = [pre: string, name: string, tag: string, icon: IconName, goods: Goods, shelf: number, bg: string, fg: string, shadow: string, accent: string, style: number];

const WIDE: SignDef[] = [
  ['DROGARIA', 'CURA TUDO', 'até dor de cotovelo', 'cross', 'none', 1, '#fbfaf2', '#0f8a45', '#a9dcb9', '#0f8a45', 0],
  ['MERCADINHO', 'DEUS É MAIS', 'secos, molhados e fofoca fresca', 'basket', 'grocery', 0, '#ffcf24', '#d01c1c', '#8a1010', '#d01c1c', 1],
  ['AÇAITERIA', 'ROXO DE RAIVA', 'com farinha, do jeito certo', 'bowl', 'fruit', 0, '#5b1a72', '#ffffff', '#2b0938', '#a8e04a', 0],
  ['PANIFICADORA', 'PÃO NOSSO', 'de cada dia, desde as 5 h', 'bread', 'none', 0, '#fff0cf', '#8a4316', '#e8b878', '#c8641c', 2],
  ['LAN HOUSE', 'CONEXÃO LENTA', '1 hora: R$ 2,00  carregando...', 'pc', 'none', 3, '#14264f', '#5ff0e0', '#0a5f78', '#ffcf24', 3],
  ['BARBEARIA', 'CORTE NA RÉGUA', 'degradê, barba e resenha', 'scissors', 'none', 3, '#1b1b20', '#ffffff', '#d01c1c', '#d01c1c', 0],
  ['BAR DO', 'PEIXE FRITO', 'gelada e sem espinha', 'fish', 'bar', 0, '#1560b8', '#ffe14a', '#0a2f63', '#ffffff', 1],
  ['PESCA & ANZOL', 'DO TUCUNA', 'aqui toda história aumenta', 'hook', 'fishing', 3, '#17683a', '#fff3c4', '#0a3a1e', '#ffb11f', 2],
  ['ASSISTÊNCIA TÉCNICA', 'JEITINHO', 'não tem conserto? a gente inventa', 'wrench', 'appliance', 3, '#ff8a1c', '#14264f', '#ffd08a', '#14264f', 0],
  ['KIKÃO DA', 'MADRUGADA', 'o último a dormir', 'hotdog', 'bar', 0, '#c8171c', '#ffe14a', '#5c0a0c', '#ffffff', 3],
  ['CASA DA', 'FARINHA DO UARINI', 'ova, seca e d’água', 'sack', 'sacks', 0, '#f6d873', '#6b3a12', '#fff3cc', '#c8641c', 0],
  ['PAPELARIA', 'LÁPIS SEM PONTA', 'cópia, cola e paciência', 'pencil', 'none', 1, '#bfe6f5', '#1450a8', '#ffffff', '#ff7a1c', 1],
  ['AÇOUGUE DO SEU BIÉ', 'SÓ CARNE DO CONTRÁRIO', 'corte na hora', 'steak', 'none', 1, '#ffffff', '#c8171c', '#f2b8b4', '#c8171c', 0],
  ['ÓTICA', 'ENXERGA LONGE', 'leia esta placa e ganhe desconto', 'glasses', 'none', 1, '#0f8f94', '#ffffff', '#064f55', '#ffe14a', 2],
  ['BORRACHARIA', 'FURA E COLA', 'pneu careca é com a gente', 'tyre', 'tyre', 3, '#ffd21c', '#17171a', '#c98a00', '#17171a', 0],
  ['SORVETERIA', 'DERRETE JÁ', 'cupuaçu, tucumã e correria', 'icecream', 'none', 1, '#ffb7cf', '#1b57b5', '#ffffff', '#e23a72', 2],
  ['CASA DO', 'VENTILADOR', '40 graus à sombra', 'fan', 'appliance', 3, '#e9f6ff', '#0c6fc0', '#9fd2f2', '#ff5a1c', 3],
  ['FRUTARIA', 'TUCUMÃ MADURO', 'direto do barco', 'fruit', 'fruit', 0, '#2f9440', '#fff6d8', '#12491d', '#ff9a1c', 1],
  ['TACACÁ & TUCUPI', 'DA VOVÓ', 'treme a boca, aquece a alma', 'pot', 'bar', 0, '#f9ecd0', '#b3231b', '#f0b45c', '#1f7a3a', 2],
  ['MATERIAL DE CONSTRUÇÃO', 'PUXADINHO', 'sua obra nunca acaba', 'bricks', 'hardware', 3, '#d8521c', '#ffffff', '#6d2206', '#ffd21c', 0],
  ['ELETRÔNICA', 'FAÍSCA', 'som, TV e curto-circuito', 'bolt', 'appliance', 3, '#22252e', '#ffe14a', '#c8641c', '#ffe14a', 3],
  ['FERRAGENS', 'PARAFUSO SOLTO', 'temos de tudo, menos o que você quer', 'nut', 'hardware', 3, '#2b4f7e', '#ffffff', '#14263f', '#ff9a1c', 0],
  ['ACADEMIA', 'MUQUE DE JACARÉ', 'primeira aula: fuja', 'dumbbell', 'none', 3, '#17171a', '#7dea3c', '#1f5a10', '#7dea3c', 1],
  ['PET SHOP', 'ONÇA MANSA', 'banho, tosa e coragem', 'paw', 'sacks', 1, '#ffb43c', '#5a2a0c', '#ffe3ae', '#5a2a0c', 2],
  ['AUTOESCOLA', 'FREIO DE MÃO', 'baliza sem trauma', 'wheel', 'bike', 1, '#ffffff', '#1450a8', '#ffcf24', '#1450a8', 0],
  ['FANTASIAS', 'PENA & BRILHO', 'plumas, paetês e promessas', 'feather', 'clothes', 2, '#d61f7a', '#ffe14a', '#6d0a3c', '#28c4c0', 2],
  ['MÓVEIS', 'CUPIM ZERO', 'madeira que dura até o mês que vem', 'chair', 'furniture', 3, '#8a4b1e', '#fff0cf', '#3d1d08', '#ffc21c', 0],
  ['BRECHÓ', 'QUASE NOVO', 'só foi do primo, do tio e do avô', 'shirt', 'clothes', 2, '#a9dfc4', '#7a1f5c', '#ffffff', '#e2553c', 1],
  ['RESTAURANTE', 'TAMBAQUI NA BRASA', 'peça a banda', 'fish', 'plants', 0, '#a3271a', '#fff0cf', '#4c0d06', '#ffb11f', 3],
  ['PASTELARIA', 'VENTO PURO', 'recheio sob consulta', 'pastel', 'bar', 0, '#fff7e0', '#e2471c', '#ffcf7a', '#1f8a4a', 0],
];

const MEDIUM: SignDef[] = [
  ['', 'MODA BOI', 'vermelho, azul e fiado', 'shirt', 'clothes', 2, '#ffffff', '#c8171c', '#1450a8', '#1450a8', 0],
  ['', 'REDE & CIA', 'balançou, dormiu', 'hammock', 'hammock', 2, '#ffc21c', '#a3271a', '#fff3c4', '#1f7a3a', 2],
  ['SALÃO DA', 'NEIDE', 'unha, escova e fofoca', 'comb', 'none', 1, '#f7a8cc', '#7a1f8a', '#ffffff', '#7a1f8a', 2],
  ['OFICINA DO', 'BODÓ', 'faz barulho? traz aqui', 'wrench', 'tyre', 3, '#22252e', '#ffb11f', '#7a3a00', '#ffb11f', 0],
  ['LANCHE', 'X-CABOQUINHO', 'tucumã com queijo coalho', 'cup', 'bar', 0, '#f2741c', '#fff6d8', '#6d2206', '#ffe14a', 1],
  ['TAPIOCARIA', 'GOMA BOA', 'recheada até a tampa', 'pot', 'bar', 0, '#fdf6e6', '#1f7a3a', '#bfe0a8', '#e2471c', 2],
  ['ÁGUA & GELO', 'DO BOTO', 'entrega de motocar', 'drop', 'water', 1, '#1f8fd8', '#ffffff', '#0a3f73', '#ffe14a', 1],
  ['SAPATARIA', 'PÉ DE BOTO', 'do 34 ao 44, um pé só', 'shoe', 'none', 1, '#f3d9a2', '#6d2a12', '#ffffff', '#c8171c', 0],
  ['DENTISTA', 'SORRISO LARGO', 'abre a boca e fecha a conta', 'tooth', 'none', 1, '#d9f3f1', '#0f7a86', '#ffffff', '#ff7a8a', 1],
  ['COLCHÕES', 'SONO PESADO', 'silêncio, por favor', 'moon', 'furniture', 1, '#2c2f78', '#ffe9a0', '#12133a', '#8fb4ff', 2],
  ['FOTO', 'OLHA O BOTO', '3x4, batizado e boi', 'camera', 'none', 1, '#ffe14a', '#1b1b20', '#ffffff', '#c8171c', 0],
];

/** Cloth banners stretched over facades: garantido, caprichoso, then neutral ones. */
const FAIXA_DEFS: [text: string, icon: IconName, bg: string, fg: string, accent: string][] = [
  ['VERMELHO A VIDA TODA', 'heart', '#d7141a', '#ffffff', '#ffc21c'],
  ['EU ESCOLHI SER CAPRICHOSO', 'star', '#0f4fc4', '#ffffff', '#ffc21c'],
  ['MEU BOI É CAMPEÃO', 'feather', '#ffc21c', '#7a1f0c', '#1f7a3a'],
  ['BEM-VINDO À ILHA', 'fish', '#1f8a4a', '#fff6e6', '#ffc21c'],
];

const PLACAS: [lines: string[], bg: string, fg: string, accent: string][] = [
  [['VENDE-SE', 'tratar com a sogra'], '#fffdf4', '#d01c1c', '#1b1b20'],
  [['FIADO SÓ', 'AMANHÃ'], '#ffe14a', '#1450a8', '#d01c1c'],
  [['FLAU', 'R$ 1  cupuaçu e tucumã'], '#ffffff', '#d61f7a', '#0f8f94'],
  [['ALUGA-SE', 'quarto com rede'], '#fff3cc', '#1f7a3a', '#1b1b20'],
  [['CUIDADO', 'vó brava'], '#fffdf4', '#1b1b20', '#d01c1c'],
  [['CONSERTA-SE', 'quase tudo'], '#bfe6f5', '#7a1f0c', '#1450a8'],
];

const hex = (s: string) => parseInt(s.slice(1), 16);
const toSign = (d: SignDef, x: number, y: number, w: number): Sign => ({ cell: cell(x, y, w, RH), badge: cell(x + 10, y + 3, 90, 90, 0), goods: d[4], shelf: d[5], bg: hex(d[6]), accent: hex(d[9]) });

/** 8:1 boards. */
export const WIDE_SIGNS: Sign[] = WIDE.map((d, i) => toSign(d, (i % 2) * 768, (i >> 1) * RH, 768));
/** 5.3:1 boards. */
export const MEDIUM_SIGNS: Sign[] = MEDIUM.map((d, i) => toSign(d, 1536, i * RH, 512));
/** Boards of the named shops, by shop id. */
export const NAMED_SIGNS: Record<string, Sign> = Object.fromEntries(SHOPS.map((s, i) => [s.id, toSign(s.sign, (i % 2) * 1024, Y_NAMED + (i >> 1) * RH, 768)]));
export const FAIXAS: Cell[] = FAIXA_DEFS.map((_, i) => cell(1536, (MEDIUM.length + i) * RH, 512, RH));
const Y_MURAL = ROWS * RH;
const Y_SHELF = Y_MURAL + 256;
const Y_BAND = Y_SHELF + 256;
/** Square murals: 0 heart, 1 star, 2 white ox, 3 black ox, then neutral river themes. */
export const MURALS: Cell[] = Array.from({ length: 8 }, (_, i) => cell(i * 256, Y_MURAL, 256, 256));
/** Shop interiors: 0 grocery, 1 pharmacy, 2 clothes, 3 tools. */
export const SHELVES: Cell[] = Array.from({ length: 4 }, (_, i) => cell(i * 256, Y_SHELF, 256, 256));
export const BOARDS: Cell[] = PLACAS.map((_, i) => cell(1024 + (i % 3) * 256, Y_SHELF + (i > 2 ? 128 : 0), 256, 128));
/** Vertical banners: 0 garantido, 1 caprichoso. */
export const FLAGS: Cell[] = [cell(1792, Y_SHELF, 128, 256), cell(1920, Y_SHELF, 128, 256)];
/** Long geometric friezes, about 21:1. */
export const BANDS: Cell[] = Array.from({ length: 4 }, (_, i) => cell((i % 2) * 1024, Y_BAND + (i >> 1) * 48, 1024, 48));

const HEAD = 'Bungee, "Arial Black", sans-serif';
const TEXT = '"Baloo 2 Variable", "Baloo 2", "Trebuchet MS", sans-serif';

/** Letter-by-letter lettering with a slightly shaky hand. */
function lettering(g: G2, rng: Rng, text: string, x: number, base: number, px: number, maxW: number, font: string, o: { fill: string | CanvasGradient; shadow?: string; outline?: string; off?: number; skew?: number; center?: boolean }) {
  g.font = `800 ${px}px ${font}`;
  const chars = [...text];
  let widths = chars.map((c) => g.measureText(c).width);
  let total = widths.reduce((a, b) => a + b, 0);
  if (total > maxW) {
    const k = maxW / total;
    if (k > 0.8) {
      g.save();
      g.translate(x, 0);
      g.scale(k, 1);
      lettering(g, rng, text, 0, base, px, total + 1, font, { ...o, center: false });
      g.restore();
      return;
    }
    px *= k / 0.86;
    g.font = `800 ${px}px ${font}`;
    widths = chars.map((c) => g.measureText(c).width);
    total = widths.reduce((a, b) => a + b, 0);
    lettering(g, rng, text, x, base - px * 0.08, px, maxW, font, o);
    return;
  }
  const x0 = o.center ? x + (maxW - total) / 2 : x;
  const jit = chars.map(() => [rng.range(-0.014, 0.014) * px, rng.range(-0.012, 0.012)]);
  const pass = (dx: number, dy: number, stroke: boolean) => {
    let cx = x0;
    chars.forEach((c, i) => {
      g.save();
      g.translate(cx + dx, base + dy + jit[i][0]);
      g.transform(1, 0, -(o.skew ?? 0), 1, 0, 0);
      g.rotate(jit[i][1]);
      if (stroke) g.strokeText(c, 0, 0);
      else g.fillText(c, 0, 0);
      g.restore();
      cx += widths[i];
    });
  };
  const off = o.off ?? px * 0.065;
  g.lineJoin = 'round';
  if (o.shadow) {
    g.fillStyle = g.strokeStyle = o.shadow;
    if (o.outline) { g.lineWidth = px * 0.13; pass(off, off, true); }
    pass(off, off, false);
  }
  if (o.outline) { g.strokeStyle = o.outline; g.lineWidth = px * 0.13; pass(0, 0, true); }
  g.fillStyle = o.fill;
  pass(0, 0, false);
}

function region(g: G2, x: number, y: number, w: number, h: number, draw: () => void) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.translate(x, y);
  draw();
  g.restore();
}

/** Sun-bleached brush marks. They stay faint so the edge column can be stretched across a wider board. */
function wear(g: G2, rng: Rng, w: number, h: number, n = 26) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,.07)' : 'rgba(40,20,0,.05)';
    g.fillRect(rng.range(0, w * 0.8), rng.range(0, h), rng.range(w * 0.1, w * 0.6), rng.range(1, 4));
  }
  for (let i = 0; i < n; i++) disc(g, rng.range(6, w - 6), rng.range(0, h), rng.range(0.4, 1.5), 'rgba(60,40,20,.22)');
}

function paintSign(g: G2, rng: Rng, d: SignDef, w: number, h: number) {
  const [pre, name, tag, ic, , , bg, fg, shadow, accent, style] = d;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = accent;
  if (style === 0) { g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5); }
  else if (style === 1) { g.fillRect(0, h - 11, w, 11); g.fillRect(0, 4, w, 3); }
  else if (style === 2) { for (const y of [4, 10]) { g.fillRect(0, y - 2, w, 2.5); g.fillRect(0, h - y, w, 2.5); } }
  else { g.fillRect(0, 0, w, 9); g.fillRect(0, h - 9, w, 9); g.fillStyle = bg; for (let x = 8; x < w - 8; x += 16) { g.fillRect(x, 2, 8, 5); g.fillRect(x, h - 7, 8, 5); } }
  wear(g, rng, w, h);
  disc(g, 55 + 3, h / 2 + 3, 39, 'rgba(0,0,0,.28)');
  disc(g, 55, h / 2, 39, accent);
  disc(g, 55, h / 2, 34.5, bg);
  icon(g, ic, 55, h / 2, 54, accent, bg === '#ffffff' ? '#1b1b20' : fg);
  const x0 = 110;
  const mw = w - x0 - 26;
  const small = pre ? 23 : 0;
  const npx = pre ? 53 : 62;
  const nameBase = pre ? 69 : 65;
  if (pre) lettering(g, rng, pre, x0 + 2, 25, small, mw, TEXT, { fill: accent === bg ? fg : accent });
  const outline = style === 1 || style === 3 ? (shadow === '#ffffff' ? '#ffffff' : shadow) : undefined;
  let fill: string | CanvasGradient = fg;
  if (style === 3) {
    fill = g.createLinearGradient(0, nameBase - npx * 0.72, 0, nameBase);
    fill.addColorStop(0, '#ffffff');
    fill.addColorStop(0.46, '#ffffff');
    fill.addColorStop(0.5, fg);
    fill.addColorStop(1, fg);
  }
  lettering(g, rng, name, x0, nameBase, npx, mw, style === 2 ? TEXT : HEAD, { fill, shadow, outline, skew: style === 2 ? 0.16 : 0, off: style === 2 ? 3 : 3.6 });
  if (tag) lettering(g, rng, tag, x0 + 3, h - (style === 1 ? 14.5 : 10.5), 17.5, mw, TEXT, { fill: fg });
}

function paintFaixa(g: G2, rng: Rng, i: number, w: number, h: number) {
  const [text, ic, bg, fg, accent] = FAIXA_DEFS[i];
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = accent;
  g.fillRect(0, 0, w, 7);
  g.fillRect(0, h - 7, w, 7);
  icon(g, ic, 46, h / 2, 56, i < 2 ? '#ffffff' : accent, bg);
  icon(g, ic, w - 46, h / 2, 56, i < 2 ? '#ffffff' : accent, bg);
  lettering(g, rng, text, 86, 65, 48, w - 172, HEAD, { fill: fg, shadow: 'rgba(0,0,0,.35)', center: true });
}

function paintBoard(g: G2, rng: Rng, i: number, w: number, h: number) {
  const [[a, b], bg, fg, accent] = PLACAS[i];
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = accent;
  g.lineWidth = 5;
  g.strokeRect(7, 7, w - 14, h - 14);
  wear(g, rng, w, h, 18);
  const big = b === b.toUpperCase();
  lettering(g, rng, a, 18, big ? 60 : 70, big ? 48 : 52, w - 36, HEAD, { fill: fg, shadow: 'rgba(0,0,0,.16)', center: true });
  lettering(g, rng, b, 18, big ? 108 : 105, big ? 46 : 27, w - 36, big ? HEAD : TEXT, { fill: accent, center: true });
}

function paintFlag(g: G2, i: number, w: number, h: number) {
  g.fillStyle = i ? '#0f4fc4' : '#d7141a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffffff';
  for (const y of [14, h - 40]) g.fillRect(0, y, w, 9);
  g.fillStyle = '#ffc21c';
  for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(k * 16, h); g.lineTo(k * 16 + 8, h - 22); g.lineTo(k * 16 + 16, h); g.fill(); }
  g.fillStyle = '#ffffff';
  if (i) starPath(g, w / 2, h * 0.45, 50); else heartPath(g, w / 2, h * 0.45, 92);
  g.fill();
  g.fillStyle = i ? '#0f4fc4' : '#d7141a';
  if (i) starPath(g, w / 2, h * 0.45, 27); else heartPath(g, w / 2, h * 0.45, 50);
  g.fill();
}

function paintAtlas(g: G2) {
  const rng = new Rng(4242);
  g.fillStyle = '#c9b89a';
  g.fillRect(0, 0, SIZE, HEIGHT);
  g.textBaseline = 'alphabetic';
  WIDE.forEach((d, i) => region(g, (i % 2) * 768, (i >> 1) * RH, 768, RH, () => paintSign(g, rng, d, 768, RH)));
  MEDIUM.forEach((d, i) => region(g, 1536, i * RH, 512, RH, () => paintSign(g, rng, d, 512, RH)));
  FAIXA_DEFS.forEach((_, i) => region(g, 1536, (MEDIUM.length + i) * RH, 512, RH, () => paintFaixa(g, rng, i, 512, RH)));
  MURAL_PAINTERS.forEach((p, i) => region(g, i * 256, Y_MURAL, 256, 256, () => p(g, rng)));
  SHELF_PAINTERS.forEach((p, i) => region(g, i * 256, Y_SHELF, 256, 256, () => p(g, rng)));
  PLACAS.forEach((_, i) => region(g, 1024 + (i % 3) * 256, Y_SHELF + (i > 2 ? 128 : 0), 256, 128, () => paintBoard(g, rng, i, 256, 128)));
  for (const i of [0, 1]) region(g, 1792 + i * 128, Y_SHELF, 128, 256, () => paintFlag(g, i, 128, 256));
  BAND_PAINTERS.forEach((p, i) => region(g, (i % 2) * 1024, Y_BAND + (i >> 1) * 48, 1024, 48, () => p(g, 1024, 48)));
  SHOPS.forEach((s, i) => region(g, (i % 2) * 1024, Y_NAMED + (i >> 1) * RH, 768, RH, () => paintSign(g, rng, s.sign, 768, RH)));
}

/** Tint for atlas quads that must stay dark at night (murals, cloth). Pure white glows. */
export const UNLIT = 0xeeeeee;

export function createSignMaterial(quality: Quality): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.name = 'signs';
  // Collision tests build the city in Node, where there is no canvas.
  if (typeof document !== 'undefined') {
    const k = quality === 'ultra' ? 1.5 : quality === 'low' ? 0.5 : 1;
    const cv = document.createElement('canvas');
    cv.width = SIZE * k;
    cv.height = HEIGHT * k;
    const g = cv.getContext('2d')!;
    g.scale(k, k);
    paintAtlas(g);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = quality === 'low' ? 2 : 8;
    m.map = m.emissiveMap = tex;
    m.emissive.set(0xffffff);
    const fonts = ['48px Bungee', '800 48px "Baloo 2 Variable"'];
    if (!fonts.every((f) => document.fonts.check(f, 'Ã'))) {
      void Promise.allSettled(fonts.map((f) => document.fonts.load(f, 'AÇÃO'))).then(() => {
        paintAtlas(g);
        tex.needsUpdate = true;
        releaseCanvas(tex);
      });
    } else releaseCanvas(tex);
  }
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = G.uNight;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uNight * 0.6 * smoothstep(0.9, 0.98, vColor.g);');
  };
  m.customProgramCacheKey = () => 'city-signs';
  return m;
}
