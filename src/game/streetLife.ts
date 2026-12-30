import { tr, type Txt } from '../core/lang';
import { Rng } from '../core/rng';
import type { Team } from '../core/contracts';
import { ENSAIO_END, rehearsalZone, type Layout } from '../world/layout';
import { streetEvent } from '../world/streetEvent';
import { oppositeTeam, TEAM_INFO } from './data';
import { eventJob, measure, stepAside, type Job, type JobContext } from './jobs';
import type { Runner } from './runner';

type Event = NonNullable<Layout['streetEvent']>;
export type Gathering = Event['kind'];
const T = (pt: string, en: string): Txt => ({ pt, en });
const notices: Record<Gathering, Txt> = {
  boat: T('O recreio acabou de encostar. Tem gente atrás de motocar no Porto!', 'The riverboat is in. People are waiting at the port.'),
  heat: T('Que quentura, Parintins! Já tem fila na fábrica de gelo.', 'Hot afternoon! There’s a line at the ice factory.'),
  football: T('Acabou a pelada no Campinho. A turma já tá de saída.', 'Final whistle at the Campinho. Everyone’s heading home.'),
  friday: T('Sexta à noite e o povo já tá caindo na toada {club}!', 'Friday night! The party’s started {club}.'),
  rehearsal: T('Ensaio {club}. Desvio na {street}.', 'Rehearsal {club}. Detour on {street}.'),
  procession: T('Procissão perto da Catedral. Desvio na {street}.', 'Procession by the cathedral. Detour on {street}.'),
};

/** Island time, not wall time. Leave stretches of ordinary streets between gatherings. */
export function gatheringAt(day: number, hour: number, wet: boolean): Gathering | null {
  if (hour >= 8 && hour < 10) return day % 3 === 0 ? 'procession' : 'boat';
  if (hour >= 12 && hour < 14 && !wet && day % 2 === 1) return 'heat';
  if (hour >= 16 && hour < 17.5 && day % 2 === 0) return 'football';
  if (hour >= 19 && hour < 22) return day % 7 === 5 ? 'friday' : day % 3 !== 0 ? 'rehearsal' : null;
  return null;
}

/** Keep demand separate from the normal board, so an event can't evict a job on the player's GPS. */
export class StreetLife {
  offer: Job | null = null;
  private last: Gathering | null = null;

  constructor(private layout: Layout) {}

  clear() {
    this.offer = null;
    this.layout.streetEvent = null;
  }

  reset() {
    this.clear();
    this.last = null;
  }

  update(day: number, kind: Gathering | null, team: Team, runner: Runner | null, context: () => JobContext) {
    if (kind === this.last) return;
    this.clear();
    if (!kind) {
      this.last = null;
      return;
    }
    if (runner && (runner.job.story || runner.job.kind === 'race' || runner.hasRequest)) return;
    const L = this.layout;
    const event = streetEvent(L, kind, day % 2 ? team : oppositeTeam(team));
    const c = context();
    if (event.kind === 'rehearsal' && event.edge !== undefined) {
      const block = L.edges[event.edge];
      const { along, across } = rehearsalZone(block, c.x, c.z);
      if (Math.abs(along) < ENSAIO_END + 3 && Math.abs(across) < block.width / 2 + 2) return;
    }
    this.last = kind;
    const from = runner?.phase === 'run' ? c : runner?.job.pickup;
    const remaining = runner?.job.plan.slice(runner.idx);
    const before = from && remaining && event.edge !== undefined ? measure(L, from, remaining, 6) : null;
    L.streetEvent = event;
    if (runner && from && remaining && before) {
      const after = measure(L, from, remaining, 6);
      if (after.travel > before.travel) runner.allowDetour(Math.ceil(after.travel - before.travel) + 5);
    }
    this.offer = eventJob({ ...c, rng: new Rng(L.seed + day * 37 + Object.keys(notices).indexOf(kind)) }, event);
    stepAside(L, this.offer, c.taken ?? []);
    return tr(notices[kind], { club: tr(TEAM_INFO[event.team ?? team].home), street: event.edge === undefined ? '' : L.edges[event.edge].name });
  }
}
