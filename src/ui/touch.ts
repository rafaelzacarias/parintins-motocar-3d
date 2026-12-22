/** On-screen driving controls. Writes into the shared TouchPad; multi-touch safe. */
import type { TouchPad } from './contracts';
import { $, el, html } from './dom';
import { t, type StrKey } from './i18n';
import { icon } from './icons';

type Hold = 'throttle' | 'brake' | 'handbrake' | 'boost' | 'horn';
type Tap = 'phone' | 'pause' | 'camera';

export class Touch {
  readonly pad: TouchPad = { active: false, steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false, horn: false, action: false, phone: false, pause: false, camera: false };
  readonly root: HTMLElement;
  private steerId = -1;
  private x0 = 0;
  private held = new Map<number, Hold>();
  private actionId = -1;

  constructor() {
    const hold = (k: Hold, ic: string, s: StrKey) => html`<button type="button" class="tb ${k}" data-hold="${k}" aria-label="${t(s)}" tabindex="-1">${icon(ic)}</button>`;
    const tap = (k: Tap, ic: string, s: StrKey) => html`<button type="button" class="tb mini ${k}" data-tap="${k}" aria-label="${t(s)}" tabindex="-1">${icon(ic)}</button>`;
    this.root = el(html`<div class="touch"><div class="steer" aria-label="${t('tcSteer')}"><i class="st-l">${icon('chev')}</i><i class="st-r">${icon('chev')}</i><b class="knob">${wheelArt()}</b></div>
      <div class="pedals">${hold('horn', 'horn', 'tcHorn')}${hold('boost', 'guarana', 'tcBoost')}${hold('handbrake', 'brakes', 'tcHand')}${hold('brake', 'minus', 'tcBrake')}${hold('throttle', 'plus', 'tcGas')}</div>
      <div class="minis">${tap('camera', 'tourist', 'tcCam')}${tap('phone', 'phone', 'tcPhone')}${tap('pause', 'pause', 'tcPause')}</div>
      <div class="rotate">${icon('rotate')}<span>${t('rotate')}</span></div></div>`);
    this.bind();
  }

  relabel() {
    const l: Record<string, StrKey> = { throttle: 'tcGas', brake: 'tcBrake', handbrake: 'tcHand', boost: 'tcBoost', horn: 'tcHorn', camera: 'tcCam', phone: 'tcPhone', pause: 'tcPause' };
    this.root.querySelectorAll<HTMLElement>('.tb').forEach((b) => b.setAttribute('aria-label', t(l[b.dataset.hold ?? b.dataset.tap!])));
    $(this.root, '.rotate span').textContent = t('rotate');
  }

  setActive(on: boolean) {
    if (this.pad.active === on) return;
    this.pad.active = on;
    this.release();
  }

  /** Menus opened under a resting thumb must not leave the throttle stuck. */
  release() {
    const p = this.pad;
    p.steer = p.throttle = p.brake = 0;
    p.handbrake = p.boost = p.horn = p.action = false;
    this.steerId = this.actionId = -1;
    this.held.clear();
    this.root.querySelectorAll('.down').forEach((n) => n.classList.remove('down'));
    $(this.root, '.knob').style.transform = '';
  }

  /** A held action (refuelling) must be asserted again after the reader clears it. */
  tick() {
    if (this.actionId >= 0) this.pad.action = true;
  }

  /** The HUD prompt doubles as the action button. */
  bindAction(b: HTMLElement) {
    b.addEventListener('pointerdown', (e) => {
      if (!this.pad.active) return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      this.pad.action = true;
      this.actionId = e.pointerId;
      b.classList.add('down');
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== this.actionId) return;
      this.actionId = -1;
      b.classList.remove('down');
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
  }

  private bind() {
    const r = this.root, st = $(r, '.steer'), knob = $(r, '.knob');
    const steer = (x: number) => {
      const w = st.clientWidth * 0.34;
      const v = Math.max(-1, Math.min(1, (x - this.x0) / w));
      knob.style.transform = `translateX(${(v * w).toFixed(1)}px) rotate(${(v * 70).toFixed(1)}deg)`;
      // Gentle centre, full lock at the rim; +1 is left.
      this.pad.steer = -Math.sign(v) * Math.abs(v) ** 1.35;
    };
    st.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.steerId >= 0) return;
      this.steerId = e.pointerId;
      st.setPointerCapture(e.pointerId);
      const b = st.getBoundingClientRect();
      this.x0 = b.left + b.width / 2;
      st.classList.add('down');
      steer(e.clientX);
    });
    st.addEventListener('pointermove', (e) => e.pointerId === this.steerId && steer(e.clientX));
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.steerId) return;
      this.steerId = -1;
      this.pad.steer = 0;
      st.classList.remove('down');
      knob.style.transform = '';
    };
    st.addEventListener('pointerup', end);
    st.addEventListener('pointercancel', end);

    const apply = () => {
      const on = new Set(this.held.values());
      const p = this.pad;
      p.throttle = on.has('throttle') || on.has('boost') ? 1 : 0;
      p.brake = on.has('brake') ? 1 : 0;
      p.handbrake = on.has('handbrake');
      p.boost = on.has('boost');
      p.horn = on.has('horn');
      r.querySelectorAll<HTMLElement>('[data-hold]').forEach((b) => b.classList.toggle('down', on.has(b.dataset.hold as Hold)));
    };
    /** Pedal a sliding thumb has moved onto. Brushing the rim of a neighbour, or the horn, must not let go of the brake. */
    const under = (e: PointerEvent) => {
      const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-hold]') as HTMLElement | null;
      if (!b || b.dataset.hold === 'horn') return;
      const q = b.getBoundingClientRect();
      if (Math.hypot(e.clientX - q.x - q.width / 2, e.clientY - q.y - q.height / 2) < q.width * 0.34) return b.dataset.hold as Hold;
    };
    const pedals = $(r, '.pedals');
    pedals.addEventListener('pointerdown', (e) => {
      const h = (e.target as HTMLElement).closest<HTMLElement>('[data-hold]')?.dataset.hold as Hold | undefined;
      if (!h) return;
      e.preventDefault();
      pedals.setPointerCapture(e.pointerId);
      this.held.set(e.pointerId, h);
      apply();
    });
    // Sliding a thumb from one pedal to the next switches pedals.
    pedals.addEventListener('pointermove', (e) => {
      const was = this.held.get(e.pointerId);
      if (!was) return;
      const h = under(e);
      if (h && h !== was) {
        this.held.set(e.pointerId, h);
        apply();
      }
    });
    const up = (e: PointerEvent) => {
      if (this.held.delete(e.pointerId)) apply();
    };
    pedals.addEventListener('pointerup', up);
    pedals.addEventListener('pointercancel', up);
    $(r, '.minis').addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-tap]')?.dataset.tap as Tap | undefined;
      if (k) this.pad[k] = true;
    });
    // The advice is given once, not after every menu.
    $(r, '.rotate').addEventListener('animationend', (e) => (e.currentTarget as HTMLElement).classList.add('hide'));
    r.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

/** Handlebar seen from above. */
const wheelArt = () => html`<svg viewBox="0 0 120 70" aria-hidden="true"><path d="M12 48C24 30 40 28 60 28s36 2 48 20" fill="none" stroke="#0b1511" stroke-width="17" stroke-linecap="round"/><path d="M12 48C24 30 40 28 60 28s36 2 48 20" fill="none" stroke="#dfe5e2" stroke-width="8" stroke-linecap="round"/><path d="M9 52l12-15M111 52 99 37" stroke="#0b1511" stroke-width="20" stroke-linecap="round"/><path d="M9 52l12-15" stroke="#e01f26" stroke-width="12" stroke-linecap="round"/><path d="M111 52 99 37" stroke="#1463d8" stroke-width="12" stroke-linecap="round"/><circle cx="60" cy="26" r="17" fill="#ffc21c" stroke="#0b1511" stroke-width="5"/><circle cx="60" cy="26" r="9" fill="#fff7d0" stroke="#0b1511" stroke-width="3"/></svg>`;
