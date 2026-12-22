/** Placeholder so the bench can run while the characters are being sculpted. */
import * as THREE from 'three';
import type { CrowdHandle, CrowdPoint, FrameCtx, Quality } from '../../core/contracts';

export class Crowd implements CrowdHandle {
  excitement = 0.5;
  density = 1;
  visible = true;
  readonly group = new THREE.Group();
  constructor(_points: CrowdPoint[], _seated: boolean, _quality: Quality) {}
  update(_ctx: FrameCtx) {}
}
