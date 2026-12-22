/** Pink river dolphins: every few seconds one rolls or leaps out of the river, bending along its arc, with splashes. */
import * as THREE from 'three';
import { TAU } from '../../core/math';
import type { FrameCtx } from '../../core/contracts';
import { WATER_Y } from '../terrain';
import { CritterBuilder } from './critterKit';
import type { V3 } from './plantBuilder';

const PINK = 0xd98f94, PALE = 0xe9b9b4, GREY = 0xa98084;

function botoGeometry(): THREE.BufferGeometry {
  const b = new CritterBuilder();
  // Spine along z; the shader wraps it around the leap.
  const zs = [-1.02, -0.8, -0.5, -0.12, 0.25, 0.52, 0.68, 0.78];
  const rs = [0.035, 0.07, 0.135, 0.215, 0.225, 0.18, 0.145, 0.11];
  b.limb(zs.map((z) => [0, 0, z] as V3), rs, [GREY, PINK, PINK, PINK, PINK, PINK, PALE, PALE], {}, 10);
  b.ball([0, 0.045, 0.76], [0.112, 0.115, 0.115], PALE, {}, { seg: 9 });
  b.limb([[0, -0.012, 0.84], [0, -0.03, 1.02], [0, -0.03, 1.17]], [0.052, 0.03, 0.02], [PALE, PINK, PINK], {}, 7);
  b.both((s) => {
    b.ball([s * 0.093, 0.035, 0.81], [0.011, 0.013, 0.013], 0x1a1012, {}, { seg: 6 });
    b.sheet([[[s * 0.14, -0.1, 0.47], [s * 0.13, -0.12, 0.27]], [[s * 0.33, -0.21, 0.33], [s * 0.29, -0.21, 0.18]], [[s * 0.42, -0.25, 0.16], [s * 0.4, -0.25, 0.1]]], () => PINK);
    b.sheet([[[0, 0, -0.93], [0, 0, -1.05]], [[s * 0.15, 0, -1.02], [s * 0.13, 0, -1.12]], [[s * 0.28, 0, -1.16], [s * 0.27, 0, -1.2]]], () => GREY);
  });
  // Botos carry a long low ridge instead of a dorsal fin.
  b.sheet([[[0, 0.2, 0.18], [0, 0.27, -0.14], [0, 0.13, -0.52]], [[0, 0.21, 0.12], [0, 0.17, -0.14], [0, 0.1, -0.48]]], () => GREY);
  return b.build();
}

const ARC = /* glsl */ `
uniform vec4 uLeap;  // progress along the arc, height, half length, roll
vec3 arcPoint(vec3 p, out vec2 tangent) {
  float u = uLeap.x + p.z;
  float k = u / uLeap.z;
  float y = uLeap.y * (1.0 - k * k);
  tangent = normalize(vec2(-2.0 * uLeap.y * k / uLeap.z, 1.0));
  float c = cos(uLeap.w), s = sin(uLeap.w);
  vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  return vec3(q.x, y + q.y * tangent.y, u - q.y * tangent.x);
}
`;

const DROPS = 56;

/** Lacy foam that spreads from the splash and dissolves; `uAge` runs 0..1. */
const foamMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uAge: { value: 0 }, uLight: { value: 1 } },
  vertexShader: 'varying vec2 vP;\nvoid main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
uniform float uAge, uLight;
varying vec2 vP;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0)), f.x), f.y);
}
void main() {
  float r = length(vP);
  float lace = n(vP * 6.0 + uAge) * 0.55 + n(vP * 15.0) * 0.45;
  float ring = smoothstep(0.45, 0.76, r) * smoothstep(1.0, 0.8, r + (lace - 0.5) * 0.18);
  float wash = smoothstep(0.8, 0.0, r) * (1.0 - uAge);
  float a = (ring + wash) * smoothstep(0.3, 0.66, lace + 0.15 * ring) * (1.0 - uAge) * (1.0 - uAge);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.84, 0.81, 0.74) * uLight, a * 0.8);
  #include <colorspace_fragment>
}`,
  transparent: true,
  depthWrite: false,
});

interface Splash {
  points: THREE.Points;
  pos: Float32Array;
  vel: Float32Array;
  ring: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  t: number;
}

/** Where pods surface: port, market front, Francesa lagoon. */
const POOLS: [number, number, number][] = [[-170, -62, 34], [30, -30, 26], [-330, -46, 40], [545, 150, 26], [260, -26, 40]];

export class Botos {
  readonly group = new THREE.Group();
  private pods: { mesh: THREE.Mesh; leap: THREE.Vector4; t: number; dur: number; wait: number; from: number; to: number; entered: boolean; left: boolean }[] = [];
  private splashes: Splash[] = [];
  private next = 0;

  constructor() {
    const geo = botoGeometry();
    for (let i = 0; i < 3; i++) {
      const leap = new THREE.Vector4(-9, 1, 1, 0);
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0, side: THREE.DoubleSide });
      const patch = (s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }) => {
        s.uniforms.uLeap = { value: leap };
        s.vertexShader = s.vertexShader
          .replace('#include <common>', `#include <common>\n${ARC}`)
          .replace('#include <beginnormal_vertex>', 'vec2 arcT;\nvec3 arcP = arcPoint(position, arcT);\nvec3 objectNormal = vec3(normal.x, normal.y * arcT.y + normal.z * arcT.x, normal.z * arcT.y - normal.y * arcT.x);')
          .replace('#include <begin_vertex>', 'vec3 transformed = arcP;');
      };
      mat.onBeforeCompile = patch;
      mat.customProgramCacheKey = () => `boto${i}`;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.name = 'boto';
      this.group.add(mesh);
      this.pods.push({ mesh, leap, t: -1, dur: 1, wait: 1 + i * 2.3, from: 0, to: 0, entered: false, left: false });
    }
    for (let i = 0; i < 6; i++) this.splashes.push(this.makeSplash());
  }

  private makeSplash(): Splash {
    const pos = new Float32Array(DROPS * 3).fill(-50);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf2efe6, size: 0.085, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false }));
    points.frustumCulled = false;
    points.visible = false;
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), foamMaterial());
    ring.visible = false;
    this.group.add(points, ring);
    return { points, pos, vel: new Float32Array(DROPS * 3), ring, t: -1 };
  }

  private splash(x: number, z: number, dx: number, dz: number, power: number) {
    const s = this.splashes[this.next++ % this.splashes.length];
    s.t = 0;
    s.points.visible = s.ring.visible = true;
    s.ring.position.set(x, WATER_Y + 0.05, z);
    for (let i = 0; i < DROPS; i++) {
      const a = Math.random() * TAU, r = Math.random() * 0.3, v = Math.random() * power;
      s.pos.set([x + Math.cos(a) * r, WATER_Y, z + Math.sin(a) * r], i * 3);
      s.vel.set([Math.cos(a) * v * 0.62 + dx * power * 0.3, (0.5 + Math.random() * 0.9) * power, Math.sin(a) * v * 0.62 + dz * power * 0.3], i * 3);
    }
  }

  update(ctx: FrameCtx) {
    const dt = Math.min(ctx.dt, 0.1);
    for (const p of this.pods) {
      if (p.t < 0) {
        p.wait -= dt;
        if (p.wait > 0) continue;
        this.surface(p, ctx);
        continue;
      }
      p.t += dt;
      const k = p.t / p.dur;
      const u = p.from + (p.to - p.from) * k;
      p.leap.x = u;
      const { x, z } = p.mesh.position;
      const h = p.mesh.rotation.y, sx = Math.sin(h), sz = Math.cos(h);
      const w = p.leap.z;
      // Beak breaks the surface, then the body dives back in at the far end of the arc.
      if (!p.entered && u + 1.1 > -w) {
        p.entered = true;
        this.splash(x - sx * w, z - sz * w, sx, sz, 1 + p.leap.y);
      }
      if (!p.left && u + 0.9 > w) {
        p.left = true;
        this.splash(x + sx * w, z + sz * w, sx, sz, 1.3 + p.leap.y * 1.5);
      }
      if (k >= 1) {
        p.t = -1;
        p.wait = 2.5 + Math.random() * 6;
        p.mesh.visible = false;
      }
    }
    for (const s of this.splashes) {
      if (s.t < 0) continue;
      s.t += dt;
      for (let i = 0; i < DROPS; i++) {
        const o = i * 3;
        s.vel[o + 1] -= 9.8 * dt;
        s.pos[o] += s.vel[o] * dt;
        s.pos[o + 1] = Math.max(-1, s.pos[o + 1] + s.vel[o + 1] * dt);
        s.pos[o + 2] += s.vel[o + 2] * dt;
      }
      s.points.geometry.attributes.position.needsUpdate = true;
      const r = 0.6 + Math.sqrt(s.t) * 1.25;
      s.ring.scale.set(r, 1, r);
      s.ring.material.uniforms.uAge.value = s.t / 1.9;
      s.ring.material.uniforms.uLight.value = 1 - ctx.night * 0.92;
      if (s.t > 1.9) {
        s.t = -1;
        s.points.visible = s.ring.visible = false;
      }
    }
  }

  /** Picks the pool nearest to the camera most of the time, so there is usually a show to watch. */
  private surface(p: (typeof this.pods)[number], ctx: FrameCtx) {
    const cam = ctx.camera.position;
    let pool = POOLS[Math.floor(Math.random() * POOLS.length)];
    if (Math.random() < 0.75) for (const q of POOLS) if (Math.hypot(q[0] - cam.x, q[1] - cam.z) < Math.hypot(pool[0] - cam.x, pool[1] - cam.z)) pool = q;
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * pool[2];
    p.mesh.position.set(pool[0] + Math.cos(a) * r, WATER_Y - 0.12, pool[1] + Math.sin(a) * r * 0.45);
    p.mesh.rotation.y = Math.random() * TAU;
    p.mesh.updateMatrixWorld();
    // Mostly lazy rolls that show the back, sometimes a full leap.
    const jump = Math.random() < 0.38;
    p.leap.set(0, jump ? 0.95 + Math.random() * 0.55 : 0.2 + Math.random() * 0.16, jump ? 1.55 + Math.random() * 0.5 : 1.35, (Math.random() - 0.5) * (jump ? 0.9 : 0.3));
    p.from = -p.leap.z - 1.6;
    p.to = p.leap.z + 1.6;
    p.dur = jump ? 1.35 : 2.3;
    p.t = 0;
    p.entered = p.left = false;
    p.leap.x = p.from;
    p.mesh.visible = true;
  }
}
