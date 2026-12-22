/** Small 2D-canvas helpers shared by the livery and decal painters. */
import * as THREE from 'three';
import type { Team } from '../../core/contracts';

export type Ctx = CanvasRenderingContext2D;
export type Rect = readonly [x: number, y: number, w: number, h: number];

export const HEAD_FONT = 'Bungee, Impact, sans-serif';
export const TEXT_FONT = "'Baloo 2 Variable', 'Baloo 2', 'Trebuchet MS', sans-serif";

export const TEAM_PAINT: Record<Team, { main: string; dark: string; light: string; hex: number; darkHex: number }> = {
  garantido: { main: '#dc1820', dark: '#7d0b11', light: '#ffffff', hex: 0xdc1820, darkHex: 0x7d0b11 },
  caprichoso: { main: '#1557d0', dark: '#0a2a70', light: '#ffffff', hex: 0x1557d0, darkHex: 0x0a2a70 },
};

export class Painter {
  readonly canvas = document.createElement('canvas');
  readonly ctx: Ctx;
  readonly texture: THREE.CanvasTexture;
  constructor(readonly w: number, readonly h: number) {
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  /** Runs `fn` with the origin at the rect's corner and everything clipped to it. */
  region(r: Rect, fn: (c: Ctx, w: number, h: number) => void) {
    const c = this.ctx;
    c.save();
    c.beginPath();
    c.rect(r[0], r[1], r[2], r[3]);
    c.clip();
    c.translate(r[0], r[1]);
    fn(c, r[2], r[3]);
    c.restore();
  }

  dispose() {
    this.texture.dispose();
    this.canvas.width = this.canvas.height = 1;
  }
}

/** UV of the point (s, t) of a rect, t measured from its bottom edge. Kept half a texel inside. */
export const uvOf = (r: Rect, W: number, H: number, s: number, t: number): [number, number] => {
  const x = r[0] + Math.min(r[2] - 1, Math.max(1, s * r[2])), y = r[1] + Math.min(r[3] - 1, Math.max(1, (1 - t) * r[3]));
  return [x / W, 1 - y / H];
};

export const uvRect = (r: Rect, W: number, H: number): [number, number, number, number] => {
  const a = uvOf(r, W, H, 0, 0), b = uvOf(r, W, H, 1, 1);
  return [a[0], a[1], b[0], b[1]];
};

export function heart(c: Ctx, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x, y + s * 0.95);
  c.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.95, y - s * 1.15, x, y - s * 0.42);
  c.bezierCurveTo(x + s * 0.95, y - s * 1.15, x + s * 1.5, y - s * 0.1, x, y + s * 0.95);
  c.closePath();
}

export function star(c: Ctx, x: number, y: number, s: number, rot = 0) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? s * 0.42 : s;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
}

/** Team crest: heart for the white ox, star for the black one. */
export function emblem(c: Ctx, team: Team, x: number, y: number, s: number, fill: string, stroke?: string, lw = s * 0.16) {
  if (team === 'garantido') heart(c, x, y, s * 0.9);
  else star(c, x, y, s * 1.08);
  if (stroke) {
    c.lineWidth = lw * 2;
    c.lineJoin = 'round';
    c.strokeStyle = stroke;
    c.stroke();
  }
  c.fillStyle = fill;
  c.fill();
}

export interface TextOpts {
  font?: string;
  weight?: number | string;
  fill: string | CanvasGradient;
  stroke?: string;
  lw?: number;
  shadow?: string;
  /** Shadow offset as a fraction of the size. */
  drop?: number;
  slant?: number;
  align?: CanvasTextAlign;
  /** Extra pixels between letters. */
  spacing?: number;
}

/** Text squeezed to fit `maxW`, centred on y. Returns the drawn width. */
export function text(c: Ctx, s: string, x: number, y: number, size: number, maxW: number, o: TextOpts): number {
  c.save();
  c.font = `${o.weight ?? 800} ${size}px ${o.font ?? TEXT_FONT}`;
  if (o.spacing) c.letterSpacing = `${o.spacing}px`;
  const w0 = c.measureText(s).width, k = Math.min(1, maxW / w0);
  c.translate(x, y);
  c.transform(k, 0, -(o.slant ?? 0), 1, 0, 0);
  c.textAlign = o.align ?? 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const d = size * (o.drop ?? 0.07);
  if (o.shadow) {
    c.fillStyle = c.strokeStyle = o.shadow;
    c.lineWidth = (o.lw ?? 0) * 2;
    if (o.lw) c.strokeText(s, d, d);
    c.fillText(s, d, d);
  }
  if (o.stroke && o.lw) {
    c.strokeStyle = o.stroke;
    c.lineWidth = o.lw * 2;
    c.strokeText(s, 0, 0);
  }
  c.fillStyle = o.fill;
  c.fillText(s, 0, 0);
  c.restore();
  return w0 * k;
}

/** Sign painter's scroll: a curl that thins out, mirrored by `dir`. */
export function flourish(c: Ctx, x: number, y: number, s: number, dir: 1 | -1, color: string, lw: number) {
  c.save();
  c.translate(x, y);
  c.scale(dir * s, s);
  c.strokeStyle = color;
  c.lineCap = 'round';
  c.lineWidth = lw / s;
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(0.35, -0.55, 0.95, -0.5, 1.05, -0.05);
  c.bezierCurveTo(1.1, 0.25, 0.72, 0.3, 0.7, 0.06);
  c.moveTo(0.1, 0.06);
  c.bezierCurveTo(0.45, 0.5, 1.1, 0.62, 1.55, 0.2);
  c.bezierCurveTo(1.75, 0.0, 1.55, -0.22, 1.4, -0.06);
  c.stroke();
  c.fillStyle = color;
  for (const [px, py, r] of [[0.03, 0.02, 0.09], [1.72, -0.18, 0.05], [0.58, -0.6, 0.045]] as const) {
    c.beginPath();
    c.arc(px, py, r, 0, 7);
    c.fill();
  }
  c.restore();
}

/** Runs `draw` now and again once the web fonts have arrived. */
export function withFonts(draw: () => void, alive: () => boolean) {
  draw();
  const specs = ["40px 'Bungee'", "800 40px 'Baloo 2 Variable'"];
  if (document.fonts && specs.some((s) => !document.fonts.check(s))) {
    void Promise.all(specs.map((s) => document.fonts.load(s))).then((loaded) => {
      if (alive() && loaded.some((l) => l.length)) draw();
    }, () => undefined);
  }
}
