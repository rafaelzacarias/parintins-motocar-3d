import { describe, expect, it } from 'vitest';
import { Physics } from '../src/physics/physics';
import { Layout } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';

describe('physics ground', () => {
  it('matches the analytic terrain and raises sidewalks', async () => {
    const L = new Layout();
    const p = await Physics.create();
    p.addGround(L);
    p.step();
    let worst = 0;
    for (const e of L.edges) {
      const [x, z] = e.pts[Math.floor(e.pts.length / 2)];
      const hit = p.raycast(x, 40, z, 0, -1, 0, 80)!;
      worst = Math.max(worst, Math.abs(hit.y - terrainHeight(x, z)));
    }
    expect(worst).toBeLessThan(0.12);
    const lot = L.lots.find((l) => l.kind === 'house')!;
    const sx = lot.x + Math.sin(lot.heading) * 1.3, sz = lot.z + Math.cos(lot.heading) * 1.3;
    expect(p.raycast(sx, 40, sz, 0, -1, 0, 80)!.y - terrainHeight(sx, sz)).toBeGreaterThan(0.08);
  });
});
