/** Style score: drifts, air, near misses... Feeds the guarana boost and pays street-show tips. */
import { Emitter } from '../core/events';
import { tr } from '../core/lang';
import { clamp } from '../core/math';
import type { MotocarSim } from '../vehicle/sim';
import { STUNTS } from './chatter';

export interface StuntEvents {
  /** A slide or tilt just became worth points: 1 for the basic trick, 2 for the big one. */
  charge: { level: 1 | 2 };
  trick: { label: string; points: number; tier: 'good' | 'great' };
  bank: { points: number; mult: number; total: number };
  lost: { points: number };
}

/** Seconds without a new trick until the chain is banked. */
const HOLD = 3.4;
/** Seconds of drift that count as a trick, and as a big one. */
const DRIFT = [0.65, 1.9];
const TILT = [0.5];
/** Seconds the banked total stays on screen. */
const SHOW = 1;

export class Stunts {
  readonly events = new Emitter<StuntEvents>();
  /** 0..1 */
  boost = 0.5;
  points = 0;
  mult = 0;
  timer = 0;
  label = '';
  /** Banked style since the last reset (per job). */
  style = 0;
  /** What was banked last, for as long as it shows. */
  saved = { total: 0, mult: 0, t: 0 };
  private drift = 0;
  private fast = 0;
  private tilt = 0;
  private lastKind = '';
  private repeat = 0;

  get active() {
    return this.timer > 0;
  }

  /** Share of the time left before the chain is banked, 0..1. */
  get left() {
    return clamp(this.timer / HOLD);
  }

  /** Tells the moment letting go starts to pay. */
  private charge(marks: number[], was: number, now: number) {
    marks.forEach((m, i) => { if (was <= m && now > m) this.events.emit('charge', { level: i ? 2 : 1 }); });
  }

  private add(kind: keyof typeof STUNTS, points: number, boost: number, tier: 'good' | 'great' = 'good') {
    // The same trick twice in a row is worth less: variety keeps the chain growing.
    this.repeat = kind === this.lastKind ? this.repeat + 1 : 0;
    this.lastKind = kind;
    const p = Math.round((points * Math.max(0.35, 1 - this.repeat * 0.18)) / 5) * 5;
    this.points += p;
    this.mult = Math.min(10, this.mult + 1);
    this.timer = HOLD;
    this.saved.t = 0;
    this.label = tr(STUNTS[kind]);
    this.boost = clamp(this.boost + boost);
    this.events.emit('trick', { label: this.label, points: p, tier });
  }

  nearMiss(dist: number) {
    this.add('near', 80 + Math.round((1.1 - Math.min(1.1, dist)) * 90), 0.13, dist < 0.4 ? 'great' : 'good');
  }
  smash() {
    this.add('smash', 40, 0.05);
  }
  land(air: number) {
    if (air > 0.55) this.add(air > 1.05 ? 'bigAir' : 'air', Math.round(air * 190), clamp(air * 0.2, 0.08, 0.35), air > 1.05 ? 'great' : 'good');
  }
  caught() {
    this.add('catch', 120, 0.1, 'great');
  }
  perfect() {
    this.add('clean', 150, 0.2, 'great');
  }

  /** A crash breaks the chain. */
  crash(speed: number) {
    if (speed < 3.2 || !this.active) return;
    if (this.points > 150) this.events.emit('lost', { points: this.points * this.mult });
    this.reset();
  }

  private reset() {
    this.points = this.mult = this.timer = 0;
    this.lastKind = '';
    this.repeat = 0;
  }

  step(dt: number, sim: MotocarSim) {
    if (this.saved.t > 0) this.saved.t -= dt;
    if (sim.driftTime > 0) {
      this.charge(DRIFT, this.drift, sim.driftTime);
      this.drift = sim.driftTime;
      this.boost = clamp(this.boost + dt * 0.13);
      if (this.timer > 0) this.timer = Math.max(this.timer, 1.2);
    } else if (this.drift > 0) {
      if (this.drift > DRIFT[0]) this.add(this.drift > DRIFT[1] ? 'bigDrift' : 'drift', Math.round(70 + this.drift * 90), 0.05, this.drift > DRIFT[1] ? 'great' : 'good');
      this.drift = 0;
    }
    if (sim.tiltTime > 0) {
      this.charge(TILT, this.tilt, sim.tiltTime);
      this.tilt = sim.tiltTime;
    } else if (this.tilt > 0) {
      if (this.tilt > TILT[0]) this.add('tilt', Math.round(100 + this.tilt * 140), 0.15, 'great');
      this.tilt = 0;
    }
    this.fast = sim.speed > sim.tune.topSpeed * 0.97 ? this.fast + dt : 0;
    if (this.fast > 3.5) {
      this.fast = -3;
      this.add('speed', 60, 0.08);
    }
    if (sim.boosting) this.boost = Math.max(0, this.boost - dt / sim.tune.boostSeconds);
    else this.boost = clamp(this.boost + dt * 0.014);

    if (this.timer > 0) {
      this.timer -= dt;
      if (this.timer <= 0) {
        const total = this.points * this.mult;
        this.style += total;
        this.saved = { total, mult: this.mult, t: SHOW };
        this.events.emit('bank', { points: this.points, mult: this.mult, total });
        this.reset();
      }
    }
  }
}
