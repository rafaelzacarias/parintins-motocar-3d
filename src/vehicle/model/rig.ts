/** Bones of the vehicle, their rest pose (model space) and the kinematics that move them. */
import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import type { MotocarPose } from '../contracts';
import { MOTOCAR as M } from '../spec';
import type { V3 } from './kit';

/** Steering head angle. */
export const RAKE = 0.41;
const SIN = Math.sin(RAKE), COS = Math.cos(RAKE);
/** Steering frame: origin on the axis at the lower clamp, +Y up the axis, +Z out over the wheel. */
const STEER_O: V3 = [0, 0.8487, 0.8269];
/** Front axle in the steering frame. */
export const FORK_Y = -0.62;
export const FORK_Z = 0.05;

/** Rest-pose model-space position of a point given in the steering frame. */
export const steerPt = (x: number, y: number, z: number): V3 =>
  [x, STEER_O[1] + y * COS + z * SIN, STEER_O[2] - y * SIN + z * COS];

export const SHOCK = { top: [0.45, 0.6, M.rearZ + 0.07], bot: [0.468, 0.292, M.rearZ - 0.035] } as const;
export const SPRING_TOP = 0.05;
export const SPRING_BOT = 0.075;
export const SHAFT = { a: [0.0, 0.345, 0.16], b: [0.03, 0.28, M.rearZ + 0.15] } as const;
export const PLATE_PIN: V3 = [0.155, 0.553, -1.742];
export const COVER_PIN: V3 = [-0.128, 0.565, 0.31];
/** Mirror clamp on the bar, steering frame. */
export const MIRROR = [0.262, 0.342, 0.004] as const;

/** Where the rider's hands close, and the direction of the left grip (steering frame). */
export const GRIP = [0.357, 0.3245, -0.0484] as const;
export const GRIP_DIR = [0.868, -0.105, -0.484] as const;
export const CRANK = { y: 0.31, z: 0.25, radius: 0.155, stance: 0.17 } as const;

export const B = {
  body: 0, exhaust: 1, steer: 2, fork: 3, guard: 4, wheelF: 5, boot: 6, mirrorL: 7, mirrorR: 8,
  axle: 9, wheelL: 10, wheelR: 11, shockLU: 12, shockLD: 13, springL: 14, shockRU: 15, shockRD: 16, springR: 17,
  shaft: 18, plate: 19, cover: 20, roof: 21,
  crank: 22, pedalL: 23, pedalR: 24,
} as const;

type BoneName = keyof typeof B;
const NAMES = Object.keys(B) as BoneName[];

const Y = new THREE.Vector3(0, 1, 0);
const aimQ = (a: V3, b: V3) => new THREE.Quaternion().setFromUnitVectors(Y, new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize());
const mirrorX = (p: readonly number[]): V3 => [-p[0], p[1], p[2]];
const along = (a: V3, b: V3, d: number): V3 => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l, a[2] + ((b[2] - a[2]) * d) / l];
};

interface Def {
  parent: BoneName | null;
  p: V3;
  q?: THREE.Quaternion;
}

const X = new THREE.Vector3(1, 0, 0);
const TOP_R = mirrorX(SHOCK.top), BOT_R = mirrorX(SHOCK.bot);
const axlePt = (p: readonly number[]): V3 => [p[0], p[1] - M.rearR, p[2] - M.rearZ];

const DEF: Record<BoneName, Def> = {
  body: { parent: null, p: [0, 0, 0] },
  exhaust: { parent: 'body', p: [-0.14, 0.3, 0.3] },
  steer: { parent: 'body', p: STEER_O, q: new THREE.Quaternion().setFromAxisAngle(X, -RAKE) },
  fork: { parent: 'steer', p: [0, 0, 0] },
  guard: { parent: 'fork', p: [0, FORK_Y, FORK_Z] },
  wheelF: { parent: 'fork', p: [0, FORK_Y, FORK_Z], q: new THREE.Quaternion().setFromAxisAngle(X, RAKE) },
  boot: { parent: 'steer', p: [0, -0.02, FORK_Z] },
  mirrorL: { parent: 'steer', p: [MIRROR[0], MIRROR[1], MIRROR[2]] },
  mirrorR: { parent: 'steer', p: [-MIRROR[0], MIRROR[1], MIRROR[2]] },
  axle: { parent: null, p: [0, M.rearR, M.rearZ] },
  wheelL: { parent: 'axle', p: [M.rearX, 0, 0] },
  wheelR: { parent: 'axle', p: [-M.rearX, 0, 0] },
  shockLU: { parent: null, p: SHOCK.top, q: aimQ(SHOCK.top, SHOCK.bot) },
  shockLD: { parent: null, p: SHOCK.bot, q: aimQ(SHOCK.bot, SHOCK.top) },
  springL: { parent: null, p: along(SHOCK.top, SHOCK.bot, SPRING_TOP), q: aimQ(SHOCK.top, SHOCK.bot) },
  shockRU: { parent: null, p: TOP_R, q: aimQ(TOP_R, BOT_R) },
  shockRD: { parent: null, p: BOT_R, q: aimQ(BOT_R, TOP_R) },
  springR: { parent: null, p: along(TOP_R, BOT_R, SPRING_TOP), q: aimQ(TOP_R, BOT_R) },
  shaft: { parent: 'body', p: SHAFT.a, q: aimQ(SHAFT.a, SHAFT.b) },
  plate: { parent: 'body', p: PLATE_PIN },
  cover: { parent: 'body', p: COVER_PIN },
  roof: { parent: 'body', p: [0, 1.02, M.bed.z] },
  crank: { parent: 'body', p: [0, CRANK.y, CRANK.z] },
  pedalL: { parent: 'crank', p: [CRANK.stance, 0, CRANK.radius] },
  pedalR: { parent: 'crank', p: [-CRANK.stance, 0, -CRANK.radius] },
};

/** Rest matrices in model space, indexed by bone. */
export const REST: readonly THREE.Matrix4[] = (() => {
  const out: THREE.Matrix4[] = [];
  for (const n of NAMES) {
    const d = DEF[n], m = new THREE.Matrix4().compose(new THREE.Vector3(...d.p), d.q ?? new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    if (d.parent) m.premultiply(out[B[d.parent]]);
    out.push(m);
  }
  return out;
})();

const shockLength = Math.hypot(SHOCK.top[0] - SHOCK.bot[0], SHOCK.top[1] - SHOCK.bot[1], SHOCK.top[2] - SHOCK.bot[2]);
export const SPRING_LEN = shockLength - SPRING_TOP - SPRING_BOT;
const BOT_LOCAL = [axlePt(SHOCK.bot), axlePt(BOT_R)];
const SHAFT_LOCAL = axlePt(SHAFT.b);
export const BOOT_LEN = 0.25;

/** Live skeleton of one motocar. */
export class Rig {
  readonly bones = NAMES.map((n) => {
    const b = new THREE.Bone();
    b.name = n;
    return b;
  });
  readonly skeleton = new THREE.Skeleton(this.bones, REST.map((m) => m.clone().invert()));
  private readonly top = [new THREE.Vector3(...SHOCK.top), new THREE.Vector3(...TOP_R)];
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly restQ = NAMES.map((n) => DEF[n].q?.clone() ?? new THREE.Quaternion());
  private readonly q = new THREE.Quaternion();
  private swingX = 0;
  private swingVX = 0;
  private swingZ = 0;
  private swingVZ = 0;
  private speed = 0;
  private roof = 0;
  private roofV = 0;
  private t = 0;
  private flap = 0;
  private plate = 0;
  private plateV = 0;
  /** Pendulum offsets and flutter, fed to the shader. */
  readonly soft = new THREE.Vector4();

  constructor(root: THREE.Object3D) {
    NAMES.forEach((n, i) => {
      const d = DEF[n], b = this.bones[i];
      b.position.set(d.p[0], d.p[1], d.p[2]);
      b.quaternion.copy(this.restQ[i]);
      (d.parent ? this.bones[B[d.parent]] : root).add(b);
    });
  }

  bone(n: BoneName) {
    return this.bones[B[n]];
  }

  update(p: MotocarPose, dt: number, wind: number, crank?: number) {
    const f = p.wheels[0], l = p.wheels[1], r = p.wheels[2];
    this.t += dt;
    const t = this.t;

    // Engine shiver: a slow lumpy idle that tightens with revs.
    const amp = crank === undefined ? 0.0011 + p.rpm * 0.0009 : 0, w = 58 + p.rpm * 150;
    if (crank !== undefined) {
      this.bone('crank').rotation.x = crank;
      this.bone('pedalL').rotation.x = this.bone('pedalR').rotation.x = -crank;
    }
    const body = this.bone('body');
    body.position.set(Math.sin(t * w) * amp * 0.7, Math.sin(t * w * 1.31 + 1) * amp, 0);
    body.rotation.set(0, 0, Math.sin(t * w * 0.5) * amp * 0.9);
    this.bone('exhaust').rotation.set(Math.sin(t * w * 1.07) * amp * 4, Math.sin(t * w * 0.83 + 2) * amp * 3, 0);

    // Front end.
    this.bone('steer').quaternion.copy(this.restQ[B.steer]).multiply(this.q.setFromAxisAngle(Y, p.steer));
    const slide = clamp(f.travel, -0.12, 0.13) / COS;
    this.bone('fork').position.y = slide;
    this.bone('boot').scale.y = clamp(1 - slide / BOOT_LEN, 0.45, 1.5);
    this.bone('wheelF').quaternion.copy(this.restQ[B.wheelF]).multiply(this.q.setFromAxisAngle(X, f.spin));

    // Solid rear axle.
    const axle = this.bone('axle'), roll = Math.atan2(l.travel - r.travel, 2 * M.rearX);
    axle.position.y = M.rearR + (l.travel + r.travel) / 2;
    axle.rotation.z = roll;
    this.bone('wheelL').rotation.x = l.spin;
    this.bone('wheelR').rotation.x = r.spin;
    axle.updateMatrix();
    for (let s = 0; s < 2; s++) {
      const k = B.shockLU + s * 3, up = this.bones[k], down = this.bones[k + 1], coil = this.bones[k + 2];
      const c = BOT_LOCAL[s];
      this.b.set(c[0], c[1], c[2]).applyMatrix4(axle.matrix);
      this.a.subVectors(this.b, this.top[s]);
      const len = this.a.length();
      this.a.divideScalar(len);
      up.quaternion.setFromUnitVectors(Y, this.a);
      coil.quaternion.copy(up.quaternion);
      coil.position.copy(this.top[s]).addScaledVector(this.a, SPRING_TOP);
      coil.scale.y = Math.max(0.3, (len - SPRING_TOP - SPRING_BOT) / SPRING_LEN);
      down.position.copy(this.b);
      down.quaternion.setFromUnitVectors(Y, this.a.negate());
    }
    const shaft = this.bone('shaft');
    this.b.set(SHAFT_LOCAL[0], SHAFT_LOCAL[1], SHAFT_LOCAL[2]).applyMatrix4(axle.matrix).sub(shaft.position).normalize();
    shaft.quaternion.setFromUnitVectors(Y, this.b).multiply(this.q.setFromAxisAngle(Y, (l.spin + r.spin) * 1.6));

    this.bend(p, dt, wind);
  }

  /** Damage, pendulums and everything that lags behind the body. */
  private bend(p: MotocarPose, dt: number, wind: number) {
    const d = p.damage, t = this.t, h = Math.min(dt, 1 / 30);
    const acc = dt > 0 ? clamp((p.speed - this.speed) / dt, -12, 12) : 0;
    this.speed = p.speed;
    const shake = Math.sin(t * 23) * 0.35 + Math.sin(t * 37.7) * 0.25;
    const rough = Math.min(1, Math.abs(p.speed) / 14);

    this.swingVX += (-this.swingX * 60 - this.swingVX * 2.4 - p.lean * 14 + shake * rough * 5) * h;
    this.swingX = clamp(this.swingX + this.swingVX * h, -0.7, 0.7);
    this.swingVZ += (-this.swingZ * 60 - this.swingVZ * 2.4 - acc * 2.2 - p.speed * 0.35 + shake * rough * 3) * h;
    this.swingZ = clamp(this.swingZ + this.swingVZ * h, -0.8, 0.8);
    this.roofV += (-this.roof * 150 - this.roofV * 7 - p.lean * 3.2 + shake * rough * 0.8) * h;
    this.roof = clamp(this.roof + this.roofV * h, -0.05, 0.05);
    this.bone('roof').rotation.z = this.roof;

    const air = Math.abs(p.speed) + wind * 5;
    this.flap += h * (5 + air * 1.5);
    if (this.flap > 6283) this.flap -= Math.PI * 2000;
    this.soft.set(this.swingX, this.swingZ, this.flap, damp(this.soft.w, clamp(air / 9, 0.08, 1.15), 4, dt));

    const bad = clamp((d - 0.25) / 0.75), worse = clamp((d - 0.55) / 0.45);
    this.bone('guard').rotation.set(bad * 0.13, bad * 0.17, bad * 0.12 + shake * rough * bad * 0.03);
    this.bone('mirrorR').rotation.set(bad * 0.5, bad * -0.4, bad * 0.75 + shake * rough * bad * 0.05);
    this.bone('mirrorL').rotation.set(0, bad * 0.25, bad * -0.18);

    // The plate hangs from its last bolt.
    const rest = worse > 0 ? 0.5 + worse * 0.55 : bad * 0.08;
    this.plateV += ((rest - this.plate) * 90 - this.plateV * 3.5 + (shake * rough * 16 + p.lean * 6) * worse) * h;
    this.plate += this.plateV * h;
    this.bone('plate').rotation.set(worse * 0.16 * (1 + shake * rough), 0, this.plate);
    this.bone('cover').rotation.set(worse * -0.75 + shake * rough * worse * 0.08, 0, worse * -0.35);
  }
}
