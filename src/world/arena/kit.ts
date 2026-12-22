/** Modelling helpers for the festival sculptures: a small mesh builder plus feathers, plates, emblems and letters. */
import * as THREE from 'three';
import type { Batcher, PrimOpts, V3 } from '../../gfx/batcher';
import type { MatName } from '../../gfx/materials';

export const HUE = {
  red: 0xd7141a, redDeep: 0x8f0c14, redHot: 0xff3a2a, blue: 0x0f4fc4, blueDeep: 0x0a2c78, blueHot: 0x2f8bff,
  gold: 0xffc21c, amber: 0xff9a1a, white: 0xfff6e6, ivory: 0xf2e6cc, ink: 0x15171f, green: 0x1f7a3a, teal: 0x11a08c,
  steel: 0x8d949c, dark: 0x2a2c33, concrete: 0xcfc8bb,
} as const;

/** Surface look of a sculpted vertex. */
export interface Paint {
  c: number;
  /** Self-illumination, scaled at runtime by night and show level. */
  glow?: number;
  /** 1 = polished metal. */
  metal?: number;
  /** Surface pattern, see PAT. */
  pat?: number;
}
/** Patterns understood by the sculpt shader. */
export const PAT = { none: 0, sequin: 1, feather: 2, velvet: 3, scales: 4, rosette: 5 } as const;
export type Painter = Paint | ((x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => Paint);

const colA = new THREE.Color();
const colB = new THREE.Color();
export const mix = (a: number, b: number, t: number) => colA.set(a).lerp(colB.set(b), t).getHex();

const v = new THREE.Vector3();
const nm = new THREE.Matrix3();
const linear = new Map<number, [number, number, number]>();
const lin = (hex: number) => {
  let c = linear.get(hex);
  if (!c) {
    colA.set(hex);
    linear.set(hex, (c = [colA.r, colA.g, colA.b]));
  }
  return c;
};

/** Accumulates painted geometry for one animated part. */
export class Sculpt {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private fx: number[] = [];
  private idx: number[] = [];
  private m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private mirrored = false;
  /** Bend weight written to every new vertex (0 = rigid). */
  sway = 0;

  get triangles() {
    return this.idx.length / 3;
  }

  push(x: number, y: number, z: number, rotY = 0, rotX = 0, rotZ = 0, scale: number | V3 = 1): this {
    const s = typeof scale === 'number' ? ([scale, scale, scale] as V3) : scale;
    return this.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ')), new THREE.Vector3(...s)));
  }

  pushMatrix(m: THREE.Matrix4): this {
    this.stack.push(this.m.clone());
    this.m.multiply(m);
    return this;
  }

  /** Frame at p with local +Y along `dir` and local +Z as close as possible to `up`. */
  aim(p: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3): this {
    const y = dir.clone().normalize();
    const x = y.clone().cross(up).normalize();
    const z = x.clone().cross(y);
    return this.pushMatrix(new THREE.Matrix4().makeBasis(x, y, z).setPosition(p));
  }

  pop(): this {
    this.m.copy(this.stack.pop()!);
    return this;
  }

  private begin() {
    nm.getNormalMatrix(this.m);
    this.mirrored = this.m.determinant() < 0;
    return this.pos.length / 3;
  }

  private tri(a: number, b: number, c: number) {
    if (this.mirrored) this.idx.push(a, c, b);
    else this.idx.push(a, b, c);
  }

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, p: Paint) {
    v.set(x, y, z).applyMatrix4(this.m);
    this.pos.push(v.x, v.y, v.z);
    v.set(nx, ny, nz).applyMatrix3(nm).normalize();
    this.nor.push(v.x, v.y, v.z);
    this.uv.push(u, w);
    const c = lin(p.c);
    this.col.push(c[0], c[1], c[2]);
    this.fx.push(p.glow ?? 0, p.metal ?? 0, p.pat ?? 0, this.sway);
    return this.pos.length / 3 - 1;
  }

  add(g: THREE.BufferGeometry, paint: Painter, m?: THREE.Matrix4): this {
    if (m) this.pushMatrix(m);
    const base = this.begin();
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), T = g.getAttribute('uv');
    for (let i = 0; i < P.count; i++) {
      const u = T ? T.getX(i) : 0, w = T ? T.getY(i) : 0;
      const p = typeof paint === 'function' ? paint(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), u, w) : paint;
      this.vert(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), u, w, p);
    }
    const I = g.getIndex();
    const n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) {
      this.tri(base + (I ? I.getX(i) : i), base + (I ? I.getX(i + 1) : i + 1), base + (I ? I.getX(i + 2) : i + 2));
    }
    if (m) this.pop();
    return this;
  }

  /** Feather growing along +Y from the origin, facing +Z, curling towards -Z. */
  feather(len: number, width: number, colors: [root: number, vane: number, tip: number], o: { bend?: number; seg?: number; glow?: number; tipGlow?: number; blunt?: number; twist?: number } = {}): this {
    const base = this.begin();
    const n = o.seg ?? 5;
    const bend = o.bend ?? 0.35;
    const [root, vane, tip] = colors;
    const shaft = mix(vane, 0xffffff, 0.35);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = bend * t;
      const y = bend ? (Math.sin(a) / bend) * len : t * len;
      const z = bend ? -((1 - Math.cos(a)) / bend) * len : 0;
      const w = (width / 2) * (t < 0.06 ? 0.16 : Math.pow(Math.sin(Math.PI * Math.pow(0.05 + t * 0.95, 0.8 + (o.blunt ?? 0))), 0.62) + 0.02);
      const c = t < 0.22 ? mix(root, vane, t / 0.22) : t < 0.7 ? vane : mix(vane, tip, Math.min(1, (t - 0.7) / 0.14));
      const glow = (o.glow ?? 0) + (o.tipGlow ?? 0) * Math.max(0, (t - 0.66) / 0.34);
      const p: Paint = { c, glow, pat: PAT.feather };
      const s: Paint = { c: t > 0.8 ? c : shaft, glow, pat: PAT.feather };
      const ny = Math.sin(a), nz = Math.cos(a);
      const ridge = width * 0.085 * (1 - t * 0.6);
      const tw = (o.twist ?? 0) * t;
      const ex = Math.cos(tw) * w, ez = Math.sin(tw) * w;
      this.vert(-ex, y, z - ez - ridge, -0.42, ny, nz, -1, t * len, p);
      this.vert(0, y, z, -0.42, ny, nz, 0, t * len, s);
      this.vert(0, y, z, 0.42, ny, nz, 0, t * len, s);
      this.vert(ex, y, z + ez - ridge, 0.42, ny, nz, 1, t * len, p);
    }
    for (let i = 0; i < n; i++) {
      const a = base + i * 4;
      this.tri(a, a + 1, a + 5);
      this.tri(a, a + 5, a + 4);
      this.tri(a + 2, a + 3, a + 7);
      this.tri(a + 2, a + 7, a + 6);
    }
    return this;
  }

  /** Overlapping scale lying in the XY plane, root at the origin, pointed end towards +Y and lifted along +Z. */
  plate(len: number, width: number, lift: number, root: Paint, tip: Paint): this {
    const b = this.begin();
    const w = width / 2;
    const ny = -lift / len;
    this.vert(0, len * 0.42, lift * 0.42 + width * 0.12, 0, ny, 1, 0, 0.4, root);
    this.vert(-w * 0.72, 0, 0, -0.5, ny - 0.3, 1, -0.7, 0, root);
    this.vert(w * 0.72, 0, 0, 0.5, ny - 0.3, 1, 0.7, 0, root);
    this.vert(w, len * 0.45, lift * 0.45, 0.6, ny, 1, 1, 0.45, tip);
    this.vert(w * 0.55, len * 0.84, lift * 0.84, 0.45, ny + 0.35, 1, 0.55, 0.84, tip);
    this.vert(0, len, lift, 0, ny + 0.45, 1, 0, 1, tip);
    this.vert(-w * 0.55, len * 0.84, lift * 0.84, -0.45, ny + 0.35, 1, -0.55, 0.84, tip);
    this.vert(-w, len * 0.45, lift * 0.45, -0.6, ny, 1, -1, 0.45, tip);
    for (let i = 1; i <= 7; i++) this.tri(b, b + i, b + (i % 7) + 1);
    return this;
  }

  /** Tapered tube along a path; `rad(t)` gives radius, `sway(t)` the bend weight. */
  tube(path: THREE.Vector3[], rad: (t: number) => number, seg: number, paint: (t: number, a: number) => Paint, o: { sway?: (t: number) => number; flat?: number; cap?: boolean; frame?: Frame[] } = {}): this {
    const base = this.begin();
    const fr = o.frame ?? frames(path);
    const n = path.length - 1;
    let len = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (i) len += path[i].distanceTo(path[i - 1]);
      const r = rad(t);
      const slope = (rad(Math.max(0, t - 1 / n)) - rad(Math.min(1, t + 1 / n))) / Math.max(1e-3, path[Math.max(0, i - 1)].distanceTo(path[Math.min(n, i + 1)]));
      this.sway = o.sway ? o.sway(t) : this.sway;
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a) * (o.flat ?? 1);
        const { x, y, d } = fr[i];
        const nx = x.x * c + y.x * s + d.x * slope, ny = x.y * c + y.y * s + d.y * slope, nz = x.z * c + y.z * s + d.z * slope;
        this.vert(path[i].x + (x.x * c + y.x * s) * r, path[i].y + (x.y * c + y.y * s) * r, path[i].z + (x.z * c + y.z * s) * r, nx, ny, nz, (j / seg) * 2 - 1, len, paint(t, a));
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j, b = a + seg + 1;
      this.tri(a, a + 1, b);
      this.tri(b, a + 1, b + 1);
    }
    if (o.cap) for (const e of [0, n]) {
      const c = this.vert(path[e].x, path[e].y, path[e].z, fr[e].d.x * (e ? 1 : -1), fr[e].d.y * (e ? 1 : -1), fr[e].d.z * (e ? 1 : -1), 0, 0, paint(e / n, 0));
      const r0 = base + e * (seg + 1);
      for (let j = 0; j < seg; j++) e ? this.tri(c, r0 + j, r0 + j + 1) : this.tri(c, r0 + j + 1, r0 + j);
    }
    if (o.sway) this.sway = 0;
    return this;
  }

  /** Textured rectangle, corners counter-clockwise from the bottom left as seen from the front. */
  panel(a: V3, b: V3, c: V3, d: V3, uv: [number, number, number, number], paint: Paint): this {
    this.begin();
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const i = this.vert(a[0], a[1], a[2], nx, ny, nz, uv[0], uv[1], paint);
    this.vert(b[0], b[1], b[2], nx, ny, nz, uv[2], uv[1], paint);
    this.vert(c[0], c[1], c[2], nx, ny, nz, uv[2], uv[3], paint);
    this.vert(d[0], d[1], d[2], nx, ny, nz, uv[0], uv[3], paint);
    this.tri(i, i + 1, i + 2);
    this.tri(i, i + 2, i + 3);
    return this;
  }

  /** Upright panel centred at the origin of the frame, facing +Z. */
  poster(w: number, h: number, uv: [number, number, number, number], paint: Paint): this {
    return this.panel([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], uv, paint);
  }

  /** Thin glowing tube through a list of points. */
  line(pts: V3[], r: number, paint: Paint): this {
    return this.tube(pts.map((p) => new THREE.Vector3(...p)), () => r, 3, () => paint);
  }

  ball(x: number, y: number, z: number, r: number, paint: Painter, seg = 10, sy = 1, sz = 1): this {
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.6))), paint, new THREE.Matrix4().makeScale(1, sy, sz).setPosition(x, y, z));
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, paint: Painter): this {
    return this.add(new THREE.BoxGeometry(w, h, d), paint, new THREE.Matrix4().makeTranslation(x, y + h / 2, z));
  }

  /** Raised outline in the XY plane facing +Z: front face, bevel and side wall (the hidden back is left out). */
  emblem(shape: THREE.Shape, depth: number, bevel: number, face: Paint, rim: Paint, curveSegments = 5): this {
    const pts = shape.extractPoints(curveSegments);
    const open = (l: THREE.Vector2[], clockwise: boolean) => {
      const r = l[0].distanceTo(l[l.length - 1]) < 1e-6 ? l.slice(0, -1) : l.slice();
      return THREE.ShapeUtils.isClockWise(r) === clockwise ? r : r.reverse();
    };
    const rings = [open(pts.shape, false), ...pts.holes.map((h) => open(h, true))];
    const top = depth + bevel;
    const b = this.begin();
    for (const q of rings.flat()) this.vert(q.x, q.y, top, 0, 0, 1, q.x, q.y, face);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) this.tri(b + i, b + j, b + k);
    for (const ring of rings) {
      const n = ring.length;
      const nor = ring.map((q, i) => {
        const w = ring[(i + 1) % n], l = Math.hypot(w.x - q.x, w.y - q.y) || 1;
        return [(w.y - q.y) / l, (q.x - w.x) / l];
      });
      const out = ring.map((q, i) => {
        const [ax, ay] = nor[(i + n - 1) % n], [cx, cy] = nor[i];
        const k = bevel / Math.max(0.5, 1 + ax * cx + ay * cy);
        return [q.x + (ax + cx) * k, q.y + (ay + cy) * k];
      });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [x, y] = nor[i];
        const v0 = this.vert(out[i][0], out[i][1], 0, x, y, 0, 0, 0, rim);
        this.vert(out[j][0], out[j][1], 0, x, y, 0, 1, 0, rim);
        this.vert(out[j][0], out[j][1], depth, x, y, 0.45, 1, 1, rim);
        this.vert(out[i][0], out[i][1], depth, x, y, 0.45, 0, 1, rim);
        this.vert(ring[j].x, ring[j].y, top, x, y, 1.1, 1, 1, rim);
        this.vert(ring[i].x, ring[i].y, top, x, y, 1.1, 0, 1, rim);
        this.tri(v0, v0 + 1, v0 + 2);
        this.tri(v0, v0 + 2, v0 + 3);
        this.tri(v0 + 3, v0 + 2, v0 + 4);
        this.tri(v0 + 3, v0 + 4, v0 + 5);
      }
    }
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.fx, 4));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }

  mesh(m: THREE.Material, cast = true): THREE.Mesh {
    const o = new THREE.Mesh(this.geometry(), m);
    o.castShadow = cast;
    o.receiveShadow = true;
    return o;
  }
}

export interface Frame {
  x: THREE.Vector3;
  y: THREE.Vector3;
  d: THREE.Vector3;
}

/** Rotation-minimising frames along a polyline: d = direction, x / y = section axes. */
export function frames(path: THREE.Vector3[], up = new THREE.Vector3(0, 1, 0)): Frame[] {
  const out: Frame[] = [];
  const x = new THREE.Vector3();
  for (let i = 0; i < path.length; i++) {
    const d = path[Math.min(path.length - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize();
    if (i === 0) x.crossVectors(Math.abs(d.dot(up)) > 0.95 ? new THREE.Vector3(1, 0, 0) : up, d).normalize();
    else x.addScaledVector(d, -x.dot(d)).normalize();
    out.push({ x: x.clone(), y: d.clone().cross(x), d });
  }
  return out;
}

/** Evenly resampled Catmull-Rom curve through the control points. */
export const spline = (pts: V3[], n: number, closed = false) =>
  new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'centripetal').getSpacedPoints(n);

// ------------------------------------------------------------ outlines

/** Heart roughly 1 unit wide and high, centred. */
export function heartShape(s = 1): THREE.Shape {
  const h = new THREE.Shape();
  h.moveTo(0, -0.5 * s);
  h.bezierCurveTo(-0.16 * s, -0.3 * s, -0.55 * s, -0.12 * s, -0.55 * s, 0.17 * s);
  h.bezierCurveTo(-0.55 * s, 0.42 * s, -0.36 * s, 0.5 * s, -0.26 * s, 0.5 * s);
  h.bezierCurveTo(-0.12 * s, 0.5 * s, -0.03 * s, 0.4 * s, 0, 0.27 * s);
  h.bezierCurveTo(0.03 * s, 0.4 * s, 0.12 * s, 0.5 * s, 0.26 * s, 0.5 * s);
  h.bezierCurveTo(0.36 * s, 0.5 * s, 0.55 * s, 0.42 * s, 0.55 * s, 0.17 * s);
  h.bezierCurveTo(0.55 * s, -0.12 * s, 0.16 * s, -0.3 * s, 0, -0.5 * s);
  return h;
}

/** Five-pointed star with outer radius 0.56, matching the heart's visual size. */
export function starShape(s = 1, inner = 0.45): THREE.Shape {
  const h = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = (i % 2 ? 0.56 * inner : 0.56) * s;
    if (i) h.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else h.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  h.closePath();
  return h;
}

export const teamShape = (team: 'garantido' | 'caprichoso', s: number) => (team === 'garantido' ? heartShape(s) : starShape(s * 1.06));

/** Chunky display capitals, one unit tall, for monumental lettering. Numbers are x advance. */
const GLYPHS: Record<string, [number, (s: THREE.Shape) => void, ((p: THREE.Path) => void)[]]> = {
  B: [0.84, (s) => s.moveTo(0, 0).lineTo(0.5, 0).quadraticCurveTo(0.82, 0, 0.82, 0.28).quadraticCurveTo(0.82, 0.45, 0.68, 0.52).quadraticCurveTo(0.78, 0.6, 0.78, 0.74).quadraticCurveTo(0.78, 1, 0.48, 1).lineTo(0, 1).closePath(),
    [(p) => p.moveTo(0.29, 0.2).lineTo(0.29, 0.41).lineTo(0.46, 0.41).quadraticCurveTo(0.55, 0.41, 0.55, 0.305).quadraticCurveTo(0.55, 0.2, 0.46, 0.2).closePath(),
      (p) => p.moveTo(0.29, 0.61).lineTo(0.29, 0.81).lineTo(0.44, 0.81).quadraticCurveTo(0.52, 0.81, 0.52, 0.71).quadraticCurveTo(0.52, 0.61, 0.44, 0.61).closePath()]],
  U: [0.84, (s) => s.moveTo(0, 1).lineTo(0, 0.36).quadraticCurveTo(0, 0, 0.41, 0).quadraticCurveTo(0.82, 0, 0.82, 0.36).lineTo(0.82, 1).lineTo(0.54, 1).lineTo(0.54, 0.38).quadraticCurveTo(0.54, 0.24, 0.41, 0.24).quadraticCurveTo(0.28, 0.24, 0.28, 0.38).lineTo(0.28, 1).closePath(), []],
  M: [1.06, (s) => s.moveTo(0, 0).lineTo(0, 1).lineTo(0.28, 1).lineTo(0.52, 0.6).lineTo(0.76, 1).lineTo(1.04, 1).lineTo(1.04, 0).lineTo(0.77, 0).lineTo(0.77, 0.54).lineTo(0.52, 0.16).lineTo(0.27, 0.54).lineTo(0.27, 0).closePath(), []],
  O: [0.88, (s) => s.moveTo(0.43, 0).quadraticCurveTo(0.86, 0, 0.86, 0.5).quadraticCurveTo(0.86, 1, 0.43, 1).quadraticCurveTo(0, 1, 0, 0.5).quadraticCurveTo(0, 0, 0.43, 0),
    [(p) => p.moveTo(0.43, 0.24).quadraticCurveTo(0.29, 0.24, 0.29, 0.5).quadraticCurveTo(0.29, 0.76, 0.43, 0.76).quadraticCurveTo(0.57, 0.76, 0.57, 0.5).quadraticCurveTo(0.57, 0.24, 0.43, 0.24)]],
  D: [0.88, (s) => s.moveTo(0, 0).lineTo(0.4, 0).quadraticCurveTo(0.86, 0, 0.86, 0.5).quadraticCurveTo(0.86, 1, 0.4, 1).lineTo(0, 1).closePath(),
    [(p) => p.moveTo(0.28, 0.23).lineTo(0.28, 0.77).lineTo(0.39, 0.77).quadraticCurveTo(0.57, 0.77, 0.57, 0.5).quadraticCurveTo(0.57, 0.23, 0.39, 0.23).closePath()]],
  R: [0.87, (s) => s.moveTo(0, 0).lineTo(0.28, 0).lineTo(0.28, 0.29).lineTo(0.38, 0.29).lineTo(0.54, 0).lineTo(0.86, 0).lineTo(0.65, 0.35).quadraticCurveTo(0.82, 0.44, 0.82, 0.65).quadraticCurveTo(0.82, 1, 0.46, 1).lineTo(0, 1).closePath(),
    [(p) => p.moveTo(0.28, 0.52).lineTo(0.28, 0.79).lineTo(0.44, 0.79).quadraticCurveTo(0.54, 0.79, 0.54, 0.655).quadraticCurveTo(0.54, 0.52, 0.44, 0.52).closePath()]],
};

export function glyph(ch: string): { shapes: THREE.Shape[]; w: number } {
  const acute = ch === 'Ó';
  const [w, outer, holes] = GLYPHS[acute ? 'O' : ch];
  const s = new THREE.Shape();
  outer(s);
  s.holes = holes.map((h) => {
    const p = new THREE.Path();
    h(p);
    return p;
  });
  const shapes = [s];
  if (acute) shapes.push(new THREE.Shape([[0.32, 1.07], [0.5, 1.07], [0.72, 1.28], [0.42, 1.28]].map(([x, y]) => new THREE.Vector2(x, y))));
  return { shapes, w };
}

// ------------------------------------------------------------ batcher helpers

/** Quad whose winding is chosen so that it faces `want`. */
export function face(b: Batcher, name: MatName, p: [V3, V3, V3, V3], want: V3, o: PrimOpts & { uv?: [number, number, number, number]; color2?: number } = {}) {
  const [a, q, , d] = p;
  const ux = q[0] - a[0], uy = q[1] - a[1], uz = q[2] - a[2];
  const wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
  const dot = (uy * wz - uz * wy) * want[0] + (uz * wx - ux * wz) * want[1] + (ux * wy - uy * wx) * want[2];
  if (dot >= 0) b.quad(name, p[0], p[1], p[2], p[3], o);
  else b.quad(name, p[1], p[0], p[3], p[2], o);
}

/** Paves an arbitrary outline with a grid that follows the ground. Returns the matching collision mesh. */
export function drape(b: Batcher, name: MatName, ring: [number, number][], y: (x: number, z: number) => number, cell: number, color?: number) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const verts: number[] = [];
  const idx: number[] = [];
  const cut = (poly: [number, number][], axis: 0 | 1, lim: number, keep: 1 | -1) => {
    const out: [number, number][] = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const dp = (p[axis] - lim) * keep, dq = (q[axis] - lim) * keep;
      if (dp >= 0) out.push(p);
      if (dp >= 0 !== dq >= 0) {
        const t = dp / (dp - dq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    return out;
  };
  for (let gx = x0; gx < x1; gx += cell) {
    const col = cut(cut(ring, 0, gx, 1), 0, gx + cell, -1);
    if (col.length < 3) continue;
    for (let gz = z0; gz < z1; gz += cell) {
      const p = cut(cut(col, 1, gz, 1), 1, gz + cell, -1).filter((a, i, l) => Math.hypot(a[0] - l[(i + 1) % l.length][0], a[1] - l[(i + 1) % l.length][1]) > 1e-3);
      if (p.length < 3) continue;
      b.poly(name, p, y, { color });
      const c = verts.length / 3;
      let area = 0;
      for (let i = 0; i < p.length; i++) {
        const q = p[(i + 1) % p.length];
        area += p[i][0] * q[1] - q[0] * p[i][1];
        verts.push(p[i][0], y(p[i][0], p[i][1]), p[i][1]);
      }
      for (let i = 1; i < p.length - 1; i++) area > 0 ? idx.push(c, c + i + 1, c + i) : idx.push(c, c + i, c + i + 1);
    }
  }
  return { verts: new Float32Array(verts), idx: new Uint32Array(idx) };
}
