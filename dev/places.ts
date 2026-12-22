/**
 * Bench for the city landmarks: /dev/places.html?place=oficina[,gelo,...|all][&col=1][&r=70]
 *   window.__at([x,y,z], [x,y,z], opts, id)  camera in a place's own frame (+z towards the street)
 *   window.__hero(opts)                      the garage upgrade camera, with a stand-in for the motocar
 */
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import * as THREE from 'three';
import type { ColliderSpec } from '../src/core/contracts';
import { Batcher } from '../src/gfx/batcher';
import { createCityLandmarks } from '../src/world/landmarks/city';
import { CURB_H, type Layout, lotCorners, pointInPoly } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';
import { harness } from './harness';

/** Rough streets, pavements and neighbours: just enough context to judge a place. */
function surroundings(L: Layout, cx: number, cz: number, R: number): THREE.Group {
  const b = new Batcher(0);
  const holes = L.places.filter((p) => Math.hypot(p.x - cx, p.z - cz) < R + 60).map((p) => ({
    y: p.y,
    poly: lotCorners({ x: p.x + Math.sin(p.heading) * (p.d / 2), z: p.z + Math.cos(p.heading) * (p.d / 2), heading: p.heading, width: p.w, depth: p.d }),
  }));
  const h = (x: number, z: number) => {
    const t = terrainHeight(x, z);
    const o = holes.find((q) => pointInPoly(x, z, q.poly));
    return o ? Math.min(t, o.y - 0.05) : t;
  };
  const step = 3;
  for (let x = cx - R; x < cx + R; x += step) for (let z = cz - R; z < cz + R; z += step) {
    const g = L.groundAt(x + step / 2, z + step / 2);
    const m = g.zone === 'road' ? (g.surface === 'dirt' ? 'dirt' : 'asphalt') : g.surface === 'sand' || g.surface === 'water' ? 'sand' : 'grass';
    b.quad(m, [x, h(x, z + step), z + step], [x + step, h(x + step, z + step), z + step], [x + step, h(x + step, z), z], [x, h(x, z), z]);
  }
  for (const k of L.blocks) {
    if (Math.hypot(k.cx - cx, k.cz - cz) > R + 60) continue;
    const top = (x: number, z: number) => terrainHeight(x, z) + CURB_H;
    b.poly('sidewalk', k.curb, top, { holes: [k.inner] });
    b.walls('curb', k.curb, (x, z) => terrainHeight(x, z) - 0.1, top);
  }
  const tones = [0xe8c07a, 0x8fc7b8, 0xe89a86, 0xd9d2c0, 0x9ab6d9, 0xc9d98a];
  for (const l of L.lots) {
    if (l.kind === 'vacant' || Math.hypot(l.x - cx, l.z - cz) > R) continue;
    const y = terrainHeight(l.x, l.z);
    b.at(l.x, y, l.z, l.heading).box('plaster', 0, -0.6, -l.depth / 2 - 0.4, l.width - 0.6, 4.6, l.depth - 1, { color: tones[l.id % 6] });
    b.gable('roofTile', 0, 4, -l.depth / 2 - 0.4, l.width - 0.6, 1.5, l.depth - 1, { end: 'plaster', endColor: tones[l.id % 6] });
  }
  return b.build();
}

function wireframe(specs: ColliderSpec[]): THREE.Group {
  const g = new THREE.Group();
  const line = new THREE.LineBasicMaterial({ color: 0xff00ff });
  for (const c of specs) {
    let geo: THREE.BufferGeometry;
    if (c.kind === 'box') geo = new THREE.BoxGeometry(c.half[0] * 2, c.half[1] * 2, c.half[2] * 2);
    else if (c.kind === 'cyl') geo = new THREE.CylinderGeometry(c.r, c.r, c.halfH * 2, 10);
    else {
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(c.verts, 3));
      geo.setIndex(new THREE.BufferAttribute(c.idx, 1));
    }
    const m = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), line);
    if (c.kind !== 'mesh') m.position.set(...c.pos);
    if (c.kind === 'box') m.rotation.y = c.rotY ?? 0;
    g.add(m);
  }
  return g;
}

harness(async (h) => {
  await Promise.all([document.fonts.load('40px Bungee', 'ÇÃ'), document.fonts.load('700 40px "Baloo 2 Variable"', 'çã')]);
  const wanted = h.params.get('place') ?? 'oficina';
  const only = wanted === 'all' ? undefined : wanted.split(',');
  const t0 = performance.now();
  const city = createCityLandmarks(h.layout, h.ctx.quality, only);
  const ms = Math.round(performance.now() - t0);
  h.add(city);
  const ids = city.group.children.map((g) => g.name);
  for (const id of ids) {
    const p = h.layout.place(id);
    h.scene.add(surroundings(h.layout, p.x, p.z, Number(h.params.get('r') ?? 60)));
  }
  if (h.params.get('col')) h.scene.add(wireframe(city.colliders));

  const w = window as unknown as Record<string, unknown>;
  const view = (a: number[], b: number[], o: object) => (w.__view as (a: number[], b: number[], o: object) => object)(a, b, o);
  const cost = (id: string) => {
    let calls = 0, tris = 0;
    h.scene.getObjectByName(id)!.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      calls++;
      tris += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3;
    });
    return { place: id, own: calls, ownTris: Math.round(tris), ms };
  };
  w.__at = (a: number[], b: number[], o: object = {}, id = ids[0]) => {
    const p = h.layout.place(id), c = Math.cos(p.heading), s = Math.sin(p.heading);
    const world = (q: number[]) => [p.x + q[0] * c + q[2] * s, p.y + q[1], p.z - q[0] * s + q[2] * c];
    return { ...view(world(a), world(b), o), ...cost(id) };
  };

  if (ids.includes('oficina')) {
    const { spot, camera } = city.garage;
    const b = new Batcher(0);
    b.at(spot.x, spot.y, spot.z, spot.heading);
    b.box('carPaint', 0, 0.62, -0.86, 1.4, 0.4, 1.7, { color: 0xd7141a, bottom: true });
    b.box('carPaint', 0, 0.62, 0.4, 0.34, 0.36, 0.9, { color: 0xffc21c, bottom: true });
    for (const [x, z] of [[0, 1.12], [0.62, -0.93], [-0.62, -0.93]]) b.push(x - 0.06, 0.29, z, 0, 0, -Math.PI / 2).cyl('rubber', 0, 0, 0, 0.29, 0.29, 0.12, 16, { bottomCap: true }).pop();
    b.tube('metal', [0, 0.3, 1.12], [0, 1.1, 0.75], 0.035).tube('metal', [-0.36, 1.12, 0.7], [0.36, 1.12, 0.7], 0.02);
    const dummy = b.build();
    dummy.visible = false;
    h.scene.add(dummy);
    w.__hero = (o: object = {}) => {
      dummy.visible = true;
      return { ...view(camera.pos, camera.look, o), ...cost('oficina') };
    };
  }
});
