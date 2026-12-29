import { describe, expect, it, vi } from 'vitest';
import { Traffic } from '../src/actors/traffic';
import { Rng } from '../src/core/rng';
import { PROLOGUE } from '../src/game/data';
import { Game } from '../src/game/game';
import { makeJob } from '../src/game/jobs';
import { newSave } from '../src/game/progress';
import { gatheringAt } from '../src/game/streetLife';
import { streetEvent } from '../src/world/streetEvent';
import { makeWorld } from './stubs';

async function shift(day: number) {
  const w = await makeWorld(), s = newSave('garantido');
  w.traffic = new Traffic(w.layout, w.physics, 'low');
  const g = new Game(w);
  Object.assign(s, { level: 4, storyDone: 2, pedalDone: PROLOGUE.length, day });
  s.loadout.canopy = 1;
  g.progress.start(s);
  await g.startDay();
  return g;
}

describe('the city on the clock', () => {
  it.each([
    [1, 8.5, 'boat', 'porto'], [1, 13, 'heat', 'gelo'], [2, 16.5, 'football', 'campinho'],
    [3, 9, 'procession', 'goela'], [5, 20, 'friday', 'curral_garantido'], [4, 20, 'rehearsal', 'curral_caprichoso'],
  ] as const)('day %i at %i: %s brings real calls, traffic and one bulletin', async (day, hour, kind, from) => {
    const g = await shift(day), { layout, traffic, ui } = g.w;
    const normal = g.board.offers.map(o => o.id);
    ui.bulletin = vi.fn();
    g['storm'] = { at: 99, len: 0 };
    g.hour = hour;
    g.fixed();
    const event = layout.streetEvent!;
    expect(event.kind).toBe(kind);
    const call = g.streets.offer!;
    expect(call.pickup.place).toBe(from);
    expect(g['offersForPhone']()).toContain(call);
    expect(call.distance).toBeGreaterThan(0);
    expect(g.board.offers.map(o => o.id)).toEqual(normal);
    const x = event.x - (kind === 'rehearsal' ? 25 : 0);
    g.sim.teleport(x, g.groundY(x, event.z), event.z, 0);
    for (let i = 0; i < 70; i++) g.fixed();
    expect(traffic!.density).toBeGreaterThan(1);
    expect(ui.bulletin).toHaveBeenCalledTimes(1);
    g.hour = 22.5;
    for (let i = 0; i < 34; i++) g.fixed();
    expect(layout.streetEvent).toBeNull();
    expect(traffic!.density).toBe(1);
    expect(g['offersForPhone']()).not.toContain(call);
  });

  it('waits for the driver to leave the performance area before closing the street', async () => {
    const g = await shift(4), L = g.w.layout;
    const e = streetEvent(L, 'rehearsal', 'caprichoso');
    g.sim.teleport(e.x, g.groundY(e.x, e.z), e.z, 0);
    g.updateStreets('rehearsal');
    expect(L.streetEvent).toBeNull();
    const stop = L.place('curral_caprichoso').stop;
    g.sim.teleport(stop.x, g.groundY(stop.x, stop.z), stop.z, stop.heading);
    g.updateStreets('rehearsal');
    expect(L.streetEvent).toEqual(e);
  });

  it('extends an affected job only once, then releases the closure for a story mission', async () => {
    const g = await shift(4), c = g['jobContext'](), L = c.layout;
    const edge = L.edges[streetEvent(L, 'rehearsal', 'caprichoso').edge!];
    const a = L.nodes[edge.a], b = L.nodes[edge.b];
    const job = makeJob({ ...c, rng: new Rng(8) }, 'express');
    Object.assign(job.pickup, { x: a.x, z: a.z });
    Object.assign(job.plan[0], { x: b.x, z: b.z });
    await g.accept(job);
    const time = g.runner!.timeLeft;
    g.updateStreets('rehearsal');
    expect(g.runner!.timeLeft).toBeGreaterThan(time + 10);
    const extended = g.runner!.timeLeft;
    g.updateStreets('rehearsal');
    expect(g.runner!.timeLeft).toBe(extended);
    g.abandonJob();
    await g.accept(g.story!, true);
    expect(L.streetEvent).toBeNull();
    g.updateStreets('procession');
    expect(L.streetEvent).toBeNull();
  });

  it('keeps rainy afternoons free of heat waves and does not air a muted announcement', async () => {
    const g = await shift(5);
    expect(gatheringAt(5, 13, true)).toBeNull();
    g.action('radio');
    g.w.ui.bulletin = vi.fn();
    g.updateStreets('friday');
    expect(g.w.ui.bulletin).not.toHaveBeenCalled();
    const job = g.streets.offer!;
    g.acceptById(job.id);
    expect(g.runner?.job).toBe(job);
    expect(g.streets.offer).toBeNull();
  });
});
