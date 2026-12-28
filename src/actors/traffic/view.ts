/** Turns simulated vehicles into instances: interpolation, body motion, detail levels, culling and lights. */
import * as THREE from 'three';
import type { FrameCtx, Quality } from '../../core/contracts';
import { Batch, Fleet } from './fleet';
import { BICYCLE, KINDS, MAX_VEHICLES, MOTOCAR_NPC, MOTORBIKE, TRICYCLE } from './kinds';
import { NightLights } from './lights';
import { bit, type Look, PART } from './looks';
import { LAMP, vehicleMaterials } from './material';
import { complainerGeometry, MODELS } from './models';
import type { Motorcade } from './motorcade';
import { type Bystander, KNOCKED, shownParts, type Vehicle } from './vehicle';

/** Distance at which the simple version takes over, metres. */
export const DETAIL: Record<Quality, number> = { low: 11, medium: 18, high: 26, ultra: 42 };
/** Vehicles further away than this do not cast shadows. */
const SHADOW_RANGE = 65;

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const tilt = new THREE.Quaternion();
const p = new THREE.Vector3();
const eye = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
const euler = new THREE.Euler(0, 0, 0, 'ZXY');
const sphere = new THREE.Sphere();

export class TrafficView {
  readonly group = new THREE.Group();
  private fleet: Fleet;
  private people: Batch;
  private lights: NightLights;
  private frustum = new THREE.Frustum();
  private vp = new THREE.Matrix4();
  private detail: number;

  constructor(quality: Quality) {
    this.detail = DETAIL[quality];
    this.fleet = new Fleet(KINDS.map((k) => Math.ceil(MAX_VEHICLES * k.share * 1.3) + 4));
    this.people = new Batch(complainerGeometry(), vehicleMaterials(), 24, 'thrown-riders', { start: 0, count: Infinity });
    this.lights = new NightLights(MAX_VEHICLES);
    this.group.add(this.fleet.group, this.people.mesh, this.lights.group);
  }

  update(ctx: FrameCtx, list: readonly Vehicle[], alpha: number, motorcade: Motorcade | null) {
    const cam = ctx.camera;
    cam.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    eye.setFromMatrixPosition(cam.matrixWorld);
    const dark = ctx.night > 0.2 || ctx.rain > 0.45;
    this.fleet.begin();
    this.people.begin();
    this.lights.begin();
    if (motorcade) for (const car of motorcade.cars) if (car.visible) {
      p.set(car.x, car.y, car.z);
      q.setFromEuler(euler.set(0, car.heading, 0));
      m.compose(p, q, one);
      const d = p.distanceTo(eye);
      this.fleet.add(car.type, d < this.detail, d < SHADOW_RANGE, m, car.look, car.look.mask, car.spin, 0, LAMP.on | (car.speed < 0.2 ? LAMP.brake : 0), car.speed);
      if (dark) this.lights.add(m, MODELS[car.type].lamps, eye, ctx.night, 1, car.speed < 0.2);
    }
    for (const v of list) {
      p.set(v.px + (v.x - v.px) * alpha, v.py + (v.y - v.py) * alpha, v.pz + (v.z - v.pz) * alpha);
      const d = p.distanceTo(eye);
      sphere.center.copy(p);
      sphere.radius = v.spec.hl + 7;
      if (d > 250 || !this.frustum.intersectsSphere(sphere)) continue;

      const s = v.pqx * v.qx + v.pqy * v.qy + v.pqz * v.qz + v.pqw * v.qw < 0 ? -1 : 1;
      q.set(v.pqx + (v.qx * s - v.pqx) * alpha, v.pqy + (v.qy * s - v.pqy) * alpha, v.pqz + (v.qz * s - v.pqz) * alpha, v.pqw + (v.qw * s - v.pqw) * alpha).normalize();
      if (v.state < KNOCKED) {
        // Springs: nose dips under braking, potholes shake it.
        const shake = Math.min(1, v.v / 7) * (0.5 + v.look.seed);
        const bump = Math.sin(v.s * 2.3 + v.look.seed * 40) * Math.sin(v.s * 0.9);
        tilt.setFromEuler(euler.set(-v.dive * (v.spec.lean ? 0.007 : 0.011) + bump * 0.006 * shake, 0, -v.lean + Math.sin(v.s * 1.7) * 0.006 * shake));
        q.multiply(tilt);
        p.y += Math.max(0, bump) * 0.012 * shake;
      }
      m.compose(p, q, one);
      const braking = v.dive < -1.3 || v.v < 0.2;
      const lit = dark || v.type === MOTORBIKE || v.type === MOTOCAR_NPC;
      const lamps = (lit ? LAMP.on : 0) | (braking ? LAMP.brake : 0) | (v.signal > 0 ? LAMP.left : v.signal < 0 ? LAMP.right : 0);
      this.fleet.add(v.type, d < this.detail, d < SHADOW_RANGE, m, v.look, shownParts(v), v.spin, v.steer, lamps, v.speed);
      if (ctx.night > 0.02) this.lights.add(m, MODELS[v.type].lamps, eye, ctx.night, v.type === BICYCLE || v.type === TRICYCLE ? 0.4 : 1, braking);
      if (v.driver.on) this.person(v.driver, v.look, v.look.mask);
      if (v.passenger.on) this.person(v.passenger, this.companion(v.look), bit(PART.headB));
    }
    this.fleet.end();
    this.people.end();
    this.lights.end();
  }

  private pal: Look = { paint: 0, paint2: 0, shirt: 0, helmet: 0, pants: 0x35507a, skin: 0, shirt2: 0, mask: 0, seed: 0 };

  /** The pillion's clothes, moved to the slots the standing figure uses. */
  private companion(l: Look): Look {
    const c = this.pal;
    c.shirt = l.shirt2;
    c.helmet = l.paint2;
    c.skin = l.skin;
    c.paint2 = l.paint;
    c.seed = 1 - l.seed;
    return c;
  }

  private person(b: Bystander, look: Look, mask: number) {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, b.heading);
    m.compose(p.set(b.x, b.y, b.z), q, one);
    this.people.add(true, m, look, mask, 0, 0, 0, 0);
  }
}
