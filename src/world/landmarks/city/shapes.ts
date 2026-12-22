/** Modelling primitives on top of Batcher: chamfered boxes, turned solids, sweeps, lofts and extruded outlines. */
import * as THREE from 'three';
import type { Batcher, PrimOpts, V3 } from '../../../gfx/batcher';
import type { MatName } from '../../../gfx/materials';
import type { Rng } from '../../../core/rng';

export type B = Batcher;

const ca = new THREE.Color();
const cb = new THREE.Color();
/** Multiplies an sRGB hex colour in linear space. */
export const shade = (hex: number, f: number) => ca.set(hex).multiplyScalar(f).getHex();
export const mix = (a: number, b: number, t: number) => ca.set(a).lerp(cb.set(b), t).getHex();
/** Small random brightness shift so that repeated objects never match exactly. */
export const vary = (hex: number, rng: Rng, amount = 0.12) => shade(hex, 1 + rng.range(-amount, amount));

/** Mesh under construction; every surface below funnels through it. */
class Mesh {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  v(p: ArrayLike<number>, n: ArrayLike<number>, u: number, w: number, c?: ArrayLike<number>) {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push(u, w);
    if (c) this.col.push(c[0], c[1], c[2]);
    return this.pos.length / 3 - 1;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

/** Box with chamfered top and vertical edges (base centre at x, y, z). `under` also closes and chamfers the bottom. */
export function rbox(b: B, m: MatName, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.03, o: PrimOpts & { topColor?: number; under?: boolean } = {}) {
  const hx = w / 2, hz = d / 2;
  r = Math.min(r, hx * 0.9, hz * 0.9, h * (o.under ? 0.45 : 0.9));
  b.push(x, y, z, o.rotY ?? 0);
  const c = { color: o.color, uvScale: o.uvScale };
  const t = { ...c, color: o.topColor ?? o.color };
  const y0 = o.under ? r : 0, y1 = h - r;
  const X = hx - r, Z = hz - r;
  b.quad(m, [-X, y0, hz], [X, y0, hz], [X, y1, hz], [-X, y1, hz], c);
  b.quad(m, [X, y0, -hz], [-X, y0, -hz], [-X, y1, -hz], [X, y1, -hz], c);
  b.quad(m, [hx, y0, Z], [hx, y0, -Z], [hx, y1, -Z], [hx, y1, Z], c);
  b.quad(m, [-hx, y0, -Z], [-hx, y0, Z], [-hx, y1, Z], [-hx, y1, -Z], c);
  b.quad(m, [-X, h, Z], [X, h, Z], [X, h, -Z], [-X, h, -Z], t);
  b.quad(m, [X, y0, hz], [hx, y0, Z], [hx, y1, Z], [X, y1, hz], c);
  b.quad(m, [hx, y0, -Z], [X, y0, -hz], [X, y1, -hz], [hx, y1, -Z], c);
  b.quad(m, [-X, y0, -hz], [-hx, y0, -Z], [-hx, y1, -Z], [-X, y1, -hz], c);
  b.quad(m, [-hx, y0, Z], [-X, y0, hz], [-X, y1, hz], [-hx, y1, Z], c);
  b.quad(m, [-X, y1, hz], [X, y1, hz], [X, h, Z], [-X, h, Z], t);
  b.quad(m, [X, y1, -hz], [-X, y1, -hz], [-X, h, -Z], [X, h, -Z], t);
  b.quad(m, [hx, y1, Z], [hx, y1, -Z], [X, h, -Z], [X, h, Z], t);
  b.quad(m, [-hx, y1, -Z], [-hx, y1, Z], [-X, h, Z], [-X, h, -Z], t);
  b.triangle(m, [X, y1, hz], [hx, y1, Z], [X, h, Z], t);
  b.triangle(m, [hx, y1, -Z], [X, y1, -hz], [X, h, -Z], t);
  b.triangle(m, [-X, y1, -hz], [-hx, y1, -Z], [-X, h, -Z], t);
  b.triangle(m, [-hx, y1, Z], [-X, y1, hz], [-X, h, Z], t);
  if (o.under) {
    b.quad(m, [-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z], c);
    b.quad(m, [-X, 0, Z], [X, 0, Z], [X, r, hz], [-X, r, hz], c);
    b.quad(m, [X, 0, -Z], [-X, 0, -Z], [-X, r, -hz], [X, r, -hz], c);
    b.quad(m, [X, 0, Z], [X, 0, -Z], [hx, r, -Z], [hx, r, Z], c);
    b.quad(m, [-X, 0, -Z], [-X, 0, Z], [-hx, r, Z], [-hx, r, -Z], c);
  }
  b.pop();
}

/** Solid of revolution with metre UVs. Creases sharper than ~50 degrees stay sharp. Profile runs bottom to top. */
export function turn(b: B, m: MatName, x: number, y: number, z: number, prof: [number, number][], seg = 14, o: PrimOpts & { arc?: number; sx?: number; sz?: number; tint?: (r: number, h: number) => number } = {}) {
  const M = new Mesh();
  const full = o.arc ?? Math.PI * 2;
  const rMax = Math.max(...prof.map((p) => p[0]));
  const sx = o.sx ?? 1, sz = o.sz ?? 1;
  const segN = prof.slice(1).map((p, i) => {
    const dr = p[0] - prof[i][0], dh = p[1] - prof[i][1];
    const l = Math.hypot(dr, dh) || 1;
    return [dh / l, -dr / l] as [number, number];
  });
  let len = 0;
  const ring = (i: number, n: [number, number], w: number) => {
    const [r, h] = prof[i];
    const c = o.tint ? new THREE.Color(o.tint(r, h)).toArray() : undefined;
    const base = M.pos.length / 3;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * full;
      const cx = Math.cos(a), cz = Math.sin(a);
      M.v([cx * r * sx, h, cz * r * sz], [cx * n[0] / sx, n[1], cz * n[0] / sz], a * rMax, w, c);
    }
    return base;
  };
  for (let i = 0; i < segN.length; i++) {
    const n = segN[i];
    const smooth = (q: [number, number] | undefined): [number, number] => {
      if (!q || q[0] * n[0] + q[1] * n[1] < 0.64) return n;
      const v: [number, number] = [n[0] + q[0], n[1] + q[1]];
      const l = Math.hypot(v[0], v[1]) || 1;
      return [v[0] / l, v[1] / l];
    };
    const l = Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]);
    const p = ring(i, smooth(segN[i - 1]), len);
    const q = ring(i + 1, smooth(segN[i + 1]), len + l);
    len += l;
    for (let s = 0; s < seg; s++) {
      if (prof[i][0] > 1e-4) M.idx.push(p + s, q + s, p + s + 1);
      if (prof[i + 1][0] > 1e-4) M.idx.push(p + s + 1, q + s, q + s + 1);
    }
  }
  b.add(m, M.geo(), new THREE.Matrix4().makeRotationY(o.rotY ?? 0).setPosition(x, y, z), { color: o.color, uvScale: o.uvScale });
}

/** Round bar swept along a polyline with a constant or varying radius. */
export function pipe(b: B, m: MatName, pts: V3[], r: number | ((t: number) => number), seg = 6, o: PrimOpts & { caps?: boolean; closed?: boolean; flat?: number; tint?: (t: number, a: number) => number } = {}) {
  const P = pts.map((p) => new THREE.Vector3(...p));
  const n = P.length;
  const M = new Mesh();
  const T = P.map((_, i) => {
    const a = P[o.closed ? (i + n - 1) % n : Math.max(0, i - 1)], c = P[o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    return c.clone().sub(a).normalize();
  });
  const N = new THREE.Vector3(0, 1, 0);
  if (Math.abs(T[0].y) > 0.9) N.set(1, 0, 0);
  N.addScaledVector(T[0], -N.dot(T[0])).normalize();
  const W = new THREE.Vector3(), d = new THREE.Vector3();
  let len = 0;
  const count = o.closed ? n + 1 : n;
  for (let q = 0; q < count; q++) {
    const i = q % n;
    if (q > 0) {
      len += P[i].distanceTo(P[q - 1]);
      N.addScaledVector(T[i], -N.dot(T[i])).normalize();
    }
    W.crossVectors(T[i], N);
    const t = q / (count - 1);
    const rr = typeof r === 'number' ? r : r(t);
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      d.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(W, Math.sin(a) * (o.flat ?? 1));
      const c = o.tint ? new THREE.Color(o.tint(t, a)).toArray() : undefined;
      M.v([P[i].x + d.x * rr, P[i].y + d.y * rr, P[i].z + d.z * rr], d.normalize().toArray(), a * (typeof r === 'number' ? r : 0.3), len, c);
    }
  }
  for (let q = 0; q < count - 1; q++) for (let s = 0; s < seg; s++) {
    const a = q * (seg + 1) + s, e = a + seg + 1;
    M.idx.push(a, a + 1, e, a + 1, e + 1, e);
  }
  if (o.caps && !o.closed) {
    for (const [q, dir] of [[0, -1], [n - 1, 1]] as const) {
      const base = q * (seg + 1);
      const nn = T[q].clone().multiplyScalar(dir).toArray();
      const f = M.pos.length / 3;
      for (let s = 0; s < seg; s++) M.v(M.pos.slice((base + s) * 3, (base + s) * 3 + 3), nn, 0, 0, o.tint ? M.col.slice((base + s) * 3, (base + s) * 3 + 3) : undefined);
      for (let s = 1; s < seg - 1; s++) dir > 0 ? M.idx.push(f, f + s, f + s + 1) : M.idx.push(f, f + s + 1, f + s);
    }
  }
  b.add(m, M.geo(), undefined, { color: o.color, uvScale: o.uvScale });
}

/** Static or gently swaying cloth panel; the edge c-d (top) stays put. */
export const cloth = (b: B, p0: V3, p1: V3, p2: V3, p3: V3, color: number, sway = 0) => b.quad('flag', p0, p1, p2, p3, { color, uv: [0, sway, 1, 0] });

/** Hanging rope between two points. */
export function sagging(a: V3, c: V3, sag: number, n = 10): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t] as V3;
  });
}

/** Extrudes a closed outline (x, y; any winding) to `depth` along z, centred on z = 0. */
export function prism(b: B, m: MatName, x: number, y: number, z: number, outline: [number, number][], depth: number, o: PrimOpts & { bevel?: number; rotX?: number; rotZ?: number; side?: number; scale?: number } = {}) {
  const s = o.scale ?? 1;
  const shape = new THREE.Shape(outline.map(([u, v]) => new THREE.Vector2(u * s, v * s)));
  const bevel = o.bevel ?? 0;
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -depth / 2 + bevel);
  if (o.side !== undefined) {
    const n = g.getAttribute('normal');
    const face = new THREE.Color(o.color ?? 0xffffff), edge = new THREE.Color(o.side);
    const col = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) (Math.abs(n.getZ(i)) > 0.9 ? face : edge).toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const mt = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rotX ?? 0, o.rotY ?? 0, o.rotZ ?? 0, 'YXZ')).setPosition(x, y, z);
  b.add(m, g, mt, { color: o.side === undefined ? o.color : undefined, uvScale: o.uvScale });
}

export interface Section {
  z: number;
  /** Centre offset and radii of the cross-section. */
  x?: number;
  y: number;
  rx: number;
  ry: number;
  /** Superellipse exponent: 2 = round, larger = boxier. */
  n?: number;
}

/** Skin stretched over cross-sections along z. `tint(x, y, z)` paints it. */
export function loft(b: B, m: MatName, secs: Section[], seg = 16, o: PrimOpts & { caps?: boolean; tint?: (x: number, y: number, z: number, a: number) => number; from?: number; to?: number; flip?: boolean } = {}) {
  const M = new Mesh();
  const a0 = o.from ?? 0, a1 = o.to ?? Math.PI * 2;
  const P: THREE.Vector3[][] = secs.map((s) => Array.from({ length: seg + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / seg;
    const c = Math.cos(a), q = Math.sin(a), e = 2 / (s.n ?? 2);
    return new THREE.Vector3((s.x ?? 0) + Math.sign(c) * Math.abs(c) ** e * s.rx, s.y + Math.sign(q) * Math.abs(q) ** e * s.ry, s.z);
  }));
  const whole = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
  const du = new THREE.Vector3(), dv = new THREE.Vector3();
  let v = 0;
  for (let j = 0; j < secs.length; j++) {
    if (j) v += Math.hypot(secs[j].z - secs[j - 1].z, secs[j].y - secs[j - 1].y);
    let u = 0;
    for (let i = 0; i <= seg; i++) {
      if (i) u += P[j][i].distanceTo(P[j][i - 1]);
      const l = i === 0 ? (whole ? seg - 1 : 0) : i - 1, r = i === seg ? (whole ? 1 : seg) : i + 1;
      du.subVectors(P[j][r], P[j][l]);
      dv.subVectors(P[Math.min(secs.length - 1, j + 1)][i], P[Math.max(0, j - 1)][i]);
      if (du.lengthSq() < 1e-10) {
        const k = j === 0 ? 1 : j - 1;
        du.subVectors(P[k][r], P[k][l]);
      }
      const n = du.cross(dv).normalize();
      if (o.flip) n.negate();
      const p = P[j][i];
      M.v([p.x, p.y, p.z], [n.x, n.y, n.z], u, v, o.tint ? new THREE.Color(o.tint(p.x, p.y, p.z, a0 + ((a1 - a0) * i) / seg)).toArray() : undefined);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < secs.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * w + i, e = a + w;
    if (o.flip) M.idx.push(a, e, a + 1, a + 1, e, e + 1);
    else M.idx.push(a, a + 1, e, a + 1, e + 1, e);
  }
  if (o.caps) for (const [j, dir] of [[0, -1], [secs.length - 1, 1]] as const) {
    const f = M.pos.length / 3;
    for (let i = 0; i < seg; i++) M.v(P[j][i].toArray(), [0, 0, dir], P[j][i].x, P[j][i].y, o.tint ? new THREE.Color(o.tint(P[j][i].x, P[j][i].y, P[j][i].z, 0)).toArray() : undefined);
    for (let i = 1; i < seg - 1; i++) dir > 0 ? M.idx.push(f, f + i, f + i + 1) : M.idx.push(f, f + i + 1, f + i);
  }
  b.add(m, M.geo(), undefined, { color: o.color, uvScale: o.uvScale });
}

/** Subdivided vertical panel facing +z whose colour is sampled per vertex: baked light and grime on walls. */
export function litPanel(b: B, m: MatName, x: number, y: number, z: number, w: number, h: number, nx: number, ny: number, color: (u: number, v: number) => number, rotY = 0) {
  const M = new Mesh();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = (i / nx) * w, v = (j / ny) * h;
    M.v([u - w / 2, v, 0], [0, 0, 1], u, v, new THREE.Color(color(u - w / 2, v)).toArray());
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, e = a + nx + 1;
    M.idx.push(a, a + 1, e, a + 1, e + 1, e);
  }
  b.add(m, M.geo(), new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z));
}

/** Closed torus-like ring lying flat (axis Y), for tyres, buoys and rims. `squash` flattens the tread. */
export function ringSolid(b: B, m: MatName, x: number, y: number, z: number, R: number, r: number, o: PrimOpts & { seg?: number; sides?: number; squash?: number; h?: number } = {}) {
  const sides = o.sides ?? 8, sq = o.squash ?? 1;
  const prof: [number, number][] = [];
  for (let i = 0; i <= sides; i++) {
    const a = -Math.PI / 2 + (i / sides) * Math.PI * 2;
    prof.push([R + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** sq * r, Math.sin(a) * (o.h ?? r)]);
  }
  turn(b, m, x, y, z, prof, o.seg ?? 16, o);
}

export const heartPts = (n = 28): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [(16 * Math.sin(t) ** 3) / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17] as [number, number];
  });

export const starPts = (inner = 0.45, n = 5): [number, number][] =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / n;
    const r = i % 2 ? inner : 1;
    return [Math.cos(a) * r, Math.sin(a) * r] as [number, number];
  });

export const circlePts = (r: number, n = 24): [number, number][] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r] as [number, number]);
