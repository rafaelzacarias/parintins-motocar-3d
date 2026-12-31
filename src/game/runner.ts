/** Executes one accepted job from pickup to payout. */
import * as THREE from 'three';
import { Motorcade } from '../actors/traffic/motorcade';
import type { PersonHandle } from '../core/contracts';
import { tr, type Txt } from '../core/lang';
import { clamp, dist2, headingOf } from '../core/math';
import type { JobHud, JobResult } from '../ui/contracts';
import { stackHeight } from '../vehicle/cargo/relief';
import { CARGO } from '../vehicle/contracts';
import { ALARM, voiceOf, type Voice } from './banter';
import { teamTint } from './cast';
import { AWAITED, BAIL, CHANTS, DELIVERY, HAIL, LOADING, PAX, remarks, REQUESTS, RIVAL_LINES, SERVED, SNAP, type Wait } from './chatter';
import { JOBS, TEAM_INFO } from './data';
import { ZAP } from './farewells';
import type { Game } from './game';
import { measure, type Job, type StopPlan } from './jobs';
import { rememberCustomer } from './history';
import { requestFor, type Request, type RequestKind } from './requests';
import { Rival } from './rival';

export type Phase = 'go' | 'load' | 'run' | 'drop' | 'photo' | 'countdown' | 'race' | 'over';

const T = (pt: string, en: string): Txt => ({ pt, en });
const TX = {
  goPick: T('Vá buscar: {p}', 'Go pick up: {p}'),
  goRace: T('Vá até a largada', 'Get to the start line'),
  stopHere: T('Pare no círculo', 'Stop inside the circle'),
  loading: T('Carregando...', 'Loading...'),
  boarding: T('Embarcando...', 'Boarding...'),
  dropping: T('Descarregando...', 'Unloading...'),
  photo: T('Hora da foto!', 'Photo time!'),
  errand: T('Espere o passageiro voltar', 'Wait for your passenger'),
  extra: T('Extra do Zap', 'Zap bonus'),
  tipTime: T('Gorjeta: {n}s', 'Tip: {n}s'),
  missedTip: T('Sem gorjeta. O frete continua!', 'No tip. The job is still on!'),
  deliver: T('Entregue em {p}', 'Deliver to {p}'),
  take: T('Leve até {p}', 'Take them to {p}'),
  tour: T('Próxima parada: {p}', 'Next stop: {p}'),
  parade: T('Desfile até {p}', 'Parade to {p}'),
  lead: T('Puxe a carreata', 'Lead the motorcade'),
  arch: T('Arco {n}/{total} · {p}', 'Arch {n}/{total} · {p}'),
  regroup: T('Espere a carreata', 'Wait for the convoy'),
  easeOff: T('Devagar! A fila ficou pra trás', 'Ease off! The convoy’s falling behind'),
  together: T('Carreata reunida', 'Convoy together'),
  welcome: T('Chegada em São José', 'Arrival at São José'),
  gate: T('Passe pelos arcos', 'Clear the gates'),
  recover: T('Carga na pista! Volta e pega', 'Cargo on the road! Go back for it'),
  chase: T('Tá rolando! Corre atrás!', "It's rolling away! Chase it!"),
  base: T('Frete', 'Fare'),
  speed: T('Rapidez', 'Speed bonus'),
  care: T('Carga perfeita', 'Perfect cargo'),
  lost: T('Carga perdida', 'Lost cargo'),
  damage: T('Avarias', 'Damages'),
  late: T('Atraso', 'Late'),
  tips: T('Gorjeta', 'Tips'),
  fresh: T('Frescor', 'Freshness'),
  cold: T('Friagem', 'Chill'),
  hot: T('Quentura', 'Warmth'),
  show: T('Show de rua', 'Street show'),
  home: T('Bônus da torcida', 'Home crowd bonus'),
  win: T('1º lugar', '1st place'),
  second: T('2º lugar (consolação)', '2nd place (consolation)'),
  late1: T('Tá atrasad{o|a}! Corre!', "You're late! Hurry!"),
  timedOut: T('Tempo esgotado. Tenta de novo!', 'Time’s up. Try again!'),
  cancel: T('O cliente desistiu', 'The client gave up'),
  allLost: T('A carga foi toda embora', 'All the cargo is gone'),
  missing: T('Faltou uma entrega. Tenta de novo!', 'A delivery is missing. Try again!'),
  ruined: T('A carga não aguentou', 'The cargo did not survive'),
  mood: T('Os passageiros desistiram da corrida', 'The passengers bailed out'),
  abandoned: T('Frete abandonado', 'Job abandoned'),
  raceLost: T('O Tonho chegou primeiro...', 'Tonho got there first...'),
  raceWon: T('Comeu poeira, Tonho!', 'Eat dust, Tonho!'),
  boi: T('A ilha inteira tá te esperando', 'The whole island is waiting for you'),
  asked: T('Pedido: {t}', 'Dare: {t}'),
  granted: T('PEDIDO ATENDIDO! +R$ {n}', 'DARE DONE! +R$ {n}'),
  dares: T('Pedidos atendidos', 'Dares completed'),
};

/** Metres from which somebody waiting can be heard, and from which there is no need to shout any more. */
const EARSHOT = 36, HERE = 9;
const ZONE_R = 5.2;
const ZONE_SPEED = 2.6;

type Dare = keyof typeof REQUESTS;

export class Runner {
  phase: Phase = 'go';
  idx = 0;
  timeLeft: number;
  late = 0;
  fresh = 1;
  delivered = 0;
  abandoned = false;
  gate = 1;
  rival: Rival | null = null;
  motorcade: Motorcade | null = null;
  place = 1;
  private t = 0;
  private client: PersonHandle | null = null;
  private seed = 1;
  private warned = false;
  private chatT = 9;
  private hailed = false;
  private raceT = 0;
  private count = 4;
  private dare: { kind: Dare; t: number; base: number; speed: number; text: string } | null = null;
  private dareCd = 7;
  private dareCash = 0;
  private tauntT = 6;
  crashes = 0;
  deciding = false;
  private rolled = false;
  private changed = false;
  private request: Request | null = null;
  private bonus = 0;
  private tipTime?: number;
  private detourGrace = 0;

  constructor(private g: Game, readonly job: Job, private preview?: RequestKind) {
    this.timeLeft = job.time;
    g.stunts.style = 0;
    g.cabin.calm = job.kind === 'tourist';
    if (job.kind === 'race') return;
    if (job.riders.length) g.cabin.wait(job.riders, job.pickup.px, job.pickup.pz, headingOf(job.pickup.x - job.pickup.px, job.pickup.z - job.pickup.pz));
    else this.spawnClient(job.pickup);
  }

  get target(): StopPlan | null {
    if (this.job.kind === 'race') return this.phase === 'go' ? this.job.pickup : null;
    return this.phase === 'go' || this.phase === 'load' ? this.job.pickup : (this.job.plan[this.idx] ?? null);
  }

  /** Point the GPS should lead to. */
  get goal(): { x: number; z: number } | null {
    const loose = this.g.bay.loose[0];
    if (loose) return { x: loose.obj.position.x, z: loose.obj.position.z };
    if (this.phase === 'race' || this.phase === 'countdown') return this.job.gates[this.gate] ?? null;
    return this.target;
  }

  /** Somebody waits at a stop: the supplier, a neighbour who ordered too and, at the last door, the client in person. */
  private spawnClient(p: StopPlan) {
    const { job: j, g } = this;
    if (this.client) g.doorsteps.leave(this.client);
    g.doorsteps.makeRoom(p.px, p.pz);
    const pickup = p === j.pickup, look = pickup ? j.kind === 'move' && j.face : (p.who?.look ?? j.face);
    const h = g.w.people.spawn(look || { seed: j.seed + 7, kind: j.good || j.kind === 'fish' ? 'vendor' : j.kind === 'gas' ? 'worker' : undefined });
    h.pos.set(p.px, g.groundY(p.px, p.pz), p.pz);
    h.heading = headingOf(p.x - p.px, p.z - p.pz);
    h.anim = 'wave';
    h.speed = 0;
    this.client = h;
  }

  /** Whoever the job is being done for right now. */
  get host(): PersonHandle | null {
    return this.client ?? (this.job.riders.length ? this.g.cabin.lead : null);
  }

  /** Suppliers go without a name. */
  private get voice(): Voice | null {
    const h = this.host, j = this.job;
    return h && voiceOf(h, j.riders.length || h.look === j.face ? j.client : this.target?.who?.name);
  }

  private get wait(): Wait {
    const j = this.job;
    return { kind: j.kind, load: j.load[0] ?? null, keep: j.decay ? j.keep : null, late: this.timeLeft <= 0 };
  }

  /** Whoever is waiting calls out as soon as the motocar is within earshot. */
  private hail() {
    const p = this.target, s = this.g.sim;
    if (p?.via || this.job.epilogue === 'bingao') return;
    const d = p ? dist2(s.pos.x, s.pos.z, p.x, p.z) : Infinity;
    if (d > EARSHOT) return;
    const going = this.phase === 'go';
    // Nobody waits where a ride ends.
    const voice = going || this.client ? this.voice : null;
    if (voice && !this.job.story && (this.job.riders.length ? going : !going && this.idx === this.job.plan.length - 1 && !p?.who)) {
      const greeting = rememberCustomer(this.g.history, this.job);
      if (greeting && this.g.banter.say(voice, tr(greeting, this.g.vars()))) {
        this.hailed = true;
        return;
      }
    }
    this.hailed = d < HERE || !voice || this.g.banter.draw(voice, going ? HAIL : AWAITED, this.wait);
  }

  dispose() {
    if (this.deciding) this.g.w.ui.hideRequest();
    if (this.client) this.g.doorsteps.leave(this.client);
    this.client = null;
    this.rival?.dispose();
    if (this.motorcade) {
      if (this.g.w.traffic) this.g.w.traffic.motorcade = null;
      if (this.g.rig.cinematic) {
        this.g.rig.play(null);
        this.g.rig.ease();
      }
    }
    this.motorcade = null;
    this.rival = null;
    this.g.bay.clear();
    this.g.sim.speedCap = Infinity;
    this.g.rig.loadSize = 0;
    this.g.w.model.root.userData.canopy = true;
  }

  private inZone(p: StopPlan, r = ZONE_R) {
    const s = this.g.sim;
    return dist2(s.pos.x, s.pos.z, p.x, p.z) < r;
  }

  step(dt: number) {
    const g = this.g;
    const j = this.job;
    this.t += dt;
    if (!this.hailed && (this.phase === 'go' || this.phase === 'run')) this.hail();

    if (this.phase === 'run' || this.phase === 'drop' || this.phase === 'photo') {
      const hard = g.progress.s.difficulty === 'hard';
      // Hard deadlines never expire during a forced photo or handover.
      const timed = this.phase === 'run' || (!hard && this.phase === 'drop');
      if (timed) this.timeLeft -= dt;
      if (this.detourGrace > 0) this.detourGrace -= dt;
      else if (j.decay) this.fresh = clamp(this.fresh - j.decay * dt * (g.night > 0.5 && j.keep === 'cold' ? 0.6 : 1));
      if (this.tipTime !== undefined && (this.phase === 'run' || this.idx < j.plan.length - 1) && (this.tipTime -= dt) <= 0) {
        this.bonus = 0;
        this.tipTime = undefined;
        g.w.ui.toast(tr(TX.missedTip), 'clock');
      }
      if (this.timeLeft <= 0 && (!hard || timed)) {
        this.late += dt;
        if (!this.warned) {
          this.warned = true;
          g.w.ui.toast(tr(TX.late1), 'clock', true);
          g.w.audio.play('uiDeny');
        }
        if (this.late > g.progress.rules.grace && (!j.story || hard)) return this.fail(tr(j.story ? TX.timedOut : TX.cancel), ZAP.late);
      }
      if (j.load.length) {
        if ((g.pedaling || j.epilogue) && g.bay.items.some((i) => i.state === 'gone')) return this.fail(tr(TX.missing));
        if (!g.bay.items.some((i) => i.state !== 'gone') && this.delivered === 0) return this.fail(tr(TX.allLost), ZAP.lost);
        if (g.bay.items.every((i) => i.fixed) && g.bay.items.length && g.bay.integrity < 0.12) return this.fail(tr(TX.ruined), ZAP.lost);
      }
      if (j.riders.length && g.cabin.mood <= 0.02) return this.fail(tr(TX.mood));
      if (this.phase === 'run' && j.riders.length && j.kind !== 'tourist' && !this.hasRequest) this.stepDare(dt);
      this.chatT -= dt;
      if (this.chatT < 0 && j.riders.length) {
        this.chatT = 14 + Math.random() * 9;
        if (j.kind === 'tourist' && !j.epilogue) g.banter.aboard(j.client, PAX.tourist);
      }
    }

    switch (this.phase) {
      case 'go': {
        if (!this.inZone(j.pickup, j.kind === 'race' ? 6.5 : ZONE_R)) { this.t = 0; break; }
        if (Math.abs(g.sim.speed) > ZONE_SPEED) { this.t = 0; break; }
        if (j.kind === 'race') return this.lineUp();
        this.phase = 'load';
        this.t = 0;
        if (this.client && this.voice) g.banter.draw(this.voice, LOADING, this.wait);
        g.w.audio.play('load');
        if (j.riders.length) g.cabin.board();
        else {
          const from = new THREE.Vector3(j.pickup.px, g.groundY(j.pickup.px, j.pickup.pz) + 0.7, j.pickup.pz);
          const fixed = j.kind === 'float' || j.kind === 'boi' || j.epilogue === 'carreata';
          const load = j.load.map((k, i) => g.bay.load(k, from, this.seed++ * 7 + j.seed, fixed, i * 0.24));
          const big = Math.max(...load.map(({ kind, rest }) => Math.max((rest + CARGO[kind].size[1]) * 0.55, CARGO[kind].size[0] * 0.5)));
          g.rig.loadSize = clamp((big - 0.45) * 1.1);
          // Fridges, floats and oxen need the roof and benches out of the way.
          g.w.model.root.userData.canopy = !(j.kind === 'move' || j.kind === 'float' || j.kind === 'boi');
        }
        break;
      }
      case 'load': {
        g.sim.locked = true;
        // Whatever got knocked off meanwhile is picked up like any other loose cargo, not waited for.
        const ready = j.riders.length ? !g.cabin.boarding : !g.bay.items.some((i) => i.state === 'transit');
        if (ready && this.t > 0.6) {
          if (!this.rolled && g.progress.s.storyDone > 0 && !g.pedaling && !this.changed) {
            this.rolled = true;
            this.request = requestFor(j, { layout: g.w.layout, slots: g.sim.tune.slots, untilRain: g.untilRain, last: g.progress.s.lastRequest }, this.preview);
            if (this.request && ['extra', 'rain', 'boat'].includes(this.request.kind)) return void this.ask(this.request);
          }
          g.sim.locked = false;
          this.phase = 'run';
          this.t = 0;
          if (j.kind === 'float' || j.kind === 'boi') g.sim.speedCap = 17;
          if (j.epilogue === 'carreata') {
            this.motorcade = new Motorcade(g.w.layout, g.sim.pos, g.team, j.seed);
            if (g.w.traffic) g.w.traffic.motorcade = this.motorcade;
            g.sim.speedCap = 8.3;
          }
          if (this.client) this.client.anim = 'idle';
          const fans = j.riders[0]?.team;
          if (j.epilogue === 'bingao') g.banter.aboard(j.client, [T('Cartela, óculos... Bora, Nazaré!', 'Bingo card, glasses… Let’s go, Nazaré!')]);
          else if (j.riders.length) g.banter.aboard(j.client, j.kind === 'tourist' ? PAX.tourist : [...PAX.board, ...remarks(g.progress.s.look), ...(fans ? CHANTS[fans] : [])]);
          g.w.audio.play('jobAccept');
          if (j.kind === 'gas') g.w.audio.gasJingle(true);
          this.toNext();
        }
        break;
      }
      case 'run': {
        const p = j.plan[this.idx];
        if (!p) return this.complete();
        if (this.request && !g.bay.loose.length && this.t >= 3 && dist2(g.sim.pos.x, g.sim.pos.z, j.pickup.x, j.pickup.z) > 38) {
          return void this.ask(this.request);
        }
        if (this.motorcade) {
          this.motorcade.step(dt, g.sim.pos);
          g.sim.speedCap = this.motorcade.regrouping ? 6 : 8.3;
          if (p.via) {
            if (this.inZone(p, 8)) this.advance();
            break;
          }
          if (this.motorcade.lag > 1) break;
        }
        if (this.client && dist2(g.sim.pos.x, g.sim.pos.z, p.px, p.pz) < 45) this.client.anim = 'wave';
        const r = j.kind === 'boi' && this.idx === j.plan.length - 1 ? 9 : ZONE_R;
        // Whatever was just picked up is still in the air, and counts as delivered too.
        if (this.inZone(p, r) && Math.abs(g.sim.speed) < ZONE_SPEED && !g.bay.items.some((i) => i.state === 'loose' || i.state === 'transit')) {
          this.phase = p.photo || p.errand ? 'photo' : 'drop';
          this.t = 0;
          if (p.errand) {
            g.sim.locked = true;
            g.cabin.photo(p.px, p.pz);
          } else if (p.photo) {
            if (j.riders.length) {
              g.cabin.photo(p.px, p.pz);
              if (this.voice) g.banter.say(this.voice, j.epilogue === 'bingao' ? [p.place === 'bumbodromo'
                ? T('Aqui eu gritei até perder a voz!', 'I cheered myself hoarse right here!')
                : T('Lembra da primeira caixa, meu bem?', 'Remember your first delivery, kid?')] : SNAP);
            } else g.w.fx.emit('confetti', new THREE.Vector3(p.px, g.groundY(p.px, p.pz) + 2, p.pz), { n: 60, team: g.team });
            g.w.audio.play(j.riders.length ? 'starPing' : 'crowdCheer', { pos: g.sim.pos });
          } else {
            this.handOver(p);
            if (this.motorcade) this.arrival(p);
          }
        }
        break;
      }
      case 'photo': {
        g.sim.locked = true;
        const done = j.riders.length ? this.t > 3.4 && !g.cabin.boarding : this.t > 2.6;
        if (done) {
          g.sim.locked = false;
          this.advance();
        }
        break;
      }
      case 'drop': {
        g.sim.locked = true;
        if (this.t > (this.motorcade ? 4 : 0.75 + j.plan[this.idx].items * 0.12)) {
          g.sim.locked = false;
          this.advance();
        }
        break;
      }
      case 'countdown': {
        g.sim.locked = true;
        const n = Math.ceil(3.2 - this.t);
        if (n !== this.count && n >= 0) {
          this.count = n;
          if (n > 0 && n <= 3) {
            g.w.ui.countdown(n);
            g.w.audio.play('countdown');
          }
        }
        if (this.t >= 3.2) {
          g.sim.locked = false;
          g.w.ui.countdown('go');
          g.w.audio.play('go');
          this.rival!.started = true;
          this.phase = 'race';
          this.t = 0;
        }
        break;
      }
      case 'race':
        this.stepRace(dt);
        break;
    }
  }

  get condition() {
    return this.handed.length ? this.handed.reduce((sum, value) => sum + value, 0) / this.handed.length : this.g.bay.integrity;
  }

  get hasRequest() {
    return !!this.request || this.changed;
  }

  allowDetour(seconds: number) {
    this.changed = true;
    this.job.time += seconds;
    this.timeLeft += seconds;
    this.detourGrace += seconds;
  }

  private async ask(request: Request) {
    const { g, job } = this;
    this.request = null;
    this.changed = true;
    this.deciding = true;
    g.progress.s.lastRequest = request.kind;
    g.w.audio.play('phone');
    const { text, bonus, yes, no } = request;
    const accept = await g.w.ui.request({ name: job.client, text, bonus, yes, no });
    this.deciding = false;
    if (g.runner !== this) return;
    if (!accept) {
      if (request.neighbour) {
        job.plan[0] = request.neighbour;
        this.toNext();
      }
      return;
    }
    const { pos } = g.sim, L = g.w.layout;
    const original = measure(L, pos, job.plan, 6);
    const next = measure(L, pos, request.plan, 6);
    const extra = request.plan.length - job.plan.length;
    const travel = Math.ceil(Math.max(0, next.travel - original.travel) + 9 * extra);
    // Missing the optional tip must leave time to complete the regular fare.
    const cushion = request.limit ? request.limit + 15 - this.timeLeft : 0;
    this.allowDetour(Math.max(travel, Math.ceil(cushion)));
    job.plan = request.plan;
    job.stops = job.plan.length;
    job.distance += next.dist - original.dist;
    job.to = job.plan.at(-1)!.label;
    this.bonus = bonus;
    this.tipTime = request.limit;
    if (request.kind === 'extra') {
      const p = job.pickup, item = job.load[0];
      g.bay.load(item, new THREE.Vector3(p.px, g.groundY(p.px, p.pz) + 0.7, p.pz), this.seed++ * 7 + job.seed);
      job.load.push(item);
      job.cargo[0].n++;
    }
    if (this.phase === 'run') this.toNext();
    g.w.audio.play('jobAccept');
  }

  /** Look back along Nações Unidas so the driver sees the procession arrive at the church. */
  private arrival(p: StopPlan) {
    const g = this.g, y = g.groundY(p.x, p.z);
    const at = (x: number, h: number, z: number) => new THREE.Vector3(p.x + x, y + h, p.z + z);
    g.rig.play({ from: at(-7, 4, 7), to: at(6, 6, 10), lookFrom: at(9, 1.4, 0), lookTo: at(3, 3, -4), seconds: 4, fov: 65 });
    g.rig.ease(0.8);
    g.w.audio.play('crowdCheer');
  }

  /** Counter whose growth proves the dare was carried out. */
  private dareMeter(k: Dare): number {
    const g = this.g;
    switch (k) {
      case 'drift': return g.sim.driftTime;
      case 'boost': return g.sim.boosting ? 1 : 0;
      case 'horn': return g.sim.pose.horn ? 1 : 0;
      case 'near': return g.nearMisses;
      case 'smash': return g.progress.s.stats.smashed;
      case 'fast': return g.sim.speed * 3.6;
    }
  }

  private stepDare(dt: number) {
    const g = this.g;
    if (!this.dare) {
      this.dareCd -= dt;
      const p = this.job.plan[this.idx];
      if (this.dareCd > 0 || !p || dist2(g.sim.pos.x, g.sim.pos.z, p.x, p.z) < 90) return;
      const pool: Dare[] = ['drift', 'horn', 'fast', 'smash', 'near'];
      if (g.stunts.boost > 0.3) pool.push('boost');
      const kind = g.rng.pick(pool);
      const speed = Math.round((g.sim.tune.topSpeed * 3.6 * 0.94) / 5) * 5;
      const text = tr(REQUESTS[kind], { n: speed });
      this.dare = { kind, t: 13, base: this.dareMeter(kind), speed, text };
      // On a phone the objective already spells it out.
      g.banter.aboard(this.job.client, text, true);
      g.w.audio.play('phone', { gain: 0.5 });
      return;
    }
    const d = this.dare;
    d.t -= dt;
    const m = this.dareMeter(d.kind);
    const ok = d.kind === 'drift' ? m > 0.7 : d.kind === 'fast' ? m >= d.speed : d.kind === 'near' || d.kind === 'smash' ? m > d.base : m > 0;
    if (ok) {
      const cash = Math.round((6 + g.progress.s.level * 1.5) * g.sim.tune.tips);
      this.dareCash += cash;
      g.cabin.mood = clamp(g.cabin.mood + 0.14);
      g.w.ui.pop(tr(TX.granted, { n: cash }), 'money');
      g.w.audio.play('starPing');
      g.w.fx.emit('hearts', new THREE.Vector3(g.sim.pos.x, g.sim.pos.y + 2, g.sim.pos.z), { n: 12 });
      this.dare = null;
      this.dareCd = 11;
    } else if (d.t <= 0) {
      this.dare = null;
      this.dareCd = 9;
    }
  }

  private handOver(p: StopPlan) {
    const g = this.g;
    if (this.job.riders.length) {
      g.cabin.leave(p.px, p.pz);
      this.delivered = this.job.riders.length;
      return;
    }
    const items = g.bay.take(p.items);
    // Whatever fell off for good is missing here.
    this.delivered += items.length;
    // Beside the customer, on the side that Game.talk looks at them from.
    const h = headingOf(p.x - p.px, p.z - p.pz), way = Math.sin(g.sim.heading - h) < 0 ? -1 : 1;
    const spot = (side: number, ahead: number) => {
      const x = p.px + way * side * Math.cos(h) + ahead * Math.sin(h), z = p.pz - way * side * Math.sin(h) + ahead * Math.cos(h);
      return new THREE.Vector3(x, g.groundY(x, z), z);
    };
    let edge = 0.5;
    if (this.client && items.length && ['lanche', 'acai', 'feira', 'fish'].includes(this.job.kind)) {
      // Turn a little sideways so the driver can see around even the tallest order.
      const client = this.client;
      client.heading = h - way * 0.65;
      const top = g.w.people.receive(client);
      items.forEach((it, i) => {
        const [w, height, depth] = CARGO[it.kind].size;
        it.obj.rotation.set(0, client.heading + (depth > w ? Math.PI / 2 : 0), 0);
        g.doorsteps.drop(it.obj, it.from.clone(), top.clone(), i * 0.3, client.pos);
        top.y += stackHeight(it.obj.userData.relief, height);
      });
    } else if (this.job.kind === 'move') {
      // A house comes down as it was stacked, from the bottom up.
      items.sort((a, b) => a.rest - b.rest);
      const near = Math.min(...items.map((it) => it.home.z - CARGO[it.kind].size[2] / 2)), y = spot(edge + 0.8, 0).y;
      items.forEach((it, i) => {
        it.obj.rotation.set(0, h + (way * Math.PI) / 2, 0);
        g.doorsteps.drop(it.obj, it.from.clone(), spot(edge + it.home.z - near, -way * it.home.x).setY(y + it.rest), i * 0.2);
      });
    } else items.forEach((it, i) => {
      const w = CARGO[it.kind].size[0];
      it.obj.rotation.set(0, h, 0);
      g.doorsteps.drop(it.obj, it.from.clone(), spot(edge + w / 2, 0), i * 0.3);
      edge += w + 0.08;
    });
    for (const it of items) this.handed.push(it.integrity);
    g.w.audio.play('unload', { pos: g.sim.pos });
    if (this.client) this.client.anim = this.job.load.length && !items.length ? 'panic' : 'cheer';
    // At the last door it comes once the job is closed, see Game.farewell.
    if (this.voice && this.idx < this.job.plan.length - 1) g.banter.say(this.voice, items.length < p.items ? SERVED.bad : SERVED.good);
    g.w.fx.emit('coins', new THREE.Vector3(p.px, g.groundY(p.px, p.pz) + 1.9, p.pz), { n: 12 });
  }
  private handed: number[] = [];

  private advance() {
    this.idx++;
    this.t = 0;
    const j = this.job;
    if (this.idx >= j.plan.length) return this.complete();
    this.phase = 'run';
    this.g.w.audio.play('checkpoint');
    // Several drops: missing items shrink later deliveries instead of blocking them.
    if (j.load.length && !this.g.bay.items.some((i) => i.state !== 'gone')) return this.complete();
    this.toNext();
  }

  private toNext() {
    const p = this.job.plan[this.idx];
    if (p?.via) {
      if (this.client) this.g.doorsteps.leave(this.client);
      this.client = null;
    } else if (p && !this.job.riders.length) this.spawnClient(p);
    this.hailed = false;
    this.g.refreshRoute(true);
  }

  // ---- race

  private lineUp() {
    const g = this.g;
    const s = this.job.gates[0];
    this.phase = 'countdown';
    this.t = 0;
    g.w.traffic?.clearAround(s.x, s.z, 60);
    g.sim.teleport(s.x - Math.cos(s.heading) * 1.9, g.groundY(s.x, s.z), s.z + Math.sin(s.heading) * 1.9, s.heading);
    g.rig.snap(g.sim);
    this.rival = new Rival(g.w.physics, g.w.layout, this.job.gates, g.w.makeMotocar, g.team, g.progress.s.level, g.raceLosses, g.w.dynamic, g.progress.rules.rival, g.pureRival);
    g.tuneRadio(1);
    g.refreshRoute(true);
    this.taunt(RIVAL_LINES.start);
  }

  private taunt(lines: readonly Txt[]) {
    const rival = this.rival!;
    this.g.banter.say({ name: this.job.client, at: rival.pos, up: 2, color: teamTint(rival.team) }, lines);
  }

  /** The player ran into the opponent. */
  bump() {
    if (!this.rival) return;
    this.taunt(RIVAL_LINES.bump);
  }

  private stepRace(dt: number) {
    const g = this.g;
    const gates = this.job.gates;
    this.raceT += dt;
    const gt = gates[this.gate];
    const mine = this.rival!.progressOf(g.sim.pos.x, g.sim.pos.z, this.gate);
    this.place = this.rival!.progress > mine ? 2 : 1;
    this.tauntT -= dt;
    if (this.tauntT < 0) {
      this.tauntT = 11 + Math.random() * 6;
      this.taunt(this.place === 2 ? RIVAL_LINES.ahead : RIVAL_LINES.behind);
    }
    if (gt && dist2(g.sim.pos.x, g.sim.pos.z, gt.x, gt.z) < 8.5) {
      this.gate++;
      g.w.audio.play('checkpoint');
      g.w.fx.emit('confetti', g.sim.pos, { n: 24, team: g.team });
      g.stunts.boost = clamp(g.stunts.boost + 0.12);
      g.refreshRoute(true);
      if (this.gate >= gates.length) {
        this.place = this.rival!.finished ? 2 : 1;
        return this.complete();
      }
    }
    if (this.rival!.finished && this.raceT > 1 && this.rival!.progress - mine > 260) {
      this.place = 2;
      return this.complete();
    }
  }

  // ---- outcome

  /** Passengers get off and say why. Any other client is somewhere else: the last word, one of `zap`, comes over the phone. */
  fail(why: string, zap?: readonly Txt[]) {
    if (this.phase === 'over') return;
    const { cabin, banter, sim, goodbyes, w } = this.g, { riders, local, client, pickup } = this.job;
    const met = this.phase !== 'go';
    if (riders.length) cabin.leave(met ? sim.pos.x + 3 : pickup.px, met ? sim.pos.z + 3 : pickup.pz);
    if (riders.length && met) banter.say(this.voice!, BAIL, ALARM);
    else if (zap && local) w.ui.toast(`${client}: ${tr(goodbyes.pick(zap))}`, 'phone');
    this.phase = 'over';
    this.g.sim.locked = false;
    this.g.finishJob(this, {
      ok: false, kind: this.job.kind, icon: this.icon, title: this.job.title, stars: 0, lines: [], total: 0, fame: 0, comment: why,
    });
  }

  abandon() {
    this.abandoned = true;
    this.fail(tr(TX.abandoned), ZAP.dropped);
  }

  private complete() {
    if (this.phase === 'over') return;
    const g = this.g;
    const j = this.job;
    if (j.kind === 'race' && this.place > 1) {
      g.raceLosses++;
      if (j.story) return this.fail(tr(TX.raceLost));
    }
    this.phase = 'over';
    const tune = g.sim.tune;
    const lines: JobResult['lines'] = [];
    let stars = 5;
    let comment = '';
    const pay = j.pay;

    if (j.kind === 'race') {
      const won = this.place === 1;
      if (won) g.raceLosses = 0;
      lines.push({ label: tr(won ? TX.win : TX.second), amount: won ? pay : Math.round(pay * 0.3) });
      stars = won ? 5 : 2;
      comment = tr(won ? TX.raceWon : TX.raceLost);
    } else {
      lines.push({ label: tr(TX.base), amount: pay });
      const spare = clamp(this.timeLeft / j.time, 0, 1);
      if (this.late > 0) {
        const cut = clamp(0.25 + (this.late / g.progress.rules.grace) * 0.45, 0, 0.7);
        lines.push({ label: tr(TX.late), amount: -Math.round(pay * cut) });
        stars -= this.late > 12 ? 2 : 1;
      } else if (j.epilogue === 'carreata') {
        lines.push({ label: tr(TX.together), amount: Math.round(pay * 0.2) });
      } else if (spare > 0.08) {
        lines.push({ label: tr(TX.speed), amount: Math.round(pay * Math.min(0.45, spare * 0.9)) });
      }
      if (j.load.length) {
        const total = j.load.length;
        const lost = total - this.delivered;
        const cond = this.handed.length ? this.condition : 0;
        if (lost > 0) {
          lines.push({ label: tr(TX.lost), amount: -Math.round((pay * 0.9 * lost) / total) });
          stars -= Math.min(3, lost);
        }
        if (cond < 0.82) {
          lines.push({ label: tr(TX.damage), amount: -Math.round(pay * 0.4 * (1 - cond)) });
          stars -= cond < 0.5 ? 2 : 1;
        } else if (lost === 0 && cond > 0.95) {
          lines.push({ label: tr(TX.care), amount: Math.round(pay * 0.2) });
          g.stunts.perfect();
        }
        if (j.decay) {
          const f = this.fresh;
          lines.push({ label: tr(TX[j.keep]), amount: Math.round(pay * (f - 0.55) * 0.6) });
          if (f < 0.35) stars--;
        }
        const bank = DELIVERY[j.kind as keyof typeof DELIVERY];
        const talk = j.good ?? j.move, said = stars >= 4 ? (talk?.good ?? bank?.good) : (talk?.bad ?? bank?.bad);
        if (said) comment = tr(g.rng.pick(said));
      } else {
        const m = g.cabin.mood;
        const tip = Math.round(pay * clamp((m - 0.4) * 0.9, 0, 0.6) * tune.tips);
        if (tip > 0) lines.push({ label: tr(TX.tips), amount: tip });
        if (this.dareCash) lines.push({ label: tr(TX.dares), amount: this.dareCash });
        stars -= m > 0.72 ? 0 : m > 0.5 ? 1 : m > 0.25 ? 2 : 3;
        comment = tr(g.rng.pick(m > 0.5 ? PAX.happy : PAX.sad));
      }
      const style = Math.min(pay * 0.6, g.stunts.style * 0.006 * tune.tips);
      if (style >= 2) lines.push({ label: tr(TX.show), amount: Math.round(style) });
      const home = g.team === 'garantido' ? g.sim.pos.x < -60 : g.sim.pos.x > 60;
      if (home && stars >= 4) lines.push({ label: tr(TX.home), amount: Math.round(pay * 0.08) });
      if (this.bonus && this.delivered >= j.load.length) lines.push({ label: tr(TX.extra), amount: this.bonus });
    }
    stars = clamp(stars, 1, 5);
    const total = Math.max(3, lines.reduce((s, l) => s + l.amount, 0));
    const fame = Math.round(j.fame * (j.story ? 1 : 0.35 + stars * 0.13) * tune.fame);
    g.finishJob(this, { ok: true, kind: j.kind, icon: this.icon, title: j.title, stars, lines, total, fame, comment });
  }

  // ---- presentation

  hud(): JobHud {
    const j = this.job;
    const g = this.g;
    const total = j.load.length;
    return {
      kind: j.kind, icon: this.icon, title: j.title, client: j.client, timeLeft: this.phase === 'go' || this.phase === 'load' ? j.time : Math.max(0, this.timeLeft), timeTotal: j.time,
      pay: Math.round(j.pay * (this.late > 0 ? 0.6 : 1)) + this.bonus,
      stops: j.plan.map((p, i) => ({ label: p.label, done: i < this.idx })),
      cargo: total ? { total, aboard: this.phase === 'go' ? 0 : g.bay.aboard.length, delivered: this.delivered, integrity: this.phase === 'go' ? 1 : g.bay.items.length ? g.bay.integrity : 1 } : null,
      mood: j.riders.length ? g.cabin.mood : null,
      fresh: j.decay ? this.fresh : null, keep: j.keep,
      race: j.kind === 'race' && this.rival ? { place: this.place, of: 2, gate: Math.min(this.gate, j.gates.length - 1), gates: j.gates.length - 1 } : null,
    };
  }

  objective(): { title: string; detail: string; drop: boolean; dare?: boolean } {
    const j = this.job;
    const p = this.job.plan[this.idx];
    if (this.g.bay.loose.length) return { title: tr(this.g.bay.runaway ? TX.chase : TX.recover), detail: j.title, drop: false };
    if (this.motorcade && this.phase === 'run') {
      const waiting = !p.via && this.inZone(p, 10) && this.motorcade.lag > 1;
      const detail = p.via ? tr(TX.arch, { n: this.idx + 1, total: j.plan.length - 1, p: p.label }) : p.label;
      return { title: tr(waiting ? TX.regroup : this.motorcade.regrouping ? TX.easeOff : TX.lead), detail, drop: true };
    }
    switch (this.phase) {
      case 'go': return { title: j.kind === 'race' ? tr(TX.goRace) : tr(TX.goPick, { p: j.pickup.label }), detail: `${j.title} · ${j.client}`, drop: false };
      case 'load': return { title: tr(j.riders.length ? TX.boarding : TX.loading), detail: j.title, drop: false };
      case 'drop': return { title: tr(this.motorcade ? TX.welcome : TX.dropping), detail: p?.label ?? '', drop: true };
      case 'photo': return { title: tr(p?.errand ? TX.errand : TX.photo), detail: p?.label ?? '', drop: true };
      case 'countdown':
      case 'race': return { title: tr(TX.gate), detail: j.client, drop: true };
      default:
        return {
          title: tr(j.kind === 'tourist' ? TX.tour : j.riders.length ? TX.take : p?.photo || j.kind === 'boi' ? TX.parade : TX.deliver, { p: p?.label ?? '' }),
          detail: j.kind === 'boi' ? tr(TX.boi) : this.tipTime ? tr(TX.tipTime, { n: Math.ceil(this.tipTime) }) : this.dare ? tr(TX.asked, { t: `${this.dare.text} (${Math.ceil(this.dare.t)}s)` }) : j.client, drop: true, dare: !!(this.dare || this.tipTime),
        };
    }
  }

  /** 0..1 for the ring under the vehicle. */
  get progress() {
    if (this.phase === 'load') return this.job.load.length ? this.g.bay.items.filter((i) => i.state === 'aboard').length / this.job.load.length : clamp(this.t / 1.6);
    if (this.phase === 'drop') return clamp(this.t / (this.motorcade ? 4 : 0.9));
    if (this.phase === 'photo') return clamp(this.t / 3.6);
    return undefined;
  }

  get stopHint(): string | null {
    const p = this.target;
    if (!p || p.via || !this.inZone(p, 11) || Math.abs(this.g.sim.speed) < ZONE_SPEED) return null;
    return this.phase === 'go' || this.phase === 'run' ? tr(TX.stopHere) : null;
  }

  get icon() {
    return this.job.icon;
  }
  get color() {
    return this.job.story ? 0xffd23c : JOBS[this.job.kind].color;
  }
  get teamColor() {
    return TEAM_INFO[this.g.team].color;
  }
}
