/**
 * Rasterised distance fields of the city plan. Terrain splatting and plant scattering ask thousands of questions such as
 * "how far is the nearest road edge": querying the road graph for each would take seconds.
 */
import { clamp, lerp, smoothstep } from '../../core/math';
import { pointInPoly, type Layout } from '../layout';
import { LAKE, bankZ, orlaZ, terrainHeight } from '../terrain';

const X0 = -768, Z0 = -80, STEP = 2;
const NX = 740, NZ = 552;
const FAR = 60;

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

  private constructor(layout: Layout) {
    for (const e of layout.edges) {
      if (e.surface === 'wood') continue;
      const reach = e.city ? 34 : 50;
      const half = e.width / 2;
      const rural = !e.city && e.surface === 'dirt';
      for (let i = 1; i < e.pts.length; i++) {
        const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i];
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        this.each(Math.min(ax, bx) - reach, Math.min(az, bz) - reach, Math.max(ax, bx) + reach, Math.max(az, bz) + reach, (x, z, k) => {
          const t = clamp(((x - ax) * dx + (z - az) * dz) / l2);
          const d = Math.hypot(x - ax - dx * t, z - az - dz * t) - half;
          if (d < this.road[k]) this.road[k] = d;
          if (rural && d < this.track[k]) this.track[k] = d;
        });
      }
    }
    for (const b of layout.blocks) this.each(b.bb[0], b.bb[1], b.bb[2], b.bb[3], (x, z, k) => {
      if (pointInPoly(x, z, b.curb)) this.built[k] = 1;
    });
    this.each(-460, -45, 460, 45, (x, z, k) => {
      if (z > bankZ(x) - 0.5 && z < orlaZ(x)) this.built[k] = 1;
    });
  }

  private each(x0: number, z0: number, x1: number, z1: number, fn: (x: number, z: number, k: number) => void) {
    const i0 = Math.max(0, Math.floor((x0 - X0) / STEP)), i1 = Math.min(NX - 1, Math.ceil((x1 - X0) / STEP));
    const j0 = Math.max(0, Math.floor((z0 - Z0) / STEP)), j1 = Math.min(NZ - 1, Math.ceil((z1 - Z0) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(X0 + i * STEP, Z0 + j * STEP, j * NX + i);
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

  /** Mown or trodden ground kept free of trees: airfield, terminal, bathing beach. */
  clearing(x: number, z: number): number {
    const strip = 1 - smoothstep(18, 36, boxDist(x, z, -446, 36, 678, 702));
    const terminal = 1 - smoothstep(4, 16, boxDist(x, z, -302, -178, 600, 680));
    const beach = 1 - smoothstep(3, 14, boxDist(x, z, 290, 375, 692, 737));
    return Math.max(strip, terminal, beach);
  }

  /** 0 in the open, 1 under closed forest. */
  forest(x: number, z: number): number {
    if (this.builtAt(x, z) > 0.02) return 0;
    const edge = smoothstep(8, 16, this.roadDist(x, z));
    if (edge <= 0) return 0;
    return edge * (1 - this.clearing(x, z)) * smoothstep(0.5, 1.7, terrainHeight(x, z));
  }
}

/** Relative distance to the lake centre: about 1 at the water line. */
export const lakeRing = (x: number, z: number) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
