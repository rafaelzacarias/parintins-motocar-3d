/** "Zap do Frete": the job board, city map, active job and help, inside a phone that slides in from the right. */
import { JOBS } from '../game/data';
import type { JobOffer } from '../game/types';
import type { Layout } from '../world/layout';
import { badge, BigMap, type CityBase, hexOf, lum, PLACE_COLOR } from './citymap';
import type { HudState, JobHud, JobRequest } from './contracts';
import { motocarSvg } from './art';
import { $, clock, dist, el, html, money, signed, type Raw } from './dom';
import { KEEP_KEYS, t, type StrKey } from './i18n';
import { icon, PLACE_ICON } from './icons';
import { actions, type Stage } from './stage';

type Tab = 'jobs' | 'map' | 'active' | 'help';
const TABS: { id: Tab; ic: string; k: StrKey }[] = [
  { id: 'jobs', ic: 'box', k: 'tabJobs' }, { id: 'map', ic: 'map', k: 'tabMap' }, { id: 'active', ic: 'flag', k: 'tabActive' }, { id: 'help', ic: 'help', k: 'tabHelp' },
];
export interface PhoneState {
  offers: JobOffer[];
  active: JobHud | null;
  money: number;
}

export const disc = (ic: string, color: number, cls = ''): Raw => html`<span class="disc ${cls} ${lum(hexOf(color)) > 0.6 ? 'lite' : ''}" style="--jc:${hexOf(color)}">${icon(ic)}</span>`;

export class Phone {
  private s: PhoneState | null = null;
  private tab: Tab = 'jobs';
  private node: HTMLElement | null = null;
  private map: BigMap;
  private ro: ResizeObserver | null = null;
  private hot: string | null = null;
  private dismissRequest?: () => void;

  constructor(private stage: Stage, base: CityBase, private layout: Layout, private hud: () => HudState | null) {
    this.map = new BigMap(base, layout);
  }

  show(s: PhoneState) {
    const again = this.s && this.node;
    this.s = s;
    if (again) {
      this.body();
      return;
    }
    this.tab = s.active ? 'active' : 'jobs';
    this.hot = null;
    this.render();
  }

  hide() {
    if (!this.s) return;
    this.s = null;
    this.node = null;
    this.ro?.disconnect();
    this.stage.root.classList.remove('mapping');
    this.stage.unmount('phone');
  }

  relang() {
    if (this.s) this.render();
  }

  request(o: JobRequest): Promise<boolean> {
    this.hideRequest();
    return new Promise((done) => {
      const n = el(html`<section class="scr confirm request">
        <div class="rq-card" role="alertdialog" aria-modal="true" aria-labelledby="rq-app rq-sender" aria-describedby="rq-message">
          <header class="ph-head"><span class="ph-av">${motocarSvg('mc')}</span><h2 id="rq-app">${t('phone')}</h2></header>
          <div class="ph-body scroll">
            <div class="rq-bubble"><h3 id="rq-sender">${o.name}</h3>
              <div id="rq-message"><p>${o.text}</p>
                ${o.bonus > 0 && html`<b class="rq-bonus">${icon('coin')}${t('bonus')} ${signed(o.bonus)}</b>`}
              </div>
            </div>
          </div>
          <footer><button class="btn wood" data-a="no">${o.no}</button><button class="btn" data-a="yes">${o.yes}</button></footer>
        </div></section>`);
      const end = (yes: boolean, silent = false) => {
        if (this.dismissRequest !== dismiss) return;
        this.dismissRequest = undefined;
        this.stage.unmount('request', true);
        if (!silent) this.stage.sfx(yes ? 'uiSelect' : 'uiBack');
        done(yes);
      };
      const dismiss = () => end(false, true);
      const no = () => end(false);
      this.dismissRequest = dismiss;
      actions(n, { no, yes: () => end(true) });
      // The interact key or boost button may still be down when this arrives.
      this.stage.mount('request', n, { back: no, initial: '[data-a="no"]' });
    });
  }

  hideRequest() {
    this.dismissRequest?.();
  }

  private close = () => {
    this.stage.sfx('uiBack');
    this.hide();
    this.stage.cb.onPhone(false);
  };

  private render() {
    const n = el(html`<section class="scr phone-scr"><div class="phone"><div class="ph-shell"><i class="ph-cam"></i>
      <header class="ph-head"><span class="ph-av">${motocarSvg('mc')}</span><div><h2>${t('phone')}</h2><small></small></div><b class="ph-cash">${icon('coin')}<span></span></b><button class="xbtn" data-a="x" aria-label="${t('close')}">${icon('close')}</button></header>
      <div class="ph-body"></div>
      <nav class="ph-tabs" role="tablist">${TABS.map((x) => html`<button role="tab" data-a="tab" data-t="${x.id}">${icon(x.ic)}<span>${t(x.k)}</span></button>`)}</nav></div></div></section>`);
    n.addEventListener('pointerdown', (e) => {
      if (e.target === n) this.close();
    });
    actions(n, {
      x: this.close,
      tab: (b) => this.go(b.dataset.t as Tab),
      jobs: () => this.go('jobs'),
      accept: (b) => this.accept(b),
      see: (b) => {
        this.hot = b.dataset.id!;
        this.go('map');
      },
      abandon: () => void this.abandon(),
      zin: () => this.map.zoom(1.5),
      zout: () => this.map.zoom(1 / 1.5),
      me: () => {
        this.stage.sfx('uiMove');
        const m = this.map.me;
        if (m) this.map.focusOn(m.x, m.z, 1.4);
      },
    });
    this.node = n;
    this.body();
    this.stage.mount('phone', n, { back: this.close, passTab: true, nav: (d) => this.nav(d), initial: this.tab === 'jobs' && this.s!.offers.length ? '[data-a="accept"]' : '.ph-tabs [aria-selected="true"]' });
  }

  private go(tab: Tab) {
    if (tab === this.tab) return;
    this.stage.sfx('uiSelect');
    if (tab !== 'map') this.hot = null;
    this.tab = tab;
    this.body();
  }

  /** Opens the map right away, once the phone is up. */
  toMap() {
    if (this.s) this.go('map');
  }

  /** Arrow keys pan the map while the canvas is focused; at its edge they move on to the buttons. */
  private nav(d: string): boolean {
    if (this.tab !== 'map' || document.activeElement !== this.map.canvas) return false;
    const step = 70;
    if (d === 'left') return this.map.pan(-step, 0);
    if (d === 'right') return this.map.pan(step, 0);
    if (d === 'up') return this.map.pan(0, -step);
    if (d === 'down') return this.map.pan(0, step);
    if (d !== 'ok') return false;
    this.map.tap();
    return true;
  }

  private body() {
    const n = this.node!, s = this.s!;
    const phone = $(n, '.phone');
    phone.classList.toggle('wide', this.tab === 'map');
    this.stage.root.classList.toggle('mapping', this.tab === 'map');
    n.querySelectorAll<HTMLElement>('.ph-tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === this.tab)));
    $(n, '[data-t="active"]').classList.toggle('dot', !!s.active);
    $(n, '.ph-head small').textContent = s.offers.length ? t('phoneSub', { n: s.offers.length }) : t('phoneSub0');
    $(n, '.ph-cash span').textContent = money(s.money);
    const b = $(n, '.ph-body');
    b.className = `ph-body t-${this.tab}${this.tab === 'map' ? '' : ' scroll'}`;
    this.ro?.disconnect();
    if (this.tab === 'jobs') b.replaceChildren(this.jobs());
    else if (this.tab === 'active') b.replaceChildren(this.active());
    else if (this.tab === 'help') b.replaceChildren(this.help());
    else this.mapTab(b);
  }

  // ---- jobs

  private jobs(): HTMLElement {
    const s = this.s!;
    const list = [...s.offers].sort((a, b) => Number(b.story) - Number(a.story) || Number(!!a.locked) - Number(!!b.locked));
    if (!list.length) return el(html`<div class="empty">${motocarSvg('mc')}<h3>${t('noJobs')}</h3><p>${t('noJobsSub')}</p></div>`);
    return el(html`<div class="jobs">${list.map((o, i) => {
      const def = JOBS[o.kind];
      const cargo = o.cargo.reduce((a, c) => a + c.n, 0);
      const no = o.locked ?? (s.active ? t('busyAccept') : null);
      return html`<article class="jobcard ${o.story ? 'story' : ''} ${o.locked ? 'locked' : ''}" style="--jc:${hexOf(def.color)};--i:${i}">
        ${o.story ? html`<span class="ribbon">${icon('star')}${t('story')}</span>` : ''}
        <div class="jb-top">${disc(o.icon, def.color)}<div class="jb-t"><h3>${o.title}</h3><p>${o.client}</p></div><b class="jb-pay">${money(o.pay)}</b></div>
        <div class="jb-way"><span>${o.from}</span>${icon('arrow')}<span>${o.stops > 1 ? t('stopsN', { n: o.stops }) : o.to}</span></div>
        <div class="chips"><span>${icon('trip')}${dist(o.distance)}</span><span>${icon('clock')}${o.time > 0 && Number.isFinite(o.time) ? clock(o.time) : t('timeFree')}</span>${cargo ? html`<span>${icon('box')}${cargo}</span>` : ''}${o.passengers ? html`<span>${icon('pax')}${o.passengers}</span>` : ''}${o.tags.map((x) => html`<span class="tag">${x}</span>`)}</div>
        <div class="jb-act">${o.locked ? html`<span class="lockmsg">${icon('lock')}${o.locked}</span>` : ''}<button class="iconbtn" data-a="see" data-id="${o.id}" aria-label="${t('seeMap')}" title="${t('seeMap')}">${icon('drop')}</button><button class="btn sm ${o.story ? '' : 'green'}" data-a="accept" data-id="${o.id}" ${no ? html`aria-disabled="true" title="${no}"` : ''}>${icon(o.locked ? 'lock' : 'check')}${t('accept')}</button></div>
      </article>`;
    })}</div>`);
  }

  private accept(b: HTMLElement) {
    if (b.getAttribute('aria-disabled') === 'true') {
      this.stage.deny(b.closest('.jobcard')!);
      return;
    }
    this.stage.sfx('uiSelect');
    b.closest('.jobcard')!.classList.add('taken');
    this.stage.cb.onAcceptJob(b.dataset.id!);
  }

  // ---- active job

  private active(): HTMLElement {
    const j = this.s!.active;
    if (!j) return el(html`<div class="empty">${motocarSvg('mc', 'none')}<h3>${t('noActive')}</h3><p>${t('noActiveSub')}</p><button class="btn" data-a="jobs">${icon('box')}${t('goJobs')}</button></div>`);
    const def = JOBS[j.kind];
    const bar = (ic: string, l: string, v: number) => html`<div class="ac-bar">${icon(ic)}<span>${l}</span><span class="bar"><i style="transform:scaleX(${v.toFixed(3)})"></i></span></div>`;
    return el(html`<div class="act" style="--jc:${hexOf(def.color)}"><div class="ac-top">${disc(j.icon, def.color, 'big')}<div><h3>${j.title}</h3><p>${j.client}</p></div></div>
      <div class="ac-nums"><div><small>${t('payNow')}</small><b>${money(j.pay)}</b></div>${j.timeTotal > 0 && Number.isFinite(j.timeTotal) ? html`<div><small>${t('timeLeft')}</small><b>${clock(j.timeLeft)}</b></div>` : ''}<div><small>${t('stops')}</small><b>${j.stops.filter((x) => x.done).length}/${j.stops.length}</b></div></div>
      ${j.cargo ? bar('box', t('cargo'), j.cargo.integrity) : ''}${j.mood !== null ? bar('pax', t('mood'), j.mood) : ''}${j.fresh !== null ? bar(j.icon, t(KEEP_KEYS[j.keep]), j.fresh) : ''}
      <ol class="ac-stops">${j.stops.map((x) => html`<li class="${x.done ? 'done' : ''}"><span>${x.done ? icon('check') : ''}</span>${x.label}</li>`)}</ol>
      <button class="btn red" data-a="abandon">${icon('close')}${t('abandon')}</button></div>`);
  }

  private async abandon() {
    this.stage.sfx('uiSelect');
    if (await this.stage.confirm({ title: t('abandon'), text: t('abandonSure'), yes: t('abandonYes'), no: t('abandonNo') })) this.stage.cb.onAbandonJob();
  }

  // ---- help

  private help(): HTMLElement {
    const step = (art: Raw, k: StrKey, i: number) => html`<li style="--i:${i}"><div class="hp-art">${art}<b>${i + 1}</b></div><p>${t(k)}</p></li>`;
    const ring = html`<svg viewBox="0 0 160 100"><path d="M0 100V62h160v38z" fill="#39443f"/><path d="M8 81h26M52 81h26M96 81h26M140 81h20" stroke="#fff3dc" stroke-width="4"/><path d="M-4 90C40 92 60 66 104 70" stroke="#0b1511" stroke-width="13" fill="none"/><path d="M-4 90C40 92 60 66 104 70" stroke="#ffc21c" stroke-width="7" fill="none"/><path d="M84 66V6h46v60z" fill="#ffc21c" opacity=".38"/><ellipse cx="107" cy="68" rx="32" ry="11" fill="none" stroke="#ffc21c" stroke-width="6"/></svg>`;
    return el(html`<div class="help"><h3>${t('helpT')}</h3><ol>
      ${step(html`<div class="hp-ph">${icon('phone')}${disc('gas', JOBS.gas.color)}</div>`, 'help1', 0)}
      ${step(ring, 'help2', 1)}
      ${step(motocarSvg('mc'), 'help3', 2)}
      ${step(html`<div class="hp-gu">${icon('guarana')}${icon('bolt')}</div>`, 'help4', 3)}
      ${step(html`<div class="hp-gu">${icon('garage')}${icon('boi')}</div>`, 'help5', 4)}</ol></div>`);
  }

  // ---- map

  private mapTab(b: HTMLElement) {
    const m = this.map, h = this.hud();
    m.names = { river: t('river'), lagoon: t('lagoon'), lake: t('lake'), you: t('you') };
    m.me = h ? h.map : null;
    m.pins = this.s!.offers.map((o) => ({ x: o.x, z: o.z, icon: o.icon, color: hexOf(JOBS[o.kind].color), label: o.title, hot: o.id === this.hot, to: { x: o.x, z: o.z, label: o.title, job: o.story ? undefined : o.id } })).sort((p, q) => Number(p.hot) - Number(q.hot));
    m.canvas.tabIndex = 0;
    m.canvas.setAttribute('aria-label', t('tabMap'));
    const kinds = ['garage', 'fuel', 'gasDepot', 'arena', 'market', 'port', 'food', 'hospital', 'ice', 'airport', 'beach', 'village'];
    const plural: Record<string, StrKey> = { fuel: 'fuel', food: 'foodSpots', village: 'villages' };
    const legend = el(html`<div class="legend">${kinds.map((k) => {
      const p = this.layout.places.find((x) => x.kind === k)!;
      return html`<button data-a="lg" data-k="${k}"><i></i>${plural[k] ? t(plural[k]) : p.name.replace(/ (do|da|de|Júlio) .*/, '')}</button>`;
    })}</div>`);
    legend.querySelectorAll<HTMLElement>('button').forEach((x) => {
      const k = x.dataset.k!;
      const c = badge(PLACE_ICON[k], PLACE_COLOR[k]);
      const i = document.createElement('canvas');
      i.width = i.height = 72;
      i.getContext('2d')!.drawImage(c, 0, 0);
      x.querySelector('i')!.append(i);
      let at = 0;
      x.addEventListener('click', () => {
        const ps = [...this.layout.places, ...this.layout.shops].filter((p) => p.kind === k);
        const p = ps[at++ % ps.length];
        this.stage.sfx('uiMove');
        m.focusOn(p.x, p.z, 1.7);
      });
    });
    const tools = el(html`<div class="mp-tools"><button class="iconbtn" data-a="zin" aria-label="${t('zoomIn')}">${icon('plus')}</button><button class="iconbtn" data-a="zout" aria-label="${t('zoomOut')}">${icon('minus')}</button><button class="iconbtn" data-a="me" aria-label="${t('recenter')}">${icon('target')}</button></div>`);
    const box = el(html`<div class="mp-box"></div>`);
    const tip = el(html`<p class="mp-tip" role="status"></p>`);
    const tell = () => {
      const pin = m.me?.pin;
      tip.classList.toggle('set', !!pin);
      tip.textContent = pin ? t(this.s?.active ? 'pinWait' : 'pinSet', { p: pin.label }) : t('pinHint');
    };
    tell();
    m.onPick = (to) => {
      this.stage.sfx(to ? 'uiSelect' : 'uiBack');
      this.stage.cb.onPin(to);
      tell();
      m.invalidate();
    };
    box.append(m.canvas, el(html`<i class="mp-aim">${icon('target')}</i>`), tip, tools);
    b.replaceChildren(box, legend);
    this.ro = new ResizeObserver(() => {
      m.tools = { w: box.clientWidth - tools.offsetLeft, h: tools.offsetTop + tools.offsetHeight };
      m.resize(box.clientWidth, box.clientHeight);
      m.flush();
    });
    this.ro.observe(box);
    const hot = this.s!.offers.find((o) => o.id === this.hot);
    if (hot) m.focusOn(hot.x, hot.z, 1.5);
    else if (h) m.focusOn(h.map.x, h.map.z);
  }
}
