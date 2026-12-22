/** Loading, title and team selection. */
import { getLang, tr, type Lang } from '../core/lang';
import type { Team } from '../core/contracts';
import { TEAM_INFO } from '../game/data';
import { crest, logo, motocarSvg, oxSvg, rays } from './art';
import { $, el, html } from './dom';
import { t, TIPS } from './i18n';
import { icon } from './icons';
import { actions, bunting, type Stage } from './stage';

// ------------------------------------------------------------ loading

export class Loading {
  private node: HTMLElement | null = null;
  private tip = 0;
  private timer = 0;
  private at = 0;
  private label = '';

  constructor(private stage: Stage) {}

  set(progress: number, label: string) {
    this.at = Math.max(0, Math.min(1, progress));
    this.label = label;
    if (!this.node) {
      this.tip = Math.floor(Math.random() * TIPS.length);
      this.render();
      this.timer = window.setInterval(() => this.next(), 5200);
    }
    this.paint();
  }

  render() {
    const n = el(html`<section class="scr loading" role="status">${bunting()}<div class="ld-logo">${logo()}</div>
      <div class="ld-tip"></div>
      <div class="ld-road"><div class="ld-town"></div><div class="ld-lane"><i></i></div><div class="ld-car">${motocarSvg('mc')}</div></div>
      <div class="ld-foot"><span class="ld-label"></span><b class="ld-pct"></b></div></section>`);
    this.node = n;
    this.stage.mount('loading', n);
    this.showTip();
    this.paint();
  }

  private paint() {
    const n = this.node;
    if (!n) return;
    $(n, '.ld-lane i').style.transform = `scaleX(${this.at})`;
    $(n, '.ld-car').style.transform = `translateX(${(this.at * 100).toFixed(1)}%)`;
    $(n, '.ld-label').textContent = this.label || t('loading');
    $(n, '.ld-pct').textContent = `${Math.round(this.at * 100)}%`;
  }

  private showTip() {
    const q = TIPS[this.tip];
    $(this.node!, '.ld-tip').replaceChildren(el(html`<div class="tipcard">${icon(q.kind ? 'feather' : 'garage')}<div><b>${t(q.kind ? 'trivia' : 'tip')}</b><p>${tr(q.text)}</p></div></div>`));
  }

  private next() {
    if (!this.node) return;
    this.tip = (this.tip + 1) % TIPS.length;
    this.showTip();
  }

  hide() {
    if (!this.node) return;
    clearInterval(this.timer);
    this.node = null;
    this.stage.unmount('loading');
  }

  relang() {
    if (this.node) this.render();
  }
}

// ------------------------------------------------------------ title

export interface TitleOpts {
  hasSave: boolean;
  day?: number;
  level?: number;
}

export class Title {
  private o: TitleOpts | null = null;
  private team = false;

  constructor(private stage: Stage, private openSettings: () => void, private openControls: () => void, private onTeam: (t: Team | null) => void) {}

  show(o: TitleOpts) {
    this.o = o;
    this.team = false;
    this.stage.unmount('team');
    this.render();
  }

  hide() {
    this.o = null;
    this.team = false;
    this.stage.unmount('team');
    this.stage.unmount('title');
  }

  relang() {
    if (!this.o) return;
    this.render();
    if (this.team) this.pick();
  }

  private setLang(l: Lang) {
    if (l === getLang()) return;
    this.stage.sfx('uiSelect');
    this.stage.applySettings({ ...this.stage.settings, lang: l }, true);
    this.stage.focus.refocus(`[data-l="${l}"]`);
  }

  private render() {
    const o = this.o!;
    const item = (a: string, ic: string, label: string, sub = '') => html`<button class="mbtn" data-a="${a}"><span class="mb-ic">${icon(ic)}</span><span class="mb-t"><b>${label}</b>${sub ? html`<small>${sub}</small>` : ''}</span></button>`;
    const n = el(html`<section class="scr title">${bunting()}
      <div class="tt-col"><h1 class="tt-logo">${logo()}</h1><p class="tt-tag">${t('tagline')}</p>
        <nav class="menu">
          ${o.hasSave ? item('continue', 'play', t('continue'), o.day ? t('saveSub', { d: o.day, l: o.level ?? 1 }) : '') : ''}
          ${item('new', 'flag', t('newGame'), o.hasSave ? '' : t('newSub'))}
          ${item('settings', 'gear', t('settings'))}
          ${item('controls', 'pad', t('controls'))}
        </nav></div>
      <div class="langs" role="group" aria-label="${t('language')}">${(['pt', 'en'] as const).map((l) => html`<button data-a="lang" data-l="${l}" aria-pressed="${String(getLang() === l)}" aria-label="${l === 'pt' ? 'Português' : 'English'}">${l.toUpperCase()}</button>`)}</div>
      <footer class="tt-foot"><span><kbd class="keycap">↑↓</kbd><kbd class="keycap">Enter</kbd> ${t('pressHint')}</span></footer></section>`);
    actions(n, {
      continue: () => {
        this.stage.sfx('uiSelect');
        this.hide();
        this.stage.cb.onContinue();
      },
      new: () => {
        this.stage.sfx('uiSelect');
        this.pick();
      },
      settings: () => this.openSettings(),
      controls: () => this.openControls(),
      lang: (b) => this.setLang(b.dataset.l as Lang),
    });
    this.stage.mount('title', n, { initial: '.mbtn' });
  }

  private pick() {
    this.team = true;
    const half = (team: Team) => {
      const i = TEAM_INFO[team];
      const g = team === 'garantido';
      return html`<button class="half ${g ? 'g' : 'c'}" data-a="pick" data-team="${team}" aria-label="${t('teamPick', { n: tr(i.name) })}">${rays(18, g ? '#c4121a' : '#0f4fc4', g ? '#e32a2d' : '#1f69e2')}
        <span class="hf-in">${crest(team)}<span class="hf-n">${tr(i.name)}</span><span class="hf-m">${tr(i.motto)}</span><span class="btn ${g ? 'red' : 'blue'}">${icon(g ? 'heart' : 'star')}${t('teamPick', { n: tr(i.name) })}</span></span></button>`;
    };
    const n = el(html`<section class="scr team">${half('garantido')}${half('caprichoso')}
      <header><h2>${t('teamQ')}</h2><p>${t('teamSub')}</p></header>
      <button class="btn wood sm tm-back" data-a="back">${icon('arrow')}${t('back')}</button></section>`);
    const back = () => {
      this.stage.sfx('uiBack');
      this.team = false;
      this.stage.unmount('team');
    };
    let hot: HTMLElement | null = null;
    const heat = (h: HTMLElement | null) => {
      if (h === hot) return;
      hot = h;
      n.dataset.hot = h?.dataset.team ?? '';
      if (h && !this.stage.root.classList.contains('kb')) this.stage.sfx('uiMove');
    };
    n.querySelectorAll<HTMLElement>('.half').forEach((h) => {
      h.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && heat(h));
      h.addEventListener('pointerleave', () => heat(null));
      h.addEventListener('focus', () => this.stage.root.classList.contains('kb') && heat(h));
    });
    actions(n, { back, pick: (b) => void this.choose(b.dataset.team as Team) });
    this.stage.mount('team', n, { back, initial: '.half' });
  }

  private async choose(team: Team) {
    const o = this.o!;
    const name = tr(TEAM_INFO[team].name);
    this.stage.sfx('uiSelect');
    const ok = await this.stage.confirm({
      title: t('teamConfirm', { n: name }), text: t('teamForever'), art: oxSvg(team), tone: team === 'garantido' ? 'red' : 'blue', yes: t('teamYes'), no: t('teamNo'),
      warn: o.hasSave ? (o.day ? t('teamOverwrite', { d: o.day, l: o.level ?? 1 }) : t('teamOverwrite0')) : undefined,
    });
    if (!ok) return;
    this.hide();
    this.onTeam(team);
    this.stage.cb.onNewGame(team);
  }
}
