/**
 * Street talk, sometimes just a wave or a bit of conversation overheard in passing.
 * One voice at a time: alarms interrupt business, and business interrupts small talk.
 * The lines live in chatter.ts.
 */
import * as THREE from 'three';
import type { Bystander, Doing, PersonHandle, PersonKind, Team, TrafficKind } from '../core/contracts';
import { tr, type Txt } from '../core/lang';
import { dist2 } from '../core/math';
import { hash, Rng } from '../core/rng';
import type { HudState } from '../ui/contracts';
import type { AccessoryId, CargoKind, PaintId } from '../vehicle/contracts';
import { AMBIENT, BLOCKED, COLLEAGUES, CURRAL_TALK, DODGED, EVENT_TALK, HIT, HONKED, SCRAPED, SMASHED } from './chatter';
import { Deck, type Rule } from './deck';
import type { Game } from './game';
import type { JobKind } from './types';

/** Who gets to interrupt whom. */
export const SMALL_TALK = 0, BUSINESS = 1, ALARM = 2;

/** Percentages per encounter: ordinary, contextual, joke. Across the six temperaments the other 55% is silence. */
const ODDS = {
  quiet:     [10,  4,  1],
  gossip:    [36, 16,  3],
  comedian:  [18, 12, 18],
  impatient: [18, 22,  3],
  friendly:  [39, 15,  2],
  fanatic:   [29, 21,  3],
};
type Trait = keyof typeof ODDS;
const traits = Object.keys(ODDS) as Trait[];
const personality = (seed: number) => traits[Math.floor(hash(seed) * traits.length)];

/** What somebody in the street sees and may comment on. */
export interface Moment {
  kind: PersonKind;
  doing: Doing;
  trait?: Trait;
  familiar?: boolean;
  /** The ox whose colours they wear, and whether it is the driver's. Only fans show. */
  team: Team | null;
  side: 'ours' | 'theirs' | null;
  /** Id of the landmark or shop they stand at, '' anywhere else. */
  place: string;
  hour: number;
  rain: boolean;
  /** The valetas are full. */
  flood: boolean;
  /** m/s */
  speed: number;
  drift: boolean;
  boost: boolean;
  /** About to fall apart; out of petrol; painted to be seen; with the radio on and speakers to match. */
  wreck: boolean;
  dry: boolean;
  flashy: boolean;
  wears: readonly AccessoryId[];
  loud: boolean;
  famous: boolean;
  /** Something fell off and is still lying there. */
  loose: boolean;
  /** ...or, being round, is still on its way somewhere. */
  runaway: CargoKind | null;
  /** What is in the bed right now. */
  load: CargoKind | null;
  riders: boolean;
  job: JobKind | null;
  racing: boolean;
  /** What was just knocked over (PROP_KINDS). */
  prop?: string;
}

/** Where a voice comes from. */
export interface Voice {
  /** Followed for as long as the balloon is up. */
  at: { x: number; y: number; z: number };
  /** Metres from there to just over the head. */
  up: number;
  /** For those the driver knows. A stranger is told by the tail of the balloon. */
  name?: string;
  color?: string;
  /** Sitting in the bed, right in the middle of the picture. */
  aboard?: boolean;
}

const FLASHY: PaintId[] = ['boto', 'onca', 'arara', 'festival', 'ouro'];
/** Minimum pause after a voice or an encounter that passed in silence. */
const PEACE = { wide: 5.5, touch: 7.5 };
/** Seconds before the same kind of incident is worth a comment again. */
const AGAIN = { dodge: 3.5, hit: 5, horn: 9, scrape: 13, blocked: 16, smash: 14, ride: 10, joke: 22, colleague: 45 };
/** Seconds a line stays up before something just as important may replace it. */
const HEARD = 1.8;

const v = new THREE.Vector3();

export class Banter {
  private speech: { id: number; voice: Voice; text: string; rank: number; minor: boolean; t: number; ends: number } | null = null;
  private count = 0;
  private peace = 2.5;
  private look = 0;
  private rest: Partial<Record<keyof typeof AGAIN, number>> = {};
  private readonly rng: Rng;
  private readonly street: Deck;
  private readonly gatherings = new Deck(new Rng(Date.now()));
  private familiar: number[] = [];
  private jokedAboutLoad = '';
  /** The last colleague greeted. */
  private met = -1;
  private places: { id: string; x: number; z: number; sin: number; cos: number; w: number; d: number }[];

  constructor(private g: Game, private deck: Deck) {
    const L = g.w.layout;
    // An extra passer-by should not change tomorrow's weather or the next job.
    this.rng = new Rng(L.seed);
    this.street = new Deck(this.rng);
    this.places = [
      ...L.places.map((p) => ({ id: p.id, x: p.x, z: p.z, sin: Math.sin(p.heading), cos: Math.cos(p.heading), w: p.w / 2 + 2, d: p.d / 2 + 7 })),
      ...L.shops.map((s) => ({ id: s.id, x: s.lot.x, z: s.lot.z, sin: Math.sin(s.lot.heading), cos: Math.cos(s.lot.heading), w: s.lot.width / 2 + 1, d: 6 })),
    ];
  }

  // ---------------------------------------------------------------- speaking

  /** Is there room for something of this importance? */
  private room(rank: number) {
    const s = this.speech;
    return this.g.mode === 'drive' && (!s || rank > s.rank || (rank === s.rank && s.t > HEARD));
  }

  private put(voice: Voice, line: Txt | string, rank: number, minor: boolean) {
    const text = tr(line, this.g.vars());
    this.speech = { id: ++this.count, voice, text, rank, minor, t: 0, ends: 1.6 + text.length * 0.055 };
  }

  /** One of `lines`, or exactly this. `minor`: the screen already says so some other way, see GameUi.toast. */
  say(voice: Voice, lines: readonly Txt[] | string, rank = BUSINESS, minor = false): boolean {
    if (!this.room(rank)) return false;
    this.put(voice, typeof lines === 'string' ? lines : this.deck.pick(lines), rank, minor);
    return true;
  }

  /** The line comes from whichever rule suits the moment. */
  draw<M>(voice: Voice, rules: readonly Rule<M>[], m: M, rank = BUSINESS): boolean {
    const line = this.room(rank) && this.deck.draw(rules, m, voice.name);
    if (line) this.put(voice, line, rank, false);
    return !!line;
  }

  /** Passengers, from their seats. */
  aboard(name: string, lines: readonly Txt[] | string, minor = false) {
    return this.say({ name, at: this.g.viewPos, up: 2, aboard: true }, lines, BUSINESS, minor);
  }

  /** Passengers on how it is being driven: not at every single bump. */
  ride(name: string, lines: readonly Txt[]) {
    this.once('ride', () => this.aboard(name, lines));
  }

  /** Nobody talks over a cut scene, and small talk waits `peace` seconds after it. */
  hush(peace = 2.5) {
    this.speech = null;
    this.peace = peace;
  }

  // ---------------------------------------------------------------- incidents

  private react(b: Bystander, rules: readonly Rule<Moment>[], rank: number, prop?: string) {
    return this.draw(voiceOf(b.who), rules, this.moment(b, prop), rank);
  }

  /** At most one comment on this for a while. */
  private once(what: keyof typeof AGAIN, say: () => boolean) {
    if (!this.rest[what] && say()) this.rest[what] = AGAIN[what];
  }

  dodged(who: PersonHandle, team: Team | null) {
    this.once('dodge', () => this.react({ who, team, doing: 'walk' }, DODGED, ALARM));
  }

  honked(who: PersonHandle, team: Team | null) {
    this.once('horn', () => {
      const event = this.eventAt(who);
      if (!event) return this.react({ who, team, doing: 'stand' }, HONKED, BUSINESS);
      if (!this.room(BUSINESS)) return false;
      this.put(voiceOf(who), this.gatherings.pick(EVENT_TALK[event.kind].horn), BUSINESS, false);
      return true;
    });
  }

  smashed(prop: string, x: number, z: number) {
    this.once('smash', () => {
      const b = this.g.w.peds?.witness(x, z, 14);
      return !!b && this.react(b, SMASHED, BUSINESS, prop);
    });
  }

  private driver(pos: THREE.Vector3): Voice {
    return { at: pos.clone(), up: 1.1 };
  }

  scraped(kind: TrafficKind, pos: THREE.Vector3) {
    this.once('scrape', () => this.say(this.driver(pos), [...SCRAPED.any, ...(SCRAPED[kind] ?? [])], BUSINESS));
  }

  hit(kind: TrafficKind, pos: THREE.Vector3) {
    this.once('hit', () => this.say(this.driver(pos), [...HIT.any, ...(HIT[kind] ?? [])], ALARM));
  }

  /** Somebody stuck behind a motocar that is not going anywhere. */
  blocked(pos: THREE.Vector3) {
    const p = this.g.sim.pos;
    if (Math.abs(this.g.sim.speed) < 3 && dist2(p.x, p.z, pos.x, pos.z) < 16) this.once('blocked', () => this.say(this.driver(pos), BLOCKED, BUSINESS));
  }

  // ---------------------------------------------------------------- small talk

  /** Both the speaker and driver must be by the gathering, not just in the same district. */
  private eventAt(who: PersonHandle) {
    const event = this.g.w.layout.streetEvent;
    if (!event) return null;
    const { x, z } = event, driver = this.g.sim.pos;
    return dist2(who.pos.x, who.pos.z, x, z) <= 32 && dist2(driver.x, driver.z, x, z) <= 42 ? event : null;
  }

  private pause() {
    this.peace = (this.g.device === 'touch' ? PEACE.touch : PEACE.wide) + this.rng.range(0, 2.5);
  }

  /** Only roll once somebody is actually in earshot. Even a silent encounter spends the opportunity. */
  private opportunity(trait: Trait): keyof typeof AMBIENT | null {
    this.pause();
    const s = this.g.sim, speed = Math.abs(s.speed);
    const busy = s.drifting || s.boosting || s.pose.airborne || Math.abs(s.pose.steer) * speed > 1.6;
    const attention = busy ? 0.15 : speed > 14 ? 0.3 : speed > 9 ? 0.6 : 1;
    const [ordinary, context, joke] = ODDS[trait], roll = this.rng.next() * 100 / attention;
    if (roll < ordinary) return 'ordinary';
    if (roll < ordinary + context) return 'context';
    if (roll < ordinary + context + joke && !this.rest.joke) {
      this.rest.joke = AGAIN.joke;
      return 'joke';
    }
    return null;
  }

  private overhear(b: Bystander) {
    const h = b.who, seed = h.look.seed, trait = personality(seed), event = this.eventAt(h);
    const s = this.g.sim;
    if (event && Math.abs(s.speed) < 14 && !s.drifting && !s.boosting && !s.pose.airborne) {
      const lines = EVENT_TALK[event.kind].street;
      const club = event.team && (!b.team || b.team === event.team) ? CURRAL_TALK[event.team] : [];
      this.pause();
      this.put(voiceOf(h), this.gatherings.pick(lines.concat(club)), SMALL_TALK, false);
      return;
    }
    const tone = this.opportunity(trait);
    const familiar = h.id >= 0 && this.familiar.includes(seed);
    if (h.id >= 0) this.familiar = [...this.familiar.filter((s) => s !== seed), seed].slice(-8);
    // engage() lends us a short greeting animation, then restores the pedestrian's own activity.
    if (b.doing === 'chat') h.anim = 'talk';
    if (!tone) {
      if (b.doing === 'carry') h.anim = 'carry';
      if (b.doing === 'stand' || b.doing === 'walk') {
        h.anim = trait === 'friendly' ? 'wave' : trait === 'fanatic' && h.look.kind === 'fan' ? 'cheer' : 'idle';
      }
      return;
    }
    const m = this.moment(b);
    m.trait = trait;
    m.familiar = familiar;
    if (tone === 'joke' && m.load && this.g.runner) {
      const id = this.g.runner.job.id;
      if (this.jokedAboutLoad === id) return;
      this.jokedAboutLoad = id;
    }
    const line = this.street.draw(AMBIENT[tone], m);
    if (line) this.put(voiceOf(h), line, SMALL_TALK, false);
  }

  step(dt: number) {
    for (const k in this.rest) if ((this.rest[k as keyof typeof AGAIN]! -= dt) <= 0) delete this.rest[k as keyof typeof AGAIN];
    const s = this.speech, g = this.g;
    if (s) {
      s.t += dt;
      if (s.t < s.ends) return;
      this.speech = null;
      this.pause();
    }
    this.peace -= dt;
    this.look -= dt;
    // While loading and unloading the floor belongs to the people doing business.
    if (this.peace > 0 || this.look > 0 || g.sim.locked || g.mode !== 'drive') return;
    this.look = 0.25;
    const { fov, aspect } = g.w.camera;
    const b = g.w.peds?.engage(g.sim.pos, g.sim.heading, g.sim.speed, Math.tan((fov * Math.PI) / 360) * aspect);
    if (b) this.overhear(b);
    else this.greet();
  }

  /** Those who live off the same trade say hello as they pass. */
  private greet() {
    const { pos, heading, speed } = this.g.sim, fx = Math.sin(heading), fz = Math.cos(heading);
    for (const o of this.g.w.traffic?.list() ?? []) {
      const lines = COLLEAGUES[o.kind], dx = o.x - pos.x, dz = o.z - pos.z, ahead = dx * fx + dz * fz;
      if (!lines || (o.id === this.met && this.rest.colleague) || ahead < 5 || ahead > 12 + Math.abs(speed) || Math.abs(dx * fz - dz * fx) > 6 || Math.cos(o.heading - heading) > -0.7) continue;
      this.met = o.id;
      this.rest.colleague = AGAIN.colleague;
      const tone = this.opportunity(personality(o.id));
      if (tone) this.put({ at: o, up: 2 }, this.street.pick(lines[tone]), SMALL_TALK, false);
      return;
    }
  }

  private placeAt(x: number, z: number): string {
    for (const p of this.places) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx * p.cos - dz * p.sin) < p.w && Math.abs(dx * p.sin + dz * p.cos) < p.d) return p.id;
    }
    return '';
  }

  private moment({ who, team, doing }: Bystander, prop?: string): Moment {
    const g = this.g, s = g.progress.s, r = g.runner, kind = who.look.kind ?? 'man';
    const fan = kind === 'fan' ? team : null, aboard = g.bay.aboard;
    return {
      kind, doing, team: fan, side: fan && (fan === g.team ? 'ours' : 'theirs'), place: this.placeAt(who.pos.x, who.pos.z), hour: g.hour, rain: g.rain > 0.35, flood: g.flood > 0.6,
      speed: Math.abs(g.sim.speed), drift: g.sim.drifting, boost: g.sim.boosting,
      wreck: s.health < 0.35, dry: s.fuel <= 0.005, flashy: FLASHY.includes(s.loadout.paint), wears: s.loadout.accessories, loud: g.radioOn && s.loadout.sound >= 2, famous: s.level >= 6 || s.finished,
      loose: g.bay.loose.length > 0, runaway: g.bay.runaway?.kind ?? null, load: aboard.length ? this.rng.pick(aboard).kind : null, riders: g.cabin.aboard > 0, job: r && r.phase !== 'go' ? r.job.kind : null, racing: r?.phase === 'race', prop,
    };
  }

  // ---------------------------------------------------------------- on screen

  /** Where the speaker's head is in the picture, for the balloon. */
  hud(camera: THREE.PerspectiveCamera): HudState['speech'] {
    const s = this.speech;
    if (!s) return null;
    const { at, up, name = '', color = '#ffc21c', aboard = false } = s.voice;
    camera.updateMatrixWorld();
    v.set(at.x, at.y + up, at.z).applyMatrix4(camera.matrixWorldInverse);
    // Already behind the lens: the voice comes from that side.
    const gone = v.z > -0.6;
    const x = gone ? (v.x < 0 ? -0.2 : 1.2) : v.applyMatrix4(camera.projectionMatrix).x * 0.5 + 0.5;
    return { id: s.id, name, text: s.text, color, aboard, minor: s.minor, x, y: gone ? 0.55 : 0.5 - v.y * 0.5 };
  }
}

/** Somebody standing (or sitting) in the street. */
export const voiceOf = (h: PersonHandle, name?: string, color?: string): Voice => ({ at: h.pos, up: h.anim === 'sit' ? 1.45 : h.look.kind === 'kid' ? 1.3 : 1.95, name, color });
