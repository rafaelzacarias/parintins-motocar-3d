/** Decal atlas: everything printed, woven or engraved that is not paint. Fully opaque so mip-maps never fringe. */
import type { Team } from '../../core/contracts';
import { type Ctx, emblem, HEAD_FONT, Painter, type Rect, star, TEAM_PAINT, text, uvOf, uvRect } from './canvas';

const PLATE_FONT = "'Baloo 2 Variable', 'DIN Alternate', 'Arial Narrow', sans-serif";

export const ATLAS_W = 2048;
export const ATLAS_H = 1024;

export const DECAL = {
  plate: [0, 0, 512, 176],
  tyre: [512, 0, 512, 48],
  badge: [512, 48, 512, 64],
  vip: [512, 112, 512, 144],
  dial: [1024, 0, 256, 256],
  gauge: [1280, 0, 256, 256],
  flag: [1536, 0, 512, 352],
  shirtB: [0, 256, 480, 640],
  shirtF: [480, 256, 480, 640],
  crest: [960, 256, 128, 128],
  crew: [1088, 256, 256, 128],
  local: [1344, 256, 192, 128],
  helmet: [960, 384, 1088, 544],
  flap: [0, 896, 128, 128],
  powder: [128, 896, 384, 128],
  soda: [512, 896, 384, 128],
  radio: [896, 928, 192, 96],
  fuel: [1088, 928, 256, 96],
  arrows: [1344, 928, 256, 96],
  cube: [1600, 928, 96, 96],
  teamCloth: [1696, 928, 96, 96],
} as const satisfies Record<string, Rect>;

export type DecalId = keyof typeof DECAL;
export const decalUv = (id: DecalId, s: number, t: number) => uvOf(DECAL[id], ATLAS_W, ATLAS_H, s, t);
export const decalRect = (id: DecalId) => uvRect(DECAL[id], ATLAS_W, ATLAS_H);

function gauge(c: Ctx, w: number, max: number, step: number, unit: string, needle: number, red: number) {
  const R = w / 2;
  c.fillStyle = '#0c0e12';
  c.fillRect(0, 0, w, w);
  c.translate(R, R);
  const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
  c.strokeStyle = '#e8322c';
  c.lineWidth = 9;
  c.beginPath();
  c.arc(0, 0, R * 0.84, a0 + span * red, a0 + span);
  c.stroke();
  for (let v = 0; v <= max; v += step / 4) {
    const a = a0 + (v / max) * span, big = Math.abs(v / step - Math.round(v / step)) < 0.01;
    c.strokeStyle = '#f4f1e6';
    c.lineWidth = big ? 6 : 2.5;
    c.beginPath();
    c.moveTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9);
    c.lineTo(Math.cos(a) * R * (big ? 0.74 : 0.82), Math.sin(a) * R * (big ? 0.74 : 0.82));
    c.stroke();
    if (big) text(c, String(v), Math.cos(a) * R * 0.56, Math.sin(a) * R * 0.56, R * 0.2, R * 0.4, { fill: '#f4f1e6', weight: 700 });
  }
  text(c, unit, 0, R * 0.5, R * 0.17, R, { fill: '#ffc62e', weight: 700 });
  const a = a0 + needle * span;
  c.strokeStyle = '#ff5a26';
  c.lineWidth = 8;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-Math.cos(a) * R * 0.16, -Math.sin(a) * R * 0.16);
  c.lineTo(Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72);
  c.stroke();
  c.fillStyle = '#2a2d33';
  c.beginPath();
  c.arc(0, 0, R * 0.13, 0, 7);
  c.fill();
}

function shirt(c: Ctx, w: number, h: number, team: Team, back: boolean) {
  const T = TEAM_PAINT[team];
  c.fillStyle = T.main;
  c.fillRect(0, 0, w, h);
  // Tone-on-tone vertical stripes and a white sash with the team's dark edge, amateur-league style.
  c.fillStyle = team === 'garantido' ? 'rgba(120,4,10,.38)' : 'rgba(4,16,70,.42)';
  for (let i = 0; i < 6; i++) c.fillRect(w * (0.03 + i * 0.172), 0, w * 0.075, h);
  c.fillStyle = '#ffffff';
  c.fillRect(0, h * 0.905, w, h * 0.018);
  c.fillStyle = T.dark;
  c.fillRect(0, h * 0.94, w, h * 0.06);
  if (back) {
    text(c, 'CURUMIM', w / 2, h * 0.25, h * 0.085, w * 0.66, { fill: '#fff', font: HEAD_FONT, weight: 400, stroke: T.dark, lw: 4 });
    text(c, '13', w / 2, h * 0.52, h * 0.4, w * 0.62, { fill: '#fff', font: HEAD_FONT, weight: 400, stroke: T.dark, lw: 9 });
  } else {
    emblem(c, team, w * 0.68, h * 0.3, h * 0.05, '#fff', T.dark, 4);
    text(c, '13', w * 0.32, h * 0.31, h * 0.09, w * 0.3, { fill: '#fff', font: HEAD_FONT, weight: 400, stroke: T.dark, lw: 3 });
    c.fillStyle = '#fff';
    c.beginPath();
    c.roundRect(w * 0.16, h * 0.47, w * 0.68, h * 0.13, 12);
    c.fill();
    text(c, 'AÇAÍ DO MANO', w / 2, h * 0.538, h * 0.075, w * 0.6, { fill: '#5b1b86', font: HEAD_FONT, weight: 400 });
  }
}

function helmet(c: Ctx, w: number, h: number, team: Team) {
  // Equirectangular: u = 0.5 is the face, 0 and 1 the nape; v runs from the crown (top) down.
  const T = TEAM_PAINT[team];
  c.fillStyle = '#f6f3ea';
  c.fillRect(0, 0, w, h);
  c.fillStyle = T.main;
  c.fillRect(0, h * 0.63, w, h * 0.37);
  c.fillStyle = T.dark;
  c.fillRect(0, h * 0.605, w, h * 0.025);
  for (const u of [0, 0.5, 1]) {
    c.fillStyle = T.dark;
    c.fillRect(w * u - w * 0.052, 0, w * 0.104, h);
    c.fillStyle = T.main;
    c.fillRect(w * u - w * 0.042, 0, w * 0.084, h);
    c.fillStyle = '#ffc62e';
    c.fillRect(w * u - w * 0.008, 0, w * 0.016, h);
  }
  for (const u of [0.25, 0.75]) {
    emblem(c, team, w * u, h * 0.52, h * 0.075, T.main, '#ffffff', 5);
    text(c, 'PARINTINS', w * u, h * 0.7, h * 0.06, w * 0.2, { fill: '#fff', font: HEAD_FONT, weight: 400 });
  }
  // Small team sticker on the nape, slightly crooked.
  for (const u of [0.115, 0.885]) {
    c.save();
    c.translate(w * u, h * 0.47);
    c.rotate(0.12);
    c.fillStyle = '#ffc62e';
    c.beginPath();
    c.roundRect(-w * 0.052, -h * 0.045, w * 0.104, h * 0.09, 8);
    c.fill();
    text(c, u < 0.5 ? 'MOTOCAR' : 'SÓ DEUS', 0, 2, h * 0.052, w * 0.09, { fill: '#191512', font: HEAD_FONT, weight: 400 });
    c.restore();
  }
}

export function drawAtlas(p: Painter, team: Team) {
  const T = TEAM_PAINT[team];
  p.ctx.fillStyle = '#808080';
  p.ctx.fillRect(0, 0, ATLAS_W, ATLAS_H);
  p.region(DECAL.plate, (c, w, h) => {
    c.fillStyle = '#b9bdbf';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#1a1c1e';
    c.lineWidth = 6;
    c.strokeRect(8, 8, w - 16, h - 16);
    text(c, 'AM · PARINTINS', w / 2, h * 0.2, h * 0.17, w * 0.6, { fill: '#1a1c1e', weight: 700, spacing: 3 });
    text(c, 'BOI-1913', w / 2, h * 0.63, h * 0.62, w * 0.86, { fill: '#15171a', weight: 800, spacing: 6, font: PLATE_FONT });
  });
  p.region(DECAL.tyre, (c, w, h) => {
    c.fillStyle = '#1a1a1c';
    c.fillRect(0, 0, w, h);
    text(c, 'JARAQUI', w * 0.25, h * 0.54, h * 0.9, w * 0.42, { fill: '#f2f0e8', font: HEAD_FONT, weight: 400 });
    text(c, 'BARRO & PISTA', w * 0.75, h * 0.54, h * 0.72, w * 0.42, { fill: '#ffc62e', font: HEAD_FONT, weight: 400 });
  });
  p.region(DECAL.badge, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2b2d33');
    g.addColorStop(1, '#101114');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    text(c, 'TURBO BOIÚNA', w / 2, h * 0.54, h * 0.74, w * 0.92, { fill: '#ffd25a', font: HEAD_FONT, weight: 400, slant: 0.18 });
  });
  p.region(DECAL.vip, (c, w, h) => {
    c.fillStyle = T.dark;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ffc62e';
    c.lineWidth = 7;
    c.strokeRect(9, 9, w - 18, h - 18);
    text(c, 'CAMAROTE VIP', w / 2, h * 0.54, h * 0.5, w * 0.7, { fill: '#ffe27a', font: HEAD_FONT, weight: 400, shadow: 'rgba(0,0,0,.5)' });
    c.fillStyle = '#ffc62e';
    for (const x of [0.09, 0.91]) {
      star(c, w * x, h * 0.5, h * 0.17);
      c.fill();
    }
  });
  p.region(DECAL.dial, (c, w) => gauge(c, w, 120, 20, 'km/h', 0.04, 0.8));
  p.region(DECAL.gauge, (c, w) => gauge(c, w, 12, 2, 'x1000', 0.12, 0.72));
  p.region(DECAL.flag, (c, w, h) => {
    c.fillStyle = T.main;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h * 0.1);
    c.fillRect(0, h * 0.9, w, h * 0.1);
    c.fillStyle = '#ffc62e';
    c.fillRect(0, h * 0.1, w, h * 0.025);
    c.fillRect(0, h * 0.875, w, h * 0.025);
    c.fillStyle = 'rgba(0,0,0,.16)';
    c.beginPath();
    c.arc(w * 0.5, h * 0.5, h * 0.33, 0, 7);
    c.fill();
    emblem(c, team, w * 0.5, h * 0.5, h * 0.24, '#ffffff', T.dark, 7);
  });
  p.region(DECAL.shirtB, (c, w, h) => shirt(c, w, h, team, true));
  p.region(DECAL.shirtF, (c, w, h) => shirt(c, w, h, team, false));
  p.region(DECAL.helmet, (c, w, h) => helmet(c, w, h, team));
  p.region(DECAL.crest, (c, w, h) => {
    c.fillStyle = '#fff8ea';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = T.main;
    c.lineWidth = 9;
    c.strokeRect(8, 8, w - 16, h - 16);
    emblem(c, team, w / 2, h / 2, h * 0.27, T.main);
  });
  p.region(DECAL.crew, (c, w, h) => {
    c.fillStyle = '#ffc62e';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1b1917';
    c.fillRect(0, h * 0.7, w, h * 0.3);
    text(c, 'CURUMIM', w / 2, h * 0.37, h * 0.46, w * 0.88, { fill: '#1b1917', font: HEAD_FONT, weight: 400 });
    text(c, 'A BORDO', w / 2, h * 0.86, h * 0.26, w * 0.8, { fill: '#ffc62e', weight: 800, spacing: 4 });
  });
  p.region(DECAL.local, (c, w, h) => {
    c.fillStyle = '#157a3c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff6df';
    c.beginPath();
    c.ellipse(w / 2, h / 2, w * 0.45, h * 0.42, 0, 0, 7);
    c.fill();
    text(c, '100%', w / 2, h * 0.38, h * 0.36, w * 0.7, { fill: '#157a3c', font: HEAD_FONT, weight: 400 });
    text(c, 'DA ILHA', w / 2, h * 0.67, h * 0.24, w * 0.7, { fill: '#c9321f', weight: 800 });
  });
  p.region(DECAL.flap, (c, w, h) => {
    c.fillStyle = '#1a1a1c';
    c.fillRect(0, 0, w, h);
    emblem(c, team, w / 2, h * 0.46, h * 0.27, team === 'garantido' ? '#e0242b' : '#2f74ee', '#f4efe2', 5);
  });
  p.region(DECAL.powder, (c, w, h) => {
    c.fillStyle = '#7a1f12';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f7e2a8';
    c.fillRect(0, h * 0.14, w, h * 0.72);
    for (const x of [0.25, 0.75]) text(c, 'PÓ DE MAUÉS', w * x, h * 0.52, h * 0.34, w * 0.42, { fill: '#7a1f12', font: HEAD_FONT, weight: 400 });
  });
  p.region(DECAL.soda, (c, w, h) => {
    c.fillStyle = '#0f6b34';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#e02a24';
    c.fillRect(0, h * 0.24, w, h * 0.54);
    for (const x of [0.25, 0.75]) text(c, 'GUARANÁ', w * x, h * 0.53, h * 0.42, w * 0.42, { fill: '#fff6d8', font: HEAD_FONT, weight: 400, slant: 0.12 });
  });
  p.region(DECAL.radio, (c, w, h) => {
    c.fillStyle = '#d8d2c0';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b2b2b';
    for (let i = 0; i < 9; i++) c.fillRect(w * 0.05, h * (0.1 + i * 0.09), w * 0.46, h * 0.045);
    c.fillStyle = '#f0e2a0';
    c.fillRect(w * 0.58, h * 0.12, w * 0.36, h * 0.3);
    c.fillStyle = '#c22';
    c.fillRect(w * 0.74, h * 0.12, 3, h * 0.3);
    text(c, 'ALVORADA', w * 0.76, h * 0.58, h * 0.15, w * 0.36, { fill: '#333', weight: 800 });
    c.fillStyle = '#4a4a48';
    for (const x of [0.66, 0.84]) {
      c.beginPath();
      c.arc(w * x, h * 0.79, h * 0.11, 0, 7);
      c.fill();
    }
  });
  p.region(DECAL.fuel, (c, w, h) => {
    c.fillStyle = '#fff1d0';
    c.fillRect(0, 0, w, h);
    text(c, 'GASOLINA', w / 2, h * 0.4, h * 0.44, w * 0.88, { fill: '#b3170f', font: HEAD_FONT, weight: 400 });
    text(c, 'NÃO FUME', w / 2, h * 0.78, h * 0.26, w * 0.7, { fill: '#23201c', weight: 800, spacing: 2 });
  });
  p.region(DECAL.arrows, (c, w, h) => {
    // Reflective hazard tape: red and white diagonals.
    c.fillStyle = '#f3f0e8';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#d3161c';
    for (let x = -h; x < w + h; x += h * 0.66) {
      c.beginPath();
      c.moveTo(x, h);
      c.lineTo(x + h, 0);
      c.lineTo(x + h * 1.33, 0);
      c.lineTo(x + h * 0.33, h);
      c.fill();
    }
  });
  p.region(DECAL.cube, (c, w, h) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#141414';
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) c.fillRect((i * w) / 6, (j * h) / 6, w / 6, h / 6);
  });
  p.region(DECAL.teamCloth, (c, w, h) => {
    c.fillStyle = T.main;
    c.fillRect(0, 0, w, h);
  });
  p.texture.needsUpdate = true;
}
