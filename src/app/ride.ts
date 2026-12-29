/** Turns wheel, engine and weather state into particles, tyre marks and sound every frame. */
import * as THREE from 'three';
import type { AudioSystem, FxSystem } from '../core/contracts';
import { clamp, damp, smoothstep } from '../core/math';
import type { Game } from '../game/game';
import { IDLE_RPM } from '../vehicle/sim';
import { bankZ, lagoonX, LAKE } from '../world/terrain';

const v = new THREE.Vector3();
const vel = new THREE.Vector3();
const fwd = new THREE.Vector3();
const DUST: Record<string, number> = { dirt: 0xb8693c, grass: 0x8a8250, sand: 0xd9c08f, concrete: 0xa8a196, asphalt: 0xb9b4aa, wood: 0xa58a63 };

export class RideFeedback {
  private acc = 0;
  private puff = 0;
  private slip = 0;
  private gear = 0;
  private cut = 0;
  private musicT = 0;
  private heat = 0;
  private horn = false;
  private cruise = false;
  private hour = -1;
  /** Wheels and vehicles standing in a flooded valeta. */
  private wading = new Set<object>();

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
    if (active) this.wade(camera.position, planar);

    // Exhaust: boost flames, tired-engine cough, damage smoke.
    this.puff -= dt;
    if (active && !g.pedaling && s.boosting) {
      g.w.model.exhaustPos(v);
      fx.emit('boost', v, { vel: vel.copy(s.vel).multiplyScalar(0.35).addScaledVector(fwd, -5), dir: fwd, n: 2 });
    } else if (active && !g.pedaling && this.puff <= 0) {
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
    const running = !g.pedaling && (active || g.mode === 'cut');
    this.cut = Math.max(0, this.cut - dt);
    if (active && running && this.gear && this.gear !== s.gear && speed > 3 && !p.reverse) {
      const up = s.gear > this.gear;
      if (up) this.cut = 0.13;
      audio.play('shift', { pos: g.viewPos, rate: up ? 1 : 0.84, gain: up ? 1 : 0.7 });
    }
    this.gear = active && running ? s.gear : 0;
    // The motor already fires at idle when fed zero. Unload it briefly as the next gear engages.
    const rpm = clamp((p.rpm - IDLE_RPM) / (1 - IDLE_RPM));
    const load = p.reverse ? g.w.input.drive.brake : p.throttle * (1 - smoothstep(0, 0.08, this.cut));
    audio.engine(running ? { rpm, load, speed, boost: s.boosting ? 1 : 0, level: g.progress.s.loadout.engine } : null);
    audio.tires(active ? this.slip : 0, s.surface, active ? planar : 0, s.wet, s.airTime === 0);
    const honk = g.w.input.horn && g.mode === 'drive' && active;
    if (honk !== this.horn) {
      this.horn = honk;
      if (honk && g.pedaling) audio.play('cycleBell', { pos: g.viewPos });
      else audio.horn(honk, g.progress.s.loadout.horn);
    }
    if (g.w.input.cruise !== this.cruise) {
      this.cruise = !this.cruise;
      if (active) audio.play(this.cruise ? 'uiSelect' : 'uiBack');
    }
    this.soundscape(camera.position, active);

    // Music breathes with the action.
    this.heat = damp(this.heat, clamp(speed / 24 + (g.stunts.active ? 0.3 : 0) + (s.boosting ? 0.3 : 0) + (g.runner ? 0.12 : 0)), 0.5, dt);
    this.musicT -= dt;
    if (this.musicT <= 0 && g.mode === 'drive' && g.radioOn) {
      this.musicT = 1;
      g.tuneRadio(clamp(0.3 + this.heat * 0.6 + g.festival * 0.25));
    }
  }

  /** Water flies when a wheel of ours, or a vehicle close by, drops into a flooded valeta. */
  private wade(eye: THREE.Vector3, planar: number) {
    const { g, fx, audio } = this;
    if (g.flood < 0.15) return;
    const before = this.wading, now = (this.wading = new Set<object>());
    const pass = (who: object, x: number, y: number, z: number, speed: number) => {
      if ((g.w.layout.bumpAt(x, z)?.rise ?? 0) >= 0) return;
      now.add(who);
      if (before.has(who) || speed < 1.5) return;
      v.set(x, y + 0.05, z);
      fx.emit('splash', v, { n: 4 + speed * 1.3, size: 0.3 + speed * 0.045, color: 0xcdd6d6 });
      audio.play('splash', { pos: v, gain: clamp(speed / 18, 0.12, 0.65), rate: 1.35 });
    };
    for (const w of g.sim.wheels) if (w.contact) pass(w, w.point.x, w.point.y, w.point.z, planar);
    for (const t of g.w.traffic?.list() ?? []) if (Math.hypot(t.x - eye.x, t.z - eye.z) < 45) pass(t, t.x, t.y, t.z, t.speed);
  }

  /** Listen from the lens, including when the title camera flies away from the parked motocar. */
  private soundscape(eye: THREE.Vector3, active: boolean) {
    const { g, audio } = this, { x, z } = eye, { layout, river, traffic } = g.w;
    const hour = Math.floor(g.hour);
    if (active && this.hour === hour - 1) {
      const gain = 0.45 * (1 - smoothstep(90, 270, eye.distanceTo(river.bell)));
      if (gain) audio.play('bell', { pos: river.bell, gain });
    }
    this.hour = hour;
    const town = (1 - smoothstep(560, 640, z)) * (1 - smoothstep(410, 540, Math.abs(x)));
    const lake = 1 - smoothstep(1, 1.9, Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz));
    const water = Math.max(1 - smoothstep(10, 110, z - bankZ(x)), smoothstep(-85, 0, x - lagoonX(z)) * 0.75, lake);
    const hall = layout.place('bumbodromo'), team = x < 0 ? 'garantido' : 'caprichoso';
    const event = layout.streetEvent;
    const band = event?.kind === 'rehearsal' && event.team === team ? event : null;
    const yard = layout.place(`curral_${team}`), source = band ?? yard;
    const near = 1 - smoothstep(32, 127, Math.hypot(x - source.x, z - source.z));
    const rehearsal = band ? 1 : clamp(g.night * 0.8 + g.festival * 0.4);
    const stands = 1 - smoothstep(65, 200, Math.hypot(x - hall.x, z - hall.z));
    const avenue = 1 - smoothstep(12, 60, Math.hypot(x, z - clamp(z, 194, 408)));
    const crowd = Math.max(near * (0.27 + 0.62 * rehearsal), stands * clamp(g.festival * 1.2), avenue * 0.78 * clamp(g.festival * 1.7 - 0.5));
    audio.ambience({
      river: water, forest: Math.max(1 - town, smoothstep(380, 520, Math.abs(x)) * 0.6),
      city: town * (1 - 0.65 * water), crowd, night: g.night, rain: g.lookRain, wind: 0.24 + 0.5 * g.lookRain,
      boats: river.boats, curral: near ? { team, x: source.x, z: source.z - (band ? 0 : 21), near, rehearsal } : undefined,
      traffic: active ? { vehicles: traffic?.list() ?? [], velocity: g.sim.vel, rival: g.runner?.rival } : undefined,
    });
  }
}
