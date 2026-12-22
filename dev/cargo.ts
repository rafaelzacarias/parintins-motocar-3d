/**
 * Bench for the cargo props. Query parameters:
 *   ?only=botijao,mala   build just those kinds (shelf rows are kept)
 *   ?bed=1               adds the bed-sized platform with canisters and the ghosts
 */
import '@fontsource/bungee';
import '@fontsource-variable/baloo-2';
import * as THREE from 'three';
import { CARGO, type CargoKind } from '../src/vehicle/contracts';
import { createCargo, updateCargo } from '../src/vehicle/cargo';
import { harness } from './harness';

const ROWS: CargoKind[][] = [
  ['botijao', 'galao', 'caixaPeixe', 'pirarucu', 'acai', 'gelo', 'caixa', 'farinha', 'frutas', 'remedio', 'mala'],
  ['geladeira', 'sofa', 'tv', 'colchao', 'fogao', 'tambor', 'caixaSom'],
  ['alegoriaOnca', 'alegoriaArara', 'alegoriaCobra', 'boiGarantido', 'boiCaprichoso'],
];

harness(async (h) => {
  await Promise.all([document.fonts.load('40px Bungee', 'GÁSÇÃO'), document.fonts.load('800 40px "Baloo 2 Variable"', 'gásção')]);
  const only = h.params.get('only')?.split(',');
  const seed = Number(h.params.get('seed') ?? 0);
  const items: THREE.Object3D[] = [];
  const at: Record<string, [number, number, number]> = {};
  const stats: Record<string, unknown> = {};
  const box = new THREE.Box3(), size = new THREE.Vector3();
  const shelf = new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.85 });
  ROWS.forEach((row, r) => {
    const gap = [0.32, 0.5, 0.9][r];
    const kinds = only ? row.filter((k) => only.includes(k)) : row;
    const width = kinds.reduce((a, k) => a + CARGO[k].size[0] + gap, -gap);
    let x = -width / 2;
    for (const k of kinds) {
      const t0 = performance.now();
      const o = createCargo(k, seed);
      const ms = performance.now() - t0;
      x += CARGO[k].size[0] / 2;
      o.position.set(x, r === 0 ? 0.6 : r === 1 ? 0.3 : 0, [2.2, 0, -3][r]);
      at[k] = [o.position.x, o.position.y, o.position.z];
      x += CARGO[k].size[0] / 2 + gap;
      h.scene.add(o);
      items.push(o);
      box.setFromObject(o).getSize(size);
      let tris = 0;
      o.traverse((m) => { if (m instanceof THREE.Mesh) tris += (m.geometry.index?.count ?? 0) / 3; });
      stats[k] = `${size.toArray().map((n) => n.toFixed(2)).join(' x ')} (spec ${CARGO[k].size.join(' x ')}) base ${(box.min.y - o.position.y).toFixed(3)} tris ${tris} parts ${o.children.length} ${ms.toFixed(0)}ms`;
    }
    if (r < 2 && kinds.length) {
      const y = r === 0 ? 0.6 : 0.3;
      const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(width + 0.8, 2), y, r === 0 ? 2.4 : 2.2), shelf);
      m.position.set(0, y / 2, [2.2, 0][r]);
      m.castShadow = m.receiveShadow = true;
      h.scene.add(m);
    }
  });
  h.onTick((c) => { for (const o of items) updateCargo(o, c.dt, c.time, c.night); });
  const w = window as unknown as Record<string, unknown>;
  w.__stats = stats;
  /** Frames one item: azimuth in degrees (0 = its front), height and distance factors. */
  w.__item = (k: CargoKind, az = 25, up = 0.35, dist = 1.9, q: object = {}) => {
    const [x, y, z] = at[k], s = CARGO[k].size, R = Math.max(s[0], s[1], s[2]) * dist, a = (az * Math.PI) / 180;
    const cy = y + s[1] * 0.48;
    return (w.__view as (p: number[], l: number[], q: object) => unknown)([x + Math.sin(a) * R, cy + R * up, z + Math.cos(a) * R], [x, cy, z], { fov: 40, shadow: 4, ...q });
  };
}, { ground: true });
