/**
 * The page's side of playing without internet: has the browser keep a copy of the game (sw.ts), follows how far along that
 * is, and gets the game an icon on the home screen.
 */
import { isIphone, isPhone } from '../core/pace';
import type { Offline } from '../ui/contracts';

/** Chrome and its relatives hand over their install dialog, good for one use. Elsewhere the player has to find a menu. */
interface InstallDialog extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** When a new version last took over by itself, in this window. */
const TOOK_OVER = 'motocar-parintins-took-over';

export class OfflineCopy {
  private state: Offline;
  private reg: ServiceWorkerRegistration | null = null;
  private dialog: InstallDialog | null = null;
  private readonly byHand: Offline['install'];
  /** Behind the loading screen nothing is at stake yet. */
  private loading = true;

  constructor(private show: (o: Offline) => void) {
    const app = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
    this.byHand = app ? null : isIphone() ? 'iphone' : isPhone() ? 'menu' : null;
    this.state = { copy: 'loading', progress: 0, update: false, app, install: this.byHand };
    addEventListener('beforeinstallprompt', (e) => {
      // Otherwise the browser shows a banner of its own, right over the road.
      e.preventDefault();
      this.dialog = e as InstallDialog;
      if (!app) this.set({ install: 'ask' });
    });
    addEventListener('appinstalled', () => {
      this.set({ install: 'done' });
      this.hold();
    });
    if (app) this.hold();
    // Other apps open links in a browser of their own ("wv"), and no other browser gets to see what that one keeps.
    if (navigator.serviceWorker && !/; wv\)/.test(navigator.userAgent)) this.start();
    else this.set({ copy: 'no' });
  }

  private start() {
    navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ have: number }>) => {
      const { have } = e.data;
      // Progress may be reported late, after the browser has given up.
      if (this.state.copy === 'loading') this.set({ copy: have < 0 ? 'failed' : have < 1 ? 'loading' : 'ready', progress: Math.max(0, have) });
    });
    addEventListener('online', () => this.state.copy === 'failed' && void this.retry());
    void this.retry();
  }

  private set(o: Partial<Offline>) {
    this.show((this.state = { ...this.state, ...o }));
  }

  /** Asks the browser not to clear the game, the saves and the photos away when the device runs out of space. */
  private hold() {
    void navigator.storage?.persist?.().catch(() => undefined);
  }

  /** Starts the download, or goes on where it stopped. */
  async retry() {
    this.set({ copy: 'loading', progress: 0 });
    // Whoever served this page knows how the copy is doing. Registering can take forever on a signal that never answers.
    const { controller } = navigator.serviceWorker;
    controller?.postMessage('check');
    try {
      const reg = (this.reg = await navigator.serviceWorker.register('./sw.js'));
      reg.addEventListener('updatefound', () => this.follow(reg.installing));
      this.follow(reg.installing);
      if (!reg.active) return;
      if (!controller) reg.active.postMessage('check');
      if (reg.waiting) this.arrived();
      // Browsers look for a new version by themselves, but take their time.
      else reg.update().catch(() => undefined);
    } catch {
      if (!controller) this.set({ copy: 'failed' });
    }
  }

  private follow(w: ServiceWorker | null) {
    w?.addEventListener('statechange', () => {
      const first = !this.reg?.active;
      if (w.state === 'installed' && !first) this.arrived();
      if (w.state === 'redundant' && first) this.set({ copy: 'failed' });
    });
  }

  /** A new version is complete. In time for the loading screen it takes over by itself, but never twice in a row. */
  private arrived() {
    this.set({ update: true });
    if (!this.loading || Date.now() - Number(sessionStorage.getItem(TOOK_OVER)) < 60_000) return;
    sessionStorage.setItem(TOOK_OVER, String(Date.now()));
    this.update();
  }

  /** The title is up: from here on a new version waits to be asked. */
  settled() {
    this.loading = false;
  }

  /** Restarts the game with the new version. */
  update() {
    const waiting = this.reg?.waiting;
    // Another window may have been quicker.
    if (!waiting) return location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
    waiting.postMessage('restart');
  }

  async install() {
    const { dialog } = this;
    if (!dialog) return;
    this.dialog = null;
    const { outcome } = await dialog.prompt();
    this.set({ install: outcome === 'accepted' ? 'done' : this.byHand });
  }
}
