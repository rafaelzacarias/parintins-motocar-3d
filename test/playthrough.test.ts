import { describe, expect, it } from 'vitest';
import { RouteBot } from '../src/game/bot';
import { STORY } from '../src/game/data';
import { Game } from '../src/game/game';
import type { UpgradeId } from '../src/game/types';
import { STEP } from '../src/physics/physics';
import { makeWorld } from './stubs';

/** Plays like a sensible human: takes the suggested job, refuels, buys what the story needs. */
class Player {
  private bot: RouteBot | null = null;
  private goal = { x: 1e9, z: 1e9 };
  private hold = 0;
  private refuel = false;
  constructor(private g: Game) {}

  private driveTo(x: number, z: number, stop = 2) {
    if (!this.bot || Math.hypot(this.goal.x - x, this.goal.z - z) > 2) {
      this.goal = { x, z };
      const s = this.g.sim.pos;
      const route = this.g.w.layout.route(s.x, s.z, x, z);
      route.points.push({ x, z });
      this.bot = new RouteBot(route, { cruise: Math.min(19, this.g.sim.tune.topSpeed * 0.86), stopRadius: stop, lane: 1.4 });
    }
    return this.bot.drive(this.g.sim, STEP);
  }

  input() {
    const g = this.g;
    const idle = { steer: 0, throttle: 0, brake: this.g.sim.speed > 0.6 ? 1 : 0, handbrake: false, boost: false };
    g.w.input.interactHeld = false;
    if (g.mode !== 'drive') return idle;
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
      const j = g.suggestion;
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

describe('full campaign', () => {
  it('a bot can play from day one to the festival finale', async () => {
    const log: string[] = [];
    const w = await makeWorld(log);
    const g = new Game(w);
    const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
    g.toTitle();
    g.newGame('caprichoso');
    await flush();
    const bot = new Player(g);
    let t = 0;
    const marks: string[] = [];
    let level = 1;
    while (!g.progress.s.finished && t < 1800 * (level + 1)) {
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
      if (g.progress.s.level !== level) {
        level = g.progress.s.level;
        marks.push(`L${level} at ${(t / 60).toFixed(1)}min day ${g.progress.s.day} money ${g.progress.s.money.toFixed(0)} jobs ${g.progress.s.stats.jobs}`);
      }
    }
    const s = g.progress.s;
    const res = log.filter((l) => /^(OK|FAIL)/.test(l));
    console.log(marks.join('\n'));
    console.log(res.join('\n'));
    console.log(`finished=${s.finished} after ${(t / 60).toFixed(1)} min, day ${s.day}, jobs ${s.stats.jobs}, fails ${res.filter((l) => l.startsWith('FAIL')).length}, money ${s.money.toFixed(0)}, story ${s.storyDone}/${STORY.length}`);
    expect(s.finished).toBe(true);
    expect(res.filter((l) => l.startsWith('FAIL')).length).toBeLessThan(res.length * 0.25);
  }, 240000);
});
