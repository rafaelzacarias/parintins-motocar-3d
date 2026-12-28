/** Plays compiled tunes with a look-ahead scheduler, layers that follow the intensity, and cross-fades on the beat. */
import type { MusicTrack } from '../core/contracts';
import { compose, type NoteEv, type Tune } from './compose';
import { Radio, type LoadSong } from './radio';
import type { Rig } from './rig';

type Track = Exclude<MusicTrack, 'none'>;

/** Loudness trims so that every tune sits at the same level (festival a touch above). */
const TRIM: Record<Track, number> = { menu: 0.62, garage: 0.62, city: 0.54, river: 0.61, race: 0.57, festival: 0.56 };
const FADE = 1.2;

export interface BarClock {
  origin: number;
  seconds: number;
}

const tunes = new Map<Track, Tune>();
export const tuneOf = (t: Track): Tune => {
  let x = tunes.get(t);
  if (!x) tunes.set(t, (x = compose(t)));
  return x;
};

interface Strip {
  input: GainNode;
  pan: StereoPannerNode | null;
  send: GainNode | null;
  /** Current target weight from the arrangement and speaker upgrade. */
  weight: number;
}

class Deck {
  readonly track: Track;
  readonly tune: Tune;
  readonly clock: BarClock;
  private rig: Rig;
  private out: GainNode;
  private verb: GainNode;
  private strips: Strip[];
  /** Context time of the tune's first beat (moves forward a full length on every repeat). */
  private origin: number;
  private next = 0;
  private stopAt = Infinity;
  dead = false;

  constructor(rig: Rig, track: Track, at: number, from: number, fadeIn: number, intensity: number, speakers: number) {
    const { ctx } = rig;
    this.rig = rig;
    this.track = track;
    this.tune = tuneOf(track);
    this.origin = at - from;
    this.clock = { origin: this.origin, seconds: 2 * this.tune.beat };
    this.next = this.tune.events.findIndex((e) => e.t >= from - 0.001);
    this.out = ctx.createGain();
    this.verb = ctx.createGain();
    for (const g of [this.out, this.verb]) {
      g.gain.value = fadeIn > 0 ? 0 : TRIM[track];
      if (fadeIn > 0) g.gain.setTargetAtTime(TRIM[track], at, fadeIn / 3.6);
    }
    this.out.connect(rig.music);
    this.verb.connect(rig.musicVerb);
    this.strips = this.tune.channels.map(({ mix }) => {
      const input = ctx.createGain();
      let tail: AudioNode = input, pan: StereoPannerNode | null = null, send: GainNode | null = null;
      if (mix.pan && ctx.createStereoPanner) {
        pan = ctx.createStereoPanner();
        input.connect(pan);
        tail = pan;
      }
      tail.connect(this.out);
      if (mix.verb) {
        send = ctx.createGain();
        send.gain.value = mix.verb;
        tail.connect(send).connect(this.verb);
      }
      return { input, pan, send, weight: 0 };
    });
    this.balance(intensity, speakers, true);
  }

  private weigh(mix: { from?: number; full?: number }, x: number) {
    if (mix.from === undefined) return 1;
    const t = Math.min(1, Math.max(0, (x - mix.from) / Math.max(0.01, (mix.full ?? 1) - mix.from)));
    return t * t * (3 - 2 * t);
  }

  balance(x: number, speakers: number, initial = false) {
    const now = this.rig.ctx.currentTime;
    this.tune.channels.forEach(({ name, mix }, i) => {
      // Bigger boxes bring out the bass and the drum heads, not just a louder version of the same mix.
      const body = name === 'baixo' ? 0.48 : name === 'tambores' ? 0.26 : name === 'coro' ? 0.18 : 0;
      const s = this.strips[i], w = this.weigh(mix, x) * (1 + body * speakers);
      if (s.pan && mix.pan) {
        const pan = mix.pan * (1 + 0.6 * speakers);
        if (initial) s.pan.pan.value = pan;
        else if (Math.abs(s.pan.pan.value - pan) > 0.005) s.pan.pan.setTargetAtTime(pan, now, 0.2);
      }
      if (!initial && Math.abs(w - s.weight) < 0.01) return;
      s.weight = w;
      if (initial) s.input.gain.value = mix.gain * w;
      else s.input.gain.setTargetAtTime(mix.gain * w, now, 0.55);
    });
  }

  /** First beat at or after `t`. */
  beatAfter(t: number) {
    return this.origin + Math.ceil((t - this.origin) / this.tune.beat - 1e-6) * this.tune.beat;
  }

  /** Start of the section that follows the current position, for resuming later. */
  nextSection() {
    const pos = this.rig.ctx.currentTime - this.origin;
    return this.tune.starts.find((s) => s > pos) ?? 0;
  }

  fadeOut(at: number) {
    this.stopAt = at + FADE;
    for (const g of [this.out, this.verb]) g.gain.setTargetAtTime(0, at, FADE / 3.6);
  }

  pump(until: number) {
    const now = this.rig.ctx.currentTime;
    if (now > this.stopAt + 0.6) {
      this.close();
      return;
    }
    const horizon = Math.min(until, this.stopAt), { events, length } = this.tune;
    for (;;) {
      if (this.next >= events.length) {
        this.next = 0;
        this.origin += length;
      }
      const e = events[this.next], t = this.origin + e.t;
      if (t >= horizon) break;
      this.next++;
      // Late notes (a stalled tab) are dropped rather than bunched together; silent layers cost nothing.
      if (t > now - 0.03 && this.strips[e.ch].weight > 0) this.fire(e, Math.max(now, t));
    }
  }

  private fire(e: NoteEv, t: number) {
    const { ctx, bank } = this.rig, b = bank.get(ctx, e.id);
    if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b;
    src.playbackRate.value = e.rate;
    src.loop = e.loop;
    if (e.att) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(e.gain, t + e.att);
    } else g.gain.value = e.gain;
    src.connect(g).connect(this.strips[e.ch].input);
    src.start(t);
    if (e.dur) {
      g.gain.setTargetAtTime(0, t + e.dur, e.rel);
      src.stop(t + e.dur + e.rel * 7);
    }
    src.onended = () => {
      src.disconnect();
      g.disconnect();
    };
  }

  private close() {
    this.dead = true;
    for (const s of this.strips) {
      s.input.disconnect();
      s.pan?.disconnect();
      s.send?.disconnect();
    }
    this.out.disconnect();
    this.verb.disconnect();
  }
}

export class MusicPlayer {
  private rig: Rig;
  private radio?: Radio;
  private decks: Deck[] = [];
  private live: Deck | null = null;
  private want: MusicTrack = 'none';
  private level = 0.7;
  private speakers = 0;
  /** The radio returns at the next section instead of repeating the intro after each visit to the garage. */
  private resume: Partial<Record<Track, number>> = {};

  constructor(rig: Rig, loadSong?: LoadSong) {
    this.rig = rig;
    if (loadSong) this.radio = new Radio(rig, loadSong);
  }

  get clock() {
    return this.radio?.clock ?? this.live?.clock;
  }

  get nowPlaying() {
    return this.radio?.nowPlaying ?? null;
  }

  set(track: MusicTrack, intensity = this.level, speakers = 0) {
    const strength = Number.isFinite(speakers) ? Math.min(1, Math.max(0, speakers / 3)) : 0;
    if (strength !== this.speakers || Math.abs(intensity - this.level) > 0.005) {
      this.speakers = strength;
      if (Number.isFinite(intensity)) this.level = Math.min(1, Math.max(0, intensity));
      if (this.live?.track === track) this.live.balance(this.level, this.speakers);
    }
    if (track === this.want) return;
    this.want = track;
    if (track !== 'none') this.rig.bank.request(tuneOf(track).ids, true);
    this.change();
  }

  /** Switches decks once every sample of the wanted tune is ready. */
  private change() {
    let track = this.want;
    if (track === 'city' || track === 'river') {
      if (this.radio?.tune(this.level, this.speakers)) track = 'none';
    } else this.radio?.stop();
    const playing = this.live?.track ?? 'none';
    if (playing === track) return;
    if (track !== 'none' && !this.rig.bank.allReady(tuneOf(track).ids)) return;
    const now = this.rig.ctx.currentTime + 0.06, old = this.live, at = old && track !== 'none' ? old.beatAfter(now) : now;
    if (old) {
      if (old.track === 'city' || old.track === 'river') this.resume[old.track] = old.nextSection();
      old.fadeOut(at);
    }
    this.live = null;
    if (track === 'none') return;
    this.live = new Deck(this.rig, track, at, this.resume[track] ?? 0, old ? FADE : 0, this.level, this.speakers);
    this.decks.push(this.live);
  }

  pump(ahead: number) {
    this.change();
    const until = this.rig.ctx.currentTime + ahead;
    for (const d of this.decks) d.pump(until);
    if (this.decks.some((d) => d.dead)) this.decks = this.decks.filter((d) => !d.dead);
  }
}
