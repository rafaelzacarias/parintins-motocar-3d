/** Turns the city plan into work: rolls job offers with real addresses, routes, prices and time limits. */
import type { MarkerSpec, PersonLook, Team } from '../core/contracts';
import { tr, type Txt } from '../core/lang';
import type { Rng } from '../core/rng';
import { CARGO, type CargoKind } from '../vehicle/contracts';
import type { Tune } from '../vehicle/tune';
import type { Layout, Lot, Place, P2, Stop } from '../world/layout';
import { CLIENTS, STARS, TOURISTS, type Local } from './cast';
import { DIFFICULTY, JOBS, SPEAKERS, UPGRADES, type StoryMission } from './data';
import { GOODS, isBuilding, type Good } from './goods';
import { MOVES, slotsOf, type Move } from './moves';
import type { Difficulty, JobKind, JobKindDef, JobOffer, Keep, UpgradeId } from './types';

export interface StopPlan extends Stop {
  label: string;
  /** Id of the landmark or shop, for anything but an ordinary address. */
  place?: string;
  /** Where the client stands and where cargo is handed over. */
  px: number;
  pz: number;
  /** The regular who ordered this part of the load, unless the client is here in person. */
  who?: Local;
  /** Items dropped here. */
  items: number;
  /** Sightseeing stop: everyone gets off for a photo. */
  photo?: boolean;
  /** A passenger gets out briefly and comes back, without ending the fare. */
  errand?: boolean;
  /** A motorcade arch is crossed in motion, without a handover. */
  via?: boolean;
}

export interface Gate {
  x: number;
  z: number;
  heading: number;
}

export interface Job extends JobOffer {
  pickup: StopPlan;
  plan: StopPlan[];
  load: CargoKind[];
  riders: PersonLook[];
  gates: Gate[];
  /** What is on the menu, when the job comes from it. */
  good: Good | null;
  /** How big a move it is, when it is one. */
  move: Move | null;
  /** The client, when it is one of the regulars. */
  local: Local | null;
  /** What the client looks like: at the last door, or among the passengers. */
  face: PersonLook | null;
  storyId: string | null;
  epilogue?: StoryMission['epilogue'];
  /** The outpost it starts from, if any. */
  outpost: string | null;
  fame: number;
  /** Seconds left on the board. */
  ttl: number;
  /** What time takes away from the load, and how much of it per second. */
  keep: Keep;
  decay: number;
  seed: number;
}

export interface JobContext {
  layout: Layout;
  rng: Rng;
  difficulty?: Difficulty;
  level: number;
  team: Team;
  tune: Tune;
  tiers: (id: UpgradeId) => number;
  x: number;
  z: number;
  /** Spots with a sign of their own already: garage, pumps, story and special call. */
  taken?: Spot[];
}

type Spot = Pick<Stop, 'x' | 'z'>;
/** Metres between two signs. Any closer and their circles and icons run into each other. */
export const APART = 11;
export const clear = (s: Spot, taken: (Spot | null)[] = []) => taken.every((t) => !t || Math.hypot(t.x - s.x, t.z - s.z) >= APART);

const T = (pt: string, en: string): Txt => ({ pt, en });
const TAG = {
  fragile: T('frágil', 'fragile'), heavy: T('pesado', 'heavy'), rolls: T('rola se cair', 'rolls if dropped'), wide: T('largo', 'wide'), urgent: T('urgente', 'urgent'), fresh: T('fresco', 'perishable'),
  hot: T('quente', 'hot'), cold: T('gelado', 'frozen'), level: T('segura reto', 'keep it level'), multi: T('várias paradas', 'multi-stop'), thrill: T('com emoção', 'thrill seekers'), calm: T('dirige macio', 'drive smooth'), night: T('à noite', 'at night'), rival: T('rival', 'rival'),
  dirt: T('estrada de barro', 'dirt road'),
};

/** Places away from the busy streets. Each group takes turns on the board, so there is always a reason to see the rest of the island. */
export const OUTPOSTS: string[][] = [
  // Out of town: the airport, the lake and the communities on the dirt roads.
  ['aeroporto', 'aninga', 'parananema', 'macurany', 'cantagalo'],
  // The far ends of the street grid.
  ['curral_garantido', 'curral_caprichoso', 'campinho', 'costura', 'chiado'],
];
/** Where the offers on the board start, in the order the phone lists them: in town (-1) or at an outpost of that group. */
export const ROSTER = [-1, -1, 0, -1, -1, 1, -1, -1, 0];
const groupOf = (id: string | null) => OUTPOSTS.findIndex((g) => id !== null && g.includes(id));
/** Suppliers of a good that are not outposts. */
const inTown = (g: Good) => g.from.filter((id) => groupOf(id) < 0);

/** Reference pace in m/s used for time limits; grows slowly with fame, not with your upgrades. */
const pace = (level: number) => 7.6 + level * 0.28;
let serial = 1;

export const lotStop = (L: Layout, l: Lot, items = 0): StopPlan => ({
  ...l.stop, label: L.lotAddress(l), px: l.x + Math.sin(l.heading) * 1.5, pz: l.z + Math.cos(l.heading) * 1.5, items,
});

/** Jobs use the bay inside a landmark when there is one. Race courses stay on the street. */
function jobStop(L: Layout, id: string) {
  const p = L.place(id);
  return p.driveIn ?? p.stop;
}

/** Outside on the street, whether or not there is a way in. */
function kerbStop(p: Place, items = 0): StopPlan {
  const dx = p.x - p.stop.x, dz = p.z - p.stop.z;
  const d = Math.hypot(dx, dz) || 1;
  return { ...p.stop, label: p.name, place: p.id, px: p.stop.x + (dx / d) * 3.6, pz: p.stop.z + (dz / d) * 3.6, items };
}

export function placeStop(L: Layout, id: string, items = 0): StopPlan {
  const shop = L.shops.find((q) => q.id === id);
  if (shop) return { ...lotStop(L, shop.lot, items), place: id };
  const p = L.place(id);
  if (p.driveIn) {
    const { x, z, heading, px, pz } = p.driveIn;
    return { x, z, heading, px, pz, label: p.name, place: id, items };
  }
  return kerbStop(p, items);
}

/** Moves the start of a job to the kerb outside, or a little further along it, when somebody else has the spot. */
export function stepAside(L: Layout, j: Job, taken: Spot[]) {
  if (clear(j, taken)) return;
  const from = j.pickup, home = L.places.find((p) => p.id === from.place);
  const kerb = home?.driveIn ? kerbStop(home, from.items) : from;
  const street = L.nearestEdge(kerb.x, kerb.z);
  for (const d of [0, 12, -12, 16, -16, 20, -20, 24, -24]) {
    const dx = Math.sin(kerb.heading) * d, dz = Math.cos(kerb.heading) * d;
    const to = { ...kerb, x: kerb.x + dx, z: kerb.z + dz, px: kerb.px + dx, pz: kerb.pz + dz };
    if (!clear(to, taken)) continue;
    // Same kerb, and clear of the crossings.
    const at = L.nearestEdge(to.x, to.z);
    if (d && (at.edge !== street.edge || Math.abs(at.d - street.d) > 0.6 || L.nodes.some((n) => Math.hypot(n.x - to.x, n.z - to.z) < 12))) continue;
    Object.assign(from, to);
    j.x = to.x;
    j.z = to.z;
    return;
  }
}

/** A random building whose stop lies between min and max metres (straight line) from a point. */
function lotNear(c: JobContext, x: number, z: number, min: number, max: number, ok: (l: Lot) => boolean = () => true): Lot {
  const list = c.layout.lots.filter((l) => {
    const d = Math.hypot(l.stop.x - x, l.stop.z - z);
    return l.kind !== 'vacant' && d >= min && d <= max && ok(l);
  });
  return list.length ? c.rng.pick(list) : c.rng.pick(c.layout.lots);
}

export function measure(L: Layout, from: Pick<Stop, 'x' | 'z'>, plan: Stop[], speed: number) {
  let d = 0, access = 0, a = from;
  for (const b of plan) {
    const { length, points } = L.route(a.x, a.z, b.x, b.z);
    d += length;
    for (let i = 1; i < points.length; i++) {
      const u = points[i - 1], v = points[i];
      if (u.driveIn || v.driveIn) access += Math.hypot(v.x - u.x, v.z - u.z);
    }
    a = b;
  }
  // A narrow aisle or gangway is taken at 18 km/h, not at the pace of the open road.
  const dist = Math.round(d);
  return { dist, travel: (dist - access) / speed + access / 5 };
}

/** Names the missing part, or null when the motocar is ready for this kind of work. */
export function lockReason(kind: JobKind, tiers: (id: UpgradeId) => number, needs = JOBS[kind].needs): string | null {
  for (const id in needs) {
    const want = needs[id as UpgradeId]!;
    if (tiers(id as UpgradeId) < want) {
      const u = UPGRADES.find((x) => x.id === id)!;
      return tr(T('Precisa de {p}: {t}', 'Needs {p}: {t}'), { p: tr(u.name), t: tr(u.tiers[want].name) });
    }
  }
  return null;
}

interface Draft {
  title: string;
  client: Pick<Local, 'name'> & Partial<Local>;
  pickup: StopPlan;
  plan: StopPlan[];
  load?: CargoKind[];
  riders?: PersonLook[];
  gates?: Gate[];
  tags: Txt[];
  /** Extra money on top of distance. */
  extra?: number;
  /** >1 is more generous. */
  timeMul?: number;
  payMul: number;
  fameMul: number;
  keep?: Keep;
  decay?: number;
  good?: Good;
  move?: Move;
  /** Parts it takes, when that depends on more than the kind of job. */
  needs?: JobKindDef['needs'];
  icon?: MarkerSpec['icon'];
}

function finish(c: JobContext, kind: JobKind, d: Draft, story: StoryMission | null): Job {
  const L = c.layout;
  const rules = DIFFICULTY[c.difficulty ?? 'normal'];
  const { dist, travel } = kind === 'race' ? measure(L, d.gates![0], d.gates!.slice(1), pace(c.level)) : measure(L, d.pickup, d.plan, pace(c.level));
  const items = d.load?.length ?? 0;
  const pay = (12 + dist * 0.055 + items * 4 + (d.riders?.length ?? 0) * 8 + (d.extra ?? 0)) * d.payMul * (1 + 0.06 * (c.level - 1)) * c.tune.payBonus;
  const time = (travel + 9 + d.plan.length * 5 + items * 0.6) * (d.timeMul ?? 1) * (story ? 1.12 : 1);
  const counts = new Map<CargoKind, number>();
  for (const k of d.load ?? []) counts.set(k, (counts.get(k) ?? 0) + 1);
  const outpost = groupOf(d.pickup.place ?? null) < 0 ? null : d.pickup.place!;
  const dirt = [d.pickup, ...d.plan, ...(d.gates ?? [])].some((p) => {
    const e = L.edges[L.nearestEdge(p.x, p.z).edge];
    return !e.city && e.surface === 'dirt';
  });
  const ttl = 150 + c.rng.next() * 90, seed = c.rng.int(1, 1e6);
  const others = CLIENTS.filter((l) => l.name !== d.client.name);
  if (!d.riders) d.plan.slice(0, d.client.look ? -1 : undefined).forEach((p, i) => (p.who = others[(seed + i) % others.length]));
  return {
    id: `j${serial++}`, kind, icon: d.icon ?? JOBS[kind].icon, title: story ? tr(story.title) : d.title, client: d.client.name, from: d.pickup.label,
    to: d.plan.length ? d.plan[d.plan.length - 1].label : d.pickup.label, stops: d.plan.length, distance: dist,
    pay: story ? story.pay : Math.round(pay), time: Math.round(time * rules.time), cargo: [...counts].map(([k, n]) => ({ kind: k, n })), passengers: d.riders?.length ?? 0,
    tags: [...d.tags, ...(dirt ? [TAG.dirt] : [])].map((t) => tr(t)), story: !!story, locked: lockReason(kind, c.tiers, d.needs), x: d.pickup.x, z: d.pickup.z,
    pickup: d.pickup, plan: d.plan, load: d.load ?? [], riders: d.riders ?? [], gates: d.gates ?? [], good: d.good ?? null, move: d.move ?? null, local: d.client.bye ? (d.client as Local) : null, face: d.riders?.[0] ?? d.client.look ?? null, storyId: story?.id ?? null, epilogue: story?.epilogue, outpost,
    // Nobody should drive all the way out there to find the job gone.
    fame: story ? story.fame : Math.round(17 * d.fameMul), ttl: ttl * (outpost ? 2 : 1), keep: d.keep ?? 'fresh', decay: (d.decay ?? 0) * rules.decay, seed,
  };
}

/** Rolls a job, retrying the odd one whose stops ended up next door to each other. */
export function makeJob(c: JobContext, kind: JobKind, story: StoryMission | null = null): Job {
  let j = rollJob(c, kind, story);
  for (let i = 0; i < 8 && !story && j.distance < 150; i++) j = rollJob(c, kind, story);
  return j;
}

/** What the menu offers for a kind of job at this level. */
export const menu = (kind: JobKind, level: number): Good[] => GOODS.filter((g) => g.kind === kind && level >= (g.level ?? 0));

/** One stop for a good: whoever on its list is in reach, else any building that is. */
function customer(c: JobContext, g: Good, x: number, z: number, plan: StopPlan[]): StopPlan {
  const L = c.layout, [min, max] = g.reach;
  const apart = (q: Stop) => plan.every((p) => Math.hypot(p.x - q.x, p.z - q.z) >= 40);
  const stops = g.to.map((id) => (isBuilding(id) ? null : placeStop(L, id)));
  const open = g.to.filter((_, i) => {
    const p = stops[i];
    if (!p) return true;
    const d = Math.hypot(p.x - x, p.z - z);
    return d >= min && d <= (g.far ?? max) && apart(p);
  });
  const to = open.length ? c.rng.pick(open) : null;
  return (to && stops[g.to.indexOf(to)]) || lotStop(L, lotNear(c, x, z, min, max, (l) => (!to || l.kind === to) && apart(l.stop)));
}

/** A trip for something on the menu, from any of its suppliers or from a given one. */
export function rollGood(c: JobContext, g: Good, source?: string): Job {
  const { layout: L, rng } = c;
  const from = placeStop(L, source ?? rng.pick(g.from));
  const [min, max] = g.n;
  const n = Math.min(c.tune.slots, rng.int(min, Math.min(max, min + 1 + Math.floor(c.level / 3))));
  const plan: StopPlan[] = [];
  let at = from;
  for (let i = rng.int(1, Math.min(g.stops ?? 1, n)); i > 0; i--) {
    at = customer(c, g, at.x, at.z, plan);
    plan.push(at);
  }
  // Everybody gets one; the rest goes to whoever is hungriest.
  for (let i = 0; i < n; i++) plan[i < plan.length ? i : rng.int(0, plan.length - 1)].items++;
  return finish(c, g.kind, {
    title: tr(rng.pick(g.titles ?? [g.name])), client: rng.pick(CLIENTS), pickup: from, plan, load: Array<CargoKind>(n).fill(g.cargo),
    tags: [...g.tags.map((t) => TAG[t]), ...(plan.length > 1 ? [TAG.multi] : [])], payMul: g.pay, fameMul: g.fame, timeMul: g.time, keep: g.keep, decay: g.decay, good: g, icon: g.icon,
  }, null);
}

/** Share of these jobs that go from door to door in town, whatever the menu says. */
const ROUNDS: Partial<Record<JobKind, number>> = { gas: 0.65, express: 0.6 };

/** The real motorcade links the river landing to São José. The turns follow our compressed street grid. */
function motorcadeRoute(L: Layout): StopPlan[] {
  const via = (x: number, z: number, reverse = false): StopPlan => {
    const q = L.nearestEdge(x, z), edge = L.edges[q.edge], off = L.laneOffset(edge) * (reverse ? -1 : 1);
    return {
      x: q.x - q.dz * off, z: q.z + q.dx * off, heading: Math.atan2(q.dx, q.dz) + (reverse ? Math.PI : 0),
      label: edge.name, items: 0, via: true, px: q.x, pz: q.z,
    };
  };
  return [via(-171, 61), via(-214, 92, true), via(-264, 220), via(-271, 375), placeStop(L, 'sao_jose', 1)];
}

function epilogueJob(c: JobContext, story: StoryMission): Job {
  const L = c.layout;
  const stop = (id: string, n = 0) => placeStop(L, id, n);
  const photo = (id: string) => ({ ...stop(id), photo: true });
  const run = (d: Omit<Draft, 'title' | 'payMul' | 'fameMul'>) =>
    finish(c, story.kind, { title: '', payMul: 1, fameMul: 1, ...d }, story);
  switch (story.epilogue) {
    case 'arara':
      return run({
        client: { name: tr(SPEAKERS.pajé.name), look: { ...STARS.uira, team: c.team } },
        pickup: stop('bumbodromo'), plan: [photo('praca_bois'), stop(`galpao_${c.team}`, 1)],
        load: ['alegoriaArara'], tags: [TAG.wide, TAG.fragile, T('prêmio: arara', 'reward: macaw')], timeMul: 1.5,
      });
    case 'mel':
      return run({
        client: { name: tr(SPEAKERS.socorro.name), look: STARS.socorro },
        pickup: stop('macurany'), plan: [stop('cafe', 1), stop('mercado', 2)], load: ['mel', 'mel', 'mel'],
        tags: [T('mel de jandaíra', 'stingless bee honey'), TAG.fragile, TAG.multi], timeMul: 1.35,
      });
    case 'carreata':
      return run({
        client: { name: tr(T('Festa do Carmo', 'Carmo Festival')), look: { kind: 'elder', seed: 78 } },
        pickup: stop('porto'), plan: motorcadeRoute(L), load: ['caixaSom'],
        tags: [T('guia da carreata', 'convoy leader'), TAG.calm], timeMul: 1.8,
      });
    case 'agua':
      return run({
        client: { name: tr(SPEAKERS.nazare.name), look: STARS.nazare },
        pickup: stop('goela'), plan: [stop('sao_jose', 2), stop('catedral', 2)], load: ['galao', 'galao', 'galao', 'galao'],
        tags: [TAG.rolls, TAG.multi], timeMul: 1.25,
      });
    case 'bingao':
      return run({
        client: { name: tr(SPEAKERS.avo.name) }, pickup: stop('tacaca'), plan: [photo('bumbodromo'), photo('mercado'), stop('catedral')],
        riders: [{ kind: 'elder', seed: 78 }, STARS.nazare], tags: [TAG.night, TAG.calm, TAG.multi], timeMul: 1.45,
      });
    default: throw new Error(`Missing epilogue route for ${story.id}`);
  }
}

function rollJob(c: JobContext, kind: JobKind, story: StoryMission | null, source?: string): Job {
  if (story?.epilogue) return epilogueJob(c, story);
  if (story?.pedal) {
    const { from, to, cargo } = story.pedal;
    const breakfast = cargo === 'caboquinho';
    const job = finish(c, kind, {
      title: '', client: {
        name: tr(from === 'mercado' ? SPEAKERS.socorro.name : SPEAKERS.avo.name),
        look: breakfast ? { kind: 'elder', seed: 78 } : { kind: 'vendor', seed: from === 'mercado' ? 74 : 58 },
      },
      pickup: placeStop(c.layout, from), plan: to.map((id) => placeStop(c.layout, id, 1)), load: to.map(() => cargo),
      tags: to.length > 1 ? [TAG.multi] : [], payMul: 1, fameMul: 1, timeMul: 2.2,
      ...(breakfast ? { icon: 'caboquinho', keep: 'hot', decay: 0.003 } : {}),
    }, story);
    if (to[0] === 'peixaria') job.plan[0].who = { name: tr(SPEAKERS.socorro.name), look: STARS.socorro, bye: [] };
    return job;
  }
  if (!story && !c.rng.chance(ROUNDS[kind] ?? 0)) {
    const goods = menu(kind, c.level).filter((g) => inTown(g).length);
    if (goods.length) {
      const g = c.rng.pick(goods);
      return rollGood(c, g, c.rng.pick(inTown(g)));
    }
  }
  const { layout: L, rng } = c;
  const client = rng.pick(CLIENTS);
  const own = c.team === 'garantido' ? 'garantido' : 'caprichoso';
  const fan = (team: Team | null): PersonLook => ({ seed: rng.int(1, 1e9), kind: team ? 'fan' : rng.pick(['man', 'woman', 'elder', 'kid', 'worker'] as const), team });

  switch (kind) {
    case 'gas': {
      const from = placeStop(L, 'deposito_gas');
      const n = story ? 2 : Math.min(3, 1 + rng.int(0, c.level >= 3 ? 2 : 1));
      const plan: StopPlan[] = [];
      let x = from.x, z = from.z, left = c.tune.slots;
      for (let i = 0; i < n; i++) {
        const l = lotNear(c, x, z, story ? 60 : 80, story ? 150 : 210, (q) => q.kind !== 'shop' && !plan.some((p) => Math.hypot(p.x - q.stop.x, p.z - q.stop.z) < 40));
        const items = Math.min(left - (n - i - 1), rng.int(1, 2));
        left -= items;
        plan.push(lotStop(L, l, items));
        x = l.stop.x;
        z = l.stop.z;
      }
      const total = plan.reduce((s, p) => s + p.items, 0);
      return finish(c, kind, {
        title: tr(n > 1 ? T('Gás pra {n} casas', 'Gas for {n} homes') : T('Gás na porta', 'Gas to the door'), { n }), client: story ? { name: 'Seu Zeca' } : client, pickup: from, plan,
        load: Array<CargoKind>(total).fill('botijao'), tags: [TAG.fragile, TAG.rolls, ...(n > 1 ? [TAG.multi] : [])], payMul: 1, fameMul: 1, timeMul: 1.1,
      }, story);
    }
    case 'express': {
      const a = lotNear(c, c.x, c.z, 40, 260, (l) => l.kind === 'shop');
      const b = rng.chance(0.3) ? placeStop(L, 'hospital', 1) : lotStop(L, lotNear(c, a.stop.x, a.stop.z, 260, 560), 1);
      const med = b.label === L.place('hospital').name;
      return finish(c, kind, {
        title: tr(med ? T('Remédio urgente', 'Urgent medicine') : T('Encomenda expressa', 'Express parcel')), client, pickup: lotStop(L, a), plan: [b],
        load: [med ? 'remedio' : 'caixa'], tags: [TAG.urgent], timeMul: 0.78, payMul: 1.12, fameMul: 1.05,
      }, story);
    }
    case 'fish':
      return finish(c, kind, {
        title: '', client: { name: 'Dona Socorro', look: STARS.socorro }, pickup: placeStop(L, 'porto'), plan: [placeStop(L, 'peixaria', 1)], load: ['pirarucu'], tags: [TAG.fresh, TAG.heavy],
        payMul: 1, fameMul: 2, decay: 0.006, timeMul: 1.25,
      }, story);
    case 'pax': {
      if (story) {
        const lot = lotNear(c, -132, 399, 0, 90);
        const n = Math.max(2, c.tune.passengers);
        return finish(c, kind, {
          title: '', client: { name: 'Tia Nazaré' }, pickup: { ...placeStop(L, 'tacaca'), label: L.place('tacaca').name || L.lotAddress(lot) }, plan: [placeStop(L, `curral_${own}`)],
          riders: [{ ...STARS.nazare, team: c.team }, ...Array.from({ length: n - 1 }, () => fan(c.team))], tags: [TAG.thrill], payMul: 1, fameMul: 2,
        }, story);
      }
      const near = L.hails.filter((h) => { const d = Math.hypot(h.x - c.x, h.z - c.z); return d > 50 && d < 320; });
      const hail = near.length ? rng.pick(near) : rng.pick(L.hails);
      const h: StopPlan = source ? placeStop(L, source) : { ...hail, label: L.streetName(hail.x, hail.z), items: 0 };
      const dests = ['porto', 'catedral', 'mercado', 'hospital', 'praca_cristo', 'praca_bois', 'curral_garantido', 'curral_caprichoso', 'bumbodromo', 'bumbodromo', 'francesa', 'campinho', ...OUTPOSTS[0]]
        .filter((id) => { const p = jobStop(L, id); const d = Math.hypot(p.x - h.x, p.z - h.z); return d > 190 && d < 620; });
      const dest = dests.length ? rng.pick(dests) : 'bumbodromo';
      const n = rng.int(1, Math.max(1, c.tune.passengers));
      const team: Team | null = dest.endsWith('garantido') ? 'garantido' : dest.endsWith('caprichoso') ? 'caprichoso' : dest === 'bumbodromo' ? (rng.chance(0.7) ? c.team : rng.pick(['garantido', 'caprichoso'] as const)) : null;
      return finish(c, kind, {
        title: tr(dest === 'bumbodromo' ? T('Rumo ao Bumbódromo', 'To the Bumbódromo') : T('Corrida: {p}', 'Ride: {p}'), { p: L.place(dest).name }), client,
        pickup: h, plan: [placeStop(L, dest)],
        // Dressed for the occasion, but it is still the client who hails.
        riders: [team ? { ...client.look, kind: 'fan', team } : client.look, ...Array.from({ length: n - 1 }, () => fan(team))], tags: [TAG.thrill], payMul: 1.28, fameMul: 1.25, timeMul: 0.95,
      }, story);
    }
    case 'tourist': {
      const from = placeStop(L, source ?? 'porto');
      const spots = rng.shuffle(['catedral', 'bumbodromo', 'praca_cristo', 'praca_bois', 'mercado', 'francesa', 'curral_garantido', 'curral_caprichoso', ...(story ? [] : ['aninga', 'parananema', 'macurany', 'cantagalo'])]);
      const plan: StopPlan[] = [];
      let x = from.x, z = from.z;
      const distance = (id: string) => { const p = jobStop(L, id); return Math.hypot(p.x - x, p.z - z); };
      for (let i = 0; i < 3; i++) {
        spots.sort((a, b) => distance(a) - distance(b));
        const id = spots.splice(rng.int(0, Math.min(2, spots.length - 1)), 1)[0];
        plan.push({ ...placeStop(L, id), photo: i < 2 });
        x = plan[i].x;
        z = plan[i].z;
      }
      const visitor = rng.pick(TOURISTS);
      return finish(c, kind, {
        title: tr(T('Tour completo', 'Full tour')), client: story ? { name: 'Capitão Jaraqui' } : visitor, pickup: from, plan,
        riders: [visitor.look, ...Array.from({ length: Math.max(1, c.tune.passengers - 1) }, () => ({ seed: rng.int(1, 1e9), kind: 'tourist' as const }))],
        tags: [TAG.calm, TAG.multi], payMul: 1.3, fameMul: 1.7, timeMul: 1.2,
      }, story);
    }
    case 'move': {
      const a = story ? placeStop(L, 'tacaca') : lotStop(L, lotNear(c, c.x, c.z, 60, 300, (l) => l.kind !== 'shop'));
      const farms = ['aninga', 'parananema', 'macurany'].map((id) => placeStop(L, id)).filter((p) => { const d = Math.hypot(p.x - a.x, p.z - a.z); return d > 240 && d < 760; });
      const b = !story && farms.length && rng.chance(0.3) ? rng.pick(farms) : lotStop(L, lotNear(c, a.x, a.z, 240, 480, (l) => l.kind !== 'shop'));
      if (story) {
        const load: CargoKind[] = ['geladeira', 'fogao', 'tv', 'mala'];
        return finish(c, kind, {
          title: '', client: { name: 'Tia Nazaré', look: STARS.nazare }, pickup: a, plan: [{ ...b, items: load.length }], load, needs: { bed: 1 },
          tags: [TAG.heavy, TAG.fragile], payMul: 1, fameMul: 1.8, timeMul: 1.3,
        }, story);
      }
      // Now and then one that is too big for this bed, to show what the next one is for.
      const bed = c.tiers('bed'), next = MOVES.find((m) => m.bed === bed + 1);
      const move = next && rng.chance(0.2) ? next : rng.pick(MOVES.filter((m) => m.bed <= bed)), load = rng.pick(move.loads);
      return finish(c, kind, {
        title: tr(rng.pick(move.titles)), client, pickup: a, plan: [{ ...b, items: load.length }], load: [...load], move, needs: { bed: move.bed }, extra: slotsOf(load) * 3,
        tags: [move.tag, ...(load.reduce((m, k) => m + CARGO[k].mass, 0) > 60 ? [TAG.heavy] : []), TAG.fragile, ...(load.some((k) => CARGO[k].rolls) ? [TAG.rolls] : [])],
        payMul: move.pay, fameMul: move.fame, timeMul: move.time,
      }, null);
    }
    case 'float': {
      const from = placeStop(L, `galpao_${own}`);
      const piece: CargoKind = story ? 'alegoriaOnca' : rng.pick(['alegoriaOnca', 'alegoriaArara', 'alegoriaCobra'] as const);
      return finish(c, kind, {
        title: tr(piece === 'alegoriaOnca' ? T('A onça', 'The jaguar') : piece === 'alegoriaArara' ? T('A arara', 'The macaw') : T('A cobra grande', 'The great snake')),
        client: story ? { name: 'Pajé Uirá', look: { ...STARS.uira, team: c.team } } : CLIENTS.find((l) => l.name === 'Mestre Jair')!, pickup: from, plan: detour(c, from, placeStop(L, 'bumbodromo', 1)), load: [piece], extra: 70,
        tags: [TAG.wide, TAG.heavy, TAG.fragile], payMul: 1.6, fameMul: 2.3, timeMul: 1.45,
      }, story);
    }
    case 'boi': {
      const from = placeStop(L, `curral_${own}`);
      const mid = placeStop(L, 'catedral');
      const f = L.place('bumbodromo');
      const arena: StopPlan = { x: 0, z: f.z - 6, heading: 0, label: f.name, px: 0, pz: f.z + 2, items: 1 };
      return finish(c, kind, {
        title: '', client: { name: 'Parintins' }, pickup: from, plan: [{ ...mid, photo: true }, arena], load: [own === 'garantido' ? 'boiGarantido' : 'boiCaprichoso'],
        tags: [TAG.night, TAG.fragile], payMul: 1, fameMul: 5, timeMul: 1.7,
      }, story);
    }
    case 'race': {
      const gates = raceCourse(c, source ? RUNWAY : rng.pick(COURSES));
      const s = gates[0];
      return finish(c, kind, {
        title: tr(source ? T('Racha na pista do aeroporto', 'Runway race') : T('Racha da rua', 'Street race')), client: { name: 'Tonho Trovão' },
        pickup: { x: s.x, z: s.z, heading: s.heading, px: s.x, pz: s.z, label: L.streetName(s.x, s.z), place: source, items: 0 }, plan: [], gates,
        tags: [TAG.rival, TAG.urgent], extra: 45, payMul: 1.25, fameMul: 1.9,
      }, story);
    }
    default:
      throw new Error(`Nothing on the menu for ${kind} at level ${c.level}`);
  }
}

/** Floats go the scenic way so the town can see them. */
function detour(c: JobContext, from: Stop, to: StopPlan): StopPlan[] {
  const direct = c.layout.route(from.x, from.z, to.x, to.z).length;
  if (direct > 520) return [to];
  const mid = placeStop(c.layout, 'catedral');
  return [{ ...mid, photo: true }, to];
}

type Course = (string | P2)[];
/** Loops through town. */
const COURSES: Course[] = [
  ['oficina', 'praca_cristo', 'gelo', 'mercado', 'hospital', 'praca_bois', 'oficina'],
  ['curral_garantido', 'tacaca', 'bumbodromo', 'galpao_caprichoso', 'curral_caprichoso', 'acaiteria', 'catedral'],
  ['porto', 'peixaria', 'hospital', 'acaiteria', 'praca_bois', 'tacaca', 'praca_cristo', 'porto'],
];
/** Down the runway, back along the dirt road behind it. */
const RUNWAY: Course = [[-420, 690], [20, 690], 'parananema', 'aninga', [-420, 690]];

/** Turns a course into gates, one every 110 m or so. */
function raceCourse(c: JobContext, course: Course): Gate[] {
  const L = c.layout;
  const stops = course.map((s) => (typeof s === 'string' ? L.place(s).stop : { x: s[0], z: s[1] }));
  const pts: { x: number; z: number }[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    pts.push(...L.route(a.x, a.z, b.x, b.z).points.slice(i ? 1 : 0));
  }
  const gates: Gate[] = [];
  let acc = 109;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x, dz = pts[i].z - pts[i - 1].z;
    const l = Math.hypot(dx, dz);
    if (l < 0.01) continue;
    for (let s = 0; s < l; s += 1) {
      acc += 1;
      if (acc >= 110) {
        const x = pts[i - 1].x + (dx * s) / l, z = pts[i - 1].z + (dz * s) / l;
        // Gates belong on straights, away from junction centres.
        if (L.nodes.some((n) => Math.hypot(n.x - x, n.z - z) < 13)) continue;
        // The start has a sign, and so has the garage.
        if (!gates.length && !clear({ x, z }, [L.place('oficina').stop])) continue;
        gates.push({ x, z, heading: Math.atan2(dx, dz) });
        acc = 0;
      }
    }
  }
  return gates;
}

/** Work that starts at one particular place; null when it has none for this level and this motocar. */
export function jobFrom(c: JobContext, id: string): Job | null {
  const open = (k: JobKind) => c.level >= JOBS[k].level && !lockReason(k, c.tiers);
  const work: (Good | JobKind)[] = GOODS.filter((g) => g.from.includes(id) && open(g.kind) && c.level >= (g.level ?? 0));
  // Somebody always needs a lift, except from a shop. Sightseers and Tonho hang around the airport.
  if (open('pax') && !c.layout.shops.some((s) => s.id === id)) work.push('pax');
  if (id === 'aeroporto') work.push(...(['tourist', 'race'] as const).filter(open));
  if (!work.length) return null;
  const w = c.rng.pick(work);
  return typeof w === 'string' ? rollJob(c, w, null, id) : rollGood(c, w, id);
}

/** A short-lived, better-paid call from wherever the island has gathered. */
export function eventJob(c: JobContext, event: NonNullable<Layout['streetEvent']>): Job {
  const { kind, team } = event;
  const club = `curral_${team ?? c.team}`;
  const ordinary = (id: string) => rollGood(c, GOODS.find(g => g.id === id)!);
  let job: Job;
  switch (kind) {
    case 'rehearsal':
      job = ordinary(team === 'garantido' ? 'batucada' : 'marujada');
      break;
    case 'heat':
      job = c.level >= JOBS.ice.level ? ordinary('gelo') : ordinary('agua');
      break;
    case 'procession': {
      const n = Math.min(c.tune.slots, 3);
      job = finish(c, 'bebida', {
        client: c.rng.pick(CLIENTS), title: tr(T('Água pra procissão', 'Water for the procession')),
        pickup: placeStop(c.layout, 'goela'), plan: [placeStop(c.layout, 'catedral', n)],
        load: Array<CargoKind>(n).fill('galao'), tags: [TAG.rolls], payMul: 1, fameMul: 1, timeMul: 1.15,
      }, null);
      break;
    }
    default: {
      const source = kind === 'football' ? 'campinho' : kind === 'boat' ? 'porto' : club;
      job = c.level >= JOBS.pax.level ? rollJob(c, 'pax', null, source) : jobFrom(c, source)!;
      break;
    }
  }
  job.pay += 20;
  job.tags.unshift(tr(T('chamada especial', 'special call')));
  return job;
}

/** Keeps a varied board: every unlocked kind shows up, near and far. */
export class JobBoard {
  offers: Job[] = [];
  private bag: JobKind[] = [];
  /** Outposts of each group in line for a place on the board. Whoever gets one goes to the back. */
  private lines: string[][] = OUTPOSTS.map(() => []);
  private timer = 0;

  clear() {
    this.offers = [];
    this.bag = [];
    this.timer = 0;
  }

  get size() {
    return ROSTER.length;
  }

  private draw(c: JobContext): JobKind {
    if (!this.bag.length) {
      const kinds = (Object.keys(JOBS) as JobKind[]).filter((k) => k !== 'boi' && JOBS[k].level <= c.level);
      this.bag = c.rng.shuffle([...kinds, ...kinds.filter((k) => k !== 'race' && !lockReason(k, c.tiers))]);
    }
    return this.bag.pop()!;
  }

  private count(group: number) {
    return this.offers.filter((o) => groupOf(o.outpost) === group).length;
  }

  private fits(c: JobContext, j: Job): boolean {
    if (!j.outpost && this.offers.filter((o) => o.kind === j.kind && !o.outpost).length >= (c.level < 3 ? 3 : 2)) return false;
    // Two of the same dish only when there is no other to offer.
    if (j.good && menu(j.kind, c.level).length > 1 && this.offers.some((o) => o.good === j.good)) return false;
    if (j.move && this.offers.some((o) => o.move === j.move)) return false;
    if (!clear(j, c.taken)) return false;
    // Gas and ice have a single supplier, so they put up with closer neighbours.
    const room = j.kind === 'gas' || j.kind === 'ice' ? APART : 14;
    return this.offers.every((o) => Math.hypot(o.x - j.x, o.z - j.z) >= room);
  }

  refill(c: JobContext) {
    ROSTER.forEach((group, i) => {
      const want = ROSTER.slice(0, i + 1).filter((g) => g === group).length;
      const line = this.lines[group];
      if (line && !line.length) line.push(...c.rng.shuffle([...OUTPOSTS[group]]));
      for (let guard = 0; guard < 40 && this.count(group) < want; guard++) {
        // The first in line gets a few tries at an offer that fits, then the next one does. Nobody loses their place over it.
        const at = line ? Math.floor(guard / 5) % line.length : 0;
        const j = line ? jobFrom(c, line[at]) : makeJob(c, this.draw(c));
        if (!j || !this.fits(c, j)) continue;
        this.offers.push(j);
        if (line) line.push(...line.splice(at, 1));
      }
    });
    // Newcomers take the places of the ones that left, so the phone keeps mixing near and far.
    const rest = this.offers;
    this.offers = [];
    for (const group of ROSTER) {
      const k = rest.findIndex((o) => groupOf(o.outpost) === group);
      if (k >= 0) this.offers.push(...rest.splice(k, 1));
    }
    this.offers.push(...rest);
  }

  /** Expires stale offers and replaces them. Returns true when the board changed. */
  update(dt: number, c: () => JobContext): boolean {
    let changed = false;
    for (const o of this.offers) o.ttl -= dt;
    const n = this.offers.length;
    this.offers = this.offers.filter((o) => o.ttl > 0);
    changed = this.offers.length !== n;
    this.timer -= dt;
    if (this.offers.length < this.size && this.timer <= 0) {
      this.timer = 4;
      this.refill(c());
      changed = true;
    }
    return changed;
  }

  take(id: string): Job | null {
    const i = this.offers.findIndex((o) => o.id === id);
    return i < 0 ? null : this.offers.splice(i, 1)[0];
  }
}
