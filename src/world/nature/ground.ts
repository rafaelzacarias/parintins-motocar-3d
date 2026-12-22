/** Terrain mesh: an adaptive grid, two metres near roads and shores and eight metres where nothing happens. */
import * as THREE from 'three';
import { clamp, smoothstep } from '../../core/math';
import type { Quality, WorldModule } from '../../core/contracts';
import type { Layout } from '../layout';
import { terrainHeight } from '../terrain';
import { groundMaterial } from './groundMaterial';
import { EXTENT, SiteMap, lakeRing } from './siteMap';

const NX = 182, NZ = 136;
/** Base cells per chunk side; chunks are about 224 m. Few and large: triangles are cheaper than draw calls. */
const CHUNK = 28;
/** Finest subdivision of a base cell. */
const Q = 4;
const DX = (EXTENT.maxX - EXTENT.minX) / NX, DZ = (EXTENT.maxZ - EXTENT.minZ) / NZ;

export function createTerrain(layout: Layout, quality: Quality): WorldModule {
  const site = SiteMap.of(layout);
  const group = new THREE.Group();
  group.name = 'terrain';

  // Landmark floors that are dead level on sloping ground.
  const pads = layout.places
    .filter((p) => p.kind === 'garage' || p.kind === 'gasDepot' || p.kind === 'fuel' || p.kind === 'food' || p.kind === 'ice')
    .map((p) => ({ x: p.x, z: p.z, s: Math.sin(p.heading), c: Math.cos(p.heading), hw: p.w / 2 + 5, hd: p.d / 2 + 5, y: p.y - 0.3 }));

  /** The mesh dives below roads, pavements and floors that other modules drape at terrainHeight. */
  const surface = (x: number, z: number): number => {
    const town = site.downtown(x, z);
    const built = town ? 1 : site.builtAt(x, z);
    let y = terrainHeight(x, z) - Math.max(0.35 * smoothstep(0.02, 0.4, built), 0.14 * (1 - smoothstep(0.6, 3.4, site.roadDist(x, z))));
    if (built > 0) for (const p of pads) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx * p.c - dz * p.s) < p.hw && Math.abs(dx * p.s + dz * p.c) < p.hd) y = Math.min(y, p.y);
    }
    return y;
  };

  const level = subdivision(site, surface, quality);
  const material = groundMaterial();
  for (let cz = 0; cz < NZ; cz += CHUNK) {
    for (let cx = 0; cx < NX; cx += CHUNK) {
      const g = chunk(cx, cz, Math.min(NX, cx + CHUNK), Math.min(NZ, cz + CHUNK), level, surface, site);
      const m = new THREE.Mesh(g, material);
      m.name = `ground ${cx},${cz}`;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  }
  return { group, colliders: [] };
}

/** Subdivision (1, 2 or 4) of every base cell. */
function subdivision(site: SiteMap, surface: (x: number, z: number) => number, quality: Quality): Uint8Array {
  const corner = new Float32Array((NX + 1) * (NZ + 1));
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) corner[j * (NX + 1) + i] = surface(EXTENT.minX + i * DX, EXTENT.minZ + j * DZ);
  const out = new Uint8Array(NX * NZ);
  const max = quality === 'low' ? 2 : 4;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * (NX + 1) + i;
    const a = corner[k], b = corner[k + 1], c = corner[k + NX + 1], d = corner[k + NX + 2];
    const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    const x = EXTENT.minX + (i + 0.5) * DX, z = EXTENT.minZ + (j + 0.5) * DZ;
    let l = 1;
    if (site.downtown(x, z)) {
      // Hidden under streets and yards: only steep pads need more than one quad.
      if (Math.abs(surface(x, z) - (a + b + c + d) / 4) > 0.2) l = 2;
    } else if (hi > -2.4) {
      const err = Math.max(
        Math.abs(surface(x, z) - (a + b + c + d) / 4), Math.abs(surface(x, z - DZ / 2) - (a + b) / 2), Math.abs(surface(x, z + DZ / 2) - (c + d) / 2),
        Math.abs(surface(x - DX / 2, z) - (a + c) / 2), Math.abs(surface(x + DX / 2, z) - (b + d) / 2),
      );
      const open = site.builtAt(x, z) < 0.5;
      const road = site.roadDist(x, z);
      if (err > 0.2 || (lo < 1.7 && hi > -0.9) || (open && road > -6 && road < 6)) l = 4;
      else if (err > 0.06) l = 2;
    }
    out[j * NX + i] = Math.min(l, max);
  }
  return out;
}

function chunk(x0: number, z0: number, x1: number, z1: number, level: Uint8Array, surface: (x: number, z: number) => number, site: SiteMap): THREE.BufferGeometry {
  const w = (x1 - x0) * Q + 1, h = (z1 - z0) * Q + 1;
  const ids = new Int32Array(w * h).fill(-1);
  const pos: number[] = [], nor: number[] = [], splat: number[] = [], idx: number[] = [];
  const vert = (i: number, j: number): number => {
    const k = j * w + i;
    if (ids[k] >= 0) return ids[k];
    const x = EXTENT.minX + (x0 + i / Q) * DX, z = EXTENT.minZ + (z0 + j / Q) * DZ;
    pos.push(x, surface(x, z), z);
    const nx = site.heightAt(x - 3, z) - site.heightAt(x + 3, z), nz = site.heightAt(x, z - 3) - site.heightAt(x, z + 3);
    const il = 127 / Math.hypot(nx, 6, nz);
    nor.push(nx * il, 6 * il, nz * il, 0);
    const track = site.trackDist(x, z);
    const ring = lakeRing(x, z);
    const beach = ring < 1.7 ? (1 - smoothstep(1.32, 1.62, ring)) * smoothstep(60, 34, Math.abs(x - 330)) * smoothstep(772, 745, z) : 0;
    splat.push(255 * (1 - smoothstep(0.4, 4.6, track)), 255 * site.forest(x, z), 255 * clamp(beach), 255 * site.clearing(x, z));
    return (ids[k] = pos.length / 3 - 1);
  };
  const lvl = (i: number, j: number) => (i < 0 || j < 0 || i >= NX || j >= NZ ? 1 : level[j * NX + i]);

  for (let cj = z0; cj < z1; cj++) for (let ci = x0; ci < x1; ci++) {
    const l = lvl(ci, cj);
    const s = Q / l;
    // Segments along each side: a finer neighbour adds vertices to our border so no cracks open up.
    const north = Math.max(l, lvl(ci, cj - 1)) / l, south = Math.max(l, lvl(ci, cj + 1)) / l;
    const west = Math.max(l, lvl(ci - 1, cj)) / l, east = Math.max(l, lvl(ci + 1, cj)) / l;
    for (let sj = 0; sj < l; sj++) for (let si = 0; si < l; si++) {
      const i0 = (ci - x0) * Q + si * s, j0 = (cj - z0) * Q + sj * s;
      const n = sj === 0 ? north : 1, so = sj === l - 1 ? south : 1, we = si === 0 ? west : 1, ea = si === l - 1 ? east : 1;
      if (n * so * we * ea === 1) {
        const a = vert(i0, j0), b = vert(i0, j0 + s), c = vert(i0 + s, j0 + s), d = vert(i0 + s, j0);
        if ((ci + cj + si + sj) % 2) idx.push(a, b, c, a, c, d);
        else idx.push(a, b, d, b, c, d);
        continue;
      }
      const m = vert(i0 + s / 2, j0 + s / 2);
      const ring: number[] = [];
      for (let k = 0; k < we; k++) ring.push(vert(i0, j0 + (k * s) / we));
      for (let k = 0; k < so; k++) ring.push(vert(i0 + (k * s) / so, j0 + s));
      for (let k = 0; k < ea; k++) ring.push(vert(i0 + s, j0 + s - (k * s) / ea));
      for (let k = 0; k < n; k++) ring.push(vert(i0 + s - (k * s) / n, j0));
      for (let k = 0; k < ring.length; k++) idx.push(m, ring[k], ring[(k + 1) % ring.length]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(nor, Math.round), 4, true));
  g.setAttribute('aSplat', new THREE.BufferAttribute(Uint8Array.from(splat, Math.round), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
  g.computeBoundingSphere();
  return g;
}
