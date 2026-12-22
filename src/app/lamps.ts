/** A handful of real lights that hop between the street lamps closest to the action. */
import * as THREE from 'three';
import { damp } from '../core/math';
import { G } from '../gfx/globals';

const POWER = 40;

interface Slot {
  light: THREE.PointLight;
  lamp: number;
  want: number;
}

export class LampPool {
  readonly group = new THREE.Group();
  private slots: Slot[] = [];
  private t = 0;
  private grid = new Map<string, number[]>();

  constructor(private lamps: THREE.Vector3[], count: number) {
    lamps.forEach((l, i) => {
      const k = this.key(l.x, l.z);
      const a = this.grid.get(k);
      if (a) a.push(i);
      else this.grid.set(k, [i]);
    });
    for (let i = 0; i < count; i++) {
      const light = new THREE.PointLight(0xffc98a, 0, 24, 1.5);
      this.slots.push({ light, lamp: -1, want: -1 });
      this.group.add(light);
    }
  }

  private key(x: number, z: number) {
    return `${Math.floor(x / 30)},${Math.floor(z / 30)}`;
  }

  update(dt: number, x: number, z: number, night: number) {
    if (!this.slots.length) return;
    this.t -= dt;
    if (this.t <= 0 && night > 0.05) {
      this.t = 0.2;
      const near: [number, number][] = [];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        for (const id of this.grid.get(this.key(x + i * 30, z + j * 30)) ?? []) {
          near.push([(this.lamps[id].x - x) ** 2 + (this.lamps[id].z - z) ** 2, id]);
        }
      }
      near.sort((a, b) => a[0] - b[0]);
      const best = near.slice(0, this.slots.length).map((n) => n[1]);
      const free = this.slots.filter((s) => !best.includes(s.want));
      for (const id of best) if (!this.slots.some((s) => s.want === id)) free.pop()!.want = id;
    }
    for (const s of this.slots) {
      const on = s.lamp === s.want && s.lamp >= 0;
      s.light.intensity = damp(s.light.intensity, on ? POWER * night : 0, 9, dt);
      if (!on && s.light.intensity < 0.6 && s.want >= 0) {
        s.lamp = s.want;
        s.light.position.copy(this.lamps[s.lamp]);
        s.light.position.y -= 0.35;
      }
    }
    this.slots.forEach((s, i) => {
      if (i < 6) G.uRealLamps.value[i].set(s.light.position.x, s.light.position.y, s.light.position.z, s.light.intensity / POWER);
    });
  }
}
