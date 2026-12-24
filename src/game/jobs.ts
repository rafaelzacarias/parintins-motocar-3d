/** Turns the city plan into work: rolls job offers with real addresses, routes, prices and time limits. */
import type { MarkerSpec, PersonLook, Team } from '../core/contracts';
import { tr, type Txt } from '../core/lang';
import type { Rng } from '../core/rng';
import type { CargoKind } from '../vehicle/contracts';
import type { Tune } from '../vehicle/tune';
import type { Layout, Lot, Stop } from '../world/layout';
import { CLIENTS, STARS, TOURISTS, type Local } from './cast';
import { JOBS, UPGRADES, type StoryMission } from './data';
import { GOODS, isBuilding, type Good } from './goods';
import type { JobKind, JobOffer, Keep, UpgradeId } from './types';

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
  /** The client, when it is one of the regulars. */
  local: Local | null;
  /** What the client looks like: at the last door, or among the passengers. */
  face: PersonLook | null;
  storyId: string | null;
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
  level: number;
  team: Team;
  tune: Tune;
  tiers: (id: UpgradeId) => number;
  x: number;
  z: number;
}

const T = (pt: string, en: string): Txt => ({ pt, en });
const TAG = {
  fragile: T('frágil', 'fragile'), heavy: T('pesado', 'heavy'), wide: T('largo', 'wide'), urgent: T('urgente', 'urgent'), fresh: T('fresco', 'perishable'),
  hot: T('quente', 'hot'), cold: T('gelado', 'frozen'), level: T('segura reto', 'keep it level'), multi: T('várias paradas', 'multi-stop'), thrill: T('com emoção', 'thrill seekers'), calm: T('dirige macio', 'drive smooth'), night: T('à noite', 'at night'), rival: T('rival', 'rival'),
};

/** Reference pace in m/s used for time limits; grows slowly with fame, not with your upgrades. */
const pace = (level: number) => 7.6 + level * 0.28;
let serial = 1;

const lotStop = (L: Layout, l: Lot, items = 0): StopPlan => ({
  ...l.stop, label: L.lotAddress(l), px: l.x + Math.sin(l.heading) * 1.5, pz: l.z + Math.cos(l.heading) * 1.5, items,
});

/** Stop in front of a landmark or of a named shop. */
function placeStop(L: Layout, id: string, items = 0): StopPlan {
  const shop = L.shops.find((q) => q.id === id);
  if (shop) return { ...lotStop(L, shop.lot, items), place: id };
  const p = L.place(id);
  const dx = p.x - p.stop.x, dz = p.z - p.stop.z;
  const d = Math.hypot(dx, dz) || 1;
  return { ...p.stop, label: p.name, place: id, px: p.stop.x + (dx / d) * 3.6, pz: p.stop.z + (dz / d) * 3.6, items };
}

/** A random building whose stop lies between min and max metres (straight line) from a point. */
function lotNear(c: JobContext, x: number, z: number, min: number, max: number, ok: (l: Lot) => boolean = () => true): Lot {
  const list = c.layout.lots.filter((l) => {
    const d = Math.hypot(l.stop.x - x, l.stop.z - z);
    return l.kind !== 'vacant' && d >= min && d <= max && ok(l);
  });
  return list.length ? c.rng.pick(list) : c.rng.pick(c.layout.lots);
}

function measure(L: Layout, from: Stop, plan: Stop[]): number {
  let d = 0, a = from;
  for (const b of plan) {
    d += L.route(a.x, a.z, b.x, b.z).length;
    a = b;
  }
  return Math.round(d);
}

/** Names the missing part, or null when the motocar is ready for this kind of work. */
export function lockReason(kind: JobKind, tiers: (id: UpgradeId) => number): string | null {
  const needs = JOBS[kind].needs;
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
  icon?: MarkerSpec['icon'];
}

function finish(c: JobContext, kind: JobKind, d: Draft, story: StoryMission | null): Job {
  const L = c.layout;
  const dist = kind === 'race' ? measure(L, d.gates![0], d.gates!.slice(1).map((g) => ({ ...g }))) : measure(L, d.pickup, d.plan);
  const items = d.load?.length ?? 0;
  const pay = (12 + dist * 0.055 + items * 4 + (d.riders?.length ?? 0) * 8 + (d.extra ?? 0)) * d.payMul * (1 + 0.06 * (c.level - 1)) * c.tune.payBonus;
  const time = (dist / pace(c.level) + 9 + d.plan.length * 5 + items * 0.6) * (d.timeMul ?? 1) * (story ? 1.12 : 1);
  const counts = new Map<CargoKind, number>();
  for (const k of d.load ?? []) counts.set(k, (counts.get(k) ?? 0) + 1);
  const ttl = 150 + c.rng.next() * 90, seed = c.rng.int(1, 1e6);
  const others = CLIENTS.filter((l) => l.name !== d.client.name);
  if (!d.riders) d.plan.slice(0, d.client.look ? -1 : undefined).forEach((p, i) => (p.who = others[(seed + i) % others.length]));
  return {
    id: `j${serial++}`, kind, icon: d.icon ?? JOBS[kind].icon, title: story ? tr(story.title) : d.title, client: d.client.name, from: d.pickup.label,
    to: d.plan.length ? d.plan[d.plan.length - 1].label : d.pickup.label, stops: d.plan.length, distance: dist,
    pay: story ? story.pay : Math.round(pay), time: Math.round(time), cargo: [...counts].map(([k, n]) => ({ kind: k, n })), passengers: d.riders?.length ?? 0,
    tags: d.tags.map((t) => tr(t)), story: !!story, locked: lockReason(kind, c.tiers), x: d.pickup.x, z: d.pickup.z,
    pickup: d.pickup, plan: d.plan, load: d.load ?? [], riders: d.riders ?? [], gates: d.gates ?? [], good: d.good ?? null, local: d.client.bye ? (d.client as Local) : null, face: d.riders?.[0] ?? d.client.look ?? null, storyId: story?.id ?? null,
    fame: story ? story.fame : Math.round(17 * d.fameMul), ttl, keep: d.keep ?? 'fresh', decay: d.decay ?? 0, seed,
  };
}

const MOVE_SETS: CargoKind[][] = [
  ['geladeira', 'caixa', 'caixa', 'mala'],
  ['sofa', 'tv', 'caixa'],
  ['colchao', 'fogao', 'caixa', 'caixa'],
  ['geladeira', 'fogao', 'tv', 'caixa', 'mala'],
  ['sofa', 'colchao', 'tv', 'caixa', 'caixa', 'mala'],
];

function fit(load: CargoKind[], slots: number): CargoKind[] {
  return load.slice(0, Math.max(2, slots));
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
    return d >= min && d <= max && apart(p);
  });
  const to = open.length ? c.rng.pick(open) : null;
  return (to && stops[g.to.indexOf(to)]) || lotStop(L, lotNear(c, x, z, min, max, (l) => (!to || l.kind === to) && apart(l.stop)));
}

/** A trip for something on the menu. */
export function rollGood(c: JobContext, g: Good): Job {
  const { layout: L, rng } = c;
  const from = placeStop(L, rng.pick(g.from));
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

function rollJob(c: JobContext, kind: JobKind, story: StoryMission | null): Job {
  if (!story) {
    const goods = menu(kind, c.level);
    if (goods.length) return rollGood(c, c.rng.pick(goods));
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
        load: Array<CargoKind>(total).fill('botijao'), tags: [TAG.fragile, ...(n > 1 ? [TAG.multi] : [])], payMul: 1, fameMul: 1, timeMul: 1.1,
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
      const h = near.length ? rng.pick(near) : rng.pick(L.hails);
      const dests = ['porto', 'catedral', 'mercado', 'hospital', 'praca_cristo', 'praca_bois', 'curral_garantido', 'curral_caprichoso', 'bumbodromo', 'bumbodromo', 'aeroporto', 'francesa']
        .filter((id) => { const p = L.place(id).stop; const d = Math.hypot(p.x - h.x, p.z - h.z); return d > 190 && d < 620; });
      const dest = dests.length ? rng.pick(dests) : 'bumbodromo';
      const n = rng.int(1, Math.max(1, c.tune.passengers));
      const team: Team | null = dest.endsWith('garantido') ? 'garantido' : dest.endsWith('caprichoso') ? 'caprichoso' : dest === 'bumbodromo' ? (rng.chance(0.7) ? c.team : rng.pick(['garantido', 'caprichoso'] as const)) : null;
      return finish(c, kind, {
        title: tr(dest === 'bumbodromo' ? T('Rumo ao Bumbódromo', 'To the Bumbódromo') : T('Corrida: {p}', 'Ride: {p}'), { p: L.place(dest).name }), client,
        pickup: { x: h.x, z: h.z, heading: h.heading, px: h.px, pz: h.pz, label: L.streetName(h.x, h.z), items: 0 }, plan: [placeStop(L, dest)],
        // Dressed for the occasion, but it is still the client who hails.
        riders: [team ? { ...client.look, kind: 'fan', team } : client.look, ...Array.from({ length: n - 1 }, () => fan(team))], tags: [TAG.thrill], payMul: 1.28, fameMul: 1.25, timeMul: 0.95,
      }, story);
    }
    case 'tourist': {
      const from = story || rng.chance(0.6) ? placeStop(L, 'porto') : placeStop(L, 'aeroporto');
      const spots = rng.shuffle(['catedral', 'bumbodromo', 'praca_cristo', 'praca_bois', 'mercado', 'francesa', 'curral_garantido', 'curral_caprichoso', 'cantagalo'].filter((id) => c.level > 5 || id !== 'cantagalo'));
      const plan: StopPlan[] = [];
      let x = from.x, z = from.z;
      for (let i = 0; i < 3; i++) {
        spots.sort((a, b) => Math.hypot(L.place(a).stop.x - x, L.place(a).stop.z - z) - Math.hypot(L.place(b).stop.x - x, L.place(b).stop.z - z));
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
      const b = lotNear(c, a.x, a.z, 240, 480, (l) => l.kind !== 'shop');
      const load = fit(story ? ['geladeira', 'fogao', 'tv', 'mala'] : rng.pick(MOVE_SETS), c.tune.slots);
      return finish(c, kind, {
        title: tr(T('Mudança de casa', 'House move')), client: story ? { name: 'Tia Nazaré', look: STARS.nazare } : client, pickup: a, plan: [lotStop(L, b, load.length)], load,
        tags: [TAG.heavy, TAG.fragile], payMul: 1.55, fameMul: 1.8, timeMul: 1.3,
      }, story);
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
      const gates = raceCourse(c);
      const s = gates[0];
      return finish(c, kind, {
        title: tr(T('Racha da rua', 'Street race')), client: { name: 'Tonho Trovão' }, pickup: { x: s.x, z: s.z, heading: s.heading, px: s.x, pz: s.z, label: L.streetName(s.x, s.z), items: 0 }, plan: [], gates,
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

/** Loop through town with a gate roughly every 110 m. */
function raceCourse(c: JobContext): Gate[] {
  const L = c.layout;
  const courses: string[][] = [
    ['oficina', 'praca_cristo', 'gelo', 'mercado', 'hospital', 'praca_bois', 'oficina'],
    ['curral_garantido', 'tacaca', 'bumbodromo', 'galpao_caprichoso', 'curral_caprichoso', 'acaiteria', 'catedral'],
    ['porto', 'peixaria', 'hospital', 'acaiteria', 'praca_bois', 'tacaca', 'praca_cristo', 'porto'],
  ];
  const ids = c.rng.pick(courses);
  const pts: { x: number; z: number }[] = [];
  for (let i = 0; i < ids.length - 1; i++) {
    const a = L.place(ids[i]).stop, b = L.place(ids[i + 1]).stop;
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
        gates.push({ x, z, heading: Math.atan2(dx, dz) });
        acc = 0;
      }
    }
  }
  return gates;
}

/** Keeps a varied board: every unlocked kind shows up, near and far. */
export class JobBoard {
  offers: Job[] = [];
  private bag: JobKind[] = [];
  private timer = 0;

  clear() {
    this.offers = [];
    this.bag = [];
    this.timer = 0;
  }

  get size() {
    return 6;
  }

  private draw(c: JobContext): JobKind {
    if (!this.bag.length) {
      const kinds = (Object.keys(JOBS) as JobKind[]).filter((k) => k !== 'boi' && JOBS[k].level <= c.level);
      this.bag = c.rng.shuffle([...kinds, ...kinds.filter((k) => k !== 'race' && !lockReason(k, c.tiers))]);
    }
    return this.bag.pop()!;
  }

  refill(c: JobContext) {
    let guard = 0;
    while (this.offers.length < this.size && guard++ < 24) {
      const kind = this.draw(c);
      const same = this.offers.filter((o) => o.kind === kind).length;
      if (same >= (c.level < 3 ? 3 : 2)) continue;
      const j = makeJob(c, kind);
      // Two of the same dish only when there is no other to offer.
      if (j.good && menu(kind, c.level).length > 1 && this.offers.some((o) => o.good === j.good)) continue;
      // Gas and ice have a single supplier, so they put up with neighbours, but nobody shares a parking spot.
      const room = kind === 'gas' || kind === 'ice' ? 6 : 14;
      if (this.offers.some((o) => Math.hypot(o.x - j.x, o.z - j.z) < room)) continue;
      this.offers.push(j);
    }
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
