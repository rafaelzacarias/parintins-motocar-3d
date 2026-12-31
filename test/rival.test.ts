import { describe, expect, it } from 'vitest';
import { Rival, rubberBand } from '../src/game/rival';
import { GROUP, groups, RAPIER, STEP } from '../src/physics/physics';
import { MotocarSim } from '../src/vehicle/sim';
import { STOCK, tuneFor } from '../src/vehicle/tune';
import { makeWorld } from './stubs';

async function grid(pure = false) {
  const { physics, layout, makeMotocar, dynamic } = await makeWorld();
  const gates = [-420, -330, -240].map((x) => ({ x, z: 690, heading: Math.PI / 2 }));
  const player = new MotocarSim(physics, tuneFor({ ...STOCK, team: 'garantido' }));
  player.teleport(-440, 6.6, 690, Math.PI / 2);
  player.locked = true;
  const rival = new Rival(physics, layout, gates, makeMotocar, 'garantido', 4, 0, dynamic, 1, pure);
  const horns: number[] = [], impacts: string[] = [];
  rival.sim.events.on('impact', (e) => impacts.push(e.tag));
  let t = 0;
  function drive() {
    player.step({ throttle: 0, brake: 0, handbrake: false, boost: false, steer: 0 });
    rival.drive(player, 1);
    if (rival.honking) horns.push(t);
    physics.step();
    player.after();
    rival.after();
    t += STEP;
  }
  const car = (x: number, width = 0.9) => {
    const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(x, 7.4, 691.4).setRotation({ x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 }));
    const box = RAPIER.ColliderDesc.cuboid(width, 0.7, 2).setCollisionGroups(groups(GROUP.TRAFFIC, GROUP.PLAYER | GROUP.RIVAL));
    physics.register(physics.world.createCollider(box, body), { surface: 'metal', tag: 'traffic' });
    return body;
  };
  return { physics, player, rival, drive, car, horns, impacts };
}

describe('Tonho Trovão', () => {
  it('waits for the player far more than he catches up, and does neither in a pure race', () => {
    expect([-500, 0, 500].map((lead) => rubberBand(lead))).toEqual([1.05, 1, 0.8]);
    expect([-500, 0, 500].map((lead) => rubberBand(lead, true))).toEqual([1, 1, 1]);
  });

  it.each([[false, 1.05], [true, 1]])('left far behind (pure: %s) he never beats his own pace by more than %f', async (pure, limit) => {
    const { player, rival, drive } = await grid(pure);
    player.teleport(-250, 6.6, 690, Math.PI / 2);
    rival.started = true;
    let top = 0, nitro = false;
    for (let i = 0; i < 700 && !rival.finished; i++) {
      drive();
      top = Math.max(top, rival.speed);
      nitro ||= rival.sim.boosting;
    }
    const pace = player.tune.topSpeed * (0.77 + 4 * 0.008);
    expect(top).toBeGreaterThan(pace * 0.9);
    expect(top).toBeLessThan(pace * limit + 0.35);
    if (pure) expect(nitro).toBe(false);
  });

  it('honks and steers around a slower vehicle, then returns to his lane', async () => {
    const { rival, drive, car, horns, impacts } = await grid();
    const slow = car(-383);
    rival.started = true;
    let clearance = Infinity;
    for (let i = 0; i < 900 && !rival.finished; i++) {
      const p = slow.translation();
      slow.setNextKinematicTranslation({ ...p, x: p.x + STEP * 4 });
      drive();
      if (Math.abs(rival.pos.x - p.x) < 3) clearance = Math.min(clearance, Math.abs(rival.pos.z - p.z));
    }
    expect(horns.length).toBeGreaterThan(0);
    expect(horns.length).toBeLessThanOrEqual(2);
    expect(impacts).not.toContain('traffic');
    expect(Number.isFinite(clearance)).toBe(true);
    expect(clearance).toBeGreaterThan(1.7);
    expect(rival.gate).toBeGreaterThan(1);
    expect(rival.pos.z).toBeCloseTo(691.4, 0);
  });

  it('waits for oncoming traffic to clear before overtaking a stopped car', async () => {
    const { physics, rival, drive, car, impacts } = await grid();
    // One lane either side of the centre line: no passing on the shoulder.
    const slow = car(-370);
    const oncoming = car(-346);
    oncoming.setRotation({ x: 0, y: -Math.SQRT1_2, z: 0, w: Math.SQRT1_2 }, true);
    oncoming.setTranslation({ x: -346, y: 7.4, z: 688.5 }, true);
    const shoulders = [-1, 1].map((side) => {
      const barrier = car(-370, 5);
      barrier.setTranslation({ x: -370, y: 7.4, z: 690 + 8.5 * side }, true);
      return barrier;
    });
    rival.started = true;
    let gap = Infinity, waited = false;
    for (let i = 0; i < 12 * 60; i++) {
      const p = oncoming.translation();
      oncoming.setNextKinematicTranslation({ ...p, x: p.x - STEP * 5 });
      drive();
      if (rival.progress > 25 && Math.abs(rival.speed) < 1 && p.x > rival.pos.x) waited = true;
      if (Math.abs(rival.pos.x - p.x) < 3) gap = Math.min(gap, Math.abs(rival.pos.z - p.z));
    }
    expect(waited).toBe(true);
    expect(Number.isFinite(gap)).toBe(true);
    expect(gap).toBeGreaterThan(1.7);
    expect(impacts).not.toContain('traffic');
    expect(rival.pos.x).toBeGreaterThan(slow.translation().x + 5);
    for (const body of [slow, oncoming, ...shoulders]) physics.removeBody(body);
  });

  it('waits for a blocked lane instead of collecting gates through it', async () => {
    const { physics, rival, drive, car, horns } = await grid();
    const block = car(-375, 14);
    rival.started = true;
    for (let i = 0; i < 600; i++) drive();
    expect(rival.pos.x).toBeLessThan(-378);
    expect(Math.abs(rival.speed)).toBeLessThan(1);
    expect(rival.gate).toBe(1);
    expect(rival.progress).toBeLessThan(45);
    expect(horns.length).toBeLessThanOrEqual(4);
    physics.removeBody(block);
    for (let i = 0; i < 1100 && !rival.finished; i++) drive();
    expect(rival.finished).toBe(true);
  });

  it('takes the impact of crossing traffic without reporting a crash on the player', async () => {
    const { physics, rival, player, drive, car, impacts } = await grid();
    const cars = physics.world.bodies.len();
    const playerHits: string[] = [];
    player.events.on('impact', (e) => playerHits.push(e.tag));
    expect(rival.sim.body.isDynamic()).toBe(true);
    const cross = car(-427);
    cross.setTranslation({ x: -427, y: 7.4, z: rival.pos.z }, true);
    for (let i = 0; i < 30; i++) {
      const p = cross.translation();
      cross.setNextKinematicTranslation({ ...p, x: p.x + 12 * STEP });
      drive();
    }
    expect(impacts).toContain('traffic');
    expect(playerHits).toEqual([]);
    expect(rival.pos.x).toBeGreaterThan(-419);
    rival.dispose();
    physics.removeBody(cross);
    expect(physics.world.bodies.len()).toBe(cars - 1);
  });
});
