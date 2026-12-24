/**
 * Bench for src/world/streets: the real module plus cheap stand-ins for terrain, houses and trees.
 *   window.__cam('avenue' | 'baixa' | 'junction' | 'orla' | 'airstrip' | ..., { hour, night })
 */
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import * as THREE from 'three';
import { hash } from '../src/core/rng';
import { Batcher } from '../src/gfx/batcher';
import { Physics } from '../src/physics/physics';
import { CURB_H, lotCorners } from '../src/world/layout';
import { PropSystem } from '../src/world/props';
import { createStreets } from '../src/world/streets';
import { terrainHeight } from '../src/world/terrain';
import { harness } from './harness';

type V = [number, number, number];
const CAMS: Record<string, [V, V, number?]> = {
  avenue: [[3.6, 3.4, 318], [1.5, 2.2, 250], 62],
  avenueHigh: [[-26, 26, 300], [4, 0, 250], 55],
  art: [[-4.8, 2.6, 212], [-4.6, 0.2, 228], 60],
  medallion: [[0, 15, 282], [0, 0, 258], 55],
  baixa: [[-432, 3.0, 502], [-438, 1.2, 540], 62],
  dirt: [[-404, 2.4, 97], [-370, 0.6, 95], 62],
  junction: [[-196, 7.5, 400], [-170, 0.5, 424], 60],
  corner: [[-101, 2.6, 268], [-84, 1.4, 252], 62],
  orla: [[-60, 3.6, 13], [-10, 0.8, 9], 62],
  orlaRiver: [[-34, 5, -26], [2, 3.6, 6], 55],
  letters: [[-22, 2.6, 24], [-24, 1.6, 10], 58],
  airstrip: [[-425, 5, 690], [-370, 0, 690], 62],
  phoneRed: [[0, 0, 0], [0, 0, 0], 45],
  phoneBlue: [[0, 0, 0], [0, 0, 0], 45],
  curral: [[-318, 3.2, 338], [-360, 1.2, 336], 62],
  curralBlue: [[318, 3.2, 338], [360, 1.2, 339], 62],
  rural: [[-300, 3.4, 764], [-340, 0.8, 768], 62],
  bump: [[0, 0, 0], [0, 0, 0], 60],
  valeta: [[0, 0, 0], [0, 0, 0], 60],
};

harness(async (h) => {
  await Promise.all(['64px Bungee', "700 32px 'Baloo 2 Variable'"].map((f) => document.fonts.load(f, 'AÇÃO')));
  const L = h.layout;
  const t0 = performance.now();
  const s = createStreets(L, h.ctx.quality);
  const ms = performance.now() - t0;
  h.add(s);

  const phys = await Physics.create();
  phys.addGround(L);
  phys.addStatic(s.colliders);
  const props = new PropSystem(phys, s.props!);
  h.scene.add(props.group);
  h.onTick((c) => { phys.step(); props.update(c); });

  // Stand-ins, deliberately plain: only the streets are under review here.
  const b = new Batcher(192);
  const ground = new THREE.PlaneGeometry(1240, 980, 206, 163).rotateX(-Math.PI / 2).translate(-15, 0, 380);
  const p = ground.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const n = L.nearestEdge(x, z);
    const near = n.edge >= 0 && n.d < L.edges[n.edge].width / 2 + 6;
    p.setY(i, terrainHeight(x, z) - (near || L.blockAt(x, z) || (z < 45 && z > -40) ? 0.3 : 0.02));
  }
  ground.computeVertexNormals();
  const turf = new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ color: 0x5b7a35 }));
  turf.receiveShadow = true;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 900).rotateX(-Math.PI / 2).translate(0, 0, -440), new THREE.MeshStandardMaterial({ color: 0x6b4f30 }));
  h.scene.add(turf, water);
  for (const k of L.blocks) b.at(k.cx, 0, k.cz).poly(k.kind === 'park' ? 'grass' : 'dirt', k.inner.map(([x, z]) => [x - k.cx, z - k.cz]), (x, z) => terrainHeight(x + k.cx, z + k.cz) + CURB_H - 0.05);
  const paint = [0xe9b44c, 0xd9674a, 0x6fa8a0, 0xf0e2c4, 0x8fb8d8, 0xc85a6a, 0x9fbf6a, 0xe8d8b8];
  for (const l of L.lots) {
    if (l.kind === 'vacant') continue;
    const hh = l.kind === 'sobrado' ? 6.2 : 3.4;
    const r = (n: number) => hash(l.seed, n);
    b.at(l.x, terrainHeight(l.x, l.z) + CURB_H, l.z, l.heading);
    b.box('plaster', 0, 0, -l.depth / 2, l.width - 0.2, hh, l.depth, { color: paint[Math.floor(r(1) * 8)] });
    b.gable('roofTile', 0, hh, -l.depth / 2, l.width - 0.2, 1.4, l.depth, { end: 'plaster', endColor: 0xf0e2c4 });
    b.box('woodPainted', r(2) * 2 - 1, 0, 0.02, 1.0, 2.1, 0.08, { color: 0x5a3a24 }).box('windowDark', 2.2, 1, 0.02, 1.2, 1.1, 0.06, { color: Math.floor(r(3) * 0xffffff) });
  }
  for (const q of L.places) if (!['pitch', 'park', 'beach', 'francesa', 'airport', 'village'].includes(q.kind)) {
    const c = lotCorners({ x: q.x + (Math.sin(q.heading) * q.d) / 2, z: q.z + (Math.cos(q.heading) * q.d) / 2, heading: q.heading, width: q.w, depth: q.d });
    b.at(q.x, q.y, q.z).walls('plaster', c.map(([x, z]) => [x - q.x, z - q.z]), 0, q.kind === 'cathedral' ? 16 : q.kind === 'arena' ? 13 : 4.5, { color: 0xeadfc8 });
  }
  for (const t of L.trees) {
    const y = terrainHeight(t.x, t.z);
    b.at(t.x, y, t.z, t.seed);
    if (t.kind === 'palm' || t.kind === 'acai') {
      b.cyl('woodPlank', 0, 0, 0, 0.2, 0.13, 7 * t.scale, 7, { color: 0xb8a890 });
      for (let i = 0; i < 9; i++) { const a = i * 0.7; b.tube('matte', [0, 7 * t.scale, 0], [Math.cos(a) * 1.9, 7.3 * t.scale, Math.sin(a) * 1.9], 0.18, 4, { color: 0x3d7a33, r1: 0.16 }).tube('matte', [Math.cos(a) * 1.9, 7.3 * t.scale, Math.sin(a) * 1.9], [Math.cos(a) * 3.1, 6 * t.scale, Math.sin(a) * 3.1], 0.16, 4, { color: 0x3d7a33, r1: 0.02 }); }
    } else b.cyl('woodPlank', 0, 0, 0, 0.2, 0.12, 2.6 * t.scale, 7).sphere('matte', 0, 4 * t.scale, 0, 1.9 * t.scale, 1.5 * t.scale, 1.9 * t.scale, 9, { color: 0x3a7030 });
  }
  h.scene.add(b.build());

  const find = (tag: string, east: boolean) => {
    const c = s.colliders.filter((o) => o.tag === tag && o.kind !== 'mesh').find((o) => o.kind !== 'mesh' && (east ? o.pos[0] > 20 : o.pos[0] < -20));
    return c && c.kind !== 'mesh' ? c.pos : [0, 0, 0];
  };
  const w = window as unknown as Record<string, unknown> & { __view: (p: V, l: V, o?: object) => unknown; __cam: (n: string, o?: Record<string, number>) => unknown };
  const ground0 = (x: number, z: number) => terrainHeight(x, z);
  w.__cam = (name: string, o: Record<string, number> = {}) => {
    let [e, l, fov] = CAMS[name];
    if (name.startsWith('phone')) {
      const q = find('phone', name === 'phoneBlue');
      const hit = L.nearestEdge(q[0], q[2]);
      const dx = hit.x - q[0], dz = hit.z - q[2], k = Math.hypot(dx, dz);
      const y = ground0(q[0], q[2]);
      return w.__view([q[0] + (dx / k) * 2.6 + (dz / k) * 1.3, y + 2.0, q[2] + (dz / k) * 2.6 - (dx / k) * 1.3], [q[0], y + 1.75, q[2]], { fov, ...o });
    }
    if (name === 'bump') {
      const m = s.colliders.find((c) => c.tag === 'lombada')!;
      if (m.kind === 'mesh') { e = [m.verts[0], 0, m.verts[2]]; const hit = L.nearestEdge(e[0], e[2]); l = [hit.x, 0.2, hit.z]; e = [hit.x - hit.dx * 7 + hit.dz, 2.4, hit.z - hit.dz * 7 - hit.dx]; }
    }
    if (name === 'valeta') {
      // From inside the side street, a few metres back.
      const b = L.bumps.filter((q) => q.rise < 0)[o.i ?? 0], [fx, fz] = [Math.sin(b.heading), Math.cos(b.heading)];
      [e, l] = [[b.x + fx * 7 + fz * 1.5, 2.4, b.z + fz * 7 - fx * 1.5], [b.x - fx, 0, b.z - fz]];
    }
    return w.__view([e[0], ground0(e[0], e[2]) + e[1], e[2]], [l[0], ground0(l[0], l[2]) + l[1], l[2]], { fov, ...o });
  };
  /** Draw calls and triangles of the streets + props alone, with and without the shadow pass. */
  w.__cost = (...names: string[]) => Object.fromEntries(names.map((n) => {
    const others = h.scene.children.filter((o) => o !== s.group && o !== props.group && (o as THREE.Mesh).visible && !(o as THREE.Light).isLight);
    others.forEach((o) => (o.visible = false));
    const full = w.__cam(n);
    h.sun.castShadow = false;
    const flat = w.__cam(n);
    h.sun.castShadow = true;
    others.forEach((o) => (o.visible = true));
    return [n, { full, flat }];
  }));
  /** Close-up of the i-th collider carrying a tag, seen from its road side. */
  w.__near = (tag: string, i: number, dist: number, up: number, o: Record<string, number> = {}) => {
    const list = s.colliders.filter((c) => c.tag === tag);
    const c = list[i % list.length];
    const q = c.kind === 'mesh' ? [c.verts[0], 0, c.verts[2]] : c.pos;
    const hit = L.nearestEdge(q[0], q[2]);
    const dx = hit.x - q[0], dz = hit.z - q[2], k = Math.hypot(dx, dz) || 1;
    const y = ground0(q[0], q[2]);
    const a = o.turn ?? 0.5;
    const ex = (dx * Math.cos(a) - dz * Math.sin(a)) / k, ez = (dz * Math.cos(a) + dx * Math.sin(a)) / k;
    return w.__view([q[0] + ex * dist, y + up, q[2] + ez * dist], [q[0], y + (o.aim ?? 1), q[2]], { fov: 50, ...o });
  };
  w.__info = { ms, colliders: s.colliders.length, props: s.props!.length, lamps: s.lamps.length, ramps: s.ramps };
});
