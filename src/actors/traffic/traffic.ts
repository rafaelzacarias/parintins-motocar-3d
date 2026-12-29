/** City traffic around the player: population, physics bodies, crashes, near misses. */
import * as THREE from 'three';
import type { FrameCtx, Quality, TrafficKind, TrafficSource } from '../../core/contracts';
import { Emitter } from '../../core/events';
import { angleDiff, clamp, damp, smoothstep, wrapAngle } from '../../core/math';
import { Rng } from '../../core/rng';
import { GROUP, groups, RAPIER, type Physics, STEP } from '../../physics/physics';
import { MOTOCAR } from '../../vehicle/spec';
import { ENSAIO_END, pointInPoly, type Layout, type Place } from '../../world/layout';
import { Drivers } from './drivers';
import { axis, clearance, separation } from './geom2d';
import { HATCHBACK, KINDS, MAX_VEHICLES, MINIBUS, MOTORBIKE, POPULATION, TRICYCLE } from './kinds';
import { bit, makeLook, PART } from './looks';
import type { Motorcade } from './motorcade';
import { Network, sample, type Pose, type Spot } from './network';
import { TrafficView } from './view';
import { BRACED, type Bystander, DRIVE, KNOCKED, RECOVER, Vehicle } from './vehicle';

interface Racer {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  heading: number;
  honking: boolean;
}

export interface PlayerProbe extends Racer {
  rival?: Racer;
  /** Horn strength 0..1 */
  hornPower: number;
}

export interface TrafficEvents {
  nearMiss: { kind: TrafficKind; pos: THREE.Vector3; dist: number; speed: number };
  hit: { kind: TrafficKind; pos: THREE.Vector3; force: number };
  honk: { kind: TrafficKind; pos: THREE.Vector3 };
}

const NEAR = 90;
const FAR = 230;
const GONE = 246;
/** Closest distance at which something may appear in plain sight. */
const SIGHT = 168;
/** Closing speed that knocks a vehicle off its lane, m/s. */
const HARD = 2.6;
const NEAR_MISS = 1.1;
const LANE_GROUPS = groups(GROUP.TRAFFIC, GROUP.PLAYER | GROUP.RIVAL | GROUP.PROP | GROUP.CARGO);
const FREE_GROUPS = groups(GROUP.TRAFFIC, 0xffff);
const P_HW = MOTOCAR.halfW;
const P_HL = MOTOCAR.halfL;

export class Traffic {
  readonly group = new THREE.Group();
  readonly events = new Emitter<TrafficEvents>();
  density = 1;
  motorcade: Motorcade | null = null;

  private readonly net: Network;
  private readonly arena: Place;
  private readonly arenaSpots: Spot[];
  private readonly stopEdges: Set<number>;
  private night = 0;
  private readonly rng: Rng;
  private readonly active: Vehicle[] = [];
  private readonly pool: Vehicle[][] = KINDS.map(() => []);
  private readonly count = KINDS.map(() => 0);
  private readonly drivers: Drivers;
  private view: TrafficView | null = null;
  private nextId = 0;
  private time = 0;
  private jamChange: number;
  private lastJamEdge = -1;
  private jamSpots: Spot[] = [];
  private started = false;
  /** Player state of the current step. */
  private px = 0;
  private pz = 0;
  private ph = 0;
  private pvx = 0;
  private pvz = 0;
  private pSpeed = 0;
  private rival?: Racer;
  /** What the viewer sees, for hidden spawning. Falls back to the player's heading without a camera. */
  private eye = { x: 0, z: 0, fx: 0, fz: 1, cos: 0.6, camera: false };
  private vec = { x: 0, y: 0, z: 0 };
  private quat = { x: 0, y: 0, z: 0, w: 1 };
  private pose: Pose = { x: 0, y: 0, z: 0, h: 0, grade: 0, bank: 0 };
  /** Render clock trailing the simulation clock by up to one step. */
  private shown = 0;

  constructor(private layout: Layout, private physics: Physics, private quality: Quality, seed = 77) {
    this.group.name = 'traffic';
    this.net = new Network(layout);
    this.arena = layout.place('bumbodromo');
    this.arenaSpots = this.net.spots.filter((s) => Math.hypot(s.x - this.arena.x, s.z - this.arena.z) < 165);
    const stops = [...layout.places.map((p) => p.stop), ...layout.shops.map((s) => s.lot.stop)];
    this.stopEdges = new Set(stops.map((p) => layout.nearestEdge(p.x, p.z).edge));
    this.rng = new Rng(seed);
    this.jamChange = this.rng.range(5, 12);
    this.drivers = new Drivers(this.net, this.active, this.rng, (v) => this.events.emit('honk', { kind: v.kind, pos: new THREE.Vector3(v.x, v.y + 0.9, v.z) }));
    physics.onContact((c) => {
      const isA = c.a.tag === 'traffic';
      if (isA === (c.b.tag === 'traffic')) return;
      const other = isA ? c.bCollider : c.aCollider;
      const who = other.collisionGroups() >>> 16;
      if (!(who & (GROUP.PLAYER | GROUP.RIVAL))) return;
      const v = (isA ? c.a : c.b).owner as Vehicle;
      if (c.force > v.touch) v.hitByRival = !!(who & GROUP.RIVAL);
      v.touch = Math.max(v.touch, c.force);
    });
    if (typeof document !== 'undefined') this.openView();
  }

  private openView(): TrafficView {
    if (!this.view) {
      this.view = new TrafficView(this.quality);
      this.group.add(this.view.group);
    }
    return this.view;
  }

  list(): readonly TrafficSource[] {
    return this.active;
  }

  clearAround(x: number, z: number, r: number) {
    for (let i = this.active.length - 1; i >= 0; i--) if (Math.hypot(this.active[i].x - x, this.active[i].z - z) < r) this.remove(i);
  }

  step(dt: number, player: PlayerProbe) {
    this.time += dt;
    this.drivers.time = this.time;
    this.drivers.hubX = player.pos.x;
    this.drivers.hubZ = player.pos.z;
    const jumped = !this.started || Math.hypot(player.pos.x - this.px, player.pos.z - this.pz) > 60;
    this.started = true;
    this.px = player.pos.x;
    this.pz = player.pos.z;
    this.ph = player.heading;
    this.pvx = player.vel.x;
    this.pvz = player.vel.z;
    this.pSpeed = Math.hypot(this.pvx, this.pvz);
    this.rival = player.rival;

    for (const v of this.active) {
      v.px = v.x; v.py = v.y; v.pz = v.z;
      v.pqx = v.qx; v.pqy = v.qy; v.pqz = v.qz; v.pqw = v.qw;
    }
    const jam = this.net.segs[this.drivers.jamLane];
    const leftArea = jam && Math.hypot(jam.x[jam.n] - this.px, jam.z[jam.n] - this.pz) > SIGHT;
    if (this.time >= this.jamChange || leftArea || (jam && jam.edge === this.layout.streetEvent?.edge)) this.changeJam();
    this.populate(jumped);
    for (const v of this.active) if (v.touch > 0) this.touched(v);
    if (player.honking) this.heardHorn(player, player.hornPower);
    if (this.rival?.honking) this.heardHorn(this.rival, 1);
    this.collectObstacles(player.pos.y);

    for (const v of this.active) if (v.state <= BRACED) this.drivers.think(v, dt);
    for (const v of this.active) {
      v.t += dt;
      v.missT -= dt;
      if (v.state <= BRACED) {
        this.drivers.advance(v, dt);
        this.drivers.place(v, dt);
        this.returnToRoad(v, dt);
        if (v.state === BRACED && v.t > 0.14) this.setLaneBody(v);
        if (Math.abs(v.x - this.px) < 9 && Math.abs(v.z - this.pz) < 9) this.closeEncounter(v, dt);
        const rival = this.rival;
        if (rival && v.state === DRIVE && Math.abs(v.x - rival.pos.x) < 9 && Math.abs(v.z - rival.pos.z) < 9) {
          this.brace(v, dt, rival.pos.x, rival.pos.z, rival.heading, rival.vel.x, rival.vel.z);
        }
        if (v.state === DRIVE) this.moveBody(v);
      } else if (v.state === KNOCKED) this.tumble(v, dt);
      else this.recover(v, dt);
      if (v.driver.on) this.walk(v.driver, dt);
      if (v.passenger.on) this.walk(v.passenger, dt);
    }
  }

  update(ctx: FrameCtx) {
    const c = ctx.camera;
    const e = c.matrixWorld.elements;
    const l = Math.hypot(e[8], e[10]) || 1;
    const eye = this.eye;
    eye.x = e[12];
    eye.z = e[14];
    eye.fx = -e[8] / l;
    eye.fz = -e[10] / l;
    const half = Math.atan(Math.tan((c.fov * Math.PI) / 360) * c.aspect);
    eye.cos = Math.cos(Math.min(1.5, half + 0.12));
    eye.camera = true;
    this.night = ctx.night;
    this.drivers.rain = ctx.rain;
    this.shown = clamp(this.shown + ctx.dt, this.time - STEP, this.time);
    this.openView().update(ctx, this.active, clamp((this.shown - this.time + STEP) / STEP), this.motorcade);
  }

  // ---------------------------------------------------------------- population

  /** Occasionally hold one busy approach, never a crossing or both sides of a road. */
  private changeJam() {
    if (this.drivers.jamLane >= 0) {
      this.lastJamEdge = this.net.segs[this.drivers.jamLane].edge;
      this.drivers.jamLane = -1;
      this.jamSpots.length = 0;
      this.jamChange = this.time + this.rng.range(14, 28);
      return;
    }

    // Count drivers already here and those about to turn onto the same block.
    const arriving = new Map<number, number>();
    const count = (id: number) => arriving.set(id, (arriving.get(id) ?? 0) + 1);
    for (const v of this.active) {
      if (v.state !== DRIVE) continue;
      const lane = this.net.segs[v.seg];
      if (!lane.conn && v.resv !== v.n1) count(v.seg);
      if (lane.conn || lane.len - v.s < 32) count(lane.conn ? v.n1 : v.n2);
    }
    let best = 0;
    for (const [id, n] of arriving) {
      const lane = this.net.segs[id];
      if (n < 2 || lane.dirt || lane.len < 40 || !this.layout.edges[lane.edge].city) continue;
      if (lane.edge === this.lastJamEdge || lane.edge === this.layout.streetEvent?.edge || this.stopEdges.has(lane.edge)) continue;
      const x = lane.x[lane.n], z = lane.z[lane.n];
      const d = Math.hypot(x - this.px, z - this.pz);
      if (d < 24 || d > 155) continue;
      const score = this.rng.next() * n * (lane.speed > 1 ? 1.5 : 1) * (this.visible(x, z) ? 2 : 1);
      if (score > best) {
        best = score;
        this.drivers.jamLane = id;
      }
    }
    const jam = this.drivers.jamLane;
    if (jam < 0) {
      this.jamChange = this.time + 2;
      return;
    }
    // Feed a few extra drivers in from the block and its approaches, not straight into the queue.
    const feeders = new Set([jam]);
    for (const g of this.net.segs) if (g.conn && g.to === jam && !this.stopEdges.has(this.net.segs[g.from].edge)) feeders.add(g.from);
    this.jamSpots = this.rng.shuffle(this.net.spots.filter((s) => feeders.has(s.seg) && !s.dirt));
    this.jamChange = this.time + this.rng.range(17, 22);
    // Reuse a few distant, unseen drivers instead of increasing traffic across town.
    for (let i = this.active.length - 1, left = 3; i >= 0 && left > 0; i--) {
      const v = this.active[i];
      if (v.state === DRIVE && Math.hypot(v.x - this.px, v.z - this.pz) > SIGHT && !this.visible(v.x, v.z)) {
        this.remove(i);
        left--;
      }
    }
  }

  private populate(fresh: boolean) {
    const event = this.layout.streetEvent;
    const closed = event?.kind === 'rehearsal' ? event.edge : undefined;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const v = this.active[i];
      // Lane followers are kinematic. Retire those caught by a new gate, not drivers already past it.
      if (closed !== undefined) {
        const lane = this.net.segs[v.seg];
        if (lane.edge === closed && v.s < lane.len / 2 + ENSAIO_END + v.spec.hl) {
          this.remove(i);
          continue;
        }
      }
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d > GONE || v.gone || (v.wait > 25 && d > 40 && !this.visible(v.x, v.z))) this.remove(i);
    }
    // The rest of town quiets down just as the streets around the Bumbódromo fill up.
    const rush = this.night * smoothstep(265, 120, Math.hypot(this.px - this.arena.x, this.pz - this.arena.z));
    const density = this.density * (1 - this.drivers.rain * 0.35) * (1 - this.night * 0.35 + rush * 0.7);
    const target = Math.min(MAX_VEHICLES, Math.round(POPULATION[this.quality] * clamp(density, 0, 1.5)));
    if (this.active.length > target) {
      const i = Math.floor(this.rng.next() * this.active.length);
      const v = this.active[i];
      if (Math.hypot(v.x - this.px, v.z - this.pz) > NEAR && !this.visible(v.x, v.z)) this.remove(i);
      return;
    }
    let tries = fresh ? 9000 : 12;
    while (tries-- > 0 && this.active.length < target) if (this.trySpawn(fresh, rush) && !fresh) break;
  }

  private trySpawn(fresh: boolean, rush: number): boolean {
    const feeder = this.jamSpots.pop();
    const local = rush > 0 && this.rng.chance(rush * 0.4);
    const spot = feeder ?? this.rng.pick(local ? this.arenaSpots : this.net.spots);
    if (this.net.segs[spot.seg].edge === this.layout.streetEvent?.edge) return false;
    const d = Math.hypot(spot.x - this.px, spot.z - this.pz);
    if (d < (fresh ? 24 : NEAR) || d > FAR) return false;
    if (this.rival && Math.hypot(spot.x - this.rival.pos.x, spot.z - this.rival.pos.z) < 24) return false;
    if (!feeder && !this.rng.chance(spot.busy)) return false;
    for (const v of this.active) if (Math.abs(v.x - spot.x) < 13 && Math.abs(v.z - spot.z) < 13) return false;
    if (!fresh && d < SIGHT && this.visible(spot.x, spot.z)) return false;

    // Whatever is most under-represented comes next, with a pinch of chance.
    let type = 0, best = -Infinity;
    for (let k = 0; k < KINDS.length; k++) {
      if (spot.dirt && (k === HATCHBACK || k === MINIBUS || k === TRICYCLE)) continue;
      const need = KINDS[k].share * (this.active.length + 1) - this.count[k] + this.rng.next() * 0.8;
      if (need > best) {
        best = need;
        type = k;
      }
    }
    const turn = feeder && this.net.segs[spot.seg].next.find((i) => this.net.segs[i].to === this.drivers.jamLane);
    this.spawn(type, spot.seg, spot.s, turn);
    return true;
  }

  private spawn(type: number, seg: number, s: number, turn?: number) {
    const v = this.pool[type].pop() ?? this.build(type);
    const k = v.spec;
    v.state = DRIVE;
    v.seg = seg;
    v.s = s;
    v.n1 = turn ?? this.drivers.choose(seg);
    v.n2 = this.drivers.choose(v.n1);
    v.cruise = k.speed * this.rng.range(0.86, 1.16);
    v.v = v.cruise * 0.75 * this.net.segs[seg].speed;
    v.home = this.rng.range(k.home[0], k.home[1]);
    v.lat = v.latT = v.home;
    v.acc = v.latV = v.err = v.ex = v.ez = v.wait = v.honkT = v.yieldT = v.panic = v.t = v.touch = v.missT = 0;
    v.lean = v.steer = v.yawRate = v.dive = v.signal = 0;
    v.spin = this.rng.next() * 6;
    v.resv = v.reqT = -1;
    v.denied = v.stalled = v.gone = false;
    v.hitByRival = false;
    v.hitT = -9;
    v.closest = Infinity;
    v.driver.on = v.passenger.on = false;
    this.drivers.place(v, 0);
    v.px = v.x; v.py = v.y; v.pz = v.z;
    v.pqx = v.qx; v.pqy = v.qy; v.pqz = v.qz; v.pqw = v.qw;
    v.look = makeLook(type, v.x, this.rng);
    v.body.setEnabled(true);
    this.setLaneBody(v);
    this.count[type]++;
    this.active.push(v);
  }

  private build(type: number): Vehicle {
    const k = KINDS[type];
    const world = this.physics.world;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(k.hw, k.hh, k.hl)
        .setTranslation(0, k.clear + k.hh, 0)
        .setMass(k.mass)
        .setFriction(0.45)
        .setRestitution(0.12)
        .setCollisionGroups(LANE_GROUPS)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(2500),
      body,
    );
    const v = new Vehicle(this.nextId++, type, k, body, collider);
    this.physics.register(collider, { surface: 'metal', tag: 'traffic', owner: v });
    return v;
  }

  private remove(i: number) {
    const v = this.active[i];
    v.body.setEnabled(false);
    this.count[v.type]--;
    this.pool[v.type].push(v);
    if (v.state === KNOCKED) this.shapeBody(v, v.spec.clear);
    this.active[i] = this.active[this.active.length - 1];
    this.active.pop();
  }

  /** Whether a point on the road is in the field of view and not behind a row of houses. */
  private visible(x: number, z: number): boolean {
    const e = this.eye;
    const ex = e.camera ? e.x : this.px, ez = e.camera ? e.z : this.pz;
    const fx = e.camera ? e.fx : Math.sin(this.ph), fz = e.camera ? e.fz : Math.cos(this.ph);
    const dx = x - ex, dz = z - ez;
    const d = Math.hypot(dx, dz);
    if (d > 8 && dx * fx + dz * fz < e.cos * d) return false;
    for (let i = 1; i < 9; i++) {
      const qx = ex + (dx * i) / 9, qz = ez + (dz * i) / 9;
      const b = this.layout.blockAt(qx, qz);
      if (b && (b.kind === 'houses' || b.kind === 'commerce') && pointInPoly(qx, qz, b.inner)) return false;
    }
    return true;
  }

  // ---------------------------------------------------------------- physics bodies

  private setLaneBody(v: Vehicle) {
    v.state = DRIVE;
    v.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    v.body.enableCcd(false);
    v.collider.setCollisionGroups(LANE_GROUPS);
    v.body.setTranslation(this.at(v.x, v.y, v.z), true);
    v.body.setRotation(this.turned(v), true);
  }

  /** In its lane the box floats above the ground; a wreck needs one that reaches down to the tyres. */
  private shapeBody(v: Vehicle, clear: number) {
    const k = v.spec;
    const half = k.hh + (k.clear - clear) / 2;
    v.collider.setHalfExtents(this.at(k.hw, half, k.hl));
    v.collider.setTranslationWrtParent(this.at(0, clear + half, 0));
  }

  private moveBody(v: Vehicle) {
    v.body.setNextKinematicTranslation(this.at(v.x, v.y, v.z));
    v.body.setNextKinematicRotation(this.turned(v));
  }

  private at(x: number, y: number, z: number) {
    this.vec.x = x;
    this.vec.y = y;
    this.vec.z = z;
    return this.vec;
  }

  private turned(v: Vehicle) {
    const q = this.quat;
    q.x = v.qx;
    q.y = v.qy;
    q.z = v.qz;
    q.w = v.qw;
    return q;
  }

  // ---------------------------------------------------------------- the player

  private collectObstacles(py: number) {
    const d = this.drivers;
    d.obstacleCount = 0;
    if (this.motorcade) for (const v of this.motorcade.cars) if (v.visible) {
      const k = KINDS[v.type];
      d.addObstacle(v.x, v.z, v.heading, k.hw, k.hl, Math.sin(v.heading) * v.speed, Math.cos(v.heading) * v.speed, false, null);
    }
    if (Math.abs(py - this.layout.groundAt(this.px, this.pz).y) < 4) d.addObstacle(this.px, this.pz, this.ph, P_HW, P_HL, this.pvx, this.pvz, true, null);
    const rival = this.rival;
    if (rival) d.addObstacle(rival.pos.x, rival.pos.z, rival.heading, P_HW, P_HL, rival.vel.x, rival.vel.z, true, null);
    for (const v of this.active) {
      if (v.state >= KNOCKED) d.addObstacle(v.x, v.z, v.heading, Math.max(0.5, v.spec.hw), v.spec.hl, 0, 0, false, v);
      if (v.driver.on) d.addObstacle(v.driver.x, v.driver.z, 0, 0.35, 0.35, 0, 0, false, v);
      if (v.passenger.on) d.addObstacle(v.passenger.x, v.passenger.z, 0, 0.35, 0.35, 0, 0, false, v);
    }
  }

  private heardHorn({ pos, heading }: Racer, power: number) {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const range = 13 + 13 * clamp(power);
    for (const v of this.active) {
      if (v.state !== DRIVE) continue;
      const dx = v.x - pos.x, dz = v.z - pos.z;
      const ahead = dx * fx + dz * fz;
      if (ahead > 0 && ahead < range && Math.abs(dx * fz - dz * fx) < 4 && Math.cos(v.heading - heading) > 0.5) v.yieldT = Math.max(v.yieldT, 2 + 1.6 * power);
    }
  }

  /** Both racers can knock a vehicle off its lane. Only the player earns near misses. */
  private brace(v: Vehicle, dt: number, x: number, z: number, h: number, ux: number, uz: number) {
    const k = v.spec, look = dt * 2;
    const vx = Math.sin(v.heading) * v.v, vz = Math.cos(v.heading) * v.v;
    const gap = separation(x + ux * look, z + uz * look, h, P_HW, P_HL, v.x + vx * look, v.z + vz * look, v.heading, k.hw, k.hl);
    const closing = (ux - vx) * axis.x + (uz - vz) * axis.z;
    if (gap >= 0.08 || closing <= HARD) return false;
    v.state = BRACED;
    v.t = 0;
    v.impact = closing;
    v.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    v.body.setGravityScale(0, true);
    v.body.setLinvel(this.at(vx, 0, vz), true);
    v.body.setAngvel(this.at(0, 0, 0), true);
    return true;
  }

  private closeEncounter(v: Vehicle, dt: number) {
    if (v.state === DRIVE && this.brace(v, dt, this.px, this.pz, this.ph, this.pvx, this.pvz)) return;
    if (v.missT > 0) return;
    const k = v.spec;
    const vx = Math.sin(v.heading) * v.v, vz = Math.cos(v.heading) * v.v;
    const c = clearance(this.px, this.pz, this.ph, P_HW, P_HL, v.x, v.z, v.heading, k.hw, k.hl);
    const passing = this.pSpeed > 9 && v.v > 1.5 && Math.hypot(this.pvx - vx, this.pvz - vz) > 3;
    if (!passing) v.closest = Infinity;
    else if (c < NEAR_MISS && c < v.closest) v.closest = c;
    else if (c > v.closest + 0.03) {
      this.events.emit('nearMiss', { kind: v.kind, pos: new THREE.Vector3(v.x, v.y + 0.8, v.z), dist: v.closest, speed: this.pSpeed });
      v.closest = Infinity;
      v.missT = 4;
      v.panic = 0.5;
      if (v.honkT <= 0 && this.rng.chance(0.6)) {
        v.honkT = 3;
        this.events.emit('honk', { kind: v.kind, pos: new THREE.Vector3(v.x, v.y + 0.9, v.z) });
      }
    }
  }

  // ---------------------------------------------------------------- crashes

  private touched(v: Vehicle) {
    const force = v.touch;
    v.touch = 0;
    v.closest = Infinity;
    v.missT = 2;
    const rival = v.hitByRival ? this.rival : undefined;
    const dx = v.x - (rival?.pos.x ?? this.px), dz = v.z - (rival?.pos.z ?? this.pz);
    const l = Math.hypot(dx, dz) || 1;
    const nx = dx / l, nz = dz / l;
    let closing = v.impact;
    if (v.state === DRIVE) closing = ((rival?.vel.x ?? this.pvx) - Math.sin(v.heading) * v.v) * nx + ((rival?.vel.z ?? this.pvz) - Math.cos(v.heading) * v.v) * nz;
    if (v.state === BRACED || (v.state === DRIVE && closing > HARD)) this.knock(v, closing, nx, nz);
    if (!v.hitByRival && this.time - v.hitT > 0.8 && closing > 0.8) {
      v.hitT = this.time;
      this.events.emit('hit', { kind: v.kind, pos: new THREE.Vector3(v.x - nx * v.spec.hw, v.y + 0.6, v.z - nz * v.spec.hw), force });
    }
    v.impact = 0;
  }

  private knock(v: Vehicle, closing: number, nx: number, nz: number) {
    const k = v.spec, b = v.body;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    if (v.state === DRIVE) {
      b.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      b.setLinvel(this.at(fx * v.v + nx * closing * 0.6, 0, fz * v.v + nz * closing * 0.6), true);
    }
    v.state = KNOCKED;
    v.t = 0;
    v.v = 0;
    v.resv = v.reqT = -1;
    v.denied = v.stalled = false;
    b.setGravityScale(1, true);
    b.enableCcd(true);
    b.setLinearDamping(0.25);
    b.setAngularDamping(0.9);
    v.collider.setCollisionGroups(FREE_GROUPS);
    this.shapeBody(v, 0);
    // A little cartoon on top of the real momentum exchange: light things hop, narrow ones fall away from the blow.
    const pop = Math.min(3, 0.5 + closing * 0.15) * (k.riders ? 1 : 0.2);
    b.applyImpulse(this.at(nx * k.mass * closing * 0.1, k.mass * pop, nz * k.mass * closing * 0.1), true);
    const across = nx * fz - nz * fx >= 0 ? 1 : -1;
    const roll = k.lean ? -across * (1.6 + closing * 0.12) : 0;
    const spin = (this.rng.next() - 0.5) * Math.min(5, closing * 0.35) * (k.riders ? 1 : 0.4);
    const w = b.angvel(this.vec);
    b.setAngvel(this.at(w.x + fx * roll, w.y + spin, w.z + fz * roll), true);

    if (!k.riders) return;
    this.jumpOff(v, v.driver, k.seatZ, across, 1.5);
    if (v.type === MOTORBIKE && v.look.mask & bit(PART.passenger)) this.jumpOff(v, v.passenger, k.seatZ - 0.35, across, 2.3);
  }

  /** Riders hop clear of the crash, on the side away from the blow, and land on their feet. */
  private jumpOff(v: Vehicle, b: Bystander, seatZ: number, side: number, far: number) {
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    b.on = true;
    b.x0 = v.x + fx * seatZ;
    b.z0 = v.z + fz * seatZ;
    b.y0 = v.y + v.spec.seatY - 0.85;
    const out = v.spec.hw + far;
    b.x1 = b.x0 + fz * side * out + this.rng.range(-0.4, 0.4);
    b.z1 = b.z0 - fx * side * out + this.rng.range(-0.4, 0.4);
    b.y1 = this.layout.groundAt(b.x1, b.z1).y;
    b.t = 0;
    b.dur = 0.6;
    b.hops = 1;
    b.heading = v.heading;
    this.walk(b, 0);
  }

  private walk(b: Bystander, dt: number) {
    b.t += dt;
    const u = Math.min(1, b.t / b.dur);
    b.x = b.x0 + (b.x1 - b.x0) * u;
    b.z = b.z0 + (b.z1 - b.z0) * u;
    b.y = b.y0 + (b.y1 - b.y0) * u + Math.abs(Math.sin(u * Math.PI * b.hops)) * (b.hops > 1 ? 0.28 : 0.75);
    const face = Math.atan2(this.px - b.x, this.pz - b.z);
    b.heading = wrapAngle(b.heading + angleDiff(b.heading, face) * (1 - Math.exp(-5 * dt)));
  }

  private tumble(v: Vehicle, dt: number) {
    const b = v.body;
    const p = b.translation(this.vec);
    v.x = p.x;
    v.y = p.y + this.physics.dip(p.x, p.z);
    v.z = p.z;
    const q = b.rotation();
    v.qx = q.x;
    v.qy = q.y;
    v.qz = q.z;
    v.qw = q.w;
    v.heading = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    const w = b.linvel(this.vec);
    v.speed = Math.hypot(w.x, w.z);
    v.spin += (v.speed / v.spec.wheelR) * dt * 0.5;
    v.lean = damp(v.lean, 0, 8, dt);
    if (v.t < 5 || (v.speed > 0.6 && v.t < 10)) return;

    const d = Math.hypot(v.x - this.px, v.z - this.pz);
    const seen = d < 30 || this.visible(v.x, v.z);
    const lost = v.y < -0.4 || !this.assignLane(v);
    if (!seen || (lost && v.t > 20)) v.gone = true;
    else if (!lost && (d > 3.2 || v.t > 12)) this.startRecovery(v);
  }

  /** Picks the lane and position to rejoin. False when the road is too far away. */
  private assignLane(v: Vehicle): boolean {
    let best = 12, seg = -1, at = 0;
    for (const g of this.net.segs) {
      if (g.conn || Math.abs(g.x[0] - v.x) + Math.abs(g.z[0] - v.z) > g.len * 1.5 + 20) continue;
      for (let i = 2; i < g.n - 6; i += 2) {
        const cost = Math.hypot(g.x[i] - v.x, g.z[i] - v.z) + 2.5 * (1 - Math.cos(g.h[i] - v.heading));
        if (cost < best) {
          best = cost;
          seg = g.id;
          at = i * g.ds;
        }
      }
    }
    if (seg < 0) return false;
    v.seg = seg;
    v.s = at;
    v.n1 = this.drivers.choose(seg);
    v.n2 = this.drivers.choose(v.n1);
    return true;
  }

  private startRecovery(v: Vehicle) {
    v.state = RECOVER;
    v.t = 0;
    v.wait = 0;
    v.y0 = v.y;
    v.q0x = v.qx;
    v.q0y = v.qy;
    v.q0z = v.qz;
    v.q0w = v.qw;
    v.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    v.collider.setCollisionGroups(LANE_GROUPS);
    this.shapeBody(v, v.spec.clear);
    const p = sample(this.net.segs[v.seg], v.s, this.pose);
    v.lat = v.latT = 0;
    v.latV = 0;
    v.ex = v.x - p.x;
    v.ez = v.z - p.z;
    v.err = angleDiff(p.h, v.heading);
    if (v.driver.on) this.comeBack(v, v.driver, v.spec.seatZ);
    if (v.passenger.on) this.comeBack(v, v.passenger, v.spec.seatZ - 0.35);
  }

  private comeBack(v: Vehicle, b: Bystander, seatZ: number) {
    b.x0 = b.x;
    b.y0 = b.y;
    b.z0 = b.z;
    b.x1 = v.x + Math.sin(v.heading) * seatZ;
    b.z1 = v.z + Math.cos(v.heading) * seatZ;
    b.y1 = this.layout.groundAt(v.x, v.z).y + v.spec.seatY - 0.85;
    const d = Math.hypot(b.x1 - b.x0, b.z1 - b.z0);
    b.t = 0;
    b.dur = clamp(d / 5, 0.6, 2.4);
    b.hops = Math.max(1, Math.round(d / 1.7));
  }

  private recover(v: Vehicle, dt: number) {
    const lift = smoothstep(0, 0.8, v.t);
    // Upright orientation: yaw only.
    const uy = Math.sin(v.heading / 2), uw = Math.cos(v.heading / 2);
    const sign = v.q0y * uy + v.q0w * uw < 0 ? -1 : 1;
    let x = v.q0x * (1 - lift), y = v.q0y * (1 - lift) + sign * uy * lift, z = v.q0z * (1 - lift), w = v.q0w * (1 - lift) + sign * uw * lift;
    const l = Math.hypot(x, y, z, w) || 1;
    x /= l; y /= l; z /= l; w /= l;
    v.qx = x;
    v.qy = y;
    v.qz = z;
    v.qw = w;
    v.y = v.y0 + (this.layout.groundAt(v.x, v.z).y - v.y0) * lift;
    this.moveBody(v);
    const ready = Math.max(1, v.driver.on ? v.driver.dur : 0, v.passenger.on ? v.passenger.dur : 0);
    if (v.t < ready) return;
    v.driver.on = v.passenger.on = false;
    v.v = 0;
    this.setLaneBody(v);
  }

  /** Fades out the distance to the lane left by a crash: the vehicle steers back while it accelerates. */
  private returnToRoad(v: Vehicle, dt: number) {
    const e = Math.hypot(v.ex, v.ez);
    if (e < 0.01) return;
    const rate = Math.min(0.1 + 0.4 * v.v, (0.9 * v.v) / e);
    const f = Math.exp(-rate * dt);
    const mx = Math.sin(v.heading) * v.v + (v.ex * (f - 1)) / dt, mz = Math.cos(v.heading) * v.v + (v.ez * (f - 1)) / dt;
    v.ex *= f;
    v.ez *= f;
    v.x += v.ex;
    v.z += v.ez;
    if (e > 0.6) v.y = this.layout.groundAt(v.x, v.z).y;
    if (v.v > 0.3 && Math.hypot(mx, mz) > 0.3) {
      const steer = clamp(angleDiff(v.heading, Math.atan2(mx, mz)), -1, 1);
      v.heading = wrapAngle(v.heading + steer);
      const half = v.heading / 2;
      v.qx = v.qz = 0;
      v.qy = Math.sin(half);
      v.qw = Math.cos(half);
    }
  }
}
