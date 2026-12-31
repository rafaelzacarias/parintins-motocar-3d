/** Money, fame, upgrades and persistence. */
import type { HornType, Team } from '../core/contracts';
import { setSex } from '../core/lang';
import { defaultLook, type DriverLook, fixLook } from '../vehicle/look';
import { STOCK, statsFor, tuneFor, type Tune } from '../vehicle/tune';
import type { AccessoryId, PaintId } from '../vehicle/contracts';
import { ACCESSORIES, DIFFICULTY, HORNS, LEVELS, MAX_LEVEL, PAINTS, PROLOGUE, TEAM_INFO, UPGRADES } from './data';
import { historyForDay } from './history';
import type { Difficulty, LifeStats, SaveData, UpgradeId, VehicleStats } from './types';

/** How many games fit on one device. */
export const SLOTS = 3;
const KEY = 'motocar-parintins-save-v1';
/** The first slot keeps the key from the days when there was only one: those saves are simply in it. */
const keyOf = (slot: number) => (slot ? `${KEY}-${slot + 1}` : KEY);
/** Which slot was played last. */
const LAST = 'motocar-parintins-slot';

export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const freshStats = (): LifeStats => ({ jobs: 0, perfect: 0, earned: 0, distance: 0, bestCombo: 0, bestAir: 0, topSpeed: 0, smashed: 0, gas: 0, pax: 0, playSeconds: 0 });
const freshNews = () => ({ great: 0, ok: 0, bad: 0 });

export function newSave(team: Team, look: DriverLook = defaultLook(team), difficulty: Difficulty = 'normal'): SaveData {
  return {
    v: 1, team, look, difficulty, day: 1, money: 40, fame: 0, level: 1, storyDone: 0, pedalDone: 0, loadout: { ...STOCK, team }, ownedPaints: ['ferrugem'], ownedHorns: ['bibi'], ownedAccessories: [],
    fuel: 0.85, health: 1, feathers: [], stats: freshStats(), newsRead: freshNews(), history: historyForDay(undefined, 1), finished: false, hints: [], hintsMissed: [],
  };
}

/** Fills in what a save written by an older build does not know about. */
const revive = (d: SaveData): SaveData => ({
  ...newSave(d.team), ...d, look: fixLook(d.look, d.team), loadout: { ...STOCK, ...d.loadout, team: d.team }, stats: { ...freshStats(), ...d.stats },
  newsRead: { ...freshNews(), ...d.newsRead },
  difficulty: d.difficulty === 'hard' ? 'hard' : 'normal',
  // Every slot created before the prologue already owns the motocar, even before the first gas run.
  pedalDone: d.pedalDone ?? PROLOGUE.length,
});

/** How many times longer customers wait with relaxed timers. */
const PATIENCE = 3;

export class Progress {
  s: SaveData;
  tune: Tune;
  /** Where `save` writes. Null until a game is under way: looking at the menu never leaves a save behind. */
  slot: number | null = null;
  /** The setting of the same name: it belongs to the player, not to the saved game. */
  relaxed = false;

  constructor(private store: Store | null, team: Team = 'garantido') {
    this.s = newSave(team);
    this.tune = tuneFor(this.s.loadout);
  }

  static peek(store: Store | null, slot = 0): SaveData | null {
    try {
      const d = JSON.parse(store?.getItem(keyOf(slot)) ?? 'null') as SaveData | null;
      return d && d.v === 1 && d.loadout && Number.isFinite(d.money) && TEAM_INFO[d.team] && LEVELS[(d.level ?? 1) - 1] ? revive(d) : null;
    } catch {
      return null;
    }
  }

  static slots(store: Store | null): (SaveData | null)[] {
    return Array.from({ length: SLOTS }, (_, i) => Progress.peek(store, i));
  }

  /** The game to continue: the one played last, else the first there is. -1 when every slot is free. */
  static last(store: Store | null): number {
    const used = Progress.slots(store);
    let n = 0;
    try {
      n = Number(store?.getItem(LAST));
    } catch {
      // Nothing to remember it by.
    }
    return used[n] ? n : used.findIndex((s) => s);
  }

  static erase(store: Store | null, slot: number) {
    try {
      store?.removeItem(keyOf(slot));
    } catch {
      // Storage unavailable: there was nothing there either.
    }
  }

  start(save: SaveData, slot: number | null = this.slot) {
    this.s = revive(save);
    Object.defineProperty(this.s, 'difficulty', { writable: false, configurable: false });
    this.tune = tuneFor(this.s.loadout);
    this.slot = slot;
    setSex(this.s.look.sex);
    if (slot !== null) this.write(LAST, String(slot));
  }

  save() {
    if (this.slot !== null) this.write(keyOf(this.slot), JSON.stringify(this.s));
  }

  private write(key: string, value: string) {
    try {
      this.store?.setItem(key, value);
    } catch {
      // Private browsing or full storage: play on without saving.
    }
  }

  wear(look: DriverLook) {
    this.s.look = look;
    setSex(look.sex);
  }

  get rules() {
    const rules = DIFFICULTY[this.s.difficulty];
    return this.relaxed ? { ...rules, grace: rules.grace * PATIENCE } : rules;
  }

  get title() {
    return LEVELS[this.s.level - 1].title;
  }
  get fameFrom() {
    return LEVELS[this.s.level - 1].fame;
  }
  get fameTo() {
    return this.s.level >= MAX_LEVEL ? Infinity : LEVELS[this.s.level].fame;
  }

  earn(n: number) {
    this.s.money += n;
    if (n > 0) this.s.stats.earned += n;
  }

  /** Returns the levels gained, in order. */
  addFame(n: number): number[] {
    this.s.fame += n;
    const gained: number[] = [];
    while (this.s.level < MAX_LEVEL && this.s.fame >= LEVELS[this.s.level].fame) gained.push(++this.s.level);
    return gained;
  }

  tier(id: UpgradeId) {
    return this.s.loadout[id];
  }

  nextCost(id: UpgradeId): number | null {
    return UPGRADES.find((u) => u.id === id)!.tiers[this.tier(id) + 1]?.cost ?? null;
  }

  buy(id: UpgradeId): boolean {
    const cost = this.nextCost(id);
    if (cost === null || cost > this.s.money) return false;
    this.s.money -= cost;
    this.s.loadout = { ...this.s.loadout, [id]: this.tier(id) + 1 };
    const litres = this.s.fuel * this.tune.fuelLitres;
    this.tune = tuneFor(this.s.loadout);
    this.s.fuel = Math.min(1, litres / this.tune.fuelLitres);
    return true;
  }

  /** Buys when needed, then equips. */
  paint(id: PaintId): boolean {
    const p = PAINTS.find((x) => x.id === id)!;
    if (!this.s.ownedPaints.includes(id)) {
      if (p.cost > this.s.money) return false;
      this.s.money -= p.cost;
      this.s.ownedPaints.push(id);
    }
    this.s.loadout = { ...this.s.loadout, paint: id };
    return true;
  }

  horn(id: HornType): boolean {
    const h = HORNS.find((x) => x.id === id)!;
    if (!this.s.ownedHorns.includes(id)) {
      if (h.cost > this.s.money) return false;
      this.s.money -= h.cost;
      this.s.ownedHorns.push(id);
    }
    this.s.loadout = { ...this.s.loadout, horn: id };
    return true;
  }

  /** Buys when needed and puts it on; pressed again, it comes off. */
  accessory(id: AccessoryId): boolean {
    const worn = this.s.loadout.accessories;
    if (!this.s.ownedAccessories.includes(id)) {
      const { cost } = ACCESSORIES.find((x) => x.id === id)!;
      if (cost > this.s.money) return false;
      this.s.money -= cost;
      this.s.ownedAccessories.push(id);
    }
    this.s.loadout = { ...this.s.loadout, accessories: worn.includes(id) ? worn.filter((x) => x !== id) : [...worn, id] };
    return true;
  }

  get repairCost() {
    return Math.ceil((1 - this.s.health) * (45 + this.s.level * 6));
  }

  preview(id: UpgradeId): VehicleStats {
    const max = UPGRADES.find((u) => u.id === id)!.tiers.length - 1;
    return statsFor({ ...this.s.loadout, [id]: Math.min(max, this.tier(id) + 1) });
  }
  get stats() {
    return statsFor(this.s.loadout);
  }
}
