import type RAPIER from '@dimforge/rapier3d-compat';
import type { KindSpec } from './kinds';
import { type Look, RIDERS } from './looks';

/** Following its lane on a kinematic body. */
export const DRIVE = 0;
/** About to be hit: already dynamic so the collision exchanges momentum, but still driving. */
export const BRACED = 1;
/** Hit: a free rigid body. */
export const KNOCKED = 2;
/** Being picked up again. */
export const RECOVER = 3;

/** Someone who jumped off and is complaining on foot. */
export interface Bystander {
  on: boolean;
  /** Take-off, landing and current points. */
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
  x: number; y: number; z: number;
  heading: number;
  t: number;
  dur: number;
  hops: number;
}

const bystander = (): Bystander => ({ on: false, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, x: 0, y: 0, z: 0, heading: 0, t: 0, dur: 1, hops: 1 });

export class Vehicle {
  readonly kind: KindSpec['name'];
  x = 0;
  y = 0;
  z = 0;
  heading = 0;
  speed = 0;

  state = DRIVE;
  /** Current segment, distance along it, and the two segments that follow. */
  seg = 0;
  s = 0;
  n1 = 0;
  n2 = 0;
  v = 0;
  acc = 0;
  /** Lateral offset from the lane middle, + is right. */
  lat = 0;
  latV = 0;
  latT = 0;
  home = 0;
  /** Heading and position offsets from the lane left over from a crash. */
  err = 0;
  ex = 0;
  ez = 0;
  cruise = 0;
  /** Connector held in the next junction, when it was first asked for, and whether someone holds it back. */
  resv = -1;
  reqT = -1;
  denied = false;
  /** Seconds standing still behind something. */
  wait = 0;
  stalled = false;
  honkT = 0;
  yieldT = 0;
  panic = 0;

  /** Seconds since the last state change. */
  t = 0;
  /** Written off: removed at the start of the next step. */
  gone = false;
  /** Closing speed of the pending impact, peak contact force since the last step, time of the last reported hit. */
  impact = 0;
  touch = 0;
  hitByRival = false;
  hitT = -9;
  /** Near miss bookkeeping: smallest clearance of the current pass (Infinity = none). */
  closest = Infinity;
  missT = 0;

  qx = 0;
  qy = 0;
  qz = 0;
  qw = 1;
  /** Pose of the previous step, for render interpolation. */
  px = 0;
  py = 0;
  pz = 0;
  pqx = 0;
  pqy = 0;
  pqz = 0;
  pqw = 1;
  /** Orientation and position at the start of a recovery. */
  q0x = 0;
  q0y = 0;
  q0z = 0;
  q0w = 1;
  y0 = 0;

  lean = 0;
  steer = 0;
  spin = 0;
  yawRate = 0;
  /** Smoothed acceleration, tips the body on its springs. */
  dive = 0;
  /** Indicator: 1 left, -1 right. */
  signal = 0;
  look!: Look;
  readonly driver = bystander();
  readonly passenger = bystander();

  constructor(readonly id: number, readonly type: number, readonly spec: KindSpec, readonly body: RAPIER.RigidBody, readonly collider: RAPIER.Collider) {
    this.kind = spec.name;
  }
}

/** Mask of the parts still on the vehicle: riders on foot are not in the saddle. */
export const shownParts = (v: Vehicle) => (v.driver.on ? v.look.mask & ~RIDERS : v.look.mask);
