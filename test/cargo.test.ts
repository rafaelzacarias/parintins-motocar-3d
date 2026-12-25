import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Physics, STEP } from '../src/physics/physics';
import { CargoBay } from '../src/vehicle/cargobay';
import { MOVES } from '../src/game/moves';
import { CARGO, type CargoKind } from '../src/vehicle/contracts';
import { MotocarSim, type DriveInput } from '../src/vehicle/sim';
import { MOTOCAR } from '../src/vehicle/spec';
import { STOCK, tuneFor } from '../src/vehicle/tune';
import { CURB_H, Layout } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';

const L = new Layout();
let phys: Physics;
const idle: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false };

beforeAll(async () => {
  phys = await Physics.create();
  phys.addGround(L);
  // Speed bumps (9 cm) and a kicker ramp on the airstrip, and a kerb beside it.
  const y = terrainHeight(-150, 690), top = y + CURB_H;
  phys.addStatic([{ kind: 'mesh', surface: 'asphalt', verts: new Float32Array([-150, y, 684, -149.2, y + 0.09, 684, -148.4, y, 684, -150, y, 696, -149.2, y + 0.09, 696, -148.4, y, 696]), idx: new Uint32Array([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5]) }]);
  phys.addStatic([{ kind: 'mesh', surface: 'concrete', verts: new Float32Array([-300, y - 0.25, 698, -299.88, top, 698, -292, top, 698, -300, y - 0.25, 704, -299.88, top, 704, -292, top, 704]), idx: new Uint32Array([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5]) }]);
});

function setup(tier: number, load: CargoKind[], speed: number) {
  const sim = new MotocarSim(phys, tuneFor({ ...STOCK, team: 'garantido', engine: 2, straps: tier, suspension: tier, tires: tier }));
  sim.teleport(-320, terrainHeight(-320, 690), 690, Math.PI / 2);
  const root = new THREE.Group(), bed = new THREE.Group();
  bed.position.set(0, MOTOCAR.bed.floorY, MOTOCAR.bed.z);
  root.add(bed);
  const bay = new CargoBay(phys, bed, new THREE.Group(), () => new THREE.Object3D());
  load.forEach((k, i) => bay.load(k, sim.pos.clone(), i * 37 + 5));
  let drops = 0;
  const peak = { off: 0 };
  bay.events.on('drop', () => drops++);
  sim.events.on('land', (e) => bay.shock(e.speed * 0.62, sim));
  const run = (seconds: number, input: Partial<DriveInput>, until?: () => boolean) => {
    for (let t = 0; t < seconds && !until?.(); t += STEP) {
      sim.step({ ...idle, ...input });
      phys.step();
      sim.after();
      root.position.copy(sim.pos);
      root.quaternion.copy(sim.quat);
      root.updateMatrixWorld(true);
      bay.step(STEP, sim);
      bay.render();
      for (const i of bay.items) peak.off = Math.max(peak.off, i.off.y);
    }
  };
  run(0.8, {});
  run(20, { throttle: 1 }, () => sim.speed >= speed || sim.pos.x > -160);
  peak.off = 0;
  return { peak, sim, bay, run, drops: () => drops, end: () => phys.removeBody(sim.body) };
}

const gas: CargoKind[] = ['botijao', 'botijao', 'botijao'];

describe('cargo in the bed', () => {
  it.each([
    ['gentle corner', 9, { steer: 0.35, throttle: 0.4 }, 1.4], ['steady brake', 16, { brake: 0.6 }, 3.5], ['hard corner', 14, { steer: 1, throttle: 1 }, 1.6], ['drift', 14, { steer: 1, throttle: 1, handbrake: true }, 1.5],
    ['long drift', 15, { steer: 1, throttle: 1, handbrake: true }, 3], ['full brake', 16, { brake: 1 }, 2],
  ] as [string, number, Partial<DriveInput>, number][])('%s', (name, v, input, secs) => {
    const out = [0, 1, 2, 3].map((tier) => {
      const s = setup(tier, gas, v);
      s.run(secs, input);
      const r = `${s.drops()} drops, ${(s.bay.integrity * 100).toFixed(0)}%`;
      const n = s.drops();
      s.end();
      return { r, n };
    });
    // Old rope only survives calm driving; a steel cage survives everything. Whatever is in between is no worse than what it replaces.
    expect(out[0].n > 0, out[0].r).toBe(['hard corner', 'drift', 'long drift', 'full brake'].includes(name));
    for (const i of [1, 2]) expect(out[i].n).toBeLessThanOrEqual(out[i - 1].n);
    expect(out[3].n, out[3].r).toBe(0);
  });

  it('open bowls slosh in corners that sealed food shrugs off', () => {
    const [bowls, rolls] = (['tacaca', 'caboquinho'] as const).map((kind) => {
      const s = setup(0, [kind], 11);
      s.run(1.5, { steer: 0.7, throttle: 0.5 });
      expect(s.drops()).toBe(0);
      const left = s.bay.integrity;
      s.end();
      return left;
    });
    expect(bowls).toBeLessThan(rolls - 0.05);
  });

  it('speed bumps make loose cargo hop, straps keep it down', () => {
    const hop = [0, 3].map((tier) => {
      const s = setup(tier, gas, 14);
      s.run(20, { throttle: 0.45 }, () => s.sim.pos.x > -138);
      const off = s.peak.off;
      s.end();
      return off;
    });
    expect(hop[0]).toBeGreaterThan(0.05);
    expect(hop[1]).toBeLessThan(hop[0] * 0.5);
  });
});

describe('ropes', () => {
  it('are a fifth weaker than they were, which is not enough to lose anything over a kerb at walking pace', () => {
    const s = setup(0, gas, 0), y = terrainHeight(-306, 701);
    s.sim.teleport(-306, y, 701, Math.PI / 2);
    for (let t = 0; t < 4; t += STEP) s.run(STEP, { throttle: s.sim.speed < 3 ? 0.6 : 0 });
    expect(s.sim.pos.y - y).toBeGreaterThan(CURB_H * 0.8);
    expect(s.drops()).toBe(0);
    s.end();
  });

  it('go over a load once the last of it has landed, and let go at once of whatever leaves', () => {
    const s = setup(3, ['caixa', 'caixa'], 0), { bay } = s, tied = () => bay.tied.map((i) => i.id), [a, b] = bay.items;
    const [c, d] = [0, 0.3].map((delay, n) => bay.load('mala', s.sim.pos.clone(), n, false, delay));
    s.run(0.5, {});
    expect([c.state, d.state]).toEqual(['aboard', 'transit']);
    expect(tied()).toEqual([a.id, b.id]);
    s.run(0.5, {});
    expect(tied()).toEqual([a.id, b.id, c.id, d.id]);
    a.strain = 5;
    s.run(STEP * 2, {});
    expect(a.state).toBe('loose');
    expect(tied()).toEqual([b.id, c.id, d.id]);
    // Parked next to it, it is picked up and tied down again.
    s.run(2, {}, () => a.state === 'aboard');
    s.run(STEP * 2, {});
    expect(tied()).toContain(a.id);
    s.end();
  });
});

describe('cargo on the road', () => {
  /** Loses one item over the side at speed, then brakes. */
  const fall = (kind: CargoKind) => {
    const s = setup(1, [kind, kind], 13), [i] = s.bay.aboard, turns: THREE.Vector3[] = [];
    let from = new THREE.Vector3(), drops = 0;
    s.bay.events.on('roll', (e) => turns.push(e.pos));
    s.bay.events.on('drop', (e) => { drops++; from = e.pos; });
    i.off.set(0.1, 0, 0);
    i.strain = 5;
    s.run(STEP * 2, {});
    s.run(12, { brake: 1 }, () => !i.body || i.body.isSleeping());
    const way = Math.hypot(i.obj.position.x - from.x, i.obj.position.z - from.z), up = Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(i.obj.quaternion).y);
    return { s, i, way, up, turns, drops };
  };

  it.each(['galao', 'botijao'] as const)('a %s rolls away on its side, turning as fast as it goes, and waits where it stops', (kind) => {
    const { s, i, way, up, turns, drops } = fall(kind);
    expect(drops).toBe(1);
    // Braking next to it is not enough to catch it.
    expect(i.state).toBe('loose');
    expect(i.body!.isSleeping()).toBe(true);
    expect(way).toBeGreaterThan(15);
    expect(way).toBeLessThan(45);
    expect(up).toBeLessThan(0.25);
    // Half its girth for every half turn, less a hop or two: it does not skid.
    const rolled = ((turns.length - 1) * Math.PI * CARGO[kind].size[0]) / 2 / turns[0].distanceTo(turns.at(-1)!);
    expect(rolled).toBeGreaterThan(0.75);
    expect(rolled).toBeLessThan(1.1);
    const p = i.body!.translation();
    s.sim.teleport(p.x - 2, terrainHeight(p.x - 2, p.z), p.z, Math.PI / 2);
    s.run(1.2, {});
    expect(i.state).toBe('aboard');
    s.end();
  });

  it('anything else slides to a stop close by', () => {
    const { s, way, turns } = fall('engradado');
    expect(turns).toEqual([]);
    expect(way).toBeLessThan(15);
    s.end();
  });
});

describe('a house in the bed', () => {
  it.each(MOVES.flatMap((m) => m.loads).map((l) => [l.join(', '), l] as const))('%s: inside the rails, each thing square on top of another and never through it', (_, load) => {
    const bay = new CargoBay(phys, new THREE.Group(), new THREE.Group(), () => new THREE.Object3D());
    const boxes = load.map((kind, n) => {
      const { x, y, z } = bay.load(kind, new THREE.Vector3(), n).home, { size: [w, h, d], parts } = CARGO[kind];
      return { kind, x, y, z, w, h, d, tops: (parts?.map((p) => p[4]) ?? [h]).map((t) => y + t) };
    });
    boxes.forEach((b, n) => {
      expect(Math.abs(b.x) + b.w / 2, b.kind).toBeLessThan(MOTOCAR.bed.w / 2 + 0.01);
      expect(b.y + b.h, b.kind).toBeLessThan(2.3);
      const under = boxes.slice(0, n).filter((o) => Math.abs(b.x - o.x) < (b.w + o.w) / 2 - 0.02 && Math.abs(b.z - o.z) < (b.d + o.d) / 2 - 0.02);
      for (const o of under) expect(b.y, `${b.kind} on ${o.kind}`).toBeGreaterThan(Math.min(...o.tops) - 0.001);
      if (b.y) expect(under.some((o) => Math.abs(b.x - o.x) < o.w / 2 && Math.abs(b.z - o.z) < o.d / 2 && o.tops.some((t) => Math.abs(t - b.y) < 0.001)), `${b.kind} hangs in the air`).toBe(true);
    });
  });

  it('comes down a step when what it stood on is gone, all the way up', () => {
    const s = setup(3, ['colchao', 'colchao', 'colchao', 'geladeira'], 0), { bay } = s, [low, , , top] = bay.items, h = CARGO.colchao.size[1];
    expect(top.home.y).toBeCloseTo(3 * h);
    low.strain = 5;
    s.run(0.5, {});
    expect(low.state).toBe('loose');
    expect(top.home.y).toBeCloseTo(2 * h);
    // Handed over, the rest of the pile stands on its own.
    expect(bay.take(3).map((i) => i.rest).sort()).toEqual([0, h, 2 * h].map((y) => expect.closeTo(y)));
    s.end();
  });
});
