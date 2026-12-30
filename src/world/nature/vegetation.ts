/**
 * Vegetation renderer. All plants live in flat arrays sorted by 64 m cell. Whenever the view changes, visible cells hand
 * their plants to one instanced batch per shape and level of detail, so the draw-call count is bounded by the catalogue
 * and not by the size of the forest.
 */
import * as THREE from 'three';
import type { FrameCtx, Quality, WorldModule } from '../../core/contracts';
import type { Layout } from '../layout';
import { terrainHeight } from '../terrain';
import { canopyPatch, farGeometries, type FarKind } from './farTrees';
import { foliageMaterials, STRIDE, uEye } from './foliageMaterial';
import { PlantBatch } from './instancing';
import { PlantList, canopyTiles, scatterFlora } from './scatter';
import { EXTENT, SiteMap } from './siteMap';
import { KINDS, KIND_NAMES, shapeOf, type KindName } from './species';

interface Ranges {
  /** Full tree, reduced tree, silhouettes up to the merged canopy tiles. */
  near: number;
  mid: number;
  tile: number;
  under: [number, number];
  grass: number;
  shadow: number;
}

const RANGES: Record<Quality, Ranges> = {
  low: { near: 18, mid: 66, tile: 210, under: [12, 42], grass: 32, shadow: 50 },
  medium: { near: 28, mid: 92, tile: 280, under: [18, 60], grass: 42, shadow: 66 },
  high: { near: 38, mid: 140, tile: 420, under: [25, 84], grass: 60, shadow: 100 },
  ultra: { near: 70, mid: 230, tile: 600, under: [40, 120], grass: 80, shadow: 140 },
};

const CELL = 64;
const X0 = -960, Z0 = -128;
const CX = 30, CZ = 21;

interface Slot {
  near: PlantBatch | null;
  mid: PlantBatch | null;
  far: PlantBatch | null;
  /** Squared switch distances. */
  n2: number;
  m2: number;
  f2: number;
  /** Size of the unit silhouette for this species. */
  farR: number;
  farH: number;
  r: number;
  h: number;
  /** Ground cover thins out plant by plant. */
  thin: number;
  /** Forest species and patches of canopy, as opposed to the trees of the town. */
  woods: boolean;
}

const KIND_INDEX = new Map(KIND_NAMES.map((n, i) => [n, i]));

/** Plants of one group, sorted by cell. */
class CellStore {
  readonly data: Float32Array;
  readonly slot: Uint8Array;
  readonly start = new Uint32Array(CX * CZ + 1);

  constructor(list: PlantList, pick: (i: number) => boolean) {
    const cellOf = (i: number) => {
      const x = Math.floor((list.data[i * STRIDE] - X0) / CELL), z = Math.floor((list.data[i * STRIDE + 2] - Z0) / CELL);
      return Math.max(0, Math.min(CZ - 1, z)) * CX + Math.max(0, Math.min(CX - 1, x));
    };
    const ids: number[] = [];
    for (let i = 0; i < list.n; i++) if (pick(i)) ids.push(i);
    for (const i of ids) this.start[cellOf(i) + 1]++;
    for (let c = 0; c < CX * CZ; c++) this.start[c + 1] += this.start[c];
    const fill = this.start.slice();
    this.data = new Float32Array(ids.length * STRIDE);
    this.slot = new Uint8Array(ids.length);
    for (const i of ids) {
      const k = fill[cellOf(i)]++;
      for (let q = 0; q < STRIDE; q++) this.data[k * STRIDE + q] = list.data[i * STRIDE + q];
      this.slot[k] = KIND_INDEX.get(list.kind[i])!;
    }
  }
}

export function createVegetation(layout: Layout, quality: Quality): WorldModule {
  const group = new THREE.Group();
  group.name = 'vegetation';
  const range = RANGES[quality];
  const { plants, colliders } = scatterFlora(layout, quality);
  const tiles = canopyTiles(layout);
  const site = SiteMap.of(layout);

  const count = new Map<KindName, number>();
  for (const k of plants.kind) count.set(k, (count.get(k) ?? 0) + 1);
  const mats = foliageMaterials(quality);
  const coverMats = foliageMaterials(quality, range.grass);
  const batches: PlantBatch[] = [];
  const batch = (shape: THREE.BufferGeometry, capacity: number, name: string, cast: boolean, m = mats) => {
    const b = new PlantBatch(shape, Math.max(1, capacity), m, { cast, name });
    batches.push(b);
    group.add(b.mesh);
    return b;
  };

  const farCount = new Map<FarKind, number>();
  for (const [k, n] of count) {
    const f = KINDS[k].far;
    if (f && f !== 'own') farCount.set(f, (farCount.get(f) ?? 0) + n);
  }
  const far = new Map<FarKind, PlantBatch>();
  for (const [f, n] of farCount) far.set(f, batch(farGeometries[f](), Math.min(n, 7000), `far ${f}`, false));

  const midBatches = new Map<string, PlantBatch>();
  const midCount = new Map<string, number>();
  for (const [k, n] of count) midCount.set(KINDS[k].midOf ?? k, (midCount.get(KINDS[k].midOf ?? k) ?? 0) + n);
  const midBatch = (k: KindName) => {
    const owner = KINDS[k].midOf ?? k;
    let b = midBatches.get(owner);
    if (!b) midBatches.set(owner, (b = batch(shapeOf(KINDS[owner as KindName], 1), Math.min(midCount.get(owner)!, 2600), `mid ${owner}`, KINDS[k].role === 'tree')));
    return b;
  };

  const slots: Slot[] = KIND_NAMES.map((name) => {
    const k = KINDS[name];
    const n = count.get(name) ?? 0;
    const s: Slot = { near: null, mid: null, far: null, n2: 0, m2: 0, f2: 0, farR: k.r, farH: k.h, r: k.r, h: k.h, thin: 0, woods: /^(canopy|bush|acai|embauba|patch)/.test(name) };
    if (k.role === 'patch') {
      s.far = batch(canopyPatch(k.seed), 1600, name, false);
      s.farR = s.farH = 1;
      s.f2 = 4000 ** 2;
      return s;
    }
    if (!n) return s;
    if (k.role === 'grass') {
      s.near = batch(shapeOf(k, 0), Math.min(n, 12000), name, false, coverMats);
      s.n2 = range.grass ** 2;
      s.thin = 1;
      return s;
    }
    s.near = batch(shapeOf(k, 0), Math.min(n, 900), name, k.cast ?? false);
    s.mid = midBatch(name);
    if (k.role === 'tree') {
      s.n2 = range.near ** 2;
      s.m2 = (range.mid * (k.far === 'bush' ? 0.72 : 1)) ** 2;
      if (k.far === 'own') {
        s.far = batch(shapeOf(k, 2), n, `far ${name}`, false);
        s.farR = s.farH = 1;
      } else s.far = far.get(k.far!)!;
      s.f2 = (k.far === 'bush' ? range.tile * 1.3 : 1300) ** 2;
      if (k.far === 'emergent') s.n2 *= 1.8;
    } else {
      s.n2 = range.under[0] ** 2;
      s.m2 = (k.role === 'water' ? range.mid * 1.6 : range.under[1]) ** 2;
      if (k.role === 'water') s.n2 *= 1.8;
    }
    return s;
  });

  // Plants under closed forest give way to canopy tiles far away; everything else is always drawn individually.
  const wooded = (i: number) => {
    if (KINDS[plants.kind[i]].role !== 'tree') return false;
    const x = plants.data[i * STRIDE], z = plants.data[i * STRIDE + 2];
    return x > EXTENT.minX && z < EXTENT.maxZ && site.forest(x, z) > 0.75;
  };
  const inForest = Uint8Array.from({ length: plants.n }, (_, i) => (wooded(i) ? 1 : 0));
  const low = (i: number) => {
    const role = KINDS[plants.kind[i]].role;
    return role === 'under' || role === 'grass';
  };
  const open = new CellStore(plants, (i) => !inForest[i] && !low(i));
  const forest = new CellStore(plants, (i) => !!inForest[i] && !low(i));
  const cover = new CellStore(plants, low);
  const canopy = new CellStore(tiles, () => true);
  const coverReach = Math.max(range.under[1], range.grass) + CELL * 0.71;

  const empty = Uint8Array.from({ length: CX * CZ }, (_, c) => ([open, forest, cover, canopy].every((t) => t.start[c] === t.start[c + 1]) ? 1 : 0));

  const planes = new Float32Array(16);
  const view = new THREE.Matrix4();
  const last = { x: Infinity, y: 0, z: 0, dx: 0, dy: 0, dz: 0, fov: 0 };
  let ex = 0, ey = 0, ez = 0, grounded = true;

  const outside = (x: number, y: number, z: number, r: number) => {
    for (let i = 0; i < 16; i += 4) if (planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3] < -r) return true;
    return false;
  };

  const emit = (store: CellStore, cell: number) => {
    const { data, slot, start } = store;
    for (let i = start[cell], end = start[cell + 1]; i < end; i++) {
      const s = slots[slot[i]];
      const o = i * STRIDE;
      const x = data[o], z = data[o + 2];
      const dx = x - ex, dz = z - ez, dy = data[o + 1] - ey;
      const d2 = dx * dx + dz * dz + dy * dy * 0.5;
      if (d2 > s.f2 && d2 > s.m2 && d2 > s.n2) continue;
      const k = data[o + 3], tall = data[o + 5];
      if (s.thin && d2 > s.n2 * (0.45 + 0.55 * data[o + 7]) ** 2) continue;
      const lod = d2 < s.n2 ? s.near : d2 < s.m2 ? s.mid : s.far;
      if (!lod) continue;
      // Seen from the ground, the forest hides most of itself.
      if (grounded && s.woods && d2 > 48400 && data[o + 7] > (d2 > 90000 ? 0.45 : 0.68)) continue;
      // Off-screen plants still drop shadows into the picture, hence the generous margin close by.
      const margin = s.thin ? 1 : d2 < 8100 ? s.h * tall * 1.1 : 3 + Math.sqrt(d2) * 0.035;
      if (outside(x, data[o + 1] + s.h * tall * 0.5, z, Math.max(s.r * k, s.h * tall * 0.5) + margin)) continue;
      if (lod === s.far) lod.push(data, o, s.farR, s.farH);
      else lod.push(data, o);
    }
  };

  const rebuild = () => {
    for (const b of batches) b.clear();
    const tile2 = range.tile ** 2;
    const reach = CELL * 0.71;
    for (let pass = 0; pass < 2; pass++) {
      for (let cz = 0; cz < CZ; cz++) {
        for (let cx = 0; cx < CX; cx++) {
          const c = cz * CX + cx;
          if (empty[c]) continue;
          const x = X0 + (cx + 0.5) * CELL, z = Z0 + (cz + 0.5) * CELL;
          const d = Math.hypot(x - ex, z - ez);
          if (d - reach < range.shadow !== (pass === 0)) continue;
          if (outside(x, 16, z, reach + 26 + (d < 150 ? 22 : d * 0.035))) continue;
          emit(open, c);
          if (d < coverReach) emit(cover, c);
          if (d * d + ey * ey * 0.5 < tile2 || canopy.start[c] === canopy.start[c + 1]) emit(forest, c);
          else emit(canopy, c);
        }
      }
      if (pass === 0) for (const b of batches) b.markCasters();
    }
    for (const b of batches) b.commit();
  };

  const update = (ctx: FrameCtx) => {
    const cam = ctx.camera;
    cam.updateMatrixWorld();
    const m = cam.matrixWorld.elements;
    ex = m[12];
    ey = m[13];
    ez = m[14];
    uEye.value.set(ex, ey, ez);
    grounded = ey < terrainHeight(ex, ez) + 13;
    const moved = (ex - last.x) ** 2 + (ey - last.y) ** 2 + (ez - last.z) ** 2;
    const turned = m[8] * last.dx + m[9] * last.dy + m[10] * last.dz;
    if (moved < 5 && turned > 0.9994 && Math.abs(cam.fov - last.fov) < 1.5) return;
    last.x = ex;
    last.y = ey;
    last.z = ez;
    last.dx = m[8];
    last.dy = m[9];
    last.dz = m[10];
    last.fov = cam.fov;
    view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const e = view.elements;
    for (let i = 0; i < 4; i++) {
      const row = i >> 1, sign = i % 2 ? 1 : -1;
      const a = e[3] + sign * e[row], b = e[7] + sign * e[4 + row], c = e[11] + sign * e[8 + row], w = e[15] + sign * e[12 + row];
      const l = 1 / Math.hypot(a, b, c);
      planes[i * 4] = a * l;
      planes[i * 4 + 1] = b * l;
      planes[i * 4 + 2] = c * l;
      planes[i * 4 + 3] = w * l;
    }
    rebuild();
  };

  return { group, colliders, update };
}
