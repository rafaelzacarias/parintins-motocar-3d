/** The game: modes, day cycle, open-world zones, story and the glue between simulation, UI, audio and effects. */
import * as THREE from 'three';
import type { MarkerSpec, PersonHandle, Team } from '../core/contracts';
import { FUEL_PRICE } from '../core/fuel';
import { tr, type Txt } from '../core/lang';
import { angleDiff, clamp, damp, dist2, headingOf, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import type { Action } from '../core/input';
import { GROUP, STEP } from '../physics/physics';
import { PIN_COLOR, type DaySummary, type HudState, type JobResult, type MapPin, type ShopState } from '../ui/contracts';
import { CargoBay, type BayItem } from '../vehicle/cargobay';
import { CARGO, type AccessoryId } from '../vehicle/contracts';
import { defaultLook, type DriverLook } from '../vehicle/look';
import { MotocarSim } from '../vehicle/sim';
import { PEDAL_TUNE, STOCK } from '../vehicle/tune';
import type { Place } from '../world/layout';
import { BOUNDS, ENSAIO_END } from '../world/layout';
import { WATER_Y } from '../world/terrain';
import { Banter } from './banter';
import { Cabin } from './cabin';
import { CameraRig } from './camera';
import { tint } from './cast';
import { NEWS, PAX, RADIO } from './chatter';
import { JOBS, PROLOGUE, RESCUE, SPEAKERS, STORY, TEAM_INFO, type Line, type StoryMission } from './data';
import { Deck } from './deck';
import { Doorsteps } from './doorsteps';
import { lastWords } from './farewells';
import { DayGoals } from './goals';
import { GOODS } from './goods';
import { headline, historyForDay, radioNews, recordJob, recordLoss, rememberCustomer, storyOutro } from './history';
import type { RequestKind } from './requests';
import { APART, clear, JobBoard, lockReason, makeJob, measure, stepAside, type Job, type JobContext } from './jobs';
import { gatheringAt, StreetLife, type Gathering } from './streetLife';
import type { Track, World } from './ports';
import { newSave, Progress } from './progress';
import { Runner } from './runner';
import { Stunts } from './stunts';
import { Tutorial, type Device } from './tutorial';
import { UPGRADES } from './data';
import type { Difficulty, UpgradeId } from './types';

export type Mode = 'title' | 'drive' | 'shop' | 'cut' | 'summary';

const T = (pt: string, en: string): Txt => ({ pt, en });
const looseId = (i: BayItem) => `loose${i.id}`;
const TX = {
  day: T('Dia {n}', 'Day {n}'),
  pick: T('Escolhe um frete', 'Pick a job'),
  pickD: T('Escolhe um no mapa ou abre o Zap', 'Pick one on the map or open Zap'),
  mission: T('Missão: {t}', 'Mission: {t}'),
  pin: T('Teu destino no mapa', 'Your pin on the map'),
  pinHere: T('Chegou: {p}', 'You have arrived: {p}'),
  pinGone: T('Esse frete já foi. Tirei o pino do mapa', 'That job is gone, and so is your pin'),
  take: T('Pegar: {t} · R$ {p}', 'Take: {t} · R$ {p}'),
  garage: T('Entrar na oficina', 'Enter the workshop'),
  fuel: T('Segure para abastecer · R$ {p}/L', 'Hold to refuel · R$ {p}/L'),
  full: T('Tanque cheio!', 'Tank full!'),
  noMoney: T('Sem grana pra isso', "Can't afford that"),
  empty: T('Acabou a gasolina! Aperta {k} pra chamar socorro (R$ {p})', 'Out of fuel! Press {k} to call for help (R$ {p})'),
  rescue: T('Chamar socorro · R$ {p}', 'Call for help · R$ {p}'),
  rescued: T('O Bodó chegou com um galão. Bora!', 'Bodó showed up with a jerrycan. Go!'),
  stuck: T('Pres{o|a}? Volta pra rua', 'Stuck? Back to the road'),
  lowFuel: T('Tanque na reserva! Tem posto no mapa', 'Running on fumes! Fuel stations are on the map'),
  broke: T('O motocar tá um caco. Conserta na oficina!', 'The motocar is a wreck. Get it repaired!'),
  river: T('Resgatado do rio! O boto mandou lembrança', 'Fished out of the river! The dolphin says hi'),
  late: T('Fim do expediente!', 'End of the working day!'),
  lastChance: T('Cancela em {n}s', 'Cancels in {n}s'),
  storm: T('Lá vem toró! Vai devagar que a pista fica lisa', 'Storm coming! Watch the wet road'),
  feather: T('Pena encontrada! {n}/{m}', 'Feather found! {n}/{m}'),
  feathersAll: T('Todas as penas! Pintura Ouro liberada', 'All feathers found! Gold paint unlocked'),
  unlock: T('Novo frete: {t}', 'New job: {t}'),
  menu: T('No cardápio: {t}', 'On the menu: {t}'),
  missionNew: T('Nova missão: {t}', 'New mission: {t}'),
  dropped: T('Caiu carga! Volta pra pegar', 'Cargo fell off! Go back for it'),
  lost: T('Essa já era...', "That one's gone..."),
  combo: T('Show de rua! +{p}', 'Street show! +{p}'),
  banked: T('Na conta!', 'Banked!'),
  comboLost: T('Perdeu o combo!', 'Combo lost!'),
  headline1: T('VOVÔ ENTREGA O PRIMEIRO TRICICLO', 'GRANDPA HANDS OVER THE TRICYCLE'),
  pedal: T('Triciclo · {n}/{m}', 'Tricycle · {n}/{m}'),
  keys: T('Motocar liberado!', 'Motocar unlocked!'),
  finaleKick: T('Noite do Festival', 'Festival night'),
  finaleT: T('{boi} na arena', '{boi} in the arena'),
  finaleS: T('O sonho do teu avô', "Your grandpa's dream"),
  epilogue: T('Depois do Festival', 'After the Festival'),
  home: T('De volta à praça', 'Back to the square'),
  keepsake: T('A história continua nos teus fretes', 'The road is yours'),
  goalDone: T('Meta do dia cumprida! +R$ {p}', 'Daily goal done! +R$ {p}'),
  needPart: T('Falta equipamento', 'Missing part'),
};

/** Real seconds in one game hour. */
const HOUR_S = 29;
const DAY_START = 6.4;
const DAY_END = 23.6;
/** Seconds of holding a pedal in vain before a way out is offered, and how long the offer stands. */
const STUCK_AFTER = 2.2;
const STUCK_OFFER = 5;
/** Seconds between the end of a job and the last word on it: time for the goods to land and the passengers to get off. */
const BREATH = 0.9;
/** Top of the tallest canopy above the bed floor, metres. */
const ROOF = 1.75;
export const FEATHERS = 30;

export class Game {
  readonly sim: MotocarSim;
  readonly bay: CargoBay;
  readonly cabin: Cabin;
  readonly stunts = new Stunts();
  readonly rig: CameraRig;
  readonly board = new JobBoard();
  readonly streets: StreetLife;
  readonly rng = new Rng((Date.now() & 0xffffff) | 1);
  /** The street talks a lot more than people say goodbye: each remembers its own lines. */
  readonly goodbyes = new Deck(this.rng);
  readonly banter: Banter;
  readonly doorsteps: Doorsteps;
  progress: Progress;
  mode: Mode = 'title';
  runner: Runner | null = null;
  story: Job | null = null;
  pedaling = false;
  goals = new DayGoals();
  raceLosses = 0;
  /** No rubber band between the player and Tonho. */
  pureRival = false;
  nearMisses = 0;
  private bulletin = 0;
  private nextReport = 0;
  readonly tutorial = new Tutorial(this);

  hour = 16.7;
  night = 0;
  rain = 0;
  /** How full the valetas are, 0..1: half a minute of rain fills them, and they take their time to drain. */
  flood = 0;
  festival = 0;
  festivalNight = false;
  flash = 0;
  photo = false;
  paused = false;
  /** Interpolated transform for rendering. */
  readonly viewPos = new THREE.Vector3();
  readonly viewQuat = new THREE.Quaternion();
  readonly feathers: { id: number; x: number; z: number; y: number; taken: boolean; shown: boolean }[] = [];

  private storm = { at: 99, len: 0 };
  private wetness = 0;
  private markers = new Set<string>();
  private route: { x: number; z: number }[] | null = null;
  private routeLen = 0;
  /** Where the player chose to go. A job in progress comes first; then this, then the story. */
  private pin: MapPin | null = null;
  private routeGoal = { x: 1e9, z: 1e9 };
  private routeT = 0;
  private zone: { kind: 'offer' | 'garage' | 'fuel'; job?: Job; place?: Place } | null = null;
  private zoneT = 0;
  private refuelAcc = 0;
  private refuelSpent = 0;
  private lowFuelWarned = false;
  private stuckT = 0;
  private timers: { t: number; fn: () => void }[] = [];
  private lastPos = new THREE.Vector3();
  private titleShot = -1;
  /** The camera is at the mirror: somebody is changing the driver's looks. */
  private fitting = false;
  /** Which way the screen was held when the camera was last placed beside a panel. */
  private tall = false;
  private stats = { jobs: 0, stars: 0, earned: 0, tips: 0, fuel: 0, repair: 0, fame: 0, combo: 0, crashes: 0 };
  private busy = false;
  private hud: HudState;
  private stormWarned = false;
  private showLevel = 0;
  private finaleT = 0;
  private fuelStops: Place[];

  constructor(readonly w: World, private track: Track = () => {}) {
    this.streets = new StreetLife(w.layout);
    this.progress = new Progress(w.store);
    this.sim = new MotocarSim(w.physics, this.progress.tune);
    this.bay = new CargoBay(w.physics, w.model.bed, w.dynamic, w.makeCargo);
    this.cabin = new Cabin(w.people, w.model, (x, z) => this.groundY(x, z));
    this.rig = new CameraRig(w.camera, w.physics);
    this.banter = new Banter(this, new Deck(this.rng));
    this.doorsteps = new Doorsteps(w.people, w.dynamic);
    this.fuelStops = w.layout.places.filter((p) => p.kind === 'fuel');
    this.placeFeathers();
    this.wire();
    this.hud = {
      visible: false, money: 0, level: 1, title: '', fame: 0, fameFrom: 0, fameTo: 1, day: 1, clock: '', dayProgress: 0, speed: 0, rpm: 0, fuel: 1, health: 1, boost: 0,
      boosting: false, cruise: false, street: '', objective: null, job: null, prompt: null, combo: null, goals: [], map: { x: 0, z: 0, heading: 0, blips: [], route: null }, warning: null, speech: null,
    };
    const s = w.layout.place('oficina').stop;
    this.sim.teleport(s.x, this.groundY(s.x, s.z), s.z, s.heading);
  }

  get team(): Team {
    return this.progress.s.team;
  }
  get history() {
    const s = this.progress.s;
    return s.history ??= historyForDay(undefined, s.day);
  }

  get untilRain() {
    return (this.storm.at - this.hour) * HOUR_S;
  }
  get boiName() {
    return TEAM_INFO[this.team].name;
  }

  /** Hour used for lighting: the workshop always gets flattering afternoon light, and a new driver the morning sun in the face. */
  get lookHour() {
    return this.mode === 'shop' ? 15.6 : this.fitting ? 8 : this.hour;
  }

  /** Rain on screen: the workshop has a roof. */
  get lookRain() {
    return this.mode === 'shop' ? 0 : this.rain;
  }

  groundY(x: number, z: number) {
    return Math.max(WATER_Y - 0.2, this.w.layout.groundAt(x, z).y);
  }

  get device(): Device {
    return this.w.ui.touch?.active ? 'touch' : this.w.input.usingPad ? 'pad' : 'keys';
  }

  nearTarget(r: number) {
    const t = this.runner?.target;
    return !!t && dist2(t.x, t.z, this.sim.pos.x, this.sim.pos.z) < r;
  }

  canUpgrade() {
    return !this.pedaling && UPGRADES.some((u) => {
      const c = this.progress.nextCost(u.id);
      return c !== null && c <= this.progress.s.money - 20;
    });
  }

  /** Placeholders of everything that is said. */
  vars() {
    const { home, band, movers } = TEAM_INFO[this.team];
    return { team: this.team, boi: tr(this.boiName), cor: this.team === 'garantido' ? tr(T('vermelho', 'red')) : tr(T('azul', 'blue')), casa: tr(home), banda: tr(band), turma: tr(movers) };
  }

  private after(seconds: number, fn: () => void) {
    this.timers.push({ t: seconds, fn });
  }

  // ------------------------------------------------------------ events

  private wire() {
    const { audio, fx, ui } = this.w;
    this.sim.events.on('impact', (e) => {
      const p = this.sim.pos;
      if (e.tag === 'prop') {
        this.rig.shake(0.12);
        this.w.input.rumble(0.3, 0.3, 90);
        return;
      }
      const s = e.tag === 'terrain' || e.tag === 'sidewalk' ? e.speed * 0.45 : e.speed;
      if (s < 1.2) {
        if (s > 0.5) audio.play('scrape', { gain: s * 0.4 });
        return;
      }
      audio.play(s > 4 ? 'crash' : 'bump', { gain: clamp(s / 8, 0.25, 1) });
      this.rig.shake(clamp(s * 0.075, 0.1, 0.85));
      this.w.input.rumble(clamp(s / 9), clamp(s / 6), 180);
      fx.emit('sparks', new THREE.Vector3(p.x + Math.sin(this.sim.heading) * 1.4, p.y + 0.6, p.z + Math.cos(this.sim.heading) * 1.4), { n: Math.round(6 + s * 3) });
      // Hit by traffic while standing still: not the driver's fault.
      if (e.tag === 'traffic' && Math.abs(this.sim.speed) < 3) return;
      this.bay.shock(s, this.sim);
      this.cabin.crash(s, this.progress.rules.discomfort);
      this.stunts.crash(s);
      if (s > 2.6) {
        this.tutorial.mistake(e.tag === 'traffic' ? 'traffic' : 'crash');
        this.stats.crashes++;
        if (this.runner) this.runner.crashes++;
        else if (this.mode === 'drive') this.history.today.crashes++;
        if (!this.pedaling) this.progress.s.health = clamp(this.progress.s.health - (s - 2.6) * 0.0105 * this.progress.rules.damage);
        if (e.tag === 'rival') this.runner?.bump();
      }
    });
    this.sim.events.on('land', (e) => {
      if (e.air < 0.16) return;
      audio.play('land', { gain: clamp(e.speed / 6, 0.2, 1) });
      fx.emit('dust', this.sim.pos, { n: Math.round(6 + e.speed * 3), color: this.sim.surface === 'asphalt' ? 0x9a948a : 0xb5764a });
      this.rig.shake(clamp(e.speed * 0.05, 0.05, 0.5));
      this.bay.shock(e.speed * 0.62, this.sim);
      this.stunts.land(e.air);
      if (e.air > 0.55) this.cabin.thrill(0.07);
      this.progress.s.stats.bestAir = Math.max(this.progress.s.stats.bestAir, e.air);
    });
    this.sim.events.on('flipped', (e) => this.respawn(e.x, e.z, false));
    this.sim.events.on('splash', (e) => {
      if (this.busy) return;
      audio.play('splash');
      fx.emit('splash', this.sim.pos, { n: 40, size: 2 });
      this.respawn(e.x, e.z, true);
    });

    this.bay.events.on('hurt', ({ item, amount }) => {
      if (CARGO[item.kind].spills) audio.play('slosh', { pos: this.sim.pos, gain: clamp(amount * 500, 0.28, 0.75) });
      else if (item.kind === 'botijao' && amount > 0.01) audio.play('clang', { pos: this.sim.pos, rate: 1.3, gain: clamp(amount * 7, 0.2, 0.55) });
    });
    this.bay.events.on('knock', ({ item, speed }) => {
      if (item.kind === 'engradado') audio.play('bottles', { pos: this.sim.pos, gain: clamp(speed * 0.6, 0.25, 1) });
    });
    this.bay.events.on('drop', (e) => {
      if (this.runner) recordLoss(this.history, e.item.kind);
      this.tutorial.mistake('drop');
      const { burst, mass, spills } = CARGO[e.item.kind];
      if (e.item.kind === 'botijao') audio.play('cargoDrop', { pos: e.pos });
      else if (e.item.kind === 'engradado') audio.play('glass', { pos: e.pos, gain: 0.7 });
      else audio.play('parcelDrop', { pos: e.pos, rate: clamp(1.25 - mass * 0.01, 0.75, 1.2) });
      if (spills || burst?.fx === 'splash') audio.play('slosh', { pos: e.pos });
      ui.pop(tr(TX.dropped), 'bad');
      if (burst) fx.emit(burst.fx, e.pos, { n: 24, color: burst.color });
      if (e.item.kind === 'botijao') {
        fx.emit('gasleak', e.pos, { n: 14 });
        audio.play('gasleak', { pos: e.pos, gain: 0.68 });
      }
      this.refreshRoute(true);
    });
    this.bay.events.on('roll', ({ item, pos, speed, surface }) => {
      audio.play(item.kind === 'botijao' ? 'tankRoll' : 'jugRoll', { pos, gain: clamp(0.2 + speed / 10), rate: 0.86 + speed * 0.025 });
      if ((surface === 'dirt' || surface === 'sand') && speed > 2) fx.emit('dust', pos, { n: 2, color: 0xb5764a });
    });
    this.bay.events.on('catch', () => {
      audio.play('cargoCatch');
      this.stunts.caught();
      this.refreshRoute(true);
    });
    this.bay.events.on('lost', (e) => {
      ui.pop(tr(TX.lost), 'bad');
      audio.play('jobFail', { gain: 0.5 });
      if (e.item.kind === 'botijao') this.boom(e.pos);
      this.refreshRoute(true);
    });
    this.bay.events.on('broken', (e) => {
      if (e.item.kind === 'botijao') this.boom(e.pos);
      else {
        const burst = CARGO[e.item.kind].burst;
        if (e.item.kind === 'engradado') audio.play('glass', { pos: e.pos });
        fx.emit(burst?.fx ?? 'debris', e.pos, { n: 26, color: burst?.color, team: this.team });
      }
    });

    this.stunts.events.on('charge', ({ level }) => {
      audio.play('starPing', { rate: level > 1 ? 1.5 : 1, gain: level > 1 ? 1 : 0.7 });
      this.w.input.rumble(0.15 * level, 0.3, 60 * level);
      for (const wheel of this.sim.wheels.slice(1)) if (wheel.contact) fx.emit('sparks', wheel.point, { vel: this.sim.vel, n: 7 * level, color: level > 1 ? 0xff5ad0 : 0xffd23c });
    });
    this.stunts.events.on('trick', (e) => {
      ui.pop(`${e.label} +${e.points}`, e.tier);
      audio.play('combo', { rate: 1 + Math.min(9, this.stunts.mult) * 0.07 });
      if (e.tier === 'great') this.cabin.thrill(0.05);
    });
    this.stunts.events.on('bank', (e) => {
      const st = this.progress.s.stats;
      st.bestCombo = Math.max(st.bestCombo, e.total);
      this.stats.combo = Math.max(this.stats.combo, e.total);
      this.goals.add('style', e.total);
      if (e.total >= 300) {
        // Even without a job, showing off feeds the family.
        const cash = this.runner ? 0 : Math.min(25, Math.round(e.total * 0.004));
        ui.toast(tr(TX.combo, { p: `${e.total.toLocaleString()}${cash ? ` · R$ ${cash}` : ''}` }), 'star', true);
        if (cash) {
          this.progress.earn(cash);
          this.stats.earned += cash;
          audio.play('cash', { gain: 0.5 });
        }
      }
    });
    this.stunts.events.on('lost', () => ui.pop(tr(TX.comboLost), 'bad'));

    this.cabin.onReact = (r) => {
      const job = this.runner?.job;
      if (!job) return;
      this.banter.ride(job.client, r === 'thrill' ? PAX.thrill : r === 'slow' ? PAX.slow : PAX.crash);
      if (r === 'thrill') audio.play('shout', { gain: 0.6, rate: 1.1 });
    };

    const t = this.w.traffic;
    t?.events.on('honk', ({ kind, pos }) => {
      if (this.mode !== 'drive' || this.sim.pos.distanceToSquared(pos) > 60 ** 2) return;
      const pedal = kind === 'bicycle' || kind === 'tricycle';
      const rate = kind === 'minibus' ? 0.61 : kind === 'pickup' ? 0.75 : kind === 'motorbike' ? 1.16 : 1;
      audio.play(pedal ? 'cycleBell' : 'trafficHorn', { pos, rate });
      this.banter.blocked(pos);
    });
    t?.events.on('hit', ({ kind, pos }) => this.banter.hit(kind, pos));
    t?.events.on('nearMiss', (e) => {
      if (this.mode !== 'drive') return;
      this.stunts.nearMiss(e.dist);
      this.nearMisses++;
      this.goals.add('near', 1);
      audio.play('nearMiss', { pos: e.pos, rate: 0.82 + 0.36 * clamp(e.speed / 25), gain: 1 - 0.4 * clamp(e.dist) });
      this.banter.scraped(e.kind, e.pos);
      this.cabin.thrill(0.025);
    });
    this.w.peds?.events.on('dodge', (e) => {
      audio.play('shout', { pos: e.pos });
      this.stunts.crash(4);
      this.banter.dodged(e.who, e.team);
    });
    this.w.peds?.events.on('cheer', (e) => {
      audio.play('whistle', { pos: e.pos, gain: 0.4 });
      this.stunts.boost = clamp(this.stunts.boost + 0.02);
      this.banter.honked(e.who, e.team);
    });
    if (this.w.props) {
      const impact = { wood: 'smash', metal: 'clang', plastic: 'plastic', light: 'bump' } as const;
      this.w.props.onSmash = (kind, pos, force, byPlayer, sound) => {
        audio.play(impact[sound], { pos, gain: clamp(force / 9000, 0.3, 0.9) });
        fx.emit('debris', pos, { n: 8 });
        if (!byPlayer || this.mode !== 'drive' || Math.abs(this.sim.speed) < 2) return;
        this.progress.s.stats.smashed++;
        this.goals.add('smash', 1);
        this.stunts.smash();
        this.banter.smashed(kind, pos.x, pos.z);
      };
    }
  }

  private boom(pos: THREE.Vector3) {
    this.w.fx.emit('explosion', pos, { n: 60, size: 1.6 });
    this.w.audio.play('explosion', { pos });
    const d = this.sim.pos.distanceTo(pos);
    this.rig.shake(clamp(1 - d / 40, 0.15, 0.9));
    this.flash = clamp(0.5 - d / 80);
    if (d < 9) this.sim.body.applyImpulse({ x: (this.sim.pos.x - pos.x) * 60, y: 900, z: (this.sim.pos.z - pos.z) * 60 }, true);
  }

  private placeFeathers() {
    const L = this.w.layout;
    const r = new Rng(77);
    const add = (x: number, z: number) => this.feathers.push({ id: this.feathers.length, x, z, y: 0, taken: false, shown: false });
    // Hand-picked secrets first, then a spread over the whole network.
    for (const [x, z] of [[0, 160], [-170, -20], [496, 150], [-430, 690], [26, 690], [330, 700], [-306, 455], [120, 6], [0, 560], [-470, 742]] as const) add(x, z);
    let guard = 0;
    while (this.feathers.length < FEATHERS && guard++ < 4000) {
      const e = r.pick(L.edges);
      if (e.surface === 'wood') continue;
      const p = e.pts[r.int(1, e.pts.length - 1)];
      const s = r.sign() * (e.width / 2 - 1.4);
      if (this.feathers.some((f) => dist2(f.x, f.z, p[0], p[1]) < 95)) continue;
      add(p[0] + s * 0.7, p[1] + s * 0.7);
    }
    for (const f of this.feathers) f.y = this.groundY(f.x, f.z);
  }

  // ------------------------------------------------------------ flow

  toTitle() {
    this.streets.reset();
    if (this.w.traffic) this.w.traffic.density = 1;
    this.mode = 'title';
    this.raceLosses = 0;
    this.paused = false;
    this.photo = false;
    this.dropJob();
    // Whatever was about to happen belongs to the session just left: nobody says goodbye at the start of the next one.
    this.timers.length = 0;
    this.busy = false;
    this.hour = 16.75;
    this.rain = this.flood = 0;
    this.festivalNight = false;
    this.clearMarkers();
    this.fitting = false;
    const s = this.w.layout.place('oficina').stop;
    this.sim.teleport(s.x, this.groundY(s.x, s.z), s.z, s.heading);
    this.sim.locked = true;
    this.titleShot = -1;
    // The menu covers the left of the screen.
    this.rig.shift = this.w.camera.aspect > 1 ? 0.21 : 0;
    this.rig.lift = 0;
    this.w.ui.cinema(false);
    this.offerSaves();
    this.w.audio.music('menu');
  }

  /** The title menu, with the motocar of the last game parked behind it. */
  private offerSaves() {
    const { store } = this.w;
    const slots = Progress.slots(store), last = Progress.last(store);
    this.progress.start(slots[last] ?? newSave('garantido'), slots[last] ? last : null);
    this.applyLoadout();
    this.w.ui.showTitle({ slots, last });
  }

  /**
   * Goes into `slot`, or the first free one. Never over another game: one played in another tab may have moved in since the menu
   * was drawn. With no slot left it is back to the menu, to choose what to give up first.
   */
  newGame(team: Team, look: DriverLook = defaultLook(team), slot = -1, difficulty: Difficulty = 'normal') {
    if (this.busy) return;
    const { store } = this.w;
    if (slot < 0 || Progress.peek(store, slot)) slot = Progress.slots(store).indexOf(null);
    if (slot < 0) return this.toTitle();
    this.progress.start(newSave(team, look, difficulty), slot);
    this.progress.save();
    this.track('boi_selected', { side: team });
    this.track('game_started', { ...this.playInfo(), start_type: 'new' });
    void this.startDay();
  }

  continueGame(slot = Progress.last(this.w.store)) {
    if (this.busy) return;
    const s = Progress.peek(this.w.store, slot);
    // Deleted in another tab, perhaps.
    if (!s) return this.toTitle();
    this.progress.start(s, slot);
    this.track('game_started', { ...this.playInfo(), start_type: 'continue' });
    void this.startDay();
  }

  private playInfo() {
    const { team, difficulty, level, day } = this.progress.s;
    return { side: team, difficulty, level, day };
  }

  private jobInfo(job: Job) {
    return { ...this.playInfo(), job_kind: job.kind, story: job.story, story_id: job.storyId, vehicle: this.pedaling ? 'tricycle' : 'motocar' };
  }

  eraseGame(slot: number) {
    if (this.busy || this.mode !== 'title') return;
    Progress.erase(this.w.store, slot);
    this.offerSaves();
  }

  private applyLoadout() {
    const { loadout, look, team, day } = this.progress.s;
    this.pedaling = !!this.mission?.pedal;
    this.w.model.setLoadout(loadout, this.pedaling, day);
    this.w.model.setDriver(look);
    this.w.ui.setDriver(look, team);
    const { tune, rules } = this.progress;
    this.sim.tune = { ...tune, ...(this.pedaling ? PEDAL_TUNE : {}), shock: tune.shock * rules.shock };
    this.cabin.comfort = tune.comfort;
  }

  // ------------------------------------------------------------ mirror

  /**
   * Shows a driver being made up, close by: at the title on the motocar that comes with a new game, at the workshop on
   * their own. Null puts everything back. Nothing is kept until `wear` or `newGame`.
   */
  tryLook(look: DriverLook | null, team: Team = this.team) {
    // Once a new game is under way its driver is already dressed.
    if (this.mode === 'title' ? this.busy : this.mode !== 'shop') return;
    if (this.mode === 'shop' && this.fitting !== !!look) this.rig.ease(0.7);
    if (!look) {
      if (!this.fitting) return;
      this.dressUp();
      if (this.mode === 'shop') this.aim();
      else {
        this.rig.orbitAround(null);
        this.rig.shift = this.w.camera.aspect > 1 ? 0.21 : 0;
        this.rig.lift = 0;
        this.titleShot = -1;
      }
      return;
    }
    if (this.mode === 'title') this.w.model.setLoadout({ ...STOCK, team }, true);
    this.w.model.setDriver(look);
    if (this.fitting) return;
    this.fitting = true;
    this.aim();
  }

  /**
   * Places the camera beside a panel: eye to eye with the driver at the mirror, else on the whole motocar in the workshop. Both
   * sway a little and can be dragged. The panel covers the left of a wide screen and the bottom of a tall one.
   */
  private aim() {
    const tall = (this.tall = this.w.camera.aspect < 1), h = this.sim.heading, p = this.sim.pos;
    if (this.fitting) this.rig.orbitAround(new THREE.Vector3(p.x + Math.sin(h) * 0.22, p.y, p.z + Math.cos(h) * 0.22), tall ? 3.1 : 2.5, 1.62, 0.35, h + 0.45, 1.26, 0.3, tall ? 46 : 30);
    else {
      const { spot: g, camera } = this.w.garage, [px, , pz] = camera.pos;
      this.rig.orbitAround(new THREE.Vector3(g.x, g.y, g.z), tall ? 6.6 : 4.7, 1.75, 0.32, headingOf(px - g.x, pz - g.z), 0.78, 0.3);
    }
    this.rig.shift = tall ? 0 : 0.2;
    this.rig.lift = tall ? 0.31 : 0;
  }

  /** However the mirror was left, the helmet goes back on. */
  private dressUp() {
    this.fitting = false;
    this.applyLoadout();
  }

  /** Changed at the workshop's mirror: free of charge and for good. */
  wear(look: DriverLook) {
    this.progress.wear(look);
    this.w.ui.setDriver(look, this.team);
    this.progress.save();
  }


  private jobContext = (): JobContext => ({
    difficulty: this.progress.s.difficulty,
    layout: this.w.layout, rng: this.rng, level: this.progress.s.level, team: this.team, tune: this.progress.tune, tiers: (id: UpgradeId) => this.progress.tier(id),
    x: this.sim.pos.x, z: this.sim.pos.z, taken: [...this.services, this.story, this.streets.offer].filter((s) => !!s),
  });

  /** Garage and pumps, which never move. */
  private get services() {
    return [this.w.layout.place('oficina').stop, ...this.fuelStops.map((p) => p.stop)];
  }

  get mission(): StoryMission | null {
    const { pedalDone, storyDone } = this.progress.s;
    const m = PROLOGUE[pedalDone] ?? STORY[storyDone];
    return m && m.level <= this.progress.s.level && (!m.epilogue || this.progress.s.finished) ? m : null;
  }

  private get pedalTitle() {
    return tr(TX.pedal, { n: Math.min(this.progress.s.pedalDone + 1, PROLOGUE.length), m: PROLOGUE.length });
  }

  /** (Re)creates the open story offer after level-ups, purchases and new days. */
  private refreshStory() {
    const m = this.mission;
    this.story = m ? makeJob(this.jobContext(), m.kind, m) : null;
    if (this.story && this.streets.offer) stepAside(this.w.layout, this.streets.offer, [...this.services, this.story]);
  }

  private cityNews() {
    return NEWS.ok[this.progress.s.newsRead.ok++ % NEWS.ok.length];
  }

  async startDay() {
    if (this.busy) return;
    this.busy = true;
    const { ui } = this.w;
    const s = this.progress.s;
    await ui.fade(1, 0.45);
    this.mode = 'cut';
    this.fitting = false;
    this.dropJob();
    this.applyLoadout();
    this.rig.shift = this.rig.lift = 0;
    this.hour = DAY_START;
    this.streets.reset();
    if (this.w.traffic) this.w.traffic.density = 1;
    this.flood = 0;
    this.festivalNight = false;
    this.festival = 0;
    this.stats = { jobs: 0, stars: 0, earned: 0, tips: 0, fuel: 0, repair: 0, fame: 0, combo: 0, crashes: 0 };
    this.storm = s.day > 1 && this.rng.chance(0.42) ? { at: this.rng.range(11.5, 16), len: this.rng.range(1.6, 2.6) } : { at: 99, len: 0 };
    this.stormWarned = false;
    this.bulletin = 0;
    this.nextReport = 0;
    s.history = historyForDay(s.history, s.day);
    this.goals.roll(s, this.rng);
    for (const f of this.feathers) f.taken = s.feathers.includes(f.id);
    this.pin = null;
    this.board.clear();
    this.refreshStory();
    if (!this.pedaling) this.board.refill(this.jobContext());
    this.w.props?.reset();
    this.parkAtGarage();
    this.rig.play(this.dayShot());
    this.tuneRadio(0.25);
    ui.cinema(true);
    void ui.fade(0, 0.8);
    const first = this.pedaling && s.pedalDone === 0;
    const headline = first ? TX.headline1 : this.pedaling ? this.mission!.title : s.frontPage ?? this.cityNews();
    if (!this.pedaling) this.progress.save();
    await ui.chapter(tr(TX.day, { n: s.day }), tr(headline), this.pedaling ? this.pedalTitle : tr(this.progress.title));
    this.busy = false;
    if ((this.pedaling || (s.day === 1 && s.storyDone === 0)) && this.story) {
      await this.talk(this.mission!.brief);
      this.enterDrive();
      this.accept(this.story, true);
      return;
    }
    this.enterDrive();
    if (this.story) ui.toast(tr(TX.missionNew, { t: this.story.title }), 'star');
  }

  private dayShot() {
    const p = this.sim.pos, h = this.sim.heading;
    const at = (f: number, s: number, y: number) => new THREE.Vector3(p.x + Math.sin(h) * f + Math.cos(h) * s, p.y + y, p.z + Math.cos(h) * f - Math.sin(h) * s);
    return { from: at(13, 7, 5.5), to: at(6.2, 3.4, 1.7), lookFrom: at(0, 0, 2.4), lookTo: at(0, 0, 0.95), seconds: 5.2, fov: 46 };
  }

  private parkAtGarage() {
    const s = this.w.layout.place('oficina').stop;
    this.w.traffic?.clearAround(s.x, s.z, 30);
    this.sim.teleport(s.x, this.groundY(s.x, s.z), s.z, s.heading);
    this.lastPos.copy(this.sim.pos);
  }

  private enterDrive() {
    this.stuckT = 0;
    this.rig.shift = this.rig.lift = 0;
    this.mode = 'drive';
    this.sim.locked = false;
    this.w.ui.cinema(false);
    this.rig.play(null);
    this.rig.orbitAround(null);
    this.rig.ease(1.1);
    this.syncMarkers();
    this.refreshRoute(true);
    this.tuneRadio(0.5);
  }

  /** Dialogue over a slow orbit of the motocar, or of the motocar and whoever stands at `beside`. */
  async talk(lines: Line[], beside?: THREE.Vector3) {
    const back = this.mode, p = this.sim.pos;
    this.mode = 'cut';
    this.sim.locked = true;
    this.banter.hush();
    this.w.ui.cinema(true);
    this.rig.ease(0.8);
    if (beside) {
      // From across the road, off to the side the motocar faces. An upright phone only has room for the one who talks.
      const across = headingOf(p.x - beside.x, p.z - beside.z), side = Math.sign(Math.sin(this.sim.heading - across)) || 1;
      const c = new THREE.Vector3().lerpVectors(p, beside, this.w.camera.aspect < 1 ? 0.9 : 0.45), radius = 4.6 + p.distanceTo(beside) * 0.4, eye = 1.6;
      // Where no pole or tree stands between the lens and the face, if there is such a place.
      const clear = (a: number) => {
        const dx = c.x + Math.sin(a) * radius - beside.x, dy = c.y + 1.7 - beside.y - eye, dz = c.z + Math.cos(a) * radius - beside.z, d = Math.hypot(dx, dy, dz);
        return this.w.physics.sweep(beside.x, beside.y + eye, beside.z, dx / d, dy / d, dz / d, d, 0.3, GROUP.STATIC) >= d;
      };
      const views = [0.5, 0.2, 0.8, -0.2, -0.5, 1.1, -0.8].map((k) => across + k * side);
      this.rig.orbitAround(c, radius, 1.7, 0.09 * side, views.find(clear) ?? views[0], 0.9);
    } else this.rig.orbitAround(p, 5.6, 1.7, 0.09, this.sim.heading + 0.7, 0.9);
    await this.w.ui.dialogue(lines, this.vars());
    this.w.ui.cinema(false);
    this.sim.locked = false;
    this.rig.orbitAround(null);
    this.rig.ease(0.9);
    this.mode = back === 'cut' ? 'drive' : back;
  }

  // ------------------------------------------------------------ jobs

  acceptById(id: string) {
    const job = this.offersForPhone().find(o => o.id === id);
    if (job) void this.accept(job);
  }

  async accept(job: Job, briefed = false, preview?: RequestKind) {
    if (this.runner || this.busy) return;
    if ((this.pedaling || job.story) && job.storyId !== this.mission?.id) return;
    if (job.locked) {
      this.w.ui.toast(`${tr(TX.needPart)}: ${job.locked}`, 'wrench');
      this.w.audio.play('uiDeny');
      return;
    }
    if (job.story && !briefed) {
      this.busy = true;
      const { brief } = this.mission!;
      const speaker = brief.find(({ who }) => typeof who === 'string' &&
        (SPEAKERS[who].name.pt === job.client || SPEAKERS[who].name.en === job.client));
      const greeting = !this.pedaling && speaker && rememberCustomer(this.history, job);
      await this.talk(greeting && speaker ? [{ who: speaker.who, text: greeting }, ...brief] : brief);
      this.busy = false;
    }
    if (job.story || job.kind === 'race') {
      this.streets.clear();
      if (this.w.traffic) this.w.traffic.density = 1;
    }
    if (job.story) this.story = null;
    else if (job === this.streets.offer) this.streets.offer = null;
    else this.board.take(job.id);
    if (this.pin && dist2(this.pin.x, this.pin.z, job.x, job.z) < APART) this.pin = null;
    if (job.epilogue === 'bingao') this.hour = Math.max(this.hour, 18.5);
    if (job.kind === 'boi') {
      const f = this.w.arena.finish;
      Object.assign(job.plan[job.plan.length - 1], { x: f.x, z: f.z, heading: f.heading, px: f.x, pz: f.z + 7 });
      this.festivalNight = true;
      this.hour = Math.max(this.hour, 19.3);
      this.tuneRadio(0.8);
    }
    this.runner = new Runner(this, job, preview);
    if (this.w.layout.streetEvent?.edge !== undefined) {
      const extra = measure(this.w.layout, job.pickup, job.plan, 6).dist - job.distance;
      if (extra > 0) this.runner.allowDetour(Math.ceil(extra / 6) + 5);
    }
    this.track('job_started', this.jobInfo(job));
    this.w.audio.play('jobAccept');
    this.w.ui.hidePhone();
    this.syncMarkers();
    this.refreshRoute(true);
  }

  abandonJob() {
    this.runner?.abandon();
  }

  private dropJob() {
    if (this.runner) this.track('job_abandoned', this.jobInfo(this.runner.job));
    this.runner?.dispose();
    this.runner = null;
    this.doorsteps.clear();
    this.banter.hush();
    this.cabin.clear();
    this.bay.clear();
    this.sim.setCargo(0, 0.9);
    this.w.audio.gasJingle(false);
  }

  /** The customer gets the last word, like the people of the story: same panel, same slow turn, with both of them in the picture. */
  private farewell(r: Runner, res: JobResult, host: PersonHandle | null, then: () => void) {
    const { job } = r, s = this.progress.s, p = job.plan[r.idx - 1];
    // With nothing left to deliver it ends at a neighbour's door.
    const local = p?.who ?? job.local, look = p?.who?.look ?? job.face;
    const happy = job.kind === 'race' ? r.place === 1 : res.stars >= 4;
    const text = lastWords(this.goodbyes, {
      kind: job.kind, good: job.good ?? job.move, client: local, medicine: job.load[0] === 'remedio', place: p?.place ?? '', happy, perfect: res.stars === 5,
      lost: r.delivered < job.load.length, condition: r.condition, late: r.late > 0, early: r.timeLeft > job.time * 0.5, rain: this.rain > 0.35, night: this.night > 0.5,
      contrary: !!p && Math.abs(p.x) > 60 && p.x < 0 !== (this.team === 'garantido'), famous: s.level >= 5, finished: s.finished,
    });
    const who = look ? { name: local?.name ?? job.client, look, color: tint(look), cross: !happy } : 'rival';
    const beside = p && new THREE.Vector3(p.px, this.groundY(p.px, p.pz), p.pz);
    this.busy = this.sim.locked = this.cabin.linger = true;
    this.banter.hush();
    let patience = 3;
    const speak = () => {
      // A race ends flat out: the motocar has to come to rest first.
      if (Math.abs(this.sim.speed) > 1 && (patience -= 0.25) > 0) return this.after(0.25, speak);
      if (host) host.anim = 'talk';
      void this.talk([{ who, text }], beside).then(() => {
        this.busy = this.cabin.linger = false;
        then();
      });
    };
    this.after(BREATH, speak);
  }

  finishJob(r: Runner, res: JobResult) {
    const { ui, audio, fx } = this.w;
    const s = this.progress.s;
    const { job, host } = r;
    const facts = { delivered: r.delivered, late: r.late, condition: r.condition, place: r.place, rain: this.rain > 0.35, hour: this.hour, crashed: r.crashes };
    recordJob(this.history, job, res, facts);
    this.track(res.ok ? 'job_completed' : r.abandoned ? 'job_abandoned' : 'job_failed', {
      ...this.jobInfo(job), stars: res.stars, payout: res.total, late: r.late > 0,
    });
    r.dispose();
    this.runner = null;
    audio.gasJingle(false);
    if (job.kind === 'race' || job.kind === 'boi') this.tuneRadio(0.5);

    if (res.ok) {
      this.progress.earn(res.total);
      s.stats.jobs++;
      this.stats.jobs++;
      this.stats.stars += res.stars;
      this.stats.earned += res.total;
      this.stats.tips += Math.max(0, res.total - job.pay);
      this.stats.fame += res.fame;
      if (res.stars === 5) s.stats.perfect++;
      if (job.kind === 'gas') { s.stats.gas += r.delivered; this.goals.add('gas', r.delivered); }
      if (job.riders.length) { s.stats.pax += r.delivered; this.goals.add('pax', r.delivered); }
      this.goals.add('jobs', 1);
      this.goals.add('earn', res.total);
      if (res.stars === 5) this.goals.add('stars', 1);
      if (job.kind === 'race' && r.place === 1) this.goals.add('race', 1);
      audio.play('jobDone');
      audio.play('cash');
      fx.emit('confetti', new THREE.Vector3(this.sim.pos.x, this.sim.pos.y + 2.2, this.sim.pos.z), { n: 20 + res.stars * 14, team: this.team });
      const current = job.story ? this.mission : null;
      const mission = current && { ...current, outro: storyOutro(current, res, facts) };
      if (mission?.pedal) s.pedalDone++;
      else if (job.story) s.storyDone++;
      if (mission?.kind === 'boi') return void this.finale(res, mission);
      if (mission?.epilogue === 'arara' && !s.ownedAccessories.includes('arara')) s.ownedAccessories.push('arara');
      const ups = this.progress.addFame(res.fame);
      const announce = (wait: number) => ups.forEach((level) => this.after(wait, () => this.announceLevel(level)));
      if (ups.length) this.tutorial.hush(3);
      if (mission) {
        if (mission.pedal || mission.epilogue) {
          this.busy = this.sim.locked = true;
          this.w.input.cruise = false;
          this.mode = 'cut';
        }
        announce(2.6);
        this.after(ups.length ? 6.4 : 3.2, () => {
          if (mission.pedal) void this.nextErrand(mission);
          else if (mission.epilogue) void this.afterFestival(mission);
          else void this.talk(mission.outro).then(() => this.afterStory());
        });
      } else this.farewell(r, res, host, () => announce(0.5));
    } else {
      audio.play('jobFail');
      if (job.kind === 'boi') this.festivalNight = false;
      if (job.story) this.refreshStory();
    }
    ui.jobResult(res);
    this.refreshStory();
    if (!this.pedaling) this.board.refill(this.jobContext());
    this.syncMarkers();
    this.refreshRoute(true);
    this.progress.save();
  }

  private async nextErrand(done: StoryMission) {
    const { ui, audio, fx } = this.w;
    await this.talk(done.outro);
    const next = this.mission!;
    if (!next.pedal) {
      this.mode = 'cut';
      this.sim.locked = true;
      await ui.fade(1, 0.35);
      this.parkAtGarage();
      this.applyLoadout();
      this.board.refill(this.jobContext());
      this.stunts.boost = 0.5;
      this.tutorial.hush(1);
      this.rig.play(this.dayShot());
      void ui.fade(0, 0.6);
      audio.play('levelUp');
      fx.emit('confetti', this.sim.pos.clone().setY(this.sim.pos.y + 2), { n: 65, team: this.team });
      await ui.chapter(tr(SPEAKERS.avo.name), tr(TX.keys), tr(next.title));
      this.rig.play(null);
    }
    await this.talk(next.brief);
    this.busy = false;
    this.enterDrive();
    if (this.story) void this.accept(this.story, true);
  }

  private afterStory() {
    this.refreshStory();
    this.syncMarkers();
    this.refreshRoute(true);
  }

  private async afterFestival(done: StoryMission) {
    await this.talk(done.outro);
    const next = this.mission;
    if (!next) {
      const p = this.w.layout.place('catedral');
      this.mode = 'cut';
      this.sim.locked = true;
      this.rig.orbitAround(this.sim.pos, 8, 3, 0.14, this.sim.heading, 1.5);
      this.rig.ease(0.7);
      this.w.ui.cinema(true);
      this.launch(p.x, p.y + 32, p.z, 1.2);
      await this.w.ui.chapter(tr(TX.epilogue), tr(TX.home), tr(TX.keepsake));
    }
    this.busy = false;
    this.enterDrive();
    if (next) this.w.ui.toast(tr(TX.missionNew, { t: tr(next.title) }), 'star');
  }

  private announceLevel(level: number) {
    const { ui, audio } = this.w;
    const unlocks = Object.values(JOBS).filter((j) => j.level === level && j.kind !== 'boi').map((j) => tr(TX.unlock, { t: tr(j.name) }));
    const m = STORY.find((x) => x.level === level);
    if (m) unlocks.push(tr(TX.missionNew, { t: tr(m.title) }));
    const dishes = GOODS.filter((g) => g.level === level).map((g) => tr(g.name));
    if (dishes.length) unlocks.push(tr(TX.menu, { t: dishes.join(', ') }));
    this.tutorial.hush(4.5);
    this.banter.hush(4.5);
    ui.levelUp({ level, title: tr(this.progress.title), unlocks });
    audio.play('levelUp');
    this.w.fx.emit('stars', new THREE.Vector3(this.sim.pos.x, this.sim.pos.y + 1.6, this.sim.pos.z), { n: 40 });
    this.refreshStory();
    if (!this.pedaling) this.board.refill(this.jobContext());
    this.syncMarkers();
    this.refreshRoute(true);
  }

  // ------------------------------------------------------------ finale

  private async finale(res: JobResult, mission: StoryMission) {
    const { ui, audio, arena } = this.w;
    this.busy = true;
    this.mode = 'cut';
    this.sim.locked = true;
    this.banter.hush();
    // The ox that was just unloaded gives way to the one that dances.
    this.doorsteps.clear();
    this.clearMarkers();
    ui.cinema(true);
    this.finaleT = 0.001;
    audio.music('festival', 1);
    audio.play('crowdCheer');
    const f = arena.finish;
    const c = new THREE.Vector3(f.x, f.y, f.z);
    const boi = this.w.makeCargo(this.team === 'garantido' ? 'boiGarantido' : 'boiCaprichoso', 1);
    boi.position.set(f.x, f.y, f.z + 7);
    boi.scale.setScalar(1.35);
    this.w.dynamic.add(boi);
    this.dancer = boi;
    this.rig.play({ from: new THREE.Vector3(c.x + 16, c.y + 3, c.z - 16), to: new THREE.Vector3(c.x + 4.5, c.y + 1.9, c.z - 3), lookFrom: new THREE.Vector3(c.x, c.y + 5, c.z + 20), lookTo: new THREE.Vector3(c.x, c.y + 1.7, c.z + 7), seconds: 6.5, fov: 48 });
    await ui.chapter(tr(TX.finaleKick), tr(TX.finaleT, { boi: tr(this.boiName) }), tr(TX.finaleS));
    this.rig.orbitAround(new THREE.Vector3(c.x, c.y, c.z + 7), 11.5, 2.6, 0.13, 2.7, 1.5);
    this.rig.ease(1.6);
    await ui.dialogue(mission.outro, this.vars());
    const s = this.progress.s;
    s.finished = true;
    this.progress.addFame(res.fame);
    this.progress.save();
    await ui.ending({ team: this.team, look: s.look, stats: s.stats, days: s.day });
    await ui.fade(1, 0.8);
    this.finaleT = 0;
    this.dancer = null;
    boi.removeFromParent();
    ui.cinema(false);
    this.busy = false;
    this.mode = 'drive';
    void ui.fade(0, 0.8);
    await this.endDay();
  }
  private dancer: THREE.Object3D | null = null;

  // ------------------------------------------------------------ shop and days

  async openShop() {
    if (this.pedaling || this.busy || this.runner) return;
    this.busy = true;
    const { ui, audio, garage } = this.w;
    await ui.fade(1, 0.3);
    this.mode = 'shop';
    this.fitting = false;
    this.clearMarkers();
    const g = garage.spot;
    this.sim.teleport(g.x, g.y, g.z, g.heading);
    this.sim.locked = true;
    this.aim();
    audio.music('garage');
    ui.showShop(this.shopState());
    await ui.fade(0, 0.35);
    this.busy = false;
  }

  shopState(): ShopState {
    const s = this.progress.s;
    return {
      money: s.money, level: s.level, loadout: s.loadout, look: s.look, ownedPaints: s.ownedPaints, ownedHorns: s.ownedHorns, ownedAccessories: s.ownedAccessories, health: s.health, repairCost: this.progress.repairCost,
      stats: this.progress.stats, preview: (id) => this.progress.preview(id), canEndDay: true,
    };
  }

  /** `off`: something came off, which is no reason to celebrate. */
  private shopChanged(ok: boolean, off = false) {
    this.w.audio.play(!ok ? 'uiDeny' : off ? 'uiBack' : 'buy');
    if (ok) {
      this.applyLoadout();
      const p = this.sim.pos;
      if (!off) this.w.fx.emit('stars', new THREE.Vector3(p.x, p.y + 1.2, p.z), { n: 18 });
      this.progress.save();
    } else this.w.ui.toast(tr(TX.noMoney), 'coin');
    if (this.mode === 'shop') this.w.ui.showShop(this.shopState());
  }
  buy(id: UpgradeId) {
    const ok = this.progress.buy(id);
    if (ok) this.track('upgrade_purchased', { ...this.playInfo(), upgrade: id, tier: this.progress.tier(id) });
    this.shopChanged(ok);
  }
  paint(id: Parameters<Progress['paint']>[0]) { this.shopChanged(this.progress.paint(id)); }
  hornBuy(id: Parameters<Progress['horn']>[0]) {
    const ok = this.progress.horn(id);
    this.shopChanged(ok);
    if (ok) {
      this.w.audio.horn(true, id);
      this.after(0.7, () => this.w.audio.horn(false, id));
    }
  }
  accessory(id: AccessoryId) {
    const off = this.progress.s.loadout.accessories.includes(id);
    this.shopChanged(this.progress.accessory(id), off);
  }
  repair() {
    const s = this.progress.s;
    const cost = this.progress.repairCost;
    if (cost <= 0) return;
    // Broke drivers get partial repairs: never a dead end.
    const paid = Math.min(cost, s.money);
    if (paid <= 0) return this.shopChanged(false);
    s.money -= paid;
    this.stats.repair += paid;
    s.health = clamp(s.health + (1 - s.health) * (paid / cost));
    this.w.audio.play('repair');
    this.shopChanged(true);
  }

  async closeShop() {
    if (this.busy || this.mode !== 'shop') return;
    this.busy = true;
    await this.w.ui.fade(1, 0.3);
    this.w.ui.hideShop();
    this.dressUp();
    this.parkAtGarage();
    this.rig.snap(this.sim);
    this.refreshStory();
    this.relock();
    this.enterDrive();
    this.zoneT = 1.2;
    await this.w.ui.fade(0, 0.35);
    this.busy = false;
  }

  /** Upgrades may have unlocked offers that were rolled earlier. */
  private relock() {
    const special = this.streets.offer;
    if (special) special.locked = lockReason(special.kind, id => this.progress.tier(id));
    this.board.offers = this.board.offers.filter((o) => !o.locked);
    this.board.refill(this.jobContext());
  }

  async endDay() {
    if (this.busy) return;
    this.busy = true;
    const { ui } = this.w;
    const s = this.progress.s;
    await ui.fade(1, 0.5);
    ui.hideShop();
    this.dressUp();
    this.dropJob();
    this.mode = 'summary';
    this.clearMarkers();
    this.sim.locked = true;
    const upkeep = Math.min(s.money, 6 + s.level * 4);
    s.money -= upkeep;
    const avg = this.stats.jobs ? this.stats.stars / this.stats.jobs : 0;
    const fallback = NEWS.ok[s.newsRead.ok % NEWS.ok.length];
    const paper = headline(this.history, this.stats.crashes, fallback);
    if (paper === fallback) s.newsRead.ok++;
    s.frontPage = paper === fallback ? undefined : paper;
    const sum: DaySummary = {
      day: s.day, jobs: this.stats.jobs, avgStars: avg, earned: this.stats.earned, tips: this.stats.tips, fuelCost: Math.round(this.stats.fuel), repairCost: this.stats.repair, upkeep,
      goals: this.goals.list(), net: Math.round(this.stats.earned - this.stats.fuel - this.stats.repair - upkeep), money: s.money, bestCombo: this.stats.combo, fameGained: this.stats.fame,
      headline: tr(paper, this.vars()),
    };
    this.track('day_completed', { ...this.playInfo(), jobs: sum.jobs, earned: sum.earned, crashes: this.stats.crashes });
    s.day++;
    s.fuel = Math.max(s.fuel, 0.3);
    this.progress.save();
    void ui.fade(0, 0.5);
    await ui.summary(sum);
    this.busy = false;
    await this.startDay();
  }

  /** Back on the nearest road, facing roughly the same way. */
  respawn(x = this.sim.pos.x, z = this.sim.pos.z, water = false) {
    if (this.busy) return;
    this.busy = true;
    this.banter.hush();
    const s = this.progress.s;
    // Back on the road it waits for the driver.
    this.w.input.cruise = false;
    if (water) this.sim.locked = true;
    void this.w.ui.fade(1, 0.25).then(() => {
      const L = this.w.layout, event = L.streetEvent;
      const closed = event?.kind === 'rehearsal' && dist2(x, z, event.x, event.z) < ENSAIO_END + 4 ? event.edge : undefined;
      const e = L.nearestEdge(x, z, (r) => r.id !== closed && (r.surface !== 'wood' || !water));
      const h = headingOf(e.dx, e.dz);
      const flip = Math.cos(h - this.sim.heading) < 0;
      this.w.traffic?.clearAround(e.x, e.z, 14);
      this.sim.teleport(e.x, this.groundY(e.x, e.z), e.z, flip ? h + Math.PI : h);
      this.stuckT = 0;
      this.rig.snap(this.sim);
      this.lastPos.copy(this.sim.pos);
      this.sim.locked = false;
      if (water) {
        this.w.ui.toast(tr(TX.river), 'drop');
        this.bay.shock(5, this.sim);
        this.cabin.crash(6, this.progress.rules.discomfort);
        if (!this.pedaling) s.health = clamp(s.health - 0.05 * this.progress.rules.damage);
      }
      this.busy = false;
      this.refreshRoute(true);
      return this.w.ui.fade(0, 0.3);
    });
  }

  /** The tow truck: petrol for an empty tank, otherwise a free lift back to the road. */
  rescue() {
    const s = this.progress.s;
    if (this.mode !== 'drive') return;
    if (s.fuel > RESCUE.below) return this.respawn();
    s.money = Math.max(0, s.money - RESCUE.price);
    this.stats.fuel += RESCUE.price;
    s.fuel = Math.max(s.fuel, 0.35);
    this.sim.jam = this.stuckT = 0;
    this.lowFuelWarned = false;
    this.w.audio.play('refuel');
    this.w.ui.toast(tr(TX.rescued), 'fuel');
  }

  // ------------------------------------------------------------ input actions

  action(a: Action, inMenu = false) {
    const { ui } = this.w;
    if (this.runner?.deciding) return;
    if (a === 'pause') {
      if (this.photo) return this.setPhoto(false);
      if (this.paused) return this.resume();
      if (this.mode === 'drive' && !inMenu && !ui.blocking) this.pause();
      return;
    }
    if (this.mode !== 'drive' || this.busy) return;
    switch (a) {
      case 'interact':
        if (this.progress.s.fuel <= 0.005 && this.zone?.kind !== 'fuel') return this.rescue();
        // Thumbs have no R key: for them the prompt itself is the button.
        if (this.stuckT > 0 && this.device === 'touch') return this.respawn();
        if (this.zone?.kind === 'garage') void this.openShop();
        else if (this.zone?.kind === 'offer') void this.accept(this.zone.job!);
        break;
      case 'phone':
        if (inMenu || ui.blocking) ui.hidePhone();
        else this.openPhone();
        break;
      case 'camera':
        this.rig.cycle();
        break;
      case 'reset':
        if (Math.abs(this.sim.speed) < 4) this.respawn(this.sim.pos.x, this.sim.pos.z, false);
        break;
      case 'cruise':
        this.w.input.cruise = !this.w.input.cruise;
        break;
      case 'photo':
        if (this.photo || !(inMenu || ui.blocking)) this.setPhoto(!this.photo);
        break;
      case 'radio':
        this.radio = !this.radio;
        this.tuneRadio(0.5);
        ui.setRadio(this.radio);
        break;
      case 'lights':
        if (!inMenu || this.photo) this.lights = this.lights === null ? this.night < 0.4 : null;
        break;
    }
  }
  private radio = true;
  get radioOn() {
    return this.radio;
  }

  tuneRadio(intensity: number) {
    const regular = this.hour < 9 || this.hour >= 18.5 ? 'river' : 'city';
    const track = this.runner?.job.kind === 'race' ? 'race' : this.festivalNight ? 'festival' : regular;
    this.w.audio.music(this.radio ? track : 'none', intensity, this.progress.s.loadout.sound);
  }
  private lights: boolean | null = null;

  openPhone() {
    this.tutorial.phoneOpened();
    this.w.audio.play('phone');
    this.w.ui.showPhone({ offers: this.offersForPhone(), active: this.runner?.hud() ?? null, money: this.progress.s.money });
  }

  private offersForPhone(): Job[] {
    return [...(this.story ? [this.story] : []), ...(this.streets.offer ? [this.streets.offer] : []), ...this.board.offers];
  }

  /** Offers with a sign in the street, never two in one spot. The story comes first, then the special call; the rest wait in the phone. */
  private get signs(): Job[] {
    const out: Job[] = [];
    for (const o of this.offersForPhone()) if (clear(o, out)) out.push(o);
    return out;
  }

  private signColor(o: Job) {
    return o.story ? 0xffd23c : o.locked ? 0x8a8f98 : o === this.streets.offer ? 0xffc21c : JOBS[o.kind].color;
  }

  pause() {
    this.paused = true;
    this.w.audio.setPaused(true);
    this.w.ui.showPause(this.progress.s.stats);
  }
  resume() {
    this.paused = false;
    this.w.audio.setPaused(false);
    this.w.ui.hidePause();
  }

  /**
   * Whether a finger can turn the camera from this point of the screen while driving: by the motocar, roof and load included,
   * or by anything if that is out of the picture, as there would be no way to look back. Units as in `CameraRig.shows`.
   */
  grabs(x: number, y: number, r: number) {
    const roof = this.progress.s.loadout.canopy > 0 && this.w.model.root.userData.canopy !== false;
    return this.rig.away || this.rig.shows(x, y, r, Math.max(roof ? ROOF : 0, ...this.bay.aboard.map((i) => i.home.y + CARGO[i.kind].size[1])));
  }

  setPhoto(on: boolean) {
    this.photo = on;
    this.rig.ease(0.6);
    this.rig.orbitAround(on ? this.sim.pos : null, 6.2, 1.6, 0, this.sim.heading + 0.6, 0.95);
    this.w.ui.photoMode(on);
  }

  // ------------------------------------------------------------ guidance

  /** The mission the GPS leads to while no job is on. Everything else is for the player to pick, so it gets no line. */
  private get lead(): Job | null {
    return this.story && !this.story.locked ? this.story : null;
  }

  /** Called with the phone open, when no frame comes by to bring the map up to date. */
  setPin(to: MapPin | null) {
    this.pin = to && { ...to };
    this.refreshRoute(true);
    this.syncMarkers();
    this.hud.map.pin = this.pin;
    this.hud.map.route = this.route;
  }

  /** The pin stays with its job, and goes once the player is there. */
  private watchPin() {
    const { pin } = this;
    if (!pin) return;
    if (pin.job) {
      const o = this.offersForPhone().find((j) => j.id === pin.job);
      if (!o) {
        this.pin = null;
        this.w.ui.toast(tr(TX.pinGone), 'drop');
        return;
      }
      pin.x = o.x;
      pin.z = o.z;
      // Nobody takes it while the player is on the way.
      o.ttl = Math.max(o.ttl, 60);
    }
    if (this.runner || dist2(pin.x, pin.z, this.sim.pos.x, this.sim.pos.z) > 12) return;
    this.pin = null;
    this.w.ui.toast(tr(TX.pinHere, { p: pin.label }), 'drop');
  }

  /** Whether there is a line on the map to follow. */
  get guided() {
    return !!this.route;
  }

  /** The line on the maps, and how far there is to go. */
  refreshRoute(force = false) {
    if (this.mode !== 'drive' && this.mode !== 'cut') return;
    const goal = this.runner ? this.runner.goal : this.pin ?? this.lead;
    if (!goal) {
      this.route = null;
      return;
    }
    const moved = dist2(goal.x, goal.z, this.routeGoal.x, this.routeGoal.z) > 3;
    const p = this.sim.pos;
    let off = Infinity;
    if (this.route && !moved && !force) {
      for (let i = 1; i < this.route.length; i++) {
        const a = this.route[i - 1], b = this.route[i];
        const dx = b.x - a.x, dz = b.z - a.z;
        const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1));
        off = Math.min(off, Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z));
      }
    }
    const r = this.w.layout.route(p.x, p.z, goal.x, goal.z);
    this.routeLen = r.length;
    if (!force && !moved && off < 13) return;
    this.routeGoal = { x: goal.x, z: goal.z };
    this.route = r.points;
  }

  private clearMarkers() {
    for (const id of this.markers) this.w.fx.setMarker(id, null);
    this.markers.clear();
  }

  private looseSign({ obj: { position: p } }: BayItem): MarkerSpec {
    return { x: p.x, y: this.groundY(p.x, p.z), z: p.z, radius: 2.4, icon: 'drop', color: 0xff5a3c, beam: true };
  }

  private syncMarkers() {
    const want = new Map<string, MarkerSpec>();
    const put = (id: string, x: number, z: number, icon: MarkerSpec['icon'], color: number, o: Partial<MarkerSpec> = {}) => want.set(id, { x, y: this.groundY(x, z), z, radius: 4.6, icon, color, ...o });
    if (this.mode === 'drive' || this.mode === 'cut') {
      const r = this.runner;
      if (!this.pedaling) for (const p of this.fuelStops) put(p.id, p.stop.x, p.stop.z, 'fuel', 0x5fe08a, { radius: 4.2 });
      if (!r) {
        const g = this.w.layout.place('oficina');
        if (!this.pedaling) put('garage', g.stop.x, g.stop.z, 'garage', 0xffb52e);
        for (const o of this.signs) put(o.id, o.x, o.z, o.story ? 'star' : o.icon, this.signColor(o), o.story ? { beam: true, radius: 5 } : {});
        const { pin } = this;
        if (pin) {
          // On a spot that has a sign already, that one lights up instead.
          const sign = [...want.values()].find((m) => dist2(m.x, m.z, pin.x, pin.z) < APART);
          if (sign) sign.beam = true;
          else put('pin', pin.x, pin.z, 'drop', PIN_COLOR, { beam: true, radius: 5 });
        }
      } else if (r.phase === 'race' || r.phase === 'countdown') {
        const gates = r.job.gates;
        for (let i = r.gate; i < Math.min(r.gate + 2, gates.length); i++) put(`gate${i}`, gates[i].x, gates[i].z, 'flag', i === r.gate ? 0xffd23c : 0xffffff, { radius: 6, beam: i === r.gate, heading: gates[i].heading });
      } else {
        const t = r.target;
        if (t?.via) put(`via${r.idx}`, t.x, t.z, 'flag', r.color, { beam: true, radius: 6, heading: t.heading });
        else if (t) put('target', t.x, t.z, r.phase === 'go' || r.phase === 'load' ? r.icon : r.job.kind === 'boi' ? 'boi' : 'drop', r.color, { beam: true, radius: 5, progress: r.progress });
      }
      for (const i of this.bay.loose) want.set(looseId(i), this.looseSign(i));
      for (const f of this.feathers) if (f.shown && !f.taken) put(`f${f.id}`, f.x, f.z, 'feather', f.id % 2 ? 0xff3b30 : 0x2f7bff, { radius: 1.2 });
    }
    for (const id of this.markers) if (!want.has(id)) this.w.fx.setMarker(id, null);
    this.markers = new Set(want.keys());
    for (const [id, m] of want) this.w.fx.setMarker(id, m);
  }

  // ------------------------------------------------------------ simulation

  /** One 1/60 s tick. */
  fixed(input = this.w.input.drive) {
    if (this.runner?.deciding) return;
    const dt = STEP;
    const w = this.w;
    const live = this.mode === 'drive' || this.mode === 'cut';
    const honk = w.input.horn && this.mode === 'drive';
    const s = this.progress.s;
    this.sim.power = s.fuel <= 0.004 ? 0.22 : s.health < 0.25 ? 0.72 : 1;
    const drive = this.mode === 'drive' && !this.photo ? input : IDLE;
    BOOST.steer = drive.steer;
    BOOST.throttle = drive.throttle;
    BOOST.brake = drive.brake;
    BOOST.handbrake = drive.handbrake;
    BOOST.boost = !this.pedaling && drive.boost && this.stunts.boost > 0.02;
    if (BOOST.boost && !this.sim.boosting && this.mode === 'drive') w.audio.play('boost');
    this.sim.wet = this.wetness;
    this.sim.step(BOOST);
    const rival = this.runner?.rival ?? undefined;
    if (rival) {
      rival.drive(this.sim, this.runner!.gate);
      if (rival.honking) w.audio.play('trafficHorn', { pos: rival.pos, gain: 1.4, rate: 1.14 });
    }
    const probe = { pos: this.sim.pos, vel: this.sim.vel, heading: this.sim.heading, honking: honk, hornPower: 0.5 + (s.loadout.horn === 'bibi' ? 0 : 0.5), rival };
    w.traffic?.step(dt, probe);
    // Nobody drives between the driver and the mirror.
    if (this.fitting) w.traffic?.clearAround(w.camera.position.x, w.camera.position.z, 4.5);
    w.peds?.step(dt, probe);
    w.physics.step();
    this.sim.after();
    rival?.after();
    this.bay.step(dt, this.sim, this.cabin.mass);
    this.cabin.step(dt, this.sim);
    this.doorsteps.step(dt, this.sim.pos);
    if (!live) return;

    for (let i = this.timers.length - 1; i >= 0; i--) {
      this.timers[i].t -= dt;
      if (this.timers[i].t <= 0) this.timers.splice(i, 1)[0].fn();
    }
    if (this.mode !== 'drive') return;

    this.stunts.step(dt, this.sim);
    this.runner?.step(dt);
    this.banter.step(dt);
    this.tutorial.step(dt);
    // The offer outlives the held pedal: the thumb has to leave it to accept.
    this.stuckT = this.sim.jam > STUCK_AFTER ? STUCK_OFFER : this.sim.locked || Math.abs(this.sim.speed) > 1.5 ? 0 : this.stuckT - dt;

    // Clock and weather.
    this.hour += dt / HOUR_S;
    if (this.hour > DAY_END && !this.runner && !this.busy) {
      w.ui.toast(tr(TX.late), 'moon');
      void this.endDay();
      return;
    }
    this.hour = Math.min(this.hour, 23.95);
    const slot = RADIO[this.bulletin];
    if (slot && this.hour >= slot.hour) {
      this.bulletin++;
      if (this.radio && this.hour - slot.hour < 0.4 && this.runner?.phase !== 'race') {
        const line = slot.lines[(s.day - 1) % slot.lines.length];
        w.ui.say(tr(SPEAKERS.radio.name), tr(line), SPEAKERS.radio.color);
        this.nextReport = 7;
      }
    }
    this.nextReport -= dt;
    if (this.nextReport <= 0 && this.radio && !this.pedaling && !this.busy && !w.ui.blocking && this.runner?.phase !== 'race') {
      const report = radioNews(this.history, this.bay.runaway?.kind === 'botijao');
      if (report) {
        this.tutorial.hush(7);
        w.ui.bulletin(tr(report, this.vars()));
      }
      this.nextReport = report ? 30 : 0.5;
    }

    // Fuel, distance, records.
    const d = this.sim.pos.distanceTo(this.lastPos);
    this.lastPos.copy(this.sim.pos);
    if (d < 3) s.stats.distance += d;
    s.stats.topSpeed = Math.max(s.stats.topSpeed, this.sim.speed * 3.6);
    s.stats.playSeconds += dt;
    const litres = this.pedaling ? 0 : (0.002 + input.throttle * 0.0145 + (this.sim.boosting ? 0.012 : 0)) * dt;
    s.fuel = Math.max(0, s.fuel - litres / this.sim.tune.fuelLitres);
    if (s.fuel < 0.16 && !this.lowFuelWarned) {
      this.lowFuelWarned = true;
      w.ui.toast(tr(TX.lowFuel), 'fuel', true);
      w.audio.play('uiDeny');
    }

    this.zoneT -= dt;
    if (this.zoneT <= 0) {
      this.zoneT = 0.12;
      this.findZone();
      this.syncMarkers();
      this.checkFeathers();
      if (this.sim.pos.x < BOUNDS.minX || this.sim.pos.x > BOUNDS.maxX || this.sim.pos.z > BOUNDS.maxZ || this.sim.pos.z < BOUNDS.minZ - 10) this.respawn(this.sim.pos.x, this.sim.pos.z, false);
    }
    this.refuel(dt);
    this.routeT -= dt;
    if (this.routeT <= 0) {
      this.routeT = 0.5;
      if (!this.busy && !this.pedaling && s.storyDone > 0 && !this.runner?.deciding) {
        const wet = this.rain > 0.1 || (this.untilRain < 20 && this.untilRain > -this.storm.len * HOUR_S);
        this.updateStreets(gatheringAt(s.day, this.hour, wet));
      }
      this.watchPin();
      this.refreshRoute();
      if (!this.pedaling && this.board.update(0.5, this.jobContext)) this.syncMarkers();
    }
    const reward = this.goals.claim();
    if (reward) {
      this.progress.earn(reward);
      this.stats.earned += reward;
      w.ui.toast(tr(TX.goalDone, { p: reward }), 'star');
      w.audio.play('starPing');
    }
  }

  updateStreets(kind: Gathering | null) {
    const { layout, traffic, ui } = this.w;
    const was = layout.streetEvent;
    const notice = this.streets.update(this.progress.s.day, kind, this.team, this.runner, this.jobContext);
    const event = layout.streetEvent;
    if (traffic) traffic.density = event && dist2(event.x, event.z, this.sim.pos.x, this.sim.pos.z) < 150 ? 1.23 : 1;
    if (was === event) return;
    if (notice) {
      this.tutorial.hush(7);
      if (this.radio) ui.bulletin(notice);
      else if (event?.edge !== undefined) ui.toast(notice, 'flag');
      this.nextReport = 9;
    }
    this.refreshRoute(true);
    this.syncMarkers();
    this.findZone();
  }

  private findZone() {
    this.zone = null;
    if (this.busy) return;
    const p = this.sim.pos;
    const near = (x: number, z: number, r = 5.4) => dist2(p.x, p.z, x, z) < r;
    if (!this.pedaling) for (const f of this.fuelStops) if (near(f.stop.x, f.stop.z, 6) && this.progress.s.fuel < 0.985) { this.zone = { kind: 'fuel', place: f }; return; }
    if (this.runner) return;
    for (const o of this.signs) if (near(o.x, o.z)) { this.zone = { kind: 'offer', job: o }; return; }
    const g = this.w.layout.place('oficina').stop;
    if (!this.pedaling && near(g.x, g.z)) this.zone = { kind: 'garage' };
  }

  private refuel(dt: number) {
    if (this.zone?.kind !== 'fuel' || !this.w.input.interactHeld || Math.abs(this.sim.speed) > 1.5) return;
    const s = this.progress.s;
    const cap = this.sim.tune.fuelLitres;
    const want = Math.min(3.4 * dt, (1 - s.fuel) * cap);
    if (s.money < 1 && s.fuel > 0.12) {
      if (this.refuelAcc <= 0) this.w.ui.toast(tr(TX.noMoney), 'coin');
      this.refuelAcc = 1;
      return;
    }
    s.fuel = clamp(s.fuel + want / cap);
    this.refuelSpent += want * FUEL_PRICE;
    const whole = Math.floor(this.refuelSpent);
    if (whole > 0) {
      const pay = Math.min(whole, Math.floor(s.money));
      s.money -= pay;
      this.stats.fuel += pay;
      this.refuelSpent -= whole;
    }
    this.refuelAcc -= dt;
    if (this.refuelAcc <= 0) {
      this.refuelAcc = 0.55;
      this.w.audio.play('refuel');
    }
    if (s.fuel > 0.3) this.lowFuelWarned = false;
    if (s.fuel >= 0.995) {
      s.fuel = 1;
      this.w.ui.toast(tr(TX.full), 'fuel');
      this.progress.save();
    }
  }

  private checkFeathers() {
    const p = this.sim.pos;
    for (const f of this.feathers) {
      if (f.taken) continue;
      const d = dist2(p.x, p.z, f.x, f.z);
      f.shown = d < 110;
      if (d < 3 && Math.abs(p.y - f.y) < 4) {
        f.taken = true;
        const s = this.progress.s;
        s.feathers.push(f.id);
        this.progress.earn(12);
        this.stats.earned += 12;
        this.goals.add('feather', 1);
        this.w.audio.play('feather');
        this.w.fx.emit('feathers', new THREE.Vector3(f.x, f.y + 1.2, f.z), { n: 22 });
        this.w.ui.toast(tr(TX.feather, { n: s.feathers.length, m: FEATHERS }), 'feather');
        for (const l of this.progress.addFame(4)) this.after(1.5, () => this.announceLevel(l));
        if (s.feathers.length === FEATHERS && !s.ownedPaints.includes('ouro')) {
          s.ownedPaints.push('ouro');
          this.w.ui.toast(tr(TX.feathersAll), 'star');
        }
        this.progress.save();
      }
    }
  }

  // ------------------------------------------------------------ per frame

  /** Smooth values, camera and HUD. `alpha` blends the last two physics states. */
  frame(dt: number, alpha: number) {
    const w = this.w;
    const h = this.lookHour;
    this.night = h < 12 ? 1 - smoothstep(5.1, 6.2, h) : smoothstep(17.6, 18.9, h);
    const inStorm = this.hour > this.storm.at && this.hour < this.storm.at + this.storm.len;
    if (this.mode === 'drive' && !this.stormWarned && this.hour > this.storm.at - 0.35) {
      this.stormWarned = true;
      w.ui.toast(tr(TX.storm), 'drop');
      w.audio.play('thunder');
    }
    this.rain = damp(this.rain, inStorm && this.mode !== 'title' ? 1 : 0, 0.32, dt);
    this.wetness = damp(this.wetness, this.rain > 0.2 ? 1 : 0, this.rain > 0.2 ? 0.35 : 0.06, dt);
    this.flood = damp(this.flood, this.rain > 0.2 ? 1 : 0, this.rain > 0.2 ? 0.1 : 0.015, dt);
    const base = this.night * clamp(0.18 + 0.075 * this.progress.s.level + (this.progress.s.finished ? 0.6 : 0));
    this.festival = damp(this.festival, this.festivalNight ? 1 : base, 0.8, dt);
    this.showLevel = damp(this.showLevel, this.finaleT > 0 ? 1 : this.festivalNight ? 0.45 : this.festival * 0.25, 0.7, dt);
    w.arena.setShow(this.showLevel);
    this.flash = damp(this.flash, 0, 5, dt);

    this.viewPos.lerpVectors(this.sim.prevPos, this.sim.pos, alpha);
    this.viewQuat.slerpQuaternions(this.sim.prevQuat, this.sim.quat, alpha);
    w.model.root.position.copy(this.viewPos);
    w.model.root.quaternion.copy(this.viewQuat);
    const pose = this.sim.pose;
    pose.headlight = this.finaleT <= 0 && (this.lights ?? (this.night > 0.25 || this.rain > 0.5));
    pose.damage = 1 - this.progress.s.health;
    pose.horn = w.input.horn && this.mode === 'drive';
    // At the mirror the driver looks at whoever is choosing.
    pose.gaze = this.fitting ? clamp(angleDiff(this.sim.heading, headingOf(w.camera.position.x - this.viewPos.x, w.camera.position.z - this.viewPos.z)), -1, 1) * 0.8 : undefined;
    const dirt = this.sim.surface === 'dirt' && this.sim.speed > 3 ? 1 : this.rain > 0.4 ? 0 : -1;
    pose.dirt = clamp(pose.dirt + dirt * dt * (dirt > 0 ? 0.02 : 0.004) - this.rain * dt * 0.03);
    this.bay.render();
    w.model.lash(this.bay.tied, dt);
    w.model.update(pose, dt, this.night);
    // What rolls away takes its sign along.
    for (const i of this.bay.loose) if (this.markers.has(looseId(i))) w.fx.setMarker(looseId(i), this.looseSign(i));
    // They belong to the interface, which stays out of photos.
    w.fx.signs = !this.photo;
    this.cabin.render();
    this.runner?.rival?.render(dt, this.night, alpha);

    if (this.finaleT > 0) this.stepShow(dt);
    else if (this.festivalNight && this.mode === 'drive') {
      this.fireT -= dt;
      if (this.fireT < 0) {
        this.fireT = 0.7 + Math.random() * 1.6;
        const a = Math.random() * 6.3, r = 60 + Math.random() * 70;
        this.launch(this.sim.pos.x + Math.cos(a) * r, this.sim.pos.y + 34 + Math.random() * 26, this.sim.pos.z + Math.sin(a) * r, 1);
      }
    }

    if (this.mode === 'title' && !this.fitting) this.cycleTitle();
    // Somebody turned the phone.
    if ((this.fitting || this.mode === 'shop') && this.tall !== w.camera.aspect < 1) this.aim();
    this.rig.update(dt, this.viewPos, this.viewQuat, this.sim, w.input.lookX, w.input.lookY, w.input.lookBack, w.input.looking);
    // Out of the way only while looking through the driver's own eyes: the workshop, the mirror and the story show everybody.
    w.model.setRiderVisible(this.rig.cinematic || this.rig.mode !== 'hood');
    this.fillHud();
    w.ui.setHud(this.hud);
  }
  private fireT = 1;

  private launch(x: number, y: number, z: number, size: number) {
    const c = this.team === 'garantido' ? [0xff2a2a, 0xff5a5a, 0xffd23c, 0xffffff] : [0x2f7bff, 0x59b0ff, 0xffd23c, 0xffffff];
    const at = new THREE.Vector3(x, y, z);
    this.w.fx.firework(at, this.rng.pick(c), size);
    // The shell bursts 0.95 s after launch; the sample opens with half a second of whistle.
    this.after(0.45, () => this.w.audio.play('firework', { pos: at }));
  }

  private stepShow(dt: number) {
    this.finaleT += dt;
    const f = this.w.arena.finish;
    const d = this.dancer;
    if (d) {
      const t = this.finaleT;
      d.position.y = f.y + Math.abs(Math.sin(t * 4.1)) * 0.28;
      d.rotation.y = Math.PI + Math.sin(t * 1.05) * 0.8;
      d.rotation.z = Math.sin(t * 4.1) * 0.07;
      d.position.x = f.x + Math.sin(t * 0.7) * 1.6;
    }
    this.fireT -= dt;
    if (this.fireT < 0) {
      this.fireT = 0.28 + Math.random() * 0.45;
      const a = Math.random() * 6.3, r = 26 + Math.random() * 55;
      this.launch(f.x + Math.cos(a) * r, f.y + 36 + Math.random() * 30, f.z + Math.sin(a) * r + 20, 1.2 + Math.random() * 0.6);
      if (Math.random() < 0.25) this.w.audio.play('crowdCheer', { gain: 0.7 });
      this.w.fx.emit('confetti', new THREE.Vector3(f.x + (Math.random() - 0.5) * 24, f.y + 9, f.z + (Math.random() - 0.5) * 24), { n: 24, team: this.team });
    }
  }

  private cycleTitle() {
    if (!this.rig.shotDone) return;
    this.titleShot = (this.titleShot + 1) % 6;
    const L = this.w.layout;
    const v = (x: number, h: number, z: number) => new THREE.Vector3(x, this.groundY(x, z) + h, z);
    const p = this.sim.pos, h = this.sim.heading;
    const at = (f: number, s: number, y: number) => new THREE.Vector3(p.x + Math.sin(h) * f + Math.cos(h) * s, p.y + y, p.z + Math.cos(h) * f - Math.sin(h) * s);
    const cg = L.place('curral_garantido');
    const shots = [
      { from: at(6.4, 3.8, 1.25), to: at(5.2, 5.2, 1.9), lookFrom: at(0.4, 1.6, 1.1), lookTo: at(0.2, 1.5, 1.15), seconds: 9, fov: 42 },
      { from: v(3.4, 7, 345), to: v(3.4, 3.4, 262), lookFrom: v(0, 13, 150), lookTo: v(0, 18, 130), seconds: 10, fov: 46 },
      { from: v(-262, 16, -60).setY(17), to: v(-206, 9, -74).setY(9), lookFrom: v(-160, 5, -30), lookTo: v(-150, 4, -26), seconds: 10, fov: 48 },
      { from: v(34, 30, 352), to: v(-22, 15, 386), lookFrom: v(0, 9, 480), lookTo: v(0, 8, 470), seconds: 10, fov: 52 },
      { from: v(470, 9, 96).setY(9), to: v(486, 5.5, 128).setY(6), lookFrom: v(520, 3, 160).setY(3), lookTo: v(510, 3, 176).setY(3), seconds: 9, fov: 50 },
      { from: v(cg.x - 40, 7, cg.z + 58), to: v(cg.x + 6, 4, cg.z + 50), lookFrom: v(cg.x, 6, cg.z), lookTo: v(cg.x + 4, 6, cg.z), seconds: 9, fov: 50 },
    ];
    this.rig.play(shots[this.titleShot]);
  }

  private fillHud() {
    const h = this.hud;
    const s = this.progress.s;
    const r = this.runner;
    h.visible = this.mode === 'drive' && !this.photo;
    h.money = Math.floor(s.money);
    h.level = s.level;
    h.pedaling = this.pedaling;
    h.title = this.pedaling ? this.pedalTitle : tr(this.progress.title);
    h.fame = s.fame;
    h.fameFrom = this.progress.fameFrom;
    h.fameTo = this.progress.fameTo;
    h.day = s.day;
    const hh = Math.floor(this.hour), mm = Math.floor(((this.hour % 1) * 60) / 5) * 5;
    h.clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    h.dayProgress = clamp((this.hour - DAY_START) / (DAY_END - DAY_START));
    h.speed = Math.abs(this.sim.speed) * 3.6;
    h.rpm = this.sim.pose.rpm;
    h.fuel = s.fuel;
    h.health = s.health;
    h.boost = this.stunts.boost;
    h.boosting = this.sim.boosting;
    h.cruise = this.w.input.cruise;
    if (!h.visible) return;
    if (!this.w.ui.blocking) h.nowPlaying = this.w.audio.nowPlaying;
    h.street = this.w.layout.streetName(this.sim.pos.x, this.sim.pos.z);
    h.goals = this.goals.list();
    h.combo = this.stunts.active ? { points: this.stunts.points, mult: this.stunts.mult, timeLeft: this.stunts.left, label: this.stunts.label }
      : this.stunts.saved.t > 0 ? { points: this.stunts.saved.total, mult: this.stunts.saved.mult, timeLeft: 1, label: tr(TX.banked), saved: true } : null;
    h.job = r ? r.hud() : null;
    if (r) {
      const o = r.objective();
      const detail = s.difficulty === 'hard' && r.late > 0 && r.phase === 'run'
        ? tr(TX.lastChance, { n: Math.ceil(this.progress.rules.grace - r.late) }) : o.detail;
      h.objective = { icon: r.target?.via ? 'flag' : r.phase === 'run' || r.phase === 'drop' ? (r.job.kind === 'boi' ? 'boi' : 'drop') : r.icon, color: r.color, title: o.title, detail, distance: this.routeLen, dare: o.dare };
    } else {
      const j = this.lead, { pin } = this;
      h.objective = pin ? { icon: 'drop', color: PIN_COLOR, title: pin.label, detail: tr(TX.pin), distance: this.routeLen } : j
        ? { icon: 'star', color: 0xffd23c, title: tr(TX.mission, { t: j.title }), detail: `${j.client} · R$ ${j.pay}`, distance: this.routeLen }
        : this.pedaling ? null : { icon: 'express', color: 0xffc21c, title: tr(TX.pick), detail: tr(TX.pickD), distance: null };
    }
    h.prompt = this.prompt();
    h.phoneHint = this.tutorial.phoneHint;
    h.warning = s.fuel < 0.12 ? 'fuel' : s.health < 0.25 ? 'damage' : this.bay.loose.length ? 'cargo' : r && r.phase === 'run' && r.timeLeft < 10 ? 'time' : null;
    const m = h.map;
    m.x = this.viewPos.x;
    m.z = this.viewPos.z;
    m.heading = this.sim.heading;
    m.route = this.route;
    m.pin = this.pin;
    this.fillBlips(m.blips);
    h.speech = this.banter.hud(this.w.camera);
  }

  private fillBlips(out: HudState['map']['blips']) {
    out.length = 0;
    const event = this.w.layout.streetEvent;
    const calling = !this.runner && this.streets.offer;
    // The special call already marks the party it comes from, unless the party closes a street.
    if (event && (event.edge !== undefined || !calling)) out.push({ x: event.x, z: event.z, icon: event.edge !== undefined ? 'flag' : 'star', color: event.edge !== undefined ? 0xff5a3c : 0xffc21c });
    if (!this.pedaling) for (const p of this.fuelStops) out.push({ x: p.stop.x, z: p.stop.z, icon: 'fuel', color: 0x5fe08a });
    const r = this.runner;
    if (r) {
      const g = r.goal;
      if (g) out.push({ x: g.x, z: g.z, icon: this.bay.loose.length ? 'drop' : r.phase === 'race' || r.target?.via ? 'flag' : r.phase === 'go' ? r.icon : 'drop', color: this.bay.loose.length ? 0xff5a3c : r.color, major: true });
      if (r.motorcade) for (const car of r.motorcade.cars) if (car.visible) out.push({ x: car.x, z: car.z, icon: 'express', color: 0xffedac });
      if (r.rival) out.push({ x: r.rival.pos.x, z: r.rival.pos.z, icon: 'race', color: r.rival.mapColor });
    } else {
      const g = this.w.layout.place('oficina').stop;
      if (!this.pedaling) out.push({ x: g.x, z: g.z, icon: 'garage', color: 0xffb52e, major: true });
      // The last one drawn lies on top.
      for (const o of this.signs.reverse()) out.push({ x: o.x, z: o.z, icon: o.story ? 'star' : o.icon, color: this.signColor(o), ...(o.story || o === this.streets.offer ? { major: true } : {}) });
      const { pin } = this;
      if (pin) {
        const blip = out.find((b) => dist2(b.x, b.z, pin.x, pin.z) < APART);
        if (blip) blip.major = true;
        else out.push({ x: pin.x, z: pin.z, icon: 'drop', color: PIN_COLOR, major: true });
      }
    }
  }

  private prompt(): HudState['prompt'] {
    const s = this.progress.s;
    if (this.busy) return null;
    if (s.fuel <= 0.005 && this.zone?.kind !== 'fuel') return { key: PROMPT_KEYS.act[this.device], text: tr(TX.rescue, { p: RESCUE.price }), act: true };
    if (this.stuckT > 0) return { key: PROMPT_KEYS.reset[this.device], text: tr(TX.stuck), act: true };
    const r = this.runner;
    if (r) {
      const hint = r.stopHint;
      if (hint) return { key: PROMPT_KEYS.stop[this.device], text: hint };
      const p = r.progress;
      if (p !== undefined) return { key: '', text: r.objective().title, progress: p };
    }
    const act = PROMPT_KEYS.act[this.device];
    const z = this.zone;
    if (!z || Math.abs(this.sim.speed) > 9) return this.tutorial.prompt;
    if (z.kind === 'fuel') return { key: act, text: tr(TX.fuel, { p: FUEL_PRICE }), progress: s.fuel, act: true };
    if (z.kind === 'garage') return { key: act, text: tr(TX.garage), act: true };
    const o = z.job!;
    return { key: act, text: o.locked ?? tr(TX.take, { t: o.title, p: o.pay }), act: true };
  }
}

const PROMPT_KEYS = { act: { keys: 'E', pad: 'X', touch: 'OK' }, reset: { keys: 'R', pad: 'R3', touch: 'OK' }, stop: { keys: 'S', pad: 'LT', touch: '▼' } };
const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false };
const BOOST = { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false };
