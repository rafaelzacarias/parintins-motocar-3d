/**
 * What rides in the bed. Aboard items live in bed space as damped springs pushed around by the accelerations the
 * motocar feels; when the straps cannot hold them they become real rigid bodies on the road until someone picks them up.
 */
import * as THREE from 'three';
import type { Surface } from '../core/contracts';
import { Emitter } from '../core/events';
import { clamp } from '../core/math';
import { GROUP, type Physics, RAPIER, groups } from '../physics/physics';
import { CARGO, type CargoKind, type CargoSpec } from './contracts';
import type { MotocarSim } from './sim';
import { MOTOCAR } from './spec';

export interface BayItem {
  id: number;
  kind: CargoKind;
  seed: number;
  obj: THREE.Object3D;
  /** Rest position in bed space, and the height it is on its way down to when what it stood on has gone. */
  home: THREE.Vector3;
  rest: number;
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
  /** Radians rolled since the road last heard of it. */
  turned: number;
}

export interface BayEvents {
  drop: { item: BayItem; pos: THREE.Vector3 };
  catch: { item: BayItem };
  lost: { item: BayItem; pos: THREE.Vector3 };
  hurt: { item: BayItem; amount: number };
  broken: { item: BayItem; pos: THREE.Vector3 };
  /** Came back down in the bed after a hop, at this many m/s. */
  knock: { item: BayItem; speed: number };
  /** Half a turn along the road; `pos` is where it touches the ground. */
  roll: { item: BayItem; pos: THREE.Vector3; speed: number; surface: Surface };
}

const fragility = (k: CargoKind) => CARGO[k].fragile ?? 0.6;
const partsOf = (k: CargoKind): NonNullable<CargoSpec['parts']> => {
  const { size: [w, h, d], parts } = CARGO[k];
  return parts ?? [[-w / 2, w / 2, -d / 2, d / 2, h]];
};

const tmp = new THREE.Vector3();
const axis = new THREE.Vector3();
const spin = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const RECOVER_R = 3.7;
/** Seconds on the road before something can be picked up. What rolls gets a head start, or slamming on the brakes would be enough to catch it. */
const GRAB_AFTER = 0.9, HEAD_START = 2.2;
/** Sideways acceleration (m/s^2) that straps with a `hold` of 1 can take indefinitely. */
const HOLD_G = 8.6;
export const LOOSE_SECONDS = 32;
/** What the road takes from something that rolls: m/s^2 at any speed. Its damping sees to the rest. */
const ROLL_DRAG = 0.2;

/** The level axis that something rolling towards (x, z) turns about; of its two ends, the one closer to `like`. */
function across(x: number, z: number, like: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 {
  to.set(z, 0, -x).normalize();
  return to.dot(like) < 0 ? to.negate() : to;
}

export class CargoBay {
  items: BayItem[] = [];
  /** What the ropes are over: they are thrown once the last of a load has landed, and let go of whatever leaves. */
  tied: readonly BayItem[] = [];
  readonly events = new Emitter<BayEvents>();
  private nextId = 1;

  constructor(private physics: Physics, private bed: THREE.Object3D, private world: THREE.Object3D, private make: (k: CargoKind, seed: number) => THREE.Object3D) {}

  get aboard() {
    return this.items.filter((i) => i.state === 'aboard' || i.state === 'transit');
  }
  get loose() {
    return this.items.filter((i) => i.state === 'loose');
  }
  /** Something round that got away and has not stopped yet. */
  get runaway(): BayItem | undefined {
    return this.items.find((i) => i.state === 'loose' && CARGO[i.kind].rolls && Math.hypot(i.body!.linvel().x, i.body!.linvel().z) > 0.8);
  }
  /** Mean condition of everything that has not been delivered; lost items count as zero. */
  get integrity() {
    return this.items.length ? this.items.reduce((s, i) => s + (i.state === 'gone' ? 0 : i.integrity), 0) / this.items.length : 1;
  }

  /** Adds an item flying in from a world position, `delay` seconds from now. */
  load(kind: CargoKind, from: THREE.Vector3, seed: number, fixed = false, delay = 0): BayItem {
    const home = this.findSpot(kind);
    const item: BayItem = {
      id: this.nextId++, kind, seed, obj: new THREE.Object3D(), home, rest: home.y, off: new THREE.Vector3(), vel: new THREE.Vector3(), integrity: 1, state: 'transit',
      fixed, body: null, age: -delay, strain: 0, luck: 0.8 + ((seed * 0.6180339) % 1) * 0.45, from: from.clone(), turned: 0,
    };
    this.items.push(item);
    if (!delay) this.unveil(item);
    return item;
  }

  /** Models are built one by one, as each takes off: a whole house at once would freeze a phone. */
  private unveil(i: BayItem) {
    i.obj = this.make(i.kind, i.seed);
    i.obj.position.copy(i.from);
    this.world.add(i.obj);
  }

  /** Height of whatever `kind` would stand on at (x, z), and how much of it, 0..1, would really be standing on that. */
  private support(kind: CargoKind, x: number, z: number, under: readonly BayItem[]): { y: number; firm: number } {
    const [w, , d] = CARGO[kind].size;
    let y = 0, area = w * d;
    for (const o of under) for (const [x0, x1, z0, z1, h] of partsOf(o.kind)) {
      const lx = Math.min(x + w / 2, o.home.x + x1) - Math.max(x - w / 2, o.home.x + x0), lz = Math.min(z + d / 2, o.home.z + z1) - Math.max(z - d / 2, o.home.z + z0), top = o.rest + h;
      if (lx < 0.015 || lz < 0.015 || top < y - 0.03) continue;
      if (top > y + 0.03) area = 0;
      y = Math.max(y, top);
      area += lx * lz;
    }
    return { y, firm: Math.min(1, area / (w * d)) };
  }

  /** Lowest free spot in the bed, front to back, where it does not hang over the edge of what it stands on. */
  private findSpot(kind: CargoKind): THREE.Vector3 {
    const { size: [w, , d], aside } = CARGO[kind];
    const W = MOTOCAR.bed.w, L = MOTOCAR.bed.l, under = this.aboard;
    const best = new THREE.Vector3(0, 0, 0);
    let cost = Infinity;
    const xr = Math.max(0, (W - w) / 2), zr = Math.max(0, (L - d) / 2);
    const nx = xr > 0.02 ? 8 : 0, nz = zr > 0.02 ? 10 : 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = nx ? -xr + (2 * xr * i) / nx : 0;
      const z = nz ? zr - (2 * zr * j) / nz : 0;
      const { y, firm } = this.support(kind, x, z, under);
      const c = y * 10 + (1 - firm) ** 2 * 12 + (zr - z) * 0.5 + Math.abs(x) * (aside ? -0.06 : 0.06);
      if (c < cost - 1e-4) {
        cost = c;
        best.set(x, y, z);
      }
    }
    return best;
  }

  /** Whatever stood on something that is no longer there comes down. */
  private settle(pile: readonly BayItem[]) {
    const up = [...pile].sort((a, b) => a.rest - b.rest);
    up.forEach((i, n) => (i.rest = Math.min(i.rest, this.support(i.kind, i.home.x, i.home.z, up.slice(0, n)).y)));
  }

  /** Updates the vehicle's payload after any change. */
  private weigh(sim: MotocarSim, extraMass: number, extraY: number) {
    let m = extraMass, my = extraMass * extraY;
    for (const i of this.items) {
      if (i.state !== 'aboard') continue;
      const c = CARGO[i.kind];
      m += c.mass;
      my += c.mass * (MOTOCAR.bed.floorY + i.rest + c.size[1] / 2);
    }
    sim.setCargo(m, m > 0 ? my / m : 0.9);
  }
  private weightKey = '';

  /** Removes up to n items (top first) for delivery; they fly to a world position. `home` and `rest` still say how to stack them, now without the others. */
  take(n: number, kind?: CargoKind): BayItem[] {
    const list = this.items.filter((i) => i.state === 'aboard' && (!kind || i.kind === kind)).sort((a, b) => b.home.y - a.home.y || a.home.z - b.home.z).slice(0, n);
    for (const i of list) {
      this.items.splice(this.items.indexOf(i), 1);
      i.obj.getWorldPosition(i.from);
    }
    this.settle(this.aboard);
    this.settle(list);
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
      this.hurt(i, hit * 0.05 * fragility(i.kind));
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
    const { hold, tight } = sim.tune;
    const k = 95 * tight;
    const lat = Math.hypot(g.x, g.z);
    for (const i of this.items) {
      const waiting = i.age < 0;
      i.age += dt;
      i.home.y = Math.max(i.rest, i.home.y - 3 * dt);
      if (i.state === 'transit') {
        if (waiting && i.age >= 0) this.unveil(i);
        if (i.age > 0.42) {
          i.state = 'aboard';
          i.age = 0;
          this.bed.add(i.obj);
          // It may fall off again before the next frame is drawn.
          i.obj.position.copy(i.home);
          i.vel.set(0, -0.6, 0);
          i.off.set(0, 0.04, 0);
        }
        continue;
      }
      if (i.state === 'aboard') {
        const ax = -clamp(g.x, -32, 32), az = -clamp(g.z, -32, 32);
        const ay = -clamp(g.y, -40, 60) - 9.81;
        // Speed bumps throw things up long before the suspension has moved the chassis.
        if (sim.jolt > 0 && i.off.y < 0.02) i.vel.y = Math.max(i.vel.y, Math.min(2.6, sim.jolt * 1.45 * i.luck * (0.45 + 0.55 * sim.tune.shock)) / tight ** 0.45);
        i.vel.x += (ax - k * i.off.x - 6.5 * i.vel.x) * dt;
        i.vel.z += (az - k * i.off.z - 6.5 * i.vel.z) * dt;
        i.vel.y += (ay - (i.off.y > 0 ? 26 * tight * i.off.y : 0) - 0.8 * i.vel.y) * dt;
        i.off.addScaledVector(i.vel, dt);
        if (i.off.y < 0) {
          i.off.y = 0;
          if (i.vel.y < -0.35) this.events.emit('knock', { item: i, speed: -i.vel.y });
          if (i.vel.y < -0.8) this.hurt(i, (-i.vel.y - 0.8) * 0.045 * sim.tune.shock * fragility(i.kind));
          i.vel.y *= -0.22;
        }
        i.off.x = clamp(i.off.x, -0.2, 0.2);
        i.off.z = clamp(i.off.z, -0.2, 0.2);
        const load = (lat * i.luck) / (HOLD_G * hold);
        const lift = Math.max(0, i.off.y - 0.045) * 24;
        i.strain = Math.max(0, i.strain + (Math.max(0, load - 1) * 2.3 + (lift * i.luck) / hold - 0.35) * dt);
        // Open baskets and bowls slosh over well before they fall.
        if (load > 0.95 && CARGO[i.kind].spills) this.hurt(i, (load - 0.95) * 0.3 * dt);
        if (i.strain > 1) {
          i.strain = 0.35;
          if (i.fixed) this.hurt(i, 0.09 * fragility(i.kind) / hold);
          else this.eject(i, sim);
        }
      } else if (i.state === 'loose' && i.body) {
        const t = i.body.translation();
        const d = Math.hypot(t.x - sim.pos.x, t.z - sim.pos.z);
        if (i.age > (CARGO[i.kind].rolls ? HEAD_START : GRAB_AFTER) && d < RECOVER_R && Math.abs(t.y - sim.pos.y) < 2.5) {
          this.recover(i);
        } else if (i.age > LOOSE_SECONDS || t.y < -0.5) {
          this.events.emit('lost', { item: i, pos: new THREE.Vector3(t.x, t.y, t.z) });
          this.discard(i);
        } else if (CARGO[i.kind].rolls && !i.body.isSleeping()) this.roll(i, i.body, dt);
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
    i.rest = i.home.y;
    i.state = 'transit';
    i.age = 0;
    i.strain = 0;
    this.events.emit('catch', { item: i });
  }

  /**
   * Keeps something round on its belly and across its path, whatever it bounced off, so that the road turns it instead of
   * scraping it to a halt. It dies down on the flat and keeps going where the street slopes.
   */
  private roll(i: BayItem, b: RAPIER.RigidBody, dt: number) {
    const v = b.linvel(), p = b.translation(), speed = Math.hypot(v.x, v.z);
    const road = speed > 0.001 && this.physics.raycast(p.x, p.y, p.z, 0, -1, 0, CARGO[i.kind].size[1] / 2 + 0.05, b, GROUP.TERRAIN | GROUP.STATIC);
    if (!road) return;
    const w = b.angvel(), r = b.rotation(), k = Math.max(0, 1 - (ROLL_DRAG * dt) / speed);
    axis.copy(UP).applyQuaternion(tmpQ.set(r.x, r.y, r.z, r.w));
    spin.set(w.x, w.y, w.z);
    const turn = spin.dot(axis);
    if (speed > 0.3) {
      // Whatever does not turn it about its own axis tips it over: only as much of that as brings it back across.
      spin.addScaledVector(axis, -turn).lerp(tmp.crossVectors(axis, across(v.x, v.z, axis, tmp)).multiplyScalar(6), 1 - Math.exp(-9 * dt)).addScaledVector(axis, turn);
    }
    b.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, false);
    b.setAngvel(spin.addScaledVector(axis, turn * (k - 1)), false);
    i.turned += Math.abs(turn) * dt;
    if (i.turned < Math.PI) return;
    i.turned = 0;
    this.events.emit('roll', { item: i, pos: new THREE.Vector3(p.x, p.y - CARGO[i.kind].size[0] / 2, p.z), speed, surface: road.info.surface });
  }

  private eject(i: BayItem, sim: MotocarSim) {
    i.obj.getWorldPosition(tmp);
    i.obj.getWorldQuaternion(tmpQ);
    this.world.add(i.obj);
    i.obj.position.copy(tmp);
    i.obj.quaternion.copy(tmpQ);
    const c = CARGO[i.kind];
    const out = tmp.clone().set(i.off.x || 0.1, 0, i.off.z * 0.6).normalize().applyQuaternion(sim.quat);
    const p = i.obj.position, vx = sim.vel.x * 0.82 + out.x * 2.4, vz = sim.vel.z * 0.82 + out.z * 2.4;
    spin.set(out.z * 5, 1.5 * Math.sign(out.x || 1), -out.x * 5);
    if (c.rolls) {
      // Over the rail sideways, already leaning the way it will lie.
      spin.crossVectors(UP, across(vx, vz, out, axis));
      tmpQ.premultiply(new THREE.Quaternion().setFromAxisAngle(spin, 0.35));
      spin.multiplyScalar(2.2);
    }
    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x + out.x * 0.45, p.y + c.size[1] / 2 + 0.25, p.z + out.z * 0.45)
        .setRotation({ x: tmpQ.x, y: tmpQ.y, z: tmpQ.z, w: tmpQ.w })
        .setLinvel(vx, sim.vel.y * 0.4 + 2.6, vz)
        .setAngvel(spin)
        .setAngularDamping(c.rolls ? 0.3 : 0.9).setLinearDamping(c.rolls ? 0.2 : 0.25).setCcdEnabled(true),
    );
    const [w, h, l] = c.size;
    const d = (c.shape === 'cyl' ? RAPIER.ColliderDesc.cylinder(h / 2, w / 2) : RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2))
      .setMass(c.mass).setFriction(0.55).setRestitution(0.28).setCollisionGroups(groups(GROUP.CARGO, 0xffff ^ GROUP.PLAYER));
    this.physics.register(this.physics.world.createCollider(d, body), { surface: 'metal', tag: 'cargo', owner: i });
    i.body = body;
    i.state = 'loose';
    i.age = i.turned = 0;
    this.settle(this.aboard);
    this.hurt(i, c.smash ?? 0.12 * fragility(i.kind));
    this.events.emit('drop', { item: i, pos: p.clone() });
  }

  /** Visual sync, once per rendered frame. */
  render() {
    const landing = this.items.some((i) => i.state === 'transit');
    this.tied = this.items.filter((i) => i.state === 'aboard' && (!landing || this.tied.includes(i)));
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
        i.obj.position.y += p.y + this.physics.dip(p.x, p.z);
        i.obj.position.z += p.z;
      }
    }
  }
}
