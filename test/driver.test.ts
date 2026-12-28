import { afterEach, describe, expect, it } from 'vitest';
import { getLang, setLang, setSex, tr, type Txt } from '../src/core/lang';
import { Rng } from '../src/core/rng';
import * as chatter from '../src/game/chatter';
import { CLIENTS, TOURISTS } from '../src/game/cast';
import { LEVELS, PROLOGUE, STORY } from '../src/game/data';
import * as farewells from '../src/game/farewells';
import { Game } from '../src/game/game';
import { GOODS } from '../src/game/goods';
import { newSave, SLOTS } from '../src/game/progress';
import type { SaveData } from '../src/game/types';
import { STR } from '../src/ui/i18n';
import type { SavedGames } from '../src/ui/contracts';
import { CLOTHS, defaultLook, type DriverLook, DYES, fixLook, LOOKS, randomLook, sameLook } from '../src/vehicle/look';
import { makeWorld, startMotocar } from './stubs';

const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const lang = getLang();
afterEach(() => {
  setSex('m');
  setLang(lang);
});

const HER: DriverLook = { sex: 'f', skin: 'p7', hair: 'trancas', dye: 'boi', hat: 'palha', top: 'florida', cloth: 'branco', bottom: 'short' };

describe('the driver', () => {
  it('survives saves that know less, or more, than this build', () => {
    expect(fixLook(undefined, 'caprichoso')).toEqual(defaultLook('caprichoso'));
    expect(fixLook({ sex: 'f', hair: 'moicano', hat: 7, extra: 1 }, 'garantido')).toEqual({ ...defaultLook('garantido'), sex: 'f' });
    expect(fixLook(JSON.parse(JSON.stringify(HER)), 'garantido')).toEqual(HER);
  });

  it('comes out of the dice different every time, and in the end in every way there is', () => {
    const r = new Rng(5), seen = Object.fromEntries(Object.keys(LOOKS).map((k) => [k, new Set<string>()]));
    let look = defaultLook('garantido');
    for (let i = 0; i < 900; i++) {
      const next = randomLook(r, look);
      expect(sameLook(next, look)).toBe(false);
      expect(fixLook(next, 'garantido')).toEqual(next);
      for (const k in next) seen[k].add(next[k as keyof DriverLook]);
      look = next;
    }
    for (const k in seen) expect(seen[k].size, k).toBe(LOOKS[k as keyof DriverLook].length);
  });

  it('is never offered the colour of the other side', () => {
    const red = (c: number) => (c >> 16) > 180 && ((c >> 8) & 255) < 70 && (c & 255) < 70, blue = (c: number) => (c & 255) > 180 && c >> 16 < 90;
    for (const s of [...CLOTHS, ...DYES]) {
      expect(red(typeof s.hex === 'number' ? s.hex : s.hex.caprichoso), s.id).toBe(false);
      expect(blue(typeof s.hex === 'number' ? s.hex : s.hex.garantido), s.id).toBe(false);
    }
  });
});

describe('what people call the driver', () => {
  const texts = (o: unknown): Txt[] => (!o || typeof o !== 'object' ? [] : 'pt' in o && 'en' in o ? [o as Txt] : Object.values(o).flatMap(texts));
  const chatterGenderForms = texts(chatter).filter((t) => /\{[^{}]*\|[^{}]*\}/.test(t.pt) || /\{[^{}]*\|[^{}]*\}/.test(t.en));
  const farewellAddresses = [
    farewells.ENDINGS.gas.bye[0], farewells.ENDINGS.ice.bye[0], farewells.ENDINGS.race.sorry[0], farewells.ENDINGS.race.bye[2],
    farewells.ENDINGS.move.bye[0], farewells.ENDINGS.float.bye[1], farewells.MEDICINE.bye[0], farewells.REMARKS[1].say[0],
    farewells.REMARKS[1].say[1], farewells.REMARKS[4].say[0], farewells.REMARKS[8].say[0],
  ];
  const goodsAddresses = texts(GOODS).filter((t) => !t.pt.startsWith('Espia a fila que já formou:'));
  /** Speech addressed to or about the driver; other collections can quote or describe other people. */
  const said = [LEVELS, PROLOGUE, STORY, chatter.PAX, chatter.NEWS, chatter.RIVAL_LINES, chatter.REQUESTS, chatter.remarks(HER), STR.noJobs, STR.statsTitle, STR.photoCap, STR.thanks].flatMap(texts);
  const addedSpeech = [chatterGenderForms, CLIENTS, goodsAddresses, farewellAddresses, farewells.ZAP].flatMap(texts);
  const allSpeech = [chatter, CLIENTS, TOURISTS, GOODS, farewells.ENDINGS, farewells.MEDICINE, farewells.ARRIVALS, farewells.REMARKS, farewells.ZAP].flatMap(texts);

  it('follows who is driving', () => {
    setLang('pt');
    const line = STORY[0].brief[0].text;
    expect([tr(line), tr(LEVELS[5].title)]).toEqual([expect.stringMatching(/^Curumim, /), 'Rei da Rampa']);
    setSex('f');
    expect([tr(line), tr(LEVELS[5].title)]).toEqual([expect.stringMatching(/^Cunhantã, /), 'Rainha da Rampa']);
    expect(tr(LEVELS[5].title, undefined, 'm')).toBe('Rei da Rampa');
    expect(tr('{x} man{o|a} {n}', { x: 'a|b', n: 2 })).toBe('a|b mana 2');
  });

  it.each(['pt', 'en'] as const)('never mistakes her for him (%s)', (l) => {
    setLang(l);
    setSex('f');
    const him = l === 'pt' ? /\b(curumim|mano|maninho|leso|meu filho|meu consagrado|motocarreiro|rei|obrigado)\b/i : /\b(man|king|boy|dude|bro)\b/i;
    for (const t of said) expect(tr(t)).not.toMatch(him);
  });

  it.each(['pt', 'en'] as const)('uses the driver gender in added address collections (%s)', (l) => {
    setLang(l);
    setSex('f');
    const male = l === 'pt'
      ? /\b(curumim|mano|maninho|leso|meu filho|motocarreiro|moço|magrinho|menino|pávulo|trabalhador|encantado|herói|contrário)\b/i
      : /\b(man|king|boy|dude|bro)\b/i;
    for (const t of addedSpeech) expect(tr(t)).not.toMatch(male);
    if (l === 'pt') expect(tr(farewells.ENDINGS.race.bye[2])).toMatch(/^Parabéns, contrária\./);
  });

  it('uses the driver pronouns in the newly added street and arrival lines', () => {
    setLang('pt');
    setSex('f');
    const lines = [...chatter.STREET, ...chatter.HONKED, ...chatter.AWAITED].flatMap((r) => r.say);
    const addressed = lines.filter((t) => /(?:lá vai \{ele\|ela\}|É \{ele\|ela\}|let \{him\|her\}|Hush, \{he\|she\}|Did \{he\|she\}|Olha \{ele\|ela\})/.test(`${t.pt} ${t.en}`));
    expect(addressed.length).toBeGreaterThanOrEqual(6);
    for (const t of addressed) expect(tr(t)).not.toMatch(/\b(?:ele|he|him)\b/i);
  });

  it('leaves no unresolved form behind in either language', () => {
    for (const l of ['pt', 'en'] as const) for (const sex of ['m', 'f'] as const) {
      setLang(l);
      setSex(sex);
      for (const t of [...said, ...allSpeech, ...texts(STR)]) expect(tr(t)).not.toContain('|');
    }
  });

  it('passengers remark on what the driver wears, and only on that', () => {
    setLang('pt');
    const all = (l: DriverLook) => chatter.remarks(l).map((t) => tr(t)).join();
    expect(all(HER)).toMatch(/chapéu/);
    expect(all(defaultLook('garantido'))).toBe('');
    expect(all({ ...HER, hair: 'careca' })).not.toMatch(/cabelo/);
  });
});

describe('three saved games', () => {
  const FIRST = 'motocar-parintins-save-v1';
  async function start() {
    const w = await makeWorld(), seen: { title?: SavedGames; look?: DriverLook; rider?: boolean } = {};
    w.ui.showTitle = (o) => { seen.title = o; };
    w.model.setDriver = (l) => { seen.look = l; };
    w.model.setRiderVisible = (v) => { seen.rider = v; };
    const g = new Game(w);
    g.toTitle();
    const saved = (n: number) => JSON.parse(w.store!.getItem(n ? `${FIRST}-${n + 1}` : FIRST) ?? 'null') as SaveData | null;
    const play = async (go: () => void) => { go(); await flush(); };
    const quit = () => { g.progress.save(); g.toTitle(); };
    return { g, w, seen, saved, play, quit };
  }

  it('nothing is saved by just looking at the menu or the mirror', async () => {
    const { g, w, seen } = await start();
    g.tryLook(HER, 'caprichoso');
    expect(seen.look).toEqual(HER);
    g.tryLook(null);
    expect(seen.look).toEqual(defaultLook('garantido'));
    // Changing the graphics quality saves and reloads, from the title too.
    g.progress.save();
    expect((w.store as unknown as { data: Map<string, string> }).data.size).toBe(0);
    expect(seen.title).toEqual({ slots: [null, null, null], last: -1 });
  });

  it('each game takes the next free slot, keeps to it and remembers its driver', async () => {
    const { g, seen, saved, play, quit } = await start();
    await play(() => g.newGame('garantido'));
    g.progress.earn(500);
    quit();
    await play(() => g.newGame('caprichoso', HER));
    expect(seen.look).toEqual(HER);
    quit();
    expect(seen.title!.slots.map((s) => s && [s.team, s.money, s.look.sex])).toEqual([['garantido', 540, 'm'], ['caprichoso', 40, 'f'], null]);
    // The last one played is the one to continue, and stands behind the menu.
    expect(seen.title!.last).toBe(1);
    expect(seen.look).toEqual(HER);
    await play(() => g.continueGame(0));
    expect([g.team, g.progress.s.money, seen.look]).toEqual(['garantido', 540, defaultLook('garantido')]);
    g.progress.earn(7);
    quit();
    expect([seen.title!.last, saved(0)!.money, saved(1)!.money, saved(1)!.look]).toEqual([0, 547, 40, HER]);
  });

  it('locks difficulty to each game and lets a new game reuse an erased slot', async () => {
    const { g, saved, play, quit } = await start();
    await play(() => g.newGame('garantido', HER, 0, 'hard'));
    const hardTime = g.runner!.job.time;
    quit();
    await play(() => g.newGame('caprichoso'));
    expect(g.runner!.job.time).toBeGreaterThan(hardTime);
    quit();
    for (const [slot, mode, other] of [[0, 'hard', 'normal'], [1, 'normal', 'hard']] as const) {
      await play(() => g.continueGame(slot));
      expect(g.progress.s.difficulty).toBe(mode);
      expect(Reflect.set(g.progress.s, 'difficulty', other)).toBe(false);
      quit();
      expect(saved(slot)!.difficulty).toBe(mode);
    }
    g.eraseGame(0);
    await play(() => g.newGame('garantido'));
    expect(saved(0)!.difficulty).toBe('normal');
  });

  it('a fourth game waits until one is deleted, and a deleted one never comes back', async () => {
    const { g, seen, saved, play, quit } = await start();
    for (let i = 0; i < SLOTS; i++) {
      await play(() => g.newGame('garantido'));
      g.progress.earn(i);
      quit();
    }
    await play(() => g.newGame('caprichoso'));
    expect(g.mode).toBe('title');
    expect([0, 1, 2].map((i) => saved(i)!.money)).toEqual([40, 41, 42]);
    // The third is the one behind the menu: saving now must not bring it back.
    g.eraseGame(2);
    g.progress.save();
    expect([seen.title!.last, saved(2), saved(1)!.money]).toEqual([0, null, 41]);
    await play(() => g.newGame('caprichoso'));
    expect([saved(2)!.team, saved(0)!.team]).toEqual(['caprichoso', 'garantido']);
  });

  it('never writes over a game that another tab put there meanwhile', async () => {
    const { g, w, seen, saved, play } = await start();
    const other = JSON.stringify({ ...newSave('caprichoso'), money: 9040 });
    w.store!.setItem(FIRST, other);
    await play(() => g.newGame('garantido', HER, 0));
    expect([w.store!.getItem(FIRST), g.progress.slot, saved(1)!.look]).toEqual([other, 1, HER]);
    g.toTitle();
    w.store!.setItem(`${FIRST}-3`, other);
    await play(() => g.newGame('garantido', HER, 2));
    expect([g.mode, saved(2)!.money, seen.title!.slots.every(Boolean)]).toEqual(['title', 9040, true]);
    // The other way round: gone before it could be continued.
    w.store!.removeItem(FIRST);
    await play(() => g.continueGame(0));
    expect([g.mode, seen.title!.slots[0]]).toEqual(['title', null]);
  });

  it('a damaged slot counts as free and leaves the others alone', async () => {
    const { g, w, seen, play, quit } = await start();
    await play(() => g.newGame('garantido'));
    quit();
    w.store!.setItem(`${FIRST}-2`, '{"v":1,"team":"flamengo"');
    w.store!.setItem(`${FIRST}-3`, JSON.stringify({ v: 1, team: 'flamengo', money: 1, level: 99, loadout: {} }));
    w.store!.setItem('motocar-parintins-slot', '2');
    g.toTitle();
    expect(seen.title!.slots.map(Boolean)).toEqual([true, false, false]);
    expect(seen.title!.last).toBe(0);
  });

  it("the workshop's mirror changes the driver for good, but not the motocar", async () => {
    const { g, seen, saved, play } = await start();
    await play(() => startMotocar(g));
    g.abandonJob();
    await play(() => void g.openShop());
    const { loadout, money } = g.progress.s;
    g.tryLook({ ...HER, hat: 'nada' });
    g.wear(HER);
    expect(saved(0)).toMatchObject({ look: HER, loadout, money });
    expect(tr(LEVELS[0].title)).toMatch(/^(Cunhantã|Freight)/);
    await play(() => void g.closeShop());
    // Tried on without a hat, driven with it.
    expect(seen.look).toEqual(HER);
  });

  it('somebody sits at the mirror even when the camera rides in the driver’s head', async () => {
    const { g, seen, play } = await start();
    await play(() => startMotocar(g));
    g.abandonJob();
    const look = () => { g.frame(1 / 60, 1); return seen.rider; };
    expect(look()).toBe(true);
    g.action('camera');
    g.action('camera');
    expect([g.rig.mode, look()]).toEqual(['hood', false]);
    await play(() => void g.openShop());
    g.tryLook(HER);
    expect(look()).toBe(true);
    await play(() => void g.closeShop());
    expect(look()).toBe(false);
  });
});
