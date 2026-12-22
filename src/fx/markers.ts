/**
 * World markers: ground ring + light wall + beam (one draw call), floating badge (one), collectible feather (one), race gate (one).
 * All of them share a single instance buffer that is rewritten every frame; the shaders do the rest.
 */
import * as THREE from 'three';
import type { MarkerSpec } from '../core/contracts';
import { clamp, damp } from '../core/math';
import { terrainHeight } from '../world/terrain';
import { TILE } from './atlas';
import { Gates } from './gate';
import { ICONS, createIconAtlas } from './icons';
import { type FxUniforms, fxMaterial, fxMesh } from './shared';

const CAPACITY = 128;
const STRIDE = 16;
const BADGE = 0, GATE = 1, FEATHER = 2;
/** Finds which way a gate at (x, z) should face, or null when nothing tells. */
export type HeadingHint = (x: number, z: number) => number | null;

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
  headingFixed = false;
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

  constructor(u: FxUniforms, atlas: THREE.DataArrayTexture, cell: number) {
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
    this.plume = fxMesh('fx-plumes', this.instanced(plumeGeometry()), fxMaterial({
      name: 'fx-plumes',
      uniforms: { ...u, uAtlas: { value: atlas } },
      vertex: PLUME_VERTEX,
      fragment: PLUME_FRAGMENT,
      defines: { FEATHER_LAYER: TILE.feather.toFixed(1), FLARE_LAYER: TILE.flare.toFixed(1) },
    }), 6);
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
    if (moved || spec.radius !== m.radius || spec.y !== m.y) this.settle(m, spec);
    if (moved) {
      m.age = 0;
      m.progress = 0;
      m.beam = 0;
      m.headingFixed = false;
    } else if (icon !== m.icon) {
      m.age = 0.16;
    }
    m.icon = icon;
    m.kind = spec.icon === 'flag' ? GATE : spec.icon === 'feather' ? FEATHER : BADGE;
    m.color.setHex(spec.color);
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

  update(dt: number, player: THREE.Vector3, hint: HeadingHint): void {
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
      if (m.kind === GATE) {
        this.aim(m, player, hint);
        this.gates.add(m.x, m.y, m.z, m.heading, scale, m.radius, m.color);
      } else if (m.kind === BADGE) badges++;
      else feathers++;
    }
    list.length = kept;
    if (kept > 0) {
      this.buffer.needsUpdate = true;
      for (let i = 0; i < 3; i++) this.shared[i].instanceCount = kept;
    }
    this.zone.visible = kept > 0;
    this.badge.visible = badges > 0;
    this.plume.visible = feathers > 0;
    this.gates.end();
  }

  /** A gate straddles the route; without one it squares up to the approaching player and then holds still. */
  private aim(m: Marker, player: THREE.Vector3, hint: HeadingHint): void {
    if (m.headingFixed) return;
    const along = hint(m.x, m.z);
    if (along !== null) {
      m.heading = along;
      m.headingFixed = true;
      return;
    }
    const dx = m.x - player.x, dz = m.z - player.z;
    if (Math.hypot(dx, dz) > 25 || m.age < 0.1) m.heading = Math.atan2(dx, dz);
    else m.headingFixed = true;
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

/** Disc quad (part 0), badge halo quad (1), beam quad (2), wall cylinder (3). */
function zoneGeometry(): THREE.InstancedBufferGeometry {
  const v: number[] = [], p: number[] = [], idx: number[] = [];
  for (let part = 0; part < 3; part++) {
    const b = v.length / 3;
    if (part === 0) v.push(-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1);
    else v.push(-1, part === 1 ? -1 : 0, 0, 1, part === 1 ? -1 : 0, 0, 1, 1, 0, -1, 1, 0);
    p.push(part, part, part, part);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const N = 48, b = v.length / 3;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    v.push(Math.sin(a), 0, Math.cos(a), Math.sin(a), 1, Math.cos(a));
    p.push(3, 3);
    if (i < N) idx.push(b + i * 2, b + i * 2 + 2, b + i * 2 + 3, b + i * 2, b + i * 2 + 3, b + i * 2 + 1);
  }
  return build(v, p, idx);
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

/** Halo quad (part 0), bowed feather blade (1), sparkle quads (2 and up). */
function plumeGeometry(): THREE.InstancedBufferGeometry {
  const v: number[] = [], p: number[] = [], idx: number[] = [];
  const card = (part: number) => {
    const b = v.length / 3;
    v.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0);
    p.push(part, part, part, part);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  card(0);
  const rows = 10;
  for (let i = 0; i <= rows; i++) {
    const b = v.length / 3, y = (i / rows) * 2 - 1;
    v.push(-1, y, 0, 1, y, 0);
    p.push(1, 1);
    if (i < rows) idx.push(b, b + 1, b + 3, b, b + 3, b + 2);
  }
  for (let i = 0; i < 7; i++) card(2 + i);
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
out vec3 vAt;             // disc: metres from the centre; wall: direction and height; quads: corner
out float vDist, vFade;
flat out vec4 vColor;     // rgb, radius
flat out vec2 vState;     // part, progress

void main() {
  float kind = i3.z;
  bool badge = kind < 0.5, feather = kind > 1.5;
  float s = i2.x, R = i0.w * s;
  float away = distance(cameraPosition, i0.xyz);
  vec3 p = i0.xyz;
  float strength = min(s, 1.0), bias = 0.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);

  if (aPart < 0.5) {
    if (feather) return;
    vec2 q = position.xz * (R + 1.0);
    p += vec3(q.x, 0.1 + dot(i3.xy, q), q.y);
    vAt = vec3(q, 0.0);
    bias = 0.16 + away * 0.022;
    strength *= 1.0 - smoothstep(110.0, 190.0, away);
  } else if (aPart < 1.5) {
    if (!badge) return;
    float size = badgeSize(away) * s;
    vec3 c = badgeCentre(size), f = normalize(cameraPosition - c);
    vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f));
    p = c + (r * position.x + cross(f, r) * position.y) * size * 2.1 - f * size * 0.4;
    vAt = position;
  } else if (aPart < 2.5) {
    if (i2.z < 0.01) return;
    vec3 f = cameraPosition - p;
    vec3 r = normalize(vec3(f.z, 0.0, -f.x));
    p += r * position.x * max(1.5, away * 0.014) + vec3(0.0, position.y * 150.0, 0.0);
    vAt = position;
    strength *= i2.z * smoothstep(16.0, 60.0, away);
  } else {
    if (feather) return;
    float tall = (badge ? 1.15 : 0.5) + 0.12 * i0.w;
    vec2 q = position.xz * R;
    p += vec3(q.x, 0.06 + dot(i3.xy, q) + position.y * tall * s, q.y);
    vAt = position;
    strength *= 1.0 - smoothstep(110.0, 190.0, away);
  }
  vDist = distance(cameraPosition, p);
  if (aPart > 2.5) {
    // Near the lens and at its silhouette, where it would stack into a hard line, the wall thins out.
    float facing = abs(dot(position.xz, normalize(cameraPosition.xz - p.xz)));
    strength *= smoothstep(0.8, 3.5, vDist) * smoothstep(0.0, 0.6, facing);
  }
  vFade = strength;
  vColor = vec4(i1.rgb, R);
  vState = vec2(aPart, i2.y);
  gl_Position = fxProject(p, bias);
}
`;

const ZONE_FRAGMENT = /* glsl */ `
in vec3 vAt;
in float vDist, vFade;
flat in vec4 vColor;
flat in vec2 vState;

const float TAU = 6.2831853;

void main() {
  vec3 tint = vColor.rgb;
  vec3 hot = mix(tint, vec3(1.0), 0.06);
  float part = vState.x, progress = vState.y;
  vec3 color;
  float cover, add;

  if (part < 0.5) {
    float R = vColor.w, r = length(vAt.xy);
    float aa = max(fwidth(r), 0.004) * 1.2;
    float turn = atan(vAt.x, vAt.y) / TAU + 0.5;
    float inside = fxBelow(r, R, aa);

    float line = fxBelow(abs(r - R + 0.05), 0.075, aa) * min(1.0, 0.06 / aa + 0.4);
    // The card ends one metre outside the ring: be fully dark before that.
    float haze = exp(-abs(r - R) * 3.4) * 0.34 * (1.0 - smoothstep(0.35, 0.95, r - R));
    float floor_ = inside * (0.05 + 0.2 * pow(r / max(R, 0.1), 5.0));

    // Dashes turning just inside the line, rounded ends.
    float lane = R - 0.42;
    float dashes = max(5.0, floor(TAU * lane / 1.25));
    float cell = (fract((turn + uClock * 0.021) * dashes) - 0.5) * TAU * lane / dashes;
    float dash = length(vec2(max(abs(cell) - 0.27, 0.0), r - lane)) - 0.055;
    dash = fxBelow(dash, 0.0, aa) * (1.0 - smoothstep(0.0, 0.12, progress));

    // Ripples running inwards say "stop here".
    float wave = (fract(r / max(R, 0.1) + uClock * 0.42) - 0.5) * 7.0;
    float ripple = inside * exp(-wave * wave) * 0.17 * smoothstep(0.15, 0.8, r / max(R, 0.1));

    // Loading: a thick arc over a faint track.
    float busy = smoothstep(0.0, 0.04, progress);
    float band = fxBelow(abs(r - lane), 0.15, aa);
    float edge = (progress * 1.004 - turn) * TAU * lane;
    float filled = smoothstep(-aa, aa, edge) * band * busy;
    float headGlow = exp(-(edge * edge + (r - lane) * (r - lane)) * 7.0) * busy * step(progress, 0.995);

    float glow = haze + floor_ + ripple + band * busy * 0.2;
    float solid = max(max(line, dash * 0.85), filled);
    color = mix(tint * 1.1, hot * 1.35 * FX_POWER, solid) + vec3(1.0, 0.96, 0.85) * (headGlow * 0.9 + line * 0.08);
    cover = max(glow, solid * 0.95) + headGlow * 0.6;
    add = mix(0.4, 0.0, solid) * mix(0.6, 1.0, uNight);
  } else if (part < 1.5) {
    float r = length(vAt.xy);
    float g = max(0.0, 1.0 - r);
    color = tint * mix(1.0, 1.2, uNight);
    cover = g * g * g * mix(0.5, 0.9, uNight);
    add = mix(0.25, 1.0, uNight);
  } else if (part < 2.5) {
    float x = vAt.x * vAt.x, h = vAt.y;
    float core = exp(-x * 26.0), soft = exp(-x * 5.0) * (1.0 - x);
    float flow = 0.86 + 0.14 * sin(h * 90.0 - uClock * 3.0) * sin(h * 37.0 - uClock * 1.7);
    float fall = pow(fxSat(1.0 - h), 1.5) * smoothstep(0.0, 0.012, h);
    color = tint * mix(1.1, 1.4 * FX_POWER, core);
    cover = (core * 0.55 + soft * 0.34) * fall * flow;
    add = mix(0.12, 0.7, uNight);
  } else {
    float h = vAt.y;
    float turn = atan(vAt.x, vAt.z) / TAU + 0.5;
    float lit = fxBelow(turn, progress, 0.03) * smoothstep(0.0, 0.04, turn) * smoothstep(0.0, 0.04, progress);
    float streaks = 0.7 + 0.3 * fxNoise(vec2(turn * 46.0, uClock * 0.7)) + 0.25 * fxNoise(vec2(turn * 110.0 + 9.0, h * 2.0 - uClock * 1.4));
    float fall = pow(fxSat(1.0 - h), 2.3);
    color = mix(tint * 1.1, hot * 1.35 * FX_POWER, fall * 0.3 + lit * 0.4);
    cover = fall * streaks * (0.4 + 0.25 * lit);
    add = mix(0.2, 0.85, uNight);
  }
  cover *= vFade;
  if (cover < 0.003) discard;
  gl_FragColor = fxOut(color, cover, add, vDist);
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
out vec2 vUv;
out float vDist;
flat out vec3 vColor;
flat out float vPart, vPower;
out vec3 vNormalV;

void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (i3.z < 1.5) return;
  float away = distance(cameraPosition, i0.xyz);
  float s = i2.x * clamp(away * 0.04, 0.85, 3.0);
  vec3 c = i0.xyz + vec3(0.0, 0.62 + s * (0.85 + 0.1 * sin(uClock * 1.9 + i2.w)), 0.0);
  vec3 f = normalize(cameraPosition - c);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
  vec3 p;
  vPower = 1.0;
  vNormalV = f;
  if (aPart < 0.5) {
    p = c + (r * position.x + u * position.y) * s * 1.7 - f * 0.25 * s;
    vPower = 0.85 + 0.15 * sin(uClock * 3.1 + i2.w);
  } else if (aPart < 1.5) {
    float a = uClock * 1.25 + i2.w;
    vec3 side = vec3(cos(a), 0.0, -sin(a)), front = vec3(sin(a), 0.0, cos(a));
    float bow = position.y * position.y * 0.2;
    vec3 blade = side * position.x + vec3(0.0, position.y, 0.0) - front * bow;
    // Leans a little so it reads as a feather, not a post.
    blade += side * position.y * 0.22;
    p = c + blade * s * 0.78;
    vNormalV = normalize(front + vec3(0.0, position.y * 0.4, 0.0) + side * position.x * 0.35);
  } else {
    float k = aPart - 2.0, t = fract(uClock * 0.36 + k * 0.381 + i2.w);
    float a = k * 2.4 + uClock * 0.9;
    vec3 orbit = vec3(cos(a), 0.0, sin(a)) * (0.35 + 0.35 * fract(k * 0.618)) + vec3(0.0, t * 1.9 - 0.95, 0.0);
    vPower = sin(t * 3.14159) * (0.6 + 0.4 * sin(uClock * 11.0 + k * 9.0));
    p = c + orbit * s + (r * position.x + u * position.y) * s * 0.16;
  }
  vUv = position.xy;
  vDist = distance(cameraPosition, p);
  vColor = i1.rgb;
  vPart = aPart;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const PLUME_FRAGMENT = /* glsl */ `
uniform mediump sampler2DArray uAtlas;
in vec2 vUv;
in float vDist;
in vec3 vNormalV;
flat in vec3 vColor;
flat in float vPart, vPower;

void main() {
  vec3 color;
  float cover, add;
  if (vPart < 0.5) {
    float r = length(vUv), g = max(0.0, 1.0 - r);
    // Slow sunburst behind the feather.
    float rays = 0.5 + 0.5 * sin(atan(vUv.x, vUv.y) * 10.0 + uClock * 0.6);
    color = mix(vColor, vec3(1.0, 0.72, 0.2), 0.6 - 0.4 * r) * 1.2 * mix(1.0, FX_POWER, 0.5);
    cover = (g * g * 0.75 + g * rays * 0.22) * vPower;
    add = mix(0.35, 1.0, uNight);
  } else if (vPart < 1.5) {
    vec4 tx = texture(uAtlas, vec3(vUv * 0.5 + 0.5, FEATHER_LAYER));
    float w = max(fwidth(tx.a) * 0.8, 0.004);
    cover = smoothstep(0.5 - w, 0.5 + w, tx.a);
    vec3 gold = vec3(1.0, 0.66, 0.1);
    float barb = 0.88 + 0.12 * sin((vUv.y - abs(vUv.x) * 0.85) * 120.0);
    float up = 0.5 + 0.5 * normalize(vNormalV).y;
    float relief = 0.8 + 0.5 * (tx.r - 0.5) + 0.3 * up;
    color = mix(gold, vColor, tx.b) * barb * relief * mix(1.5, 1.35, uNight);
    // Backlit outline.
    color += mix(gold, vec3(1.0), 0.4) * fxBelow(tx.a, 0.58, 0.08) * 0.9;
    add = 0.0;
  } else {
    vec4 tx = texture(uAtlas, vec3(vUv * 0.5 + 0.5, FLARE_LAYER));
    color = mix(vec3(1.0, 0.7, 0.2), vec3(1.6, 1.5, 1.2), tx.b) * 1.3 * FX_POWER;
    cover = tx.a * vPower;
    add = 0.7;
  }
  if (cover < 0.004) discard;
  gl_FragColor = fxOut(color, cover, add, vDist);
}
`;
