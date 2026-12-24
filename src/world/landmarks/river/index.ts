/** Riverfront landmarks: cathedral and its praça, municipal market, port with its riverboats, and the Francesa stilt village. */
import * as THREE from 'three';
import type { FrameCtx, Quality, WorldModule } from '../../../core/contracts';
import { CURB_H, type Layout } from '../../layout';
import { bankZ, WATER_Y } from '../../terrain';
import { barge, canoe, deckLights, RECREIOS, recreio, voadeira } from './boats';
import { buildCathedral } from './cathedral';
import { Fleet, type Mooring } from './fleet';
import { buildFrancesa } from './francesa';
import { NightLights } from './lights';
import { buildMarket } from './market';
import { buildPlaza } from './plaza';
import { boardingPlank, buildPort, DOCK, mooringRope } from './port';
import { Signs } from './signs';
import { Site } from './site';

/** The promenade paving ends this far beyond the edge of the plateau. */
const QUAY = 1.2;

export function createRiverLandmarks(layout: Layout, quality: Quality): WorldModule & { bell: THREE.Vector3; boats: Required<Mooring>[] } {
  const group = new THREE.Group();
  group.name = 'river-landmarks';
  const night = new NightLights(quality);
  const signs = new Signs(quality, night);
  const colliders: WorldModule['colliders'] = [];
  const updates: ((c: FrameCtx) => void)[] = [];
  const near = quality === 'low' ? 110 : quality === 'medium' ? 150 : 185;
  /** Fine groups are only worth drawing close to their landmark. */
  const details: { g: THREE.Object3D; x: number; z: number; r: number }[] = [];

  const place = (s: Site, x: number, z: number, floodlit = false) => {
    const { group: g, fine } = s.build(night, floodlit);
    group.add(g);
    details.push({ g: fine, x, z, r: near });
    colliders.push(...s.colliders);
  };

  // ---- cathedral
  let bell: THREE.Vector3;
  {
    const block = layout.blocks.find((b) => b.placeId === 'catedral')!;
    const y = layout.place('catedral').y + CURB_H + 0.02;
    night.setFlood(y);
    const s = new Site(signs).at(0, y, 0);
    const parts = buildCathedral(s);
    bell = parts.bell;
    const water = buildPlaza(s, block, night);
    group.add(parts.group, water);
    updates.push(parts.update);
    details.push({ g: water, x: 0, z: 166, r: near });
    place(s, 0, 150, true);
  }

  // ---- market
  {
    const p = layout.place('mercado');
    const s = new Site(signs).at(p.x, p.y + CURB_H, 0);
    buildMarket(s, (x) => bankZ(p.x + x) - QUAY);
    place(s, p.x, p.z);
  }

  // ---- everything afloat
  const fleet = new Fleet();
  for (const r of RECREIOS) fleet.define(r.name, (b) => recreio(b, signs, r));
  fleet.define('barge', (b) => barge(b, signs));
  for (let i = 0; i < 6; i++) fleet.define(`canoe${i}`, (b) => canoe(b, 40 + i * 7));
  fleet.define('voadeira0', (b) => voadeira(b, null, 0x1f6fd0));
  fleet.define('voadeira1', (b) => voadeira(b, 0xd7141a, 0xd7141a));

  // ---- port
  {
    const p = layout.place('porto');
    const base = p.y + CURB_H;
    const s = new Site(signs).at(p.x, base, 0);
    const frame = { edge: (x: number) => bankZ(p.x + x) - QUAY, water: WATER_Y - base };
    buildPort(s, frame);
    // Riverboats nose to tail along the outer side of the dock.
    const berth = [['rainha', -40.4, -1], ['estrela', -10.4, -1], ['comandante', 17.2, 1], ['boiuna', 42.4, -1]] as const;
    // Deck lights of a moored boat: halos on every bulb, a few of them actually light the decks.
    const lightUp = (name: string, x: number, z: number, heading: number) => {
      const c = Math.cos(heading), k = Math.sin(heading);
      deckLights(RECREIOS.find((r) => r.name === name)!).forEach(([lx, ly, lz], i) => {
        const px = x + lx * c + lz * k, pz = z - lx * k + lz * c;
        s.halo(px, frame.water + ly, pz, 0.9, 0xffc07a);
        if (i % 7 === 3) s.lamp(px, frame.water + ly - 0.5, pz, 9.5, 0xffb868, 1.15);
      });
    };
    for (const [name, x, dir] of berth) {
      const { L, B } = RECREIOS.find((r) => r.name === name)!;
      const z = DOCK.z0 - 0.5 - B / 2;
      lightUp(name, x, z, (dir * Math.PI) / 2);
      fleet.add(name, { x: p.x + x, z, heading: (dir * Math.PI) / 2, heave: 0.05, roll: 0.009 });
      s.solid(x, frame.water - 0.5, z, L * 0.94, 7, B, { surface: 'wood', tag: 'boat' });
      boardingPlank(s, frame, x + dir * -1.5);
      for (const k of [-0.42, 0.42]) mooringRope(s.fine, [x + L * k * 0.8, frame.water + DOCK.top + 0.45, DOCK.z0 + 0.62], [x + L * k, frame.water + (k * dir > 0 ? 2.5 : 1.45), z + B * (k * dir > 0 ? 0.2 : 0.42)]);
    }
    fleet.add('andira', { x: p.x - 61.2, z: -64, heading: 0, heave: 0.05, roll: 0.01 });
    lightUp('andira', -61.2, -64, 0);
    s.solid(-61.2, frame.water - 0.5, -64, 5.8, 7, 23, { surface: 'wood', tag: 'boat' });
    fleet.add('barge', { x: p.x + 76, z: -58, heading: Math.PI / 2, heave: 0.025, roll: 0.004 });
    s.solid(76, frame.water - 0.6, -58, 27, 7, 9, { surface: 'metal', tag: 'boat' });
    // Small craft on the sheltered side.
    const small = [['voadeira1', -50, 0.08], ['voadeira0', -42.5, -0.06], ['canoe0', -35, 0.1], ['canoe1', -28, -0.12], ['canoe2', -20.5, 0.05], ['canoe3', 12, -0.08], ['voadeira1', 20, 0.05], ['canoe4', 28, 0.1], ['canoe5', 35.5, -0.1], ['voadeira0', 45, 0.04]] as const;
    for (const [m, x, a] of small) fleet.add(m, { x: p.x + x, z: DOCK.z1 + 1.5 + Math.abs(a) * 3, heading: Math.PI / 2 + a, heave: 0.07, roll: 0.035, range: 260 });
    place(s, p.x, -30);
  }

  // ---- Francesa
  {
    const s = new Site(signs).at(0, 0, 0);
    buildFrancesa(s, fleet);
    place(s, 497, 145);
  }

  // Two recreios ply the main channel for ever.
  const lane = { x0: -430, x1: 470, z: -128, r: 52, speed: 4.6 };
  const boats = [
    fleet.add('andira', { x: 0, z: -128, heading: 0, heave: 0.08, roll: 0.014 }, { ...lane, offset: 330 }),
    fleet.add('estrela', { x: 0, z: -232, heading: 0, heave: 0.08, roll: 0.014 }, { ...lane, offset: 1510 }),
  ];
  // Canoes at the market raft.
  const quayX = layout.place('mercado').x + 11.2;
  for (const [m, dx, dz, a] of [['canoe2', -5.6, -27.6, 0.2], ['canoe5', 6, -26.4, -0.3], ['canoe1', 0.4, -30.6, 1.5], ['voadeira0', -3.8, -33, 1.7]] as const)
    fleet.add(m, { x: quayX + dx, z: dz, heading: a, heave: 0.07, roll: 0.035, range: 260 });
  const halos = night.buildHalos();
  group.add(fleet.build(signs, night), halos);
  updates.push((c) => fleet.update(c));

  return {
    group, bell, boats,
    colliders,
    update(ctx) {
      const { x, z } = ctx.camera.position;
      for (const d of details) d.g.visible = Math.hypot(x - d.x, z - d.z) < d.r;
      halos.visible = ctx.night > 0.02;
      night.update(ctx.camera.position);
      for (const u of updates) u(ctx);
    },
  };
}
