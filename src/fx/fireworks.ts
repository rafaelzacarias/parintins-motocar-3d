/**
 * Fireworks solved entirely on the GPU: a shell is six vec4 uniforms, and every star of every shell derives its flight
 * from gl_InstanceID. Each star is a ribbon through its own recent positions, so trails bend with drag and gravity.
 */
import * as THREE from 'three';
import { terrainHeight } from '../world/terrain';
import { type FxUniforms, fxMaterial, fxMesh, trackViewport } from './shared';

const SHELLS = 10;
/** Instances per shell used by the climbing rocket (plus one for the flash). */
const TRAIL = 40;
/** Seconds from launch to burst. */
const CLIMB = 0.95;
/** Calls with a position lower than this above ground are launch pads; higher ones are burst points. */
const PAD = 22;

const SHAPE = { peony: 0, ring: 1, heart: 2, star: 3, willow: 4 } as const;
type Shape = keyof typeof SHAPE;
/** Shapes cycle per colour family, so the first red shell is always a heart and the first blue one a star. */
const PROGRAMME: Record<'red' | 'blue' | 'gold' | 'other', Shape[]> = {
  red: ['heart', 'peony', 'ring', 'heart', 'willow'],
  blue: ['star', 'ring', 'peony', 'star', 'willow'],
  gold: ['willow', 'peony', 'ring'],
  other: ['peony', 'ring', 'peony', 'willow'],
};
const LIFE: Record<Shape, number> = { peony: 2.3, ring: 2.4, heart: 2.5, star: 2.5, willow: 3.7 };

export class Fireworks {
  readonly mesh: THREE.Mesh;
  private stars: number;
  private count = 0;
  private shown = { red: 0, blue: 0, gold: 0, other: 0 };
  private uBurst = { value: new Float32Array(SHELLS * 4) };
  private uTint = { value: new Float32Array(SHELLS * 4) };
  private uTail = { value: new Float32Array(SHELLS * 4) };
  private uPad = { value: new Float32Array(SHELLS * 4) };
  private uRight = { value: new Float32Array(SHELLS * 4) };
  private uUp = { value: new Float32Array(SHELLS * 4) };
  private all = [this.uBurst, this.uTint, this.uTail, this.uPad, this.uRight, this.uUp];
  private color = new THREE.Color();
  private hsl = { h: 0, s: 0, l: 0 };

  constructor(stars: number, segments: number, u: FxUniforms) {
    this.stars = stars;
    const g = new THREE.InstancedBufferGeometry();
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= segments; i++) {
      pos.push(-1, i / segments, 0, 1, i / segments, 0);
      if (i < segments) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.instanceCount = 0;
    this.mesh = fxMesh('fx-fireworks', g, fxMaterial({
      name: 'fx-fireworks',
      uniforms: { ...u, uBurst: this.uBurst, uTint: this.uTint, uTail: this.uTail, uPad: this.uPad, uRight: this.uRight, uUp: this.uUp },
      vertex: VERTEX,
      fragment: FRAGMENT,
      defines: { SHELLS, STARS: stars, TRAIL, CLIMB: CLIMB.toFixed(3) },
    }), 10);
    this.mesh.onBeforeRender = trackViewport(u);
  }

  launch(pos: THREE.Vector3, hex: number, size: number, eye: THREE.Vector3): void {
    // With every shell in flight, the oldest one gives way.
    let slot = this.count;
    if (slot === SHELLS) {
      slot = 0;
      for (let i = 1; i < SHELLS; i++) if (this.uBurst.value[i * 4 + 3] > this.uBurst.value[slot * 4 + 3]) slot = i;
    } else this.count++;

    const ground = Math.max(terrainHeight(pos.x, pos.z), 0);
    const jitter = () => (Math.random() * 2 - 1) * 7;
    const fromPad = pos.y - ground < PAD;
    const bx = pos.x + (fromPad ? jitter() : 0), bz = pos.z + (fromPad ? jitter() : 0);
    const by = fromPad ? pos.y + 46 + Math.random() * 20 + size * 8 : pos.y;
    const px = pos.x + (fromPad ? 0 : jitter()), pz = pos.z + (fromPad ? 0 : jitter());
    const py = fromPad ? pos.y : Math.max(ground, pos.y - 80);

    this.color.setHex(hex).getHSL(this.hsl);
    const { h, s } = this.hsl;
    const family = s < 0.3 ? 'other' : h > 0.9 || h < 0.045 ? 'red' : h > 0.5 && h < 0.72 ? 'blue' : h > 0.07 && h < 0.18 ? 'gold' : 'other';
    const shape = PROGRAMME[family][this.shown[family]++ % PROGRAMME[family].length];

    const o = slot * 4;
    this.uBurst.value.set([bx, by, bz, 0], o);
    this.uTint.value.set([this.color.r, this.color.g, this.color.b, 15.5 * size], o);
    this.color.setHex(family === 'red' ? 0xffb52e : family === 'blue' ? 0xc8f0ff : family === 'gold' ? 0xff6a1c : 0xffe2a0);
    this.uTail.value.set([this.color.r, this.color.g, this.color.b, SHAPE[shape]], o);
    this.uPad.value.set([px, py, pz, Math.floor(Math.random() * 60000)], o);
    // Flat figures face the audience, a touch off upright.
    let rx = eye.z - bz, rz = -(eye.x - bx);
    const l = Math.hypot(rx, rz) || 1;
    rx /= l;
    rz /= l;
    const roll = (Math.random() * 2 - 1) * 0.14, cr = Math.cos(roll), sr = Math.sin(roll);
    this.uRight.value.set([rx * cr, sr, rz * cr, LIFE[shape]], o);
    this.uUp.value.set([-rx * sr, cr, -rz * sr, 0], o);
  }

  update(dt: number): void {
    const age = this.uBurst.value;
    for (let i = 0; i < this.count; i++) {
      age[i * 4 + 3] += dt;
      if (age[i * 4 + 3] < CLIMB + this.uRight.value[i * 4 + 3] * 1.15) continue;
      // Keep live shells packed at the front.
      this.count--;
      for (let k = 0; k < this.all.length; k++) this.all[k].value.copyWithin(i * 4, this.count * 4, this.count * 4 + 4);
      i--;
    }
    this.mesh.visible = this.count > 0;
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.count * this.stars;
  }

  clear(): void {
    this.count = 0;
    this.mesh.visible = false;
  }
}

const VERTEX = /* glsl */ `
uniform vec4 uBurst[SHELLS];  // burst point, seconds since launch
uniform vec4 uTint[SHELLS];   // main colour, radius
uniform vec4 uTail[SHELLS];   // late colour, shape
uniform vec4 uPad[SHELLS];    // launch point, seed
uniform vec4 uRight[SHELLS];  // figure plane, star life
uniform vec4 uUp[SHELLS];
out vec3 vUv;                 // across, share of the trail, widths behind the head
out float vDist;
flat out vec4 vLight;         // rgb, brightness (negative = flash quad)

const float TAU = 6.2831853;

/** Three uniform randoms per (star, shell). */
vec3 dice(int i, float seed) {
  uvec3 v = uvec3(uint(i), uint(seed), 77u) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v) * (1.0 / 4294967296.0);
}

vec3 flight(vec3 v0, float t, float k, float g) {
  float e = (1.0 - exp(-k * t)) / k;
  return v0 * e - vec3(0.0, g / k * (t - e), 0.0);
}

vec3 climb(int s, float t) {
  float x = clamp(t / CLIMB, 0.0, 1.0);
  vec3 p = mix(uPad[s].xyz, uBurst[s].xyz, 1.0 - pow(1.0 - x, 1.7));
  return p + uRight[s].xyz * sin(x * 13.0 + uPad[s].w) * 0.5 * (1.0 - x);
}

vec2 heart(float a) {
  float s = sin(a);
  return vec2(16.0 * s * s * s, 13.0 * cos(a) - 5.0 * cos(2.0 * a) - 2.0 * cos(3.0 * a) - cos(4.0 * a) + 2.0) / 16.0;
}

vec2 pentagram(float f) {
  float u = f * 10.0, i = floor(u);
  float a0 = i * TAU / 10.0, a1 = (i + 1.0) * TAU / 10.0;
  float r0 = mod(i, 2.0) < 0.5 ? 1.08 : 0.44, r1 = mod(i, 2.0) < 0.5 ? 0.44 : 1.08;
  return mix(vec2(sin(a0), cos(a0)) * r0, vec2(sin(a1), cos(a1)) * r1, u - i);
}

void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  int s = gl_InstanceID / STARS, i = gl_InstanceID - s * STARS;
  float age = uBurst[s].w, t = age - CLIMB, back = position.y;
  float R = uTint[s].w, shape = uTail[s].w;
  vec3 dieA = dice(i, uPad[s].w), dieB = dice(i + 9000, uPad[s].w);
  vec3 p, along, lead;
  float width, power;
  vec3 tint;
  bool flash = false;

  if (i == 0) {
    // Burst flash, folded out of the ribbon into a quad.
    if (t < 0.0 || t > 2.2) return;
    flash = true;
    vec3 f = normalize(cameraPosition - uBurst[s].xyz);
    vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f) + vec3(1e-4, 0.0, 0.0));
    float size = R * (1.15 + min(t, 0.5) * 0.9);
    p = uBurst[s].xyz + (r * position.x + cross(f, r) * (back * 2.0 - 1.0)) * size;
    // A blink of white, then smoke lit by the stars.
    power = exp(-t * 9.0) + 0.2 * exp(-t * 1.6) * (1.0 - smoothstep(1.2, 2.2, t));
    tint = mix(uTint[s].rgb, vec3(1.0), 0.5 * exp(-t * 14.0));
    vUv = vec3(position.x, back * 2.0 - 1.0, 0.0);
  } else if (i <= TRAIL) {
    // Rocket: a comet head and the sparks it sheds.
    if (age > CLIMB + 0.5) return;
    if (i == 1) {
      if (t > 0.0) return;
      p = climb(s, age - back * 0.13);
      lead = climb(s, age);
      along = climb(s, age + 0.02) - climb(s, age - 0.02);
      power = 1.5;
      width = 0.75;
      tint = vec3(1.0, 0.72, 0.34);
    } else {
      float born = (float(i) - 2.0 + dieA.x) / float(TRAIL - 1) * CLIMB, old = age - born;
      if (old < 0.0 || old > 0.5) return;
      lead = climb(s, born) + (dieB - 0.5) * vec3(3.4, 1.0, 3.4) * old - vec3(0.0, 2.0 * old + 4.0 * old * old, 0.0);
      p = lead - vec3(0.0, back * 1.1, 0.0);
      along = vec3(0.0, 1.0, 0.0);
      power = (1.0 - old * 2.0) * (0.4 + 0.7 * dieA.y);
      width = 0.34;
      tint = mix(vec3(1.0, 0.62, 0.2), uTint[s].rgb, 0.25);
    }
  } else {
    if (t < 0.0) return;
    int j = i - TRAIL - 1, n = STARS - TRAIL - 1;
    float life = uRight[s].w * (0.72 + 0.34 * dieA.z), x = t / life;
    if (x >= 1.0) return;
    // A dark glitter tick hides the entire ribbon, not just its head.
    power = (1.0 + 0.8 * exp(-t * 6.0)) * (1.0 - smoothstep(0.6, 1.0, x));
    float tick = fract(sin(dot(vec2(floor(t * 16.0 + dieB.z * 8.0), float(j)), vec2(12.9898, 78.233))) * 43758.547);
    power *= mix(1.0, step(0.45, tick) * 1.9, smoothstep(0.42, 0.7, x));
    if (power == 0.0) return;
    float f = (float(j) + 0.5) / float(n);
    float y = 1.0 - 2.0 * f, a = float(j) * 2.3999632, q = sqrt(max(0.0, 1.0 - y * y));
    vec3 dir = vec3(q * cos(a), y, q * sin(a));
    vec3 right = uRight[s].xyz, up = uUp[s].xyz, ahead = cross(right, up);
    float drag = 1.75, gravity = 3.8, trail = 0.42, speed = 0.94 + 0.1 * dieA.x;
    vec3 late = uTail[s].rgb;
    tint = uTint[s].rgb;

    if (shape < 0.5) {
      // Peony with a contrasting heart.
      if (j % 4 == 0) { speed *= 0.46; tint = late; late = uTint[s].rgb; }
    } else if (shape < 1.5) {
      if (j % 5 < 2) {
        float b = TAU * dieB.x;
        dir = right * cos(b) + (up * 0.42 + ahead * 0.9) * sin(b);
        speed *= 1.3;
        trail = 0.24;
      } else { speed *= 0.62; tint = mix(tint, late, 0.75); }
    } else if (shape < 3.5) {
      // Figures: two nested outlines and a dusting inside, kept thin and slow so they stay readable.
      float g = fract(float(j) * 0.6180340);
      vec2 o = shape < 2.5 ? heart(TAU * g) : pentagram(g);
      int layer = j % 7;
      float k = layer < 5 ? 1.0 : layer == 5 ? 0.6 : sqrt(dieB.y) * 0.85;
      if (layer >= 5) tint = mix(tint, late, 0.55);
      dir = (right * o.x + up * o.y) * k + ahead * (dieA.y - 0.5) * 0.08;
      speed = 0.98 + 0.04 * dieA.x;
      trail = 0.2;
      gravity = 1.5;
      drag = 2.3;
    } else {
      // Willow: long golden branches that droop.
      dir = normalize(dir + vec3(0.0, 0.35, 0.0));
      speed *= 0.86 + 0.3 * dieB.y;
      drag = 1.25;
      gravity = 5.2;
      trail = 0.95;
    }

    vec3 v0 = dir * speed * R * drag;
    float then = max(t - back * min(trail, t), 0.0);
    p = uBurst[s].xyz + flight(v0, then, drag, gravity);
    lead = uBurst[s].xyz + flight(v0, t, drag, gravity);
    along = v0 * exp(-drag * then) - vec3(0.0, gravity / drag * (1.0 - exp(-drag * then)) + 0.01, 0.0);

    tint = mix(vec3(1.0, 0.95, 0.85), tint, smoothstep(0.0, 0.1, x));
    tint = mix(tint, late, smoothstep(0.55, 0.92, x) * 0.75);
    width = R * 0.034;
  }

  vDist = distance(cameraPosition, p);
  if (!flash) {
    float w = max(width, fxPixel(vDist) * 2.6);
    power *= mix(1.0, width / w, 0.4);
    vec3 dirV = normalize(along + vec3(0.0, 1e-4, 0.0));
    vec3 side = cross(dirV, normalize(cameraPosition - p));
    side /= max(length(side), 0.05);
    bool nose = back < 0.001;
    vUv = vec3(position.x, back, nose ? -1.0 : distance(p, lead) / w);
    p += side * position.x * w + (nose ? dirV * w : vec3(0.0));
  }
  vLight = vec4(tint, flash ? -power : power);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
in vec3 vUv;
in float vDist;
flat in vec4 vLight;

void main() {
  float a;
  vec3 color = vLight.rgb;
  if (vLight.w < 0.0) {
    float g = max(0.0, 1.0 - length(vUv.xy));
    a = g * g * (0.35 + 0.65 * g) * -vLight.w;
  } else {
    // A small hot head in a coloured glow, dragging a thin tail.
    float x = vUv.x * vUv.x, d = x + vUv.z * vUv.z;
    float edge = 1.0 - smoothstep(0.5, 1.0, abs(vUv.x));
    float tail = (1.0 - vUv.y) * (1.0 - vUv.y);
    float core = exp(-d * 26.0);
    a = core + exp(-d * 5.5) * 0.42 + (exp(-x * 60.0) * 0.75 + exp(-x * 9.0) * 0.16) * tail * edge;
    a *= vLight.w;
    // Hue lives near 1; energy beyond that goes to bloom and to a paler heart.
    color = color * (1.5 + 0.9 * core) + vec3(1.0, 0.95, 0.85) * core * 0.9;
    color *= max(a, 1.0) * FX_POWER;
  }
  if (a < 0.004) discard;
  gl_FragColor = fxOut(color, a, 1.0, vDist * 0.35);
}
`;
