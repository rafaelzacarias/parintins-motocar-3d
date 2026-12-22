/**
 * Visual effects: particles, tyre marks, GPS ribbon, world markers and fireworks.
 *
 *   const fx = createFx(quality); scene.add(fx.group); fx.update(ctx) once per frame, after gameplay.
 *
 * Everything lives in world space and is animated on the GPU. At most 9 draw calls, none while idle.
 */
import * as THREE from 'three';
import type { FrameCtx, FxKind, FxOpts, FxSystem, MarkerSpec, Quality } from '../core/contracts';
import { clamp } from '../core/math';
import { WATER_Y, deckHeight, terrainHeight } from '../world/terrain';
import { createAtlas } from './atlas';
import { Fireworks } from './fireworks';
import { Markers } from './markers';
import { Particles } from './particles';
import { emitKind } from './recipes';
import { RouteRibbon } from './route';
import { CLOCK, createUniforms } from './shared';
import { Skids } from './skids';

interface Budget {
  particles: number;
  /** Multiplies the particle count of every emission. */
  density: number;
  skids: number;
  sprite: number;
  icon: number;
  stars: number;
  starSegments: number;
}

const BUDGET: Record<Quality, Budget> = {
  low: { particles: 1200, density: 0.5, skids: 600, sprite: 64, icon: 128, stars: 180, starSegments: 3 },
  medium: { particles: 2600, density: 0.8, skids: 1100, sprite: 128, icon: 160, stars: 320, starSegments: 4 },
  high: { particles: 4000, density: 1, skids: 1500, sprite: 128, icon: 192, stars: 460, starSegments: 5 },
  ultra: { particles: 6000, density: 1.25, skids: 1800, sprite: 128, icon: 256, stars: 600, starSegments: 6 },
};

/** Small stuff is not worth emitting beyond this distance from the camera. */
const FAR = 150;

/** Surface that particles launched at this point will land on. */
function surfaceBelow(x: number, y: number, z: number): number {
  let g = Math.max(terrainHeight(x, z), WATER_Y);
  // The Francesa boardwalk runs above the lagoon.
  if (x > 444) {
    const deck = deckHeight(x, z);
    if (deck > g && y > deck - 0.4) g = deck;
  }
  return Math.min(g, y);
}

export function createFx(quality: Quality): FxSystem {
  const budget = BUDGET[quality];
  const u = createUniforms();
  const atlas = createAtlas(budget.sprite);
  const particles = new Particles(budget.particles, atlas, u);
  const skids = new Skids(budget.skids, u);
  const route = new RouteRibbon(u);
  const markers = new Markers(u, atlas, budget.icon);
  const fireworks = new Fireworks(budget.stars, budget.starSegments, u);
  const eye = new THREE.Vector3();
  const rider = new THREE.Vector3();
  const riderVel = new THREE.Vector3();
  const gateHint = (x: number, z: number) => route.headingAt(x, z, 9);

  const group = new THREE.Group();
  group.name = 'fx';
  group.matrixAutoUpdate = false;
  group.add(skids.mesh, route.mesh, ...markers.meshes, fireworks.mesh, particles.mesh);

  return {
    group,

    update(ctx: FrameCtx): void {
      u.uClock.value = ctx.time % CLOCK;
      u.uWindVec.value.set(0.92 * ctx.wind * 3.2, 0, -0.38 * ctx.wind * 3.2);
      eye.copy(ctx.camera.position);
      rider.copy(ctx.player);
      riderVel.copy(ctx.playerVel);
      particles.update(ctx.time);
      skids.update(ctx.time);
      route.update(ctx.dt, ctx.time, ctx.player);
      markers.update(ctx.dt, ctx.player, gateHint);
      fireworks.update(ctx.dt);
    },

    emit(kind: FxKind, pos: THREE.Vector3, opts?: FxOpts): void {
      const away = eye.distanceTo(pos);
      if (away > FAR && kind !== 'explosion') return;
      particles.ground = surfaceBelow(pos.x, pos.y, pos.z);
      emitKind(particles, kind, pos, opts, budget.density * (1 - 0.65 * clamp((away - 40) / (FAR - 40))), rider.distanceToSquared(pos) < 25 ? riderVel : null);
    },

    skid(slot: number, pos: THREE.Vector3, normal: THREE.Vector3, width: number, alpha: number): void {
      skids.mark(slot, pos, normal, width, alpha);
    },

    setRoute(points: THREE.Vector3[] | null, color?: number): void {
      route.set(points, color);
    },

    setMarker(id: string, m: MarkerSpec | null): void {
      markers.set(id, m);
    },

    firework(pos: THREE.Vector3, color: number, size = 1): void {
      fireworks.launch(pos, color, size, eye);
    },

    clear(): void {
      particles.clear();
      skids.clear();
      route.clear();
      markers.clear();
      fireworks.clear();
    },
  };
}
