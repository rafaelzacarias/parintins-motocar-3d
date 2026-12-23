/** Hero landmarks of the festival: the Bumbódromo arena, the two currais and the float warehouses. */
import * as THREE from 'three';
import type { ColliderSpec, CrowdPoint, FrameCtx, Quality, Team, WorldModule } from '../../core/contracts';
import { clamp, damp, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import { Batcher } from '../../gfx/batcher';
import { GLARE } from '../../gfx/ink';
import { CURB_H, type Layout } from '../layout';
import { buildBowl, type Parts, pickCrowd, seatGeometry } from './bowl';
import { buildCurral, curralLights, curralUpdate, type Turnout } from './currais';
import { buildGalpao, galpaoLights } from './galpoes';
import { buildGate } from './gate';
import { beams, floorGobos, pyro, stripMaterial } from './fx';
import { Sculpt } from './kit';
import { LightRig } from './lit';
import { floorMaterial, signMaterial, videoMaterial } from './mats';
import { floorArt } from './art';
import { floorOutline, type Side, Solids } from './plan';
import { buildPlaza } from './plaza';
import { castsShadow, closeSite, openSite, siteColliders } from './site';
import { buildStage } from './stage';

export interface ArenaModule extends WorldModule {
  crowd: CrowdPoint[];
  /** Centre of the arena floor, where the ox is delivered. */
  finish: { x: number; y: number; z: number; heading: number };
  gate: { x: number; z: number };
  stage: THREE.Vector3;
  /** Drives the festival spectacle: 0 idle, 1 everything at once. */
  setShow(level: number): void;
}

const CROWD: Record<Quality, number> = { low: 5000, medium: 6000, high: 7000, ultra: 8000 };

export function createArena(layout: Layout, quality: Quality): ArenaModule {
  const place = layout.place('bumbodromo');
  const ox = place.x, oy = place.y + CURB_H, oz = place.z;
  const root = new THREE.Group();
  root.name = 'bumbodromo';
  root.position.set(ox, oy, oz);

  const rig = new LightRig();
  const p: Parts = { b: new Batcher(0), art: new Sculpt(), leaf: new Sculpt(), led: new Sculpt(), sign: new Sculpt(), screen: new Sculpt(), solids: new Solids(), beams: [], rng: new Rng(layout.seed + 495) };
  const seats = buildBowl(p);
  const head = buildGate(p);
  const stage = buildStage(p, rig);
  const block = layout.blocks.find((k) => k.placeId === place.id)!;
  buildPlaza(p, block.inner.map(([x, z]) => [x - ox, z - oz]));

  const outline = floorOutline(0.36);
  const floorB = new Batcher(0);
  floorB.poly('concrete', outline, 0);
  const floor = floorB.build({ cast: false });
  (floor.children[0] as THREE.Mesh).material = floorMaterial(rig, floorArt(outline), ox, oz);
  root.add(floor);

  root.add(rig.adopt(p.b.build({ cast: castsShadow })));
  const art = p.art.mesh(rig.sculpt(), false);
  const sign = p.sign.mesh(signMaterial(rig), false);
  const led = p.led.mesh(stripMaterial(rig), false);
  const screen = p.screen.mesh(videoMaterial(rig), false);
  root.add(art, p.leaf.mesh(rig.sculpt()), head.mesh(rig.sculpt()), sign, led, screen);
  // Interior that the street never sees: dropped when the camera is far away.
  const seating = new THREE.Group();
  const scenery = new THREE.Group();
  scenery.add(stage.set.mesh(rig.sculpt(), false), ...stage.floats.map((f) => f.root));
  root.add(seating, scenery);
  const actors: THREE.Mesh[] = [];
  scenery.traverse((o) => {
    if (o.castShadow) actors.push(o as THREE.Mesh);
  });

  const seatGeo = seatGeometry();
  const m4 = new THREE.Matrix4();
  const color = new THREE.Color();
  for (const side of [-1, 1] as Side[]) {
    const list = seats[side];
    const mesh = new THREE.InstancedMesh(seatGeo, rig.mat('plastic'), list.length);
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, m4.makeRotationY(s.heading).setPosition(s.x, s.y, s.z));
      mesh.setColorAt(i, color.set(s.color));
    });
    mesh.receiveShadow = true;
    seating.add(mesh);
  }

  const show = { uBeam: { value: 0 } };
  const beamMesh = beams(p.beams.map((b) => ({ ...b, p: [b.p[0] + ox, b.p[1] + oy, b.p[2] + oz] as [number, number, number] })), rig, show);
  const gobos = floorGobos(outline, rig, show);
  gobos.position.y = 0.015;
  root.add(gobos);
  // These two work in world coordinates.
  const sparks = pyro(stage.jets.map((j) => ({ ...j, p: [j.p[0] + ox, j.p[1] + oy, j.p[2] + oz] as [number, number, number] })), rig);
  const sky = new THREE.Group();
  sky.add(root, beamMesh, sparks);

  rig.light(0, ox - 14, oy + 27, oz - 9, 70, 0xff3a2a, 0.66);
  rig.light(1, ox + 14, oy + 27, oz - 9, 70, 0x3474ff, 0.78);
  rig.light(2, ox, oy + 40, oz - 4, 92, 0xfff0d8, 0.42);
  rig.light(3, ox, oy + 16, oz + 12, 56, 0xffe2c4, 0.74);
  rig.light(4, ox - 15, oy + 8, oz - 94, 66, 0xffd9c8, 1.2);
  rig.light(5, ox + 15, oy + 8, oz - 94, 66, 0xa8c8ff, 1.3);
  rig.light(6, ox - 106, oy + 10, oz, 88, 0xff6a50, 0.8);
  rig.light(7, ox + 106, oy + 10, oz, 88, 0x5a90ff, 1.0);

  const crowd = pickCrowd(seats, CROWD[quality]).map((c) => ({ ...c, x: c.x + ox, y: c.y + oy, z: c.z + oz }));

  let wanted = 0;
  let level = 0;
  let beat = 0;
  return {
    group: sky,
    colliders: p.solids.finish(ox, oy, oz),
    crowd,
    finish: { x: ox, y: oy, z: oz - 4, heading: 0 },
    gate: { x: ox, z: oz - 62 },
    stage: new THREE.Vector3(ox, oy + 1.6, oz + 38),
    setShow(v) {
      wanted = clamp(v);
    },
    update(ctx) {
      level = damp(level, Math.max(wanted, ctx.festival * 0.55), 6, ctx.dt);
      const u = rig.u;
      beat += ctx.dt * (0.35 + 0.95 * level);
      u.uBeat.value = beat;
      u.uShow.value = level;
      u.uGlow.value = 0.1 + 0.12 * level + ctx.night * (0.62 + 0.75 * level);
      u.uLOn.value = Math.max(ctx.night, 0.12 * level);
      show.uBeam.value = smoothstep(0.02, 0.9, level) * (0.12 + 0.88 * ctx.night);
      beamMesh.visible = gobos.visible = show.uBeam.value > 0.004;
      sparks.visible = level > 0.36;
      const cam = ctx.camera.position;
      const far = Math.hypot(cam.x - ox, cam.z - oz) * (cam.y > oy + 24 ? 0.4 : 1);
      seating.visible = far < 125;
      scenery.visible = far < 250;
      if (actors[0].castShadow !== far < 105) for (const m of actors) m.castShadow = far < 105;
      if (scenery.visible) for (const f of stage.floats) f.update(level, beat, ctx.dt);
      const pulse = 0.82 + 0.18 * Math.sin(beat * 6);
      rig.dim(0, (0.55 + 0.75 * level) * (1 - level * 0.35 * (1 - pulse)));
      rig.dim(1, (0.55 + 0.75 * level) * (1 - level * 0.35 * pulse));
      rig.dim(2, 0.7 + 0.35 * level);
      rig.dim(3, 0.5 + 0.7 * level * pulse);
    },
  };
}

/** People who come and go together. */
export interface Gathering {
  points: CrowdPoint[];
  /** Share of them that is there, 0..1. */
  density(c: FrameCtx): number;
  /** 0 calm .. 1 euphoric. */
  mood(c: FrameCtx): number;
}

/** Rehearsal grounds and float workshops of both sides. */
export function createCurrais(layout: Layout, quality: Quality): WorldModule & { gatherings: Gathering[] } {
  const group = new THREE.Group();
  group.name = 'currais';
  const colliders: ColliderSpec[] = [];
  const people: Turnout = { regulars: [], rehearsal: [] };
  const reach = { low: 80, medium: 110, high: 140, ultra: 200 }[quality];
  const updates: ((ctx: FrameCtx) => void)[] = [];
  let beat = 0;
  for (const team of ['garantido', 'caprichoso'] as Team[]) {
    const yard = openSite(layout, `curral_${team}`, 'calcadao', 0xf1ebdf);
    const { regulars, rehearsal } = buildCurral(yard, team);
    people.regulars.push(...regulars);
    people.rehearsal.push(...rehearsal);
    curralLights(yard, team);
    const shed = openSite(layout, `galpao_${team}`, 'concrete', 0xd9d1c4);
    const spark = buildGalpao(shed, team);
    galpaoLights(shed, team, spark);
    const weld = weldFlash(shed.root, spark);
    const at: [number, number, number] = [shed.ox + spark[0], shed.oy + spark[1], shed.oz + spark[2]];
    const sparks = pyro([{ p: at, color: 0xffb050, scale: 0.22 }], shed.rig);
    group.add(sparks);
    const seed = shed.ox;

    for (const s of [yard, shed]) {
      const near = closeSite(s);
      group.add(s.root);
      colliders.push(...siteColliders(s, s.root.name));
      updates.push((ctx) => {
        const d = Math.hypot(ctx.camera.position.x - s.ox, ctx.camera.position.z - s.oz);
        near.visible = d < reach;
        s.root.visible = d < reach * 3.4;
      });
    }
    updates.push((ctx) => {
      curralUpdate(yard.rig, ctx, beat);
      const u = shed.rig.u;
      u.uBeat.value = beat;
      u.uGlow.value = 0.1 + 0.55 * ctx.night;
      u.uLOn.value = Math.max(ctx.night, 0.3);
      // The welder works in bursts; between them only the lamps are on.
      const burst = Math.sin(ctx.time * 0.9 + seed) > -0.25;
      const arc = burst ? 0.35 + 0.65 * Math.abs(Math.sin(ctx.time * 53) * Math.sin(ctx.time * 31.7 + 1.3)) : 0;
      u.uShow.value = burst ? 0.9 : 0;
      for (let i = 0; i < 7; i++) shed.rig.dim(i, ctx.night);
      shed.rig.dim(7, arc * (0.5 + 0.5 * ctx.night));
      weld.visible = arc > 0.02;
      sparks.visible = weld.visible && shed.root.visible;
      weld.scale.setScalar(0.6 + arc * 0.7);
      weld.quaternion.copy(ctx.camera.quaternion);
    });
  }
  return {
    group, colliders,
    // A curral is never empty: the regulars stay day and night, rain or shine.
    gatherings: [
      { points: people.regulars, density: () => 1, mood: (c) => clamp(0.45 + c.night * 0.2 + c.festival * 0.3) },
      { points: people.rehearsal, density: (c) => clamp(c.night * 0.8 + c.festival * 0.4), mood: (c) => clamp(0.35 + c.festival * 0.5) },
    ],
    update(ctx) {
      beat += ctx.dt * (0.45 + 0.4 * ctx.festival);
      for (const f of updates) f(ctx);
    },
  };
}

/** Camera-facing glare of the welding arc. */
function weldFlash(root: THREE.Group, at: [number, number, number]): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, ...GLARE,
    vertexShader: 'varying vec2 q; void main() { q = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 q;
      void main() {
        float r = length(q) * 2.;
        float rays = pow(abs(cos(atan(q.y, q.x) * 3.)), 26.) * .5;
        float a = exp(-r * r * 60.) * 3. + (.22 + rays) * pow(max(0., 1. - r), 3.);
        gl_FragColor = vec4(vec3(.62, .86, 1.) * a, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.position.set(...at);
  m.renderOrder = 8;
  root.add(m);
  return m;
}
