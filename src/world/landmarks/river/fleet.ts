/**
 * Everything afloat. Each model is authored once; every material then becomes a single BatchedMesh in which each boat
 * keeps its own matrix, so forty hulls bob independently for the draw calls of one.
 */
import * as THREE from 'three';
import type { FrameCtx } from '../../../core/contracts';
import { TAU } from '../../../core/math';
import { hash } from '../../../core/rng';
import { Batcher } from '../../../gfx/batcher';
import { G } from '../../../gfx/globals';
import type { MatName } from '../../../gfx/materials';
import type { NightLights } from './lights';
import type { Signs } from './signs';
import { SIGN } from './site';

export interface Mooring {
  x: number;
  z: number;
  heading: number;
  y?: number;
  /** Heave in metres and roll in radians. */
  heave?: number;
  roll?: number;
  /** Small craft are skipped beyond this distance. */
  range?: number;
}

interface Item extends Required<Mooring> {
  model: string;
  phase: number;
  /** Instance id per batch, -1 when the model has no such material. */
  ids: number[];
  shown: boolean;
  course?: Course;
}

/** Endless stadium-shaped route far out on the river. */
export interface Course {
  x0: number;
  x1: number;
  z: number;
  r: number;
  speed: number;
  offset: number;
}

const CAST = new Set<MatName>(['metalPaint', 'fabric']);

const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

export class Fleet {
  readonly group = new THREE.Group();
  private models = new Map<string, Map<MatName, THREE.BufferGeometry>>();
  private items: Item[] = [];
  private batches: THREE.BatchedMesh[] = [];
  private wake: THREE.InstancedMesh | null = null;
  private pose = { x: 0, z: 0, h: 0 };

  define(name: string, draw: (b: Batcher) => void) {
    const b = new Batcher(0);
    draw(b);
    this.models.set(name, b.geometries());
  }

  add(model: string, o: Mooring, course?: Course) {
    if (!this.models.has(model)) throw new Error(`Unknown boat ${model}`);
    this.items.push({ y: 0, heave: 0.05, roll: 0.012, range: 1e9, ...o, model, phase: hash(o.x, o.z) * TAU, ids: [], shown: true, course });
  }

  build(signs: Signs, night: NightLights): THREE.Group {
    const names = new Set<MatName>();
    for (const parts of this.models.values()) for (const k of parts.keys()) names.add(k);
    for (const name of names) {
      let nv = 0, ni = 0, count = 0;
      for (const parts of this.models.values()) {
        const g = parts.get(name);
        if (g) { nv += g.getAttribute('position').count; ni += g.index!.count; }
      }
      for (const it of this.items) if (this.models.get(it.model)!.has(name)) count++;
      if (!count) {
        for (const it of this.items) it.ids.push(-1);
        this.batches.push(null as never);
        continue;
      }
      const mesh = new THREE.BatchedMesh(count, nv, ni, name === SIGN ? signs.material : night.material(name));
      mesh.name = `fleet|${name}`;
      mesh.sortObjects = false;
      // Instances are culled one by one; the shared bounds would go stale as boats move.
      mesh.frustumCulled = false;
      mesh.castShadow = CAST.has(name);
      mesh.receiveShadow = true;
      const gid = new Map<string, number>();
      for (const [model, parts] of this.models) {
        const g = parts.get(name);
        if (g) gid.set(model, mesh.addGeometry(g));
      }
      for (const it of this.items) it.ids.push(gid.has(it.model) ? mesh.addInstance(gid.get(it.model)!) : -1);
      this.batches.push(mesh);
      this.group.add(mesh);
    }
    this.batches = this.batches.filter((b, i) => {
      if (b) return true;
      for (const it of this.items) it.ids[i] = -2;
      return false;
    });
    for (const it of this.items) it.ids = it.ids.filter((i) => i !== -2);
    for (const parts of this.models.values()) for (const g of parts.values()) g.dispose();

    const sailing = this.items.filter((i) => i.course).length;
    if (sailing) {
      this.wake = new THREE.InstancedMesh(wakeGeometry(), wakeMaterial(night), sailing);
      this.wake.frustumCulled = false;
      this.wake.renderOrder = 1;
      this.group.add(this.wake);
    }
    this.place(0, null);
    return this.group;
  }

  update(ctx: FrameCtx) {
    this.place(ctx.time, ctx.camera.position);
  }

  private place(time: number, eye: THREE.Vector3 | null) {
    let w = 0;
    for (const it of this.items) {
      let { x, z, heading } = it;
      if (it.course) {
        along(it.course, time, this.pose);
        ({ x, z, h: heading } = this.pose);
      }
      if (eye) {
        const near = Math.hypot(eye.x - x, eye.z - z) < it.range;
        if (near !== it.shown) {
          it.shown = near;
          for (let k = 0; k < this.batches.length; k++) if (it.ids[k] >= 0) this.batches[k].setVisibleAt(it.ids[k], near);
        }
        if (!near) continue;
      }
      const a = it.phase, r = it.roll;
      const y = it.y + it.heave * (Math.sin(time * 1.05 + a) * 0.65 + Math.sin(time * 1.73 + a * 2.1) * 0.35);
      e.set(r * 0.45 * Math.sin(time * 0.83 + a * 1.7), heading + r * 0.5 * Math.sin(time * 0.31 + a), r * Math.sin(time * 0.97 + a * 0.6));
      m.compose(p.set(x, y, z), q.setFromEuler(e), one);
      for (let k = 0; k < this.batches.length; k++) if (it.ids[k] >= 0) this.batches[k].setMatrixAt(it.ids[k], m);
      if (it.course && this.wake) {
        m.makeRotationY(heading).setPosition(x, 0.1, z);
        this.wake.setMatrixAt(w++, m);
        this.wake.instanceMatrix.needsUpdate = true;
      }
    }
  }
}

/** Position on the stadium route: east along z, half turn, back west along z - 2r. */
function along(c: Course, time: number, out: { x: number; z: number; h: number }) {
  const L = c.x1 - c.x0, arc = Math.PI * c.r, total = 2 * L + 2 * arc;
  let s = (time * c.speed + c.offset) % total;
  if (s < L) return void Object.assign(out, { x: c.x0 + s, z: c.z, h: Math.PI / 2 });
  s -= L;
  if (s < arc) {
    const a = s / c.r;
    return void Object.assign(out, { x: c.x1 + Math.sin(a) * c.r, z: c.z - c.r + Math.cos(a) * c.r, h: Math.PI / 2 + a });
  }
  s -= arc;
  if (s < L) return void Object.assign(out, { x: c.x1 - s, z: c.z - 2 * c.r, h: -Math.PI / 2 });
  const a = (s - L) / c.r;
  Object.assign(out, { x: c.x0 - Math.sin(a) * c.r, z: c.z - c.r - Math.cos(a) * c.r, h: -Math.PI / 2 + a });
}

/** Flat fan of foam trailing a hull that points at +z. */
function wakeGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  const N = 10;
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = 13 - t * 82, w = 1.6 + Math.sqrt(t) * 4.5 + t * 15;
    for (const s of [-1, 1]) {
      pos.push(s * w, 0, z);
      uv.push(s, t);
      nor.push(0, 1, 0);
    }
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  }
  // Faces up: the strip runs from the bow (+z) aft.
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aWake', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function wakeMaterial(night: NightLights): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xf2ece0, transparent: true, depthWrite: false, roughness: 0.6 });
  mat.name = 'river-wake';
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = G.uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aWake;\nvarying vec2 vWake;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWake = aWake;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec2 vWake;
uniform float uTime;
float kHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1130 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float kNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( kHash( i ), kHash( i + vec2( 1, 0 ) ), f.x ), mix( kHash( i + vec2( 0, 1 ) ), kHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
float across = abs( vWake.x ), aft = vWake.y;
float n = kNoise( vec2( vWake.x * 9.0, aft * 46.0 + uTime * 1.4 ) ) * 0.6 + kNoise( vec2( vWake.x * 23.0, aft * 110.0 + uTime * 2.1 ) ) * 0.4;
float arms = smoothstep( 0.7, 0.93, across ) * smoothstep( 1.0, 0.95, across ) * ( 1.0 - aft );
float churn = smoothstep( 0.42, 0.0, across ) * smoothstep( 0.24, 0.32, aft ) * ( 1.0 - aft ) * 1.1;
diffuseColor.a = clamp( ( arms * 0.9 + churn ) * smoothstep( 0.28, 0.72, n + 0.22 * ( 1.0 - aft ) ), 0.0, 0.85 );`);
  };
  mat.customProgramCacheKey = () => 'river-wake';
  return night.inject(mat);
}
