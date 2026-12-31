/** Seu Zeca's garage. The right side of the screen stays clear for the 3D motocar. */
import type { HornType } from '../core/contracts';
import { tr } from '../core/lang';
import { ACCESSORIES, HORNS, PAINTS, UPGRADES } from '../game/data';
import type { UpgradeDef, UpgradeId, VehicleStats } from '../game/types';
import type { AccessoryId, PaintId } from '../vehicle/contracts';
import { specsOf, type SpecId } from '../vehicle/tune';
import type { ShopState } from './contracts';
import { $, anim, dec, el, html, money, roll, type Raw } from './dom';
import { t, type StrKey } from './i18n';
import { icon, UPGRADE_ICON } from './icons';
import { Mirror } from './mirror';
import { actions, type Stage } from './stage';

type Tab = 'up' | 'paint' | 'horn' | 'extras' | 'look';
const STATS: [keyof VehicleStats, StrKey][] = [
  ['speed', 'statSpeed'], ['accel', 'statAccel'], ['grip', 'statGrip'], ['braking', 'statBraking'], ['stability', 'statStability'], ['capacity', 'statCapacity'], ['protection', 'statProtection'], ['comfort', 'statComfort'],
];

const SPEC_KEYS: Record<SpecId, StrKey> = {
  topSpeed: 'spTopSpeed', pull: 'spPull', road: 'spRoad', loose: 'spLoose', brake: 'spBrake', shock: 'spShock', roll: 'spRoll', comfort: 'spComfort', litres: 'spLitres', slots: 'spSlots',
  pay: 'spPay', hold: 'spHold', tight: 'spTight', seats: 'spSeats', tips: 'spTips', boost: 'spBoost', kick: 'spKick', fame: 'spFame',
};

export class Shop {
  private s: ShopState | null = null;
  private tab: Tab = 'up';
  private sel: UpgradeId = 'engine';
  private node: HTMLElement | null = null;
  private readonly mirror: Mirror;

  constructor(private stage: Stage) {
    this.mirror = new Mirror(stage, (l) => {
      this.s!.look = l;
      stage.cb.onLook(l);
    });
  }

  show(s: ShopState) {
    const old = this.s;
    // The game mutates its loadout in place; keep a copy to know what just changed.
    this.s = { ...s, loadout: { ...s.loadout } };
    if (!this.node) {
      this.tab = 'up';
      this.render();
      return;
    }
    const focus = this.focusKey();
    this.fill();
    this.stage.focus.refocus(focus);
    if (old && old.money !== s.money) roll($(this.node, '.sp-cash span'), old.money, s.money, 600, money);
    if (old) {
      for (const u of UPGRADES) {
        if (s.loadout[u.id] <= old.loadout[u.id]) continue;
        const row = this.node.querySelector(`[data-id="${u.id}"] .tiers i:nth-child(${s.loadout[u.id]})`);
        if (row) anim(row, [{ transform: 'scale(3)', filter: 'brightness(3)' }, { transform: 'none', filter: 'none' }], 520, 'cubic-bezier(.2,1.6,.4,1)');
        const d = this.node.querySelector('.det-now');
        if (d) anim(d, [{ transform: 'scale(.92)', filter: 'brightness(1.8)' }, { transform: 'none', filter: 'none' }], 420);
      }
    }
  }

  hide() {
    if (!this.s) return;
    this.s = null;
    this.node = null;
    this.stage.unmount('shop');
  }

  relang() {
    if (this.s) this.render();
  }

  private focusKey(): string | undefined {
    const a = document.activeElement as HTMLElement | null;
    if (!a || !this.node?.contains(a)) return undefined;
    if (a.dataset.id) return `[data-a="${a.dataset.a}"][data-id="${a.dataset.id}"]`;
    return a.dataset.a ? `[data-a="${a.dataset.a}"]` : undefined;
  }

  /** Only asks: the game fades out and calls hideShop() itself, or ignores us while it is busy. */
  private leave = () => {
    this.stage.sfx('uiBack');
    this.stage.cb.onCloseShop();
  };

  private render() {
    const tab = (id: Tab, ic: string, k: StrKey) => html`<button role="tab" data-a="tab" data-t="${id}">${icon(ic)}${t(k)}</button>`;
    const n = el(html`<section class="scr shop"><div class="sp-panel"><header class="sp-head"><div class="sp-sign"><h2>${t('shop')}</h2><small>${t('shopSub')}</small></div><b class="sp-cash">${icon('coin')}<span></span></b></header>
      <nav class="sp-tabs" role="tablist">${tab('up', 'garage', 'tabUpgrades')}${tab('paint', 'paint', 'tabPaint')}${tab('horn', 'horn', 'tabHorn')}${tab('extras', 'feather', 'tabExtras')}${tab('look', 'mirror', 'tabMirror')}</nav>
      <div class="sp-body"></div>
      <footer class="sp-foot"></footer></div></section>`);
    actions(n, {
      tab: (b) => {
        if (b.dataset.t === this.tab) return;
        this.stage.sfx('uiSelect');
        // Step back from the mirror to see the motocar again.
        if (this.tab === 'look') this.stage.cb.onTryLook(null, this.s!.loadout.team);
        this.tab = b.dataset.t as Tab;
        this.fill();
      },
      pick: (b) => {
        if (b.dataset.id === this.sel) {
          // A second press goes straight to the buy button, which suits gamepads.
          this.stage.focus.refocus('.det [data-a="buy"]');
          return;
        }
        this.stage.sfx('uiMove');
        this.select(b.dataset.id as UpgradeId);
      },
      buy: (b) => this.buy(b, () => this.stage.cb.onBuy(this.sel)),
      paint: (b) => this.buy(b, () => this.stage.cb.onPaint(b.dataset.id as PaintId)),
      horn: (b) => this.buy(b, () => this.stage.cb.onHorn(b.dataset.id as HornType)),
      extra: (b) => this.buy(b, () => this.stage.cb.onAccessory(b.dataset.id as AccessoryId)),
      repair: (b) => this.buy(b, () => this.stage.cb.onRepair()),
      end: (b) => {
        if (b.getAttribute('aria-disabled') === 'true') return this.stage.deny(b);
        this.stage.sfx('uiSelect');
        this.stage.cb.onEndDay();
      },
      leave: this.leave,
    });
    n.addEventListener('focusin', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a="pick"]');
      if (b && b.dataset.id !== this.sel) this.select(b.dataset.id as UpgradeId);
    });
    this.node = n;
    this.fill();
    this.stage.mount('shop', n, { back: this.leave, initial: `[data-a="pick"][data-id="${this.sel}"]` });
  }

  private buy(b: HTMLElement, go: () => void) {
    if (b.getAttribute('aria-disabled') === 'true') {
      this.stage.deny(b);
      return;
    }
    // The game answers with its own purchase sound.
    go();
  }

  private select(id: UpgradeId) {
    this.sel = id;
    this.node!.querySelectorAll<HTMLElement>('[data-a="pick"]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.id === id)));
    const d = this.node!.querySelector('.det');
    if (d) d.replaceWith(this.detail());
  }

  private fill() {
    const n = this.node!, s = this.s!;
    n.querySelectorAll<HTMLElement>('.sp-tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === this.tab)));
    $(n, '.sp-cash span').textContent = money(s.money);
    const b = $(n, '.sp-body');
    // After a purchase the list stays where it was.
    const same = b.dataset.t === this.tab, y = same ? (b.querySelector('.scroll')?.scrollTop ?? 0) : 0;
    b.dataset.t = this.tab;
    const only = { paint: () => this.paints(), horn: () => this.horns(), extras: () => this.extras(), look: () => this.mirror.hang(s.look, s.loadout.team) };
    if (this.tab === 'up') b.replaceChildren(this.list(), this.detail());
    else b.replaceChildren(only[this.tab]());
    const list = $(b, '.scroll');
    list.classList.toggle('still', same);
    list.scrollTop = y;

    // Short of cash? The game still does a partial repair for whatever is left.
    const fine = s.repairCost <= 0, short = s.repairCost > s.money, broke = s.money <= 0;
    $(n, '.sp-foot').replaceChildren(el(html`<div class="fx"><div class="cond ${s.health < 0.35 ? 'low' : ''}"><span>${icon('garage')}${t('condition')} <b>${Math.round(s.health * 100)}%</b></span><span class="bar"><i style="transform:scaleX(${s.health})"></i></span></div>
      <button class="btn sm ${fine ? 'wood' : 'green'}" data-a="repair" ${fine || broke ? html`aria-disabled="true"` : ''}>${icon('garage')}${fine ? t('repairOk') : html`${t(short ? 'patch' : 'repair')} · ${money(Math.min(s.repairCost, Math.max(0, s.money)))}`}</button></div>`), el(html`<div class="fx"><button class="btn blue sm" data-a="end" ${s.canEndDay ? '' : html`aria-disabled="true" title="${t('endDayNo')}"`}>${icon('moon')}${t('endDay')}</button><button class="btn" data-a="leave">${icon('arrow')}${t('leave')}</button></div>`));
  }

  private list(): HTMLElement {
    const s = this.s!;
    return el(html`<div class="ups scroll">${UPGRADES.map((u) => {
      const cur = s.loadout[u.id], next = u.tiers[cur + 1];
      return html`<button data-a="pick" data-id="${u.id}" aria-pressed="${String(u.id === this.sel)}"><span class="up-ic">${icon(UPGRADE_ICON[u.id])}</span><span class="up-t"><b>${tr(u.name)}</b><span class="tiers">${u.tiers.slice(1).map((_, i) => html`<i class="${i < cur ? 'on' : ''}"></i>`)}</span></span>${next ? html`<span class="up-c ${next.cost > s.money ? 'no' : ''}">${money(next.cost)}</span>` : html`<span class="up-c max">${icon('check')}</span>`}</button>`;
    })}</div>`);
  }

  private detail(): HTMLElement {
    const s = this.s!;
    const u = UPGRADES.find((x) => x.id === this.sel) as UpgradeDef;
    const cur = s.loadout[u.id], next = u.tiers[cur + 1];
    const after = next ? s.preview(u.id) : s.stats;
    const short = next ? next.cost - s.money : 0;
    const stat = ([k, label]: [keyof VehicleStats, StrKey]): Raw => {
      const a = Math.round(s.stats[k]), b = Math.round(after[k]), d = b - a;
      return html`<div class="stat ${d > 0 ? 'up' : d < 0 ? 'dn' : ''}"><span>${t(label)}</span><b>${b}${d ? html`<em>${d > 0 ? '+' : '−'}${Math.abs(d)}</em>` : ''}</b><span class="sbar"><i style="width:${Math.max(a, b)}%"></i><u style="width:${Math.min(a, b)}%"></u></span></div>`;
    };
    // The bars mix several things into one; this is what the part itself does.
    const now = specsOf(u.id, s.loadout), then = next ? specsOf(u.id, { ...s.loadout, [u.id]: cur + 1 }) : now;
    const spec = (a: (typeof now)[number], i: number): Raw => {
      const b = then[i], d = (b.value - a.value) * (a.less ? -1 : 1), show = (x: typeof a) => `${dec(x.value, x.digits)}${x.unit}`;
      return html`<li class="${d > 0 ? 'up' : d < 0 ? 'dn' : ''}"><span>${t(SPEC_KEYS[a.id])}</span><b>${d ? html`${show(a)} ${icon('arrow')} ${show(b)}` : show(a)}</b></li>`;
    };
    return el(html`<div class="det paper"><div class="det-h"><span class="det-ic">${icon(UPGRADE_ICON[u.id])}</span><div><h3>${tr(u.name)}</h3><p>${tr(u.desc)}</p></div></div>
      <div class="det-go"><div class="det-now"><small>${t('now')}</small><b>${tr(u.tiers[cur].name)}</b><span>${tr(u.tiers[cur].effect)}</span></div>${next ? html`<span class="det-ar">${icon('arrow')}</span><div class="det-next"><small>${t('next')}</small><b>${tr(next.name)}</b><span>${tr(next.effect)}</span></div>` : html`<div class="det-max">${icon('trophy')}<span>${t('maxed')}</span></div>`}</div>
      <ul class="specs">${now.map(spec)}</ul>
      <div class="stats">${STATS.map(stat)}</div>
      ${next ? html`<button class="btn ${short > 0 ? '' : 'green'} det-buy" data-a="buy" ${short > 0 ? html`aria-disabled="true"` : ''}><span>${short > 0 ? t('missing', { m: money(short) }) : t('buy')}</span><b>${money(next.cost)}</b></button>` : html`<button class="btn wood det-buy" data-a="buy" aria-disabled="true">${icon('check')}${t('maxTag')}</button>`}</div>`);
  }

  private tag(owned: boolean, used: boolean, cost: number, buy: StrKey): Raw {
    const s = this.s!;
    return used ? html`<span class="own used">${icon('check')}${t('inUse')}</span>` : owned ? html`<span class="own">${t('use')}</span>` : html`<span class="own ${cost > s.money ? 'no' : 'buy'}">${cost > s.money ? t('missing', { m: money(cost - s.money) }) : `${t(buy)} · ${money(cost)}`}</span>`;
  }

  private paints(): HTMLElement {
    const s = this.s!;
    return el(html`<div class="paints scroll"><p class="sp-note">${t('paintTry')}</p><div class="pgrid">${PAINTS.map((p, i) => {
      const own = s.ownedPaints.includes(p.id) || p.cost === 0, use = s.loadout.paint === p.id;
      return html`<button data-a="paint" data-id="${p.id}" ${!own && p.cost > s.money ? html`aria-disabled="true"` : ''} aria-pressed="${String(use)}" style="--a:${p.swatch[0]};--b:${p.swatch[1]};--i:${i}"><span class="sw"></span><b>${tr(p.name)}</b>${this.tag(own, use, p.cost, 'buyPaint')}</button>`;
    })}</div></div>`);
  }

  private horns(): HTMLElement {
    const s = this.s!;
    const ic: Record<HornType, string> = { bibi: 'horn', boi: 'boi', barco: 'boat', toada: 'sound' };
    return el(html`<div class="horns scroll"><p class="sp-note">${t('hornTry')}</p>${HORNS.map((h, i) => {
      const own = s.ownedHorns.includes(h.id) || h.cost === 0, use = s.loadout.horn === h.id;
      return html`<button data-a="horn" data-id="${h.id}" ${!own && h.cost > s.money ? html`aria-disabled="true"` : ''} aria-pressed="${String(use)}" style="--i:${i}"><span class="up-ic">${icon(ic[h.id])}</span><b>${tr(h.name)}</b>${this.tag(own, use, h.cost, 'buyHorn')}</button>`;
    })}</div>`);
  }

  /** Unlike paint and horn these add up, so pressing one in use takes it off. */
  private extras(): HTMLElement {
    const s = this.s!;
    return el(html`<div class="extras scroll"><p class="sp-note">${t('extrasTry')}</p>${ACCESSORIES.map((x, i) => {
      const own = s.ownedAccessories.includes(x.id), use = s.loadout.accessories.includes(x.id);
      return html`<button data-a="extra" data-id="${x.id}" ${!own && x.cost > s.money ? html`aria-disabled="true"` : ''} aria-pressed="${String(use)}" style="--i:${i}"><span class="up-ic">${icon(x.id)}</span><b>${tr(x.name)}</b>${use ? html`<span class="own used">${icon('check')}${t('takeOff')}</span>` : this.tag(own, false, x.cost, 'buyHorn')}<small>${tr(x.desc)}</small></button>`;
    })}</div>`);
  }
}
