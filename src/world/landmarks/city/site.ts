/** Build context of one landmark: frame, batches by visibility range, signs, lights and colliders. */
import * as THREE from 'three';
import type { ColliderSpec, FrameCtx, Surface } from '../../../core/contracts';
import { Rng } from '../../../core/rng';
import { Batcher, type PrimOpts, type V3 } from '../../../gfx/batcher';
import type { MatName } from '../../../gfx/materials';
import { CURB_H, type P2, type Place } from '../../layout';
import { terrainHeight } from '../../terrain';
import { type DecalMaterials, PuffBatch, QuadBatch } from './decals';
import type { SignKey } from './signs';

export const DETAIL_RANGE = 180;
const w = new THREE.Vector3();

/** Terrain heights around one place on a lazily filled 1 m grid: draping asks for the same spots thousands of times. */
class HeightCache {
  private static N = 170;
  private h = new Float32Array(HeightCache.N * HeightCache.N).fill(NaN);
  constructor(private cx: number, private cz: number) {}

  private at(i: number, k: number): number {
    const n = HeightCache.N, q = i + k * n;
    let v = this.h[q];
    if (v !== v) this.h[q] = v = terrainHeight(this.cx + i - n / 2, this.cz + k - n / 2);
    return v;
  }

  get(x: number, z: number): number {
    const n = HeightCache.N, u = x - this.cx + n / 2, v = z - this.cz + n / 2, i = Math.floor(u), k = Math.floor(v);
    if (i < 0 || k < 0 || i >= n - 1 || k >= n - 1) return terrainHeight(x, z);
    const a = u - i, b = v - k;
    return (this.at(i, k) * (1 - a) + this.at(i + 1, k) * a) * (1 - b) + (this.at(i, k + 1) * (1 - a) + this.at(i + 1, k + 1) * a) * b;
  }
}

export interface SignOpts {
  rotY?: number;
  rotX?: number;
  /** Night emission: 0 painted, ~1 back-lit. */
  glow?: number;
  color?: number;
  flip?: boolean;
  /** Horizontal part of the artwork to show, for signs bent over several quads. */
  slice?: [number, number];
}

export class Site {
  /** Walls, roofs and ground: always drawn, so keep it to three materials. */
  readonly a = new Batcher(0);
  /** Props and trims, hidden beyond DETAIL_RANGE. */
  readonly d = new Batcher(0);
  readonly colliders: ColliderSpec[] = [];
  readonly group = new THREE.Group();
  readonly rng: Rng;
  /** Extra per-frame behaviour (fans, windsocks). Only runs while the detail is visible. */
  readonly ticks: ((ctx: FrameCtx) => void)[] = [];
  private signs = new QuadBatch();
  private nets = new QuadBatch();
  private glows = new QuadBatch();
  private puffs = new PuffBatch();
  private frame = new THREE.Matrix4();
  private yaw = 0;
  private detail = new THREE.Group();
  private glowMesh: THREE.Mesh | null = null;
  private puffMesh: THREE.Mesh | null = null;
  private radius = 40;
  private heights: HeightCache;

  /** @param curb finished ground above the bare terrain: CURB_H in town, 0 in the wild. */
  constructor(readonly place: Place, private mats: DecalMaterials, seed: number, private curb = CURB_H) {
    this.rng = new Rng(seed);
    this.heights = new HeightCache(place.x, place.z);
    this.frame.makeRotationY(place.heading).setPosition(place.x, place.y, place.z);
    this.yaw = place.heading;
    this.a.at(place.x, place.y, place.z, place.heading);
    this.d.at(place.x, place.y, place.z, place.heading);
    this.radius = Math.hypot(place.w, place.d) / 2 + 12;
  }

  /** Runs `fn` in a nested frame shared by meshes, signs, lights and colliders. */
  in(x: number, y: number, z: number, rotY: number, fn: () => void) {
    const f = this.frame, yaw = this.yaw;
    this.frame = f.clone().multiply(new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z));
    this.yaw += rotY;
    this.a.push(x, y, z, rotY);
    this.d.push(x, y, z, rotY);
    fn();
    this.a.pop();
    this.d.pop();
    this.frame = f;
    this.yaw = yaw;
  }

  world(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.frame);
  }

  heading(rotY = 0) {
    return this.yaw + rotY;
  }

  /** Finished ground height at a local point, relative to the current frame. */
  g(x: number, z: number): number {
    w.set(x, 0, z).applyMatrix4(this.frame);
    return this.heights.get(w.x, w.z) + this.curb - this.frame.elements[13];
  }

  // ---- collision

  /** Solid box, base centre at (x, y, z) like Batcher.box. */
  solid(x: number, y: number, z: number, sx: number, sy: number, sz: number, rotY = 0, surface: Surface = 'concrete', tag?: string) {
    w.set(x, y + sy / 2, z).applyMatrix4(this.frame);
    this.colliders.push({ kind: 'box', pos: [w.x, w.y, w.z], half: [sx / 2, sy / 2, sz / 2], rotY: this.yaw + rotY, surface, tag });
  }

  pillar(x: number, y: number, z: number, r: number, h: number, surface: Surface = 'concrete') {
    w.set(x, y + h / 2, z).applyMatrix4(this.frame);
    this.colliders.push({ kind: 'cyl', pos: [w.x, w.y, w.z], halfH: h / 2, r, surface });
  }

  /** Triangle soup in local space (ramps, mounds). */
  soup(tris: V3[], surface: Surface) {
    const verts = new Float32Array(tris.length * 3);
    tris.forEach((t, i) => w.set(...t).applyMatrix4(this.frame).toArray(verts, i * 3));
    this.colliders.push({ kind: 'mesh', verts, idx: Uint32Array.from(tris, (_, i) => i), surface });
  }

  /** Visible box plus its collider. */
  block(b: Batcher, m: MatName, x: number, y: number, z: number, sx: number, sy: number, sz: number, o: PrimOpts & { skip?: string; bottom?: boolean; top?: MatName; topColor?: number } = {}) {
    b.box(m, x, y, z, sx, sy, sz, o);
    this.solid(x, y, z, sx, sy, sz, o.rotY ?? 0);
  }

  // ---- ground

  /**
   * Lays a polygon over the terrain. Shapes are clipped to a grid so they follow slopes; give a `surface` to
   * make it drivable.
   */
  drape(m: MatName, ring: P2[], lift = 0, o: { color?: number; surface?: Surface; cell?: number; batch?: Batcher; holes?: P2[][]; level?: number; tint?: (x: number, z: number) => number } = {}) {
    const cell = o.cell ?? 4;
    const holes = (o.holes ?? []).map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
    const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
    const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
    const pts = contour.concat(...holes);
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
    const soup: V3[] = [];
    const H = (x: number, z: number) => (o.level ?? this.g(x, z)) + lift;
    const tc = new THREE.Color();
    const put = (x: number, z: number) => {
      const e = 0.6;
      const nx = H(x - e, z) - H(x + e, z), nz = H(x, z - e) - H(x, z + e), l = Math.hypot(nx, 2 * e, nz);
      const y = H(x, z);
      pos.push(x, y, z);
      nor.push(nx / l, (2 * e) / l, nz / l);
      uv.push(x, z);
      if (o.tint) {
        tc.set(o.tint(x, z));
        col.push(tc.r, tc.g, tc.b);
      }
      soup.push([x, y, z]);
    };
    for (const f of faces) {
      const tri = f.map((i) => [pts[i].x, pts[i].y] as P2);
      const x0 = Math.min(...tri.map((q) => q[0])), x1 = Math.max(...tri.map((q) => q[0]));
      const z0 = Math.min(...tri.map((q) => q[1])), z1 = Math.max(...tri.map((q) => q[1]));
      const up = (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[1][1] - tri[0][1]) * (tri[2][0] - tri[0][0]) < 0;
      if (up === false) tri.reverse();
      for (let i = Math.floor(x0 / cell); i * cell < x1; i++) for (let j = Math.floor(z0 / cell); j * cell < z1; j++) {
        const q = clipCell(tri, i * cell, j * cell, cell);
        for (let k = 1; k < q.length - 1; k++) {
          put(...q[0]);
          put(...q[k]);
          put(...q[k + 1]);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (o.tint) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    (o.batch ?? this.a).add(m, g, undefined, { color: o.color });
    if (o.surface) this.soup(soup, o.surface);
  }

  /** Axis-aligned rectangle version of `drape`. */
  pad(m: MatName, x0: number, z0: number, x1: number, z1: number, lift = 0, o: Parameters<Site['drape']>[3] = {}) {
    this.drape(m, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], lift, o);
  }

  /** Raised kerb running along a polyline over the terrain. */
  kerb(m: MatName, pts: P2[], h = 0.12, t = 0.14, o: { color?: number; batch?: Batcher; closed?: boolean; lift?: number } = {}) {
    const b = o.batch ?? this.a;
    const n = pts.length;
    const lift = o.lift ?? 0;
    const side = (i: number): P2 => {
      const a = pts[o.closed ? (i + n - 1) % n : Math.max(0, i - 1)], c = pts[o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      return [((c[1] - a[1]) / l) * (t / 2), (-(c[0] - a[0]) / l) * (t / 2)];
    };
    const c = { color: o.color };
    for (let i = 0; i < (o.closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      const [ax, az] = pts[i], [bx, bz] = pts[j];
      const s = side(i), e = side(j);
      const ya = this.g(ax, az) + lift, yb = this.g(bx, bz) + lift;
      const L0: V3 = [ax + s[0], ya - 0.1, az + s[1]], L1: V3 = [bx + e[0], yb - 0.1, bz + e[1]];
      const R0: V3 = [ax - s[0], ya - 0.1, az - s[1]], R1: V3 = [bx - e[0], yb - 0.1, bz - e[1]];
      const up = (v: V3): V3 => [v[0], v[1] + h + 0.1, v[2]];
      b.quad(m, L1, L0, up(L0), up(L1), c);
      b.quad(m, R0, R1, up(R1), up(R0), c);
      b.quad(m, up(R0), up(R1), up(L1), up(L0), c);
    }
  }

  // ---- signs, nets, light

  /** Atlas sign centred at (x, y, z), facing +z. */
  sign(key: SignKey, x: number, y: number, z: number, sw: number, sh: number, o: SignOpts = {}) {
    const m = this.frame.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rotX ?? 0, o.rotY ?? 0, 0, 'YXZ')).setPosition(x, y, z));
    const r = this.mats.atlas.region(key);
    const hw = sw / 2, hh = sh / 2;
    this.signs.quad(m, [[-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]], o.flip ? { ...r, u0: r.u1, u1: r.u0 } : r, o.color ?? 0xffffff, o.glow ?? 0);
  }

  /** Sign on arbitrary corners (counter-clockwise from the bottom left). */
  signQuad(key: SignKey, q: [V3, V3, V3, V3], o: SignOpts = {}) {
    const r = this.mats.atlas.region(key), [a, b] = o.slice ?? [0, 1], w = r.u1 - r.u0;
    this.signs.quad(this.frame, q, { ...r, u0: r.u0 + w * a, u1: r.u0 + w * b }, o.color ?? 0xffffff, o.glow ?? 0);
  }

  /** Netting or wire mesh; `tile` is the size of one diamond in metres. */
  net(q: [V3, V3, V3, V3], tile = 0.12, color = 0xffffff) {
    const u = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]) / tile;
    const v = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]) / tile;
    this.nets.quad(this.frame, q, { u0: 0, v0: 0, u1: u, v1: v }, color);
  }

  /** Night-time halo around a lamp. */
  halo(x: number, y: number, z: number, size = 0.8, color = 0xffb765) {
    this.glows.halo(this.frame, [x, y, z], size, color);
  }

  /** Night-time pool of light on the ground. */
  pool(x: number, y: number, z: number, rx: number, rz = rx, color = 0x7a4c22) {
    this.glows.quad(this.frame, [[x - rx, y, z + rz], [x + rx, y, z + rz], [x + rx, y, z - rz], [x - rx, y, z - rz]], { u0: -1, v0: -1, u1: 1, v1: 1 }, color);
  }

  /** Pool of light draped over the terrain. */
  groundPool(x: number, z: number, rx: number, rz = rx, color = 0x7a4c22) {
    const n = 5, lift = 0.07;
    const at = (i: number, k: number): V3 => {
      const px = x + (i / n) * 2 * rx - rx, pz = z + (k / n) * 2 * rz - rz;
      return [px, this.g(px, pz) + lift, pz];
    };
    const u = (i: number) => (i / n) * 2 - 1;
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) this.glows.quad(this.frame, [at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), at(i, k)], { u0: u(i), v0: u(k + 1), u1: u(i + 1), v1: u(k) }, color);
  }

  /** Light washing a wall that faces +z. */
  wash(x: number, y: number, z: number, rx: number, ry: number, color = 0x6b4420) {
    this.glows.quad(this.frame, [[x - rx, y - ry, z], [x + rx, y - ry, z], [x + rx, y + ry, z], [x - rx, y + ry, z]], { u0: -1, v0: -1, u1: 1, v1: 1 }, color);
  }

  puff(at: V3, vel: V3, q: Parameters<PuffBatch['add']>[3]) {
    this.puffs.add(this.frame, at, vel, q);
  }

  // ---- output

  build() {
    // Ground, glass and small bright hardware cost shadow draw calls without a visible gain.
    const flat = new Set<MatName>(['lampGlow', 'windowDark', 'glass', 'metal', 'grass', 'dirt']);
    const cast = (m: MatName) => !flat.has(m);
    this.group.name = this.place.id;
    this.group.add(this.a.build({ cast }));
    const signs = this.signs.build(this.mats.sign, 'aGlow');
    if (signs) {
      signs.receiveShadow = true;
      this.group.add(signs);
    }
    this.detail.add(this.d.build({ cast }));
    const nets = this.nets.build(this.mats.net, 'aPad');
    if (nets) this.detail.add(nets);
    this.puffMesh = this.puffs.build(this.mats.puff);
    if (this.puffMesh) this.detail.add(this.puffMesh);
    this.glowMesh = this.glows.build(this.mats.glow, 'aSize');
    if (this.glowMesh) this.detail.add(this.glowMesh);
    this.group.add(this.detail);
  }

  /** Moving parts live with the detail group. */
  attach(o: THREE.Object3D) {
    this.detail.add(o);
  }

  update(ctx: FrameCtx) {
    const p = ctx.camera.position;
    const d = Math.hypot(p.x - this.place.x, p.z - this.place.z) - this.radius;
    this.detail.visible = d < DETAIL_RANGE - 30;
    if (this.glowMesh) this.glowMesh.visible = ctx.night > 0.03;
    if (this.puffMesh) this.puffMesh.visible = d < 90;
    if (this.detail.visible) for (const t of this.ticks) t(ctx);
  }
}

/** Sutherland-Hodgman against one grid cell. */
function clipCell(poly: P2[], x: number, z: number, s: number): P2[] {
  let out = poly;
  const planes: [number, number, number][] = [[1, 0, -x], [-1, 0, x + s], [0, 1, -z], [0, -1, z + s]];
  for (const [a, b, c] of planes) {
    const src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const p = src[i], q = src[(i + 1) % src.length];
      const dp = a * p[0] + b * p[1] + c, dq = a * q[0] + b * q[1] + c;
      if (dp >= 0) out.push(p);
      if (dp >= 0 !== dq >= 0) {
        const t = dp / (dp - dq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    if (out.length < 3) return [];
  }
  return out;
}
