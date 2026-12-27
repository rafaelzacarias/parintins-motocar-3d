/** Runtime record of somebody on screen: outfit, placement and animation state. */
import * as THREE from 'three';
import type { PersonAnim, PersonHandle, PersonLook } from '../../core/contracts';
import { hash } from '../../core/rng';
import type { Design } from './looks';

export class Person implements PersonHandle {
  look: PersonLook = { seed: 0 };
  pos = new THREE.Vector3();
  heading = 0;
  anim: PersonAnim = 'idle';
  speed = 0;
  visible = true;
  receiving = false;
  matrix: THREE.Matrix4 | null = null;
  d!: Design;
  slot = 0;
  /** Current clip and phase, the clip being faded in, and the fade (0 = settled). */
  a = -1;
  pa = 0;
  b = 0;
  pb = 0;
  k = 0;
  fade = 0.3;
  yaw = 0;
  pitch = 0;
  gaze = 0;
  /** Per-person constants in 0..1. */
  r1 = 0;
  r2 = 0;
  near = false;
  /** Share of the pixels drawn, below 1 only while a crowd figure turns into this person. */
  solid = 1;
  constructor(readonly id: number) {}

  /** Puts on another outfit and forgets everything about the previous role. */
  dress(d: Design, seed: number) {
    this.d = d;
    this.r1 = hash(seed, 11.3);
    this.r2 = hash(seed, 47.9);
    this.heading = this.speed = this.k = this.yaw = this.pitch = this.gaze = 0;
    this.anim = 'idle';
    this.receiving = false;
    this.matrix = null;
    this.a = -1;
    this.near = false;
    this.solid = 1;
  }
}
