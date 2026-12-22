/** North gate: a colossal two-toned ox looking up the avenue, its embroidered skirt drawn open like a stage curtain. */
import * as THREE from 'three';
import type { V3 } from '../../gfx/batcher';
import { type ArtName, artUv } from './art';
import { bandUv, doorway, LIVERY, type Parts } from './bowl';
import { face, glyph, HUE, mix, PAT, Sculpt, teamShape } from './kit';
import { oxField, oxHead, foreheadEmblem, snap } from './oxhead';
import { GATE_HW, LOWER, northArc, pt, type Side, stations, sweep, UPPER } from './plan';

const FRONT = -62, BACK = -45.2, HALF = 19.5, TOP = 14.4;
const SPRING = 8, APEX = 10.3;
/** Scale and position of the head. */
const HEAD = { s: 19.5, y: 26.6, z: -56.4, tilt: 0.16 };

/** Opening outline from the ground on one side over the crown to the other. */
function arch(grow = 0, n = 18): [number, number][] {
  const out: [number, number][] = [[-GATE_HW - grow, 0]];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (1 - i / n);
    out.push([Math.cos(a) * (GATE_HW + grow), SPRING + Math.sin(a) * (APEX - SPRING + grow)]);
  }
  out.push([GATE_HW + grow, 0]);
  return out;
}

export function buildGate(p: Parts) {
  gatehouse(p);
  for (const side of [-1, 1] as Side[]) {
    skirt(p, side);
    totem(p, side);
    shoulder(p, side);
  }
  lettering(p);
  const s = new Sculpt();
  crown(s);
  s.push(0, HEAD.y, HEAD.z, Math.PI, HEAD.tilt, 0, HEAD.s);
  // Rotated to face north, the ox's +X points west: that half is Garantido.
  oxHead(s, { team: (x) => (x > 0 ? 'garantido' : 'caprichoso'), cell: 0.029, detail: 1.3, eyeGlow: 1.9, flowers: true });
  foreheadEmblem(s, 'garantido', 0.152, 0.35, 0.225, 0.02);
  foreheadEmblem(s, 'caprichoso', -0.152, 0.35, 0.236, 0.02);
  // Gilded seam between the two oxen.
  const seam: THREE.Vector3[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    seam.push(snap(oxField, new THREE.Vector3(0, 0.56 - t * 0.78, 0.12 + t * 0.62), 0.004));
  }
  s.tube(seam, () => 0.011, 6, () => ({ c: HUE.gold, metal: 1, glow: 0.7 }));
  // Neck that carries the head down into the gatehouse roof.
  s.pop();
  s.add(new THREE.CylinderGeometry(5.6, 7.4, 13, 28, 4), (x) => ({ c: x < 0 ? 0xf1eadc : 0x171a26, pat: PAT.velvet }), new THREE.Matrix4().makeTranslation(0, 20, -52.4));
  // Feather ruff lying on the roof around the neck.
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 26 - layer * 4; i++) {
    const a = ((i + layer * 0.5) / (26 - layer * 4)) * Math.PI * 2;
    const x = Math.sin(a), z = Math.cos(a);
    const w = x < 0;
    s.push(x * 6.2, TOP + 0.5 + layer * 0.7, -52.4 + z * 5.6, a, 1.25 - layer * 0.3);
    s.feather((layer ? 4.2 : 6.6) * (0.75 + 0.35 * Math.abs(x)), 1.7, w ? [HUE.redDeep, (i + layer) % 2 ? HUE.red : HUE.white, HUE.gold] : [HUE.blueDeep, (i + layer) % 2 ? HUE.blue : 0x18b6c9, HUE.gold], { bend: -0.25, seg: 5, tipGlow: 0.5 }).pop();
  }
  return s;
}

/** Fan of giant feathers framing the head, red in the west, blue in the east. */
function crown(s: Sculpt) {
  const cx = 0, cy = 24;
  const ring = (n: number, r0: number, len: number, w: number, z: number, a0: number, colors: (west: boolean, i: number) => [number, number, number], bend: number) => {
    for (let i = 0; i < n; i++) {
      const a = a0 + ((Math.PI - 2 * a0) * i) / (n - 1);
      const x = Math.cos(a), y = Math.sin(a);
      const l = len * (0.84 + 0.4 * Math.max(0, Math.sin(a)) ** 3 + (i % 2 ? 0.05 : 0));
      s.push(cx + x * r0, cy + y * r0, z + (i % 2) * 0.18, Math.PI, 0, Math.PI / 2 - a);
      s.feather(l, w, colors(x < 0, i), { bend, seg: 7, tipGlow: 0.9, glow: 0.12 });
      s.pop();
    }
  };
  ring(33, 8.2, 12.4, 2.2, -51.6, -0.42, (w, i) => (w ? [0x7c0b12, HUE.red, i % 2 ? HUE.gold : 0xff7a1c] : [HUE.blueDeep, HUE.blue, i % 2 ? HUE.gold : 0x4fc3ff]), 0.24);
  ring(28, 7.2, 8.6, 1.9, -52.5, -0.34, (w, i) => (w ? [0xffffff, i % 2 ? HUE.white : HUE.gold, HUE.redHot] : [0x0a1a4a, i % 2 ? 0x18b6c9 : HUE.white, HUE.blueHot]), 0.2);
  ring(23, 6.2, 6, 1.7, -53.3, -0.25, (w, i) => (w ? [HUE.redDeep, i % 2 ? HUE.redHot : HUE.red, HUE.white] : [HUE.blueDeep, i % 2 ? HUE.blueHot : HUE.blue, HUE.white]), 0.2);
}

function gatehouse(p: Parts) {
  const { b } = p;
  b.at(0, 0, 0);
  const a = arch();
  const mid = (a.length - 1) / 2;
  for (const side of [-1, 1] as Side[]) {
    const c = LIVERY[side];
    const half = (side < 0 ? a.slice(0, mid + 1) : a.slice(mid)).map(([x, y]) => new THREE.Vector2(x, y));
    const outer = side < 0 ? [new THREE.Vector2(0, TOP), new THREE.Vector2(-HALF, TOP), new THREE.Vector2(-HALF, 0)] : [new THREE.Vector2(HALF, 0), new THREE.Vector2(HALF, TOP), new THREE.Vector2(0, TOP)];
    const wall = new THREE.ShapeGeometry(new THREE.Shape([...half, ...outer]));
    b.add('plaster', wall, new THREE.Matrix4().makeTranslation(0, 0, BACK), { color: side < 0 ? 0xf3ead9 : 0x1b2033 });
    b.add('plaster', wall, new THREE.Matrix4().makeRotationY(Math.PI).premultiply(new THREE.Matrix4().makeScale(-1, 1, 1)).setPosition(0, 0, FRONT), { color: side < 0 ? 0xf3ead9 : 0x1b2033 });
    face(b, 'plaster', [[side * HALF, 0, FRONT], [side * HALF, 0, BACK], [side * HALF, TOP, BACK], [side * HALF, TOP, FRONT]], [side, 0, 0], { color: c.main });
    face(b, 'concrete', [[0, TOP, FRONT], [side * HALF, TOP, FRONT], [side * HALF, TOP, BACK], [0, TOP, BACK]], [0, 1, 0], { color: 0x9a9388 });
    b.box('metalPaint', (side * HALF) / 2, TOP, FRONT + 0.2, HALF, 1, 0.5, { color: HUE.gold }).box('metalPaint', (side * HALF) / 2, TOP, BACK - 0.2, HALF, 1, 0.5, { color: HUE.gold });
    b.box('metalPaint', side * (HALF - 0.2), TOP, (FRONT + BACK) / 2, 0.5, 1, BACK - FRONT, { color: HUE.gold });

    // Passage murals and dado.
    const x = side * (GATE_HW - 0.03);
    p.sign.push(x, 4.1, (FRONT + BACK) / 2, (-side * Math.PI) / 2).poster(9.4, 6.3, artUv(c.art.mural), { c: 0xffffff, glow: 0.4 }).pop();
    b.box('tileWall', side * (GATE_HW - 0.06), 0, (FRONT + BACK) / 2, 0.12, 0.85, BACK - FRONT, { color: c.deep });
    for (const z of [FRONT + 1.9, BACK - 1.9]) p.sign.push(x, 4.1, z, (-side * Math.PI) / 2).poster(1.55, 6.2, artUv(c.art.banner), { c: 0xffffff, glow: 0.35 }).pop();

    // Arena side: doors, pennants and the video wall legs.
    doorway(p, [side * 13.6, 1.6, BACK + 0.02], 0, 2.4, 3, 'camarote');
    p.sign.push(side * 17.4, 7.4, BACK + 0.06, 0).poster(2.1, 8.4, artUv(c.art.banner), { c: 0xffffff, glow: 0.3 }).pop();
    p.art.push(side * 12.9, 9.6, BACK + 0.05).emblem(teamShape(c.team, 3.6), 0.25, 0.12, { c: c.main, glow: 0.8 }, { c: HUE.gold, metal: 1 }).pop();
  }
  // Vault of the passage with light ribs.
  for (let i = 1; i < a.length - 2; i++) {
    const [x0, y0] = a[i], [x1, y1] = a[i + 1];
    face(b, 'metalPaint', [[x0, y0, FRONT], [x1, y1, FRONT], [x1, y1, BACK], [x0, y0, BACK]], [-(x0 + x1) / 2, -4, 0], { color: x0 + x1 < 0 ? 0xf3e6d2 : 0x232a44 });
  }
  for (const s of [-1, 1]) face(b, 'plaster', [[s * GATE_HW, 0, FRONT], [s * GATE_HW, 0, BACK], [s * GATE_HW, SPRING, BACK], [s * GATE_HW, SPRING, FRONT]], [-s, 0, 0], { color: s < 0 ? 0xf3e6d2 : 0x232a44 });
  for (let k = 0; k < 6; k++) {
    const z = FRONT + 0.4 + (k * (BACK - FRONT - 0.8)) / 5;
    const pts = arch(-0.1);
    for (const west of [true, false]) {
      const part = west ? pts.slice(0, mid + 1) : pts.slice(mid);
      p.led.line(part.map(([x, y]) => [x, y, z] as V3), 0.1, { c: west ? HUE.redHot : HUE.blueHot, glow: 1 });
    }
  }

  // Video wall over the passage, seen from the stands and the stage.
  b.box('metalPaint', 0, 11, BACK + 0.55, 17.6, 7.6, 0.7, { color: 0x20232b, bottom: true });
  for (const x of [-7.6, -2.6, 2.6, 7.6]) b.box('metalPaint', x, 14, BACK - 0.4, 0.4, 4.4, 1.4, { color: HUE.gold });
  p.screen.push(0, 14.8, BACK + 0.93).panel([-8.5, -3.5, 0], [8.5, -3.5, 0], [8.5, 3.5, 0], [-8.5, 3.5, 0], [0, 0, 1, 1], { c: 0xffffff, glow: 2, metal: 17 / 7 }).pop();
  p.led.line([[-8.7, 11.1, BACK + 0.95], [8.7, 11.1, BACK + 0.95], [8.7, 18.5, BACK + 0.95], [-8.7, 18.5, BACK + 0.95], [-8.7, 11.1, BACK + 0.95]], 0.08, { c: HUE.gold, glow: 1 });
  p.beams.push(
    { p: [-13, TOP + 1, -60], yaw: Math.PI + 0.35, pitch: 0.85, sweep: 0.4, color: HUE.redHot, len: 120, speed: 0.5 },
    { p: [13, TOP + 1, -60], yaw: Math.PI - 0.35, pitch: 0.85, sweep: 0.4, color: HUE.blueHot, len: 120, speed: 0.5 },
  );
  for (const s of [-1, 1]) p.solids.box((s * (GATE_HW + HALF)) / 2, 0, (FRONT + BACK) / 2 - 0.6, HALF - GATE_HW, TOP, BACK - FRONT + 1.4, 0, 'concrete', 'gate');
  p.solids.box(0, APEX, (FRONT + BACK) / 2, GATE_HW * 2, TOP - APEX, BACK - FRONT, 0, 'concrete', 'gate');
}

/** Half of the ox's festival skirt: a swept velvet curtain with folds, embroidered hem and gold fringe. */
function skirt(p: Parts, side: Side) {
  const c = LIVERY[side];
  const west = side < 0;
  const inner = new THREE.CatmullRomCurve3([[0.2, 12.4, 0], [5.2, 11.2, 0], [8.5, 8.2, 0], [9.1, 4.2, 0], [9.0, 0, 0]].map((v) => new THREE.Vector3(...(v as V3))));
  const outer = new THREE.CatmullRomCurve3([[16.6, 14.2, 0], [18.2, 11, 0], [19.0, 7, 0], [19.7, 3, 0], [20, 0, 0]].map((v) => new THREE.Vector3(...(v as V3))));
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  const FOLDS = 11;
  const at = (u: number, v: number, lift: number, out: THREE.Vector3) => {
    inner.getPoint(v, A);
    outer.getPoint(v, B);
    out.lerpVectors(A, B, u);
    const w = u * FOLDS * Math.PI * 2;
    const amp = 0.1 + 0.42 * v;
    const f = Math.sin(w + Math.sin(v * 3) * 0.4);
    out.x += Math.cos(w) * 0.16 * v;
    out.x *= side;
    out.z = FRONT - 0.75 - 0.55 * v - amp * Math.sign(f) * Math.pow(Math.abs(f), 0.75) - lift;
    return out;
  };
  const grid = (s: Sculpt, v0: number, v1: number, rows: number, lift: number, uv: (u: number, t: number) => [number, number], paint: (u: number, t: number) => { c: number; glow?: number; pat?: number; metal?: number }) => {
    const cols = FOLDS * 8;
    const g = new THREE.PlaneGeometry(1, 1, cols, rows);
    const P = g.getAttribute('position'), T = g.getAttribute('uv');
    const q = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) + 0.5, t = 0.5 - P.getY(i);
      at(west ? u : 1 - u, v0 + (v1 - v0) * t, lift, q);
      P.setXYZ(i, q.x, q.y, q.z);
      T.setXY(i, ...uv(west ? u : 1 - u, t));
    }
    g.computeVertexNormals();
    s.add(g, (_x, _y, _z, _nx, _ny, _nz, u, w) => paint(u, w));
  };
  const velvet = west ? 0xfaf3e4 : 0x141a30;
  const shade = west ? 0xd9c7ae : 0x0a0d1c;
  grid(p.art, 0, 0.8, 16, 0, (u, t) => [u, t], (u, t) => {
    const f = Math.sin(u * FOLDS * Math.PI * 2);
    return { c: mix(velvet, shade, Math.max(0, -f) * 0.75 + t * 0.08), pat: PAT.velvet };
  });
  const [u0, v0, u1, v1] = artUv(c.art.band);
  grid(p.sign, 0.8, 0.965, 3, 0.02, (u, t) => [u0 + (u1 - u0) * u, v1 + (v0 - v1) * t], () => ({ c: 0xffffff, glow: 0.45 }));
  grid(p.art, 0.965, 1, 1, 0.02, (u, t) => [u, t], () => ({ c: HUE.gold, metal: 0.9, glow: 0.25 }));
  const q = new THREE.Vector3(), r = new THREE.Vector3();
  const hem: V3[] = [], trim: V3[] = [];
  for (let i = 0; i <= FOLDS * 8; i++) {
    at(i / (FOLDS * 8), 0.8, 0.08, q);
    trim.push([q.x, q.y, q.z]);
    at(i / (FOLDS * 8), 0.965, 0.08, r);
    hem.push([r.x, r.y, r.z]);
  }
  p.led.line(trim, 0.075, { c: west ? HUE.redHot : HUE.blueHot, glow: 1 });
  p.led.line(hem, 0.06, { c: HUE.gold, glow: 1 });
  p.led.line(Array.from({ length: 21 }, (_, i) => {
    at(0, i / 20, 0.12, q);
    return [q.x, q.y, q.z] as V3;
  }), 0.12, { c: HUE.gold, glow: 1 });
  // Appliqué hearts and stars on the crests of the folds.
  for (let k = 0; k < 3; k++) for (let i = k % 2 ? 1 : 2; i < FOLDS; i += 2) {
    const u = (i + 0.25) / FOLDS;
    at(u, 0.2 + k * 0.215, 0.1, q);
    const size = 1.35 + k * 0.2;
    p.art.push(q.x, q.y, q.z, Math.PI).emblem(teamShape(c.team, size * 1.18), 0.07, 0.05, { c: HUE.gold, metal: 1, glow: 0.3 }, { c: HUE.gold, metal: 1 }, 3).push(0, 0, 0.12).emblem(teamShape(c.team, size * 0.9), 0.06, 0.04, { c: c.main, glow: 0.9, pat: PAT.sequin }, { c: c.hot }, 3).pop().pop();
  }
}

/** The name in marquee letters, bowed around the entrance. */
function lettering(p: Parts) {
  const text = 'BUMBÓDROMO';
  const H = 2.35, gap = 0.17;
  const g = [...text].map(glyph);
  const total = g.reduce((s, q) => s + q.w * H + gap, -gap);
  const k = 33 / total;
  const bow = (x: number) => FRONT - 2.6 - 2.3 * Math.cos((x / 18) * 1.25);
  // Board: curved box with gold rails.
  const n = 16, W = 17.6;
  const xs = Array.from({ length: n + 1 }, (_, i) => W - (2 * W * i) / n);
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [xs[i], xs[i + 1]];
    const z0 = bow(x0), z1 = bow(x1);
    const col = x0 + x1 < 0 ? HUE.redDeep : HUE.blueDeep;
    const y0 = 10.35, y1 = 13.35;
    face(p.b, 'metalPaint', [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [0, 0, -1], { color: col });
    face(p.b, 'metalPaint', [[x0, y0, z0], [x1, y0, z1], [x1, y0, z1 + 1.4], [x0, y0, z0 + 1.4]], [0, -1, 0], { color: HUE.gold });
    face(p.b, 'metalPaint', [[x0, y1, z0], [x1, y1, z1], [x1, y1, z1 + 1.4], [x0, y1, z0 + 1.4]], [0, 1, 0], { color: HUE.gold });
  }
  for (const s of [-1, 1]) face(p.b, 'metalPaint', [[s * W, 10.35, bow(W)], [s * W, 10.35, bow(W) + 1.6], [s * W, 13.35, bow(W) + 1.6], [s * W, 13.35, bow(W)]], [s, 0, 0], { color: HUE.gold });
  for (let i = 0; i < 25; i++) {
    const x = -16.8 + i * 1.4;
    p.led.ball(x, 10.28, bow(x) + 0.7, 0.13, { c: 0xffe2a0, glow: 1 }, 6);
  }
  for (const [y, r] of [[10.32, 0.13], [13.38, 0.13]]) p.led.line(xs.map((x) => [x, y, bow(x) - 0.08] as V3), r, { c: HUE.gold, glow: 1 });
  // Read from the north: text starts at +x.
  let x = 16.5;
  for (const q of g) {
    const w = q.w * H * k;
    const cx = x - w / 2;
    const slope = (bow(cx + 0.1) - bow(cx - 0.1)) / 0.2;
    const west = cx < 0;
    p.art.push(cx, 10.62, bow(cx) - 0.12, Math.PI - Math.atan(slope)).push(-w / 2, 0, 0, 0, 0, 0, [H * k, H, 1]);
    for (const s of q.shapes) p.art.emblem(s, 0.42, 0.03, { c: 0xffd27a, glow: 0.16 }, { c: west ? HUE.redDeep : HUE.blueDeep, glow: 0.05 }, 6);
    p.art.pop().pop();
    x -= w + gap * k;
  }
}

/** Carved column with stacked masks and a lantern, flanking the entrance. */
function totem(p: Parts, side: Side) {
  const c = LIVERY[side];
  const x = side * 21.6, z = -63.2;
  const { b, art } = p;
  b.at(x, 0, z);
  b.cyl('concrete', 0, 0, 0, 1.75, 1.65, 0.6, 12, { color: 0xe6dfd2 }).cyl('metalPaint', 0, 0.6, 0, 1.4, 1.3, 1, 12, { color: HUE.gold });
  let y = 1.6;
  for (let i = 0; i < 4; i++) {
    const r = 1.22 - i * 0.06;
    const h = 3.5;
    b.cyl('plaster', 0, y, 0, r, r * 0.94, h, 12, { color: i % 2 ? c.main : side < 0 ? 0xf7efdf : 0x1b2033 }).cyl('metalPaint', 0, y + h, 0, r * 1.18, r * 1.18, 0.26, 12, { color: HUE.gold, bottomCap: true });
    art.push(x, y + h / 2, z, Math.PI);
    // Mask: brows, eyes, nose and teeth, all from plates.
    for (const k of [-1, 1]) {
      art.push(k * 0.42, 0.42, r * 0.86, k * 0.42).ball(0, 0, 0, 0.24, { c: i % 2 ? HUE.gold : c.hot, glow: 1.3 }, 8, 1, 0.6).ball(0, 0, 0.12, 0.1, { c: HUE.ink }, 6).pop();
      art.push(k * 0.46, 0.76, r * 0.88, k * 0.4, 0, k * -0.25).box(0, -0.09, 0, 0.86, 0.18, 0.3, { c: HUE.gold, metal: 1 }).pop();
      art.push(k * 1.0, 0.1, r * 0.5, k * 1.1, 0, k * -0.5).feather(1.7, 0.6, [c.deep, c.main, HUE.gold], { bend: 0.5, seg: 4, tipGlow: 0.5 }).pop();
    }
    art.push(0, -0.1, r * 0.92).box(0, 0, 0, 0.26, 0.62, 0.34, { c: HUE.gold, metal: 1 }).pop();
    art.push(0, -1.05, r * 0.92).box(0, 0, 0, 1.0, 0.5, 0.16, { c: HUE.ink });
    for (let q = 0; q < 5; q++) art.box(-0.38 + q * 0.19, q % 2 ? 0.02 : 0.18, 0.09, 0.13, 0.28, 0.06, { c: HUE.ivory });
    art.pop().pop();
    y += h + 0.26;
  }
  art.push(x, y, z);
  for (let i = 0; i < 12; i++) art.push(0, 0, 0, (i / 12) * Math.PI * 2).push(0, 0, 0.75, 0, 0.42).feather(2.6, 0.62, [HUE.gold, c.main, HUE.white], { bend: -0.7, seg: 5, tipGlow: 0.6 }).pop().pop();
  art.ball(0, 0.9, 0, 0.85, { c: side < 0 ? 0xffa060 : 0x8fd4ff, glow: 1.6 }, 12, 1.15).pop();
  b.at(0, 0, 0);
  p.solids.cyl(x, 0, z, 1.7, 12, 'gate');
}

/** Links the gatehouse with the low end of the stand: rounded podium inside, wall and staff door outside. */
function shoulder(p: Parts, side: Side) {
  const c = LIVERY[side];
  const { b } = p;
  b.at(0, 0, 0);
  const arc = northArc(1.5, LOWER.thN, 4);
  sweep(b, 'concrete', side, arc, [[0.35, 0], [0.35, 0.42], [0.55, 0.42]], 0xe6dfd2);
  sweep(b, 'metalPaint', side, arc, [[0.55, 0.42], [0.55, 2.62], [0.98, 2.62], [0.98, LOWER.y0]], (k) => (k === 1 ? HUE.white : c.deep));
  const tier = stations(LOWER.thN, LOWER.thS)[0];
  const ring: [number, number][] = arc.map((s) => [pt(side, s, 0.98, 0)[0], pt(side, s, 0.98, 0)[2]]);
  const end = pt(side, tier, UPPER.wall, 0);
  ring.push([end[0], end[2]], [side * HALF, -58], [side * HALF, BACK], [ring[0][0], BACK]);
  b.poly('concrete', ring, LOWER.y0, { color: 0xc9c1b4 });
  const first = pt(side, arc[0], 0.35, 0);
  face(b, 'plaster', [[first[0], 0, first[2]], [first[0], 0, BACK], [first[0], 2.62, BACK], [first[0], 2.62, first[2]]], [-side, 0, 0], { color: c.main });
  p.led.line([...arc.map((s) => pt(side, s, 0.5, 2.66))], 0.06, { c: c.hot, glow: 1 });
  for (const t of [0.2, 0.62]) {
    const a = northArc(1.5 + (LOWER.thN - 1.5) * t, 1.5 + (LOWER.thN - 1.5) * t, 1)[0];
    const q = pt(side, a, 0.44, 1.52);
    p.sign.push(q[0], q[1], q[2], Math.atan2(-side * a.nx, -a.nz)).poster(3.4, 0.85, artUv((side < 0 ? ['tacaca', 'kikao'] : ['cafe', 'agua'])[t < 0.5 ? 0 : 1] as ArtName), { c: 0xffffff, glow: 0.7 }).pop();
  }
  const A: V3 = [side * HALF, 0, -59.4], B: V3 = [end[0], 0, end[2]];
  face(b, 'plaster', [A, B, [B[0], 9, B[2]], [A[0], 9, A[2]]], [0, 0, -1], { color: c.main });
  const n = new THREE.Vector3(-(B[2] - A[2]), 0, B[0] - A[0]).normalize();
  if (n.z > 0) n.negate();
  const m: V3 = [(A[0] + B[0]) / 2 + n.x * 0.06, 0, (A[2] + B[2]) / 2 + n.z * 0.06];
  const yaw = Math.atan2(n.x, n.z);
  p.sign.push(m[0], 8.1, m[2], yaw).poster(6.6, 1.25, bandUv(c.art.band, 4), { c: 0xffffff, glow: 0.35 }).pop();
  doorway(p, m, yaw, 2.6, 3.2, 'entrada');
  p.led.line([[A[0], 9.05, A[2]], [B[0], 9.05, B[2]]], 0.08, { c: c.hot, glow: 1 });
  // Podium dressing: planters with broad leaves.
  for (let i = 0; i < 4; i++) {
    const s = northArc(1.42 - i * 0.09, 1.42, 1)[0];
    const q = pt(side, s, 2.2, LOWER.y0);
    p.b.at(q[0], q[1], q[2]).cyl('metalPaint', 0, 0, 0, 0.42, 0.55, 0.7, 10, { color: i % 2 ? HUE.gold : c.main }).at(0, 0, 0);
    for (let k = 0; k < 9; k++) p.art.push(q[0], q[1] + 0.65, q[2], k * 0.7 + i, 0.5 + (k % 3) * 0.22).feather(1.35 + (k % 3) * 0.2, 0.42, [0x2c6a2c, 0x3f9a3c, 0x9ccf4a], { bend: -0.9, seg: 4 }).pop();
  }
  for (let i = 0; i < arc.length - 1; i++) {
    const a = pt(side, arc[i], 1.5, 0), d = pt(side, arc[i + 1], 1.5, 0);
    p.solids.wall(a[0], a[2], d[0], d[2], 0, 2.6, 2);
  }
  p.solids.wall(A[0], A[2] + 0.8, B[0], B[2] + 0.8, 0, 9, 1.6);
  p.solids.wall(first[0] + side * 0.6, first[2], first[0] + side * 0.6, BACK, 0, 2.6, 1);
}
