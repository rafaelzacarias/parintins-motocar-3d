/**
 * Turns the crowd members nearest to the camera into full characters. One radius rules both sides: the crowd shader
 * dissolves a figure as it enters, and the actor standing on the same spot appears in exactly the pixels it gives up.
 */
import * as THREE from 'three';
import type { FrameCtx, PersonAnim, Quality } from '../../core/contracts';
import { clamp } from '../../core/math';
import { BAND, type Crowd, STRIDE } from './crowd';
import { Person } from './person';

interface Limits {
  /**
   * Swap radius (characters are complete BAND metres inside it) and the most characters it may produce: a dense
   * crowd pulls the radius in.
   */
  radius: number;
  count: number;
  /** The same for the detailed model. */
  fineRadius: number;
  fine: number;
}
export const LIMITS: Record<Quality, Limits> = {
  low: { radius: 10, count: 16, fineRadius: 0, fine: 0 },
  medium: { radius: 17, count: 40, fineRadius: 8, fine: 8 },
  high: { radius: 22, count: 70, fineRadius: 12, fine: 18 },
  ultra: { radius: 30, count: 110, fineRadius: 18, fine: 36 },
};

/** Whoever draws the actors. */
export interface Stage {
  perform(p: Person, dist: number, fine: boolean, ctx: FrameCtx): void;
}

interface Row {
  crowd: Crowd;
  /** Actor playing each spectator, -1 for none, and the distance to those in view. */
  actor: Int16Array;
  dist: Float32Array;
  seen: number;
  playing: number;
}

const BIN = 0.5;
/** People step back from the motocar rather than let it through. */
const ELBOW_ROOM = 1.95;
const ball = new THREE.Sphere(new THREE.Vector3(), 1.3);

export class CloseUps {
  readonly swap: { radius: { value: number }; eye: { value: THREE.Vector3 } };
  private readonly lim: Limits;
  private readonly rows: Row[] = [];
  private readonly actors: Person[];
  /** Stack of unemployed actors. */
  private readonly idle: Int16Array;
  private free: number;
  private readonly bins: Uint16Array;

  constructor(quality: Quality, private readonly stage: Stage) {
    this.lim = LIMITS[quality];
    this.swap = { radius: { value: this.lim.radius }, eye: { value: new THREE.Vector3(1e9, 0, 0) } };
    // A few spares: the radius is interpolated inside a bin, so it may let in a handful too many.
    this.free = this.lim.count + 16;
    this.actors = Array.from({ length: this.free }, (_, i) => new Person(-1 - i));
    this.idle = Int16Array.from(this.actors, (_, i) => i);
    this.bins = new Uint16Array(Math.ceil(this.lim.radius / BIN));
  }

  add(crowd: Crowd) {
    const n = crowd.designs!.length;
    this.rows.push({ crowd, actor: new Int16Array(n).fill(-1), dist: new Float32Array(n).fill(Infinity), seen: 0, playing: 0 });
  }

  /** Call after the crowds were updated and before anything is rendered. */
  update(ctx: FrameCtx, frustum: THREE.Frustum) {
    const { lim, bins, swap } = this;
    const eye = swap.eye.value.copy(ctx.camera.position);
    bins.fill(0);
    for (const r of this.rows) this.measure(r, eye, frustum);

    let sum = 0, radius = lim.radius, fine = lim.fineRadius, full = false;
    for (let i = 0; i < bins.length; i++) {
      const n = bins[i];
      if (!full && sum + n > lim.fine) {
        full = true;
        fine = Math.min(fine, (i + (lim.fine - sum) / n) * BIN);
      }
      if (sum + n > lim.count) {
        radius = (i + (lim.count - sum) / n) * BIN;
        break;
      }
      sum += n;
    }
    // Shrinks at once to honour the budget, grows back gently.
    swap.radius.value = Math.min(radius, swap.radius.value + ctx.dt * 3);
    for (const r of this.rows) this.perform(r, fine, ctx);
  }

  private measure(r: Row, eye: THREE.Vector3, frustum: THREE.Frustum) {
    const { all, sphere, live } = r.crowd;
    const R = this.lim.radius;
    if (r.seen) r.dist.fill(Infinity);
    r.seen = 0;
    if (!live || sphere.center.distanceTo(eye) > sphere.radius + R) return;
    for (let i = 0; i < live; i++) {
      const o = i * STRIDE;
      ball.center.set(all[o], all[o + 1] + 0.9, all[o + 2]);
      const d2 = ball.center.distanceToSquared(eye);
      if (d2 >= R * R || !frustum.intersectsSphere(ball)) continue;
      const d = Math.sqrt(d2);
      r.dist[i] = d;
      r.seen++;
      this.bins[Math.floor(d / BIN)]++;
    }
  }

  private perform(r: Row, fine: number, ctx: FrameCtx) {
    const { all, designs, excitement } = r.crowd;
    const radius = this.swap.radius.value;
    if (!r.seen && !r.playing) return;
    for (let i = 0; i < r.dist.length; i++) {
      const solid = clamp((radius - r.dist[i]) / BAND);
      let k = r.actor[i];
      if (solid <= 0) {
        if (k >= 0) {
          this.idle[this.free++] = k;
          r.actor[i] = -1;
          r.playing--;
        }
        continue;
      }
      const o = i * STRIDE, rnd = all[o + 6];
      if (k < 0) {
        if (!this.free) continue;
        k = r.actor[i] = this.idle[--this.free];
        r.playing++;
        this.actors[k].dress(designs![i], rnd);
        this.actors[k].heading = all[o + 3];
      }
      const p = this.actors[k];
      p.solid = solid;
      p.anim = mood(rnd, excitement);
      // Nobody gets run over, not even the front row.
      const dx = all[o] - ctx.player.x, dz = all[o + 2] - ctx.player.z;
      const d = Math.hypot(dx, dz);
      const back = d < ELBOW_ROOM && d > 1e-3 ? ELBOW_ROOM / d - 1 : 0;
      p.pos.set(all[o] + dx * back, all[o + 1], all[o + 2] + dz * back);
      if (d < ELBOW_ROOM + 0.4 && ctx.playerVel.lengthSq() > 9) p.anim = 'panic';
      this.stage.perform(p, r.dist[i], r.dist[i] < fine * (p.near ? 1.06 : 1), ctx);
    }
  }
}

/** What a spectator does at a given excitement. Mirrors `wild` and `up` in the crowd shader. */
function mood(rnd: number, excitement: number): PersonAnim {
  const a = (rnd % 64) / 64, c = (Math.floor(rnd / 4096) % 64) / 64, d = (Math.floor(rnd / 262144) % 64) / 64;
  if (clamp(excitement) * 1.12 - a * 0.9 > 0.05) return c < 0.28 ? 'dance' : c < 0.84 ? 'cheer' : 'wave';
  return d < 0.3 ? 'talk' : 'idle';
}
