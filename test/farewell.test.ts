import { describe, expect, it } from 'vitest';
import type { PersonLook } from '../src/core/contracts';
import { tr, type Txt } from '../src/core/lang';
import { Rng } from '../src/core/rng';
import { CLIENTS, TOURISTS } from '../src/game/cast';
import { JOBS, SPEAKERS, STORY, type Line } from '../src/game/data';
import { Deck } from '../src/game/deck';
import { lastWords, type Parting } from '../src/game/farewells';
import { Game } from '../src/game/game';
import { GOODS } from '../src/game/goods';
import { makeJob, type Job } from '../src/game/jobs';
import { MOVES } from '../src/game/moves';
import type { JobKind } from '../src/game/types';
import { STEP } from '../src/physics/physics';
import { CARGO } from '../src/vehicle/contracts';
import { Layout } from '../src/world/layout';
import { heard, LAST_WORDS } from './lines';
import { riverWorld, startMotocar } from './stubs';

const KINDS = (Object.keys(JOBS) as JobKind[]).filter((k) => k !== 'boi');
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

/** A driver who has seen the whole story, on an ordinary working day. */
async function driver(level = 8) {
  const log: string[] = [], said: Line[] = [], looks: PersonLook[] = [];
  const w = await riverWorld(log);
  const { spawn } = w.people, { dialogue } = w.ui;
  w.people.spawn = (l) => (looks.push(l), spawn(l));
  w.ui.dialogue = (lines, vars) => (said.push(...lines), dialogue(lines, vars));
  const g = new Game(w);
  g.toTitle();
  startMotocar(g);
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
  it('acknowledges missing, late and damaged cargo even when four stars would earn praise', () => {
    const deck = new Deck(new Rng(13));
    const p: Parting = {
      kind: 'move', good: MOVES[1], client: CLIENTS[0], medicine: false, place: '', happy: true, perfect: false,
      lost: false, late: false, early: false, rain: false, night: false, contrary: false, famous: true, finished: false,
    };
    for (let n = 0; n < 6; n++) {
      expect(lastWords(deck, { ...p, lost: true }).en).toMatch(/missing/);
      expect(lastWords(deck, { ...p, late: true }).pt).toMatch(/Demorou|depois da hora/);
      expect(lastWords(deck, { ...p, condition: 0.7 }).en).toMatch(/load/);
    }
  });

  it('fits the panel, whoever says it, in both languages', () => {
    expect(LAST_WORDS.flatMap((l) => [...heard(l, 'm'), ...heard(l, 'f')]).filter((s) => s.length < 20 || s.length > 130 || /[{|}]/.test(s))).toEqual([]);
  });

  it('is never written in vain: there is a job for each of them', () => {
    const deck = new Deck(new Rng(5)), rng = new Rng(6), flip = () => rng.chance(0.5), said = new Set<Txt>(), { places } = new Layout();
    for (const kind of KINDS) for (const good of [null, ...GOODS.filter((g) => g.kind === kind), ...(kind === 'move' ? MOVES : [])]) for (let i = 0; i < 400; i++) {
      // A late passenger talks about the clock. Give each landmark on-time arrivals too.
      const onTime = kind === 'pax' && i < 4 * places.length;
      said.add(lastWords(deck, {
        kind, good, client: rng.pick(kind === 'tourist' ? TOURISTS : CLIENTS), medicine: kind === 'express' && flip(),
        place: kind === 'pax' ? places[i % places.length].id : flip() ? rng.pick(places).id : '', happy: onTime || flip(),
        perfect: flip(), lost: kind !== 'pax' && kind !== 'tourist' && kind !== 'race' && flip(),
        condition: rng.chance(0.1) ? 0.6 : 1, late: !onTime && flip(), early: flip(), rain: flip(), night: flip(), contrary: flip(), famous: flip(), finished: flip(),
      }));
    }
    expect(LAST_WORDS.filter((l) => !said.has(l))).toEqual([]);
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

  it.each(['lanche', 'acai'] as const)("leaves the whole %s order stacked in the customer's hands", async (kind) => {
    const { g, w, take, work, run } = await driver();
    const cargo = kind === 'lanche' ? 'piracui' : 'acai';
    await take(kind, 1, (j) => j.load[0] === cargo && j.load.length === 4);
    await work(() => g.runner!.phase === 'run');
    const host = g.runner!.host!;
    if (kind === 'acai') g.bay.items[1].state = 'gone';
    const delivered = g.bay.aboard.map((i) => i.obj);
    // A toothpick above the fritters shouldn't prop up the next tray.
    if (kind === 'lanche') for (const obj of delivered) {
      const top = new Float32Array(100).fill(0.2);
      top[0] = 0.26;
      obj.userData.relief = { nx: 10, nz: 10, top };
    }
    await work();
    await run(4);
    expect(delivered).toHaveLength(kind === 'acai' ? 3 : 4);
    const base = delivered.sort((a, b) => a.position.y - b.position.y)[0].position;
    expect(base.y - host.pos.y).toBeCloseTo(1);
    expect(base.x - host.pos.x).toBeCloseTo(0.4 * Math.sin(host.heading));
    expect(base.z - host.pos.z).toBeCloseTo(0.4 * Math.cos(host.heading));
    delivered.forEach((obj, i) => {
      expect(obj.parent).toBe(w.dynamic);
      expect(obj.visible).toBe(true);
      expect(obj.position.x).toBeCloseTo(base.x);
      expect(obj.position.z).toBeCloseTo(base.z);
      expect(obj.position.y - base.y).toBeCloseTo(i * (kind === 'lanche' ? 0.2 : CARGO[cargo].size[1]));
    });
    // A new stop just behind the customer clears the arms and the customer together.
    g.doorsteps.makeRoom(host.pos.x - 2.9 * Math.sin(host.heading), host.pos.z - 2.9 * Math.cos(host.heading));
    expect(delivered.every((o) => !o.parent)).toBe(true);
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
