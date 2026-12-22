/** Instanced drawing of vehicles: one draw call per kind and detail level, refilled every frame with what is in view. */
import * as THREE from 'three';
import type { Look } from './looks';
import { vehicleMaterials } from './material';
import { geometryOf, MODELS } from './models';

const pack = (l: Look, a: Float32Array, b: Float32Array, i: number, mask: number) => {
  a[i] = l.paint;
  a[i + 1] = l.paint2;
  a[i + 2] = l.shirt;
  a[i + 3] = l.helmet;
  b[i] = l.pants;
  b[i + 1] = l.skin;
  b[i + 2] = l.shirt2;
  b[i + 3] = mask;
};

export class Batch {
  readonly mesh: THREE.InstancedMesh;
  private palA: THREE.InstancedBufferAttribute;
  private palB: THREE.InstancedBufferAttribute;
  private state: THREE.InstancedBufferAttribute;
  private n = 0;

  constructor(base: THREE.BufferGeometry, mats: { main: THREE.Material; depth: THREE.Material }, private capacity: number, name: string) {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
    g.setIndex(base.index);
    const inst = () => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('iPalA', (this.palA = inst()));
    g.setAttribute('iPalB', (this.palB = inst()));
    g.setAttribute('iState', (this.state = inst()));
    this.mesh = new THREE.InstancedMesh(g, mats.main, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = mats.depth;
    this.mesh.name = name;
    // Instances are culled one by one while filling.
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  begin() {
    this.n = 0;
  }

  add(m: THREE.Matrix4, look: Look, mask: number, roll: number, steer: number, lamps: number, speed: number) {
    if (this.n >= this.capacity) return;
    const i = this.n++;
    m.toArray(this.mesh.instanceMatrix.array, i * 16);
    pack(look, this.palA.array as Float32Array, this.palB.array as Float32Array, i * 4, mask);
    const s = this.state.array;
    s[i * 4] = roll;
    s[i * 4 + 1] = steer;
    s[i * 4 + 2] = lamps + Math.min(0.996, look.seed);
    s[i * 4 + 3] = speed;
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    for (const a of [this.mesh.instanceMatrix, this.palA, this.palB, this.state]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

export class Fleet {
  readonly group = new THREE.Group();
  private near: (Batch | null)[] = [];
  private far: (Batch | null)[] = [];

  /** @param capacity instances per kind (0 leaves the kind out) */
  constructor(capacity: readonly number[], farShadows: boolean) {
    capacity.forEach((n, type) => {
      if (!n) {
        this.near.push(null);
        this.far.push(null);
        return;
      }
      const mats = vehicleMaterials(MODELS[type].rig);
      const a = new Batch(geometryOf(type, true), mats, n, `vehicle-${type}`);
      const b = new Batch(geometryOf(type, false), mats, n, `vehicle-${type}-far`);
      b.mesh.castShadow = farShadows;
      this.near.push(a);
      this.far.push(b);
      this.group.add(a.mesh, b.mesh);
    });
  }

  begin() {
    for (const b of this.near) b?.begin();
    for (const b of this.far) b?.begin();
  }

  batch(type: number, near: boolean): Batch | null {
    return (near ? this.near : this.far)[type];
  }

  end() {
    for (const b of this.near) b?.end();
    for (const b of this.far) b?.end();
  }
}
