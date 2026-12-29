/** The paper, the radio and the regulars share facts, never translated strings or snapshots of a Job. */
import type { Txt } from '../core/lang';
import type { JobResult } from '../ui/contracts';
import type { CargoKind } from '../vehicle/contracts';
import { SPEAKERS } from './data';
import type { Job } from './jobs';
import { greeting, type Reaction } from './story';
import type { JobKind } from './types';

export { storyOutro } from './story';

const T = (pt: string, en: string): Txt => ({ pt, en });

export interface JobFacts {
  delivered: number;
  late: number;
  /** Mean integrity of what was actually handed over, not of what is still in the bed. */
  condition: number;
  place: number;
  rain: boolean;
  hour: number;
  crashed: number;
}

// Count services rather than menu entries: many different orders can be the same kind of work.
const SERVICES = {
  gas: 'gas', express: 'parcel', feira: 'market', bebida: 'drinks', fish: 'fish', ice: 'ice', lanche: 'snacks',
  pax: 'ride', acai: 'baskets', tourist: 'tour', move: 'move', float: 'float', boi: 'arena',
} as const satisfies Record<Exclude<JobKind, 'race'>, string>;
type Service = typeof SERVICES[keyof typeof SERVICES] | 'medicine' | 'convoy';

interface Daily {
  jobs: number;
  failed: number;
  perfect: number;
  wins: number;
  crashes: number;
  /** Falls are recoverable. Only completed short orders establish that something never arrived. */
  drops: number;
  lastFall?: keyof typeof FALLS;
  missing: number;
  late: number;
  wetPerfect: number;
  nightPerfect: number;
  delivered: Partial<Record<Service, number>>;
}

type Event = 'arena' | 'won' | 'short' | 'crash' | 'drop' | 'perfect';
type Bulletin = 'rolling' | 'arena' | 'won' | 'rain' | 'night' | 'stars' | 'crash' | 'float';

export interface CityHistory {
  day: number;
  today: Daily;
  /** A clipping per memorable day, oldest first. */
  events: { day: number; event: Event }[];
  customers: { key: string; reaction: Reaction }[];
  aired: Bulletin[];
}

const CLIPPINGS = 7, REGULARS = 16;

function highlight(d: Daily): Event | null {
  if (d.delivered.arena) return 'arena';
  if (d.wins) return 'won';
  if (d.missing) return 'short';
  if (d.crashes >= 3) return 'crash';
  if (d.drops) return 'drop';
  if (d.perfect) return 'perfect';
  return d.crashes ? 'crash' : null;
}

export function historyForDay(old: CityHistory | undefined, day: number): CityHistory {
  if (old?.day === day && old.today) return old;
  const events = old?.events?.slice() ?? [];
  const event = old?.today && highlight(old.today);
  if (old && old.day < day && event) events.push({ day: old.day, event });
  return {
    day, events: events.slice(-CLIPPINGS), customers: old?.customers?.slice(-REGULARS) ?? [], aired: [],
    today: {
      jobs: 0, failed: 0, perfect: 0, wins: 0, crashes: 0, drops: 0, missing: 0,
      late: 0, wetPerfect: 0, nightPerfect: 0, delivered: {},
    },
  };
}

/** A regular can change clothes, team or address. A generated look (even Grandpa's seed) identifies nobody. */
function customerKey(job: Job): string | null {
  if (job.local) return job.local.name && job.local.name === job.client ? job.local.name : null;
  if (!job.story && job.kind !== 'race' && job.kind !== 'fish') return null;
  for (const id of ['avo', 'zeca', 'socorro', 'nazare', 'rival', 'pajé', 'capitao'] as const) {
    const name = SPEAKERS[id].name;
    if (job.client === name.pt || job.client === name.en) return id;
  }
  return null;
}

export function rememberCustomer(history: CityHistory, job: Job): Txt | null {
  const key = customerKey(job);
  const previous = key && history.customers.find((c) => c.key === key);
  return previous ? greeting(previous.key, previous.reaction) : null;
}

function reaction(job: Job, result: JobResult, f: JobFacts, previous?: Reaction): Reaction {
  if (!result.ok) return 'failed';
  if (job.kind === 'race' && f.place !== 1) return 'beaten';
  if (job.load.length > f.delivered) return 'short';
  if (job.load.length && f.condition < 0.82) return 'damaged';
  if (f.late > 0) return 'late';
  if (result.stars < 4) return 'rough';
  if (!previous) return 'good';
  return previous === 'good' || previous === 'trusted' || previous === 'redeemed' ? 'trusted' : 'redeemed';
}

export function recordJob(history: CityHistory, job: Job, result: JobResult, facts: JobFacts): void {
  const key = customerKey(job);
  if (key) {
    const previous = history.customers.find((c) => c.key === key);
    history.customers = history.customers.filter((c) => c !== previous);
    history.customers.push({ key, reaction: reaction(job, result, facts, previous?.reaction) });
    if (history.customers.length > REGULARS) history.customers.shift();
  }
  const d = history.today;
  d.crashes += facts.crashed;
  if (!result.ok) {
    d.failed++;
    return;
  }
  d.jobs++;
  if (result.stars === 5) {
    d.perfect++;
    if (facts.rain) d.wetPerfect++;
    if (facts.hour >= 19 || facts.hour < 6) d.nightPerfect++;
  }
  if (job.kind === 'race') {
    if (facts.place === 1) d.wins++;
    return;
  }
  if (facts.late > 0) d.late++;
  d.missing += Math.max(0, job.load.length - facts.delivered);
  if (!facts.delivered) return;
  const service = job.epilogue === 'carreata' ? 'convoy' : job.load[0] === 'remedio' ? 'medicine' : SERVICES[job.kind];
  d.delivered[service] = (d.delivered[service] ?? 0) + facts.delivered;
}

const FALLS = {
  canister: T('BOTIJÃO DE GÁS CAI DA CARROCERIA', 'GAS CANISTER FALLS OFF THE BED'),
  fridge: T('GELADEIRA CAI DA CARROCERIA', 'FRIDGE TAKES A TUMBLE OFF THE BED'),
  jug: T('GARRAFÃO DE ÁGUA CAI DA CARROCERIA', 'WATER JUG FALLS OFF THE BED'),
  basket: T('AÇAÍ CAI DA CARROCERIA', 'AÇAÍ TUMBLES OFF THE BED'),
  bowl: T('TACACÁ VAI AO CHÃO', 'TACACÁ HITS THE GROUND'),
};
const FALL_FOR: Partial<Record<CargoKind, keyof typeof FALLS>> = {
  botijao: 'canister', geladeira: 'fridge', galao: 'jug', acai: 'basket', tacaca: 'bowl',
};

/** Called on the fall, not again when an object is recovered or despawns. */
export function recordLoss(history: CityHistory, kind: CargoKind): void {
  history.today.drops++;
  const fall = FALL_FOR[kind];
  if (fall) history.today.lastFall = fall;
}

const DESK: Record<Service, Txt> = {
  gas: T('BOTIJÃO DE GÁS CHEGA À PORTA', 'GAS CANISTER DELIVERED TO THE DOOR'),
  parcel: T('ENCOMENDA CHEGA EM TRÊS RODAS', 'PARCEL ARRIVES ON THREE WHEELS'),
  market: T('FRETE DE FEIRA CHEGA AO DESTINO', 'MARKET GOODS REACH THEIR DESTINATION'),
  drinks: T('BEBIDA CHEGA DE MOTOCAR', 'DRINKS ARRIVE BY MOTOCAR'),
  fish: T('PEIXE CHEGA EM TRÊS RODAS', 'FISH ARRIVES ON THREE WHEELS'),
  ice: T('GELO CHEGA DE MOTOCAR', 'ICE ARRIVES BY MOTOCAR'),
  snacks: T('LANCHE CHEGA EM TRÊS RODAS', 'STREET FOOD ARRIVES ON THREE WHEELS'),
  ride: T('MOTOCAR LEVA PASSAGEIRO AO DESTINO', 'MOTOCAR GETS PASSENGER TO DESTINATION'),
  baskets: T('AÇAÍ CHEGA DE MOTOCAR', 'AÇAÍ ARRIVES BY MOTOCAR'),
  tour: T('PASSEIO PELA ILHA EM TRÊS RODAS', 'ISLAND TOUR ON THREE WHEELS'),
  move: T('MOTOCAR DÁ CONTA DA MUDANÇA', 'MOTOCAR HANDLES HOUSE MOVE'),
  float: T('ALEGORIA CHEGA DE MOTOCAR', 'FESTIVAL FLOAT ARRIVES BY MOTOCAR'),
  arena: T('O BOI ENTROU NO BUMBÓDROMO DE MOTOCAR', 'MOTOCAR BRINGS THE OX TO THE BUMBÓDROMO'),
  medicine: T('REMÉDIO CHEGA AO HOSPITAL', 'MEDICINE REACHES HOSPITAL'),
  convoy: T('CARREATA DO CARMO CHEGA A SÃO JOSÉ', 'CARMO MOTORCADE REACHES SÃO JOSÉ'),
};

/** `fallback` is a neutral item from the city desk, not an unverified claim about the driver. */
export function headline(history: CityHistory, crashes: number, fallback: Txt): Txt {
  const d = history.today;
  // The full-day total also includes collisions between jobs. Never add the same crash twice.
  d.crashes = Math.max(d.crashes, crashes);
  const last = history.events.at(-1);
  const yesterday = last?.day === history.day - 1 ? last.event : null;
  switch (highlight(d)) {
    case 'arena': return DESK.arena;
    case 'won':
      if (yesterday === 'won') return T('ONTEM E HOJE: VITÓRIA NO RACHA', 'RACE WINS TWO DAYS RUNNING');
      return d.wins === 1 ? T('MOTOCAR LEVA A MELHOR NO RACHA', 'MOTOCAR WINS THE RACE')
        : T(`${d.wins} VITÓRIAS NO RACHA EM UM DIA`, `${d.wins} RACE WINS IN ONE DAY`);
    case 'short':
      return d.missing === 1 ? T('CARGA INCOMPLETA: FALTOU UM VOLUME', 'SHORT DELIVERY: ONE ITEM MISSING')
        : T(`CARGA INCOMPLETA: ${d.missing} VOLUMES A MENOS`, `SHORT LOAD: ${d.missing} ITEMS MISSING`);
    case 'crash':
      return d.crashes === 1 ? T('UMA BATIDA MARCA O DIA NAS RUAS', 'ONE CRASH ON THE STREETS TODAY')
        : T(`${d.crashes} BATIDAS NO MESMO DIA`, `${d.crashes} CRASHES IN ONE DAY`);
    case 'drop':
      if (d.lastFall) return FALLS[d.lastFall];
      return T('CARGA CAI DA CARROCERIA', 'CARGO TAKES A TUMBLE OFF THE BED');
    case 'perfect':
      if (yesterday === 'short') return T('ONTEM FALTOU CARGA, HOJE TEVE CINCO ESTRELAS', 'FROM MISSING CARGO YESTERDAY TO FIVE STARS TODAY');
      if (yesterday === 'perfect') {
        let days = 1;
        for (let i = history.events.length - 1; i >= 0; i--) {
          const e = history.events[i];
          if (e.day !== history.day - days || e.event !== 'perfect') break;
          days++;
        }
        return T(`CINCO ESTRELAS EM ${days} DIAS SEGUIDOS`, `FIVE STARS ${days} DAYS RUNNING`);
      }
      if (d.perfect > 1) return T(`${d.perfect} SERVIÇOS CINCO ESTRELAS EM UM DIA`, `${d.perfect} FIVE-STAR JOBS IN ONE DAY`);
      if (d.wetPerfect) return T('CINCO ESTRELAS DEBAIXO DE TORÓ', 'FIVE STARS IN THE RAIN');
      if (d.jobs > 1) return T('UM SERVIÇO CINCO ESTRELAS NO DIA', 'ONE FIVE-STAR JOB TODAY');
  }
  const { gas, ride } = d.delivered;
  if (gas && gas > 1) return T(`${gas} BOTIJÕES DE GÁS ENTREGUES NA ILHA`, `${gas} GAS CANISTERS DELIVERED ON THE ISLAND`);
  if (ride && ride > 1) return T(`${ride} PASSAGEIROS TRANSPORTADOS NO DIA`, `${ride} PASSENGERS RIDE THE MOTOCAR`);
  const service = (Object.keys(d.delivered) as Service[])[0];
  if (service) {
    const subject = DESK[service];
    if (d.perfect) return T(`${subject.pt}: CINCO ESTRELAS`, `${subject.en}: FIVE STARS`);
    if (d.late && d.jobs === 1) return T(`${subject.pt}: COM ATRASO`, `${subject.en}: LATE FINISH`);
    return subject;
  }
  if (!d.jobs && d.failed) return T('DIA FECHA SEM SERVIÇO CONCLUÍDO', 'SHIFT ENDS WITH NO JOBS COMPLETED');
  return fallback;
}

/** The live warning must come from the bay, never a saved report of a fall. */
export function radioNews(history: CityHistory, rollingGas: boolean): Txt | null {
  const { aired, today: d } = history;
  if (aired.length >= 2) return null;
  const air = (topic: Bulletin, pt: string, en: string) => {
    aired.push(topic);
    return T(pt, en);
  };
  if (rollingGas && !aired.includes('rolling')) return air('rolling',
    'Arreda, minha gente! Tem botijão de gás rolando no meio da rua!', 'Watch the road! A gas canister is rolling loose. Give it room!');
  if (d.delivered.arena && !aired.includes('arena')) return air('arena',
    'Pode soltar a toada, Parintins! O boi já tá na arena, e chegou foi de motocar!', 'Strike up the toada, Parintins! The motocar brought the ox to the arena!');
  if (d.wins && !aired.includes('won')) return air('won',
    'Deu motocar no racha! Vale uma volta olímpica na velocidade do recreio.', 'The motocar won the race! How about a victory lap at riverboat speed?');
  if (d.perfect >= 3 && !aired.includes('stars')) return air('stars',
    `Já são ${d.perfect} serviços cinco estrelas hoje. Tá virando constelação!`, `${d.perfect} five-star jobs today. That’s a whole constellation!`);
  if (d.wetPerfect && !aired.includes('rain')) return air('rain',
    'Cinco estrelas num toró desses! Espia só o brilho delas nas poças.', 'Five stars in the rain! See them shining in the puddles?');
  if (d.nightPerfect && !aired.includes('night')) return air('night',
    'Cinco estrelas no turno da noite! Nem precisa de luneta.', 'Five stars on the night shift! No telescope needed.');
  if (d.crashes >= 3 && !aired.includes('crash')) return air('crash',
    'Já são três batidas, por baixo. Pé leve, que a oficina não dá desconto por quantidade!', 'Three crashes already, at the very least. Easy now, the garage doesn’t do bulk discounts!');
  if (d.delivered.float && !aired.includes('float')) return air('float',
    'Passou uma alegoria de motocar! Teve poste que encolheu a barriga.', 'A festival float went by on a motocar! Some lampposts had to suck in their bellies.');
  return null;
}
