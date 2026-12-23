/** Pause menu, settings, controls page and photo mode. */
import { getLang, tr } from '../core/lang';
import { RESCUE } from '../game/data';
import type { LifeStats, Settings } from '../game/types';
import { motocarSvg } from './art';
import { $, dec, el, hours, html, money, num, type Raw } from './dom';
import { CONTROLS, SPACE_KEY, t, type StrKey } from './i18n';
import { icon } from './icons';
import { actions, type Stage } from './stage';

export function lifeRows(s: LifeStats): [icon: string, label: string, value: string][] {
  return [
    ['box', t('stJobs'), num(s.jobs)],
    ['star', t('stPerfect'), num(s.perfect)],
    ['coin', t('stEarned'), money(s.earned)],
    ['trip', t('stDistance'), `${dec(s.distance / 1000)} km`],
    ['gas', t('stGas'), num(s.gas)],
    ['pax', t('stPax'), num(s.pax)],
    ['combo', t('stCombo'), num(s.bestCombo)],
    ['air', t('stAir'), `${dec(s.bestAir)} s`],
    ['speed', t('stTop'), `${num(s.topSpeed)} km/h`],
    ['wrongWay', t('stSmashed'), num(s.smashed)],
    ['clock', t('stTime'), hours(s.playSeconds)],
  ];
}

export class Pause {
  private stats: LifeStats | null = null;
  constructor(private stage: Stage, private openSettings: () => void, private openControls: () => void, private fuel: () => number) {}

  show(stats: LifeStats) {
    this.stats = stats;
    this.render();
  }

  hide() {
    if (!this.stats) return;
    this.stats = null;
    // The pause key may close everything while a sheet is still open on top.
    for (const s of ['confirm', 'settings', 'controls', 'photo', 'pause'] as const) this.stage.unmount(s);
  }

  relang() {
    if (this.stats && this.stage.has('pause')) this.render();
  }

  private resume = () => {
    this.stage.sfx('uiBack');
    this.hide();
    this.stage.cb.onResume();
  };

  private render() {
    const item = (a: string, ic: string, k: StrKey, note = '') => html`<button class="mbtn" data-a="${a}"><span class="mb-ic">${icon(ic)}</span><span class="mb-t"><b>${t(k)}</b>${note ? html`<small>${note}</small>` : ''}</span></button>`;
    const n = el(html`<section class="scr pause"><div class="ps-col"><h2 class="ps-h">${t('paused')}</h2><nav class="menu">
        ${item('resume', 'play', 'resume')}${item('settings', 'gear', 'settings')}${item('controls', 'pad', 'controls')}${item('photo', 'tourist', 'photo')}${item('rescue', 'tow', 'rescue', this.fuel() > RESCUE.below ? t('rescueRoad') : t('rescueFuel', { p: RESCUE.price }))}${item('quit', 'home', 'quit')}</nav></div>
      <aside class="ps-card paper"><div class="ps-top"><h3>${t('statsTitle')}</h3>${motocarSvg('mc')}</div><dl class="scroll">${lifeRows(this.stats!).map(([ic, l, v]) => html`<div><dt>${icon(ic)}${l}</dt><dd>${v}</dd></div>`)}</dl></aside></section>`);
    actions(n, {
      resume: this.resume,
      settings: this.openSettings,
      controls: this.openControls,
      photo: () => this.photo(),
      rescue: () => {
        this.stage.sfx('uiSelect');
        this.hide();
        this.stage.cb.onRescue();
        this.stage.cb.onResume();
      },
      quit: async () => {
        this.stage.sfx('uiSelect');
        if (!(await this.stage.confirm({ title: t('quit'), text: t('quitSure'), yes: t('quitYes'), no: t('quitNo') }))) return;
        this.hide();
        this.stage.cb.onQuit();
      },
    });
    this.stage.mount('pause', n, { back: this.resume, initial: '.mbtn' });
  }

  private photo() {
    this.stage.sfx('uiSelect');
    const stats = this.stats!;
    this.stage.unmount('pause');
    const n = el(html`<section class="scr photo"><i class="pc a"></i><i class="pc b"></i><i class="pc c"></i><i class="pc d"></i><div class="ph-bar"><span>${t('photoHint')}</span><button class="btn sm" data-a="x"><kbd class="keycap">Esc</kbd>${t('photoExit')}</button></div></section>`);
    const back = () => {
      this.stage.sfx('uiBack');
      this.stage.unmount('photo');
      this.stage.cb.onPhotoMode(false);
      this.show(stats);
    };
    actions(n, { x: back });
    this.stage.mount('photo', n, { back, passKeys: true, initial: '.btn' });
    this.stage.cb.onPhotoMode(true);
  }
}

// ------------------------------------------------------------ settings

type Seg = { v: string; l: string };

export class SettingsScreen {
  constructor(private stage: Stage) {}

  open() {
    this.stage.sfx('uiSelect');
    this.render();
  }

  relang(focus?: string) {
    if (!this.stage.has('settings')) return;
    const y = this.stage.root.querySelector('.st-list')?.scrollTop ?? 0;
    this.render();
    $(this.stage.root, '.st-list').scrollTop = y;
    if (focus) this.stage.focus.refocus(focus);
  }

  private render() {
    const s = this.stage.settings;
    const seg = (k: keyof Settings, items: Seg[]): Raw => html`<div class="seg" role="radiogroup">${items.map((i) => html`<button role="radio" data-a="seg" data-k="${k}" data-v="${i.v}" aria-checked="${String(String(s[k]) === i.v)}">${i.l}</button>`)}</div>`;
    const range = (k: 'master' | 'music' | 'sfx' | 'fov', lo: number, hi: number, step: number, label: string): Raw => {
      const v = k === 'fov' ? s.fov : Math.round(s[k] * 100);
      return html`<div class="rng"><input type="range" min="${lo}" max="${hi}" step="${step}" value="${v}" data-k="${k}" data-jump="5" aria-label="${label}" style="--p:${((v - lo) / (hi - lo)) * 100}%"><output>${v}${k === 'fov' ? '°' : ''}</output></div>`;
    };
    const row = (ic: string, k: StrKey, c: Raw) => html`<div class="st-row"><span>${icon(ic)}${t(k)}</span>${c}</div>`;
    const yn: Seg[] = [{ v: 'true', l: t('on') }, { v: 'false', l: t('off') }];
    const n = el(html`<section class="scr sheet settings"><div class="sh-card paper"><header><h2>${t('settings')}</h2><button class="xbtn" data-a="x" aria-label="${t('close')}">${icon('close')}</button></header><div class="st-list scroll">
      ${row('flag', 'setLang', seg('lang', [{ v: 'pt', l: 'Português' }, { v: 'en', l: 'English' }]))}
      ${row('paint', 'setQuality', seg('quality', [{ v: 'auto', l: t('qAuto') }, { v: 'low', l: t('qLow') }, { v: 'medium', l: t('qMedium') }, { v: 'high', l: t('qHigh') }, { v: 'ultra', l: t('qUltra') }]))}
      ${row('battery', 'setSaver', seg('saver', [{ v: 'auto', l: t('tAuto') }, { v: 'on', l: t('on') }, { v: 'off', l: t('off') }]))}
      ${row('speaker', 'setMaster', range('master', 0, 100, 1, t('setMaster')))}
      ${row('sound', 'setMusic', range('music', 0, 100, 1, t('setMusic')))}
      ${row('horn', 'setSfx', range('sfx', 0, 100, 1, t('setSfx')))}
      ${row('target', 'setFov', range('fov', 50, 90, 1, t('setFov')))}
      ${row('bolt', 'setShake', seg('cameraShake', yn))}
      ${row('tourist', 'setInvert', seg('invertY', yn))}
      ${row('phone', 'setTouch', seg('touch', [{ v: 'auto', l: t('tAuto') }, { v: 'on', l: t('on') }, { v: 'off', l: t('off') }]))}
      </div><footer><button class="btn" data-a="x">${icon('check')}${t('back')}</button></footer></div></section>`);
    const close = () => {
      this.stage.sfx('uiBack');
      this.stage.unmount('settings');
    };
    n.addEventListener('input', (e) => {
      const i = e.target as HTMLInputElement;
      const k = i.dataset.k as 'master' | 'music' | 'sfx' | 'fov';
      const v = Number(i.value);
      i.style.setProperty('--p', `${((v - Number(i.min)) / (Number(i.max) - Number(i.min))) * 100}%`);
      i.nextElementSibling!.textContent = k === 'fov' ? `${v}°` : String(v);
      this.stage.applySettings({ ...this.stage.settings, [k]: k === 'fov' ? v : v / 100 }, true);
    });
    n.addEventListener('change', () => this.stage.sfx('uiMove'));
    actions(n, {
      x: close,
      seg: async (b) => {
        const k = b.dataset.k as keyof Settings, raw = b.dataset.v!;
        const v = raw === 'true' ? true : raw === 'false' ? false : raw;
        if (String(this.stage.settings[k]) === raw) return;
        this.stage.sfx('uiSelect');
        // Textures are baked per tier, so the game reloads itself to change quality.
        if (k === 'quality' && !(await this.stage.confirm({ title: t('qReload'), text: t('qReloadText'), yes: t('qReloadYes'), no: t('qReloadNo'), tone: 'green' }))) return;
        this.stage.applySettings({ ...this.stage.settings, [k]: v }, true);
        if (k === 'lang') this.stage.focus.refocus(`[data-k="lang"][data-v="${raw}"]`);
        else b.parentElement!.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      },
    });
    this.stage.mount('settings', n, { back: close, initial: '.seg [aria-checked="true"]' });
  }
}

// ------------------------------------------------------------ controls

export class ControlsScreen {
  constructor(private stage: Stage) {}

  open() {
    this.stage.sfx('uiSelect');
    this.render();
  }

  relang() {
    if (this.stage.has('controls')) this.render();
  }

  private render() {
    const key = (k: string) => html`<kbd class="keycap">${k === SPACE_KEY.pt ? SPACE_KEY[getLang()] : k}</kbd>`;
    const n = el(html`<section class="scr sheet controls"><div class="sh-card paper"><header><h2>${t('controls')}</h2><button class="xbtn" data-a="x" aria-label="${t('close')}">${icon('close')}</button></header>
      <div class="ct-list scroll"><div class="ct-row hd"><span></span><b>${t('keyboard')}</b><b>${t('gamepad')}</b></div>${CONTROLS.map((c) => html`<div class="ct-row"><span>${tr(c.label)}</span><span>${c.keys.map(key)}</span><span>${c.pad.map((k) => html`<kbd class="keycap pad">${k}</kbd>`)}</span></div>`)}</div>
      <p class="ct-tip">${icon('lock')}<span>${t('lockTip')}</span></p><p class="ct-tip">${icon('tourist')}<span>${t('lookTip')}</span></p>
      <footer><button class="btn" data-a="x">${icon('check')}${t('back')}</button></footer></div></section>`);
    const close = () => {
      this.stage.sfx('uiBack');
      this.stage.unmount('controls');
    };
    actions(n, { x: close });
    this.stage.mount('controls', n, { back: close, initial: 'footer .btn' });
  }
}
