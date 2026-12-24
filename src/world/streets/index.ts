/** Streets, sidewalks and everything that stands on them. */
import * as THREE from 'three';
import type { ColliderSpec, FrameCtx, Quality, WorldModule } from '../../core/contracts';
import { Batcher } from '../../gfx/batcher';
import { mat, type MatName } from '../../gfx/materials';
import type { Layout } from '../layout';
import { buildStreetArt } from './art';
import { buildBunting } from './bunting';
import { buildClutter, reserveStacks } from './clutter';
import { buildFurniture } from './furniture';
import { Ground } from './ground';
import type { Kit } from './kit';
import { LightField } from './lights';
import { buildMarkings } from './markings';
import { ChunkSet } from './meshbuf';
import { buildOrla } from './orla';
import { buildPoles, lightAvenue, reserveSpots } from './poles';
import { type Ramp, buildRamps } from './ramps';
import { buildRoads } from './roads';
import { buildMedian, buildSidewalks } from './sidewalks';
import { Signs } from './signs';
import { Occupancy } from './util';
import { buildValetas } from './valetas';

export type { Ramp } from './ramps';

/** Draw distance of each layer, scaled by quality. */
const REACH: Record<Quality, number> = { low: 0.65, medium: 0.76, high: 1, ultra: 1.3 };

interface Lod {
  mesh: THREE.Object3D;
  x: number;
  z: number;
  /** Squared distance beyond which the chunk is hidden. */
  d2: number;
}

export function createStreets(layout: Layout, quality: Quality): WorldModule & { lamps: THREE.Vector3[]; ramps: Ramp[] } {
  const group = new THREE.Group();
  group.name = 'streets';
  const dense = quality !== 'low';
  const colliders: ColliderSpec[] = [];
  const ground = new Ground(layout.bumps.filter((b) => b.rise < 0));
  const k: Kit = {
    layout, colliders, dense,
    tall: new Batcher(144),
    small: new Batcher(108),
    fine: new ChunkSet(120),
    signs: new Signs([...new Set(layout.edges.filter((e) => e.city).map((e) => e.name))]),
    lights: new LightField(),
    lamps: [],
    props: [],
    occ: new Occupancy(),
  };

  buildRoads(layout, ground, k.fine, dense);
  buildSidewalks(layout, ground, k.fine);
  buildMedian(layout, ground, k.fine, colliders, dense);
  const valetas = buildValetas(layout, ground);
  buildMarkings(layout, ground, colliders);
  buildStreetArt(layout, ground);
  reserveSpots(k);
  buildPoles(k);
  lightAvenue(k);
  const ramps = buildRamps(k);
  reserveStacks(k);
  buildOrla(k, ground);
  buildBunting(k);
  buildFurniture(k);
  buildClutter(k);

  const lods: Lod[] = [];
  const reach = REACH[quality];
  const layer = (meshes: THREE.Object3D[], dist: number) => {
    for (const m of [...meshes]) {
      group.add(m);
      const s = (m as THREE.Mesh).geometry.boundingSphere!;
      if (dist < Infinity) lods.push({ mesh: m, x: s.center.x, z: s.center.z, d2: (dist * reach + Math.min(s.radius, 60)) ** 2 });
    }
  };
  layer(ground.build(), Infinity);
  const casts = (m: MatName) => m !== 'matte' && m !== 'lampGlow';
  layer(k.tall.build({ cast: casts }).children, 330);
  layer(k.small.build({ cast: casts }).children, 125);
  layer(k.signs.build(), 150);
  const fine = k.fine.build((key) => mat(key as MatName));
  for (const m of fine) m.castShadow = m.name === 'flag';
  layer(fine.filter((m) => m.name === 'flag'), 190);
  layer(fine.filter((m) => m.name !== 'flag'), 110);
  const lights = k.lights.build(quality);
  group.add(lights, valetas.mesh);

  let ex = Infinity, ez = Infinity;
  return {
    group, colliders, props: k.props, lamps: k.lamps, ramps,
    update(ctx: FrameCtx) {
      lights.visible = ctx.night > 0.1;
      valetas.update(ctx);
      const { x, z } = ctx.camera.position;
      if (Math.abs(x - ex) + Math.abs(z - ez) < 3) return;
      ex = x;
      ez = z;
      for (const l of lods) l.mesh.visible = (l.x - x) ** 2 + (l.z - z) ** 2 < l.d2;
    },
  };
}
