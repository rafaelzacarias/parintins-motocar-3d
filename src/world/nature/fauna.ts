/** Small life around the town. Everything is cosmetic: no colliders. */
import * as THREE from 'three';
import type { FrameCtx, Quality, WorldModule } from '../../core/contracts';
import type { Layout } from '../layout';
import { Animals } from './animals';
import { Birds } from './birds';
import { Botos } from './botos';
import { aimHerds } from './critterKit';
import { createButterflies, createFireflies } from './insects';

export type Fauna = WorldModule & {
  /** Scatters birds near a loud event. */
  scare(pos: THREE.Vector3): void;
};

export function createFauna(layout: Layout, quality: Quality): Fauna {
  const group = new THREE.Group();
  group.name = 'fauna';
  const birds = new Birds(layout, quality);
  const animals = new Animals(layout, quality);
  const botos = new Botos();
  const butterflies = createButterflies(layout, quality);
  const fireflies = createFireflies(layout, quality);
  group.add(birds.group, animals.group, botos.group, butterflies, fireflies);
  return {
    group,
    colliders: [],
    scare: (pos) => birds.scare(pos),
    update(ctx: FrameCtx) {
      butterflies.visible = ctx.night < 0.6 && ctx.rain < 0.5;
      fireflies.visible = ctx.night > 0.45 && ctx.rain < 0.95;
      aimHerds(ctx.camera);
      birds.update(ctx);
      animals.update(ctx);
      botos.update(ctx);
    },
  };
}
