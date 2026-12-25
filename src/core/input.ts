/** Merges keyboard, gamepad and touch into one driving state plus edge-triggered actions. */
import type { TouchPad } from '../ui/contracts';
import type { DriveInput } from '../vehicle/sim';
import { clamp, damp } from './math';

export type Action = 'interact' | 'phone' | 'pause' | 'camera' | 'reset' | 'photo' | 'lights' | 'radio' | 'cruise';
export type NavDir = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back';

const KEY_ACTIONS: Record<string, Action> = {
  KeyE: 'interact', Enter: 'interact', Tab: 'phone', KeyM: 'phone', Escape: 'pause', KeyP: 'pause', KeyC: 'camera', KeyR: 'reset', KeyF: 'photo', KeyL: 'lights', KeyT: 'radio', KeyQ: 'cruise',
};
/** What still gets through while a menu is open. Photo mode counts as one: F leaves it again and L lights the scene. */
const MENU_ACTIONS = new Set<Action>(['phone', 'pause', 'photo', 'lights']);
const PEDAL_KEYS: Record<string, 'gas' | 'brake'> = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake' };
/** A finger has less room than a mouse: half the width of a phone held sideways makes a half turn. */
const FINGER = 1.6;
const PAD_ACTIONS: [number, Action][] = [[2, 'interact'], [8, 'phone'], [9, 'pause'], [3, 'camera'], [11, 'reset'], [12, 'radio'], [15, 'cruise']];
const PAD_NAV: [number, NavDir][] = [[12, 'up'], [13, 'down'], [14, 'left'], [15, 'right'], [0, 'ok'], [1, 'back']];

export class Input {
  readonly drive: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false };
  horn = false;
  lookBack = false;
  /** Held interact button (refuelling). */
  interactHeld = false;
  /** Camera orbit from mouse drag, a finger on the motocar or right stick, radians per second-ish units. */
  lookX = 0;
  lookY = 0;
  /** The view is being held, even if it is not moving: it must not swing back yet. */
  looking = false;
  invertY = false;
  /** `inMenu` tells whether a menu was open when the button went down: the interface may have closed it since. */
  onAction: (a: Action, inMenu: boolean) => void = () => {};
  onNav: (d: NavDir) => void = () => {};
  /** Menus are open: keys go to the interface instead of the motocar. */
  menu = false;
  /** Photo mode: buttons are up as in a menu, but the right stick still turns the camera. */
  framing = false;
  usingPad = false;
  private keys = new Set<string>();
  private padPrev: boolean[] = [];
  private dragging = false;
  private mx = 0;
  private my = 0;
  private stickNav = 0;
  private tapped = false;

  constructor(target: HTMLElement, private touch: TouchPad) {
    addEventListener('keydown', (e) => {
      // With Cmd down macOS never reports the other key going up again.
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || e.metaKey) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !this.menu) e.preventDefault();
      if (e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      this.usingPad = false;
      // Kept in the order they went down, see `update`.
      this.keys.delete(e.code);
      this.keys.add(e.code);
      if (PEDAL_KEYS[e.code]) this.cruise = false;
      const a = KEY_ACTIONS[e.code];
      if (a && (!this.menu || MENU_ACTIONS.has(a))) this.onAction(a, this.menu);
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.key === 'Meta') this.keys.clear();
      // Windows reports only one of two Shift keys going up.
      if (!e.shiftKey) for (const k of ['ShiftLeft', 'ShiftRight']) this.keys.delete(k);
    });
    addEventListener('blur', () => {
      this.keys.clear();
      this.cruise = false;
    });
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.dragging = true;
      target.setPointerCapture(e.pointerId);
    });
    target.addEventListener('pointerup', () => (this.dragging = false));
    target.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.mx += e.movementX;
      this.my += e.movementY;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    // No magnifier, zoom or page swipe under a finger that turns the camera.
    target.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  }

  /** The gas is locked: full throttle until gas or brake is touched, on whatever device. */
  get cruise() {
    return this.touch.cruise;
  }
  set cruise(on: boolean) {
    this.touch.cruise = on;
  }

  private down(...codes: string[]) {
    return codes.some((c) => this.keys.has(c));
  }

  update(dt: number) {
    const d = this.drive;
    let steer = 0, thr = 0, brk = 0, hand = false, boost = false, horn = false, look = false, held = false;
    if (!this.menu) {
      steer = (this.down('KeyA', 'ArrowLeft') ? 1 : 0) - (this.down('KeyD', 'ArrowRight') ? 1 : 0);
      // Of gas and brake the last one pressed counts, so either always beats the other.
      const pedal = [...this.keys].map((k) => PEDAL_KEYS[k]).filter(Boolean).pop();
      thr = pedal === 'gas' ? 1 : 0;
      brk = pedal === 'brake' ? 1 : 0;
      hand = this.down('Space');
      boost = this.down('ShiftLeft', 'ShiftRight');
      horn = this.down('KeyH');
      look = this.down('KeyV');
      held = this.down('KeyE', 'Enter');
    }
    const t = this.touch;
    this.lookX = (this.mx + t.lookX * FINGER) * 0.005;
    this.lookY = (this.my + t.lookY * FINGER) * 0.004;
    this.mx = this.my = t.lookX = t.lookY = 0;
    this.looking = this.dragging || t.looking;

    const pad = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p && p.connected) : null;
    if (pad) {
      const b = pad.buttons.map((x) => x.pressed);
      const dz = (v: number) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
      const sx = dz(pad.axes[0] ?? 0);
      if (b.some(Boolean) || sx) this.usingPad = true;
      if (this.menu) {
        for (const [i, n] of PAD_NAV) if (b[i] && !this.padPrev[i]) this.onNav(n);
        const sy = dz(pad.axes[1] ?? 0);
        this.stickNav -= dt;
        if (this.stickNav <= 0 && Math.max(Math.abs(sx), Math.abs(sy)) > 0.6) {
          this.stickNav = 0.22;
          this.onNav(Math.abs(sy) > Math.abs(sx) ? (sy > 0 ? 'down' : 'up') : sx > 0 ? 'right' : 'left');
        }
        for (const i of [8, 9]) if (b[i] && !this.padPrev[i]) this.onAction(i === 8 ? 'phone' : 'pause', true);
      } else {
        if (sx) steer = -Math.sign(sx) * Math.abs(sx) ** 1.4;
        thr = Math.max(thr, pad.buttons[7]?.value ?? 0);
        brk = Math.max(brk, pad.buttons[6]?.value ?? 0);
        hand ||= b[5];
        boost ||= b[0];
        horn ||= b[1] || b[10];
        look ||= b[4];
        held ||= b[2];
        if (b[7] && !this.padPrev[7]) this.cruise = false;
        for (const [i, a] of PAD_ACTIONS) if (b[i] && !this.padPrev[i]) this.onAction(a, false);
      }
      if (!this.menu || this.framing) {
        this.lookX += dz(pad.axes[2] ?? 0) * dt * 2.6;
        this.lookY += dz(pad.axes[3] ?? 0) * dt * 1.6;
      }
      this.padPrev = b;
    }
    if (this.invertY) this.lookY = -this.lookY;

    if (t.active) {
      if (!this.menu) {
        if (Math.abs(t.steer) > 0.02) steer = t.steer;
        thr = Math.max(thr, t.throttle);
        brk = Math.max(brk, t.brake);
        hand ||= t.handbrake;
        boost ||= t.boost;
        horn ||= t.horn;
        held ||= t.action;
        // A resting finger keeps refuelling, but it only presses once.
        if (t.action && !this.tapped) this.onAction('interact', false);
        if (t.camera) this.onAction('camera', false);
      }
      if (t.phone) this.onAction('phone', this.menu);
      if (t.pause) this.onAction('pause', this.menu);
      this.tapped = t.action;
      t.action = t.phone = t.pause = t.camera = false;
    }

    if (this.menu || brk > 0.1) this.cruise = false;
    if (this.cruise) thr = 1;

    // Digital steering is eased so taps make small corrections.
    d.steer = damp(d.steer, clamp(steer, -1, 1), Math.abs(steer) > Math.abs(d.steer) ? 9 : 14, dt);
    if (Math.abs(d.steer) < 0.004) d.steer = 0;
    d.throttle = clamp(thr);
    d.brake = clamp(brk);
    d.handbrake = hand;
    d.boost = boost;
    this.horn = horn;
    this.lookBack = look;
    this.interactHeld = held;
  }

  rumble(strong: number, weak: number, ms: number) {
    if (!this.usingPad) return;
    const pad = [...navigator.getGamepads()].find((p) => p && p.connected) as (Gamepad & { vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } }) | undefined;
    pad?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong), weakMagnitude: clamp(weak) }).catch(() => {});
  }
}
