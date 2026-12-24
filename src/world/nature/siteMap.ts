/**
 * Rasterised distance fields of the city plan. Terrain splatting and plant scattering ask thousands of questions such as
 * "how far is the nearest road edge": querying the road graph for each would take seconds.
 */
import { clamp, lerp, smoothstep } from '../../core/math';
import type { Layout, P2, Place } from '../layout';
import { LAKE, bankZ, orlaZ, terrainHeight } from '../terrain';

const X0 = -768, Z0 = -80, STEP = 2;
const NX = 740, NZ = 552;
const FAR = 60;
const HSTEP = 4, HX = 370, HZ = 276;
const BX = Math.ceil(NX / 8), BZ = Math.ceil(NZ / 8);

export const EXTENT = { minX: -760, maxX: 700, minZ: -75, maxZ: 1010 };

const boxDist = (x: number, z: number, x0: number, x1: number, z0: number, z1: number) =>
  Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

const cache = new WeakMap<Layout, SiteMap>();

export class SiteMap {
  /** Metres to the nearest road edge, negative on the road. */
  private road = new Float32Array(NX * NZ).fill(FAR);
  /** Same, unpaved rural roads only. */
  private track = new Float32Array(NX * NZ).fill(FAR);
  /** 1 inside blocks and on the riverside promenade. */
  private built = new Uint8Array(NX * NZ);

  static of(layout: Layout): SiteMap {
    let m = cache.get(layout);
    if (!m) cache.set(layout, (m = new SiteMap(layout)));
    return m;
  }

  /** Coarse ground height for shading and density decisions; placement uses the exact function. */
  private height = new Float32Array(HX * HZ);
  /** 1 where a 16 m block has any ground left for plants. */
  private wild = new Uint8Array(BX * BZ);
  private villages: Place[];

  private constructor(layout: Layout) {
    this.villages = layout.places.filter((p) => p.kind === 'village');
    for (let j = 0; j < HZ; j++) for (let i = 0; i < HX; i++) this.height[j * HX + i] = terrainHeight(X0 + i * HSTEP, Z0 + j * HSTEP);
    for (const b of layout.blocks) this.fill(b.curb);
    for (let i = 0; i < NX; i++) {
      const x = X0 + i * STEP;
      if (Math.abs(x) > 460) continue;
      const j1 = Math.floor((orlaZ(x) - Z0) / STEP);
      for (let j = Math.max(0, Math.ceil((bankZ(x) - 0.5 - Z0) / STEP)); j <= j1; j++) this.built[j * NX + i] = 1;
    }
    for (const e of layout.edges) {
      const half = e.width / 2;
      const rural = !e.city && e.surface === 'dirt';
      const m = e.pts.length >> 1;
      const [ax, az] = e.pts[m - 1], [bx, bz] = e.pts[m];
      const l = Math.hypot(bx - ax, bz - az) || 1, off = half + 5;
      const nx = ((bz - az) / l) * off, nz = (-(bx - ax) / l) * off, mx = (ax + bx) / 2, mz = (az + bz) / 2;
      // Streets with blocks on both sides matter only up to their kerbs.
      const inner = e.city && !!layout.blockAt(mx + nx, mz + nz) && !!layout.blockAt(mx - nx, mz - nz);
      for (let i = 1; i < e.pts.length; i++) this.stroke(e.pts[i - 1], e.pts[i], half, inner ? 5 : e.city || e.surface === 'wood' ? 34 : 50, rural);
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i;
      if (this.built[k] || this.road[k] <= 0.3) continue;
      // Mark the neighbours too: callers ask with blocks that do not line up with these.
      const bi = i >> 3, bj = j >> 3;
      for (let q = Math.max(0, bj - 1); q <= Math.min(BZ - 1, bj + 1); q++) for (let p = Math.max(0, bi - 1); p <= Math.min(BX - 1, bi + 1); p++) this.wild[q * BX + p] = 1;
      i |= 7;
    }
  }

  /** Distance field of one road segment. */
  private stroke([ax, az]: P2, [bx, bz]: P2, half: number, reach: number, rural: boolean) {
    const r = reach + half;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - X0) / STEP)), i1 = Math.min(NX - 1, Math.ceil((Math.max(ax, bx) + r - X0) / STEP));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - r - Z0) / STEP)), j1 = Math.min(NZ - 1, Math.ceil((Math.max(az, bz) + r - Z0) / STEP));
    const dx = bx - ax, dz = bz - az, inv = 1 / (dx * dx + dz * dz || 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = X0 + i * STEP - ax, pz = Z0 + j * STEP - az;
      let t = (px * dx + pz * dz) * inv;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - dx * t, qz = pz - dz * t;
      const d = Math.sqrt(qx * qx + qz * qz) - half;
      const k = j * NX + i;
      if (d < this.road[k]) this.road[k] = d;
      if (rural && d < this.track[k]) this.track[k] = d;
    }
  }

  /** Scanline fill of a block outline. */
  private fill(ring: P2[]) {
    let z0 = Infinity, z1 = -Infinity;
    for (const [, z] of ring) {
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    const xs: number[] = [];
    for (let j = Math.max(0, Math.ceil((z0 - Z0) / STEP)); j <= Math.min(NZ - 1, (z1 - Z0) / STEP); j++) {
      const z = Z0 + j * STEP;
      xs.length = 0;
      for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
        const [xa, za] = ring[i], [xb, zb] = ring[k];
        if (za > z !== zb > z) xs.push(((xb - xa) * (z - za)) / (zb - za) + xa);
      }
      xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) {
        for (let i = Math.max(0, Math.ceil((xs[q] - X0) / STEP)); i <= Math.min(NX - 1, (xs[q + 1] - X0) / STEP); i++) this.built[j * NX + i] = 1;
      }
    }
  }

  private sample(f: ArrayLike<number>, x: number, z: number): number {
    const u = clamp((x - X0) / STEP, 0, NX - 1.001), v = clamp((z - Z0) / STEP, 0, NZ - 1.001);
    const i = Math.floor(u), j = Math.floor(v), k = j * NX + i;
    return lerp(lerp(f[k], f[k + 1], u - i), lerp(f[k + NX], f[k + NX + 1], u - i), v - j);
  }

  /** Metres to the nearest road edge (negative on it), capped at 60. */
  roadDist = (x: number, z: number) => this.sample(this.road, x, z);
  /** Metres to the nearest unpaved rural road edge. */
  trackDist = (x: number, z: number) => this.sample(this.track, x, z);
  /** 0..1, how much of the spot is covered by blocks or promenade. */
  builtAt = (x: number, z: number) => this.sample(this.built, x, z);

  /** Approximate ground height. */
  heightAt(x: number, z: number): number {
    const u = clamp((x - X0) / HSTEP, 0, HX - 1.001), v = clamp((z - Z0) / HSTEP, 0, HZ - 1.001);
    const i = Math.floor(u), j = Math.floor(v), k = j * HX + i, h = this.height;
    return lerp(lerp(h[k], h[k + 1], u - i), lerp(h[k + HX], h[k + HX + 1], u - i), v - j);
  }

  /** False when everything within about 16 m of a point is paved or built up. */
  isOpen(x: number, z: number): boolean {
    return this.wild[clamp(Math.floor((z - Z0) / 16), 0, BZ - 1) * BX + clamp(Math.floor((x - X0) / 16), 0, BX - 1)] === 1;
  }

  /** Streets enclosed by the outer ring road: nothing of the bare terrain is visible there. */
  downtown(x: number, z: number): boolean {
    return Math.abs(x) < 418 && z > orlaZ(x) + 9 && z < 556;
  }

  /** Mown or trodden ground kept free of trees: airfield, terminal, bathing beach, villages. */
  clearing(x: number, z: number): number {
    if (z < 580 || x < -560 || x > 400) return 0;
    const strip = 1 - smoothstep(18, 36, boxDist(x, z, -446, 36, 678, 702));
    const terminal = 1 - smoothstep(4, 16, boxDist(x, z, -302, -178, 600, 680));
    const beach = 1 - smoothstep(3, 14, boxDist(x, z, 290, 375, 692, 737));
    let yard = 0;
    for (const p of this.villages) {
      const dx = x - p.x, dz = z - p.z, s = Math.sin(p.heading), c = Math.cos(p.heading);
      yard = Math.max(yard, 1 - smoothstep(2, 10, boxDist(dx * c - dz * s, dx * s + dz * c, -p.w / 2, p.w / 2, -p.d / 2, p.d / 2)));
    }
    return Math.max(strip, terminal, beach, yard);
  }

  /** 0 in the open, 1 under closed forest. */
  forest(x: number, z: number): number {
    if (this.builtAt(x, z) > 0.02) return 0;
    const edge = smoothstep(8, 16, this.roadDist(x, z));
    if (edge <= 0) return 0;
    return edge * (1 - this.clearing(x, z)) * smoothstep(0.5, 1.7, this.heightAt(x, z));
  }
}

/** Relative distance to the lake centre: about 1 at the water line. */
export const lakeRing = (x: number, z: number) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
