/** Instanced drawing of vehicles: one draw call per kind and detail level, refilled every frame with what is in view. */
import * as THREE from 'three';
import { bit, type Look } from './looks';
import { vehicleMaterials } from './material';
import { geometryOf, MODELS } from './models';
import type { Range } from './models/kit';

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

/** Instances of one index range of a vehicle geometry. */
export class Batch {
  readonly mesh: THREE.InstancedMesh;
  private readonly palA: THREE.InstancedBufferAttribute;
  private readonly palB: THREE.InstancedBufferAttribute;
  private readonly state: THREE.InstancedBufferAttribute;
  private readonly all: THREE.InstancedBufferAttribute[];
  private n = 0;
  /** Shadow casters are kept in front so the shadow pass can draw just those. */
  private casters = 0;

  constructor(base: THREE.BufferGeometry, mats: { main: THREE.Material; depth: THREE.Material }, private capacity: number, name: string, range: { start: number; count: number }) {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
    g.setIndex(base.index);
    g.setDrawRange(range.start, range.count);
    const inst = () => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('iPalA', (this.palA = inst()));
    g.setAttribute('iPalB', (this.palB = inst()));
    g.setAttribute('iState', (this.state = inst()));
    const mesh = (this.mesh = new THREE.InstancedMesh(g, mats.main, capacity));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.all = [mesh.instanceMatrix, this.palA, this.palB, this.state];
    mesh.customDepthMaterial = mats.depth;
    mesh.name = name;
    // Instances are culled one by one while filling.
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.count = 0;
    mesh.visible = false;
    mesh.onBeforeShadow = () => { mesh.count = this.casters; };
    mesh.onAfterShadow = () => { mesh.count = this.n; };
  }

  begin() {
    this.n = this.casters = 0;
  }

  add(shadow: boolean, m: THREE.Matrix4, look: Look, mask: number, roll: number, steer: number, lamps: number, speed: number) {
    if (this.n >= this.capacity) return;
    let i = this.n++;
    if (shadow) {
      const first = this.casters++;
      if (first !== i) for (const a of this.all) a.array.copyWithin(i * a.itemSize, first * a.itemSize, (first + 1) * a.itemSize);
      i = first;
    }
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
    this.mesh.castShadow = this.casters > 0;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    for (const a of this.all) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

interface Layer {
  /** Mask bit that makes a vehicle use this layer; 0 = always. */
  need: number;
  batch: Batch;
}

export class Fleet {
  readonly group = new THREE.Group();
  /** Indexed by type * 2 + (near ? 1 : 0). */
  private layers: Layer[][] = [];

  /** @param capacity instances per kind (0 leaves the kind out) */
  constructor(capacity: readonly number[]) {
    capacity.forEach((n, type) => {
      const mats = n ? vehicleMaterials(MODELS[type].rig) : null;
      for (const near of [false, true]) {
        const list: Layer[] = [];
        if (mats) {
          const g = geometryOf(type, near);
          for (const r of g.userData.ranges as Range[]) {
            const batch = new Batch(g, mats, n, `vehicle-${type}-${r.part}${near ? '' : '-far'}`, r);
            list.push({ need: r.part ? bit(r.part) : 0, batch });
            this.group.add(batch.mesh);
          }
        }
        this.layers.push(list);
      }
    });
  }

  begin() {
    for (const list of this.layers) for (const l of list) l.batch.begin();
  }

  add(type: number, near: boolean, shadow: boolean, m: THREE.Matrix4, look: Look, mask: number, roll: number, steer: number, lamps: number, speed: number) {
    for (const l of this.layers[type * 2 + (near ? 1 : 0)]) if (!l.need || mask & l.need) l.batch.add(shadow, m, look, mask, roll, steer, lamps, speed);
  }

  end() {
    for (const list of this.layers) for (const l of list) l.batch.end();
  }
}
