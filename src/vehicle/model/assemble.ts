/** Turns part chunks into merged skinned geometry, with ambient occlusion baked per vertex from a voxel grid. */
import * as THREE from 'three';
import type { Chunk } from './kit';

const CELL = 0.025;
/** Ray length in cells. */
const STEPS = 16;
const RAYS = 24;

/** Evenly spread directions (Fibonacci sphere). */
const DIRS = Array.from({ length: RAYS }, (_, i) => {
  const y = 1 - ((i + 0.5) / RAYS) * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  return [Math.cos(a) * r, y, Math.sin(a) * r] as const;
});

class Voxels {
  private readonly o: [number, number, number];
  private readonly n: [number, number, number];
  private readonly data: Uint8Array;

  constructor(chunks: readonly Chunk[]) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const c of chunks) for (let i = 0; i < c.pos.length; i++) {
      const v = c.pos[i], k = i % 3;
      if (v < lo[k]) lo[k] = v;
      if (v > hi[k]) hi[k] = v;
    }
    this.o = [lo[0] - CELL, lo[1] - CELL, lo[2] - CELL];
    this.n = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k]) / CELL) + 3)) as [number, number, number];
    this.data = new Uint8Array(this.n[0] * this.n[1] * this.n[2]);
    for (const c of chunks) this.fill(c);
  }

  private index(x: number, y: number, z: number): number {
    const i = Math.floor((x - this.o[0]) / CELL), j = Math.floor((y - this.o[1]) / CELL), k = Math.floor((z - this.o[2]) / CELL);
    return i < 0 || j < 0 || k < 0 || i >= this.n[0] || j >= this.n[1] || k >= this.n[2] ? -1 : (k * this.n[1] + j) * this.n[0] + i;
  }

  private fill({ pos, idx }: Chunk) {
    const step = CELL * 0.75;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
      const ux = pos[b] - ax, uy = pos[b + 1] - ay, uz = pos[b + 2] - az, vx = pos[c] - ax, vy = pos[c + 1] - ay, vz = pos[c + 2] - az;
      const nu = Math.ceil(Math.hypot(ux, uy, uz) / step) || 1, nv = Math.ceil(Math.hypot(vx, vy, vz) / step) || 1;
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, m = Math.ceil(nv * (1 - u));
        for (let j = 0; j <= m; j++) {
          const v = m ? ((1 - u) * j) / m : 0;
          const k = this.index(ax + ux * u + vx * v, ay + uy * u + vy * v, az + uz * u + vz * v);
          if (k >= 0) this.data[k] = 1;
        }
      }
    }
  }

  /** 0 (buried) .. 1 (open sky) for a surface point. */
  open(x: number, y: number, z: number, nx: number, ny: number, nz: number, ground: boolean): number {
    const [w, h, d] = this.n, data = this.data, floor = ground ? -this.o[1] / CELL : -1e9;
    // Everything below is in cells.
    const px = (x - this.o[0]) / CELL + nx * 1.5, py = (y - this.o[1]) / CELL + ny * 1.5, pz = (z - this.o[2]) / CELL + nz * 1.5;
    let hit = 0, sum = 0;
    for (const [dx, dy, dz] of DIRS) {
      const c = nx * dx + ny * dy + nz * dz;
      if (c < 0.12) continue;
      sum += c;
      // The surface's own voxels do not shade it: only count hits after the ray has reached free space.
      let free = false, gx = px, gy = py, gz = pz;
      for (let t = 0; t < STEPS; t++, gx += dx, gy += dy, gz += dz) {
        if (gy < floor) {
          hit += c * (1 - t / STEPS) * 0.55;
          break;
        }
        const i = gx | 0, j = gy | 0, k = gz | 0;
        const inside = gx >= 0 && gy >= 0 && gz >= 0 && i < w && j < h && k < d;
        if (!inside || data[(k * h + j) * w + i] === 0) {
          free = true;
          if (!inside && !ground) break;
        } else if (free) {
          const f = 1 - t / STEPS;
          hit += c * f * (0.4 + 0.6 * f);
          break;
        } else if (t > 4) {
          hit += c * 0.5;
          break;
        }
      }
    }
    return sum ? 1 - hit / sum : 1;
  }
}

/** Writes occlusion into the fourth surface channel of every chunk. */
export function bakeOcclusion(targets: readonly Chunk[], occluders: readonly Chunk[], ground: boolean) {
  if (!occluders.some((c) => c.n)) return;
  const grid = new Voxels(occluders.filter((c) => c.n));
  for (const c of targets) for (let i = 0; i < c.n; i++) {
    const o = grid.open(c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2], c.nor[i * 3], c.nor[i * 3 + 1], c.nor[i * 3 + 2], ground);
    c.mat[i * 4 + 3] = Math.round(Math.min(1, Math.max(0.12, o * 1.12)) ** 1.25 * 255);
  }
}

export function toGeometry(chunks: readonly Chunk[]): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const c of chunks) {
    nv += c.n;
    ni += c.idx.length;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Uint16Array(nv * 4);
  const mat = new Uint8Array(nv * 4), fx = new Uint8Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, i = 0;
  for (const c of chunks) {
    pos.set(c.pos, v * 3);
    nor.set(c.nor, v * 3);
    uv.set(c.uv, v * 2);
    col.set(c.col, v * 4);
    mat.set(c.mat, v * 4);
    fx.set(c.fx, v * 4);
    si.set(c.si, v * 4);
    sw.set(c.sw, v * 4);
    for (let k = 0; k < c.idx.length; k++) idx[i + k] = c.idx[k] + v;
    v += c.n;
    i += c.idx.length;
  }
  const g = new THREE.BufferGeometry();
  const add = (name: string, a: THREE.TypedArray, size: number, norm = false) => g.setAttribute(name, new THREE.BufferAttribute(a, size, norm));
  add('position', pos, 3);
  add('normal', nor, 3);
  add('uv', uv, 2);
  add('color', col, 4, true);
  add('aMat', mat, 4, true);
  add('aFx', fx, 4);
  add('skinIndex', si, 4);
  add('skinWeight', sw, 4, true);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** Skinned mesh sharing the vehicle skeleton; bounds are fixed so culling never walks the vertices. */
export function skinnedMesh(name: string, material: THREE.Material, skeleton: THREE.Skeleton, bounds: THREE.Sphere): THREE.SkinnedMesh {
  const m = new THREE.SkinnedMesh(new THREE.BufferGeometry(), material);
  m.name = name;
  m.bind(skeleton, new THREE.Matrix4());
  m.boundingSphere = bounds;
  m.castShadow = m.receiveShadow = true;
  m.visible = false;
  m.onBeforeShadow = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(0, (m.userData.casters as number | undefined) ?? Infinity);
  m.onAfterShadow = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(0, Infinity);
  return m;
}
