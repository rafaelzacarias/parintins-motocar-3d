/**
 * What the fingers on the glass are doing, without any DOM: `Touch` says where they are, this decides what they hold.
 *
 * The phone's own list of fingers is the only truth. A "finger up" gets lost now and then (a call, a screenshot, a swipe
 * from the edge): whoever is no longer on the list lets go, so nothing stays pressed but the gas, and only on request.
 */
import { clamp } from '../core/math';
import type { TouchPad } from './contracts';

export type Pedal = 'throttle' | 'brake' | 'handbrake' | 'boost' | 'horn';
/** `look`: the open view. Not every finger there gets to turn the camera, see `press`. */
export type Control = Pedal | 'steer' | 'action' | 'look';

export interface Finger {
  id: number;
  x: number;
  y: number;
  /** What it touched first. */
  on: Control | null;
}

/** Circles in pixels; for `steer`, `r` is the way to full lock. `travel`: how far up the gas can be pushed. */
export type Spots = Record<Pedal | 'steer', { x: number; y: number; r: number }> & { travel: number };

interface Hold {
  on: Control | null;
  x: number;
  y: number;
  /** Where it came down on this control: pushing the gas is measured from there. */
  x0: number;
  y0: number;
  /** A newer finger came down on the same control and this one has not stirred since: most likely it is long gone. */
  stale: boolean;
  /** Moved far enough to mean it. */
  far: boolean;
}

/** Share of the travel after which the gas stays up when let go. */
const LATCH = 0.6;
/** Pixels a finger has to travel before the view turns: one that only rests on the motocar must not swing the camera. */
const SLOP = 8;
/** Pixels along either side of the screen that belong to the phone: a finger coming in from there is on its way back, not looking around. */
const EDGE = 24;

export class Thumbs {
  /** 0..1, how far the gas is being pushed up. */
  push = 0;
  /** Handlebar, -1 left .. +1 right. */
  turn = 0;
  readonly holding = new Set<Control>();
  /** In the order they came down. A finger with nothing to hold stays listed until it lifts, or it would count as new. */
  private holds = new Map<number, Hold>();
  private spots!: Spots;

  /** `grabs`: has a finger that came down here taken hold of the motocar? */
  constructor(private pad: TouchPad, private measure: () => Spots, private grabs: (x: number, y: number) => boolean, private width: () => number = () => Infinity) {}

  /** Letting go now would lock the gas. */
  get armed() {
    return this.push >= LATCH;
  }

  /** Every finger on the glass, whenever anything changes. `lifted`: who is missing was lifted, not taken away by the phone. */
  sync(now: readonly Finger[], lifted = false) {
    for (const [id, h] of this.holds) {
      if (now.some((f) => f.id === id)) continue;
      this.holds.delete(id);
      if (h.on === 'throttle' && lifted && this.pushed(h) >= LATCH) this.pad.cruise = true;
    }
    for (const f of now) {
      const h = this.holds.get(f.id);
      if (h) this.move(h, f);
      else this.press(f);
    }
    this.write();
  }

  /** Menus opened under a resting thumb must not leave anything pressed. */
  release() {
    for (const h of this.holds.values()) h.on = null;
    this.pad.cruise = this.pad.action = false;
    this.pad.lookX = this.pad.lookY = 0;
    this.write();
  }

  private press(f: Finger) {
    // On the road only the motocar turns the camera: a thumb that missed the handlebar must not take the eyes off it. With
    // nothing to drive (photo mode, the workshop) there is nothing to miss either.
    if (f.on === 'look') return this.take(f, f.x < EDGE || f.x > this.width() - EDGE || (this.pad.active && !this.grabs(f.x, f.y)) ? null : 'look');
    if (!f.on || !this.pad.active) return this.take(f, null);
    this.spots = this.measure();
    const { throttle: gas, travel } = this.spots;
    // The padlock at the end of the slot can also be tapped: that is as good as pushing the gas up to it.
    const padlock = f.on === 'throttle' && !this.pad.cruise && f.y < gas.y - gas.r;
    this.take(f, f.on, padlock ? travel : 0);
    if (f.on === 'action') this.pad.action = true;
  }

  private take(f: Finger, on: Control | null, pushed = 0) {
    for (const h of this.holds.values()) if (h.on === on) h.stale = true;
    this.holds.delete(f.id);
    this.holds.set(f.id, { on, x: f.x, y: f.y, x0: f.x, y0: f.y + pushed, stale: false, far: false });
    // Touching gas or brake, anywhere, is all it takes to free a locked gas.
    if (on === 'throttle' || on === 'brake') this.pad.cruise = false;
  }

  private move(h: Hold, f: Finger) {
    const dx = f.x - h.x, dy = f.y - h.y;
    if (dx || dy) h.stale = false;
    h.x = f.x;
    h.y = f.y;
    if (h.on === 'look') {
      h.far ||= Math.hypot(h.x - h.x0, h.y - h.y0) > SLOP;
      if (!h.far) return;
      this.pad.lookX += dx;
      this.pad.lookY += dy;
      return;
    }
    if (!h.on || h.on === 'steer' || h.on === 'action') return;
    const to = this.under(f, h.on);
    if (to !== h.on) this.take(f, to);
  }

  /**
   * Pedal a sliding thumb is on. Gas and brake take over as soon as it is clearly nearer to them, also when it swept past
   * their middle. The others want it well inside: brushing their rim must not let go of the brake.
   */
  private under(f: Finger, was: Pedal): Pedal {
    const s = this.spots;
    const rim = (k: Pedal) => Math.hypot(f.x - s[k].x, f.y - s[k].y) - s[k].r;
    for (const k of ['handbrake', 'boost'] as const) if (rim(k) < s[k].r * -0.32) return k;
    const far = rim(was) - s.throttle.r * 0.27;
    for (const k of ['throttle', 'brake'] as const) if (k !== was && rim(k) < Math.min(far, s[k].r * 0.4)) return k;
    return was;
  }

  /** 0..1. Upwards, more or less: a thumb on its way to another button does not mean to lock anything. */
  private pushed(h: Hold) {
    const { travel } = this.spots, up = h.y0 - h.y;
    return Math.abs(h.x - h.x0) < Math.max(travel, up) * 0.6 ? clamp(up / travel) : 0;
  }

  private write() {
    const p = this.pad;
    let go: Control | null = null;
    this.push = this.turn = 0;
    this.holding.clear();
    for (const h of this.holds.values()) {
      if (!h.on || h.stale) continue;
      this.holding.add(h.on);
      if (h.on === 'throttle') this.push = this.pushed(h);
      if (h.on === 'steer') this.turn = clamp((h.x - this.spots.steer.x) / this.spots.steer.r, -1, 1);
      // Of gas and brake the last one pressed counts, so either always beats the other.
      if (h.on === 'throttle' || h.on === 'boost' || h.on === 'brake') go = h.on;
    }
    p.brake = go === 'brake' ? 1 : 0;
    p.throttle = go && go !== 'brake' ? 1 : 0;
    p.boost = this.holding.has('boost') && go !== 'brake';
    p.handbrake = this.holding.has('handbrake');
    p.horn = this.holding.has('horn');
    p.looking = this.holding.has('look');
    // Gentle centre, full lock at the rim; +1 is left.
    p.steer = this.turn && -Math.sign(this.turn) * Math.abs(this.turn) ** 1.35;
  }
}
