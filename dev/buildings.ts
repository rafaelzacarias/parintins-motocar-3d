/** Bench for the city buildings: every block on simple streets. `__preset(name)` frames the usual views, `__lot(id)` one facade. */
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import * as THREE from 'three';
import { Batcher } from '../src/gfx/batcher';
import { createBuildings } from '../src/world/buildings';
import { CURB_H } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';
import { harness } from './harness';

type View = (p: number[], l: number[], q?: Record<string, number>) => unknown;

harness(async (h) => {
  await Promise.all(['48px Bungee', '800 48px "Baloo 2 Variable"'].map((f) => document.fonts.load(f, 'AÇÃO')));
  const { layout } = h;
  const b = new Batcher(256);
  const g = new THREE.PlaneGeometry(1000, 640, 200, 128).rotateX(-Math.PI / 2).translate(0, 0, 300);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, terrainHeight(p.getX(i), p.getZ(i)) - 0.02);
  g.computeVertexNormals();
  b.at(0, 0, 0).add('asphalt', g, undefined, { uvScale: 1000 });
  for (const k of layout.blocks) {
    const y = (x: number, z: number) => terrainHeight(x, z) + CURB_H;
    b.at(0, 0, 0).poly('sidewalk', k.curb, y, { holes: [k.inner] }).walls('curb', k.curb, (x, z) => terrainHeight(x, z) - 0.2, y);
  }
  h.scene.add(b.build({ cast: false }));

  const t0 = performance.now();
  const city = createBuildings(layout, h.ctx.quality);
  const ms = performance.now() - t0;
  h.add(city);

  const w = window as unknown as Record<string, unknown>;
  const view = (...a: Parameters<View>) => (w.__view as View)(...a);
  const at = (x: number, z: number, up: number) => [x, terrainHeight(x, z) + up, z];
  const presets: Record<string, [number[], number[], Record<string, number>]> = {
    red: [at(-340, 337, 1.8), at(-290, 335, 2.6), {}],
    red2: [at(-172, 232, 1.8), at(-176, 200, 3), {}],
    blue: [at(272, 337, 1.8), at(322, 336.5, 2.6), {}],
    blue2: [at(440, 236, 1.8), at(441, 200, 3), {}],
    centre: [at(-80, 261, 1.8), at(-40, 262, 3.2), {}],
    centre2: [at(96, 182, 1.8), at(140, 184, 3.2), {}],
    aerial: [at(-330, 440, 62), at(-250, 330, 0), { shadow: 120 }],
    aerial2: [at(60, 330, 48), at(130, 240, 0), { shadow: 110 }],
  };
  w.__preset = (name: string, q: Record<string, number> = {}) => { const v = presets[name]; return view(v[0], v[1], { hour: 10, night: 0, ...v[2], ...q }); };
  w.__lot = (id: number, dist = 9, side = 0, up = 1.9, q: Record<string, number> = {}) => {
    const l = layout.lots[id], s = Math.sin(l.heading), c = Math.cos(l.heading), y = terrainHeight(l.x, l.z);
    return view([l.x + s * dist + c * side, y + up, l.z + c * dist - s * side], [l.x, y + 2.7, l.z], { hour: 10, night: 0, ...q });
  };
  w.__info = { ms: Math.round(ms), colliders: city.colliders.length };
}, {});
