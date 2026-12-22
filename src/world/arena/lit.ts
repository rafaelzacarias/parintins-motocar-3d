/**
 * Local lighting for the landmarks. Floodlights and show lights are analytic: every material used by a landmark is a
 * patched clone that adds eight coloured area lights, so the rest of the city never pays for extra scene lights.
 */
import * as THREE from 'three';
import { G } from '../../gfx/globals';
import { matClone, type MatName } from '../../gfx/materials';

const COUNT = 8;
/** Self-lit or see-through materials keep the shared instance. */
const SKIP = new Set<string>(['glass', 'windowDark', 'windowLit', 'lampGlow']);

const LIGHT_PARS = /* glsl */ `
uniform vec4 uLP[${COUNT}];
uniform vec3 uLC[${COUNT}];
uniform float uLOn;
vec3 rigLight(vec3 wp, vec3 wn) {
  vec3 s = vec3(0.);
  for (int i = 0; i < ${COUNT}; i++) {
    vec3 L = uLP[i].xyz - wp;
    float d2 = dot(L, L);
    float a = max(0., 1. - d2 / (uLP[i].w * uLP[i].w));
    s += uLC[i] * a * a * (.28 + .72 * max(0., dot(wn, L) * inversesqrt(d2 + .01)));
  }
  return s;
}
`;
const LIGHT_MAIN = /* glsl */ `
#include <lights_fragment_end>
if (uLOn > .001) totalEmissiveRadiance += diffuseColor.rgb * uLOn * rigLight(cameraPosition - vViewPosition * mat3(viewMatrix), normal * mat3(viewMatrix));
`;

type Shader = THREE.WebGLProgramParametersWithUniforms;

/** Runs `extra` after whatever the source material already does to its shader. */
export function patch(m: THREE.Material, key: string, extra: (s: Shader) => void) {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (s, r) {
    prev.call(this, s, r);
    extra(s);
  };
  m.customProgramCacheKey = function () {
    return key + prevKey.call(this);
  };
}

export class LightRig {
  readonly u = {
    uLP: { value: Array.from({ length: COUNT }, () => new THREE.Vector4(0, 0, 0, 1)) },
    uLC: { value: Array.from({ length: COUNT }, () => new THREE.Vector3()) },
    uLOn: { value: 0 },
    /** Strength of sculpted emissive accents. */
    uGlow: { value: 0.1 },
    /** Show clock: advances faster when the show heats up. */
    uBeat: { value: 0 },
    uShow: { value: 0 },
    /** Neck sway: amplitude (m), phase. */
    uSway: { value: new THREE.Vector2(0.3, 0) },
    uTime: G.uTime,
    uNight: G.uNight,
  };
  private clones = new Map<string, THREE.MeshStandardMaterial>();
  private sculptMat: THREE.MeshStandardMaterial | null = null;
  private base = Array.from({ length: COUNT }, () => new THREE.Vector3());

  light(i: number, x: number, y: number, z: number, range: number, color: number, power: number): this {
    this.u.uLP.value[i].set(x, y, z, range);
    const c = new THREE.Color(color);
    this.base[i].set(c.r, c.g, c.b).multiplyScalar(power);
    this.u.uLC.value[i].copy(this.base[i]);
    return this;
  }

  /** Scales one light relative to its authored power. */
  dim(i: number, k: number) {
    this.u.uLC.value[i].copy(this.base[i]).multiplyScalar(k);
  }

  attach(s: Shader, body = LIGHT_MAIN) {
    Object.assign(s.uniforms, { uLP: this.u.uLP, uLC: this.u.uLC, uLOn: this.u.uLOn });
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${LIGHT_PARS}\nvoid main() {`).replace('#include <lights_fragment_end>', body);
  }

  mat(name: MatName): THREE.Material {
    let m = this.clones.get(name);
    if (!m) {
      m = matClone(name);
      m.name = name;
      patch(m, 'rig|', (s) => this.attach(s));
      this.clones.set(name, m);
    }
    return m;
  }

  /** Swaps batcher output over to this rig's materials. */
  adopt(g: THREE.Group): THREE.Group {
    for (const o of g.children as THREE.Mesh[]) {
      const name = o.name.split('|')[1];
      if (!SKIP.has(name)) o.material = this.mat(name as MatName);
    }
    return g;
  }

  /** Painted foam, fabric, feathers and gold leaf of the sculptures: driven by vertex colour and the aFx attribute. */
  sculpt(): THREE.MeshStandardMaterial {
    if (this.sculptMat) return this.sculptMat;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
    m.name = 'sculpt';
    patch(m, 'sculpt|', (s) => {
      this.attach(s);
      Object.assign(s.uniforms, { uGlow: this.u.uGlow, uBeat: this.u.uBeat, uSway: this.u.uSway, uTime: this.u.uTime });
      s.vertexShader = s.vertexShader
        .replace('void main() {', `attribute vec4 aFx;\nvarying vec4 vFx;\nvarying vec2 vSUv;\nvarying vec3 vObj;\n${SWAY}\nvoid main() {`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = aFx; vSUv = uv; vObj = position;\ntransformed += swayAt(aFx.w);');
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', `varying vec4 vFx;\nvarying vec2 vSUv;\nvarying vec3 vObj;\nuniform float uGlow;\nuniform float uBeat;\nuniform float uTime;\n${NOISE}\nvoid main() {`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${PATTERNS}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .3, vFx.y);\nif (pat == 1) roughnessFactor = .35;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .9, vFx.y);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vFx.x * uGlow * (.78 + .22 * sin(uBeat * 5. - vSUv.y * 1.1 + vObj.x * .35)) + sparkle);');
    });
    return (this.sculptMat = m);
  }

  /** Depth material that bends exactly like the sculpt shader, so shadows follow the animation. */
  swayDepth(): THREE.MeshDepthMaterial {
    const m = new THREE.MeshDepthMaterial();
    patch(m, 'swayDepth|', (s) => {
      s.uniforms.uSway = this.u.uSway;
      s.vertexShader = s.vertexShader
        .replace('void main() {', `attribute vec4 aFx;\n${SWAY}\nvoid main() {`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += swayAt(aFx.w);');
    });
    return m;
  }
}

const SWAY = /* glsl */ `
uniform vec2 uSway;
vec3 swayAt(float w) {
  float a = uSway.x * w * w;
  return vec3(sin(uSway.y - w * 2.6), .28 * sin(uSway.y * .7 - w * 2. + 1.), .45 * cos(uSway.y * .8 - w * 2.2)) * a;
}`;

/** CPU twin of the shader sway, for parts that ride on the bent neck. */
export function swayAt(out: THREE.Vector3, amp: number, phase: number, w: number): THREE.Vector3 {
  const a = amp * w * w;
  return out.set(Math.sin(phase - w * 2.6) * a, 0.28 * Math.sin(phase * 0.7 - w * 2 + 1) * a, 0.45 * Math.cos(phase * 0.8 - w * 2.2) * a);
}

export const NOISE = /* glsl */ `
float h31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

const PATTERNS = /* glsl */ `
int pat = int(vFx.z + .5);
vec3 sparkle = vec3(0.);
if (pat == 2) {
  float q = vSUv.y * 7. - abs(vSUv.x) * 2.4;
  float k = 1. - smoothstep(.12, .42, fwidth(q));
  float e = abs(fract(q) - .5) * 2.;
  diffuseColor.rgb *= mix(.93, .76 + .3 * e, k) * (.86 + .14 * smoothstep(0., .25, abs(vSUv.x)));
} else if (pat == 1) {
  vec3 c = vObj * 7.;
  float h = h31(floor(c));
  float k = 1. - smoothstep(.3, .9, length(fwidth(c)));
  diffuseColor.rgb *= mix(1., .72 + .56 * h, k);
  sparkle = vec3(pow(.5 + .5 * sin(uTime * (1.5 + h * 4.) + h * 60. + dot(cameraPosition, vec3(.7, .3, .5))), 24.) * k * (.35 + uGlow * .8));
} else if (pat == 3) {
  diffuseColor.rgb *= .84 + .22 * n3(vObj * 5.) + .1 * n3(vObj * 21.) * (1. - smoothstep(.2, .8, length(fwidth(vObj * 21.))));
  vec3 vv = normalize(vViewPosition);
  diffuseColor.rgb += (diffuseColor.rgb * .5 + .025) * pow(1. - abs(dot(normalize(vNormal), vv)), 3.);
} else if (pat == 4) {
  vec2 q = vec2(vSUv.x * 9., vSUv.y * 2.6);
  q.x += .5 * mod(floor(q.y), 2.);
  vec2 f = fract(q) - .5;
  float k = 1. - smoothstep(.2, .7, max(fwidth(q.x), fwidth(q.y)));
  float e = smoothstep(.62, .3, abs(f.x) + abs(f.y) * .9);
  diffuseColor.rgb *= mix(.85, .55 + .55 * e, k);
} else if (pat == 5) {
  // Jaguar coat: broken rings around jittered cell centres.
  vec3 q = vObj * .92, c0 = floor(q);
  float best = 9.; vec3 rel = vec3(0.); float id = 0.;
  for (int i = 0; i < 27; i++) {
    vec3 c = c0 + vec3(float(i % 3), float((i / 3) % 3), float(i / 9)) - 1.;
    vec3 o = c + .5 + .32 * (vec3(h31(c), h31(c + 7.), h31(c + 13.)) * 2. - 1.) - q;
    float d = dot(o, o);
    if (d < best) { best = d; rel = o; id = h31(c + 3.); }
  }
  float r = sqrt(best), w = .04 + fwidth(r);
  float ring = smoothstep(w, 0., abs(r - .31) - .05 - .05 * n3(q * 5.));
  float gap = smoothstep(.42, .5, n3(rel * 7. + id * 40.) + .12);
  float inside = smoothstep(.36, .2, r);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.72, .5, .32), inside);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .01, .008), ring * gap);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .01, .008), smoothstep(.09, .05, r) * step(.55, id));
}`;
