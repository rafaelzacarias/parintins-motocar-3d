/** Shared materials that are not part of the PBR library (sign atlas, nets, light halos, vapour) and the batch that fills them. */
import * as THREE from 'three';
import type { V3 } from '../../../gfx/batcher';
import { releaseCanvas } from '../../../gfx/canvas';
import { G } from '../../../gfx/globals';
import { GLARE } from '../../../gfx/ink';
import { SIGNS, type SignKey } from './signs';

export interface Region {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const FULL: Region = { u0: 0, v0: 0, u1: 1, v1: 1 };
const c = new THREE.Color();
const p = new THREE.Vector3();
const n = new THREE.Vector3();
const e1 = new THREE.Vector3();
const e2 = new THREE.Vector3();

interface Spot {
  key: SignKey;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Shelf packing at a given scale; null when the signs do not fit. */
function pack(keys: SignKey[], scale: number): Spot[] | null {
  const spots: Spot[] = [];
  const shelves: { y: number; h: number; x: number }[] = [];
  const pad = 4;
  let top = 0;
  for (const key of keys) {
    const w = Math.round(SIGNS[key].w * scale), h = Math.round(SIGNS[key].h * scale);
    let s = shelves.find((q) => q.x + w <= 2048 && h <= q.h);
    if (!s) {
      s = { y: top, h, x: 0 };
      shelves.push(s);
      top += h + pad;
      if (top > 2048) return null;
    }
    spots.push({ key, x: s.x, y: s.y, w, h });
    s.x += w + pad;
  }
  return spots;
}

/** One canvas holding every sign, mural and label of the module. */
export class SignAtlas {
  readonly texture: THREE.CanvasTexture | null = null;
  private map = new Map<string, Region>();

  constructor(size: number, anisotropy = 8) {
    const keys = (Object.keys(SIGNS) as SignKey[]).sort((a, b) => SIGNS[b].h - SIGNS[a].h || SIGNS[b].w - SIGNS[a].w);
    let spots: Spot[] | null = null;
    let fit = 1.04;
    while (!spots) spots = pack(keys, (fit -= 0.02));
    for (const s of spots) this.map.set(s.key, { u0: (s.x + 0.5) / 2048, u1: (s.x + s.w - 0.5) / 2048, v0: 1 - (s.y + s.h - 0.5) / 2048, v1: 1 - (s.y + 0.5) / 2048 });
    const scale = size / 2048;
    const placed = spots;
    if (typeof document === 'undefined') return;

    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d')!;
    const paint = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, size, size);
      for (const s of placed) {
        const def = SIGNS[s.key];
        ctx.save();
        ctx.setTransform((scale * s.w) / def.w, 0, 0, (scale * s.h) / def.h, s.x * scale, s.y * scale);
        ctx.beginPath();
        ctx.rect(0, 0, def.w, def.h);
        ctx.clip();
        def.draw(ctx, def.w, def.h);
        ctx.restore();
      }
    };
    paint();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    this.texture = tex;
    // Web fonts may still be on their way when the world is built.
    const fonts = ['40px Bungee', '700 40px "Baloo 2 Variable"'];
    if (document.fonts && !fonts.every((f) => document.fonts.check(f))) {
      Promise.all(fonts.map((f) => document.fonts.load(f, 'Ação'))).then(() => {
        paint();
        tex.needsUpdate = true;
        releaseCanvas(tex);
      }, () => undefined);
    } else releaseCanvas(tex);
  }

  region(key: SignKey): Region {
    return this.map.get(key)!;
  }
}

/** Free quads with their own material: signs, nets, halos. Vertices arrive in world space. */
export class QuadBatch {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private ext: number[] = [];
  private idx: number[] = [];

  /** Corners run counter-clockwise from the bottom left. `extra` is the per-vertex scalar of the material (glow or size). */
  quad(m: THREE.Matrix4, q: [V3, V3, V3, V3], r: Region = FULL, color = 0xffffff, extra = 0) {
    const base = this.pos.length / 3;
    e1.set(...q[1]).sub(p.set(...q[0]));
    e2.set(...q[3]).sub(p);
    n.crossVectors(e1, e2).transformDirection(m);
    c.set(color);
    const U = [r.u0, r.u1, r.u1, r.u0], V = [r.v0, r.v0, r.v1, r.v1];
    for (let i = 0; i < 4; i++) {
      p.set(...q[i]).applyMatrix4(m);
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(U[i], V[i]);
      this.col.push(c.r, c.g, c.b);
      this.ext.push(extra);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Camera-facing halo. */
  halo(m: THREE.Matrix4, at: V3, size: number, color: number) {
    this.quad(m, [at, at, at, at], { u0: -1, v0: -1, u1: 1, v1: 1 }, color, size);
  }

  build(material: THREE.Material, extra: string): THREE.Mesh | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute(extra, new THREE.Float32BufferAttribute(this.ext, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 2;
    const mesh = new THREE.Mesh(g, material);
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

/** GPU particles for vapour and fountain jets: every puff loops along its own ballistic path. */
export class PuffBatch {
  private o: number[] = [];
  private vel: number[] = [];
  private p: number[] = [];
  private uv: number[] = [];
  private g: number[] = [];
  private idx: number[] = [];

  add(m: THREE.Matrix4, at: V3, vel: V3, q: { phase: number; life: number; from: number; to: number; gravity?: number; alpha?: number }) {
    const base = this.o.length / 3;
    p.set(...at).applyMatrix4(m);
    n.set(...vel);
    const speed = n.length();
    n.transformDirection(m).multiplyScalar(speed);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.o.push(p.x, p.y, p.z);
      this.vel.push(n.x, n.y, n.z);
      this.p.push(q.phase, q.life, q.from, q.to);
      this.g.push(q.gravity ?? 0, q.alpha ?? 0.5);
      this.uv.push(u, v);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  build(material: THREE.Material): THREE.Mesh | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.o, 3));
    g.setAttribute('aVel', new THREE.Float32BufferAttribute(this.vel, 3));
    g.setAttribute('aPuff', new THREE.Float32BufferAttribute(this.p, 4));
    g.setAttribute('aForce', new THREE.Float32BufferAttribute(this.g, 2));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 5;
    const mesh = new THREE.Mesh(g, material);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 3;
    return mesh;
  }
}

export interface DecalMaterials {
  atlas: SignAtlas;
  sign: THREE.Material;
  net: THREE.Material;
  glow: THREE.Material;
  puff: THREE.Material;
}

function netTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  g.strokeStyle = '#fff';
  g.lineWidth = 7;
  g.beginPath();
  for (const o of [-128, 0, 128]) {
    g.moveTo(o - 8, -8);
    g.lineTo(o + 136, 136);
    g.moveTo(o - 8, 136);
    g.lineTo(o + 136, -8);
  }
  g.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function decalMaterials(atlasSize: number): DecalMaterials {
  const atlas = new SignAtlas(atlasSize);
  const sign = new THREE.MeshStandardMaterial({ map: atlas.texture, vertexColors: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  sign.name = 'signAtlas';
  sign.onBeforeCompile = (s) => {
    s.uniforms.uNight = G.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * uNight;');
  };
  sign.customProgramCacheKey = () => 'city-sign';

  const net = new THREE.MeshStandardMaterial({ map: netTexture(), alphaMap: null, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, alphaTest: 0.04 });
  net.name = 'net';

  const glow = new THREE.ShaderMaterial({
    name: 'lampHalo',
    uniforms: { uNight: G.uNight },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    ...GLARE,
    vertexShader: /* glsl */ `
      attribute float aSize;
      varying vec2 vUv;
      varying vec3 vCol;
      varying float vFade;
      void main() {
        vUv = uv;
        vCol = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        mv.xy += uv * aSize;
        vFade = exp(mv.z * 0.005);
        gl_Position = projectionMatrix * mv;
        // Halos sit slightly in front of their own lamp.
        gl_Position.z -= aSize > 0.0 ? 0.0006 * gl_Position.w : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec2 vUv;
      varying vec3 vCol;
      varying float vFade;
      void main() {
        float a = 1.0 - smoothstep(0.0, 1.0, length(vUv));
        gl_FragColor = vec4(vCol * a * a * uNight * vFade, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const puff = new THREE.ShaderMaterial({
    name: 'vapour',
    uniforms: { uTime: G.uTime, uNight: G.uNight, uWind: G.uWind },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aVel;
      attribute vec4 aPuff;
      attribute vec2 aForce;
      uniform float uTime;
      uniform float uWind;
      varying vec2 vUv;
      varying float vA;
      void main() {
        float t = fract(uTime / aPuff.y + aPuff.x);
        float age = t * aPuff.y;
        vec3 q = position + aVel * age;
        q.y -= 0.5 * aForce.x * age * age;
        q.x += uWind * (aForce.x > 0.0 ? 0.1 : 0.5) * age * age;
        float spin = aPuff.x * 40.0 + t * 1.5;
        float cs = cos(spin), sn = sin(spin);
        vUv = uv;
        vA = aForce.y * smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.45, 1.0, t));
        vec4 mv = modelViewMatrix * vec4(q, 1.0);
        mv.xy += mat2(cs, sn, -sn, cs) * uv * mix(aPuff.z, aPuff.w, t);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec2 vUv;
      varying float vA;
      void main() {
        float r = dot(vUv, vUv);
        float a = max(0.0, 1.0 - r);
        a = a * a * vA;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * mix(1.0, 0.32, uNight), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { atlas, sign, net, glow, puff };
}
