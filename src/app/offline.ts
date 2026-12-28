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
  private title = false;
  private switching = false;
  private attempt = 0;
  private timeout?: ReturnType<typeof setTimeout>;
  private watching: ServiceWorker | null = null;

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
    // iOS often resumes the same document instead of starting the Home Screen app again.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void this.check();
    });
    addEventListener('pageshow', (e) => { if (e.persisted) void this.check(); });
    addEventListener('online', () => void this.check());
    let controller = navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      const previous = controller;
      controller = navigator.serviceWorker.controller;
      if ((!previous && !this.switching) || !controller || previous === controller) return;
      this.switching = false;
      clearTimeout(this.timeout);
      if (this.loading || this.title) location.reload();
      else this.set({ update: true, check: undefined });
    });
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
  retry() {
    this.set({ copy: 'loading', progress: 0 });
    navigator.serviceWorker.controller?.postMessage('check');
    return this.probe();
  }

  check() {
    return this.state.copy === 'failed' ? this.retry() : this.probe();
  }

  private async probe() {
    if (this.state.update || this.state.check === 'checking') return;
    if (this.reg?.waiting && this.reg.active) return this.arrived();
    if (this.watching && this.watching === this.reg?.installing) return;
    const attempt = ++this.attempt;
    this.set({ check: 'checking' });
    // A stalled registration must not leave the manual check disabled forever.
    this.timeout = setTimeout(() => {
      this.attempt++;
      this.checked('failed');
      if (!navigator.serviceWorker.controller) this.set({ copy: 'failed' });
    }, 30_000);
    try {
      const reg = this.reg?.active ? this.reg : await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      if (attempt !== this.attempt) return;
      if (reg !== this.reg) {
        this.reg = reg;
        reg.addEventListener('updatefound', () => this.follow(reg.installing));
      }
      if (!navigator.serviceWorker.controller && reg.active) reg.active.postMessage('check');
      if (reg.active && !reg.waiting && !reg.installing) await reg.update();
      if (attempt !== this.attempt || this.state.update) return;
      if (reg.waiting && reg.active) this.arrived();
      else if (reg.installing?.state === 'installing') this.follow(reg.installing);
      else this.checked('current');
    } catch {
      if (attempt !== this.attempt || this.state.update) return;
      this.checked('failed');
      if (!navigator.serviceWorker.controller) this.set({ copy: 'failed' });
    }
  }

  private checked(check: Offline['check']) {
    clearTimeout(this.timeout);
    this.set({ check });
  }

  private follow(w: ServiceWorker | null) {
    if (!w || this.watching === w) return;
    this.watching = w;
    this.attempt++;
    const first = !this.reg?.active;
    this.checked('downloading');
    w.addEventListener('statechange', () => {
      if (w !== this.watching) return;
      if (w.state === 'installed') {
        this.watching = null;
        if (first) this.checked('current');
        else this.arrived();
      } else if (w.state === 'redundant') {
        this.watching = null;
        this.checked('failed');
        if (first) this.set({ copy: 'failed' });
      }
    });
  }

  private arrived() {
    clearTimeout(this.timeout);
    this.set({ update: true, check: undefined });
    this.applyIfSafe();
  }

  private applyIfSafe() {
    if (!this.state.update || this.switching || !(this.loading || this.title)) return;
    try {
      if (this.reg?.waiting && Date.now() - Number(sessionStorage.getItem(TOOK_OVER)) < 60_000) return;
      if (this.reg?.waiting) sessionStorage.setItem(TOOK_OVER, String(Date.now()));
    } catch { return; } // The explicit update button still works without storage.
    this.update();
  }

  atTitle(visible: boolean) {
    this.title = visible;
    // A single action can close several layers before starting a game.
    if (visible && this.state.update) queueMicrotask(() => this.applyIfSafe());
  }

  settled() {
    this.loading = false;
  }

  /** Restarts the game with the new version. */
  update() {
    if (!this.loading && !this.title) return;
    const waiting = this.reg?.waiting;
    // Another window may have been quicker.
    if (!waiting) return location.reload();
    if (this.switching) return;
    this.switching = true;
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
