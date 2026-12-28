/** Loading, title, saved games and the way into a new one. */
import { getLang, tr, type Lang } from '../core/lang';
import type { Team } from '../core/contracts';
import { LEVELS, TEAM_INFO } from '../game/data';
import type { Difficulty, SaveData } from '../game/types';
import { defaultLook, type DriverLook } from '../vehicle/look';
import { logo, motocarSvg, oxSvg, rays } from './art';
import type { SavedGames } from './contracts';
import { $, el, hours, html, money, type Raw } from './dom';
import { driverFace } from './driver';
import { t, TIPS } from './i18n';
import { icon } from './icons';
import { Mirror } from './mirror';
import type { OfflineScreen } from './offline';
import { actions, bunting, type Stage, type Surface } from './stage';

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

const saveLabel = (s: SaveData) => `${t('saveSub', { d: s.day, l: s.level })} · ${t(s.difficulty)}`;

/** Everything between the logo and the first day. */
export class Title {
  private o: SavedGames | null = null;
  private step: 'menu' | 'slots' | 'team' | 'look' = 'menu';
  /** The new game so far. */
  private slot = 0;
  private team: Team = 'garantido';
  /** The driver on the way to a new game, kept when somebody goes back to change sides. */
  private draft: DriverLook | null = null;
  private mirror!: Mirror;

  constructor(private stage: Stage, private openSettings: () => void, private openControls: () => void, private offline: OfflineScreen) {}

  show(o: SavedGames) {
    const listing = this.o && this.step === 'slots';
    this.o = o;
    this.close('team', 'look', 'difficulty');
    // Some of what the menu says may have changed, whether it can be seen or not.
    this.menu();
    if (listing) this.list();
    else this.close('slots');
  }

  hide() {
    this.o = null;
    this.step = 'menu';
    this.close('slots', 'team', 'look', 'difficulty', 'title');
  }

  relang() {
    if (!this.o) return;
    const { step } = this;
    if (step === 'look') return this.dress();
    this.menu();
    if (step === 'slots') this.list();
    if (step === 'team') this.pick();
  }

  private close(...names: Surface[]) {
    for (const n of names) this.stage.unmount(n);
  }

  private setLang(l: Lang) {
    if (l === getLang()) return;
    this.stage.sfx('uiSelect');
    this.stage.applySettings({ ...this.stage.settings, lang: l }, true);
    this.stage.focus.refocus(`[data-l="${l}"]`);
  }

  // ---- menu

  private menu() {
    this.step = 'menu';
    const { slots, last } = this.o!, save = slots[last], used = slots.filter(Boolean).length, free = slots.indexOf(null);
    const item = (a: string, ic: string, label: string, sub = '') => html`<button class="mbtn" data-a="${a}"><span class="mb-ic">${icon(ic)}</span><span class="mb-t"><b>${label}</b>${sub ? html`<small>${sub}</small>` : ''}</span></button>`;
    const n = el(html`<section class="scr title">${bunting()}
      <div class="tt-col"><h1 class="tt-logo">${logo()}</h1><p class="tt-tag">${t('tagline')}</p>
        <nav class="menu">
          ${save ? item('continue', 'play', t('continue'), `${used > 1 ? `${t('slot', { n: last + 1 })} · ` : ''}${saveLabel(save)}`) : ''}
          ${item('new', 'flag', t('newGame'), !used ? t('newSub') : free < 0 ? t('newFull') : t('newIn', { n: free + 1 }))}
          ${used ? item('slots', 'park', t('saves'), t('savesSub', { n: used, m: slots.length })) : ''}
          ${item('settings', 'gear', t('settings'))}
          ${item('controls', 'pad', t('controls'))}
        </nav>
        <a class="sister-game plate" data-a="bumbarush" href="https://bumbarush.com" target="_blank" rel="noopener" tabindex="0" aria-label="${t('bumbaRushLink')}">
          ${oxSvg('garantido')}${oxSvg('caprichoso')}
          <span>${t('alsoPlay')}</span><b>Bumbá Rush</b>
          <svg class="external" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2h5v5M14 2 7 9M6 3H2v11h11v-4"/></svg>
        </a>
      </div>
      <div class="tt-end">${this.offline.button()}<div class="langs" role="group" aria-label="${t('language')}">${(['pt', 'en'] as const).map((l) => html`<button data-a="lang" data-l="${l}" aria-pressed="${String(getLang() === l)}" aria-label="${l === 'pt' ? 'Português' : 'English'}">${l.toUpperCase()}</button>`)}</div></div>
      <footer class="tt-foot"><span><kbd class="keycap">↑↓</kbd><kbd class="keycap">Enter</kbd> ${t('pressHint')}</span></footer></section>`);
    actions(n, {
      continue: () => this.load(last),
      bumbarush: () => this.stage.cb.onSisterGame(),
      new: () => {
        this.stage.sfx('uiSelect');
        // With nowhere to put it, something has to go first.
        if (free < 0) this.list();
        else this.start(free);
      },
      slots: () => {
        this.stage.sfx('uiSelect');
        this.list();
      },
      settings: () => this.openSettings(),
      controls: () => this.openControls(),
      offline: () => this.offline.press(used > 0),
      lang: (b) => this.setLang(b.dataset.l as Lang),
    });
    this.stage.mount('title', n, { initial: '.mbtn' });
  }

  private load(slot: number) {
    this.stage.sfx('uiSelect');
    this.hide();
    this.stage.cb.onContinue(slot);
  }

  private start(slot: number) {
    this.slot = slot;
    this.draft = null;
    this.mirror = new Mirror(this.stage, (l) => (this.draft = l));
    this.pick();
  }

  // ---- saved games

  private list() {
    this.step = 'slots';
    const { slots, last } = this.o!, full = slots.every(Boolean);
    const bay = (s: SaveData | null, i: number): Raw => {
      const n = html`<span class="bay-n">${t('slot', { n: i + 1 })}</span>`;
      if (!s) return html`<li class="bay free"><button data-a="fresh" data-n="${i}">${n}<span class="bay-plus">${icon('plus')}</span><b>${t('slotFree')}</b><small>${t('slotFreeSub')}</small></button></li>`;
      return html`<li class="bay ${s.team === 'garantido' ? 'g' : 'c'}"><button data-a="load" data-n="${i}">${n}${i === last && !full ? html`<em>${t('slotLast')}</em>` : ''}<span class="bay-face">${driverFace(s.look, s.team)}</span><b>${tr(LEVELS[s.level - 1].title, undefined, s.look.sex)}</b><small>${saveLabel(s)}</small>
        <span class="bay-row"><span>${icon(s.team === 'garantido' ? 'heart' : 'star')}${tr(TEAM_INFO[s.team].name)}</span><span>${icon('coin')}${money(Math.floor(s.money))}</span><span>${icon('clock')}${hours(s.stats.playSeconds)}</span></span>${s.finished ? html`<span class="bay-done">${icon('trophy')}${t('slotDone')}</span>` : ''}</button>
        <button class="bay-x" data-a="erase" data-n="${i}" aria-label="${t('eraseQ', { n: i + 1 })}">${icon('trash')}<span>${t('erase')}</span></button></li>`;
    };
    const n = el(html`<section class="scr slots"><header><h2 class="paint">${t('saves')}</h2><p>${t(full ? 'slotsFull' : 'slotsSub')}</p></header><ol class="bays">${slots.map(bay)}</ol><button class="btn wood sm tm-back" data-a="back">${icon('arrow')}${t('back')}</button></section>`);
    const back = () => {
      this.stage.sfx('uiBack');
      this.step = 'menu';
      this.stage.unmount('slots');
    };
    actions(n, {
      back,
      load: (b) => this.load(Number(b.dataset.n)),
      fresh: (b) => {
        this.stage.sfx('uiSelect');
        this.start(Number(b.dataset.n));
      },
      erase: (b) => void this.erase(Number(b.dataset.n)),
    });
    this.stage.mount('slots', n, { back, initial: `[data-n="${Math.max(0, last)}"]` });
  }

  private async erase(slot: number) {
    const s = this.o!.slots[slot]!;
    this.stage.sfx('uiSelect');
    const ok = await this.stage.confirm({
      title: t('eraseQ', { n: slot + 1 }), art: driverFace(s.look, s.team), tone: 'red', yes: t('erase'), no: t('eraseNo'), careful: true,
      text: t('eraseText', { t: tr(LEVELS[s.level - 1].title, undefined, s.look.sex), d: s.day, l: s.level, m: money(Math.floor(s.money)).replace(' ', '\u00a0') }),
    });
    if (!ok) return;
    // The game answers with showTitle(), which brings this list up to date.
    this.stage.cb.onErase(slot);
    this.stage.focus.refocus(`[data-n="${slot}"]`);
  }

  // ---- new game: the side

  private pick() {
    const from = this.step === 'slots' ? 'slots' : 'menu';
    this.step = 'team';
    const half = (team: Team) => {
      const i = TEAM_INFO[team];
      const g = team === 'garantido';
      return html`<button class="half ${g ? 'g' : 'c'}" data-a="pick" data-team="${team}" aria-label="${t('teamPick', { n: tr(i.name) })}">${rays(18, g ? '#c4121a' : '#0f4fc4', g ? '#e32a2d' : '#1f69e2')}
        <span class="hf-in">${oxSvg(team, 'crest')}<span class="hf-n">${tr(i.name)}</span><span class="hf-m">${tr(i.motto)}</span><span class="btn ${g ? 'red' : 'blue'}">${icon(g ? 'heart' : 'star')}${t('teamPick', { n: tr(i.name) })}</span></span></button>`;
    };
    const n = el(html`<section class="scr team">${half('garantido')}${half('caprichoso')}
      <header><h2>${t('teamQ')}</h2><p>${t('teamSub')}</p></header>
      <button class="btn wood sm tm-back" data-a="back">${icon('arrow')}${t('back')}</button></section>`);
    const back = () => {
      this.stage.sfx('uiBack');
      this.step = from;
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
    this.stage.mount('team', n, { back, initial: `[data-team="${this.team}"]` });
  }

  private async choose(team: Team) {
    const name = tr(TEAM_INFO[team].name);
    this.stage.sfx('uiSelect');
    const ok = await this.stage.confirm({
      title: t('teamConfirm', { n: name }), text: t('teamForever'), art: oxSvg(team), tone: team === 'garantido' ? 'red' : 'blue', yes: t('teamYes'), no: t('teamNo'),
    });
    if (!ok) return;
    this.team = team;
    this.dress();
  }

  // ---- new game: the driver

  /** The right half stays clear: the driver sits there in 3D, trying everything on. */
  private dress() {
    this.step = 'look';
    const n = el(html`<section class="scr shop make"><div class="sp-panel"><header class="sp-head"><div class="sp-sign"><h2>${t('lookQ')}</h2><small>${t('lookSub')}</small></div><b class="sp-cash">${icon('park')}<span>${t('slot', { n: this.slot + 1 })}</span></b></header>
      <div class="sp-body"></div>
      <footer class="sp-foot"><div class="fx"><button class="btn wood sm" data-a="back">${icon('arrow')}${t('back')}</button><button class="btn wood sm" data-a="skip">${t('skip')}</button><button class="btn" data-a="go">${icon('flag')}${t('teamYes')}</button></div></footer></div></section>`);
    const back = () => {
      this.stage.sfx('uiBack');
      this.stage.cb.onTryLook(null, this.team);
      this.menu();
      this.pick();
      this.stage.unmount('look');
    };
    actions(n, { back, skip: () => this.difficulty(defaultLook(this.team)), go: () => this.difficulty(this.mirror.look) });
    $(n, '.sp-body').append(this.mirror.hang(this.draft ?? defaultLook(this.team), this.team));
    this.stage.mount('look', n, { back, initial: '[aria-checked="true"]' });
    this.close('team', 'slots', 'title');
  }

  private difficulty(chosen: DriverLook) {
    this.stage.sfx('uiSelect');
    const { team, slot } = this;
    const option = (mode: Difficulty) => html`<button data-a="${mode}" class="mode-pick">
      ${icon(mode === 'hard' ? 'speed' : 'flag')}<span><b>${t(mode)}</b><small>${t(mode === 'hard' ? 'hardHint' : 'normalHint')}</small></span>${icon('arrow')}
    </button>`;
    const n = el(html`<section class="scr confirm difficulty"><div class="cf-card" role="dialog" aria-modal="true" aria-label="${t('difficulty')}" aria-describedby="mode-lock">
      <small class="mode-slot">${t('slot', { n: slot + 1 })} · ${tr(TEAM_INFO[team].name)}</small>
      <h2>${t('difficulty')}</h2>
      <p id="mode-lock">${icon('lock')}${t('difficultyLock')}</p>
      <div class="mode-list">${option('normal')}${option('hard')}</div>
      <button class="btn wood sm" data-a="back">${icon('arrow')}${t('back')}</button>
    </div></section>`);
    const back = () => {
      this.stage.sfx('uiBack');
      this.stage.unmount('difficulty');
    };
    const start = (mode: Difficulty) => {
      this.stage.sfx('uiSelect');
      this.hide();
      this.stage.cb.onNewGame(team, chosen, slot, mode);
    };
    actions(n, { back, normal: () => start('normal'), hard: () => start('hard') });
    this.stage.mount('difficulty', n, { back, initial: '[data-a="normal"]' });
  }
}
