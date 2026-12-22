/**
 * Digital clay: organic sculptures described as smooth unions of simple solids, then meshed with surface nets.
 * Curvature-aware shading is baked into the vertex colours, so statues read well even without screen-space AO.
 */
import * as THREE from 'three';
import type { V3 } from '../../../gfx/batcher';

export type Field = (x: number, y: number, z: number) => number;

interface Part {
  f: Field;
  k: number;
  color: THREE.Color;
  /** Colour of the same part in the alternative livery. */
  alt: THREE.Color;
  cut: boolean;
  sym: boolean;
  /** Bounding sphere: parts too far away to matter are skipped. */
  c: V3;
  r: number;
}

const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** First-order distance to an axis-aligned ellipsoid, for custom fields. */
export const ellipsoid = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): Field => (x, y, z) => {
  x -= cx; y -= cy; z -= cz;
  return radial(x, y, z, rx, ry, rz);
};

function radial(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const a = x / rx, b = y / ry, c = z / rz, k = Math.sqrt(a * a + b * b + c * c);
  if (k < 1e-4) return -Math.min(rx, ry, rz);
  const u = a / rx, v = b / ry, w = c / rz;
  return (k * (k - 1)) / Math.sqrt(u * u + v * v + w * w);
}

export class Clay {
  private parts: Part[] = [];
  private lo = new THREE.Vector3(Infinity, Infinity, Infinity);
  private hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  private sym = false;
  private k = 0.08;
  private cut = false;
  private color = new THREE.Color(1, 1, 1);
  private alt = new THREE.Color(1, 1, 1);

  /** While on, every solid is mirrored across x = 0. */
  mirror(on = true): this {
    this.sym = on;
    return this;
  }

  /** Radius of the fillet between the next solids and everything before them. */
  blend(k: number): this {
    this.k = k;
    return this;
  }

  /** Colour of the next solids; `alt` feeds the second colour set of the mesh. */
  paint(hex: number, alt = hex): this {
    this.color = new THREE.Color(hex);
    this.alt = new THREE.Color(alt);
    return this;
  }

  /** The next solids are carved out instead of added. */
  carve(on = true): this {
    this.cut = on;
    return this;
  }

  private add(f: Field, lo: V3, hi: V3): this {
    this.parts.push({
      f, k: this.k, color: this.color, alt: this.alt, cut: this.cut, sym: this.sym,
      c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], r: len3(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2,
    });
    if (!this.cut) {
      const x = this.sym ? Math.max(Math.abs(lo[0]), Math.abs(hi[0])) : 0;
      this.lo.min(new THREE.Vector3(this.sym ? -x : lo[0], lo[1], lo[2]));
      this.hi.max(new THREE.Vector3(this.sym ? x : hi[0], hi[1], hi[2]));
    }
    return this;
  }

  /** Ellipsoid, optionally rotated by Euler angles (radians). */
  ball(x: number, y: number, z: number, rx: number, ry = rx, rz = rx, rot?: V3): this {
    const m = rot ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).transpose().elements : null;
    const f: Field = (px, py, pz) => {
      px -= x; py -= y; pz -= z;
      if (m) {
        const a = m[0] * px + m[4] * py + m[8] * pz, b = m[1] * px + m[5] * py + m[9] * pz;
        pz = m[2] * px + m[6] * py + m[10] * pz;
        px = a; py = b;
      }
      return radial(px, py, pz, rx, ry, rz);
    };
    const r = rot ? Math.max(rx, ry, rz) : 0;
    return this.add(f, [x - (r || rx), y - (r || ry), z - (r || rz)], [x + (r || rx), y + (r || ry), z + (r || rz)]);
  }

  /** Tapered capsule. */
  limb(a: V3, b: V3, ra: number, rb = ra): this {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const l2 = dx * dx + dy * dy + dz * dz || 1e-9;
    const f: Field = (x, y, z) => {
      x -= a[0]; y -= a[1]; z -= a[2];
      const t = Math.min(1, Math.max(0, (x * dx + y * dy + z * dz) / l2));
      return len3(x - dx * t, y - dy * t, z - dz * t) - (ra + (rb - ra) * t);
    };
    const r = Math.max(ra, rb);
    return this.add(f, [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r]);
  }

  /** Chain of tapered capsules through [x, y, z, radius] knots. */
  chain(p: [number, number, number, number][]): this {
    for (let i = 1; i < p.length; i++) this.limb([p[i - 1][0], p[i - 1][1], p[i - 1][2]], [p[i][0], p[i][1], p[i][2]], p[i - 1][3], p[i][3]);
    return this;
  }

  /** Any custom signed field with its bounding box. */
  shape(f: Field, lo: V3, hi: V3): this {
    return this.add(f, lo, hi);
  }

  private value(x: number, y: number, z: number): number {
    let d = 1e3;
    const ax = Math.abs(x);
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      const X = p.sym ? ax : x, dx = X - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
      const reach = (p.cut ? -d : d) + p.k + p.r;
      if (reach <= 0 || dx * dx + dy * dy + dz * dz > reach * reach) continue;
      const q = p.f(X, y, z);
      d = p.cut ? -smin(-d, q, p.k) : smin(d, q, p.k);
    }
    return d;
  }

  /** Meshes the sculpture with cells of the given size. `tint` may repaint a vertex. The alternative colours end up in `colorAlt`. */
  mesh(cell: number, o: { ao?: number; tint?: (x: number, y: number, z: number, c: THREE.Color, alt: THREE.Color) => void } = {}): THREE.BufferGeometry {
    const lo = this.lo.clone().subScalar(cell * 2);
    const n = this.hi.clone().sub(lo).divideScalar(cell).ceil().addScalar(3);
    const nx = n.x, ny = n.y, nz = n.z;
    const S = nx * ny, B = 4;
    const val = new Float32Array(S * nz).fill(1e3);
    const reach = (B * cell * Math.sqrt(3)) / 2;
    // Blocks whose centre is far from the surface are never sampled.
    for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
      const c = this.value(lo.x + (bi + B / 2) * cell, lo.y + (bj + B / 2) * cell, lo.z + (bk + B / 2) * cell);
      const far = Math.abs(c) > reach * 1.6;
      for (let k = bk; k < Math.min(nz, bk + B); k++) for (let j = bj; j < Math.min(ny, bj + B); j++) for (let i = bi; i < Math.min(nx, bi + B); i++) {
        val[i + j * nx + k * S] = far ? c : this.value(lo.x + i * cell, lo.y + j * cell, lo.z + k * cell);
      }
    }
    const cellVert = new Int32Array(S * nz).fill(-1);
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], alt: number[] = [], idx: number[] = [];
    const h = cell * 0.35;
    const grad = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(), c2 = new THREE.Color();
    // Four samples on a tetrahedron are enough for a normal.
    const gradient = () => {
      const a = this.value(p.x + h, p.y - h, p.z - h), b = this.value(p.x - h, p.y - h, p.z + h);
      const d = this.value(p.x - h, p.y + h, p.z - h), e = this.value(p.x + h, p.y + h, p.z + h);
      return grad.set(a - b - d + e, d - a - b + e, b - a - d + e).normalize();
    };
    const corner = [0, 1, nx, nx + 1, S, S + 1, S + nx, S + nx + 1];
    const edges = [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7];
    const ao = o.ao ?? 0.55;
    const near: number[] = [];

    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const at = i + j * nx + k * S;
      let mask = 0;
      for (let q = 0; q < 8; q++) if (val[at + corner[q]] < 0) mask |= 1 << q;
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, m = 0;
      for (let e = 0; e < 24; e += 2) {
        const a = edges[e], b = edges[e + 1];
        if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
        const va = val[at + corner[a]], vb = val[at + corner[b]];
        const t = va / (va - vb);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t;
        sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
        sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
        m++;
      }
      p.set(lo.x + (i + sx / m) * cell, lo.y + (j + sy / m) * cell, lo.z + (k + sz / m) * cell);
      // Slide onto the surface along the slope of the sampled grid, then take the exact normal there.
      grad.set(
        val[at + 1] + val[at + 1 + nx] + val[at + 1 + S] + val[at + 1 + nx + S] - val[at] - val[at + nx] - val[at + S] - val[at + nx + S],
        val[at + nx] + val[at + nx + 1] + val[at + nx + S] + val[at + nx + 1 + S] - val[at] - val[at + 1] - val[at + S] - val[at + 1 + S],
        val[at + S] + val[at + S + 1] + val[at + S + nx] + val[at + S + nx + 1] - val[at] - val[at + 1] - val[at + nx] - val[at + nx + 1],
      ).divideScalar(4 * cell);
      p.addScaledVector(grad, -THREE.MathUtils.clamp(this.value(p.x, p.y, p.z) / Math.max(grad.lengthSq(), 0.05), -cell * 0.5, cell * 0.5));
      gradient();

      // Blend part colours by proximity.
      near.length = 0;
      let best = Infinity;
      for (const q of this.parts) {
        const d = q.cut ? Infinity : q.f(q.sym ? Math.abs(p.x) : p.x, p.y, p.z);
        near.push(d);
        if (d < best) best = d;
      }
      c.setRGB(0, 0, 0);
      c2.setRGB(0, 0, 0);
      let sum = 0;
      for (let q = 0; q < near.length; q++) {
        const part = this.parts[q];
        const w = Math.max(0, 1 - (near[q] - best) / Math.max(0.02, part.k * 0.4)) ** 2;
        if (w <= 0) continue;
        sum += w;
        c.r += part.color.r * w; c.g += part.color.g * w; c.b += part.color.b * w;
        c2.r += part.alt.r * w; c2.g += part.alt.g * w; c2.b += part.alt.b * w;
      }
      c.multiplyScalar(1 / sum);
      c2.multiplyScalar(1 / sum);
      o.tint?.(p.x, p.y, p.z, c, c2);
      if (ao > 0) {
        const a1 = cell * 1.8, a2 = cell * 5;
        const open = THREE.MathUtils.clamp(
          (this.value(p.x + grad.x * a1, p.y + grad.y * a1, p.z + grad.z * a1) / a1) * 0.5 +
          (this.value(p.x + grad.x * a2, p.y + grad.y * a2, p.z + grad.z * a2) / a2) * 0.5, 0, 1);
        c.multiplyScalar(1 - ao * (1 - open));
        c2.multiplyScalar(1 - ao * (1 - open));
      }
      cellVert[at] = pos.length / 3;
      pos.push(p.x, p.y, p.z);
      nor.push(grad.x, grad.y, grad.z);
      uv.push(p.x + p.z, p.y);
      col.push(c.r, c.g, c.b);
      alt.push(c2.r, c2.g, c2.b);
    }

    const quad = (a: number, b: number, d: number, e: number, flip: boolean) => {
      const A = cellVert[a], Q = cellVert[b], D = cellVert[d], E = cellVert[e];
      if (A < 0 || Q < 0 || D < 0 || E < 0) return;
      if (flip) idx.push(A, D, Q, A, E, D);
      else idx.push(A, Q, D, A, D, E);
    };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const at = i + j * nx + k * S;
      const inside = val[at] < 0;
      if (inside !== val[at + 1] < 0) quad(at, at - nx, at - nx - S, at - S, !inside);
      if (inside !== val[at + nx] < 0) quad(at, at - S, at - S - 1, at - 1, !inside);
      if (inside !== val[at + S] < 0) quad(at, at - 1, at - 1 - nx, at - nx, !inside);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('colorAlt', new THREE.Float32BufferAttribute(alt, 3));
    g.setIndex(idx);
    return g;
  }
}
