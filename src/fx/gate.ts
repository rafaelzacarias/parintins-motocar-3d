/** Race gate: an inflatable arch in the marker's colour with a red-and-blue PARINTINS banner. Lights up from inside at night. */
import * as THREE from 'three';
import type { IconAtlas } from './icons';
import type { FxUniforms } from './shared';

const CAPACITY = 12;
/** Leg centre to arch centre, crown height, corner radius, tube radius. Leaves 8 m clear between the legs. */
const REACH = 4.5, CROWN = 5.3, CORNER = 1.55, TUBE = 0.46;
const SIDES = 14;
const BAYS = 19;
const RINGS_PER_BAY = 5;

export class Gates {
  readonly mesh: THREE.InstancedMesh;
  private tint: THREE.InstancedBufferAttribute;
  private count = 0;
  private pose = new THREE.Object3D();

  constructor(u: FxUniforms, icons: IconAtlas) {
    const material = new THREE.MeshStandardMaterial({ map: icons.texture, vertexColors: true, roughness: 0.4 });
    material.name = 'fx-gate';
    material.onBeforeCompile = (s) => {
      s.uniforms.uNight = u.uNight;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aTint;\nattribute vec2 aSkin;\nvarying float vGlow;')
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(1.0), aTint, aSkin.x);\nvGlow = aSkin.y;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * uNight;');
    };
    material.customProgramCacheKey = () => 'fx-gate';
    const geometry = archGeometry(icons);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    geometry.setAttribute('aTint', this.tint);
    this.mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
    this.mesh.name = 'fx-gates';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  begin(): void {
    this.count = 0;
  }

  /** `scale` 0..1+ inflates it from flat. */
  add(x: number, y: number, z: number, heading: number, scale: number, radius: number, color: THREE.Color): void {
    if (this.count >= CAPACITY || scale < 0.01) return;
    // Built for a radius of 4; larger zones widen it only a little so the legs stay on the sidewalk.
    const size = Math.min(1.25, Math.max(1, 0.6 + radius * 0.1));
    this.pose.position.set(x, y, z);
    this.pose.rotation.y = heading;
    this.pose.scale.set(size * (0.55 + 0.45 * scale), size * scale, size * (0.3 + 0.7 * scale));
    this.pose.updateMatrix();
    this.mesh.setMatrixAt(this.count, this.pose.matrix);
    this.tint.setXYZ(this.count, color.r, color.g, color.b);
    this.count++;
  }

  end(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count === 0) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tint.needsUpdate = true;
  }
}

/** Centre line of the tube at arc length s: position and direction in the XY plane. */
function archPath(s: number, out: { x: number; y: number; tx: number; ty: number }): void {
  const leg = CROWN - CORNER, bend = (Math.PI / 2) * CORNER, top = 2 * (REACH - CORNER);
  const half = leg + bend + top / 2;
  const mirrored = s > half;
  const q = mirrored ? 2 * half - s : s;
  if (q < leg) Object.assign(out, { x: -REACH, y: q, tx: 0, ty: 1 });
  else if (q < leg + bend) {
    const a = (q - leg) / CORNER;
    Object.assign(out, { x: -REACH + CORNER - Math.cos(a) * CORNER, y: leg + Math.sin(a) * CORNER, tx: Math.sin(a), ty: Math.cos(a) });
  } else Object.assign(out, { x: -REACH + CORNER + (q - leg - bend), y: CROWN, tx: 1, ty: 0 });
  if (mirrored) {
    out.x = -out.x;
    out.ty = -out.ty;
  }
}

function archGeometry(icons: IconAtlas): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], skin: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  const [bu, bv] = icons.blank;
  const vert = (p: number[], n: number[], hex: number, tint: number, glow: number, u = bu, v = bv) => {
    pos.push(p[0], p[1], p[2]);
    nor.push(n[0], n[1], n[2]);
    uv.push(u, v);
    c.setHex(hex);
    col.push(c.r, c.g, c.b);
    skin.push(tint, glow);
    return pos.length / 3 - 1;
  };
  const face = (pts: number[][], hex: number, tint: number, glow: number, uvs?: number[][]) => {
    const [a, b, d] = pts;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    const at = pts.map((p, i) => vert(p, [n[0] / l, n[1] / l, n[2] / l], hex, tint, glow, uvs?.[i][0], uvs?.[i][1]))[0];
    for (let i = 2; i < pts.length; i++) idx.push(at, at + i - 1, at + i);
  };

  // Tube: puffy bays pinched at the seams, alternating team tint and cream.
  const total = 2 * (CROWN - CORNER) + Math.PI * CORNER + 2 * (REACH - CORNER);
  const at = { x: 0, y: 0, tx: 0, ty: 1 };
  for (let bay = 0; bay < BAYS; bay++) {
    const colored = bay % 2 === 0;
    for (let k = 0; k <= RINGS_PER_BAY; k++) {
      const f = k / RINGS_PER_BAY;
      archPath(((bay + f) / BAYS) * total, at);
      const swell = Math.sqrt(Math.sin(Math.PI * Math.min(1, Math.max(0, f))));
      const r = TUBE * (0.86 + 0.16 * swell);
      const lean = f < 0.2 ? -0.5 * (1 - f * 5) : f > 0.8 ? 0.5 * (f * 5 - 4) : 0;
      const start = pos.length / 3;
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        // Frame: across = (ty, -tx) in the arch plane, z out of it.
        const nx = at.ty * ca + at.tx * lean, ny = -at.tx * ca + at.ty * lean;
        const l = Math.hypot(nx, ny, sa);
        vert([at.x + at.ty * ca * r, at.y - at.tx * ca * r, sa * r], [nx / l, ny / l, sa / l], colored ? 0xffffff : 0xfff3dd, colored ? 1 : 0, colored ? 0.75 : 0.3);
        if (k > 0 && j < SIDES) {
          const p = start + j, q = p - SIDES - 1;
          idx.push(q, p, q + 1, q + 1, p, p + 1);
        }
      }
    }
  }

  // Weighted feet.
  for (const side of [-1, 1]) {
    const cx = side * REACH, N = 18;
    const rings: [number, number][] = [[0.78, 0], [0.78, 0.14], [0.7, 0.2], [0.44, 0.22]];
    for (let r = 0; r < rings.length - 1; r++) {
      for (let j = 0; j < N; j++) {
        const a0 = (j / N) * Math.PI * 2, a1 = ((j + 1) / N) * Math.PI * 2;
        const q = (a: number, [rad, y]: [number, number]) => [cx + Math.cos(a) * rad, y, -Math.sin(a) * rad];
        face([q(a0, rings[r]), q(a1, rings[r]), q(a1, rings[r + 1]), q(a0, rings[r + 1])], r === 1 ? 0xffc52b : 0x26262b, 0, 0);
      }
    }
  }

  // Banner: a padded panel slung under the beam, bellied slightly by the wind.
  const [u0, v0, u1, v1] = icons.banner;
  const W = 7.3, H = 0.92, top = CROWN - TUBE + 0.06, cols = 14;
  const belly = (x: number) => 0.05 * Math.cos((x / W) * Math.PI) + 0.02 * Math.sin(x * 2.6);
  for (let i = 0; i < cols; i++) {
    const f0 = i / cols, f1 = (i + 1) / cols, x0 = (f0 - 0.5) * W, x1 = (f1 - 0.5) * W;
    for (const s of [1, -1]) {
      const z0 = s * 0.06 + belly(x0), z1 = s * 0.06 + belly(x1);
      const a = [x0, top - H, z0 + s * 0.02], b = [x1, top - H, z1 + s * 0.02], d = [x1, top, z1], e = [x0, top, z0];
      const u = (f: number) => u0 + (u1 - u0) * (s > 0 ? f : 1 - f);
      face(s > 0 ? [a, b, d, e] : [b, a, e, d], 0xffffff, 0, 0.9, s > 0 ? [[u(f0), v0], [u(f1), v0], [u(f1), v1], [u(f0), v1]] : [[u(f1), v0], [u(f0), v0], [u(f0), v1], [u(f1), v1]]);
    }
    face([[x0, top - H, -0.08 + belly(x0)], [x1, top - H, -0.08 + belly(x1)], [x1, top - H, 0.08 + belly(x1)], [x0, top - H, 0.08 + belly(x0)]], 0xffc52b, 0, 0.3);
  }
  // Guy ropes from the banner's lower corners to the legs.
  for (const side of [-1, 1]) {
    const a = [side * W * 0.5, top - H + 0.05], b = [side * (REACH - TUBE * 0.9), top - H - 0.4];
    for (const s of [1, -1]) {
      const quad = [[a[0], a[1] + 0.025, 0], [a[0], a[1] - 0.025, 0], [b[0], b[1] - 0.025, 0], [b[0], b[1] + 0.025, 0]];
      face(s > 0 ? quad : [...quad].reverse(), 0xf2e6cc, 0, 0.1);
    }
  }

  // Medallion on the crown: a thick disc, ox head on both faces.
  {
    const cy = CROWN + TUBE + 0.5, r = 0.68, t = 0.11, N = 28, m = icons.medallion;
    const at = (a: number, z: number) => [Math.cos(a) * r, cy + Math.sin(a) * r, z];
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      const map = (a: number, s: number) => [m.u + Math.cos(a) * m.ru * s, m.v + Math.sin(a) * m.rv];
      face([[0, cy, t], at(a0, t), at(a1, t)], 0xffffff, 0, 0.7, [[m.u, m.v], map(a0, 1), map(a1, 1)]);
      face([[0, cy, -t], at(a1, -t), at(a0, -t)], 0xffffff, 0, 0.7, [[m.u, m.v], map(a1, -1), map(a0, -1)]);
      face([at(a0, -t), at(a1, -t), at(a1, t), at(a0, t)], 0xffc52b, 0, 0.4);
    }
  }

  // A swallowtail flag on each shoulder, one per ox.
  for (const side of [-1, 1]) {
    const x = side * (REACH - CORNER * 0.42), base = CROWN - 0.1, tip = CROWN + 1.75;
    for (let j = 0; j < 6; j++) {
      const a0 = (j / 6) * Math.PI * 2, a1 = ((j + 1) / 6) * Math.PI * 2;
      const q = (a: number, y: number) => [x + Math.cos(a) * 0.035, y, -Math.sin(a) * 0.035];
      face([q(a0, base), q(a1, base), q(a1, tip), q(a0, tip)], 0xffc52b, 0, 0.2);
    }
    const cloth = (k: number, edge: number) => {
      const f = k / 6;
      return [x + side * f * 1.05, tip - 0.05 - edge * 0.62 + (k === 6 ? 0 : 0.05 * Math.sin(f * 5)), 0.13 * f * Math.sin(f * 7)];
    };
    // Travelling along +z, +x is on the left: same order as the banner.
    const hex = side > 0 ? 0xd7141a : 0x0f4fc4;
    for (let k = 0; k < 6; k++) {
      // The fly end is notched.
      const half = k === 5 ? [[0, 0.5], [0.5, 1]] : [[0, 1]];
      for (const [e0, e1] of half) {
        const quad = k === 5 && e0 === 0 ? [cloth(5, 0), cloth(5, 0.5), cloth(6, 0)] : k === 5 ? [cloth(5, 0.5), cloth(5, 1), cloth(6, 1)] : [cloth(k, e0), cloth(k, e1), cloth(k + 1, e1), cloth(k + 1, e0)];
        face(quad, hex, 0, 0.6);
        face([...quad].reverse(), hex, 0, 0.6);
      }
    }
  }

  // Festoon bulbs down the front and back of the arch.
  const bulb = (x: number, y: number, z: number) => {
    const r = 0.062;
    const q = [[x + r, y, z], [x, y + r, z], [x - r, y, z], [x, y - r, z], [x, y, z + r], [x, y, z - r]];
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
      face([q[a], q[b], q[4]], 0xffe9a8, 0, 12);
      face([q[b], q[a], q[5]], 0xffe9a8, 0, 12);
    }
  };
  for (let i = 1; i < BAYS * 1.5; i++) {
    archPath((i / (BAYS * 1.5)) * total, at);
    for (const s of [1, -1]) bulb(at.x + at.ty * TUBE * 0.62, at.y - at.tx * TUBE * 0.62, s * TUBE * 0.72);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSkin', new THREE.Float32BufferAttribute(skin, 2));
  g.setIndex(idx);
  return g;
}
