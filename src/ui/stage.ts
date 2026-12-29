/** Mounts and removes full-screen surfaces, and carries what every screen needs. */
import type { SfxName } from '../core/contracts';
import type { Settings } from '../game/types';
import type { UiCallbacks } from './contracts';
import { anim, el, html, raw, type Raw } from './dom';
import { Focus, type Layer } from './focus';

export type Surface = 'loading' | 'title' | 'offline' | 'slots' | 'team' | 'look' | 'difficulty' | 'phone' | 'request' | 'shop' | 'pause' | 'settings' | 'controls' | 'layout' | 'photo' | 'album' | 'dialogue' | 'summary' | 'ending' | 'confirm';

export class Stage {
  readonly focus: Focus;
  private open = new Map<Surface, HTMLElement>();
  /** Phones and small windows: say less, one thing at a time, and nothing over the road. */
  compact = false;
  /** Re-renders whatever is on screen; set by the owner. */
  onChange: () => void = () => {};

  constructor(readonly root: HTMLElement, readonly cb: UiCallbacks, public settings: Settings, readonly applySettings: (s: Settings, fromUser: boolean) => void) {
    this.focus = new Focus(root, (n) => cb.sfx(n));
  }

  sfx(n: SfxName) {
    this.cb.sfx(n);
  }

  mount(name: Surface, node: HTMLElement, layer: Omit<Layer, 'root'> = {}) {
    const old = this.open.get(name);
    if (old) {
      this.focus.close(old);
      old.remove();
    }
    this.open.delete(name);
    this.open.set(name, node);
    this.root.append(node);
    this.focus.open({ root: node, ...layer });
    this.sync();
  }

  unmount(name: Surface, now = false) {
    const n = this.open.get(name);
    if (!n) return;
    this.open.delete(name);
    this.focus.close(n);
    if (now) n.remove();
    else {
      n.classList.add('out');
      n.setAttribute('inert', '');
      setTimeout(() => n.remove(), 320);
    }
    this.sync();
  }

  has(name: Surface) {
    return this.open.has(name);
  }

  get blocking() {
    return this.open.size > 0;
  }

  private sync() {
    this.root.dataset.open = [...this.open.keys()].join(' ');
    this.onChange();
  }

  /** Small yes / no card on top of everything. `careful`: there is no way back, so a stray Enter must not say yes. */
  confirm(o: { title: string; text: string; art?: Raw; yes: string; no: string; tone?: 'red' | 'blue' | 'green'; careful?: boolean }): Promise<boolean> {
    return new Promise((done) => {
      const n = el(html`<section class="scr confirm"><div class="cf-card" role="alertdialog" aria-modal="true" aria-label="${o.title}">${o.art ? html`<div class="cf-art">${o.art}</div>` : ''}<h2>${o.title}</h2><p>${o.text}</p><div class="cf-row"><button class="btn wood" data-v="0">${o.no}</button><button class="btn ${o.tone ?? 'red'}" data-v="1">${o.yes}</button></div></div></section>`);
      const end = (v: boolean) => {
        this.sfx(v ? 'uiSelect' : 'uiBack');
        this.unmount('confirm');
        done(v);
      };
      n.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-v]');
        if (b) end(b.dataset.v === '1');
      });
      this.mount('confirm', n, { back: () => end(false), initial: `[data-v="${o.careful ? 0 : 1}"]` });
    });
  }

  /** "No can do": shake plus the deny sound. */
  deny(n: Element) {
    this.sfx('uiDeny');
    anim(n, [{ transform: 'translateX(-.4rem)' }, { transform: 'translateX(.4rem)' }, { transform: 'translateX(-.25rem)' }, { transform: 'none' }], 300);
  }
}

/** Delegated clicks on `[data-a]` buttons. */
export function actions(n: HTMLElement, map: Record<string, (b: HTMLElement) => void>) {
  n.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
    if (b && n.contains(b)) map[b.dataset.a!]?.(b);
  });
}

/** String of festival flags hung across the top of a screen. */
export function bunting(): Raw {
  const cols = ['#e01f26', '#fff3dc', '#1463d8', '#ffc21c', '#2f9e55'];
  let flags = '', rope = '';
  const span = 400;
  for (let s = 0; s < 4; s++) {
    rope += `M${s * span} 8q${span / 2} 84 ${span} 0`;
    for (let i = 0; i < 11; i++) {
      const u = (i + 0.5) / 11, x = s * span + u * span, y = 8 + 84 * 2 * u * (1 - u);
      const r = (0.5 - u) * 30;
      flags += `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(1)})" d="M-14 0h28v30L0 20-14 30z" fill="${cols[(i + s * 2) % 5]}" stroke="#0b1511" stroke-width="2.500" stroke-linejoin="round"/>`;
    }
  }
  return html`<svg class="bunting" viewBox="0 0 1600 90" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="${rope}" fill="none" stroke="#0b1511" stroke-width="3"/>${raw(flags)}</svg>`;
}
