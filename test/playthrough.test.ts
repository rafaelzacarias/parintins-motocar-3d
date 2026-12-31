import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { RideFeedback } from '../src/app/ride';
import { PROLOGUE, STORY, TEAM_INFO } from '../src/game/data';
import { Game } from '../src/game/game';
import { makeJob } from '../src/game/jobs';
import { newSave } from '../src/game/progress';
import type { UpgradeId } from '../src/game/types';
import type { MarkerSpec } from '../src/core/contracts';
import { STEP } from '../src/physics/physics';
import type { HudState } from '../src/ui/contracts';
import { portrait } from '../src/ui/portraits';
import { makeWorld, riverWorld, routeDriver, startMotocar } from './stubs';

/** Plays like a sensible human: takes the suggested job, refuels, buys what the story needs. */
class Player {
  private driveTo: ReturnType<typeof routeDriver>;
  private hold = 0;
  private refuel = false;
  /** Where it last got anywhere, and for how long it has not since. */
  private stood = { x: 0, z: 0, t: 0 };
  constructor(private g: Game) {
    this.driveTo = routeDriver(g);
  }

  input() {
    const g = this.g;
    const idle = { steer: 0, throttle: 0, brake: this.g.sim.speed > 0.6 ? 1 : 0, handbrake: false, boost: false };
    g.w.input.interactHeld = false;
    if (g.mode !== 'drive') return idle;
    const { x, z } = g.sim.pos;
    this.stood.t += STEP;
    if (Math.hypot(x - this.stood.x, z - this.stood.z) > 25) this.stood = { x, z, t: 0 };
    // Boxed in behind some fence: back to the road, as anybody would.
    if (this.stood.t > 60) {
      this.stood.t = 0;
      g.action('reset');
      return idle;
    }
    const s = g.progress.s;
    if (!g.runner) {
      if (s.fuel < 0.25) this.refuel = true;
      if (s.fuel > 0.9 || s.money < 3) this.refuel = false;
      if (this.refuel) {
        const f = g.w.layout.places.filter((p) => p.kind === 'fuel').sort((a, b) => Math.hypot(a.stop.x - g.sim.pos.x, a.stop.z - g.sim.pos.z) - Math.hypot(b.stop.x - g.sim.pos.x, b.stop.z - g.sim.pos.z))[0].stop;
        if (Math.hypot(f.x - g.sim.pos.x, f.z - g.sim.pos.z) < 4.5) { g.w.input.interactHeld = true; return idle; }
        return this.driveTo(f.x, f.z);
      }
      const want = this.wish();
      if (want && s.money >= g.progress.nextCost(want)! + 15) {
        const o = g.w.layout.place('oficina').stop;
        if (Math.hypot(o.x - g.sim.pos.x, o.z - g.sim.pos.z) < 4) { if (Math.abs(g.sim.speed) < 1) g.action('interact'); return idle; }
        return this.driveTo(o.x, o.z);
      }
      const cost = (o: { x: number; z: number; pay: number }) => Math.hypot(o.x - g.sim.pos.x, o.z - g.sim.pos.z) - o.pay * 0.8;
      const j = g['lead'] ?? g['signs'].filter((o) => !o.locked).sort((a, b) => cost(a) - cost(b))[0];
      if (!j) return idle;
      if (Math.hypot(j.x - g.sim.pos.x, j.z - g.sim.pos.z) < 4.4) {
        this.hold += STEP;
        if (this.hold > 0.4) { this.hold = 0; void g.accept(j); }
        return idle;
      }
      return this.driveTo(j.x, j.z);
    }
    const t = g.runner.goal;
    if (!t || g.sim.locked) return idle;
    if (g.runner.phase === 'race') return this.driveTo(t.x, t.z, -30);
    return this.driveTo(t.x, t.z);
  }

  wish(): UpgradeId | null {
    const p = this.g.progress;
    const order: [UpgradeId, number][] = [['engine', 1], ['canopy', 1], ['straps', 1], ['bed', 1], ['tires', 1], ['bed', 2], ['engine', 2], ['suspension', 1], ['suspension', 2], ['engine', 3], ['straps', 2], ['tires', 2]];
    for (const [id, tier] of order) if (p.tier(id) < tier) return id;
    return null;
  }
}

const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

const idle = { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false };

it.each([[false, 1], [true, 3]])('calls off a late delivery after the grace period (relaxed timers: %s)', async (relaxed, times) => {
  const g = new Game(await makeWorld());
  g.progress.start({ ...newSave('garantido'), pedalDone: PROLOGUE.length, storyDone: 2, level: 2, day: 2 }, 0);
  await g.startDay();
  g.progress.relaxed = relaxed;
  await g.accept(makeJob(g['jobContext'](), 'gas'));
  const r = g.runner!, { pickup } = r.job;
  g.sim.teleport(pickup.x, g.groundY(pickup.x, pickup.z), pickup.z, pickup.heading);
  for (let i = 0; i < 20 / STEP && r.phase !== 'run'; i++) g.fixed(idle);
  expect(r.phase).toBe('run');
  r.timeLeft = 0;
  let late = 0;
  while (g.runner && late < 200) { g.fixed(idle); late += STEP; }
  expect(late).toBeCloseTo(35 * times, 0);
});

describe('Grandpa’s tricycle', () => {
  it('keeps the keys through a failed job, saves each errand, and unlocks the motor only after three', async () => {
    const log: string[] = [], w = await makeWorld(log), g = new Game(w);
    const run = async (seconds: number) => {
      for (let i = 0; i < seconds / STEP; i++) g.fixed(idle);
      await flush();
    };
    const stop = async () => {
      const target = g.runner!.target!;
      g.sim.teleport(target.x, g.groundY(target.x, target.z), target.z, target.heading);
      for (let i = 0; i < 60 && g.runner?.target === target; i++) await run(0.1);
      expect(g.runner?.target).not.toBe(target);
    };
    g.toTitle();
    g.newGame('caprichoso');
    await flush();
    const fuel = g.progress.s.fuel, motor = g.progress.tune.topSpeed;
    expect(g.sim.tune.topSpeed).toBeLessThan(motor);
    for (let i = 0; i < 90; i++) g.fixed({ ...idle, throttle: 1, boost: true });
    expect(g.sim.speed).toBeGreaterThan(1);
    expect(g.sim.boosting).toBe(false);
    expect(g.progress.s.fuel).toBe(fuel);
    expect(g.runner?.job.storyId).toBe('pedal1');
    g.abandonJob();
    await g.openShop();
    await g.accept(makeJob(g['jobContext'](), 'gas'));
    expect(g.mode).toBe('drive');
    expect(g.runner).toBeNull();
    expect(g.progress.s.pedalDone).toBe(0);
    await g.accept(g.story!);
    for (let i = 0; i < 3; i++) {
      const r = g.runner!;
      expect(r.job.storyId).toBe(PROLOGUE[i].id);
      expect(g.pedaling).toBe(true);
      expect(g.board.offers).toHaveLength(0);
      await stop();
      if (i === 1) {
        await stop();
        expect(g.progress.s.pedalDone).toBe(1);
        g.bay.aboard[0].state = 'gone';
        await run(0.1);
        expect(g.runner).toBeNull();
        expect(g.progress.s.pedalDone).toBe(1);
        await g.accept(g.story!);
        await stop();
      }
      for (const _ of r.job.plan) await stop();
      expect(g.progress.s.pedalDone).toBe(i + 1);
      if (i === 0) {
        g.toTitle();
        g.continueGame();
        await flush();
      } else await run(4);
    }
    expect(g.pedaling).toBe(false);
    expect(g.sim.tune.topSpeed).toBe(motor);
    expect(g.board.offers.length).toBeGreaterThan(0);
    expect(g.runner?.job.storyId).toBe('s1');
    expect(g.progress.s.storyDone).toBe(0);
    g.toTitle();
    g.continueGame();
    await flush();
    expect(g.pedaling).toBe(false);
    expect(g.runner?.job.storyId).toBe('s1');
  });
});

describe('ropes', () => {
  it('hold the load from the supplier to the last door', async () => {
    const w = await makeWorld();
    let tied = 0;
    w.model.lash = (load) => { tied = load.length; };
    const g = new Game(w);
    g.toTitle();
    startMotocar(g);
    await flush();
    const r = g.runner!, stop = () => g.sim.teleport(r.target!.x, g.groundY(r.target!.x, r.target!.z), r.target!.z, r.target!.heading);
    const step = () => { g.fixed(idle); g.frame(1 / 60, 1); };
    step();
    expect(tied).toBe(0);
    stop();
    for (let i = 0; i < 600 && r.phase !== 'run'; i++) step();
    step();
    expect(tied).toBe(r.job.load.length);
    for (let i = 0; i < 3000 && g.runner; i++) {
      if (r.phase === 'run') stop();
      step();
    }
    expect(g.runner).toBeNull();
    expect(tied).toBe(0);
  });
});

describe('never trapped', () => {
  /** First minute of a new game on a phone, with the first job under way. */
  async function phone() {
    const w = await makeWorld();
    const seen: { hud?: HudState } = {};
    w.ui.setHud = (h) => { seen.hud = h; };
    Object.assign(w.ui.touch, { active: true });
    const g = new Game(w);
    g.toTitle();
    g.newGame('garantido');
    await flush();
    const run = (seconds: number, input: Partial<typeof idle> = {}) => { for (let t = 0; t < seconds; t += STEP) g.fixed({ ...idle, ...input }); };
    const prompt = () => { g.frame(1 / 60, 1); return seen.hud!.prompt; };
    return { g, w, run, prompt };
  }

  it('loading goes on when something is knocked out of reach meanwhile', async () => {
    const { g, run } = await phone();
    const t = g.runner!.target!;
    g.sim.teleport(t.x, g.groundY(t.x, t.z), t.z, t.heading);
    for (let i = 0; i < 600 && !g.bay.items.some((x) => x.state === 'aboard'); i++) run(STEP);
    const item = g.bay.items.find((x) => x.state === 'aboard')!;
    g.bay['eject'](item, g.sim);
    item.body!.setTranslation({ x: t.x + 12, y: g.sim.pos.y + 1, z: t.z }, true);
    run(3);
    expect(item.state).toBe('loose');
    expect([g.runner!.phase, g.sim.locked]).toEqual(['run', false]);
  });

  it('what was picked up at the very last moment is handed over too', async () => {
    const { g, run } = await phone();
    const r = g.runner!, stop = () => g.sim.teleport(r.target!.x, g.groundY(r.target!.x, r.target!.z), r.target!.z, r.target!.heading);
    stop();
    for (let i = 0; i < 600 && r.phase !== 'run'; i++) run(STEP);
    for (const i of g.bay.items) {
      g.bay['eject'](i, g.sim);
      g.bay['recover'](i);
    }
    stop();
    run(1.5);
    expect(r.delivered).toBe(r.job.plan[0].items);
  });

  it('offers a way out when no pedal helps, and one tap takes it', async () => {
    const { g, w, run, prompt } = await phone();
    // Boxed in, well away from the road.
    const e = w.layout.nearestEdge(g.sim.pos.x, g.sim.pos.z);
    const x = e.x - e.dz * 14, z = e.z + e.dx * 14, y = g.groundY(x, z);
    g.sim.teleport(x, y, z, 0);
    w.physics.addStatic([[0, 2, 1.4, 0.2], [0, -2, 1.4, 0.2], [1.2, 0, 0.2, 2], [-1.2, 0, 0.2, 2]].map(([dx, dz, hx, hz]) => ({ kind: 'box' as const, half: [hx, 1.5, hz] as [number, number, number], pos: [x + dx, y + 1, z + dz] as [number, number, number] })));
    run(1.5, { brake: 1 });
    expect(prompt()?.act).toBeFalsy();
    run(1.5, { brake: 1 });
    // The thumb leaves the pedal to reach the button.
    run(1);
    expect(prompt()).toMatchObject({ key: 'OK', act: true });
    w.input.cruise = true;
    g.action('interact');
    await flush();
    expect(Math.hypot(g.sim.pos.x - x, g.sim.pos.z - z)).toBeGreaterThan(8);
    // It must not drive off again by itself.
    expect(w.input.cruise).toBe(false);
    expect(prompt()?.act).toBeFalsy();
  });
});

describe('guidance', () => {
  it.each([
    ['garantido', 'caprichoso', 'azul'],
    ['caprichoso', 'garantido', 'vermelho'],
  ] as const)('puts Tonho on the opposite side from %s on the street, map and in dialogue', async (player, other, paint) => {
    const w = await makeWorld(), make = vi.fn(w.makeMotocar);
    w.makeMotocar = make;
    let hud: HudState;
    w.ui.setHud = (h) => { hud = h; };
    const g = new Game(w);
    g.toTitle();
    startMotocar(g, player);
    await flush();
    g.abandonJob();
    const race = makeJob(g['jobContext'](), 'race'), start = race.gates[0];
    await g.accept(race);
    g.sim.teleport(start.x, g.groundY(start.x, start.z), start.z, start.heading);
    for (let t = 0; t < 3 && !g.runner?.rival; t += STEP) g.fixed(idle);
    g.frame(STEP, 1);
    expect(make.mock.calls[0][0]).toMatchObject({ team: other, paint });
    const color = TEAM_INFO[other].color;
    expect(hud!.map.blips.find((b) => b.icon === 'race')?.color).toBe(parseInt(color.slice(1), 16));
    expect(portrait('rival', g.vars().team).s).toContain(color);
    expect(portrait('boi', g.vars().team).s).toContain(TEAM_INFO[player].color);
  });

  it('leads the way on the map, and through arches that face the race', async () => {
    const w = await makeWorld();
    const signs = new Map<string, MarkerSpec>();
    let hud: HudState | null = null;
    w.ui.setHud = (h) => { hud = h; };
    w.fx.setMarker = (id, m) => { if (m) signs.set(id, m); };
    const g = new Game(w);
    g.toTitle();
    startMotocar(g);
    await flush();
    const leads = (to: { x: number; z: number }) => {
      g.frame(1 / 60, 1);
      const line = hud!.map.route!, end = line[line.length - 1];
      expect(line.length).toBeGreaterThan(1);
      expect(Math.hypot(line[0].x - g.sim.pos.x, line[0].z - g.sim.pos.z)).toBeLessThan(8);
      expect(Math.hypot(end.x - to.x, end.z - to.z)).toBeLessThan(8);
    };
    leads(g.runner!.job.pickup);

    g.abandonJob();
    const race = makeJob(g['jobContext'](), 'race'), start = race.gates[0];
    void g.accept(race);
    g.sim.teleport(start.x, g.groundY(start.x, start.z), start.z, start.heading);
    for (let t = 0; t < 6 && g.runner?.phase !== 'race'; t += STEP) g.fixed(idle);
    expect(g.runner!.phase).toBe('race');
    leads(race.gates[1]);
    for (const i of [1, 2]) expect(signs.get(`gate${i}`)).toMatchObject({ icon: 'flag', heading: race.gates[i].heading });
  });
});

describe('rain', () => {
  it('fills the valetas, which splash whoever drives through and take their time to drain', async () => {
    const w = await makeWorld();
    let splashes = 0;
    w.fx.emit = (kind) => { if (kind === 'splash') splashes++; };
    const g = new Game(w), ride = new RideFeedback(g, w.fx, w.audio), camera = new PerspectiveCamera();
    g.toTitle();
    g.newGame('garantido');
    await flush();
    const cross = () => {
      const b = w.layout.bumps.find((q) => q.rise < 0)!, h = b.heading + Math.PI, fx = Math.sin(h), fz = Math.cos(h);
      g.sim.teleport(b.x - fx * 5, g.groundY(b.x - fx * 5, b.z - fz * 5), b.z - fz * 5, h);
      g.sim.body.setLinvel({ x: fx * 8, y: 0, z: fz * 8 }, true);
      camera.position.copy(g.sim.pos);
      splashes = 0;
      for (let t = 0; t < 1.2; t += STEP) {
        g.fixed({ steer: 0, throttle: 0.5, brake: 0, handbrake: false, boost: false });
        ride.update(STEP, camera, true);
      }
      return splashes;
    };
    const wait = (seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) g.frame(1 / 30, 1); };
    expect(cross()).toBe(0);
    g['storm'] = { at: 0, len: 24 };
    wait(30);
    expect(g.flood).toBeGreaterThan(0.9);
    // Once for each wheel.
    expect(cross()).toBe(3);
    g['storm'] = { at: 99, len: 0 };
    wait(30);
    expect(g.rain).toBeLessThan(0.05);
    expect(g.flood).toBeGreaterThan(0.5);
    wait(240);
    expect(g.flood).toBeLessThan(0.05);
    expect(cross()).toBe(0);
  });
});

describe('difficulty', () => {
  it('penalizes the same crash more on Hard but never charges for traffic hitting a stopped driver', async () => {
    const drive = async (mode: 'normal' | 'hard') => {
      const w = await makeWorld(), g = new Game(w);
      g.progress.start({ ...newSave('garantido', undefined, mode), day: 2, pedalDone: PROLOGUE.length }, 0);
      await g.startDay();
      await g.accept(g.story!);
      const p = g.runner!.target!;
      g.sim.teleport(p.x, g.groundY(p.x, p.z), p.z, p.heading);
      for (let i = 0; i < 180 && g.runner?.phase !== 'run'; i++) g.fixed(idle);
      expect(g.bay.aboard.length).toBeGreaterThan(0);
      const hit = (tag: string) => g.sim.events.emit('impact', { speed: 6, tag, owner: null, dir: g.sim.pos.clone() });
      const before = g.bay.integrity;
      hit('traffic');
      expect(g.progress.s.health).toBe(1);
      expect(g.bay.integrity).toBe(before);
      hit('wall');
      return { damage: 1 - g.progress.s.health, loss: before - g.bay.integrity };
    };
    const normal = await drive('normal'), hard = await drive('hard');
    expect(hard.damage).toBeGreaterThan(normal.damage);
    expect(hard.loss).toBeGreaterThan(normal.loss);
  });

  it.each(['normal', 'hard'] as const)('handles a missed first deadline on %s without losing the mission', async (mode) => {
    const g = new Game(await makeWorld());
    g.toTitle();
    g.newGame('caprichoso', undefined, 0, mode);
    await flush();
    const r = g.runner!, p = r.target!;
    g.sim.teleport(p.x, g.groundY(p.x, p.z), p.z, p.heading);
    for (let i = 0; i < 120 && r.phase !== 'run'; i++) g.fixed(idle);
    r.timeLeft = 0;
    for (let i = 0; i < 19 / STEP; i++) g.fixed(idle);
    expect(g.runner).toBe(r);
    for (let i = 0; i < 2 / STEP; i++) g.fixed(idle);
    expect(g.progress.s.pedalDone).toBe(0);
    if (mode === 'hard') {
      expect(g.runner).toBeNull();
      expect(g.story?.storyId).toBe(r.job.storyId);
      await g.accept(g.story!);
      expect(g.runner?.timeLeft).toBe(r.job.time);
    } else expect(g.runner).toBe(r);
  });
});

describe('full campaign', () => {
  it('boards the riverboat tourists on the floating dock, not at the road above the ramp', async () => {
    const w = await riverWorld(), g = new Game(w);
    const save = { ...newSave('garantido'), level: 5, day: 4, pedalDone: 3, storyDone: 4 };
    save.loadout.canopy = 2;
    g.progress.start(save, 0);
    await g.startDay();
    await g.accept(g.story!, true);
    const r = g.runner!, t = r.job.pickup, port = w.layout.place('porto');
    const stop = (p: typeof port.stop, seconds: number) => {
      g.sim.teleport(p.x, g.groundY(p.x, p.z), p.z, p.heading);
      for (let i = 0; i < seconds / STEP; i++) g.fixed(idle);
    };
    stop(port.stop, 1);
    expect(r.phase).toBe('go');
    expect(t.z).toBeLessThan(-59);
    expect(w.layout.groundAt(t.x, t.z).surface).toBe('wood');
    const feet = g.cabin.lead!.pos;
    const deck = w.physics.raycast(feet.x, 3, feet.z, 0, -1, 0, 4)!;
    expect(deck.info.tag).toBe('dock');
    expect(feet.y).toBeCloseTo(deck.y);
    stop(t, 5);
    expect(r.phase).toBe('run');
    expect(g.cabin.aboard).toBe(r.job.riders.length);
    expect(w.layout.route(t.x, t.z, r.goal!.x, r.goal!.z).points[1]).toMatchObject({ x: port.x, z: t.z });
  });

  it('continues a pre-epilogue Festival save, retries lost honey and restores a failed motorcade', async () => {
    const w = await riverWorld(), g = new Game(w);
    const save = { ...newSave('garantido'), level: 8, fame: 1200, day: 9, pedalDone: 3, storyDone: 8, finished: true };
    Object.assign(save.loadout, { bed: 2, canopy: 1 });
    w.store!.setItem('motocar-parintins-save-v1', JSON.stringify(save));
    g.toTitle();
    g.continueGame();
    await flush();
    const reach = async () => {
      const r = g.runner!, p = r.target!;
      g.sim.teleport(p.x, g.groundY(p.x, p.z), p.z, p.heading);
      for (let i = 0; i < 360 && g.runner?.target === p; i++) g.fixed(idle);
      await flush();
    };
    const finish = async () => {
      for (let i = 0; i < 5 && g.runner; i++) await reach();
      expect(g.runner).toBeNull();
      for (let i = 0; i < 240; i++) g.fixed(idle);
      await flush();
    };
    expect(g.story?.to).toBe(w.layout.place('galpao_garantido').name);
    await g.accept(g.story!);
    await finish();
    expect(g.progress.s.ownedAccessories).toContain('arara');
    expect(g.story?.pickup.place).toBe('macurany');
    await g.accept(g.story!);
    await reach();
    g.bay.items[0].state = 'gone';
    g.fixed(idle);
    expect(g.story?.storyId).toBe('s10');
    await g.accept(g.story!);
    await finish();
    g.toTitle();
    g.continueGame();
    await flush();
    expect(g.story?.pickup.place).toBe('porto');
    expect(g.story?.plan.at(-1)?.place).toBe('sao_jose');
    await g.accept(g.story!);
    await reach();
    expect(g.runner?.motorcade).toBeTruthy();
    expect(g.sim.speedCap).toBeLessThan(10);
    g.abandonJob();
    expect(g.sim.speedCap).toBe(Infinity);
    expect(g.story?.storyId).toBe('s11');
    expect(g.progress.s.storyDone).toBe(10);
  });

  it.each(['normal', 'hard'] as const)('a bot can play from day one through the Festival and all five epilogue missions on %s', async (difficulty) => {
    const log: string[] = [];
    const w = await riverWorld(log);
    const ending = vi.fn(async () => {});
    w.ui.ending = ending;
    const g = new Game(w);
    g.toTitle();
    g.newGame('caprichoso', undefined, 0, difficulty);
    await flush();
    const bot = new Player(g);
    let t = 0;
    let level = 1;
    const epilogue = new Set<string>();
    let parade = 0;
    while (g.progress.s.storyDone < STORY.length && t < 1800 * (level + 1)) {
      if (g.runner?.job.epilogue) epilogue.add(g.runner.job.epilogue);
      if (g.runner?.motorcade) parade = Math.max(parade, g.runner.motorcade.cars.filter((v) => v.visible).length);
      const i = bot.input();
      g.fixed(i);
      t += STEP;
      if (g.mode === 'shop') {
        const id = bot.wish();
        if (id && g.progress.s.money >= g.progress.nextCost(id)!) g.buy(id);
        g.repair();
        await flush();
        void g.closeShop();
      }
      if (Math.round(t / STEP) % 6 === 0) await flush();
      if (Math.round(t / STEP) % 60 === 0) g.frame(1 / 30, 1);
      level = Math.max(level, g.progress.s.level);
    }
    const s = g.progress.s;
    const res = log.filter((l) => /^(OK|FAIL)/.test(l));
    expect(s.finished, `stopped at level ${s.level}, story ${s.storyDone}/${STORY.length}`).toBe(true);
    expect(s.storyDone, `stopped on ${g.mission?.id}`).toBe(STORY.length);
    expect([...epilogue]).toEqual(['arara', 'mel', 'carreata', 'agua', 'bingao']);
    expect(parade).toBe(5);
    expect(ending).toHaveBeenCalledOnce();
    expect(g.story).toBeNull();
    for (let i = 0; i < 240; i++) g.fixed(idle);
    await flush();
    expect(g.mode).toBe('drive');
    expect(g.sim.locked).toBe(false);
    expect(g['lead']).toBeNull();
    g.toTitle();
    g.continueGame();
    await flush();
    expect(g.mission).toBeNull();
    expect(g.progress.s.finished).toBe(true);
    expect(g.progress.s.difficulty).toBe(difficulty);
    // Roughly an hour for a bot: long enough to matter, short enough to finish.
    expect(t / 60).toBeGreaterThan(30);
    expect(t / 60).toBeLessThan(120);
    expect(res.filter((l) => l.startsWith('FAIL')).length).toBeLessThan(res.length * 0.25);
  }, 240000);
});
