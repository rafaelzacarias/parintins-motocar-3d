/**
 * Night lighting for the riverfront. Real point lights would tax every material in the city, so the surfaces of these
 * landmarks use private copies of the registry materials that add the lamps nearest to the camera by themselves.
 * By day the extra code is a single branch.
 */
import * as THREE from 'three';
import type { Quality } from '../../../core/contracts';
import { smoothstep } from '../../../core/math';
import { G } from '../../../gfx/globals';
import { GLARE } from '../../../gfx/ink';
import { mat, matClone, type MatName } from '../../../gfx/materials';

export interface Lamp {
  x: number;
  y: number;
  z: number;
  radius: number;
  /** Linear colour, already multiplied by the lamp's power. */
  color: THREE.Color;
}

const SLOTS = 16;
const REACH = 95;
/** Emitters and glass keep the shared material. */
const PLAIN = new Set<MatName>(['lampGlow', 'windowLit', 'windowDark', 'glass']);

const VERT_PARS = 'varying vec3 vLampW;\n#include <common>';
const VERT = /* glsl */ `#include <project_vertex>
{
  vec4 lampW = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
    lampW = batchingMatrix * lampW;
  #endif
  vLampW = ( modelMatrix * lampW ).xyz;
}`;

const FRAG_PARS = /* glsl */ `
varying vec3 vLampW;
uniform float uNight;
uniform vec4 uLampP[ ${SLOTS} ];
uniform vec3 uLampC[ ${SLOTS} ];
#ifdef RIVER_FLOOD
uniform vec4 uFlood;
#endif
vec3 riverLamps( vec3 n ) {
  vec3 sum = vec3( 0.0 );
  #ifndef FLOOD_ONLY
  for ( int i = 0; i < ${SLOTS}; i ++ ) {
    vec3 d = uLampP[ i ].xyz - vLampW;
    float q = 1.0 - dot( d, d ) / ( uLampP[ i ].w * uLampP[ i ].w );
    if ( q <= 0.0 ) continue;
    vec3 l = normalize( ( viewMatrix * vec4( d, 0.0 ) ).xyz );
    sum += uLampC[ i ] * q * q * q * ( 0.18 + 0.82 * max( 0.0, dot( n, l ) ) );
  }
  #endif
  #ifdef RIVER_FLOOD
    // Ground projectors all around the building: strongest at the foot, scalloped, fading towards the spire.
    vec3 w = ( vec4( n, 0.0 ) * viewMatrix ).xyz;
    float h = max( 0.0, vLampW.y - uFlood.y );
    float side = max( 0.0, 0.78 * length( w.xz ) - 0.62 * w.y );
    float run = abs( w.x ) > abs( w.z ) ? vLampW.z : vLampW.x;
    float scallop = 1.0 + 0.55 * cos( run * 1.3 ) * exp( - h * 0.16 );
    float fall = 0.24 + 1.1 * exp( - h * 0.085 );
    sum += side * scallop * fall * mix( vec3( 1.0, 0.62, 0.3 ), vec3( 1.0, 0.8, 0.56 ), clamp( h / 26.0, 0.0, 1.0 ) ) * uFlood.w;
  #endif
  return sum;
}
#include <common>`;

const FRAG = /* glsl */ `if ( uNight > 0.01 ) outgoingLight += diffuseColor.rgb * riverLamps( normal ) * uNight;
#include <opaque_fragment>`;

export class NightLights {
  private lamps: Lamp[] = [];
  private halos: number[] = [];
  private uP = { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(0, -1e4, 0, 1)) };
  private uC = { value: Array.from({ length: SLOTS }, () => new THREE.Vector3()) };
  private uView = { value: 540 };
  private uFlood = { value: new THREE.Vector4(0, 0, 0, 1.5) };
  private cache = new Map<string, THREE.Material>();
  private near: number[] = new Array(SLOTS).fill(-1);
  private nearD = new Float32Array(SLOTS);

  constructor(private quality: Quality) {}

  add(lamps: Lamp[]) {
    this.lamps.push(...lamps);
  }

  /** Soft glow around a visible bulb; `size` is its diameter in metres. */
  halo(x: number, y: number, z: number, size: number, color: number) {
    const c = new THREE.Color(color);
    this.halos.push(x, y, z, size, c.r, c.g, c.b);
  }

  /** All halos as one additive point cloud that fades in at dusk. */
  buildHalos(): THREE.Points {
    const n = this.halos.length / 7;
    const pos = new Float32Array(n * 3), tint = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const [x, y, z, size, r, g, b] = this.halos.slice(i * 7, i * 7 + 7);
      pos.set([x, y, z], i * 3);
      tint.set([r, g, b, size], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 4));
    const m = new THREE.ShaderMaterial({
      uniforms: { uNight: G.uNight, uView: this.uView },
      transparent: true, depthWrite: false, ...GLARE,
      vertexShader: /* glsl */ `
attribute vec4 aTint;
uniform float uNight, uView;
varying vec3 vTint;
void main() {
  vec4 mv = modelViewMatrix * vec4( position, 1.0 );
  // Pulled towards the eye so the glow is not sliced by its own lamp.
  gl_Position = projectionMatrix * ( mv + vec4( normalize( - mv.xyz ) * 0.45, 0.0 ) );
  float d = - mv.z;
  gl_PointSize = uNight < 0.02 ? 0.0 : clamp( aTint.w * uView * projectionMatrix[ 1 ][ 1 ] * 0.5 / max( d, 0.1 ), 0.0, 190.0 );
  vTint = aTint.rgb * uNight * exp( - d * 0.0035 );
}`,
      fragmentShader: /* glsl */ `
varying vec3 vTint;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length( p );
  float a = max( 0.0, 1.0 - r );
  gl_FragColor = vec4( vTint * ( a * a * a * 0.3 + pow( a, 8.0 ) * 0.75 ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    const pts = new THREE.Points(geo, m);
    pts.name = 'river-halos';
    pts.renderOrder = 5;
    const size = new THREE.Vector2();
    pts.onBeforeRender = (r) => {
      const t = r.getRenderTarget();
      this.uView.value = t ? t.height : r.getDrawingBufferSize(size).y;
    };
    return pts;
  }

  /** Height of the ground around the floodlit building. */
  setFlood(y: number) {
    this.uFlood.value.y = y;
  }

  material(name: MatName, floodlit = false): THREE.Material {
    if (PLAIN.has(name) || (this.quality === 'low' && !floodlit)) return mat(name);
    const key = name + (floodlit ? '+' : '');
    let m = this.cache.get(key);
    if (!m) this.cache.set(key, (m = this.inject(matClone(name), floodlit)));
    return m;
  }

  /** Adds the lamps to any standard material. */
  inject<T extends THREE.MeshStandardMaterial>(m: T, floodlit = false): T {
    const base = m.onBeforeCompile;
    const baseKey = m.customProgramCacheKey;
    // On phones the cathedral keeps its warm wash without evaluating the 16 nearby lamps.
    const defines = (floodlit ? '#define RIVER_FLOOD\n' : '') + (this.quality === 'low' ? '#define FLOOD_ONLY\n' : '');
    m.onBeforeCompile = (s, r) => {
      base.call(m, s, r);
      s.uniforms.uNight = G.uNight;
      s.uniforms.uLampP = this.uP;
      s.uniforms.uLampC = this.uC;
      s.uniforms.uFlood = this.uFlood;
      s.vertexShader = s.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <project_vertex>', VERT);
      const pars = s.fragmentShader.includes('uniform float uNight;') ? FRAG_PARS.replace('uniform float uNight;', '') : FRAG_PARS;
      s.fragmentShader = defines + s.fragmentShader.replace('#include <common>', pars).replace('#include <opaque_fragment>', FRAG);
    };
    m.customProgramCacheKey = () => `${baseKey.call(m)}|river${defines}`;
    return m;
  }

  /** Fills the uniform slots with the lamps closest to the viewer. */
  update(eye: THREE.Vector3) {
    if (G.uNight.value < 0.01) return;
    const { near, nearD } = this;
    near.fill(-1);
    nearD.fill(REACH * REACH);
    for (let i = 0; i < this.lamps.length; i++) {
      const l = this.lamps[i];
      const d = (l.x - eye.x) ** 2 + (l.y - eye.y) ** 2 + (l.z - eye.z) ** 2;
      if (d >= nearD[SLOTS - 1]) continue;
      let k = SLOTS - 1;
      while (k > 0 && nearD[k - 1] > d) {
        nearD[k] = nearD[k - 1];
        near[k] = near[k - 1];
        k--;
      }
      nearD[k] = d;
      near[k] = i;
    }
    // The outermost slot always has zero weight, so lamps never pop when they swap places.
    const reach = Math.min(REACH, Math.sqrt(nearD[SLOTS - 1]));
    for (let k = 0; k < SLOTS; k++) {
      const p = this.uP.value[k], c = this.uC.value[k];
      if (near[k] < 0) {
        c.set(0, 0, 0);
        p.set(0, -1e4, 0, 1);
        continue;
      }
      const l = this.lamps[near[k]];
      const f = 1 - smoothstep(reach * 0.72, reach, Math.sqrt(nearD[k]));
      p.set(l.x, l.y, l.z, l.radius);
      c.set(l.color.r * f, l.color.g * f, l.color.b * f);
    }
  }
}
