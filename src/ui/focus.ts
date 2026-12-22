/** Modal layers plus spatial focus navigation shared by keyboard and gamepad. */
import type { SfxName } from '../core/contracts';

export type Dir = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back';

export interface Layer {
  root: HTMLElement;
  back?: () => void;
  /** Return true when the layer consumed the direction itself. */
  nav?: (d: Dir) => boolean;
  /** Selector of the element focused when the layer opens. */
  initial?: string;
  /** Let every key except Escape through (photo mode). */
  passKeys?: boolean;
  /** Let Tab reach the game (it toggles the phone). */
  passTab?: boolean;
  /** Focused element to return to once the layer above closes. */
  last?: HTMLElement | null;
}

const KEYS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', KeyE: 'ok', Escape: 'back', Backspace: 'back',
};
const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),[tabindex="0"]';

export class Focus {
  private stack: Layer[] = [];
  private lastDir: Dir | null = null;
  private lastAt = 0;
  private lastSrc = '';
  /** Keys first pressed inside a menu; auto-repeat of a throttle key held since driving is ignored. */
  private own = new Set<string>();

  constructor(private host: HTMLElement, private sfx: (n: SfxName) => void) {
    // Capture phase: while a menu is open the game must not see the keys the menu consumed.
    addEventListener('keydown', this.onKey, true);
    addEventListener('keyup', (e) => this.own.delete(e.code), true);
    host.addEventListener('pointermove', () => this.byPointer(), { passive: true });
    host.addEventListener('pointerdown', () => this.byPointer(), { passive: true });
  }

  get top(): Layer | undefined {
    return this.stack[this.stack.length - 1];
  }

  open(l: Layer) {
    this.close(l.root);
    const under = this.top;
    if (under) under.last = under.root.contains(document.activeElement) ? (document.activeElement as HTMLElement) : under.last;
    this.stack.push(l);
    this.refocus();
  }

  close(root: HTMLElement) {
    const i = this.stack.findIndex((l) => l.root === root);
    if (i < 0) return;
    this.stack.splice(i, 1);
    if (root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    if (i === this.stack.length) this.refocus();
  }

  /** Puts focus somewhere sensible inside the top layer (after opening or re-rendering). */
  refocus(sel?: string) {
    const l = this.top;
    if (!l) return;
    if (!sel && l.root.contains(document.activeElement) && document.activeElement !== l.root) return;
    const back = !sel && l.last?.isConnected ? l.last : null;
    const n = back ?? ((sel ?? l.initial) ? l.root.querySelector<HTMLElement>(sel ?? l.initial!) : null);
    (n ?? this.items(l)[0])?.focus({ preventScroll: true });
  }

  private byPointer() {
    if (this.host.classList.contains('kb')) this.host.classList.remove('kb');
  }

  private items(l: Layer): HTMLElement[] {
    return [...l.root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.getClientRects().length > 0 && !n.closest('[inert]'));
  }

  private onKey = (e: KeyboardEvent) => {
    const l = this.top;
    if (!l || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Tab') {
      if (l.passTab || l.passKeys) return;
      e.preventDefault();
      e.stopPropagation();
      this.host.classList.add('kb');
      const it = this.items(l);
      if (!it.length) return;
      const i = it.indexOf(document.activeElement as HTMLElement);
      this.go(it[(i + (e.shiftKey ? -1 : 1) + it.length) % it.length]);
      return;
    }
    const d = KEYS[e.code];
    if (!d || (l.passKeys && d !== 'back')) return;
    const range = (document.activeElement as HTMLInputElement | null)?.type === 'range' && l.root.contains(document.activeElement);
    e.stopPropagation();
    if (range && (d === 'left' || d === 'right') && e.code.startsWith('Arrow')) {
      this.host.classList.add('kb');
      return;
    }
    e.preventDefault();
    if (!e.repeat) this.own.add(e.code);
    else if (d === 'ok' || d === 'back' || !this.own.has(e.code)) return;
    this.dispatch(d, 'key');
  };

  nav(d: Dir) {
    this.dispatch(d, 'nav');
  }

  /** The same press may arrive twice (native key and nav()); the second source is ignored. */
  private dispatch(d: Dir, src: string) {
    const now = performance.now();
    if (d === this.lastDir && src !== this.lastSrc && now - this.lastAt < 90) return;
    this.lastDir = d;
    this.lastAt = now;
    this.lastSrc = src;
    const l = this.top;
    if (!l) return;
    this.host.classList.add('kb');
    if (l.nav?.(d)) return;
    if (d === 'back') {
      l.back?.();
      return;
    }
    const cur = l.root.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    if (d === 'ok') {
      if (cur && cur !== l.root) cur.click();
      else this.refocus();
      return;
    }
    if (!cur || cur === l.root) {
      this.refocus();
      return;
    }
    if (cur instanceof HTMLInputElement && cur.type === 'range' && (d === 'left' || d === 'right')) {
      if (d === 'left') cur.stepDown(Math.max(1, Math.round(Number(cur.dataset.jump ?? 1))));
      else cur.stepUp(Math.max(1, Math.round(Number(cur.dataset.jump ?? 1))));
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const n = this.pick(cur, d, this.items(l));
    if (n) this.go(n);
  }

  private go(n: HTMLElement) {
    n.focus({ preventScroll: true });
    n.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    this.sfx('uiMove');
  }

  private pick(cur: HTMLElement, d: Dir, all: HTMLElement[]): HTMLElement | null {
    const c = cur.getBoundingClientRect();
    const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
    const vertical = d === 'up' || d === 'down';
    const sign = d === 'down' || d === 'right' ? 1 : -1;
    let best: HTMLElement | null = null, score = Infinity;
    for (const n of all) {
      if (n === cur) continue;
      const r = n.getBoundingClientRect();
      const nx = r.left + r.width / 2, ny = r.top + r.height / 2;
      const along = (vertical ? ny - cy : nx - cx) * sign;
      if (along < 4) continue;
      const edge = Math.max(0, vertical ? (sign > 0 ? r.top - c.bottom : c.top - r.bottom) : sign > 0 ? r.left - c.right : c.left - r.right);
      const gap = vertical ? Math.max(0, r.left - c.right, c.left - r.right) : Math.max(0, r.top - c.bottom, c.top - r.bottom);
      const off = Math.abs(vertical ? nx - cx : ny - cy);
      const s = edge + gap * 2.5 + off * 0.25 + along * 0.15;
      if (s < score) {
        score = s;
        best = n;
      }
    }
    return best;
  }
}
