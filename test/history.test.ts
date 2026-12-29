import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { CLIENTS, TOURISTS, type Local } from '../src/game/cast';
import { PROLOGUE, STORY, type StoryMission } from '../src/game/data';
import {
  headline, historyForDay, radioNews, recordJob, recordLoss, rememberCustomer, storyOutro, type CityHistory, type JobFacts,
} from '../src/game/history';
import { makeJob, type Job } from '../src/game/jobs';
import type { JobKind } from '../src/game/types';
import type { JobResult } from '../src/ui/contracts';
import { STOCK, tuneFor } from '../src/vehicle/tune';
import { Layout } from '../src/world/layout';

const layout = new Layout();
const job = (kind: JobKind, mission: StoryMission | null = null) => makeJob({
  layout, level: 8, rng: new Rng(42), team: 'garantido', tune: tuneFor({ ...STOCK, team: 'garantido', canopy: 3, bed: 3 }), tiers: () => 3, x: 0, z: 0,
}, kind, mission);
const result = (j: Job, stars: number): JobResult => ({
  ok: stars > 0, kind: j.kind, icon: j.icon, title: j.title, stars, total: 0, fame: 0, comment: '', lines: [],
});
const facts = (j: Job, f: Partial<JobFacts> = {}): JobFacts => ({
  delivered: j.load.length + j.riders.length, late: 0, condition: 1, place: 1, rain: false, hour: 9, crashed: 0, ...f,
});
const finish = (h: CityHistory, j: Job, stars: number, f?: Partial<JobFacts>) => recordJob(h, j, result(j, stars), facts(j, f));
const reload = (h: CityHistory, day = h.day) => historyForDay(JSON.parse(JSON.stringify(h)), day);
const fresh = () => historyForDay(undefined, 1);
const fallback = { pt: 'NOTÍCIA DA ILHA', en: 'ISLAND NEWS' };

describe('the island paper', () => {
  it('prints city news on an idle day and never turns a failed job into a delivery', () => {
    const h = fresh();
    expect(headline(h, 0, fallback)).toBe(fallback);
    finish(h, job('gas'), 0, { delivered: 0 });
    expect(headline(h, 0, fallback).en).toMatch(/NO JOBS COMPLETED/);
    expect(radioNews(h, false)).toBeNull();
    expect(headline(h, 4, fallback).pt).toMatch(/4 BATIDAS/);
    expect(headline(h, 4, fallback).en).toMatch(/4 CRASHES/);
  });

  it('uses actual quantities and separates short orders from recoverable drops', () => {
    const h = fresh(), gas: Job = { ...job('gas'), load: ['botijao', 'botijao', 'botijao'] };
    finish(h, gas, 4);
    expect(headline(h, 0, fallback).pt).toContain('3 BOTIJÕES');
    recordLoss(h, 'botijao');
    expect(headline(h, 0, fallback).en).toMatch(/FALLS/);
    finish(h, gas, 4, { delivered: 2 });
    expect(headline(h, 0, fallback).en).toContain('ONE ITEM MISSING');
    expect(radioNews(h, false)).toBeNull();
    const next = reload(h, 2);
    finish(next, job('ice'), 5);
    expect(headline(next, 0, fallback).en).toMatch(/MISSING CARGO YESTERDAY.*FIVE STARS/);
    const gap = reload(h, 4);
    finish(gap, job('ice'), 5);
    expect(headline(gap, 0, fallback).en).toMatch(/ICE.*FIVE STARS/);
  });

  it('does not turn one fall into a permanent loss or assign it to a named customer', () => {
    const h = fresh(), move = job('move', STORY.find((m) => m.id === 's6')!);
    recordLoss(h, 'geladeira');
    finish(h, move, 4);
    expect(headline(h, 0, fallback).pt).toMatch(/GELADEIRA CAI/);
    expect(headline(h, 0, fallback).en).not.toMatch(/MISSING|NAZARÉ|1987/);
    expect(radioNews(h, false)).toBeNull();
  });

  it('does not report an unfinished race or second place as a win, even across a reload', () => {
    const h = fresh(), race = job('race');
    finish(h, race, 0);
    finish(h, race, 2, { place: 2 });
    expect(headline(h, 0, fallback)).toBe(fallback);
    expect(radioNews(h, false)).toBeNull();
    finish(h, race, 5);
    expect(headline(reload(h), 0, fallback).en).toContain('WINS THE RACE');
    const next = reload(h, 2);
    finish(next, race, 5);
    expect(headline(next, 0, fallback).pt).toContain('ONTEM E HOJE');
  });

  it('counts perfect jobs and crashes once, not both the trip and day totals', () => {
    const h = fresh(), j = job('fish');
    finish(h, j, 5);
    finish(h, j, 5, { crashed: 1 });
    expect(headline(h, 1, fallback).en).toContain('2 FIVE-STAR JOBS');
    finish(h, j, 2, { crashed: 3 });
    expect(headline(h, 5, fallback).en).toContain('5 CRASHES');
    expect(headline(reload(h), 0, fallback).pt).toContain('5 BATIDAS');
  });
});

describe('island radio', () => {
  it('requires a live runaway and airs each topic once with a daily cap, including after a save', () => {
    const h = fresh();
    recordLoss(h, 'botijao');
    expect(radioNews(h, false)).toBeNull();
    expect(radioNews(h, true)?.pt).toMatch(/botijão.*rolando/);
    const again = reload(h);
    expect(radioNews(again, true)).toBeNull();
    finish(again, job('fish'), 5, { rain: true });
    expect(radioNews(again, false)?.en).toMatch(/stars in the rain/);
    finish(again, job('race'), 5);
    expect(radioNews(again, false)).toBeNull();
    const next = reload(again, 2);
    expect(radioNews(next, false)).toBeNull();
    finish(next, job('race'), 5);
    expect(radioNews(next, false)?.en).toMatch(/won the race/);
  });
});

describe('returning customers', () => {
  const parcel = job('express');
  const order = (local: Local): Job => ({ ...parcel, local, client: local.name, face: local.look });

  it('recognises the regular, not a seed, generic label, or different person with the same look', () => {
    const h = fresh(), first = order(CLIENTS[0]);
    finish(h, first, 4, { late: 3 });
    expect(rememberCustomer(h, { ...first, local: null })).toBeNull();
    expect(rememberCustomer(h, { ...first, client: CLIENTS[1].name })).toBeNull();
    expect(rememberCustomer(h, { ...order(CLIENTS[1]), face: first.face })).toBeNull();
    const again = { ...first, seed: first.seed + 3, id: 'new' };
    expect(rememberCustomer(reload(h, 2), again)?.en).toMatch(/late/);
    finish(h, again, 5);
    expect(rememberCustomer(h, first)?.pt).toMatch(/confiança/);
    finish(h, again, 5);
    expect(rememberCustomer(h, first)?.en).toMatch(/family/);
    finish(h, again, 4, { condition: 0.6 });
    expect(rememberCustomer(h, first)?.en).toMatch(/battered/);
  });

  it('keeps named voices distinct across languages and groups only the same character', () => {
    const h = fresh(), grandpa = job('express', PROLOGUE[0]);
    finish(h, grandpa, 5);
    const next = job('lanche', PROLOGUE[2]);
    expect(rememberCustomer(h, { ...next, client: 'Grandpa' })?.pt).toContain('avô');
    expect(rememberCustomer(h, { ...next, client: 'Vovô' })?.en).toContain('Grandpa');
    expect(rememberCustomer(h, order(CLIENTS.find((c) => c.name === 'Seu Raimundo')!))).toBeNull();
    const teacher = order(CLIENTS.find((c) => c.name === 'Professor Bosco')!);
    finish(h, teacher, 2);
    expect(rememberCustomer(h, teacher)?.en).toContain('resit');
  });

  it('keeps recent clients and clippings in a bounded JSON save without jobs, looks or translated text', () => {
    let h = fresh();
    for (const customer of [...CLIENTS, ...TOURISTS]) {
      finish(h, order(customer), 5);
      h = reload(h, h.day + 1);
    }
    expect(rememberCustomer(h, order(CLIENTS[0]))).toBeNull();
    expect(rememberCustomer(h, order(TOURISTS.at(-1)!))).not.toBeNull();
    expect(h.events.at(-1)?.day).toBe(h.day - 1);
    expect(h.events.length).toBeLessThan(10);
    expect(JSON.stringify(h)).not.toMatch(/"(?:title|look|seed|plan|pt|en)"/);
  });
});

describe('story callbacks', () => {
  it('checks the 1987 fridge without pretending to know which piece of the move went missing', () => {
    const mission = STORY.find((m) => m.id === 's6')!, j = job('move', mission);
    const speak = (f: Partial<JobFacts>) => storyOutro(mission, result(j, 4), facts(j, f))[0].text;
    const late = speak({ late: 2 }), scratched = speak({ condition: 0.98 }), short = speak({ delivered: 3 });
    expect(late.pt).toMatch(/Demorou.*1987/);
    expect(late.en).toMatch(/late.*1987/);
    expect(scratched.en).toMatch(/checking.*1987/);
    expect(speak({ condition: 0.4 }).en).toContain('still runs');
    expect(short.pt).toMatch(/faltando.*1987/);
    expect(speak({ late: 3, condition: 0.6 }).en).toMatch(/Late and battered/);
    for (const line of [late, scratched, short]) {
      expect(line.pt).not.toMatch(/Nem um arranhão/);
      expect(line.en).not.toMatch(/Not a scratch/);
    }
    expect(speak({}).en).toContain('Not a scratch');
  });

  it('keeps the keys, arena entrance and family ending, but does not award them on failure', () => {
    for (const m of [PROLOGUE[2], ...STORY.filter((m) => m.id === 's8' || m.epilogue === 'bingao')]) {
      const j = job(m.kind, m), f = facts(j, { late: 32, condition: 0.5 });
      expect(storyOutro(m, result(j, 2), f)).toEqual(expect.arrayContaining(m.outro));
      expect(storyOutro(m, result(j, 0), f)).toEqual([]);
    }
  });

  it('lets the mechanic, cook and artist react to the load without erasing the next story beat', () => {
    for (const [id, who, cue] of [['s1', 'zeca', 'suspension'], ['s2', 'socorro', 'fish'], ['s7', 'pajé', '{boi}']] as const) {
      const m = STORY.find((mission) => mission.id === id)!, j = job(m.kind, m);
      const lines = storyOutro(m, result(j, 3), facts(j, { condition: 0.4 }));
      expect(lines[0].who).toBe(who);
      expect(lines[0].text.en).toContain(cue);
      expect(lines[0].text.pt).not.toBe(m.outro[0].text.pt);
    }
  });
});
