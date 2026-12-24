/** Merchandise displayed on the pavement or behind the counter. Clusters stay within 0.8 m of the facade. */
import type { Rng } from '../../core/rng';
import type { Goods } from './art';
import { bike, chair, hammock, plant, table } from './clutter';
import { bx, face, type Kit, plate, ringOf, STEEL, strip, stripPath } from './kit';
import { shade } from './palette';

const PLASTIC = [0xd7141a, 0x1f6be0, 0xffc21c, 0x1f9a5a, 0xff7a1c, 0x2ab0b8, 0xe23a92];
const TYRE = 0x1d1d20;
const FRUIT: [skin: number, second: number][] = [[0xf2a01c, 0xffc83a], [0xd8321c, 0xf05a34], [0x4f9a2c, 0x7fbf3a], [0x4a1650, 0x6a2a72], [0xffd84a, 0xe8b01c], [0xe86a1c, 0xb8421c]];

function crate(k: Kit, rng: Rng, x: number, y: number, z: number, w: number) {
  const b = k.det, [c, d] = rng.pick(FRUIT);
  bx(b, 'woodPainted', x - w / 2, x + w / 2, y, y + 0.24, z - 0.2, z + 0.2, 0xc99a5e, 'flr');
  strip(b, 'woodPainted', x - w / 2, y + 0.12, x + w / 2, y + 0.12, z + 0.212, 0.02, 0x8a6034);
  b.sphere('metalPaint', x, y + 0.2, z, w * 0.47, 0.13, 0.19, 5, { color: c, half: true });
  for (let i = 0; i < 3; i++) plate(b, 'metalPaint', 'dot', x + (i - 1) * w * 0.29, y + 0.255 + rng.range(-0.015, 0.03), z + 0.17, 0.12, 0.11, 0.02, i % 2 ? c : d);
}

function barrel(k: Kit, x: number, y: number, z: number, r: number, h: number, color: number, caps = true) {
  k.det.cyl('metalPaint', x, y, z, r * 0.86, r, h, 7, { color, caps });
}

function sack(k: Kit, x: number, y: number, z: number, r: number, h: number, fill: number) {
  const b = k.det;
  b.cyl('fabric', x, y, z, r * 1.05, r * 0.9, h * 0.6, 7, { color: 0xe9dcc0, caps: false });
  b.cyl('fabric', x, y + h * 0.6, z, r * 0.9, r * 1.02, h * 0.4, 7, { color: 0xf5ecd6, caps: false });
  b.sphere('fabric', x, y + h * 0.86, z, r * 0.94, r * 0.42, r * 0.94, 6, { color: fill, half: true });
}

/** Hanging bunch of plantains: three tiers of fruit curling up around the stem. */
function bunch(k: Kit, rng: Rng, x: number, y: number, z: number, r: number) {
  const b = k.det, green = rng.chance(0.4);
  b.tube('woodPainted', [x, y + 0.92, z], [x, y - 0.04, z], 0.022, 5, { color: 0x6f8a36 });
  for (let t = 0; t < 3; t++) {
    const q = r * (0.78 + 0.13 * t), h = y + 0.16 + t * 0.22;
    for (let i = 0; i < 7; i++) {
      const a = ((i + t * 0.5) / 7) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      b.tube('metalPaint', [x + s * 0.03, h, z + c * 0.03], [x + s * q, h + 0.03, z + c * q], 0.03, 4, { color: green ? 0x8fae2e : 0xf2b81c });
      b.tube('metalPaint', [x + s * q, h + 0.03, z + c * q], [x + s * q * 1.02, h + 0.2, z + c * q * 1.02], 0.027, 4, { color: green ? 0xa8c23a : 0xffd43a });
    }
  }
  b.sphere('metalPaint', x, y - 0.1, z, 0.06, 0.1, 0.06, 6, { color: 0x7a1f4a });
}

/** Zinc basin with `n` dark backs breaking the water. */
function basin(k: Kit, rng: Rng, x: number, y: number, z: number, r: number, n: number) {
  const b = k.det;
  b.cyl('metalPaint', x, y, z, r * 0.76, r, 0.2, 12, { color: 0xc9d1d6, caps: false });
  b.cyl('metalPaint', x, y + 0.13, z, r * 0.92, r * 0.92, 0.02, 12, { color: 0x4f7f78 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.4, 0.4), s = Math.sin(a), c = Math.cos(a), q = r * 0.46, l = r * 0.42, px = x + s * q, pz = z + c * q;
    b.sphere('metalPaint', px, y + 0.16, pz, 0.06 + Math.abs(c) * l * 0.6, 0.055, 0.06 + Math.abs(s) * l * 0.6, 6, { color: i % 2 ? 0x4a3c26 : 0x2f2618 });
    b.triangle('metalPaint', [px - c * 0.07, y + 0.18, pz + s * 0.07], [px + c * 0.07, y + 0.18, pz - s * 0.07], [px, y + 0.32, pz], { color: 0x6a5430 });
    b.triangle('metalPaint', [px + c * 0.07, y + 0.18, pz - s * 0.07], [px - c * 0.07, y + 0.18, pz + s * 0.07], [px, y + 0.32, pz], { color: 0x6a5430 });
  }
}

function tyres(k: Kit, x: number, y: number, z: number, n: number) {
  for (let i = 0; i < n; i++) {
    k.det.cyl('metalPaint', x, y + i * 0.2, z, 0.3, 0.33, 0.1, 8, { color: TYRE, caps: false });
    k.det.cyl('metalPaint', x, y + i * 0.2 + 0.1, z, 0.33, 0.3, 0.09, 8, { color: TYRE, caps: false });
  }
  k.det.lathe('metalPaint', x, y + n * 0.2 - 0.01, z, [[0.3, 0], [0.18, 0], [0.18, -0.16]], 8, { color: TYRE });
}

function shirts(k: Kit, rng: Rng, x0: number, x1: number, y: number, z: number, n: number) {
  const b = k.det;
  b.tube('metalPaint', [x0, y, z], [x1, y, z], 0.015, 4, { color: STEEL });
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) * (x1 - x0)) / n, c = rng.pick([0xd7141a, 0x0f4fc4, 0xffffff, 0xffc21c, 0x1f9a5a, 0xe23a92, 0x2ab0b8]);
    b.quad('fabric', [x - 0.19, y - 0.68, z], [x + 0.19, y - 0.68, z], [x + 0.17, y - 0.06, z], [x - 0.17, y - 0.06, z], { color: c });
    b.triangle('fabric', [x - 0.17, y - 0.06, z], [x - 0.36, y - 0.26, z], [x - 0.18, y - 0.3, z], { color: c });
    b.triangle('fabric', [x + 0.17, y - 0.06, z], [x + 0.18, y - 0.3, z], [x + 0.36, y - 0.26, z], { color: c });
    plate(b, 'fabric', c === 0x0f4fc4 ? 'starFlat' : c === 0xd7141a ? 'heartFlat' : 'dot', x, y - 0.32, z, 0.17, 0.17, 0.012, c === 0xffffff ? 0xd7141a : 0xffffff);
  }
}

function appliance(k: Kit, rng: Rng, x: number, y: number, z: number, kind: number) {
  const b = k.det, white = 0xf2f1ec;
  if (kind === 0) {
    bx(b, 'metalPaint', x - 0.32, x + 0.32, y + 0.05, y + 1.62, z - 0.3, z + 0.3, white, 'flrt');
    face(b, 'metalPaint', x - 0.32, x + 0.32, y + 1.08, y + 1.11, z + 0.306, 0x8a8f94);
    for (const h of [0.72, 1.2]) bx(b, 'metalPaint', x + 0.22, x + 0.26, y + h, y + h + 0.28, z + 0.3, z + 0.35, STEEL, 'flrtb');
  } else if (kind === 1) {
    bx(b, 'metalPaint', x - 0.31, x + 0.31, y, y + 0.9, z - 0.3, z + 0.3, white, 'flrt');
    plate(b, 'metalPaint', 'dot', x, y + 0.42, z + 0.3, 0.44, 0.44, 0.025, 0x3a4650);
    stripPath(b, 'metalPaint', ringOf(x, y + 0.42, 0.23, 8), z + 0.33, 0.022, STEEL, true);
    face(b, 'metalPaint', x - 0.26, x + 0.26, y + 0.76, y + 0.85, z + 0.305, 0x9fb4c4);
  } else if (kind === 2) {
    bx(b, 'metalPaint', x - 0.27, x + 0.27, y, y + 0.88, z - 0.28, z + 0.28, 0x2c2c30, 'flrt');
    face(b, 'metalPaint', x - 0.2, x + 0.2, y + 0.2, y + 0.55, z + 0.285, 0x14181c);
    for (let i = 0; i < 4; i++) plate(b, 'metalPaint', 'dot', x - 0.18 + i * 0.12, y + 0.74, z + 0.28, 0.06, 0.06, 0.03, STEEL);
  } else {
    b.cyl('metalPaint', x, y, z, 0.18, 0.15, 0.05, 8, { color: 0x3a3a40 });
    b.tube('metalPaint', [x, y, z], [x, y + 1.15, z], 0.018, 4, { color: STEEL });
    stripPath(b, 'metalPaint', ringOf(x, y + 1.25, 0.23, 8), z + 0.06, 0.014, STEEL, true);
    for (let i = 0; i < 3; i++) plate(b, 'metalPaint', 'diamond', x + Math.cos(i * 2.1) * 0.1, y + 1.25 + Math.sin(i * 2.1) * 0.1, z + 0.04, 0.2, 0.2, 0.015, rng.pick(PLASTIC));
  }
}

/** Twenty litres, with the light coming through. */
function jug(k: Kit, x: number, y: number, z: number) {
  const b = k.det;
  b.cyl('metalPaint', x, y, z, 0.14, 0.14, 0.33, 9, { color: 0x5fb4ea, caps: false });
  for (const h of [0.1, 0.22]) b.cyl('metalPaint', x, y + h, z, 0.147, 0.147, 0.025, 9, { color: 0x3b93d6, caps: false });
  b.cyl('metalPaint', x, y + 0.33, z, 0.14, 0.045, 0.1, 9, { color: 0x9ad6f7, caps: false });
  b.cyl('metalPaint', x, y + 0.43, z, 0.05, 0.045, 0.06, 7, { color: 0x1f6be0 });
}

/** A crate of two dozen, necks up. */
function beer(k: Kit, x: number, y: number, z: number, color: number, open: boolean) {
  const b = k.det;
  bx(b, 'metalPaint', x - 0.25, x + 0.25, y, y + 0.23, z - 0.18, z + 0.18, color, 'flr');
  face(b, 'metalPaint', x - 0.17, x + 0.17, y + 0.05, y + 0.18, z + 0.184, 0xfff3dc);
  face(b, 'metalPaint', x - 0.17, x + 0.17, y + 0.09, y + 0.14, z + 0.187, color === 0xd7241a ? 0xffc21c : 0xd7241a);
  if (!open) return;
  bx(b, 'metalPaint', x - 0.24, x + 0.24, y + 0.14, y + 0.15, z - 0.17, z + 0.17, 0x3a1c08, 't');
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    const px = x + (i - 2.5) * 0.077, pz = z + (j - 1.5) * 0.08;
    b.cyl('metalPaint', px, y + 0.15, pz, 0.028, 0.012, 0.12, 5, { color: 0x8a4513, caps: false });
    b.cyl('metalPaint', px, y + 0.27, pz, 0.016, 0.016, 0.02, 5, { color: 0xd7241a });
  }
}

/** Fills roughly `w` metres of pavement starting at the facade plane z = 0. Returns the height of the pile. */
export function goods(k: Kit, rng: Rng, kind: Goods, x: number, y: number, w: number): number {
  const b = k.det, z = 0.42;
  switch (kind) {
    case 'fruit':
    case 'grocery': {
      const n = Math.max(1, Math.floor(w / 0.62));
      bx(b, 'woodPainted', x - w / 2, x + w / 2, y, y + 0.42, 0.04, 0.8, 0x9a6b3c, 'flrt');
      bx(b, 'woodPainted', x - w / 2, x + w / 2, y + 0.42, y + 0.74, 0.04, 0.42, 0x8a5c30, 'flrt');
      for (let i = 0; i < n; i++) {
        const xx = x + (i - (n - 1) / 2) * 0.62;
        crate(k, rng, xx, y + 0.42, 0.6, 0.55);
        if (kind === 'fruit' || rng.chance(0.4)) crate(k, rng, xx, y + 0.74, 0.22, 0.55);
        else for (let j = 0; j < 3; j++) bx(b, 'woodPainted', xx - 0.25 + j * 0.17, xx - 0.1 + j * 0.17, y + 0.74, y + 0.98 + rng.range(0, 0.14), 0.12, 0.32, rng.pick(PLASTIC), 'flrt');
      }
      return 0.95;
    }
    case 'bar': {
      const c = rng.pick([0xffc21c, 0xd7141a, 0xfffaf0, 0x1f6be0]);
      table(k, x, y, z + 0.02, c);
      chair(k, x - 0.72, y, z, Math.PI / 2, c);
      if (w > 1.7) chair(k, x + 0.72, y, z, -Math.PI / 2, c);
      for (let i = 0; i < 3; i++) b.cyl('metalPaint', x - 0.12 + i * 0.13, y + 0.74, z, 0.032, 0.02, 0.25, 6, { color: 0x5a3210 });
      return 0.85;
    }
    case 'hammock': {
      b.tube('woodPainted', [x - w / 2, y + 2.15, 0.36], [x + w / 2, y + 2.15, 0.36], 0.025, 5, { color: 0x8a5c30 });
      for (const s of [-1, 1]) b.tube('woodPainted', [x + (s * w) / 2, y, 0.36], [x + (s * w) / 2, y + 2.15, 0.36], 0.03, 5, { color: 0x8a5c30 });
      const n = Math.floor(w / 0.5);
      for (let i = 0; i < n; i++) {
        const xx = x - w / 2 + 0.25 + (i * (w - 0.5)) / Math.max(1, n - 1);
        hammock(b, [xx, y + 2.13, 0.2], [xx, y + 2.13, 0.52], rng.range(1.2, 1.6), [rng.pick(PLASTIC), rng.pick([0xffffff, 0xffe9a0, 0xffc21c])]);
      }
      return 1.9;
    }
    case 'fishing': {
      barrel(k, x - 0.35, y, z, 0.24, 0.62, 0x1f6be0);
      for (let i = 0; i < 5; i++) b.tube('fabric', [x - 0.35 + rng.range(-0.12, 0.12), y + 0.3, z], [x - 0.35 + rng.range(-0.4, 0.4), y + rng.range(1.8, 2.4), z - rng.range(0.05, 0.3)], 0.011, 3, { color: rng.pick([0xc98d3f, 0x2a2a2e, 0x8a3a1c]) });
      for (const s of [0.3, 0.52]) { b.tube('woodPainted', [x + s, y, 0.3], [x + s + 0.06, y + 1.5, 0.08], 0.022, 5, { color: 0xb8854a }); bx(b, 'woodPainted', x + s - 0.03, x + s + 0.15, y + 1.45, y + 2, 0.05, 0.08, rng.pick(PLASTIC), 'flrt'); }
      bx(b, 'metalPaint', x + 0.15, x + 0.7, y, y + 0.34, 0.32, 0.72, 0xfffaf0, 'flrt', 'metalPaint', 0xd7141a);
      return 0.8;
    }
    case 'clothes':
      shirts(k, rng, x - w / 2, x + w / 2, y + 1.62, 0.4, Math.max(2, Math.floor(w / 0.44)));
      for (const s of [-1, 1]) b.tube('metalPaint', [x + (s * w) / 2, y, 0.4], [x + (s * w) / 2, y + 1.62, 0.4], 0.018, 4, { color: STEEL });
      return 1.5;
    case 'tyre':
      tyres(k, x - 0.36, y, z, rng.int(3, 4));
      tyres(k, x + 0.36, y, z, rng.int(1, 2));
      return 0.9;
    case 'hardware': {
      for (let i = 0; i < 3; i++) for (let j = 0, n = rng.int(2, 4); j < n; j++) barrel(k, x - 0.55 + i * 0.5, y + j * 0.16, z + 0.1, 0.2, 0.24, rng.pick(PLASTIC), j === n - 1);
      for (let i = 0; i < 4; i++) b.tube('woodPainted', [x + 0.55 + i * 0.09, y, 0.28], [x + 0.5 + i * 0.1, y + 1.5, 0.05], 0.018, 4, { color: 0xc99a5e });
      bx(b, 'metalPaint', x + 0.5, x + 0.72, y + 0.02, y + 0.3, 0.27, 0.3, STEEL, 'flr');
      return 0.8;
    }
    case 'appliance': {
      const n = Math.max(1, Math.floor(w / 0.75));
      for (let i = 0; i < n; i++) appliance(k, rng, x + (i - (n - 1) / 2) * 0.75, y, z - 0.05, rng.int(0, 3));
      return 1.2;
    }
    case 'sacks': {
      const n = Math.max(2, Math.floor(w / 0.52));
      for (let i = 0; i < n; i++) sack(k, x + (i - (n - 1) / 2) * 0.52, y, z + (i % 2) * 0.1, 0.24, rng.range(0.5, 0.66), rng.pick([0xf2d06a, 0xfff3d8, 0x8a4a22, 0xe8b04a, 0x5a2a16]));
      return 0.6;
    }
    case 'water': {
      const n = Math.max(2, Math.floor(w / 0.36));
      for (let r = 0; r < 2; r++) for (let i = 0; i < Math.min(3, n) - r; i++) {
        const xx = x + (i - (Math.min(3, n) - 1 - r) / 2) * 0.36, yy = y + r * 0.5;
        b.cyl('metalPaint', xx, yy, z, 0.15, 0.15, 0.36, 7, { color: 0x5fb4ea, caps: false });
        b.cyl('metalPaint', xx, yy + 0.36, z, 0.15, 0.04, 0.1, 7, { color: 0x8fd0f5, caps: false });
        b.cyl('metalPaint', xx, yy + 0.45, z, 0.05, 0.03, 0.06, 5, { color: 0x1f6be0 });
      }
      return 1;
    }
    case 'furniture': {
      bx(b, 'woodPainted', x - 0.85, x - 0.05, y, y + 1.75, 0.06, 0.55, 0x9a5a2c, 'flrt');
      for (const s of [-0.65, -0.25]) stripPath(b, 'woodPainted', [[x + s - 0.15, y + 0.1], [x + s + 0.15, y + 0.1], [x + s + 0.15, y + 1.62], [x + s - 0.15, y + 1.62]], 0.565, 0.02, 0xc98d4f, true);
      bx(b, 'woodPainted', x + 0.12, x + 0.85, y + 0.38, y + 0.5, 0.12, 0.7, rng.pick(PLASTIC), 'flrtb');
      bx(b, 'woodPainted', x + 0.12, x + 0.85, y + 0.5, y + 0.95, 0.08, 0.2, 0xc98d4f, 'flrt');
      for (const s of [0.16, 0.78]) for (const q of [0.15, 0.64]) bx(b, 'woodPainted', x + s, x + s + 0.05, y, y + 0.38, q, q + 0.05, 0x7a4a22, 'flr');
      return 1.4;
    }
    case 'plants':
      for (let i = 0, n = Math.max(2, Math.floor(w / 0.55)); i < n; i++) plant(k, rng, x + (i - (n - 1) / 2) * 0.55, y, 0.35, rng.range(0.9, 1.4));
      return 0.8;
    case 'banana': {
      const n = Math.max(2, Math.floor(w / 0.62));
      for (const s of [-1, 1]) b.tube('woodPainted', [x + (s * w) / 2, y, z], [x + (s * w) / 2, y + 2.1, z], 0.035, 5, { color: 0x8a5c30 });
      b.tube('woodPainted', [x - w / 2 - 0.08, y + 2.08, z], [x + w / 2 + 0.08, y + 2.08, z], 0.035, 5, { color: 0x8a5c30 });
      for (let i = 0; i < n; i++) bunch(k, rng, x + ((i + 0.5) / n - 0.5) * w, y + 1.12, z, 0.2);
      crate(k, rng, x - w * 0.22, y, z, 0.55);
      crate(k, rng, x + w * 0.24, y, z + 0.06, 0.55);
      return 1.9;
    }
    case 'basin': {
      bx(b, 'woodPainted', x - w / 2, x + w / 2, y + 0.44, y + 0.5, 0.06, 0.78, 0x9a6b3c, 'flrtb');
      for (const s of [-1, 1]) for (const q of [0.12, 0.7]) bx(b, 'woodPainted', x + s * (w / 2 - 0.08) - 0.03, x + s * (w / 2 - 0.08) + 0.03, y, y + 0.44, q - 0.03, q + 0.03, 0x7a4a22, 'flrk');
      const n = Math.max(1, Math.floor(w / 0.72));
      for (let i = 0; i < n; i++) basin(k, rng, x + (i - (n - 1) / 2) * 0.72, y + 0.5, z, 0.33, 4);
      return 0.8;
    }
    case 'cooler': {
      const n = Math.max(1, Math.floor(w / 0.8));
      for (let i = 0; i < n; i++) {
        const xx = x + (i - (n - 1) / 2) * 0.8;
        bx(b, 'woodPainted', xx - 0.34, xx + 0.34, y, y + 0.4, 0.12, 0.7, rng.pick([0xff8fc0, 0x28b4c8, 0xffc21c]), 'flrt');
        bx(b, 'metalPaint', xx - 0.33, xx + 0.33, y + 0.4, y + 0.76, 0.14, 0.68, 0xf7fbfa, 'flrt');
        face(b, 'metalPaint', xx - 0.24, xx + 0.24, y + 0.5, y + 0.64, 0.685, 0x1f6be0);
        for (let j = 0; j < 12; j++) b.tube('metalPaint', [xx - 0.25 + (j % 6) * 0.1, y + 0.74, 0.3 + (j > 5 ? 0.2 : 0)], [xx - 0.26 + (j % 6) * 0.105, y + 0.92 + (j % 3) * 0.02, 0.32 + (j > 5 ? 0.22 : 0)], 0.032, 5, { color: [0xfff3d6, 0xf28a1a, 0x5a1f70, 0xffcf2e, 0xff7f95, 0x9ccf5a][(j * 5 + i) % 6] });
      }
      return 0.95;
    }
    case 'fryer': {
      // Glass warmer full of temptation, on a red cart.
      const h = Math.min(w, 1.5) / 2;
      bx(b, 'metalPaint', x - h, x + h, y + 0.08, y + 0.82, 0.12, 0.74, 0xc8301c, 'flrt', 'metalPaint', 0xe8edf0);
      face(b, 'metalPaint', x - h + 0.08, x + h - 0.08, y + 0.3, y + 0.62, 0.745, 0xffc21c);
      for (const s of [-1, 1]) for (const q of [0.16, 0.7]) bx(b, 'metalPaint', x + s * (h - 0.03) - 0.02, x + s * (h - 0.03) + 0.02, y + 0.82, y + 1.34, q - 0.02, q + 0.02, STEEL, 'flrk');
      bx(b, 'metalPaint', x - h - 0.03, x + h + 0.03, y + 1.34, y + 1.4, 0.1, 0.77, 0xc8301c, 'flrtb');
      bx(b, 'lampGlow', x - h + 0.1, x + h - 0.1, y + 1.31, y + 1.34, 0.4, 0.46, 0xffd9a0, 'fkb');
      const n = Math.floor((h * 2 - 0.2) / 0.12);
      for (let r = 0; r < 3; r++) for (let j = 0; j < 3 - r; j++) for (let i = 0; i < n - r; i++) b.sphere('metalPaint', x + (i - (n - r - 1) / 2) * 0.12, y + 0.88 + r * 0.09, 0.32 + r * 0.06 + j * 0.12, 0.062, 0.058, 0.062, 5, { color: (i + j + r) % 3 ? 0xd9922e : 0xe8ae4a });
      return 1.35;
    }
    case 'drinks': {
      // Beer by the crate at one end, water by the jug at the other, and room to argue in between.
      const e = Math.max(0.65, w / 2);
      const pile = (px: number, n: number) => { for (let i = 0; i < n; i++) beer(k, px + (i % 2 ? 0.02 : -0.01), y + i * 0.235, z - 0.1, i % 2 ? 0xd7241a : 0xffb81c, i === n - 1); };
      pile(x - e + 0.25, 4);
      if (w > 1.6) pile(x - e + 0.8, 2);
      const n = w > 1.6 ? 3 : 2;
      for (let r = 0; r < 2; r++) for (let i = 0; i < n - r; i++) jug(k, x + e - 0.14 - (i + r / 2) * 0.31, y + r * 0.49, z);
      return 1.15;
    }
    case 'bike':
      bike(k, x, y, 0.35, rng.pick(PLASTIC));
      return 0.9;
    default:
      return 0;
  }
}

/** Counter closing an open front: panelled base, light top, a few things on it. */
export function counter(k: Kit, rng: Rng, x0: number, x1: number, y: number, z0: number, z1: number, color: number) {
  bx(k.base, 'tileWall', x0, x1, y - 0.3, y + 0.92, z0, z1, color, 'fkt');
  bx(k.det, 'plaster', x0 - 0.03, x1 + 0.03, y + 0.92, y + 0.98, z0 - 0.03, z1 + 0.05, 0xf4efe2, 'ft');
  const x = rng.range(x0 + 0.3, x1 - 0.3), r = rng.next();
  {
    if (r < 0.35) k.det.cyl('metalPaint', x, y + 0.98, (z0 + z1) / 2, 0.09, 0.11, 0.24, 6, { color: rng.pick(PLASTIC) });
    else if (r < 0.6) bx(k.det, 'metalPaint', x - 0.2, x + 0.2, y + 0.98, y + 1.28, z0 + 0.1, z1 - 0.06, 0xd6e9ee, 'flrt');
    else if (r < 0.75) k.det.sphere('metalPaint', x, y + 1.06, (z0 + z1) / 2, 0.16, 0.1, 0.14, 5, { color: rng.pick(FRUIT)[0] });
  }
  face(k.det, 'plaster', x0 + 0.14, x1 - 0.14, y + 0.14, y + 0.76, z1 + 0.02, shade(color, 0.12));
}
