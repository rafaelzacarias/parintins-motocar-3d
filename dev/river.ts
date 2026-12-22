/** Bench for the riverfront landmarks. window.__go('name') draws a preset view, `?only=porto` builds the ground around one place only. */
import * as THREE from 'three';
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import { createRiverLandmarks } from '../src/world/landmarks/river';
import { deckHeight, terrainHeight } from '../src/world/terrain';
import { harness } from './harness';

type View = [p: number[], l: number[], o?: Record<string, number>];

const VIEWS: Record<string, View> = {
  avenue: [[5.5, 11.6, 222], [-1.5, 25, 150], { fov: 62 }],
  avenueNear: [[4, 11.5, 188], [-3, 24, 150], { fov: 74 }],
  air: [[62, 52, 214], [-2, 16, 142], { fov: 52 }],
  apse: [[-52, 26, 84], [-4, 18, 132], { fov: 58 }],
  fountain: [[8.5, 11.9, 177], [-2, 12.6, 160], { fov: 60 }],
  coreto: [[34, 11.8, 172], [48, 12.4, 160], { fov: 55 }],
  bed: [[-20.5, 11.3, 170], [-33, 10, 163], { fov: 58 }],
  statue: [[-39, 11.6, 170], [-48, 12.6, 160], { fov: 50 }],
  portal: [[6, 11.6, 170], [0, 17, 150], { fov: 60 }],
  tower: [[-34, 24, 176], [-16, 38, 147], { fov: 46 }],
  river: [[-60, 14, -150], [0, 22, 60], { fov: 48 }],
  cathedralNight: [[5.5, 11.6, 214], [-1.5, 25, 150], { fov: 62, night: 1, hour: 20 }],
  plazaNight: [[22, 12.4, 180], [-4, 17, 152], { fov: 66, night: 1, hour: 20 }],
  market: [[92, 9.6, 45], [84, 12, 14], { fov: 66 }],
  marketStalls: [[66, 9.2, 28.5], [56, 8.6, 18], { fov: 62 }],
  marketStallsE: [[101, 9.2, 28.5], [109, 8.8, 18], { fov: 62 }],
  marketInside: [[84, 9.4, 17], [80, 9.6, -2], { fov: 78 }],
  marketFish: [[64.2, 9.6, 14.6], [61, 8.4, 6], { fov: 68 }],
  marketAir: [[128, 27, 52], [84, 9, 4], { fov: 48 }],
  marketRiver: [[112, 9, -44], [84, 9, 0], { fov: 58 }],
  portRiver: [[-196, 9, -128], [-172, 6, -50], { fov: 58 }],
  portForecourt: [[-164, 9.6, 19], [-172, 8.6, -30], { fov: 66 }],
  portQuay: [[-184, 9.2, -29], [-168, 3.6, -72], { fov: 66 }],
  portAir: [[-104, 34, -118], [-170, 3, -34], { fov: 55 }],
  boat: [[-206, 4.6, -92], [-212, 4.2, -73], { fov: 58 }],
  boatBow: [[-236, 3.6, -88], [-222, 3.6, -72], { fov: 50 }],
  boatDock: [[-190, 3.1, -61.5], [-212, 4, -71], { fov: 62 }],
  hammocks: [[-146, 9.2, -5], [-149, 8.7, -14], { fov: 62 }],
  gangway: [[-170, 9.2, -22], [-170, 2, -64], { fov: 62 }],
  portNight: [[-196, 9, -128], [-172, 6, -50], { fov: 58, night: 1, hour: 20 }],
  portForecourtNight: [[-164, 9.6, 19], [-172, 8.6, -30], { fov: 66, night: 1, hour: 20 }],
  francesa: [[496.9, 4.5, 106.5], [495.6, 3.7, 140], { fov: 66 }],
  francesaArm: [[463, 5.6, 110.5], [512, 3.2, 101], { fov: 58 }],
  francesaMid: [[495.2, 4.3, 131], [498.8, 3.6, 152], { fov: 70 }],
  francesaWater: [[534, 4.4, 128], [500, 3.6, 142], { fov: 60 }],
  francesaAir: [[546, 34, 92], [494, 1, 146], { fov: 54 }],
  francesaSouth: [[496.4, 4.6, 167], [504, 3.8, 186], { fov: 66 }],
  francesaGarden: [[504, 4.2, 206], [516, 1.2, 195], { fov: 56 }],
  francesaNight: [[496.9, 4.5, 106.5], [495.6, 3.7, 140], { fov: 66, night: 1, hour: 20 }],
  francesaWaterNight: [[534, 4.4, 128], [500, 3.6, 142], { fov: 60, night: 1, hour: 20 }],
  marketNight: [[92, 9.6, 45], [84, 12, 14], { fov: 66, night: 1, hour: 20 }],
};

harness((h) => {
  const { layout, scene, params } = h;
  const areas: Record<string, [number, number, number, number]> = { catedral: [-100, 90, 100, 275], mercado: [20, -40, 150, 60], porto: [-270, -45, -70, 50], francesa: [415, 70, 560, 220] };
  const only = params.get('only');
  const col = new THREE.Color();
  for (const [id, [x0, z0, x1, z1]] of Object.entries(areas)) {
    if (only && only !== id) continue;
    const st = 2, nx = Math.round((x1 - x0) / st), nz = Math.round((z1 - z0) / st);
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.getAttribute('position');
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), q = layout.groundAt(x, z);
      p.setY(i, q.surface === 'wood' ? terrainHeight(x, z) : q.zone === 'yard' ? q.y - 0.14 : q.y);
      col.set(q.surface === 'wood' ? 0xb59a6a : q.zone === 'road' ? 0x5c5b5e : q.zone === 'sidewalk' ? 0xb9b2a4 : q.zone === 'yard' ? 0x9a8f78 : q.y < 0.6 ? 0x8a6a44 : q.y < 4 ? 0x9a7a4c : 0x6f8a3c);
      col.toArray(c, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    m.receiveShadow = true;
    scene.add(m);
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 1600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a6b78, roughness: 0.25, metalness: 0.1 }));
  scene.add(water);

  const t0 = performance.now();
  const river = createRiverLandmarks(layout, h.ctx.quality);
  const built = performance.now() - t0;
  h.add(river);

  const w = window as unknown as Record<string, unknown> & { __view(p: number[], l: number[], o?: object): { calls: number; tris: number } };
  w.__go = (name: string, over: object = {}) => {
    const [p, l, o] = VIEWS[name];
    const all = w.__view(p, l, { night: 0, hour: 10, ...o, ...over });
    return { name, ...all };
  };
  /** Cost of this module alone in a view, shadow pass included. */
  w.__cost = (name: string) => {
    const [p, l, o] = VIEWS[name];
    const opts = { night: 0, hour: 10, ...o };
    const a = w.__view(p, l, opts);
    river.group.visible = false;
    const b = w.__view(p, l, opts);
    river.group.visible = true;
    return { name, calls: a.calls - b.calls, tris: a.tris - b.tris };
  };
  w.__atlas = () => {
    river.group.traverse((q) => {
      const m = (q as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.name !== 'river-signs' || document.getElementById('atlas')) return;
      const c = m.map!.image as HTMLCanvasElement;
      c.id = 'atlas';
      c.style.cssText = 'position:fixed;left:0;top:0;width:100vh;height:100vh;background:#888';
      document.body.appendChild(c);
    });
  };
  w.__info = () => {
    let tris = 0, meshes = 0;
    river.group.traverse((q) => {
      const m = q as THREE.Mesh;
      if (!m.isMesh) return;
      meshes++;
      tris += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3;
    });
    return { built: Math.round(built), meshes, tris, colliders: river.colliders.length, deck: deckHeight(496, 140) };
  };
});
