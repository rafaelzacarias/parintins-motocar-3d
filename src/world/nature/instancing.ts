/** One draw call per plant shape: the visible plants are copied into its instance buffer whenever the view changes. */
import * as THREE from 'three';
import { STRIDE, type FoliageMaterials } from './foliageMaterial';

export class PlantBatch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>;
  private readonly data: Float32Array;
  private readonly buffer: THREE.InstancedInterleavedBuffer;
  private readonly range = { start: 0, count: 0 };
  private n = 0;
  private casters = 0;
  private readonly casts: boolean;

  constructor(shape: THREE.BufferGeometry, readonly capacity: number, mats: FoliageMaterials, o: { cast?: boolean; name?: string } = {}) {
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(shape.getIndex());
    for (const k of Object.keys(shape.attributes)) g.setAttribute(k, shape.attributes[k]);
    this.data = new Float32Array(capacity * STRIDE);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buffer, 4, 0));
    g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buffer, 4, 4));
    g.instanceCount = 0;
    const m = new THREE.Mesh(g, mats.color);
    m.name = o.name ?? 'plants';
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    this.casts = o.cast ?? true;
    m.customDepthMaterial = mats.depth;
    const shadowCount: number = shape.userData.shadowCount ?? Infinity;
    // Half of the leaf cards, and only plants near the camera, are enough for the shadow map.
    m.onBeforeShadow = () => {
      g.drawRange.count = shadowCount;
      g.instanceCount = this.casters;
    };
    m.onAfterShadow = () => {
      g.drawRange.count = Infinity;
      g.instanceCount = this.n;
    };
    m.visible = false;
    this.mesh = m;
  }

  get count() {
    return this.n;
  }

  clear() {
    this.n = this.casters = 0;
  }

  /** Everything pushed so far lies within shadow range. */
  markCasters() {
    this.casters = this.n;
  }

  /** Copies one plant record, multiplying its scale (far silhouettes are unit sized). */
  push(src: Float32Array, o: number, sx = 1, sy = 1) {
    if (this.n >= this.capacity) return;
    const d = this.data, i = this.n++ * STRIDE;
    d[i] = src[o];
    d[i + 1] = src[o + 1];
    d[i + 2] = src[o + 2];
    d[i + 3] = src[o + 3] * sx;
    d[i + 4] = src[o + 4];
    d[i + 5] = src[o + 5] * sy;
    d[i + 6] = src[o + 6];
    d[i + 7] = src[o + 7];
  }

  add(x: number, y: number, z: number, scale: number, heading: number, tint: number, phase: number, tall = scale) {
    if (this.n >= this.capacity) return;
    this.data.set([x, y, z, scale, heading, tall, tint, phase], this.n++ * STRIDE);
    this.casters = this.n;
  }

  commit() {
    const g = this.mesh.geometry;
    this.mesh.castShadow = this.casts && this.casters > 0;
    g.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.range.count = this.n * STRIDE;
    this.buffer.updateRanges.length = 0;
    this.buffer.updateRanges.push(this.range);
    this.buffer.needsUpdate = true;
  }
}
