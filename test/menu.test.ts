import { beforeAll, describe, expect, it } from 'vitest';
import { tr } from '../src/core/lang';
import { Rng } from '../src/core/rng';
import { NEWS } from '../src/game/chatter';
import { JOBS } from '../src/game/data';
import { Game } from '../src/game/game';
import { GOODS } from '../src/game/goods';
import { rollGood } from '../src/game/jobs';
import { newSave } from '../src/game/progress';
import type { SaveData } from '../src/game/types';
import { STEP } from '../src/physics/physics';
import { makeWorld } from './stubs';

const KEY = 'motocar-parintins-save-v1';
/** Written by the build before the menu existed (f74989c), after a bot reached level 4. Never update it: real players have saves like this. */
const OLD_SAVE = '{"v":1,"team":"caprichoso","day":2,"money":88,"fame":223,"level":4,"storyDone":3,"loadout":{"engine":1,"tires":1,"brakes":0,"suspension":0,"tank":0,"bed":1,"straps":1,"canopy":1,"guarana":0,"sound":0,"lights":0,"horn":"bibi","paint":"azul","team":"caprichoso"},"ownedPaints":["ferrugem","azul"],"ownedHorns":["bibi"],"fuel":0.7191372276031947,"health":1,"feathers":[11,23,26,22],"stats":{"jobs":8,"perfect":3,"earned":1031,"distance":7545.167541771024,"bestCombo":150,"bestAir":0,"topSpeed":59.53291741373663,"smashed":0,"gas":4,"pax":6,"playSeconds":749.0833333329807},"finished":false,"hints":["go","steer","load","fragile","phone","boost","garage","horn","cruise","drift"]}';

const idle = { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false };
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

async function resume(save: string) {
  const log: string[] = [];
  const w = await makeWorld(log);
  w.store!.setItem(KEY, save);
  const g = new Game(w);
  g.toTitle();
  g.continueGame();
  await flush();
  return { g, log, saved: () => JSON.parse(w.store!.getItem(KEY)!) as SaveData };
}

let game: Awaited<ReturnType<typeof resume>>;
beforeAll(async () => { game = await resume(OLD_SAVE); });

it('highlights Zap briefly for a new driver and remembers opening it across reloads', async () => {
  const { g, saved } = await resume(JSON.stringify(newSave('garantido')));
  expect(g.tutorial.phoneHint).toBe(true);
  g.progress.s.stats.playSeconds = 10;
  expect(g.tutorial.phoneHint).toBe(false);
  g.progress.s.stats.playSeconds = 2;
  g.action('phone');
  expect(g.tutorial.phoneHint).toBe(false);
  const again = await resume(JSON.stringify(saved()));
  expect(again.g.tutorial.phoneHint).toBe(false);
});

describe('tutorial hints', () => {
  /** A driver under way with a load on old rope, so that the advice about it is due. */
  const loaded = async (touch: boolean) => {
    const { g, saved } = await resume(JSON.stringify({ ...newSave('garantido'), pedalDone: 3, storyDone: 2, day: 2, hints: ['go', 'steer', 'load', 'phone'] }));
    Object.assign(g.w.ui.touch, { active: touch });
    Object.assign(g, { runner: { phase: 'run' }, nearTarget: () => false });
    Object.defineProperty(g.bay, 'aboard', { get: () => [{}] });
    g.tutorial.hush(0);
    const shown = () => g.tutorial.prompt?.key === '!';
    /** Seconds it stays on screen. */
    const watch = (seconds: number) => { let on = 0; for (let t = 0; t < seconds; t += 0.1) { g.tutorial.step(0.1); if (shown()) on += 0.1; } return on; };
    return { g, saved, watch, shown };
  };

  it.each([false, true])('stay long enough to be read (touch: %s), and an ignored one comes back once, after the mistake', async (touch) => {
    const { g, watch, shown } = await loaded(touch), { hints, hintsMissed } = g.progress.s;
    expect(watch(12)).toBeCloseTo(6.5, 0);
    expect(hintsMissed).toContain('fragile');
    expect(hints).not.toContain('fragile');
    expect(watch(30)).toBe(0);
    g.tutorial.mistake('drop');
    expect(shown()).toBe(true);
    expect(watch(12)).toBeCloseTo(6.5, 0);
    expect(hints).toContain('fragile');
    g.tutorial.mistake('drop');
    expect(shown()).toBe(false);
  });

  it('do not bring up old rope once it has been replaced', async () => {
    const { g, watch, shown } = await loaded(true);
    watch(12);
    g.progress.s.loadout.straps = 1;
    g.tutorial.mistake('drop');
    expect(shown()).toBe(false);
  });
});

describe('an old save meets the new menu', () => {
  it('keeps every bit of progress', () => {
    const old = JSON.parse(OLD_SAVE) as SaveData, { stats, ...rest } = old;
    expect(game.g.progress.s).toMatchObject(rest);
    expect(game.g.pedaling).toBe(false);
    expect(game.g.progress.s.difficulty).toBe('normal');
    expect(game.g.mission?.id).toBe('s4');
    expect(game.g.progress.s.stats).toMatchObject({ ...stats, playSeconds: expect.any(Number) });
    expect(game.g.mode).toBe('drive');
  });

  it.each(GOODS.map((good) => [good.id, good] as const))('can fetch and deliver %s without the save ever naming it', async (id, good) => {
    const { g, log, saved } = game;
    const job = rollGood({ layout: g.w.layout, rng: new Rng(7), level: Math.max(good.level ?? 1, JOBS[good.kind].level), team: 'caprichoso', tune: g.progress.tune, tiers: () => 2, x: 0, z: 0 }, good);
    const jobs = g.progress.s.stats.jobs;
    void g.accept(job);
    await flush();
    for (let i = 0; i <= job.plan.length; i++) {
      const t = g.runner!.target!;
      g.sim.teleport(t.x, g.groundY(t.x, t.z), t.z, t.heading);
      for (let s = 0; s < 8 && g.runner?.target === t; s += STEP) g.fixed(idle);
    }
    await flush();
    expect(g.runner).toBeNull();
    // The customer still has to say goodbye.
    for (let s = 0; s < 1.5; s += STEP) g.fixed(idle);
    await flush();
    expect(log.pop()).toMatch(new RegExp(`^SAYS ${job.client}: .{30}`));
    const line = log.filter((l) => /^(OK|FAIL)/.test(l)).pop()!;
    expect(line).toMatch(new RegExp(`^OK ${good.kind} [45]\\*`));
    if (good.good) expect(good.good.some((t) => line.endsWith(tr(t))), line).toBe(true);
    const s = saved();
    expect(s.stats.jobs).toBe(jobs + 1);
    const blank = newSave('caprichoso');
    expect(Object.keys(s).sort()).toEqual(Object.keys(blank).sort());
    expect(Object.keys(s.stats).sort()).toEqual(Object.keys(blank.stats).sort());
    expect(JSON.stringify(s)).not.toContain(`"${id}"`);
  });
});

describe('the island paper', () => {
  it('shares one rotation between morning cards and papers on consecutive ordinary days', async () => {
    const { g } = await resume(OLD_SAVE);
    const seen: string[] = [], papers: string[] = [];
    g.w.ui.chapter = async (_, title) => { seen.push(title); };
    g.w.ui.summary = async ({ headline }) => { seen.push(headline); papers.push(headline); };
    const n = NEWS.ok.length;
    for (let day = 0; day < n; day++) await g.endDay();
    expect(new Set(seen.slice(0, n)).size).toBe(n);
    expect(seen.slice(n)).toEqual(seen.slice(0, n));
    expect(papers.sort()).toEqual(NEWS.ok.map((t) => tr(t)).sort());
  });

  it('carries a real front page through a reload without eating into the quiet-day rotation', async () => {
    const { g } = await resume(OLD_SAVE);
    const papers: string[] = [], mornings: string[] = [];
    g.w.ui.chapter = async (_, title) => { mornings.push(title); };
    g.w.ui.summary = async ({ headline }) => { papers.push(headline); };
    g.history.today.crashes = 4;
    await g.endDay();
    expect(papers[0]).toContain('4');
    expect(g.history.events.at(-1)).toEqual({ day: 2, event: 'crash' });
    g.toTitle();
    g.continueGame();
    await flush();
    expect(mornings).toEqual([papers[0], papers[0]]);
    expect(g.history.today.crashes).toBe(0);
    await g.endDay();
    expect(papers[1]).toBe(tr(NEWS.ok[1]));
    expect(mornings[2]).toBe(tr(NEWS.ok[2]));
  });
});

describe('an old save meets the accessories', () => {
  it('pays once, puts them on and takes them off for free, and finds them again next time', async () => {
    const { g, log, saved } = await resume(OLD_SAVE);
    const state = ({ money, ownedAccessories, loadout }: SaveData) => [money, ownedAccessories, loadout.accessories];
    expect(state(g.progress.s)).toEqual([88, [], []]);
    g.accessory('penas');
    expect(state(saved())).toEqual([28, ['penas'], ['penas']]);
    g.accessory('sementes');
    expect(state(g.progress.s)).toEqual([28, ['penas'], ['penas']]);
    expect(log.at(-1)).toMatch(/^toast /);
    g.accessory('penas');
    expect(state(saved())).toEqual([28, ['penas'], []]);
    g.accessory('penas');
    const again = await resume(JSON.stringify(saved()));
    expect(state(again.g.progress.s)).toEqual([28, ['penas'], ['penas']]);
    // Nobody else's motocar gets dressed by accident.
    expect(newSave('garantido').loadout.accessories).toEqual([]);
  });
});
