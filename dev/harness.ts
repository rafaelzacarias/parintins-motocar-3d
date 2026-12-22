/**
 * Visual test bench for individual modules. Renders on demand only (software GL is slow).
 *
 *   window.__view([px,py,pz], [lx,ly,lz], { hour, night, rain, festival, fov })  -> draws one frame, returns draw stats
 *   window.__advance(seconds)                                                     -> runs updates without drawing
 */
import * as THREE from 'three';
import '../src/gfx/fog';
import type { FrameCtx, Quality, WorldModule } from '../src/core/contracts';
import { G } from '../src/gfx/globals';
import { initMaterials } from '../src/gfx/materials';
import { Layout } from '../src/world/layout';

export interface Harness {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  layout: Layout;
  ctx: FrameCtx;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  add(m: WorldModule): void;
  onTick(fn: (ctx: FrameCtx) => void): void;
  params: URLSearchParams;
}

export async function harness(build: (h: Harness) => void | Promise<void>, o: { ground?: boolean; sky?: number } = {}) {
  const params = new URLSearchParams(location.search);
  document.body.style.cssText = 'margin:0;background:#000;overflow:hidden';
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  document.body.appendChild(renderer.domElement);
  const quality = (params.get('q') as Quality) || 'high';
  initMaterials(renderer, quality);

  const scene = new THREE.Scene();
  const sky = new THREE.Color(o.sky ?? 0x9cc7e8);
  scene.background = sky;
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 3000);
  const sun = new THREE.DirectionalLight(0xffe2b8, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  const hemi = new THREE.HemisphereLight(0xbfe0ff, 0x8a7355, 1.1);
  scene.add(sun, sun.target, hemi);

  // Cheap image-based light: a vertical gradient so metals have something to reflect.
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; void main(){ float h = normalize(d).y; vec3 c = mix(vec3(.75,.7,.6), vec3(.25,.45,.8), smoothstep(0.,.7,h)); c = mix(vec3(.22,.18,.13), c, smoothstep(-.08,.04,h)); gl_FragColor = vec4(c,1.); }',
  })));
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene).texture;
  scene.environmentIntensity = 0.5;

  const layout = new Layout();
  const ctx: FrameCtx = { time: 0, dt: 0, camera, player: new THREE.Vector3(), playerVel: new THREE.Vector3(), hour: 10, night: 0, rain: 0, wind: 0.35, festival: 0, quality };
  const ticks: ((c: FrameCtx) => void)[] = [];
  const h: Harness = {
    scene, camera, renderer, layout, ctx, sun, hemi, params,
    add(m) {
      scene.add(m.group);
      if (m.update) ticks.push((c) => m.update!(c));
    },
    onTick: (fn) => ticks.push(fn),
  };
  if (o.ground) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.95 }));
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = true;
    scene.add(g);
  }
  await build(h);

  const tick = (dt: number) => {
    ctx.dt = dt;
    ctx.time += dt;
    G.uTime.value = ctx.time;
    G.uNight.value = ctx.night;
    G.uRain.value = ctx.rain;
    G.uFestival.value = ctx.festival;
    for (const t of ticks) t(ctx);
  };
  const w = window as unknown as Record<string, unknown>;
  w.__advance = (s: number) => { for (let t = 0; t < s; t += 1 / 30) tick(1 / 30); };
  w.__view = (p: number[], l: number[], q: Partial<FrameCtx> & { fov?: number; shadow?: number } = {}) => {
    const { fov, shadow, ...c } = q;
    Object.assign(ctx, c);
    camera.position.set(p[0], p[1], p[2]);
    camera.fov = fov ?? 60;
    camera.updateProjectionMatrix();
    camera.lookAt(l[0], l[1], l[2]);
    ctx.player.set(l[0], l[1], l[2]);
    const s = shadow ?? Math.max(20, Math.min(140, camera.position.distanceTo(ctx.player) * 1.3));
    sun.position.set(l[0] + 60, l[1] + 90, l[2] + 45);
    sun.target.position.set(l[0], l[1], l[2]);
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 320 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.intensity = 3.4 * (1 - 0.97 * ctx.night);
    hemi.intensity = 1.1 * (1 - 0.8 * ctx.night);
    scene.environmentIntensity = 0.5 * (1 - 0.8 * ctx.night);
    sky.set(o.sky ?? 0x9cc7e8).lerp(new THREE.Color(0x0a1226), ctx.night);
    tick(1 / 30);
    renderer.render(scene, camera);
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  };
  w.__h = h;
  w.__ready = true;
}
