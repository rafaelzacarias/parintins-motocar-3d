/** Vehicles left on the edge of the sidewalk outside the shops: motorbikes in slanted rows, bicycles, motocars, a few cars. */
import * as THREE from 'three';
import type { ColliderSpec, FrameCtx, WorldModule } from '../../core/contracts';
import { headingOf } from '../../core/math';
import { Rng } from '../../core/rng';
import { alongPoly, type Layout } from '../../world/layout';
import { Fleet } from './fleet';
import { BICYCLE, HATCHBACK, KINDS, MOTOCAR_NPC, MOTORBIKE } from './kinds';
import { type Look, makeLook } from './looks';
import { DETAIL } from './view';

interface Parked {
  type: number;
  x: number;
  z: number;
  matrix: THREE.Matrix4;
  look: Look;
  steer: number;
}

const WANTED: [type: number, count: number][] = [[HATCHBACK, 10], [MOTOCAR_NPC, 14], [MOTORBIKE, 74], [BICYCLE, 22]];
/** Clearances in metres: job stops outside landmarks, delivery stops outside houses. */
const PLACE_CLEAR = 14;
const LOT_CLEAR = 5;

export function createParked(layout: Layout): WorldModule {
  const rng = new Rng(layout.seed + 404);
  const list: Parked[] = [];
  const colliders: ColliderSpec[] = [];
  const shops = rng.shuffle(layout.lots.filter((l) => l.kind === 'shop' || (l.kind === 'sobrado' && layout.blocks[l.blockId].kind === 'commerce')));

  const fits = (type: number, x: number, z: number, h: number): boolean => {
    const k = KINDS[type];
    if (layout.places.some((p) => Math.hypot(p.stop.x - x, p.stop.z - z) < PLACE_CLEAR + k.hl)) return false;
    for (const e of [-1, 0, 1]) {
      const px = x + Math.sin(h) * k.hl * e, pz = z + Math.cos(h) * k.hl * e;
      if (layout.groundAt(px, pz).zone === 'wild' || layout.lots.some((l) => Math.abs(l.stop.x - px) < LOT_CLEAR && Math.hypot(l.stop.x - px, l.stop.z - pz) < LOT_CLEAR)) return false;
      if (layout.poles.some((p) => Math.hypot(p.x - px, p.z - pz) < 0.45 + k.hw) || layout.trees.some((t) => Math.hypot(t.x - px, t.z - pz) < 0.6 + k.hw)) return false;
      if (layout.hails.some((q) => Math.hypot(q.px - px, q.pz - pz) < 2.4)) return false;
    }
    return !list.some((o) => Math.hypot(o.x - x, o.z - z) < Math.max(1.15, (KINDS[o.type].hl + k.hl) * (o.type === MOTORBIKE || o.type === BICYCLE ? 0.62 : 1.05)));
  };

  const up = new THREE.Vector3(0, 1, 0);
  const place = (type: number, x: number, z: number, h: number) => {
    const k = KINDS[type];
    const fx = Math.sin(h), fz = Math.cos(h), half = k.wheelbase / 2;
    const front = layout.groundAt(x + fx * half, z + fz * half).y, back = layout.groundAt(x - fx * half, z - fz * half).y;
    const y = (front + back) / 2;
    const q = new THREE.Quaternion().setFromAxisAngle(up, h);
    // Bikes rest on their side stand, bars turned towards it.
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan2(front - back, k.wheelbase), 0, k.lean ? -rng.range(0.1, 0.16) : 0)));
    list.push({ type, x, z, matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)), look: makeLook(type, x, rng, true), steer: k.lean ? rng.range(0.25, 0.5) : rng.range(-0.2, 0.2) });
    colliders.push({ kind: 'box', pos: [x, y + k.clear + k.hh, z], half: [k.hw * 0.94, k.hh, k.hl * 0.96], rotY: h, surface: 'metal', tag: 'parked' });
  };

  for (const [type, wanted] of WANTED) {
    const k = KINDS[type];
    let left = wanted;
    for (let round = 0; round < 3 && left > 0; round++) {
      for (const shop of shops) {
        if (left <= 0) break;
        const e = layout.edges[shop.edge];
        const hit = layout.nearestEdge(shop.stop.x, shop.stop.z);
        if (hit.edge !== e.id) continue;
        const slant = k.lean ? rng.range(0.42, 0.62) : 0;
        const inset = e.width / 2 + k.hl * Math.sin(slant) + k.hw * Math.cos(slant) - 0.06;
        // Lot boundaries are the only stretches of kerb not reserved for deliveries.
        const dir = rng.sign();
        let row = type === MOTORBIKE ? rng.int(1, 4) : type === BICYCLE ? rng.int(1, 2) : 1;
        const flip = rng.sign();
        for (let t = 3.6; t < shop.width + 4 && row > 0 && left > 0; t += 0.25) {
          const s = hit.s + dir * t;
          if (s < 14 || s > e.length - 14) break;
          const p = alongPoly(e.pts, s);
          const x = p.x - p.dz * hit.side * inset, z = p.z + p.dx * hit.side * inset;
          // Along the traffic of this side, nose turned towards the road.
          const h = headingOf(p.dx * hit.side, p.dz * hit.side) + slant * (flip > 0 ? 1 : -1) + rng.range(-0.05, 0.05);
          if (!fits(type, x, z, h)) continue;
          place(type, x, z, h);
          row--;
          left--;
        }
      }
    }
  }

  const group = new THREE.Group();
  group.name = 'parked';
  let fleet: Fleet | null = null;
  const open = () => {
    fleet = new Fleet(KINDS.map((_, type) => list.filter((p) => p.type === type).length), false);
    group.add(fleet.group);
    return fleet;
  };
  if (typeof document !== 'undefined') open();

  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), sphere = new THREE.Sphere(undefined, 5);
  return {
    group,
    colliders,
    update(ctx: FrameCtx) {
      const f = fleet ?? open();
      const cam = ctx.camera;
      cam.updateMatrixWorld();
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const ex = cam.matrixWorld.elements[12], ez = cam.matrixWorld.elements[14];
      const detail = DETAIL[ctx.quality] * 0.85;
      f.begin();
      for (const p of list) {
        const d = Math.hypot(p.x - ex, p.z - ez);
        if (d > 200) continue;
        sphere.center.setFromMatrixPosition(p.matrix);
        if (frustum.intersectsSphere(sphere)) f.batch(p.type, d < detail)!.add(p.matrix, p.look, p.look.mask, p.look.seed * 6, p.steer, 0, 0);
      }
      f.end();
    },
  };
}
