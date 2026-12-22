/**
 * Material bench. Rows of labelled panels (z = 200 ground, 180 walls, 160 roofs, 140 goods, 120 windows) and a small
 * street at z = 60; `?only=stress` compiles every material in unusual setups (z = 100). (Far below the terrain at that spot, so walls take y = 0 as their ground.) `?only=ground,walls,roofs,goods,windows,street` builds a subset.
 *
 *   __view(...)       see harness.ts
 *   ?tone=agx         tone mapping of the shipped game instead of the harness default
 *   __flat('brick')   full-screen look at the baked textures: albedo | normal | roughness | alpha
 */
import * as THREE from 'three';
import { Batcher } from '../src/gfx/batcher';
import { mat, matClone, type MatName } from '../src/gfx/materials';
import { Rng } from '../src/core/rng';
import { harness, type Harness } from './harness';

// Requested before initMaterials has run: must still receive its textures.
const early = matClone('brick', { color: 0xfff0e0 });

harness((h) => {
  if (h.params.get('tone') === 'agx') h.renderer.toneMapping = THREE.AgXToneMapping;
  const only = new Set((h.params.get('only') ?? 'ground,walls,roofs,goods,windows,street').split(','));
  const rng = new Rng(7);
  const b = new Batcher(0);
  const Z0 = 200;
  const seed = () => Math.floor(rng.next() * 0xffffff);

  const label = (text: string, x: number, y: number, z: number, w = 1.6, flat = false) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 48;
    const g = c.getContext('2d')!;
    g.fillStyle = '#111c';
    g.fillRect(0, 0, 256, 48);
    g.fillStyle = '#fff';
    g.font = 'bold 32px sans-serif';
    g.textAlign = 'center';
    g.fillText(text, 128, 35);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.19), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }));
    m.position.set(x, y, Z0 + z);
    if (flat) m.rotation.x = -Math.PI / 2;
    h.scene.add(m);
  };

  const patch = (n: MatName, x: number, z: number, w = 6, d = 6, y = 0.02) =>
    b.at(0, 0, 0).poly(n, [[x - w / 2, Z0 + z - d / 2], [x + w / 2, Z0 + z - d / 2], [x + w / 2, Z0 + z + d / 2], [x - w / 2, Z0 + z + d / 2]], y);

  if (only.has('ground')) {
    const names: MatName[] = ['asphalt', 'dirt', 'grass', 'sand', 'sidewalk', 'calcadao', 'concrete', 'cobble', 'woodDeck'];
    names.forEach((n, i) => {
      const x = (i - 4) * 6.4;
      patch(n, x, 0);
      label(n, x, 0.05, 3.4, 2.4, true);
    });
    for (let i = 0; i < 4; i++) patch('roadPaint', -4 * 6.4 - 2.2 + i * 1.3, 1.4, 0.55, 2.6, 0.03);
    b.at(0, 0, Z0).poly('roadPaint', [[-28.6, -1.2], [-22.6, -1.2], [-22.6, -1.05], [-28.6, -1.05]], 0.03, { color: 0xffc21c });
    b.at(0, 0, Z0).box('curb', 0, 0, -3.2, 57, 0.16, 0.18);
  }

  if (only.has('walls')) {
    const W: [MatName, number][] = [
      ['plaster', 0xf2b632], ['plaster', 0x2f9fb8], ['plasterOld', 0x5fae7a], ['plasterOld', 0xe07a5a], ['brick', 0xffffff], ['tileWall', 0xffffff], ['tileWall', 0x3f7fc4],
      ['woodPlank', 0xffffff], ['woodPainted', 0x3c8fd0], ['woodPainted', 0xf4e3b0], ['zinc', 0xffffff], ['concrete', 0xffffff], ['thatch', 0xffffff],
    ];
    W.forEach(([n, color], i) => {
      const x = (i - 6) * 4.4;
      b.at(x, 0, Z0 - 20).box(n, 0, 0, 0, 4, 3, 0.2, { color }).box('plaster', 0, 1.6, 0.14, 1.1, 0.09, 0.1, { color: 0xfff6e6 });
      label(n, x, 3.25, -20 + 0.1);
    });
    patch('dirt', 0, -17, 62, 6);
  }

  if (only.has('roofs')) {
    const R: [MatName, number][] = [['roofTile', 0xffffff], ['roofTile', 0xffd9b8], ['zinc', 0xffffff], ['zinc', 0xc8402c], ['thatch', 0xffffff]];
    R.forEach(([n, color], i) => {
      b.at((i - 2) * 5.6, 0, Z0 - 40).box('plaster', 0, 0, 0, 4.6, 2.4, 3.6, { color: 0xf3dfb4 }).gable(n, 0, 2.4, 0, 4.6, 1.1, 3.6, { color, end: 'plaster', endColor: 0xf3dfb4 });
      label(n, (i - 2) * 5.6, 1.4, -40 + 1.95);
    });
    patch('grass', 0, -37, 32, 14);
  }

  if (only.has('goods')) {
    const S: [MatName, number][] = [
      ['metal', 0xffffff], ['metalPaint', 0x2f7fd0], ['metalPaint', 0xf2b01e], ['chrome', 0xffffff], ['rust', 0xffffff], ['rubber', 0xffffff], ['plastic', 0xe23b2e], ['carPaint', 0xd7141a], ['carPaint', 0x0f4fc4],
      ['glass', 0xffffff], ['fabric', 0xe0407a], ['leather', 0xffffff], ['skin', 0xa8683f], ['skin', 0xe0ac80], ['cardboard', 0xffffff], ['matte', 0x4caf50],
    ];
    S.forEach(([n, color], i) => {
      const x = (i - 7.5) * 1.5;
      b.at(x, 0, Z0 - 60).sphere(n, 0, 1.15, 0, 0.55, 0.55, 0.55, 36, { color }).box(n, 0, 0, 1.2, 0.8, 0.6, 0.8, { color, rotY: 0.5 });
      label(n, x, 0.42, -59.4 + 0.02, 1.2);
    });
    for (let i = 0; i < 4; i++) b.at(9.5 + i * 0.5, 0, Z0 - 57).tube('rope', [0, 0, 0], [0.3, 2, 0], 0.05, 12);
    b.at(0, 0, Z0 - 60).add('flag', new THREE.PlaneGeometry(1.6, 1, 16, 8).rotateZ(-Math.PI / 2), new THREE.Matrix4().makeTranslation(-13.5, 1.6, 0), { color: 0xd7141a });
    b.at(0, 0, Z0 - 60).add('flag', new THREE.PlaneGeometry(1.6, 1, 16, 8).rotateZ(-Math.PI / 2), new THREE.Matrix4().makeTranslation(-15, 1.6, 0), { color: 0x0f4fc4 });
    patch('concrete', 0, -58, 34, 8);
  }

  if (only.has('windows')) {
    b.at(0, 0, Z0 - 80).box('plaster', 0, 0, 0, 20, 4.4, 0.3, { color: 0xe9c46a });
    for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) {
      const x = (i - 5.5) * 1.6, y = 0.55 + r * 1.95, w = 1.1, hh = 1.35;
      b.at(x, y, Z0 - 79.84).quad(r === 1 && i > 8 ? 'windowLit' : 'windowDark', [-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, hh, 0], [-w / 2, hh, 0], { color: seed() });
      for (const s of [-1, 0, 1]) b.box('woodPainted', s * (w / 2 + (s ? 0.03 : 0)), -0.05, 0.02, s ? 0.08 : 0.045, hh + 0.1, 0.07, { color: 0xfff6e6 });
      b.box('woodPainted', 0, -0.1, 0.05, w + 0.3, 0.08, 0.16, { color: 0xfff6e6 }).box('woodPainted', 0, hh, 0.02, w + 0.14, 0.08, 0.08, { color: 0xfff6e6 });
    }
    [0xffd28a, 0xff4030, 0x4aa0ff, 0xffffff].forEach((c, i) => b.at(11 + i * 0.8, 0, Z0 - 79).tube('metal', [0, 0, 0], [0, 2.4, 0], 0.04).sphere('lampGlow', 0, 2.55, 0, 0.18, 0.18, 0.18, 16, { color: c }));
    patch('sidewalk', 0, -77, 30, 6);
  }

  if (only.has('street')) street(b, rng, seed);

  h.scene.add(b.build({ cast: (n) => n !== 'glass' && n !== 'roadPaint' }));
  if (only.has('stress')) stress(h);

  const clone = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matClone('metalPaint', { color: 0x22cc66 }));
  clone.position.set(-13.5, 0.5, Z0 - 57);
  h.scene.add(clone);

  const tex = (n: MatName) => {
    const s = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '', fragmentShader: '' };
    mat(n).onBeforeCompile(s as never, h.renderer);
    return [s.uniforms.ptA.value, s.uniforms.ptB.value] as THREE.Texture[];
  };
  const flat = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { a: { value: null }, b: { value: null } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 u; uniform sampler2D a, b;
        void main(){ vec4 A = texture2D(a, vec2(u.x * 1.7778, u.y)), B = texture2D(b, vec2(u.x * 1.7778, u.y));
          gl_FragColor = vec4(u.x < .6 ? pow(A.rgb, vec3(1. / 2.2)) : u.x < .8 ? B.rgb : vec3(A.a), 1.); }`,
      depthTest: false,
    }),
  );
  flat.frustumCulled = false;
  const flatScene = new THREE.Scene().add(flat);
  const w = window as unknown as Record<string, unknown>;
  w.__flat = (n: MatName) => {
    [flat.material.uniforms.a.value, flat.material.uniforms.b.value] = tex(n);
    h.renderer.render(flatScene, h.camera);
  };
  /** Wrap-around contrast of each texture relative to its interior contrast: about 1 when it tiles seamlessly. */
  w.__seams = (names: MatName[]) => names.map((n) => tex(n).map((t, index) => {
    const N = (t.image as { width: number }).width, px = new Uint8Array(N * N * 4);
    h.renderer.readRenderTargetPixels(t.renderTarget as THREE.WebGLRenderTarget, 0, 0, N, N, px, undefined, index);
    const diff = (a: number, b: number, col: boolean) => {
      let s = 0;
      for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) s += Math.abs(px[(col ? i * N + a : a * N + i) * 4 + c] - px[(col ? i * N + b : b * N + i) * 4 + c]);
      return s;
    };
    return [true, false].map((col) => {
      let m = 0;
      for (let k = 1; k <= 32; k++) m += diff(Math.floor((k * N) / 34), Math.floor((k * N) / 34) + 1, col) / 32;
      return +(diff(N - 1, 0, col) / m).toFixed(2);
    });
  }).flat().join(' ')).map((v, i) => `${names[i]}: ${v}`);
});

/** Every material on instanced, attribute-less, flat-shaded and curved geometry, first drawn from inside a render call. */
function stress(h: Harness) {
  const all: MatName[] = [
    'asphalt', 'dirt', 'grass', 'sand', 'sidewalk', 'curb', 'calcadao', 'concrete', 'cobble', 'roadPaint', 'plaster', 'plasterOld', 'brick', 'tileWall', 'woodPlank', 'woodPainted', 'woodDeck', 'roofTile', 'zinc', 'thatch',
    'metal', 'metalPaint', 'chrome', 'rust', 'rubber', 'plastic', 'carPaint', 'glass', 'windowDark', 'windowLit', 'lampGlow', 'fabric', 'flag', 'skin', 'leather', 'rope', 'cardboard', 'matte',
  ];
  const o = new THREE.Object3D();
  all.forEach((n, i) => {
    const x = ((i % 13) - 6) * 1.5, y = Math.floor(i / 13) * 1.9;
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), mat(n), 2);
    for (let k = 0; k < 2; k++) {
      o.position.set(x + k * 0.45, y + 0.25, 100);
      o.updateMatrix();
      inst.setMatrixAt(k, o.matrix);
      inst.setColorAt(k, new THREE.Color(k ? 0xff7755 : 0xffffff));
    }
    const bare = new THREE.BufferGeometry().copy(new THREE.SphereGeometry(0.22, 16, 12));
    bare.deleteAttribute('uv');
    const ball = new THREE.Mesh(bare, mat(n));
    ball.position.set(x, y + 0.7, 100);
    const flat = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 7), matClone(n, { flatShading: true }));
    flat.position.set(x + 0.42, y + 1, 100);
    h.scene.add(inst, ball, flat);
  });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.2), early);
  wall.position.set(-11, 1, 100);
  const post = new Batcher(0).cyl('woodPlank', 11, 0, 100, 0.11, 0.11, 2.4, 10).box('woodPainted', 11.6, 0, 100, 0.12, 2.4, 0.12, { color: 0x3c8fd0 }).cyl('woodPlank', 12.3, 0, 100, 0.3, 0.3, 2.4, 14);
  h.scene.add(wall, post.build());
  h.camera.position.set(0, 2.5, 110);
  h.renderer.render(h.scene, h.camera);
}

/** A block of a street in the baixa: enough context to judge scale, contrast and saturation. */
function street(b: Batcher, rng: Rng, seed: () => number) {
  const Z = 60, L = 36;
  const rect = (n: MatName, x0: number, z0: number, x1: number, z1: number, y: number, color?: number) => b.at(0, 0, 0).poly(n, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y, { color });
  rect('asphalt', -L, Z - 3.6, L, Z + 3.6, 0);
  for (let x = -L + 1; x < L; x += 4) rect('roadPaint', x, Z - 0.07, x + 2, Z + 0.07, 0.015, 0xffc21c);
  for (let i = 0; i < 8; i++) rect('roadPaint', 6.2, Z - 3.3 + i * 0.86, 9.2, Z - 2.86 + i * 0.86, 0.015);
  b.at(0, 0, 0).box('curb', 0, 0, Z - 3.7, L * 2, 0.16, 0.2).box('curb', 0, 0, Z + 3.7, L * 2, 0.16, 0.2);
  rect('sidewalk', -L, Z - 6.2, L, Z - 3.8, 0.15);
  rect('calcadao', -L, Z + 3.8, 0, Z + 8.8, 0.15);
  rect('dirt', 0, Z + 3.8, L, Z + 16, 0.12);
  rect('grass', -L, Z + 8.8, 0, Z + 20, 0.17);
  rect('dirt', -L, Z - 20, L, Z - 6.2, 0.1);

  const colors = [0x2f9fb8, 0xf2a93b, 0xd95f4a, 0x7bbf5e, 0xf4e3b0, 0x8f6bb8];
  const wallsOf: MatName[] = ['plaster', 'plasterOld', 'woodPainted', 'plaster', 'brick', 'woodPlank'];
  const roofs: MatName[] = ['roofTile', 'roofTile', 'zinc', 'zinc', 'roofTile', 'thatch'];
  let x = -26;
  wallsOf.forEach((w, i) => {
    const W = rng.range(6.2, 8), H = rng.range(3, 3.5), D = 7, z = Z - 6.4 - D / 2;
    const c = w === 'brick' || w === 'woodPlank' ? 0xffffff : colors[i];
    b.at(x + W / 2, 0.12, z).box(w, 0, 0, 0, W, H, D, { color: c });
    if (w === 'plaster' || w === 'plasterOld') b.box('plaster', 0, 0, 0, W + 0.04, 0.85, D + 0.04, { color: 0xb5452e }).box('plaster', 0, 0.85, 0, W + 0.1, 0.07, D + 0.1, { color: 0xfff6e6 });
    b.gable(roofs[i], 0, H, 0, W, 1.5, D, { over: 0.55, end: w, endColor: c });
    b.box('woodPainted', -W * 0.28, 0, D / 2, 0.95, 2.15, 0.1, { color: 0x7a3b22 });
    for (const dx of [0.02, 0.32]) {
      const wx = W * dx + 0.2;
      b.push(wx, 1.05, D / 2 + 0.03).quad('windowDark', [-0.55, 0, 0], [0.55, 0, 0], [0.55, 1.15, 0], [-0.55, 1.15, 0], { color: seed() }).pop();
      for (const s of [-1, 1]) b.box('woodPainted', wx + s * 0.59, 1, D / 2 + 0.03, 0.09, 1.25, 0.07, { color: 0xfff6e6 });
      b.box('woodPainted', wx, 0.96, D / 2 + 0.06, 1.35, 0.08, 0.14, { color: 0xfff6e6 }).box('woodPainted', wx, 2.2, D / 2 + 0.03, 1.3, 0.09, 0.08, { color: 0xfff6e6 });
    }
    if (i % 2) b.push(-W * 0.28, 2.35, D / 2, 0, 0.5).quad('fabric', [-1.1, 0, 1.2], [1.1, 0, 1.2], [1.1, 0.02, 0], [-1.1, 0.02, 0], { color: i === 1 ? 0xd7141a : 0x0f4fc4 }).pop();
    x += W + 1.1;
  });
  for (let i = 0; i < 6; i++) {
    const px = -24 + i * 10;
    b.at(px, 0.15, Z - 4.1).cyl('concrete', 0, 0, 0, 0.13, 0.1, 6.5, 10).tube('metal', [0, 6.2, 0], [0, 6.5, 1.3], 0.035).sphere('lampGlow', 0, 6.45, 1.35, 0.16, 0.1, 0.16, 12, { color: 0xffd9a0 });
    for (let k = 0; k < 10; k++) b.push(1 * k, 5.4 - Math.sin((k / 9.5) * Math.PI) * 0.5, 0).add('flag', new THREE.PlaneGeometry(0.34, 0.34, 1, 3).rotateX(Math.PI).translate(0, -0.17, 0), undefined, { color: [0xd7141a, 0xffc21c, 0x0f4fc4, 0x1f9a4a][k % 4] }).pop();
  }
  b.at(14, 0.12, Z + 6).box('brick', 0, 0, 0, 5, 1.7, 0.16).box('cardboard', 1, 0, -1, 0.6, 0.5, 0.5).cyl('metalPaint', -1.5, 0, -0.9, 0.3, 0.3, 0.9, 20, { color: 0x2a6fbf }).cyl('rust', -0.7, 0, -1, 0.3, 0.3, 0.9, 20);
  b.at(20, 0.12, Z + 6).box('zinc', 0, 0, 0, 6, 2, 0.05);
}
