/** Catedral de Nossa Senhora do Carmo, looking down Av. Amazonas. Heights start at the praça. */
import * as THREE from 'three';
import type { FrameCtx } from '../../../core/contracts';
import { TAU } from '../../../core/math';
import { mat } from '../../../gfx/materials';
import { archPath, circlePath, type P2, pipe, railing, thickWall, trim, wall } from './kit';
import type { Site } from './site';

const TILE = 0xf1c49d, BAND = 0xad603e, SHADOW = 0x824331, BASE = 0xd1bba5;
const ROOF = 0xf2d2bf, IRON = 0x463332, DOOR = 0x713723, RAIL = 0xfff3d9;
export const FLOOR = 0.34;
const HALF = 13, FRONT = 150.8, BACK = 117.5, EAVE = 21.2, RIDGE = 25.5;
const ARM = { x: 18.6, z: 126.5, half: 6.7 };
const TOWER = { x: 19.6, z: 147.2, w: 7.2, clock: 27.8, top: 40.6 };

/** White ironwork: each section has a rounded crown over three narrow pickets. */
function gate(s: Site, x: number, y: number, z: number, w: number, n: number) {
  const b = s.fine, pitch = w / n;
  for (let i = 0; i < n; i++) {
    const cx = x - w / 2 + (i + 0.5) * pitch;
    const arch = archPath(pitch - 0.035, 2.17, 7, cx, y);
    pipe(b, 'metalPaint', arch.map(([a, h]) => [a, h, z]), 0.033, 5, { color: RAIL });
    for (const q of [-1, 0, 1]) b.box('metalPaint', cx + q * pitch / 4, y, z, 0.037, 2.32, 0.04, { color: RAIL });
  }
  for (const h of [0.12, 0.98, 2]) s.main.box('metalPaint', x, y + h, z + 0.02, w, 0.065, 0.08, { color: RAIL });
}

/** Deep entrance bays, not painted arches. The central screen is a cross of hollow clay blocks. */
function entrance(s: Site, x: number, width: number, spring: number) {
  const b = s.main, centre = x === 0, z = -2.25;
  const arch = archPath(width, spring, 20, x, FLOOR);
  trim(b, 'plaster', arch, 0.3, 0.13, { color: BAND });
  wall(b, 'clayTile', arch, [], { z, color: 0xa6624c });
  b.box('concrete', x, 0, z / 2, width, FLOOR, -z, { color: BASE });
  const w = centre ? 4.1 : 2.1;
  b.box('plaster', x, FLOOR, z + 0.04, w + 0.16, 4.24, 0.08, { color: 0x361d18 });
  for (const side of [-1, 1]) {
    const cx = x + side * w * 0.254;
    b.box('woodPainted', cx, FLOOR, z + 0.12, w * 0.48, 4.08, 0.12, { color: DOOR });
    for (const h of [0.2, 2.1]) s.fine.box('woodPainted', cx, FLOOR + h, z + 0.2, w * 0.38, 1.72, 0.08, { color: 0x905037 });
    s.fine.box('metalPaint', x + side * 0.13, FLOOR + 1.2, z + 0.29, 0.07, 0.78, 0.12, { color: 0xefbb61 });
  }
  if (centre) {
    s.signs.quad(b, 'portaSanta', 0, FLOOR + 4.27, z + 0.1, w, 0.95);
    b.box('clayTile', 0, 6.8, z + 0.04, 4.55, 9.7, 0.08, { color: 0xb67256 });
    const unit = 0.94;
    for (let i = 0; i < 7; i++) s.signs.quad(b, 'cobogo', 0, 8.3 + unit * i, z + 0.1, unit, unit);
    for (const q of [-1, 1]) s.signs.quad(b, 'cobogo', q * unit, 8.3 + unit * 5, z + 0.1, unit, unit);
  } else {
    const screen = archPath(1.95, 6.45, 12, x, 6.68);
    wall(b, 'plaster', screen, [], { color: 0x362322, z: z + 0.04 });
    trim(b, 'plaster', screen, 0.15, 0.13, { color: 0x643226, z });
    for (let row = 0; row < 2; row++) s.signs.quad(b, 'cobogo', x, 6.68 + row * 3.22, z + 0.06, 1.95, 3.22);
  }
  gate(s, x, FLOOR, -0.1, width, centre ? 8 : 4);
}

function facade(s: Site) {
  const b = s.main;
  s.in(0, 0, FRONT, 0, () => {
    const bays = [[-6.7, 2.9, 15], [0, 5.9, 16.35], [6.7, 2.9, 15]] as const;
    wall(b, 'clayTile', [[-HALF, 0], [HALF, 0], [HALF, EAVE], [0, RIDGE], [-HALF, EAVE]],
      bays.map(([x, w, spring]) => archPath(w, spring, 20, x, FLOOR)), { color: TILE, depth: 2.25, revealColor: 0x9d5740 });
    for (const [x, w, spring] of bays) entrance(s, x, w, spring);
    for (const side of [-1, 1]) b.box('plaster', side * (HALF - 0.31), 0, 0.02, 0.62, EAVE, 0.12, { color: BAND });
    trim(b, 'plaster', [[HALF, EAVE], [0, RIDGE], [-HALF, EAVE]], 0.48, 0.18, { color: BAND });
    // Thin open metal cross above the ridge.
    const outline: P2[] = [[-0.09, 0], [-0.09, 1.32], [-0.85, 1.32], [-0.85, 1.5], [-0.09, 1.5], [-0.09, 2.2],
      [0.09, 2.2], [0.09, 1.5], [0.85, 1.5], [0.85, 1.32], [0.09, 1.32], [0.09, 0]];
    pipe(b, 'lampGlow', outline.map(([x, y]) => [x, RIDGE + y, -0.25]), 0.06, 5, { color: 0x857665 });
  });
}

/** Tall, narrow windows between the terracotta ribs down the nave and across the transepts. */
function sideWall(s: Site, width: number, count: number, gable = false, door = false) {
  const b = s.main, half = width / 2, pitch = width / count, glass = Math.min(pitch * 0.48, pitch - 1.7);
  const arches = Array.from({ length: count }, (_, i) => {
    const x = (i + 0.5) * pitch - half;
    return archPath(glass, 14.6, 10, x, 2.4);
  });
  const outline: P2[] = [[-half, 0], [half, 0], [half, EAVE]];
  if (gable) outline.push([0, RIDGE]);
  outline.push([-half, EAVE]);
  wall(b, 'clayTile', outline, arches, { color: TILE, depth: 0.31, revealColor: SHADOW });
  b.box('concrete', 0, 0, 0, width, 0.85, 0.18, { color: BASE });
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) * pitch - half;
    trim(b, 'plaster', arches[i], 0.22, 0.12, { color: BAND });
    wall(b, 'metalPaint', arches[i], [], { color: 0x323238, z: -0.3 });
    for (const h of [2.25, 7.1, 12.05]) b.box('plaster', x, h, -0.08, glass + 0.42, 0.31, 0.54, { color: BAND, bottom: true });
    for (const k of [-1, 0, 1]) s.fine.box('metalPaint', x + k * glass / 4, 2.4, -0.25, 0.043, 14.6, 0.06, { color: 0xb3aca1 });
    for (let j = 1; j <= 9; j++) s.fine.box('metalPaint', x, 2.4 + j * 1.61, -0.26, glass, 0.05, 0.06, { color: 0xb3aca1 });
  }
  for (let i = 0; i <= count; i++) {
    const x = i * pitch - half, edge = i === 0 || i === count;
    b.box('plaster', edge ? x - Math.sign(x) * 0.32 : x, 0, 0.09, 0.64, EAVE, 0.26, { color: BAND });
  }
  if (door) b.box('woodPainted', 0, 0, 0.13, glass + 0.35, 3.6, 0.35, { color: DOOR });
  if (gable) trim(b, 'plaster', [[half, EAVE], [0, RIDGE], [-half, EAVE]], 0.46, 0.23, { color: BAND });
  else b.box('plaster', 0, EAVE - 0.5, 0.06, width, 0.5, 0.38, { color: BAND, bottom: true });
}

function church(s: Site) {
  const north = ARM.z - ARM.half, south = ARM.z + ARM.half;
  facade(s);
  s.in(0, 0, BACK, Math.PI, () => sideWall(s, 2 * HALF, 7, true));
  for (const side of [-1, 1]) {
    const turn = side * Math.PI / 2;
    s.in(side * HALF, 0, (north + BACK) / 2, turn, () => sideWall(s, north - BACK, 1));
    s.in(side * HALF, 0, (FRONT + south) / 2, turn, () => sideWall(s, FRONT - south, 5));
    s.in(side * ARM.x, 0, ARM.z, turn, () => sideWall(s, ARM.half * 2, 3, true, true));
    for (const f of [-1, 1]) {
      s.in(side * (HALF + ARM.x) / 2, 0, ARM.z + f * ARM.half, f > 0 ? 0 : Math.PI, () => sideWall(s, ARM.x - HALF, 1));
    }
  }
  roofAndBase(s);
}

function tower(s: Site) {
  const b = s.main, { x, z, w, top, clock } = TOWER, half = w / 2;
  const deck = 30.4, storey = (top - deck) / 2;
  s.in(x, 0, z, 0, () => {
    s.solid(0, 0, 0, w, top, w);
    b.box('concrete', 0, 0, 0, w + 0.12, 0.6, w + 0.12, { color: BASE });
    b.box('clayTile', 0, 0.6, 0, w, deck - 0.6, w, { color: TILE });
    for (let f = 0; f < 4; f++) {
      const angle = f * Math.PI / 2;
      s.in(Math.sin(angle) * half, 0, Math.cos(angle) * half, angle, () => {
        for (const side of [-1, 1]) b.box('plaster', side * (half - 0.28), 0, 0, 0.64, top, 0.16, { color: BAND });
        for (let i = 1; i <= 5; i++) b.box('plaster', 0, i * 5 - 0.16, 0, w, 0.34, 0.1, { color: BAND });
        if (f % 2) for (const y of [7.5, 17.5, 22.5]) {
          wall(b, 'metalPaint', circlePath(0.49, 20, 0, y), [], { color: 0x261b1b, z: 0.025 });
          trim(b, 'plaster', circlePath(0.49, 20, 0, y).reverse(), 0.16, 0.1, { color: BAND, closed: true });
        }
        if (f === 2) {
          b.box('woodPainted', 0, 0, 0.04, 1.9, 3, 0.12, { color: DOOR });
          s.signs.quad(b, 'tympanum', 0, 3, 0.08, 1.9);
        }
        s.signs.quad(b, 'clock', 0, clock - 2.26, 0.04, 4.52);
        for (let level = 0; level < 2; level++) {
          const y = deck + level * storey;
          const arches = [-1.64, 0, 1.64].map((cx) => archPath(1.34, 2.56, 10, cx, y + 0.7));
          b.push(0, 0, -0.19);
          thickWall(b, 'clayTile', [[-half + 0.1, y], [half - 0.1, y], [half - 0.1, y + storey], [-half + 0.1, y + storey]],
            arches, 0.38, { color: TILE, revealColor: SHADOW, backColor: SHADOW });
          b.pop();
          b.box('plaster', 0, y, 0.02, w, 0.36, 0.16, { color: BAND });
          for (const arch of arches) {
            trim(b, 'plaster', arch, 0.145, 0.12, { color: BAND });
            const left = arch[0][0];
            railing(s.fine, 'metalPaint', [[left, y + 0.7, -0.09], [left + 1.34, y + 0.7, -0.09]], { h: 0.76, gap: 0.18, color: IRON });
          }
        }
      });
    }
    for (const y of [deck, deck + storey]) b.box('concrete', 0, y, 0, w - 0.5, 0.26, w - 0.5, { color: SHADOW, bottom: true });
    b.box('plaster', 0, top - 0.52, 0, w + 0.25, 0.52, w + 0.25, { color: BAND, bottom: true });
    b.box('concrete', 0, top, 0, w + 0.65, 0.23, w + 0.65, { color: BASE, bottom: true });
    b.tube('metalPaint', [0, top, 0], [0, top + 2.4, 0], 0.045, 5, { color: IRON });
  });
  const edge = x - half;
  gate(s, (HALF + edge) / 2, 0, FRONT - 0.5, edge - HALF, 4);
  s.solid((HALF + edge) / 2, 0, FRONT - 0.5, edge - HALF, 2.5, 0.14);
}

const bellProfile = (r: number): P2[] => [[r * 0.78, 0.06 * r], [r, 0], [r * 1.02, r * 0.1], [r * 0.8, r * 0.5], [r * 0.62, r * 1.1], [r * 0.56, r * 1.6], [r * 0.4, r * 1.85], [0.001, r * 1.95]];

function belfry(s: Site): THREE.Mesh {
  const b = s.main, { x, z } = TOWER, y = TOWER.top - 1.35;
  s.in(x, 0, z, 0, () => {
    for (const q of [-1.6, 1.6]) b.box('woodPainted', 0, y + 0.1, q, 6.8, 0.28, 0.3, { color: DOOR, bottom: true });
    b.box('woodPainted', 0, y + 0.36, 0, 0.32, 0.3, 4, { color: DOOR, bottom: true });
    for (const [bx, bz, r] of [[-1.64, -1.6, 0.42], [1.64, 1.6, 0.36]]) {
      b.lathe('metalPaint', bx, y - r * 2.1, bz, bellProfile(r), 14, { color: 0xc8963a });
      b.tube('woodPainted', [bx, y + 0.2, bz], [bx, y - 0.2, bz], 0.05, 5, { color: DOOR });
    }
  });
  const g = new THREE.LatheGeometry(bellProfile(0.95).map(([r, h]) => new THREE.Vector2(r, h - 2.1)), 20);
  const n = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => [0.6, 0.32, 0.07][i % 3]), 3));
  const bell = new THREE.Mesh(g, mat('metalPaint'));
  bell.position.copy(b.world(x, y + 0.25, z));
  bell.castShadow = false;
  return bell;
}

/** Four faces, two hands each, all driven by the in-game clock. */
function clockHands(y: number) {
  const g = new THREE.BoxGeometry(1, 1, 0.05).translate(0, 0.36, 0);
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(0.015), 3));
  const mesh = new THREE.InstancedMesh(g, mat('metalPaint'), 8);
  mesh.castShadow = false;
  const face = new THREE.Matrix4(), hand = new THREE.Matrix4(), sc = new THREE.Vector3();
  let last = -1;
  const set = (hour: number) => {
    const minute = Math.floor(hour * 60);
    if (minute === last) return;
    last = minute;
    for (let f = 0; f < 4; f++) {
      const a = (f * Math.PI) / 2, r = TOWER.w / 2 + 0.1;
      face.makeRotationY(a).setPosition(TOWER.x + Math.sin(a) * r, y, TOWER.z + Math.cos(a) * r);
      hand.makeRotationZ(-((hour % 12) / 12) * TAU).scale(sc.set(0.16, 1.34, 1));
      mesh.setMatrixAt(f * 2, hand.premultiply(face));
      hand.makeRotationZ(-(hour % 1) * TAU).scale(sc.set(0.1, 1.94, 1.5));
      mesh.setMatrixAt(f * 2 + 1, hand.premultiply(face));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };
  set(10.17);
  return { mesh, set };
}

export function buildCathedral(s: Site): { group: THREE.Group; bell: THREE.Vector3; update(ctx: FrameCtx): void } {
  church(s);
  tower(s);
  const group = new THREE.Group();
  const bell = belfry(s), hands = clockHands(s.main.world(0, TOWER.clock, 0).y);
  group.add(bell, hands.mesh);
  return {
    group,
    bell: bell.position,
    update(ctx) {
      hands.set(ctx.hour);
      const past = (ctx.hour % 1) * 60;
      const amp = past < 6 ? Math.min(1, past * 2) * Math.min(1, (6 - past) / 2) : 0;
      bell.rotation.x = Math.sin(ctx.time * 2.6) * 0.62 * amp;
    },
  };
}

function roofAndBase(s: Site) {
  const b = s.main, length = FRONT - BACK, mid = (FRONT + BACK) / 2;
  const roof = { over: 0.32, thick: 0.19, color: ROOF };
  b.gable('zinc', 0, EAVE + 0.18, mid, HALF * 2, RIDGE - EAVE, length, { ...roof, alongZ: true });
  b.gable('zinc', 0, EAVE + 0.18, ARM.z, ARM.x * 2, RIDGE - EAVE, ARM.half * 2, roof);
  b.tube('metalPaint', [0, RIDGE + 0.16, BACK], [0, RIDGE + 0.16, FRONT], 0.12, 6, { color: BAND });
  b.tube('metalPaint', [-ARM.x, RIDGE + 0.16, ARM.z], [ARM.x, RIDGE + 0.16, ARM.z], 0.12, 6, { color: BAND });
  s.solid(0, 0, mid, HALF * 2, EAVE, length);
  s.solid(0, 0, ARM.z, ARM.x * 2, EAVE, ARM.half * 2);

  // Low polygonal apse behind the high cross roof.
  const radius = 5.4, face = 2 * radius * Math.tan(Math.PI / 10);
  s.in(0, 0, BACK, Math.PI, () => {
    for (let i = -2; i <= 2; i++) {
      const a = i * Math.PI / 5;
      s.in(radius * Math.sin(a), 0, radius * Math.cos(a), a, () => {
        wall(b, 'clayTile', [[-face / 2, 0], [face / 2, 0], [face / 2, 10], [-face / 2, 10]], [archPath(1.05, 6, 8, 0, 1.6)], { color: TILE });
        b.box('metalPaint', 0, 1.6, -0.43, 1.1, 6.6, 0.08, { color: IRON });
        trim(b, 'plaster', archPath(1.05, 6, 8, 0, 1.6), 0.18, 0.1, { color: BAND });
        b.box('concrete', 0, 0, 0, face, 0.85, 0.15, { color: BASE });
        b.triangle('roofTile', [-face / 2, 10, 0], [face / 2, 10, 0], [0, 12, -radius], { color: ROOF });
      });
    }
    s.post(0, 0, 0, radius, 10);
  });
  for (let i = 0; i < 2; i++) {
    const depth = 2.2 - i * 0.45, w = 2 * HALF - i * 0.9;
    b.box('concrete', 0, i * FLOOR / 2, FRONT + depth / 2, w, FLOOR / 2, depth, { color: BASE });
    s.solid(0, 0, FRONT + depth / 2, w, (i + 1) * FLOOR / 2, depth);
  }
}
