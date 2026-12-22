/**
 * What rides in the bed. Aboard items live in bed space as damped springs pushed around by the accelerations the
 * motocar feels; when the straps cannot hold them they become real rigid bodies on the road until someone picks them up.
 */
import * as THREE from 'three';
import { Emitter } from '../core/events';
import { clamp } from '../core/math';
import { GROUP, type Physics, RAPIER, groups } from '../physics/physics';
import { CARGO, type CargoKind } from './contracts';
import type { MotocarSim } from './sim';
import { MOTOCAR } from './spec';

export interface BayItem {
  id: number;
  kind: CargoKind;
  obj: THREE.Object3D;
  /** Rest position in bed space. */
  home: THREE.Vector3;
  off: THREE.Vector3;
  vel: THREE.Vector3;
  /** 0 destroyed .. 1 perfect */
  integrity: number;
  state: 'transit' | 'aboard' | 'loose' | 'gone';
  /** Never leaves the bed: festival pieces take damage instead. */
  fixed: boolean;
  body: RAPIER.RigidBody | null;
  age: number;
  strain: number;
  /** Per-item luck, so the same corner does not drop everything at once. */
  luck: number;
  from: THREE.Vector3;
}

export interface BayEvents {
  drop: { item: BayItem; pos: THREE.Vector3 };
  catch: { item: BayItem };
  lost: { item: BayItem; pos: THREE.Vector3 };
  hurt: { item: BayItem; amount: number };
  broken: { item: BayItem; pos: THREE.Vector3 };
}

const FRAGILITY: Partial<Record<CargoKind, number>> = {
  botijao: 0.55, galao: 0.6, caixaPeixe: 0.7, pirarucu: 0.35, acai: 1, gelo: 0.9, farinha: 0.45, remedio: 0.8, geladeira: 0.9, tv: 1.5, sofa: 0.4,
  colchao: 0.15, alegoriaOnca: 1.1, alegoriaArara: 1.1, alegoriaCobra: 1.1, boiGarantido: 0.6, boiCaprichoso: 0.6,
};

const tmp = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const RECOVER_R = 3.7;
/** Sideways acceleration (m/s^2) an old rope can hold indefinitely. */
const HOLD_G = 8.6;
export const LOOSE_SECONDS = 32;

export class CargoBay {
  items: BayItem[] = [];
  readonly events = new Emitter<BayEvents>();
  private nextId = 1;

  constructor(private physics: Physics, private bed: THREE.Object3D, private world: THREE.Object3D, private make: (k: CargoKind, seed: number) => THREE.Object3D) {}

  get aboard() {
    return this.items.filter((i) => i.state === 'aboard' || i.state === 'transit');
  }
  get loose() {
    return this.items.filter((i) => i.state === 'loose');
  }
  /** Mean condition of everything that has not been delivered; lost items count as zero. */
  get integrity() {
    return this.items.length ? this.items.reduce((s, i) => s + (i.state === 'gone' ? 0 : i.integrity), 0) / this.items.length : 1;
  }

  /** Adds an item flying in from a world position. */
  load(kind: CargoKind, from: THREE.Vector3, seed: number, fixed = false, delay = 0): BayItem {
    const obj = this.make(kind, seed);
    const item: BayItem = {
      id: this.nextId++, kind, obj, home: this.findSpot(kind), off: new THREE.Vector3(), vel: new THREE.Vector3(), integrity: 1, state: 'transit',
      fixed, body: null, age: -delay, strain: 0, luck: 0.8 + ((seed * 0.6180339) % 1) * 0.45, from: from.clone(),
    };
    this.world.add(obj);
    obj.position.copy(from);
    this.items.push(item);
    return item;
  }

  /** Lowest free spot in the bed, front to back. */
  private findSpot(kind: CargoKind): THREE.Vector3 {
    const [w, , d] = CARGO[kind].size;
    const W = MOTOCAR.bed.w, L = MOTOCAR.bed.l;
    const best = new THREE.Vector3(0, 0, 0);
    let cost = Infinity;
    const xr = Math.max(0, (W - w) / 2), zr = Math.max(0, (L - d) / 2);
    const nx = xr > 0.02 ? 8 : 0, nz = zr > 0.02 ? 10 : 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = nx ? -xr + (2 * xr * i) / nx : 0;
      const z = nz ? zr - (2 * zr * j) / nz : 0;
      let y = 0;
      for (const o of this.items) {
        if (o.state === 'gone' || o.state === 'loose') continue;
        const [ow, oh, od] = CARGO[o.kind].size;
        if (Math.abs(o.home.x - x) < (ow + w) / 2 - 0.015 && Math.abs(o.home.z - z) < (od + d) / 2 - 0.015) y = Math.max(y, o.home.y + oh);
      }
      const c = y * 10 + (zr - z) * 0.5 + Math.abs(x) * 0.06;
      if (c < cost - 1e-4) {
        cost = c;
        best.set(x, y, z);
      }
    }
    return best;
  }

  /** Updates the vehicle's payload after any change. */
  private weigh(sim: MotocarSim, extraMass: number, extraY: number) {
    let m = extraMass, my = extraMass * extraY;
    for (const i of this.items) {
      if (i.state !== 'aboard') continue;
      const c = CARGO[i.kind];
      m += c.mass;
      my += c.mass * (MOTOCAR.bed.floorY + i.home.y + c.size[1] / 2);
    }
    sim.setCargo(m, m > 0 ? my / m : 0.9);
  }
  private weightKey = '';

  /** Removes up to n items (top first) for delivery; they fly to a world position. */
  take(n: number, kind?: CargoKind): BayItem[] {
    const list = this.items.filter((i) => i.state === 'aboard' && (!kind || i.kind === kind)).sort((a, b) => b.home.y - a.home.y || a.home.z - b.home.z).slice(0, n);
    for (const i of list) {
      this.items.splice(this.items.indexOf(i), 1);
      i.obj.getWorldPosition(i.from);
    }
    return list;
  }

  clear() {
    for (const i of this.items) {
      i.obj.removeFromParent();
      if (i.body) this.physics.removeBody(i.body);
    }
    this.items = [];
    this.weightKey = '';
  }

  /** Sudden shock (crash, hard landing) in m/s. */
  shock(speed: number, sim: MotocarSim) {
    const hit = Math.max(0, speed - 1.6) * sim.tune.shock;
    if (hit <= 0) return;
    for (const i of this.items) {
      if (i.state !== 'aboard') continue;
      this.hurt(i, hit * 0.05 * (FRAGILITY[i.kind] ?? 0.6));
      i.strain += (hit * 0.13 * i.luck) / sim.tune.hold;
    }
  }

  private hurt(i: BayItem, amount: number) {
    if (amount < 1e-5 || i.integrity <= 0) return;
    i.integrity = Math.max(0, i.integrity - amount);
    this.events.emit('hurt', { item: i, amount });
    if (i.integrity === 0) this.events.emit('broken', { item: i, pos: i.obj.getWorldPosition(new THREE.Vector3()) });
  }

  /** Fixed step, after the vehicle has been solved. `paxMass` is the weight of seated passengers. */
  step(dt: number, sim: MotocarSim, paxMass = 0) {
    const key = `${this.items.map((i) => (i.state === 'aboard' ? i.id : 0)).join()}|${paxMass}`;
    if (key !== this.weightKey) {
      this.weightKey = key;
      this.weigh(sim, paxMass, 1.15);
    }
    const g = sim.gLocal;
    const hold = sim.tune.hold;
    const k = 95 * hold;
    const lat = Math.hypot(g.x, g.z);
    for (const i of this.items) {
      i.age += dt;
      if (i.state === 'transit') {
        if (i.age > 0.42) {
          i.state = 'aboard';
          i.age = 0;
          this.bed.add(i.obj);
          i.vel.set(0, -0.6, 0);
          i.off.set(0, 0.04, 0);
        }
        continue;
      }
      if (i.state === 'aboard') {
        const ax = -clamp(g.x, -32, 32), az = -clamp(g.z, -32, 32);
        const ay = -clamp(g.y, -40, 60) - 9.81;
        // Speed bumps throw things up long before the suspension has moved the chassis.
        if (sim.jolt > 0 && i.off.y < 0.02) i.vel.y = Math.max(i.vel.y, Math.min(2.6, sim.jolt * 1.45 * i.luck * (0.45 + 0.55 * sim.tune.shock)) / hold ** 0.45);
        i.vel.x += (ax - k * i.off.x - 6.5 * i.vel.x) * dt;
        i.vel.z += (az - k * i.off.z - 6.5 * i.vel.z) * dt;
        i.vel.y += (ay - (i.off.y > 0 ? 26 * hold * i.off.y : 0) - 0.8 * i.vel.y) * dt;
        i.off.addScaledVector(i.vel, dt);
        if (i.off.y < 0) {
          i.off.y = 0;
          if (i.vel.y < -0.8) this.hurt(i, (-i.vel.y - 0.8) * 0.045 * sim.tune.shock * (FRAGILITY[i.kind] ?? 0.6));
          i.vel.y *= -0.22;
        }
        i.off.x = clamp(i.off.x, -0.2, 0.2);
        i.off.z = clamp(i.off.z, -0.2, 0.2);
        const load = (lat * i.luck) / (HOLD_G * hold);
        const lift = Math.max(0, i.off.y - 0.045) * 24;
        i.strain = Math.max(0, i.strain + (Math.max(0, load - 1) * 2.3 + (lift * i.luck) / hold - 0.35) * dt);
        // Open baskets slosh over well before they fall.
        if (i.kind === 'acai' && load > 0.95) this.hurt(i, (load - 0.95) * 0.3 * dt);
        if (i.strain > 1) {
          i.strain = 0.35;
          if (i.fixed) this.hurt(i, 0.09 * (FRAGILITY[i.kind] ?? 1) / hold);
          else this.eject(i, sim);
        }
      } else if (i.state === 'loose' && i.body) {
        const t = i.body.translation();
        const d = Math.hypot(t.x - sim.pos.x, t.z - sim.pos.z);
        if (i.age > 0.9 && d < RECOVER_R && Math.abs(t.y - sim.pos.y) < 2.5) {
          this.recover(i);
        } else if (i.age > LOOSE_SECONDS || t.y < -0.5) {
          this.events.emit('lost', { item: i, pos: new THREE.Vector3(t.x, t.y, t.z) });
          this.discard(i);
        }
      }
    }
  }

  private discard(i: BayItem) {
    if (i.body) this.physics.removeBody(i.body);
    i.body = null;
    i.state = 'gone';
    i.integrity = 0;
    i.obj.removeFromParent();
  }

  private recover(i: BayItem) {
    i.obj.getWorldPosition(i.from);
    if (i.body) this.physics.removeBody(i.body);
    i.body = null;
    i.home = this.findSpot(i.kind);
    i.state = 'transit';
    i.age = 0;
    i.strain = 0;
    this.events.emit('catch', { item: i });
  }

  private eject(i: BayItem, sim: MotocarSim) {
    i.obj.getWorldPosition(tmp);
    i.obj.getWorldQuaternion(tmpQ);
    this.world.add(i.obj);
    i.obj.position.copy(tmp);
    i.obj.quaternion.copy(tmpQ);
    const c = CARGO[i.kind];
    const out = tmp.clone().set(i.off.x || 0.1, 0, i.off.z * 0.6).normalize().applyQuaternion(sim.quat);
    const p = i.obj.position;
    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x + out.x * 0.45, p.y + c.size[1] / 2 + 0.25, p.z + out.z * 0.45)
        .setRotation({ x: tmpQ.x, y: tmpQ.y, z: tmpQ.z, w: tmpQ.w })
        .setLinvel(sim.vel.x * 0.82 + out.x * 2.4, sim.vel.y * 0.4 + 2.6, sim.vel.z * 0.82 + out.z * 2.4)
        .setAngvel({ x: out.z * 5, y: 1.5 * Math.sign(out.x || 1), z: -out.x * 5 })
        .setAngularDamping(0.9).setLinearDamping(0.25).setCcdEnabled(true),
    );
    const d = (c.shape === 'cyl' ? RAPIER.ColliderDesc.cylinder(c.size[1] / 2, c.size[0] / 2) : RAPIER.ColliderDesc.cuboid(c.size[0] / 2, c.size[1] / 2, c.size[2] / 2))
      .setMass(c.mass).setFriction(0.55).setRestitution(0.28).setCollisionGroups(groups(GROUP.CARGO, 0xffff ^ GROUP.PLAYER));
    this.physics.register(this.physics.world.createCollider(d, body), { surface: 'metal', tag: 'cargo', owner: i });
    i.body = body;
    i.state = 'loose';
    i.age = 0;
    this.hurt(i, 0.12 * (FRAGILITY[i.kind] ?? 0.6));
    this.events.emit('drop', { item: i, pos: p.clone() });
  }

  /** Visual sync, once per rendered frame. */
  render() {
    for (const i of this.items) {
      if (i.state === 'aboard') {
        i.obj.position.copy(i.home).add(i.off);
        i.obj.rotation.set(-i.off.z * 1.1 + i.off.y * 0.4, 0, i.off.x * 1.1);
      } else if (i.state === 'transit') {
        const t = clamp(i.age / 0.42);
        this.bed.updateWorldMatrix(true, false);
        tmp.copy(i.home).applyMatrix4(this.bed.matrixWorld);
        i.obj.visible = i.age >= 0;
        i.obj.position.lerpVectors(i.from, tmp, t);
        i.obj.position.y += Math.sin(t * Math.PI) * 1.1;
        this.bed.getWorldQuaternion(tmpQ);
        i.obj.quaternion.slerp(tmpQ, t * t);
      } else if (i.state === 'loose' && i.body) {
        const p = i.body.translation(), r = i.body.rotation();
        i.obj.quaternion.set(r.x, r.y, r.z, r.w);
        // Bodies are centred, models stand on their base.
        i.obj.position.set(0, -CARGO[i.kind].size[1] / 2, 0).applyQuaternion(i.obj.quaternion);
        i.obj.position.x += p.x;
        i.obj.position.y += p.y;
        i.obj.position.z += p.z;
      }
    }
  }
}
