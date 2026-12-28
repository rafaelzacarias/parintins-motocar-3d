import { clamp } from '../core/math';
import { GROUP, groups, type Physics, RAPIER, STEP } from '../physics/physics';
import type { MotocarSim } from '../vehicle/sim';
import { MOTOCAR } from '../vehicle/spec';

interface Road {
  x: number; z: number; dx: number; dz: number;
  heading: number; lane: number; min: number; max: number;
}

/** A vehicle projected onto the road: bumper gap, lateral position, clearance and velocities. */
interface Car {
  gap: number; side: number; width: number; speed: number; drift: number;
}

const VIEW = new RAPIER.Cuboid(8, 3, 26);
const REAR = new RAPIER.Cuboid(MOTOCAR.halfW + 0.3, 0.55, 2.5);
const MASK = groups(GROUP.RIVAL, GROUP.TRAFFIC | GROUP.STATIC | GROUP.PLAYER);

/** Choose a clear strip of road, retaining the passing side until the back wheels are clear. */
export class Passing {
  pinned = false;
  private cars: Car[] = [];
  private lane = -1.9;
  private scanIn = 0;
  private speed = Infinity;
  private honk = false;

  constructor(private physics: Physics) {}

  clearBehind(sim: MotocarSim) {
    const { pos, heading } = sim;
    const center = { x: pos.x - 4 * Math.sin(heading), y: pos.y + 0.9, z: pos.z - 4 * Math.cos(heading) };
    return !this.physics.world.intersectionWithShape(center, sim.quat, REAR, undefined, MASK, undefined, sim.body);
  }

  plan(sim: MotocarSim, road: Road, cruise: number) {
    this.scanIn -= STEP;
    if (this.scanIn > 0) return { lane: this.lane, speed: this.speed, honk: false };
    this.scanIn = 0.08;
    this.cars.length = 0;
    this.honk = false;
    this.pinned = false;
    const { dx, dz } = road, p = sim.pos;
    const here = (p.z - road.z) * dx - (p.x - road.x) * dz;
    const center = { x: p.x + dx * 18, y: p.y + 0.8, z: p.z + dz * 18 };
    const rot = { x: 0, y: Math.sin(road.heading / 2), z: 0, w: Math.cos(road.heading / 2) };
    let playerSeen = false;
    this.physics.world.intersectionsWithShape(center, rot, VIEW, (collider) => {
      const { tag } = this.physics.infoOf(collider);
      const player = tag === 'player';
      if (player && playerSeen) return true;
      playerSeen ||= player;
      const body = collider.parent();
      const pos = player && body ? body.translation() : collider.translation();
      const q = player && body ? body.rotation() : collider.rotation();
      const h = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y));
      const extent = player ? null : collider.halfExtents();
      const hw = extent?.x ?? MOTOCAR.halfW, hl = extent?.z ?? MOTOCAR.halfL;
      const c = Math.cos(h - road.heading), s = Math.abs(Math.sin(h - road.heading));
      const half = hl * Math.abs(c) + hw * s + MOTOCAR.halfL;
      const along = (pos.x - p.x) * dx + (pos.z - p.z) * dz;
      if (along < -half - 0.25) return true;
      const side = (pos.z - road.z) * dx - (pos.x - road.x) * dz;
      const vel = body?.linvel();
      const speed = vel ? vel.x * dx + vel.z * dz : 0;
      const width = hw * Math.abs(c) + hl * s + MOTOCAR.halfW + 0.48;
      if (along > 0 && along - half < 2 && Math.abs(side - here) < width && speed < 1) this.pinned = true;
      if (tag === 'traffic' && c > 0.65 && along > 0 && along < 25 && Math.abs(side - here) < width && speed < cruise - 1) this.honk = true;
      this.cars.push({ gap: along - half, side, width, speed, drift: vel ? vel.z * dx - vel.x * dz : 0 });
      return true;
    }, undefined, MASK, undefined, sim.body, (collider) => {
      const { tag } = this.physics.infoOf(collider);
      return tag === 'traffic' || tag === 'parked' || tag === 'player';
    });

    let best = -Infinity;
    let lane = road.lane;
    const consider = (target: number) => {
      let safe = cruise;
      for (const car of this.cars) {
        const { gap, side, width, speed, drift } = car;
        const catchUp = Math.max(1, sim.speed - speed);
        const crossing = side + drift * clamp(gap / catchUp, 0, 2);
        const offset = Math.min(Math.abs(target - side), Math.abs(target - crossing));
        if (offset >= width && (target - side) * (target - crossing) > 0) {
          // Even an open lane is no use if we cannot steer into it before reaching the bumper.
          if (gap <= 0 && (here - side) * (target - side) < 0) safe = 0;
          else if (Math.abs(here - side) < width && gap > 0) {
            const change = Math.sqrt(2 * Math.abs(target - here) / 8);
            safe = Math.min(safe, Math.max(0, speed) + gap / Math.max(0.35, change));
          }
          continue;
        }
        if (speed < -1 && gap < (cruise - speed) * 2) safe = 0;
        // Leave a turning circle when waiting behind a queue, or he cannot pull out once the lane clears.
        else safe = Math.min(safe, Math.sqrt(Math.max(0, speed) ** 2 + 10 * Math.max(0, gap - 7.5)));
      }
      const score = safe - Math.abs(target - road.lane) * 0.52 - Math.abs(target - this.lane) * 0.32;
      if (score > best) {
        best = score;
        lane = target;
        this.speed = safe;
      }
    };
    consider(road.lane);
    for (let x = road.min; x <= road.max; x += 0.5) consider(x);
    this.lane = lane;
    return { lane, speed: this.speed, honk: this.honk };
  }
}
