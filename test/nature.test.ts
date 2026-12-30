import { beforeAll, describe, expect, it } from 'vitest';
import { STRIDE } from '../src/world/nature/foliageMaterial';
import { scatterFlora, type Flora } from '../src/world/nature/scatter';
import { KINDS, KIND_NAMES, shapeOf } from '../src/world/nature/species';
import { Layout, lotCorners, pointInPoly } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';

describe('cartoon plants', () => {
  const kinds = KIND_NAMES.filter((k) => ['tree', 'under', 'water'].includes(KINDS[k].role));

  it.each(kinds)('%s keeps its shape and colours whatever the distance', (name) => {
    const lods = KINDS[name].role === 'tree' ? ([0, 1, 2] as const) : ([0, 1] as const);
    const [near, ...rest] = lods.map((lod) => {
      const g = shapeOf(KINDS[name], lod), pos = g.getAttribute('position'), col = g.getAttribute('aCol'), leaf = g.getAttribute('aFol');
      g.computeBoundingBox();
      const colours = new Set<string>();
      // Leaves only: the farthest model leaves out branches and fruit.
      for (let i = 0; i < pos.count; i++) if (leaf.getY(i) > 0.9) colours.add([col.getX(i), col.getY(i), col.getZ(i)].join());
      return { box: g.boundingBox!, colours, triangles: g.index!.count / 3 };
    });
    const slack = Math.max(0.35, 0.07 * near.box.max.distanceTo(near.box.min));
    for (const far of rest) {
      expect(far.box.max.distanceTo(near.box.max)).toBeLessThan(slack);
      expect(far.box.min.distanceTo(near.box.min)).toBeLessThan(slack);
      // Small leaves may go missing with the distance, but nothing changes its colour.
      expect([...far.colours].filter((c) => !near.colours.has(c))).toEqual([]);
      expect(far.triangles).toBeLessThan(near.triangles * 0.85);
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
