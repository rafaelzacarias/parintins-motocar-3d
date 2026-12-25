/** Playing without internet: the button on the title screen and the card behind it. */
import type { Offline } from './contracts';
import { $, el, html, type Raw } from './dom';
import { t, type StrKey } from './i18n';
import { icon } from './icons';
import { actions, type Stage } from './stage';

const percent = (o: Offline) => Math.floor(o.progress * 100);

export class OfflineScreen {
  private o: Offline | null = null;
  private card: HTMLElement | null = null;
  /** Whether there are games in this browser, which an iPhone would leave behind. */
  private saves = false;

  constructor(private stage: Stage) {}

  set(o: Offline) {
    this.o = o;
    const b = this.stage.root.querySelector('.fly');
    if (b) b.innerHTML = this.label(o).s;
    this.fill();
  }

  // ---- button

  /** Nothing at all where the game is not kept. */
  button(): Raw {
    return html`${this.o && html`<button class="fly" data-a="offline">${this.label(this.o)}</button>`}`;
  }

  /** In a browser it says what it is for; in the app, whether everything is on board. */
  private label(o: Offline): Raw {
    const [ic, text]: [string, string] = o.update ? ['download', t('offUpdate')]
      : !o.app || o.copy === 'no' ? ['plane', t('offline')]
      : o.copy === 'ready' ? ['plane', t('offFly')]
      : o.copy === 'failed' ? ['warn', t('offFail')] : ['download', t('offLoad', { p: percent(o) })];
    return html`${icon(ic)}<b>${text}</b>`;
  }

  press(saves: boolean) {
    this.stage.sfx('uiSelect');
    if (this.o?.update) return this.stage.cb.onOffline('update');
    this.saves = saves;
    this.open();
  }

  // ---- card

  relang() {
    if (this.card) this.open();
  }

  private open() {
    const n = el(html`<section class="scr sheet offline"><div class="sh-card paper"><header><h2>${t('offTitle')}</h2><button class="xbtn" data-a="x" aria-label="${t('close')}">${icon('close')}</button></header>
      <div class="of-body scroll" role="status"></div><footer></footer></div></section>`);
    const close = () => {
      this.stage.sfx('uiBack');
      this.card = null;
      this.stage.unmount('offline');
    };
    const go = (what: 'retry' | 'install') => () => {
      this.stage.sfx('uiSelect');
      this.stage.cb.onOffline(what);
    };
    actions(n, { x: close, retry: go('retry'), install: go('install') });
    this.card = n;
    this.fill();
    this.stage.mount('offline', n, { back: close, initial: 'footer .btn:last-child' });
  }

  /** The download goes on while the card is open. */
  private fill() {
    const n = this.card, o = this.o!;
    if (!n) return;
    const put = (sel: string, h: Raw) => {
      const e = $(n, sel);
      if (e.dataset.is === h.s) return;
      e.dataset.is = h.s;
      e.innerHTML = h.s;
    };
    const line = (ic: string, head: string, k: StrKey) => html`<div class="of-now">${icon(ic)}<div><b>${head}</b><p>${t(k)}</p></div></div>`;
    // What Safari has downloaded stays in Safari: on an iPhone only the app's own copy is worth talking about.
    const now = o.copy === 'no' ? line('warn', t('offNo'), 'offNoText')
      : o.install === 'iphone' ? line('plane', t('offIphone'), 'offIphoneText')
      : o.copy === 'failed' ? line('warn', t('offFail'), 'offFailText')
      : o.copy === 'loading' ? html`${line('download', t('offLoad', { p: percent(o) }), 'offLoadText')}<span class="bar"><i style="transform:scaleX(${o.progress})"></i></span>`
      : o.app ? line('plane', t('offFly'), 'offFlyText') : line('check', t('offReady'), 'offReadyText');
    const more = o.copy === 'no' || !o.install ? ''
      : o.install === 'iphone' ? html`<ol class="of-steps"><li><p>${t('offStep1')} ${icon('upload')} ${t('offStep1Lost')}</p></li><li><p>${t('offStep2')}</p></li><li><p>${t('offStep3')}</p></li></ol>${this.saves && html`<p class="of-note">${icon('park')}${t('offSaves')}</p>`}`
      : html`<p class="of-note">${icon('phone')}${t(({ ask: 'offAsk', menu: 'offMenu', done: 'offDone' } as const)[o.install])}</p>`;
    put('.of-body', html`${now}${more}`);
    put('footer', html`<button class="btn wood" data-a="x">${icon('arrow')}${t('back')}</button>${o.copy === 'failed' && o.install !== 'iphone' && html`<button class="btn" data-a="retry">${icon('download')}${t('offRetry')}</button>`}${o.copy !== 'no' && o.install === 'ask' && html`<button class="btn" data-a="install">${icon('phone')}${t('offInstall')}</button>`}`);
    if (this.stage.has('offline')) this.stage.focus.refocus();
  }
}
