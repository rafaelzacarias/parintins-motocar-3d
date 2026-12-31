import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { RouteBot } from '../src/game/bot';
import { Physics, STEP } from '../src/physics/physics';
import { MotocarSim, type DriveInput } from '../src/vehicle/sim';
import { specsOf, STOCK, tuneFor } from '../src/vehicle/tune';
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

it('the workshop owns up to what a part makes worse', () => {
  const at = (part: 'tires' | 'straps' | 'suspension', tier: number) => specsOf(part, { ...STOCK, team: 'garantido', [part]: tier }).map((s) => s.value);
  // Racing tires beat mud claws on tarmac and lose to them on dirt.
  expect([at('tires', 2), at('tires', 3)]).toEqual([[1.57, 1.48], [1.74, 1.43]]);
  expect([0, 1, 2, 3].map((tier) => at('straps', tier)[0])).toEqual([0.8, 1.08, 1.4, 2.3]);
  expect(specsOf('suspension', { ...STOCK, team: 'garantido' })[0]).toMatchObject({ value: 100, less: true });
});

describe('motocar dynamics', () => {
  it('rests level at ride height', () => {
    const s = spawn();
    expect(Math.abs(s.pos.y - terrainHeight(s.pos.x, s.pos.z))).toBeLessThan(0.06);
    expect(s.wheels.every((w) => w.contact)).toBe(true);
    expect(s.vel.length()).toBeLessThan(0.1);
    kill(s);
  });

  it('stays put while locked, even though the brake is held', () => {
    const s = spawn();
    const x = s.pos.x;
    s.locked = true;
    run(s, 6, { ...idle, throttle: 1 });
    expect(Math.abs(s.pos.x - x)).toBeLessThan(0.15);
    kill(s);
  });

  it.each([0, 2])('accelerates to its rated speed and brakes to a halt (tier %i)', (tier) => {
    const s = spawn(tier);
    let t50 = 0;
    run(s, 11, { ...idle, throttle: 1 }, (t) => { if (!t50 && s.speed > 13.9) t50 = t; });
    expect(s.speed).toBeGreaterThan(s.tune.topSpeed * 0.86);
    const x0 = s.pos.x;
    let tb = 0;
    run(s, 6, { ...idle, brake: 1 }, (t) => { if (!tb && s.speed < 0.5) tb = t; });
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
    expect(flips).toBe(0);
    kill(s);
  });

  it.each([0, 1])('backs up a grassy slope (gas pedal at %i)', (throttle) => {
    const tilt = 0.17, at = { x: -300, y: 40, z: 690 };
    const [ramp] = phys.addStatic([{ kind: 'box', half: [5, 0.5, 30], pos: [at.x, at.y, at.z], quat: [Math.sin(tilt / 2), 0, 0, Math.cos(tilt / 2)], surface: 'grass' }]);
    const s = new MotocarSim(phys, tuneFor({ ...STOCK, team: 'garantido' }));
    // Nose downhill: reverse has to climb.
    s.teleport(at.x, at.y + 0.6, at.z, 0);
    run(s, 0.6, { ...idle, brake: 0.05 });
    const z = s.pos.z;
    run(s, 3, { ...idle, throttle, brake: 1 });
    expect(s.speed).toBeLessThan(-1.5);
    expect(z - s.pos.z).toBeGreaterThan(3);
    kill(s);
    phys.world.removeCollider(ramp, true);
  });

  it('follows the handlebar when it backs away from a wall', () => {
    const s = spawn();
    const [wall] = phys.addStatic([{ kind: 'box', half: [0.3, 1.5, 6], pos: [s.pos.x + 9, s.pos.y + 1, s.pos.z] }]);
    run(s, 4, { ...idle, throttle: 1 });
    expect(Math.abs(s.speed)).toBeLessThan(0.3);
    const h = s.heading;
    // Thumb straight from one pedal to the other.
    run(s, 1, { ...idle, brake: 1, steer: 1 });
    expect(s.speed).toBeLessThan(-2.5);
    expect(Math.abs(s.heading - h)).toBeGreaterThan(0.15);
    kill(s);
    phys.world.removeCollider(wall, true);
  });

  it('is not pulled back through a ledge it dropped from', () => {
    const edge = 690, y = terrainHeight(-300, edge);
    const [ledge] = phys.addStatic([{ kind: 'box', half: [4, 1, 6], pos: [-300, y + 0.15, edge - 6] }]);
    const s = new MotocarSim(phys, tuneFor({ ...STOCK, team: 'garantido' }));
    s.teleport(-300, y + 1.15, edge - 4, 0);
    run(s, 0.3, idle);
    for (let t = 0; t < 6 && s.pos.z < edge + 1; t += STEP) run(s, STEP, { ...idle, throttle: 0.6 });
    let nearest = Infinity;
    run(s, 7, { ...idle, brake: 1 }, (t) => { if (t > 1) nearest = Math.min(nearest, s.pos.z - edge); });
    expect(nearest).toBeGreaterThan(1);
    kill(s);
    phys.world.removeCollider(ledge, true);
  });

  it('drifts under handbrake', () => {
    const s = spawn(1);
    let drift = 0;
    run(s, 5, { ...idle, throttle: 1 });
    run(s, 1.6, { ...idle, throttle: 1, steer: 1, handbrake: true }, () => { drift = Math.max(drift, Math.abs(s.slipAngle)); });
    expect(s.vel.length()).toBeGreaterThan(9);
    expect(drift).toBeLessThan(1);
    run(s, 1.2, { ...idle, throttle: 1 });
    expect(Math.abs(s.slipAngle)).toBeLessThan(0.15);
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
    expect(roll(s)).toBeLessThan(0.15);
    kill(s);
  });

  it('drops its wheels into a valeta and climbs out of it', () => {
    for (const b of L.bumps.filter((q) => q.rise < 0).slice(0, 8)) {
      const s = new MotocarSim(phys, tuneFor({ ...STOCK, team: 'garantido' }));
      // Out of the side street, in the right-hand lane.
      const h = b.heading + Math.PI, fx = Math.sin(h), fz = Math.cos(h), x = b.x - fx * 22 - fz * 1.9, z = b.z - fz * 22 + fx * 1.9;
      s.teleport(x, L.groundAt(x, z).y, z, h);
      let deepest = 0, jolt = 0, flips = 0;
      s.events.on('flipped', () => flips++);
      run(s, 5, { ...idle, throttle: 0.8 }, () => {
        const w = s.wheels[1];
        if (w.contact) deepest = Math.max(deepest, terrainHeight(w.point.x, w.point.z) - w.point.y);
        if (Math.hypot(s.pos.x - b.x, s.pos.z - b.z) < 4) jolt = Math.max(jolt, s.jolt);
      });
      expect(deepest).toBeGreaterThan(0.08);
      expect(jolt).toBeGreaterThan(0.1);
      expect(flips).toBe(0);
      kill(s);
    }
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
      expect(bot.done).toBe(true);
      expect(flips).toBe(0);
      kill(s);
    }
  });
});
