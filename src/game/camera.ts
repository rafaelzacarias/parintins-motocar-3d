/** Chase, hood and cinematic cameras with spring smoothing, wall avoidance and trauma-based shake. */
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smoothstep, wrapAngle } from '../core/math';
import { GROUP, type Physics } from '../physics/physics';
import type { MotocarSim } from '../vehicle/sim';
import { MOTOCAR } from '../vehicle/spec';
import { terrainHeight } from '../world/terrain';

export type CamMode = 'chase' | 'far' | 'hood';

export interface Shot {
  from: THREE.Vector3;
  to: THREE.Vector3;
  lookFrom: THREE.Vector3;
  lookTo: THREE.Vector3;
  seconds: number;
  fov?: number;
}

const look = new THREE.Vector3();
const want = new THREE.Vector3();
const dir = new THREE.Vector3();
const euler = new THREE.Euler();
const qShake = new THREE.Quaternion();
const ray = new THREE.Ray();
const toRide = new THREE.Matrix4();
const ONE = new THREE.Vector3(1, 1, 1);
const REVERSE_ANGLE = THREE.MathUtils.degToRad(100);

const block = (halfW: number, y0: number, y1: number, z0: number, z1: number) => new THREE.Box3(new THREE.Vector3(-halfW, y0, z0), new THREE.Vector3(halfW, y1, z1));
/** What there is to see of the motocar, roughly and in its own space. */
const BED = block(0.75, 0.35, 1.15, -1.75, -0.02), DRIVER = block(0.45, 0.3, 1.78, -0.02, 0.7), HANDLEBAR = block(0.5, 0, 1.15, 0.55, 0.85);
/** A fingertip is tried in its middle and around its rim. */
const PROBES = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export class CameraRig {
  mode: CamMode = 'chase';
  baseFov = 62;
  shakeEnabled = true;
  /** Extra distance for tall loads so the road stays visible. */
  loadSize = 0;
  private yaw = 0;
  private pitch = 0;
  private orbitX = 0;
  private orbitY = 0;
  private orbitIdle = 9;
  private rearTurn = 0;
  private fullTurn = 0;
  /** On the move, when the view finds its own way back to the road. */
  private rolling = false;
  private dist = 6;
  private trauma = 0;
  private t = 0;
  private fov = 62;
  private lookPos = new THREE.Vector3();
  private shot: Shot | null = null;
  private shotT = 0;
  private orbit: { center: THREE.Vector3; radius: number; height: number; speed: number; a: number; lookY: number; sway: number; fov: number; t: number } | null = null;
  /** Fractions of the screen the subject is pushed to the right (a menu covers the left) and up (it covers the bottom). */
  shift = 0;
  lift = 0;
  private shifted = 0;
  private lifted = 0;
  private blend = 1;
  private fromPos = new THREE.Vector3();
  private fromQuat = new THREE.Quaternion();
  /** Where the motocar was last drawn. */
  private ride = new THREE.Matrix4();

  constructor(private cam: THREE.PerspectiveCamera, private physics: Physics) {}

  shake(amount: number) {
    if (this.shakeEnabled) this.trauma = Math.min(1, this.trauma + amount);
  }

  cycle(): CamMode {
    this.mode = this.mode === 'chase' ? 'far' : this.mode === 'far' ? 'hood' : 'chase';
    this.ease();
    return this.mode;
  }

  /** Starts a smooth transition from wherever the camera is now. */
  ease(seconds = 0.9) {
    this.fromPos.copy(this.cam.position);
    this.fromQuat.copy(this.cam.quaternion);
    this.blend = 0;
    this.blendRate = 1 / seconds;
  }
  private blendRate = 1;

  play(shot: Shot | null) {
    this.shot = shot;
    this.shotT = 0;
    if (shot) this.orbit = null;
  }
  get shotDone() {
    return !this.shot || this.shotT >= this.shot.seconds;
  }

  /** Circles a point; with `sway` it swings that many radians either side of `start` instead. Dragging always adds to it. */
  orbitAround(center: THREE.Vector3 | null, radius = 7, height = 2.4, speed = 0.25, start = 0, lookY = 1, sway = 0, fov = 48) {
    this.orbit = center ? { center: center.clone(), radius, height, speed, a: start, lookY, sway, fov, t: 0 } : null;
    if (center) this.shot = null;
  }

  get cinematic() {
    return !!(this.shot || this.orbit);
  }

  /** Jumps behind the vehicle without interpolation. */
  snap(sim: MotocarSim) {
    this.shift = this.lift = 0;
    this.yaw = sim.heading;
    this.shot = null;
    this.orbit = null;
    this.blend = 1;
    this.orbitX = this.orbitY = 0;
    this.rearTurn = this.fullTurn = 0;
    this.lookPos.copy(sim.pos);
    this.dist = 6;
  }

  /** Looking around with mouse, finger or stick. Once let go the view returns to the road, by the shortest way. */
  private swing(dt: number, lookX: number, lookY: number, held: boolean, v: number) {
    if (held || Math.abs(lookX) + Math.abs(lookY) > 0.0005) this.orbitIdle = 0;
    else this.orbitIdle += dt;
    this.orbitX = wrapAngle(this.orbitX - lookX);
    this.orbitY = clamp(this.orbitY + lookY, -0.35, 0.8);
    this.rolling = v > 2;
    if (this.orbitIdle > 1.4 && this.rolling) {
      this.orbitX = damp(this.orbitX, 0, 2.6, dt);
      this.orbitY = damp(this.orbitY, 0, 2.6, dt);
    }
  }

  /**
   * Whether the motocar shows at a point of the screen, which runs from -1 to 1 both ways, or up to `r` half screen heights
   * away from it. `load`: how far above the bed floor whatever stands there reaches, metres.
   */
  shows(x: number, y: number, r = 0, load = 0): boolean {
    const { cam } = this;
    BED.max.y = MOTOCAR.bed.floorY + Math.max(0.5, load);
    toRide.copy(this.ride).invert();
    return PROBES.some(([i, j]) => {
      ray.origin.setFromMatrixPosition(cam.matrixWorld);
      ray.direction.set(x + (i * r) / cam.aspect, y + j * r, 0.5).unproject(cam).sub(ray.origin).normalize();
      ray.applyMatrix4(toRide);
      // Nobody sees what the lens is inside of: from the hood camera that is the driver.
      return [BED, DRIVER, HANDLEBAR].some((b) => !b.containsPoint(ray.origin) && ray.intersectsBox(b));
    });
  }

  /** Parked, the view stays where it was left. From the saddle that can be where the handlebar is out of the picture. */
  get away() {
    return this.mode === 'hood' && !this.rolling && (Math.abs(this.orbitX) > 0.7 || this.orbitY < -0.05);
  }

  update(dt: number, pos: THREE.Vector3, quat: THREE.Quaternion, sim: MotocarSim, lookX: number, lookY: number, lookBack: boolean, held = false) {
    const cam = this.cam;
    this.ride.compose(pos, quat, ONE);
    this.t += dt;
    const v = Math.abs(sim.speed);
    let fov = this.baseFov;

    // Turn along an arc rather than blending two camera positions through the vehicle.
    const backing = !sim.locked && sim.pose.reverse && sim.speed <= 0.1;
    const manual = !this.cinematic && lookBack;
    const rear = manual || (!this.cinematic && backing);
    this.rearTurn = clamp(this.rearTurn + (rear ? dt : -dt) / 0.6);
    this.fullTurn = clamp(this.fullTurn + (manual ? dt : -dt) / 0.6);
    const back = smoothstep(0, 1, this.rearTurn);
    const full = smoothstep(0, 1, this.fullTurn);
    const angle = REVERSE_ANGLE * back + (Math.PI - REVERSE_ANGLE) * full;

    if (this.shot) {
      const s = this.shot;
      this.shotT += dt;
      const k = smoothstep(0, 1, this.shotT / s.seconds);
      const l = clamp(this.shotT / s.seconds);
      cam.position.lerpVectors(s.from, s.to, lerp(l, k, 0.6));
      look.lerpVectors(s.lookFrom, s.lookTo, lerp(l, k, 0.6));
      cam.position.y = Math.max(cam.position.y, terrainHeight(cam.position.x, cam.position.z) + 0.6);
      cam.up.set(0, 1, 0);
      cam.lookAt(look);
      fov = s.fov ?? 50;
    } else if (this.orbit) {
      const o = this.orbit;
      o.t += dt;
      o.a += (o.sway ? 0 : o.speed * dt) - lookX;
      o.height = clamp(o.height + lookY * 4, 0.3, o.radius * 0.9);
      const a = o.a + (o.sway ? Math.sin(o.t * o.speed) * o.sway : 0);
      cam.position.set(o.center.x + Math.sin(a) * o.radius, o.center.y + o.height, o.center.z + Math.cos(a) * o.radius);
      look.copy(o.center);
      look.y += o.lookY;
      cam.up.set(0, 1, 0);
      cam.lookAt(look);
      fov = o.fov;
    } else if (this.mode === 'hood') {
      this.swing(dt, lookX, lookY, held, v);
      cam.position.set(0, 1.42, 0.05).applyQuaternion(quat).add(pos);
      const a = this.orbitX + angle + sim.pose.steer * 0.18 * (1 - back);
      look.set(Math.sin(a) * 9, 1.2 - Math.sin(this.orbitY) * 9, Math.cos(a) * 9).applyQuaternion(quat).add(pos);
      cam.up.set(0, 1, 0).applyQuaternion(quat).lerp(want.set(0, 1, 0), 0.5).normalize();
      cam.lookAt(look);
      fov += 8 + v * 0.5;
    } else {
      this.swing(dt, lookX, lookY, held, v);
      // Follow where we are going more than where the nose points: drifts read beautifully.
      const travel = v > 4 && sim.speed > 0 ? Math.atan2(sim.vel.x, sim.vel.z) : sim.heading;
      const aim = dampAngle(sim.heading, travel, 1, sim.drifting ? 0.9 : 0.3);
      this.yaw = dampAngle(this.yaw, aim, sim.drifting ? 3.4 : 5.2, dt);
      const yaw = this.yaw + this.orbitX + angle;
      const far = this.mode === 'far' ? 1.55 : 1;
      const base = (5.5 + v * 0.055 + this.loadSize * 1.6) * far;
      const height = (2.15 + this.loadSize * 0.7) * (this.mode === 'far' ? 1.5 : 1);
      this.pitch = damp(this.pitch, clamp(-sim.vel.y * 0.02, -0.16, 0.2), 4, dt);

      this.lookPos.x = damp(this.lookPos.x, pos.x, 26, dt);
      this.lookPos.z = damp(this.lookPos.z, pos.z, 26, dt);
      this.lookPos.y = damp(this.lookPos.y, pos.y, sim.pose.airborne ? 7 : 12, dt);
      const ahead = (1.6 + v * 0.05) * (1 - back) - 1.2 * full;
      look.set(this.lookPos.x + Math.sin(this.yaw) * ahead, this.lookPos.y + 1.25, this.lookPos.z + Math.cos(this.yaw) * ahead);

      const elev = 0.17 + this.pitch + this.orbitY;
      dir.set(-Math.sin(yaw) * Math.cos(elev), Math.sin(elev), -Math.cos(yaw) * Math.cos(elev));
      want.set(this.lookPos.x, this.lookPos.y + height * 0.62, this.lookPos.z);
      // A fat probe when slow keeps trunks and poles out of the shot; a thin one at speed ignores what flies past.
      const reach = this.physics.sweep(want.x, want.y, want.z, dir.x, dir.y, dir.z, base + 0.3, v < 9 ? 0.36 : 0.1, GROUP.STATIC);
      const free = reach < base + 0.3 ? Math.max(1.7, reach - 0.12) : base;
      this.dist = free < this.dist ? damp(this.dist, free, 22, dt) : damp(this.dist, free, 3, dt);
      cam.position.copy(want).addScaledVector(dir, this.dist);
      // Backed against a wall: climb and look down over the roof instead of ending up inside it.
      const close = smoothstep(4.4, 2, this.dist);
      cam.position.y = Math.max(cam.position.y + height * 0.22 + close * 2, terrainHeight(cam.position.x, cam.position.z) + 0.55);
      cam.up.set(0, 1, 0);
      cam.lookAt(look);
      fov += v * 0.42 + (sim.boosting ? 9 : 0);
    }

    this.fov = damp(this.fov, Math.min(fov, 104), this.cinematic ? 20 : 5, dt);
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt * this.blendRate);
      const k = smoothstep(0, 1, this.blend);
      cam.position.lerpVectors(this.fromPos, want.copy(cam.position), k);
      cam.quaternion.slerpQuaternions(this.fromQuat, qShake.copy(cam.quaternion), k);
    }
    if (this.trauma > 0.001) {
      this.trauma = Math.max(0, this.trauma - dt * 1.5);
      const s = this.trauma * this.trauma;
      const n = (f: number, o: number) => Math.sin(this.t * f + o) * Math.sin(this.t * f * 0.63 + o * 2.1);
      cam.quaternion.multiply(qShake.setFromEuler(euler.set(n(47, 1) * 0.05 * s, n(41, 4) * 0.05 * s, n(53, 9) * 0.07 * s)));
    }
    const shift = damp(this.shifted, this.shift, 5, dt), lift = damp(this.lifted, this.lift, 5, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01 || Math.abs(shift - this.shifted) + Math.abs(lift - this.lifted) > 1e-4) {
      cam.fov = this.fov;
      this.shifted = shift;
      this.lifted = lift;
      if (Math.abs(shift) + Math.abs(lift) > 0.002) cam.setViewOffset(1000 * cam.aspect, 1000, -shift * 1000 * cam.aspect, lift * 1000, 1000 * cam.aspect, 1000);
      else cam.clearViewOffset();
      cam.updateProjectionMatrix();
    }
  }
}
