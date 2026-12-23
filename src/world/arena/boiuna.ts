/** Cobra Grande (Boiúna): a crowned giant serpent arching over the exit portal, backed by the feather sun. */
import * as THREE from 'three';
import { smoothstep } from '../../core/math';
import type { V3 } from '../../gfx/batcher';
import { type Frame, HUE, mix, type Paint, PAT, Sculpt } from './kit';
import { type LightRig, swayAt } from './lit';
import { cap, ell, meshSdf, smax, smin } from '../../gfx/sdf';

/** What every animated float needs per frame. `level` is the show level, `beat` the show clock. */
export interface FloatPart {
  root: THREE.Object3D;
  update(level: number, beat: number, dt: number): void;
}

/** Body centre line, tail to neck, with the direction the back faces at each knot. */
const SPINE: [V3, V3][] = [
  [[-20.6, 5.2, 32.4], [-0.6, 0.7, -0.2]], [[-19.2, 2.7, 32.9], [-0.2, 1, 0]], [[-15.6, 2.4, 34.6], [0, 1, 0]], [[-10.9, 2.7, 37], [0, 1, 0]],
  [[-8.0, 4.7, 38.2], [-0.7, 0.7, -0.1]], [[-5.5, 8.1, 38.5], [-0.6, 0.8, 0]], [[0, 10.1, 38.5], [0, 1, 0]], [[5.5, 8.1, 38.6], [0.6, 0.8, 0]],
  [[8.0, 4.7, 39.4], [0.8, 0.6, 0]], [[9.7, 2.9, 42.6], [0.5, 0.8, 0]], [[10.2, 3.3, 47], [0.5, 0.8, 0]], [[7.4, 6.4, 50.6], [0.3, 0.8, 0.4]],
  [[2, 9.2, 51.4], [0, 0.8, 0.6]], [[-4.2, 10.6, 50], [-0.4, 0.6, 0.7]], [[-6.3, 13, 47.2], [-0.6, 0.2, 0.8]], [[-3.6, 15.9, 45.4], [-0.1, 0.1, 1]],
  [[1.6, 18.4, 44.8], [0.1, 0.1, 1]], [[3.5, 21, 43.6], [0.2, 0.2, 1]], [[1.8, 23.4, 41.4], [0, 0.6, 0.9]], [[0.2, 24.2, 38.8], [0, 1, 0.3]],
];
const RAD = (t: number) => (t < 0.3 ? 0.1 + 1.3 * Math.pow(t / 0.3, 0.8) : t < 0.55 ? 1.4 + 0.16 * smoothstep(0.3, 0.55, t) : 1.56 - 0.4 * smoothstep(0.62, 0.93, t));
const BEND = (t: number) => smoothstep(0.66, 1, t);

export function boiuna(rig: LightRig): FloatPart {
  const root = new THREE.Group();
  const N = 126;
  const line = new THREE.CatmullRomCurve3(SPINE.map((k) => new THREE.Vector3(...k[0])), false, 'centripetal');
  const back = new THREE.CatmullRomCurve3(SPINE.map((k) => new THREE.Vector3(...k[1])), false, 'centripetal');
  const path: THREE.Vector3[] = [];
  const fr: Frame[] = [];
  const dist: number[] = [0];
  for (let i = 0; i <= N; i++) {
    path.push(line.getPoint(i / N));
    if (i) dist.push(dist[i - 1] + path[i].distanceTo(path[i - 1]));
  }
  for (let i = 0; i <= N; i++) {
    const d = path[Math.min(N, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize();
    const x = back.getPoint(i / N);
    x.addScaledVector(d, -x.dot(d)).normalize();
    fr.push({ x, y: d.clone().cross(x), d });
  }
  const L = dist[N];

  /** Skin at arc length s and angle a from the back: lozenges of gold and orange on emerald. */
  const skin = (s: number, a: number): Paint => {
    const q = Math.abs(((s / 4.6) % 1) - 0.5) * 2;
    const r = Math.abs(a) / 1.05 + q * 1.15;
    if (Math.abs(a) > 1.75) return { c: mix(0xffe9a8, 0xf3a52a, Math.min(1, (Math.abs(a) - 1.75) / 0.5)), glow: 0.08 };
    if (r < 0.34) return { c: 0xff5a1a, glow: 0.9 };
    if (r < 0.62) return { c: HUE.gold, glow: 0.55 };
    if (r < 0.84) return { c: 0x0a1712 };
    const edge = 0.5 + 0.5 * Math.sin(s * 2.7 + a * 3);
    return { c: mix(0x0c7a45, 0x15b487, edge), glow: 0.06 };
  };

  const s = new Sculpt();
  s.tube(path, (t) => RAD(t) * 0.97, 16, (_t, a) => {
    const w = a > Math.PI ? a - Math.PI * 2 : a;
    return Math.abs(w) > 1.7 ? { c: mix(0xd98a1e, 0xffe2a0, 0.5 + 0.5 * Math.cos(w)), pat: PAT.scales } : { c: 0x06301f };
  }, { frame: fr, sway: BEND });

  const at = (len: number) => {
    let i = 1;
    while (i < N && dist[i] < len) i++;
    const k = Math.min(1, Math.max(0, (len - dist[i - 1]) / (dist[i] - dist[i - 1])));
    const A = fr[i - 1], B = fr[i];
    return { p: path[i - 1].clone().lerp(path[i], k), x: A.x.clone().lerp(B.x, k).normalize(), y: A.y.clone().lerp(B.y, k).normalize(), d: A.d.clone().lerp(B.d, k).normalize(), t: (i - 1 + k) / N };
  };
  const m = new THREE.Matrix4();
  const place = (f: ReturnType<typeof at>, a: number, r: number, fn: () => void) => {
    const n = f.x.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.y, Math.sin(a));
    const down = f.d.clone().negate();
    m.makeBasis(down.clone().cross(n), down, n).setPosition(f.p.clone().addScaledVector(n, r));
    s.pushMatrix(m);
    s.sway = BEND(f.t);
    fn();
    s.pop();
  };
  let row = 0;
  for (let q = 1.2; q < L - 0.3; row++) {
    const f = at(q);
    const R = RAD(f.t);
    const step = 0.34 + R * 0.36;
    const cols = 9;
    for (let c = 0; c < cols; c++) {
      const a = ((c + (row % 2 ? 0.5 : 0)) / cols - 0.47) * 3.7;
      const p = skin(q, a);
      place(f, a, R * 0.965, () => s.plate(step * 1.65, R * 0.56, 0.09 + R * 0.07, { ...p, c: mix(p.c, 0x000000, 0.22) }, { ...p, c: mix(p.c, 0xffffff, 0.1) }));
    }
    place(f, Math.PI, R * 0.95, () => s.plate(step * 1.5, R * 1.7, 0.12 + R * 0.05, { c: 0xe8a93c }, { c: 0xffeab4, glow: 0.12 }));
    q += step;
  }
  // Flame crest along the spine.
  for (let q = L * 0.24, i = 0; q < L - 0.8; i++) {
    const f = at(q);
    const R = RAD(f.t);
    const n = f.x.clone(), up = n.clone().addScaledVector(f.d, -0.75).normalize();
    s.sway = BEND(f.t);
    s.aim(f.p.clone().addScaledVector(n, R * 0.92), up, f.y);
    s.feather(1.25 + 0.75 * Math.sin((q / L) * Math.PI), 0.62, [HUE.redDeep, i % 2 ? 0xff5a1a : HUE.red, HUE.gold], { bend: 0.5, seg: 4, tipGlow: 1.1, glow: 0.15 });
    s.pop();
    q += 1.15;
  }
  s.sway = 0;
  const body = s.mesh(rig.sculpt());
  body.customDepthMaterial = rig.swayDepth();
  root.add(body);

  // ---- head
  const joint = path[N].clone();
  const head = new THREE.Group();
  const K = 6.7;
  const skull = new Sculpt();
  skull.push(0, 0, 0, 0, 0, 0, K);
  const upper = (x: number, y: number, z: number) => {
    const a = Math.abs(x);
    let d = ell(a, y, z, 0, 0.09, -0.16, 0.37, 0.21, 0.38);
    d = smin(d, ell(a, y, z, 0.24, 0.0, -0.18, 0.18, 0.17, 0.27), 0.1);
    d = smin(d, ell(a, y, z, 0, 0.03, 0.36, 0.29, 0.145, 0.42), 0.14);
    d = smin(d, cap(a, y, z, 0.1, 0.25, -0.1, 0.29, 0.21, 0.19, 0.07, 0.055), 0.07);
    d = smin(d, ell(a, y, z, 0.11, 0.1, 0.69, 0.075, 0.055, 0.075), 0.05);
    d = smax(d, -ell(a, y, z, 0.112, 0.12, 0.765, 0.026, 0.024, 0.04), 0.02);
    d = smax(d, -(y + 0.055 + Math.max(0, 0.02 - z) * 0.5), 0.03);
    return d;
  };
  skull.add(meshSdf(upper, [-0.5, -0.32, -0.62], [0.5, 0.4, 0.86], 0.031), (x, y, z, _nx, ny) => {
    if (ny < -0.6 && z > 0) return { c: 0xd4204a, glow: 0.2 };
    const a = Math.abs(x);
    const stripe = Math.abs(a - 0.1 - 0.1 * Math.max(0, z)) < 0.028;
    if (y < -0.015) return { c: HUE.gold, glow: 0.12 };
    return stripe ? { c: HUE.gold, glow: 0.5 } : { c: mix(0x0b6f40, 0x19c08d, 0.5 + 0.5 * Math.sin(z * 9 + a * 6)), pat: PAT.velvet };
  });
  for (let r = 0; r < 7; r++) for (let c = 0; c < 6; c++) {
    const z = 0.34 - r * 0.115, x = ((c + (r % 2 ? 0.5 : 0)) / 5.5 - 0.5) * 0.52;
    const p = new THREE.Vector3(x, 0.34, z);
    for (let i = 0; i < 7; i++) p.y -= upper(p.x, p.y, p.z);
    skull.push(p.x, p.y - 0.006, p.z, 0, -Math.PI / 2, 0).plate(0.17, 0.115, 0.03, { c: 0x07422a }, { c: (r + c) % 3 ? 0x1ccf95 : HUE.gold, glow: (r + c) % 3 ? 0.05 : 0.5 }).pop();
  }
  for (const k of [-1, 1]) {
    skull.ball(k * 0.285, 0.155, 0.13, 0.085, { c: 0xffe14a, glow: 2.6 }, 14);
    skull.push(k * 0.31, 0.158, 0.165, k * 0.72).ball(0, 0, 0.05, 0.026, { c: 0x050505 }, 8, 2.5, 0.8).pop();
    const fang = [[k * 0.17, -0.04, 0.6], [k * 0.175, -0.2, 0.63], [k * 0.165, -0.37, 0.55]].map((v) => new THREE.Vector3(...(v as V3)));
    skull.tube(fang, (t) => 0.036 * (1 - t) + 0.003, 8, () => ({ c: 0xfffbea, glow: 0.35 }));
    for (let i = 0; i < 6; i++) skull.tube([new THREE.Vector3(k * (0.26 - i * 0.004), -0.045, 0.45 - i * 0.09), new THREE.Vector3(k * (0.26 - i * 0.004), -0.13 + i * 0.008, 0.44 - i * 0.09)], (t) => 0.016 * (1 - t) + 0.002, 5, () => ({ c: 0xfffbea, glow: 0.2 }));
  }
  // Crown of feathers and gold band: the queen of the river.
  for (let layer = 0; layer < 2; layer++) {
    const n = layer ? 13 : 17;
    for (let i = 0; i < n; i++) {
      const a = -0.5 + ((Math.PI + 1) * i) / (n - 1);
      const big = Math.sin(((i + 0.5) / n) * Math.PI);
      skull.push(Math.cos(a) * 0.3, 0.06 + Math.sin(a) * 0.17, -0.34 + layer * 0.07, 0, -0.28, a - Math.PI / 2);
      const east = a < Math.PI / 2;
      const hue: [number, number, number] = layer ? [HUE.gold, i % 2 ? HUE.gold : 0xff8a1a, HUE.white] : east ? [HUE.redDeep, HUE.red, i % 2 ? HUE.gold : HUE.redHot] : [HUE.blueDeep, HUE.blue, i % 2 ? HUE.gold : HUE.blueHot];
      skull.feather((layer ? 0.42 : 0.74) + big * (layer ? 0.12 : 0.26), layer ? 0.12 : 0.15, hue, { bend: 0.4, seg: 6, tipGlow: 1.2, glow: 0.2 });
      skull.pop();
    }
  }
  const upperMesh = skull.mesh(rig.sculpt());

  const jawS = new Sculpt();
  jawS.push(0, 0, 0, 0, 0, 0, K);
  const lower = (x: number, y: number, z: number) => {
    let d = ell(x, y, z, 0, -0.02, 0.36, 0.25, 0.085, 0.46);
    d = smin(d, ell(Math.abs(x), y, z, 0.2, 0, 0, 0.11, 0.1, 0.2), 0.08);
    return smax(d, y - 0.02, 0.025);
  };
  jawS.add(meshSdf(lower, [-0.4, -0.2, -0.26], [0.4, 0.14, 0.88], 0.031), (_x, y, z, _nx, ny) => (ny > 0.6 ? { c: 0xd4204a, glow: 0.35 } : { c: y > -0.02 ? HUE.gold : mix(0xffe6a4, 0xf0a63a, Math.max(0, Math.min(1, z))), glow: 0.06 }));
  for (const k of [-1, 1]) {
    jawS.tube([new THREE.Vector3(k * 0.14, 0, 0.66), new THREE.Vector3(k * 0.145, 0.12, 0.67), new THREE.Vector3(k * 0.135, 0.22, 0.62)], (t) => 0.026 * (1 - t) + 0.003, 7, () => ({ c: 0xfffbea, glow: 0.3 }));
    for (let i = 0; i < 6; i++) jawS.tube([new THREE.Vector3(k * 0.215, 0, 0.52 - i * 0.09), new THREE.Vector3(k * 0.215, 0.075, 0.51 - i * 0.09)], (t) => 0.014 * (1 - t) + 0.002, 5, () => ({ c: 0xfffbea, glow: 0.2 }));
    const tongue = [[0, 0.03, 0.2], [0, 0.07, 0.62], [k * 0.02, 0.05, 0.95], [k * 0.1, 0.1, 1.22]].map((v) => new THREE.Vector3(...(v as V3)));
    jawS.tube(new THREE.CatmullRomCurve3(tongue).getSpacedPoints(10), (t) => 0.034 * (1 - t * 0.8), 6, (t) => ({ c: mix(0xff2a4a, 0xff8a2a, t), glow: 0.8 }), { flat: 0.45 });
  }
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.075 * K, -0.12 * K);
  jaw.add(jawS.mesh(rig.sculpt()));
  head.add(upperMesh, jaw);
  root.add(head);

  const off = new THREE.Vector3();
  let phase = 0;
  return {
    root,
    update(level, beat, dt) {
      phase += dt * (0.55 + 1.05 * level);
      const amp = 0.4 + 2.1 * level;
      rig.u.uSway.value.set(amp, phase);
      swayAt(off, amp, phase, 1);
      head.position.copy(joint).add(off);
      head.rotation.set(0.3 + 0.1 * Math.sin(phase * 0.7) * (0.4 + level), Math.PI + off.x * 0.1 + 0.14 * Math.sin(phase * 0.9 + 1), -off.x * 0.06, 'YXZ');
      const strike = Math.max(0, Math.sin(beat * 1.3)) ** 3;
      jaw.rotation.x = 0.2 + 0.05 * Math.sin(beat * 0.8) + level * (0.16 + 0.3 * strike);
    },
  };
}

/** Cocar sun: counter-rotating rings of giant feathers around a golden Marajoara face. */
export function featherSun(rig: LightRig): FloatPart {
  const root = new THREE.Group();
  root.position.set(0, 17.6, 57.2);
  root.rotation.y = Math.PI;
  const rings: { g: THREE.Mesh; speed: number; tilt: number }[] = [];
  // The lowest sector stays open: that is where the exit tunnel runs.
  const ring = (n: number, r0: number, len: number, w: number, z: number, colors: (i: number) => [number, number, number], speed: number, bend: number) => {
    const s = new Sculpt();
    for (let i = 0; i < n; i++) {
      const a = -0.72 + ((Math.PI + 1.44) * i) / (n - 1);
      s.push(Math.cos(a) * r0, Math.sin(a) * r0, (i % 2) * 0.16, 0, 0, a - Math.PI / 2).feather(len * (i % 2 ? 1 : 0.93), w, colors(i), { bend, seg: 7, tipGlow: 1, glow: 0.12 }).pop();
    }
    const g = s.mesh(rig.sculpt(), false);
    g.position.z = z;
    root.add(g);
    rings.push({ g, speed, tilt: rings.length });
  };
  ring(33, 7.4, 9.6, 2.05, -0.9, (i) => (i % 4 < 2 ? [0x0a4a55, 0x12a7a0, HUE.white] : [HUE.blueDeep, 0x1b7be0, HUE.gold]), 1, 0.16);
  ring(29, 5.8, 7.8, 1.85, -0.3, (i) => [HUE.redDeep, i % 2 ? HUE.red : 0xff4a1e, HUE.gold], -1.3, 0.16);
  ring(25, 4.3, 5.9, 1.6, 0.3, (i) => [0xff8a1a, i % 2 ? HUE.gold : 0xffa21e, HUE.white], 1.6, 0.18);

  const s = new Sculpt();
  const rimPaint: Paint = { c: HUE.gold, metal: 1, glow: 0.3 };
  s.add(new THREE.CylinderGeometry(4.5, 4.7, 0.5, 40).rotateX(Math.PI / 2), { c: 0x5a1408 }, new THREE.Matrix4().makeTranslation(0, 0, 0.8));
  s.add(new THREE.TorusGeometry(4.5, 0.26, 8, 44), rimPaint, new THREE.Matrix4().makeTranslation(0, 0, 1.05));
  s.add(new THREE.TorusGeometry(3.5, 0.14, 6, 40), rimPaint, new THREE.Matrix4().makeTranslation(0, 0, 1.1));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    s.push(Math.cos(a) * 3.62, Math.sin(a) * 3.62, 1.08, 0, 0, a - Math.PI / 2).plate(0.75, 0.62, 0.12, { c: HUE.gold, metal: 1 }, { c: i % 2 ? HUE.gold : 0xff6a1a, glow: 0.9 }).pop();
    s.ball(Math.cos(a + 0.13) * 4.12, Math.sin(a + 0.13) * 4.12, 1.2, 0.13, { c: i % 2 ? 0xff4a30 : 0x4fb8ff, glow: 1.4 }, 7);
  }
  s.add(new THREE.SphereGeometry(3.3, 32, 12, 0, Math.PI * 2, 0, 1.1).rotateX(Math.PI / 2), { c: 0xffb21a, metal: 0.8, glow: 0.35 }, new THREE.Matrix4().makeScale(1, 1, 0.5).setPosition(0, 0, 0.35));
  // Mask features: brows, eyes, nose, mouth in stepped geometry.
  const ink: Paint = { c: 0x40100a };
  for (const k of [-1, 1]) {
    s.push(k * 1.05, 0.62, 1.75, 0, 0, k * -0.16).box(0, 0, 0, 1.25, 0.26, 0.3, ink).box(k * 0.3, -0.62, 0, 0.75, 0.3, 0.26, { c: 0xfff3c4, glow: 1.6 }).pop();
    s.push(k * 1.9, -0.55, 1.5).box(0, 0, 0, 0.24, 0.9, 0.24, ink).box(k * -0.36, 0, 0, 0.24, 0.6, 0.24, ink).pop();
  }
  s.push(0, -0.5, 1.85).box(0, 0, 0, 0.34, 1.35, 0.34, ink).box(0, 0, 0, 0.86, 0.24, 0.34, ink).pop();
  s.push(0, -1.6, 1.62).box(0, 0, 0, 1.9, 0.62, 0.26, ink);
  for (let i = 0; i < 5; i++) s.box(-0.68 + i * 0.34, 0.12, 0.12, 0.22, 0.38, 0.12, { c: HUE.white, glow: 0.4 });
  s.pop();
  root.add(s.mesh(rig.sculpt(), false));

  return {
    root,
    update(level, beat) {
      for (const r of rings) {
        r.g.rotation.z = (0.035 + 0.055 * level) * Math.sin(beat * 0.9 * r.speed + r.tilt * 1.4);
        const k = 1 + 0.035 * level * Math.sin(beat * 3 - r.tilt * 0.9);
        r.g.scale.set(k, k, 1);
      }
    },
  };
}
