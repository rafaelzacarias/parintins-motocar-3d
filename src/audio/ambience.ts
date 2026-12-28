/** Neighbourhood beds, moving traffic, the river fleet and occasional wildlife. */
import type { AmbienceMix, SoundPoint, Team } from '../core/contracts';
import { smoothstep } from '../core/math';
import type { OneShots } from './oneshots';
import type { BarClock } from './player';
import { LoopVoice, type Rig } from './rig';
import { TrafficVoices } from './traffic';
import { BIRDS } from './voices';

const BEDS = ['river', 'forest', 'night', 'city', 'crowd', 'rain', 'wind'] as const;
type Bed = (typeof BEDS)[number];
const LEVEL: Record<Bed, number> = { river: 0.17, forest: 0.1, night: 0.13, city: 0.13, crowd: 0.26, rain: 0.24, wind: 0.17 };

const c01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0);

export class Ambience {
  private rig: Rig;
  private bus: GainNode;
  private beds: Record<Bed, LoopVoice>;
  private traffic: TrafficVoices;
  private boat: LoopVoice;
  private band: { team: Team; clock?: BarClock; loop: LoopVoice } | null = null;
  private mix: AmbienceMix = { river: 0, forest: 0, city: 0, crowd: 0, night: 0, rain: 0, wind: 0 };
  private last = 0;
  private nextHorn = 5;

  constructor(rig: Rig, private shots: OneShots) {
    this.rig = rig;
    this.bus = rig.ctx.createGain();
    this.bus.connect(rig.world);
    this.beds = Object.fromEntries(BEDS.map((k) => [k, new LoopVoice(rig, `bed:${k}`, this.bus)])) as Record<Bed, LoopVoice>;
    this.traffic = new TrafficVoices(rig);
    this.boat = new LoopVoice(rig, 'amb:popopo', this.bus, { filter: true });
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
    this.traffic.set(a.traffic);
    this.fleet(a.boats);
    this.rig.enclosure(c01(0.65 * m.city * (1 - m.river) * (1 - m.forest) + 0.85 * m.crowd));
    // Rain drowns the small sounds; people go home at night.
    const hush = 1 - 0.55 * m.rain, bed = this.beds, L = LEVEL;
    bed.river.set(L.river * m.river * (1 - 0.3 * m.rain), 1, 0.4);
    bed.forest.set(L.forest * m.forest * (1 - m.night) * hush, 1, 0.5);
    bed.night.set(L.night * c01(m.forest + 0.35 * m.river + 0.15 * m.city) * m.night * hush, 1, 0.5);
    bed.city.set(L.city * m.city * (1 - 0.4 * m.night) * hush, 1, 0.4);
    const c = a.curral;
    m.curral = c;
    bed.crowd.set(L.crowd * m.crowd, 1, 0.4, 0, c ? this.rig.pan(c.x, c.z, 35) * c.near * 0.65 : 0);
    bed.rain.set(L.rain * m.rain, 1, 0.6);
    bed.wind.set(L.wind * m.wind, 0.8, 0.6);
  }

  /** The Batucada and Marujada play in the world, even with the radio switched off. */
  private rehearsal(clock?: BarClock) {
    const { rig } = this, c = rig.paused ? undefined : this.mix.curral;
    if (this.band && (!c || this.band.team !== c.team || (clock && clock !== this.band.clock))) {
      this.band.loop.release(0.18);
      this.band = null;
    }
    if (!c) return;
    if (!this.band) {
      const loop = new LoopVoice(rig, `curral:${c.team}`, rig.road, { filter: true, origin: clock?.origin ?? 0 });
      this.band = { team: c.team, clock, loop };
    }
    const rate = 1 / (this.band.clock?.seconds ?? 1);
    const level = (0.26 + 0.24 * c.rehearsal) * c.near;
    this.band.loop.set(level, rate, 0.19, 550 + 7400 * c.near ** 2, rig.pan(c.x, c.z, 32) * 0.78);
  }

  get bandLevel() {
    return this.band?.loop.audible ? this.mix.curral?.near ?? 0 : 0;
  }

  get rehearsalClock() {
    return this.band?.clock;
  }

  tick(clock?: BarClock) {
    const now = this.rig.ctx.currentTime, dt = Math.min(0.5, now - this.last);
    this.last = now;
    this.traffic.tick();
    this.rehearsal(clock);
    if (dt <= 0 || this.rig.paused) return;
    const m = this.mix, day = (1 - m.night) * (1 - 0.8 * m.rain), odds = (perSecond: number) => Math.random() < perSecond * dt;
    if (odds(day * (0.42 * m.forest + 0.09 * m.city + 0.12 * m.river))) this.spot(`bird:${Math.floor(Math.random() * BIRDS)}`, 0.05, 0.13, 0.35);
    if (odds(day * 0.05 * m.forest)) this.spot(`macaw:${Math.floor(Math.random() * 2)}`, 0.05, 0.12, 0.4);
    if (odds(m.night * (0.4 * m.forest + 0.12 * m.river))) this.spot(`frog:${Math.floor(Math.random() * 3)}`, 0.04, 0.12, 0.2);
    if (odds(0.035 * m.city)) this.spot(`sfx:dog:${Math.floor(Math.random() * 3)}`, 0.04, 0.1, 0.3);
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

  /** Follow the nearest sailing recreio. The Francesa and the lake get water but no phantom diesel. */
  private fleet(boats: AmbienceMix['boats']) {
    const { rig, mix } = this;
    let near: SoundPoint | undefined, dist = 320;
    if (boats && mix.river) for (const b of boats) {
      const d = Math.hypot(b.x - rig.lx, b.z - rig.lz);
      if (d < dist) {
        near = b;
        dist = d;
      }
    }
    if (!near) return this.boat.set(0, 1, 0.35);
    const level = mix.river * (1 - smoothstep(60, 320, dist));
    this.boat.set(0.23 * level, 1, 0.35, 380 + 1200 * level, rig.pan(near.x, near.z, 24));
    if (!rig.paused && level > 0.55 && rig.ctx.currentTime > this.nextHorn) {
      this.shots.play('boatHorn', near, 0.35);
      this.nextHorn = rig.ctx.currentTime + 35 + Math.random() * 30;
    }
  }

  private panner(p: number): StereoPannerNode | GainNode {
    if (!this.rig.ctx.createStereoPanner) return this.rig.ctx.createGain();
    const n = this.rig.ctx.createStereoPanner();
    n.pan.value = p;
    return n;
  }
}
