import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Bystander, Doing, PersonHandle, PersonKind, Team } from '../src/core/contracts';
import { Emitter } from '../src/core/events';
import { tr } from '../src/core/lang';
import { Rng } from '../src/core/rng';
import type { Moment } from '../src/game/banter';
import * as chatter from '../src/game/chatter';
import { Deck, type Rule } from '../src/game/deck';
import { Game } from '../src/game/game';
import { makeJob } from '../src/game/jobs';
import type { PedsPort } from '../src/game/ports';
import { STEP } from '../src/physics/physics';
import { berth } from '../src/ui/balloon';
import { heard, LAST_WORDS, STREET_LINES } from './lines';
import { makeWorld, startMotocar } from './stubs';

const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

describe('what gets said', () => {
  const { DODGED, HONKED, SMASHED } = chatter;

  it('in the street fits two lines of a balloon on a phone, in both languages', () => {
    expect(STREET_LINES.length).toBeGreaterThan(200);
    expect(STREET_LINES.flatMap((l) => [...heard(l, 'm'), ...heard(l, 'f')]).filter((s) => !s || s.length > 48 || /[{|}]/.test(s))).toEqual([]);
  });

  it('suits whoever is driving', () => {
    const his = /(?<!“)\bmaninho\b|\bmano\b|\bmeu filho\b|\bleso\b|\bpávulo\b|\bmoço[,.!]/i, all = [...STREET_LINES, ...LAST_WORDS];
    expect(all.flatMap((l) => heard(l, 'm')).filter((s) => his.test(s)).length).toBeGreaterThan(30);
    expect(all.flatMap((l) => heard(l, 'f')).filter((s) => his.test(s)), 'said to her').toEqual([]);
  });

  it('always exists, whoever is asked and whenever', () => {
    const kinds: PersonKind[] = ['man', 'woman', 'kid', 'elder', 'tourist', 'fan', 'worker', 'vendor'], doing: Doing[] = ['walk', 'cross', 'carry', 'stand', 'chat', 'sit', 'play', 'dance', 'photo'];
    const deck = new Deck(new Rng(3));
    for (const kind of kinds) for (const d of doing) for (const hour of [6.5, 12, 16.5, 18, 21]) for (const rain of [false, true]) for (const speed of [0, 7, 18]) {
      const m: Moment = {
        kind, doing: d, team: kind === 'fan' ? 'garantido' : null, side: kind === 'fan' ? 'theirs' : null, place: '', hour, rain, flood: rain, speed, drift: false, boost: false, wreck: false, dry: false,
        flashy: false, wears: [], loud: false, famous: false, loose: false, runaway: null, load: null, riders: false, job: null, racing: false,
      };
      for (const rules of [...Object.values(chatter.AMBIENT), DODGED, HONKED, SMASHED]) expect(deck.draw(rules, m), `${kind} ${d} ${hour}h`).toBeTruthy();
    }
  });

  it('is not repeated while there is something else to say', () => {
    const deck = new Deck(new Rng(1)), say = ['a', 'b', 'c'].map((s) => ({ pt: s, en: s }));
    const order = Array.from({ length: 6 }, () => deck.pick(say).pt);
    expect(new Set(order.slice(0, 3)).size).toBe(3);
    // Then in the same order: always the one from longest ago.
    expect(order.slice(3)).toEqual(order.slice(0, 3));
    const rules: Rule<null>[] = [{ w: 1000, when: () => true, say }, { w: 1, when: () => true, say: [{ pt: 'novidade', en: 'news' }] }];
    expect(deck.draw(rules, null)!.pt).toBe('novidade');
  });

  it('rotates exhausted incident and cargo lines even when one rule heavily outweighs the rest', () => {
    const deck = new Deck(new Rng(4));
    const rules: Rule<null>[] = [
      { w: 100, when: () => true, say: [{ pt: 'A caixa!', en: 'The crate!' }] },
      { w: 1, when: () => true, say: [{ pt: 'Opa!', en: 'Hey!' }, { pt: 'Cuidado!', en: 'Careful!' }] },
    ];
    const said = Array.from({ length: 12 }, () => deck.draw(rules, null)!.pt);
    for (let i = 0; i < 10; i++) expect(new Set(said.slice(i, i + 3)).size).toBe(3);
  });
});

/** A street with exactly the people the test wants. */
class Street implements PedsPort {
  density = 1;
  events: PedsPort['events'] = new Emitter();
  near: Bystander | null = null;
  asked = 0;
  step() {}
  clearAround() {}
  witness() { return this.near; }
  engage() {
    this.asked++;
    return this.near;
  }
}

async function town() {
  const w = await makeWorld(), street = new Street();
  w.peds = street;
  const g = new Game(w);
  g.toTitle();
  startMotocar(g);
  await flush();
  Object.assign(g.progress.s, { level: 8, storyDone: 99 });
  g.abandonJob();
  const s = w.layout.place('oficina').stop;
  g.sim.teleport(s.x, g.groundY(s.x, s.z), s.z, 0);
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += STEP) g.fixed({ steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false }); };
  const until = (ok: () => boolean) => { for (let t = 0; t < 10 && !ok(); t += 0.1) run(0.1); };
  const voice = () => { g.frame(STEP, 1); return g.banter.hud(w.camera); };
  const overhear = () => {
    for (let t = 0; t < 180 && !g.banter.hud(w.camera); t += 0.5) g.banter.step(0.5);
    return voice()!;
  };
  const person = (dx: number, dz: number, kind: PersonKind = 'man', team: Team | null = null): PersonHandle =>
    ({ id: 1, look: { seed: 1, kind, team }, pos: new THREE.Vector3(s.x + dx, g.sim.pos.y, s.z + dz), heading: 0, anim: 'idle', speed: 0, visible: true, matrix: null });
  g.board.clear();
  run(1);
  // The camera takes its place behind the motocar.
  g.rig.snap(g.sim);
  for (let i = 0; i < 60; i++) g.frame(1 / 30, 1);
  return { g, w, street, run, until, voice, person, overhear };
}

describe('Rádio Alvorada', () => {
  it('airs a different edition at each time for six days, then starts over', async () => {
    const { g, w, run } = await town();
    const editions = chatter.RADIO.map(() => [] as string[]);
    const broadcasts: string[] = [];
    w.ui.say = (_, text) => { broadcasts.push(text); };
    for (let day = 0; day < 7; day++) {
      if (day) await g.endDay();
      for (const [i, slot] of chatter.RADIO.entries()) {
        g.hour = slot.hour;
        run(2 * STEP);
        expect(broadcasts).toHaveLength(1);
        editions[i].push(broadcasts.pop()!);
      }
    }
    for (const lines of editions) {
      expect(new Set(lines.slice(0, 6)).size).toBe(6);
      expect(lines[6]).toBe(lines[0]);
    }
  });

  it('skips muted bulletins without shifting the next programme', async () => {
    const { g, w, run } = await town();
    const broadcasts: string[] = [];
    w.ui.say = (_, text) => { broadcasts.push(text); };
    g.action('radio');
    g.hour = chatter.RADIO[0].hour;
    run(STEP);
    expect(broadcasts).toHaveLength(0);
    g.action('radio');
    g.hour = chatter.RADIO[1].hour;
    run(STEP);
    expect(broadcasts).toEqual([tr(chatter.RADIO[1].lines[0])]);
  });
});

describe('street talk', () => {
  it('rotates local event lines and gives the horn its own replies', async () => {
    const { g, street, person, voice } = await town();
    const who = person(2, 7);
    street.near = { who, team: null, doing: 'stand' };
    for (const kind of Object.keys(chatter.EVENT_TALK) as (keyof typeof chatter.EVENT_TALK)[]) {
      g.w.layout.streetEvent = { kind, x: who.pos.x, z: who.pos.z };
      const lines = chatter.EVENT_TALK[kind];
      const heard = new Set<string>();
      for (const _ of lines.street) {
        g.banter.hush(0);
        g.banter.step(1);
        heard.add(voice()!.text);
      }
      expect(heard).toEqual(new Set(lines.street.map(l => tr(l))));
      g.banter.hush(12);
      g.banter.step(10);
      street.events.emit('cheer', { who, team: null, pos: who.pos });
      expect(lines.horn.map(l => tr(l))).toContain(voice()!.text);
    }
  });

  it('matches the host curral, and stops event chatter outside the gathering or after it ends', async () => {
    const { g, street, person, voice } = await town();
    const who = person(-3, 7, 'fan', 'caprichoso');
    street.near = { who, team: 'caprichoso', doing: 'dance' };
    const event = { kind: 'rehearsal', x: who.pos.x, z: who.pos.z, team: 'caprichoso' } as const;
    g.w.layout.streetEvent = event;
    const visit = () => {
      g.banter.hush(0);
      g.banter.step(1);
      return voice()?.text;
    };
    const local = [...chatter.EVENT_TALK.rehearsal.street, ...chatter.CURRAL_TALK.caprichoso].map(l => tr(l));
    expect(new Set(local.map(visit))).toEqual(new Set(local));
    g.w.layout.streetEvent = { ...event, x: event.x + 100 };
    for (let i = 0; i < 16; i++) expect(local).not.toContain(visit());
    g.w.layout.streetEvent = null;
    for (let i = 0; i < 16; i++) expect(local).not.toContain(visit());
  });

  it('spends silent opportunities too, and leaves the gameplay dice alone even with cargo aboard', async () => {
    const { g, w, street, person } = await town();
    const who = person(-4, 9);
    street.near = { who, team: null, doing: 'stand' };
    g.bay.load('botijao', who.pos, 7);
    const gameplay = vi.spyOn(g.rng, 'next');
    const genres = new Map<string, string>();
    for (const [tone, rules] of Object.entries(chatter.AMBIENT)) {
      for (const r of rules) for (const line of r.say) genres.set(tr(line, g.vars()), tone);
    }
    const sample = (n: number) => {
      const count: Record<string, number> = { silence: 0, ordinary: 0, context: 0, joke: 0 };
      const start = street.asked;
      let since = Infinity;
      for (let t = 0; t < n * 20 && street.asked < start + n; t += 0.5) {
        const before = street.asked;
        g.banter.step(0.5);
        since += 0.5;
        if (street.asked === before) continue;
        expect(since).toBeGreaterThanOrEqual(5);
        since = 0;
        const speech = g.banter.hud(w.camera);
        count[speech ? genres.get(speech.text)! : 'silence']++;
        who.look.seed++;
      }
      expect(street.asked - start).toBe(n);
      return count;
    };
    const calm = sample(2000);
    for (const [key, ratio] of Object.entries({ silence: 0.55, ordinary: 0.25, context: 0.15, joke: 0.05 })) {
      expect(Math.abs(calm[key] / 2000 - ratio), key).toBeLessThan(0.035);
    }
    g.sim.speed = 18;
    const fast = sample(400);
    expect(fast.silence).toBeGreaterThan(300);
    expect(fast.joke, 'fast-specific lines still get a turn').toBeGreaterThan(0);
    g.sim.speed = 7;
    g.sim.pose.steer = 0.4;
    expect(sample(400).silence).toBeGreaterThan(340);
    expect(gameplay).not.toHaveBeenCalled();
  });

  it('recognises a friendly face by seed, but leaves busy gestures and conversations alone', async () => {
    const { g, w, street, person } = await town();
    const who = person(-4, 9);
    street.near = { who, team: null, doing: 'stand' };
    const encounter = () => {
      g.banter.hush(0);
      g.banter.step(1);
      return g.banter.hud(w.camera);
    };
    for (let seed = 1; seed <= 100; seed++) {
      who.look.seed = seed;
      if (!encounter() && who.anim === 'wave') break;
    }
    expect(who.anim).toBe('wave');
    const again = person(2, 5);
    again.look.seed = who.look.seed;
    street.near.who = again;
    for (let i = 0; i < 20; i++) if (!encounter()) break;
    expect(again.anim).toBe('wave');
    again.anim = 'sit';
    street.near.doing = 'sit';
    for (let i = 0; i < 20; i++) encounter();
    expect(again.anim).toBe('sit');
    street.near.doing = 'chat';
    const neighbours = chatter.AMBIENT.ordinary.filter((r) => r.when({ doing: 'chat' } as Moment) && !r.when({ doing: 'walk' } as Moment)).flatMap((r) => r.say.map((t) => tr(t)));
    expect(Array.from({ length: 40 }, () => encounter()?.text).some((line) => line && neighbours.includes(line))).toBe(true);
    expect(again.anim).toBe('talk');
  });

  it('reserves personal calls for the right customer, and never throttles a pickup like street talk', async () => {
    const { g, w, person } = await town();
    const wait: chatter.Wait = { kind: 'pax', load: null, keep: null, late: false };
    const name = 'Tia Nazaré', at = person(-4, 9).pos;
    const personal = chatter.HAIL.filter((r) => r.when(wait, name) && !r.when(wait, 'Professor Bosco')).flatMap((r) => r.say.map((t) => tr(t)));
    const call = (speaker: string) => {
      g.banter.hush(30);
      expect(g.banter.draw({ name: speaker, at, up: 2 }, chatter.HAIL, wait)).toBe(true);
      return g.banter.hud(w.camera)!.text;
    };
    const other = Array.from({ length: 20 }, () => call('Professor Bosco'));
    expect(other.some((s) => personal.includes(s))).toBe(false);
    expect(personal).toContain(call(name));
  });

  it('offers remarks about the driver alongside passenger boarding lines', async () => {
    const { g, w, until } = await town();
    g.progress.wear({ ...g.progress.s.look, hat: 'palha' });
    const spy = vi.spyOn(g.banter, 'aboard');
    const job = makeJob({ layout: w.layout, rng: new Rng(5), level: 8, team: g.team, tune: g.progress.tune, tiers: () => 3, x: 0, z: 222 }, 'pax');
    void g.accept(job);
    await flush();
    g.sim.teleport(job.pickup.x, g.groundY(job.pickup.x, job.pickup.z), job.pickup.z, 0);
    until(() => g.runner?.phase === 'run');
    expect(g.runner?.phase).toBe('run');
    expect(spy).toHaveBeenCalledWith(job.client, expect.arrayContaining([...chatter.PAX.board, ...chatter.remarks(g.progress.s.look)]));
  });

  it('starts when somebody gets close, ends by itself and leaves room to breathe', async () => {
    const { street, run, until, voice, person, overhear } = await town();
    run(6);
    expect(voice(), 'an empty street is silent').toBeNull();
    // Heading 0 looks south; west is on the right.
    street.near = { who: person(-4, 9), team: null, doing: 'stand' };
    const first = overhear();
    expect(first.text).not.toBe('');
    expect(first.name, 'a stranger has no name').toBe('');
    expect(first.x > 0.5 && first.x < 1 && first.y > 0 && first.y < 1, `${first.x} ${first.y}`).toBe(true);
    until(() => !voice());
    const asked = street.asked;
    run(5);
    expect(street.asked, 'nobody is bothered during the pause').toBe(asked);
    expect(overhear().id).toBe(first.id + 1);
  });

  it('follows the speaker out of the picture, on the side where they went by', async () => {
    const { street, voice, person, overhear } = await town();
    const who = person(-4, 9);
    street.near = { who, team: null, doing: 'stand' };
    const { id } = overhear();
    who.pos.z -= 40;
    expect(voice()).toMatchObject({ id, x: 1.2 });
    who.pos.x += 8;
    expect(voice()).toMatchObject({ id, x: -0.2 });
  });

  it('gives way to whoever just jumped for their life, and does not talk over them', async () => {
    const { g, street, run, voice, person, overhear } = await town();
    street.near = { who: person(-4, 9), team: null, doing: 'stand' };
    const chat = overhear();
    const kid = person(2, 5, 'kid');
    street.events.emit('dodge', { who: kid, pos: kid.pos, team: null });
    const alarm = voice()!;
    expect(alarm.id).toBe(chat.id + 1);
    expect(chatter.DODGED.filter((r) => r.say.some((t) => tr(t) === alarm.text)).some((r) => r.when({ kind: 'kid' } as Moment))).toBe(true);
    g.banter.say({ at: kid.pos, up: 1 }, 'a passer-by', 0);
    run(1);
    expect(voice()!.id).toBe(alarm.id);
  });

  it('does not go on and on about a motocar that keeps bumping into the same van', async () => {
    const { g, run, voice, person } = await town();
    const seen = new Map<number, string>(), van = person(-3, 6).pos;
    for (let t = 0; t < 20; t += 0.5) {
      g.banter.hit('minibus', van);
      const s = voice();
      if (s) seen.set(s.id, s.text);
      run(0.5);
    }
    expect(seen.size).toBeGreaterThan(1);
    expect(seen.size).toBeLessThan(5);
    expect(new Set(seen.values()).size, 'always something else').toBe(seen.size);
  });

  it('suppliers call out once from afar and say more while loading', async () => {
    const { g, w, run, until, voice } = await town();
    void g.accept(makeJob({ layout: w.layout, rng: new Rng(2), level: 8, team: g.team, tune: g.progress.tune, tiers: () => 3, x: 0, z: 222 }, 'gas'));
    await flush();
    run(1);
    expect(voice(), 'too far to hear').toBeNull();
    const t = g.runner!.target!, L = w.layout;
    const e = L.nearestEdge(t.x + 25, t.z);
    g.sim.teleport(e.x, g.groundY(e.x, e.z), e.z, 0);
    run(0.2);
    const hail = voice()!;
    expect(chatter.HAIL.flatMap((r) => r.say).map((l) => tr(l))).toContain(hail.text);
    until(() => !voice());
    run(3);
    expect(voice(), 'once is enough').toBeNull();
    g.sim.teleport(t.x, g.groundY(t.x, t.z), t.z, t.heading);
    run(0.5);
    expect(chatter.LOADING.find((r) => r.say.some((l) => tr(l) === voice()!.text))!.when({ kind: 'gas', load: 'botijao', keep: null, late: false })).toBe(true);
  });
});

describe('the balloon', () => {
  /** The strip between the news and the thumbs of an 844 x 390 phone. The map on the right pushes it off the middle of the road. */
  const stage = { w: 695, h: 125 }, mid = 405, b = { w: 163, h: 44 };

  it('keeps the road clear on a phone and never leaves its stage', () => {
    const lane = 844 * 0.25;
    for (let x = -300; x <= 1000; x += 20) for (const y of [-80, 20, 70, 130, 400]) for (const left of [true, false]) {
      const p = berth(x, y, left, b, stage, mid, lane);
      expect(p.x >= 0 && p.x + b.w <= stage.w && p.y >= 0 && p.y + b.h <= stage.h).toBe(true);
      expect(left ? p.x + b.w <= mid - lane / 2 : p.x >= mid + lane / 2, `${x} ${left}`).toBe(true);
      expect(p.tail >= 0 && p.tail <= b.w).toBe(true);
    }
  });

  it('hangs right over the head when there is room', () => {
    for (const x of [400, 800]) {
      const p = berth(x, 100, x < 600, b, { w: 1200, h: 500 }, 600);
      expect(p.y + b.h).toBeLessThan(100);
      expect(p.x + p.tail).toBeCloseTo(x);
    }
  });
});
