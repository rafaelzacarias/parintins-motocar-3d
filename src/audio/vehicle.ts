/** Continuous vehicle voices: engine, tyres, wind, horns. */
import type { HornType, Surface } from '../core/contracts';
import { ENGINE_PARAMS, engineWorkletSource } from './engine';
import { LoopVoice, type Rig, STALE } from './rig';

const clamp = (v: number, lo = 0, hi = 1) => (v > lo ? (v < hi ? v : hi) : lo);
const ramp = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const ENGINE_GAIN = 0.42;
/** Idle and top firing rates per tier; mirrors the kernel so that fallback loops can be pitch-matched. */
const FIRING = [[9.2, 60], [10.4, 67], [10.8, 73], [11.6, 82], [10, 78]];
const STEPS = [0, 20, 45, 72, 100];

export interface EngineState {
  rpm: number;
  load: number;
  speed: number;
  boost: number;
  level: number;
}

/** The kernel in an AudioWorklet; or, where that does not exist, cross-faded loops of the same kernel. */
export class EngineVoice {
  private rig: Rig;
  private bus: GainNode;
  private node: AudioWorkletNode | null = null;
  private params: Partial<Record<(typeof ENGINE_PARAMS)[number], AudioParam>> = {};
  private loops: { rpm: number; load: number; voice: LoopVoice }[] | null = null;
  private loopTier = -1;
  private useLoops = false;
  private whoosh: LoopVoice;
  private rpm = 0;
  private load = 0;
  private seen = 0;

  constructor(rig: Rig) {
    this.rig = rig;
    this.bus = rig.ctx.createGain();
    this.bus.gain.value = ENGINE_GAIN;
    this.bus.connect(rig.road);
    this.whoosh = new LoopVoice(rig, 'bed:wind', this.bus);
  }

  /** Loads the worklet; until it is ready (or if it never is) the engine stays silent or uses loops. */
  async start() {
    const { ctx } = this.rig;
    try {
      if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') throw new Error('no worklet');
      const url = URL.createObjectURL(new Blob([engineWorkletSource()], { type: 'application/javascript' }));
      try {
        await ctx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      this.node = new AudioWorkletNode(ctx, 'motocar-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
      for (const k of ENGINE_PARAMS) this.params[k] = this.node.parameters.get(k);
      this.node.connect(this.bus);
    } catch {
      this.useLoops = true;
    }
  }

  /** A game that stops sending frames (menu, loading hitch) must not leave the engine droning. */
  tick() {
    if (this.rig.ctx.currentTime - this.seen > STALE) this.set(null);
  }

  set(s: EngineState | null) {
    if (s) this.seen = this.rig.ctx.currentTime;
    if (this.node) {
      const p = this.params;
      p.gain!.value = s ? 1 : 0;
      if (!s) return;
      p.rpm!.value = clamp(s.rpm);
      p.load!.value = clamp(s.load);
      p.boost!.value = clamp(s.boost);
      p.level!.value = clamp(s.level, 0, 4);
      p.speed!.value = clamp(Math.abs(s.speed), 0, 60);
    } else if (this.useLoops) this.mixLoops(s);
  }

  private mixLoops(s: EngineState | null) {
    if (!s) {
      this.loops?.forEach((l) => l.voice.set(0));
      this.whoosh.set(0);
      return;
    }
    const tier = Math.round(clamp(s.level, 0, 4));
    if (tier !== this.loopTier) {
      this.loops?.forEach((l) => l.voice.release());
      this.loopTier = tier;
      this.loops = STEPS.flatMap((rpm) => [8, 100].map((load) => ({ rpm: rpm / 100, load, voice: new LoopVoice(this.rig, `engine:${tier}:${rpm}:${load}`, this.bus) })));
    }
    this.rpm += (clamp(s.rpm) - this.rpm) * 0.35;
    this.load += (clamp(s.load) - this.load) * 0.35;
    const [idle, top] = FIRING[tier], hz = (r: number) => idle + (top - idle) * r ** 1.12;
    let i = 0;
    while (i < STEPS.length - 2 && this.rpm * 100 > STEPS[i + 1]) i++;
    const mid = clamp((this.rpm * 100 - STEPS[i]) / (STEPS[i + 1] - STEPS[i])), lo = STEPS[i] / 100, hi = STEPS[i + 1] / 100;
    for (const l of this.loops!) {
      const near = l.rpm === lo ? Math.cos((mid * Math.PI) / 2) : l.rpm === hi ? Math.sin((mid * Math.PI) / 2) : 0;
      l.voice.set(near * Math.sqrt(l.load > 50 ? this.load : 1 - this.load), clamp(hz(this.rpm) / hz(l.rpm), 0.4, 2.4), 0.05);
    }
    this.whoosh.set(clamp(s.boost) * 0.5, 1.9);
  }
}

const ROLL: Record<Surface, [loop: string, gain: number, rate: number]> = {
  asphalt: ['asphalt', 0.17, 1], concrete: ['asphalt', 0.18, 1.12], dirt: ['dirt', 0.36, 1], sand: ['dirt', 0.24, 0.72],
  grass: ['grass', 0.26, 1], wood: ['wood', 0.44, 1], metal: ['metal', 0.27, 1], water: ['water', 0.36, 1],
};
/** How much rubber squeal and how much loose-ground slide each surface gives. */
const SKID: Record<Surface, [screech: number, slide: number, rate: number]> = {
  asphalt: [0.25, 0.04, 1], concrete: [0.25, 0.03, 1.09], metal: [0.15, 0.04, 1.25], wood: [0.13, 0.08, 0.8],
  dirt: [0, 0.34, 1], sand: [0, 0.3, 0.78], grass: [0, 0.24, 0.9], water: [0, 0.14, 0.8],
};

export class TyreVoice {
  private rollIds: string[] = [];
  private rolls: LoopVoice[] = [];
  private screech: LoopVoice;
  private slide: LoopVoice;
  private spray: LoopVoice;
  private wind: LoopVoice;
  private rig: Rig;
  private slip = 0;
  private seen = 0;

  constructor(rig: Rig) {
    this.rig = rig;
    this.screech = new LoopVoice(rig, 'tyre:screech', rig.road);
    this.slide = new LoopVoice(rig, 'tyre:slide', rig.road);
    this.spray = new LoopVoice(rig, 'tyre:spray', rig.world, { filter: true });
    this.wind = new LoopVoice(rig, 'bed:wind', rig.world, { filter: true });
  }

  tick() {
    if (this.rig.ctx.currentTime - this.seen <= STALE) return;
    for (const voice of this.rolls) voice.set(0);
    this.screech.set(0);
    this.slide.set(0);
    this.spray.set(0);
    this.wind.set(0);
  }

  set(slip: number, surface: Surface, speed: number, wet = 0, contact = true) {
    this.seen = this.rig.ctx.currentTime;
    const air = Math.abs(speed), v = contact ? air : 0, film = clamp(wet);
    const [id, level, rate] = ROLL[surface] ?? ROLL.asphalt, [sq, sl, sr] = SKID[surface] ?? SKID.asphalt;
    if (!this.rollIds.includes(id)) {
      this.rollIds.push(id);
      this.rolls.push(new LoopVoice(this.rig, `tyre:${id}`, this.rig.road));
    }
    const pace = id === 'wood' ? clamp(v / 8.5, 0.3, 2.1) : clamp(0.62 + v / 26, 0.6, 1.6);
    for (let i = 0; i < this.rolls.length; i++) {
      const here = this.rollIds[i] === id;
      this.rolls[i].set(here ? level * clamp(v / 15) ** 0.9 * (1 - 0.2 * film) : 0, here ? pace * rate : undefined, 0.07);
    }
    this.slip += (clamp(slip) - this.slip) * 0.4;
    const bite = ramp(0.16, 0.8, this.slip) * clamp(v / 4);
    this.screech.set(sq * bite * (1 - 0.62 * film), sr * (0.84 + 0.24 * this.slip + 0.05 * clamp(v / 25)), 0.045);
    this.slide.set(sl * bite, sr * (0.85 + 0.25 * clamp(v / 20)), 0.06);
    this.spray.set(film * ramp(1, 17, v) * (sq ? 0.22 : 0.11) * (1 + 0.35 * bite), 0.8 + clamp(v / 52), 0.08, 1400 + v * 340);
    this.wind.set(0.36 * clamp((air - 5) / 26) ** 1.6, 1.15, 0.15, 350 + air * 75);
  }
}

/** Held horns loop while the button is down; the moo and the riff always finish their phrase. */
export class HornVoice {
  private rig: Rig;
  private on = false;
  private type: HornType = 'bibi';
  private gain: GainNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  private until = 0;

  constructor(rig: Rig) {
    this.rig = rig;
  }

  set(on: boolean, type: HornType) {
    if (on === this.on && type === this.type) return;
    const was = this.on, held = this.type;
    this.on = on;
    this.type = type;
    if (was) this.release(held);
    if (on) this.press(type);
  }

  /** Lets a held phrase horn start over once it has finished. */
  tick() {
    if (this.on && (this.type === 'boi' || this.type === 'toada') && this.rig.ctx.currentTime > this.until + 0.12) this.press(this.type);
  }

  private press(type: HornType) {
    const { ctx, bank } = this.rig, now = ctx.currentTime, phrase = type === 'boi' || type === 'toada';
    if (phrase && now < this.until - 0.25) return;
    const b = bank.get(ctx, `horn:${type}`);
    if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(), send = ctx.createGain(), p = g.gain;
    src.buffer = b;
    src.connect(g).connect(this.rig.road);
    send.gain.value = type === 'barco' ? 0.4 : 0.14;
    g.connect(send).connect(this.rig.worldVerb);
    if (phrase) {
      p.value = type === 'boi' ? 0.42 : 0.6;
      src.playbackRate.value = type === 'boi' ? 0.96 + Math.random() * 0.08 : 1;
      this.until = now + b.duration;
      this.rig.duck(0.45, b.duration - 0.2);
    } else {
      src.loop = true;
      p.setValueAtTime(0, now);
      if (type === 'bibi') {
        // "bi-bi", then a steady beep for as long as the thumb stays down.
        for (const [t, v] of [[0, 0.4], [0.085, 0], [0.145, 0.43], [0.25, 0], [0.42, 0.37]]) p.setTargetAtTime(v, now + t, 0.006);
      } else {
        p.setTargetAtTime(0.68, now, 0.09);
        src.playbackRate.setValueAtTime(0.93, now);
        src.playbackRate.setTargetAtTime(1, now, 0.09);
        this.rig.duck(0.6, 0.8);
      }
    }
    src.start(now);
    src.onended = () => {
      src.disconnect();
      g.disconnect();
      send.disconnect();
    };
    this.src = src;
    this.gain = g;
    if (type === 'bibi') this.until = now + 0.26;
    else if (type === 'barco') this.until = now + 0.35;
  }

  private release(type: HornType) {
    if (type === 'boi' || type === 'toada' || !this.src || !this.gain) return;
    // A quick tap still gives the full double beep or a proper toot.
    const at = Math.max(this.rig.ctx.currentTime, this.until), tau = type === 'barco' ? 0.12 : 0.008;
    this.gain.gain.cancelScheduledValues(at);
    this.gain.gain.setTargetAtTime(0, at, tau);
    this.src.stop(at + tau * 8);
    this.src = this.gain = null;
  }
}
