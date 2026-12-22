import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { RouteBot } from '../src/game/bot';
import { Physics, STEP } from '../src/physics/physics';
import { MotocarSim, type DriveInput } from '../src/vehicle/sim';
import { STOCK, tuneFor } from '../src/vehicle/tune';
import { Layout } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';

const L = new Layout();
let phys: Physics;
const idle: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false };

beforeAll(async () => {
  phys = await Physics.create();
  phys.addGround(L);
});

function run(sim: MotocarSim, seconds: number, input: DriveInput | ((t: number) => DriveInput), each?: (t: number) => void) {
  for (let t = 0; t < seconds; t += STEP) {
    sim.step(typeof input === 'function' ? input(t) : input);
    phys.step();
    sim.after();
    each?.(t);
  }
}
const spawn = (tier = 0) => {
  const max = { ...STOCK, team: 'garantido' as const, engine: Math.min(4, tier * 2), tires: tier ? 3 : 0, brakes: tier ? 3 : 0, suspension: tier ? 3 : 0 };
  const sim = new MotocarSim(phys, tuneFor(max));
  sim.teleport(-300, terrainHeight(-300, 690), 690, Math.PI / 2);
  run(sim, 1, idle);
  return sim;
};
const side = new Vector3();
const roll = (s: MotocarSim) => Math.abs(Math.asin(side.set(1, 0, 0).applyQuaternion(s.quat).y));
const kill = (s: MotocarSim) => phys.removeBody(s.body);

describe('motocar dynamics', () => {
  it('rests level at ride height', () => {
    const s = spawn();
    expect(Math.abs(s.pos.y - terrainHeight(s.pos.x, s.pos.z))).toBeLessThan(0.06);
    expect(s.wheels.every((w) => w.contact)).toBe(true);
    expect(s.vel.length()).toBeLessThan(0.1);
    kill(s);
  });

  it.each([0, 2])('accelerates to its rated speed and brakes to a halt (tier %i)', (tier) => {
    const s = spawn(tier);
    let t50 = 0;
    run(s, 11, { ...idle, throttle: 1 }, (t) => { if (!t50 && s.speed > 13.9) t50 = t; });
    console.log(`tier ${tier}: 0-50 ${t50.toFixed(1)}s, v=${(s.speed * 3.6).toFixed(0)} km/h, top=${(s.tune.topSpeed * 3.6).toFixed(0)}`);
    expect(s.speed).toBeGreaterThan(s.tune.topSpeed * 0.86);
    const x0 = s.pos.x;
    let tb = 0;
    run(s, 6, { ...idle, brake: 1 }, (t) => { if (!tb && s.speed < 0.5) tb = t; });
    console.log(`  brake ${tb.toFixed(1)}s ${(s.pos.x - x0).toFixed(0)}m`);
    expect(tb).toBeGreaterThan(0);
    expect(tb).toBeLessThan(4);
    kill(s);
  });

  it.each([0, 2])('corners hard at speed without rolling over (tier %i)', (tier) => {
    const s = spawn(tier);
    let flips = 0, maxRoll = 0;
    s.events.on('flipped', () => flips++);
    run(s, 5, { ...idle, throttle: 1 });
    run(s, 4, (t) => ({ ...idle, throttle: 1, steer: t < 2 ? 1 : -1 }), () => {
      maxRoll = Math.max(maxRoll, roll(s));
    });
    console.log(`tier ${tier}: roll ${(maxRoll * 57).toFixed(0)}deg, v=${(s.speed * 3.6).toFixed(0)}`);
    expect(flips).toBe(0);
    kill(s);
  });

  it('drifts under handbrake', () => {
    const s = spawn(1);
    let drift = 0;
    run(s, 5, { ...idle, throttle: 1 });
    const h0 = s.heading;
    run(s, 1.6, { ...idle, throttle: 1, steer: 1, handbrake: true }, () => { drift = Math.max(drift, Math.abs(s.slipAngle)); });
    const vEnd = s.speed;
    expect(s.vel.length()).toBeGreaterThan(9);
    expect(drift).toBeLessThan(1);
    run(s, 1.2, { ...idle, throttle: 1 });
    expect(Math.abs(s.slipAngle)).toBeLessThan(0.15);
    console.log(`after drift v=${(vEnd * 3.6).toFixed(0)}; drift slip ${(drift * 57).toFixed(0)}deg, turned ${((s.heading - h0) * 57).toFixed(0)}deg, v=${(s.speed * 3.6).toFixed(0)}`);
    expect(drift).toBeGreaterThan(0.3);
    kill(s);
  });

  it.each([0, 2])('tall heavy cargo leans on two wheels but recovers (tier %i)', (tier) => {
    const s = spawn(tier);
    s.setCargo(130, 1.35);
    let flips = 0, r = 0, tilt = 0;
    s.events.on('flipped', () => flips++);
    run(s, 6, { ...idle, throttle: 1 });
    run(s, 2.4, { ...idle, throttle: 1, steer: 1 }, () => { r = Math.max(r, roll(s)); tilt = Math.max(tilt, s.tiltTime); });
    run(s, 2, idle);
    console.log(`tall cargo roll ${(r * 57).toFixed(0)}deg two-wheel ${tilt.toFixed(1)}s flips ${flips}`);
    expect(roll(s)).toBeLessThan(0.15);
    kill(s);
  });

  it('a bot can follow GPS routes across the whole map', () => {
    const pairs: [string, string][] = [['oficina', 'deposito_gas'], ['deposito_gas', 'cantagalo'], ['porto', 'bumbodromo'], ['curral_garantido', 'curral_caprichoso'], ['mercado', 'aeroporto']];
    for (const [a, b] of pairs) {
      const A = L.place(a).stop, B = L.place(b).stop;
      const s = new MotocarSim(phys, tuneFor({ ...STOCK, team: 'garantido' }));
      s.teleport(A.x, L.groundAt(A.x, A.z).y, A.z, A.heading);
      const bot = new RouteBot(L.route(A.x, A.z, B.x, B.z));
      let t = 0, flips = 0;
      s.events.on('flipped', () => flips++);
      while (!bot.done && t < 150) { s.step(bot.drive(s, STEP)); phys.step(); s.after(); t += STEP; }
      console.log(`${a} -> ${b}: ${bot.route.length.toFixed(0)}m in ${t.toFixed(0)}s (${((bot.route.length / t) * 3.6).toFixed(0)} km/h avg) flips ${flips}`);
      expect(bot.done).toBe(true);
      expect(flips).toBe(0);
      kill(s);
    }
  });
});
