/** Decides what grows where: street trees from the plan, layered rainforest everywhere wild, water plants, meadows. */
import { TAU, clamp, headingOf, lerp, smoothstep } from '../../core/math';
import type { ColliderSpec, Quality } from '../../core/contracts';
import { Rng, hash } from '../../core/rng';
import { bankZ, lagoonX, orlaZ, terrainHeight, terrainNormal } from '../terrain';
import type { Layout, Place } from '../layout';
import { packTint, STRIDE } from './foliageMaterial';
import { EXTENT, SiteMap, lakeRing } from './siteMap';
import type { KindName } from './species';

type Tint = [number, number, number];

/** Growable list of plant records plus the species of each. */
export class PlantList {
  data = new Float32Array(1 << 17);
  kind: KindName[] = [];
  get n() {
    return this.kind.length;
  }
  add(kind: KindName, x: number, y: number, z: number, scale: number, heading: number, tint: number, phase: number, tall = scale) {
    const o = this.kind.length * STRIDE;
    if (o + STRIDE > this.data.length) {
      const b = new Float32Array(this.data.length * 2);
      b.set(this.data);
      this.data = b;
    }
    this.data[o] = x;
    this.data[o + 1] = y;
    this.data[o + 2] = z;
    this.data[o + 3] = scale;
    this.data[o + 4] = heading;
    this.data[o + 5] = tall;
    this.data[o + 6] = tint;
    this.data[o + 7] = phase;
    this.kind.push(kind);
  }
}

export interface Flora {
  plants: PlantList;
  colliders: ColliderSpec[];
}

const DENSITY: Record<Quality, number> = { low: 0.5, medium: 0.75, high: 1, ultra: 1.2 };

/** Smooth patch noise in 0..1, used to group species the way seeds actually fall. */
function patch(x: number, z: number, size: number, salt: number): number {
  const u = x / size, v = z / size;
  const i = Math.floor(u), j = Math.floor(v);
  const fu = smoothstep(0, 1, u - i), fv = smoothstep(0, 1, v - j);
  const h = (a: number, b: number) => hash(a, b, salt);
  return lerp(lerp(h(i, j), h(i + 1, j), fu), lerp(h(i, j + 1), h(i + 1, j + 1), fu), fv);
}

const GREENS: Tint[] = [[1, 1, 1], [1.16, 1.1, 0.82], [0.8, 0.94, 0.86], [0.9, 0.96, 0.78], [1.28, 1.18, 0.74], [0.72, 0.84, 0.72], [1.08, 1.16, 0.98]];
const green = (rng: Rng, spread = 0.12): number => {
  const t = rng.pick(GREENS), k = 1 + rng.range(-spread, spread);
  return packTint(t[0] * k, t[1] * k, t[2] * k);
};

const BLOOM = {
  red: [[0.86, 0.075, 0.02], [0.92, 0.14, 0.02], [0.78, 0.04, 0.035]] as Tint[],
  yellow: [[1.1, 0.6, 0.035], [1.05, 0.52, 0.02]] as Tint[],
  pink: [[0.86, 0.24, 0.5], [0.74, 0.2, 0.62], [0.95, 0.42, 0.58]] as Tint[],
};
const bloom = (rng: Rng, c: keyof typeof BLOOM) => packTint(...rng.pick(BLOOM[c]));

export function scatterFlora(layout: Layout, quality: Quality): Flora {
  const site = SiteMap.of(layout);
  const plants = new PlantList();
  const colliders: ColliderSpec[] = [];
  const density = DENSITY[quality];
  streetTrees(layout, plants, colliders);
  rainforest(site, plants, colliders, density);
  groundLayer(site, plants, density);
  shores(site, plants, density);
  outerForest(plants);
  return { plants, colliders };
}

const trunk = (out: ColliderSpec[], x: number, y: number, z: number, r: number, h = 1.8) =>
  out.push({ kind: 'cyl', pos: [x, y + h - 0.3, z], halfH: h, r, surface: 'wood', tag: 'tree' });

// ------------------------------------------------------------ town

/** Vehicles drive into these places from the street, so nothing may grow inside or in front of them. */
function drivewayTest(layout: Layout) {
  const open = layout.places.filter((p) => ['garage', 'gasDepot', 'fuel', 'food', 'ice'].includes(p.kind));
  const inside = (p: Place, x: number, z: number) => {
    const s = Math.sin(p.heading), c = Math.cos(p.heading);
    const dx = x - p.x, dz = z - p.z;
    const across = Math.abs(dx * c - dz * s), ahead = dx * s + dz * c;
    return across < p.w / 2 + 1 && ahead > -p.d / 2 - 1 && ahead < p.d / 2 + 5.5;
  };
  return (x: number, z: number) => open.some((p) => inside(p, x, z)) || layout.places.some((p) => Math.hypot(p.stop.x - x, p.stop.z - z) < 8.5);
}

function streetTrees(layout: Layout, plants: PlantList, colliders: ColliderSpec[]) {
  const blocked = drivewayTest(layout);
  for (const t of layout.trees) {
    if (blocked(t.x, t.z)) continue;
    const rng = new Rng(t.seed);
    const g = layout.groundAt(t.x, t.z);
    const y = g.y - 0.04;
    const e = layout.nearestEdge(t.x, t.z);
    const street = g.zone !== 'yard';
    // Pavement trees lean over the road, away from the facades.
    const heading = street && e.d > 0.5 ? headingOf(e.x - t.x, e.z - t.z) + rng.range(-0.35, 0.35) : rng.range(0, TAU);
    const phase = rng.next();
    if (t.kind === 'mango') {
      const s = t.scale * (street ? 0.8 : 1.02);
      const k = rng.range(0.86, 1.12);
      plants.add(rng.pick(['mango0', 'mango1', 'mango2'] as const), t.x, y, t.z, s, heading, packTint(0.94 * k, k, 0.92 * k), phase, s * rng.range(0.94, 1.1));
      trunk(colliders, t.x, y, t.z, 0.34 * s);
    } else if (t.kind === 'palm') {
      const median = e.edge >= 0 && layout.edges[e.edge].median && e.d < 1;
      const royal = median || rng.chance(0.3);
      const s = t.scale * (median ? 1 : 0.95);
      plants.add(royal ? rng.pick(['imperial0', 'imperial1'] as const) : rng.pick(['coconut0', 'coconut1'] as const), t.x, y, t.z, s, heading, packTint(rng.range(0.92, 1.12), 1, rng.range(0.85, 1)), phase, s * rng.range(0.92, 1.1));
      trunk(colliders, t.x, y, t.z, 0.26 * s);
    } else if (t.kind === 'acai') {
      plants.add(rng.pick(['acai0', 'acai1', 'acai2'] as const), t.x, y, t.z, t.scale * 0.92, heading, green(rng), phase);
      trunk(colliders, t.x, y, t.z, 0.3);
    } else if (t.kind === 'giant') {
      plants.add('samauma2', t.x, y, t.z, t.scale * 0.72, heading, green(rng), phase);
      trunk(colliders, t.x, y, t.z, 1.4);
    } else {
      const c = rng.next();
      const s = t.scale * (street ? 0.95 : 1.12);
      if (c < 0.5) plants.add(rng.pick(['flamboyant0', 'flamboyant1'] as const), t.x, y, t.z, s, heading, bloom(rng, 'red'), phase, s * rng.range(0.95, 1.1));
      else plants.add(rng.pick(['ipe0', 'ipe1'] as const), t.x, y, t.z, s, heading, bloom(rng, c < 0.78 ? 'yellow' : 'pink'), phase, s * rng.range(0.95, 1.12));
      trunk(colliders, t.x, y, t.z, 0.2 * s);
    }
  }
}

// ------------------------------------------------------------ forest

const BLOCK = 16;

/**
 * Jittered grid over the map, walked in 16 m blocks so that whole blocks can be skipped: most fine grids only matter
 * along a road or a shore. Every block has its own seed, which keeps the result independent of the filter.
 */
function grid(step: number, seed: number, fn: (x: number, z: number, rng: Rng) => void, where?: (cx: number, cz: number) => boolean, jitter = 0.85) {
  const n = Math.max(1, Math.round(BLOCK / step));
  const span = n * step, j = step * jitter;
  let id = 0;
  for (let bz = EXTENT.minZ; bz < EXTENT.maxZ; bz += span) {
    for (let bx = EXTENT.minX; bx < EXTENT.maxX; bx += span) {
      id++;
      if (where && !where(bx + span / 2, bz + span / 2)) continue;
      const rng = new Rng(seed * 100003 + id);
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
        const x = bx + (a + 0.5) * step + (rng.next() - 0.5) * j, z = bz + (b + 0.5) * step + (rng.next() - 0.5) * j;
        if (x < EXTENT.maxX && z < EXTENT.maxZ) fn(x, z, rng);
      }
    }
  }
}

/** Lowest and highest ground around a block. */
const relief = (site: SiteMap, x: number, z: number): [number, number] => {
  const h = [site.heightAt(x, z), site.heightAt(x - 9, z - 9), site.heightAt(x + 9, z - 9), site.heightAt(x - 9, z + 9), site.heightAt(x + 9, z + 9)];
  return [Math.min(...h), Math.max(...h)];
};
const land = (site: SiteMap) => (x: number, z: number) => site.isOpen(x, z) && relief(site, x, z)[1] > 0.4;

/** Trunks the player can reach: within this distance of a road. */
const REACH = 48;
/** Lowest ground a forest tree accepts. */
const DRY = 0.8;

/** Masonry below the promenade: only the sparse overgrowth of `shores` belongs there. */
const onRiverWall = (x: number, z: number) => Math.abs(x) < 468 && z < orlaZ(x) + 2;

function rainforest(site: SiteMap, plants: PlantList, colliders: ColliderSpec[], density: number) {
  const giants: [number, number][] = [];
  const open = land(site);
  grid(47, 21, (x, z, rng) => {
    if (onRiverWall(x, z) || site.forest(x, z) < 0.97 || site.roadDist(x, z) < 20 || !rng.chance(0.8)) return;
    const s = rng.range(0.72, 1.12);
    const y = terrainHeight(x, z);
    if (y < DRY) return;
    plants.add(rng.pick(['samauma0', 'samauma1', 'samauma2'] as const), x, y, z, s, rng.range(0, TAU), green(rng, 0.08), rng.next(), s * rng.range(0.9, 1.08));
    giants.push([x, z]);
    if (site.roadDist(x, z) < REACH) trunk(colliders, x, y, z, 1.7 * s, 3);
  }, open);
  grid(6.8 / Math.sqrt(density), 22, (x, z, rng) => {
    const f = site.forest(x, z);
    if (onRiverWall(x, z) || f < 0.55 || rng.next() > 0.55 + f * 0.45) return;
    if (giants.some(([a, b]) => Math.abs(a - x) < 4 && Math.abs(b - z) < 4)) return;
    const y = terrainHeight(x, z);
    if (y < DRY) return;
    const road = site.roadDist(x, z);
    const edge = f < 0.98 || road < 22;
    const wet = clamp((5.2 - y) / 3);
    const grove = patch(x, z, 42, 3);
    const s = rng.range(0.74, 1.2) * (edge ? 0.88 : 1);
    const head = rng.range(0, TAU), phase = rng.next();
    const c = rng.next();
    let r = 0.36 * s;
    if (c < 0.05 + wet * 0.32 + (grove > 0.68 ? 0.3 : 0)) {
      plants.add(rng.pick(['acai0', 'acai1', 'acai2'] as const), x, y, z, s * 1.12, head, green(rng), phase);
      r = 0.3;
    } else if (c > (edge ? 0.86 : 0.965)) {
      plants.add('embauba', x, y, z, s, head, packTint(1.08, 1.12, 1), phase, s * rng.range(0.9, 1.15));
      r = 0.17;
    } else if (rng.chance(0.022)) {
      plants.add('ipe1', x, y, z, s * 2, head, bloom(rng, rng.chance(0.6) ? 'yellow' : 'pink'), phase, s * 2.5);
      r = 0.3;
    } else {
      const kind = grove < 0.36 ? 'canopy0' : grove < 0.55 ? 'canopy1' : 'canopy2';
      plants.add(rng.chance(0.7) ? kind : rng.pick(['canopy0', 'canopy1', 'canopy2'] as const), x, y, z, s, head, green(rng), phase, s * rng.range(0.84, 1.14));
    }
    if (road < REACH) trunk(colliders, x, y, z, r, 2.4);
  }, open);
  // Small trees: crowded along every edge, scattered inside.
  grid(4.1 / Math.sqrt(density), 23, (x, z, rng) => {
    const f = site.forest(x, z);
    if (f < 0.32 || onRiverWall(x, z)) return;
    const road = site.roadDist(x, z);
    const near = road < 30 || f < 0.98;
    if (!rng.chance(near ? 0.62 : 0.17)) return;
    const s = rng.range(0.62, 1.24) * lerp(0.62, 1, f);
    const y = terrainHeight(x, z);
    if (y < DRY) return;
    plants.add(rng.pick(['bush0', 'bush1', 'bush2'] as const), x, y - 0.1, z, s, rng.range(0, TAU), green(rng, 0.16), rng.next(), s * rng.range(0.85, 1.25));
    if (road < 22 && s > 0.8) trunk(colliders, x, y, z, 0.22, 1.2);
  }, open);
}

// ------------------------------------------------------------ ground layer

function groundLayer(site: SiteMap, plants: PlantList, density: number) {
  grid(2.35 / Math.sqrt(density), 31, (x, z, rng) => {
    const road = site.roadDist(x, z);
    if (road < 4.2 || (road > 42 && !rng.chance(0.3))) return;
    if (onRiverWall(x, z) || site.builtAt(x, z) > 0.02 || site.clearing(x, z) > 0.4) return;
    const y = terrainHeight(x, z);
    if (y < 0.7) return;
    const shade = site.forest(x, z);
    const front = smoothstep(4.2, 9.5, road);
    if (!rng.chance(0.62 * front)) return;
    const s = rng.range(0.75, 1.3) * lerp(0.75, 1.05, front);
    const head = rng.range(0, TAU), phase = rng.next(), tint = green(rng, 0.14);
    const group = patch(x, z, 13, 7), c = rng.next();
    if (group > 0.7 && road < 34 && c < 0.42) plants.add(rng.pick(['banana0', 'banana1'] as const), x, y, z, s * 1.15, head, tint, phase);
    else if (group < 0.3 && c < 0.62) plants.add(rng.pick(['heliconia0', 'heliconia1'] as const), x, y, z, s * 1.05, head, tint, phase);
    else if (shade > 0.5 && c < 0.45) plants.add(rng.pick(['fern0', 'fern1'] as const), x, y, z, s * 1.25, head, tint, phase);
    else if (c < 0.72) plants.add(rng.pick(['bigLeaf0', 'bigLeaf1'] as const), x, y, z, s * 1.1, head, tint, phase);
    else plants.add(rng.pick(['shrub0', 'shrub1'] as const), x, y - 0.08, z, s * 1.2, head, tint, phase);
  }, land(site));
  // Tall grass and flowers on the verges, shorter grass over the clearings.
  const grass = (verge: boolean) => (x: number, z: number, rng: Rng) => {
    const road = site.roadDist(x, z);
    if (road < 0.35 || road < 9 !== verge || site.builtAt(x, z) > 0.02) return;
    const mown = site.clearing(x, z);
    if (!rng.chance((verge ? smoothstep(0.35, 2.2, road) * 0.92 : 0.8) * (1 - mown * 0.72))) return;
    if (site.heightAt(x, z) < 1 || site.forest(x, z) > 0.7 || lakeRing(x, z) < 1.45) return;
    const y = terrainHeight(x, z);
    if (terrainNormal(x, z)[1] < 0.8) return;
    const dry = patch(x, z, 60, 11);
    const k = rng.range(0.85, 1.15);
    const tint = packTint(k * lerp(0.92, 1.22, dry), k * lerp(0.98, 1.06, dry), k * lerp(0.86, 0.78, dry));
    const s = rng.range(0.7, 1.25) * (mown > 0.3 ? 0.55 : lerp(0.72, 1.18, smoothstep(0.4, 4.5, road)));
    const flowers = patch(x, z, 9, 13) > 0.72 && rng.chance(0.55);
    plants.add(flowers ? 'meadow' : 'grass', x, y, z, s, rng.range(0, TAU), tint, rng.next(), s * rng.range(0.85, 1.25));
  };
  const dry = land(site);
  grid(1 / Math.sqrt(density), 33, grass(true), (x, z) => dry(x, z) && site.roadDist(x, z) < 22);
  grid(2.9 / Math.sqrt(density), 34, grass(false), dry);
}

// ------------------------------------------------------------ water's edge

/** Stilt village and docks: keep plants out of the way of boats and boards. */
const harbour = (x: number, z: number) =>
  (x > 436 && z > 84 && z < 206) || (z < 40 && ((x > -262 && x < -78) || (x > 24 && x < 146)));

function shores(site: SiteMap, plants: PlantList, density: number) {
  /** The block may touch the water line. */
  const beach = (x: number, z: number) => {
    const [lo, hi] = relief(site, x, z);
    return lo < 1.6 && hi > -1.8;
  };
  grid(6.4 / Math.sqrt(density), 41, (x, z, rng) => {
    const y = terrainHeight(x, z);
    if (y > 0.75 || y < -1.7 || z < 40 || harbour(x, z) || site.clearing(x, z) > 0.1) return;
    if (site.roadDist(x, z) < 9 || !rng.chance(0.6)) return;
    const s = rng.range(0.72, 1.2);
    // Roots reach 2.2 m below the origin; deeper trees simply stand lower.
    plants.add(rng.pick(['igapo0', 'igapo1'] as const), x, Math.max(-0.7, y * 0.4), z, s, rng.range(0, TAU), green(rng), rng.next(), s * rng.range(0.9, 1.15));
  }, beach);
  grid(1.45 / Math.sqrt(density), 42, (x, z, rng) => {
    const y = terrainHeight(x, z);
    if (y > 1.5 || y < -0.75 || harbour(x, z) || site.clearing(x, z) > 0.15 || site.builtAt(x, z) > 0) return;
    if (!rng.chance(patch(x, z, 17, 17) > 0.42 ? 0.8 : 0.22)) return;
    const s = rng.range(0.8, 1.35);
    const tint = green(rng, 0.12);
    if (y > 0.35 && rng.chance(0.16)) plants.add(rng.pick(['bigLeaf0', 'bigLeaf1'] as const), x, y, z, s * 1.35, rng.range(0, TAU), tint, rng.next());
    else plants.add('reed', x, Math.max(y, -0.1), z, s, rng.range(0, TAU), tint, rng.next(), s * rng.range(0.85, 1.3));
  }, beach);
  // The steep river bank below the promenade.
  grid(2.1 / Math.sqrt(density), 43, (x, z, rng) => {
    const b = bankZ(x);
    if (z > b - 2.4 || z < b - 9 || Math.abs(x) > 470 || harbour(x, z) || !rng.chance(0.55)) return;
    const y = terrainHeight(x, z);
    if (y < 0.6 || y > 4.4) return;
    const s = rng.range(0.7, 1.15);
    plants.add(rng.pick(['shrub0', 'bigLeaf0', 'heliconia0', 'shrub1'] as const), x, y - 0.1, z, s, rng.range(0, TAU), green(rng, 0.14), rng.next());
  }, (x, z) => Math.abs(z - bankZ(x)) < 30);
  grid(3.9, 44, (x, z, rng) => {
    const y = terrainHeight(x, z);
    if (y > -1.2 || z < 60 || harbour(x, z)) return;
    const inLake = lakeRing(x, z) < 1.1;
    const shore = inLake ? 1 - lakeRing(x, z) : (x - lagoonX(z) - 60 * smoothstep(560, 640, z)) / 100;
    if (!inLake && (x < 440 || shore > 0.95)) return;
    if (inLake && (shore > 0.42 || z < 752)) return;
    if (patch(x, z, 26, 19) < 0.5 + (inLake ? -0.08 : shore * 0.28) || !rng.chance(0.8)) return;
    plants.add(rng.pick(['lily0', 'lily1'] as const), x, 0.03, z, rng.range(0.85, 1.3), rng.range(0, TAU), packTint(rng.range(0.9, 1.15), rng.range(0.95, 1.08), 0.95), rng.next(), 1);
  }, (x, z) => x > 200 && site.heightAt(x, z) < 1);
}

/** Rows of merged canopy past the edges of the ground mesh, sinking towards the water, and the far shore of the lagoon. */
function outerForest(plants: PlantList) {
  const rng = new Rng(51);
  const step = 22;
  for (let x = -900; x < 880; x += step) {
    for (let z = -70; z < 1160; z += step) {
      const west = EXTENT.minX - x, south = z - EXTENT.maxZ, east = x - 742;
      const out = Math.max(west, south);
      const shore = east > 0 && z > -30 && out < 0;
      if (out < 6 && !shore) continue;
      const px = x + rng.range(-5, 5), pz = z + rng.range(-5, 5);
      if (terrainHeight(Math.max(px, EXTENT.minX), Math.min(pz, EXTENT.maxZ)) < 0.5 && !shore) continue;
      const ground = shore ? 0.4 : terrainHeight(px, Math.max(pz, 60)) * (1 - 0.55 * smoothstep(40, 150, out)) - 1;
      const s = rng.range(0.88, 1.12);
      plants.add(rng.pick(['patch0', 'patch1'] as const), px, ground, pz, s, rng.range(0, TAU), green(rng, 0.1), rng.next(), s * rng.range(0.85, 1.2));
    }
  }
  // Bushes hang over the water along the far shore.
  for (let z = -40; z < 1000; z += 3.4) {
    const s = rng.range(1.1, 2.3);
    plants.add(rng.pick(['bush0', 'bush1', 'bush2'] as const), 730 + rng.range(-4, 5) + 7 * Math.sin(z / 34), -0.5, z, s, rng.range(0, TAU), green(rng, 0.16), rng.next(), s * rng.range(0.8, 1.3));
  }
}

/** Merged canopy tiles that replace the individual trees of distant cells. */
export function canopyTiles(layout: Layout): PlantList {
  const site = SiteMap.of(layout);
  const out = new PlantList();
  grid(21, 61, (x, z, rng) => {
    const f = Math.min(site.forest(x, z), site.forest(x + 8, z), site.forest(x - 8, z), site.forest(x, z + 8), site.forest(x, z - 8));
    if (f < 0.75) return;
    const s = rng.range(0.82, 1.02);
    out.add(rng.pick(['patch0', 'patch1'] as const), x, terrainHeight(x, z) - 0.8, z, s, rng.range(0, TAU), green(rng, 0.1), rng.next(), s * rng.range(0.95, 1.35));
  }, undefined, 0.5);
  return out;
}
