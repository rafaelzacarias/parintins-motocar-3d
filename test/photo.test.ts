import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../src/game/game';
import { Album, canSave, type Photo, share } from '../src/ui/album';
import { makeWorld } from './stubs';

const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const shot = (at: number): Photo => ({ at, blob: new Blob(['x'], { type: 'image/jpeg' }) });

afterEach(() => vi.unstubAllGlobals());

describe('photo mode', () => {
  async function street() {
    const w = await makeWorld(), buttons: boolean[] = [];
    w.ui.photoMode = (on) => void buttons.push(on);
    const g = new Game(w);
    g.toTitle();
    g.newGame('garantido');
    await flush();
    const see = () => g.frame(1 / 60, 1);
    return { g, buttons, lit: () => (see(), g.sim.pose.headlight), signs: () => (see(), w.fx.signs) };
  }

  it('shows its buttons whichever way it was opened, and leads back there', async () => {
    const { g, buttons } = await street();
    g.action('photo');
    expect([g.photo, buttons.splice(0)]).toEqual([true, [true]]);
    // By then its own buttons count as an open menu.
    g.action('photo', true);
    expect([g.photo, g.paused, buttons.splice(0)]).toEqual([false, false, [false]]);
    g.pause();
    g.setPhoto(true);
    g.action('pause', true);
    expect([g.photo, g.paused, buttons]).toEqual([false, true, [true, false]]);
  });

  it('puts the signs of the street away, and back again', async () => {
    const { g, signs } = await street();
    const seen = [signs()];
    for (const on of [true, false]) {
      g.setPhoto(on);
      seen.push(signs());
    }
    expect(seen).toEqual([true, false, true]);
  });

  it('stays closed under a menu, and is the only one where the headlight can be switched', async () => {
    const { g, lit } = await street();
    g.action('photo', true);
    g.action('lights', true);
    expect([g.photo, lit()]).toEqual([false, false]);
    g.action('photo');
    g.action('lights', true);
    expect(lit()).toBe(true);
  });
});

describe('the album', () => {
  it('holds on to what the browser will not store for as long as the game is open', async () => {
    vi.stubGlobal('indexedDB', { open() { throw new DOMException('private browsing', 'SecurityError'); } });
    const album = new Album(), late = shot(20), early = shot(10);
    expect(await album.newest()).toBeNull();
    expect([await album.add(late), await album.add(early)]).toEqual([false, false]);
    expect(await album.list()).toEqual([10, 20]);
    expect(await album.newest()).toBe(late);
    await album.remove(20);
    expect(await album.newest()).toBe(early);
  });
});

describe('sharing a picture', () => {
  const ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0.0.0 Mobile', platform: 'Linux armv81', maxTouchPoints: 5 };
  const IPHONE = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Version/17.5 Mobile', platform: 'iPhone', maxTouchPoints: 5 };
  /** An iPad says it is a Mac. */
  const IPAD = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/17.5', platform: 'MacIntel', maxTouchPoints: 5 };
  const MAC = { ...IPAD, maxTouchPoints: 0 };
  let sent: ShareData[], downloads: string[];
  /** A device whose share sheet ends like this; without `end` it has none. */
  const device = (nav: object, end?: string) => vi.stubGlobal('navigator', end === undefined ? nav : {
    ...nav, canShare: (d: ShareData) => !!d.files?.length, share: (d: ShareData) => { sent.push(d); return end ? Promise.reject(new DOMException('', end)) : Promise.resolve(); },
  });

  beforeEach(() => {
    vi.useFakeTimers();
    sent = [];
    downloads = [];
    vi.stubGlobal('document', { createElement: () => ({ download: '', click() { downloads.push(this.download); } }) });
  });
  afterEach(() => void vi.useRealTimers());

  it('hands the phone a dated JPEG, and leaves it at that when the sheet is closed', async () => {
    for (const end of ['', 'AbortError', 'InvalidStateError']) {
      device(ANDROID, end);
      await share(shot(new Date(2026, 5, 28, 21, 4, 9).getTime()));
      const { files } = sent.pop()!;
      expect([files![0].name, files![0].type, files![0].size]).toEqual(['parintins-20260628-210409.jpg', 'image/jpeg', 1]);
    }
    expect(downloads).toEqual([]);
  });

  it('downloads it where there is no share sheet, or where that is not allowed to open', async () => {
    device(MAC);
    await share(shot(0));
    device(ANDROID, 'NotAllowedError');
    await share(shot(0));
    expect([sent.length, downloads.length]).toEqual([1, 2]);
  });

  it('offers a download beside the sheet, except on Apple phones and tablets, where it would miss the gallery', () => {
    const offers = [ANDROID, IPHONE, IPAD, MAC].map((nav) => { device(nav, ''); return canSave(); });
    expect(offers).toEqual([true, false, false, true]);
    // With no sheet it is the only way out.
    device(IPHONE);
    expect(canSave()).toBe(true);
  });
});
