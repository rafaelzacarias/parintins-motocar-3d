/** Chooses what gets said, so that the town never sounds like a broken record. */
import type { Txt } from '../core/lang';
import type { Rng } from '../core/rng';

/** Lines for a certain kind of moment. */
export interface Rule<M> {
  when(m: M): boolean;
  /** How well they suit it, compared with the other rules that apply. */
  w: number;
  say: readonly Txt[];
}

/** Other lines heard before the same one may come back, as long as there is a choice. */
const MEMORY = 80;

export class Deck {
  /** Oldest first. */
  private heard: Txt[] = [];

  constructor(private rng: Rng) {}

  private fresh = (l: Txt) => !this.heard.includes(l);

  /** One of `lines`: something new, or else what was said longest ago. */
  pick(lines: readonly Txt[]): Txt {
    const news = lines.filter(this.fresh);
    const t = news.length ? this.rng.pick(news) : this.heard.find((l) => lines.includes(l))!;
    this.heard = [...this.heard.filter((l) => l !== t), t].slice(-MEMORY);
    return t;
  }

  /** A line for this moment. A rule that has nothing new to say leaves the word to the others. */
  draw<M>(rules: readonly Rule<M>[], m: M): Txt | null {
    const fit = rules.filter((r) => r.when(m));
    const news = fit.filter((r) => r.say.some(this.fresh));
    const from = news.length ? news : fit;
    let t = this.rng.next() * from.reduce((s, r) => s + r.w, 0);
    for (const r of from) if ((t -= r.w) < 0) return this.pick(r.say);
    return null;
  }
}
