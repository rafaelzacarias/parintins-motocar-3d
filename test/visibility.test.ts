import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { Batcher } from '../src/gfx/batcher';
import { Visibility } from '../src/gfx/visibility';

describe('solid wall visibility', () => {
  it('only hides a box entirely behind a front-facing, opaque wall', () => {
    const v = new Visibility(), b = new Batcher();
    b.occluders = v;
    b.quad('plaster', [-5, 0, -5], [5, 0, -5], [5, 5, -5], [-5, 5, -5]);
    const cam = new PerspectiveCamera();
    cam.position.set(0, 2, 0);
    cam.updateMatrixWorld();
    v.update(cam);
    expect(v.hidden(-1, 0, -15, 1, 4, -12)).toBe(true);
    expect(v.hidden(-1, 0, -15, 1, 10, -12)).toBe(false);
    expect(v.hidden(-1, 0, -15, 1, 3, -4)).toBe(false);
    expect(v.hidden(-1, 0, -15, 13, 3, -12)).toBe(false);
    cam.position.z = -10;
    cam.rotation.y = Math.PI;
    cam.updateMatrixWorld();
    v.update(cam);
    expect(v.hidden(-1, 0, 3, 1, 3, 4)).toBe(false);
  });

  it('does not bridge narrow openings, even behind glass', () => {
    const v = new Visibility(), b = new Batcher();
    b.occluders = v;
    b.quad('glass', [-2, 0, -5], [2, 0, -5], [2, 5, -5], [-2, 5, -5]);
    v.addWall(-4, -5, 0.01, -5, 0, 4);
    v.addWall(0.02, -5, 4, -5, 0, 4);
    const cam = new PerspectiveCamera();
    cam.position.y = 2;
    cam.updateMatrixWorld();
    v.update(cam);
    expect(v.hidden(-2, 0, -15, 2, 3, -12)).toBe(false);
    expect(v.hidden(-2, 0, -15, -1, 3, -12)).toBe(true);
  });

  it('retains a facade across street cell boundaries, and clears it on a distant cut', () => {
    const v = new Visibility(), cam = new PerspectiveCamera();
    v.addWall(-40, -35, -24, -35, 0, 6);
    for (const x of [-32.1, -31.9]) {
      cam.position.set(x, 2, -30);
      cam.updateMatrixWorld();
      v.update(cam);
      expect(v.hidden(-34, 0, -50, -30, 4, -45)).toBe(true);
    }
    cam.position.z = 500;
    cam.updateMatrixWorld();
    v.update(cam);
    expect(v.hidden(-34, 0, -50, -30, 4, -45)).toBe(false);
  });
});
