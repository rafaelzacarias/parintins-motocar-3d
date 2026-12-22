/** Beds that follow the neighbourhood, plus animals, boats and dogs that turn up at random. */
import { LoopVoice, type Rig } from './rig';
import { BIRDS } from './voices';

export interface AmbienceMix {
  river: number;
  forest: number;
  city: number;
  crowd: number;
  night: number;
  rain: number;
  wind: number;
}

const BEDS = ['river', 'forest', 'night', 'city', 'crowd', 'rain', 'wind'] as const;
type Bed = (typeof BEDS)[number];
const LEVEL: Record<Bed, number> = { river: 0.17, forest: 0.1, night: 0.13, city: 0.13, crowd: 0.26, rain: 0.24, wind: 0.17 };

const c01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0);

export class Ambience {
  private rig: Rig;
  private bus: GainNode;
  private beds: Record<Bed, LoopVoice>;
  private mix: AmbienceMix = { river: 0, forest: 0, city: 0, crowd: 0, night: 0, rain: 0, wind: 0 };
  private last = 0;
  private boatUntil = 0;

  constructor(rig: Rig) {
    this.rig = rig;
    this.bus = rig.ctx.createGain();
    this.bus.connect(rig.world);
    this.beds = Object.fromEntries(BEDS.map((k) => [k, new LoopVoice(rig, `bed:${k}`, this.bus)])) as Record<Bed, LoopVoice>;
  }

  set(a: AmbienceMix) {
    const m = this.mix;
    m.river = c01(a.river);
    m.forest = c01(a.forest);
    m.city = c01(a.city);
    m.crowd = c01(a.crowd);
    m.night = c01(a.night);
    m.rain = c01(a.rain);
    m.wind = c01(a.wind);
    // Rain drowns the small sounds; people go home at night.
    const hush = 1 - 0.55 * m.rain, bed = this.beds, L = LEVEL;
    bed.river.set(L.river * m.river * (1 - 0.3 * m.rain), 1, 0.4);
    bed.forest.set(L.forest * m.forest * (1 - m.night) * hush, 1, 0.5);
    bed.night.set(L.night * c01(m.forest + 0.35 * m.river + 0.15 * m.city) * m.night * hush, 1, 0.5);
    bed.city.set(L.city * m.city * (1 - 0.4 * m.night) * hush, 1, 0.4);
    bed.crowd.set(L.crowd * m.crowd, 1, 0.4);
    bed.rain.set(L.rain * m.rain, 1, 0.6);
    bed.wind.set(L.wind * m.wind, 0.8, 0.6);
  }

  /** Rolls the dice for wildlife; call a few times per second. */
  tick() {
    const now = this.rig.ctx.currentTime, dt = Math.min(0.5, now - this.last);
    this.last = now;
    if (dt <= 0 || this.rig.paused) return;
    const m = this.mix, day = (1 - m.night) * (1 - 0.8 * m.rain), odds = (perSecond: number) => Math.random() < perSecond * dt;
    if (odds(day * (0.42 * m.forest + 0.09 * m.city + 0.12 * m.river))) this.spot(`bird:${Math.floor(Math.random() * BIRDS)}`, 0.05, 0.13, 0.35);
    if (odds(day * 0.05 * m.forest)) this.spot(`macaw:${Math.floor(Math.random() * 2)}`, 0.05, 0.12, 0.4);
    if (odds(m.night * (0.4 * m.forest + 0.12 * m.river))) this.spot(`frog:${Math.floor(Math.random() * 3)}`, 0.04, 0.12, 0.2);
    if (odds(0.035 * m.city)) this.spot(`sfx:dog:${Math.floor(Math.random() * 3)}`, 0.04, 0.1, 0.3);
    if (now > this.boatUntil && odds(0.05 * m.river)) this.boat(now);
    if (odds(0.006 * m.river)) this.spot('sfx:boatHorn:0', 0.05, 0.09, 0.6);
  }

  private spot(id: string, lo: number, hi: number, wet: number) {
    const { ctx, bank } = this.rig, b = bank.get(ctx, id);
    if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(), send = ctx.createGain(), pan = this.panner(Math.random() * 1.8 - 0.9);
    src.buffer = b;
    src.playbackRate.value = 0.92 + Math.random() * 0.16;
    g.gain.value = lo + Math.random() * (hi - lo);
    send.gain.value = wet;
    src.connect(g).connect(pan).connect(this.bus);
    pan.connect(send).connect(this.rig.worldVerb);
    src.start();
    src.onended = () => [src, g, pan, send].forEach((n) => n.disconnect());
  }

  /** A river boat chugging from one side to the other. */
  private boat(now: number) {
    const { ctx, bank } = this.rig, b = bank.get(ctx, 'amb:popopo');
    if (!b) return;
    const len = 12 + Math.random() * 10, side = Math.random() < 0.5 ? -1 : 1, level = 0.08 + Math.random() * 0.08;
    const src = ctx.createBufferSource(), g = ctx.createGain(), pan = this.panner(-0.85 * side);
    src.buffer = b;
    src.loop = true;
    src.playbackRate.value = 0.85 + Math.random() * 0.4;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(level, now + len * 0.45);
    g.gain.linearRampToValueAtTime(0, now + len);
    if ('pan' in pan) pan.pan.linearRampToValueAtTime(0.85 * side, now + len);
    src.connect(g).connect(pan).connect(this.bus);
    src.start(now);
    src.stop(now + len);
    this.boatUntil = now + len + 6;
    src.onended = () => [src, g, pan].forEach((n) => n.disconnect());
  }

  private panner(p: number): StereoPannerNode | GainNode {
    if (!this.rig.ctx.createStereoPanner) return this.rig.ctx.createGain();
    const n = this.rig.ctx.createStereoPanner();
    n.pan.value = p;
    return n;
  }
}
