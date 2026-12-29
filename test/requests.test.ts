import { describe, expect, it, vi } from 'vitest';
import { Rng } from '../src/core/rng';
import { PROLOGUE, STORY } from '../src/game/data';
import { Game } from '../src/game/game';
import { makeJob, type Job } from '../src/game/jobs';
import { newSave } from '../src/game/progress';
import { requestFor, type RequestKind } from '../src/game/requests';
import { STEP } from '../src/physics/physics';
import type { JobRequest, JobResult } from '../src/ui/contracts';
import { makeWorld } from './stubs';

async function start() {
  const g = new Game(await makeWorld());
  const s = newSave('caprichoso', undefined, 'hard');
  Object.assign(s, { level: 4, day: 2, pedalDone: PROLOGUE.length, storyDone: 3 });
  s.loadout.canopy = 2;
  g.progress.start(s, 0);
  await g.startDay();
  return g;
}

const cases = ['change', 'errand', 'return', 'boat', 'extra', 'rain', 'address', 'away'] as const;

function jobFor(g: Game, kind: RequestKind) {
  const c = g['jobContext']();
  const passengers = ['change', 'errand', 'return', 'boat'].includes(kind);
  for (let seed = 0; seed < 100; seed++) {
    const job = makeJob({ ...c, rng: new Rng(seed) }, passengers ? 'pax' : 'gas');
    if (job.plan.length !== 1 || job.distance < 220) continue;
    if (kind === 'rain') g['storm'] = { at: g.hour + job.time / 29, len: 1 };
    if (requestFor(job, { layout: g.w.layout, slots: c.tune.slots, untilRain: g.untilRain }, kind)) return job;
  }
  throw Error(`No job for ${kind}`);
}

function travel(g: Game, job: Job) {
  const stop = (p: Job['pickup']) => g.sim.teleport(p.x, g.groundY(p.x, p.z), p.z, p.heading);
  const tick = (seconds: number) => {
    for (let i = 0; i < seconds / STEP; i++) g.fixed();
  };
  stop(job.pickup);
  tick(4);
  if (!g.runner?.deciding) {
    const p = job.pickup;
    stop({ ...p, x: p.x + 50 });
    tick(4);
  }
  expect(g.runner?.deciding).toBe(true);
  return { stop, tick };
}

describe('Zap route requests', () => {
  it.each(cases)('%s freezes the clock while deciding, updates actual stops and pays once at handover', async kind => {
    const g = await start(), job = jobFor(g, kind), original = job.plan.slice(), time = job.time;
    const prompts: JobRequest[] = [], results: JobResult[] = [];
    g.w.ui.request = async o => { prompts.push(o); return true; };
    g.w.ui.jobResult = r => results.push(r);
    await g.accept(job, false, kind);
    const { stop, tick } = travel(g, job);
    const before = g.runner!.timeLeft, hour = g.hour;
    tick(8);
    expect(g.hour).toBe(hour);
    expect(g.runner!.timeLeft).toBe(before);
    await Promise.resolve();
    tick(2);
    expect(g.runner!.phase).toBe('run');
    if (kind !== 'rain') expect(job.plan).not.toEqual(original);
    if (kind === 'extra') expect(g.bay.aboard).toHaveLength(original[0].items + 1);
    if (kind === 'return' || kind === 'errand') expect(job.plan[0].errand).toBe(true);
    if (kind === 'boat') expect(job.to).toBe(g.w.layout.place('porto').name);
    expect(job.time).toBeGreaterThanOrEqual(time);
    for (const target of job.plan) {
      expect(g.runner!.goal).toMatchObject({ x: target.x, z: target.z });
      stop(target);
      tick(target.errand ? 7 : 3);
    }
    expect(g.runner).toBeNull();
    expect(prompts).toHaveLength(1);
    expect(results).toHaveLength(1);
    expect(results[0].ok).toBe(true);
    expect(results[0].lines.filter(l => l.label.includes('Zap'))).toEqual([{ label: expect.any(String), amount: prompts[0].bonus }]);
    expect(g.progress.s.stats.jobs).toBe(1);
  });

  it('declining keeps the route, fare, cargo and deadline unchanged', async () => {
    const g = await start(), j = jobFor(g, 'extra'), before = structuredClone(j);
    await g.accept(j, false, 'extra');
    const { tick } = travel(g, j);
    await Promise.resolve();
    tick(1);
    expect(j).toEqual(before);
    expect(g.runner?.phase).toBe('run');
    expect(g.bay.aboard).toHaveLength(j.load.length);
  });

  it('missing the weather bonus leaves the normal deadline and fare intact', async () => {
    const g = await start(), job = jobFor(g, 'rain'), results: JobResult[] = [];
    g.w.ui.request = async () => true;
    g.w.ui.jobResult = r => results.push(r);
    await g.accept(job, false, 'rain');
    const { stop, tick } = travel(g, job);
    await Promise.resolve();
    tick(g.untilRain + 2);
    expect(g.runner!.timeLeft).toBeGreaterThan(5);
    expect(g.runner!.hud().pay).toBe(job.pay);
    expect(g.runner!.objective().dare).toBe(false);
    stop(job.plan[0]);
    tick(3);
    expect(results[0].ok).toBe(true);
    expect(results[0].lines.some(l => l.label.includes('Zap'))).toBe(false);
  });

  it('does not stack a road closure on an errand or a second ask on the return leg', async () => {
    const g = await start(), job = jobFor(g, 'return');
    g.w.ui.request = vi.fn(async () => true);
    await g.accept(job, false, 'return');
    const { stop, tick } = travel(g, job);
    await Promise.resolve();
    g.updateStreets('rehearsal');
    expect(g.w.layout.streetEvent).toBeNull();
    stop(job.pickup);
    tick(8);
    expect(g.runner!.idx).toBe(1);
    expect(g.w.ui.request).toHaveBeenCalledOnce();
  });

  it('discards a stale reply if the player leaves the job', async () => {
    const g = await start(), job = jobFor(g, 'extra'), count = job.load.length;
    let answer!: (accepted: boolean) => void;
    g.w.ui.request = () => new Promise(resolve => { answer = resolve; });
    g.w.ui.hideRequest = vi.fn();
    await g.accept(job, false, 'extra');
    travel(g, job);
    g.toTitle();
    answer(true);
    await Promise.resolve();
    expect(g.w.ui.hideRequest).toHaveBeenCalledOnce();
    expect(g.bay.items).toHaveLength(0);
    expect(job.load).toHaveLength(count);
  });

  it('keeps surprises occasional and excludes consecutive repeats, story runs and races', async () => {
    const g = await start(), c = g['jobContext'](), j = jobFor(g, 'errand');
    const request = (job: Job) => requestFor(job, { layout: c.layout, slots: c.tune.slots, untilRain: Infinity, last: 'change' });
    const picks = Array.from({ length: 1000 }, (_, seed) => request({ ...j, seed })).filter(Boolean);
    expect(picks.length).toBeGreaterThan(100);
    expect(picks.length).toBeLessThan(200);
    expect(picks.some(p => p?.kind === 'change')).toBe(false);
    for (const mission of STORY) expect(request(makeJob(c, mission.kind, mission))).toBeNull();
    expect(request(makeJob(c, 'race'))).toBeNull();
  });
});
