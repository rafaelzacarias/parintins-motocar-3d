/** Where people can be: a walking loop along the sidewalk of every block, linked by crossings at the junctions. */
import { clamp } from '../../core/math';
import type { Block, Layout, P2 } from '../../world/layout';

/** Distance from the building line to the walking line; the sidewalk is 2.6 m wide, trees and poles hug the curb. */
const INSET = 1.15;

export interface Corner {
  ring: Ring;
  s: number;
  x: number;
  z: number;
  /** Corners of the neighbouring blocks across the street. */
  links: Corner[];
}

export interface RingPoint {
  x: number;
  z: number;
  /** Unit tangent and outward (streetward) normal. */
  dx: number;
  dz: number;
  nx: number;
  nz: number;
}

export class Ring {
  readonly pts: P2[] = [];
  readonly corners: Corner[] = [];
  readonly length: number;
  /** +1 when the outward normal lies to the right of the direction of travel. */
  private readonly out: number;
  private readonly acc: number[] = [0];

  constructor(readonly block: Block) {
    const p = block.inner, n = p.length;
    let area = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) area += p[j][0] * p[i][1] - p[i][0] * p[j][1];
    this.out = Math.sign(area);
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 1) % n], b = p[(i + 1) % n];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      this.pts.push([p[i][0] + ((b[1] - a[1]) / l) * this.out * INSET, p[i][1] - ((b[0] - a[0]) / l) * this.out * INSET]);
    }
    for (let i = 1; i <= n; i++) {
      const a = this.pts[i - 1], b = this.pts[i % n];
      this.acc.push(this.acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.length = this.acc[n];
  }

  wrap(s: number) {
    s %= this.length;
    return s < 0 ? s + this.length : s;
  }

  at(s: number, o: RingPoint): RingPoint {
    s = this.wrap(s);
    let lo = 0, hi = this.acc.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (this.acc[m] <= s) lo = m;
      else hi = m;
    }
    const a = this.pts[lo], b = this.pts[hi % this.pts.length];
    const l = this.acc[hi] - this.acc[lo] || 1;
    const t = (s - this.acc[lo]) / l;
    o.dx = (b[0] - a[0]) / l;
    o.dz = (b[1] - a[1]) / l;
    o.nx = o.dz * this.out;
    o.nz = -o.dx * this.out;
    o.x = a[0] + (b[0] - a[0]) * t;
    o.z = a[1] + (b[1] - a[1]) * t;
    return o;
  }

  /** Arc length of the closest point on the loop. */
  nearest(x: number, z: number): { s: number; d: number } {
    let s = 0, d = Infinity;
    for (let i = 0; i < this.pts.length; i++) {
      const a = this.pts[i], b = this.pts[(i + 1) % this.pts.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const l2 = dx * dx + dz * dz || 1e-6;
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2);
      const q = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (q < d) {
        d = q;
        s = this.acc[i] + Math.sqrt(l2) * t;
      }
    }
    return { s, d };
  }
}

export function buildRings(layout: Layout): Ring[] {
  const rings = layout.blocks.map((b) => new Ring(b));
  for (const n of layout.nodes) {
    const here: Corner[] = [];
    for (const ring of rings) {
      const b = ring.block.bb;
      if (n.x < b[0] - 14 || n.x > b[2] + 14 || n.z < b[1] - 14 || n.z > b[3] + 14) continue;
      const q = ring.nearest(n.x, n.z);
      if (q.d > 15) continue;
      const p = ring.at(q.s, { x: 0, z: 0, dx: 0, dz: 0, nx: 0, nz: 0 });
      here.push({ ring, s: q.s, x: p.x, z: p.z, links: [] });
    }
    for (const c of here) {
      // The two nearest corners are straight across; the third one would be the diagonal.
      c.links = here
        .filter((o) => o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 23)
        .sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))
        .slice(0, 2);
      if (c.links.length) c.ring.corners.push(c);
    }
  }
  return rings;
}
