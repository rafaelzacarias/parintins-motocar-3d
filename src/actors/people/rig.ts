/**
 * The skeleton every person shares, and a small posing toolkit (forward kinematics plus two-bone IK) used to bake
 * the animation clips.
 *
 * Rest pose: a 1.72 m adult in T-pose, facing +z, left side on +x, palms down. A joint stores the rotation of
 * everything beyond it relative to that rest pose, so an identity pose is the T-pose.
 */
import * as THREE from 'three';

export type V3 = [number, number, number];
/** +1 is the character's left (+x), -1 the right. */
export type Side = 1 | -1;

export const RIG = {
  ankleY: 0.09,
  kneeY: 0.46,
  hipY: 0.86,
  hipX: 0.088,
  spineY: 1.0,
  neckY: 1.39,
  neckZ: -0.012,
  shX: 0.172,
  shY: 1.3,
  shZ: -0.01,
  upper: 0.25,
  fore: 0.225,
  headY: 1.575,
  /** Hip joint above the surface somebody sits on. */
  seat: 0.1,
  /** Height of a bench or chair for people sitting on the ground plane. */
  bench: 0.44,
} as const;

/** Ground-space wrist targets for a delivery, and the offset from wrist to supporting palm. */
export const RECEIVE = { y: 1.045, z: 0.33, up: 0.022, forward: 0.087 } as const;

/** Texture rows of one clip. */
export const J = { pelvis: 0, spine: 1, head: 2, armL: 3, armR: 7, legL: 11, legR: 14, root: 17, face: 18 } as const;
export const ROWS = 19;

const D = Math.PI / 180;
const EX = new THREE.Vector3(1, 0, 0);
const EY = new THREE.Vector3(0, 1, 0);
const EZ = new THREE.Vector3(0, 0, 1);
const e = new THREE.Euler();
const m = new THREE.Matrix4();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const u = new THREE.Vector3();
const f = new THREE.Vector3();
const po = new THREE.Vector3();
const q = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const hipC = new THREE.Vector3(0, RIG.hipY, 0);
const spineC = new THREE.Vector3(0, RIG.spineY, 0);

const orth = (v: THREE.Vector3, n: THREE.Vector3) => v.addScaledVector(n, -v.dot(n));

/** Splits a two-bone chain: writes the first bone's direction to `u` and the second's to `f`; returns the bend angle. */
function solve(from: THREE.Vector3, to: THREE.Vector3, pole: THREE.Vector3, l1: number, l2: number): number {
  a.subVectors(to, from);
  const len = Math.min(Math.max(a.length(), Math.abs(l1 - l2) + 0.02), (l1 + l2) * 0.9995);
  a.normalize();
  const cos = (l1 * l1 + len * len - l2 * l2) / (2 * l1 * len);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  orth(po.copy(pole), a).normalize();
  u.copy(a).multiplyScalar(cos).addScaledVector(po, sin).normalize();
  f.copy(a).multiplyScalar(len).addScaledVector(u, -l1).normalize();
  return Math.acos(Math.min(1, Math.max(-1, u.dot(f))));
}

export class Pose {
  /** Joint rotations, indexed by the rows of `J` below `root`. */
  readonly q = Array.from({ length: 17 }, () => new THREE.Quaternion());
  readonly root = new THREE.Vector3();
  /** Mouth (0 closed lips, 1 the grin of the portraits), smile (-1..1), brow raise (-1..1), eye opening. */
  face: [number, number, number, number] = [1, 0.5, 0.05, 1];

  reset() {
    for (const j of this.q) j.identity();
    this.root.set(0, 0, 0);
    this.face = [1, 0.5, 0.05, 1];
  }

  /** Pelvis offset and tilt in degrees: + pitches forward, turns left, leans right. */
  hips(x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0) {
    this.root.set(x, y, z);
    this.q[J.pelvis].setFromEuler(e.set(pitch * D, yaw * D, roll * D, 'YXZ'));
  }

  spine(pitch: number, yaw = 0, roll = 0) {
    this.q[J.spine].setFromEuler(e.set(pitch * D, yaw * D, roll * D, 'YXZ'));
  }

  head(pitch: number, yaw = 0, roll = 0) {
    this.q[J.head].setFromEuler(e.set(pitch * D, yaw * D, roll * D, 'YXZ'));
  }

  /**
   * Arm by angles (degrees). `abd` raises it sideways (0 hangs, 90 T-pose, 180 overhead), `swing` moves it forward,
   * `flex` bends the elbow, `twist` turns the bend towards the midline, `pron` rolls the palm backwards.
   */
  arm(s: Side, abd: number, swing: number, flex: number, twist = 0, pron = 18, curl = 32) {
    const j = s > 0 ? J.armL : J.armR;
    q.setFromAxisAngle(EX, -swing * D).multiply(q2.setFromAxisAngle(EZ, s * (abd - 90) * D)).multiply(q2.setFromAxisAngle(EX, twist * D));
    this.q[j].copy(q);
    this.q[j + 1].setFromAxisAngle(EY, -s * flex * D).multiply(q2.setFromAxisAngle(EX, pron * D));
    this.q[j + 2].identity();
    this.curl(s, curl);
  }

  /** Bends the wrist: + towards the palm. */
  wrist(s: Side, flex: number, side = 0) {
    this.q[(s > 0 ? J.armL : J.armR) + 2].setFromAxisAngle(EZ, -s * flex * D).multiply(q2.setFromAxisAngle(EY, -s * side * D));
  }

  curl(s: Side, deg: number) {
    this.q[(s > 0 ? J.armL : J.armR) + 3].setFromAxisAngle(EZ, -s * deg * D);
  }

  /**
   * Places a wrist. `target` and all directions are in chest space (rest coordinates that follow the torso), or in
   * the character's ground space when `ground` is set. `pole` is where the elbow points.
   */
  reach(s: Side, target: V3, pole: V3, fingers: V3, palm: V3, curl = 25, ground = false) {
    const j = s > 0 ? J.armL : J.armR;
    const t = b.set(...target);
    const pl = c.set(...pole);
    const fi = new THREE.Vector3(...fingers);
    const pa = new THREE.Vector3(...palm);
    if (ground) {
      const inv = q.copy(this.q[J.pelvis]).multiply(this.q[J.spine]).invert();
      t.sub(this.root).sub(hipC).applyQuaternion(q2.copy(this.q[J.pelvis]).invert()).add(hipC);
      t.sub(spineC).applyQuaternion(q2.copy(this.q[J.spine]).invert()).add(spineC);
      for (const v of [pl, fi, pa]) v.applyQuaternion(inv);
    }
    const from = new THREE.Vector3(s * RIG.shX, RIG.shY, RIG.shZ);
    const flex = solve(from, t, pl, RIG.upper, RIG.fore);
    const bend = flex > 1e-3 ? orth(a.copy(f), u).normalize() : a.copy(po).negate();
    const ax = u.clone().multiplyScalar(s);
    const sh = this.q[j].setFromRotationMatrix(m.makeBasis(ax, new THREE.Vector3().crossVectors(bend, ax), bend.clone()));
    const el = this.q[j + 1].setFromAxisAngle(EY, -s * flex);
    // Hand: fingers along +-x, palm normal along -y in the rest pose.
    fi.normalize();
    orth(pa, fi).normalize();
    const hx = fi.multiplyScalar(s);
    const hy = pa.negate();
    const hand = q.setFromRotationMatrix(m.makeBasis(hx, hy, new THREE.Vector3().crossVectors(hx, hy)));
    hand.premultiply(q2.copy(sh).multiply(el).invert());
    // The forearm takes the roll so the wrist only has to bend.
    const n = Math.hypot(hand.x, hand.w) || 1;
    const roll = q2.set(hand.x / n, 0, 0, hand.w / n);
    el.multiply(roll);
    this.q[j + 2].copy(roll).invert().multiply(hand);
    this.curl(s, curl);
  }

  /** Plants an ankle at a ground-space position. `pitch` + points the toes down, `yaw` + turns the foot outwards. */
  foot(s: Side, x: number, y: number, z: number, pitch = 0, yaw = 8, kneeOut = 0.12) {
    const j = s > 0 ? J.legL : J.legR;
    const pel = this.q[J.pelvis];
    const hip = b.set(s * RIG.hipX, 0, 0).applyQuaternion(pel).add(hipC).add(this.root);
    const pole = c.set(s * kneeOut, 0.05, 1);
    const flex = solve(hip, new THREE.Vector3(x, y, z), pole, RIG.hipY - RIG.kneeY, RIG.kneeY - RIG.ankleY);
    const bend = flex > 1e-3 ? orth(a.copy(f), u).normalize() : a.copy(po).negate();
    const ey = u.clone().negate();
    const ez = bend.clone().negate();
    const world = this.q[j].setFromRotationMatrix(m.makeBasis(new THREE.Vector3().crossVectors(ey, ez), ey, ez));
    const knee = this.q[j + 1].setFromAxisAngle(EX, flex);
    const sole = q.setFromAxisAngle(EY, s * yaw * D).multiply(q2.setFromAxisAngle(EX, pitch * D));
    this.q[j + 2].copy(world).multiply(knee).invert().multiply(sole);
    world.premultiply(q2.copy(pel).invert());
  }
}
