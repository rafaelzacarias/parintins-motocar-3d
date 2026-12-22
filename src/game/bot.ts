/** Drives the motocar along a GPS route. Used by automated tests and by the attract mode behind the title screen. */
import type { Route } from '../world/layout';
import { angleDiff, clamp } from '../core/math';
import type { DriveInput, MotocarSim } from '../vehicle/sim';

export class RouteBot {
  private i = 0;
  private stuck = 0;
  private back = 0;
  done = false;

  constructor(public route: Route, private o: { cruise?: number; lane?: number; stopRadius?: number } = {}) {}

  drive(sim: MotocarSim, dt: number): DriveInput {
    const pts = this.route.points;
    const lane = this.o.lane ?? 1.8;
    const px = sim.pos.x, pz = sim.pos.z;
    // Advance to the closest upcoming segment.
    while (this.i < pts.length - 2) {
      const a = pts[this.i], b = pts[this.i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const t = ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1);
      if (t > 1 || Math.hypot(b.x - px, b.z - pz) < 2.5) this.i++;
      else break;
    }
    const look = 5 + Math.abs(sim.speed) * 0.55;
    const target = this.ahead(px, pz, look, lane);
    const far = this.ahead(px, pz, look + 6 + Math.abs(sim.speed) * 1.1, lane);
    const want = Math.atan2(target.x - px, target.z - pz);
    const err = angleDiff(sim.heading, want);
    const bend = Math.abs(angleDiff(want, Math.atan2(far.x - target.x, far.z - target.z)));
    const end = pts[pts.length - 1];
    const left = Math.hypot(end.x - px, end.z - pz);
    const last = this.i >= pts.length - 2;
    let speed = clamp((this.o.cruise ?? 14) * (1 - bend * 0.62) * (1 - Math.abs(err) * 0.5), 4, 40);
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
