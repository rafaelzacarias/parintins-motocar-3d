/** Comic-strip balloon over whoever is talking in the street. */
import type { HudState } from './contracts';
import { $, anim, el, html } from './dom';

export interface Size {
  w: number;
  h: number;
}

/** Share of the screen kept free around its middle on phones: the road and the motocar. */
const LANE = 0.25;
/** Pixels between the balloon and the head, where the tail goes. */
const TAIL = 12;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Where a balloon goes on a stage for somebody whose head is at (x, y), in pixels. It opens away from `mid`, the middle of the
 * road, so it hides the pavement instead, and stays readable at the edge after its owner has gone by. `lane` is the width
 * around the middle that has to stay free. `tail` is how far along the balloon its tail hangs.
 */
export function berth(x: number, y: number, left: boolean, b: Size, stage: Size, mid: number, lane = 0): { x: number; y: number; tail: number } {
  const want = left ? Math.min(x + b.w * 0.18, mid - lane / 2) - b.w : Math.max(x - b.w * 0.18, mid + lane / 2);
  const bx = clamp(want, 0, Math.max(0, stage.w - b.w));
  return { x: bx, y: clamp(y - b.h - TAIL, 0, Math.max(0, stage.h - b.h - TAIL)), tail: clamp(x - bx, 16, b.w - 16) };
}

export class Balloon {
  /** The part of the screen balloons may use; its insets are in the stylesheets. */
  readonly root = el(html`<div class="talk"><div class="say hide"><div class="say-b"><b></b><span role="status"></span></div><svg class="say-t" viewBox="0 0 26 20" aria-hidden="true"><path d="M3 0C5 8 13 16 24 19 18 12 17 6 17 0"/></svg></div></div>`);
  private say = $(this.root, '.say');
  private id = 0;
  private left = false;
  private size: Size = { w: 0, h: 0 };
  private stage = { x: 0, y: 0, w: 0, h: 0 };
  private pop: Animation | null = null;

  constructor() {
    // A receipt or a toast may arrive in the middle of a sentence. Room that comes back is for the next one: this one is being read.
    new ResizeObserver(() => {
      const s = this.measure();
      if (s.w && (s.w < this.stage.w || s.h < this.stage.h)) this.stage = s;
    }).observe(this.root);
  }

  update(s: HudState['speech'], compact: boolean) {
    if (!s || (compact && s.minor)) {
      if (this.id) this.say.classList.add('hide');
      this.id = 0;
      return;
    }
    if (s.id !== this.id) this.open(s);
    const { stage: r } = this;
    const at = berth(s.x * innerWidth - r.x, s.y * innerHeight - r.y, this.left, this.size, r, innerWidth / 2 - r.x, compact ? innerWidth * LANE : 0);
    this.say.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`;
    this.say.style.setProperty('--tail', `${at.tail.toFixed(1)}px`);
    // It leans towards the speaker.
    this.say.classList.toggle('lean', at.tail > this.size.w / 2);
  }

  /** The screen changed: whatever is up is laid out again. */
  reset() {
    this.id = 0;
  }

  private measure() {
    const r = this.root.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }

  private open(s: NonNullable<HudState['speech']>) {
    const n = this.say;
    this.id = s.id;
    // The side is settled once: a balloon that jumps across the road cannot be read. Passengers sit in the very middle.
    this.left = s.aboard || s.x < 0.5;
    $(n, 'b').textContent = s.name;
    $(n, 'span').textContent = s.text;
    n.style.setProperty('--sc', s.color);
    // Measured at full size: the last one may still be popping up.
    this.pop?.cancel();
    n.style.width = '';
    n.classList.remove('hide');
    // Balanced lines are shorter than the box they were broken for.
    const body = $(n, '.say-b'), css = getComputedStyle(body);
    const spare = body.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - $(n, 'span').getBoundingClientRect().width;
    if (spare > 2) n.style.width = `${Math.ceil(n.offsetWidth - spare + 1)}px`;
    this.stage = this.measure();
    this.size = { w: n.offsetWidth, h: n.offsetHeight };
    this.pop = anim(body, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240, 'cubic-bezier(.2,1.6,.4,1)');
  }
}
