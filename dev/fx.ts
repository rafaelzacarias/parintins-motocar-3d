/**
 * FX bench. Set up a scene with window.__fx.<name>(), then draw it with __view().
 *   grid() / row(0..3) / solo(kind, seconds) particles at mid-life · markers() every icon · street() a goal in town · curve() a race gate on a bend · skids() · fireworks() · icons() the atlas
 *   hdr() redraws the current view through the game's pipeline (HDR target, bloom, AgX); __view() alone is plain ACES.
 */
import '@fontsource/bungee';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { FxKind, FxOpts, MarkerSpec } from '../src/core/contracts';
import { hash } from '../src/core/rng';
import { createFx } from '../src/fx';
import { ICONS, createIconAtlas } from '../src/fx/icons';
import { Batcher } from '../src/gfx/batcher';
import type { Layout } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';
import { harness } from './harness';

/** Level ground around the cathedral: a clean stage that matches terrainHeight. */
const PAD = { x: 0, z: 142, y: 9.6 };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const CELLS: { kind: FxKind; at: number; every?: number; opts?: FxOpts; lift?: number }[] = [
  { kind: 'dust', at: 1.3, every: 1, opts: { dir: V(-1, 0.4, 0.2), n: 1 } },
  { kind: 'smoke', at: 2, every: 2, lift: 0.8 },
  { kind: 'exhaust', at: 0.8, every: 1, lift: 0.4, opts: { dir: V(-1, 0.25, 0) } },
  { kind: 'sparks', at: 0.2, opts: { dir: V(0.6, 0.8, 0.2), n: 26 }, lift: 0.3 },
  { kind: 'splash', at: 0.24 },
  { kind: 'spray', at: 0.7, every: 1, opts: { dir: V(-1, 0.9, 0) } },
  { kind: 'mud', at: 0.36, opts: { n: 22, dir: V(-0.5, 1, 0) } },
  { kind: 'leaves', at: 0.75, opts: { n: 18 }, lift: 0.4 },
  { kind: 'confetti', at: 0.95, lift: 0.6 },
  { kind: 'boost', at: 0.6, every: 1, lift: 0.6, opts: { dir: V(-1, 0.05, 0.1) } },
  { kind: 'gasleak', at: 0.8, every: 1, lift: 0.6, opts: { dir: V(-0.8, 0.5, 0.2) } },
  { kind: 'explosion', at: 0.2 },
  { kind: 'hearts', at: 0.7, lift: 0.8 },
  { kind: 'coins', at: 0.5, lift: 0.4 },
  { kind: 'stars', at: 0.45, lift: 1 },
  { kind: 'feathers', at: 1, lift: 1, opts: { n: 10 } },
  { kind: 'acai', at: 0.32, lift: 0.3, opts: { n: 30 } },
  { kind: 'ice', at: 0.32, lift: 0.3, opts: { n: 26 } },
  { kind: 'debris', at: 0.34, lift: 0.3, opts: { n: 20 } },
];
const COLS = 5;
const cellPos = (i: number, gap = 7.5) => V(PAD.x + ((i % COLS) - 2) * gap, PAD.y, PAD.z + (Math.floor(i / COLS) - 1.5) * gap);

function padMesh(): THREE.Mesh {
  const S = 1024, W = 72;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#5f5e60';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 26000; i++) {
    const v = 70 + hash(i, 1) * 70;
    g.fillStyle = `rgba(${v},${v},${v * 1.02},.35)`;
    g.fillRect(hash(i, 2) * S, hash(i, 3) * S, 1 + hash(i, 4) * 2.4, 1 + hash(i, 5) * 2.4);
  }
  g.fillStyle = '#d8d2c4';
  g.font = '600 15px sans-serif';
  g.textAlign = 'center';
  CELLS.forEach((cell, i) => {
    const p = cellPos(i);
    g.fillText(cell.kind, ((p.x - PAD.x) / W + 0.5) * S, ((p.z - PAD.z + 2.2) / W + 0.5) * S);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, W), new THREE.MeshStandardMaterial({ map: t }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(PAD.x, PAD.y, PAD.z);
  m.receiveShadow = true;
  return m;
}

/** A patch of the real city: ground by zone and plain houses, enough to judge draping and occlusion. */
function cityPatch(L: Layout, cx: number, cz: number, size: number): THREE.Group {
  const n = Math.round(size / 1.2);
  const geo = new THREE.PlaneGeometry(size, size, n, n);
  geo.rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position') as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const tint: Record<string, number> = { asphalt: 0x56565a, dirt: 0xa5623a, concrete: 0xb3aca0, grass: 0x5d7f33, sand: 0xd8c093 };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + cx, z = p.getZ(i) + cz;
    const h = L.groundAt(x, z);
    p.setXYZ(i, x, h.y, z);
    c.setHex(tint[h.surface] ?? 0x888888).multiplyScalar(0.88 + 0.24 * hash(x, z));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true }));
  ground.receiveShadow = true;
  g.add(ground);
  const b = new Batcher();
  const paint = [0xe8b04a, 0xd9705a, 0x7fb6a8, 0xf0e2c0, 0x6f9fd0, 0xc9d08a];
  for (const l of L.lots) {
    if (Math.abs(l.x - cx) > size / 2 - 6 || Math.abs(l.z - cz) > size / 2 - 6 || l.kind === 'vacant') continue;
    const h = l.kind === 'sobrado' ? 6.4 : 3.6;
    b.at(l.x, terrainHeight(l.x, l.z), l.z, l.heading).box('plaster', 0, 0, -l.depth / 2, l.width * 0.94, h, l.depth, { color: paint[l.id % paint.length] });
    b.gable('roofTile', 0, h, -l.depth / 2, l.width, 1.4, l.depth + 0.6, { end: 'plaster', endColor: paint[l.id % paint.length] });
  }
  g.add(b.build());
  return g;
}

/** Vehicle-sized stand-in. */
function proxy(): THREE.Group {
  const g = new THREE.Group();
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  };
  add(1.3, 0.5, 1.7, 0, 0.75, -0.5, 0xd7141a);
  add(0.4, 0.5, 1.1, 0, 0.75, 0.9, 0x2a2a2e);
  add(0.42, 0.75, 0.34, 0, 1.35, 0.55, 0xffc21c);
  add(0.3, 0.3, 0.3, 0, 1.88, 0.6, 0xfff6e6);
  for (const [x, z] of [[-0.62, -0.6], [0.62, -0.6], [0, 1.35]]) add(0.14, 0.6, 0.6, x, 0.3, z, 0x161618);
  return g;
}

harness((h) => {
  const t0 = performance.now();
  const fx = createFx(h.ctx.quality);
  const buildMs = Math.round(performance.now() - t0);
  const w = window as unknown as Record<string, unknown>;
  const advance = (s: number) => (w.__advance as (s: number) => void)(s);
  const car = proxy();
  const pad = padMesh();
  const icons = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }));
  const patches = new Map<string, THREE.Group>();
  h.scene.add(pad, car, icons);
  icons.visible = car.visible = false;
  let composer: EffectComposer | null = null;
  let director: ((time: number) => void) | null = null;
  h.onTick((c) => director?.(c.time));
  h.scene.add(fx.group);
  h.onTick((c) => fx.update(c));

  const reset = (stage: 'pad' | 'street' | 'curve' | 'none', eye?: THREE.Vector3) => {
    fx.clear();
    director = null;
    pad.visible = stage === 'pad';
    car.visible = icons.visible = false;
    for (const g of patches.values()) g.visible = false;
    if (stage === 'street' || stage === 'curve') {
      if (!patches.has(stage)) {
        const g = stage === 'street' ? cityPatch(h.layout, 60, 268, 150) : cityPatch(h.layout, 175, 628, 150);
        patches.set(stage, g);
        h.scene.add(g);
      }
      patches.get(stage)!.visible = true;
    }
    h.camera.position.copy(eye ?? V(PAD.x, PAD.y + 8, PAD.z + 20));
    advance(1 / 30);
  };

  /** Plays the chosen kinds so that all of them reach mid-life together. */
  const play = (cells: typeof CELLS, place: (i: number) => THREE.Vector3) => {
    const end = h.ctx.time + 2.2;
    const fired = new Set<number>();
    let frame = 0;
    director = (time) => {
      frame++;
      cells.forEach((c, i) => {
        if (time < end - c.at || (c.every ? frame % c.every !== 0 : fired.has(i))) return;
        fired.add(i);
        fx.emit(c.kind, place(i).add(V(0, c.lift ?? 0, 0)), c.opts);
      });
    };
    advance(2.2);
  };

  /** City route from A to B: ground-level points every few metres. */
  const cityRoute = (ax: number, az: number, bx: number, bz: number) => {
    const pts: THREE.Vector3[] = [];
    const r = h.layout.route(ax, az, bx, bz).points;
    for (let i = 1; i < r.length; i++) {
      const len = Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z), n = Math.max(1, Math.round(len / 7));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const x = r[i - 1].x + ((r[i].x - r[i - 1].x) * k) / n, z = r[i - 1].z + ((r[i].z - r[i - 1].z) * k) / n;
        pts.push(V(x, terrainHeight(x, z), z));
      }
    }
    return pts;
  };
  const drive = (x: number, z: number, heading: number) => {
    car.visible = true;
    car.position.set(x, terrainHeight(x, z), z);
    car.rotation.y = heading;
  };

  const bench = {
    grid: () => {
      reset('pad');
      play(CELLS, (i) => cellPos(i));
    },
    row: (r: number) => {
      reset('pad', V(PAD.x, PAD.y + 3, PAD.z + 9));
      play(CELLS.filter((c) => c.kind !== 'explosion').slice(r * COLS, (r + 1) * COLS), (i) => V(PAD.x + (i - 2) * 3.3, PAD.y, PAD.z));
    },
    solo: (kind: FxKind, at?: number, opts?: FxOpts) => {
      reset('pad', V(PAD.x, PAD.y + 2, PAD.z + 8));
      const c = CELLS.find((q) => q.kind === kind)!;
      play([{ ...c, at: at ?? c.at, opts: { ...c.opts, ...opts } }], () => V(PAD.x, PAD.y, PAD.z));
    },
    markers: () => {
      reset('pad');
      const colors = [0xff7a1c, 0x2bb3e0, 0xffc21c, 0x8a3fb0, 0x35b56a, 0xe0523a, 0xf0a020, 0xc98a4a, 0xff3b3b, 0x3f7cff, 0x7a8794, 0x2fae4e, 0x19c3a6, 0xd7141a, 0xffc21c, 0x4fb8f0, 0xe0181c, 0xa6d13a, 0xffb02e, 0xff9e6b, 0xff9e6b, 0xff9e6b, 0xff9e6b, 0x4f9dff, 0x4f9dff];
      ICONS.forEach((icon, i) => {
        const x = PAD.x + ((i % 6) - 2.5) * 8.4, z = PAD.z - 10 + Math.floor(i / 6) * 11;
        const m: MarkerSpec = { x, y: PAD.y, z, radius: icon === 'flag' ? 4 : 2.8, color: colors[i], icon, beam: icon === 'gas' || icon === 'star', progress: icon === 'gas' ? 0.65 : icon === 'move' ? 0.3 : 0 };
        fx.setMarker(icon, m);
      });
      h.ctx.player.set(PAD.x, PAD.y, PAD.z + 22);
      advance(1.2);
    },
    street: () => {
      reset('street');
      const r = cityRoute(4, 236, 88, 330);
      drive(4.2, 243, 0);
      const end = r[r.length - 1];
      fx.setMarker('goal', { x: end.x, y: end.y, z: end.z, radius: 3.6, color: 0xffc21c, icon: 'drop', beam: true });
      h.ctx.player.copy(car.position);
      advance(1);
    },
    curve: () => {
      reset('curve');
      const r = cityRoute(88, 560, 330, 694);
      const a = r[8], b = r[9];
      drive(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z));
      const g = r[20];
      fx.setMarker('gate', { x: g.x, y: g.y, z: g.z, radius: 4, color: 0xff3b3b, icon: 'flag', heading: Math.atan2(r[21].x - g.x, r[21].z - g.z) });
      h.ctx.player.copy(car.position);
      advance(1);
    },
    /** Chase camera behind the stand-in vehicle. */
    chase: (q: object) => {
      const a = car.rotation.y, p = car.position;
      (w.__view as (p: number[], l: number[], q: object) => unknown)(
        [p.x - Math.sin(a) * 7.5, p.y + 2.9, p.z - Math.cos(a) * 7.5], [p.x + Math.sin(a) * 7, p.y + 0.7, p.z + Math.cos(a) * 7], { fov: 62, ...q });
    },
    skids: () => {
      reset('pad');
      const up = V(0, 1, 0), p = V(0, 0, 0);
      let t = 0;
      director = () => {
        t += 1 / 30;
        const z = PAD.z + 14 - t * 11, x = PAD.x - 5 + 4 * Math.sin(t * 1.9), slope = Math.atan2(4 * 1.9 * Math.cos(t * 1.9), -11);
        const on = t > 0.2 && t < 2.7 ? Math.min(1, (t - 0.2) * 2) : 0;
        for (const [slot, off] of [[0, -0.62], [1, 0.62]]) fx.skid(slot, p.set(x + Math.cos(slope) * off, PAD.y, z - Math.sin(slope) * off), up, 0.17, on * 0.95);
        // Locked brakes, then a doughnut.
        if (t < 1.3) for (const s of [2, 3, 4]) fx.skid(s, p.set(PAD.x + 2.4 + (s - 3) * 0.62, PAD.y, PAD.z + 13 - t * 14 * (1 - t * 0.35)), up, 0.15, Math.min(1, t * 1.4));
        const a = t * 4.2;
        fx.skid(5, p.set(PAD.x + 8 + Math.cos(a) * 3, PAD.y, PAD.z + 4 + Math.sin(a) * 3), up, 0.17, t < 2.6 ? 0.8 : 0);
        fx.skid(6, p.set(PAD.x + 8 + Math.cos(a) * 1.9, PAD.y, PAD.z + 4 + Math.sin(a) * 1.9), up, 0.17, t < 2.6 ? 0.6 : 0);
      };
      advance(3);
    },
    fireworks: (seconds = 1.9) => {
      reset('pad', V(PAD.x, PAD.y + 3, PAD.z + 28));
      const show: [number, number, number, number, number][] = [
        [-46, 52, -70, 0xd7141a, 0], [2, 62, -84, 0x0f4fc4, 0.1], [46, 50, -72, 0xffc21c, 0.05], [-22, 84, -100, 0xff5aa8, 0.35], [27, 88, -104, 0x2fdc6a, 0.25], [-4, 30, -96, 0xd7141a, 0.75],
      ];
      let t = 0;
      const sent = new Set<number>();
      director = () => {
        t += 1 / 30;
        show.forEach(([x, y, z, color, at], i) => {
          if (t < at || sent.has(i)) return;
          sent.add(i);
          fx.firework(V(PAD.x + x, PAD.y + y, PAD.z + z), color, 1.25);
        });
      };
      advance(seconds);
    },
    icons: () => {
      reset('none');
      const t = performance.now();
      const a = createIconAtlas(192);
      const ms = Math.round(performance.now() - t);
      (icons.material as THREE.MeshBasicMaterial).map = a.texture;
      icons.scale.set(a.cols, a.rows, 1);
      icons.position.set(0, 500, 0);
      icons.visible = true;
      return ms;
    },
    hdr: () => {
      const r = h.renderer, { toneMapping, autoClear } = r;
      if (!composer) {
        composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType });
        composer.addPass(new RenderPass(h.scene, h.camera));
        composer.addPass(new EffectPass(h.camera, new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.05, luminanceSmoothing: 0.25, intensity: 0.9, radius: 0.72 }), new ToneMappingEffect({ mode: ToneMappingMode.AGX })));
      }
      r.toneMapping = THREE.NoToneMapping;
      composer.render(1 / 60);
      Object.assign(r, { toneMapping, autoClear });
    },
    buildMs,
    fx,
  };
  w.__fx = bench;
}, { sky: 0x9cc7e8 });
