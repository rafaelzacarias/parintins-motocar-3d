/** Moving mono sources. Only the closest few get audio nodes; the race opponent gets a lane of his own. */
import type { AmbienceMix, SoundPoint, TrafficKind, TrafficSource } from '../core/contracts';
import { clamp, smoothstep } from '../core/math';
import { LoopVoice, type Rig, STALE } from './rig';

type Traffic = NonNullable<AmbienceMix['traffic']>;
type Profile = [sound: string, gain: number, pitch: number, cruise: number];
const VOICES: Record<TrafficKind, Profile> = {
  motorbike: ['bike', 0.4, 1.08, 10], motocar: ['bike', 0.44, 0.85, 8],
  hatchback: ['car', 0.38, 1.04, 9], pickup: ['car', 0.41, 0.87, 8], minibus: ['car', 0.48, 0.7, 7],
  tricycle: ['cycle', 0.18, 0.86, 4], bicycle: ['cycle', 0.15, 1.05, 5],
};
const RIVAL: Profile = ['rival', 0.54, 1, 16];
const MAX = 4;
const RANGE = 52;

export class TrafficVoices {
  private live = new Map<number, LoopVoice>();
  private near: TrafficSource[] = [];
  private rival: LoopVoice;
  private seen = 0;

  constructor(private rig: Rig) {
    this.rival = new LoopVoice(rig, 'traffic:rival', rig.road, { filter: true });
  }

  tick() {
    if (this.rig.paused || this.rig.ctx.currentTime - this.seen > STALE) this.stop();
  }

  private stop() {
    for (const voice of this.live.values()) voice.release();
    this.live.clear();
    this.rival.release();
    this.near.length = 0;
  }

  set(t?: Traffic) {
    const { rig, near, live } = this;
    if (!t || rig.paused) return this.stop();
    this.seen = rig.ctx.currentTime;
    near.length = 0;
    const distance2 = (v: TrafficSource) => (v.x - rig.lx) ** 2 + (v.z - rig.lz) ** 2;
    for (const v of t.vehicles) if (distance2(v) < RANGE ** 2) near.push(v);
    if (near.length > MAX) {
      // Favour what is already playing so two neighbours at a junction don't keep stealing each other's slot.
      const rank = (v: TrafficSource) => distance2(v) * (live.has(v.id) ? 0.8 : 1);
      near.sort((a, b) => rank(a) - rank(b));
      near.length = MAX;
    }
    for (const [id, voice] of live) {
      if (near.some((v) => v.id === id)) continue;
      voice.release();
      live.delete(id);
    }
    for (const v of near) {
      const profile = VOICES[v.kind];
      let voice = live.get(v.id);
      if (!voice) {
        voice = new LoopVoice(rig, `traffic:${profile[0]}`, rig.road, { filter: true });
        live.set(v.id, voice);
      }
      this.pass(voice, profile, v, v.heading, v.speed, t.velocity);
    }
    const r = t.rival;
    if (r) this.pass(this.rival, RIVAL, r.pos, r.heading, r.speed, t.velocity);
    else this.rival.release();
  }

  private pass(voice: LoopVoice, [sound, gain, pitch, cruise]: Profile, p: SoundPoint, heading: number, speed: number, velocity: Traffic['velocity']) {
    const rig = this.rig, dx = p.x - rig.lx, dz = p.z - rig.lz;
    const d = Math.hypot(dx, p.y + 0.65 - rig.ly, dz, 1.5);
    const proximity = (1 - smoothstep(24, RANGE, d)) / Math.hypot(1, d / 8);
    const effort = clamp(Math.abs(speed) / cruise, 0, 1.5), pedal = sound === 'cycle';
    // Doppler from radial velocities, not frame deltas: camera cuts and respawns never bend pitch.
    const listener = (dx * velocity.x + dz * velocity.z) / d;
    const source = speed * (dx * Math.sin(heading) + dz * Math.cos(heading)) / d;
    const doppler = clamp((340 + listener) / (340 + source), 0.82, 1.22);
    const rate = pitch * (pedal ? Math.max(0.3, effort) : 0.51 + 0.53 * effort) * doppler;
    const level = gain * proximity * (pedal ? clamp(effort) : 0.45 + 0.55 * clamp(effort));
    voice.set(level, rate, 0.05, 540 + 7000 * proximity, rig.pan(p.x, p.z, 2.4));
  }
}
