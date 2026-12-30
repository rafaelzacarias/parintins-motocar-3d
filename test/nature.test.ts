import { beforeAll, describe, expect, it } from 'vitest';
import { STRIDE } from '../src/world/nature/foliageMaterial';
import { scatterFlora, type Flora } from '../src/world/nature/scatter';
import { KINDS, shapeOf } from '../src/world/nature/species';
import { Layout, lotCorners, pointInPoly } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';

describe('cartoon trees', () => {
  it.each(['mango0', 'mango1', 'mango2'] as const)('%s keeps its crown and colours whatever the distance', (name) => {
    const [near, ...rest] = ([0, 1, 2] as const).map((lod) => {
      const g = shapeOf(KINDS[name], lod), pos = g.getAttribute('position'), col = g.getAttribute('aCol');
      g.computeBoundingBox();
      const colours = new Set<string>();
      // Greens only: the farthest model leaves out branches and fruit.
      for (let i = 0; i < pos.count; i++) if (col.getY(i) > 3 * col.getX(i)) colours.add([col.getX(i), col.getY(i), col.getZ(i)].join());
      return { box: g.boundingBox!, colours, triangles: g.index!.count / 3 };
    });
    for (const far of rest) {
      expect(far.box.max.distanceTo(near.box.max)).toBeLessThan(0.35);
      expect(far.box.min.distanceTo(near.box.min)).toBeLessThan(0.35);
      expect(far.colours).toEqual(near.colours);
      expect(far.triangles).toBeLessThan(near.triangles / 2);
    }
  });
});

describe('plant scattering', () => {
  const layout = new Layout();
  let flora: Flora;
  let trees: { x: number; z: number; kind: string }[];

  beforeAll(() => {
    flora = scatterFlora(layout, 'high');
    const { data, kind } = flora.plants;
    trees = kind.map((k, i) => ({ x: data[i * STRIDE], z: data[i * STRIDE + 2], kind: k })).filter((t) => KINDS[t.kind as keyof typeof KINDS].role === 'tree');
  });

  it('keeps every trunk off the roads', () => {
    const onRoad = trees.filter((t) => {
      const n = layout.nearestEdge(t.x, t.z);
      const e = layout.edges[n.edge];
      return n.d < e.width / 2 && !(e.median && n.d < 1);
    });
    expect(onRoad).toEqual([]);
  });

  it('leaves drive-in places, the terminal and the bathing beach clear', () => {
    const inside = trees.filter((t) =>
      (t.x > -300 && t.x < -180 && t.z > 612 && t.z < 678) ||
      (t.x > 290 && t.x < 375 && t.z > 696 && t.z < 735) ||
      layout.places.some((p) => ['garage', 'gasDepot', 'fuel', 'food', 'ice'].includes(p.kind) &&
        pointInPoly(t.x, t.z, lotCorners({ x: p.x + Math.sin(p.heading) * (p.d / 2), z: p.z + Math.cos(p.heading) * (p.d / 2), heading: p.heading, width: p.w, depth: p.d }))));
    expect(inside).toEqual([]);
  });

  it('grows dry-land trees on dry land', () => {
    const drowned = trees.filter((t) => !/^(igapo|bush)/.test(t.kind) && terrainHeight(t.x, t.z) < 0);
    expect(drowned).toEqual([]);
  });

  it('is reproducible', () => {
    const again = scatterFlora(layout, 'high');
    expect(again.plants.n).toBe(flora.plants.n);
    expect(again.plants.data.slice(0, 4000 * STRIDE)).toEqual(flora.plants.data.slice(0, 4000 * STRIDE));
    expect(again.colliders.length).toBe(flora.colliders.length);
  });
});
