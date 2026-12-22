/** Uniforms, GLSL snippets and buffers shared by every effect. */
import * as THREE from 'three';
import { G } from '../gfx/globals';

/** The shader clock wraps here, so float32 ages stay sub-millisecond however long the game runs. */
export const CLOCK = 4096;

export interface FxUniforms {
  uClock: { value: number };
  /** Height of the current render target in pixels. */
  uViewH: { value: number };
  /** World wind velocity, m/s. */
  uWindVec: { value: THREE.Vector3 };
  uNight: { value: number };
}

export const createUniforms = (): FxUniforms => ({
  uClock: { value: 0 },
  uViewH: { value: 1080 },
  uWindVec: { value: new THREE.Vector3() },
  uNight: G.uNight,
});

/** Keeps `uViewH` right for both the canvas and a post-processing target. Assign to `onBeforeRender`. */
export function trackViewport(u: FxUniforms): (renderer: THREE.WebGLRenderer) => void {
  return (renderer) => {
    u.uViewH.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
  };
}

export interface FxMaterialOptions {
  name: string;
  uniforms: Record<string, THREE.IUniform>;
  vertex: string;
  fragment: string;
  /** Feed the scene's lights to the shader (see GLSL_LIGHT). */
  lights?: boolean;
  side?: THREE.Side;
  defines?: Record<string, string | number>;
}

/** Premultiplied-alpha material: alpha 0 adds light, alpha 1 covers, anything between is allowed per pixel. */
export function fxMaterial(o: FxMaterialOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: o.name,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...(o.lights ? THREE.UniformsUtils.clone(THREE.UniformsLib.lights) : {}),
      ...o.uniforms,
    },
    defines: o.defines ?? {},
    vertexShader: GLSL_VERTEX + o.vertex,
    fragmentShader: GLSL_FRAGMENT + (o.lights ? GLSL_LIGHT : '') + o.fragment,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    fog: true,
    lights: !!o.lights,
    side: o.side ?? THREE.DoubleSide,
  });
}

const GLSL_VERTEX = /* glsl */ `
uniform float uClock, uViewH;
uniform vec3 uWindVec;

/** Projects a point but depth-tests it as if it were \`bias\` metres nearer: decals never z-fight nor sink into curbs. */
vec4 fxProject(vec3 world, float bias) {
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vec4 clip = projectionMatrix * mv;
  float z = min(mv.z + bias, -0.2);
  vec2 zw = vec2(projectionMatrix[2][2] * z + projectionMatrix[3][2], projectionMatrix[2][3] * z + projectionMatrix[3][3]);
  clip.z = zw.x / zw.y * clip.w;
  return clip;
}

/** World size of one pixel at the given distance. */
float fxPixel(float dist) {
  return 2.0 * dist / (projectionMatrix[1][1] * uViewH);
}
`;

const GLSL_FRAGMENT = /* glsl */ `
uniform float uClock, uNight;
#ifdef USE_FOG
  uniform vec3 fogColor;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear, fogFar;
  #endif
#endif

// Energy of self-lit things. Straight to the canvas hues must stay below the tone curve's shoulder;
// an HDR target wants enough light above 1 to feed the bloom.
#ifdef TONE_MAPPING
  const float FX_POWER = 1.0;
#else
  const float FX_POWER = 1.9;
#endif

float fxSat(float v) { return clamp(v, 0.0, 1.0); }

/** The game's AgX curve bleaches bright hues, so on the HDR path lights go in purer than they should come out. */
vec3 fxVivid(vec3 c, float power) {
  #ifdef TONE_MAPPING
    return c;
  #else
    float peak = max(max(c.r, c.g), max(c.b, 0.0001));
    vec3 hue = c / peak;
    return hue * sqrt(hue) * (peak * power);
  #endif
}

/** 1 below the limit, 0 above, blended over +-soft. */
float fxBelow(float v, float limit, float soft) { return 1.0 - smoothstep(limit - soft, limit + soft, v); }

/** Final colour: \`cover\` is opacity, \`add\` moves it from alpha blending (0) to pure light (1). */
vec4 fxOut(vec3 color, float cover, float add, float dist) {
  float fog = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      // Same distance law as src/gfx/fog.ts, without its directional part.
      fog = 1.0 - exp(-fogDensity * dist * dist / (dist + 60.0));
    #else
      fog = smoothstep(fogNear, fogFar, dist);
    #endif
    color = mix(color, fogColor, fog * (1.0 - add));
  #endif
  vec4 texel = vec4(clamp(color, 0.0, 48.0), 1.0);
  #ifdef TONE_MAPPING
    texel.rgb = toneMapping(texel.rgb);
  #endif
  texel = linearToOutputTexel(texel);
  cover = fxSat(cover) * (1.0 - fog * add);
  return vec4(texel.rgb * cover, cover * (1.0 - add));
}

float fxHash(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334677u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334677u;
  return float(n ^ (n >> 15)) * (1.0 / 4294967295.0);
}

float fxNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fxHash(i), fxHash(i + vec2(1.0, 0.0)), f.x), mix(fxHash(i + vec2(0.0, 1.0)), fxHash(i + 1.0), f.x), f.y);
}
`;

const GLSL_LIGHT = /* glsl */ `
struct FxLamp { vec3 direction; vec3 color; };
struct FxHemi { vec3 direction; vec3 skyColor; vec3 groundColor; };
uniform vec3 ambientLightColor;
#if NUM_SUN_LIGHTS > 0
  uniform FxLamp sunLights[ NUM_SUN_LIGHTS ];
#endif
#if NUM_DIR_LIGHTS > 0
  uniform FxLamp directionalLights[ NUM_DIR_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
  uniform FxHemi hemisphereLights[ NUM_HEMI_LIGHTS ];
#endif

/** Strongest directional light of the scene, in view space. */
FxLamp fxSun() {
  FxLamp s = FxLamp(vec3(0.0, 1.0, 0.0), vec3(0.0));
  #if NUM_SUN_LIGHTS > 0
    for (int i = 0; i < NUM_SUN_LIGHTS; i++) if (sunLights[i].color.g > s.color.g) s = sunLights[i];
  #endif
  #if NUM_DIR_LIGHTS > 0
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) if (directionalLights[i].color.g > s.color.g) s = directionalLights[i];
  #endif
  return s;
}

/** Sky and bounce light arriving from direction n (view space). */
vec3 fxSky(vec3 n) {
  vec3 c = ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
    for (int i = 0; i < NUM_HEMI_LIGHTS; i++)
      c += mix(hemisphereLights[i].groundColor, hemisphereLights[i].skyColor, 0.5 + 0.5 * dot(n, hemisphereLights[i].direction));
  #endif
  return c * 1.4;
}
`;

/** Ring buffer of instances that uploads only what changed since the last draw. */
export class InstanceRing {
  readonly data: Float32Array;
  readonly buffer: THREE.InstancedInterleavedBuffer;
  /** Slot the next instance goes to. */
  head = 0;
  /** Slots written since the last reset: draw this many. */
  used = 0;
  private first = 0;
  private dirty = 0;
  private ranges = [{ start: 0, count: 0 }, { start: 0, count: 0 }];

  constructor(readonly capacity: number, readonly stride: number) {
    this.data = new Float32Array(capacity * stride);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, stride);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    this.buffer.onUpload(() => {
      this.dirty = 0;
    });
  }

  attribute(size: number, offset: number): THREE.InterleavedBufferAttribute {
    return new THREE.InterleavedBufferAttribute(this.buffer, size, offset);
  }

  /** Claims the next slot, overwriting the oldest once full. */
  next(): number {
    const i = this.head;
    if (this.dirty === 0) this.first = i;
    if (this.dirty < this.capacity) this.dirty++;
    this.head = (i + 1) % this.capacity;
    if (this.used <= i) this.used = i + 1;
    return i;
  }

  /** Marks an already claimed (recent) slot as modified. */
  touch(i: number): void {
    const back = (this.head - i + this.capacity) % this.capacity || this.capacity;
    if (back > this.dirty) {
      this.dirty = back;
      this.first = i;
    }
  }

  /** Schedules the upload. Call once per frame. */
  commit(): void {
    if (this.dirty === 0) return;
    const { ranges, stride, capacity } = this;
    const list = this.buffer.updateRanges;
    list.length = 0;
    const tail = Math.min(this.dirty, capacity - this.first);
    ranges[0].start = this.first * stride;
    ranges[0].count = tail * stride;
    list.push(ranges[0]);
    if (tail < this.dirty) {
      ranges[1].start = 0;
      ranges[1].count = (this.dirty - tail) * stride;
      list.push(ranges[1]);
    }
    this.buffer.needsUpdate = true;
  }

  reset(): void {
    this.head = this.used = this.first = this.dirty = 0;
  }
}

/** Unit quad with corners at +-1, to be instanced. */
export function quadGeometry(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** Octagon around the unit circle: a sprite card without the empty corners, which cost fill rate for nothing. */
export function spriteGeometry(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  const k = Math.SQRT2 - 1;
  const ring = [-k, -1, k, -1, 1, -k, 1, k, k, 1, -k, 1, -1, k, -1, -k];
  const pos: number[] = [];
  for (let i = 0; i < ring.length; i += 2) pos.push(ring[i], ring[i + 1], 0);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  return g;
}

/** Effects live in world space: no matrix work, no culling by the renderer. */
export function fxMesh(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, order: number): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.name = name;
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.renderOrder = order;
  m.visible = false;
  return m;
}
