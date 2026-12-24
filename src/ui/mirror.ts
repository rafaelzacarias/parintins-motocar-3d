/**
 * The mirror: where the driver's looks are chosen, for a new game (title.ts) and later at Seu Zeca's (shop.ts). It shows every
 * change on the 3D driver at once; what is kept is up to whoever hung it there.
 */
import type { Team } from '../core/contracts';
import { tr } from '../core/lang';
import { Rng } from '../core/rng';
import { type DriverLook, LOOKS, type Option, randomLook, shade, type Swatch } from '../vehicle/look';
import { $, el, hex, html, type Raw } from './dom';
import { bottomSvg, driverFace, topSvg } from './driver';
import { t, type StrKey } from './i18n';
import { icon } from './icons';
import type { Stage } from './stage';

type Tab = 'body' | 'hair' | 'wear';
type Key = keyof DriverLook;
const TABS: [Tab, string, StrKey, Key[]][] = [
  ['body', 'pax', 'lookBody', ['sex', 'skin']],
  ['hair', 'comb', 'lookHair', ['hair', 'dye']],
  ['wear', 'shirt', 'lookWear', ['hat', 'top', 'cloth', 'bottom']],
];

export class Mirror {
  look!: DriverLook;
  private team!: Team;
  private tab: Tab = 'body';
  private node!: HTMLElement;
  private readonly rng = new Rng((Date.now() & 0xffffff) | 1);

  constructor(private stage: Stage, private changed: (look: DriverLook) => void = () => {}) {}

  /** Builds it for somebody and shows them on screen. */
  hang(look: DriverLook, team: Team): HTMLElement {
    this.look = look;
    this.team = team;
    const n = el(html`<div class="mir"><div class="mir-top"><div class="mir-tabs" role="tablist">${TABS.map(([id, ic, k]) => html`<button role="tab" data-a="part" data-v="${id}">${icon(ic)}${t(k)}</button>`)}</div><button class="btn sm mir-dice" data-a="dice">${icon('dice')}${t('dice')}</button></div><div class="mir-rows scroll"></div></div>`);
    n.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      if (b?.dataset.a === 'part' && b.dataset.v !== this.tab) {
        this.stage.sfx('uiSelect');
        this.tab = b.dataset.v as Tab;
        this.fill();
        this.show();
      } else if (b?.dataset.a === 'set') this.set({ ...this.look, [b.dataset.k!]: b.dataset.v }, `[data-k="${b.dataset.k}"][data-v="${b.dataset.v}"]`);
      else if (b?.dataset.a === 'dice') this.set(randomLook(this.rng, this.look));
    });
    this.node = n;
    this.fill();
    this.show();
    return n;
  }

  private set(look: DriverLook, focus?: string) {
    this.stage.sfx('uiSelect');
    this.look = look;
    this.fill();
    if (focus) this.stage.focus.refocus(focus);
    this.changed(look);
    this.show();
  }

  /** Bare-headed while it is about the face or the hair: a helmet would hide what is being chosen. */
  show() {
    this.stage.cb.onTryLook(this.tab === 'wear' ? this.look : { ...this.look, hat: 'nada' }, this.team);
  }

  private fill() {
    const n = this.node, l = this.look, rows = $(n, '.mir-rows'), y = rows.scrollTop;
    n.querySelectorAll<HTMLElement>('[data-a="part"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.v === this.tab)));
    const keys = TABS.find(([id]) => id === this.tab)![3];
    rows.dataset.t = this.tab;
    rows.replaceChildren(...keys.map((k) => el(k === 'cloth' && l.top === 'boi' ? html`<p class="mir-note">${icon('shirt')}${t('clothOx')}</p>` : html`<section><h4>${t(k)}</h4><div class="${'hex' in LOOKS[k][0] ? 'mir-dots' : `mir-grid ${k}`}" role="radiogroup" aria-label="${t(k)}">${LOOKS[k].map((o) => this.option(k, o))}</div></section>`)));
    rows.scrollTop = y;
  }

  private option(k: Key, o: Option): Raw {
    const on = html`data-a="set" data-k="${k}" data-v="${o.id}" role="radio" aria-checked="${String(this.look[k] === o.id)}"`;
    if ('hex' in o) return html`<button ${on} aria-label="${tr(o.name)}" title="${tr(o.name)}" style="--c:${hex(shade(o as Swatch, this.team))}"></button>`;
    return html`<button ${on}>${this.picture(k, { ...this.look, [k]: o.id })}<b>${tr(o.name)}</b></button>`;
  }

  private picture(k: Key, l: DriverLook): Raw {
    if (k === 'top') return topSvg(l, this.team);
    if (k === 'bottom') return bottomSvg(l, this.team);
    return driverFace(k === 'hat' ? l : { ...l, hat: 'nada' }, this.team, true);
  }
}
