import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPeople } from '../src/actors/people';
import { createParked } from '../src/actors/traffic';
import type { FrameCtx } from '../src/core/contracts';
import { createFx } from '../src/fx';
import { Batcher } from '../src/gfx/batcher';
import { flatColor } from '../src/gfx/materials';
import { createCargo } from '../src/vehicle/cargo';
import { createMotocar } from '../src/vehicle/model';
import { STOCK } from '../src/vehicle/tune';
import { createArena, createCurrais } from '../src/world/arena';
import { ARENA_ADS, artAtlas, artUv } from '../src/world/arena/art';
import { LOWER } from '../src/world/arena/plan';
import { createBuildings } from '../src/world/buildings';
import { createCityLandmarks } from '../src/world/landmarks/city';
import { createRiverLandmarks } from '../src/world/landmarks/river';
import { Layout } from '../src/world/layout';
import { createFauna, createTerrain, createVegetation } from '../src/world/nature';
import { createStreets } from '../src/world/streets';
import { installFakeDom } from './fakeDom';

installFakeDom();

/** Runs a material's shader patch the way the renderer would; returns the hooks it looked for in vain. */
function missedHooks(m: THREE.Material): string[] {
  const { vertexShader, fragmentShader } = THREE.ShaderLib[m.type === 'MeshDepthMaterial' ? 'depth' : m.type === 'MeshBasicMaterial' ? 'basic' : 'physical'];
  const missed: string[] = [], text = String.prototype as { replace(find: string, to: string): string }, { replace } = text;
  text.replace = function (this: string, find, to) {
    if (String(find).startsWith('#include') && !this.includes(find)) missed.push(`${m.name || m.type}: ${find}`);
    return replace.call(this, find, to);
  };
  try {
    m.onBeforeCompile({ uniforms: {}, vertexShader, fragmentShader } as never, null as never);
  } finally {
    text.replace = replace;
  }
  return missed;
}

describe('materials', () => {
  it('keeps every floor, entrance and concourse ad on its own side of the Bumbódromo', () => {
    const arena = createArena(new Layout(), 'low');
    const seen = { garantido: new Set<string>(), caprichoso: new Set<string>() };
    arena.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.material.map !== artAtlas()) return;
      const { position, uv } = o.geometry.attributes;
      // Each sign is a quad. The sponsor rows sit on the low wall and the upper snack counters.
      for (let i = 0; i + 3 < position.count; i += 4) {
        const y = (position.getY(i) + position.getY(i + 2)) / 2;
        if (Math.abs(y - 1.52) > 0.01 && Math.abs(y - (LOWER.top + 0.52)) > 0.01) continue;
        const team = position.getX(i) < 0 ? 'garantido' : 'caprichoso';
        const tile = Object.values(ARENA_ADS[team]).find((name) => {
          const [u, v] = artUv(name);
          return Math.hypot(uv.getX(i) - u, uv.getY(i) - v) < 1e-5;
        });
        expect(tile, `${team} at z=${position.getZ(i)}`).toBeDefined();
        seen[team].add(tile!);
      }
    });
    for (const team of ['garantido', 'caprichoso'] as const) {
      expect(seen[team]).toEqual(new Set(Object.values(ARENA_ADS[team])));
    }
  });

  // replace() ignores a hook that is not there, so a patch written for another shader fails without a word.
  it('every shader patch of the world finds its place in the toon shader', () => {
    const layout = new Layout(), world = new THREE.Group(), q = 'medium';
    const arena = createArena(layout, q), currais = createCurrais(layout, q), people = createPeople(q);
    people.addCrowd(arena.crowd, { seated: true });
    for (const g of currais.gatherings) people.addCrowd(g.points, { near: true });
    const parts = [createStreets, createBuildings, createRiverLandmarks, createCityLandmarks, createTerrain, createVegetation, createFauna].map((make) => make(layout, q));
    world.add(
      ...[...parts, arena, currais, createParked(layout), people, createFx(q)].map((m) => m.group),
      createMotocar({ ...STOCK, team: 'garantido' }).root, createCargo('botijao', 1), createCargo('alegoriaCobra', 1),
    );
    const patched = new Set<THREE.Material>();
    world.traverse((o) => {
      for (const m of [(o as THREE.Mesh).material, o.customDepthMaterial].flat()) if (m && Object.hasOwn(m, 'onBeforeCompile')) patched.add(m);
    });
    expect(patched.size).toBeGreaterThan(40);
    expect([...patched].flatMap(missedHooks)).toEqual([]);
  }, 60_000);
});

describe('markers', () => {
  const still = new THREE.Vector3(), camera = new THREE.PerspectiveCamera();
  const at = (i: number): FrameCtx => ({ time: i / 60, dt: 1 / 60, camera, player: still, playerVel: still, hour: 12, night: 0, rain: 0, wind: 0, festival: 0, quality: 'low' });

  it('the sign over something that rolls keeps up with it instead of popping in again, on level ground too', () => {
    const fx = createFx('low');
    let x = 0;
    for (let i = 0; i < 90; i++) {
      fx.setMarker('loose', { x: (x += 0.12), y: 5, z: 690, radius: 2.4, color: 0xff5a3c, icon: 'drop' });
      fx.update(at(i));
    }
    const { i0: place, i2: size } = (fx.group.getObjectByName('fx-zones') as THREE.Mesh).geometry.attributes;
    expect(place.getX(0)).toBeCloseTo(x);
    expect(size.getX(0)).toBeCloseTo(1);
  });

  it('the signs can be put away, but what stands in the street stays there', () => {
    const fx = createFx('low'), names = ['fx-zones', 'fx-badges', 'fx-gates', 'fx-plumes'];
    (['gas', 'flag', 'feather'] as const).forEach((icon, i) => fx.setMarker(icon, { x: i * 20, y: 5, z: 690, radius: 4, color: 0xffd23c, icon }));
    const seen = (signs: boolean) => { fx.signs = signs; fx.update(at(30)); return names.filter((n) => fx.group.getObjectByName(n)!.visible); };
    expect(seen(true)).toEqual(names);
    expect(seen(false)).toEqual(['fx-gates', 'fx-plumes']);
    expect(seen(true)).toEqual(names);
  });
});

describe('Batcher', () => {
  const at = (m: THREE.Object3D, name: string) => m.children.filter((c) => c.name.endsWith(`|${name}`)) as THREE.Mesh[];

  it('draws everything that differs only in colour with one mesh per chunk', () => {
    const b = new Batcher(100);
    b.at(10, 0, 10).box('plaster', 0, 0, 0, 1, 1, 1, { color: 0xff8040 }).box('zinc', 2, 0, 0, 1, 1, 1).box('windowDark', 4, 0, 0, 1, 1, 1);
    b.at(150, 0, 10).box('brick', 0, 0, 0, 1, 1, 1);
    const group = b.build();
    const [first, second] = at(group, 'flat');
    expect(group.children.length).toBe(3);
    expect(at(group, 'windowDark')[0].geometry.hasAttribute('uv')).toBe(true);
    expect(first.geometry.hasAttribute('uv')).toBe(false);

    // The colour of the surface ends up in the vertices, times the tint; the second box indexes its own corners.
    const { color, position } = first.geometry.attributes, tint = new THREE.Color(0xff8040), plaster = flatColor('plaster')!, zinc = flatColor('zinc')!;
    expect(color.getY(0)).toBeCloseTo(tint.g * plaster[1], 3);
    expect(color.getY(color.count - 1)).toBeCloseTo(zinc[1], 3);
    const index = first.geometry.index!;
    expect(position.getX(index.getX(index.count - 1))).toBeGreaterThan(11);
    expect(second.geometry.attributes.position.getX(0)).toBeGreaterThan(149);
  });

  it('keeps surfaces without a shadow out of the shadow pass', () => {
    const b = new Batcher(0).box('plaster', 0, 0, 0, 1, 1, 1).box('matte', 0, 0, 0, 1, 1, 1);
    expect(at(b.build({ cast: (m) => m !== 'matte' }), 'flat').map((m) => m.castShadow)).toEqual([true, false]);
  });
});
