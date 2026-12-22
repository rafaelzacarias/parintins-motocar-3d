import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CARGO, type CargoKind } from '../contracts';
import { createCargo, createGhost, updateCargo } from './index';

const KINDS = Object.keys(CARGO) as CargoKind[];
const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((m) => { if (m instanceof THREE.Mesh) out.push(m); });
  return out;
};

describe('cargo props', () => {
  it.each(KINDS)('%s sits on its base, close to its physical size, in at most 5 draw calls', (kind) => {
    const o = createCargo(kind, 1), box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3()).toArray();
    expect(Math.abs(box.min.y)).toBeLessThan(0.012);
    // Leaves, tails and antennas may overhang the collision box a little.
    CARGO[kind].size.forEach((want, i) => expect(Math.abs(size[i] - want)).toBeLessThan(Math.max(0.12, want * 0.24)));
    expect(meshes(o).length).toBeLessThanOrEqual(5);
    for (const m of meshes(o)) expect(Array.from(m.geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true);
  });

  it('shares geometry between instances, and separates variants', () => {
    const geo = (seed: number) => meshes(createCargo('botijao', seed))[0].geometry;
    expect(geo(0)).toBe(geo(8));
    expect(geo(0)).not.toBe(geo(1));
    expect(geo(-1)).toBe(geo(7));
  });

  it('animates festival pieces and leaves ordinary goods alone', () => {
    const ox = createCargo('boiGarantido'), box = createCargo('caixa');
    const pose = (o: THREE.Object3D) => meshes(o).map((m) => m.rotation.toArray().join()).join('|');
    const [ox0, box0] = [pose(ox), pose(box)];
    for (const o of [ox, box]) updateCargo(o, 1 / 60, 2.3, 0);
    expect(pose(ox)).not.toBe(ox0);
    expect(pose(box)).toBe(box0);
  });

  it('builds a ghost with the same silhouette', () => {
    const size = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    expect(size(createGhost('alegoriaCobra')).distanceTo(size(createCargo('alegoriaCobra')))).toBeLessThan(1e-6);
  });
});
