/** On-screen driving controls: draws them, tells `Thumbs` where the fingers are and shows what they hold. */
import type { TouchPad, UiCallbacks } from './contracts';
import { $, bindClass, bindNum, el, html } from './dom';
import { t, type StrKey } from './i18n';
import { icon } from './icons';
import { Thumbs, type Control, type Finger, type Pedal, type Spots } from './thumbs';

type Tap = 'phone' | 'pause' | 'camera';

const PEDALS: Pedal[] = ['horn', 'boost', 'handbrake', 'brake', 'throttle'];
/** Finger number of the mouse button. */
const MOUSE = -1;
/** A fingertip, in pixels: this close to the motocar it holds on to it, this close to a control it was meant for that. */
const TIP = 18;
/** The same for the handlebar, which a thumb finds again and again without looking. */
const MISS = 44;

export class Touch {
  readonly pad: TouchPad = { active: false, steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false, horn: false, cruise: false, looking: false, lookX: 0, lookY: 0, action: false, phone: false, pause: false, camera: false };
  readonly root: HTMLElement;
  readonly tools: HTMLElement;
  private minis: HTMLElement;
  private radioOn = true;
  private thumbs = new Thumbs(this.pad, () => this.measure(), (x, y) => !this.missed(x, y) && this.cb.grabs(x, y, TIP), () => innerWidth);
  private fingers: Finger[] = [];
  private mouse: Finger | null = null;
  private slot: HTMLElement;
  private down: [Control, (on: boolean) => void][];
  private show;
  /** Pixels the handlebar moves to full lock. */
  private reach = 0;
  private shut = false;

  constructor(private cb: UiCallbacks) {
    const hold = (k: Pedal, ic: string, s: StrKey) => html`<button type="button" class="tb ${k}" data-hold="${k}" aria-label="${t(s)}" tabindex="-1">${icon(ic)}</button>`;
    const tap = (k: Tap, ic: string, s: StrKey, label?: string) => html`<button type="button" class="tb mini ${k}" data-tap="${k}" aria-label="${t(s)}" tabindex="-1">${icon(ic)}${label && html`<b>${label}</b>`}</button>`;
    this.root = el(html`<div class="touch"><div class="steer" data-hold="steer" aria-label="${t('tcSteer')}"><i class="st-l">${icon('chev')}</i><i class="st-r">${icon('chev')}</i><b class="knob">${wheelArt()}</b></div>
      <div class="pedals"><div class="slot" data-hold="throttle"><i class="lk">${icon('unlock')}${icon('chev')}</i><button type="button" class="tb throttle" aria-label="${t('tcGas')}" tabindex="-1">${icon('plus')}${icon('lock')}</button></div>${hold('horn', 'horn', 'tcHorn')}${hold('boost', 'guarana', 'tcBoost')}${hold('handbrake', 'brakes', 'tcHand')}${hold('brake', 'minus', 'tcBrake')}</div>
      <div class="minis">${tap('camera', 'view', 'tcCam', t('viewLabel'))}${tap('phone', 'phone', 'tcPhone', 'ZAP')}${tap('pause', 'pause', 'tcPause')}</div>
      <div class="rotate">${icon('rotate')}<span>${t('rotate')}</span></div><div class="touch-area"></div></div>`);
    const r = this.root, st = $(r, '.steer'), knob = $(r, '.knob'), gas = $(r, '.tb.throttle');
    this.minis = $(r, '.minis');
    this.tools = el(html`<div class="quick-tools">
      <button type="button" class="tb mini snapshot" data-a="photo" aria-keyshortcuts="F">${icon('camera')}<b></b></button>
      <button type="button" class="tb mini radio" data-a="radio" aria-keyshortcuts="T">${icon('radio')}<b></b></button>
    </div>`);
    this.minis.prepend(this.tools);
    this.relabel();
    this.slot = $(r, '.slot');
    this.down = [['steer', bindClass(st, 'down')], ...PEDALS.map((k): [Control, (on: boolean) => void] => [k, bindClass($(r, `.tb.${k}`), 'down')])];
    this.show = {
      turn: bindNum(0.002, (v) => (knob.style.transform = v ? `translateX(${(v * this.reach).toFixed(1)}px) rotate(${(v * 70).toFixed(1)}deg)` : '')),
      push: bindNum(0.004, (v) => gas.style.setProperty('--push', v.toFixed(3))),
      shut: bindClass(this.slot, 'shut'),
      cruise: bindClass(this.slot, 'cruise'),
      phoneHint: bindClass($(r, '.tb.phone'), 'discover'),
    };
    this.bind();
  }

  relabel() {
    $(this.root, '.steer').setAttribute('aria-label', t('tcSteer'));
    const l: Record<string, StrKey> = { throttle: 'tcGas', brake: 'tcBrake', handbrake: 'tcHand', boost: 'tcBoost', horn: 'tcHorn', camera: 'tcCam', phone: 'tcPhone', pause: 'tcPause' };
    for (const k in l) $(this.root, `.tb.${k}`).setAttribute('aria-label', t(l[k]));
    $(this.root, '.camera b').textContent = t('viewLabel');
    const photo = $(this.tools, '.snapshot');
    photo.title = `${t('photo')} (F)`;
    photo.setAttribute('aria-label', t('photo'));
    $(photo, 'b').textContent = t('photoLabel');
    $(this.tools, '.radio b').textContent = t('radio');
    this.setRadio(this.radioOn);
    $(this.root, '.rotate span').textContent = t('rotate');
  }

  setRadio(on: boolean) {
    this.radioOn = on;
    const button = $(this.tools, '.radio');
    button.setAttribute('aria-pressed', String(on));
    button.title = `${t(on ? 'radioOff' : 'radioOn')} (T)`;
  }

  /** The same two buttons move back from the pause header when the road is visible. */
  showTools(live: boolean) {
    if (live && this.tools.parentElement !== this.minis) this.minis.prepend(this.tools);
    this.root.classList.toggle('live', live);
  }

  setActive(on: boolean) {
    if (this.pad.active === on) return;
    this.pad.active = on;
    this.thumbs.release();
    this.draw();
  }

  /** Once a frame: a held action (refuelling) must be asserted again after the reader clears it. */
  tick(phoneHint = false) {
    this.show.phoneHint(phoneHint);
    if (this.thumbs.holding.has('action')) this.pad.action = true;
    this.draw();
  }

  /** The HUD prompt doubles as the action button. The dial does nothing, but a thumb on it is not on the motocar behind it. */
  bindHud(hud: HTMLElement) {
    const b = $(hud, '.prompt');
    b.dataset.hold = 'action';
    keep(hud);
    this.down.push(['action', bindClass(b, 'down')]);
  }

  private draw() {
    const { thumbs, pad, show } = this;
    for (const [k, set] of this.down) set(thumbs.holding.has(k));
    show.turn(thumbs.turn);
    show.push(pad.cruise ? 1 : thumbs.push);
    const shut = pad.cruise || thumbs.armed;
    // The latch can be felt: eyes are on the road.
    if (shut !== this.shut && pad.active) navigator.vibrate?.(12);
    show.shut((this.shut = shut));
    show.cruise(pad.cruise);
  }

  /** Right beside a control: no hold on the motocar, even where it shows there, as the handlebar does from the driver's seat. */
  private missed(x: number, y: number) {
    return [...this.root.querySelectorAll<HTMLElement>('[data-hold]')].some((n) => {
      const b = n.getBoundingClientRect();
      return Math.hypot(Math.max(b.left - x, x - b.right, 0), Math.max(b.top - y, y - b.bottom, 0)) < (n.dataset.hold === 'steer' ? MISS : TIP);
    });
  }

  private measure(): Spots {
    const spot = (n: HTMLElement, r = n.offsetWidth / 2) => {
      const b = n.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2, r };
    };
    const s = this.slot, st = $(this.root, '.steer'), b = s.getBoundingClientRect(), r = s.clientWidth / 2;
    const of = (k: Pedal) => spot($(this.root, `.tb.${k}`));
    this.reach = st.clientWidth * 0.34;
    return {
      steer: spot(st, this.reach), throttle: { x: b.left + r, y: b.bottom - r, r }, brake: of('brake'), handbrake: of('handbrake'), boost: of('boost'), horn: of('horn'),
      travel: s.clientHeight - s.clientWidth,
    };
  }

  private bind() {
    const r = this.root;
    const grip = (n: EventTarget | null) => ((n as Element | null)?.closest?.<HTMLElement>('[data-hold]')?.dataset.hold ?? null) as Control | null;
    // Whatever is not interface is the view. The mouse turns it by itself, see src/core/input.ts
    const under = (n: EventTarget) => grip(n) ?? ((n as Element).closest?.('.mpui') ? null : 'look');
    const sync = (lifted = false) => {
      this.thumbs.sync(this.mouse ? [...this.fingers, this.mouse] : this.fingers, lifted);
      this.draw();
    };
    const read = (l: TouchList): Finger[] => Array.from(l, (f) => ({ id: f.identifier, x: f.clientX, y: f.clientY, on: under(f.target) }));
    const touches = (e: TouchEvent) => {
      const lifted = e.type === 'touchend';
      this.fingers = read(e.touches);
      if (lifted) {
        // A quick flick ends further on than its last move said.
        const still = this.fingers;
        this.fingers = [...still, ...read(e.changedTouches)];
        sync();
        this.fingers = still;
      }
      sync(lifted);
    };
    // On the window: a touch anywhere brings the news about every finger.
    for (const k of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) addEventListener(k, touches, { capture: true, passive: true });
    keep($(r, '.steer'));
    keep($(r, '.pedals'));

    // Mouse or pen, for the same buttons on a computer.
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button || !grip(e.target)) return;
      this.mouse = { id: MOUSE, x: e.clientX, y: e.clientY, on: grip(e.target) };
      sync();
    });
    addEventListener('pointermove', (e) => {
      if (!this.mouse || e.pointerType === 'touch') return;
      this.mouse = e.buttons ? { ...this.mouse, x: e.clientX, y: e.clientY } : null;
      sync();
    });
    for (const k of ['pointerup', 'pointercancel'] as const) addEventListener(k, (e) => {
      if (!this.mouse || e.pointerType === 'touch') return;
      this.mouse = null;
      sync(k === 'pointerup');
    });
    // Something else came to the front: whoever is still on the glass has to press again.
    addEventListener('blur', () => {
      this.thumbs.release();
      this.draw();
    });

    const button = (n: Element | null) => n?.closest<HTMLElement>('[data-tap], [data-a]');
    const tap = (b?: HTMLElement | null) => {
      if (b?.dataset.a === 'photo') this.cb.onPhotoMode(true);
      else if (b?.dataset.a === 'radio') this.cb.onRadio();
      else if (b?.dataset.tap) this.pad[b.dataset.tap as Tap] = true;
    };
    // Enter still belongs to the road after a mouse click on the radio.
    this.minis.addEventListener('mousedown', (e) => e.preventDefault());
    this.minis.addEventListener('click', (e) => tap(button(e.target as Element)));
    // Browsers only make clicks for a lone finger, and here a thumb is usually steering.
    this.minis.addEventListener('touchend', (e) => {
      e.preventDefault();
      for (const f of Array.from(e.changedTouches)) {
        const b = button(f.target as Element);
        if (b && b === button(document.elementFromPoint(f.clientX, f.clientY))) tap(b);
      }
    }, { passive: false });
    // The advice is given once, not after every menu.
    $(r, '.rotate').addEventListener('animationend', (e) => (e.currentTarget as HTMLElement).classList.add('hide'));
    r.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

/** The phone must not take a thumb away for a swipe, a zoom or a long press of its own. */
const keep = (n: HTMLElement) => n.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });

/** Handlebar seen from above. */
const wheelArt = () => html`<svg viewBox="0 0 120 70" aria-hidden="true"><path d="M12 48C24 30 40 28 60 28s36 2 48 20" fill="none" stroke="#0b1511" stroke-width="17" stroke-linecap="round"/><path d="M12 48C24 30 40 28 60 28s36 2 48 20" fill="none" stroke="#dfe5e2" stroke-width="8" stroke-linecap="round"/><path d="M9 52l12-15M111 52 99 37" stroke="#0b1511" stroke-width="20" stroke-linecap="round"/><path d="M9 52l12-15" stroke="#e01f26" stroke-width="12" stroke-linecap="round"/><path d="M111 52 99 37" stroke="#1463d8" stroke-width="12" stroke-linecap="round"/><circle cx="60" cy="26" r="17" fill="#ffc21c" stroke="#0b1511" stroke-width="5"/><circle cx="60" cy="26" r="9" fill="#fff7d0" stroke="#0b1511" stroke-width="3"/></svg>`;
