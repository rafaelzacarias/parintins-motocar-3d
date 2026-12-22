/** GPS guide painted on the road: chevrons of light flowing towards the destination. */
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/math';
import { terrainHeight } from '../world/terrain';
import { CLOCK, type FxUniforms, fxMaterial, fxMesh } from './shared';

const HALF_WIDTH = 0.55;
const LIFT = 0.05;
/** Metres ahead of the player that are drawn. */
const REACH = 142;
/** Resolution of the smoothed centre line before it is thinned out again. */
const FINE = 0.8;
const MAX_FINE = 4096;
const MAX_SECTIONS = 1500;
const DEFAULT_COLOR = 0x35e6b8;

export class RouteRibbon {
  readonly mesh: THREE.Mesh;
  private geometry = new THREE.BufferGeometry();
  private position: THREE.BufferAttribute;
  private along: THREE.BufferAttribute;
  /** Centre line of the cross-sections: x, z, metres to the destination (negative, 0 at the end). */
  private line = new Float32Array(MAX_SECTIONS * 3);
  private sections = 0;
  private source: THREE.Vector3[] = [];
  private sourceCount = 0;
  private fine = new Float32Array(MAX_FINE * 4);
  private swap = new Float32Array(MAX_FINE * 4);

  /** Section the player is on, and squared distance to it. */
  private cursor = 0;
  private near = 0;
  private head = 0;
  private snap = false;
  private shown = 0;
  private wanted = false;
  private uColor = { value: new THREE.Color(DEFAULT_COLOR) };
  private uSpan = { value: new THREE.Vector3() };
  private hsl = { h: 0, s: 0, l: 0 };

  constructor(u: FxUniforms) {
    this.position = new THREE.BufferAttribute(new Float32Array(MAX_SECTIONS * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.along = new THREE.BufferAttribute(new Float32Array(MAX_SECTIONS * 4), 2).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('aAlong', this.along);
    const index = new Uint16Array((MAX_SECTIONS - 1) * 6);
    for (let i = 0, o = 0; i < MAX_SECTIONS - 1; i++) {
      const a = i * 2;
      index[o++] = a;
      index[o++] = a + 1;
      index[o++] = a + 3;
      index[o++] = a;
      index[o++] = a + 3;
      index[o++] = a + 2;
    }
    this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    this.mesh = fxMesh('fx-route', this.geometry, fxMaterial({
      name: 'fx-route',
      uniforms: { ...u, uColor: this.uColor, uSpan: this.uSpan },
      vertex: VERTEX,
      fragment: FRAGMENT,
    }), -10);
  }

  set(points: THREE.Vector3[] | null, color?: number): void {
    if (color !== undefined) this.paint(color);
    this.wanted = !!points && points.length > 1;
    if (!this.wanted || this.unchanged(points!)) return;
    // A re-plan that merely drops the driven part swaps in silently; a new way there blinks in.
    if (!this.continues(points!)) this.shown = Math.min(this.shown, 0.4);
    this.remember(points!);
    this.build(points!);
    this.snap = true;
  }

  /** Pastels wash out as light on sunlit asphalt: keep the hue, deepen the tone. */
  private paint(hex: number): void {
    const c = this.uColor.value.setHex(hex);
    c.getHSL(this.hsl);
    c.setHSL(this.hsl.h, this.hsl.s < 0.1 ? this.hsl.s : Math.max(this.hsl.s, 0.8), Math.min(this.hsl.l, 0.56));
  }

  /** Direction of travel where the route passes within `reach` metres of a point, or null. */
  headingAt(x: number, z: number, reach: number): number | null {
    if (!this.wanted) return null;
    let best = reach * reach, at = -1;
    for (let i = 0; i < this.sections; i++) {
      const d = (this.line[i * 3] - x) ** 2 + (this.line[i * 3 + 1] - z) ** 2;
      if (d < best) {
        best = d;
        at = i;
      }
    }
    if (at < 0) return null;
    const a = Math.max(0, at - 1) * 3, b = Math.min(this.sections - 1, at + 1) * 3;
    return Math.atan2(this.line[b] - this.line[a], this.line[b + 1] - this.line[a + 1]);
  }

  update(dt: number, time: number, player: THREE.Vector3): void {
    this.shown = clamp(this.shown + (this.wanted ? dt / 0.45 : -dt / 0.25));
    this.mesh.visible = this.shown > 0 && this.sections > 1;
    if (!this.mesh.visible) {
      if (!this.wanted) this.sourceCount = 0;
      return;
    }
    const s = this.project(player.x, player.z);
    this.head = this.snap ? s : damp(this.head, s, 12, dt);
    this.snap = false;

    // Only the visible window is drawn.
    let from = this.cursor;
    while (from > 0 && this.line[from * 3 + 2] > this.head - 1) from--;
    let to = from;
    while (to < this.sections - 1 && this.line[to * 3 + 2] < this.head + REACH) to++;
    this.geometry.setDrawRange(from * 6, (to - from) * 6);
    this.uSpan.value.set(this.head, smoothstep(0, 1, this.shown), (time * 3.6) % (CLOCK * 2.4));
  }

  clear(): void {
    this.wanted = false;
    this.shown = 0;
    this.sourceCount = 0;
    this.mesh.visible = false;
  }

  private unchanged(points: THREE.Vector3[]): boolean {
    if (points.length !== this.sourceCount) return false;
    for (let i = 0; i < points.length; i++) if (!points[i].equals(this.source[i])) return false;
    return true;
  }

  private continues(points: THREE.Vector3[]): boolean {
    if (this.sourceCount === 0 || points[points.length - 1].distanceToSquared(this.source[this.sourceCount - 1]) > 1) return false;
    const mid = points[points.length >> 1];
    return this.headingAt(points[0].x, points[0].z, 4) !== null && this.headingAt(mid.x, mid.z, 4) !== null;
  }

  private remember(points: THREE.Vector3[]): void {
    while (this.source.length < points.length) this.source.push(new THREE.Vector3());
    points.forEach((p, i) => this.source[i].copy(p));
    this.sourceCount = points.length;
  }

  /** Route coordinate of the point nearest to the player; searches around the last answer first. */
  private project(x: number, z: number): number {
    this.near = Infinity;
    let s = this.snap ? 0 : this.scan(x, z, this.cursor - 8, this.cursor + 24, 0);
    if (this.near > 400) s = this.scan(x, z, 0, this.sections, s);
    return s;
  }

  private scan(x: number, z: number, from: number, to: number, s: number): number {
    const { line } = this;
    for (let i = Math.max(0, from), end = Math.min(this.sections - 1, to); i < end; i++) {
      const o = i * 3;
      const dx = line[o + 3] - line[o], dz = line[o + 4] - line[o + 1];
      const t = clamp(((x - line[o]) * dx + (z - line[o + 1]) * dz) / (dx * dx + dz * dz || 1));
      const d = (line[o] + dx * t - x) ** 2 + (line[o + 1] + dz * t - z) ** 2;
      if (d >= this.near) continue;
      this.near = d;
      this.cursor = i;
      s = line[o + 2] + (line[o + 5] - line[o + 2]) * t;
    }
    return s;
  }

  private build(points: THREE.Vector3[]): void {
    const count = this.smooth(points);
    const f = this.fine;
    const pos = this.position.array as Float32Array;
    const uv = this.along.array as Float32Array;
    let n = 0, s = 0, since = 0, turn = 0;
    let px = f[0], pz = f[1], heading = 0;
    // Long routes trade smoothness for reach, never the other way round.
    const coarse = Math.max(3, (count * FINE) / (MAX_SECTIONS * 0.7));
    for (let i = 0; i < count && n < MAX_SECTIONS; i++) {
      const o = i * 4;
      const a = Math.max(0, i - 1) * 4, b = Math.min(count - 1, i + 1) * 4;
      let tx = f[b] - f[a], tz = f[b + 1] - f[a + 1];
      const l = Math.hypot(tx, tz) || 1;
      tx /= l;
      tz /= l;
      const h = Math.atan2(tx, tz);
      const step = Math.hypot(f[o] - px, f[o + 1] - pz);
      s += step;
      since += step;
      if (i > 0) turn += Math.abs(Math.atan2(Math.sin(h - heading), Math.cos(h - heading)));
      px = f[o];
      pz = f[o + 1];
      heading = h;
      if (i > 0 && i < count - 1 && since < coarse && turn < 0.14) continue;
      since = turn = 0;
      this.line[n * 3] = px;
      this.line[n * 3 + 1] = pz;
      this.line[n * 3 + 2] = s;
      for (let side = 0; side < 2; side++) {
        const k = side ? HALF_WIDTH : -HALF_WIDTH;
        const x = px - tz * k, z = pz + tx * k;
        const v = n * 2 + side;
        pos[v * 3] = x;
        pos[v * 3 + 1] = this.drape(x, z, f[o + 2], f[o + 3]) + LIFT;
        pos[v * 3 + 2] = z;
        uv[v * 2] = side ? 1 : -1;
        uv[v * 2 + 1] = s;
      }
      n++;
    }
    // Measured from the destination, so a re-plan never makes the chevrons jump.
    for (let i = 0; i < n; i++) {
      this.line[i * 3 + 2] -= s;
      uv[i * 4 + 1] -= s;
      uv[i * 4 + 3] -= s;
    }
    this.sections = n;
    this.cursor = 0;
    this.position.needsUpdate = true;
    this.along.needsUpdate = true;
  }

  /** On the ground follow the terrain exactly; on decks and ramps trust the given heights. */
  private drape(x: number, z: number, y: number, above: number): number {
    const raised = smoothstep(0.25, 0.6, Math.abs(above));
    const onGround = terrainHeight(x, z) + above;
    return onGround + (y - onGround) * raised;
  }

  /** Catmull-Rom through the points, resampled evenly, then relaxed so street corners become arcs. Fills `fine` with x, z, y, y above terrain. */
  private smooth(points: THREE.Vector3[]): number {
    const f = this.fine;
    const last = points.length - 1;
    let count = 0, carry = 0;
    for (let i = 0; i < last && count < MAX_FINE - 1; i++) {
      const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(last, i + 2)];
      const len = Math.hypot(p2.x - p1.x, p2.z - p1.z);
      if (len < 0.05) continue;
      // Tangents scaled to this span (centripetal-like): uneven spacing cannot make loops.
      const k1 = len / (Math.hypot(p2.x - p0.x, p2.z - p0.z) || 1), k2 = len / (Math.hypot(p3.x - p1.x, p3.z - p1.z) || 1);
      const ax = (p2.x - p0.x) * k1, az = (p2.z - p0.z) * k1, bx = (p3.x - p1.x) * k2, bz = (p3.z - p1.z) * k2;
      const h1 = p1.y - terrainHeight(p1.x, p1.z), h2 = p2.y - terrainHeight(p2.x, p2.z);
      let d = carry;
      for (; d < len && count < MAX_FINE - 1; d += FINE) {
        const t = d / len, t2 = t * t, t3 = t2 * t;
        const c0 = 2 * t3 - 3 * t2 + 1, c1 = t3 - 2 * t2 + t, c2 = 3 * t2 - 2 * t3, c3 = t3 - t2;
        const o = count++ * 4;
        f[o] = p1.x * c0 + ax * c1 + p2.x * c2 + bx * c3;
        f[o + 1] = p1.z * c0 + az * c1 + p2.z * c2 + bz * c3;
        f[o + 2] = p1.y + (p2.y - p1.y) * t;
        f[o + 3] = h1 + (h2 - h1) * t;
      }
      carry = d - len;
    }
    const end = points[last], o = count++ * 4;
    f[o] = end.x;
    f[o + 1] = end.z;
    f[o + 2] = end.y;
    f[o + 3] = end.y - terrainHeight(end.x, end.z);

    const g = this.swap;
    for (let pass = 0; pass < 12; pass++) {
      const [a, b] = pass % 2 ? [g, f] : [f, g];
      b.set(a.subarray(0, 4));
      b.set(a.subarray((count - 1) * 4, count * 4), (count - 1) * 4);
      for (let i = 4; i < (count - 1) * 4; i++) b[i] = a[i] * 0.5 + (a[i - 4] + a[i + 4]) * 0.25;
    }
    return count;
  }
}

const VERTEX = /* glsl */ `
in vec2 aAlong;      // side -1..1, metres to the destination (0 at the end)
uniform vec3 uSpan;  // player's place along the route, fade, flow offset
out vec2 vLane;
out float vDist, vFade;

void main() {
  float ahead = aAlong.y - uSpan.x;
  vLane = aAlong;
  vDist = distance(cameraPosition, position);
  vFade = uSpan.y * smoothstep(2.4, 7.0, ahead) * (1.0 - smoothstep(96.0, 140.0, ahead)) * (1.0 - smoothstep(-3.0, -0.4, aAlong.y));
  gl_Position = fxProject(position, 0.06 + vDist * 0.012);
}
`;

const FRAGMENT = /* glsl */ `
in vec2 vLane;
in float vDist, vFade;
uniform vec3 uColor;
uniform vec3 uSpan;

const float PERIOD = 2.4;

void main() {
  float x = abs(vLane.x);
  // Distance behind the tip line of the nearest chevron, in metres.
  float s = vLane.y + x * 0.5 - uSpan.z;
  float back = PERIOD - mod(s, PERIOD);
  float aa = max(fwidth(vLane.y) * 1.2, 0.012);
  float edgeX = max(fwidth(vLane.x) * 1.2, 0.02);

  float tip = smoothstep(0.0, aa, back) * (1.0 - smoothstep(PERIOD - aa, PERIOD, back));
  float bar = tip * (1.0 - smoothstep(0.5 - aa, 0.5 + aa, back));
  float wake = tip * exp(-max(back - 0.42, 0.0) * 2.1) * 0.42;
  float inside = 1.0 - smoothstep(0.78 - edgeX, 0.78 + edgeX, x);
  float body = (1.0 - smoothstep(0.3, 1.0, x)) * 0.2;
  float railX = (x - 0.91) / max(0.06, edgeX);
  float rail = exp(-railX * railX) * 0.55;

  // Far away the pattern is finer than a pixel: settle on its average.
  float far = smoothstep(0.25, 0.9, aa / PERIOD * 2.6);
  float chevron = mix((bar + wake) * inside, 0.45 * inside, far);

  // A travelling pulse keeps the eye moving forward.
  float pulse = 0.85 + 0.3 * pow(fxSat(0.5 + 0.5 * sin((vLane.y - uSpan.z * 3.1) * 0.12)), 6.0);
  float a = clamp((chevron * pulse + rail + body) * vFade, 0.0, 1.0);
  if (a < 0.004) discard;

  // Saturated paint by day, soft neon by night; only the chevron's leading edge goes pale.
  float lip = bar * inside * (1.0 - far) * exp(-back * 7.0);
  vec3 color = uColor * mix(1.1, 1.3, uNight) * mix(1.0, FX_POWER, 0.35 + 0.3 * uNight) + vec3(1.0, 0.98, 0.9) * lip * 0.28;
  color *= 0.8 + 0.3 * chevron;
  gl_FragColor = fxOut(color, a * mix(0.96, 0.8, uNight), mix(0.0, 0.4, uNight), vDist);
}
`;
