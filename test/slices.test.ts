import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Batcher } from '../src/gfx/batcher';
import { SlicedMesh } from '../src/gfx/slices';
import { Visibility } from '../src/gfx/visibility';

const rng = new Rng(8);
const camera = new THREE.PerspectiveCamera(62, 2.1, 0.1, 500);
const frustum = new THREE.Frustum();
const aim = (from: THREE.Vector3, to: THREE.Vector3) => {
  camera.position.copy(from);
  camera.lookAt(to);
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
};

/** A block of 180 x 140 m full of boxes, turned and moved like a landmark would be. */
function block() {
  const b = new Batcher(0);
  for (let i = 0; i < 400; i++) b.box('plaster', rng.range(-90, 90), rng.range(0, 8), rng.range(-70, 70), rng.range(0.5, 6), rng.range(0.5, 6), rng.range(0.5, 6));
  const g = b.build();
  g.position.set(30, 2, -12);
  g.rotation.y = 0.7;
  g.updateMatrixWorld(true);
  return g.children[0] as SlicedMesh;
}

describe('sliced meshes', () => {
  const mesh = block(), g = mesh.geometry, pos = g.getAttribute('position'), idx = g.index!;
  const a = new THREE.Vector3();
  const visible = (t: number) => [0, 1, 2].some((j) => frustum.containsPoint(a.fromBufferAttribute(pos, idx.getX(t + j)).applyMatrix4(mesh.matrixWorld)));

  it.each([false, true])('preserves authored index order across gaps (multi-draw: %s)', (multi) => {
    const m = block(), geometry = m.geometry;
    const draws: number[][] = [];
    const ext = {
      multiDrawElementsWEBGL(_: number, counts: Int32Array, _c: number, _t: number, offsets: Int32Array, _o: number, n: number) {
        for (let i = 0; i < n; i++) draws.push([offsets[i] / geometry.index!.array.BYTES_PER_ELEMENT, counts[i]]);
      },
    };
    const renderer = {
      getContext: () => ({ getExtension: () => multi ? ext : null }),
      info: { render: { triangles: 0 } },
      renderBufferDirect() {
        const { start, count } = geometry.drawRange;
        if (count) draws.push([start, count]);
      },
    };
    SlicedMesh.enable(renderer as unknown as THREE.WebGLRenderer);
    m.run = { start: 3, count: 11994, gaps: [60, 120, 240, 11400] };
    m.onBeforeRender();
    const submit = renderer.renderBufferDirect as (...args: unknown[]) => void;
    submit.call(renderer, camera, null, geometry, m.material, m, null);
    expect(draws).toEqual(multi ? [[3, 57], [120, 120], [11400, 597]] : [[3, 237], [11400, 597]]);
    expect(geometry.drawRange).toEqual({ start: 3, count: 11994 });
  });

  it('draw everything in view and leave out much of the rest', () => {
    let drawn = 0;
    const views = 60;
    for (let i = 0; i < views; i++) {
      const from = new THREE.Vector3(rng.range(-80, 140), rng.range(1, 10), rng.range(-120, 100));
      aim(from, from.clone().add(new THREE.Vector3(rng.range(-1, 1), rng.range(-0.2, 0.1), rng.range(-1, 1))));
      const on = mesh.intersectsFrustum(frustum);
      mesh.onBeforeRender();
      const { start, count } = g.drawRange;
      const gaps = mesh.run.gaps ?? [];
      if (on) {
        drawn += count;
        for (let i = 0; i < gaps.length; i += 2) drawn -= gaps[i + 1] - gaps[i];
      }
      for (let t = 0; t < idx.count; t += 3) if (visible(t)) {
        expect(on && t >= start && t < start + count).toBe(true);
        for (let i = 0; i < gaps.length; i += 2) expect(t < gaps[i] || t >= gaps[i + 1]).toBe(true);
      }
      mesh.onAfterRender();
    }
    expect(drawn / views).toBeLessThan(idx.count * 0.6);
    expect(g.drawRange).toEqual({ start: 0, count: Infinity });
  });

  it('keep the run of the picture while the shadows are drawn in between', () => {
    aim(new THREE.Vector3(-60, 3, -60), new THREE.Vector3(-90, 3, -60));
    mesh.intersectsFrustum(frustum);
    mesh.onBeforeRender();
    const picture = { ...g.drawRange };
    aim(new THREE.Vector3(120, 3, 40), new THREE.Vector3(60, 3, 0));
    expect(mesh.intersectsFrustum(frustum)).toBe(true);
    mesh.onBeforeShadow();
    expect(g.drawRange).not.toEqual(picture);
    mesh.onAfterShadow();
    mesh.onBeforeRender();
    expect(g.drawRange).toEqual(picture);
  });

  it('drops only back-facing clusters, including at oblique angles', () => {
    const b = new Batcher(0);
    for (let i = 0; i < 500; i++) b.box('plaster', i % 20, 0, Math.floor(i / 20), 0.9, 3, 0.9, { rotY: i * 0.019, bottom: true });
    const m = b.build({ directional: true }).children[0] as SlicedMesh;
    m.visibility = new Visibility();
    const g = m.geometry, s = g.userData.slices, n = g.getAttribute('normal');
    let skipped = 0;
    for (const eye of [new THREE.Vector3(-20, 2, -30), new THREE.Vector3(41, 8, 30)]) {
      aim(eye, new THREE.Vector3(10, 1, 12));
      m.visibility.update(camera);
      expect(m.intersectsFrustum(frustum)).toBe(true);
      for (let i = 0; i < s.facing.length; i++) {
        if (!s.facing[i] || !m.visibility.backFacing(s.box, i * 6, s.facing[i], 0.12)) continue;
        for (let t = s.start[i]; t < s.start[i + 1]; t += 3) {
          const j = g.index!.getX(t);
          const toEye = eye.clone().sub(a.fromBufferAttribute(g.getAttribute('position'), j));
          expect(toEye.dot(a.fromBufferAttribute(n, j))).toBeLessThan(0);
          skipped++;
        }
      }
    }
    expect(skipped).toBeGreaterThan(1000);
  });

  it('keeps the reverse faces for the sun even when they face away from the camera', () => {
    const b = new Batcher(0);
    for (let x = -9; x < 9; x++) for (let y = -8; y < 8; y++) b.box('plaster', x, y, 0, 0.8, 0.9, 1);
    const m = b.build({ directional: true }).children[0] as SlicedMesh;
    m.visibility = new Visibility();
    const eye = new THREE.Vector3(0, 0, 50);
    aim(eye, new THREE.Vector3());
    m.visibility.update(camera);
    expect(m.intersectsFrustum(frustum)).toBe(true);
    const picture = { ...m.run };
    const sun = new THREE.OrthographicCamera(-30, 30, 30, -30, 0.1, 100);
    sun.position.copy(eye);
    sun.updateMatrixWorld();
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse));
    expect(m.intersectsFrustum(frustum)).toBe(true);
    expect(m.run.start).toBe(0);
    expect(picture.start).toBeGreaterThan(0);
    expect(m.run.count).toBeLessThan(picture.start + picture.count);
    m.onAfterShadow();
    expect(m.run).toEqual(picture);
  });

  it('invalidates a cached rejection when the lens widens or the mesh moves', () => {
    const b = new Batcher();
    b.box('plaster', 6, 0, -10, 1, 2, 1);
    const m = b.build().children[0] as SlicedMesh;
    const cam = new THREE.PerspectiveCamera(25, 1, 0.1, 200);
    const view = m.visibility = new Visibility();
    const draw = () => {
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      view.update(cam);
      frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      return m.intersectsFrustum(frustum);
    };
    expect(draw()).toBe(false);
    const revision = view.revision;
    expect(draw()).toBe(false);
    expect(view.revision).toBe(revision);
    cam.fov = 90;
    expect(draw()).toBe(true);
    expect(draw()).toBe(true);
    m.position.z = 30;
    m.updateMatrix();
    m.updateMatrixWorld(true);
    expect(draw()).toBe(false);
    cam.position.z = 50;
    expect(draw()).toBe(true);
  });
});
