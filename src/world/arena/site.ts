/** Shared shell for the smaller landmark blocks: own local space, paving, lights and mesh assembly. */
import * as THREE from 'three';
import type { ColliderSpec } from '../../core/contracts';
import { Rng } from '../../core/rng';
import { Batcher } from '../../gfx/batcher';
import type { MatName } from '../../gfx/materials';
import { CURB_H, type Layout } from '../layout';
import { terrainHeight } from '../terrain';
import type { Parts } from './bowl';
import { stripMaterial } from './fx';
import { drape, Sculpt } from './kit';
import { LightRig } from './lit';
import { signMaterial, videoMaterial } from './mats';
import { Solids } from './plan';

/** One landmark block in its own space: origin on the paved ground at the footprint centre, street front at +z. */
export interface Site {
  p: Parts;
  /** Small props, hidden from far away. */
  near: Parts;
  rig: LightRig;
  root: THREE.Group;
  ox: number;
  oy: number;
  oz: number;
  /** Building line in site space. */
  inner: [number, number][];
  /** Ground height in site space. */
  ground(x: number, z: number): number;
  paved: { verts: Float32Array; idx: Uint32Array };
}

export function openSite(layout: Layout, id: string, paving: 'calcadao' | 'concrete' | 'cobble', tint: number): Site {
  const place = layout.place(id);
  const block = layout.blocks.find((k) => k.placeId === id)!;
  const ox = place.x, oy = place.y + CURB_H, oz = place.z;
  const parts = (): Parts => ({ b: new Batcher(0), art: new Sculpt(), leaf: new Sculpt(), led: new Sculpt(), sign: new Sculpt(), screen: new Sculpt(), solids: new Solids(), beams: [], rng: new Rng(layout.seed + Math.round(ox)) });
  const p = parts();
  const near = { ...parts(), solids: p.solids };
  const ground = (x: number, z: number) => terrainHeight(x + ox, z + oz) + CURB_H - oy;
  const inner = block.inner.map(([x, z]) => [x - ox, z - oz] as [number, number]);
  const root = new THREE.Group();
  root.name = id;
  root.position.set(ox, oy, oz);
  p.b.at(0, 0, 0);
  return { p, near, rig: new LightRig(), root, ox, oy, oz, inner, ground, paved: drape(p.b, paving, inner, ground, 9, tint) };
}

/** Big opaque volumes only: rails, trusses, lamps and trims are too thin to be worth a second pass. */
const CASTERS = new Set<MatName>(['plaster', 'concrete', 'zinc', 'brick', 'thatch', 'roofTile', 'woodPlank', 'woodPainted', 'fabric']);
export const castsShadow = (m: MatName) => CASTERS.has(m);

/** Bakes the accumulated parts into meshes under the site's root. Returns the group of near-only props. */
export function closeSite(s: Site): THREE.Group {
  const sign = signMaterial(s.rig), led = stripMaterial(s.rig);
  const bake = (p: Parts, to: THREE.Group) => {
    to.add(s.rig.adopt(p.b.build({ cast: castsShadow })));
    if (p.art.triangles) to.add(p.art.mesh(s.rig.sculpt(), p === s.p));
    if (p.leaf.triangles) to.add(p.leaf.mesh(s.rig.sculpt()));
    if (p.sign.triangles) to.add(p.sign.mesh(sign, false));
    if (p.led.triangles) to.add(p.led.mesh(led, false));
    if (p.screen.triangles) to.add(p.screen.mesh(videoMaterial(s.rig), false));
  };
  bake(s.p, s.root);
  const near = new THREE.Group();
  bake(s.near, near);
  s.root.add(near);
  return near;
}

export function siteColliders(s: Site, tag: string): ColliderSpec[] {
  const { verts, idx } = s.paved;
  const v = verts.slice();
  for (let i = 0; i < v.length; i += 3) {
    v[i] += s.ox;
    v[i + 1] += s.oy;
    v[i + 2] += s.oz;
  }
  return [...s.p.solids.finish(s.ox, s.oy, s.oz, tag), { kind: 'mesh', verts: v, idx, surface: 'concrete', tag: 'paving' }];
}
