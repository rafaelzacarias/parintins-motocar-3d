/**
 * Bench for the cargo props: four shelves with every item, a bed-sized tray of canisters and the road "ghosts".
 *
 *   ?only=botijao,mala     build just those kinds       ?seed=1   variant       ?bed=0   skip the tray and ghosts
 *   __item(kind, azimuth, height, distance, view)       isolated close-up; azimuth 0 = front, 180 = the driver's view
 *   __bed(azimuth, height, distance, view)              the loaded tray
 *   __load(kinds, azimuth, height, distance, view)      the tray with these, stacked the way the motocar would
 *   __shelf(row, view)                                  one shelf, or all of them for row -1
 *   __stats                                             size / triangles / build time per kind
 */
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import * as THREE from 'three';
import { createCargo, createGhost, updateCargo } from '../src/vehicle/cargo';
import { CargoBay } from '../src/vehicle/cargobay';
import { CARGO, type CargoKind } from '../src/vehicle/contracts';
import { MOTOCAR } from '../src/vehicle/spec';
import { harness } from './harness';

type View = (p: number[], l: number[], q: object) => unknown;

const ROWS: CargoKind[][] = [
  ['botijao', 'galao', 'engradado', 'caixaPeixe', 'pirarucu', 'acai', 'gelo', 'caixa', 'farinha', 'frutas', 'remedio', 'mala'],
  ['pacova', 'tacaca', 'piracui', 'bodo', 'flau', 'caboquinho', 'verdura', 'castanha'],
  ['geladeira', 'sofa', 'tv', 'colchao', 'fogao', 'cama', 'arCondicionado', 'ventilador', 'rede', 'tamborBatucada', 'tamborMarujada', 'caixaSom'],
  ['alegoriaOnca', 'alegoriaArara', 'alegoriaCobra', 'boiGarantido', 'boiCaprichoso'],
];
const SHELF = [{ y: 0.6, z: 3.2, gap: 0.24 }, { y: 0.3, z: 5.6, gap: 0.3 }, { y: 0.3, z: 0.6, gap: 0.4 }, { y: 0, z: -2.6, gap: 0.6 }];
const TRAY = new THREE.Vector3(0, 0.66, 8);

harness(async (h) => {
  await Promise.all([document.fonts.load('40px Bungee', 'GÁSÇÃO'), document.fonts.load('800 40px "Baloo 2 Variable"', 'gásção')]);
  const only = h.params.get('only')?.split(',');
  const seed = Number(h.params.get('seed') ?? 0);
  const items = new Map<string, THREE.Object3D>();
  const extras = new THREE.Group(), canisters = new THREE.Group(), load = new THREE.Group();
  extras.add(canisters, load);
  const stats: Record<string, string> = {};
  const box = new THREE.Box3(), size = new THREE.Vector3();
  const board = new THREE.MeshStandardMaterial({ color: 0x9a7650 });
  const slab = (w: number, y: number, d: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, y, d), board);
    m.position.set(0, y / 2, z);
    m.castShadow = m.receiveShadow = true;
    h.scene.add(m);
  };

  ROWS.forEach((row, r) => {
    const { y, z, gap } = SHELF[r], kinds = only ? row.filter((k) => only.includes(k)) : row;
    if (!kinds.length) return;
    const width = kinds.reduce((a, k) => a + CARGO[k].size[0] + gap, -gap);
    let x = -width / 2;
    for (const k of kinds) {
      const t0 = performance.now(), o = createCargo(k, seed), ms = performance.now() - t0;
      o.position.set(x + CARGO[k].size[0] / 2, y, z);
      x += CARGO[k].size[0] + gap;
      h.scene.add(o);
      items.set(k, o);
      box.setFromObject(o).getSize(size);
      let tris = 0, cast = 0;
      o.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return;
        tris += m.geometry.index.count / 3;
        cast += m.geometry.userData.shadowCount / 3;
      });
      stats[k] = `${size.toArray().map((n) => n.toFixed(2)).join(' x ')} | ${tris} tris, ${cast} cast | ${ms.toFixed(0)} ms`;
    }
    if (y) slab(width + 0.5, y, 2.3, z);
  });

  if (h.params.get('bed') !== '0') {
    const { w, l, railH } = MOTOCAR.bed;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, l), board);
    floor.position.y = -0.025;
    floor.receiveShadow = floor.castShadow = true;
    extras.add(floor);
    for (const [x, z, a, b] of [[w / 2, 0, 0.03, l], [-w / 2, 0, 0.03, l], [0, l / 2, w, 0.03]]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(a, 0.05, b), new THREE.MeshStandardMaterial({ color: 0xb02a20 }));
      rail.position.set(x, railH, z);
      rail.castShadow = true;
      extras.add(rail);
    }
    for (let i = 0; i < 9; i++) {
      const o = createCargo('botijao', i);
      o.position.set(((i % 3) - 1) * 0.41, 0, (Math.floor(i / 3) - 1) * 0.46);
      o.rotation.y = i * 0.7;
      canisters.add(o);
    }
    (['botijao', 'caixaPeixe', 'mala'] as const).forEach((k, i) => {
      const o = createGhost(k);
      o.position.set(1.15 + i * 0.12, -TRAY.y, 0.75 - i * 0.75);
      o.rotation.y = 0.4 * i;
      canisters.add(o);
    });
    extras.position.copy(TRAY);
    h.scene.add(extras);
  }
  h.onTick((c) => { for (const o of items.values()) if (o.visible) updateCargo(o, c.dt, c.time, c.night); });

  const w = window as unknown as Record<string, unknown>;
  const view: View = (p, l, q) => (w.__view as View)(p, l, { night: 0, hour: 10, rain: 0, ...q });
  const show = (f: (k: string) => boolean, tray: boolean) => {
    for (const [k, o] of items) o.visible = f(k);
    extras.visible = tray;
  };
  const orbit = (c: number[], az: number, up: number, R: number, q: object) => {
    const a = (az * Math.PI) / 180;
    return view([c[0] + Math.sin(a) * R, c[1] + R * up, c[2] + Math.cos(a) * R], c, { fov: 40, shadow: 3, ...q });
  };
  w.__stats = stats;
  w.__item = (k: CargoKind, az = 25, up = 0.3, dist = 1.5, q: object = {}) => {
    show((n) => n === k, false);
    const o = items.get(k)!, s = CARGO[k].size;
    return orbit([o.position.x, o.position.y + s[1] * 0.5, o.position.z], az, up, Math.max(...s) * dist, q);
  };
  w.__load = (kinds: CargoKind[], az = 150, up = 0.45, dist = 4, q: object = {}) => {
    show(() => false, true);
    canisters.visible = false;
    load.clear();
    // Packing is plain arithmetic: nothing here ever steps the physics.
    const bay = new CargoBay(null as never, load, load, createCargo);
    kinds.forEach((k, i) => {
      const it = bay.load(k, TRAY, seed + i);
      it.obj.position.copy(it.home);
    });
    orbit([TRAY.x, TRAY.y + 0.6, TRAY.z], az, up, dist, q);
    return bay.items.map((i) => `${i.kind} ${i.home.toArray().map((n) => n.toFixed(2)).join(' ')}`);
  };
  w.__bed = (az = 150, up = 0.7, dist = 2.6, q: object = {}) => {
    show(() => false, true);
    canisters.visible = true;
    load.clear();
    return orbit([TRAY.x + 0.25, TRAY.y + 0.1, TRAY.z], az, up, dist, q);
  };
  w.__shelf = (r = -1, q: object = {}) => {
    show((k) => r < 0 || ROWS[r].includes(k as CargoKind), false);
    if (r < 0) return view([0, 4.6, 10.4], [0, 0.55, 0.6], { fov: 42, shadow: 7, ...q });
    return view([0, SHELF[r].y + [1.7, 1.5, 1.9, 1.9][r], SHELF[r].z + [6.4, 3.9, 6.8, 9.2][r]], [0, SHELF[r].y + [0.2, 0.15, 0.55, 0.8][r], SHELF[r].z], { fov: 40, shadow: 6, ...q });
  };
}, { ground: true });
