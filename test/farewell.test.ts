import { describe, expect, it } from 'vitest';
import type { PersonLook } from '../src/core/contracts';
import { getLang, setLang, tr } from '../src/core/lang';
import { Rng } from '../src/core/rng';
import { CLIENTS, TOURISTS } from '../src/game/cast';
import { JOBS, SPEAKERS, STORY, type Line } from '../src/game/data';
import { ARRIVALS, ENDINGS, MEDICINE, REMARKS } from '../src/game/farewells';
import { Game } from '../src/game/game';
import { GOODS } from '../src/game/goods';
import { makeJob, type Job } from '../src/game/jobs';
import type { JobKind } from '../src/game/types';
import { STEP } from '../src/physics/physics';
import { makeWorld } from './stubs';

const KINDS = (Object.keys(JOBS) as JobKind[]).filter((k) => k !== 'boi');
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

/** A driver who has seen the whole story, on an ordinary working day. */
async function driver(level = 8) {
  const log: string[] = [], said: Line[] = [], looks: PersonLook[] = [];
  const w = await makeWorld(log);
  const { spawn } = w.people, { dialogue } = w.ui;
  w.people.spawn = (l) => (looks.push(l), spawn(l));
  w.ui.dialogue = (lines, vars) => (said.push(...lines), dialogue(lines, vars));
  const g = new Game(w);
  g.toTitle();
  g.newGame('garantido');
  await flush();
  Object.assign(g.progress.s, { level, fame: [0, 45, 120, 220, 350, 510, 700, 920][level - 1], storyDone: STORY.length });
  g.abandonJob();
  g.progress.save();
  const run = async (seconds: number) => {
    for (let i = 0; i < seconds / STEP; i++) {
      g.fixed({ steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false });
      if (i % 6 === 5) await flush();
    }
    await flush();
  };
  const take = async (kind: JobKind, seed = 5, ok = (_: Job) => true): Promise<Job> => {
    const roll = () => makeJob({ layout: w.layout, rng: new Rng(seed++), level: 8, team: g.team, tune: g.progress.tune, tiers: () => 3, x: 0, z: 222 }, kind);
    let job = roll();
    while (!ok(job)) job = roll();
    log.length = said.length = looks.length = 0;
    void g.accept(job);
    await flush();
    expect(g.runner?.job, 'free to take another job').toBe(job);
    return job;
  };
  /** Jumps from stop to stop, or from gate to gate, until the job is closed or `until` says so. */
  const work = async (until = () => false) => {
    for (let i = 0; i < 60 && g.runner && !until(); i++) {
      const t = g.runner.goal!;
      g.sim.teleport(t.x, g.groundY(t.x, t.z), t.z, 0);
      for (let s = 0; s < 80 && g.runner?.goal === t; s++) await run(0.1);
    }
  };
  return { g, w, log, said, looks, run, take, work };
}

describe('the last word', () => {
  it('fits the panel, whoever says it', () => {
    const own = [...CLIENTS, ...TOURISTS].flatMap((l) => l.bye), menu = GOODS.flatMap((g) => [...(g.bye ?? []), ...(g.sorry ?? [])]);
    const texts = (o: unknown): { pt: string; en: string }[] => (!o || typeof o !== 'object' ? [] : 'pt' in o && 'en' in o ? [o as { pt: string; en: string }] : Object.values(o).flatMap(texts));
    const all = [...own, ...menu, ...texts([ENDINGS, MEDICINE, ARRIVALS, REMARKS])], previous = getLang();
    try {
      for (const language of ['pt', 'en'] as const) {
        setLang(language);
        for (const sex of ['m', 'f'] as const) {
          expect(all.map((line) => tr(line, undefined, sex)).filter((line) => line.length < 20 || line.length > 130)).toEqual([]);
        }
      }
    } finally {
      setLang(previous);
    }
  });

  it.each(KINDS)('after a %s job belongs to whoever it was done for', async (kind) => {
    const { g, said, looks, run, take, work } = await driver();
    for (const botched of [false, true]) {
      const job = await take(kind, botched ? 6 : 5);
      if (botched) {
        await work(() => (kind === 'race' ? g.runner!.phase === 'race' : g.runner!.idx === job.plan.length - 1));
        if (kind === 'race') g.runner!.rival!.finished = true;
        else Object.assign(g.runner!, { timeLeft: 0, late: 20 });
        g.cabin.mood = 0.1;
      }
      await work();
      expect(g.runner).toBeNull();
      expect(said, 'the goods land first').toHaveLength(0);
      await run(4);
      expect(said).toHaveLength(1);
      const { who, text } = said[0];
      expect(tr((typeof who === 'string' ? SPEAKERS[who] : who).name)).toBe(job.client);
      for (const l of [text.pt, text.en]) expect(tr(l, g.vars())).toMatch(/^[^{}]{20,130}$/);
      if (typeof who !== 'string') {
        expect(who.cross).toBe(botched);
        // The face in the panel is the one at the door, or on the bench.
        expect(looks).toContain(who.look);
      }
      expect([g.mode, g.sim.locked]).toEqual(['drive', false]);
    }
  });

  it('is said by the neighbour at whose door it ends when nothing is left for the others', async () => {
    const { g, said, looks, run, take, work } = await driver();
    const job = await take('gas', 1, (j) => j.plan.length > 1), door = job.plan[0];
    await work(() => g.runner!.phase === 'run');
    g.bay.items.length = door.items;
    await work();
    await run(4);
    expect(said).toHaveLength(1);
    expect(said[0].who).toMatchObject({ name: door.who!.name, look: door.who!.look, cross: true });
    expect(door.who!.name).not.toBe(job.client);
    expect(looks).toContain(door.who!.look);
  });

  it('comes before the new level it earned', async () => {
    const { g, log, run, take, work } = await driver(3);
    await take('gas');
    g.progress.s.fame = 219;
    await work();
    await run(4);
    expect(log.map((l) => l.split(' ')[0]).filter((l) => l === 'SAYS' || l === 'LEVEL')).toEqual(['SAYS', 'LEVEL']);
  });

  it('is not heard by whoever quits first, and the next session starts clean', async () => {
    const { g, said, run, take, work } = await driver();
    await take('pax');
    await work();
    g.toTitle();
    g.continueGame();
    await flush();
    await run(8);
    expect(said).toHaveLength(0);
    expect(g.mode).toBe('drive');
    // Passengers of the new day leave as they should.
    await take('pax');
    await work();
    await run(12);
    expect(said).toHaveLength(1);
    expect(g.cabin.lead).toBeNull();
  });

  it('comes over the phone when the client never got to see the motocar', async () => {
    const { g, log, said, run, take, work } = await driver();
    const job = await take('express');
    await work(() => g.runner!.phase === 'run');
    Object.assign(g.runner!, { timeLeft: 0, late: 99 });
    await run(3);
    expect(log.some((l) => l.startsWith(`toast ${job.client}: `))).toBe(true);
    expect(said).toHaveLength(0);
  });

  it('is said on the spot by passengers who have had enough: nobody stays aboard', async () => {
    const { g, take, run, work } = await driver();
    const job = await take('pax');
    await work(() => g.runner!.phase === 'run');
    expect(g.cabin.aboard).toBeGreaterThan(0);
    g.abandonJob();
    g.frame(STEP, 1);
    expect(g.banter.hud(g.w.camera)).toMatchObject({ name: job.client });
    await run(1);
    expect(g.cabin.aboard).toBe(0);
  });

  it('leaves passengers dismissed while boarding next to the motocar', async () => {
    const { g, take, run } = await driver();
    const { pickup: t } = await take('pax');
    g.sim.teleport(t.x, g.groundY(t.x, t.z), t.z, t.heading);
    for (let i = 0; i < 50 && g.runner!.phase !== 'load'; i++) await run(STEP);
    g.abandonJob();
    await run(4);
    // Arrived, a few steps away: not on their way to the other end of the map.
    expect(g.cabin.lead).toMatchObject({ speed: 0 });
    expect(g.cabin.lead!.pos.distanceTo(g.sim.pos)).toBeLessThan(7);
  });
});
