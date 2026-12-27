/** Procedural riding pose: joints solved in the body frame, hands and feet pinned by two-bone IK. */
import * as THREE from 'three';
import { CRANK, GRIP, GRIP_DIR, REST, B } from './rig';

export const J = {
  pelvis: 0, chest: 1, head: 2, armL: 3, foreL: 4, handL: 5, armR: 6, foreR: 7, handR: 8,
  thighL: 9, shinL: 10, footL: 11, thighR: 12, shinR: 13, footR: 14,
} as const;
export const JOINTS = Object.keys(J).length;

const ARM = 0.288, FORE = 0.262, THIGH = 0.425, SHIN = 0.415;
/** From the spine to the shoulder joint. */
export const SHOULDER = { m: 0.17, f: 0.151 } as const;
/** Grip centre seen from the wrist: knuckle direction, back of the hand. */
export const HAND_REACH = 0.08;
export const HAND_DROP = 0.021;

export interface RideState {
  /** Lean into the turn, positive to the left. */
  lean: number;
  steer: number;
  crouch: number;
  stand: number;
  look: number;
  back: number;
  brace: number;
  bounce: number;
  twist: number;
  tap: number;
  nod: number;
  breath: number;
}

export const restState = (): RideState => ({ lean: 0, steer: 0, crouch: 0, stand: 0, look: 0, back: 0, brace: 0, bounce: 0, twist: 0, tap: 0, nod: 0, breath: 0 });

/** Solves every joint without allocating. */
export class RiderPose {
  readonly pos = Array.from({ length: JOINTS }, () => new THREE.Vector3());
  readonly rot = Array.from({ length: JOINTS }, () => new THREE.Quaternion());
  /** Wrist and ankle targets reached by the limbs, for building the skin. */
  private readonly m = new THREE.Matrix4();
  private readonly x = new THREE.Vector3();
  private readonly y = new THREE.Vector3();
  private readonly z = new THREE.Vector3();
  private readonly u1 = new THREE.Vector3();
  private readonly u2 = new THREE.Vector3();
  private readonly cx = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly pole = new THREE.Vector3();
  private readonly t = new THREE.Vector3();

  constructor(public shoulder: number = SHOULDER.m) {
    this.solve(restState(), REST[B.steer]);
  }

  /** Basis with +Y along `y` and +Z as close to `hint` as possible. */
  private basis(i: number, y: THREE.Vector3, hint: THREE.Vector3) {
    this.y.copy(y).normalize();
    this.z.copy(hint).addScaledVector(this.y, -hint.dot(this.y)).normalize();
    this.x.crossVectors(this.y, this.z);
    this.rot[i].setFromRotationMatrix(this.m.makeBasis(this.x, this.y, this.z));
  }

  private static up(out: THREE.Vector3, pitch: number, roll: number) {
    return out.set(Math.sin(roll) * Math.cos(pitch), Math.cos(roll) * Math.cos(pitch), Math.sin(pitch));
  }

  /** Bends joints `i`, `i + 1` so the chain from pos[i] ends at `target`. The bones stretch a hair rather than let go. */
  private reach(i: number, target: THREE.Vector3, la: number, lb: number) {
    const s = this.pos[i], e = this.pos[i + 1];
    this.d.subVectors(target, s);
    const dist = this.d.length(), k = Math.max(1, dist / ((la + lb) * 0.992));
    const l0 = la * k, l1 = lb * k;
    this.d.divideScalar(dist);
    this.pole.addScaledVector(this.d, -this.pole.dot(this.d)).normalize();
    const c = Math.min(1, Math.max(-1, (l0 * l0 + dist * dist - l1 * l1) / (2 * l0 * dist)));
    e.copy(s).addScaledVector(this.d, c * l0).addScaledVector(this.pole, Math.sqrt(Math.max(0, 1 - c * c)) * l0);
    this.t.copy(this.pole);
    this.basis(i, this.a.subVectors(e, s), this.t);
    this.basis(i + 1, this.a.subVectors(target, e), this.t);
  }

  solve(o: RideState, steer: THREE.Matrix4, crank?: number) {
    const P = this.pos;
    const pitch = 0.13 + o.crouch * 0.46 + o.stand * 0.24 - o.brace * 0.1 - o.back * 0.06, roll = o.lean * 0.21;
    const yaw = o.steer * 0.32 + o.back * 0.62;
    P[J.pelvis].set(o.lean * 0.03, 0.868 + o.bounce + o.stand * 0.1, 0.118 - o.crouch * 0.03 + o.stand * 0.07);
    RiderPose.up(this.u1, pitch * 0.45, roll * 0.5);
    RiderPose.up(this.u2, pitch * 1.25 + o.breath * 0.01, roll);
    this.basis(J.pelvis, this.u1, this.b.set(Math.sin(yaw * 0.12), 0, Math.cos(yaw * 0.12)));
    P[J.chest].copy(P[J.pelvis]).addScaledVector(this.u1, 0.205);
    this.basis(J.chest, this.u2, this.b.set(Math.sin(yaw), 0, Math.cos(yaw)));
    this.cx.copy(this.x);
    const lift = 0.25 + o.breath * 0.004;
    P[J.armL].copy(P[J.chest]).addScaledVector(this.u2, lift).addScaledVector(this.cx, this.shoulder);
    P[J.armR].copy(P[J.chest]).addScaledVector(this.u2, lift).addScaledVector(this.cx, -this.shoulder);
    P[J.head].copy(P[J.chest]).addScaledVector(this.u2, 0.306);
    // The head stays level while the spine folds, and keeps the eyes on the road.
    const gaze = yaw * 0.55 + o.look + o.back * 1.25;
    RiderPose.up(this.b, pitch * 0.3 + o.nod, roll * 0.35);
    this.basis(J.head, this.b, this.a.set(Math.sin(gaze), 0, Math.cos(gaze)));

    for (let s = 1; s >= -1; s -= 2) {
      const arm = s > 0 ? J.armL : J.armR, hand = arm + 2;
      // Grip axis and knuckle direction in the body frame.
      this.a.set(s * GRIP_DIR[0], GRIP_DIR[1], GRIP_DIR[2]).transformDirection(steer);
      this.b.set(-s * 0.1, -0.12, 1).transformDirection(steer);
      // The steering frame is raked: bring "forward" back to the horizon.
      this.b.y += 0.42;
      const tw = s < 0 ? o.twist * 0.5 : o.tap * -0.35;
      this.b.y -= tw;
      this.b.addScaledVector(this.a, -this.b.dot(this.a)).normalize();
      this.t.crossVectors(this.a, this.b).multiplyScalar(-s);
      const w = P[hand].set(s * GRIP[0], GRIP[1], GRIP[2]).applyMatrix4(steer).addScaledVector(this.b, -HAND_REACH).addScaledVector(this.t, HAND_DROP);
      this.basis(hand, this.b, this.t);
      this.pole.set(s * 0.8, -0.62 + o.crouch * 0.25, -0.25);
      this.reach(arm, w, ARM, FORE);

      const leg = s > 0 ? J.thighL : J.thighR, foot = leg + 2;
      P[leg].copy(P[J.pelvis]).add(this.a.set(s * 0.09, -0.02, 0.012));
      if (crank === undefined) P[foot].set(s * 0.213, 0.4115, 0.262);
      else {
        // Ankle above the sole, with the ball of the foot over the spindle.
        const r = s * CRANK.radius;
        P[foot].set(s * CRANK.stance, CRANK.y + 0.087 - r * Math.sin(crank), CRANK.z - 0.07 + r * Math.cos(crank));
      }
      this.a.set(s * 0.14, 0, 1);
      this.basis(foot, this.a, this.b.set(0, 1, 0));
      this.pole.set(s * 0.26, 0.55, 0.8);
      this.reach(leg, P[foot], THIGH, SHIN);
    }
  }

  matrix(i: number, out = new THREE.Matrix4()) {
    return out.makeRotationFromQuaternion(this.rot[i]).setPosition(this.pos[i]);
  }
}
