/** Static vehicles that dress the landmarks: ambulance, parked cars, twin-prop airliner, canoes and swan pedal boats. */
import * as THREE from 'three';
import { lerp } from '../../../core/math';
import type { V3 } from '../../../gfx/batcher';
import type { MatName } from '../../../gfx/materials';
import { PAL, RUBBER } from './props';
import { type B, loft, mix, pipe, prism, rbox, type Section, shade, turn } from './shapes';
import type { Site } from './site';

const GLASS = 0x141d24;

function wheel(b: B, x: number, y: number, z: number, R: number, w: number, side: number) {
  b.push(x, y, z, 0, 0, (-side * Math.PI) / 2);
  turn(b, 'matte', 0, -w / 2, 0, [[R * 0.55, 0], [R * 0.92, 0], [R, w * 0.18], [R, w * 0.82], [R * 0.92, w], [R * 0.62, w]], 16, { color: RUBBER });
  turn(b, 'metalPaint', 0, w * 0.2, 0, [[0, 0.02], [0.05, 0.05], [0.09, 0.02], [R * 0.45, 0.015], [R * 0.6, w * 0.28], [R * 0.63, w * 0.3]], 14, { color: 0xc3c9cf });
  b.pop();
}

/** Side profile extruded across the width, tapered towards the roof. Outline runs [z, y] clockwise from the rear bottom. */
function shell(b: B, outline: [number, number][], w: number, color: number, belt: number, tuck: number) {
  const sh = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: w - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelOffset: -0.05, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, 0, -(w - 0.12) / 2);
  g.rotateY(-Math.PI / 2);
  const p = g.getAttribute('position');
  const top = Math.max(...outline.map((q) => q[1]));
  for (let i = 0; i < p.count; i++) {
    const t = Math.max(0, (p.getY(i) - belt) / (top - belt));
    p.setX(i, p.getX(i) * (1 - tuck * t));
  }
  g.computeVertexNormals();
  b.add('metalPaint', g, undefined, { color });
}

export function ambulance(s: Site, x: number, z: number, rot: number) {
  const y = s.g(x, z) + 0.02;
  s.in(x, y, z, rot, () => {
    const d = s.d, W = 1.95;
    shell(d, [[-2.6, 0.42], [-2.6, 2.35], [-2.45, 2.48], [0.95, 2.48], [1.25, 2.36], [2.0, 1.42], [2.62, 1.2], [2.72, 1.0], [2.72, 0.42]], W, 0xfbfaf4, 1.3, 0.09);
    // Glass: windscreen, cab doors, frosted rear windows.
    d.quad('metalPaint', [-0.78, 1.5, 1.985], [0.78, 1.5, 1.985], [0.72, 2.3, 1.36], [-0.72, 2.3, 1.36], { color: GLASS });
    for (const q of [1, -1]) {
      const X = (h: number) => q * (W / 2 + 0.008) * (1 - 0.09 * ((h - 1.3) / 1.18));
      const pane = (z0: number, z1: number, z2: number, z3: number, c: number) => {
        const p: [V3, V3, V3, V3] = [[X(1.42), 1.42, z0], [X(1.42), 1.42, z1], [X(2.18), 2.18, z2], [X(2.18), 2.18, z3]];
        q > 0 ? d.quad('metalPaint', p[1], p[0], p[3], p[2], { color: c }) : d.quad('metalPaint', ...p, { color: c });
      };
      pane(0.62, 1.88, 1.38, 0.62, GLASS);
      pane(-2.2, -0.9, -0.9, -2.2, 0xbfd8de);
      d.box('metalPaint', q * (W / 2 + 0.005), 1.0, -0.05, 0.02, 0.16, 5.1, { color: 0xe8352b });
      d.box('metalPaint', q * (W / 2 + 0.005), 0.9, -0.05, 0.02, 0.06, 5.1, { color: 0x1f9a4d });
      s.sign('hosp.amb', q * (W / 2 + 0.03), 1.62, -0.28, 0.98, 0.31, { rotY: (q * Math.PI) / 2, color: 0xffffff });
      s.sign('hosp.cross', q * (W / 2 - 0.02), 1.82, -2.32, 0.42, 0.42, { rotY: (q * Math.PI) / 2, glow: 0.2 });
      d.box('metalPaint', q * (W / 2 + 0.01), 1.24, 0.5, 0.03, 0.04, 0.16, { color: 0x3a4148 });
      rbox(d, 'metalPaint', q * (W / 2 + 0.14), 1.44, 1.72, 0.2, 0.26, 0.1, 0.03, { color: 0x23262b, under: true });
      for (const wz of [1.72, -1.62]) {
        prism(d, 'metalPaint', q * (W / 2 - 0.01), 0.42, wz, Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * Math.PI) * 0.46, Math.sin((i / 12) * Math.PI) * 0.46] as [number, number]), 0.06, { rotY: Math.PI / 2, color: 0x1b1d20 });
        wheel(d, q * (W / 2 - 0.09), 0.36, wz, 0.36, 0.24, q);
      }
      rbox(d, 'metalPaint', q * 0.72, 0.98, 2.66, 0.36, 0.2, 0.12, 0.04, { color: 0xeef4f8, under: true });
      d.quad('lampGlow', [q * 0.72 - 0.13, 1.02, 2.725], [q * 0.72 + 0.13, 1.02, 2.725], [q * 0.72 + 0.13, 1.14, 2.725], [q * 0.72 - 0.13, 1.14, 2.725], { color: 0xfff6dc });
      d.box('metalPaint', q * 0.86, 1.0, -2.63, 0.14, 0.42, 0.05, { color: 0xd01818 });
    }
    s.sign('hosp.amb', 0, 1.3, 2.52, 1.1, 0.24, { rotX: -0.95, flip: true });
    rbox(d, 'metalPaint', 0, 0.4, 2.72, 1.94, 0.3, 0.2, 0.06, { color: 0x3a4148, under: true });
    rbox(d, 'metalPaint', 0, 0.42, -2.66, 1.9, 0.24, 0.18, 0.05, { color: 0x3a4148, under: true });
    d.box('metalPaint', 0, 0.78, 2.735, 0.9, 0.16, 0.03, { color: 0x23262b });
    // Light bar and roof vent.
    rbox(d, 'metalPaint', 0, 2.5, 0.75, 1.3, 0.09, 0.3, 0.03, { color: 0x23262b });
    for (const [q, c] of [[-0.42, 0xff2a1c], [0.42, 0x2a6aff]]) {
      rbox(d, 'lampGlow', q, 2.57, 0.75, 0.42, 0.13, 0.26, 0.04, { color: c });
      s.halo(q, 2.66, 0.75, 0.9, shade(c, 0.35));
    }
    rbox(d, 'metalPaint', 0, 2.5, -1.4, 0.7, 0.12, 0.7, 0.04, { color: 0xe4e2da });
    s.solid(0, 0.1, 0.05, W + 0.1, 2.5, 5.4, 0, 'metal');
  });
}

/** Everyday hatchback. */
export function parkedCar(s: Site, x: number, z: number, rot: number, color: number, taxi = false) {
  const y = s.g(x, z) + 0.02;
  s.in(x, y, z, rot, () => {
    const d = s.d, W = 1.66;
    shell(d, [[-1.92, 0.36], [-1.95, 0.9], [-1.72, 1.02], [-1.42, 1.42], [-1.2, 1.5], [0.1, 1.5], [0.32, 1.44], [0.98, 0.98], [1.76, 0.84], [1.92, 0.68], [1.92, 0.36]], W, color, 0.86, 0.17);
    const slope = (h: number) => (W / 2 + 0.008) * (1 - 0.17 * ((h - 0.86) / 0.64));
    for (const q of [1, -1]) {
      const pane = (z0: number, z1: number, z2: number, z3: number) => {
        const p: [V3, V3, V3, V3] = [[q * slope(0.98), 0.98, z0], [q * slope(0.98), 0.98, z1], [q * slope(1.4), 1.4, z2], [q * slope(1.4), 1.4, z3]];
        q > 0 ? d.quad('metalPaint', p[1], p[0], p[3], p[2], { color: GLASS }) : d.quad('metalPaint', ...p, { color: GLASS });
      };
      pane(-0.42, 0.82, 0.22, -0.42);
      pane(-1.52, -0.5, -0.5, -1.28);
      d.box('metalPaint', q * (W / 2 + 0.004), 0.82, -0.75, 0.02, 0.03, 0.16, { color: 0x23262b });
      d.box('metalPaint', q * (W / 2 + 0.004), 0.82, 0.25, 0.02, 0.03, 0.16, { color: 0x23262b });
      rbox(d, 'metalPaint', q * (W / 2 + 0.08), 0.96, 0.66, 0.14, 0.12, 0.09, 0.03, { color: shade(color, 0.8), under: true });
      for (const wz of [1.2, -1.22]) {
        prism(d, 'metalPaint', q * (W / 2 - 0.02), 0.32, wz, Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * Math.PI) * 0.37, Math.sin((i / 12) * Math.PI) * 0.37] as [number, number]), 0.06, { rotY: Math.PI / 2, color: 0x1b1d20 });
        wheel(d, q * (W / 2 - 0.08), 0.29, wz, 0.29, 0.19, q);
      }
      rbox(d, 'metalPaint', q * 0.6, 0.62, 1.88, 0.32, 0.15, 0.1, 0.04, { color: 0xeaf0f4, under: true });
      d.box('metalPaint', q * 0.66, 0.68, -1.95, 0.24, 0.2, 0.05, { color: 0xc81414 });
    }
    d.quad('metalPaint', [-0.68, 1.0, 0.975], [0.68, 1.0, 0.975], [0.6, 1.42, 0.36], [-0.6, 1.42, 0.36], { color: GLASS });
    d.quad('metalPaint', [0.62, 1.06, -1.72], [-0.62, 1.06, -1.72], [-0.58, 1.38, -1.46], [0.58, 1.38, -1.46], { color: GLASS });
    for (const [zz, t] of [[1.93, 0.12], [-1.97, 0.12]]) rbox(d, 'metalPaint', 0, 0.32, zz, W - 0.06, 0.24, t, 0.04, { color: 0x2b2f33, under: true });
    d.box('metalPaint', 0, 0.42, 2.0, 0.42, 0.12, 0.02, { color: 0xe4e6e2 });
    if (taxi) rbox(d, 'lampGlow', 0, 1.5, -0.35, 0.44, 0.15, 0.17, 0.03, { color: 0xffe08a });
    s.solid(0, 0.1, 0, W + 0.06, 1.4, 3.95, 0, 'metal');
  });
}

/** High-wing twin turboprop, 22.6 m long with a 24.4 m span, nose towards +z. */
export function airliner(s: Site, x: number, z: number, rot: number) {
  const y = s.g(x, z) + 0.02;
  s.in(x, y, z, rot, () => {
    const a = s.a, d = s.d, m: MatName = 'metalPaint';
    const white = 0xfbfaf6, navy = 0x0a3d7c, red = PAL.red;
    const C = 2.35, R = 1.34;
    const secs: Section[] = [
      { z: -11.2, y: C + 0.95, rx: 0.12, ry: 0.16 }, { z: -10.2, y: C + 0.82, rx: 0.42, ry: 0.48 }, { z: -8.2, y: C + 0.5, rx: 0.86, ry: 0.9 }, { z: -5.6, y: C + 0.13, rx: 1.24, ry: 1.24 },
      { z: -4, y: C, rx: R, ry: R }, { z: 0, y: C, rx: R, ry: R }, { z: 6.6, y: C, rx: R, ry: R }, { z: 8.2, y: C - 0.05, rx: 1.26, ry: 1.27 }, { z: 9.5, y: C - 0.2, rx: 1.04, ry: 1.03 },
      { z: 10.5, y: C - 0.38, rx: 0.7, ry: 0.68 }, { z: 11.1, y: C - 0.5, rx: 0.36, ry: 0.34 }, { z: 11.35, y: C - 0.55, rx: 0.06, ry: 0.06 },
    ];
    // Extra rings keep the painted stripes crisp.
    const fine: Section[] = [];
    for (let i = 0; i < secs.length - 1; i++) for (let q = 0; q < 3; q++) {
      const p = secs[i], n = secs[i + 1], t = q / 3;
      fine.push({ z: lerp(p.z, n.z, t), y: lerp(p.y, n.y, t), rx: lerp(p.rx, n.rx, t), ry: lerp(p.ry, n.ry, t) });
    }
    fine.push(secs[secs.length - 1]);
    /** Centre height and radii of the fuselage at any station. */
    const station = (z: number) => {
      const i = Math.min(secs.length - 2, Math.max(0, secs.findIndex((q) => q.z > z) - 1)), p = secs[i], n = secs[i + 1], t = (z - p.z) / (n.z - p.z);
      return { y: lerp(p.y, n.y, t), rx: lerp(p.rx, n.rx, t), ry: lerp(p.ry, n.ry, t) };
    };
    loft(a, m, fine, 28, { tint: (_, py, pz) => {
      const q = station(Math.min(pz, 11.3)), h = (py - q.y) / Math.max(0.12, q.ry);
      return h < -0.58 ? 0xc9ced3 : h < -0.42 ? navy : h < -0.32 ? red : white;
    } });
    const glaze = (q: number, c: [number, number][]) => {
      // Corners as [station, degrees above the horizon]; subdivided so the pane bends with the skin.
      const n = 4, P = (u: number, v: number): V3 => {
        const z0 = lerp(lerp(c[0][0], c[1][0], u), lerp(c[3][0], c[2][0], u), v), an = (lerp(lerp(c[0][1], c[1][1], u), lerp(c[3][1], c[2][1], u), v) * Math.PI) / 180;
        const k = station(z0);
        return [q * Math.cos(an) * (k.rx + 0.014), k.y + Math.sin(an) * (k.ry + 0.014), z0 + 0.008];
      };
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const p: [V3, V3, V3, V3] = [P(i / n, j / n), P((i + 1) / n, j / n), P((i + 1) / n, (j + 1) / n), P(i / n, (j + 1) / n)];
        d.quad(m, ...((q > 0 ? p : [p[1], p[0], p[3], p[2]]) as [V3, V3, V3, V3]), { color: GLASS });
      }
    };
    // Cockpit glazing, cabin windows, doors.
    for (const q of [1, -1]) {
      glaze(q, [[10.02, 87], [9.92, 50], [9.36, 56], [9.5, 87]]);
      glaze(q, [[9.86, 46], [9.6, 22], [9.0, 26], [9.28, 52]]);
      for (let i = 0; i < 17; i++) {
        const wz = 7.2 - i * 0.76;
        if (Math.abs(wz - 6.44) < 0.3 || (wz < -4.6)) continue;
        d.push(q * 1.318, C + 0.32, wz, (q * Math.PI) / 2, -0.24);
        prism(d, m, 0, 0, 0, [[-0.12, -0.17], [0.12, -0.17], [0.155, -0.1], [0.155, 0.1], [0.12, 0.17], [-0.12, 0.17], [-0.155, 0.1], [-0.155, -0.1]], 0.02, { color: i % 5 === 2 ? 0x54707c : GLASS });
        d.pop();
      }
      for (const [dz, h] of [[6.45, 1.5], [-5.2, 1.35]]) {
        d.push(q * (dz < 0 ? 1.29 : 1.34), C - 0.68, dz, (q * Math.PI) / 2);
        for (const [px, py, pw, ph] of [[0, 0, 0.82, 0.03], [0, h, 0.82, 0.03], [-0.4, 0, 0.03, h], [0.4, 0, 0.03, h]]) d.box(m, px, py, 0.0, pw, ph, 0.03, { color: 0x8a9299, bottom: true });
        d.pop();
      }
      s.sign('aero.livery', q * 1.36, C + 0.98, 3.2, 5.0, 0.94, { rotY: (q * Math.PI) / 2, rotX: -0.82 });

      // Tapered high wing with nacelle, propeller and winglet.
      const foil = (chord: number, t: number): [number, number][] => [[0.5, 0], [0.42, 0.055], [0.2, 0.085], [-0.1, 0.07], [-0.5, 0.004], [-0.1, -0.035], [0.25, -0.045], [0.45, -0.03]].map(([c, h]) => [c * chord, h * chord * t] as [number, number]);
      const st: [number, number, number, number][] = [[0, 2.6, 0, 0], [4.2, 2.5, 0, 0.05], [12, 1.45, 0.12, 0.28], [12.25, 0.9, 0.1, 0.36]];
      for (let i = 0; i < st.length - 1; i++) {
        const A = foil(st[i][1], 1.5), Q = foil(st[i + 1][1], 1.5);
        for (let j = 0; j < 8; j++) {
          const p = (F: [number, number][], e: number, k: number): V3 => [q * st[k][0], C + 1.38 + st[k][3] + F[e % 8][1], 0.6 + st[k][2] + F[e % 8][0]];
          const V: [V3, V3, V3, V3] = [p(A, j, i), p(Q, j, i + 1), p(Q, j + 1, i + 1), p(A, j + 1, i)];
          a.quad(m, ...((q > 0 ? V : [V[1], V[0], V[3], V[2]]) as [V3, V3, V3, V3]), { color: i === 2 ? red : j === 0 || j === 7 ? 0xc4cad0 : white });
        }
      }
      const nx = q * 4.15, ny = C + 1.0;
      a.push(nx, ny, 0);
      loft(a, m, [{ z: -2.3, y: 0.1, rx: 0.08, ry: 0.1 }, { z: -1.2, y: 0.02, rx: 0.36, ry: 0.42 }, { z: 0.4, y: -0.02, rx: 0.46, ry: 0.56 }, { z: 2.1, y: 0, rx: 0.42, ry: 0.5 }, { z: 2.9, y: 0.04, rx: 0.33, ry: 0.36 }, { z: 3.05, y: 0.05, rx: 0.3, ry: 0.32 }], 14, { caps: true, tint: (_, py) => (py < -0.2 ? navy : white) });
      a.pop();
      d.push(nx, ny + 0.05, 3.08, 0, Math.PI / 2);
      turn(d, m, 0, 0, 0, [[0.27, 0], [0.24, 0.2], [0.13, 0.42], [0, 0.5]], 12, { color: red });
      for (let i = 0; i < 6; i++) {
        d.push(0, 0.16, 0, (i / 6) * Math.PI * 2 + q * 0.2);
        d.push(0, 0, 0, 0, 0.62);
        prism(d, m, 0, 0, 0, [[-0.06, 0.2], [0.06, 0.2], [0.14, 0.8], [0.12, 1.55], [0.02, 1.86], [-0.08, 1.8], [-0.12, 0.8]], 0.035, { rotX: Math.PI / 2, color: 0x23262b });
        prism(d, m, 0, 0, 0, [[0.12, 1.58], [0.02, 1.88], [-0.08, 1.82], [-0.09, 1.58]], 0.045, { rotX: Math.PI / 2, color: PAL.gold });
        d.pop();
        d.pop();
      }
      d.pop();
      d.box('metal', nx + q * 0.4, ny - 0.36, 1.9, 0.12, 0.2, 0.5, { color: 0x6b7278 });
      // Main gear in its belly sponson.
      a.push(q * 1.25, 1.35, -0.4);
      loft(a, m, [{ z: -1.7, y: 0, rx: 0.05, ry: 0.08 }, { z: -0.8, y: 0, rx: 0.42, ry: 0.42 }, { z: 0.9, y: 0, rx: 0.42, ry: 0.42 }, { z: 1.8, y: 0.05, rx: 0.05, ry: 0.08 }], 12, { color: 0xc9ced3 });
      a.pop();
      d.tube('metal', [q * 1.4, 1.3, -0.4], [q * 1.62, 0.46, -0.4], 0.075, 7, { color: 0xb8bec4 });
      for (const e of [-0.17, 0.17]) wheel(d, q * 1.62 + e, 0.46, -0.4, 0.46, 0.24, q);
    }
    // Wing box fairing, fin and T-tail.
    a.push(0, C + 1.2, 0.6);
    loft(a, m, [{ z: -2.6, y: -0.15, rx: 0.2, ry: 0.1 }, { z: -1.4, y: 0.0, rx: 0.78, ry: 0.34 }, { z: 1.2, y: 0.02, rx: 0.78, ry: 0.36 }, { z: 2.4, y: -0.12, rx: 0.2, ry: 0.1 }], 14, { color: white });
    a.pop();
    prism(a, m, 0, C, 0, [[6.2, 0.95], [8.0, 1.6], [9.6, 4.7], [11.1, 4.7], [10.7, 0.9], [9.6, 0.75]], 0.26, { rotY: Math.PI / 2, color: navy, side: white, bevel: 0.05 });
    for (const q of [1, -1]) {
      s.sign('aero.tail', q * 0.15, C + 3.15, -9.35, 1.75, 1.75, { rotY: (q * Math.PI) / 2, glow: 0.15 });
      const T: V3[] = [[0, C + 4.72, -9.3], [q * 3.7, C + 4.8, -9.9], [q * 3.7, C + 4.8, -10.8], [0, C + 4.72, -11.0]];
      const up = (v: V3, e: number): V3 => [v[0], v[1] + e, v[2]];
      const face = (p: V3[], c: number) => a.quad(m, ...((q > 0 ? p : [p[1], p[0], p[3], p[2]]) as [V3, V3, V3, V3]), { color: c });
      face([up(T[3], 0.05), up(T[2], 0.04), up(T[1], 0.05), up(T[0], 0.09)], white);
      face([up(T[0], -0.06), up(T[1], -0.03), up(T[2], -0.03), up(T[3], -0.05)], 0xc9ced3);
      face([up(T[0], -0.06), up(T[0], 0.09), up(T[1], 0.05), up(T[1], -0.03)].reverse() as V3[], red);
    }
    d.tube('metal', [0, 1.6, 8.3], [0, 0.4, 8.45], 0.065, 7, { color: 0xb8bec4 });
    for (const e of [-0.13, 0.13]) wheel(d, e, 0.34, 8.45, 0.34, 0.17, Math.sign(e));
    d.sphere('lampGlow', 0, C + 4.95, -10.2, 0.08, 0.09, 0.08, 6, { color: 0xff3020 });
    for (const [q, c] of [[1, 0xff2a1c], [-1, 0x2aff6a]]) d.sphere('lampGlow', q * 12.28, C + 1.78, 0.9, 0.06, 0.06, 0.1, 6, { color: c });

    s.solid(0, 0.9, 0, 2.7, 2.9, 21.5, 0, 'metal');
    for (const q of [1, -1]) {
      s.solid(q * 4.15, C + 0.4, 0.6, 1.1, 1.3, 5.4, 0, 'metal');
      s.solid(q * 1.5, 0, -0.4, 0.9, 1.5, 1.2, 0, 'metal');
    }
    s.solid(0, 0, 8.4, 0.5, 1.2, 0.8, 0, 'metal');
  });
}

/** Dugout paddle canoe, nose towards +z, hull bottom on y. */
export function canoe(b: B, x: number, y: number, z: number, rot: number, L: number, color: number, stripe: number, tilt = 0) {
  b.push(x, y, z, rot, 0, tilt);
  const n = 12;
  const secs = (k: number, lift: number): Section[] => Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * 2 - 1, w = Math.max(0.02, (1 - Math.abs(t) ** 2.6) * 0.4 * k);
    return { z: (t * L) / 2 * (k < 1 ? 0.97 : 1), y: 0.36 + 0.2 * t * t + lift, rx: w, ry: 0.36 + 0.05 * t * t - lift - (k < 1 ? 0.03 : 0), n: 2.4 };
  });
  loft(b, 'woodPainted', secs(1, 0), 12, { from: Math.PI, to: Math.PI * 2, tint: (_, py) => (py > 0.27 ? stripe : color) });
  loft(b, 'woodPainted', secs(0.88, 0), 12, { from: Math.PI, to: Math.PI * 2, flip: true, color: shade(color, 0.62) });
  for (const q of [1, -1]) pipe(b, 'woodPainted', secs(1, 0).map((s) => [q * s.rx, s.y + 0.01, s.z] as V3), 0.025, 5, { color: mix(stripe, 0xffffff, 0.2) });
  for (const e of [-0.24, 0.12]) b.box('woodPainted', 0, 0.3, e * L, 0.66, 0.035, 0.22, { color: 0xc49a6a, bottom: true });
  b.pop();
}

export function paddle(b: B, x: number, y: number, z: number, rot: number, lean = 1.45) {
  b.push(x, y, z, rot, lean);
  b.tube('woodPainted', [0, 0.35, 0], [0, 1.45, 0], 0.018, 5, { color: 0xb98a58 });
  prism(b, 'woodPainted', 0, 0.2, 0, [[-0.03, 0.18], [0.03, 0.18], [0.12, 0.02], [0.1, -0.16], [0, -0.24], [-0.1, -0.16], [-0.12, 0.02]], 0.025, { color: 0xc98a45 });
  b.box('woodPainted', 0, 1.44, 0, 0.13, 0.03, 0.03, { color: 0xb98a58 });
  b.pop();
}

/** Swan pedal boat for two. */
export function swanBoat(b: B, x: number, y: number, z: number, rot: number, tint = 0xffffff, seat: number = PAL.red) {
  b.push(x, y, z, rot);
  const m: MatName = 'metalPaint';
  loft(b, m, [{ z: -1.35, y: 0.42, rx: 0.12, ry: 0.12 }, { z: -1.1, y: 0.36, rx: 0.5, ry: 0.32 }, { z: -0.3, y: 0.3, rx: 0.78, ry: 0.42 }, { z: 0.6, y: 0.3, rx: 0.7, ry: 0.42 }, { z: 1.15, y: 0.36, rx: 0.36, ry: 0.34 }, { z: 1.3, y: 0.42, rx: 0.16, ry: 0.18 }, { z: 1.34, y: 0.42, rx: 0.02, ry: 0.02 }], 14, { color: tint, caps: true });
  b.box(m, 0, 0.55, -0.1, 1.05, 0.04, 1.4, { color: 0x3a4148 });
  for (const q of [1, -1]) {
    // Wings double as the gunwales.
    for (let i = 0; i < 4; i++) b.sphere(m, q * (0.72 + i * 0.02), 0.62 + i * 0.05, -0.15 - i * 0.28, 0.12, 0.26 - i * 0.03, 0.44, 8, { color: i % 2 ? shade(tint, 0.9) : tint });
    rbox(b, m, q * 0.27, 0.58, -0.42, 0.44, 0.14, 0.42, 0.04, { color: seat });
    b.push(q * 0.27, 0.68, -0.62, 0, -0.2);
    rbox(b, m, 0, 0, 0, 0.44, 0.46, 0.1, 0.04, { color: seat });
    b.pop();
    b.sphere(m, q * 0.085, 1.86, 0.98, 0.025, 0.03, 0.025, 6, { color: 0x111111 });
  }
  for (let i = 0; i < 3; i++) b.sphere(m, (i - 1) * 0.16, 0.66 + (i === 1 ? 0.12 : 0), -1.22, 0.1, 0.24, 0.16, 7, { color: tint });
  pipe(b, m, [[0, 0.5, 1.0], [0, 0.85, 1.22], [0, 1.2, 1.18], [0, 1.52, 0.94], [0, 1.78, 0.86], [0, 1.88, 0.96]], (t) => lerp(0.2, 0.1, t ** 0.7), 9, { color: tint });
  b.sphere(m, 0, 1.86, 1.0, 0.12, 0.12, 0.16, 9, { color: tint });
  b.push(0, 1.83, 1.12, 0, Math.PI / 2 + 0.25);
  b.cyl(m, 0, 0, 0, 0.065, 0.015, 0.24, 7, { color: PAL.orange });
  b.pop();
  b.sphere(m, 0, 1.88, 1.13, 0.05, 0.045, 0.045, 6, { color: 0x1a1a1a });
  // Little sun roof.
  for (const [q, e] of [[0.5, 0.45], [-0.5, 0.45], [0.5, -0.75], [-0.5, -0.75]]) b.tube(m, [q, 0.6, e], [q, 1.75, e], 0.016, 4, { color: 0xd8dcdf });
  for (let i = 0; i < 5; i++) b.quad('flag', [-0.62 + i * 0.248, 1.74, 0.6], [-0.62 + (i + 1) * 0.248, 1.74, 0.6], [-0.62 + (i + 1) * 0.248, 1.74, -0.9], [-0.62 + i * 0.248, 1.74, -0.9], { color: i % 2 ? 0xffffff : seat, uv: [0, 0, 1, 0] });
  b.pop();
}
