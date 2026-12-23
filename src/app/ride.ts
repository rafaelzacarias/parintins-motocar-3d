/** Turns wheel, engine and weather state into particles, tyre marks and sound every frame. */
import * as THREE from 'three';
import type { AudioSystem, FxSystem } from '../core/contracts';
import { clamp, damp, smoothstep } from '../core/math';
import type { Game } from '../game/game';
import { bankZ } from '../world/terrain';

const v = new THREE.Vector3();
const vel = new THREE.Vector3();
const fwd = new THREE.Vector3();
const DUST: Record<string, number> = { dirt: 0xb8693c, grass: 0x8a8250, sand: 0xd9c08f, concrete: 0xa8a196, asphalt: 0xb9b4aa, wood: 0xa58a63 };

export class RideFeedback {
  private acc = 0;
  private puff = 0;
  private slip = 0;
  private musicT = 0;
  private heat = 0;
  private horn = false;
  private cruise = false;

  constructor(private g: Game, private fx: FxSystem, private audio: AudioSystem) {}

  update(dt: number, camera: THREE.Camera, active: boolean) {
    const { g, fx, audio } = this;
    const s = g.sim;
    const speed = Math.abs(s.speed);
    const planar = Math.hypot(s.vel.x, s.vel.z);
    fwd.set(0, 0, 1).applyQuaternion(s.quat);

    let slip = 0;
    this.acc += dt;
    const emit = this.acc > 0.035;
    if (emit) this.acc = 0;
    for (let i = 0; i < 3; i++) {
      const w = s.wheels[i];
      const hard = w.surface === 'asphalt' || w.surface === 'concrete';
      const a = active && w.contact && planar > 2.5 ? smoothstep(0.22, 0.75, w.slip) : 0;
      fx.skid(i, w.point, w.normal, i ? 0.17 : 0.12, hard ? a * 0.85 : a * 0.4);
      slip = Math.max(slip, w.contact ? w.slip : 0);
      if (!active || !emit || !w.contact || i === 0) continue;
      v.copy(w.point);
      v.y += 0.08;
      vel.copy(s.vel).multiplyScalar(0.18);
      vel.y = 0.8;
      if (!hard && w.surface !== 'wood' && planar > 4) {
        if (g.rain > 0.4) fx.emit('mud', v, { vel, n: 1 });
        else fx.emit('dust', v, { vel, n: planar > 11 ? 2 : 1, color: DUST[w.surface], size: 0.7 + planar * 0.035 + a * 0.6 });
        if (w.surface === 'grass' && Math.random() < 0.12) fx.emit('leaves', v, { vel, n: 1 });
      } else if (hard && a > 0.25) {
        fx.emit('smoke', v, { vel, n: 1, color: 0xd8d4cc, size: 0.6 + a * 0.7 });
      }
      if (s.wet > 0.35 && planar > 5) fx.emit('spray', v, { vel, n: 1, size: 0.5 + planar * 0.04 });
    }
    this.slip = damp(this.slip, active ? slip : 0, 12, dt);

    // Exhaust: boost flames, tired-engine cough, damage smoke.
    this.puff -= dt;
    if (active && s.boosting) {
      g.w.model.exhaustPos(v);
      fx.emit('boost', v, { vel: vel.copy(s.vel).multiplyScalar(0.35).addScaledVector(fwd, -5), dir: fwd, n: 2 });
    } else if (active && this.puff <= 0) {
      const l = g.progress.s.loadout;
      this.puff = (l.engine === 0 ? 0.13 : 0.3) / (0.5 + s.pose.throttle);
      if (s.pose.throttle > 0.2 || Math.random() < 0.5) {
        g.w.model.exhaustPos(v);
        fx.emit('exhaust', v, { vel: vel.copy(s.vel).multiplyScalar(0.4).addScaledVector(fwd, -1.1), n: 1, size: l.engine === 0 ? 1 : 0.55 });
      }
      if (g.progress.s.health < 0.34) fx.emit('smoke', v.set(s.pos.x, s.pos.y + 0.8, s.pos.z).addScaledVector(fwd, 0.4), { vel: vel.set(s.vel.x * 0.4, 1.4, s.vel.z * 0.4), n: 1, color: 0x3a3632, size: 1.1 - g.progress.s.health });
    }

    // ---- sound
    camera.getWorldDirection(vel);
    audio.listener(camera.position, vel);
    const p = s.pose;
    const running = g.mode === 'drive' || g.mode === 'cut';
    audio.engine(running ? { rpm: p.rpm, load: p.throttle, speed, boost: s.boosting ? 1 : 0, level: g.progress.s.loadout.engine } : null);
    audio.tires(active ? this.slip : 0, s.surface, active ? planar : 0);
    const honk = g.w.input.horn && g.mode === 'drive' && active;
    if (honk !== this.horn) {
      this.horn = honk;
      audio.horn(honk, g.progress.s.loadout.horn);
    }
    if (g.w.input.cruise !== this.cruise) {
      this.cruise = !this.cruise;
      if (active) audio.play(this.cruise ? 'uiSelect' : 'uiBack');
    }
    const x = s.pos.x, z = s.pos.z;
    const town = 1 - smoothstep(560, 640, z);
    const arena = 1 - smoothstep(60, 260, Math.hypot(x, z - 495));
    audio.ambience({
      river: Math.max(1 - smoothstep(10, 110, z - bankZ(x)), smoothstep(400, 480, x) * 0.7), forest: Math.max(1 - town, smoothstep(380, 520, Math.abs(x)) * 0.6),
      city: town * (0.45 + 0.55 * (1 - g.night)), crowd: clamp(arena * g.festival * 1.2), night: g.night, rain: g.rain, wind: clamp(planar / 30),
    });

    // Music breathes with the action.
    this.heat = damp(this.heat, clamp(speed / 24 + (g.stunts.active ? 0.3 : 0) + (s.boosting ? 0.3 : 0) + (g.runner ? 0.12 : 0)), 0.5, dt);
    this.musicT -= dt;
    if (this.musicT <= 0 && g.mode === 'drive' && g.radioOn) {
      this.musicT = 1;
      const track = g.runner?.job.kind === 'race' ? 'race' : g.festivalNight ? 'festival' : 'city';
      audio.music(track, clamp(0.3 + this.heat * 0.6 + g.festival * 0.25));
    }
  }
}
