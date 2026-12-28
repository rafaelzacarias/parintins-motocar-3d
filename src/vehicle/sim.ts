/**
 * Motocar dynamics: a rigid body on three ray-cast wheels.
 *
 * Real where it is fun (weight transfer, load on each tyre, a high centre of mass that wants to tip over with tall
 * cargo) and assisted where it is not (yaw follows the handlebar, landings self-level, it never stays upside down).
 */
import * as THREE from 'three';
import type { Surface } from '../core/contracts';
import { Emitter } from '../core/events';
import { angleDiff, clamp, damp, lerp, smoothstep } from '../core/math';
import { GROUP, type Physics, RAPIER, STEP, groups } from '../physics/physics';
import type { MotocarPose } from './contracts';
import { MOTOCAR, WHEELS } from './spec';
import { surfaceFactors, type Tune } from './tune';

export interface DriveInput {
  /** -1 = right .. +1 = left */
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  boost: boolean;
}

export interface SimEvents {
  /** Chassis hit something. speed = closing speed estimate in m/s. */
  impact: { speed: number; tag: string; owner: unknown; dir: THREE.Vector3 };
  land: { speed: number; air: number };
  jump: { air: number };
  flipped: { x: number; z: number };
  splash: { x: number; z: number };
}

export interface WheelState {
  contact: boolean;
  compress: number;
  load: number;
  /** 0..1 how much the tyre is sliding. */
  slip: number;
  surface: Surface;
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

const BASE_MASS = 330;
const COM_Y = 0.46;
const COM_Z = -0.12;
/** Height above the wheel centre where suspension rays start. */
const RAY_UP = 0.55;
const DROOP = 0.16;
const MAX_COMPRESS = 0.2;
/** Tachometer reading at rest, as a fraction of redline. */
export const IDLE_RPM = 0.14;
/** m/s in reverse. */
const REVERSE_TOP = 5.4;
/** Metres between two crumbs of the trail, and how many are kept. */
const CRUMB = 0.2;
const CRUMBS = 60;

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const vFwd = new THREE.Vector3();
const vSide = new THREE.Vector3();
const vUp = new THREE.Vector3();
const vAng = new THREE.Vector3();
const vCom = new THREE.Vector3();
const q1 = new THREE.Quaternion();

export class MotocarSim {
  readonly body: RAPIER.RigidBody;
  readonly events = new Emitter<SimEvents>();
  readonly pos = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  readonly vel = new THREE.Vector3();
  readonly prevPos = new THREE.Vector3();
  readonly prevQuat = new THREE.Quaternion();
  /** Smoothed acceleration in body space, m/s^2. Zero at rest, -9.81 on Y in free fall (cargo floats), large on landing. */
  readonly gLocal = new THREE.Vector3();
  readonly wheels: WheelState[] = WHEELS.map(() => ({
    contact: false, compress: 0, load: 0, slip: 0, surface: 'asphalt', point: new THREE.Vector3(), normal: new THREE.Vector3(0, 1, 0),
  }));
  readonly pose: MotocarPose = {
    steer: 0,
    wheels: [{ spin: 0, travel: 0, contact: true }, { spin: 0, travel: 0, contact: true }, { spin: 0, travel: 0, contact: true }],
    speed: 0, throttle: 0, brake: 0, reverse: false, boost: false, headlight: false, lean: 0, airborne: false, damage: 0, dirt: 0, horn: false, rpm: 0,
  };
  tune: Tune;
  /** Signed speed along the nose, m/s. */
  speed = 0;
  heading = 0;
  /** Sideways slide relative to the nose, radians. */
  slipAngle = 0;
  drifting = false;
  driftTime = 0;
  airTime = 0;
  /** Upward kick from the rear wheels this step, m/s: speed bumps, curbs, potholes. */
  jolt = 0;
  /** Seconds balanced on two wheels. */
  tiltTime = 0;
  gear = 1;
  /** 0..1, 0 dry. */
  wet = 0;
  /** Scales engine output (fuel empty, damage). */
  power = 1;
  /** Freezes the vehicle (menus, loading, cinematics). */
  locked = false;
  boosting = false;
  surface: Surface = 'asphalt';
  /** Hard cap in m/s, used by wide loads and cutscenes. */
  speedCap = Infinity;
  /** Seconds a pedal has been held without getting anywhere. */
  jam = 0;

  private physics: Physics;
  private readonly group: number;
  private readonly offContact: () => void;
  private steer = 0;
  private cargoMass = 0;
  private cargoY = 0.9;
  private mass = BASE_MASS;
  private lastVel = new THREE.Vector3();
  private flipTimer = 0;
  private skipAccel = 3;
  private wasAir = false;
  private impactCd = 0;
  private fallV = 0;
  /** Poses passed on the way here, oldest first. */
  private trail: { x: number; y: number; z: number; h: number }[] = [];
  /** Seconds of full reverse without getting anywhere. */
  private wedged = 0;
  /** Seconds left of backing out along the trail, and where that began. */
  private escape = 0;
  private jammed = new THREE.Vector3();
  /** Metres reversed since the driver last went forward. */
  private backed = 0;

  constructor(physics: Physics, tune: Tune, role: 'player' | 'rival' = 'player') {
    this.physics = physics;
    this.group = role === 'player' ? GROUP.PLAYER : GROUP.RIVAL;
    this.tune = tune;
    this.body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true).setLinearDamping(0).setAngularDamping(0.6),
    );
    const shapes: [RAPIER.ColliderDesc, number][] = [
      [RAPIER.ColliderDesc.roundCuboid(0.62, 0.17, 0.8, 0.1).setTranslation(0, 0.72, MOTOCAR.bed.z), 1],
      [RAPIER.ColliderDesc.roundCuboid(0.24, 0.3, 0.72, 0.08).setTranslation(0, 0.78, 0.5), 1],
      // Rounded nose slides along walls instead of catching on them.
      [RAPIER.ColliderDesc.capsule(0.14, 0.34).setTranslation(0, 0.76, 1.08), 1],
    ];
    for (const [d] of shapes) {
      d.setDensity(0).setFriction(0.12).setRestitution(0.12)
        .setCollisionGroups(groups(this.group, 0xffff ^ GROUP.CARGO))
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(2500);
      physics.register(physics.world.createCollider(d, this.body), { surface: 'metal', tag: role, owner: this });
    }
    this.setCargo(0, 0.9);

    this.offContact = physics.onContact((c) => {
      const mine = c.a.owner === this ? c.b : c.b.owner === this ? c.a : null;
      if (!mine || this.impactCd > 0) return;
      const speed = (c.force * STEP) / this.mass;
      if (speed < 0.7) return;
      this.impactCd = 0.12;
      this.events.emit('impact', { speed, tag: mine.tag, owner: mine.owner, dir: new THREE.Vector3(c.dir.x, c.dir.y, c.dir.z) });
    });
  }

  dispose() {
    this.offContact();
    this.physics.removeBody(this.body);
  }

  /** Total payload; tall loads raise the centre of mass and make it tippy. */
  setCargo(mass: number, height: number) {
    this.cargoMass = mass;
    this.cargoY = height;
    const m = BASE_MASS + mass;
    this.mass = m;
    const y = (COM_Y * BASE_MASS + height * mass) / m;
    const z = (COM_Z * BASE_MASS + MOTOCAR.bed.z * mass) / m;
    vCom.set(0, y, Math.max(z, -0.52));
    this.body.setAdditionalMassProperties(m, { x: vCom.x, y: vCom.y, z: vCom.z }, { x: m * 0.62, y: m * 0.66, z: m * 0.24 }, { x: 0, y: 0, z: 0, w: 1 }, true);
    this.comY = y;
    this.comZ = vCom.z;
  }
  private comY = COM_Y;
  private comZ = COM_Z;

  get totalMass() {
    return this.mass;
  }

  teleport(x: number, y: number, z: number, heading: number) {
    this.body.setTranslation({ x, y: y + 0.04, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steer = 0;
    this.flipTimer = 0;
    this.airTime = 0;
    this.wasAir = false;
    this.skipAccel = 4;
    this.trail.length = this.jam = this.wedged = this.backed = 0;
    this.setEscape(0);
    this.lastVel.set(0, 0, 0);
    this.gLocal.set(0, 0, 0);
    this.sync();
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
  }

  private sync() {
    const t = this.body.translation(), r = this.body.rotation(), v = this.body.linvel();
    this.pos.set(t.x, t.y, t.z);
    this.quat.set(r.x, r.y, r.z, r.w);
    this.vel.set(v.x, v.y, v.z);
    vFwd.set(0, 0, 1).applyQuaternion(this.quat);
    this.heading = Math.atan2(vFwd.x, vFwd.z);
  }

  /** Applies forces for one fixed step. Call before physics.step(); call `after()` right after it. */
  step(input: DriveInput) {
    const dt = STEP;
    const b = this.body;
    this.impactCd -= dt;
    this.sync();
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    b.resetForces(true);
    b.resetTorques(true);

    const m = this.mass;
    vUp.set(0, 1, 0).applyQuaternion(this.quat);
    vFwd.set(0, 0, 1).applyQuaternion(this.quat);
    vSide.set(1, 0, 0).applyQuaternion(this.quat); // +x = left when facing +z
    const w = b.angvel();
    vAng.set(w.x, w.y, w.z);
    this.speed = this.vel.dot(vFwd);
    const planar = Math.hypot(this.vel.x, this.vel.z);

    // ---- wheels: suspension rays
    const omega = this.tune.springHz * Math.PI * 2;
    let contacts = 0;
    this.jolt = 0;
    const L = MOTOCAR.wheelbase;
    const frontShare = clamp((this.comZ - MOTOCAR.rearZ) / L, 0.12, 0.6);
    const n = v3.set(0, 0, 0);
    for (let i = 0; i < 3; i++) {
      const W = WHEELS[i];
      const st = this.wheels[i];
      const share = i === 0 ? frontShare : (1 - frontShare) / 2;
      const mw = m * share;
      const k = mw * omega * omega;
      const c = 2 * this.tune.damping * mw * omega;
      v1.set(W.x, W.r + RAY_UP, W.z).applyQuaternion(this.quat).add(this.pos);
      const hit = this.physics.raycast(v1.x, v1.y, v1.z, -vUp.x, -vUp.y, -vUp.z, RAY_UP + W.r + DROOP, b, 0xffff ^ (GROUP.PROP | GROUP.CARGO | GROUP.TRAFFIC | GROUP.PLAYER | GROUP.RIVAL));
      st.contact = false;
      st.load = 0;
      if (hit && hit.ny > 0.25) {
        const comp = RAY_UP + W.r - hit.dist;
        st.contact = true;
        contacts++;
        st.surface = hit.info.surface;
        st.point.set(hit.x, hit.y, hit.z);
        st.normal.set(hit.nx, hit.ny, hit.nz);
        n.add(st.normal);
        v2.copy(st.point).sub(this.pos);
        // Velocity of the body at the contact point.
        const vx = this.vel.x + vAng.y * v2.z - vAng.z * v2.y;
        const vy = this.vel.y + vAng.z * v2.x - vAng.x * v2.z;
        const vz = this.vel.z + vAng.x * v2.y - vAng.y * v2.x;
        const vn = vx * hit.nx + vy * hit.ny + vz * hit.nz;
        let f = mw * 9.81 + k * Math.min(comp, MAX_COMPRESS) - c * vn;
        if (comp > MAX_COMPRESS) f += k * 5 * (comp - MAX_COMPRESS);
        f = clamp(f, 0, m * 9.81 * 5);
        st.load = f;
        if (i > 0 && st.compress > -DROOP * 0.9) this.jolt = Math.max(this.jolt, (comp - st.compress) / dt - 0.55);
        st.compress = comp;
        b.addForceAtPoint({ x: st.normal.x * f, y: st.normal.y * f, z: st.normal.z * f }, st.point, true);
      } else {
        st.compress = damp(st.compress, -DROOP, 14, dt);
      }
    }
    const grounded = contacts >= 2;
    if (contacts) n.normalize();
    else n.set(0, 1, 0);

    // ---- surface under the wheels
    const ref = this.wheels[1].contact ? this.wheels[1] : this.wheels[2].contact ? this.wheels[2] : this.wheels[0];
    if (ref.contact) this.surface = ref.surface;
    const [sg, roll, topMul] = surfaceFactors(this.surface, this.tune, this.wet);

    // ---- controls
    const thr = this.locked ? 0 : input.throttle;
    const brk = this.locked ? 1 : input.brake;
    const hand = !this.locked && input.handbrake;
    const v = Math.abs(this.speed);
    const grip = this.tune.grip * sg;
    const steerLimit = Math.min(0.6, Math.atan((L * grip * 9.81 * (hand ? 2 : 1.3)) / Math.max(4, v * v)));
    const target = (this.locked ? 0 : clamp(input.steer, -1, 1)) * steerLimit;
    this.steer = damp(this.steer, target, Math.abs(target) > Math.abs(this.steer) ? 8 : 12, dt);

    // Whoever still has a thumb on the gas while asking for reverse wants reverse.
    const reversing = !this.locked && brk > 0.1 && brk >= thr && (this.speed < 0.8 || this.escape > 0);
    this.boosting = !this.locked && input.boost && this.power > 0.5;
    const top = Math.min(this.speedCap, this.tune.topSpeed * topMul * lerp(0.4, 1, this.power) * (this.boosting ? this.tune.boostTop : 1) * (1 - Math.min(0.14, this.cargoMass * 0.0006)));
    const loadPenalty = BASE_MASS / (BASE_MASS + this.cargoMass * 0.75);

    let drive = 0;
    if (reversing) {
      // Pulls like first gear, or it could not climb back out of what first gear drove into.
      drive = -this.tune.accel * 1.15 * brk * (1 - clamp(-this.speed / REVERSE_TOP) ** 2);
    } else if (thr > 0.01) {
      const x = clamp(this.speed / Math.max(1, top), 0, 1.2);
      drive = this.tune.accel * loadPenalty * thr * this.power * (1 - x ** 2.2);
      // Low-end grunt so starts never feel dead.
      if (this.speed < 5) drive *= 1.15;
    }
    if (this.boosting && !reversing) drive += this.tune.boostAccel * clamp(1 - this.speed / top);
    if (this.speed > top) drive -= (this.speed - top) * 1.6;

    if (contacts > 0) {
      // Ground-plane axes.
      const gf = v1.copy(vFwd).addScaledVector(n, -vFwd.dot(n)).normalize();
      const gs = v2.copy(vSide).addScaledVector(n, -vSide.dot(n)).normalize();
      const vLong = this.vel.dot(gf);
      const vLat = this.vel.dot(gs);
      const traction = clamp(contacts / 3 + 0.15, 0, 1);

      // Longitudinal.
      let aLong = drive * clamp(grip * 1.2, 0.35, 1);
      if (!reversing && brk > 0.01) aLong -= Math.sign(vLong) * Math.min(Math.abs(vLong) / dt * 0.3, this.tune.brake * clamp(grip, 0.45, 1.1) * brk);
      if (hand && !this.locked) aLong -= Math.sign(vLong) * Math.min(Math.abs(vLong) / dt * 0.3, this.drifting ? 1.2 : 4.5);
      const coast = thr < 0.05 && brk < 0.05 ? 1.1 : 0;
      aLong -= Math.sign(vLong) * Math.min(Math.abs(vLong) / dt * 0.3, roll + coast + 0.0016 * vLong * vLong);
      // Parked: hold against slopes.
      if (v < 0.6 && (this.locked || (thr < 0.05 && !reversing))) aLong -= vLong * (this.locked ? 20 : 6);

      // Lateral: rear breaks away under handbrake or excess slip.
      this.slipAngle = planar > 2 ? Math.atan2(vLat, Math.abs(vLong)) : 0;
      const slide = Math.abs(this.slipAngle);
      const wantDrift = hand && v > 5.5 && Math.abs(this.steer) > 0.02;
      if (wantDrift) this.drifting = true;
      else if (slide < 0.1 || v < 4) this.drifting = false;
      const latGrip = grip * (this.drifting ? 0.86 : lerp(1, 0.85, smoothstep(0.18, 0.6, slide)));
      const maxLat = latGrip * 9.81 * traction;
      const wantLat = clamp(-vLat / dt * 0.22, -maxLat, maxLat);
      const sat = Math.abs(vLat / dt * 0.22) / Math.max(0.1, maxLat);

      let ax = gf.x * aLong + gs.x * wantLat;
      let ay = gf.y * aLong + gs.y * wantLat;
      let az = gf.z * aLong + gs.z * wantLat;
      if (this.drifting && planar > 4) {
        // Tyres steer the momentum instead of scrubbing it: the slide keeps its speed.
        const px = -this.vel.z / planar, pz = this.vel.x / planar;
        const s = Math.sign(px * gs.x + pz * gs.z) * wantLat * Math.min(1, slide / 0.25);
        ax = gf.x * aLong + px * s;
        ay = gf.y * aLong;
        az = gf.z * aLong + pz * s;
      }
      const fx = ax * m, fy = ay * m, fz = az * m;
      // Forces act between the ground and the centre of mass: the remaining lever arm makes it squat, dive and lean.
      const lift = this.comY * this.tune.antiRoll;
      b.addForceAtPoint({ x: fx, y: fy, z: fz }, { x: this.pos.x + vUp.x * lift + vFwd.x * this.comZ, y: this.pos.y + vUp.y * lift + vFwd.y * this.comZ, z: this.pos.z + vUp.z * lift + vFwd.z * this.comZ }, true);

      // Yaw follows the bars.
      const dirSign = this.speed >= -0.2 ? 1 : -1;
      const kin = (vLong * Math.tan(this.steer)) / L;
      const maxYaw = (grip * 9.81 * 1.12) / Math.max(3, v);
      let yawT = clamp(kin, -maxYaw, maxYaw);
      if (this.drifting) {
        // Swing the tail out to a target slide angle, then hold it: the bars choose how deep.
        const into = Math.sign(input.steer || this.slipAngle * -1);
        const want = clamp(Math.abs(input.steer), 0, 1) * (hand ? 0.72 : 0.42);
        const have = -this.slipAngle * into;
        const carve = -Math.sign(this.slipAngle) * Math.min(1, slide / 0.25) * (maxLat / Math.max(4, planar));
        yawT = carve + into * clamp((want - have) * 3.6, -2.2, 2.6) * dirSign;
      }
      const yaw = vAng.dot(n);
      const resp = this.drifting ? 9 : 11;
      const ty = (yawT - yaw) * resp * m * 0.66 * clamp(contacts / 2, 0.3, 1);
      b.addTorque({ x: n.x * ty, y: n.y * ty, z: n.z * ty }, true);

      // Keep it upright relative to the ground, softly enough that two-wheeling is possible.
      const cx = vUp.y * n.z - vUp.z * n.y, cy = vUp.z * n.x - vUp.x * n.z, cz = vUp.x * n.y - vUp.y * n.x;
      const up = m * (6 + 14 * this.tune.antiRoll) * (contacts < 3 ? 1.35 : 0.6);
      const rollRate = vAng.dot(vFwd), pitchRate = vAng.dot(vSide);
      const rd = m * 0.9;
      b.addTorque({ x: cx * up - vFwd.x * rollRate * rd - vSide.x * pitchRate * rd * 0.8, y: cy * up - vFwd.y * rollRate * rd - vSide.y * pitchRate * rd * 0.8, z: cz * up - vFwd.z * rollRate * rd - vSide.z * pitchRate * rd * 0.8 }, true);

      const spinSlip = clamp((Math.abs(drive) - grip * 9.81 * 0.7) / 6);
      for (let i = 0; i < 3; i++) {
        const s = this.wheels[i];
        s.slip = s.contact ? damp(s.slip, clamp((this.drifting ? 0.55 : 0) + smoothstep(0.9, 1.8, sat) * smoothstep(2, 5, planar) * 0.8 + (i > 0 ? spinSlip : 0) + (brk > 0.8 && v > 6 && !reversing ? 0.35 : 0)), 14, dt) : 0;
      }
      this.pose.lean = damp(this.pose.lean, clamp((wantLat / 9.81) * 1.0, -1, 1), 7, dt);
    } else {
      // Airborne: gentle self-levelling plus a little player authority.
      const k = m * 5.5;
      b.addTorque({ x: -vUp.z * k - vAng.x * m * 0.9, y: (input.steer * 0.8 - vAng.y * 0.6) * m * 0.7, z: vUp.x * k - vAng.z * m * 0.9 }, true);
      for (const s of this.wheels) s.slip = 0;
      this.pose.lean = damp(this.pose.lean, 0, 3, dt);
    }

    if (this.group === GROUP.PLAYER) this.unjam(dt, thr, reversing, reversing && brk > 0.5 && !hand, planar);

    // ---- air / landing bookkeeping
    if (contacts === 0) {
      this.airTime += dt;
      this.fallV = this.vel.y;
      if (!this.wasAir && this.airTime > 0.12) {
        this.wasAir = true;
        this.events.emit('jump', { air: this.airTime });
      }
    } else {
      if (this.wasAir) this.events.emit('land', { speed: Math.max(0, -this.fallV), air: this.airTime });
      this.wasAir = false;
      this.airTime = 0;
    }
    this.driftTime = this.drifting && grounded && v > 5 && Math.abs(this.slipAngle) > 0.12 ? this.driftTime + dt : 0;
    const rollA = Math.abs(Math.asin(clamp(vSide.y, -1, 1)));
    this.tiltTime = contacts > 0 && contacts < 3 && rollA > 0.14 && v > 4 ? this.tiltTime + dt : 0;

    // ---- recovery
    if (vUp.y < 0.35 || (contacts === 0 && planar < 0.6 && Math.abs(this.vel.y) < 0.4)) this.flipTimer += dt;
    else this.flipTimer = Math.max(0, this.flipTimer - dt * 2);
    if (this.flipTimer > 1.3) {
      this.flipTimer = 0;
      this.events.emit('flipped', { x: this.pos.x, z: this.pos.z });
    }
    if (this.pos.y < -0.55) this.events.emit('splash', { x: this.pos.x, z: this.pos.z });

    // ---- pose
    const p = this.pose;
    p.steer = this.steer;
    p.speed = this.speed;
    p.throttle = damp(p.throttle, thr, 12, dt);
    p.brake = reversing ? 0 : brk;
    p.reverse = reversing || this.speed < -0.4;
    p.boost = this.boosting;
    p.airborne = this.airTime > 0.1;
    const ratios = [0, 5.2, 9.5, 14.5, 20, 30];
    if (this.speed > ratios[this.gear] * 1.0 && this.gear < 5) this.gear++;
    else if (this.gear > 1 && this.speed < ratios[this.gear - 1] * 0.82) this.gear--;
    const gLo = ratios[this.gear - 1] * 0.55, gHi = ratios[this.gear];
    const rpm = clamp(0.16 + 0.8 * clamp((v - gLo) / (gHi - gLo)) + thr * 0.06 + (contacts === 0 ? thr * 0.3 : 0), 0.12, 1);
    p.rpm = damp(p.rpm, thr > 0 || v > 1 ? rpm : IDLE_RPM, 10, dt);
    for (let i = 0; i < 3; i++) {
      const s = this.wheels[i];
      p.wheels[i].contact = s.contact;
      p.wheels[i].travel = damp(p.wheels[i].travel, clamp(s.compress, -DROOP, MAX_COMPRESS), 30, dt);
      const spinV = i > 0 && hand ? 0 : this.speed + (i > 0 && s.slip > 0.2 && thr > 0.5 ? 4 : 0);
      p.wheels[i].spin += (spinV / WHEELS[i].r) * dt;
    }
  }

  /**
   * Wedged between a wall and a lamp post, no amount of power helps. Every pose on the way in did fit, so holding reverse
   * takes the motocar back through them: forward a little if it had already reversed, then out the way it came. Walls and
   * poles do not count meanwhile, or a mirror's width off the old track would wedge it again. A track that dropped off
   * something ends there. Whatever stops it after a good stretch in reverse, or a second time, is simply in the way.
   */
  private unjam(dt: number, thr: number, reversing: boolean, insists: boolean, planar: number) {
    const { pos, trail } = this;
    const still = planar < 0.35;
    this.jam = still && (thr > 0.5 || reversing) ? this.jam + dt : 0;
    this.wedged = still && insists ? this.wedged + dt : 0;
    if (this.escape <= 0) {
      this.backed = thr > 0.1 && this.speed > 0.3 ? 0 : this.backed + Math.max(0, -this.speed) * dt;
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(pos.x - last.x, pos.z - last.z) > CRUMB) {
        trail.push({ x: pos.x, y: pos.y, z: pos.z, h: this.heading });
        if (trail.length > CRUMBS) trail.shift();
      }
      if (this.wedged < 0.5 || this.backed > 2) return;
      this.setEscape(4);
      this.jammed.copy(pos);
    }
    this.escape -= dt;
    let to = trail[trail.length - 1];
    while (to && Math.hypot(to.x - pos.x, to.z - pos.z) < 0.1 && Math.abs(angleDiff(this.heading, to.h)) < 0.05) {
      trail.pop();
      to = trail[trail.length - 1];
    }
    const done = !to || Math.abs(to.y - pos.y) > 0.3 || this.escape <= 0 || this.wedged > 1 || pos.distanceTo(this.jammed) > 2.2;
    if (done) this.backed = Infinity;
    if (done || !insists) return this.setEscape(0);
    const dx = to.x - pos.x, dz = to.z - pos.z, d = Math.hypot(dx, dz), v = Math.min(1.8, d * 12) / (d || 1);
    this.body.setLinvel({ x: dx * v, y: this.vel.y, z: dz * v }, true);
    this.body.setAngvel({ x: vAng.x * 0.6, y: clamp(angleDiff(this.heading, to.h) * 8, -1.8, 1.8), z: vAng.z * 0.6 }, true);
  }

  private setEscape(seconds: number) {
    this.escape = seconds;
    const filter = 0xffff ^ GROUP.CARGO ^ (seconds > 0 ? GROUP.STATIC : 0);
    for (let i = 0; i < this.body.numColliders(); i++) this.body.collider(i).setCollisionGroups(groups(this.group, filter));
  }

  /** Reads the solved state back and measures what the cargo just felt. */
  after() {
    this.sync();
    if (this.skipAccel > 0) {
      this.skipAccel--;
      this.lastVel.copy(this.vel);
      this.gLocal.set(0, 0, 0);
      return;
    }
    v1.copy(this.vel).sub(this.lastVel).divideScalar(STEP).applyQuaternion(q1.copy(this.quat).invert());
    this.lastVel.copy(this.vel);
    this.gLocal.lerp(v1, 0.45);
  }
}
