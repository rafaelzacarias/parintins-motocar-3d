/** Paints the driver's shirts. Front and back are two panels of the atlas; sleeves, collar and legs are plain cloth (rider.ts). */
import type { Team } from '../../core/contracts';
import { onModel } from '../../gfx/face';
import { colorsOf, type DriverLook, pale } from '../look';
import { type Ctx, emblem, HEAD_FONT, star, TEAM_PAINT, text } from './canvas';

const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const mul = (c: number, k: number) => css([16, 8, 0].reduce((o, s) => o | (Math.min(255, Math.round(((c >> s) & 255) * k)) << s), 0));

export interface Garment {
  look: DriverLook;
  team: Team;
  /** Written across the back. */
  name: string;
}

/** `w` spans 43 cm and `h` 56.5 cm: hem at the bottom, shoulders at the top. */
type Print = (c: Ctx, w: number, h: number, g: Garment, back: boolean, cloth: number) => void;

const big = (c: Ctx, s: string, x: number, y: number, size: number, max: number, fill: string, edge?: string, lw = 4) =>
  text(c, s, x, y, size, max, { fill, font: HEAD_FONT, weight: 400, stroke: edge, lw: edge ? lw : 0 });

function buttons(c: Ctx, w: number, h: number, line: string, dot: string) {
  c.fillStyle = line;
  c.fillRect(w * 0.488, 0, w * 0.024, h);
  c.fillStyle = dot;
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.arc(w * 0.5, h * (0.2 + i * 0.135), w * 0.013, 0, 7);
    c.fill();
  }
}

function hibiscus(c: Ctx, x: number, y: number, r: number, turn: number, petal: string, vein: string) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  for (let i = 0; i < 5; i++) {
    c.rotate((Math.PI * 2) / 5);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-r * 0.62, -r * 0.3, -r * 0.62, -r * 1.05, 0, -r);
    c.bezierCurveTo(r * 0.62, -r * 1.05, r * 0.62, -r * 0.3, 0, 0);
    c.fillStyle = petal;
    c.fill();
    c.strokeStyle = vein;
    c.lineWidth = r * 0.07;
    c.stroke();
    c.beginPath();
    c.moveTo(0, -r * 0.15);
    c.lineTo(0, -r * 0.55);
    c.stroke();
  }
  c.strokeStyle = '#ffd23c';
  c.lineWidth = r * 0.14;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(r * 0.5, -r * 0.42);
  c.stroke();
  c.restore();
}

function leaf(c: Ctx, x: number, y: number, r: number, turn: number, fill: string, rib: string) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  c.moveTo(0, r);
  c.quadraticCurveTo(-r * 0.75, 0, 0, -r);
  c.quadraticCurveTo(r * 0.75, 0, 0, r);
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = rib;
  c.lineWidth = r * 0.07;
  c.beginPath();
  c.moveTo(0, r);
  c.lineTo(0, -r * 0.8);
  c.stroke();
  c.restore();
}

/** Tucunaré, the fish on every fisherman's shirt: three bars, and an eye painted on the tail. `L` long, looking right. */
function tucunare(c: Ctx, x: number, y: number, L: number) {
  c.save();
  c.translate(x, y);
  c.scale(L, L);
  c.lineJoin = 'round';
  const line = (w: number) => { c.lineWidth = w; c.strokeStyle = '#1c2412'; c.stroke(); };
  c.fillStyle = '#d8871e';
  c.beginPath();
  c.moveTo(-0.32, 0);
  c.quadraticCurveTo(-0.46, -0.16, -0.5, -0.15);
  c.quadraticCurveTo(-0.45, 0, -0.5, 0.15);
  c.quadraticCurveTo(-0.44, 0.15, -0.32, 0);
  c.moveTo(0.16, -0.15);
  c.quadraticCurveTo(0.02, -0.27, -0.12, -0.2);
  c.quadraticCurveTo(-0.2, -0.22, -0.27, -0.12);
  c.lineTo(-0.2, -0.08);
  c.fill();
  line(0.018);
  c.beginPath();
  c.moveTo(0.5, 0.03);
  c.quadraticCurveTo(0.34, -0.17, 0.08, -0.175);
  c.quadraticCurveTo(-0.16, -0.17, -0.34, -0.045);
  c.lineTo(-0.34, 0.045);
  c.quadraticCurveTo(-0.12, 0.17, 0.12, 0.165);
  c.quadraticCurveTo(0.36, 0.16, 0.5, 0.03);
  c.fillStyle = '#c9b42a';
  c.fill();
  line(0.018);
  c.fillStyle = '#f3e9b8';
  c.beginPath();
  c.moveTo(0.44, 0.08);
  c.quadraticCurveTo(0.1, 0.1, -0.24, 0.085);
  c.quadraticCurveTo(-0.08, 0.158, 0.12, 0.153);
  c.quadraticCurveTo(0.32, 0.15, 0.44, 0.08);
  c.fill();
  c.fillStyle = '#28331a';
  for (const [bx, bh] of [[0.17, 0.15], [0.03, 0.17], [-0.11, 0.14]]) {
    c.beginPath();
    c.moveTo(bx - 0.036, -bh);
    c.lineTo(bx + 0.036, -bh);
    c.lineTo(bx, bh * 0.42);
    c.fill();
  }
  for (const [ex, ey, a, b] of [[0.355, -0.035, '#e5231c', 0.036], [-0.29, -0.012, '#ffd23c', 0.042]] as const) {
    c.fillStyle = a;
    c.beginPath();
    c.arc(ex, ey, b, 0, 7);
    c.fill();
    c.fillStyle = '#14160e';
    c.beginPath();
    c.arc(ex, ey, b * 0.58, 0, 7);
    c.fill();
  }
  c.strokeStyle = '#1c2412';
  c.lineWidth = 0.014;
  c.beginPath();
  c.moveTo(0.49, 0.035);
  c.lineTo(0.39, 0.055);
  c.moveTo(0.27, -0.11);
  c.quadraticCurveTo(0.21, 0, 0.27, 0.11);
  c.stroke();
  c.restore();
}

const PRINTS: Record<DriverLook['top'], Print> = {
  /** Amateur-league jersey: tone-on-tone stripes, a sponsor, the number of the ox's day. */
  boi(c, w, h, { team, name }, back) {
    const T = TEAM_PAINT[team];
    c.fillStyle = team === 'garantido' ? 'rgba(120,4,10,.38)' : 'rgba(4,16,70,.42)';
    for (let i = 0; i < 6; i++) c.fillRect(w * (0.03 + i * 0.172), 0, w * 0.075, h);
    c.fillStyle = '#ffffff';
    c.fillRect(0, h * 0.905, w, h * 0.018);
    c.fillStyle = T.dark;
    c.fillRect(0, h * 0.94, w, h * 0.06);
    if (back) {
      big(c, name, w / 2, h * 0.25, h * 0.085, w * 0.66, '#fff', T.dark);
      big(c, '13', w / 2, h * 0.52, h * 0.4, w * 0.62, '#fff', T.dark, 9);
    } else {
      emblem(c, team, w * 0.68, h * 0.3, h * 0.05, '#fff', T.dark, 4);
      big(c, '13', w * 0.32, h * 0.31, h * 0.09, w * 0.3, '#fff', T.dark, 3);
      c.fillStyle = '#fff';
      c.beginPath();
      c.roundRect(w * 0.16, h * 0.47, w * 0.68, h * 0.13, 12);
      c.fill();
      big(c, 'AÇAÍ DO MANO', w / 2, h * 0.538, h * 0.075, w * 0.6, '#5b1b86');
    }
  },
  camiseta(c, w, h, { team }, back, cloth) {
    const T = TEAM_PAINT[team], ink = pale(cloth) ? T.main : '#fff6e2', dim = pale(cloth) ? '#2a211a' : '#ffd23c';
    c.fillStyle = mul(cloth, 0.78);
    c.fillRect(0, h * 0.945, w, h * 0.055);
    if (back) {
      big(c, 'FRETE?', w / 2, h * 0.36, h * 0.12, w * 0.58, ink);
      big(c, 'CHAMA.', w / 2, h * 0.49, h * 0.12, w * 0.58, ink);
      text(c, 'PARINTINS · AM', w / 2, h * 0.6, h * 0.05, w * 0.5, { fill: dim, weight: 800, spacing: 2 });
    } else {
      big(c, 'ÉGUA!', w / 2, h * 0.46, h * 0.19, w * 0.62, ink);
      c.strokeStyle = dim;
      c.lineWidth = h * 0.014;
      c.beginPath();
      c.moveTo(w * 0.24, h * 0.575);
      c.quadraticCurveTo(w * 0.5, h * 0.545, w * 0.76, h * 0.57);
      c.stroke();
    }
  },
  /** Armholes and neckline are skin; the cloth is what is left. */
  regata(c, w, h, { look, team }, back, cloth) {
    const ink = pale(cloth) ? TEAM_PAINT[team].main : '#fff6e2', trim = pale(cloth) ? mul(cloth, 0.72) : '#fff6e2', scoop = back ? 0.13 : 0.26;
    c.fillStyle = css(onModel(colorsOf(look, team).skin));
    c.fillRect(0, 0, w, h);
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(0, h * 0.44);
    c.bezierCurveTo(w * 0.17, h * 0.42, w * 0.24, h * 0.22, w * 0.265, 0);
    c.lineTo(w * 0.36, 0);
    c.bezierCurveTo(w * 0.37, h * scoop * 1.25, w * 0.63, h * scoop * 1.25, w * 0.64, 0);
    c.lineTo(w * 0.735, 0);
    c.bezierCurveTo(w * 0.76, h * 0.22, w * 0.83, h * 0.42, w, h * 0.44);
    c.lineTo(w, h);
    c.fillStyle = css(cloth);
    c.fill();
    c.strokeStyle = trim;
    c.lineWidth = w * 0.026;
    c.stroke();
    c.fillStyle = mul(cloth, 0.78);
    c.fillRect(0, h * 0.945, w, h * 0.055);
    if (back) emblem(c, team, w / 2, h * 0.5, h * 0.11, ink);
    else {
      big(c, 'TACACÁ', w / 2, h * 0.47, h * 0.105, w * 0.56, ink);
      big(c, 'CURA TUDO', w / 2, h * 0.575, h * 0.065, w * 0.5, ink);
    }
  },
  florida(c, w, h, _g, back, cloth) {
    const light = pale(cloth), petal = light ? '#e8432f' : '#fff3dc', vein = light ? '#a5241a' : '#f0a63c', green = light ? '#2f8a4c' : mul(cloth, 0.62), rib = light ? '#1d5e33' : mul(cloth, 0.42);
    for (const [x, y, r, t] of [[0.1, 0.2, 0.09, 0.6], [0.42, 0.1, 0.1, 2.2], [0.86, 0.24, 0.1, -0.7], [0.24, 0.45, 0.1, 1.5], [0.66, 0.4, 0.09, 0.2], [0.95, 0.56, 0.09, 2.6], [0.05, 0.66, 0.1, -0.5], [0.44, 0.66, 0.1, 0.9], [0.78, 0.75, 0.1, 1.9], [0.27, 0.86, 0.09, -0.9], [0.6, 0.93, 0.09, 0.4]]) leaf(c, x * w, y * h, r * h, t + (back ? 0.8 : 0), green, rib);
    for (const [x, y, r, t] of [[0.24, 0.24, 0.088, 0.3], [0.7, 0.16, 0.082, 1.1], [0.08, 0.43, 0.072, 0.7], [0.86, 0.42, 0.086, 0.1], [0.3, 0.62, 0.09, 1.7], [0.66, 0.6, 0.082, 0.5], [0.12, 0.84, 0.08, 1.2], [0.48, 0.84, 0.076, 0.2], [0.88, 0.88, 0.086, 0.9]]) hibiscus(c, (back ? 1 - x : x) * w, y * h, r * h, t, petal, vein);
    if (!back) buttons(c, w, h, mul(cloth, 0.8), '#fff8ea');
  },
  pesca(c, w, h, { look }, back, cloth) {
    const ink = pale(cloth) ? '#22303a' : '#ffffff';
    c.fillStyle = mul(cloth, 0.7);
    for (const s of [0, 1]) {
      c.beginPath();
      c.moveTo(s * w, 0);
      c.lineTo(s * w, h);
      c.lineTo((s ? 0.84 : 0.16) * w, h);
      c.quadraticCurveTo((s ? 0.95 : 0.05) * w, h * 0.5, (s ? 0.8 : 0.2) * w, 0);
      c.fill();
    }
    // The river, and what lives in it.
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      c.strokeStyle = pale(cloth) ? 'rgba(40,120,170,.5)' : 'rgba(255,255,255,.34)';
      c.lineWidth = h * 0.012;
      c.beginPath();
      for (let x = 0; x <= 24; x++) c.lineTo((x / 24) * w, h * (0.79 + i * 0.045) + Math.sin(x * 1.05 + i * 1.6) * h * 0.011);
      c.stroke();
    }
    if (back) {
      tucunare(c, w * 0.5, h * 0.6, w * 0.7);
      big(c, look.sex === 'f' ? 'PESCADORA' : 'PESCADOR', w / 2, h * 0.27, h * 0.078, w * 0.6, ink);
      big(c, 'NÃO MENTE', w / 2, h * 0.37, h * 0.078, w * 0.6, ink);
    } else {
      tucunare(c, w * 0.49, h * 0.54, w * 0.66);
      text(c, 'UV 50+', w * 0.68, h * 0.28, h * 0.055, w * 0.24, { fill: ink, weight: 800 });
      c.fillStyle = mul(cloth, 0.55);
      c.fillRect(w * 0.488, 0, w * 0.024, h * 0.24);
      c.fillStyle = '#e8ecef';
      c.fillRect(w * 0.482, h * 0.205, w * 0.036, h * 0.04);
    }
  },
  /** Registered with the city hall, number painted by the driver. */
  colete(c, w, h, _g, back, cloth) {
    const vest = '#ff7a12', dark = '#c9500a', tape = '#eef3f2';
    c.fillStyle = mul(cloth, 0.78);
    c.fillRect(0, h * 0.945, w, h * 0.055);
    c.beginPath();
    c.moveTo(-9, h * 0.9);
    c.lineTo(-9, h * 0.42);
    c.bezierCurveTo(w * 0.13, h * 0.4, w * 0.16, h * 0.2, w * 0.17, -9);
    c.lineTo(w * 0.36, -9);
    if (back) c.quadraticCurveTo(w * 0.5, h * 0.12, w * 0.64, -9);
    else {
      c.lineTo(w * 0.5, h * 0.36);
      c.lineTo(w * 0.64, -9);
    }
    c.lineTo(w * 0.83, -9);
    c.bezierCurveTo(w * 0.84, h * 0.2, w * 0.87, h * 0.4, w + 9, h * 0.42);
    c.lineTo(w + 9, h * 0.9);
    c.closePath();
    c.fillStyle = vest;
    c.fill();
    c.save();
    c.clip();
    for (const y of [0.5, 0.76]) {
      c.fillStyle = '#d8f02a';
      c.fillRect(0, h * (y - 0.012), w, h * 0.09);
      c.fillStyle = tape;
      c.fillRect(0, h * y, w, h * 0.066);
    }
    c.restore();
    c.strokeStyle = dark;
    c.lineWidth = w * 0.022;
    c.stroke();
    if (back) {
      big(c, 'MOTOCAR', w / 2, h * 0.24, h * 0.085, w * 0.54, '#fff', dark, 3);
      big(c, '013', w / 2, h * 0.395, h * 0.15, w * 0.5, '#fff', dark, 4);
      return;
    }
    c.fillStyle = dark;
    c.fillRect(w * 0.49, h * 0.36, w * 0.02, h * 0.54);
    c.fillStyle = '#fff8ea';
    c.fillRect(w * 0.64, h * 0.29, w * 0.16, h * 0.15);
    c.fillStyle = '#1b6b3a';
    c.fillRect(w * 0.64, h * 0.29, w * 0.16, h * 0.035);
    text(c, '013', w * 0.72, h * 0.385, h * 0.07, w * 0.13, { fill: '#1d1a17', font: HEAD_FONT, weight: 400 });
    c.fillStyle = '#ffd23c';
    star(c, w * 0.29, h * 0.36, h * 0.035);
    c.fill();
  },
};

export function shirt(c: Ctx, w: number, h: number, g: Garment, back: boolean) {
  const { cloth } = colorsOf(g.look, g.team);
  c.fillStyle = css(cloth);
  c.fillRect(0, 0, w, h);
  PRINTS[g.look.top](c, w, h, g, back, cloth);
}
