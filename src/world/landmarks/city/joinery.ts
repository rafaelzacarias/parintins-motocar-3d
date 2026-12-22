/** Doors, windows and railings. Openings sit on a wall whose outer face is the plane z of the current frame. */
import type { MatName } from '../../../gfx/materials';
import type { P2 } from '../../layout';
import { type B, rbox, shade } from './shapes';
import type { Site } from './site';

const seed = (s: Site) => s.rng.int(0x202020, 0xffffff);

export interface WindowOpts {
  frame?: number;
  shutters?: number;
  sill?: boolean;
  /** Iron grid in front of the glass. */
  grid?: boolean;
  bars?: number;
  rotY?: number;
}

/** Framed window; (x, y) is the middle of its lower edge. */
export function windowUnit(s: Site, x: number, y: number, z: number, w: number, h: number, o: WindowOpts = {}) {
  s.in(x, y, z, o.rotY ?? 0, () => {
    const d = s.d, frame = { color: o.frame ?? 0xfffaf0 };
    d.quad('windowDark', [-w / 2, 0, 0.015], [w / 2, 0, 0.015], [w / 2, h, 0.015], [-w / 2, h, 0.015], { color: seed(s) });
    for (const q of [-1, 1]) d.box('woodPainted', (q * w) / 2, -0.04, 0.03, 0.09, h + 0.08, 0.1, frame);
    d.box('woodPainted', 0, h - 0.02, 0.03, w + 0.12, 0.1, 0.12, { ...frame, bottom: true });
    d.box('woodPainted', 0, h * 0.62, 0.025, w, 0.05, 0.05, { ...frame, bottom: true });
    const n = o.bars ?? Math.max(1, Math.round(w / 0.7));
    for (let i = 1; i < n; i++) d.box('woodPainted', -w / 2 + (w * i) / n, 0, 0.025, 0.05, h, 0.05, frame);
    rbox(d, 'woodPainted', 0, -0.1, o.sill ? 0.1 : 0.05, w + 0.24, 0.09, o.sill ? 0.26 : 0.14, 0.02, { ...frame, under: true });
    if (o.grid) {
      for (let i = 0; i <= 6; i++) d.box('metalPaint', -w / 2 + (w * i) / 6, 0, 0.1, 0.02, h, 0.02, { color: 0xf0eee6 });
      for (const q of [0.12, 0.5, 0.88]) d.box('metalPaint', 0, h * q, 0.1, w, 0.025, 0.025, { color: 0xf0eee6 });
    }
    if (o.shutters !== undefined) for (const q of [-1, 1]) louvre(d, q * (w / 2 + w * 0.26), 0, 0.055, w * 0.47, h, o.shutters);
  });
}

/** Louvred wooden leaf. */
export function louvre(b: B, x: number, y: number, z: number, w: number, h: number, color: number) {
  const c = { color };
  for (const q of [-1, 1]) b.box('woodPainted', x + q * (w / 2 - 0.035), y, z, 0.07, h, 0.045, c);
  for (const q of [0, 0.5, 1]) b.box('woodPainted', x, y + q * (h - 0.09), z, w, 0.09, 0.045, { ...c, bottom: true });
  const n = Math.max(4, Math.round(h / 0.11));
  for (let i = 0; i < n; i++) {
    b.push(x, y + 0.08 + ((h - 0.14) * i) / n, z - 0.01, 0, 0.55);
    b.box('woodPainted', 0, 0, 0, w - 0.12, 0.085, 0.012, { color: shade(color, i % 2 ? 0.8 : 0.9) });
    b.pop();
  }
}

export interface DoorOpts {
  color?: number;
  frame?: number;
  double?: boolean;
  /** Leaf opening in radians; shows a warm or dark interior behind. */
  ajar?: number;
  lit?: number;
  glass?: boolean;
  solid?: boolean;
}

/** Panelled door with frame, threshold and knob; (x, y) is the middle of the threshold. */
export function doorway(s: Site, x: number, y: number, z: number, w: number, h: number, o: DoorOpts = {}) {
  s.in(x, y, z, 0, () => {
    const d = s.d, frame = { color: o.frame ?? 0xfffaf0 }, color = o.color ?? 0x2f7fd0;
    for (const q of [-1, 1]) d.box('woodPainted', q * (w / 2 + 0.05), 0, 0.04, 0.11, h + 0.1, 0.12, frame);
    d.box('woodPainted', 0, h, 0.04, w + 0.24, 0.12, 0.14, { ...frame, bottom: true });
    if (o.ajar) d.quad('windowDark', [-w / 2, 0, 0.012], [w / 2, 0, 0.012], [w / 2, h, 0.012], [-w / 2, h, 0.012], { color: o.lit ?? seed(s) });
    const leaves = o.double ? 2 : 1, lw = w / leaves;
    for (let i = 0; i < leaves; i++) {
      const hinge = i === 0 ? -1 : 1;
      d.push((hinge * w) / 2, 0, 0.05, -hinge * (o.ajar ?? 0) * -1);
      const c = (-hinge * lw) / 2;
      if (o.glass) {
        d.quad('windowDark', [c - lw / 2 + 0.06, 0.1, 0], [c + lw / 2 - 0.06, 0.1, 0], [c + lw / 2 - 0.06, h - 0.08, 0], [c - lw / 2 + 0.06, h - 0.08, 0], { color: seed(s) });
        for (const q of [-1, 1]) d.box('metalPaint', c + q * (lw / 2 - 0.035), 0, 0, 0.07, h, 0.05, { color });
        for (const q of [0, h * 0.42, h - 0.09]) d.box('metalPaint', c, q, 0, lw, 0.09, 0.05, { color, bottom: true });
      } else {
        d.box('woodPainted', c, 0, 0, lw - 0.02, h, 0.045, { color });
        for (const [py, ph] of [[0.14, h * 0.32], [h * 0.46, h * 0.44]]) {
          rbox(d, 'woodPainted', c, py, 0.02, lw * 0.72, ph, 0.03, 0.02, { color: shade(color, 0.8), under: true });
          rbox(d, 'woodPainted', c, py + 0.06, 0.03, lw * 0.52, ph - 0.12, 0.03, 0.02, { color: shade(color, 1.12), under: true });
        }
      }
      d.sphere('metalPaint', c - hinge * (lw / 2 - 0.08), h * 0.45, 0.05, 0.035, 0.035, 0.035, 7, { color: 0xe0b84a });
      d.pop();
    }
    d.box('woodPainted', 0, 0, 0.1, w + 0.1, 0.03, 0.22, { color: shade(o.frame ?? 0xfffaf0, 0.7) });
  });
}

/** Balustrade along a polyline: posts, balusters and a wide handrail. */
export function railing(b: B, m: MatName, pts: P2[], y: number, h: number, o: { color: number; rail?: number; gap?: number; cross?: boolean } = { color: 0xffffff }) {
  const gap = o.gap ?? 0.16;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az), rot = Math.atan2(bx - ax, bz - az);
    b.push((ax + bx) / 2, y, (az + bz) / 2, rot);
    b.box(m, 0, h - 0.07, 0, 0.1, 0.07, len + 0.06, { color: o.rail ?? o.color, bottom: true });
    b.box(m, 0, 0.09, 0, 0.055, 0.06, len, { color: o.rail ?? o.color, bottom: true });
    if (o.cross) {
      const n = Math.max(1, Math.round(len / 1.1)), l = len / n;
      for (let k = 0; k < n; k++) {
        const c = -len / 2 + l * (k + 0.5), a = Math.atan2(h - 0.2, l);
        for (const q of [1, -1]) {
          b.push(0, 0.14 + (h - 0.2) / 2, c, 0, q * a);
          b.box(m, 0, -0.025, 0, 0.04, 0.05, Math.hypot(l, h - 0.2) * 0.97, { color: o.color, bottom: true });
          b.pop();
        }
        b.box(m, 0, 0, c - l / 2, 0.07, h - 0.05, 0.07, { color: o.rail ?? o.color });
      }
    } else {
      const n = Math.max(1, Math.round(len / gap));
      for (let k = 0; k <= n; k++) b.box(m, 0, 0.12, -len / 2 + (len * k) / n, 0.035, h - 0.18, 0.05, { color: o.color, skip: '+y' });
    }
    b.pop();
  }
}
