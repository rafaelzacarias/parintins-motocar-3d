/**
 * Spectators by the thousand: a tiny figure (about 115 triangles up close, 30 far away) animated entirely in the vertex
 * shader. They bounce, wave, send a "ola" along the stand, raise coloured cards that draw a giant heart or star, and
 * light their phones at night.
 */
import * as THREE from 'three';
import type { CrowdHandle, CrowdPoint, FrameCtx, Quality } from '../../core/contracts';
import { clamp } from '../../core/math';
import { hash } from '../../core/rng';
import { G } from '../../gfx/globals';
import { crestGlsl } from './shader';

const TAU = Math.PI * 2;
/** Body parts known to the shader. */
const enum Bit { Legs, Torso, Head, Hair, ArmL, ArmR, Card, Phone }

/** position + normal + (part) for one figure. */
function figure(near: boolean): THREE.InstancedBufferGeometry {
  const pos: number[] = [], nor: number[] = [], part: number[] = [], idx: number[] = [];
  const rings = (id: Bit, seg: number, r: [y: number, rx: number, rz: number, x?: number, z?: number][], turn = 0) => {
    const base = pos.length / 3;
    r.forEach(([y, rx, rz, x = 0, z = 0], j) => {
      const a = r[Math.max(0, j - 1)], b = r[Math.min(r.length - 1, j + 1)];
      const slope = (a[1] - b[1]) / (Math.abs(b[0] - a[0]) || 1);
      for (let i = 0; i < seg; i++) {
        const t = (i / seg) * TAU + turn, s = Math.sin(t), c = Math.cos(t);
        pos.push(x + s * rx, y, z + c * rz);
        const l = Math.hypot(s, slope, c);
        nor.push(s / l, slope / l, c / l);
        part.push(id);
      }
    });
    for (let j = 0; j < r.length - 1; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * seg + i, b = base + j * seg + ((i + 1) % seg);
      // Rings run bottom to top; degenerate tips are skipped.
      if (r[j][1] > 1e-4) idx.push(a, b, b + seg);
      if (r[j + 1][1] > 1e-4) idx.push(a, b + seg, a + seg);
    }
  };
  const quad = (id: Bit, w: number, h: number) => {
    const b = pos.length / 3;
    pos.push(-w, -h, 0, w, -h, 0, w, h, 0, -w, h, 0);
    for (let i = 0; i < 4; i++) {
      nor.push(0, 0.3, 0.95);
      part.push(id);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  if (near) {
    rings(Bit.Legs, 6, [[0, 0.13, 0.09], [0.84, 0.165, 0.11]]);
    rings(Bit.Torso, 6, [[0.78, 0.172, 0.118], [1.18, 0.178, 0.115], [1.345, 0.13, 0.085], [1.41, 0.05, 0.05]]);
    rings(Bit.Head, 7, [[1.38, 0.045, 0.045], [1.45, 0.092, 0.09], [1.555, 0.112, 0.112], [1.68, 0.07, 0.075]]);
    rings(Bit.Hair, 7, [[1.565, 0.12, 0.122, 0, -0.018], [1.665, 0.104, 0.108, 0, -0.012], [1.735, 0, 0]], 0.2);
    for (const [id, s] of [[Bit.ArmL, 1], [Bit.ArmR, -1]] as const) rings(id, 4, [[0.77, 0.034, 0.04, s * 0.235], [1.06, 0.042, 0.042, s * 0.215], [1.355, 0.058, 0.055, s * 0.165]], 0.4);
  } else {
    rings(Bit.Legs, 4, [[0, 0.12, 0.08], [0.84, 0.16, 0.11]], 0.78);
    rings(Bit.Torso, 4, [[0.78, 0.2, 0.13], [1.4, 0.13, 0.09]], 0.78);
    rings(Bit.Head, 4, [[1.4, 0.07, 0.07], [1.58, 0.125, 0.12]], 0.78);
    rings(Bit.Hair, 4, [[1.58, 0.13, 0.125], [1.74, 0, 0]], 0.78);
    for (const [id, s] of [[Bit.ArmL, 1], [Bit.ArmR, -1]] as const) rings(id, 3, [[0.77, 0.05, 0.045, s * 0.235], [1.355, 0.055, 0.05, s * 0.165]]);
  }
  quad(Bit.Card, 0.33, 0.27);
  quad(Bit.Phone, 1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(part), 1));
  g.setIndex(idx);
  return g;
}

const vertexPars = /* glsl */ `
attribute float aPart;
// Position and heading; metres along the stand, metres up the slope, seed, team (0 none, 1 red, 2 blue).
attribute vec4 iPos, iFan;
uniform float uTime, uNight, uFestival, uHype, uSeated, uSpan, uTall;
varying vec3 vLoc;
flat varying vec3 vCol;
flat varying vec2 vKind;
vec3 fanPos, fanNor;
${crestGlsl}
float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void fan() {
  float seed = iFan.z, team = iFan.w;
  float a = h1(seed), b = h1(seed + 1.7), c = h1(seed + 3.1), d = h1(seed + 5.3);
  float along = iFan.x + uSpan * .5;
  float beat = uTime * 2.067;
  // The wave runs down the stand, then takes a breather.
  float ola = exp(-pow2((along - mod(uTime * 15., uSpan * 1.25 + 70.) + 15.) / 3.8)) * smoothstep(.2, .45, uHype);
  // Everyone has a threshold; past it they are on their feet with their arms up, never half-way.
  float wild = smoothstep(0., .1, uHype * 1.12 - a * .9);
  // Card choreography: ten seconds out of thirty, flipping from one end to the other.
  float cyc = mod(uTime, 30.) - along * .025;
  float show = smoothstep(12., 12.5, cyc) * (1. - smoothstep(22., 22.5, cyc)) * step(.3, uHype) * step(.5, team) * step(8., uTall);
  float hop = wild * abs(sin(3.14159 * (beat * .5 + step(.5, b) * .5 + c * .06))) * .17 * (1. - show);
  float up = max(max(ola, show), wild * step(.28, c) * (.86 + .14 * sin(beat * 3.14159 + a * 6.28)));
  float stand = uSeated > .5 ? clamp(max(ola, max(show, wild * 1.4 - .1)), 0., 1.) : 1.;
  float sit = 1. - stand;
  float sway = sin(beat * 1.5708 + along * .12) * .055 * (.25 + uHype) * (1. - show);
  float size = (.93 + .16 * b) * (d > .9 ? .74 : 1.);
  vec3 p = position, n = normal;
  float raise = mix(.1 + .1 * sin(uTime * .8 + a * 9.), 2.62 + .24 * sin(beat * 3.14159 + c * 6.28) * (1. - show), smoothstep(.3, .62, up));
  vec3 hand = vec3(.165 + .59 * sin(raise + .12), 1.355 - .59 * cos(raise + .12), .1 * up);
  float glow = 0.;
  vec3 skin = mix(vec3(.6, .33, .175), vec3(.17, .075, .035), b * b);
  vec3 col = skin;
  vec3 teamC = team < 1.5 ? vec3(.66, .008, .012) : vec3(.006, .075, .53);
  vec3 white = vec3(.82, .79, .73);
  vec3 bright = .42 + .4 * cos(6.2832 * (d * 3. + vec3(0., .33, .67)));
  if (aPart < .5) {
    col = c < .35 ? vec3(.03, .055, .14) : c < .6 ? vec3(.02) : c < .8 ? white * .8 : bright * .5;
    float k = p.y / .84;
    p.y *= 1. - .47 * sit;
    p.z += sit * .42 * sin(3.14159 * min(k * .75 + .1, 1.));
  } else {
    p.y -= sit * .39;
    if (aPart < 1.5) col = team > .5 ? (a < .66 ? teamC : a < .88 ? white : vec3(.85, .5, .02)) : bright;
    else if (aPart < 2.5) p.x += sway * .3;
    else if (aPart < 3.5) {
      p.x += sway * .3;
      // Hair, caps in team colours, a few straw hats.
      col = c < .7 ? vec3(.012, .009, .008) * (1. + 3. * a) : team > .5 && c < .9 ? teamC : vec3(.6, .4, .16);
      if (c > .93) p.xz *= 1. + .7 * step(p.y, 1.6 - sit * .39);
    } else if (aPart < 5.5) {
      float s = aPart < 4.5 ? 1. : -1.;
      vec3 o = vec3(s * .165, 1.355 - sit * .39, 0.);
      p -= o;
      p.xy = turn(s * raise) * p.xy;
      n.xy = turn(s * raise) * n.xy;
      p.z += .1 * up * smoothstep(0., .5, length(p.xy));
      p += o;
      col = position.y > 1.2 ? (team > .5 ? (a < .66 ? teamC : a < .88 ? white : vec3(.85, .5, .02)) : bright) : skin;
    } else if (aPart < 6.5) {
      // A card overhead during the choreography, a small flag in one fist otherwise.
      float flag = step(d, .24) * step(.3, up) * (1. - show) * step(.5, team);
      vec2 q = position.xy;
      p = show > .02 ? vec3(q * show * vec2(1.15, 1.1), 0.) + vec3(0., 2.0, .16) : vec3(-hand.x - (q.x + .33) * flag * .9, hand.y + (.3 + q.y * .75) * flag, hand.z + sin(uTime * 9. + q.x * 9. + a * 6.) * .07 * flag * (q.x + .33));
      p.z -= q.y * .35 * show;
      float r = uTall * .36;
      vec2 e = vec2(iFan.x, iFan.y - uTall * .5);
      float in1 = step(crest(e, r, team), 0.), rim = step(abs(crest(e, r, team) - r * .11), r * .11);
      col = mix(teamC, white, in1);
      col = mix(col, vec3(.9, .52, .01), rim * (1. - in1));
      // Small flags are drawn mirrored, so their light has to come from the other side.
      if (show < .02) { col = a < .5 ? teamC : white; n = -n; }
      glow = show * .1 * uNight;
    } else {
      float on = step(a, .4) * step(.55, uNight) * step(-.1, sin(uTime * .35 + c * 40.)) * (1. - show);
      vec3 w = vec3(iPos.xyz) - cameraPosition;
      p = vec3(hand.x, hand.y - sit * .39 + .07, hand.z + .06) + position * (.016 + .0011 * length(w)) * on;
      col = vec3(.85, .93, 1.);
      glow = 2.6 * on * (.75 + .25 * sin(uTime * 7. + c * 50.));
    }
  }
  p.x += sway * p.y * .6;
  p.y += hop;
  p *= size;
  p.xz = turn(-iPos.w) * p.xz;
  n.xz = turn(-iPos.w) * n.xz;
  fanPos = p + iPos.xyz;
  fanNor = n;
  vLoc = position;
  // Stage lights sweep across the stands on festival nights.
  float beam = pow(.5 + .5 * sin(along * .09 - uTime * .8 + iFan.y * .12), 10.) * uFestival * uNight;
  vCol = col * (.86 + .28 * d);
  vKind = vec2(aPart, glow + beam * .55 + (aPart < 6.5 ? .05 * uNight : 0.));
}
`;

const fragmentPars = /* glsl */ `
varying vec3 vLoc;
flat varying vec3 vCol;
flat varying vec2 vKind;
void paintFan(inout vec3 c) {
  c = vCol * (vKind.x > 5.5 ? 1. : mix(.3, 1., smoothstep(.1, 1.15, vLoc.y)));
  if (vKind.x > 1.5 && vKind.x < 2.5 && vLoc.z > .03) {
    vec2 f = vec2(abs(vLoc.x), vLoc.y - 1.565);
    float w = fwidth(vLoc.y) + .002;
    float eye = length((f - vec2(.037, .008)) * vec2(1.15, 1.)) - .0125;
    float mouth = max(length(vec2(f.x, f.y + .03)) - .034, f.y + .042);
    c = mix(c, vec3(.012), clamp(.5 - eye / w, 0., 1.));
    c = mix(c, vec3(.75, .7, .66), clamp(.5 - mouth / w, 0., 1.) * .9);
    c = mix(c, c * .3, clamp(.5 - (abs(f.y - .034 + f.x * .06) - .0035) / w, 0., 1.) * step(abs(f.x - .037), .02));
  }
}
`;

const NEAR: Record<Quality, number> = { low: 14, medium: 24, high: 34, ultra: 48 };
const REACH = 260;

let shapes: [THREE.InstancedBufferGeometry, THREE.InstancedBufferGeometry] | null = null;

class Layer {
  readonly mesh: THREE.Mesh;
  readonly pos: THREE.InstancedBufferAttribute;
  readonly fan: THREE.InstancedBufferAttribute;
  private geo = new THREE.InstancedBufferGeometry();
  n = 0;

  constructor(shape: THREE.InstancedBufferGeometry, cap: number, mat: THREE.Material, sphere: THREE.Sphere) {
    const g = this.geo;
    g.setIndex(shape.getIndex());
    for (const k of Object.keys(shape.attributes)) g.setAttribute(k, shape.getAttribute(k));
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.fan = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.pos);
    g.setAttribute('iFan', this.fan);
    g.instanceCount = 0;
    g.boundingSphere = sphere;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.receiveShadow = true;
    this.mesh.raycast = () => {};
  }

  flush() {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    for (const a of [this.pos, this.fan]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = true;
    }
  }
}

export class Crowd implements CrowdHandle {
  excitement = 0.5;
  density = 1;
  visible = true;
  readonly group = new THREE.Group();
  /** iPos and iFan of everybody, in shuffled order so any prefix is an even sample. */
  private readonly all: Float32Array;
  private readonly count: number;
  private near: Layer;
  private far: Layer;
  private hype = { value: 0.5 };
  private eye = new THREE.Vector3(1e9, 0, 0);
  private shown = -1;
  private readonly reach: number;

  constructor(points: CrowdPoint[], seated: boolean, quality: Quality) {
    this.count = points.length;
    this.reach = NEAR[quality];
    const { data, span, tall } = lay(points);
    this.all = data;
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const p of points) box.expandByPoint(v.set(p.x, p.y + 1, p.z));
    const sphere = points.length ? box.getBoundingSphere(new THREE.Sphere()) : new THREE.Sphere();
    sphere.radius += 3;

    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
    mat.name = 'crowd';
    const uniforms = {
      uTime: G.uTime, uNight: G.uNight, uFestival: G.uFestival, uHype: this.hype, uSeated: { value: seated ? 1 : 0 }, uSpan: { value: span }, uTall: { value: tall },
    };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${vertexPars}`)
        .replace('#include <uv_vertex>', 'fan();\n#include <uv_vertex>')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = fanNor;')
        .replace('#include <begin_vertex>', 'vec3 transformed = fanPos;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${fragmentPars}`)
        .replace('#include <color_fragment>', 'paintFan(diffuseColor.rgb);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vKind.y;');
    };
    mat.customProgramCacheKey = () => 'crowd';
    shapes ??= [figure(true), figure(false)];
    this.near = new Layer(shapes[0], Math.min(this.count, 1400), mat, sphere);
    this.far = new Layer(shapes[1], this.count, mat, sphere);
    this.group.add(this.near.mesh, this.far.mesh);
  }

  update(ctx: FrameCtx) {
    const n = Math.round(this.count * clamp(this.density));
    this.group.visible = this.visible && n > 0;
    if (!this.group.visible) return;
    this.hype.value = clamp(this.excitement);
    const c = ctx.camera.position;
    // Close-up and distant figures are re-sorted only when it could make a difference.
    if (Math.abs(n - this.shown) <= this.count * 0.01 && c.distanceToSquared(this.eye) < 9) return;
    this.shown = n;
    this.eye.copy(c);
    const { near, far, all } = this;
    near.n = far.n = 0;
    const cap = near.pos.count, r2 = this.reach * this.reach;
    for (let i = 0; i < n; i++) {
      const o = i * 8;
      const d2 = (all[o] - c.x) ** 2 + (all[o + 1] - c.y) ** 2 + (all[o + 2] - c.z) ** 2;
      if (d2 > REACH * REACH) continue;
      const l = d2 < r2 && near.n < cap ? near : far;
      const k = l.n++ * 4;
      for (let j = 0; j < 4; j++) {
        l.pos.array[k + j] = all[o + j];
        l.fan.array[k + j] = all[o + 4 + j];
      }
    }
    near.flush();
    far.flush();
  }
}

/** Gives every spectator a coordinate along and up its own stand, per team, so waves and mosaics line up. */
function lay(points: CrowdPoint[]): { data: Float32Array; span: number; tall: number } {
  const data = new Float32Array(points.length * 8);
  const order = points.map((_, i) => i).sort((a, b) => hash(a, 5) - hash(b, 5));
  let span = 1, tall = 1;
  const uv = points.map(() => [0, 0] as [number, number]);
  for (const team of ['garantido', 'caprichoso', null] as const) {
    const ids = order.filter((i) => (points[i].team ?? null) === team);
    if (!ids.length) continue;
    // The point everybody looks at: least-squares crossing of their lines of sight.
    let a = 0, b = 0, d = 0, e = 0, f = 0, mx = 0, mz = 0, hx = 0, hz = 0;
    for (const i of ids) {
      const p = points[i], x = Math.sin(p.heading), z = Math.cos(p.heading);
      a += 1 - x * x;
      b -= x * z;
      d += 1 - z * z;
      e += (1 - x * x) * p.x - x * z * p.z;
      f += (1 - z * z) * p.z - x * z * p.x;
      mx += p.x / ids.length;
      mz += p.z / ids.length;
      hx += x;
      hz += z;
    }
    const det = a * d - b * b;
    const cx = (e * d - b * f) / det, cz = (a * f - b * e) / det;
    const curved = det > 0.02 * ids.length * ids.length && Math.hypot(cx - mx, cz - mz) < 160;
    const hl = Math.hypot(hx, hz) || 1;
    const R = Math.hypot(cx - mx, cz - mz);
    const a0 = Math.atan2(mx - cx, mz - cz);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const i of ids) {
      const p = points[i];
      let u: number;
      if (curved) {
        const t = Math.atan2(p.x - cx, p.z - cz) - a0;
        u = Math.atan2(Math.sin(t), Math.cos(t)) * R;
      } else u = ((p.x - mx) * -hz + (p.z - mz) * hx) / hl;
      uv[i][0] = u;
      uv[i][1] = p.y * 2;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, p.y * 2);
      v1 = Math.max(v1, p.y * 2);
    }
    for (const i of ids) {
      uv[i][0] -= (u0 + u1) / 2;
      uv[i][1] -= v0;
    }
    span = Math.max(span, u1 - u0);
    tall = Math.max(tall, v1 - v0);
  }
  order.forEach((i, k) => {
    const p = points[i];
    data.set([p.x, p.y, p.z, p.heading, uv[i][0], uv[i][1], hash(i, 23) * 97, p.team === 'garantido' ? 1 : p.team === 'caprichoso' ? 2 : 0], k * 8);
  });
  return { data, span, tall };
}
