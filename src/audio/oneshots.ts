/** Fire-and-forget sound effects: random variants, 3D placement, voice limiting and ducking. */
import type { SfxName } from '../core/contracts';
import type { Rig } from './rig';
import { SFX } from './sfx';

const MAX_VOICES = 26;
const SOUND_SPEED = 340;

interface Voice {
  name: SfxName;
  src: AudioBufferSourceNode;
  gain: GainNode;
  end: number;
  loud: number;
}

export interface Pos {
  x: number;
  y: number;
  z: number;
}

/** Sounds whose blast arrives after the flash. */
const SLOW: Partial<Record<SfxName, true>> = { explosion: true, firework: true, thunder: true, bell: true, boatHorn: true };

export class OneShots {
  private rig: Rig;
  private live: Voice[] = [];
  private last = new Map<SfxName, { t: number; v: number }>();

  constructor(rig: Rig) {
    this.rig = rig;
  }

  play(name: SfxName, pos?: Pos, gain = 1, rate = 1) {
    const def = SFX[name], { ctx, bank } = this.rig;
    if (!def || !(gain > 0)) return;
    const now = ctx.currentTime, last = this.last.get(name);
    if (last && now - last.t < (def.gap ?? 0.04) && now >= last.t) return;

    let level = gain * def.gain, dist = 0;
    const near = def.near ?? 8;
    if (pos) {
      dist = Math.hypot(pos.x - this.rig.lx, pos.y - this.rig.ly, pos.z - this.rig.lz);
      if (level * (near / Math.max(near, dist)) < 0.008) return;
    }
    let v = last ? last.v : Math.floor(Math.random() * def.n);
    if (def.n > 1) v = (v + 1 + Math.floor(Math.random() * (def.n - 1))) % def.n;
    const b = bank.get(ctx, `sfx:${name}:${v}`);
    if (!b) return;
    this.last.set(name, { t: now, v });

    this.live = this.live.filter((x) => x.end > now);
    const same = this.live.filter((x) => x.name === name);
    if (same.length >= (def.max ?? 3)) this.steal(same[0]);
    if (this.live.length >= MAX_VOICES) this.steal(this.live.reduce((a, x) => (x.loud < a.loud ? x : a)));

    const vary = def.vary ?? 0;
    level *= vary ? 0.92 + Math.random() * 0.16 : 1;
    const speed = Math.min(4, Math.max(0.25, rate)) * (1 + vary * (Math.random() * 2 - 1));
    const at = now + (pos && SLOW[name] ? Math.min(0.7, dist / SOUND_SPEED) : 0);
    const src = ctx.createBufferSource(), g = ctx.createGain(), extra: AudioNode[] = [];
    src.buffer = b;
    src.playbackRate.value = speed;
    g.gain.value = level;
    let tail: AudioNode = src;
    if (dist > 35) {
      // Air swallows the highs of distant sounds.
      const air = ctx.createBiquadFilter();
      air.type = 'lowpass';
      air.frequency.value = Math.max(500, 15000 * Math.exp(-dist / 150));
      air.Q.value = 0.5;
      extra.push(air);
      tail = tail.connect(air);
    }
    tail = tail.connect(g);
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = near;
      p.rolloffFactor = 1.15;
      p.maxDistance = 1200;
      if (p.positionX) {
        p.positionX.value = pos.x;
        p.positionY.value = pos.y;
        p.positionZ.value = pos.z;
      } else p.setPosition(pos.x, pos.y, pos.z);
      extra.push(p);
      tail = tail.connect(p);
    }
    tail.connect(pos ? this.rig.world : this.rig.ui);
    if (def.verb) {
      const send = ctx.createGain();
      send.gain.value = def.verb * (1 + Math.min(1.5, dist / 60));
      extra.push(send);
      tail.connect(send).connect(pos ? this.rig.worldVerb : this.rig.uiVerb);
    }
    src.start(at);
    src.onended = () => {
      src.disconnect();
      g.disconnect();
      for (const n of extra) n.disconnect();
    };
    this.live.push({ name, src, gain: g, end: at + b.duration / speed, loud: level });
    if (def.duck && dist < near * 3) this.rig.duck(def.duck[0], def.duck[1] / speed, now);
  }

  private steal(v: Voice) {
    const now = this.rig.ctx.currentTime;
    v.gain.gain.setTargetAtTime(0, now, 0.012);
    v.src.stop(now + 0.08);
    this.live.splice(this.live.indexOf(v), 1);
  }
}
