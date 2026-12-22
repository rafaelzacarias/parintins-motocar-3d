/** Nature bench. ?mode=atlas shows the leaf atlas, ?mode=gallery lines the species up, default is the island itself. */
import * as THREE from 'three';
import { harness, type Harness } from './harness';
import { CELLS, paintAtlas } from '../src/world/nature/leafAtlas';
import { foliageMaterials, packTint } from '../src/world/nature/foliageMaterial';
import { PlantBatch } from '../src/world/nature/instancing';
import { canopyTrees, bushTrees, embauba, flamboyant, igapoTree, ipe, mangoTree, samaumas, type TreeBuilder } from '../src/world/nature/trees';
import { acaiPalm, coconutPalm, imperialPalm } from '../src/world/nature/palms';
import { banana, bigLeaf, fern, grassTuft, heliconia, lilyRaft, meadowTuft, shrub } from '../src/world/nature/understory';
import { canopyPatch, farGeometries } from '../src/world/nature/farTrees';
import { createTerrain } from '../src/world/nature/ground';
import { groundTextures } from '../src/world/nature/groundTextures';
import { createVegetation } from '../src/world/nature/vegetation';
import { terrainHeight } from '../src/world/terrain';
import { Animals } from '../src/world/nature/animals';
import { Birds } from '../src/world/nature/birds';
import { Botos } from '../src/world/nature/botos';
import { createButterflies, createFireflies } from '../src/world/nature/insects';
import { Batcher } from '../src/gfx/batcher';
import { lotCorners, type Layout } from '../src/world/layout';

const mode = new URLSearchParams(location.search).get('mode') ?? 'world';
const w = window as unknown as Record<string, unknown>;

const COLORS = [0xe8b04a, 0xd9734e, 0x6fb7a8, 0xf2e3c6, 0x7fa9d6, 0xe69aa6, 0xb7cf7a];

/** Stand-ins for what other modules build: roads, blocks, houses and water. */
function standIns(layout: Layout): THREE.Group {
  const out = new THREE.Group();
  const b = new Batcher();
  for (const e of layout.edges) {
    if (e.surface === 'wood') continue;
    const name = e.surface === 'dirt' ? 'dirt' : 'asphalt';
    for (let i = 1; i < e.pts.length; i++) {
      const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i];
      const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 3));
      const nx = (-(bz - az) / l) * (e.width / 2), nz = ((bx - ax) / l) * (e.width / 2);
      for (let k = 0; k < n; k++) {
        const p = [k / n, (k + 1) / n].map((t) => [ax + (bx - ax) * t, az + (bz - az) * t]);
        const v = (q: number[], s: number): [number, number, number] => [q[0] + nx * s, terrainHeight(q[0] + nx * s, q[1] + nz * s) + 0.01, q[1] + nz * s];
        b.at(p[0][0], 0, p[0][1]);
        b.setMatrix(new THREE.Matrix4());
        b.quad(name, v(p[0], 1), v(p[1], 1), v(p[1], 0), v(p[0], 0)).quad(name, v(p[0], 0), v(p[1], 0), v(p[1], -1), v(p[0], -1));
      }
    }
  }
  for (const k of layout.blocks) b.poly('sidewalk', k.curb, (x, z) => terrainHeight(x, z) + 0.14);
  for (const l of layout.lots) {
    if (l.kind === 'vacant') continue;
    const h = l.kind === 'sobrado' ? 6.6 : 3.4;
    const y = Math.min(...lotCorners(l).map(([x, z]) => terrainHeight(x, z)));
    b.at(l.x, y, l.z, l.heading).box('plaster', 0, 0, -l.depth / 2, l.width, h, l.depth, { color: COLORS[l.id % COLORS.length], top: 'roofTile' });
  }
  out.add(b.build());
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0x4a3a22, roughness: 0.16, metalness: 0 }));
  water.rotation.x = -Math.PI / 2;
  water.receiveShadow = true;
  out.add(water);
  return out;
}

function gallery(h: Harness) {
  const mats = foliageMaterials(h.ctx.quality);
  const lod = Number(h.params.get('lod') ?? 0) as 0 | 1;
  const stats: Record<string, number> = {};
  const put = (name: string, fn: TreeBuilder, x: number, z: number, tint = packTint(1, 1, 1), seeds = 3, gap = 9) => {
    for (let i = 0; i < seeds; i++) {
      const pb = fn(100 + i * 17, lod);
      stats[name] = pb.triangles;
      const b = new PlantBatch(pb.build(), 1, mats);
      b.add(x + i * gap, 0, z, 1, i * 1.3, tint, i * 0.37);
      b.commit();
      h.scene.add(b.mesh);
    }
  };
  put('mango', mangoTree, 0, 0, undefined, 3, 11);
  put('imperial', imperialPalm, 0, -14, undefined, 2, 8);
  put('coconut', coconutPalm, 16, -14, undefined, 2, 8);
  put('acai', acaiPalm, 32, -14, undefined, 2, 8);
  put('flamboyant', flamboyant, 34, 0, packTint(0.85, 0.09, 0.03), 2, 9);
  put('ipeY', ipe, 52, 0, packTint(1.05, 0.56, 0.03), 1);
  put('ipeP', ipe, 60, 0, packTint(0.86, 0.22, 0.5), 1);
  put('canopyA', canopyTrees[0], 0, -40, undefined, 1);
  put('canopyB', canopyTrees[1], 14, -40, packTint(1.2, 1.1, 0.75), 1);
  put('canopyC', canopyTrees[2], 28, -40, packTint(0.8, 0.95, 0.9), 1);
  put('embauba', embauba, 40, -40, undefined, 1);
  put('samauma', samaumas[0], 66, -52, undefined, 1);
  put('igapo', igapoTree, 52, -30, undefined, 1);
  bushTrees.forEach((f, i) => put(`bush${i}`, f, i * 7, 12, undefined, 1));
  put('banana', banana, 22, 12, undefined, 2, 5);
  put('heliconia', heliconia, 32, 12, undefined, 2, 3);
  put('fern', fern, 38, 12, undefined, 2, 2.4);
  put('bigLeaf', bigLeaf, 43, 12, undefined, 2, 3);
  put('shrub', shrub, 49, 12, undefined, 2, 2.6);
  put('grass', grassTuft, 54, 12, undefined, 3, 1);
  put('meadow', meadowTuft, 58, 12, undefined, 3, 1);
  put('lily', lilyRaft, 64, 12, undefined, 1);
  let i = 0;
  for (const [k, f] of Object.entries(farGeometries)) {
    const g = f();
    stats[`far-${k}`] = g.getIndex()!.count / 3;
    const b = new PlantBatch(g, 1, mats);
    b.add(i++ * 13, 0, 30, k === 'emergent' ? 12 : 5, 0.4, k === 'bloom' ? packTint(0.85, 0.09, 0.03) : packTint(1, 1, 1), 0.2, k === 'emergent' ? 32 : k === 'bush' ? 4 : 12);
    b.commit();
    h.scene.add(b.mesh);
  }
  const patch = canopyPatch(5);
  stats.patch = patch.getIndex()!.count / 3;
  const b = new PlantBatch(patch, 1, mats);
  b.add(90, 0, 20, 1, 0, packTint(1, 1, 1), 0.4);
  b.commit();
  h.scene.add(b.mesh);
  w.__stats = stats;
}

if (mode === 'atlas') {
  const cv = paintAtlas(2048);
  document.body.style.cssText = 'margin:0;background:#8a8f98';
  cv.style.cssText = `height:${innerHeight}px;display:block`;
  document.body.appendChild(cv);
  w.__zoom = (x: number, y: number, k: number) => {
    cv.style.cssText = `height:${innerHeight * k}px;display:block;position:absolute;left:${-x * innerHeight * k}px;top:${-y * innerHeight * k}px`;
  };
  /** Mean linear colour and coverage of every cell, to match silhouettes with full trees. */
  w.__mean = () => Object.fromEntries(Object.entries(CELLS).map(([name, [c, r, cw, ch]]) => {
    const u = 256;
    const d = cv.getContext('2d')!.getImageData(c * u, r * u, cw * u, ch * u).data;
    const sum = [0, 0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      for (let k = 0; k < 3; k++) sum[k] += (d[i + k] / 255) ** 2.2;
      sum[3]++;
    }
    return [name, [...sum.slice(0, 3).map((v) => +(v / sum[3]).toFixed(3)), +(sum[3] / (d.length / 4)).toFixed(2)]];
  }));
  w.__ready = true;
} else {
  harness((h) => {
    h.scene.fog = new THREE.FogExp2(0xb4cfdd, 0.0009);
    if (mode === 'gallery') return gallery(h);
    const time: Record<string, number> = {};
    const timed = <T>(name: string, fn: () => T): T => {
      const t = performance.now();
      const r = fn();
      time[name] = Math.round(performance.now() - t);
      return r;
    };
    h.scene.add(standIns(h.layout));
    timed('ground textures', groundTextures);
    h.add(timed('terrain', () => createTerrain(h.layout, h.ctx.quality)));
    h.add(timed('vegetation', () => createVegetation(h.layout, h.ctx.quality)));
    const animals = new Animals(h.layout, h.ctx.quality), birds = new Birds(h.layout, h.ctx.quality), botos = new Botos();
    h.scene.add(animals.group, birds.group, botos.group, createButterflies(h.layout, h.ctx.quality), createFireflies(h.layout, h.ctx.quality));
    for (const a of [animals, birds, botos]) h.onTick((c) => a.update(c));
    type P = { x: number; y: number; z: number; h?: number; heading?: number };
    const a = animals as unknown as { seats: P[]; dogs: P[]; flock: P[]; slothAt: P };
    const b = birds as unknown as { colonies: { birds: P[] }[] };
    /** Close-up of one animal: `ang` turns the camera around it, 0 looks it in the face. */
    w.__critter = (kind: string, i = 0, dist = 2, ang = 0.6, up = 0.5, extra: Record<string, number> = {}) => {
      const list = kind === 'sloth' ? [a.slothAt] : kind === 'seat' ? a.seats : kind === 'dog' ? a.dogs : kind === 'hen' ? a.flock : b.colonies[kind === 'urubu' ? 0 : 1].birds;
      const p = list[i];
      h.camera.position.set(p.x, p.y + 1, p.z);
      (w.__advance as (s: number) => void)(0.1);
      const t = (p.h ?? p.heading ?? 0) + ang;
      return (w.__view as (p: number[], l: number[], q: object) => unknown)([p.x + Math.sin(t) * dist, p.y + up, p.z + Math.cos(t) * dist], [p.x, p.y + up * 0.55, p.z], { shadow: 25, fov: 45, ...extra });
    };
    /** Draw calls and triangles of the vegetation alone, colour and shadow passes together. */
    w.__cost = () => {
      const keep = h.scene.children.map((c) => c.visible);
      for (const c of h.scene.children) if (!(c as THREE.Light).isLight && c.name !== 'vegetation') c.visible = false;
      h.renderer.render(h.scene, h.camera);
      const all = { ...h.renderer.info.render };
      h.renderer.shadowMap.autoUpdate = false;
      h.renderer.render(h.scene, h.camera);
      const color = { ...h.renderer.info.render };
      h.renderer.shadowMap.autoUpdate = true;
      h.scene.children.forEach((c, i) => (c.visible = keep[i]));
      return { calls: all.calls, tris: all.triangles, colorCalls: color.calls, colorTris: color.triangles };
    };
    /** Follows a flying animal: reads its instance matrix after a short run. */
    w.__chase = (name: string, i: number, dist: number, ang: number, up: number) => {
      (w.__advance as (s: number) => void)(0.4);
      const e = (h.scene.getObjectByName(name) as THREE.InstancedMesh).instanceMatrix.array.subarray(i * 16, i * 16 + 16);
      const t = Math.atan2(e[8], e[10]) + ang;
      return (w.__view as (p: number[], l: number[], q: object) => unknown)([e[12] + Math.sin(t) * dist, e[13] + up, e[14] + Math.cos(t) * dist], [e[12], e[13], e[14]], { night: 0, fov: 45 });
    };
    /** Runs until a dolphin is at the top of a full leap near the port. */
    w.__boto = () => {
      h.camera.position.set(-170, 3, -40);
      const pods = (botos as unknown as { pods: { mesh: THREE.Mesh; leap: THREE.Vector4 }[] }).pods;
      for (let k = 0; k < 4000; k++) {
        (w.__advance as (s: number) => void)(0.03);
        const p = pods.find((q) => q.mesh.visible && q.leap.y > 0.9 && Math.abs(q.leap.x) < 0.25);
        if (!p) continue;
        const { x, z } = p.mesh.position, t = p.mesh.rotation.y + 1.35;
        return (w.__view as (p: number[], l: number[], q: object) => unknown)([x + Math.sin(t) * 5, 1.5, z + Math.cos(t) * 5], [x, 0.55, z], { night: 0, fov: 45, shadow: 25 });
      }
    };
    w.__time = time;
    const y = (x: number, z: number, up: number) => terrainHeight(x, z) + up;
    type Shot = [number, number, number, number, number, number, Record<string, number>?];
    /** Camera x, z, height above ground, then target x, z, height above ground. */
    const presets: Record<string, Shot> = {
      road: [-128, 781.5, 2.4, -70, 770, 2.6],
      bend: [-487, 640, 2.2, -505, 706, 3],
      trail: [150, 688, 2, 190, 660, 2.5],
      lake: [318, 716, 2.2, 352, 790, 1],
      edge: [-60, 560, 46, -130, 760, 0, { shadow: 140 }],
      aerial: [40, 540, 120, -170, 800, 0, { shadow: 140 }],
      street: [-92, 296, 1.9, -87, 330, 3],
      avenue: [-3, 205, 2.4, 2, 262, 4],
      bank: [-330, -14, 3, -400, 0, 2],
      lagoon: [452, 236, 5, 520, 330, -2],
      night: [-128, 781.5, 1.9, -90, 774, 1.2, { night: 1, hour: 22 }],
      south: [-262, 610, 3, -262, 760, 8],
      verge: [-104, 776, 1.3, -96, 770, 0.6],
      market: [70, 24, 2.2, 92, -30, 14],
      mango: [0, 0, 0, 0, 0, 0],
    };
    const mango = h.layout.trees.filter((t) => t.kind === 'mango' && h.layout.groundAt(t.x, t.z).zone === 'sidewalk')[14];
    presets.mango = [mango.x + 7, mango.z + 6.5, 1.8, mango.x, mango.z, 3.1];
    w.__preset = (name: string, extra: Record<string, number> = {}) => {
      const [px, pz, pu, lx, lz, lu, o] = presets[name];
      return (w.__view as (p: number[], l: number[], q: object) => unknown)([px, Math.max(y(px, pz, pu), 0.8), pz], [lx, Math.max(y(lx, lz, lu), 0), lz], { night: 0, hour: 10, ...o, ...extra });
    };
    w.__info = () => {
      const by: Record<string, string> = {};
      h.scene.traverse((o) => {
        const m = o as THREE.Mesh<THREE.InstancedBufferGeometry>;
        if (m.isMesh && m.visible && m.geometry.isInstancedBufferGeometry) by[m.name] = `${m.geometry.instanceCount}x${m.geometry.getIndex()!.count / 3}`;
      });
      return by;
    };
  }, { ground: mode === 'gallery' });
}
