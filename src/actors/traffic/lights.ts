/** Night lights without real light sources: soft pools on the road and halos around the lamps. */
import * as THREE from 'three';
import { G } from '../../gfx/globals';
import { GLARE } from '../../gfx/ink';
import type { Lamp } from './models';

const v = new THREE.Vector3();

export class NightLights {
  readonly group = new THREE.Group();
  private pools: THREE.InstancedMesh;
  private poolShape: THREE.InstancedBufferAttribute;
  private halos: THREE.InstancedMesh;
  private haloAt: THREE.InstancedBufferAttribute;
  private haloTint: THREE.InstancedBufferAttribute;
  private np = 0;
  private nh = 0;

  constructor(private capacity: number) {
    const common = { transparent: true, depthWrite: false, ...GLARE, toneMapped: true };

    const quad = new THREE.PlaneGeometry(2, 1, 1, 6).rotateX(-Math.PI / 2);
    this.poolShape = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    quad.setAttribute('iShape', this.poolShape);
    this.pools = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
      ...common,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      uniforms: { uNight: G.uNight, uRain: G.uRain },
      vertexShader: /* glsl */ `
        attribute vec4 iShape; // front z, rear z, lamp spread, strength
        varying vec2 vAt; varying vec4 vShape; varying float vFade;
        void main() {
          float t = 0.5 + position.z;
          vAt = vec2(position.x * mix(1.5, 4.4, t), mix(iShape.y - 2.2, iShape.x + 12.0, t));
          vShape = iShape;
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(vAt.x, 0.06, vAt.y, 1.0);
          vFade = 1.0 - smoothstep(70.0, 170.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight; uniform float uRain;
        varying vec2 vAt; varying vec4 vShape; varying float vFade;
        float beam(float x, float d) { float w = 0.42 + 0.24 * d; return exp(-1.3 * x * x / (w * w)); }
        void main() {
          float d = vAt.y - vShape.x;
          float head = step(0.0, d) * smoothstep(0.0, 1.6, d) * exp(-0.2 * d) * (1.0 - smoothstep(9.0, 12.0, d)) * 0.62 * (beam(vAt.x - vShape.z, d) + beam(vAt.x + vShape.z, d));
          float b = vShape.y - vAt.y - 0.55;
          float tail = exp(-1.7 * vAt.x * vAt.x / (1.0 + 2.0 * vShape.z * vShape.z) - 1.9 * b * b);
          vec3 c = vec3(1.0, 0.84, 0.58) * head * 0.62 + vec3(1.0, 0.05, 0.03) * tail * 0.2;
          gl_FragColor = vec4(c * uNight * vFade * vShape.w * (1.0 + 0.5 * uRain), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), capacity);

    const card = new THREE.PlaneGeometry(1, 1);
    const inst = () => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    card.setAttribute('iAt', (this.haloAt = inst()));
    card.setAttribute('iTint', (this.haloTint = inst()));
    this.halos = new THREE.InstancedMesh(card, new THREE.ShaderMaterial({
      ...common,
      vertexShader: /* glsl */ `
        attribute vec4 iAt; attribute vec4 iTint;
        varying vec2 vUv2; varying vec3 vTint;
        void main() {
          vUv2 = position.xy * 2.0;
          vTint = iTint.rgb;
          vec4 mv = modelViewMatrix * vec4(iAt.xyz, 1.0);
          // Pull towards the eye so the lamp itself never cuts the halo, and keep far lamps a few pixels wide.
          float d = length(mv.xyz);
          mv.xyz *= 1.0 - 0.22 / max(d, 0.5);
          mv.xy += position.xy * iAt.w * (1.0 + d * 0.012);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv2; varying vec3 vTint;
        void main() {
          float r = length(vUv2);
          float g = max(0.0, 1.0 - r);
          float streak = max(0.0, 1.0 - abs(vUv2.y) * 14.0) * max(0.0, 1.0 - abs(vUv2.x)) * 0.35;
          gl_FragColor = vec4(vTint * (g * g * g * 1.1 + 0.9 * smoothstep(0.24, 0.0, r) + streak), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), capacity * 4);
    for (const m of [this.pools, this.halos]) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.visible = false;
      m.renderOrder = 5;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);
    }
    // The halo shader reads iAt; the instance matrices only need to exist.
    const id = new THREE.Matrix4();
    for (let i = 0; i < capacity * 4; i++) this.halos.setMatrixAt(i, id);
  }

  begin() {
    this.np = this.nh = 0;
  }

  /** @param strength 0..1 lamp power (weak on bicycles) */
  add(m: THREE.Matrix4, lamps: readonly Lamp[], camera: THREE.Vector3, night: number, strength: number, braking: boolean) {
    if (this.np >= this.capacity) return;
    const i = this.np++;
    m.toArray(this.pools.instanceMatrix.array, i * 16);
    const s = this.poolShape.array;
    s[i * 4] = lamps[0].z;
    s[i * 4 + 1] = lamps[1].z;
    s[i * 4 + 2] = lamps[0].x;
    s[i * 4 + 3] = strength;
    const e = m.elements;
    for (const l of lamps) for (let side = 1; side >= (l.x ? -1 : 1); side -= 2) {
      v.set(l.x * side, l.y, l.z).applyMatrix4(m);
      const dx = camera.x - v.x, dy = camera.y - v.y, dz = camera.z - v.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      const facing = ((dx * e[8] + dy * e[9] + dz * e[10]) / d) * (l.head ? 1 : -1);
      if (facing < 0.05 || d > 220) continue;
      const k = this.nh++ * 4;
      const at = this.haloAt.array, tint = this.haloTint.array;
      at[k] = v.x;
      at[k + 1] = v.y;
      at[k + 2] = v.z;
      at[k + 3] = l.size * (l.head ? 1.9 : 1.5) * (0.6 + 0.4 * strength);
      const p = night * facing * (l.head ? facing * 1.5 * strength : braking ? 1.6 : 0.75);
      tint[k] = p;
      tint[k + 1] = p * (l.head ? 0.88 : 0.07);
      tint[k + 2] = p * (l.head ? 0.66 : 0.04);
    }
  }

  end() {
    this.pools.count = this.np;
    this.pools.visible = this.np > 0;
    this.halos.count = this.nh;
    this.halos.visible = this.nh > 0;
    if (!this.np) return;
    for (const [a, n] of [[this.pools.instanceMatrix, this.np], [this.poolShape, this.np], [this.haloAt, this.nh], [this.haloTint, this.nh]] as const) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}
