/** Illustrated city map: one pre-rendered base layer shared by the round minimap and the big phone map. */
import type { MarkerSpec } from '../core/contracts';
import { hash } from '../core/rng';
import { lotCorners, type Layout, type P2 } from '../world/layout';
import { DOCK, LAKE, terrainHeight } from '../world/terrain';
import { hex } from './dom';
import { drawIcon, PLACE_ICON } from './icons';
import { PIN_COLOR, type MapPin } from './contracts';

const X0 = -690, Z0 = -175, W = 1350, H = 1070, GRID = 5;

export const PLACE_COLOR: Record<string, string> = {
  garage: '#ffc21c', gasDepot: '#ff8a1f', fuel: '#3fa9f5', market: '#35c3d6', port: '#3d7fa6', cathedral: '#c98a4b', arena: '#c0229b', curral: '#e01f26', warehouse: '#e08a00', hospital: '#e2574c',
  airport: '#5b7f95', francesa: '#1f8fa8', park: '#2f9e55', pitch: '#4d9b3a', food: '#8d3bd1', ice: '#57bfe6', beach: '#e0a13a', village: '#7d8f2a', shop: '#c4662b',
};

export class CityBase {
  readonly canvas = document.createElement('canvas');
  constructor(layout: Layout, readonly scale: number) {
    this.canvas.width = Math.round(W * scale);
    this.canvas.height = Math.round(H * scale);
    const g = this.canvas.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(terrain(), 0, 0, this.canvas.width, this.canvas.height);
    g.scale(scale, scale);
    g.translate(-X0, -Z0);
    paintCity(g, layout);
  }

  /** Draws the base so that world (0, 0) maps to the current origin and one unit is one metre. */
  draw(g: CanvasRenderingContext2D, x: number, z: number, r: number) {
    const s = this.scale;
    const sx = Math.max(0, (x - r - X0) * s), sy = Math.max(0, (z - r - Z0) * s);
    const ex = Math.min(this.canvas.width, (x + r - X0) * s), ey = Math.min(this.canvas.height, (z + r - Z0) * s);
    if (ex <= sx || ey <= sy) return;
    g.drawImage(this.canvas, sx, sy, ex - sx, ey - sy, sx / s + X0, sy / s + Z0, (ex - sx) / s, (ey - sy) / s);
  }
}

/** Relief-shaded land and water at one pixel per metre, interpolated from a coarse height grid. */
function terrain(): HTMLCanvasElement {
  const nx = W / GRID + 1, nz = H / GRID + 1;
  const hs = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) hs[j * nx + i] = terrainHeight(X0 + i * GRID, Z0 + j * GRID);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(W, H);
  const d = img.data;
  for (let y = 0, k = 0; y < H; y++) {
    const gy = y / GRID, j = Math.min(nz - 2, gy | 0), fy = gy - j;
    for (let x = 0; x < W; x++, k += 4) {
      const gx = x / GRID, i = Math.min(nx - 2, gx | 0), fx = gx - i;
      const a = hs[j * nx + i], b = hs[j * nx + i + 1], c = hs[(j + 1) * nx + i], e = hs[(j + 1) * nx + i + 1];
      const h = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
      if (h < 0) {
        const t = Math.min(1, -h / 3.4);
        const rim = h > -0.5 ? 34 : 0;
        const wave = (x + 7 * Math.sin(y / 9)) % 26 < 1.4 && (y * 7 + x) % 90 < 34 ? 12 : 0;
        d[k] = 38 - 20 * t + rim + wave;
        d[k + 1] = 112 - 48 * t + rim + wave;
        d[k + 2] = 118 - 36 * t + rim + wave;
      } else if (h < 1.3) {
        d[k] = 214 - h * 30;
        d[k + 1] = 184 - h * 20;
        d[k + 2] = 124 - h * 30;
      } else {
        const sh = (a - b + (a - c)) * 5.5;
        d[k] = 40 + h * 1.2 + sh;
        d[k + 1] = 86 + h * 2.1 + sh;
        d[k + 2] = 52 + h * 0.8 + sh;
      }
      d[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return cv;
}

function paintCity(g: CanvasRenderingContext2D, L: Layout) {
  const path = (p: P2[], close = true) => {
    g.beginPath();
    for (let i = 0; i < p.length; i++) i ? g.lineTo(p[i][0], p[i][1]) : g.moveTo(p[i][0], p[i][1]);
    if (close) g.closePath();
  };
  g.lineCap = g.lineJoin = 'round';

  // Forest canopy outside town.
  for (let x = X0; x < X0 + W; x += 15) {
    for (let z = Z0; z < Z0 + H; z += 15) {
      if (x > -462 && x < 462 && z > 0 && z < 592) continue;
      const a = hash(x, z), b = hash(z, x);
      const px = x + a * 13, pz = z + b * 13;
      if (a < 0.16 || terrainHeight(px, pz) < 2.2) continue;
      const r = 4 + b * 4.5;
      g.fillStyle = 'rgba(8,30,18,.42)';
      g.beginPath();
      g.arc(px + 1.8, pz + 2.2, r, 0, 7);
      g.fill();
      g.fillStyle = a > 0.62 ? '#2f7a45' : a > 0.38 ? '#276a3d' : '#1f5a35';
      g.beginPath();
      g.arc(px, pz, r, 0, 7);
      g.fill();
    }
  }

  const road = (e: Layout['edges'][number]) => (e.surface === 'dirt' ? '#b56f41' : e.surface === 'wood' ? '#d6a763' : e.surface === 'concrete' ? '#8f948c' : e.width > 20 ? '#59625e' : '#39443f');
  for (const pass of [0, 1]) {
    for (const e of L.edges) {
      path(e.pts, false);
      g.lineWidth = e.width + (pass ? 0 : 5);
      g.strokeStyle = pass ? road(e) : e.city ? '#c9bfa6' : 'rgba(10,26,18,.55)';
      g.stroke();
    }
  }
  for (const e of L.edges) {
    if (e.name !== 'Pista de Pouso') continue;
    path(e.pts, false);
    g.lineWidth = 1.6;
    g.strokeStyle = '#fff3dc';
    g.setLineDash([12, 10]);
    g.stroke();
    g.setLineDash([]);
  }

  for (const b of L.blocks) {
    path(b.curb);
    g.fillStyle = '#cfc5ad';
    g.fill();
    path(b.inner);
    const k = Math.max(0, Math.min(1, b.cx / 320 + 0.5));
    g.fillStyle = b.kind === 'park' ? '#46a05b' : b.kind === 'pitch' ? '#b9854f' : `rgb(${Math.round(118 - 60 * k)},${Math.round(66 + 12 * k)},${Math.round(58 + 62 * k)})`;
    g.fill();
  }
  for (const l of L.lots) {
    if (l.kind === 'vacant') continue;
    path(lotCorners(l, -0.5));
    const v = hash(l.seed) * 16;
    g.fillStyle = l.team === 'garantido' ? `hsl(${358 + v * 0.4},${58 + v}%,${44 + v}%)` : `hsl(${212 + v * 0.5},${56 + v}%,${44 + v}%)`;
    g.fill();
  }
  for (const p of L.places) {
    path(lotCorners({ x: p.x + (Math.sin(p.heading) * p.d) / 2, z: p.z + (Math.cos(p.heading) * p.d) / 2, heading: p.heading, width: p.w, depth: p.d }));
    if (p.kind === 'park' || p.kind === 'pitch') continue;
    g.fillStyle = 'rgba(10,26,18,.4)';
    g.save();
    g.translate(1.6, 2);
    g.fill();
    g.restore();
    g.fillStyle = p.kind === 'francesa' ? 'rgba(214,167,99,.55)' : p.team === 'garantido' ? '#ff5a52' : p.team === 'caprichoso' ? '#4c93ff' : '#ffd98a';
    g.fill();
  }

  // Without the gangway and deck the GPS appears to send the driver into the river.
  const port = L.place('porto');
  g.fillStyle = '#d6a763';
  g.fillRect(port.x - DOCK.halfRamp, DOCK.z1, DOCK.halfRamp * 2, port.z - DOCK.z1);
  g.fillRect(port.x + DOCK.x0, DOCK.z0, DOCK.x1 - DOCK.x0, DOCK.z1 - DOCK.z0);

  // The arena: an oval split down the middle, like the real thing.
  const a = L.place('bumbodromo');
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(a.x, a.z, 72, 62, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2, s < 0 ? (3 * Math.PI) / 2 : Math.PI / 2);
    g.closePath();
    g.fillStyle = s < 0 ? '#e01f26' : '#1463d8';
    g.fill();
  }
  g.beginPath();
  g.ellipse(a.x, a.z, 40, 33, 0, 0, 7);
  g.fillStyle = '#ffe9b8';
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = '#fff3dc';
  g.beginPath();
  g.ellipse(a.x, a.z, 72, 62, 0, 0, 7);
  g.stroke();

  for (const t of L.trees) {
    const r = t.kind === 'palm' ? 2.1 : 3.1;
    g.fillStyle = 'rgba(8,30,18,.4)';
    g.beginPath();
    g.arc(t.x + 1, t.z + 1.2, r, 0, 7);
    g.fill();
    g.fillStyle = t.kind === 'palm' ? '#58b068' : '#3a9150';
    g.beginPath();
    g.arc(t.x, t.z, r, 0, 7);
    g.fill();
  }
  g.lineWidth = 2.4;
  g.strokeStyle = '#4f9f5e';
  for (const e of L.edges) {
    if (!e.median) continue;
    path(e.pts, false);
    g.stroke();
  }
}

// ------------------------------------------------------------ badges

const badges = new Map<string, Map<string, HTMLCanvasElement>>();

/** Round icon badge, cached per icon and colour; drawn at 64 px and scaled down. */
export function badge(name: string, color: string): HTMLCanvasElement {
  let m = badges.get(name);
  if (!m) badges.set(name, (m = new Map()));
  let c = m.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 72;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0b1511';
    g.beginPath();
    g.arc(36, 36, 35, 0, 7);
    g.fill();
    g.fillStyle = '#fff3dc';
    g.beginPath();
    g.arc(36, 36, 31, 0, 7);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.arc(36, 36, 26, 0, 7);
    g.fill();
    const light = lum(color) > 0.6;
    drawIcon(g, name, 36, 36, 36, light ? { a: '#10201a', b: color, c: '#8a2b12' } : undefined);
    m.set(color, c);
  }
  return c;
}

export function lum(c: string): number {
  const n = parseInt(c.slice(1), 16);
  return (((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255;
}

const colorHex = new Map<number, string>();
export const hexOf = (c: number) => {
  let s = colorHex.get(c);
  if (!s) colorHex.set(c, (s = hex(c)));
  return s;
};

export function playerArrow(g: CanvasRenderingContext2D, s: number) {
  g.beginPath();
  g.moveTo(0, -s);
  g.lineTo(s * 0.78, s * 0.82);
  g.lineTo(0, s * 0.42);
  g.lineTo(-s * 0.78, s * 0.82);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = s * 0.5;
  g.strokeStyle = '#0b1511';
  g.stroke();
  g.lineWidth = s * 0.2;
  g.fillStyle = '#ffc21c';
  g.fill();
  g.strokeStyle = '#fff3dc';
  g.stroke();
}

// ------------------------------------------------------------ minimap

interface MapState {
  x: number;
  z: number;
  heading: number;
  blips: { x: number; z: number; icon: MarkerSpec['icon']; color: number; major?: boolean }[];
  route: { x: number; z: number }[] | null;
  pin?: MapPin | null;
}

/** Landmarks always shown as small badges on the minimap. */
const MINI_PLACES = new Set(['garage', 'fuel', 'arena', 'gasDepot', 'hospital', 'curral', 'port', 'market', 'cathedral', 'airport', 'beach', 'village']);

export class MiniMap {
  readonly canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private size = 0;
  private radius = 95;
  private route: MapState['route'] = null;
  private path: Path2D | null = null;
  private sig = NaN;
  /** Milliseconds between two drawings: small screens can do with fewer. */
  rest = 0;
  private drawn = 0;
  private places: { x: number; z: number; b: HTMLCanvasElement }[];

  constructor(private base: CityBase, layout: Layout) {
    this.places = layout.places.filter((p) => MINI_PLACES.has(p.kind)).map((p) => ({ x: p.x, z: p.z, b: badge(PLACE_ICON[p.kind], p.team === 'caprichoso' ? '#1463d8' : PLACE_COLOR[p.kind]) }));
  }

  resize(px: number) {
    const n = Math.round(px * Math.min(2, devicePixelRatio || 1));
    if (n === this.size || n < 8) return;
    this.size = this.canvas.width = this.canvas.height = n;
    this.sig = NaN;
  }

  draw(m: MapState, kmh: number, now: number, dt: number) {
    const S = this.size;
    if (!S) return;
    this.radius += (Math.min(165, 88 + Math.abs(kmh) * 0.75) - this.radius) * Math.min(1, dt * 1.6);
    if (now - this.drawn < this.rest) return;
    let major = false;
    for (const b of m.blips) major ||= !!b.major;
    // Skip identical frames; a pulsing objective needs roughly 20 redraws a second.
    const sig = m.x * 7.3 + m.z * 13.7 + m.heading * 91.1 + this.radius * 3.1 + m.blips.length * 1e4 + (major ? Math.floor(now / 50) * 1e5 : 0);
    if (Math.abs(sig - this.sig) < 0.05 && m.route === this.route) return;
    this.sig = sig;
    this.drawn = now;
    if (m.route !== this.route) {
      this.route = m.route;
      this.path = m.route && m.route.length > 1 ? new Path2D() : null;
      if (this.path) m.route!.forEach((p, i) => (i ? this.path!.lineTo(p.x, p.z) : this.path!.moveTo(p.x, p.z)));
    }
    const g = this.g;
    const c = S / 2, cy = S * 0.6;
    const k = c / this.radius;
    const rot = m.heading - Math.PI;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#17444f';
    g.fillRect(0, 0, S, S);
    g.translate(c, cy);
    g.rotate(rot);
    g.scale(k, k);
    g.translate(-m.x, -m.z);
    this.base.draw(g, m.x, m.z, this.radius * 1.75);
    if (this.path) {
      g.lineJoin = g.lineCap = 'round';
      g.lineWidth = 11;
      g.strokeStyle = '#0b1511';
      g.stroke(this.path);
      g.lineWidth = 6.5;
      g.strokeStyle = '#ffc21c';
      g.stroke(this.path);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const rim = c * 0.87;
    const u = S / 200;
    for (const p of this.places) {
      const dx = p.x - m.x, dz = p.z - m.z;
      const x = c + (dx * cos - dz * sin) * k, y = cy + (dx * sin + dz * cos) * k;
      if (Math.hypot(x - c, y - c) > c * 0.95) continue;
      g.drawImage(p.b, x - 10 * u, y - 10 * u, 20 * u, 20 * u);
    }
    for (const b of m.blips) {
      const dx = b.x - m.x, dz = b.z - m.z;
      let x = (dx * cos - dz * sin) * k, y = cy - c + (dx * sin + dz * cos) * k;
      const d = Math.hypot(x, y);
      const out = d > rim;
      if (out) {
        if (!b.major) continue;
        x *= rim / d;
        y *= rim / d;
      }
      x += c;
      y += c;
      const r = (b.major ? 14 : 10.5) * u;
      const col = hexOf(b.color);
      if (b.major) {
        const t = (now % 1100) / 1100;
        g.globalAlpha = 1 - t;
        g.lineWidth = 3 * u;
        g.strokeStyle = col;
        g.beginPath();
        g.arc(x, y, r * (0.9 + t * 0.9), 0, 7);
        g.stroke();
        g.globalAlpha = 1;
        if (out) {
          const a = Math.atan2(y - c, x - c);
          g.save();
          g.translate(x, y);
          g.rotate(a);
          g.fillStyle = '#fff3dc';
          g.beginPath();
          g.moveTo(r * 1.5, 0);
          g.lineTo(r * 0.7, -r * 0.62);
          g.lineTo(r * 0.7, r * 0.62);
          g.fill();
          g.restore();
        }
      }
      g.drawImage(badge(b.icon, col), x - r, y - r, r * 2, r * 2);
    }
    g.save();
    g.translate(c, cy);
    playerArrow(g, 12.500 * u);
    g.restore();

    const nx = c + Math.sin(rot) * rim * 1.02, ny = c - Math.cos(rot) * rim * 1.02;
    g.fillStyle = '#0b1511';
    g.beginPath();
    g.arc(nx, ny, 9.500 * u, 0, 7);
    g.fill();
    g.fillStyle = '#fff3dc';
    g.font = `${Math.round(12 * u)}px Bungee, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', nx, ny + 0.500 * u);
  }
}

// ------------------------------------------------------------ big map

export interface Pin {
  x: number;
  z: number;
  icon: string;
  color: string;
  label?: string;
  hot?: boolean;
  /** Where a tap on it leads; null clears the player's own pin. */
  to: MapPin | null;
}

/** Pixels a finger may slip and still tap. */
const SLIP = 9;
/** Metres within which the player's pin and a job's are one and the same. */
const SAME = 11;

export class BigMap {
  readonly canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private cx = 0;
  private cz = 330;
  private k = 0.7;
  private fit = 0.7;
  private min = 0.4;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private queued = false;
  private touches = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  /** How far the finger went since it came down; Infinity once it cannot be a tap any more. */
  private slip = 0;
  private from = { x: 0, y: 0 };
  /** What there is to tap, in pixels, as last painted. */
  private hits: { x: number; y: number; r: number; act: () => void }[] = [];
  /** The player tapped a place, a job or a street, or (null) the pin that was there. */
  onPick: (to: MapPin | null) => void = () => {};
  pins: Pin[] = [];
  /** Corner covered by the zoom buttons. */
  tools = { w: 0, h: 0 };
  me: MapState | null = null;
  names: { river: string; lagoon: string; lake: string; you: string } = { river: '', lagoon: '', lake: '', you: '' };
  private streets: { name: string; x: number; z: number; a: number }[] = [];

  constructor(private base: CityBase, private layout: Layout) {
    const c = this.canvas;
    // A drag that starts near the side of the screen is not a swipe back to the previous page.
    c.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.slip = this.touches.size > 1 || e.button ? Infinity : 0;
      this.from = { x: e.clientX, y: e.clientY };
      this.pinch = 0;
    });
    c.addEventListener('pointermove', (e) => {
      const p = this.touches.get(e.pointerId);
      if (!p) return;
      this.slip = Math.max(this.slip, Math.hypot(e.clientX - this.from.x, e.clientY - this.from.y));
      if (this.touches.size === 1 && this.slip > SLIP) this.pan((p.x - e.clientX) / this.k, (p.y - e.clientY) / this.k);
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.touches.size === 2) {
        const [a, b] = [...this.touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const r = c.getBoundingClientRect();
        if (this.pinch) this.zoom(d / this.pinch, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        this.pinch = d;
      }
    });
    const up = (e: PointerEvent) => {
      this.touches.delete(e.pointerId);
      this.pinch = 0;
    };
    c.addEventListener('pointerup', (e) => {
      const tap = this.touches.has(e.pointerId) && this.slip <= SLIP;
      up(e);
      if (!tap) return;
      const r = c.getBoundingClientRect();
      this.tap(e.clientX - r.left, e.clientY - r.top);
    });
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(Math.exp(-e.deltaY * 0.0016), e.offsetX, e.offsetY);
    }, { passive: false });
    c.addEventListener('keydown', (e) => {
      if (e.key === '+' || e.key === '=') this.zoom(1.5);
      else if (e.key === '-') this.zoom(1 / 1.5);
    });

    const count = new Map<string, number>();
    for (const e of layout.edges) {
      if (e.length < 62 || e.name === 'Pista de Pouso') continue;
      const n = (count.get(e.name) ?? 0) + 1;
      count.set(e.name, n);
      if (e.city && n % 3 !== 2) continue;
      if (!e.city && n !== 1) continue;
      const i = e.pts.length >> 1;
      const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i];
      let a = Math.atan2(bz - az, bx - ax);
      if (a > Math.PI / 2) a -= Math.PI;
      if (a <= -Math.PI / 2) a += Math.PI;
      this.streets.push({ name: e.name, x: (ax + bx) / 2, z: (az + bz) / 2, a });
    }
  }

  resize(w: number, h: number) {
    if (w < 8 || h < 8) return;
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    const was = this.k <= this.fit * 1.001;
    this.fit = Math.max(w / 1080, h / 850);
    this.min = Math.min(w / 1180, h / 930);
    if (was && this.k > this.min * 1.001) this.k = this.fit;
    this.pan(0, 0);
  }

  /** Picks what is drawn at this point, else the nearest street. The keyboard and the gamepad aim with the middle of the map. */
  tap(px = this.w / 2, py = this.h / 2) {
    let best: (() => void) | null = null, near = 1;
    for (const h of this.hits) {
      const d = Math.hypot(h.x - px, h.y - py) / h.r;
      if (d <= near) { near = d; best = h.act; }
    }
    if (best) return best();
    const q = this.layout.nearestEdge(this.cx + (px - this.w / 2) / this.k, this.cz + (py - this.h / 2) / this.k);
    if (q.edge >= 0) this.onPick({ x: q.x, z: q.z, label: this.layout.edges[q.edge].name });
  }

  /** Returns false at the edge of the map. */
  pan(dx: number, dz: number): boolean {
    const { cx, cz } = this;
    const hw = this.w / 2 / this.k, hh = this.h / 2 / this.k;
    const lim = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
    this.cx = lim(this.cx + dx, X0 + hw + 20, X0 + W - hw - 20);
    this.cz = lim(this.cz + dz, Z0 + hh + 20, Z0 + H - hh - 20);
    this.invalidate();
    return Math.hypot(this.cx - cx, this.cz - cz) > 0.5;
  }

  zoom(f: number, px = this.w / 2, py = this.h / 2) {
    const k = Math.min(3.4, Math.max(this.min, this.k * f));
    const ox = (px - this.w / 2), oy = (py - this.h / 2);
    const dx = ox / this.k - ox / k, dz = oy / this.k - oy / k;
    this.k = k;
    this.pan(dx, dz);
  }

  /** Default zoom: the city fills the frame. */
  focusOn(x: number, z: number, k = this.fit) {
    this.k = Math.max(this.fit, k);
    this.cx = x;
    this.cz = z;
    this.pan(0, 0);
  }

  /** Resizing clears the canvas, so that path must repaint in the same frame. */
  flush() {
    this.paint();
  }

  invalidate() {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => {
      this.queued = false;
      this.paint();
    });
  }

  private paint() {
    const { g, k, w, h, dpr } = this;
    if (!w) return;
    const hits: typeof this.hits = (this.hits = []);
    const X = (x: number) => (x - this.cx) * k + w / 2;
    const Y = (z: number) => (z - this.cz) * k + h / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#17444f';
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(k, k);
    g.translate(-this.cx, -this.cz);
    this.base.draw(g, this.cx, this.cz, Math.max(w, h) / k);
    const route = this.me?.route;
    if (route && route.length > 1) {
      g.lineJoin = g.lineCap = 'round';
      g.beginPath();
      route.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)));
      g.lineWidth = 9 / k;
      g.strokeStyle = '#0b1511';
      g.stroke();
      g.lineWidth = 5 / k;
      g.strokeStyle = '#ffc21c';
      g.stroke();
    }
    g.restore();

    const text = (s: string, x: number, y: number, px: number, col: string, font = "'Baloo 2 Variable'", wt = 700) => {
      g.font = `${wt} ${px}px ${font}, sans-serif`;
      g.lineWidth = px * 0.32;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(9,20,15,.88)';
      g.strokeText(s, x, y);
      g.fillStyle = col;
      g.fillText(s, x, y);
    };
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const big = Math.max(13, Math.min(24, 20 * k));
    g.save();
    g.letterSpacing = '.22em';
    text(this.names.river.toUpperCase(), X(-20), Y(-78), big, '#a8e3dd', 'Bungee', 400);
    g.letterSpacing = '0px';
    text(this.names.lake, X(LAKE.x), Y(LAKE.z), big * 0.62, '#c9f0ea');
    g.restore();

    if (k > 1.05) {
      const px = Math.min(15, 6.6 * k);
      for (const s of this.streets) {
        const x = X(s.x), y = Y(s.z);
        if (x < -80 || y < -80 || x > w + 80 || y > h + 80) continue;
        g.save();
        g.translate(x, y);
        g.rotate(s.a);
        g.font = `700 ${px}px 'Baloo 2 Variable', sans-serif`;
        g.fillStyle = '#e9dfc6';
        g.fillText(s.name, 0, 0.5);
        g.restore();
      }
    }

    const r = Math.max(10, Math.min(17, 12 * k));
    const small = this.w < 520;
    for (const p of [...this.layout.places, ...this.layout.shops]) {
      const x = X(p.x), y = Y(p.z);
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
      const col = p.team === 'caprichoso' ? '#1463d8' : p.team === 'garantido' ? '#e01f26' : PLACE_COLOR[p.kind];
      g.drawImage(badge(p.kind === 'curral' ? (p.team === 'caprichoso' ? 'boiC' : 'boiG') : PLACE_ICON[p.kind], col), x - r, y - r, r * 2, r * 2);
      const { stop } = 'lot' in p ? p.lot : p;
      hits.push({ x, y, r: r + 3, act: () => this.onPick({ x: stop.x, z: stop.z, label: p.name }) });
      // Shops are many and close together: their names wait for a closer look.
      if (k > (small ? 0.95 : 0.8) * ('lot' in p ? 1.6 : 1)) text(p.name, x, y + r + 8, Math.max(10.5, Math.min(14, 11 * k)), '#fff3dc');
    }
    for (const b of this.me?.blips ?? []) {
      const q = b.major ? r * 1.25 : r;
      g.drawImage(badge(b.icon, hexOf(b.color)), X(b.x) - q, Y(b.z) - q, q * 2, q * 2);
    }
    const pin = this.me?.pin;
    const own = pin && this.pins.find((p) => Math.hypot(p.x - pin.x, p.z - pin.z) < SAME);
    const pins = pin ? [...this.pins.filter((p) => p !== own), { ...(own ?? { icon: 'drop', color: hexOf(PIN_COLOR) }), x: pin.x, z: pin.z, label: pin.label, hot: true, to: null }] : this.pins;
    for (const p of pins) {
      const x = X(p.x), y = Y(p.z), q = p.hot ? 21 : 16;
      // Jobs beyond the frame, or so near its edge that the pin would be cut, wait at the edge and point the way.
      const ey = y < q * 1.55 ? Math.max(20, y + 20) : Math.min(h - 20, y);
      const ex = Math.min(w - 20 - (ey < this.tools.h + 14 ? this.tools.w : 0), Math.max(20, x));
      if (Math.abs(ex - x) > 4 || Math.abs(ey - y) > 19) {
        g.save();
        g.translate(ex, ey);
        g.rotate(Math.atan2(y - ey, x - ex));
        g.beginPath();
        g.moveTo(19, 0);
        g.lineTo(9, -8);
        g.lineTo(9, 8);
        g.fillStyle = '#ffd23c';
        g.fill();
        g.restore();
        g.drawImage(badge(p.icon, p.color), ex - 12, ey - 12, 24, 24);
        hits.push({ x: ex, y: ey, r: 20, act: () => this.focusOn(p.x, p.z, k) });
        continue;
      }
      g.fillStyle = '#0b1511';
      g.beginPath();
      g.moveTo(x, y + 2);
      g.lineTo(x - q * 0.62, y - q * 1.1);
      g.lineTo(x + q * 0.62, y - q * 1.1);
      g.fill();
      if (!p.to) {
        g.fillStyle = hexOf(PIN_COLOR);
        g.beginPath();
        g.arc(x, y - q * 1.55, q + 4, 0, 7);
        g.fill();
      }
      g.drawImage(badge(p.icon, p.color), x - q, y - q * 2.55, q * 2, q * 2);
      hits.push({ x, y: y - q * 1.3, r: q + 8, act: () => this.onPick(p.to) });
      if (p.hot && p.label) text(p.label, x, y - q * 2.55 - 9, 15, '#ffd23c', 'Bungee', 400);
    }
    if (this.me) {
      const x = X(this.me.x), y = Y(this.me.z);
      g.fillStyle = 'rgba(255,194,28,.28)';
      g.beginPath();
      g.arc(x, y, 24, 0, 7);
      g.fill();
      g.save();
      g.translate(x, y);
      g.rotate(Math.PI - this.me.heading);
      playerArrow(g, 13);
      g.restore();
      text(this.names.you, x, y + 27, 13, '#ffd23c', 'Bungee', 400);
    }
  }
}
