import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Physics, STEP } from '../src/physics/physics';
import { CargoBay } from '../src/vehicle/cargobay';
import type { CargoKind } from '../src/vehicle/contracts';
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
  // Speed bumps (9 cm) and a kicker ramp on the airstrip.
  const y = terrainHeight(-150, 690);
  phys.addStatic([{ kind: 'mesh', surface: 'asphalt', verts: new Float32Array([-150, y, 684, -149.2, y + 0.09, 684, -148.4, y, 684, -150, y, 696, -149.2, y + 0.09, 696, -148.4, y, 696]), idx: new Uint32Array([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5]) }]);
});

function setup(tier: number, load: CargoKind[], speed: number) {
  const sim = new MotocarSim(phys, tuneFor({ ...STOCK, team: 'garantido', engine: 2, straps: tier, suspension: tier, tires: tier }));
  sim.teleport(-320, terrainHeight(-320, 690), 690, Math.PI / 2);
  const bed = new THREE.Group();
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
      bay.step(STEP, sim);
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
    ['gentle corner', 9, { steer: 0.35, throttle: 0.4 }, 1.4], ['hard corner', 14, { steer: 1, throttle: 1 }, 1.6], ['drift', 14, { steer: 1, throttle: 1, handbrake: true }, 1.5],
    ['long drift', 15, { steer: 1, throttle: 1, handbrake: true }, 3], ['full brake', 16, { brake: 1 }, 2],
  ] as [string, number, Partial<DriveInput>, number][])('%s', (name, v, input, secs) => {
    const out = [0, 1, 3].map((tier) => {
      const s = setup(tier, gas, v);
      s.run(secs, input);
      const r = `${s.drops()} drops, ${(s.bay.integrity * 100).toFixed(0)}%`;
      const n = s.drops();
      s.end();
      return { r, n };
    });
    // Old rope only survives calm driving; a steel cage survives everything.
    expect(out[0].n > 0, out[0].r).toBe(['hard corner', 'drift', 'long drift'].includes(name));
    expect(out[1].n).toBeLessThanOrEqual(out[0].n);
    expect(out[2].n, out[2].r).toBe(0);
  });

  it('open bowls slosh in corners that sealed food shrugs off', () => {
    const [bowls, rolls] = (['tacaca', 'caboquinho'] as const).map((kind) => {
      const s = setup(0, [kind], 13);
      s.run(1.5, { steer: 1, throttle: 0.6 });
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
