/** Passengers: boarding, sitting in the bed, reacting to the ride and walking away happy (or not). */
import * as THREE from 'three';
import type { PeopleSystem, PersonHandle, PersonLook } from '../core/contracts';
import { clamp, damp, dampAngle, headingOf } from '../core/math';
import type { MotocarModel } from '../vehicle/contracts';
import type { MotocarSim } from '../vehicle/sim';

type State = 'wait' | 'board' | 'ride' | 'leave' | 'photo';

interface Rider {
  h: PersonHandle;
  state: State;
  seat: number;
  t: number;
  tx: number;
  tz: number;
  m: THREE.Matrix4;
}

const m1 = new THREE.Matrix4();

export type MoodReason = 'thrill' | 'crash' | 'slow' | 'rough';

export class Cabin {
  riders: Rider[] = [];
  /** 0 furious .. 1 delighted */
  mood = 0.7;
  /** Tourists hate g-forces, fans pay for them. */
  calm = false;
  /** Those who got off have something to say first: they stay until it is said. */
  linger = false;
  onReact: (r: MoodReason) => void = () => {};
  private slow = 0;
  private cd = 0;
  private leavers: Rider[] = [];

  constructor(private people: PeopleSystem, private model: MotocarModel, private groundY: (x: number, z: number) => number) {}

  get aboard() {
    return this.riders.filter((r) => r.state === 'ride').length;
  }
  get boarding() {
    return this.riders.some((r) => r.state === 'board' || r.state === 'photo');
  }
  get mass() {
    return this.aboard * 62;
  }
  /** Whoever speaks for the party, even after getting off. */
  get lead(): PersonHandle | null {
    return (this.riders[0] ?? this.leavers[0])?.h ?? null;
  }

  /** People waiting on the sidewalk around a point. */
  wait(looks: PersonLook[], x: number, z: number, face: number) {
    this.clear();
    looks.forEach((look, i) => {
      const h = this.people.spawn(look);
      const a = (i - (looks.length - 1) / 2) * 0.75;
      h.pos.set(x + Math.cos(face) * a, 0, z - Math.sin(face) * a + (i % 2) * 0.35);
      h.pos.y = this.groundY(h.pos.x, h.pos.z);
      h.heading = face;
      h.anim = i % 2 ? 'idle' : 'wave';
      this.riders.push({ h, state: 'wait', seat: i, t: 0, tx: 0, tz: 0, m: new THREE.Matrix4() });
    });
    this.mood = 0.7;
    this.slow = 0;
  }

  board() {
    for (const r of this.riders) if (r.state === 'wait') { r.state = 'board'; r.t = 0; }
  }

  /** Everyone hops off, takes a picture and climbs back. */
  photo(x: number, z: number) {
    for (const r of this.riders) {
      if (r.state !== 'ride') continue;
      this.send(r, x, z);
      r.state = 'photo';
      r.t = 0;
    }
  }

  /** Off to a spot around a point, from the seat or from wherever they are. */
  private send(r: Rider, x: number, z: number) {
    if (r.state === 'ride') {
      r.h.matrix = null;
      r.h.pos.setFromMatrixPosition(r.m);
      r.h.pos.y = this.groundY(r.h.pos.x, r.h.pos.z);
    }
    const a = r.seat * 1.7;
    r.tx = x + Math.cos(a) * 0.9;
    r.tz = z + Math.sin(a) * 0.9;
  }

  leave(x: number, z: number) {
    for (const r of this.riders) {
      this.send(r, x, z);
      r.state = 'leave';
      r.t = 0;
      this.leavers.push(r);
    }
    this.riders = [];
  }

  clear() {
    for (const r of [...this.riders, ...this.leavers]) this.people.remove(r.h);
    this.riders = [];
    this.leavers = [];
    this.linger = false;
  }

  thrill(amount: number) {
    if (!this.aboard) return;
    this.mood = clamp(this.mood + (this.calm ? -0.5 : 1) * amount);
    this.react(this.calm ? 'rough' : 'thrill');
  }
  crash(speed: number, penalty = 1) {
    // One bad moment counts once, however many bounces it takes.
    if (!this.aboard || speed < 2 || this.bruise > 0) return;
    this.bruise = 0.9;
    this.mood = clamp(this.mood - Math.min(0.17, speed * 0.034) * penalty / Math.max(0.5, this.comfort));
    this.react('crash');
  }
  comfort = 1;
  private bruise = 0;

  private react(r: MoodReason) {
    if (this.cd > 0) return;
    this.cd = 3.2;
    this.onReact(r);
  }

  step(dt: number, sim: MotocarSim) {
    this.cd -= dt;
    this.bruise -= dt;
    if (this.aboard) {
      const g = Math.hypot(sim.gLocal.x, sim.gLocal.z);
      if (this.calm) {
        if (g > 9.5) this.mood = clamp(this.mood - (dt * 0.12) / this.comfort);
        else this.mood = clamp(this.mood + dt * 0.006);
        if (this.mood < 0.45 && g > 11) this.react('rough');
      } else {
        this.slow = Math.abs(sim.speed) < 3 ? this.slow + dt : 0;
        this.mood = clamp(this.mood - dt * (this.slow > 3 ? 0.022 : 0.0035));
        if (this.slow > 5) { this.slow = 0; this.react('slow'); }
      }
    }
    const walk = (r: Rider, x: number, z: number, speed: number) => {
      const dx = x - r.h.pos.x, dz = z - r.h.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.25) return true;
      const s = Math.min(speed, d / dt);
      r.h.pos.x += (dx / d) * s * dt;
      r.h.pos.z += (dz / d) * s * dt;
      r.h.pos.y = damp(r.h.pos.y, this.groundY(r.h.pos.x, r.h.pos.z), 14, dt);
      r.h.heading = dampAngle(r.h.heading, headingOf(dx, dz), 12, dt);
      r.h.speed = speed;
      r.h.anim = speed > 2.4 ? 'run' : 'walk';
      return false;
    };
    for (const r of this.riders) {
      r.t += dt;
      if (r.state === 'board') {
        const bx = sim.pos.x - Math.sin(sim.heading) * 1.4, bz = sim.pos.z - Math.cos(sim.heading) * 1.4;
        if ((r.t > r.seat * 0.12 && walk(r, bx, bz, 4.4)) || r.t > 2.6) {
          r.state = 'ride';
          r.h.anim = 'hold';
          r.h.speed = 0;
          r.h.matrix = r.m;
        }
      } else if (r.state === 'photo') {
        if (r.t < 3.2) {
          if (walk(r, r.tx, r.tz, 3)) { r.h.anim = r.seat % 2 ? 'cheer' : 'wave'; r.h.speed = 0; }
        } else {
          r.state = 'board';
          r.t = 0;
        }
      }
    }
    for (let i = this.leavers.length - 1; i >= 0; i--) {
      const r = this.leavers[i];
      r.t = this.linger ? Math.min(r.t + dt, 4.4) : r.t + dt;
      if (r.t < 0.2 + r.seat * 0.15) continue;
      if (r.t < 4.5) {
        if (walk(r, r.tx, r.tz, 2.8)) {
          r.h.anim = this.mood > 0.5 && !(this.linger && r.h === this.lead) ? 'cheer' : 'talk';
          r.h.speed = 0;
          r.h.heading = dampAngle(r.h.heading, headingOf(sim.pos.x - r.h.pos.x, sim.pos.z - r.h.pos.z), 7, dt);
        }
      } else if (r.t < 9) {
        const a = r.seat * 2.1;
        walk(r, r.tx + Math.cos(a) * 14, r.tz + Math.sin(a) * 14, 1.5);
      } else {
        this.people.remove(r.h);
        this.leavers.splice(i, 1);
      }
    }
  }

  /** Follows the interpolated vehicle, once per rendered frame. */
  render() {
    if (!this.riders.length) return;
    const seats = this.model.seats();
    this.model.bed.updateWorldMatrix(true, false);
    for (const r of this.riders) {
      if (r.state !== 'ride') continue;
      const s = seats[r.seat % Math.max(1, seats.length)];
      if (!s) continue;
      r.m.multiplyMatrices(this.model.bed.matrixWorld, m1.makeRotationY(s.heading).setPosition(s.x, s.y, s.z));
      r.h.anim = this.mood < 0.3 ? 'panic' : 'hold';
    }
  }
}
