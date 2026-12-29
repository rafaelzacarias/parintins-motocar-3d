/**
 * World markers: road paint + distant beacon (one draw call), floating badge (one), collectible feather (one), race gate (one).
 * All of them share a single instance buffer that is rewritten every frame; the shaders do the rest.
 */
import * as THREE from 'three';
import type { MarkerSpec } from '../core/contracts';
import { clamp, damp } from '../core/math';
import { terrainHeight } from '../world/terrain';
import { Gates } from './gate';
import { ICONS, createIconAtlas } from './icons';
import { type FxUniforms, fxMaterial, fxMesh } from './shared';

const CAPACITY = 128;
const STRIDE = 16;
const BADGE = 0, GATE = 1, FEATHER = 2;

class Marker {
  readonly color = new THREE.Color();
  x = 0;
  y = 0;
  z = 0;
  radius = 1;
  icon = 0;
  kind = BADGE;
  beam = 0;
  beamTarget = 0;
  progress = 0;
  progressTarget = 0;
  slopeX = 0;
  slopeZ = 0;
  heading = 0;
  phase = Math.random() * 6.28;
  /** Seconds since it popped in, and since it was told to go (-1 = staying). */
  age = 0;
  leaving = -1;

  constructor(readonly id: string) {}

  /** Eases in with an overshoot, collapses quickly. */
  get scale(): number {
    const t = Math.min(this.age / 0.45, 1) - 1;
    const grow = 1 + t * t * (2.9 * t + 1.9);
    if (this.leaving < 0) return grow;
    const k = 1 - Math.min(this.leaving / 0.22, 1);
    return grow * k * k * (3 - 2 * k);
  }
}

export class Markers {
  readonly meshes: THREE.Object3D[];
  signs = true;
  private list: Marker[] = [];
  private byId = new Map<string, Marker>();
  private data = new Float32Array(CAPACITY * STRIDE);
  private buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
  private zone: THREE.Mesh;
  private badge: THREE.Mesh;
  private plume: THREE.Mesh;
  private gates: Gates;
  /** Geometries reading the shared instance buffer. */
  private shared: THREE.InstancedBufferGeometry[] = [];

  constructor(u: FxUniforms, cell: number) {
    const icons = createIconAtlas(cell);
    this.zone = fxMesh('fx-zones', this.instanced(zoneGeometry()), fxMaterial({ name: 'fx-zones', uniforms: { ...u }, vertex: ZONE_VERTEX, fragment: ZONE_FRAGMENT }), 4);
    const badge = fxMaterial({
      name: 'fx-badges',
      uniforms: { ...u, uIcons: { value: icons.texture } },
      vertex: BADGE_VERTEX,
      fragment: BADGE_FRAGMENT,
      side: THREE.FrontSide,
      defines: { ICON_COLS: icons.cols.toFixed(1), ICON_ROWS: icons.rows.toFixed(4) },
    });
    // Solid signs: real depth makes them overlap correctly.
    badge.transparent = false;
    badge.depthWrite = true;
    this.badge = fxMesh('fx-badges', this.instanced(badgeGeometry()), badge, 0);
    const plume = fxMaterial({ name: 'fx-plumes', uniforms: { ...u }, lights: true, vertex: PLUME_VERTEX, fragment: PLUME_FRAGMENT });
    // Like the motocar's ornaments, the folded vanes get their outline from the scene depth.
    plume.transparent = false;
    plume.depthWrite = true;
    this.plume = fxMesh('fx-plumes', this.instanced(plumeGeometry()), plume, 0);
    this.gates = new Gates(u, icons);
    this.meshes = [this.zone, this.badge, this.plume, this.gates.mesh];
  }

  private instanced(g: THREE.InstancedBufferGeometry): THREE.InstancedBufferGeometry {
    for (let i = 0; i < 4; i++) g.setAttribute(`i${i}`, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4));
    g.instanceCount = 0;
    this.shared.push(g);
    return g;
  }

  set(id: string, spec: MarkerSpec | null): void {
    let m = this.byId.get(id);
    if (!spec) {
      if (m && m.leaving < 0) m.leaving = 0;
      this.byId.delete(id);
      return;
    }
    const fresh = !m;
    if (!m) {
      if (this.list.length >= CAPACITY) this.evict();
      m = new Marker(id);
      this.byId.set(id, m);
      this.list.push(m);
    }
    const icon = Math.max(0, ICONS.indexOf(spec.icon));
    const moved = fresh || Math.abs(spec.x - m.x) + Math.abs(spec.z - m.z) > 1.5;
    if (moved || spec.x !== m.x || spec.z !== m.z || spec.radius !== m.radius || spec.y !== m.y) this.settle(m, spec);
    if (moved) {
      m.age = 0;
      m.progress = 0;
      m.beam = 0;
    } else if (icon !== m.icon) {
      m.age = 0.16;
    }
    m.icon = icon;
    m.kind = spec.icon === 'flag' ? GATE : spec.icon === 'feather' ? FEATHER : BADGE;
    m.color.setHex(spec.color);
    m.heading = spec.heading ?? 0;
    m.beamTarget = spec.beam ? 1 : 0;
    m.progressTarget = clamp(spec.progress ?? 0);
  }

  private evict(): void {
    const old = this.list.shift()!;
    if (this.byId.get(old.id) === old) this.byId.delete(old.id);
  }

  /** Places the ring on the ground, tilted with the slope unless the marker stands on a deck or a roof. */
  private settle(m: Marker, s: MarkerSpec): void {
    const { x, y, z, radius } = s;
    const h = terrainHeight(x, z);
    m.x = x;
    m.y = y;
    m.z = z;
    m.radius = radius;
    m.slopeX = m.slopeZ = 0;
    if (Math.abs(h - y) > 0.4) return;
    const e = terrainHeight(x + radius, z), w = terrainHeight(x - radius, z), n = terrainHeight(x, z - radius), t = terrainHeight(x, z + radius);
    m.slopeX = (e - w) / (2 * radius);
    m.slopeZ = (t - n) / (2 * radius);
    m.y += Math.max(0, (e + w + n + t) / 4 - h);
  }

  update(dt: number): void {
    const { list, data } = this;
    let kept = 0, badges = 0, feathers = 0;
    this.gates.begin();
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      m.age += dt;
      if (m.leaving >= 0) m.leaving += dt;
      if (m.leaving > 0.22) continue;
      list[kept] = m;
      m.progress = damp(m.progress, m.progressTarget, 9, dt);
      m.beam = damp(m.beam, m.beamTarget, 5, dt);
      const scale = m.scale;
      const o = kept++ * STRIDE;
      data[o] = m.x;
      data[o + 1] = m.y;
      data[o + 2] = m.z;
      data[o + 3] = m.radius;
      data[o + 4] = m.color.r;
      data[o + 5] = m.color.g;
      data[o + 6] = m.color.b;
      data[o + 7] = m.icon;
      data[o + 8] = scale;
      data[o + 9] = m.progress;
      data[o + 10] = m.beam;
      data[o + 11] = m.phase;
      data[o + 12] = m.slopeX;
      data[o + 13] = m.slopeZ;
      data[o + 14] = m.kind;
      if (m.kind === GATE) this.gates.add(m.x, m.y, m.z, m.heading, scale, m.radius, m.color);
      else if (m.kind === BADGE) badges++;
      else feathers++;
    }
    list.length = kept;
    if (kept > 0) {
      this.buffer.needsUpdate = true;
      for (let i = 0; i < 3; i++) this.shared[i].instanceCount = kept;
    }
    this.zone.visible = kept > 0 && this.signs;
    this.badge.visible = badges > 0 && this.signs;
    this.plume.visible = feathers > 0;
    this.gates.end();
  }

  clear(): void {
    this.list.length = 0;
    this.byId.clear();
    this.zone.visible = this.badge.visible = this.plume.visible = this.gates.mesh.visible = false;
  }
}

// ------------------------------------------------------------ geometry

function build(verts: number[], parts: number[], index: number[], normals?: number[]): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
  if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(index);
  return g;
}

/** The ground card doubles as the shadow under a feather. The upright card is only visible at a distance. */
function zoneGeometry(): THREE.InstancedBufferGeometry {
  return build(
    [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, -1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0],
    [0, 0, 0, 0, 1, 1, 1, 1],
    [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7],
  );
}

/** Chunky coin with a raised lip and a map-pin point. Parts: 0 face, 1 lip, 2 body, 3 point. */
function badgeGeometry(): THREE.InstancedBufferGeometry {
  const v: number[] = [], n: number[] = [], p: number[] = [], idx: number[] = [];
  const N = 36;
  const profile: [r0: number, z0: number, r1: number, z1: number, part: number][] = [
    [0, 0.1, 0.8, 0.1, 0], [0.8, 0.1, 0.845, 0.175, 1], [0.845, 0.175, 0.945, 0.185, 1], [0.945, 0.185, 1, 0.12, 1],
    [1, 0.12, 1, -0.12, 2], [1, -0.12, 0.93, -0.18, 2], [0.93, -0.18, 0, -0.18, 2],
  ];
  for (const [r0, z0, r1, z1, part] of profile) {
    const l = Math.hypot(r1 - r0, z1 - z0);
    // Outward normal of the profile segment, walking from the front centre around to the back.
    const nr = -(z1 - z0) / l, nz = (r1 - r0) / l;
    const b = v.length / 3;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      v.push(c * r0, s * r0, z0, c * r1, s * r1, z1);
      n.push(c * nr, s * nr, nz, c * nr, s * nr, nz);
      p.push(part, part);
      if (i < N) {
        const q = b + i * 2;
        if (r0 > 0) idx.push(q, q + 1, q + 2);
        if (r1 > 0) idx.push(q + 1, q + 3, q + 2);
      }
    }
  }
  const quad = (a: number[], b: number[], c: number[], d: number[] | null) => {
    const at = v.length / 3;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(m[0], m[1], m[2]);
    for (const q of d ? [a, b, c, d] : [a, b, c]) {
      v.push(q[0], q[1], q[2]);
      n.push(m[0] / l, m[1] / l, m[2] / l);
      p.push(3);
    }
    idx.push(at, at + 1, at + 2);
    if (d) idx.push(at, at + 2, at + 3);
  };
  const T = 0.12, L = [-0.27, -0.95], R = [0.27, -0.95], tip = [0, -1.44];
  quad([L[0], L[1], T], [tip[0], tip[1], 0.02], [R[0], R[1], T], null);
  quad([R[0], R[1], T], [tip[0], tip[1], 0.02], [tip[0], tip[1], -0.02], [R[0], R[1], -T]);
  quad([L[0], L[1], -T], [tip[0], tip[1], -0.02], [tip[0], tip[1], 0.02], [L[0], L[1], T]);
  return build(v, p, idx, n);
}

/** Two folded vanes sharing a raised quill. The uneven cuts run up and out along the barbs. */
function plumeGeometry(): THREE.InstancedBufferGeometry {
  const v: number[] = [], p: number[] = [], idx: number[] = [];
  for (const [y, left, right] of [
    [-1, 0.018, 0.018], [-0.68, 0.025, 0.025], [-0.56, 0.13, 0.16],
    [-0.4, 0.21, 0.25], [-0.36, 0.22, 0.11], [-0.34, 0.23, 0.26],
    [-0.14, 0.26, 0.32], [-0.1, 0.12, 0.33], [-0.07, 0.27, 0.33],
    [0.12, 0.27, 0.34], [0.17, 0.26, 0.14], [0.19, 0.26, 0.33],
    [0.38, 0.23, 0.3], [0.42, 0.15, 0.29], [0.44, 0.22, 0.28],
    [0.62, 0.17, 0.22], [0.8, 0.1, 0.14], [0.93, 0.05, 0.06], [1, 0, 0],
  ]) {
    const b = p.length;
    for (const x of [-left, 0, right]) {
      v.push(x + 0.18 * y * y, y + Math.abs(x) * 0.62, -0.16 * y * y - Math.abs(x) * 0.34);
      p.push(x);
    }
    if (b) for (const i of [b - 3, b - 2]) {
      idx.push(i, i + 1, i + 3);
      if (y < 1) idx.push(i + 1, i + 4, i + 3);
    }
  }
  return build(v, p, idx);
}

// ------------------------------------------------------------ shaders

const INSTANCE = /* glsl */ `
in vec4 i0;   // ground position, radius
in vec4 i1;   // linear rgb, icon
in vec4 i2;   // pop scale, progress, beam, phase
in vec4 i3;   // ground slope x, slope z, kind
in float aPart;

/** Constant size in metres up close, constant size on screen further out. */
float badgeSize(float dist) { return clamp(dist * 0.031, 0.58, 6.5); }

vec3 badgeCentre(float size) {
  float bob = sin(uClock * 2.2 + i2.w) * 0.09;
  return i0.xyz + vec3(0.0, 2.5 + size * (1.5 + bob), 0.0);
}
`;

const ZONE_VERTEX = /* glsl */ `
${INSTANCE}
out vec2 vAt;
out float vDist, vFade;
flat out vec4 vColor;
flat out vec3 vState;     // part (-1 shadow, 0 paint, 1 beacon), progress, objective

void main() {
  bool feather = i3.z > 1.5;
  float s = i2.x;
  float away = distance(cameraPosition, i0.xyz);
  vec3 p = i0.xyz;
  float strength = min(s, 1.0), bias = 0.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (s < 0.001) return;

  if (aPart < 0.5) {
    strength *= 1.0 - smoothstep(110.0, 190.0, away);
    if (strength == 0.0) return;
    vAt = feather ? position.xz : position.xz * (i0.w + 0.35);
    vec2 q = vAt * s * (feather ? 0.55 : 1.0);
    p += vec3(q.x, 0.055 + dot(i3.xy, q), q.y);
    bias = 0.12 + away * 0.018;
  } else {
    if (feather || i2.z < 0.01 || away < 32.0) return;
    vec3 f = cameraPosition - p;
    vec3 r = normalize(vec3(f.z, 0.0, -f.x));
    p += r * position.x * max(1.0, away * 0.012) + vec3(0.0, position.y * 150.0, 0.0);
    vAt = position.xy;
    strength *= i2.z * smoothstep(32.0, 78.0, away);
  }
  vDist = distance(cameraPosition, p);
  vFade = strength;
  vColor = vec4(i1.rgb, i0.w);
  vState = vec3(feather ? -1.0 : aPart, i2.y, i2.z);
  gl_Position = fxProject(p, bias);
}
`;

const ZONE_FRAGMENT = /* glsl */ `
in vec2 vAt;
in float vDist, vFade;
flat in vec4 vColor;
flat in vec3 vState;

const float TAU = 6.2831853;

void main() {
  vec3 tint = vColor.rgb;
  if (vState.x < -0.5) {
    float shadow = fxBelow(length(vAt), 0.55, 0.35);
    if (shadow == 0.0) discard;
    gl_FragColor = fxOut(vec3(0.008, 0.006, 0.012), shadow * 0.36 * vFade, 0.0, vDist);
    return;
  }
  if (vState.x > 0.5) {
    float x = vAt.x * vAt.x, h = vAt.y;
    float fall = pow(fxSat(1.0 - h), 1.5) * smoothstep(0.0, 0.012, h);
    gl_FragColor = fxOut(tint, exp(-x * 6.0) * fall * vFade * 0.64, 0.0, vDist);
    return;
  }

  // Two passes of paint like the street roundels. Leave the middle open to the road and its shadows.
  float r = length(vAt), d = vColor.w - r;
  float aa = max(fwidth(r) * 0.62, 0.004);
  float scale = clamp(vColor.w / 4.5, 0.6, 1.0) * mix(0.7, 1.0, vState.z);
  if (d < -0.1 - aa || d > 1.1 * scale + aa) discard;
  float turn = atan(vAt.x, vAt.y) / TAU + 0.5;
  float grain = mix(fxNoise(vAt * 17.0), 0.5, smoothstep(0.02, 0.1, aa));
  d += (grain - 0.5) * 0.035;
  float progress = vState.y, busy = smoothstep(0.0, 0.045, progress);
  // Eight inward pennants, cut out of the inner edge of the same painted band.
  float arc = abs(fract(turn * 8.0 + 0.5) - 0.5) * (TAU / 8.0) * vColor.w;
  float point = max(0.0, 0.48 * scale - arc * 0.78) * vState.z;
  float width = (0.32 + 0.16 * busy) * scale + point;
  float edge = max(-d, d - width);
  float cover = fxBelow(edge, 0.045 * scale, aa);
  if (cover < 0.003) discard;
  vec3 ink = vec3(0.019, 0.012, 0.026);
  vec3 cream = vec3(1.0, 0.88, 0.62);
  float paint = fxBelow(edge, 0.0, aa);
  float trim = fxBelow(abs(d - width + 0.058 * scale), 0.044 * scale, aa);
  float tip = fxBelow(abs(d - width + 0.16 * scale), 0.07 * scale, aa) * smoothstep(0.0, 0.22 * scale, point);
  // The track fills inside the job color instead of bleaching out the whole border.
  float track = fxBelow(abs(d - 0.32 * scale), 0.12 * scale, aa) * busy;
  float filled = smoothstep(-aa, aa, (progress - turn) * TAU * vColor.w);
  vec3 band = mix(tint, cream, max(trim, tip));
  band = mix(band, mix(ink, cream, filled), track);
  vec3 color = mix(ink, band, paint);
  float opacity = mix(0.76, 0.96, vState.z) * (0.7 + 0.3 * grain);
  gl_FragColor = fxOut(color * mix(1.0, 0.38, uNight), cover * opacity * vFade, 0.0, vDist);
}
`;

const BADGE_VERTEX = /* glsl */ `
${INSTANCE}
out vec3 vLocal, vN;
out float vDist;
flat out vec4 vColor;   // rgb, icon
flat out float vPart;

void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (i3.z > 0.5) return;
  float away = distance(cameraPosition, i0.xyz);
  // Only the current objective stays readable across town.
  float s = i2.x * (1.0 - smoothstep(190.0, 230.0, away) * (1.0 - step(0.5, i2.z)));
  float size = badgeSize(away) * s;
  vec3 c = badgeCentre(size);
  vec3 f = normalize(cameraPosition - c);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
  // A slow sway shows off the thickness of the coin.
  float a = 0.36 * sin(uClock * 1.15 + i2.w);
  float ca = cos(a), sa = sin(a);
  vec3 q = vec3(position.x * ca + position.z * sa, position.y, position.z * ca - position.x * sa);
  vN = vec3(normal.x * ca + normal.z * sa, normal.y, normal.z * ca - normal.x * sa);
  vec3 p = c + (r * q.x + u * q.y + f * q.z) * size;
  vLocal = position;
  vDist = distance(cameraPosition, p);
  vColor = vec4(i1.rgb, i1.w);
  vPart = aPart;
  if (s > 0.001) gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const BADGE_FRAGMENT = /* glsl */ `
uniform sampler2D uIcons;
in vec3 vLocal, vN;
in float vDist;
flat in vec4 vColor;
flat in float vPart;

vec2 iconUv(vec2 p) {
  float line = floor((vColor.w + 0.5) / ICON_COLS);
  vec2 cell = vec2(vColor.w - line * ICON_COLS, line);
  vec2 q = clamp(p * 0.5 + 0.5, 0.0, 1.0);
  return vec2((cell.x + q.x) / ICON_COLS, 1.0 - (cell.y + 1.0 - q.y) / ICON_ROWS);
}

void main() {
  vec3 n = normalize(vN);
  vec3 key = normalize(vec3(-0.5, 0.75, 0.62));
  float light = 0.55 + 0.6 * max(dot(n, key), 0.0);
  float shine = pow(max(dot(n, normalize(key + vec3(0.0, 0.0, 1.0))), 0.0), 60.0);
  vec3 tint = vColor.rgb;
  vec3 color;
  if (vPart < 0.5) {
    vec2 p = vLocal.xy / 0.8;
    float r = length(p);
    // Festival sunburst under a glossy top half.
    float rays = smoothstep(-0.25, 0.25, sin(atan(p.x, p.y) * 9.0 + uClock * 0.35)) * smoothstep(0.1, 0.55, r);
    vec3 face = mix(tint * 1.12, tint * 0.62, smoothstep(0.15, 1.05, r)) * (0.93 + 0.17 * rays);
    face += 0.05 + 0.16 * fxBelow(length(vec2(p.x * 0.72, p.y - 0.75)), 0.645, 0.025) * fxBelow(p.y * 0.3 + r * 0.7, 0.65, 0.3);
    face *= 1.0 - 0.45 * smoothstep(0.86, 1.0, length(p + vec2(-0.05, 0.08)));
    vec2 g = p / 0.86;
    float shadow = texture(uIcons, iconUv(g + vec2(-0.05, 0.07))).a;
    face *= 1.0 - 0.42 * shadow;
    vec4 glyph = texture(uIcons, iconUv(g));
    color = mix(face * light, glyph.rgb / max(glyph.a, 0.02) * (0.8 + 0.25 * light), glyph.a);
    color += shine * 0.12;
  } else {
    vec3 metal = vPart < 1.5 ? vec3(1.0, 0.93, 0.78) : vPart < 2.5 ? mix(tint, vec3(1.0), 0.12) * 0.75 : vec3(1.0, 0.8, 0.42);
    color = metal * light + shine * vec3(1.0, 0.95, 0.8) * 0.9;
  }
  gl_FragColor = fxOut(color * mix(1.5, 1.12, uNight), 1.0, 0.0, vDist * 0.5);
}
`;

const PLUME_VERTEX = /* glsl */ `
${INSTANCE}
out vec2 vVane;
out vec3 vView;
flat out vec3 vColor;

void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (i3.z < 1.5 || i2.x < 0.001) return;
  float away = distance(cameraPosition, i0.xyz);
  float s = i2.x * clamp(away * 0.052, 0.9, 3.8);
  float sway = sin(uClock * 1.85 + i2.w);
  vec3 c = i0.xyz + vec3(0.0, 0.55 + s * (0.86 + 0.09 * sway), 0.0);
  vec3 f = normalize(cameraPosition - c);
  vec3 r = normalize(vec3(f.z, 0.0, -f.x) + vec3(0.00001, 0.0, 0.0)), u = cross(f, r);
  // Turn in the breeze without ever vanishing edge-on to the rider.
  float twist = 0.55 * sin(uClock * 1.35 + i2.w);
  float hand = i1.r > i1.b ? 1.0 : -1.0;
  float lean = hand * (0.36 + 0.12 * sway + 0.065 * cos(i2.w));
  vec3 side = r * cos(lean) - u * sin(lean);
  vec3 stem = r * sin(lean) + u * cos(lean);
  vec3 p = c + s * 0.8 * (stem * position.y
    + side * (hand * position.x * cos(twist) + position.z * sin(twist))
    + f * (position.z * cos(twist) - hand * position.x * sin(twist)));
  p += uWindVec * (s * 0.035 * (position.y + 1.0) * sway);
  vVane = vec2(aPart, position.y - abs(aPart) * 0.62);
  vColor = i1.rgb;
  vView = (viewMatrix * vec4(p, 1.0)).xyz;
  gl_Position = projectionMatrix * vec4(vView, 1.0);
}
`;

const PLUME_FRAGMENT = /* glsl */ `
in vec2 vVane;
in vec3 vView;
flat in vec3 vColor;

void main() {
  // The same bands of team paint, cream and gold as the plumes on the handlebars.
  vec3 cream = vec3(1.0, 0.88, 0.62), gold = vec3(1.0, 0.49, 0.035);
  float y = vVane.y, aa = max(fwidth(y) * 0.6, 0.002);
  vec3 dye = mix(vColor * 0.46, vColor, fxBelow(y, 0.58, aa));
  dye = mix(dye, gold, fxBelow(y, -0.38, aa));
  dye = mix(dye, cream, fxBelow(abs(y - 0.46), 0.075, aa));
  float barb = fract(y * 6.0 + 0.3);
  float detail = 1.0 - smoothstep(0.012, 0.04, aa);
  dye *= 1.0 - 0.15 * fxBelow(barb, 0.2, 0.08) * detail;
  dye *= vVane.x < 0.0 ? 1.0 : 0.62;
  float rib = fxBelow(abs(vVane.x), 0.019 - 0.014 * y, max(fwidth(vVane.x) * 0.65, 0.002));
  vec3 albedo = mix(dye, mix(gold, cream, 0.58), rib);
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  FxLamp sun = fxSun();
  float wrap = smoothstep(-0.45, 0.65, dot(n, sun.direction));
  vec3 light = (fxSky(n) + sun.color * (0.2 + 0.55 * wrap)) * 0.3183;
  vec3 color = albedo * clamp(light + 0.36, 0.56, 1.0);
  gl_FragColor = fxOut(color, 1.0, 0.0, length(vView));
}
`;
