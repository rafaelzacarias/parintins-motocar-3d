/** Jaguar and macaw allegories that flank the stage. */
import * as THREE from 'three';
import type { V3 } from '../../gfx/batcher';
import type { FloatPart } from './boiuna';
import { HUE, mix, type Paint, PAT, Sculpt } from './kit';
import type { LightRig } from './lit';
import { cap, ell, meshSdf, smax, smin } from './sdf';

const vec = (v: V3) => new THREE.Vector3(...v);

export function jaguar(rig: LightRig, x: number, y: number, z: number, yaw: number): FloatPart {
  const K = 7.9;
  const root = new THREE.Group();
  root.position.set(x, y + 1.06 * K, z);
  root.rotation.y = yaw;
  const coat = (px: number, py: number, pz: number): Paint => {
    const a = Math.abs(px);
    const pale = Math.min(ell(a, py, pz, 0.13, -0.08, 0.58, 0.17, 0.13, 0.16), ell(a, py, pz, 0.215, 0.27, 0.36, 0.09, 0.05, 0.09), ell(a, py, pz, 0.33, -0.16, 0.12, 0.13, 0.16, 0.2));
    if (pale < 0.02) return { c: mix(0xfff4dc, 0xffb03a, Math.max(0, pale / 0.02)), pat: PAT.velvet };
    return { c: mix(0xffa526, 0xf07c12, Math.max(0, Math.min(1, 0.5 - py * 0.6))), pat: PAT.rosette };
  };

  // Chest, arms and paws reaching over the edge of the stage.
  const chest = new Sculpt();
  chest.push(0, 0, 0, 0, 0, 0, K);
  const torso = (px: number, py: number, pz: number) => {
    const a = Math.abs(px);
    let d = cap(a, py, pz, 0, -0.32, -0.34, 0, -0.86, -0.3, 0.36, 0.52);
    d = smin(d, cap(a, py, pz, 0.42, -0.6, -0.12, 0.54, -0.92, 0.42, 0.18, 0.13), 0.14);
    d = smin(d, ell(a, py, pz, 0.55, -0.94, 0.52, 0.175, 0.115, 0.2), 0.07);
    for (let i = 0; i < 4; i++) d = smin(d, ell(a, py, pz, 0.55 + (i - 1.5) * 0.085, -0.965, 0.69 - Math.abs(i - 1.5) * 0.025, 0.05, 0.068, 0.085), 0.02);
    return smax(d, -(py + 1.06), 0.02);
  };
  chest.add(meshSdf(torso, [-0.86, -1.1, -0.9], [0.86, 0.1, 0.84], 0.042), coat);
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) {
    const cx = k * (0.55 + (i - 1.5) * 0.085), cz = 0.76 - Math.abs(i - 1.5) * 0.025;
    chest.tube([vec([cx, -0.95, cz]), vec([cx, -0.965, cz + 0.07]), vec([cx, -1.03, cz + 0.11])], (t) => 0.022 * (1 - t) + 0.002, 7, () => ({ c: HUE.gold, metal: 1, glow: 0.5 }));
  }
  // Collar: three tiers of feathers and a gold gorget with jewels.
  const fan = (n: number, r0: number, len: number, w: number, zz: number, a0: number, hue: (i: number) => [number, number, number], bend: number) => {
    for (let i = 0; i < n; i++) {
      const a = a0 + ((Math.PI * 2 - (a0 + Math.PI / 2) * 2) * i) / (n - 1) + 0;
      const ang = a;
      chest.push(Math.cos(ang) * r0, -0.1 + Math.sin(ang) * r0, zz + (i % 2) * 0.02, 0, -0.12, ang - Math.PI / 2).feather(len * (0.9 + 0.1 * Math.sin(ang)), w, hue(i), { bend, seg: 7, tipGlow: 1, glow: 0.1 }).pop();
    }
  };
  fan(29, 0.44, 0.72, 0.15, -0.44, -0.62, (i) => [HUE.redDeep, i % 2 ? HUE.red : 0xff4a1e, i % 2 ? HUE.gold : HUE.white], 0.3);
  fan(25, 0.4, 0.5, 0.13, -0.36, -0.58, (i) => [0x5a1408, i % 2 ? HUE.gold : 0xff8a1a, HUE.redHot], 0.3);
  fan(21, 0.36, 0.34, 0.115, -0.29, -0.54, (i) => [0x0a4a35, i % 2 ? 0x18a86a : HUE.white, HUE.gold], 0.3);
  for (let i = 0; i < 15; i++) {
    const a = Math.PI + 0.25 + ((Math.PI - 0.5) * i) / 14;
    const p = new THREE.Vector3(Math.cos(a) * 0.42, -0.42 + Math.sin(a) * 0.3, 0.12 + Math.sin(-a) * 0.06);
    for (let q = 0; q < 6; q++) p.z += torso(p.x, p.y, p.z);
    chest.push(p.x, p.y, p.z + 0.015, Math.cos(a) * 0.7, 0.2, a + Math.PI / 2 + Math.PI).plate(0.17, 0.105, 0.03, { c: HUE.gold, metal: 1 }, { c: HUE.gold, metal: 1, glow: 0.3 }).ball(0, 0.07, 0.03, 0.023, { c: i % 2 ? 0xff3a2a : 0x23d0b0, glow: 1.4 }, 7).pop();
  }
  root.add(chest.mesh(rig.sculpt()));

  // Head with the upper jaw.
  const head = new THREE.Group();
  const h = new Sculpt();
  h.push(0, 0, 0, 0, 0, 0, K);
  const skull = (px: number, py: number, pz: number) => {
    const a = Math.abs(px);
    let d = ell(a, py, pz, 0, 0.21, -0.1, 0.43, 0.35, 0.41);
    d = smin(d, ell(a, py, pz, 0.29, -0.03, 0.05, 0.2, 0.23, 0.26), 0.12);
    d = smin(d, cap(a, py, pz, 0, 0.12, 0.2, 0, 0.035, 0.52, 0.2, 0.155), 0.1);
    d = smin(d, ell(a, py, pz, 0.12, -0.045, 0.56, 0.155, 0.12, 0.15), 0.05);
    d = smin(d, ell(a, py, pz, 0.2, 0.3, 0.24, 0.15, 0.07, 0.12), 0.07);
    d = smin(d, smax(ell(a, py, pz, 0.34, 0.53, -0.14, 0.135, 0.15, 0.07), -ell(a, py, pz, 0.345, 0.55, -0.07, 0.085, 0.1, 0.055), 0.02), 0.05);
    d = smax(d, -ell(a, py, pz, 0.205, 0.195, 0.405, 0.088, 0.062, 0.07), 0.03);
    return smax(d, -(py + 0.115 + Math.max(0, 0.12 - pz) * 0.9), 0.03);
  };
  h.add(meshSdf(skull, [-0.58, -0.4, -0.58], [0.58, 0.74, 0.78], 0.031), (px, py, pz, nx, ny) => {
    if (ny < -0.55 && pz > 0.05) return { c: 0xb3122e, glow: 0.35 };
    const a = Math.abs(px);
    if (ell(a, py, pz, 0.345, 0.56, -0.06, 0.09, 0.105, 0.06) < 0.012) return { c: 0xf6a08a };
    if (Math.hypot(a - 0.205, (py - 0.195) * 1.25, pz - 0.38) < 0.105) return { c: 0x160a06 };
    return coat(px, py, pz + nx * 0);
  });
  const dark: Paint = { c: 0x1a0d0c };
  h.ball(0, 0.085, 0.685, 0.078, { c: 0x6a2622 }, 14, 0.72, 0.62);
  for (const k of [-1, 1]) {
    h.ball(k * 0.034, 0.075, 0.728, 0.017, { c: 0x120606 }, 7);
    h.ball(k * 0.2, 0.19, 0.372, 0.064, { c: 0xd8ff3a, glow: 2.3 }, 16);
    h.push(k * 0.207, 0.19, 0.415, k * 0.22).ball(0, 0, 0.012, 0.021, { c: 0x040404 }, 9, 2, 0.7).pop();
    h.tube([vec([k * 0.115, -0.09, 0.62]), vec([k * 0.12, -0.2, 0.635]), vec([k * 0.112, -0.335, 0.59])], (t) => 0.036 * (1 - t) + 0.003, 9, () => ({ c: 0xfffbea, glow: 0.3 }));
    for (let i = 0; i < 3; i++) h.tube([vec([k * (0.022 + i * 0.026), -0.1, 0.66 - i * 0.008]), vec([k * (0.022 + i * 0.026), -0.155, 0.662 - i * 0.008])], (t) => 0.014 * (1 - t * 0.7), 5, () => ({ c: 0xfffbea, glow: 0.2 }));
    for (let i = 0; i < 4; i++) h.tube([vec([k * (0.17 + i * 0.022), -0.1, 0.5 - i * 0.09]), vec([k * (0.165 + i * 0.022), -0.185 + i * 0.012, 0.49 - i * 0.09])], (t) => 0.028 * (1 - t) + 0.002, 5, () => ({ c: 0xfffbea, glow: 0.2 }));
    for (let i = 0; i < 5; i++) {
      const wy = -0.02 - (i % 3) * 0.035, wz = 0.6 - (i > 2 ? 0.05 : 0);
      h.ball(k * (0.2 + (i % 2) * 0.03), wy, wz + 0.055, 0.009, dark, 5);
      h.tube([vec([k * 0.21, wy, wz + 0.05]), vec([k * 0.42, wy + 0.03 - i * 0.01, wz + 0.03]), vec([k * 0.62, wy - 0.05 - i * 0.02, wz - 0.06])], (t) => 0.006 * (1 - t * 0.8), 4, () => ({ c: 0xffffff, glow: 0.4 }));
    }
    for (let i = 0; i < 3; i++) h.push(k * (0.33 + i * 0.025), 0.36 - i * 0.1, 0.13 - i * 0.05, k * 0.75, -0.1, -k * (0.9 + i * 0.3)).plate(0.15, 0.09, 0.03, { c: 0x120a08 }, { c: 0x2a1208 }).pop();
  }
  // War paint band and forehead jewel.
  for (let i = 0; i < 11; i++) {
    const a = (i / 10 - 0.5) * 1.9;
    const p = new THREE.Vector3(Math.sin(a) * 0.36, 0.44 - Math.abs(Math.sin(a)) * 0.1, 0.5);
    for (let q = 0; q < 8; q++) p.z -= Math.max(-0.05, Math.min(0.09, skull(p.x, p.y, p.z)));
    h.push(p.x, p.y, p.z, a, -0.7).plate(0.12, 0.09, 0.03, { c: HUE.gold, metal: 1 }, { c: HUE.gold, metal: 1 }).ball(0, 0.05, 0.03, i === 5 ? 0.036 : 0.02, { c: i === 5 ? 0xff2a1a : i % 2 ? 0x23d0b0 : 0xff8a1a, glow: 1.8 }, 8).pop();
    h.push(p.x, p.y + 0.05, p.z - 0.05, a * 0.8, -0.35, -a * 0.55).feather(0.36 + 0.16 * Math.cos(a * 1.4), 0.11, [HUE.redDeep, i % 2 ? HUE.red : HUE.gold, i % 2 ? HUE.gold : HUE.white], { bend: 0.6, seg: 6, tipGlow: 1.1 }).pop();
  }
  head.add(h.mesh(rig.sculpt()));

  const j = new Sculpt();
  j.push(0, 0, 0, 0, 0, 0, K);
  const mandible = (px: number, py: number, pz: number) => {
    const a = Math.abs(px);
    let d = ell(a, py, pz, 0, -0.05, 0.28, 0.2, 0.1, 0.34);
    d = smin(d, ell(a, py, pz, 0, -0.06, 0.53, 0.125, 0.085, 0.1), 0.05);
    d = smin(d, ell(a, py, pz, 0.2, -0.02, 0, 0.1, 0.13, 0.17), 0.07);
    return smax(d, py - 0.015, 0.025);
  };
  j.add(meshSdf(mandible, [-0.36, -0.22, -0.24], [0.36, 0.14, 0.7], 0.031), (px, py, pz, _nx, ny) => (ny > 0.55 ? { c: 0xb3122e, glow: 0.5 } : py > -0.03 ? dark : { c: mix(0xfff4dc, 0xffb03a, Math.max(0, Math.min(1, 0.6 - pz * 1.5))), pat: Math.abs(px) > 0.14 ? PAT.rosette : PAT.velvet }));
  for (const k of [-1, 1]) {
    j.tube([vec([k * 0.095, 0, 0.56]), vec([k * 0.1, 0.1, 0.575]), vec([k * 0.092, 0.21, 0.54])], (t) => 0.03 * (1 - t) + 0.003, 8, () => ({ c: 0xfffbea, glow: 0.3 }));
    for (let i = 0; i < 4; i++) j.tube([vec([k * 0.155, 0, 0.44 - i * 0.09]), vec([k * 0.152, 0.075, 0.435 - i * 0.09])], (t) => 0.025 * (1 - t) + 0.002, 5, () => ({ c: 0xfffbea, glow: 0.2 }));
  }
  j.ball(0, 0.02, 0.3, 0.115, { c: 0xff4a5a, glow: 0.55 }, 14, 0.3, 2.1);
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.12 * K, 0.02 * K);
  jaw.add(j.mesh(rig.sculpt()));
  head.add(jaw);
  root.add(head);

  return {
    root,
    update(level, beat) {
      const roar = Math.max(0, Math.sin(beat * 1.05)) ** 2;
      head.rotation.set(-0.02 - level * 0.16 * roar + 0.02 * Math.sin(beat * 0.7), (0.05 + 0.12 * level) * Math.sin(beat * 0.55), 0.03 * Math.sin(beat * 0.45));
      jaw.rotation.x = 0.13 + 0.05 * Math.sin(beat * 0.9) + level * (0.1 + 0.42 * roar);
    },
  };
}

export function macaw(rig: LightRig, x: number, y: number, z: number, yaw: number): FloatPart {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.rotation.y = yaw;
  root.scale.setScalar(1.08);
  const b = new Sculpt();
  const bark: Paint = { c: 0x5a3a20, pat: PAT.velvet };
  // Perch: a carved trunk wrapped in vines and orchids.
  b.tube([[0, 0, 0], [0.2, 1.4, 0.1], [-0.1, 2.9, 0], [0, 3.6, 0]].map((v) => vec(v as V3)), (t) => 1.35 - t * 0.35, 12, (t) => ({ ...bark, c: mix(0x3a2412, 0x7a5430, t) }), { cap: true });
  b.tube([[-4.2, 3.7, 0.3], [-2, 3.35, 0.2], [0, 3.55, 0.1], [2.4, 3.3, 0.2], [4.4, 3.9, 0.4]].map((v) => vec(v as V3)), (t) => 0.5 - Math.abs(t - 0.5) * 0.5, 10, () => bark, { cap: true });
  for (let i = 0; i < 26; i++) {
    const a = i * 0.72, yy = 0.2 + i * 0.13;
    b.push(Math.cos(a) * 1.25, yy, Math.sin(a) * 1.25, Math.PI / 2 - a, 0.9, 0).feather(1.1 + (i % 3) * 0.35, 0.5, [0x1c5a2a, i % 2 ? 0x2f9a3c : 0x1f7a3a, 0xa9d84a], { bend: -0.8, seg: 4 }).pop();
  }
  // Body under overlapping plates: gold breast, blue back.
  const shape = (px: number, py: number, pz: number) => {
    let d = ell(px, py, pz, 0, 6.6, 0, 1.75, 2.75, 1.65);
    d = smin(d, ell(px, py, pz, 0, 8.3, 0.25, 1.35, 1.5, 1.3), 0.9);
    return smin(d, ell(px, py, pz, 0, 4.7, -0.5, 1.1, 1.5, 1.2), 0.6);
  };
  b.add(meshSdf(shape, [-2.3, 2.9, -2.4], [2.3, 10.1, 2.2], 0.3), (_x, _y, pz) => ({ c: pz > 0.1 ? 0xd98a12 : 0x0b3f8a }));
  const p = new THREE.Vector3(), n = new THREE.Vector3(), down = new THREE.Vector3(), side = new THREE.Vector3(), m = new THREE.Matrix4();
  for (let r = 0; r < 17; r++) {
    const py = 3.7 + r * 0.36;
    for (let c = 0; c < 16; c++) {
      const a = ((c + (r % 2) * 0.5) / 16) * Math.PI * 2;
      let lo = 0, hi = 3.2;
      const cz = py < 5 ? -0.4 : 0.1;
      for (let q = 0; q < 12; q++) {
        const mid = (lo + hi) / 2;
        if (shape(Math.sin(a) * mid, py, cz + Math.cos(a) * mid) < 0) lo = mid;
        else hi = mid;
      }
      if (lo < 0.2) continue;
      p.set(Math.sin(a) * lo, py, cz + Math.cos(a) * lo);
      const e = 0.05;
      n.set(shape(p.x + e, p.y, p.z) - shape(p.x - e, p.y, p.z), shape(p.x, p.y + e, p.z) - shape(p.x, p.y - e, p.z), shape(p.x, p.y, p.z + e) - shape(p.x, p.y, p.z - e)).normalize();
      down.set(0, -1, 0).addScaledVector(n, n.y).normalize();
      side.crossVectors(down, n);
      const front = Math.cos(a);
      const hue = front > 0.25 ? mix(HUE.gold, 0xff8a14, Math.max(0, (7 - py) / 4)) : front > -0.05 ? 0x18b0c0 : mix(0x0f5fd0, 0x0a3a9c, (r % 3) / 3);
      b.pushMatrix(m.makeBasis(side, down, n).setPosition(p)).plate(0.86, 0.94, 0.2, { c: mix(hue, 0x000000, 0.25) }, { c: hue, glow: front > 0.25 ? 0.14 : 0.08 }).pop();
    }
  }
  for (const k of [-1, 1]) for (let i = 0; i < 3; i++) b.tube([vec([k * 0.75, 4.3, 0.5]), vec([k * 0.75 + (i - 1) * 0.28, 4.05, 0.95]), vec([k * 0.75 + (i - 1) * 0.34, 3.5, 1.0])], (t) => 0.17 - t * 0.12, 6, () => ({ c: 0x2a2c33 }));
  root.add(b.mesh(rig.sculpt()));

  const tail = new THREE.Group();
  tail.position.set(0, 4.6, -1.3);
  const ts = new Sculpt();
  for (let i = 0; i < 11; i++) {
    const a = (i - 5) * 0.13;
    ts.push(0, 0, -0.1 * Math.abs(i - 5), Math.PI, 0.42, Math.PI + a).feather(7.4 - Math.abs(i - 5) * 0.5, 0.95, [HUE.blueDeep, i % 2 ? HUE.red : 0x1b7be0, i % 2 ? HUE.gold : 0x4fd0ff], { bend: 0.35, seg: 7, tipGlow: 0.9 }).pop();
  }
  tail.add(ts.mesh(rig.sculpt()));
  root.add(tail);

  // Head: white cheek with ink lines, hooked beak.
  const head = new THREE.Group();
  head.position.set(0, 9.2, 0.35);
  const h = new Sculpt();
  h.ball(0, 0.35, 0, 1.38, (_x, py, pz) => ({ c: py > 0.35 ? (pz > 0.7 ? 0x23a86a : 0x1572d8) : pz > 0.2 ? HUE.gold : 0x0f5fd0, glow: 0.05 }), 22, 1, 1.02);
  for (const k of [-1, 1]) {
    h.push(k * 0.86, 0.25, 0.72, k * 0.86).ball(0, 0, 0, 0.72, { c: 0xfffaf0 }, 16, 0.95, 0.42);
    for (let i = 0; i < 3; i++) h.box(-0.1, -0.36 + i * 0.16, 0.28 - Math.abs(i - 1) * 0.02, 0.62 - i * 0.08, 0.035, 0.05, { c: HUE.ink });
    h.ball(0, 0.22, 0.2, 0.23, { c: HUE.gold, glow: 2 }, 12, 1, 0.7).ball(0, 0.22, 0.34, 0.11, { c: 0x050505 }, 9).pop();
  }
  const hook = new THREE.CatmullRomCurve3([[0, 0.55, 0.95], [0, 0.62, 1.75], [0, 0.2, 2.55], [0, -0.75, 2.85], [0, -1.5, 2.5]].map((v) => vec(v as V3))).getSpacedPoints(16);
  h.tube(hook, (t) => 0.66 * Math.pow(1 - t, 0.7) + 0.02, 12, (t) => ({ c: mix(0x24262e, 0x0b0c10, t) }), { flat: 1.2 });
  for (let i = 0; i < 9; i++) h.push((i - 4) * 0.24, 1.45 - Math.abs(i - 4) * 0.09, -0.35, 0, -0.55, -(i - 4) * 0.16).feather(1.5 - Math.abs(i - 4) * 0.1, 0.42, [0x0a4a35, i % 2 ? 0x23c07a : HUE.gold, HUE.redHot], { bend: 0.6, seg: 5, tipGlow: 0.8 }).pop();
  for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) {
    const a = (c - 4 + (r % 2) * 0.5) * 0.36, e = 0.95 - r * 0.32;
    h.push(Math.sin(a) * Math.cos(e) * 1.36, 0.35 + Math.sin(e) * 1.36, Math.cos(a) * Math.cos(e) * 1.36, a, -e + 0.15, Math.PI).plate(0.5, 0.5, 0.09, { c: 0x0b5a4a }, { c: r < 2 ? 0x23c07a : 0x1b9be0, glow: 0.1 }).pop();
  }
  head.add(h.mesh(rig.sculpt()));
  const beak = new THREE.Group();
  beak.position.set(0, 0, 0.9);
  const bs = new Sculpt();
  bs.tube([[0, 0, 0], [0, -0.42, 0.7], [0, -0.62, 1.25]].map((v) => vec(v as V3)), (t) => 0.44 * (1 - t * 0.72), 10, () => ({ c: 0x0e0f14 }), { flat: 1.2 });
  beak.add(bs.mesh(rig.sculpt()));
  head.add(beak);
  root.add(head);

  // Wings: arm and hand segments, each with flight feathers under two rows of coverts.
  const wings: { arm: THREE.Group; hand: THREE.Group; k: number }[] = [];
  for (const k of [-1, 1]) {
    const arm = new THREE.Group(), hand = new THREE.Group();
    arm.position.set(k * 1.25, 7.9, -0.25);
    const row = (s: Sculpt, count: number, x0: number, x1: number, y0: number, a0: number, a1: number, len: number, w: number, zz: number, hue: (i: number) => [number, number, number], glow: number) => {
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0;
        s.push(x0 + (x1 - x0) * t, y0, zz + (i % 2) * 0.05, 0, 0, -(a0 + (a1 - a0) * t)).feather(len * (0.92 + 0.16 * t), w, hue(i), { bend: -0.16, seg: 6, tipGlow: glow, glow: 0.08 }).pop();
      }
    };
    const blue = (i: number): [number, number, number] => [0x0a2f7a, i % 2 ? 0x1268e0 : 0x0f55c4, i % 2 ? 0x54d8ff : HUE.gold];
    const teal = (i: number): [number, number, number] => [0x0b5a7a, i % 2 ? 0x16b0c4 : 0x1b8be0, HUE.white];
    const gold = (i: number): [number, number, number] => [0xd97a10, i % 2 ? HUE.gold : 0xffa41e, HUE.redHot];
    const A = new Sculpt(), H = new Sculpt();
    if (k < 0) for (const s of [A, H]) s.push(0, 0, 0, 0, 0, 0, [-1, 1, 1]);
    A.tube([[-0.4, -0.2, 0], [1.6, 0.35, 0], [4.3, 0.1, 0]].map((v) => vec(v as V3)), (t) => 0.72 - t * 0.26, 9, () => ({ c: 0xd97a10 }), { cap: true });
    row(A, 11, 0.3, 4.4, 0.05, 2.55, 1.85, 5.4, 1.0, -0.14, blue, 0.7);
    row(A, 10, 0.2, 4.3, 0.1, 2.5, 1.8, 3.5, 0.92, 0.1, teal, 0.4);
    row(A, 11, 0, 4.4, 0.2, 2.45, 1.75, 2.0, 0.85, 0.32, gold, 0.6);
    row(A, 9, 0.2, 4.2, 0.35, 2.2, 1.6, 1.0, 0.7, 0.52, (i) => [HUE.redDeep, i % 2 ? HUE.red : HUE.redHot, HUE.gold], 0.5);
    H.tube([[0, 0, 0], [1.4, 0.25, 0], [2.7, 0.1, 0]].map((v) => vec(v as V3)), (t) => 0.46 - t * 0.3, 8, () => ({ c: 0xd97a10 }), { cap: true });
    row(H, 10, 0.1, 2.7, 0, 1.85, 0.42, 7.2, 1.05, -0.14, blue, 0.9);
    row(H, 9, 0.1, 2.6, 0.05, 1.8, 0.5, 4.4, 0.95, 0.1, teal, 0.5);
    row(H, 9, 0, 2.6, 0.1, 1.75, 0.55, 2.4, 0.85, 0.3, gold, 0.6);
    row(H, 7, 0.1, 2.4, 0.15, 1.6, 0.6, 1.2, 0.7, 0.48, (i) => [HUE.redDeep, i % 2 ? HUE.red : HUE.redHot, HUE.gold], 0.5);
    arm.add(A.mesh(rig.sculpt()));
    hand.position.set(k * 4.3, 0.1, 0);
    hand.add(H.mesh(rig.sculpt()));
    arm.add(hand);
    root.add(arm);
    wings.push({ arm, hand, k });
  }

  return {
    root,
    update(level, beat) {
      const f = beat * 2.5;
      for (const w of wings) {
        const up = 0.46 + 0.05 * Math.sin(beat * 0.8) + level * 0.36 * Math.sin(f);
        w.arm.rotation.set(0, w.k * (-0.12 - 0.1 * level * Math.cos(f)), w.k * up);
        w.hand.rotation.set(0, w.k * -0.1 * level * Math.cos(f - 0.7), w.k * (0.16 + level * 0.34 * Math.sin(f - 0.8)));
      }
      head.rotation.set(0.08 * Math.sin(beat * 0.9) + level * 0.12 * Math.sin(f + 1), 0.22 * Math.sin(beat * 0.5), 0.1 * Math.sin(beat * 0.37));
      beak.rotation.x = 0.12 + level * 0.3 * Math.max(0, Math.sin(beat * 2.1));
      tail.rotation.set(0.05 * Math.sin(beat * 0.7) + level * 0.12 * Math.sin(f - 0.5), 0, 0.03 * Math.sin(beat * 0.6));
    },
  };
}
