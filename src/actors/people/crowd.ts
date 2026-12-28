/**
 * Spectators by the thousand: a tiny figure (about 150 triangles up close, 50 far away, 30 across town) animated entirely in
 * the vertex shader. They bounce, wave, send a "ola" along the stand, raise coloured cards that draw a giant heart or star, and
 * light their phones at night.
 *
 * Crowds the player drives past (`near`) hand their closest members over to closeups.ts: inside the swap radius the
 * figure dissolves into a full character with the same outfit, size and mood.
 */
import * as THREE from 'three';
import type { CrowdHandle, CrowdPoint, FrameCtx, Quality, Team } from '../../core/contracts';
import { clamp } from '../../core/math';
import { hash } from '../../core/rng';
import { G } from '../../gfx/globals';
import { inkShare } from '../../gfx/ink';
import type { danceStep } from './clips';
import { type Design, sketch, spectator, TEAM_COLOR } from './looks';
import { crestGlsl, sharedGlsl } from './shader';

const TAU = Math.PI * 2;
/** Width of the ring in which a figure dissolves into a full character, metres. */
export const BAND = 1.6;
const BAND_GLSL = BAND.toFixed(3);
/** The last random number (0..63) from which a spectator is a child. */
const KID = 58;
/** Body parts known to the shader. */
const enum Bit { Legs, Torso, Head, Hair, ArmL, ArmR, Card, Phone }

type Detail = 'near' | 'far' | 'speck';

/** position + normal + (part) for one figure. */
function figure(detail: Detail): THREE.InstancedBufferGeometry {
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
  /** An arm as a single blade, turned halfway so that it shows from the front and from the side. */
  const blade = (id: Bit, s: number) => {
    const b = pos.length / 3;
    pos.push(s * 0.195, 0.77, -0.04, s * 0.275, 0.77, 0.04, s * 0.215, 1.355, 0.05, s * 0.115, 1.355, -0.05);
    for (let i = 0; i < 4; i++) {
      nor.push(s * 0.7, 0, 0.7);
      part.push(id);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  if (detail === 'near') {
    for (const s of [1, -1]) rings(Bit.Legs, 4, [[0, 0.052, 0.1, s * 0.088, 0.032], [0.42, 0.06, 0.066, s * 0.09], [0.84, 0.088, 0.108, s * 0.08]], 0.78);
    rings(Bit.Torso, 6, [[0.78, 0.17, 0.116], [1.3, 0.168, 0.108], [1.41, 0.05, 0.05]]);
    rings(Bit.Head, 6, [[1.38, 0.045, 0.045], [1.46, 0.084, 0.086], [1.575, 0.129, 0.122], [1.72, 0.105, 0.1]]);
    rings(Bit.Hair, 6, [[1.59, 0.138, 0.13, 0, -0.03], [1.71, 0.124, 0.122, 0, -0.012], [1.795, 0, 0]], 0.2);
    for (const [id, s] of [[Bit.ArmL, 1], [Bit.ArmR, -1]] as const) rings(id, 4, [[0.77, 0.034, 0.04, s * 0.235], [1.06, 0.042, 0.042, s * 0.215], [1.355, 0.058, 0.055, s * 0.165]], 0.4);
  } else if (detail === 'speck') {
    rings(Bit.Legs, 3, [[0, 0.143, 0.08], [0.84, 0.166, 0.1]]);
    rings(Bit.Torso, 3, [[0.78, 0.2, 0.13], [1.4, 0.13, 0.09]]);
    rings(Bit.Head, 3, [[1.4, 0.07, 0.07], [1.6, 0.14, 0.13]]);
    rings(Bit.Hair, 3, [[1.6, 0.145, 0.135], [1.79, 0, 0]]);
    blade(Bit.ArmL, 1);
    blade(Bit.ArmR, -1);
  } else {
    for (const s of [1, -1]) rings(Bit.Legs, 3, [[0, 0.055, 0.08, s * 0.088], [0.84, 0.086, 0.1, s * 0.08]]);
    rings(Bit.Torso, 4, [[0.78, 0.2, 0.13], [1.4, 0.13, 0.09]], 0.78);
    rings(Bit.Head, 4, [[1.4, 0.07, 0.07], [1.6, 0.14, 0.13]], 0.78);
    rings(Bit.Hair, 4, [[1.6, 0.145, 0.135], [1.79, 0, 0]], 0.78);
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
// Position and heading; metres along the stand, metres up the slope, four 6-bit random numbers, team * 4 + size;
// packed colours, see sketch() in looks.ts.
attribute vec4 iPos, iFan, iLook;
uniform float uTime, uNight, uFestival, uHype, uSeated, uSpan, uTall, uStreet, uSwap, uMusicBeat;
uniform vec4 uStep; // Left and right ankle x, hip x, signed foot lift.
uniform vec3 uEye;
varying vec3 vLoc;
flat varying vec3 vCol, vKind;
vec3 fanPos, fanNor;
${crestGlsl}
${sharedGlsl}
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void fan() {
  vec4 rnd = fract(floor(iFan.z / vec4(1., 64., 4096., 262144.)) / 64.);
  float a = rnd.x, b = rnd.y, c = rnd.z, d = rnd.w;
  float team = floor(iFan.w / 4.), size = iFan.w - team * 4.;
  // Same formula as CloseUps.perform(): whatever dissolves here appears there.
  float dist = distance(iPos.xyz + vec3(0., .9, 0.), uEye);
  float gone = clamp((uSwap - dist) / ${BAND_GLSL}, 0., 1.);
  float along = iFan.x + uSpan * .5;
  float beat = uMusicBeat;
  // The wave runs down the stand, then takes a breather.
  float ola = exp(-pow2((along - mod(uTime * 15., uSpan * 1.25 + 70.) + 15.) / 3.8)) * smoothstep(.2, .45, uHype);
  // Everyone has a threshold; past it they are on their feet with their arms up, never half-way.
  float wild = smoothstep(0., .1, uHype * 1.12 - a * .9);
  // Card choreography: ten seconds out of thirty, flipping from one end to the other.
  float cyc = mod(uTime, 30.) - along * .025;
  float show = smoothstep(12., 12.5, cyc) * (1. - smoothstep(22., 22.5, cyc)) * step(.3, uHype) * step(.5, team) * step(8., uTall);
  // The same fans dance here and in closeups.ts. Take smaller steps in the packed stands.
  float activeFan = wild * (1. - show);
  float dance = activeFan * (1. - step(.28, c));
  float travel = dance * mix(.4, 1., uStreet);
  float hop = (activeFan - dance) * abs(sin(3.14159 * (beat * .5 + step(.5, b) * .5 + c * .06))) * .17;
  float dip = dance * (.05 + .03 * pow2(cos(beat * 3.14159)));
  float up = max(max(ola, show), wild * step(.28, c) * (.86 + .14 * sin(beat * 3.14159 + a * 6.28)));
  float stand = uSeated > .5 ? clamp(max(ola, max(show, wild * 1.4 - .1)), 0., 1.) : 1.;
  float sit = 1. - stand;
  float sway = sin(beat * 1.5708 + along * .12) * .055 * (.25 + uHype) * (1. - show - dance);
  vec3 p = position, n = normal;
  float arm = aPart == 4. || aPart == 7. ? 1. : -1.;
  float rest = mix(.1 + .1 * sin(uTime * .8 + a * 9.), .96 + .59 * arm * cos(beat * 3.14159), dance);
  float raise = mix(rest, 2.62 + .24 * sin(beat * 3.14159 + c * 6.28) * (1. - show), smoothstep(.3, .62, up));
  vec3 hand = vec3(.165 + .59 * sin(raise + .12), 1.355 - .59 * cos(raise + .12), .1 * up);
  float glow = 0.;
  vec3 skin = hexc(abs(iLook.x)), shirt = hexc(abs(iLook.y));
  vec3 col = skin;
  vec3 teamC = team < 1.5 ? vec3(.66, .008, .012) : vec3(.006, .075, .53);
  vec3 white = vec3(.82, .79, .73);
  if (aPart < .5) {
    col = iLook.z < 0. && position.y < .6 ? skin : hexc(abs(iLook.z));
    float k = p.y / .84;
    p.y *= 1. - .47 * sit;
    p.z += sit * .42 * sin(3.14159 * min(k * .75 + .1, 1.));
    float side = sign(position.x);
    float foot = side > 0. ? uStep.x : uStep.y;
    p.x += travel * (1. - k) * (foot - side * .088 - uStep.z);
    float stamp = (activeFan - dance) * max(0., sin(beat * 3.14159) * side);
    p.y += (1. - k) * (dip + .08 * (stamp + dance * max(0., uStep.w * side)));
  } else {
    // Children have large heads.
    if (size < .8 && aPart > 1.5 && aPart < 3.5) p = vec3(0., 1.38, 0.) + (p - vec3(0., 1.38, 0.)) * 1.32;
    p.y -= sit * .39;
    if (aPart < 1.5) col = shirt;
    else if (aPart < 2.5) p.x += sway * .3;
    else if (aPart < 3.5) {
      p.x += sway * .3;
      col = hexc(abs(iLook.w));
      // Brim of a straw hat.
      if (iLook.w < 0.) p.xz *= 1. + .7 * step(position.y, 1.6);
    } else if (aPart < 5.5) {
      float s = aPart < 4.5 ? 1. : -1.;
      vec3 o = vec3(s * .165, 1.355 - sit * .39, 0.);
      p -= o;
      p.xy = turn(s * raise) * p.xy;
      n.xy = turn(s * raise) * n.xy;
      p.z += .1 * up * smoothstep(0., .5, length(p.xy));
      p += o;
      col = position.y > 1.2 && iLook.y > 0. ? shirt : skin;
    } else if (aPart < 6.5) {
      // A card overhead during the choreography, a small flag in one fist otherwise.
      float flag = step(iLook.x, 0.) * step(.3, up) * (1. - show) * step(.5, team);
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
      // In the street they are put away before the figure turns into a full character.
      on *= mix(1., smoothstep(uSwap + 1., uSwap + 8., dist), uStreet);
      p = vec3(hand.x, hand.y - sit * .39 + .07, hand.z + .06) + position * (.016 + .0011 * distance(iPos.xyz, cameraPosition)) * on;
      col = vec3(.85, .93, 1.);
      glow = 2.6 * on * (.75 + .25 * sin(uTime * 7. + c * 50.));
    }
  }
  p.x += sway * p.y * .6 + travel * uStep.z;
  p.y += hop - dip;
  p *= size;
  p.xz = turn(-iPos.w) * p.xz;
  n.xz = turn(-iPos.w) * n.xz;
  fanPos = p * step(gone, .999) + iPos.xyz;
  fanNor = n;
  vLoc = position;
  // Stage lights sweep across the stands on festival nights.
  float beam = pow(.5 + .5 * sin(along * .09 - uTime * .8 + iFan.y * .12), 10.) * uFestival * uNight * (1. - uStreet);
  vCol = col * mix(.86 + .28 * d, 1., uStreet);
  vKind = vec3(aPart, glow + beam * .55 + (aPart < 6.5 ? .05 * uNight : 0.), gone);
}
`;

const fragmentPars = /* glsl */ `
uniform float uStreet;
varying vec3 vLoc;
flat varying vec3 vCol, vKind;
${sharedGlsl}
void paintFan(inout vec3 c) {
  // Packed stands get dark towards the floor, a line of people on the sidewalk hardly does.
  c = vCol * (vKind.x > 5.5 ? 1. : mix(mix(.3, .72, uStreet), 1., smoothstep(.1, 1.15, vLoc.y)));
  float w = fwidth(vLoc.y) / .00265 + .6;
  if (vKind.x > 1.5 && vKind.x < 2.5 && vLoc.z > .03) {
    // The face of gfx/face.ts in as few strokes as it takes from here: dots, brows and a grin.
    vec2 f = vec2(abs(vLoc.x), vLoc.y - 1.592) / .00265;
    float eye = length((f - vec2(21., 0.)) * vec2(1.1, .9)) - 6.6;
    float brow = max(abs(f.y - 19. + .02 * (f.x - 21.) * (f.x - 21.)) - 3., abs(f.x - 22.) - 12.);
    float mouth = max(length(vec2(f.x, f.y + 24.)) - 18., f.y + 33. - .02 * f.x * f.x);
    c = mix(c, vec3(.012, .007, .005), clamp(.5 - min(min(eye, brow), mouth - 2.) / w, 0., 1.));
    c = mix(c, vec3(.8, .76, .72), clamp(.5 - (mouth + 1.5) / w, 0., 1.));
  }
}
`;

const NEAR: Record<Quality, number> = { low: 14, medium: 20, high: 34, ultra: 48 };
const REACH = 260;
/** Beyond this a figure is some seven pixels tall on a phone. */
const SPECK = 90;
/** How far the camera may move (m, squared) or turn (cosine) before the figures are sorted again. */
const MOVED = 9;
const TURNED = Math.cos(0.14);
const look = new THREE.Vector3();
/** Floats per spectator: iPos, iFan, iLook. */
export const STRIDE = 12;

let shapes: THREE.InstancedBufferGeometry[] | null = null;

class Layer {
  readonly mesh: THREE.Mesh;
  readonly attrs: THREE.InstancedBufferAttribute[];
  private geo = new THREE.InstancedBufferGeometry();
  n = 0;

  constructor(shape: THREE.InstancedBufferGeometry, readonly cap: number, mat: THREE.Material, sphere: THREE.Sphere) {
    const g = this.geo;
    g.setIndex(shape.getIndex());
    for (const k of Object.keys(shape.attributes)) g.setAttribute(k, shape.getAttribute(k));
    this.attrs = ['iPos', 'iFan', 'iLook'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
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
    for (const a of this.attrs) {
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
  /** Instance data of everybody, in shuffled order so any prefix is an even sample. */
  readonly all: Float32Array;
  /** Outfits in the same order; only kept by crowds that turn into full characters up close. */
  readonly designs: Design[] | null;
  readonly sphere: THREE.Sphere;
  private readonly count: number;
  private near: Layer;
  private far: Layer;
  private speck: Layer;
  private hype = { value: 0.5 };
  private beat = { value: 0 };
  private step = { value: new THREE.Vector4() };
  private eye = new THREE.Vector3(1e9, 0, 0);
  private dir = new THREE.Vector3();
  private fov = 0;
  private shown = -1;
  private readonly reach: number;

  /** @param swap uniforms of the hand-over to full characters, null when the crowd never does it. */
  constructor(points: CrowdPoint[], seated: boolean, quality: Quality, swap: { radius: { value: number }; eye: { value: THREE.Vector3 } } | null) {
    this.count = points.length;
    this.reach = NEAR[quality];
    const { data, span, tall, designs } = lay(points, !!swap);
    this.all = data;
    this.designs = swap ? designs : null;
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const p of points) box.expandByPoint(v.set(p.x, p.y + 1, p.z));
    const sphere = (this.sphere = points.length ? box.getBoundingSphere(new THREE.Sphere()) : new THREE.Sphere());
    sphere.radius += 3;

    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
    mat.name = 'crowd';
    const uniforms = {
      uMusicBeat: this.beat, uStep: this.step,
      uTime: G.uTime, uNight: G.uNight, uFestival: G.uFestival, uHype: this.hype, uSeated: { value: seated ? 1 : 0 }, uSpan: { value: span }, uTall: { value: tall },
      uStreet: { value: swap ? 1 : 0 }, uSwap: swap?.radius ?? { value: -10 }, uEye: swap?.eye ?? { value: new THREE.Vector3() },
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
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vKind.y;')
        .replace('#include <dithering_fragment>', `${inkShare('vKind.z > 0. ? 0. : 1.')}\nif (dissolve(gl_FragCoord.xy) < vKind.z) discard;`);
    };
    mat.customProgramCacheKey = () => 'crowd';
    shapes ??= [figure('near'), figure('far'), figure('speck')];
    this.near = new Layer(shapes[0], Math.min(this.count, 1400), mat, sphere);
    this.far = new Layer(shapes[1], this.count, mat, sphere);
    this.speck = new Layer(shapes[2], this.count, mat, sphere);
    this.group.add(this.near.mesh, this.far.mesh, this.speck.mesh);
  }

  /** How many of `all` are standing there right now. */
  get live() {
    return this.group.visible ? this.shown : 0;
  }

  update(ctx: FrameCtx, beat: number, step: ReturnType<typeof danceStep>) {
    const n = Math.round(this.count * clamp(this.density));
    this.group.visible = this.visible && n > 0;
    if (!this.group.visible) return;
    this.hype.value = clamp(this.excitement);
    this.beat.value = beat;
    this.step.value.set(step.L, step.R, step.x, step.left - step.right);
    const c = ctx.camera.position;
    const { fov, aspect } = ctx.camera;
    ctx.camera.getWorldDirection(look);
    // Close-up, distant and unseen figures are re-sorted only when it could make a difference.
    if (Math.abs(n - this.shown) <= this.count * 0.01 && c.distanceToSquared(this.eye) < MOVED && look.dot(this.dir) > TURNED && Math.abs(fov - this.fov) < 3) return;
    this.shown = n;
    this.eye.copy(c);
    this.dir.copy(look);
    this.fov = fov;
    // A cone around the corners of the picture, wide enough for the turns to come. Its tip sits behind the camera, which
    // makes room for the moves.
    const wide = Math.cos(Math.min(1.5, Math.atan(Math.tan((fov * Math.PI) / 360) * Math.hypot(1, aspect)) + 0.2));
    const tx = c.x - look.x * 6, ty = c.y - look.y * 6, tz = c.z - look.z * 6;
    const { near, far, speck, all } = this;
    near.n = far.n = speck.n = 0;
    const r2 = this.reach * this.reach;
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE;
      const d2 = (all[o] - c.x) ** 2 + (all[o + 1] - c.y) ** 2 + (all[o + 2] - c.z) ** 2;
      if (d2 > REACH * REACH) continue;
      const x = all[o] - tx, y = all[o + 1] + 1 - ty, z = all[o + 2] - tz;
      if (x * look.x + y * look.y + z * look.z < wide * Math.sqrt(x * x + y * y + z * z)) continue;
      const l = d2 > SPECK * SPECK ? speck : d2 < r2 && near.n < near.cap ? near : far;
      const k = l.n++ * 4;
      for (let j = 0; j < STRIDE; j++) l.attrs[j >> 2].array[k + (j & 3)] = all[o + j];
    }
    near.flush();
    far.flush();
    speck.flush();
  }
}

/** Outfits shared by the crowds that are only ever seen from afar. */
const rosters = new Map<string, Design[]>();
function roster(team: Team | null, kid: boolean): Design[] {
  const key = `${team} ${kid}`;
  let list = rosters.get(key);
  if (!list) rosters.set(key, (list = Array.from({ length: kid ? 20 : 64 }, (_, i) => spectator(i * 31 + 5, team, kid))));
  return list;
}

/**
 * Gives every spectator a coordinate along and up its own stand, per team, so waves and mosaics line up, plus an
 * outfit: one of their own when `unique`, else one from the shared roster.
 */
function lay(points: CrowdPoint[], unique: boolean): { data: Float32Array; span: number; tall: number; designs: Design[] } {
  const data = new Float32Array(points.length * STRIDE);
  const designs: Design[] = [];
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
    const p = points[i], team = p.team ?? null;
    const [a, b, c, d] = [23, 29, 31, 37].map((s) => Math.floor(hash(i, s) * 64));
    const kid = d >= KID;
    const list = unique ? null : roster(team, kid);
    const look = list ? list[Math.floor(hash(i, 41) * list.length)] : spectator(Math.floor(hash(i, p.x, p.z) * 1e6), team, kid);
    designs.push(look);
    const paint = sketch(look);
    if (!unique && team) {
      // A stand has to read as one block of colour: mostly team shirts, some white, a dash of gold; fewer flags.
      paint[1] = a < 43 ? TEAM_COLOR[team] : a < 57 ? 0xf4efe4 : 0xf2b705;
      if (b > 38) paint[0] = Math.abs(paint[0]);
      if (c > 59) paint[3] = -0xc79a4b;
    }
    const side = team === 'garantido' ? 1 : team === 'caprichoso' ? 2 : 0;
    data.set([p.x, p.y, p.z, p.heading, uv[i][0], uv[i][1], a + 64 * b + 4096 * c + 262144 * d, side * 4 + look.scale, ...paint], k * STRIDE);
  });
  return { data, span, tall, designs };
}
