/** Teaches one control at a time, exactly when it becomes useful, and never repeats itself. */
import { tr, type Txt } from '../core/lang';
import type { Game } from './game';

export type Device = 'keys' | 'pad' | 'touch';

/** What went wrong that a hint could have prevented. */
export type Mistake = 'crash' | 'traffic' | 'drop' | 'overshoot' | 'idle';

interface Hint {
  id: string;
  key: Record<Device, string>;
  text: Txt;
  /** Said instead on a phone, where it takes a gesture. */
  touch?: Txt;
  /** Shows while true. */
  when(g: Game): boolean;
  /** Counts as learned. */
  done(g: Game): boolean;
  /** Seconds on screen before it gives up; less on a phone, where it is in the way, but never too short to read. */
  max: number;
  /** Comes back once after this, if it went unheeded. */
  after?: Mistake;
  /** Listed in the pause menu. */
  tip?: boolean;
}

const T = (pt: string, en: string): Txt => ({ pt, en });

const HINTS: Hint[] = [
  { id: 'pedal', key: { keys: 'W', pad: 'RT', touch: '▲' }, text: T('Segura pra pedalar. Segue a linha do mapa!', 'Hold to pedal. Follow the line on the map!'), when: (g) => g.pedaling, done: (g) => g.sim.speed > 3, max: 60 },
  { id: 'go', key: { keys: 'W', pad: 'RT', touch: '▲' }, text: T('Acelera! Siga a linha do mapa', 'Accelerate! Follow the line on the map'), when: (g) => !g.pedaling && g.guided, done: (g) => g.sim.speed > 6, max: 60 },
  { id: 'steer', key: { keys: 'A D', pad: 'L', touch: '◀ ▶' }, text: T('Vira o guidão', 'Steer'), when: (g) => g.sim.speed > 4, done: (g) => Math.abs(g.sim.pose.steer) > 0.12, max: 10, after: 'crash' },
  { id: 'load', key: { keys: 'S', pad: 'LT', touch: '▼' }, text: T('Pare dentro do círculo pra carregar', 'Stop inside the circle to load up'), when: (g) => g.runner?.phase === 'go' && g.nearTarget(45), done: (g) => !!g.runner && g.runner.phase !== 'go', max: 40, after: 'overshoot', tip: true },
  { id: 'fragile', key: { keys: '!', pad: '!', touch: '!' }, text: T('Corda velha cede: pega leve no freio, na lombada e na curva', 'Old rope gives way: easy on the brakes, bumps and corners'), when: (g) => g.runner?.phase === 'run' && g.bay.aboard.length > 0 && g.progress.s.loadout.straps === 0, done: () => false, max: 6.5, after: 'drop', tip: true },
  { id: 'cruise', key: { keys: 'Q', pad: 'D→', touch: '▲' }, text: T('Trava o acelerador. Acelera ou freia pra soltar', 'Locks the gas. Press gas or brake to let go'), touch: T('Empurra o acelerador até o cadeado: ele trava. Um toque solta', 'Push the gas up to the padlock to lock it. One tap lets go'), when: (g) => g.progress.s.stats.jobs >= 1 && g.sim.speed > 9, done: (g) => g.w.input.cruise, max: 14, tip: true },
  { id: 'look', key: { keys: 'MOUSE', pad: 'R', touch: 'OLHA' }, text: T('Arrasta com o mouse pra olhar em volta', 'Drag with the mouse to look around'), touch: T('Arrasta o dedo no motocar pra olhar em volta', 'Drag a finger on the motocar to look around'), when: (g) => g.progress.s.stats.jobs >= 1 && g.sim.speed > 5, done: (g) => g.w.input.looking, max: 9, tip: true },
  { id: 'drift', key: { keys: 'ESPAÇO', pad: 'RB', touch: 'DRIFT' }, text: T('Segura na curva pra fazer drift e encher o guaraná', 'Hold in a corner to drift and fill the guaraná'), when: (g) => g.progress.s.stats.jobs >= 1 && g.sim.speed > 9, done: (g) => g.sim.driftTime > 0.5, max: 14, tip: true },
  { id: 'boost', key: { keys: 'SHIFT', pad: 'A', touch: 'TURBO' }, text: T('Turbo Guaraná! Pisa fundo', 'Guaraná Turbo! Floor it'), when: (g) => g.progress.s.stats.jobs >= 1 && g.stunts.boost > 0.45 && g.sim.speed > 7, done: (g) => g.sim.boosting, max: 14, tip: true },
  { id: 'phone', key: { keys: 'TAB', pad: 'SELECT', touch: 'ZAP' }, text: T('Abre o Zap do Frete: tem trabalho até fora da cidade', 'Open your phone: there is work even out of town'), when: (g) => !g.runner && g.progress.s.stats.jobs >= 1, done: () => false, max: 9, after: 'idle', tip: true },
  { id: 'horn', key: { keys: 'H', pad: 'B', touch: 'BI-BI' }, text: T('Buzina que o trânsito abre', 'Honk and traffic makes way'), when: (g) => g.progress.s.stats.jobs >= 2 && g.sim.speed > 8, done: (g) => g.sim.pose.horn, max: 10, after: 'traffic', tip: true },
  { id: 'garage', key: { keys: 'OFICINA', pad: 'OFICINA', touch: 'OFICINA' }, text: T('Já dá pra melhorar o motocar: passa na oficina!', 'You can afford an upgrade: visit the workshop!'), when: (g) => !g.runner && g.canUpgrade(), done: (g) => g.mode === 'shop', max: 12 },
];

/** Seconds every hint gets, on a phone too. */
const READ = 9;
/** Seconds without a job until the driver seems lost. */
const LOST = 60;

/** The ones worth looking up later, worded for the device at hand. */
export const tips = (d: Device) => HINTS.filter((h) => h.tip).map((h) => ({ key: h.key[d], text: tr((d === 'touch' && h.touch) || h.text) }));

export class Tutorial {
  /** Back for a second and last time, whatever `when` says now. */
  private again = false;
  private idle = 0;
  private wasNear = false;
  private current: Hint | null = null;
  private t = 0;
  private rest = 1;

  constructor(private g: Game) {}

  get phoneHint() {
    const { stats, hints } = this.g.progress.s;
    return (stats.playSeconds < 6 || this.current?.id === 'phone') && !hints.includes('phone');
  }

  phoneOpened() {
    if (this.current?.id === 'phone') this.hush(1.2);
    const { hints } = this.g.progress.s;
    if (hints.includes('phone')) return;
    hints.push('phone');
    this.g.progress.save();
  }

  step(dt: number) {
    const { hints: seen, hintsMissed: missed } = this.g.progress.s;
    this.watch(dt);
    if (this.current) {
      this.t += dt;
      const h = this.current;
      const done = h.done(this.g), max = this.g.device === 'touch' ? Math.max(Math.min(h.max, READ), h.max * 0.6) : h.max;
      if (done || this.t > max) {
        // Only what the driver did counts as learned. The rest gets one more chance, when it matters.
        if (done || this.again || !h.after) seen.push(h.id);
        else missed.push(h.id);
        this.current = null;
        this.again = false;
        this.rest = 1.2;
      } else if (!this.again && !h.when(this.g) && this.t > 1.5) {
        this.current = null;
        this.rest = 0.8;
      }
      return;
    }
    this.rest -= dt;
    if (this.rest > 0) return;
    this.current = HINTS.find((h) => !seen.includes(h.id) && !missed.includes(h.id) && (!this.g.pedaling || ['pedal', 'steer', 'load', 'fragile'].includes(h.id)) && h.when(this.g)) ?? null;
    this.t = 0;
  }

  /** Something went wrong: if the advice against it went by unheeded, it is due again. */
  mistake(what: Mistake) {
    const { hints, hintsMissed, loadout } = this.g.progress.s;
    const h = HINTS.find((x) => x.after === what && hintsMissed.includes(x.id) && !hints.includes(x.id));
    // Better straps than old rope: that advice has had its day.
    if (!h || this.again || (h.id === 'fragile' && loadout.straps > 0)) return;
    this.current = h;
    this.again = true;
    this.t = 0;
  }

  /** Mistakes that nothing else reports: riding past a pickup, and not knowing where to find work. */
  private watch(dt: number) {
    const { g } = this;
    const near = g.runner?.phase === 'go' && g.nearTarget(6);
    if (this.wasNear && !near && g.runner?.phase === 'go') this.mistake('overshoot');
    this.wasNear = near;
    this.idle = g.runner ? 0 : this.idle + dt;
    if (this.idle > LOST) {
      this.idle = 0;
      this.mistake('idle');
    }
  }

  /** Bigger news is on screen: advice steps aside and starts over afterwards. */
  hush(seconds: number) {
    this.current = null;
    this.again = false;
    this.rest = seconds;
  }

  get prompt(): { key: string; text: string } | null {
    const h = this.current;
    if (!h) return null;
    const d = this.g.device;
    return { key: h.key[d], text: tr((d === 'touch' && h.touch) || h.text) };
  }
}
