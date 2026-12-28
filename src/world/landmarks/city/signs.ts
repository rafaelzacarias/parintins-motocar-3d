/** Every sign, mural and label of the city landmarks, painted into one atlas. */
import { FUEL_PRICE } from '../../../core/fuel';
import {
  type C, HEAD, TEXT, border, disc, feathers, fillBg, fish, heart, line, menu, planks, poly, rays, star, txt, weave, wear,
} from './paint';

interface SignDef {
  w: number;
  h: number;
  draw(c: C, w: number, h: number): void;
}

const RED = '#d7141a', BLUE = '#0f4fc4', GOLD = '#ffc21c', CREAM = '#fff6e6', INK = '#1d1a22', FOREST = '#1f7a3a';

const ad = (draw: SignDef['draw']): SignDef => ({ w: 352, h: 120, draw });

const station = (name: string, a: string, b: string, ink: string, seed: number): SignDef => ({
  w: 512, h: 96,
  draw(c, w, h) {
    fillBg(c, w, h, a, b);
    c.fillStyle = 'rgba(255,255,255,.9)';
    c.fillRect(0, h - 12, w, 5);
    txt(c, name, w / 2, h * 0.46, 58, { color: ink, shadow: 'rgba(0,0,0,.45)', depth: 4, max: w * 0.92 });
    wear(c, w, h, seed, 0.3);
  },
});

const decimal = (value: number) => value.toFixed(2).replace('.', ',');

const totem = (name: string, tag: string, a: string, b: string, seed: number, extras: [string, string][]): SignDef => ({
  w: 176, h: 320,
  draw(c, w, h) {
    fillBg(c, w, h, a, b);
    txt(c, 'POSTO', w / 2, 26, 22, { color: '#fff' });
    txt(c, name, w / 2, 56, 34, { color: GOLD, shadow: 'rgba(0,0,0,.5)', depth: 3, max: w * 0.9 });
    const prices = [['GASOLINA', decimal(FUEL_PRICE)], ...extras];
    prices.forEach(([k, v], i) => {
      const y = 84 + i * 56;
      c.fillStyle = '#0c0f12';
      c.fillRect(10, y, w - 20, 48);
      txt(c, k, 18, y + 14, 15, { font: TEXT, color: '#e9e6da', align: 'left' });
      txt(c, v, w - 16, y + 29, 31, { color: ['#7dff8a', '#ffd23c', '#ff6a4a', '#6ad8ff'][i], align: 'right', font: HEAD });
    });
    txt(c, tag, w / 2, h - 12, 15, { font: TEXT, color: '#fff', max: w * 0.92 });
    wear(c, w, h, seed, 0.25);
  },
});

const village = (name: string, tag: string, bg: string, seed: number): SignDef => ({
  w: 448, h: 128,
  draw(c, w, h) {
    planks(c, w, h, bg, 4, seed);
    border(c, w, h, '#fff1c4', 5, 5, 5);
    txt(c, 'COMUNIDADE', w / 2, 27, 22, { color: '#ffe39a', max: w * 0.7 });
    txt(c, name, w / 2, 61, 44, { color: '#fff', max: w * 0.88, shadow: 'rgba(0,0,0,.45)', depth: 4 });
    txt(c, tag, w / 2, 101, 25, { font: TEXT, color: '#fff6d8', max: w * 0.88 });
    wear(c, w, h, seed, 0.9);
  },
});

const dolphin = (c: C, x: number, y: number, s: number) => {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = '#ff8fb8';
  c.beginPath();
  c.moveTo(-1.5, 0.75);
  c.bezierCurveTo(-1, -0.4, 0.1, -0.95, 0.75, -0.45);
  c.bezierCurveTo(1.0, -0.3, 1.25, -0.12, 1.62, -0.06);
  c.bezierCurveTo(1.7, 0.02, 1.6, 0.1, 1.45, 0.1);
  c.bezierCurveTo(1.0, 0.14, 0.7, 0.2, 0.5, 0.28);
  c.bezierCurveTo(0, 0.5, -0.8, 0.45, -1.5, 0.75);
  c.fill();
  c.fillStyle = '#ffd3e2';
  c.beginPath();
  c.moveTo(-0.9, 0.42);
  c.bezierCurveTo(-0.2, 0.3, 0.4, 0.3, 0.9, 0.04);
  c.bezierCurveTo(0.6, 0.28, -0.2, 0.55, -0.9, 0.42);
  c.fill();
  poly(c, [[-1.4, 0.7], [-1.95, 0.55], [-1.72, 0.95], [-1.62, 1.3], [-1.28, 0.8]], '#f0709f');
  poly(c, [[-0.2, -0.68], [-0.62, -0.92], [-0.6, -0.5]], '#f0709f');
  poly(c, [[0.25, 0.3], [-0.1, 0.85], [0.52, 0.42]], '#f0709f');
  disc(c, 0.78, -0.16, 0.085, '#fff');
  disc(c, 0.8, -0.16, 0.05, '#111');
  line(c, [[1.55, 0.02], [1.15, 0.06], [0.95, 0.0]], '#a33a63', 0.035);
  c.restore();
};

const canisterIcon = (c: C, x: number, y: number, s: number, color: string) => {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x - s * 0.36, y - s * 0.32, s * 0.72, s * 0.82, s * 0.16);
  c.fill();
  c.strokeStyle = color;
  c.lineWidth = s * 0.08;
  c.strokeRect(x - s * 0.2, y - s * 0.52, s * 0.4, s * 0.2);
  c.fillStyle = 'rgba(255,255,255,.35)';
  c.fillRect(x - s * 0.26, y - s * 0.22, s * 0.09, s * 0.62);
  c.fillStyle = 'rgba(0,0,0,.3)';
  c.fillRect(x - s * 0.36, y + s * 0.05, s * 0.72, s * 0.05);
};

/** Heart on the left, star on the right, split down the middle. */
const bothSides = (c: C, x: number, y: number, s: number) => {
  c.save();
  c.beginPath();
  c.rect(x - s * 1.4, y - s * 1.4, s * 1.4, s * 2.8);
  c.clip();
  heart(c, x, y, s, RED, '#7c070c', s * 0.09);
  c.restore();
  c.save();
  c.beginPath();
  c.rect(x, y - s * 1.4, s * 1.4, s * 2.8);
  c.clip();
  star(c, x, y + s * 0.02, s * 1.12, BLUE, '#07265f', s * 0.09);
  c.restore();
  line(c, [[x, y - s * 1.02], [x, y + s]], GOLD, s * 0.07);
};

const defs = {
  // ---------------------------------------------------------------- garage
  'zeca.main': {
    w: 1024, h: 176,
    draw(c, w, h) {
      planks(c, w, h, '#f4b52c', 5, 3);
      border(c, w, h, '#8f0d14', 9, 0, 6);
      border(c, w, h, '#fff1c4', 3, 13, 4);
      txt(c, 'OFICINA DO SEU ZECA', w / 2, 72, 92, { color: '#d7141a', color2: '#a50c12', stroke: '#fff6e6', sw: 4, shadow: '#0a2f78', depth: 7, max: w * 0.82 });
      txt(c, 'conserta até o que não tem jeito', w / 2, 143, 40, { font: TEXT, weight: 800, color: '#0a2f78', max: w * 0.7 });
      for (const s of [-1, 1]) {
        const x = w / 2 + s * w * 0.45;
        // Crossed spanner.
        line(c, [[x - 24, 112], [x + 24, 64]], '#4a525c', 13);
        disc(c, x + 27, 60, 17, '#4a525c');
        poly(c, [[x + 24, 66], [x + 34, 40], [x + 48, 56]], '#f4b52c');
        line(c, [[x + 24, 112], [x - 24, 64]], '#8f0d14', 10);
        disc(c, x - 26, 60, 9, '#c9ced4');
      }
      wear(c, w, h, 11, 1);
    },
  },
  'zeca.mural': {
    w: 512, h: 320,
    draw(c, w, h) {
      fillBg(c, w, h, '#ffe9b8', '#ffd98a');
      rays(c, w / 2, h * 0.52, 420, 22, 'rgba(255,255,255,.55)');
      c.fillStyle = 'rgba(215,20,26,.16)';
      c.fillRect(0, 0, w / 2, h);
      c.fillStyle = 'rgba(15,79,196,.16)';
      c.fillRect(w / 2, 0, w / 2, h);
      feathers(c, w / 2, h * 0.56, 92, 176, 9, Math.PI, Math.PI * 1.5, [RED, '#ff8a1f', '#fff']);
      feathers(c, w / 2, h * 0.56, 92, 176, 9, Math.PI * 1.5, Math.PI * 2, [BLUE, '#18b4d8', '#fff']);
      bothSides(c, w / 2, h * 0.5, 96);
      txt(c, 'AQUI CABEM OS DOIS LADOS', w / 2, h * 0.92, 32, { color: INK, max: w * 0.92, stroke: '#fff6e6', sw: 4 });
      wear(c, w, h, 21, 1.4);
    },
  },
  'zeca.tools': {
    w: 512, h: 224,
    draw(c, w, h) {
      fillBg(c, w, h, '#2f6b63', '#285c55');
      for (let y = 10; y < h; y += 14) for (let x = 10; x < w; x += 14) disc(c, x, y, 1.6, 'rgba(0,0,0,.4)');
      border(c, w, h, '#caa468', 8, 0, 2);
      const ink = '#e8d9a8';
      c.globalAlpha = 0.9;
      // Painted silhouettes: whatever is missing leaves its ghost on the board.
      for (let i = 0; i < 7; i++) {
        const x = 40 + i * 27, l = 50 + i * 9;
        line(c, [[x, 34], [x, 34 + l]], ink, 9);
        disc(c, x, 30, 9, ink);
        disc(c, x, 38 + l, 9, ink);
      }
      line(c, [[262, 40], [262, 120]], ink, 11);
      c.fillStyle = ink;
      c.fillRect(234, 26, 58, 24);
      line(c, [[318, 30], [350, 128]], ink, 10);
      line(c, [[350, 30], [318, 128]], ink, 10);
      c.beginPath();
      c.moveTo(380, 40); c.lineTo(480, 40); c.lineTo(480, 62); c.lineTo(392, 84); c.closePath();
      c.fill();
      disc(c, 416, 150, 34, ink);
      disc(c, 416, 150, 18, '#2a6059');
      for (let i = 0; i < 6; i++) c.fillRect(38 + i * 38, 158, 13, 42);
      txt(c, 'DEVOLVE NO LUGAR!', 376, 205, 21, { font: TEXT, color: '#ffd23c' });
      c.globalAlpha = 1;
      wear(c, w, h, 31, 0.7);
    },
  },
  'zeca.services': {
    w: 320, h: 256,
    draw(c, w) {
      txt(c, 'TROCA DE ÓLEO', w / 2, 30, 34, { color: RED, max: w * 0.96 });
      txt(c, 'BORRACHARIA', w / 2, 78, 36, { color: BLUE, max: w * 0.96 });
      txt(c, 'SOLDA · FREIO', w / 2, 126, 34, { color: FOREST, max: w * 0.96 });
      txt(c, 'e um dedo de prosa', w / 2, 170, 32, { font: TEXT, color: INK, max: w * 0.92 });
      txt(c, 'FIADO SÓ AMANHÃ', w / 2, 222, 31, { color: '#8f0d14', max: w * 0.96 });
      line(c, [[34, 196], [w - 34, 196]], GOLD, 6);
    },
  },
  'zeca.calendar': {
    w: 128, h: 176,
    draw(c, w, h) {
      fillBg(c, w, h, '#fffdf4');
      fillBg(c, w, 84, '#ff9a2e', '#d7141a');
      disc(c, w / 2, 60, 26, '#ffd76a');
      c.fillStyle = '#0c2d57';
      c.fillRect(0, 62, w, 22);
      poly(c, [[22, 70], [92, 70], [82, 80], [34, 80]], '#fff');
      c.fillStyle = '#fff';
      c.fillRect(40, 56, 38, 14);
      txt(c, 'JUNHO', w / 2, 95, 17, { color: RED });
      for (let i = 0; i < 30; i++) {
        const x = 14 + (i % 7) * 16.6, y = 112 + Math.floor(i / 7) * 13;
        if (i >= 25 && i <= 27) disc(c, x, y, 7.5, GOLD);
        txt(c, `${i + 1}`, x, y + 1, 10, { font: TEXT, color: i >= 25 && i <= 27 ? RED : '#333' });
      }
      txt(c, 'FESTIVAL!', 100, 170, 10, { color: RED, rot: -0.08 });
    },
  },
  'zeca.poster': {
    w: 128, h: 176,
    draw(c, w, h) {
      fillBg(c, w, h, '#11204a', '#4a1240');
      rays(c, w / 2, h * 0.46, 160, 16, 'rgba(255,194,28,.35)');
      feathers(c, w / 2, h * 0.5, 26, 62, 13, Math.PI, Math.PI * 2, [RED, GOLD, BLUE, '#fff']);
      bothSides(c, w / 2, h * 0.48, 27);
      txt(c, 'FESTIVAL', w / 2, 20, 22, { color: GOLD, max: w * 0.9 });
      txt(c, 'PARINTINS', w / 2, h - 34, 18, { color: '#fff', max: w * 0.86 });
      txt(c, 'três noites, uma ilha', w / 2, h - 15, 13, { font: TEXT, color: '#ffe39a', max: w * 0.9 });
    },
  },
  'zeca.fiado': {
    w: 256, h: 96,
    draw(c, w, h) {
      planks(c, w, h, '#f7efdc', 3, 8);
      border(c, w, h, INK, 5, 0, 3);
      txt(c, 'NÃO BUZINE:', w / 2, 32, 32, { color: RED, max: w * 0.86 });
      txt(c, 'grite que eu escuto', w / 2, 67, 29, { font: TEXT, color: INK, max: w * 0.88 });
      wear(c, w, h, 41, 0.6);
    },
  },

  // ---------------------------------------------------------------- gas depot
  'gas.main': {
    w: 768, h: 160,
    draw(c, w, h) {
      fillBg(c, w, h, '#1763c9', '#0b3f8e');
      c.fillStyle = '#ff8a1f';
      c.fillRect(0, h - 26, w, 26);
      c.fillStyle = '#fff';
      c.fillRect(0, h - 32, w, 6);
      txt(c, 'DEPÓSITO BOTO GÁS', w / 2 + 40, 58, 72, { color: '#fff', shadow: '#062a5e', depth: 6, max: w * 0.76 });
      txt(c, 'o gás que pula até a sua porta', w / 2 + 40, 108, 32, { font: TEXT, color: '#ffd3e2', max: w * 0.6 });
      dolphin(c, 82, 66, 38);
      wear(c, w, h, 51, 0.6);
    },
  },
  'gas.mural': {
    w: 448, h: 256,
    draw(c, w, h) {
      fillBg(c, w, h, '#7fd0ea', '#2f8fc2');
      disc(c, 370, 58, 34, '#ffe27a');
      c.fillStyle = '#7a5a34';
      c.fillRect(0, 186, w, 70);
      for (let i = 0; i < 9; i++) line(c, [[i * 52, 200], [i * 52 + 18, 194], [i * 52 + 36, 200]], '#a98050', 4);
      dolphin(c, 190, 118, 92);
      canisterIcon(c, 262, 150, 74, '#ff8a1f');
      txt(c, 'LIGOU,', 82, 38, 38, { color: '#fff', stroke: '#0b3f8e', sw: 5 });
      txt(c, 'CHEGOU!', w - 104, 226, 40, { color: GOLD, stroke: '#5a2d10', sw: 5 });
      txt(c, '♪ ♫', 316, 52, 40, { font: TEXT, color: '#0b3f8e' });
      wear(c, w, h, 61, 1.2);
    },
  },
  'gas.nofume': {
    w: 256, h: 176,
    draw(c, w, h) {
      fillBg(c, w, h, '#fffdf4');
      border(c, w, h, RED, 12, 0, 8);
      c.save();
      c.translate(58, 88);
      c.fillStyle = '#f3efe2';
      c.strokeStyle = INK;
      c.lineWidth = 3;
      c.fillRect(-28, -5, 42, 11);
      c.strokeRect(-28, -5, 42, 11);
      c.fillStyle = '#ff8a1f';
      c.fillRect(14, -5, 12, 11);
      line(c, [[24, -12], [18, -20], [26, -28]], '#888', 4);
      c.strokeStyle = RED;
      c.lineWidth = 9;
      c.beginPath();
      c.arc(0, 0, 38, 0, 7);
      c.stroke();
      line(c, [[-27, -27], [27, 27]], RED, 9);
      c.restore();
      txt(c, 'NÃO FUME', 172, 66, 40, { color: RED, max: 132 });
      txt(c, '(NEM PENSA)', 172, 110, 30, { color: INK, max: 132 });
      wear(c, w, h, 71, 0.4);
    },
  },
  'gas.flame': {
    w: 128, h: 128,
    draw(c, w, h) {
      poly(c, [[w / 2, 2], [w - 2, h / 2], [w / 2, h - 2], [2, h / 2]], '#fff');
      poly(c, [[w / 2, 8], [w - 8, h / 2], [w / 2, h - 8], [8, h / 2]], RED);
      poly(c, [[64, 28], [78, 48], [84, 40], [88, 66], [76, 84], [52, 84], [40, 64], [50, 50], [56, 56]], '#fff');
      poly(c, [[64, 54], [74, 70], [66, 82], [56, 74]], RED);
      txt(c, 'INFLAMÁVEL', w / 2, 97, 12, { font: TEXT, color: '#fff' });
    },
  },
  'gas.price': {
    w: 160, h: 224,
    draw(c, w, h) {
      fillBg(c, w, h, '#ff9a2e', '#e8650f');
      border(c, w, h, '#fff', 5, 6, 8);
      canisterIcon(c, w / 2, 80, 90, '#1763c9');
      txt(c, 'P13', w / 2, 152, 42, { color: '#fff', shadow: '#7a2a05', depth: 4 });
      txt(c, 'entrega grátis', w / 2, 184, 23, { font: TEXT, color: '#fff', max: w * 0.84 });
      txt(c, 'café por conta da casa', w / 2, 205, 15, { font: TEXT, color: '#5a1f05', max: w * 0.84 });
      wear(c, w, h, 81, 0.5);
    },
  },
  'gas.office': {
    w: 256, h: 64,
    draw(c, w, h) {
      fillBg(c, w, h, '#ff8a1f', '#e8650f');
      txt(c, 'ATENDIMENTO', w / 2, h / 2 + 2, 34, { color: '#fff', max: w * 0.9, shadow: '#7a2a05', depth: 3 });
    },
  },

  'jose.clock': {
    w: 160, h: 160,
    draw(c) {
      disc(c, 80, 80, 80, INK);
      disc(c, 80, 80, 73, CREAM);
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        txt(c, String(i || 12), 80 + 57 * Math.sin(a), 80 - 57 * Math.cos(a), 19, { color: INK, font: TEXT });
      }
      line(c, [[48, 97], [80, 80], [101, 38]], INK, 6);
      disc(c, 80, 80, 6, INK);
    },
  },
  'jose.cross': {
    w: 96, h: 96,
    draw(c) {
      disc(c, 48, 48, 48, CREAM);
      disc(c, 48, 48, 44, '#252835');
      c.translate(48, 48);
      for (let i = 0; i < 4; i++) {
        poly(c, [[0, 0], [-10, -24], [-25, -34], [25, -34], [10, -24]], CREAM);
        c.rotate(Math.PI / 2);
      }
      disc(c, 0, 0, 6, CREAM);
    },
  },

  // ---------------------------------------------------------------- fuel
  'posto.tucunare': station('POSTO TUCUNARÉ', '#1fa85a', '#0f7a3e', '#fff6c8', 5),
  'posto.boiuna': station('POSTO BOIÚNA', '#2b1b4d', '#140b2b', '#a6ff5a', 6),
  'posto.jaraqui': station('POSTO JARAQUI', '#ff7a1a', '#d94a06', '#ffffff', 7),
  'preco.tucunare': totem('TUCUNARÉ', 'abasteceu, mordeu!', '#1fa85a', '#0b5c2f', 15, [['ETANOL', '4,99'], ['DIESEL', '6,19'], ['ÓLEO 2T', '9,90']]),
  'preco.boiuna': totem('BOIÚNA', 'a cobra que não cobra caro', '#3a2468', '#140b2b', 16, [['ETANOL', '4,97'], ['DIESEL', '6,15'], ['RABETA', '6,66']]),
  'preco.jaraqui': totem('JARAQUI', 'abastece e não sai mais daqui', '#ff7a1a', '#a83404', 17, [['ETANOL', '5,01'], ['DIESEL', '6,20'], ['GUARANÁ', '5,00']]),
  'posto.bomba': {
    w: 112, h: 176,
    draw(c, w, h) {
      fillBg(c, w, h, '#ffffff', '#e4e4de');
      c.fillStyle = '#14191d';
      c.beginPath();
      c.roundRect(10, 12, w - 20, 58, 6);
      c.fill();
      const litres = 6.47;
      txt(c, decimal(litres * FUEL_PRICE).padStart(7, '0'), w - 18, 28, 19, { color: '#9dffa8', align: 'right' });
      txt(c, `${decimal(litres).padStart(5, '0')} L`, w - 18, 50, 17, { color: '#9dffa8', align: 'right' });
      for (let i = 0; i < 3; i++) {
        c.fillStyle = [FOREST, GOLD, RED][i];
        c.beginPath();
        c.roundRect(12 + i * 31, 82, 26, 26, 5);
        c.fill();
        txt(c, ['G', 'E', 'D'][i], 25 + i * 31, 96, 18, { color: '#fff' });
      }
      txt(c, 'desligue o motor', w / 2, 126, 13, { font: TEXT, color: INK });
      txt(c, 'e a fofoca', w / 2, 142, 13, { font: TEXT, color: INK });
      c.fillStyle = '#c9c9c2';
      c.fillRect(0, 158, w, 18);
    },
  },
  'posto.loja': {
    w: 256, h: 64,
    draw(c, w, h) {
      fillBg(c, w, h, '#fff6e6', '#ffe0a0');
      txt(c, 'LOJINHA', w / 2, h * 0.42, 34, { color: RED });
      txt(c, 'gelo · guaraná · tapioca', w / 2, h * 0.82, 16, { font: TEXT, color: INK });
    },
  },
  'posto.ar': {
    w: 128, h: 128,
    draw(c, w, h) {
      fillBg(c, w, h, '#1763c9', '#0b3f8e');
      border(c, w, h, '#fff', 5, 5, 8);
      txt(c, 'AR', 40, 44, 38, { color: '#fff' });
      txt(c, 'e', 72, 48, 24, { font: TEXT, color: '#cfe6ff' });
      poly(c, [[98, 22], [110, 46], [98, 60], [86, 46]], '#8fdcff');
      disc(c, 98, 48, 12, '#8fdcff');
      txt(c, 'DE GRAÇA', w / 2, 86, 20, { color: GOLD, max: w * 0.84 });
      txt(c, 'só não leva a mangueira', w / 2, 108, 12, { font: TEXT, color: '#fff', max: w * 0.86 });
    },
  },

  // ---------------------------------------------------------------- hospital
  'hosp.main': {
    w: 960, h: 112,
    draw(c, w, h) {
      fillBg(c, w, h, '#0f8f86', '#0b7a72');
      txt(c, 'HOSPITAL PADRE COLOMBO', w / 2, h * 0.52, 74, { color: '#fff', max: w * 0.95, shadow: 'rgba(0,40,40,.6)', depth: 4 });
    },
  },
  'hosp.cross': {
    w: 128, h: 128,
    draw(c, w, h) {
      fillBg(c, w, h, '#1f9a4d', '#157a3a');
      border(c, w, h, '#fff', 5, 4, 10);
      c.fillStyle = '#fff';
      c.fillRect(50, 24, 28, 80);
      c.fillRect(24, 50, 80, 28);
    },
  },
  'hosp.emerg': {
    w: 320, h: 80,
    draw(c, w, h) {
      fillBg(c, w, h, '#e8352b', '#c0190f');
      txt(c, 'EMERGÊNCIA', w / 2, h * 0.54, 48, { color: '#fff', max: w * 0.92 });
    },
  },
  'hosp.amb': {
    w: 256, h: 80,
    draw(c, w, h) {
      fillBg(c, w, h, '#ffffff');
      c.fillStyle = '#e8352b';
      c.fillRect(0, h - 20, w, 12);
      txt(c, 'AMBULÂNCIA', w / 2, h * 0.4, 40, { color: '#c0190f', max: w * 0.95 });
    },
  },
  'hosp.guide': {
    w: 256, h: 160,
    draw(c, w, h) {
      fillBg(c, w, h, '#0b7a72');
      border(c, w, h, '#fff', 4, 5, 6);
      [['➔', 'Emergência'], ['➔', 'Maternidade'], ['➔', 'Vacina'], ['♥', 'Silêncio: torça baixinho']].forEach(([a, b], i) => {
        txt(c, a, 28, 32 + i * 33, 24, { font: TEXT, color: i === 3 ? '#ffb0b0' : GOLD });
        txt(c, b, 48, 33 + i * 33, 24, { font: TEXT, color: '#fff', align: 'left', max: w - 66 });
      });
    },
  },

  // ---------------------------------------------------------------- airport
  'aero.main': {
    w: 1024, h: 112,
    draw(c, w, h) {
      txt(c, 'AEROPORTO JÚLIO BELÉM', w / 2, h * 0.52, 84, { color: '#0a3d7c', max: w * 0.97, stroke: '#ffffff', sw: 4 });
    },
  },
  'aero.welcome': {
    w: 640, h: 112,
    draw(c, w, h) {
      fillBg(c, w, h, RED, RED);
      c.fillStyle = BLUE;
      c.fillRect(w / 2, 0, w / 2, h);
      weave(c, 0, 0, w, 20, ['#fff6e6', '#1d1a22', GOLD]);
      weave(c, 0, h - 20, w, 20, ['#fff6e6', '#1d1a22', GOLD]);
      txt(c, 'BEM-VINDO À ILHA', w / 2, 46, 40, { color: '#fff', max: w * 0.9 });
      txt(c, 'escolha um lado com carinho', w / 2, 76, 25, { font: TEXT, color: '#ffe9a8', max: w * 0.9 });
    },
  },
  'aero.weave': { w: 512, h: 64, draw: (c, w, h) => weave(c, 0, 0, w, h, ['#fff6e6', '#b5452a', '#1d1a22']) },
  'aero.board': {
    w: 320, h: 176,
    draw(c, w, h) {
      fillBg(c, w, h, '#0d1014');
      txt(c, 'PARTIDAS', 14, 20, 22, { color: GOLD, align: 'left' });
      [['MANAUS', '14:20', 'QUASE'], ['SANTARÉM', '16:05', 'ATRASADO'], ['BELÉM', '18:30', 'TALVEZ'], ['JURUTI', '--:--', 'VÁ DE BARCO'], ['FESTIVAL', 'HOJE!', 'LOTADO']].forEach(([a, b, d], i) => {
        const y = 52 + i * 26;
        txt(c, a, 14, y, 20, { font: TEXT, color: '#ffe9a8', align: 'left' });
        txt(c, b, 152, y, 20, { font: TEXT, color: '#fff', align: 'left' });
        txt(c, d, w - 12, y, 19, { font: TEXT, color: ['#8dff9a', '#ff7a5c', '#ffd23c', '#6ad8ff', '#ff6fae'][i], align: 'right', max: 100 });
      });
    },
  },
  'aero.livery': {
    w: 512, h: 96,
    draw(c, _, h) {
      txt(c, 'GARÇA', 150, h * 0.5, 82, { color: '#0a3d7c', max: 280 });
      txt(c, 'linhas aéreas da ilha', 306, h * 0.56, 30, { font: TEXT, color: '#d7141a', align: 'left', max: 200 });
    },
  },
  'aero.tail': {
    w: 160, h: 160,
    draw(c, w, h) {
      disc(c, w / 2, h / 2, 76, '#fff');
      disc(c, w / 2, h / 2, 68, '#0a3d7c');
      disc(c, 104, 56, 22, GOLD);
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(30, 104);
      c.bezierCurveTo(52, 70, 92, 72, 104, 92);
      c.bezierCurveTo(88, 116, 56, 118, 30, 104);
      c.fill();
      line(c, [[98, 88], [108, 70], [94, 56], [100, 42]], '#fff', 7);
      poly(c, [[98, 36], [126, 42], [98, 48]], GOLD);
      line(c, [[74, 112], [72, 138]], GOLD, 4);
    },
  },

  // ---------------------------------------------------------------- plazas
  'cristo.sign': {
    w: 512, h: 112,
    draw(c, w, h) {
      planks(c, w, h, '#1f6b46', 3, 14);
      border(c, w, h, CREAM, 6, 6, 8);
      txt(c, 'PRAÇA DIGITAL', w / 2, h * 0.46, 54, { color: CREAM, max: w * 0.86, shadow: 'rgba(0,0,0,.5)', depth: 4 });
      txt(c, 'Parintins • Amazonas', w / 2, h * 0.8, 21, { font: TEXT, color: '#ffe39a', max: w * 0.8 });
      wear(c, w, h, 91, 0.6);
    },
  },
  'cristo.plaque': {
    w: 224, h: 144,
    draw(c, w, h) {
      fillBg(c, w, h, '#a8803a', '#6d4f1f');
      border(c, w, h, '#e4c077', 5, 5, 4);
      txt(c, 'PRAÇA DIGITAL', w / 2, 34, 24, { color: '#ffe9b8', max: w * 0.86 });
      txt(c, 'PARINTINS', w / 2, 60, 24, { color: '#ffe9b8' });
      txt(c, 'braços abertos para o rio', w / 2, 92, 18, { font: TEXT, color: '#ffe9b8', max: w * 0.86 });
      txt(c, 'e para os dois lados', w / 2, 114, 18, { font: TEXT, color: '#ffe9b8', max: w * 0.86 });
    },
  },
  'pipoca': {
    w: 288, h: 96,
    draw(c, w, h) {
      for (let i = 0; i < 12; i++) {
        c.fillStyle = i % 2 ? '#fff6e6' : RED;
        c.fillRect((i * w) / 12, 0, w / 12 + 1, h);
      }
      c.fillStyle = '#fff6e6';
      c.beginPath();
      c.roundRect(16, 14, w - 32, h - 28, 16);
      c.fill();
      txt(c, 'PIPOCA', w / 2, 38, 34, { color: RED });
      txt(c, 'do Tio Chico', w / 2, 66, 25, { font: TEXT, color: BLUE });
    },
  },
  'play': {
    w: 224, h: 144,
    draw(c, w, h) {
      planks(c, w, h, '#ffc21c', 4, 24);
      border(c, w, h, '#1f7a3a', 7, 0, 5);
      txt(c, 'PARQUINHO', w / 2, 36, 32, { color: RED, max: w * 0.86 });
      txt(c, 'até 12 anos', w / 2, 74, 29, { font: TEXT, color: INK });
      txt(c, '(tu não, Raimundo)', w / 2, 108, 25, { font: TEXT, color: BLUE, max: w * 0.88 });
      wear(c, w, h, 95, 0.6);
    },
  },
  'bois.sign': {
    w: 640, h: 120,
    draw(c, w, h) {
      fillBg(c, w, h, RED);
      c.fillStyle = BLUE;
      c.fillRect(w / 2, 0, w / 2, h);
      border(c, w, h, GOLD, 8, 0, 6);
      txt(c, 'PRAÇA DOS BOIS', w / 2, h * 0.52, 66, { color: '#fff', max: w * 0.7, shadow: 'rgba(0,0,0,.5)', depth: 5 });
      heart(c, 58, h * 0.5, 30, '#fff');
      star(c, w - 58, h * 0.52, 34, '#fff');
      wear(c, w, h, 97, 0.4);
    },
  },
  'bois.stage': {
    w: 704, h: 320,
    draw(c, w, h) {
      const g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#7c070c');
      g.addColorStop(0.42, '#c0190f');
      g.addColorStop(0.5, '#5a1240');
      g.addColorStop(0.58, '#0f3f9c');
      g.addColorStop(1, '#07265f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      rays(c, w / 2, h * 0.86, 520, 26, 'rgba(255,194,28,.2)', Math.PI, Math.PI * 2);
      disc(c, w / 2, h * 0.5, 92, '#ffe9b8');
      disc(c, w / 2 + 22, h * 0.46, 14, 'rgba(180,150,90,.35)');
      feathers(c, w / 2, h * 0.86, 120, 262, 13, Math.PI, Math.PI * 1.5, ['#ff5a3c', '#fff', GOLD]);
      feathers(c, w / 2, h * 0.86, 120, 262, 13, Math.PI * 1.5, Math.PI * 2, ['#2f8dff', '#fff', GOLD]);
      feathers(c, w / 2, h * 0.86, 70, 150, 15, Math.PI, Math.PI * 2, [FOREST, '#ffd23c', '#18b4d8']);
      heart(c, 88, h * 0.42, 56, RED, '#fff', 6);
      star(c, w - 88, h * 0.42, 62, '#1f6be8', '#fff', 6);
      weave(c, 0, h - 30, w, 30, ['#fff6e6', INK, GOLD]);
      c.fillStyle = 'rgba(20,8,24,.72)';
      c.fillRect(w * 0.14, h * 0.66, w * 0.72, 62);
      txt(c, 'FESTIVAL FOLCLÓRICO', w / 2, h * 0.765, 50, { color: GOLD, color2: '#ff9a2e', max: w * 0.68 });
    },
  },
  'bois.garantido': {
    w: 256, h: 80,
    draw(c, w, h) {
      fillBg(c, w, h, '#d7141a', '#a50c12');
      border(c, w, h, GOLD, 5, 4, 4);
      txt(c, 'GARANTIDO', w / 2, h * 0.54, 40, { color: '#fff', max: w * 0.84 });
    },
  },
  'bois.caprichoso': {
    w: 256, h: 80,
    draw(c, w, h) {
      fillBg(c, w, h, '#1463d8', '#0a2f78');
      border(c, w, h, GOLD, 5, 4, 4);
      txt(c, 'CAPRICHOSO', w / 2, h * 0.54, 40, { color: '#fff', max: w * 0.84 });
    },
  },

  // ---------------------------------------------------------------- football pitch
  'ad.acai': ad((c, w, h) => {
    fillBg(c, w, h, '#5b1a80', '#3f0f5e');
    disc(c, 52, 62, 36, '#8d3bd1');
    disc(c, 52, 50, 33, '#2c0f42', 12);
    txt(c, 'AÇAÍ DO MANO', 218, 46, 38, { color: '#fff', max: 240 });
    txt(c, 'quem toma não erra pênalti', 218, 84, 24, { font: TEXT, color: '#c7ff7a', max: 240 });
    wear(c, w, h, 101, 1.2);
  }),
  'ad.zeca': ad((c, w, h) => {
    fillBg(c, w, h, '#f4b52c');
    txt(c, 'SEU ZECA', w / 2, 44, 50, { color: RED, max: w * 0.8, shadow: '#7c4a00', depth: 3 });
    txt(c, 'conserta moto, rádio e casamento', w / 2, 88, 24, { font: TEXT, color: INK, max: w * 0.9 });
    wear(c, w, h, 102, 1.2);
  }),
  'ad.gas': ad((c, w, h) => {
    fillBg(c, w, h, '#1763c9');
    canisterIcon(c, 48, 62, 78, '#ff8a1f');
    txt(c, 'BOTO GÁS', 214, 46, 48, { color: '#fff', max: 230 });
    txt(c, 'ligou, chegou!', 214, 88, 29, { font: TEXT, color: '#ffd3e2', max: 230 });
    wear(c, w, h, 103, 1.2);
  }),
  'ad.posto': ad((c, w, h) => {
    fillBg(c, w, h, '#241540');
    line(c, [[20, 96], [44, 70], [28, 48], [54, 26], [76, 40]], '#a6ff5a', 13);
    disc(c, 80, 42, 11, '#a6ff5a');
    txt(c, 'POSTO BOIÚNA', 224, 46, 38, { color: '#a6ff5a', max: 236 });
    txt(c, 'a cobra que não cobra caro', 224, 86, 23, { font: TEXT, color: '#fff', max: 236 });
    wear(c, w, h, 104, 1.2);
  }),
  'ad.kikao': ad((c, w, h) => {
    fillBg(c, w, h, '#e8352b');
    c.lineCap = 'round';
    line(c, [[34, 66], [104, 66]], '#f0b45a', 42);
    line(c, [[28, 60], [110, 60]], '#8f2d16', 20);
    line(c, [[36, 60], [48, 53], [60, 65], [72, 53], [84, 65], [98, 57]], GOLD, 5);
    txt(c, 'KIKÃO DO BODÓ', 238, 46, 36, { color: '#fff', max: 206 });
    txt(c, 'o lanche do gol', 238, 86, 27, { font: TEXT, color: '#ffe39a', max: 206 });
    wear(c, w, h, 105, 1.2);
  }),
  'ad.contrario': ad((c, w, h) => {
    fillBg(c, w, h, CREAM);
    txt(c, 'TORCIDA DO CONTRÁRIO', w / 2, 42, 34, { color: INK, max: w * 0.9 });
    txt(c, 'favor sentar atrás do poste', w / 2, 84, 29, { font: TEXT, color: RED, max: w * 0.9 });
    wear(c, w, h, 106, 1.5);
  }),
  'ad.radio': ad((c, w, h) => {
    fillBg(c, w, h, '#12a5a0', '#0c7d7a');
    for (let i = 1; i < 4; i++) {
      c.strokeStyle = '#fff';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(40, 74, i * 15, -1.2, 0.25);
      c.stroke();
    }
    txt(c, 'RÁDIO ALVORADA', 222, 44, 38, { color: '#fff', max: 236 });
    txt(c, 'narrando até bola parada', 222, 86, 25, { font: TEXT, color: '#ffe39a', max: 236 });
    wear(c, w, h, 107, 1.2);
  }),
  'campo.placar': {
    w: 288, h: 160,
    draw(c, w, h) {
      planks(c, w, h, '#1d3b2a', 5, 34);
      border(c, w, h, '#caa468', 9, 0, 3);
      txt(c, 'CASADOS', 78, 44, 25, { color: '#fff', max: 116 });
      txt(c, 'SOLTEIROS', 210, 44, 25, { color: '#fff', max: 116 });
      txt(c, '3', 78, 96, 70, { color: GOLD });
      txt(c, '3', 210, 96, 70, { color: GOLD });
      txt(c, 'x', w / 2, 96, 40, { font: TEXT, color: '#fff' });
      txt(c, 'juiz: ninguém quis', w / 2, 142, 17, { font: TEXT, color: '#cfe6c8' });
      wear(c, w, h, 111, 0.8);
    },
  },
  'campo.nome': {
    w: 448, h: 96,
    draw(c, w, h) {
      planks(c, w, h, '#2f8f4a', 3, 44);
      border(c, w, h, '#fff', 5, 5, 4);
      txt(c, 'ARENA CAMPINHO DA BAIXA', w / 2, 38, 32, { color: '#fff', max: w * 0.88, shadow: 'rgba(0,0,0,.45)', depth: 3 });
      txt(c, 'capacidade: quem couber', w / 2, 72, 23, { font: TEXT, color: '#ffe39a', max: w * 0.8 });
      wear(c, w, h, 113, 1);
    },
  },
  'campo.creuza': {
    w: 224, h: 128,
    draw(c, w, h) {
      planks(c, w, h, '#f7efdc', 4, 54);
      txt(c, 'BOLA NO QUINTAL', w / 2, 30, 23, { color: RED, max: w * 0.9 });
      txt(c, 'DA DONA CREUZA', w / 2, 58, 23, { color: RED, max: w * 0.9 });
      txt(c, 'vira porta-treco', w / 2, 94, 27, { font: TEXT, color: INK, max: w * 0.9 });
      wear(c, w, h, 115, 1);
    },
  },

  // ---------------------------------------------------------------- beach
  'canta.main': {
    w: 512, h: 160,
    draw(c, w, h) {
      planks(c, w, h, '#1f9fb5', 5, 64);
      disc(c, 70, 70, 34, '#ffd23c');
      rays(c, 70, 70, 62, 12, 'rgba(255,210,60,.75)');
      c.fillStyle = '#0f6f86';
      for (let i = 0; i < 9; i++) disc(c, 28 + i * 58, 158, 34, '#0f7f96', 20);
      txt(c, 'CANTAGALO', 300, 62, 62, { color: '#fff', max: 350, shadow: '#0a4a5c', depth: 6 });
      txt(c, 'bar, banho e preguiça', 300, 112, 34, { font: TEXT, color: '#ffe39a', max: 330 });
      border(c, w, h, '#fff1c4', 6, 0, 6);
      wear(c, w, h, 121, 1);
    },
  },
  'canta.menu': {
    w: 176, h: 224,
    draw: (c, w, h) => {
      menu(c, w, h, 'BAR', [['Tambaqui assado', '45'], ['Pirarucu frito', '40'], ['Farofa molhada', '12'], ['Água de coco', '8'], ['Rede (por hora)', '0'], ['Fofoca', 'grátis']], { bg: '#20352b', head: GOLD, ink: '#f6f1df', price: '#9dffa8', frame: '#8a6236' });
    },
  },
  'canta.pedalinho': {
    w: 224, h: 144,
    draw(c, w, h) {
      planks(c, w, h, '#ff6fae', 4, 74);
      border(c, w, h, '#fff', 6, 5, 5);
      txt(c, 'PEDALINHO', w / 2, 36, 32, { color: '#fff', max: w * 0.84, shadow: '#8f2456', depth: 3 });
      txt(c, 'R$ 10 a volta', w / 2, 74, 29, { font: TEXT, color: INK, max: w * 0.86 });
      txt(c, 'boto não paga', w / 2, 108, 26, { font: TEXT, color: '#fff6c8', max: w * 0.86 });
      wear(c, w, h, 123, 0.7);
    },
  },
  'canta.agua': {
    w: 224, h: 128,
    draw(c, w, h) {
      planks(c, w, h, '#ffd23c', 4, 84);
      border(c, w, h, INK, 6, 0, 4);
      txt(c, 'CUIDADO', w / 2, 32, 34, { color: RED, max: w * 0.8 });
      txt(c, 'água gostosa: risco', w / 2, 68, 24, { font: TEXT, color: INK, max: w * 0.86 });
      txt(c, 'de não voltar pra casa', w / 2, 96, 22, { font: TEXT, color: INK, max: w * 0.86 });
      wear(c, w, h, 125, 0.7);
    },
  },

  // ---------------------------------------------------------------- farming communities
  'vila.aninga': village('DO ANINGA', 'aqui o sinal cai e a conversa levanta', '#1f7a4a', 181),
  'vila.parananema': village('DO PARANANEMA', 'cheiro-verde: é só seguir o nariz', '#2f8f7a', 183),
  'vila.macurany': village('DO MACURANY', 'castanha boa, queda livre', '#a34a1c', 185),
  'vila.capela': {
    w: 288, h: 44,
    draw(c, w, h) {
      txt(c, 'SANTA TEREZINHA', w / 2, h * 0.54, 30, { color: '#b0234f', max: w * 0.96 });
    },
  },
  'vila.castanha': {
    w: 192, h: 108,
    draw(c, w, h) {
      planks(c, w, h, '#ffd23c', 3, 94);
      border(c, w, h, INK, 6, 0, 4);
      txt(c, 'CAI CASTANHA', w / 2, 32, 25, { color: RED, max: w * 0.84 });
      txt(c, 'capacete, até parado', w / 2, 62, 21, { font: TEXT, color: INK, max: w * 0.86 });
      txt(c, '(alugamos)', w / 2, 86, 19, { font: TEXT, color: INK, max: w * 0.8 });
    },
  },
  'vila.preco': {
    w: 192, h: 82,
    draw(c, w, h) {
      planks(c, w, h, '#f7efdc', 3, 96);
      txt(c, '1 MAÇO: R$ 2', w / 2, 26, 26, { color: FOREST, max: w * 0.9 });
      txt(c, '2 maços: R$ 4, sem truque', w / 2, 58, 19, { font: TEXT, color: INK, max: w * 0.9 });
    },
  },

  // ---------------------------------------------------------------- food
  'peix.main': {
    w: 768, h: 144,
    draw(c, w, h) {
      fillBg(c, w, h, '#fffaf0', '#f1e6cf');
      c.fillStyle = BLUE;
      c.fillRect(0, h - 20, w, 20);
      c.fillStyle = RED;
      c.fillRect(0, 0, w, 12);
      txt(c, 'PEIXARIA DA DONA SOCORRO', w / 2, 58, 58, { color: '#0a3d7c', max: w * 0.86, shadow: '#ffc21c', depth: 4 });
      txt(c, 'caldeirada até o tucupi', w / 2, 102, 33, { font: TEXT, color: '#c0190f', max: w * 0.7 });
      fish(c, 58, 102, 30, '#7fa3a8', '#c0392b', 1);
      fish(c, w - 58, 102, 30, '#7fa3a8', '#c0392b', -1);
      wear(c, w, h, 131, 0.6);
    },
  },
  'peix.boat': {
    w: 320, h: 64,
    draw(c, w, h) {
      txt(c, 'N/M DONA SOCORRO', w / 2, h * 0.52, 36, { color: '#fff6e6', stroke: '#0a2f6a', sw: 2, max: w * 0.94 });
    },
  },
  'peix.menu': {
    w: 176, h: 224,
    draw: (c, w, h) => {
      menu(c, w, h, 'HOJE TEM', [['Pirarucu de casaca', '48'], ['Tambaqui na brasa', '45'], ['Jaraqui frito', '25'], ['Bolinho de piracuí', '15'], ['Caldeirada de bodó', '52'], ['Pimenta', 'cuidado']], { bg: '#14324f', head: GOLD, ink: '#fff', price: '#8fe3ff', frame: '#c9a15c' });
    },
  },
  'taca.main': {
    w: 576, h: 128,
    draw(c, w, h) {
      fillBg(c, w, h, '#ff8a1f', '#ef5a24');
      border(c, w, h, '#ffe39a', 7, 0, 10);
      txt(c, 'TACACÁ DA TIA NAZARÉ', w / 2, 52, 48, { color: '#fff', max: w * 0.88, shadow: '#7a1f05', depth: 5 });
      txt(c, 'treme a boca, alegra a alma', w / 2, 98, 30, { font: TEXT, color: '#fff6c8', max: w * 0.8 });
      wear(c, w, h, 141, 0.5);
    },
  },
  'taca.menu': {
    w: 176, h: 224,
    draw: (c, w, h) => {
      menu(c, w, h, 'CUIA CHEIA', [['Tacacá', '20'], ['Vatapá', '18'], ['Maniçoba', '25'], ['Camarão extra', '8'], ['Jambu extra', 'coragem'], ['Banquinho', 'grátis']], { bg: '#0f7a55', bg2: '#0b5f42', head: GOLD, ink: '#fff', price: '#fff27a', frame: '#ff6fae' });
    },
  },
  'acai.main': {
    w: 512, h: 144,
    draw(c, w, h) {
      fillBg(c, w, h, '#fff', '#efe2ff');
      border(c, w, h, '#5b1a80', 9, 0, 14);
      txt(c, 'AÇAÍ DO MANO', w / 2, 58, 64, { color: '#7a1fb0', color2: '#3f0f5e', max: w * 0.86, shadow: '#b8f06a', depth: 5 });
      txt(c, 'puro, com farinha e sem frescura', w / 2, 112, 29, { font: TEXT, color: FOREST, max: w * 0.86 });
      wear(c, w, h, 151, 0.4);
    },
  },
  'acai.menu': {
    w: 176, h: 224,
    draw: (c, w, h) => {
      menu(c, w, h, 'AÇAÍ', [['300 ml', '10'], ['500 ml', '15'], ['1 litro', '25'], ['com charque', '+12'], ['com granola', 'sai daqui'], ['bacaba', '14']], { bg: '#43125f', head: '#b8f06a', ink: '#fff', price: '#ffd23c', frame: '#b8f06a' });
    },
  },
  'kikao.main': {
    w: 512, h: 144,
    draw(c, w, h) {
      fillBg(c, w, h, '#ffd23c', '#ffb400');
      border(c, w, h, RED, 10, 0, 12);
      txt(c, 'KIKÃO DO BODÓ', w / 2, 58, 62, { color: RED, max: w * 0.86, stroke: '#fff', sw: 4, shadow: '#5a1f05', depth: 6 });
      txt(c, 'dois molhos e nenhum arrependimento', w / 2, 114, 27, { font: TEXT, color: INK, max: w * 0.86 });
      wear(c, w, h, 161, 0.5);
    },
  },
  'kikao.menu': {
    w: 176, h: 224,
    draw: (c, w, h) => {
      menu(c, w, h, 'KIKÃO', [['Simples', '8'], ['Completo', '12'], ['Duplo', '16'], ['Égua! (30 cm)', '22'], ['Guaraná', '5'], ['Guardanapo', '1 só']], { bg: '#2a1410', head: '#ff6a4a', ink: '#fff6e6', price: GOLD, frame: GOLD });
    },
  },

  // ---------------------------------------------------------------- ice factory
  'gelo.main': {
    w: 704, h: 128,
    draw(c, w, h) {
      fillBg(c, w, h, '#1688d8', '#0b5fae');
      txt(c, 'GELO ICEBERG DO NORTE', w / 2, h * 0.52, 62, { color: '#ffffff', color2: '#bfeaff', max: w * 0.9, shadow: '#062a5e', depth: 6 });
      for (let i = 0; i < 24; i++) poly(c, [[i * 30 - 2, 0], [i * 30 + 28, 0], [i * 30 + 13, 12 + ((i * 7) % 5) * 4]], '#e8f8ff');
    },
  },
  'gelo.mural': {
    w: 640, h: 320,
    draw(c, w, h) {
      fillBg(c, w, h, '#ffb347', '#ff7a4a');
      disc(c, 545, 70, 44, '#ffe27a');
      rays(c, 545, 70, 92, 14, 'rgba(255,226,122,.55)');
      for (let i = 0; i < 7; i++) {
        const x = i * 108 - 20;
        poly(c, [[x, 214], [x + 48, 128 + ((i * 37) % 40)], [x + 108, 214]], '#2f8f4a');
        poly(c, [[x + 40, 214], [x + 84, 150 + ((i * 23) % 30)], [x + 130, 214]], '#1f7a3a');
      }
      c.fillStyle = '#2aa3cf';
      c.fillRect(0, 210, w, 110);
      for (let i = 0; i < 12; i++) line(c, [[i * 58, 236 + (i % 3) * 22], [i * 58 + 26, 230 + (i % 3) * 22]], 'rgba(255,255,255,.55)', 4);
      poly(c, [[70, 262], [104, 216], [186, 206], [262, 220], [286, 264], [220, 290], [120, 286]], '#e8f8ff');
      poly(c, [[70, 262], [120, 286], [220, 290], [286, 264], [250, 306], [120, 304]], '#a8dcf2');
      // The penguin: sweating, fanning himself, still in charge.
      c.save();
      c.translate(176, 150);
      disc(c, 0, 14, 52, '#1c2230', 70);
      disc(c, 0, 26, 36, '#fff', 54);
      disc(c, 0, -56, 36, '#1c2230', 34);
      disc(c, 0, -46, 26, '#fff', 20);
      c.fillStyle = '#111';
      c.beginPath();
      c.roundRect(-31, -66, 28, 17, 6);
      c.roundRect(3, -66, 28, 17, 6);
      c.fill();
      line(c, [[-6, -60], [6, -60]], '#111', 4);
      poly(c, [[-11, -44], [11, -44], [0, -28]], '#ff9a2e');
      line(c, [[-46, -8], [-70, 26], [-58, 40]], '#1c2230', 17);
      line(c, [[46, -10], [78, -38]], '#1c2230', 17);
      poly(c, [[74, -34], [92, -92], [130, -70], [118, -28], [84, -26]], '#f3d08a');
      for (let i = 0; i < 4; i++) line(c, [[80, -34], [96 + i * 10, -84 + i * 14]], '#b98d4a', 3);
      disc(c, -20, 82, 20, '#ff9a2e', 9);
      disc(c, 20, 82, 20, '#ff9a2e', 9);
      for (const [x, y] of [[-46, -74], [-54, -48], [42, -86], [50, -58]]) {
        disc(c, x, y, 5, '#8fdcff');
        poly(c, [[x - 5, y - 1], [x + 5, y - 1], [x, y - 13]], '#8fdcff');
      }
      c.restore();
      txt(c, 'FRIO QUE NEM', 460, 176, 44, { color: '#fff', stroke: '#0b3f8e', sw: 6, max: 330 });
      txt(c, 'CORAÇÃO DO CONTRÁRIO', 460, 226, 44, { color: '#fff', stroke: '#0b3f8e', sw: 6, max: 340 });
      wear(c, w, h, 171, 1.2);
    },
  },
  'gelo.temp': {
    w: 160, h: 224,
    draw(c, w, h) {
      fillBg(c, w, h, '#fffdf4');
      border(c, w, h, '#0b5fae', 7, 0, 6);
      txt(c, 'LÁ FORA', 46, 32, 17, { color: RED, max: 74 });
      txt(c, 'AQUI', 118, 32, 17, { color: '#0b5fae' });
      for (const [x, f, col] of [[46, 0.92, RED], [118, 0.12, '#1688d8']] as const) {
        c.fillStyle = '#e4e0d4';
        c.beginPath();
        c.roundRect(x - 10, 50, 20, 104, 10);
        c.fill();
        c.fillStyle = col;
        c.fillRect(x - 5, 154 - 98 * f, 10, 98 * f);
        disc(c, x, 162, 17, col);
      }
      txt(c, '38°', 46, 200, 30, { color: RED });
      txt(c, '-10°', 118, 200, 30, { color: '#0b5fae' });
    },
  },
  'gelo.price': {
    w: 224, h: 96,
    draw(c, w, h) {
      fillBg(c, w, h, '#0b5fae');
      border(c, w, h, '#fff', 4, 5, 6);
      txt(c, 'BARRA · CUBO · ESCAMA', w / 2, 34, 24, { font: TEXT, color: '#fff', max: w * 0.86 });
      txt(c, 'leve antes que vire água', w / 2, 66, 22, { font: TEXT, color: '#bfeaff', max: w * 0.86 });
    },
  },
} satisfies Record<string, SignDef>;

export type SignKey = keyof typeof defs;
export const SIGNS: Record<SignKey, SignDef> = defs;
