/** Tonho Trovão: the race opponent. Rides the racing line kinematically with rubber-banded pace. */
import * as THREE from 'three';
import type { Team } from '../core/contracts';
import { angleDiff, clamp, damp, dampAngle, lerp } from '../core/math';
import { GROUP, type Physics, RAPIER, STEP, groups } from '../physics/physics';
import type { MotocarModel, MotocarPose } from '../vehicle/contracts';
import type { DriverLook } from '../vehicle/look';
import { MOTOCAR, WHEELS } from '../vehicle/spec';
import { STOCK } from '../vehicle/tune';
import type { Layout } from '../world/layout';
import { terrainNormal } from '../world/terrain';
import { oppositeTeam, TEAM_INFO } from './data';
import type { Gate } from './jobs';
import type { World } from './ports';

const up = new THREE.Vector3(0, 1, 0);
const nrm = new THREE.Vector3();
const qa = new THREE.Quaternion();

/** Always himself, whatever the player wears. No helmet: it would flatten the quiff. */
const TONHO: DriverLook = { sex: 'm', skin: 'p3', hair: 'curto', dye: 'preto', hat: 'nada', top: 'boi', cloth: 'boi', bottom: 'jeans' };

export class Rival {
  readonly pos = new THREE.Vector3();
  heading = 0;
  speed = 0;
  gate = 1;
  finished = false;
  started = false;
  readonly model: MotocarModel;
  readonly team: Team;
  readonly mapColor: number;
  private body: RAPIER.RigidBody;
  private path: { x: number; z: number; s: number }[] = [];
  private s = 0;
  private lane = -1.9;
  private laneT = 0;
  private stun = 0;
  /** Fraction of the player's top speed; drops after every defeat so nobody gets stuck. */
  private pace: number;
  private pose: MotocarPose = {
    steer: 0, wheels: [{ spin: 0, travel: 0, contact: true }, { spin: 0, travel: 0, contact: true }, { spin: 0, travel: 0, contact: true }],
    speed: 0, throttle: 1, brake: 0, reverse: false, boost: false, headlight: false, lean: 0, airborne: false, damage: 0, dirt: 0.2, horn: false, rpm: 0.5,
  };

  constructor(private physics: Physics, private layout: Layout, private gates: Gate[], make: World['makeMotocar'], team: Team, level: number, losses: number, private parent: THREE.Object3D) {
    this.pace = (0.77 + Math.min(level, 8) * 0.008) * Math.max(0.72, 1 - losses * 0.07);
    this.team = oppositeTeam(team);
    this.mapColor = parseInt(TEAM_INFO[this.team].color.slice(1), 16);
    const t = clamp(Math.floor(level / 2), 1, 3);
    this.model = make({ ...STOCK, team: this.team, engine: t, tires: t, suspension: t, brakes: t, bed: 1, guarana: 2, sound: 1, lights: 1, paint: this.team === 'garantido' ? 'vermelho' : 'azul' }, TONHO, 'TROVÃO');
    parent.add(this.model.root);
    // Densify through every gate so corners are taken on the road.
    let acc = 0;
    for (let i = 0; i < gates.length - 1; i++) {
      const pts = layout.route(gates[i].x, gates[i].z, gates[i + 1].x, gates[i + 1].z).points;
      for (const p of pts) {
        const last = this.path[this.path.length - 1];
        if (last) {
          const d = Math.hypot(p.x - last.x, p.z - last.z);
          if (d < 1.5) continue;
          acc += d;
        }
        this.path.push({ x: p.x, z: p.z, s: acc });
      }
    }
    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const d = RAPIER.ColliderDesc.cuboid(0.7, 0.55, 1.55).setTranslation(0, 0.8, 0).setFriction(0.2).setCollisionGroups(groups(GROUP.TRAFFIC, 0xffff));
    physics.register(physics.world.createCollider(d, this.body), { surface: 'metal', tag: 'rival', owner: this });
    this.place(0);
  }

  private at(s: number) {
    const p = this.path;
    let i = 1;
    while (i < p.length - 1 && p[i].s < s) i++;
    const a = p[i - 1], b = p[i];
    const t = clamp((s - a.s) / (b.s - a.s || 1));
    return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), h: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  private place(dt: number) {
    const a = this.at(this.s), b = this.at(this.s + 6 + this.speed * 0.35);
    const h = Math.atan2(b.x - a.x, b.z - a.z);
    const ox = this.pos.x, oz = this.pos.z;
    this.heading = dt ? dampAngle(this.heading, h, 5.5, dt) : a.h;
    // Round the corner by sampling between the current and look-ahead points.
    const tx = lerp(a.x, (a.x + b.x) / 2, 0.35) - Math.cos(this.heading) * this.lane, tz = lerp(a.z, (a.z + b.z) / 2, 0.35) + Math.sin(this.heading) * this.lane;
    this.pos.x = dt ? damp(ox, tx, 9, dt) : tx;
    this.pos.z = dt ? damp(oz, tz, 9, dt) : tz;
    this.pos.y = this.layout.groundAt(this.pos.x, this.pos.z).y;
    nrm.set(...terrainNormal(this.pos.x, this.pos.z));
    this.model.root.quaternion.setFromUnitVectors(up, nrm).multiply(qa.setFromAxisAngle(up, this.heading));
    this.model.root.position.copy(this.pos);
    const q = this.model.root.quaternion;
    this.body.setNextKinematicTranslation(this.pos);
    this.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }

  /** Knocked by the player: loses momentum for a moment. */
  bump(speed: number) {
    this.stun = Math.max(this.stun, clamp(speed * 0.16, 0.2, 1.4));
  }

  /** Metres along the course. */
  get progress() {
    return this.s;
  }
  get total() {
    return this.path[this.path.length - 1].s;
  }

  /** Projects a world position onto the course near the given gate. */
  progressOf(x: number, z: number, gate: number): number {
    const g = this.gates[Math.min(gate, this.gates.length - 1)];
    let near = this.total;
    for (const p of this.path) if (Math.hypot(p.x - g.x, p.z - g.z) < 9) { near = p.s; break; }
    return near - Math.hypot(g.x - x, g.z - z);
  }

  step(player: { progress: number; top: number }, night: number) {
    const dt = STEP;
    if (this.started && !this.finished) {
      const gap = this.s - player.progress;
      const bend = Math.abs(angleDiff(this.at(this.s + 3).h, this.at(this.s + 15 + this.speed * 0.6).h));
      const band = clamp(1 - gap * 0.0042, 0.8, 1.13);
      this.stun = Math.max(0, this.stun - dt);
      const target = player.top * this.pace * band * (1 - clamp(bend, 0, 1.4) * 0.42) * (this.stun > 0 ? 0.35 : 1);
      this.speed = damp(this.speed, target, target > this.speed ? 0.95 : 3.2, dt);
      this.s += this.speed * dt;
      this.laneT -= dt;
      if (this.laneT < 0) {
        this.laneT = 2 + Math.random() * 3;
        this.lane = 1.1 + Math.random() * 1.4;
      }
      if (this.s >= this.total - 2) this.finished = true;
      const h0 = this.heading;
      this.place(dt);
      const yaw = angleDiff(h0, this.heading) / dt;
      this.pose.steer = damp(this.pose.steer, clamp((yaw * MOTOCAR.wheelbase) / Math.max(4, this.speed), -0.5, 0.5), 8, dt);
      this.pose.lean = damp(this.pose.lean, clamp((yaw * this.speed) / 12, -1, 1), 6, dt);
      this.pose.boost = band > 1.05;
    } else {
      this.speed = damp(this.speed, 0, 2, dt);
      this.place(dt);
    }
    this.pose.speed = this.speed;
    this.pose.rpm = clamp(0.2 + ((this.speed % 9) / 9) * 0.7);
    this.pose.headlight = night > 0.3;
    this.pose.wheels.forEach((w, i) => (w.spin += (this.speed / WHEELS[i].r) * dt));
  }

  render(dt: number, night: number) {
    this.model.update(this.pose, dt, night);
  }

  dispose() {
    this.physics.removeBody(this.body);
    this.parent.remove(this.model.root);
    this.model.dispose();
  }
}
