/** Tyre marks: a ring buffer of quads that share edges per wheel, so they read as one continuous ribbon. */
import * as THREE from 'three';
import { CLOCK, type FxUniforms, InstanceRing, fxMaterial, fxMesh, quadGeometry, trackViewport } from './shared';

const STRIDE = 20;
const SLOTS = 8;
const LIFT = 0.016;
/** Longest straight segment; bends are cut shorter. */
const SEGMENT = 0.75;
const HOLD = 11;
const FADE = 15;

class Pen {
  down = false;
  /** Instance being stretched towards the wheel, or -1. */
  live = -1;
  x = 0;
  y = 0;
  z = 0;
  sx = 0;
  sy = 0;
  sz = 0;
  dx = 0;
  dz = 0;
  alpha = 0;
  along = 0;
}

export class Skids {
  readonly mesh: THREE.Mesh;
  private ring: InstanceRing;
  private pens = Array.from({ length: SLOTS }, () => new Pen());
  private now = 0;
  private until = 0;
  /** Next slot to be reused, and the ring size once it has wrapped (0 before). */
  private uRing = { value: new THREE.Vector2() };

  constructor(capacity: number, u: FxUniforms) {
    this.ring = new InstanceRing(capacity, STRIDE);
    const g = quadGeometry();
    g.setAttribute('aFrom', this.ring.attribute(4, 0));
    g.setAttribute('aTo', this.ring.attribute(4, 4));
    g.setAttribute('aSideA', this.ring.attribute(4, 8));
    g.setAttribute('aSideB', this.ring.attribute(4, 12));
    g.setAttribute('aInfo', this.ring.attribute(4, 16));
    g.instanceCount = 0;
    this.mesh = fxMesh('fx-skids', g, fxMaterial({
      name: 'fx-skids',
      uniforms: { ...u, uRing: this.uRing },
      vertex: VERTEX,
      fragment: FRAGMENT,
      defines: { CLOCK: CLOCK.toFixed(1), HOLD: HOLD.toFixed(1), FADE: FADE.toFixed(1) },
    }), -20);
    this.mesh.onBeforeRender = trackViewport(u);
  }

  mark(slot: number, pos: THREE.Vector3, normal: THREE.Vector3, width: number, alpha: number): void {
    const pen = this.pens[slot];
    if (!pen) return;
    if (alpha <= 0.02) {
      pen.down = false;
      return;
    }
    const x = pos.x + normal.x * LIFT, y = pos.y + normal.y * LIFT, z = pos.z + normal.z * LIFT;
    const dx = x - pen.x, dy = y - pen.y, dz = z - pen.z;
    const len = Math.hypot(dx, dy, dz);
    if (!pen.down || len > 4) {
      pen.down = true;
      pen.live = -1;
      pen.x = x;
      pen.y = y;
      pen.z = z;
      pen.dx = pen.dz = 0;
      pen.alpha = 0;
      return;
    }
    if (len < 0.03) return;

    let sx = normal.y * dz - normal.z * dy, sy = normal.z * dx - normal.x * dz, sz = normal.x * dy - normal.y * dx;
    const k = (width * 0.5) / (Math.hypot(sx, sy, sz) || 1);
    sx *= k;
    sy *= k;
    sz *= k;
    const d = this.ring.data;
    if (pen.live < 0) {
      if (pen.dx === 0 && pen.dz === 0) {
        pen.sx = sx;
        pen.sy = sy;
        pen.sz = sz;
      }
      pen.live = this.ring.next();
      const o = pen.live * STRIDE;
      d[o] = pen.x;
      d[o + 1] = pen.y;
      d[o + 2] = pen.z;
      d[o + 3] = pen.alpha;
      d[o + 8] = pen.sx;
      d[o + 9] = pen.sy;
      d[o + 10] = pen.sz;
      d[o + 11] = pen.along;
      d[o + 16] = this.now % CLOCK;
      d[o + 17] = pen.live;
      d[o + 18] = slot * 7.3;
      pen.dx = dx / len;
      pen.dz = dz / len;
    } else {
      this.ring.touch(pen.live);
    }
    const o = pen.live * STRIDE;
    d[o + 4] = x;
    d[o + 5] = y;
    d[o + 6] = z;
    d[o + 7] = alpha;
    d[o + 12] = sx;
    d[o + 13] = sy;
    d[o + 14] = sz;
    d[o + 15] = pen.along + len;
    this.until = this.now + HOLD + FADE;

    const straight = (dx * pen.dx + dz * pen.dz) / len;
    if (len > SEGMENT || (len > 0.14 && straight < 0.998)) {
      pen.x = x;
      pen.y = y;
      pen.z = z;
      pen.sx = sx;
      pen.sy = sy;
      pen.sz = sz;
      pen.dx = dx / len;
      pen.dz = dz / len;
      pen.alpha = alpha;
      pen.along += len;
      pen.live = -1;
    }
  }

  update(time: number): void {
    this.now = time;
    if (time >= this.until && this.ring.used > 0) this.clear();
    this.ring.commit();
    const { head, used, capacity } = this.ring;
    this.mesh.visible = used > 0;
    this.uRing.value.set(head, used === capacity ? capacity : 0);
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = used;
  }

  clear(): void {
    this.until = 0;
    this.ring.reset();
    for (const p of this.pens) {
      p.down = false;
      p.live = -1;
    }
    this.mesh.visible = false;
  }
}

const VERTEX = /* glsl */ `
in vec4 aFrom;    // start point, opacity
in vec4 aTo;      // end point, opacity
in vec4 aSideA;   // half-width vector at the start, metres since the pen went down
in vec4 aSideB;   // the same at the end
in vec4 aInfo;    // birth, index, seed
uniform vec2 uRing;
out vec2 vUv;
out float vAlpha, vDist;
flat out float vSeed;

void main() {
  float age = mod(uClock - aInfo.x + CLOCK, CLOCK);
  if (age >= HOLD + FADE) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float e = position.y * 0.5 + 0.5;
  vec3 p = mix(aFrom.xyz, aTo.xyz, e), side = mix(aSideA.xyz, aSideB.xyz, e) * 1.2;
  vDist = distance(cameraPosition, p);
  // Far marks stay a pixel wide and fade instead of breaking into dashes.
  float thin = min(1.0, length(side) / (fxPixel(vDist) * 0.8));
  p += side * position.x / max(thin, 0.05);
  vAlpha = thin * mix(aFrom.w, aTo.w, e) * (1.0 - smoothstep(HOLD, HOLD + FADE, age)) * (1.0 - smoothstep(80.0, 130.0, vDist));
  // Dissolve the oldest marks before the ring reuses them.
  if (uRing.y > 0.0) vAlpha *= smoothstep(0.0, 0.12, mod(aInfo.y - uRing.x + uRing.y, uRing.y) / uRing.y);
  vUv = vec2(position.x, mix(aSideA.w, aSideB.w, e));
  vSeed = aInfo.z;
  gl_Position = fxProject(p, 0.02 + vDist * 0.008);
}
`;

const FRAGMENT = /* glsl */ `
in vec2 vUv;
in float vAlpha, vDist;
flat in float vSeed;

void main() {
  if (vAlpha == 0.0) discard;
  float grain = fxNoise(vec2(vUv.x * 3.5 + vSeed, vUv.y * 1.5)) * 0.55 + fxNoise(vec2(vUv.x * 8.0 + vSeed, vUv.y * 6.0)) * 0.45;
  float across = abs(vUv.x);
  float edge = 1.0 - smoothstep(0.55, 1.0, across + (grain - 0.5) * 0.3);
  float shoulders = 0.7 + 0.3 * smoothstep(0.15, 0.5, across);
  float a = vAlpha * edge * shoulders * (0.6 + 0.62 * grain);
  if (a < 0.004) discard;
  gl_FragColor = fxOut(vec3(0.012, 0.011, 0.012), a * 0.86, 0.0, vDist);
}
`;
