/** Non-blocking feedback: result card, level banner, pops, toasts, chatter, countdown, fades and letterbox. */
import { JOBS } from '../game/data';
import type { JobResult } from './contracts';
import { hexOf } from './citymap';
import { rays } from './art';
import { $, anim, el, html, money, reducedMotion, roll, signed, wait } from './dom';
import { t } from './i18n';
import { icon } from './icons';
import { disc } from './phone';
import type { Stage } from './stage';

export class Overlays {
  private pops: HTMLElement;
  private toasts: HTMLElement;
  private chat: HTMLElement;
  private veil: HTMLElement;
  private bars: HTMLElement;
  private cd: HTMLElement;
  private chatTimer = 0;
  /** Compact only: messages waiting for their turn, the first one is on screen. */
  private queue: { text: string; ic: string }[] = [];
  private resultRun = 0;

  constructor(private stage: Stage) {
    const add = (h: ReturnType<typeof html>) => {
      const n = el(h);
      stage.root.append(n);
      return n;
    };
    this.pops = add(html`<div class="pops" aria-hidden="true"></div>`);
    this.toasts = add(html`<div class="toasts" role="status" aria-live="polite"></div>`);
    this.chat = add(html`<div class="chat hide" role="status"><b></b><span></span></div>`);
    this.cd = add(html`<div class="count" aria-live="assertive"></div>`);
    this.bars = add(html`<div class="cinema" aria-hidden="true"><i></i><i></i></div>`);
    this.veil = add(html`<div class="veil" aria-hidden="true"></div>`);
  }

  // ---- job result

  async result(r: JobResult) {
    const run = ++this.resultRun;
    this.stage.root.querySelectorAll('.result').forEach((n) => n.remove());
    const def = JOBS[r.kind];
    const slim = this.stage.compact;
    const lines = slim ? [] : r.lines.slice(0, 6);
    const n = el(html`<aside class="result ${r.ok ? 'ok' : 'fail'}" role="status" style="--jc:${hexOf(def.color)}"><header>${disc(def.icon, def.color)}<div><b>${t(r.ok ? 'jobDone' : 'jobFail')}</b><span>${r.title}</span></div></header>
      <div class="rs-stars">${[0, 1, 2, 3, 4].map((i) => html`<span class="${i < Math.floor(r.stars + 0.01) ? 'on' : i < r.stars - 0.2 ? 'on half' : ''}">${icon('star')}<i>${icon('star')}</i></span>`)}</div>
      <ul>${lines.map((l, i) => html`<li style="--i:${i}"><span>${l.label}</span><b class="${l.amount < 0 ? 'neg' : ''}">${signed(l.amount)}</b></li>`)}</ul>
      <div class="rs-total"><span>${t('total')}</span><b>${money(0)}</b></div>
      <footer><q>${r.comment}</q>${r.fame ? html`<span class="rs-fame">${icon('star')}${r.fame > 0 ? '+' : '−'}${Math.abs(r.fame)} ${t('fameGain')}</span>` : ''}</footer>
      ${!r.ok ? html`<em class="stamp">${t('failStamp')}</em>` : r.stars >= 4.95 ? html`<em class="stamp gold">${t('perfectStamp')}</em>` : ''}</aside>`);
    this.stage.root.append(n);
    const live = () => run === this.resultRun && n.isConnected;
    await wait(reducedMotion() ? 0 : 380);
    for (const s of n.querySelectorAll('.rs-stars .on')) {
      if (!live()) return;
      s.classList.add('hit');
      this.stage.sfx('starPing');
      await wait(reducedMotion() ? 0 : 170);
    }
    if (!live()) return;
    n.classList.add('lines');
    roll($(n, '.rs-total b'), 0, r.total, 750, money, 160 + lines.length * 90);
    await wait(700 + lines.length * 90);
    if (!live()) return;
    n.classList.add('stamped');
    await wait(slim ? 2000 : 3100);
    if (!live()) return;
    n.classList.add('bye');
    await wait(420);
    n.remove();
  }

  // ---- level banner

  async levelUp(o: { level: number; title: string; unlocks: string[] }) {
    this.stage.root.querySelectorAll('.lvlup').forEach((n) => n.remove());
    const n = el(html`<div class="lvlup" role="status"><div class="lu-rays">${rays(14, 'transparent', '#ffc21c')}</div><div class="lu-band"><span class="lu-n"><small>${t('levelUp')}</small><b class="paint">${o.level}</b></span><div><b class="lu-t paint">${o.title}</b>${o.unlocks.length ? html`<ul><li class="lu-l">${icon('star')}${t('unlocked')}</li>${o.unlocks.slice(0, 4).map((u, i) => html`<li style="--i:${i}">${u}</li>`)}</ul>` : ''}</div></div></div>`);
    this.stage.root.append(n);
    await wait(this.stage.compact ? 3200 : 4600 + o.unlocks.length * 250);
    n.classList.add('bye');
    await wait(420);
    n.remove();
  }

  // ---- pops

  pop(text: string, tone: 'good' | 'great' | 'bad' | 'money' | 'info' = 'good') {
    if (this.stage.compact) {
      // The combo counter and the job card tell the rest.
      if (tone === 'money') this.toast(text, 'coin');
      return;
    }
    const n = el(html`<b class="pop ${tone}" style="--r:${((Math.random() - 0.5) * 9).toFixed(1)}deg">${text}</b>`);
    while (this.pops.childElementCount > 3) this.pops.firstElementChild!.remove();
    this.pops.append(n);
    setTimeout(() => n.remove(), tone === 'great' ? 1700 : 1350);
  }

  // ---- toasts and chatter

  toast(text: string, ic = 'star', minor = false) {
    if (!this.stage.compact) {
      while (this.toasts.childElementCount > 2) this.toasts.firstElementChild!.remove();
      this.post(text, ic, 2600 + text.length * 35);
      return;
    }
    const q = this.queue;
    if (minor || q.some((m) => m.text === text)) return;
    // Old news is dropped rather than caught up with.
    if (q.length > 2) q.splice(1, 1);
    q.push({ text, ic });
    if (q.length === 1) this.next();
  }

  private next() {
    const m = this.queue[0];
    if (!m) return;
    this.post(m.text, m.ic, 1500 + m.text.length * 28, () => {
      if (this.queue[0] !== m) return;
      this.queue.shift();
      this.next();
    });
  }

  private post(text: string, ic: string, ms: number, done = () => {}) {
    const n = el(html`<div class="toast"><span>${icon(ic)}</span><b>${text}</b></div>`);
    this.toasts.append(n);
    setTimeout(() => {
      n.classList.add('bye');
      setTimeout(() => {
        n.remove();
        done();
      }, 320);
    }, ms);
  }

  say(name: string, text: string, color = '#ffc21c') {
    if (this.stage.compact) return;
    const c = this.chat;
    clearTimeout(this.chatTimer);
    $(c, 'b').textContent = name;
    $(c, 'b').style.color = /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#ffc21c';
    $(c, 'span').textContent = text;
    c.classList.remove('hide');
    anim(c, [{ transform: 'translate(-50%,1rem)', opacity: 0 }, { transform: 'translate(-50%,0)', opacity: 1 }], 240);
    this.chatTimer = window.setTimeout(() => c.classList.add('hide'), 1900 + text.length * 48);
  }

  // ---- countdown

  countdown(v: number | 'go') {
    const n = el(html`<b class="paint ${v === 'go' ? 'go' : ''}">${v === 'go' ? t('go') : v}</b>`);
    this.cd.replaceChildren(n);
    setTimeout(() => n.remove(), v === 'go' ? 1000 : 950);
  }

  // ---- fades

  async fade(to: 0 | 1, seconds: number) {
    this.veil.style.transition = `opacity ${seconds}s ${to ? 'ease-in' : 'ease-out'}`;
    void this.veil.offsetWidth;
    this.veil.style.opacity = String(to);
    await wait(seconds * 1000);
  }

  cinema(on: boolean) {
    this.bars.classList.toggle('on', on);
  }

  /** Leaving a session: nothing from the last ride may linger over the title. */
  clear() {
    this.resultRun++;
    this.pops.replaceChildren();
    this.toasts.replaceChildren();
    this.queue = [];
    this.cd.replaceChildren();
    this.chat.classList.add('hide');
    this.stage.root.querySelectorAll('.result,.lvlup,.chapter').forEach((n) => n.remove());
  }
}
