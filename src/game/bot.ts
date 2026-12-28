/** Drives the motocar along a GPS route. Used by automated tests and by the attract mode behind the title screen. */
import type { Route } from '../world/layout';
import { angleDiff, clamp } from '../core/math';
import type { DriveInput, MotocarSim } from '../vehicle/sim';

export class RouteBot {
  private i = 0;
  private stuck = 0;
  private back = 0;
  private backingOut = false;
  private entrance?: { x: number; z: number };
  done = false;

  constructor(public route: Route, private o: { cruise?: number; lane?: number; stopRadius?: number } = {}) {
    const i = route.points.findIndex((p, i, pts) => i > 0 && p.driveIn && !pts[i - 1].driveIn);
    if (i > 0) this.entrance = route.points[i - 1];
  }

  drive(sim: MotocarSim, dt: number): DriveInput {
    const pts = this.route.points;
    const px = sim.pos.x, pz = sim.pos.z;
    const end = pts[pts.length - 1];
    const left = Math.hypot(end.x - px, end.z - pz);
    // The last curb waypoint may be behind the vehicle after backing out or making a tight turn.
    if (left < 4.4 && (this.o.stopRadius ?? 2) >= 0) this.i = pts.length - 2;
    // Reverse out of a dead-end bay before turning. At a T, leave room for the turning circle.
    if (this.i === 0 && pts[0].driveIn && pts.length > 2) {
      const a = pts[0], b = pts[1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
      const reverse = Math.atan2(-dx, -dz);
      if (l > 1 && Math.abs(angleDiff(sim.heading, reverse)) < 1) this.backingOut = true;
      if (this.backingOut) {
        const left = ((b.x - px) * dx + (b.z - pz) * dz) / l;
        if (left > (b.driveIn ? -1.4 : 2.5)) {
          const steer = -angleDiff(sim.heading, reverse) * 2.4;
          return { steer: clamp(steer, -1, 1), throttle: 0, brake: 0.65, handbrake: false, boost: false };
        }
        this.i++;
      }
    }
    // Advance to the closest upcoming segment.
    while (this.i < pts.length - 2) {
      const a = pts[this.i], b = pts[this.i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const t = ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1);
      const turn = pts[this.i + 2].driveIn && !b.driveIn;
      if (t > 1 || Math.hypot(b.x - px, b.z - pz) < (turn ? 4.5 : 2.5)) this.i++;
      else break;
    }
    const driveway = !!(pts[this.i].driveIn || pts[this.i + 1].driveIn);
    const lane = driveway ? 0 : this.o.lane ?? 1.8;
    const look = driveway ? 3.5 : 5 + Math.abs(sim.speed) * 0.55;
    const target = this.ahead(px, pz, look, lane);
    const far = this.ahead(px, pz, look + 6 + Math.abs(sim.speed) * 1.1, lane);
    const want = Math.atan2(target.x - px, target.z - pz);
    const err = angleDiff(sim.heading, want);
    const bend = Math.abs(angleDiff(want, Math.atan2(far.x - target.x, far.z - target.z)));
    const last = this.i >= pts.length - 2;
    let speed = clamp((this.o.cruise ?? 14) * (1 - bend * 0.62) * (1 - Math.abs(err) * 0.5), 4, 40);
    if (driveway) speed = Math.min(speed, 5);
    else if (this.entrance) speed = Math.min(speed, Math.sqrt(16 + 12 * Math.max(0, Math.hypot(this.entrance.x - px, this.entrance.z - pz) - 6)));
    if (last) speed = Math.min(speed, Math.max(0, left - (this.o.stopRadius ?? 2)) * 0.75 + (left > 3 ? 1.4 : 0));
    this.done = last && left < (this.o.stopRadius ?? 2) + 2 && Math.abs(sim.speed) < 1.2;

    this.stuck = Math.abs(sim.speed) < 0.7 && !this.done && !(last && left < 5) ? this.stuck + dt : 0;
    if (this.stuck > 1.4) { this.back = 1.3; this.stuck = 0; }
    if (this.back > 0) {
      this.back -= dt;
      return { steer: clamp(-err * 2, -1, 1), throttle: 0, brake: 1, handbrake: false, boost: false };
    }
    const dv = speed - sim.speed;
    return { steer: clamp(err * 2.4, -1, 1), throttle: clamp(dv * 0.7), brake: dv < -1.2 ? clamp(-dv * 0.25) : 0, handbrake: false, boost: false };
  }

  private ahead(px: number, pz: number, dist: number, lane: number) {
    const pts = this.route.points;
    let k = this.i, x = px, z = pz, d = dist;
    let dx = 0, dz = 1;
    while (k < pts.length - 1) {
      const b = pts[k + 1];
      const l = Math.hypot(b.x - x, b.z - z);
      dx = b.x - pts[k].x;
      dz = b.z - pts[k].z;
      if (l >= d) {
        x += ((b.x - x) * d) / l;
        z += ((b.z - z) * d) / l;
        break;
      }
      d -= l;
      x = b.x;
      z = b.z;
      k++;
    }
    const n = Math.hypot(dx, dz) || 1;
    return { x: x - (dz / n) * lane, z: z + (dx / n) * lane };
  }
}
