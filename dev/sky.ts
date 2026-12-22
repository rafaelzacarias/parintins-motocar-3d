/**
 * Bench for the sky, light, fog, water and rain, seen through the same post chain as the game.
 *
 *   window.__view([px,py,pz], [lx,ly,lz], { hour, storm, rain, fov, wind })
 *   window.__shot('golden')      -> one of PRESETS
 *   ?q=low|medium|high|ultra  ?tm=aces  ?pano=4096 (full-size cloud panorama on a software renderer)
 */
import { BlendFunction, BloomEffect, Effect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import '../src/gfx/fog';
import type { FrameCtx, Quality } from '../src/core/contracts';
import { hash } from '../src/core/rng';
import { G } from '../src/gfx/globals';
import { Atmosphere, createWater, Rain } from '../src/world/atmosphere';
import { bakeClouds } from '../src/world/atmosphere/clouds';
import { S } from '../src/world/atmosphere/state';
import { Layout } from '../src/world/layout';
import { terrainHeight } from '../src/world/terrain';

// Fail fast in the screenshot tool instead of running into its timeout.
addEventListener('unhandledrejection', () => Object.assign(window, { __ready: true }));
// The bake would hold back the load event for longer than the screenshot tool waits.
await new Promise((r) => (document.readyState === 'complete' ? r(0) : addEventListener('load', () => setTimeout(r, 30))));
const params = new URLSearchParams(location.search);
const timings: Record<string, number> = {};
let mark = performance.now();
const lap = (name: string) => {
  renderer.getContext().readPixels(0, 0, 1, 1, renderer.getContext().RGBA, renderer.getContext().UNSIGNED_BYTE, new Uint8Array(4));
  timings[name] = Math.round(performance.now() - mark);
  mark = performance.now();
};
const quality = (params.get('q') as Quality) ?? 'high';
const renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, stencil: false });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.12, 4200);

if (params.has('pano')) {
  const maps = bakeClouds(renderer, quality, Number(params.get('pano')));
  S.uCloudA.value = maps.a;
  S.uCloudB.value = maps.b;
}
lap('start');
if (!S.uCloudA.value) {
  const maps = bakeClouds(renderer, quality);
  S.uCloudA.value = maps.a;
  S.uCloudB.value = maps.b;
}
lap('clouds');
const atmo = new Atmosphere(renderer, scene, quality);
lap('atmosphere');
const water = createWater(quality);
const rain = new Rain(quality);
lap('water+rain');
scene.add(atmo.group, water.mesh, rain.group);

// ------------------------------------------------------------ stand-in island

function ground() {
  const step = 8, x0 = -904, x1 = 640, z0 = -80, z1 = 1096;
  const nx = (x1 - x0) / step + 1, nz = (z1 - z0) / step + 1;
  const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3);
  const idx: number[] = [];
  const c = new THREE.Color();
  for (let j = 0, i = 0; j < nz; j++) for (let k = 0; k < nx; k++, i++) {
    const x = x0 + k * step, z = z0 + j * step, y = terrainHeight(x, z);
    pos.set([x, y, z], i * 3);
    const n = hash(k, j);
    if (y < 1) c.set(0x9a7a52);
    else if (z > 590 || Math.abs(x) > 460) c.set(0x48702c);
    else c.set(0x8d8578);
    c.multiplyScalar(0.85 + 0.3 * n);
    c.toArray(col, i * 3);
    if (k < nx - 1 && j < nz - 1) idx.push(i, i + nx, i + 1, i + 1, i + nx, i + nx + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  m.receiveShadow = true;
  return m;
}

function town() {
  const L = new Layout();
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const walls = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.9 }), L.lots.length);
  const cone = new THREE.ConeGeometry(0.74, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  const roofs = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), L.lots.length);
  const crown = new THREE.IcosahedronGeometry(1, 2);
  const trees = new THREE.InstancedMesh(crown, new THREE.MeshLambertMaterial({ color: 0x2f7a35 }), L.trees.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const tint = [0xf2e6cf, 0xe9b64c, 0xd9573f, 0x3f8fc9, 0x6fb06a, 0xe58fa6, 0xffffff, 0x7fc4c0].map((h) => new THREE.Color(h));
  const tile = [0xb9542f, 0x9d4a2c, 0xa8adb0].map((h) => new THREE.Color(h));
  L.lots.forEach((l, i) => {
    const h = l.kind === 'vacant' ? 0.01 : l.kind === 'sobrado' ? 6.4 : 3.4;
    const x = l.x - Math.sin(l.heading) * l.depth * 0.4, z = l.z - Math.cos(l.heading) * l.depth * 0.4;
    const y = terrainHeight(l.x, l.z);
    q.setFromAxisAngle(up, l.heading);
    walls.setMatrixAt(i, m.compose(new THREE.Vector3(x, y - 0.5, z), q, new THREE.Vector3(l.width * 0.94, h + 0.5, l.depth * 0.8)));
    walls.setColorAt(i, tint[Math.floor(hash(l.seed) * tint.length)]);
    roofs.setMatrixAt(i, m.compose(new THREE.Vector3(x, y + h, z), q, new THREE.Vector3(l.width, h > 1 ? 1.7 : 0.01, l.depth * 0.86)));
    roofs.setColorAt(i, tile[Math.floor(hash(l.seed, 1) * tile.length)]);
  });
  L.trees.forEach((t, i) => {
    const r = t.scale * (t.kind === 'small' ? 1.6 : 3.4);
    trees.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, terrainHeight(t.x, t.z) + r * 1.6, t.z), q.identity(), new THREE.Vector3(r, r * 0.85, r)));
  });
  for (const x of [walls, roofs, trees]) x.castShadow = x.receiveShadow = true;
  return [walls, roofs, trees];
}

/** White and metal reference solids on the riverfront. */
function references() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xd7141a, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xe8ecf0, roughness: 0.12, metalness: 1 });
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, terrainHeight(x, z) + y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  put(new THREE.SphereGeometry(1.1, 40, 24), white, -56, 1.1, 14);
  put(new THREE.BoxGeometry(2, 2.6, 2), white, -60, 1.3, 14.5);
  put(new THREE.CylinderGeometry(0.7, 0.7, 3.2, 32), paint, -52.5, 1.6, 14.5);
  put(new THREE.SphereGeometry(1.1, 40, 24), steel, -49, 1.1, 14);
  put(new THREE.CylinderGeometry(0.12, 0.12, 8, 8), white, -45, 4, 15);
  // A pier and a hull to test shadows and contact on the water.
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a7358, roughness: 0.9 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5, 0.3, 46), wood);
  deck.position.set(-20, 2.2, -28);
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(2, 14, 6, 16).rotateZ(Math.PI / 2), white);
  hull.position.set(-36, 0.9, -34);
  g.add(deck, hull);
  for (let i = 0; i < 12; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 6, 8), wood);
    p.position.set(-20 + (i % 2 ? 2.2 : -2.2), 0, -8 - Math.floor(i / 2) * 8);
    g.add(p);
  }
  g.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  return g;
}

scene.add(ground(), ...town(), references());
lap('town');

// ------------------------------------------------------------ post chain, as in src/core/engine.ts

const grade = new Effect('Grade', /* glsl */ `
  uniform float uNightMix;
  void mainImage(const in vec4 i, const in vec2 uv, out vec4 o) {
    vec3 c = i.rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= mix(mix(vec3(0.97, 1.0, 1.03), vec3(0.92, 0.97, 1.1), uNightMix), vec3(1.035, 1.0, 0.955), smoothstep(0.08, 0.75, l));
    float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    c = mix(vec3(l), c, 1.0 + 0.22 * (1.0 - smoothstep(0.25, 0.85, sat)));
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.2);
    vec2 q = (uv - 0.5) * vec2(1.0, 0.86);
    float v = dot(q, q);
    c *= 1.0 - 0.62 * v * smoothstep(0.02, 0.5, v + 0.12);
    o = vec4(clamp(c, 0.0, 1.0), i.a);
  }`, { blendFunction: BlendFunction.SRC, uniforms: new Map([['uNightMix', new THREE.Uniform(0)]]) });
const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.05, luminanceSmoothing: 0.25, intensity: 0.9, radius: 0.72, levels: 6 });
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new EffectPass(camera, bloom, new ToneMappingEffect({ mode: params.get('tm') === 'aces' ? ToneMappingMode.ACES_FILMIC : ToneMappingMode.AGX }), grade));

// ------------------------------------------------------------ presets

type View = [p: number[], l: number[], o: Partial<FrameCtx> & { storm?: number; fov?: number; strike?: boolean }];
/** Azimuth in degrees (0 east, 90 south, 180 west, 270 north) to a look-at point 100 m away. */
const towards = (p: number[], az: number, rise = 0): number[] => [p[0] + 100 * Math.cos((az * Math.PI) / 180), p[1] + rise, p[2] + 100 * Math.sin((az * Math.PI) / 180)];
const orla = [-52, 11, 24];
const quay = [-140, 11.5, -26];
const pier = [-40, 9.5, -2];
const PRESETS: Record<string, View> = {
  noon: [orla, towards(orla, 285, 3), { hour: 11.6 }],
  river: [quay, towards(quay, 262, 8), { hour: 13.5 }],
  morning: [quay, towards(quay, 318, 6), { hour: 7.2 }],
  dawn: [pier, towards(pier, 325, 5), { hour: 5.85 }],
  golden: [pier, towards(pier, 222, 7), { hour: 17.1 }],
  late: [pier, towards(pier, 222, 7), { hour: 17.75 }],
  sunset: [pier, towards(pier, 222, 8), { hour: 18.1 }],
  dusk: [pier, towards(pier, 222, 9), { hour: 18.42 }],
  blue: [pier, towards(pier, 236, 9), { hour: 18.8 }],
  night: [pier, towards(pier, 305, 16), { hour: 20.4 }],
  milky: [orla, towards(orla, 255, 60), { hour: 1.2 }],
  storm: [orla, towards(orla, 280, 9), { hour: 15, storm: 1, rain: 1, wind: 0.8 }],
  strike: [quay, towards(quay, 290, 12), { hour: 18.6, storm: 0.9, rain: 0.5, wind: 0.7, strike: true }],
  street: [[2, 14, 96], [-30, 8, 190], { hour: 16.9 }],
  goldenEast: [[-30, 15, 110], [120, 14, 60], { hour: 17.4 }],
  shore: [[-46, 7.5, 3], [-62, 0, -22], { hour: 16.2 }],
  near: [[-30, 6, -20], [-36, 0, -44], { hour: 12.5, fov: 50 }],
  lagoon: [[440, 9, 180], [560, 4, 150], { hour: 9 }],
  air: [[60, 150, 330], [-160, 0, -260], { hour: 16.7 }],
};

const ctx: FrameCtx = { time: 40, dt: 0, camera, player: new THREE.Vector3(), playerVel: new THREE.Vector3(), hour: 12, night: 0, rain: 0, wind: 0.35, festival: 0, quality };
const forward = new THREE.Vector3();
let storm = 0;

function tick(dt: number) {
  ctx.dt = dt;
  ctx.time += dt;
  atmo.setTime(ctx.hour, storm);
  ctx.night = atmo.night;
  G.uTime.value = ctx.time;
  G.uNight.value = ctx.night;
  G.uRain.value = ctx.rain;
  G.uWind.value = ctx.wind;
  atmo.follow(ctx.player, forward);
  atmo.update(ctx);
  water.update(ctx, atmo.sunDir, atmo.sunColor);
  rain.update(ctx);
}

function view(p: number[], l: number[], o: View[2] = {}) {
  const { fov, storm: s, strike, ...c } = o;
  Object.assign(ctx, { rain: 0, wind: 0.35 }, c);
  storm = s ?? 0;
  camera.position.set(p[0], p[1], p[2]);
  camera.fov = fov ?? 62;
  camera.updateProjectionMatrix();
  camera.lookAt(l[0], l[1], l[2]);
  camera.updateMatrixWorld();
  camera.getWorldDirection(forward);
  ctx.player.copy(camera.position).addScaledVector(forward, 9);
  ctx.player.y = terrainHeight(ctx.player.x, ctx.player.z);
  // Two seconds pass, so the environment map catches up with the new hour.
  tick(2.1);
  if (strike) atmo.strike(camera);
  tick(1 / 60);
  renderer.toneMappingExposure = atmo.exposure;
  grade.uniforms.get('uNightMix')!.value = atmo.night;
  bloom.intensity = 0.75 + atmo.night * 0.55;
  renderer.info.autoReset = false;
  renderer.info.reset();
  const t0 = performance.now();
  composer.render(1 / 60);
  renderer.getContext().readPixels(0, 0, 1, 1, renderer.getContext().RGBA, renderer.getContext().UNSIGNED_BYTE, new Uint8Array(4));
  return { ms: Math.round(performance.now() - t0), calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
}

Object.assign(window, {
  __view: view,
  __shot: (name: string, over: View[2] = {}) => view(PRESETS[name][0], PRESETS[name][1], { ...PRESETS[name][2], ...over }),
  __atmo: atmo, __S: S, __renderer: renderer, __scene: scene, __camera: camera, __timings: timings,
  __ready: true,
});
