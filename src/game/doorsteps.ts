/** What a hand-over leaves behind: the customer and the goods, until the motocar is too far away to notice. */
import * as THREE from 'three';
import type { PeopleSystem, PersonHandle } from '../core/contracts';
import { clamp, dist2 } from '../core/math';

/** Metres at which the motocar is on its way, and out of sight. */
const OFF = 6, GONE = 75;
/** Seconds of waving. */
const WAVE = 6;

export class Doorsteps {
  private people: { h: PersonHandle; t: number }[] = [];
  private goods: { obj: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; at: THREE.Vector3; t: number }[] = [];

  constructor(private system: PeopleSystem, private parent: THREE.Object3D) {}

  /** `wait` sends items one by one. Sweep a held stack at its owner's feet, not at the tips of their fingers. */
  drop(obj: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, wait: number, at = to) {
    this.parent.add(obj);
    obj.position.copy(from);
    obj.visible = wait === 0;
    this.goods.push({ obj, from, to, at, t: -wait });
  }

  /** Somebody the job is done with stays where they are and waves the motocar off. */
  leave(h: PersonHandle) {
    this.people.push({ h, t: 0 });
  }

  /** Somebody else is about to stand here. */
  makeRoom(x: number, z: number) {
    this.sweep((q) => dist2(q.x, q.z, x, z) < 3);
  }

  step(dt: number, player: THREE.Vector3) {
    for (const g of this.goods) {
      if (g.t >= 1) continue;
      g.t += dt * 2.2;
      const k = clamp(g.t);
      g.obj.visible = g.t > 0;
      g.obj.position.lerpVectors(g.from, g.to, k);
      g.obj.position.y += Math.sin(k * Math.PI) * 1.2;
    }
    for (const p of this.people) {
      if (!p.t && dist2(p.h.pos.x, p.h.pos.z, player.x, player.z) < OFF) continue;
      p.t += dt;
      p.h.anim = p.t < WAVE ? 'wave' : 'idle';
    }
    this.sweep((q) => dist2(q.x, q.z, player.x, player.z) > GONE);
  }

  clear() {
    this.sweep(() => true);
  }

  private sweep(out: (at: THREE.Vector3) => boolean) {
    this.people = this.people.filter((p) => !out(p.h.pos) || void this.system.remove(p.h));
    this.goods = this.goods.filter((g) => !out(g.at) || void g.obj.removeFromParent());
  }
}
