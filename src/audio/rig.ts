/**
 * The mixing desk: buses, reverb, ducking, pause filter and the output limiter. Works on any BaseAudioContext, so the
 * bench can run the very same desk through an OfflineAudioContext.
 *
 *   road   (vehicles, street reflections) -> world   -+
 *   world  (ambience, positional sfx)                -+
 *   ui     (interface and reward sounds)             -+- sfx fader -+
 *   music  (tunes) - duck - pause filter - music fader -------------+- master - glue - soft clip - out
 *   sends  -------------- shared convolution reverb ----------------+
 */
import type { Bank } from './bank';

/** Seconds without a frame after which continuous vehicle voices fade out. */
export const STALE = 1.2;

/** Unity up to 0.8, then bends smoothly and never exceeds 0.97. Input is pre-scaled by 1/2 to accept +6 dB overs. */
function softClip(): Float32Array<ArrayBuffer> {
  const n = 4097, c = new Float32Array(n), knee = 0.8, top = 0.17;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 4 - 2, a = Math.abs(x);
    c[i] = Math.sign(x) * (a <= knee ? a : knee + top * Math.tanh((a - knee) / top));
  }
  return c;
}

export class Rig {
  readonly ctx: BaseAudioContext;
  readonly bank: Bank;
  readonly world: GainNode;
  readonly road: GainNode;
  readonly ui: GainNode;
  readonly music: GainNode;
  /** Reverb sends; they follow the same faders and pause state as their dry buses. */
  readonly worldVerb: GainNode;
  readonly uiVerb: GainNode;
  readonly musicVerb: GainNode;
  /** Listener position, for voices that need their distance before they start. */
  lx = 0;
  ly = 0;
  lz = 0;
  private rightX = 1;
  private rightZ = 0;
  paused = false;

  private masterFader: GainNode;
  private sfxFader: GainNode;
  private musicFader: GainNode;
  private sfxSend: GainNode;
  private musicSend: GainNode;
  private duckGain: GainNode;
  private backdrop: GainNode;
  private hush: BiquadFilterNode;
  private hall: ConvolverNode;
  private hallId: string;
  private reflections: GainNode;
  private space = 0;
  private duckLevel = 1;
  private duckUntil = 0;
  private floor = 1;
  private effects = 1;

  constructor(ctx: BaseAudioContext, bank: Bank) {
    this.ctx = ctx;
    this.bank = bank;
    const g = (to: AudioNode, v = 1) => {
      const n = ctx.createGain();
      n.gain.value = v;
      n.connect(to);
      return n;
    };
    const clip = ctx.createWaveShaper();
    clip.curve = softClip();
    clip.connect(ctx.destination);
    // With these settings the compressor adds a make-up gain of 1.192; the trim removes it and halves for the clipper.
    const trim = g(clip, 0.5 / 1.192);
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -4;
    glue.knee.value = 4;
    glue.ratio.value = 16;
    glue.attack.value = 0.002;
    glue.release.value = 0.16;
    glue.connect(trim);
    this.masterFader = g(glue);
    this.sfxFader = g(this.masterFader);
    this.musicFader = g(this.masterFader);
    this.world = g(this.sfxFader);
    this.ui = g(this.sfxFader);
    this.hush = ctx.createBiquadFilter();
    this.hush.type = 'lowpass';
    this.hush.frequency.value = 20000;
    this.hush.Q.value = 0.5;
    this.hush.connect(this.musicFader);
    this.backdrop = g(this.hush);
    this.duckGain = g(this.backdrop);
    this.music = g(this.duckGain);

    // Unlike ordinary samples, a convolution impulse must match the output device's sample rate.
    this.hallId = `verb:hall:${ctx.sampleRate}`;
    bank.request([this.hallId], true);
    this.hall = ctx.createConvolver();
    this.hall.connect(this.masterFader);
    this.sfxSend = g(this.hall);
    this.musicSend = g(this.hall);
    this.worldVerb = g(this.sfxSend);
    this.uiVerb = g(this.sfxSend);
    this.musicVerb = g(this.musicSend);

    // Two unequal paths off the houses. Keep the direct sound centred and the reflections out of the radio.
    this.road = g(this.world);
    this.reflections = g(this.worldVerb, 0);
    const walls = ctx.createBiquadFilter();
    walls.type = 'lowpass';
    walls.frequency.value = 2800;
    this.road.connect(walls).connect(this.reflections);
    if (ctx.createStereoPanner) for (const side of [-1, 1]) {
      const bounce = ctx.createDelay(0.1), pan = ctx.createStereoPanner();
      bounce.delayTime.value = side < 0 ? 0.031 : 0.053;
      pan.pan.value = side * 0.82;
      this.reflections.connect(bounce).connect(pan).connect(this.world);
    }
  }

  /** Loads the impulse response as soon as it is baked. */
  tick() {
    if (!this.hall.buffer) {
      const b = this.bank.get(this.ctx, this.hallId);
      if (b) this.hall.buffer = b;
    }
  }

  /** Open water and countryside have almost no slapback; the stands reflect even more than a street. */
  enclosure(amount: number) {
    if (Math.abs(this.space - amount) < 0.02) return;
    this.space = amount;
    this.reflections.gain.setTargetAtTime(0.15 * amount, this.ctx.currentTime, 0.28);
  }

  volumes(master: number, music: number, sfx: number) {
    const curve = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) ** 1.5 : 1), t = this.ctx.currentTime;
    const set = (fader: GainNode, v: number) => {
      if (!t) fader.gain.value = v;
      else fader.gain.setTargetAtTime(v, t, 0.03);
    };
    this.effects = curve(sfx);
    set(this.masterFader, curve(master));
    set(this.musicFader, curve(music));
    set(this.sfxFader, this.effects);
    set(this.sfxSend, this.effects);
    set(this.musicSend, curve(music));
  }

  /** The world falls silent; the music keeps playing as if through the wall. */
  pause(p: boolean) {
    if (p === this.paused) return;
    this.paused = p;
    const t = this.ctx.currentTime;
    this.world.gain.setTargetAtTime(p ? 0 : 1, t, p ? 0.05 : 0.12);
    this.worldVerb.gain.setTargetAtTime(p ? 0 : 1, t, 0.05);
    this.hush.frequency.setTargetAtTime(p ? 620 : 20000, t, p ? 0.09 : 0.14);
    this.music.gain.setTargetAtTime(p ? 0.8 : 1, t, 0.1);
    this.musicVerb.gain.setTargetAtTime(p ? 0.5 : 1, t, 0.1);
  }

  /** Pushes the music down to `level` for `seconds`. A weaker duck never overrides a stronger one. */
  duck(level: number, seconds: number, at = this.ctx.currentTime) {
    if (!this.effects || (at < this.duckUntil && level >= this.duckLevel)) return;
    this.duckLevel = level;
    this.duckUntil = at + seconds;
    const p = this.duckGain.gain;
    p.cancelScheduledValues(at);
    p.setTargetAtTime(level, at, 0.03);
    p.setTargetAtTime(1, at + seconds, 0.35);
  }

  /** Make room for the gas jingle and passing drum sections without cancelling a short reward duck. */
  duckFloor(level: number) {
    const target = this.paused ? 1 : 1 - (1 - level) * Math.min(1, 2 * this.effects);
    if (target === this.floor || (target !== 1 && Math.abs(target - this.floor) < 0.01)) return;
    this.floor = target;
    this.backdrop.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  listener(px: number, py: number, pz: number, fx: number, fy: number, fz: number) {
    this.lx = px;
    this.ly = py;
    this.lz = pz;
    const horizontal = Math.hypot(fx, fz);
    if (horizontal > 0.001) {
      this.rightX = -fz / horizontal;
      this.rightZ = fx / horizontal;
    }
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = px;
      l.positionY.value = py;
      l.positionZ.value = pz;
      l.forwardX.value = fx;
      l.forwardY.value = fy;
      l.forwardZ.value = fz;
    } else {
      l.setPosition(px, py, pz);
      l.setOrientation(fx, fy, fz, 0, 1, 0);
    }
  }

  /** Equal-power pan in camera space. Wide sources wrap around the listener instead of jumping sides. */
  pan(x: number, z: number, width: number) {
    const dx = x - this.lx, dz = z - this.lz;
    return (dx * this.rightX + dz * this.rightZ) / Math.hypot(dx, dz, width);
  }
}

/** A looping sound that only exists in the graph while it can be heard. */
export class LoopVoice {
  private rig: Rig;
  private id: string;
  private to: AudioNode;
  private src: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  private pan: StereoPannerNode | null = null;
  private g = 0;
  private r = 1;
  private c = 0;
  private p = 0;
  private idle = 0;

  constructor(rig: Rig, id: string, to: AudioNode, private options: { filter?: boolean; origin?: number } = {}) {
    this.rig = rig;
    this.id = id;
    this.to = to;
  }

  get audible() {
    return this.g > 0;
  }

  /** Call at frame rate; writes to the graph only when something changed audibly. */
  set(gain: number, rate = 1, tau = 0.06, cutoff = 0, pan?: number) {
    const { ctx } = this.rig, now = ctx.currentTime;
    const g = gain > 0.0015 ? gain : 0;
    if (!this.src) {
      if (!g) return;
      const b = this.rig.bank.get(ctx, this.id);
      if (!b) return;
      this.gain = ctx.createGain();
      this.gain.gain.value = 0;
      if (pan !== undefined && ctx.createStereoPanner) {
        this.pan = ctx.createStereoPanner();
        this.pan.pan.value = this.p = pan;
        this.gain.connect(this.pan).connect(this.to);
      } else this.gain.connect(this.to);
      this.src = ctx.createBufferSource();
      this.src.buffer = b;
      this.src.loop = true;
      this.src.playbackRate.value = this.r = rate;
      if (this.options.filter) {
        this.tone = ctx.createBiquadFilter();
        this.tone.type = 'lowpass';
        this.tone.frequency.value = this.c = cutoff || 20000;
        this.src.connect(this.tone).connect(this.gain);
      } else this.src.connect(this.gain);
      const { src, tone, gain: level, pan: stereo } = this;
      src.onended = () => {
        src.disconnect();
        tone?.disconnect();
        level.disconnect();
        stereo?.disconnect();
      };
      // World music joins mid-phrase, even when the bank finishes baking it a few beats late.
      const { origin } = this.options;
      const phase = origin !== undefined ? ((now - origin) * rate) % b.duration : this.id === 'jingle' || this.id.startsWith('horn') ? 0 : Math.random() * b.duration;
      this.src.start(now, phase < 0 ? phase + b.duration : phase);
      this.g = 0;
    }
    if (Math.abs(g - this.g) > 0.02 * Math.max(g, this.g)) {
      this.gain!.gain.setTargetAtTime(g, now, tau);
      if (!g) this.idle = now + tau * 7 + 0.4;
      this.g = g;
    }
    if (g && Math.abs(rate - this.r) > 0.004) this.src.playbackRate.setTargetAtTime((this.r = rate), now, 0.05);
    if (cutoff && this.tone && Math.abs(cutoff - this.c) > 0.02 * this.c) this.tone.frequency.setTargetAtTime((this.c = cutoff), now, 0.08);
    if (pan !== undefined && this.pan && Math.abs(pan - this.p) > 0.01) this.pan.pan.setTargetAtTime((this.p = pan), now, 0.03);
    if (!this.g && now > this.idle) this.release(0);
  }

  /** Retiring a voice for good: finish the fade even if no further frames arrive. */
  release(tau = 0.07) {
    if (!this.src) return;
    const now = this.rig.ctx.currentTime;
    if (tau) this.gain!.gain.setTargetAtTime(0, now, tau);
    this.src.stop(now + 7 * tau);
    this.g = 0;
    this.src = this.gain = this.tone = this.pan = null;
  }
}
