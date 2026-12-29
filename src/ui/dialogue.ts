/** Conversation panel with typewriter text, and the chapter title card. */
import { tr } from '../core/lang';
import { teamTint } from '../game/cast';
import { oppositeTeam, SPEAKERS, type Line } from '../game/data';
import type { DialogueVars } from './contracts';
import { $, anim, el, html, reducedMotion, wait } from './dom';
import { t } from './i18n';
import { localPortrait } from './faces';
import { icon } from './icons';
import { portrait } from './portraits';
import { actions, type Stage } from './stage';

const CPS = 52;

export class Dialogue {
  private node: HTMLElement | null = null;
  private lines: Line[] = [];
  private vars: DialogueVars = { team: 'garantido' };
  private i = 0;
  private typed = 0;
  private full = '';
  private raf = 0;
  private who: Line['who'] | null = null;
  private done: (() => void) | null = null;

  constructor(private stage: Stage) {}

  play(lines: Line[], vars: DialogueVars): Promise<void> {
    this.finish();
    if (!lines.length) return Promise.resolve();
    this.lines = lines;
    this.vars = vars;
    this.i = 0;
    this.who = null;
    return new Promise((r) => {
      this.done = r;
      this.render();
    });
  }

  relang() {
    if (!this.done) return;
    this.who = null;
    this.render();
  }

  private render() {
    const n = el(html`<section class="scr dlg"><button class="dlg-skip" data-a="skip">${t('skip')}<kbd class="keycap">Esc</kbd></button>
      <div class="dlg-box paper" data-a="next"><div class="dlg-face"></div><b class="dlg-name"></b><p class="dlg-t" aria-live="polite"><span></span><i></i></p>
      <div class="dlg-foot"><span class="dots">${this.lines.map(() => html`<i></i>`)}</span><button class="dlg-next" data-a="next">${t('nextLine')}<kbd class="keycap">Enter</kbd></button></div></div></section>`);
    actions(n, { next: () => this.advance(), skip: () => this.end(true) });
    this.node = n;
    this.stage.mount('dialogue', n, {
      back: () => this.end(true), initial: '.dlg-next',
      nav: (d) => {
        if (d !== 'ok') return d !== 'back';
        this.advance();
        return true;
      },
    });
    this.line();
  }

  private line() {
    const n = this.node!, l = this.lines[this.i], sp = typeof l.who === 'string' ? SPEAKERS[l.who] : l.who;
    this.full = tr(l.text, this.vars);
    this.typed = 0;
    n.style.setProperty('--sc', l.who === 'rival' ? teamTint(oppositeTeam(this.vars.team)) : sp.color);
    if (l.who !== this.who) {
      this.who = l.who;
      const f = $(n, '.dlg-face');
      f.replaceChildren(el<SVGElement>(typeof l.who === 'string' ? portrait(l.who, this.vars.team) : localPortrait(l.who.look, l.who.color, l.who.cross)));
      anim(f, [{ transform: 'translateY(2rem) rotate(-14deg) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], 420, 'cubic-bezier(.2,1.5,.4,1)');
      const name = $(n, '.dlg-name');
      name.textContent = tr(sp.name);
      anim(name, [{ transform: 'translateX(-1.500rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 360);
    }
    n.querySelectorAll('.dots i').forEach((d, k) => (d.className = k < this.i ? 'past' : k === this.i ? 'cur' : ''));
    n.classList.remove('ready');
    cancelAnimationFrame(this.raf);
    if (reducedMotion()) this.complete();
    else {
      let last = performance.now();
      const step = (now: number) => {
        if (this.node !== n) return;
        // Punctuation breathes: the rate drops right after a stop or comma.
        const slow = /[.!?…]/.test(this.full[Math.floor(this.typed) - 1] ?? '') ? 0.18 : /[,;:]/.test(this.full[Math.floor(this.typed) - 1] ?? '') ? 0.4 : 1;
        this.typed += (Math.min(60, now - last) / 1000) * CPS * slow;
        last = now;
        if (this.typed >= this.full.length) return this.complete();
        this.write(Math.floor(this.typed));
        this.raf = requestAnimationFrame(step);
      };
      this.write(0);
      this.raf = requestAnimationFrame(step);
    }
  }

  /** The unread part stays in the layout, invisible, so words never jump lines. */
  private write(k: number) {
    const p = $(this.node!, '.dlg-t');
    p.firstElementChild!.textContent = this.full.slice(0, k);
    p.lastElementChild!.textContent = this.full.slice(k);
  }

  private complete() {
    cancelAnimationFrame(this.raf);
    this.typed = this.full.length;
    this.write(this.full.length);
    this.node!.classList.add('ready');
  }

  private advance() {
    if (this.typed < this.full.length) {
      this.complete();
      return;
    }
    if (++this.i >= this.lines.length) {
      this.end(false);
      return;
    }
    this.stage.sfx('uiMove');
    this.line();
  }

  private end(skipped: boolean) {
    this.stage.sfx(skipped ? 'uiBack' : 'uiSelect');
    this.finish();
  }

  private finish() {
    cancelAnimationFrame(this.raf);
    if (this.node) {
      this.node = null;
      this.stage.unmount('dialogue');
    }
    const d = this.done;
    this.done = null;
    d?.();
  }
}

/** Cinematic chapter card; never blocks the simulation. */
export async function chapterCard(root: HTMLElement, kicker: string, title: string, sub?: string): Promise<void> {
  root.querySelectorAll('.chapter').forEach((n) => n.remove());
  const headline = Array.from(title.matchAll(/\S+|\s+/g), (part) => {
    const word = part[0];
    if (!word.trim()) return word;
    return html`<span>${[...word].map((c, i) => html`<span style="--i:${part.index + i}">${c}</span>`)}</span>`;
  });
  const n = el(html`<div class="chapter" role="status"><i class="ch-swash"></i><div class="ch-in"><span class="ch-k">${icon('feather')}${kicker}</span><b class="ch-t paint">${headline}</b>${sub ? html`<span class="ch-s">${sub}</span>` : ''}</div></div>`);
  root.append(n);
  await wait(3300 + Math.min(1200, title.length * 22));
  n.classList.add('bye');
  await wait(480);
  n.remove();
}
