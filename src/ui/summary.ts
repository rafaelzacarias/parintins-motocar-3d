/** End of day as the front page of the local paper, and the closing credits. */
import type { Team } from '../core/contracts';
import { tr } from '../core/lang';
import { SPEAKERS, TEAM_INFO, type Speaker } from '../game/data';
import type { LifeStats } from '../game/types';
import type { DriverLook } from '../vehicle/look';
import { logo, motocarSvg, oxSvg, rays } from './art';
import type { DaySummary } from './contracts';
import { $, dec, el, html, money, num, reducedMotion, roll, wait } from './dom';
import { driverFace } from './driver';
import { t, type StrKey } from './i18n';
import { icon } from './icons';
import { lifeRows } from './pause';
import { portrait } from './portraits';
import { actions, type Stage } from './stage';

export class Summary {
  private s: DaySummary | null = null;
  private done: (() => void) | null = null;
  constructor(private stage: Stage) {}

  show(s: DaySummary): Promise<void> {
    this.s = s;
    return new Promise((r) => {
      this.done = r;
      this.render(true);
    });
  }

  relang() {
    if (this.s) this.render(false);
  }

  private render(first: boolean) {
    const s = this.s!;
    const row = (k: StrKey, v: number, cost = false) => (v || k === 'sEarned' ? html`<tr class="${cost ? 'neg' : ''}"><td>${t(k)}</td><td>${cost ? '−' : ''}${money(v)}</td></tr>` : '');
    const n = el(html`<section class="scr paperscr"><div class="news ${first ? 'drop' : ''}"><div class="nw-scroll scroll">
      <header class="nw-mast"><small>${t('paperSub')}</small><h2>${t('paper')}</h2><div class="nw-line"><span>${t('paperDate', { d: s.day })}</span><span>${t('paperPrice')}</span></div></header>
      <h3 class="nw-head">${s.headline}</h3>
      <div class="nw-cols">
        <figure><div class="nw-photo">${rays(20, '#e9dcc0', '#cfbd97')}${motocarSvg('mc')}</div><figcaption>${t('photoCap')}</figcaption></figure>
        <section class="nw-acc"><h4>${t('accounts')}</h4><table><tbody>${row('sEarned', s.earned)}${row('sTips', s.tips)}${row('sFuel', s.fuelCost, true)}${row('sRepair', s.repairCost, true)}${row('sUpkeep', s.upkeep, true)}</tbody>
          <tfoot><tr class="${s.net < 0 ? 'neg' : 'pos'}"><td>${t(s.net < 0 ? 'sLost' : 'sNet')}</td><td class="net">${money(s.net)}</td></tr></tfoot></table>
          <p class="nw-pocket">${icon('coin')}${t('sMoney')} <b>${money(s.money)}</b></p></section>
        <section class="nw-side"><div class="nw-nums"><div><b>${num(s.jobs)}</b><small>${t('sJobs')}</small></div><div><b>${dec(s.avgStars)}</b><small>${icon('star')}${t('sStars')}</small></div><div><b>${num(s.bestCombo)}</b><small>${t('sCombo')}</small></div><div><b>+${num(s.fameGained)}</b><small>${t('sFame')}</small></div></div>
          ${s.goals.length ? html`<h4>${t('sGoals')}</h4><ul class="nw-goals">${s.goals.map((g, i) => html`<li class="${g.done ? 'done' : ''}" style="--i:${i}"><span>${icon('star')}</span><em>${g.text}</em><b>${g.done ? `+${money(g.reward)}` : `${num(Math.min(g.value, g.target))}/${num(g.target)}`}</b></li>`)}</ul>` : ''}</section>
      </div></div>
      <footer><button class="btn red" data-a="next">${icon('sun')}${t('nextDay')}</button></footer></div></section>`);
    const next = () => {
      this.stage.sfx('uiSelect');
      this.s = null;
      this.stage.unmount('summary');
      const d = this.done;
      this.done = null;
      d?.();
    };
    actions(n, { next });
    this.stage.mount('summary', n, { initial: '.btn' });
    if (!first) return;
    roll($(n, '.net'), 0, s.net, 900, money, 900);
    n.querySelectorAll('.nw-goals .done').forEach((_, i) => setTimeout(() => n.isConnected && this.stage.sfx('starPing'), reducedMotion() ? 0 : 1000 + i * 220));
  }
}

const CAST: [Speaker, StrKey][] = [['avo', 'roleAvo'], ['zeca', 'roleZeca'], ['socorro', 'roleSocorro'], ['nazare', 'roleNazare'], ['rival', 'roleRival'], ['pajé', 'rolePaje'], ['capitao', 'roleCapitao'], ['mano', 'roleMano'], ['radio', 'roleRadio']];

type Finale = { team: Team; look: DriverLook; stats: LifeStats; days: number };

export class Ending {
  private o: Finale | null = null;
  private done: (() => void) | null = null;
  constructor(private stage: Stage) {}

  show(o: Finale): Promise<void> {
    this.o = o;
    return new Promise((r) => {
      this.done = r;
      this.render();
    });
  }

  relang() {
    if (this.o) this.render();
  }

  private render() {
    const o = this.o!;
    const g = o.team === 'garantido';
    const bits = Array.from({ length: 26 }, (_, i) => html`<i style="--x:${((i * 37) % 100).toFixed(0)}%;--d:${(-(i * 0.83) % 9).toFixed(2)}s;--s:${(0.7 + ((i * 13) % 7) / 10).toFixed(2)};--c:${['#e01f26', '#1463d8', '#ffc21c', '#fff3dc'][i % 4]}">${icon('feather')}</i>`);
    const n = el(html`<section class="scr ending ${g ? 'g' : 'c'}">${rays(24, g ? '#7d0b11' : '#0a2a6b', g ? '#a01019' : '#103c94')}<div class="en-fall" aria-hidden="true">${bits}</div>
      <div class="en-roll scroll" tabindex="0"><div class="en-in">
        <div class="en-hero">${oxSvg(o.team)}<h2 class="paint">${t('thanks')}</h2><p>${t('endLead')}</p><p class="en-days">${t('endDays', { n: o.days })}</p></div>
        <h3>${t('statsTitle')}</h3><dl>${lifeRows(o.stats).map(([ic, l, v]) => html`<div>${icon(ic)}<dd>${v}</dd><dt>${l}</dt></div>`)}</dl>
        <h3>${t('endCredits')}</h3><ul class="en-cast"><li>${driverFace(o.look, o.team)}<b>${t('you')}</b><span>${t('roleYou')}</span></li>${CAST.map(([w, k]) => html`<li>${portrait(w, o.team)}<b>${tr(SPEAKERS[w].name)}</b><span>${t(k)}</span></li>`)}<li>${portrait('boi', o.team)}<b>${tr(TEAM_INFO[o.team].name)}</b><span>${tr(TEAM_INFO[o.team].motto)}</span></li></ul>
        <div class="en-logo">${logo()}</div><p>${t('endMade')}</p><p class="en-note">${t('endNote')}</p></div></div>
      <button class="btn en-back" data-a="end">${icon('arrow')}${t('endBack')}</button></section>`);
    const end = () => {
      this.stage.sfx('uiSelect');
      this.o = null;
      this.stage.unmount('ending');
      const d = this.done;
      this.done = null;
      d?.();
    };
    actions(n, { end });
    const roll = $(n, '.en-roll');
    this.stage.mount('ending', n, {
      initial: '.en-back',
      nav: (d) => {
        if (d !== 'up' && d !== 'down') return false;
        auto = false;
        roll.scrollBy({ top: (d === 'down' ? 1 : -1) * roll.clientHeight * 0.4, behavior: 'smooth' });
        return true;
      },
    });
    // The roll advances by itself until the player takes over.
    let auto = !reducedMotion();
    let y = 0, last = 0;
    const stop = () => (auto = false);
    for (const e of ['wheel', 'pointerdown', 'touchstart'] as const) roll.addEventListener(e, stop, { passive: true });
    void wait(3600).then(() => {
      const step = (now: number) => {
        if (!auto || !n.isConnected) return;
        y += last ? Math.min(0.05, (now - last) / 1000) * roll.clientHeight * 0.075 : 0;
        last = now;
        roll.scrollTop = y;
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
}
