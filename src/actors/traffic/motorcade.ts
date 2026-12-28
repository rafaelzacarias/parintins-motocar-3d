import type { Team } from '../../core/contracts';
import { clamp, dampAngle, headingOf, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import type { Layout, RoutePoint } from '../../world/layout';
import { HATCHBACK, KINDS, MOTOCAR_NPC, MOTORBIKE, PICKUP } from './kinds';
import { bit, makeLook, PART } from './looks';

const ORDER = [PICKUP, MOTORBIKE, HATCHBACK, MOTORBIKE, MOTOCAR_NPC];
const GAP = 6.5;

/** A distance-sampled trail keeps the back of the procession from cutting across corners. */
export class Motorcade {
  readonly cars;
  private readonly trail: (RoutePoint & { s: number })[];
  private progress = 0;
  lag = 0;
  regrouping = false;

  constructor(private layout: Layout, start: RoutePoint, team: Team, seed: number) {
    const rng = new Rng(seed);
    this.trail = [{ x: start.x, z: start.z, s: 0 }];
    this.cars = ORDER.map((type, i) => {
      const look = makeLook(type, start.x, rng);
      look.paint = type === MOTOCAR_NPC ? (team === 'garantido' ? 0x125bc4 : 0xd7141a) : i % 2 ? 0xffbd14 : 0xfff9e6;
      look.shirt = i % 2 ? 0xffffff : 0xffc21c;
      look.mask = bit(PART.driver) | (type === PICKUP ? bit(PART.x3) : bit(PART.headA));
      return { type, look, x: start.x, y: 0, z: start.z, heading: 0, visible: false, spin: 0, speed: 0 };
    });
  }

  step(dt: number, leader: RoutePoint) {
    const trail = this.trail;
    let last = trail[trail.length - 1];
    if (Math.hypot(leader.x - last.x, leader.z - last.z) > 10) {
      // After a respawn, rebuild the missing stretch along roads, not across houses.
      for (const p of this.layout.route(last.x, last.z, leader.x, leader.z).points) {
        const gap = Math.hypot(p.x - last.x, p.z - last.z);
        if (gap < 0.5) continue;
        last = { ...p, s: last.s + gap };
        trail.push(last);
      }
      this.progress = Math.max(this.progress, last.s - 10);
    }
    const d = Math.hypot(leader.x - last.x, leader.z - last.z);
    if (d >= 0.5) trail.push({ x: leader.x, z: leader.z, s: last.s + d });
    const distance = last.s + d;
    const travel = Math.min(dt * 7.5, Math.max(0, distance - this.progress));
    this.progress += travel;
    this.lag = Math.max(0, distance - this.progress);
    if (this.lag > 12) this.regrouping = true;
    else if (this.lag < 3) this.regrouping = false;
    let j = trail.length - 1;
    for (const [i, car] of this.cars.entries()) {
      const s = this.progress - 9 - GAP * i;
      if (s < 0) break;
      while (j > 1 && trail[j - 1].s > s) j--;
      const a = trail[j - 1], b = trail[j], t = clamp((s - a.s) / (b.s - a.s));
      car.x = lerp(a.x, b.x, t);
      car.z = lerp(a.z, b.z, t);
      car.y = this.layout.groundAt(car.x, car.z).y;
      const heading = headingOf(b.x - a.x, b.z - a.z);
      car.heading = car.visible ? dampAngle(car.heading, heading, 12, dt) : heading;
      car.visible = true;
      car.speed = travel / dt;
      car.spin += travel / KINDS[car.type].wheelR;
    }
    if (this.cars[this.cars.length - 1].visible && j > 1) trail.splice(0, j - 1);
  }
}
