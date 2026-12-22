/** Tiny modelling kit and shared material for animals: vertex-coloured parts with a few shader-driven joints. */
import * as THREE from 'three';
import { TAU, lerp } from '../../core/math';
import { cross, norm, sub, type V3 } from './plantBuilder';

/** Joint bindings of a part. Angles come from the per-instance `iAnim` = flap, tip lag, leg swing, head pitch. */
export interface Rig {
  /** Signed span position on a wing. A function maps local x to it. */
  wing?: boolean;
  /** Leg swing: +1 / -1 for alternating legs, with the hip height and depth. */
  leg?: [number, number, number];
  /** Share of the head pitch, with the neck pivot height and depth. */
  head?: [number, number, number];
}

const tmp = new THREE.Color();

export class CritterBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private rigA: number[] = [];
  private rigB: number[] = [];
  private idx: number[] = [];

  /** `span` normalises wing positions: x / span is the wing coordinate. */
  constructor(private span = 1) {}

  vert(p: V3, n: V3, hex: number, rig: Rig, k = 1): number {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    tmp.set(hex);
    this.col.push(tmp.r * k, tmp.g * k, tmp.b * k);
    this.rigA.push(rig.wing ? p[0] / this.span : 0, rig.leg?.[0] ?? 0, rig.leg?.[1] ?? 0, rig.leg?.[2] ?? 0);
    this.rigB.push(rig.head?.[0] ?? 0, rig.head?.[1] ?? 0, rig.head?.[2] ?? 0);
    return this.pos.length / 3 - 1;
  }

  /** Ellipsoid; `belly` colours the underside. */
  ball(c: V3, r: V3, hex: number, rig: Rig = {}, o: { seg?: number; belly?: number; pitch?: number } = {}): this {
    const seg = o.seg ?? 8, rows = Math.max(4, Math.round(seg * 0.65));
    const cp = Math.cos(o.pitch ?? 0), sp = Math.sin(o.pitch ?? 0);
    const base = this.pos.length / 3;
    for (let j = 0; j <= rows; j++) {
      const a = (j / rows) * Math.PI;
      for (let i = 0; i <= seg; i++) {
        const w = (i / seg) * TAU;
        const n: V3 = [Math.sin(a) * Math.cos(w), Math.cos(a), Math.sin(a) * Math.sin(w)];
        const q: V3 = [n[0] * r[0], n[1] * r[1], n[2] * r[2]];
        const m = norm([n[0] / r[0], n[1] / r[1], n[2] / r[2]]);
        const rot = (v: V3): V3 => [v[0], v[1] * cp - v[2] * sp, v[1] * sp + v[2] * cp];
        const p = rot(q);
        this.vert([c[0] + p[0], c[1] + p[1], c[2] + p[2]], rot(m), o.belly !== undefined && n[1] < -0.25 ? o.belly : hex, rig, 0.8 + 0.2 * (n[1] * 0.5 + 0.5));
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + seg + 1;
      this.idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return this;
  }

  /** Tapered limb through several points. */
  limb(pts: V3[], radii: number[], hex: number | number[], rig: Rig = {}, seg = 6): this {
    let side: V3 = [1, 0, 0];
    const base = this.pos.length / 3;
    pts.forEach((p, i) => {
      const t = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
      if (Math.abs(t[0]) > 0.9) side = [0, 0, 1];
      const u = norm(cross(t, side));
      const s = norm(cross(u, t));
      for (let j = 0; j <= seg; j++) {
        const w = (j / seg) * TAU, c = Math.cos(w), k = Math.sin(w);
        const n: V3 = [s[0] * c + u[0] * k, s[1] * c + u[1] * k, s[2] * c + u[2] * k];
        this.vert([p[0] + n[0] * radii[i], p[1] + n[1] * radii[i], p[2] + n[2] * radii[i]], n, Array.isArray(hex) ? hex[i] : hex, rig);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j, b = a + seg + 1;
      this.idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return this;
  }

  /** Thin sheet from a grid of points (rows of equal length), e.g. wings, tails, ears, fins. */
  sheet(rows: V3[][], hex: (row: number, col: number) => number, rig: Rig = {}): this {
    const base = this.pos.length / 3;
    const w = rows[0].length;
    rows.forEach((r, j) => r.forEach((p, i) => {
      const a = rows[Math.min(rows.length - 1, j + 1)][i], b = rows[Math.max(0, j - 1)][i];
      const c = r[Math.min(w - 1, i + 1)], d = r[Math.max(0, i - 1)];
      let n = norm(cross(sub(a, b), sub(c, d)));
      if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
      this.vert(p, n, hex(j, i), rig);
    }));
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < w - 1; i++) {
      const a = base + j * w + i, b = a + w;
      this.idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return this;
  }

  /** Mirrors a part to both sides of the body. */
  both(fn: (s: 1 | -1) => void): this {
    fn(1);
    fn(-1);
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aRig', new THREE.Float32BufferAttribute(this.rigA, 4));
    g.setAttribute('aRigHead', new THREE.Float32BufferAttribute(this.rigB, 3));
    g.setIndex(this.idx);
    return g;
  }
}

const RIG = /* glsl */ `
attribute vec4 aRig;
attribute vec3 aRigHead;
attribute vec4 iAnim;
vec3 rigPoint(vec3 p) {
  if (aRigHead.x != 0.0) {
    float a = iAnim.w * aRigHead.x, c = cos(a), s = sin(a);
    vec2 q = p.yz - aRigHead.yz;
    p.yz = aRigHead.yz + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  }
  if (aRig.y != 0.0) {
    float a = iAnim.z * aRig.y, c = cos(a), s = sin(a);
    vec2 q = p.yz - aRig.zw;
    p.yz = aRig.zw + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  }
  float w = abs(aRig.x);
  p.y += w * iAnim.x + w * w * iAnim.y;
  p.x *= 1.0 - w * min(0.3, abs(iAnim.x) * 0.35);
  return p;
}
`;

const patch = (s: { vertexShader: string }) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${RIG}`).replace('#include <begin_vertex>', 'vec3 transformed = rigPoint(position);');
};

let shared: { color: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } | null = null;

function materials() {
  if (shared) return shared;
  const color = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  color.name = 'critter';
  color.onBeforeCompile = patch;
  color.customProgramCacheKey = () => 'critter';
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  depth.onBeforeCompile = patch;
  depth.customProgramCacheKey = () => 'critter-depth';
  shared = { color, depth };
  return shared;
}

const frustum = new THREE.Frustum();
const viewProj = new THREE.Matrix4();
const ball = new THREE.Sphere(new THREE.Vector3(), 2.6);
const eye = new THREE.Vector3();

/** Sets the camera every herd is culled against. Call once per frame, before the commits. */
export function aimHerds(camera: THREE.Camera) {
  frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  eye.setFromMatrixPosition(camera.matrixWorld);
}

/** Instanced herd whose members are posed from the CPU every frame; only the ones on screen reach the GPU. */
export class Herd {
  readonly mesh: THREE.InstancedMesh;
  /** Poses and matrices of every member, on screen or not. */
  readonly anim: Float32Array;
  private readonly m: Float32Array;
  private readonly attr: THREE.InstancedBufferAttribute;
  private tint: Float32Array | null = null;

  constructor(geo: THREE.BufferGeometry, readonly count: number, name: string, cast = true) {
    const { color, depth } = materials();
    this.mesh = new THREE.InstancedMesh(geo, color, count);
    this.anim = new Float32Array(count * 4);
    this.attr = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iAnim', this.attr);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = depth;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = cast;
    this.mesh.receiveShadow = true;
    this.mesh.name = name;
    this.m = new Float32Array(count * 16);
    for (let i = 0; i < count; i++) this.hide(i);
  }

  hide(i: number) {
    this.m.fill(0, i * 16, i * 16 + 16);
    this.m[i * 16 + 15] = 1;
  }

  /** Heading around Y, then pitch (nose up positive), then roll (right wing down positive). */
  place(i: number, x: number, y: number, z: number, heading: number, scale = 1, pitch = 0, roll = 0) {
    const ch = Math.cos(heading), sh = Math.sin(heading), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    const e = this.m, o = i * 16;
    // Columns of R = Ry(heading) * Rx(-pitch) * Rz(roll).
    e[o] = (ch * cr - sh * sp * sr) * scale;
    e[o + 1] = cp * sr * scale;
    e[o + 2] = (-sh * cr - ch * sp * sr) * scale;
    e[o + 4] = (-ch * sr - sh * sp * cr) * scale;
    e[o + 5] = cp * cr * scale;
    e[o + 6] = (sh * sr - ch * sp * cr) * scale;
    e[o + 8] = sh * cp * scale;
    e[o + 9] = sp * scale;
    e[o + 10] = ch * cp * scale;
    e[o + 12] = x;
    e[o + 13] = y;
    e[o + 14] = z;
  }

  pose(i: number, flap: number, lag: number, leg: number, head: number) {
    const o = i * 4;
    this.anim[o] = flap;
    this.anim[o + 1] = lag;
    this.anim[o + 2] = leg;
    this.anim[o + 3] = head;
  }

  /** Uploads the members within `reach` metres that the camera can see. */
  commit(reach = 170) {
    const colors = this.mesh.instanceColor;
    // Colours are painted once by the owner; keep them so members can swap slots.
    if (colors && !this.tint) this.tint = (colors.array as Float32Array).slice();
    const matrices = this.mesh.instanceMatrix.array as Float32Array, poses = this.attr.array as Float32Array;
    let k = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 16;
      if (this.m[o] === 0 && this.m[o + 2] === 0 && this.m[o + 5] === 0) continue;
      ball.center.set(this.m[o + 12], this.m[o + 13], this.m[o + 14]);
      if (ball.center.distanceToSquared(eye) > reach * reach || !frustum.intersectsSphere(ball)) continue;
      for (let j = 0; j < 16; j++) matrices[k * 16 + j] = this.m[o + j];
      for (let j = 0; j < 4; j++) poses[k * 4 + j] = this.anim[i * 4 + j];
      if (this.tint) for (let j = 0; j < 3; j++) (colors!.array as Float32Array)[k * 3 + j] = this.tint[i * 3 + j];
      k++;
    }
    this.mesh.count = k;
    this.mesh.visible = k > 0;
    if (!k) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.attr.needsUpdate = true;
    if (colors) colors.needsUpdate = true;
  }
}

/** Fan of feathers or a tapering tail as sheet rows. */
export const taper = (z0: number, z1: number, w0: number, w1: number, y0: number, y1: number, n = 3): V3[][] =>
  Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const w = lerp(w0, w1, t), z = lerp(z0, z1, t), y = lerp(y0, y1, t);
    return [[-w, y - w * 0.12, z], [0, y, z], [w, y - w * 0.12, z]] as V3[];
  });
