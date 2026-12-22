/** Garden vegetation for plazas and yards: leaf-card canopies, palms, hedges and flower beds. */
import * as THREE from 'three';
import type { Rng } from '../../../core/rng';
import type { V3 } from '../../../gfx/batcher';
import type { P2 } from '../../layout';
import { leaf } from './props';
import { type B, mix, pipe, shade, vary } from './shapes';
import type { Site } from './site';

/** Collects small two-triangle cards with free normals. */
class Cards {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  private c = new THREE.Color();

  card(p: THREE.Vector3[], n: THREE.Vector3, color: number, both = false) {
    this.c.set(color);
    const i = this.pos.length / 3;
    for (let k = 0; k < 4; k++) {
      this.pos.push(p[k].x, p[k].y, p[k].z);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(k === 1 || k === 2 ? 0.2 : 0, k > 1 ? 0.3 : 0);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    if (both) this.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }

  into(b: B) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    b.add('matte', g);
  }
}

const out = new THREE.Vector3();
const t1 = new THREE.Vector3();
const t2 = new THREE.Vector3();
const nn = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Cloud of leaf cards wrapped around a dark core. Lit as one soft volume. */
export function foliage(b: B, x: number, y: number, z: number, rx: number, ry: number, rz: number, n: number, size: number, dark: number, light: number, rng: Rng, spots?: number[]) {
  b.sphere('matte', x, y, z, rx * 0.84, ry * 0.8, rz * 0.84, 7, { color: shade(dark, 0.55) });
  const cards = new Cards();
  const pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < n; i++) {
    // Fibonacci sphere with jitter: even cover, no visible pattern.
    const v = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + rng.range(-0.25, 0.25), r = Math.sqrt(1 - v * v);
    out.set(Math.cos(a) * r, v, Math.sin(a) * r);
    const k = rng.range(0.82, 1.06);
    const c = t1.set(x + out.x * rx * k, y + out.y * ry * k, z + out.z * rz * k).clone();
    nn.set(out.x, out.y * 0.8 + 0.35, out.z).normalize();
    const s = size * rng.range(0.7, 1.25), spin = rng.range(0, Math.PI * 2);
    t1.crossVectors(UP, out);
    if (t1.lengthSq() < 0.01) t1.set(1, 0, 0);
    t1.normalize();
    t2.crossVectors(out, t1);
    const ax = Math.cos(spin), ay = Math.sin(spin);
    const e1 = t1.clone().multiplyScalar(ax).addScaledVector(t2, ay).multiplyScalar(s);
    const e2 = t2.clone().multiplyScalar(ax).addScaledVector(t1, -ay).multiplyScalar(s * 0.5);
    pts[0].copy(c).addScaledVector(e1, -0.6);
    pts[1].copy(c).sub(e2).addScaledVector(out, -0.12 * s);
    pts[2].copy(c).addScaledVector(e1, 0.75).addScaledVector(out, 0.3 * s * rng.range(-0.4, 1));
    pts[3].copy(c).add(e2).addScaledVector(out, -0.12 * s);
    const h = (v + 1) / 2;
    let col = vary(mix(dark, light, Math.min(1, h * 0.75 + rng.range(0, 0.35))), rng, 0.14);
    if (spots && rng.chance(0.16)) col = rng.pick(spots);
    cards.card(pts, nn, col);
  }
  cards.into(b);
}

const GREENS: [number, number][] = [[0x1c4a22, 0x5f9b38], [0x234f1f, 0x7bab3e], [0x17452a, 0x4a8c46]];

/** Broad shade tree. */
export function tree(s: Site, x: number, z: number, k = 1, o: { y?: number; blossom?: number[]; solid?: boolean } = {}) {
  const b = s.d, rng = s.rng, y = (o.y ?? s.g(x, z)) - 0.05;
  const [dark, light] = rng.pick(GREENS);
  const lean = rng.range(-0.3, 0.3), h = rng.range(2.4, 3) * k;
  const top: V3 = [x + lean, y + h, z + rng.range(-0.3, 0.3)];
  pipe(b, 'woodPainted', [[x, y, z], [x + lean * 0.3, y + h * 0.5, z], top], (t) => (0.24 - 0.09 * t) * k, 7, { color: 0x6d5642 });
  const lobes = rng.int(4, 5);
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2 + rng.range(-0.4, 0.4), r = rng.range(1.0, 1.5) * k;
    const c: V3 = [top[0] + Math.cos(a) * r, top[1] + rng.range(0.5, 1.2) * k, top[2] + Math.sin(a) * r];
    pipe(b, 'woodPainted', [top, [(top[0] + c[0]) / 2, top[1] + 0.25 * k, (top[2] + c[2]) / 2], c], (t) => (0.12 - 0.07 * t) * k, 5, { color: 0x665040 });
    foliage(b, c[0], c[1], c[2], rng.range(1.1, 1.4) * k, rng.range(0.8, 1.0) * k, rng.range(1.1, 1.4) * k, 46, 0.57 * k, dark, light, rng, o.blossom);
  }
  foliage(b, top[0], top[1] + 1.5 * k, top[2], 1.3 * k, 1 * k, 1.3 * k, 58, 0.56 * k, dark, light, rng, o.blossom);
  if (o.solid !== false) s.pillar(x, y, z, 0.26 * k, h, 'wood');
}

/** Feather palm. `slim` gives the slender acai silhouette. */
export function palm(s: Site, x: number, z: number, h: number, o: { y?: number; slim?: boolean; solid?: boolean; fronds?: number; lean?: number; berries?: boolean } = {}) {
  const b = s.d, rng = s.rng, y = (o.y ?? s.g(x, z)) - 0.05;
  const lean = o.lean ?? rng.range(-0.6, 0.6), lz = rng.range(-0.4, 0.4);
  const r0 = o.slim ? 0.085 : 0.2;
  const trunk: V3[] = Array.from({ length: 8 }, (_, i) => {
    const t = i / 7;
    return [x + lean * t * t, y + h * t, z + lz * t * t] as V3;
  });
  pipe(b, 'woodPainted', trunk, (t) => r0 * (1.25 - 0.55 * t + (t < 0.05 ? 0.35 : 0)), 7, { color: o.slim ? 0x8b8676 : 0x8d7b62 });
  const [tx, ty, tz] = trunk[7];
  pipe(b, 'matte', [[tx, ty - 0.05, tz], [tx, ty + (o.slim ? 0.55 : 0.35), tz]], (t) => r0 * (0.95 - 0.5 * t), 7, { color: o.slim ? 0x6d8f35 : 0x7a7038 });
  const cards = new Cards();
  const n = o.fronds ?? (o.slim ? 8 : 10);
  const crown = ty + (o.slim ? 0.5 : 0.3);
  const L = (o.slim ? 1.7 : 2.5) * rng.range(0.9, 1.1);
  const q = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const lift = rng.range(0.15, 1.05), droop = rng.range(0.8, 1.35);
    const dx = Math.cos(a), dz = Math.sin(a);
    const at = (t: number): THREE.Vector3 => {
      const d = L * (t - 0.12 * t * t);
      return new THREE.Vector3(tx + dx * d * Math.cos(lift * (1 - t * 0.6)), crown + L * (Math.sin(lift) * t - droop * 0.62 * t * t), tz + dz * d * Math.cos(lift * (1 - t * 0.6)));
    };
    const rib = Array.from({ length: 5 }, (_, k) => at(k / 4));
    pipe(b, 'matte', rib.map((p) => [p.x, p.y, p.z] as V3), (t) => 0.03 * (1 - 0.8 * t) * (o.slim ? 0.7 : 1), 3, { color: 0x7d8a3c });
    const col = mix(0x2f6d2a, 0x86a83e, rng.next() * 0.7);
    const m = 8;
    for (let k = 0; k < m; k++) {
      const t = 0.14 + (0.84 * k) / (m - 1);
      const p = at(t), e = at(Math.min(1, t + 0.09));
      const len = L * 0.3 * Math.sin(Math.PI * (0.16 + 0.76 * t)) * rng.range(0.85, 1.1);
      for (const side of [-1, 1]) {
        const sx = -dz * side, sz = dx * side;
        const tip = new THREE.Vector3(p.x + sx * len * 0.85 + dx * len * 0.42, p.y - len * (0.28 + 0.4 * t), p.z + sz * len * 0.85 + dz * len * 0.42);
        q[0].copy(p);
        q[1].lerpVectors(p, tip, 0.5).add(t1.set(dx * 0.05, 0.03, dz * 0.05));
        q[2].copy(tip);
        q[3].lerpVectors(e, tip, 0.45);
        nn.set(sx * 0.25 + dx * 0.2, 1, sz * 0.25 + dz * 0.2).normalize();
        cards.card(q, nn, shade(col, rng.range(0.82, 1.18)), true);
      }
    }
  }
  cards.into(b);
  if (o.slim || o.berries) for (let i = 0; i < 3; i++) {
    const a = rng.range(0, 6.3);
    for (let k = 0; k < 4; k++) b.sphere('matte', tx + Math.cos(a) * (0.16 + k * 0.05), ty - 0.05 - k * 0.13, tz + Math.sin(a) * (0.16 + k * 0.05), 0.09, 0.1, 0.09, 6, { color: k % 2 ? 0x2c1238 : 0x3d1a4e });
  }
  if (o.solid !== false) s.pillar(x, y, z, r0 * 1.2, h, 'wood');
}

/** Clump of three slender acai palms. */
export function acaiClump(s: Site, x: number, z: number, h: number) {
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + 0.4;
    palm(s, x + Math.cos(a) * 0.32, z + Math.sin(a) * 0.32, h * s.rng.range(0.78, 1.08), { slim: true, lean: Math.cos(a) * 0.7, solid: i === 0 });
  }
}

/** Banana plant: huge paddles on a short stem. */
export function banana(s: Site, x: number, z: number, k = 1, y = s.g(x, z)) {
  const b = s.d, rng = s.rng;
  pipe(b, 'matte', [[x, y - 0.05, z], [x + 0.06, y + 1.5 * k, z]], (t) => (0.15 - 0.05 * t) * k, 7, { color: 0x8a9a4a });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng.range(-0.25, 0.25);
    leaf(b, [x + 0.06, y + 1.4 * k, z], a, rng.range(1, 1.5) * k, rng.range(0.8, 1.5) * k, 0.27 * k, vary(0x5a9a34, rng, 0.2));
  }
}

export function bush(s: Site, x: number, z: number, r: number, o: { y?: number; flowers?: number[]; h?: number } = {}) {
  const [dark, light] = s.rng.pick(GREENS);
  const y = o.y ?? s.g(x, z), h = o.h ?? r * 0.85;
  foliage(s.d, x, y + h * 0.55, z, r, h * 0.7, r, Math.round(34 + r * 34), 0.3 * Math.min(1.2, 0.6 + r * 0.5), dark, light, s.rng, o.flowers);
}

/** Clipped hedge along a polyline: grass-textured core with leaves and flowers poking out. `core` picks the batch that already draws grass. */
export function hedge(s: Site, pts: P2[], h = 0.9, t = 0.7, o: { solid?: boolean; flowers?: number[]; core?: B } = {}) {
  const rng = s.rng, cards = new Cards(), core = o.core ?? s.a;
  const q = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.2) continue;
    const rot = Math.atan2(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
    const parts = Math.max(1, Math.ceil(len / 6));
    for (let k = 0; k < parts; k++) {
      const f = (k + 0.5) / parts, cx = ax + (bx - ax) * f, cz = az + (bz - az) * f, l = len / parts;
      const y = s.g(cx, cz) - 0.08;
      core.box('grass', cx, y, cz, t * 0.84, h * 0.96, l + 0.05, { rotY: rot, color: 0x86b07a, topColor: 0xc4e0a8 });
      if (o.solid !== false) s.solid(cx, y, cz, t, h, l, rot, 'grass');
      const n = Math.round(l * h * 7);
      for (let m = 0; m < n; m++) {
        const u = rng.range(-l / 2, l / 2), face = rng.next();
        const side = face < 0.36 ? 1 : face < 0.72 ? -1 : 0;
        const v = side ? rng.range(0.05, h) : h, w = side ? (side * t) / 2 : rng.range(-t / 2, t / 2);
        const px = cx + dx * u + dz * w, pz = cz + dz * u - dx * w, py = y + v;
        nn.set(dz * side, side ? 0.45 : 1, -dx * side).normalize();
        const sz = rng.range(0.12, 0.23), a = rng.range(0, 6.28);
        t1.set(dx, 0, dz);
        t2.crossVectors(nn, t1).normalize();
        const e1 = t1.clone().multiplyScalar(Math.cos(a)).addScaledVector(t2, Math.sin(a)).multiplyScalar(sz);
        const e2 = t2.clone().multiplyScalar(Math.cos(a)).addScaledVector(t1, -Math.sin(a)).multiplyScalar(sz * 0.55);
        out.set(px, py, pz).addScaledVector(nn, 0.02);
        q[0].copy(out).sub(e1);
        q[1].copy(out).sub(e2);
        q[2].copy(out).add(e1).addScaledVector(nn, 0.06);
        q[3].copy(out).add(e2);
        const c = o.flowers && rng.chance(0.13) ? rng.pick(o.flowers) : vary(mix(0x2a6428, 0x76a83c, (v / h) * 0.7 + rng.range(0, 0.3)), rng, 0.12);
        cards.card(q, nn, c);
      }
    }
  }
  cards.into(s.d);
}

/** Flowers and low leaves scattered inside a polygon-free disc or ring. */
export function flowerRing(s: Site, x: number, z: number, r0: number, r1: number, colors: number[], density = 5, o: { y?: number; arc?: [number, number] } = {}) {
  const rng = s.rng, cards = new Cards();
  const [a0, a1] = o.arc ?? [0, Math.PI * 2];
  const n = Math.round(((a1 - a0) / 2) * (r1 * r1 - r0 * r0) * density);
  const q = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < n; i++) {
    const a = rng.range(a0, a1), r = Math.sqrt(rng.range(r0 * r0, r1 * r1));
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = o.y ?? s.g(px, pz);
    tuft(cards, px, y, pz, rng, q);
    // Rings of the same colour read as planted patterns.
    const band = Math.floor(((r - r0) / Math.max(0.01, r1 - r0)) * colors.length * 0.999);
    blossom(cards, px, y + rng.range(0.2, 0.34), pz, colors[band], rng, q);
  }
  cards.into(s.d);
}

function tuft(cards: Cards, x: number, y: number, z: number, rng: Rng, q: THREE.Vector3[]) {
  for (let k = 0; k < 2; k++) {
    const a = rng.range(0, 6.28), w = rng.range(0.1, 0.16), h = rng.range(0.16, 0.28);
    const dx = Math.cos(a) * w, dz = Math.sin(a) * w;
    q[0].set(x - dx * 0.4, y - 0.02, z - dz * 0.4);
    q[1].set(x + dx * 0.4, y - 0.02, z + dz * 0.4);
    q[2].set(x + dx * 1.3, y + h, z + dz * 1.3);
    q[3].set(x - dx * 1.3, y + h * 0.9, z - dz * 1.3);
    nn.set(-Math.sin(a) * 0.3, 1, Math.cos(a) * 0.3).normalize();
    cards.card(q, nn, vary(0x3f8a34, rng, 0.25), true);
  }
}

function blossom(cards: Cards, x: number, y: number, z: number, color: number, rng: Rng, q: THREE.Vector3[]) {
  const s = rng.range(0.055, 0.095), a = rng.range(0, 1.57);
  for (let k = 0; k < 2; k++) {
    const t = a + (k * Math.PI) / 4, c = Math.cos(t) * s, d = Math.sin(t) * s, h = k * 0.012;
    q[0].set(x + c, y + h, z + d);
    q[1].set(x + d, y + h + 0.02, z - c);
    q[2].set(x - c, y + h, z - d);
    q[3].set(x - d, y + h - 0.02, z + c);
    cards.card(q, UP, vary(color, rng, 0.1));
  }
}

/** Wild grass blades along edges and in cracks. */
export function weeds(s: Site, pts: P2[], perPoint: number, spread: number, color = 0x7d9440) {
  const rng = s.rng, cards = new Cards();
  const q = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const [cx, cz] of pts) for (let i = 0; i < perPoint; i++) {
    const x = cx + rng.range(-spread, spread), z = cz + rng.range(-spread, spread), y = s.g(x, z);
    for (let k = 0; k < 3; k++) {
      const a = rng.range(0, 6.28), w = 0.025, h = rng.range(0.18, 0.42), l = rng.range(0.03, 0.16);
      const dx = Math.cos(a), dz = Math.sin(a);
      q[0].set(x - dz * w, y - 0.02, z + dx * w);
      q[1].set(x + dz * w, y - 0.02, z - dx * w);
      q[2].set(x + dx * l + dz * 0.004, y + h, z + dz * l - dx * 0.004);
      q[3].set(x + dx * l - dz * 0.004, y + h, z + dz * l + dx * 0.004);
      cards.card(q, UP, vary(color, rng, 0.25), true);
    }
  }
  cards.into(s.d);
}
