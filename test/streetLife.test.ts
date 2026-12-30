import { describe, expect, it, vi } from 'vitest';
import { Traffic } from '../src/actors/traffic';
import { Rng } from '../src/core/rng';
import { PROLOGUE, STORY } from '../src/game/data';
import { Game } from '../src/game/game';
import { APART, makeJob } from '../src/game/jobs';
import { newSave } from '../src/game/progress';
import { gatheringAt, type Gathering } from '../src/game/streetLife';
import { streetEvent } from '../src/world/streetEvent';
import { makeWorld } from './stubs';

async function shift(day: number, over: Partial<ReturnType<typeof newSave>> = {}) {
  const w = await makeWorld(), s = newSave('garantido');
  w.traffic = new Traffic(w.layout, w.physics, 'low');
  const g = new Game(w);
  Object.assign(s, { level: 4, storyDone: 2, pedalDone: PROLOGUE.length, day }, over);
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

describe('signs in the street', () => {
  const kinds: Gathering[] = ['boat', 'heat', 'football', 'friday', 'rehearsal', 'procession'];
  const spots = (g: Game) => [...(g as unknown as { markers: Set<string> }).markers].filter((id) => !/^f\d+$/.test(id));

  it.each(STORY.map((m, i) => [m.id, i] as const))('never puts two goals in one spot while %s waits, whoever calls', async (_id, storyDone) => {
    const placed = new Map<string, { x: number; z: number }>();
    const g = await shift(4, { storyDone, level: STORY[storyDone].level, finished: !!STORY[storyDone].epilogue });
    g.w.fx.setMarker = (id, m) => void (m ? placed.set(id, m) : placed.delete(id));
    for (const kind of kinds) for (let round = 0; round < 3; round++) {
      g.board.clear();
      g.updateStreets(null);
      g.updateStreets(kind);
      // Offers that were there first give way for as long as the call lasts.
      g.board.refill({ ...g['jobContext'](), taken: round ? g['services'] : g['jobContext']().taken });
      g['syncMarkers']();
      const ids = spots(g), call = g.streets.offer!;
      expect(ids).toContain(g.story!.id);
      expect(ids, `${kind} call at ${call.from}`).toContain(call.id);
      expect(g['offersForPhone']()).toHaveLength(g.board.offers.length + 2);
      ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
        const p = placed.get(a)!, q = placed.get(b)!;
        expect(Math.hypot(p.x - q.x, p.z - q.z), `${kind}: ${a} / ${b}`).toBeGreaterThanOrEqual(APART);
      }));
    }
  });

  it('draws the way to the story mission and to the job in progress, and to nothing else', async () => {
    const g = await shift(4);
    const leadsTo = (to: { x: number; z: number }) => { const end = g['route']!.at(-1)!; return Math.hypot(end.x - to.x, end.z - to.z) < 6; };
    g.refreshRoute(true);
    expect(leadsTo(g.story!)).toBe(true);
    g.story = null;
    g.refreshRoute(true);
    expect(g['signs'].length).toBeGreaterThan(3);
    expect(g['route']).toBeNull();
    const job = g['signs'].find((o) => !o.locked && o.kind !== 'race')!;
    await g.accept(job);
    expect(leadsTo(job)).toBe(true);
  });

  it('leads to the pin before the story, but never away from a job in progress, and lets go on arrival', async () => {
    const g = await shift(4), stop = g.w.layout.place('aeroporto').stop, pin = { x: stop.x, z: stop.z, label: 'Aeroporto' };
    const end = () => g['route']!.at(-1)!, leadsTo = (to: { x: number; z: number }) => Math.hypot(end().x - to.x, end().z - to.z) < 6;
    g.setPin(pin);
    expect(leadsTo(pin)).toBe(true);
    // The big map shows it right away, although no frame is drawn while the phone is open.
    expect(g['hud'].map).toMatchObject({ pin, route: g['route'] });
    const job = g['signs'].find((o) => !o.locked && !o.story && o.kind !== 'race' && Math.hypot(o.x - pin.x, o.z - pin.z) > 60)!;
    await g.accept(job);
    expect(leadsTo(job)).toBe(true);
    g.abandonJob();
    g.refreshRoute(true);
    expect(leadsTo(pin)).toBe(true);
    g.sim.teleport(pin.x, g.groundY(pin.x, pin.z), pin.z, stop.heading);
    g['watchPin']();
    g.refreshRoute(true);
    expect(g['pin']).toBeNull();
    expect(leadsTo(g.story!)).toBe(true);
  });

  it('a pin on a job lights up its sign, keeps it on the board and goes with it', async () => {
    const g = await shift(4), placed = new Map<string, { x: number; z: number; beam?: boolean }>();
    g.w.fx.setMarker = (id, m) => void (m ? placed.set(id, m) : placed.delete(id));
    const [job, other] = g.board.offers.filter((o) => g['signs'].includes(o) && Math.hypot(o.x - g.sim.pos.x, o.z - g.sim.pos.z) > 30);
    const mark = (o: typeof job) => g.setPin({ x: o.x, z: o.z, label: o.title, job: o.id });
    mark(job);
    expect(placed.has('pin')).toBe(false);
    expect(placed.get(job.id)!.beam).toBe(true);
    job.ttl = 0.1;
    g['watchPin']();
    g.board.update(0.5, g['jobContext']);
    expect(g.board.offers).toContain(job);
    g.board.take(job.id);
    g['watchPin']();
    expect(g['pin']).toBeNull();
    mark(other);
    await g.accept(other);
    expect(g['pin']).toBeNull();
  });
});
