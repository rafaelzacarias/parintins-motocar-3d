/** The built city: about 900 lots of houses, sobrados, shops and vacant ground, plus everything that closes the blocks. */
import * as THREE from 'three';
import type { Quality, WorldModule } from '../../core/contracts';
import { Rng } from '../../core/rng';
import type { Batcher } from '../../gfx/batcher';
import type { Visibility } from '../../gfx/visibility';
import type { Block, Layout } from '../layout';
import { createSignMaterial } from './art';
import { archHouse, eaveHouse, gatedHouse, modernHouse, rawHouse, rowHouse, timberHouse } from './houses';
import { segGround } from './fronts';
import { bx, Kit } from './kit';
import { shedShop, shop } from './shops';
import { planBlock, type Site } from './site';
import { balconyHouse, galleryHouse, shopHouse, SignDeck, type Signs, stairHouse, terraceHouse } from './sobrados';
import { vacantLot } from './vacant';
import { closeBlock, yardGround, yardLife } from './yards';

type Build = (k: Kit, s: Site, deck: Signs) => void;
type Option = [name: string, build: Build, weight: (s: Site, b: Block, outskirts: boolean) => number];

const HOUSES: Option[] = [
  ['timber', timberHouse, (_s, b, o) => (o ? 2.6 : b.kind === 'commerce' ? 0.4 : 1.2)],
  ['arch', archHouse, (s) => (s.W > 6 ? 1.2 : 0)],
  ['row', rowHouse, (s, b) => (s.corner ? 1.8 : b.kind === 'commerce' ? 2 : 1.3)],
  ['eave', eaveHouse, (s, b) => (s.corner ? 0 : b.kind === 'commerce' ? 1.3 : 0.9)],
  ['raw', rawHouse, (_s, b, o) => (o ? 1.2 : b.kind === 'commerce' ? 0.3 : 0.75)],
  ['gated', gatedHouse, (s, b, o) => (s.W < 7.2 ? 0 : o ? 0.6 : b.kind === 'commerce' ? 0.5 : 1.5)],
  ['modern', modernHouse, (s, _b, o) => (s.corner || s.W < 8 || o ? 0 : 0.5)],
];
const SOBRADOS: Option[] = [
  ['balcony', (k, s) => balconyHouse(k, s, false), () => 1.2],
  ['old', (k, s) => balconyHouse(k, s, true), (_s, b) => (b.kind === 'commerce' ? 1.4 : 0.35)],
  ['shopHouse', shopHouse, (_s, b) => (b.kind === 'commerce' ? 1.5 : 0.6)],
  ['stair', stairHouse, (s) => (s.corner || s.W < 7.4 ? 0 : 0.8)],
  ['terrace', terraceHouse, () => 0.8],
  ['gallery', galleryHouse, (s, _b, o) => (s.corner ? 0 : o ? 1.6 : 0.9)],
];
const SHOPS: Option[] = [
  ['shop', shop, () => 3],
  ['shed', shedShop, (s) => (s.corner || s.W < 8.4 ? 0 : 0.9)],
  ['shopHouse', shopHouse, (_s, b) => (b.kind === 'commerce' ? 0.8 : 0.2)],
];

/** Threshold slab under a chamfered corner, where the rounded pavement would leave a sliver of yard. */
function cornerStep(k: Kit, s: Site) {
  const g = s.segs[1], e = g.len / 2 - 0.12;
  k.onSeg(g);
  const y = Math.max(segGround(s, g, -e, 0.3), segGround(s, g, 0, 0.3), segGround(s, g, e, 0.3));
  bx(k.base, 'concrete', -e, e, y - 0.4, y + 0.035, -0.02, 0.66, 0xd8d2c4, 'flrt');
  k.pop();
}

/** Weighted pick that never repeats the previous neighbour's archetype. */
function choose(list: Option[], s: Site, b: Block, last: string[]): Option {
  const outskirts = s.dirt || Math.abs(s.x) > 340;
  const w = list.map(([name, , f]) => f(s, b, outskirts) * (name === last[0] && name !== 'shop' ? 0 : name === last[1] ? 0.35 : 1));
  let r = s.rng.next() * w.reduce((x, y) => x + y, 0);
  for (let i = 0; i < list.length; i++) if ((r -= w[i]) <= 0 && w[i] > 0) return list[i];
  return list[0];
}

const DETAIL_RADIUS: Record<Quality, number> = { low: 45, medium: 60, high: 95, ultra: 150 };

export function createBuildings(layout: Layout, quality: Quality, occluders?: Visibility): WorldModule {
  const k = new Kit(), deck = new SignDeck(new Rng(layout.seed + 99));
  k.base.occluders = occluders;
  for (const block of layout.blocks) {
    if (block.kind !== 'houses' && block.kind !== 'commerce') continue;
    const plan = planBlock(layout, block);
    yardGround(k.base, plan);
    closeBlock(k, plan);
    yardLife(k, plan, layout);
    const last: string[] = [];
    for (const s of plan.sites) {
      k.at(s.x, s.y, s.z, s.heading);
      if (s.corner) cornerStep(k, s);
      if (s.lot.kind === 'vacant') { vacantLot(k, s); last.unshift('vacant'); continue; }
      const o = choose(s.lot.kind === 'house' ? HOUSES : s.lot.kind === 'sobrado' ? SOBRADOS : SHOPS, s, block, last);
      o[1](k, s, s.lot.shop ? deck.named(s.lot.shop) : deck);
      last.unshift(o[0]);
    }
  }

  const group = new THREE.Group();
  group.name = 'buildings';
  const paint = createSignMaterial(quality);
  const atlas = (b: Batcher) => {
    const g = b.build({ cast: false });
    for (const m of g.children) (m as THREE.Mesh).material = paint;
    return g;
  };
  // The yard and the tile work both use the wet flat shader and receive but never cast shadows.
  const base = k.base.build({ directional: true, cast: (m) => m !== 'windowDark' && m !== 'tileWall' && m !== 'grass' && m !== 'dirt' });
  const det = k.det.build({ directional: true, cast: (m) => m === 'fabric' });
  const mural = atlas(k.mural);
  group.add(base, atlas(k.board), det, mural);

  // Detail visibility per chunk, by distance from the camera to the chunk's box.
  const chunks = new Map<string, { box: THREE.Box3; meshes: THREE.Object3D[] }>();
  for (const m of [...det.children, ...mural.children] as THREE.Mesh[]) {
    const key = m.name.split('|')[0];
    let c = chunks.get(key);
    if (!c) chunks.set(key, (c = { box: new THREE.Box3(), meshes: [] }));
    c.box.union(m.geometry.boundingBox!);
    c.meshes.push(m);
  }
  const list = [...chunks.values()], far = DETAIL_RADIUS[quality];
  return {
    group,
    colliders: k.solids,
    update(ctx) {
      const p = ctx.camera.position;
      for (const c of list) {
        const on = c.box.distanceToPoint(p) < far;
        if (c.meshes[0].visible !== on) for (const m of c.meshes) m.visible = on;
      }
    },
  };
}
