/** Bench for the arena, the currais and the float warehouses. ?m=arena|currais|all, &crowd=1 adds stand-in spectators. */
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import * as THREE from 'three';
import type { CrowdPoint } from '../src/core/contracts';
import { hash } from '../src/core/rng';
import { Batcher } from '../src/gfx/batcher';
import { createArena, createCurrais } from '../src/world/arena';
import { CURB_H } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';
import { harness, type Harness } from './harness';

function streets(h: Harness, ids: string[]) {
  const b = new Batcher(0);
  for (const id of ids) {
    const blk = h.layout.blocks.find((k) => k.placeId === id)!;
    const y = (x: number, z: number) => terrainHeight(x, z) + CURB_H;
    b.poly('sidewalk', blk.curb, y, { holes: [blk.inner] });
    b.walls('curb', blk.curb, (x, z) => y(x, z) - 0.4, y);
  }
  for (const id of ids) {
    const p = h.layout.place(id);
    b.box('asphalt', p.x, p.y - 1.06, p.z, 170, 1, 170);
  }
  h.scene.add(b.build({ cast: false }));
}

function spectators(h: Harness, pts: CrowdPoint[]) {
  const g = new THREE.CapsuleGeometry(0.2, 0.55, 1, 5).translate(0, 0.62, 0);
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ emissive: 0x222222 }), pts.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  pts.forEach((p, i) => {
    mesh.setMatrixAt(i, m.makeRotationY(p.heading).setPosition(p.x, p.y, p.z));
    const r = hash(i);
    c.set(r < 0.7 ? (p.team === 'garantido' ? 0xd7141a : 0x1550c8) : r < 0.88 ? 0xf6efe0 : 0xc98d62);
    mesh.setColorAt(i, c);
  });
  h.scene.add(mesh);
}

harness(async (h) => {
  await Promise.all([document.fonts.load('20px Bungee'), document.fonts.load('20px "Baloo 2 Variable"')]);
  const w = window as unknown as Record<string, unknown>;
  const t0 = performance.now();
  const m = h.params.get('m') ?? 'arena';
  if (m !== 'currais') {
    const a = createArena(h.layout, h.ctx.quality);
    streets(h, ['bumbodromo']);
    h.add(a);
    if (h.params.has('crowd')) spectators(h, a.crowd);
    w.__show = (v: number) => a.setShow(v);
    w.__arena = a;
  }
  if (m !== 'arena') {
    const c = createCurrais(h.layout, h.ctx.quality);
    streets(h, ['curral_garantido', 'curral_caprichoso', 'galpao_garantido', 'galpao_caprichoso']);
    h.add(c);
    if (h.params.has('crowd')) for (const g of c.gatherings) spectators(h, g.points);
  }
  w.__info = { ms: Math.round(performance.now() - t0) };
});
