/** Three small objectives per day, drawn to suit what the player has unlocked. */
import { tr, type Txt } from '../core/lang';
import type { Rng } from '../core/rng';
import type { DayGoal, SaveData } from './types';

export type GoalKey = 'jobs' | 'earn' | 'stars' | 'style' | 'near' | 'gas' | 'pax' | 'smash' | 'feather' | 'race';

interface Def {
  key: GoalKey;
  level: number;
  text: Txt;
  /** Wording when the target is 1. */
  single?: Txt;
  target(level: number, r: Rng): number;
}

const T = (pt: string, en: string): Txt => ({ pt, en });
const DEFS: Def[] = [
  { key: 'jobs', level: 1, text: T('Complete {n} fretes', 'Finish {n} jobs'), target: (l) => Math.min(6, 2 + Math.ceil(l / 2)) },
  { key: 'earn', level: 1, text: T('Ganhe R$ {n}', 'Earn R$ {n}'), target: (l) => 90 + l * 70 },
  { key: 'stars', level: 1, text: T('Consiga {n} fretes 5 estrelas', 'Get {n} five-star jobs'), single: T('Consiga um frete 5 estrelas', 'Get a five-star job'), target: (l) => (l > 3 ? 3 : 1 + (l > 1 ? 1 : 0)) },
  { key: 'style', level: 1, text: T('Some {n} pontos de estilo', 'Bank {n} style points'), target: (l) => 1000 + l * 700 },
  { key: 'near', level: 2, text: T('Tire fino de {n} veículos', 'Near-miss {n} vehicles'), target: (l) => 3 + l },
  { key: 'gas', level: 1, text: T('Entregue {n} botijões', 'Deliver {n} gas canisters'), target: (l) => 2 + Math.ceil(l / 2) },
  { key: 'pax', level: 4, text: T('Leve {n} passageiros', 'Carry {n} passengers'), target: (l) => 2 + Math.ceil(l / 2) },
  { key: 'smash', level: 2, text: T('Derrube {n} objetos na rua', 'Knock over {n} street props'), target: (l, r) => 6 + r.int(0, l) },
  { key: 'feather', level: 1, text: T('Ache {n} penas escondidas', 'Find {n} hidden feathers'), single: T('Ache uma pena escondida', 'Find a hidden feather'), target: (l) => (l > 3 ? 2 : 1) },
  { key: 'race', level: 5, text: T('Vença {n} rachas', 'Win {n} street races'), single: T('Vença um racha', 'Win a street race'), target: () => 1 },
];

export class DayGoals {
  private items: { def: Def; value: number; target: number; reward: number; paid: boolean }[] = [];

  roll(s: SaveData, r: Rng) {
    const pool = r.shuffle(DEFS.filter((d) => d.level <= s.level && !(d.key === 'feather' && s.feathers.length > 26)));
    const main = pool.find((d) => d.key === 'jobs')!;
    this.items = [main, ...pool.filter((d) => d !== main).slice(0, 2)].map((def) => ({ def, value: 0, target: def.target(s.level, r), reward: 20 + s.level * 10, paid: false }));
  }

  add(k: GoalKey, n: number) {
    for (const i of this.items) if (i.def.key === k) i.value += n;
  }

  /** Reward of a freshly completed goal, or 0. */
  claim(): number {
    for (const i of this.items) {
      if (!i.paid && i.value >= i.target) {
        i.paid = true;
        return i.reward;
      }
    }
    return 0;
  }

  list(): DayGoal[] {
    return this.items.map((i) => ({ text: tr((i.target === 1 && i.def.single) || i.def.text, { n: i.target }), value: Math.min(i.target, Math.floor(i.value)), target: i.target, done: i.value >= i.target, reward: i.reward }));
  }
}
