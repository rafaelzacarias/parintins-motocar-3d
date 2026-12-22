/** Flat shapes painted on the ground in a local (u = right, v = forward) frame, plus a small stroke font. */
import { hash } from '../../core/rng';
import type { P2 } from '../layout';
import type { Ground } from './ground';
import { rgb } from './meshbuf';

/** Lift of the first paint coat and of each coat over it. */
const COAT0 = 0.01;
const COAT = 0.004;

export class Painter {
  private fx: number;
  private fz: number;
  private k = 0;

  /** (x, z) is the local origin; `heading` is the direction of +v, i.e. the reading direction of a driver going that way. */
  constructor(private g: Ground, readonly x: number, readonly z: number, readonly heading: number) {
    this.fx = Math.sin(heading);
    this.fz = Math.cos(heading);
  }

  at(u: number, v: number): P2 {
    return [this.x - this.fz * u + this.fx * v, this.z + this.fx * u + this.fz * v];
  }

  /** Same frame moved by (u, v), optionally turned (clockwise seen from above is negative). */
  moved(u: number, v: number, turn = 0): Painter {
    const [x, z] = this.at(u, v);
    return new Painter(this.g, x, z, this.heading + turn);
  }

  private wear(color: number): number {
    const f = 0.9 + 0.12 * hash(this.x + this.k++, this.z, color);
    const [r, g, b] = rgb(color);
    const c = (n: number) => Math.round(Math.min(1, n * f) ** (1 / 2.2) * 255);
    return (c(r) << 16) | (c(g) << 8) | c(b);
  }

  convex(pts: readonly P2[], color: number, coat = 0) {
    this.g.drape('roadPaint', pts.map(([u, v]) => this.at(u, v)), COAT0 + coat * COAT, { color: this.wear(color) });
  }

  shape(pts: readonly P2[], color: number, coat = 0) {
    this.g.drapeAny('roadPaint', pts.map(([u, v]) => this.at(u, v)), COAT0 + coat * COAT, { color: this.wear(color) });
  }

  rect(u0: number, v0: number, u1: number, v1: number, color: number, coat = 0) {
    this.convex([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], color, coat);
  }

  /** Straight stroke with square ends. */
  line(a: P2, b: P2, w: number, color: number, coat = 0, cap = 0) {
    this.convex(strokeQuad(a, b, w, cap), color, coat);
  }

  disc(u: number, v: number, r: number, color: number, coat = 0, seg = 20, a0 = 0, a1 = Math.PI * 2) {
    const full = a1 - a0 > 6.28;
    const n = full ? seg : seg + 1;
    this.convex(Array.from({ length: n }, (_, i): P2 => { const a = a0 + ((a1 - a0) * i) / seg; return [u + Math.cos(a) * r, v + Math.sin(a) * r]; }), color, coat);
  }

  ring(u: number, v: number, r0: number, r1: number, color: number, coat = 0, seg = 24, a0 = 0, a1 = Math.PI * 2) {
    for (let i = 0; i < seg; i++) {
      const p = a0 + ((a1 - a0) * i) / seg, q = a0 + ((a1 - a0) * (i + 1)) / seg;
      this.convex([[u + Math.cos(p) * r0, v + Math.sin(p) * r0], [u + Math.cos(p) * r1, v + Math.sin(p) * r1], [u + Math.cos(q) * r1, v + Math.sin(q) * r1], [u + Math.cos(q) * r0, v + Math.sin(q) * r0]], color, coat);
    }
  }

  /** Triangles pointing along +v (or outwards) in a row from u0 to u1. */
  teeth(u0: number, u1: number, v: number, h: number, n: number, color: number, coat = 0) {
    const w = (u1 - u0) / n;
    for (let i = 0; i < n; i++) this.convex([[u0 + i * w, v], [u0 + (i + 1) * w, v], [u0 + (i + 0.5) * w, v + h]], color, coat);
  }

  text(t: string, u: number, v: number, h: number, w: number, thick: number, color: number, coat = 0) {
    for (const q of strokeText(t, h, w, thick)) this.convex(q.map(([a, b]): P2 => [u + a, v + b]), color, coat);
  }
}

function strokeQuad(a: P2, b: P2, w: number, cap: number): P2[] {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  const ex = (dx / l) * cap, ey = (dy / l) * cap;
  const nx = (-dy / l) * (w / 2), ny = (dx / l) * (w / 2);
  return [[a[0] - ex + nx, a[1] - ey + ny], [b[0] + ex + nx, b[1] + ey + ny], [b[0] + ex - nx, b[1] + ey - ny], [a[0] - ex - nx, a[1] - ey - ny]];
}

export function heartShape(size: number, n = 26): P2[] {
  return Array.from({ length: n }, (_, i): P2 => {
    const t = (i / n) * Math.PI * 2;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    return [(size / 32) * 16 * Math.sin(t) ** 3, (size / 32) * (y + 2.5)];
  });
}

export function starShape(r: number, inner = 0.4, points = 5): P2[] {
  return Array.from({ length: points * 2 }, (_, i): P2 => {
    const a = (i / (points * 2)) * Math.PI * 2;
    const k = i % 2 ? r * inner : r;
    return [Math.sin(a) * k, Math.cos(a) * k];
  });
}

type Stroke = [number, number, number, number];
const box: Stroke[] = [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]];
const GLYPHS: Record<string, Stroke[]> = {
  A: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [0, 0.45, 1, 0.45]],
  B: [[0, 0, 0, 1], [0, 1, 0.9, 1], [0.9, 1, 0.9, 0.5], [0, 0.5, 1, 0.5], [1, 0.5, 1, 0], [1, 0, 0, 0]],
  C: [[1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0]],
  D: [[0, 0, 0, 1], [0, 1, 0.65, 1], [0.65, 1, 1, 0.7], [1, 0.7, 1, 0.3], [1, 0.3, 0.65, 0], [0.65, 0, 0, 0]],
  E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.5, 0.8, 0.5], [0, 0, 1, 0]],
  G: [[1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 1, 0.5], [1, 0.5, 0.5, 0.5]],
  I: [[0.5, 0, 0.5, 1]],
  M: [[0, 0, 0, 1], [0, 1, 0.5, 0.45], [0.5, 0.45, 1, 1], [1, 1, 1, 0]],
  N: [[0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]],
  O: box,
  P: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0.48], [1, 0.48, 0, 0.48]],
  R: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0.48], [1, 0.48, 0, 0.48], [0.45, 0.48, 1, 0]],
  S: [[1, 1, 0, 1], [0, 1, 0, 0.5], [0, 0.5, 1, 0.5], [1, 0.5, 1, 0], [1, 0, 0, 0]],
  T: [[0, 1, 1, 1], [0.5, 1, 0.5, 0]],
  U: [[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 1, 1]],
  V: [[0, 1, 0.5, 0], [0.5, 0, 1, 1]],
  '0': box,
  '2': [[0, 1, 1, 1], [1, 1, 1, 0.5], [1, 0.5, 0, 0.5], [0, 0.5, 0, 0], [0, 0, 1, 0]],
  '4': [[0, 1, 0, 0.45], [0, 0.45, 1, 0.45], [1, 1, 1, 0]],
  '6': [[1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 1, 0.5], [1, 0.5, 0, 0.5]],
};

/** Convex quads for block lettering, centred on u = 0 and standing on v = 0. Cells are `w` wide with a 45% gap. */
export function strokeText(t: string, h: number, w: number, thick: number): P2[][] {
  const adv = (c: string) => (c === 'I' ? thick * 1.2 : w) + w * 0.42;
  const total = [...t].reduce((s, c) => s + adv(c), 0) - w * 0.42;
  const out: P2[][] = [];
  let x = -total / 2;
  for (const c of t) {
    const gw = c === 'I' ? 0 : w - thick;
    for (const [a, b, d, e] of GLYPHS[c] ?? []) {
      const m = thick / 2;
      out.push(strokeQuad([x + m + a * gw, m + b * (h - thick)], [x + m + d * gw, m + e * (h - thick)], thick, m));
    }
    x += adv(c);
  }
  return out;
}
