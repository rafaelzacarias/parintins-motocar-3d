import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { build } from 'vite';
import { OfflineCopy } from '../src/app/offline';
import type { Offline } from '../src/ui/contracts';

const HOME = 'https://alguem.github.io/jogo/';

/** The real build, twice: as it is, and a day later with one line of text changed. */
const dirs = [0, 1].map(() => mkdtempSync(join(tmpdir(), 'motocar-')));
const [today, tomorrow] = dirs;
beforeAll(async () => {
  for (const outDir of dirs) {
    const news = { name: 'news', transform: (code: string, id: string) => (outDir === tomorrow && id.endsWith('i18n.ts') ? code.replace('Continuar', 'Seguir') : undefined) };
    await build({ logLevel: 'silent', plugins: [news], build: { outDir, emptyOutDir: true } });
  }
}, 60_000);
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
afterEach(() => vi.unstubAllGlobals());

const page = (dir: string) => readFileSync(join(dir, 'index.html'), 'utf8');
/** What the game may load: everything but lettering for other alphabets. */
const assets = (dir: string) => readdirSync(join(dir, 'assets')).filter((f) => !/\.woff$|latin-ext|vietnamese|devanagari/.test(f)).map((f) => `assets/${f}`);

/** A phone and the server it talks to, as far as sw.js can tell. */
class Phone {
  store = new Map<string, Map<string, string>>();
  /** What was asked of the server, and what the page was told. */
  asked: string[] = [];
  told: number[] = [];
  /** Files that do not come through. */
  lost: RegExp | null = null;
  /** The page the server still sends in the middle of a deploy, and the one the browser remembers from then. */
  front: string | null = null;
  stale: string | null = null;
  private on: Record<string, (e: object) => void> = {};

  constructor(public server: string) {}

  /** Starts the worker that is on the server now. `update`: there is one already. */
  boot(update = false) {
    const at = (a: string) => new URL(a, HOME).href;
    const open = (name: string) => {
      const files = this.store.get(name) ?? new Map<string, string>();
      this.store.set(name, files);
      return { match: async (a: string) => (files.has(at(a)) ? new Response(files.get(at(a))) : undefined), put: async (a: string, r: Response) => void files.set(at(a), await r.text()) };
    };
    const caches = {
      open: async (n: string) => open(n), keys: async () => [...this.store.keys()], delete: async (n: string) => this.store.delete(n),
      match: async (a: string) => (await Promise.all([...this.store.keys()].map((n) => open(n).match(a)))).find(Boolean),
    };
    const fetch = async (a: string, o: RequestInit = {}) => {
      const isPage = a.startsWith('./');
      this.asked.push(isPage ? 'page' : a);
      if (this.lost?.test(a)) throw new TypeError('Failed to fetch');
      const raw = isPage ? ((o.cache !== 'reload' && this.stale) || this.front || page(this.server)) : readFileSync(join(this.server, a));
      if (o.integrity !== `sha256-${createHash('sha256').update(raw).digest('base64')}`) throw new TypeError('Failed integrity check');
      return new Response(String(raw));
    };
    const self = {
      registration: { active: update ? {} : null }, skipWaiting: async () => undefined, addEventListener: (t: string, f: (e: object) => void) => void (this.on[t] = f),
      clients: { claim: async () => undefined, matchAll: async () => [{ postMessage: (m: { have: number }) => void this.told.push(m.have) }] },
    };
    new Function('self', 'caches', 'fetch', 'location', readFileSync(join(this.server, 'sw.js'), 'utf8'))(self, caches, fetch, { href: `${HOME}sw.js` });
    return this;
  }

  async send(type: string, e: object = {}) {
    let work: Promise<unknown> = Promise.resolve();
    this.on[type]({ ...e, waitUntil: (p: Promise<unknown>) => (work = p) });
    await work;
  }

  /** What the player gets without any signal; null where the browser is left to itself. */
  async get(address: string, mode = 'cors') {
    let answer: Promise<Response> | null = null;
    this.on.fetch({ request: { url: new URL(address, HOME).href, mode, method: 'GET' }, respondWith: (r: Promise<Response>) => (answer = r) });
    const r = await (answer as Promise<Response> | null);
    return r && r.text();
  }

  async install(update = false) {
    await this.boot(update).send('install');
    await this.send('activate');
    return this.asked.splice(0);
  }
}

describe('the copy on the device', () => {
  it('is all it takes to open the game, whatever the address says after the question mark', async () => {
    const p = new Phone(today);
    await p.install();
    expect(p.told.at(-1)).toBe(1);
    for (const a of ['./', './?lang=en&q=low', './index.html']) expect(await p.get(a, 'navigate')).toBe(page(today));
    for (const f of assets(today)) expect(await p.get(f), f).toBe(readFileSync(join(today, f), 'utf8'));
    expect(await p.get('../outro-jogo/', 'navigate')).toBeNull();
    expect(p.asked).toEqual([]);
  });

  it('goes on with a download that broke off instead of starting over', async () => {
    const p = new Phone(today);
    p.lost = /physics/;
    await expect(p.install()).rejects.toThrow();
    expect(p.told.at(-1)).toBeLessThan(1);
    p.lost = null;
    p.asked = [];
    expect(await p.install()).toEqual([expect.stringMatching(/physics/)]);
    expect(p.told.at(-1)).toBe(1);
  });

  it('fetches again what the system threw away, and owns up when it cannot', async () => {
    const p = new Phone(today);
    await p.install();
    const [files] = p.store.values(), [url] = [...files.keys()].filter((k) => k.includes('physics'));
    files.delete(url);
    p.lost = /physics/;
    await p.send('message', { data: 'check' });
    expect(p.told.at(-1)).toBe(-1);
    p.lost = null;
    await p.send('message', { data: 'check' });
    expect([p.told.at(-1), files.has(url)]).toEqual([1, true]);
  });
});

describe('a new version', () => {
  it('costs only what changed, and clears away nothing but the old one', async () => {
    const p = new Phone(today);
    await p.install();
    p.store.set('outro-jogo-v1', new Map());
    p.told = [];
    p.server = tomorrow;
    const fresh = assets(tomorrow).filter((f) => !assets(today).includes(f));
    expect((await p.install(true)).sort()).toEqual([...fresh, 'page'].sort());
    expect(await p.get('./', 'navigate')).toBe(page(tomorrow));
    expect([p.store.size, p.store.has('outro-jogo-v1')]).toEqual([2, true]);
    // The copy in use was complete all along: no reason to alarm anybody.
    expect(p.told).toEqual([]);
  });

  it('is refused until its page is out as well, and then the browser may still remember the old one', async () => {
    const p = new Phone(today);
    await p.install();
    p.server = tomorrow;
    p.front = p.stale = page(today);
    await expect(p.install(true)).rejects.toThrow();
    p.front = null;
    await p.install(true);
    expect(await p.get('./', 'navigate')).toBe(page(tomorrow));
  });
});

describe('what the player is told', () => {
  const later = () => new Promise((r) => setTimeout(r));

  /** The page's surroundings; `register` answers with `reg`, or never. */
  function start(o: { controller?: boolean; register?: () => Promise<object>; agent?: string } = {}) {
    const worker = (state: string) => Object.assign(new EventTarget(), { state, postMessage: vi.fn() });
    const reg = Object.assign(new EventTarget(), { installing: null as ReturnType<typeof worker> | null, waiting: null as ReturnType<typeof worker> | null, active: null as ReturnType<typeof worker> | null, update: vi.fn(async () => undefined) });
    const controller = o.controller ? worker('activated') : null;
    reg.active = controller;
    const register = vi.fn(o.register ?? (async () => reg));
    const sw = Object.assign(new EventTarget(), { controller, register }), win = new EventTarget(), reload = vi.fn(), session = new Map<string, string>();
    const doc = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', doc);
    vi.stubGlobal('navigator', { userAgent: o.agent ?? 'Android', platform: '', maxTouchPoints: 5, serviceWorker: sw });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('addEventListener', win.addEventListener.bind(win));
    vi.stubGlobal('location', { reload });
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => void session.set(k, v) });
    const seen: Offline[] = [];
    const copy = new OfflineCopy((s) => seen.push(s));
    return {
      copy, reg, controller, register, win, doc, reload, now: () => seen.at(-1)!,
      have: (have: number) => void sw.dispatchEvent(new MessageEvent('message', { data: { have } })),
      turn: (w: ReturnType<typeof worker>, state: string) => ((w.state = state), void w.dispatchEvent(new Event('statechange'))),
      /** A newer version comes in from the server. */
      arrive() {
        const w = (reg.installing = worker('installing'));
        reg.dispatchEvent(new Event('updatefound'));
        reg.installing = null;
        reg.waiting = w;
        this.turn(w, 'installed');
        return w;
      },
      take() {
        reg.active = sw.controller = worker('activated');
        reg.waiting = null;
        sw.dispatchEvent(new Event('controllerchange'));
      },
    };
  }

  it('knows the copy is complete on a signal that never answers, or answers nonsense', async () => {
    for (const register of [() => new Promise<never>(() => undefined), () => Promise.reject(new Error('404'))]) {
      const s = start({ controller: true, register });
      expect(s.controller!.postMessage).toHaveBeenCalledWith('check');
      s.have(1);
      await later();
      expect(s.now().copy).toBe('ready');
    }
  });

  it('sends whoever came in through another app to a real browser', () => {
    const chrome = 'Mozilla/5.0 (Linux; Android 16; Pixel 10) Chrome/153 Mobile';
    expect(start({ agent: chrome }).now().copy).toBe('loading');
    expect(start({ agent: chrome.replace('Pixel 10', 'Pixel 10; wv') }).now().copy).toBe('no');
  });

  it('does not take late news for progress after a failure, and tries again once there is a signal', async () => {
    const s = start();
    await later();
    const w = (s.reg.installing = Object.assign(new EventTarget(), { state: 'installing', postMessage: vi.fn() }));
    s.reg.dispatchEvent(new Event('updatefound'));
    s.have(0.4);
    s.turn(w, 'redundant');
    s.have(0.9);
    expect(s.now().copy).toBe('failed');
    s.win.dispatchEvent(new Event('online'));
    await later();
    s.have(1);
    expect([s.register.mock.calls.length, s.now().copy]).toEqual([2, 'ready']);
  });

  it('checks on resume, coalesces concurrent checks and allows a manual retry without losing the offline copy', async () => {
    const s = start({ controller: true, agent: 'iPhone' });
    s.have(1);
    await later();
    s.reg.update.mockClear().mockRejectedValueOnce(new Error('no signal'));
    s.doc.hidden = true;
    s.doc.dispatchEvent(new Event('visibilitychange'));
    expect(s.reg.update).not.toHaveBeenCalled();
    s.doc.hidden = false;
    s.doc.dispatchEvent(new Event('visibilitychange'));
    s.win.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    expect(s.reg.update).toHaveBeenCalledOnce();
    await later();
    expect(s.now()).toMatchObject({ check: 'failed', copy: 'ready' });
    await s.copy.check();
    expect(s.now()).toMatchObject({ check: 'current', copy: 'ready' });
  });

  it('also repairs missing offline files when checking from settings', async () => {
    const s = start({ controller: true });
    s.have(-1);
    await later();
    expect(s.now().copy).toBe('failed');
    s.controller!.postMessage.mockClear();
    await s.copy.check();
    expect(s.controller!.postMessage).toHaveBeenCalledWith('check');
    s.have(1);
    expect(s.now().copy).toBe('ready');
  });

  it('reports a failed upgrade separately from a working copy and retries on reconnect', async () => {
    const s = start({ controller: true });
    await later();
    s.have(1);
    const w = s.reg.installing = Object.assign(new EventTarget(), { state: 'installing', postMessage: vi.fn() });
    s.reg.dispatchEvent(new Event('updatefound'));
    expect(s.now().check).toBe('downloading');
    s.reg.installing = null;
    s.turn(w, 'redundant');
    expect(s.now()).toMatchObject({ check: 'failed', copy: 'ready', update: false });
    s.win.dispatchEvent(new Event('online'));
    await later();
    expect(s.now().check).toBe('current');
  });

  it('a new version takes over behind the loading screen, but not twice in a row', async () => {
    const s = start({ controller: true });
    await later();
    expect(s.arrive().postMessage).toHaveBeenCalledWith('restart');
    s.take();
    expect(s.reload).toHaveBeenCalledTimes(1);
    expect(s.arrive().postMessage).not.toHaveBeenCalled();
  });

  it('waits for the bare title, including if the player leaves it during activation', async () => {
    const g = start({ controller: true });
    await later();
    g.copy.settled();
    const w = g.arrive();
    expect([g.now().update, w.postMessage.mock.calls.length]).toEqual([true, 0]);
    g.copy.update();
    g.copy.atTitle(true);
    g.copy.atTitle(false);
    await later();
    expect(w.postMessage).not.toHaveBeenCalled();
    g.copy.atTitle(true);
    await later();
    expect(w.postMessage).toHaveBeenCalledWith('restart');
    g.copy.atTitle(false);
    g.take();
    expect(g.reload).not.toHaveBeenCalled();
    g.copy.atTitle(true);
    await later();
    expect(g.reload).toHaveBeenCalledTimes(1);
  });
});
