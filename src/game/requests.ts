/** One optional change to an ordinary run. The original plan stays intact until the driver answers. */
import { tr, type Txt } from '../core/lang';
import { Rng } from '../core/rng';
import type { Layout } from '../world/layout';
import { CLIENTS } from './cast';
import { lotStop, measure, placeStop, type Job, type StopPlan } from './jobs';

export type RequestKind = 'away' | 'change' | 'return' | 'errand' | 'extra' | 'address' | 'rain' | 'boat';

export interface Request {
  kind: RequestKind;
  text: string;
  yes: string;
  no: string;
  bonus: number;
  plan: StopPlan[];
  /** The door stays the same but somebody else receives the order. */
  neighbour?: StopPlan;
  /** Seconds from the request, independent of the normal delivery deadline. */
  limit?: number;
}

const T = (pt: string, en: string): Txt => ({ pt, en });
const choices = {
  away: T('Tô aqui no Mercado, parente. Tu traz pra cá? Senão, {name} recebe lá em casa.', 'I’m at the market. Could you bring it here? Otherwise {name} can take it at my door.'),
  change: T('A mana mudou de ideia. Bora pra outro canto? Ela tá me esperando lá: {place}.', 'My sister changed plans. Could you drop me at {place} instead of {old}?'),
  return: T('Axi, deixei a carteira lá onde tu me pegou! Dá pra voltar lá rapidinho?', 'I left my wallet where you picked me up. Can we go back for it first?'),
  errand: T('Tu para só um tiquinho pra eu pegar minha merenda? É aqui, ó: {place}.', 'Could we stop at {place}? I just need to pick something up. I’ll be right back.'),
  extra: T('Cabe mais um aí? É pra {name}. Espia o endereço: {place}.', 'One more for {name} at {place}. Can you fit that in?'),
  address: T('Olha a leseira, te mandei o endereço velho! É {place}. Tu leva lá? Senão, deixa com {name} no antigo.', 'Sent my old address! It’s {place} now. Can you bring it there? Otherwise leave it with {name} at the old place.'),
  rain: T('Tá armando um toró! Tu chega aqui em {n}s? Se der, tem um agrado pra ti.', 'Storm’s coming. There’s a tip if you beat the rain in {n}s. Deal?'),
  boat: T('Meu recreio já vai sair! Tu me deixa no Porto em {n}s? Se der tempo, te pago um extra.', 'My riverboat leaves in {n}s! Could you take me straight to the port? I’ll tip if we make it.'),
};

export interface RequestContext {
  layout: Layout;
  slots: number;
  untilRain: number;
  last?: RequestKind;
}

const apart = (a: StopPlan, b: StopPlan) => Math.hypot(a.x - b.x, a.z - b.z) > 45;

export function requestFor(j: Job, c: RequestContext, forced?: RequestKind): Request | null {
  if (j.story || j.epilogue || !j.plan.length || ['boi', 'race', 'float', 'tourist', 'move'].includes(j.kind)) return null;
  const rng = new Rng(j.seed ^ 0xb01);
  if (!forced && !rng.chance(0.15)) return null;
  const L = c.layout, from = j.pickup, dest = j.plan[0], single = j.plan.length === 1;
  const options: RequestKind[] = [];
  if (j.kind === 'pax') {
    options.push('change', 'return', 'errand');
    if (apart(from, placeStop(L, 'porto'))) options.push('boat');
  } else {
    if (single && !dest.place) options.push('address', 'away');
    if (j.load.length > 0 && j.load.length < c.slots && j.load.every(k => k === j.load[0])) options.push('extra');
    if (c.untilRain > j.distance / 9 + 5 && c.untilRain < j.time + 10) options.push('rain');
  }
  const eligible = options.filter(k => forced ? k === forced : k !== c.last);
  if (!eligible.length) return null;
  const kind = rng.pick(eligible);
  const other = rng.pick(CLIENTS.filter(person => person.name !== j.client && !j.plan.some(p => p.who === person)));
  let plan = j.plan.slice(), neighbour: StopPlan | undefined, limit: number | undefined;
  if (kind === 'return') {
    plan.unshift({ ...from, items: 0, errand: true });
  } else if (kind === 'change' || kind === 'errand') {
    const ids = kind === 'errand' ? ['cafe', 'piracuizeira', 'tacaca', 'acaiteria'] : ['hospital', 'mercado', 'praca_cristo', 'catedral'];
    const stops = ids.map(id => placeStop(L, id)).filter(p => apart(p, from) && apart(p, dest));
    if (!stops.length) return null;
    const cost = (p: StopPlan) => measure(L, from, kind === 'errand' ? [p, dest] : [p], 7).dist;
    const stop = stops.sort((a, b) => cost(a) - cost(b))[0];
    if (kind === 'change') plan = [stop];
    else plan.unshift({ ...stop, errand: true });
  } else if (kind === 'boat') {
    plan = [placeStop(L, 'porto')];
    limit = Math.ceil(measure(L, from, plan, 9).travel + 14);
  } else if (kind === 'rain') {
    limit = Math.floor(c.untilRain);
  } else {
    if (kind === 'away') {
      plan = [placeStop(L, 'mercado', dest.items)];
      if (!apart(plan[0], from) || !apart(plan[0], dest)) return null;
    } else {
      const nearby = L.lots.filter(l => {
        const d = Math.hypot(l.stop.x - dest.x, l.stop.z - dest.z);
        return l.kind === 'house' && d >= 60 && d <= 155 && apart(lotStop(L, l), from)
          && j.plan.every(p => apart(lotStop(L, l), p));
      });
      if (!nearby.length) return null;
      const p = lotStop(L, rng.pick(nearby), kind === 'extra' ? 1 : dest.items);
      if (kind === 'address') plan = [p];
      else plan.unshift({ ...p, who: other });
    }
    if (kind !== 'extra') neighbour = { ...dest, who: other };
  }
  const distance = measure(L, from, plan, 7).dist;
  if (!Number.isFinite(distance) || distance <= 0) return null;
  const bonus = Math.round(15 + Math.max(0, distance - j.distance) * 0.06) + (limit ? 10 : 0);
  return {
    kind, plan, neighbour, limit, bonus,
    text: tr(choices[kind], { place: plan[0].label, old: dest.label, name: other.name, n: limit ?? 0 }),
    yes: tr(T('Aceitar', 'Accept')),
    no: tr(neighbour ? T('Deixar na porta', 'Original stop') : T('Seguir como antes', 'Keep original')),
  };
}
