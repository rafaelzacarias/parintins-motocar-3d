/** Money, fame, upgrades and persistence. */
import type { HornType, Team } from '../core/contracts';
import { STOCK, statsFor, tuneFor, type Tune } from '../vehicle/tune';
import type { AccessoryId, PaintId } from '../vehicle/contracts';
import { ACCESSORIES, HORNS, LEVELS, MAX_LEVEL, PAINTS, UPGRADES } from './data';
import type { LifeStats, SaveData, UpgradeId, VehicleStats } from './types';

const KEY = 'motocar-parintins-save-v1';

export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const freshStats = (): LifeStats => ({ jobs: 0, perfect: 0, earned: 0, distance: 0, bestCombo: 0, bestAir: 0, topSpeed: 0, smashed: 0, gas: 0, pax: 0, playSeconds: 0 });

export function newSave(team: Team): SaveData {
  return {
    v: 1, team, day: 1, money: 40, fame: 0, level: 1, storyDone: 0, loadout: { ...STOCK, team }, ownedPaints: ['ferrugem'], ownedHorns: ['bibi'], ownedAccessories: [],
    fuel: 0.85, health: 1, feathers: [], stats: freshStats(), finished: false, hints: [],
  };
}

export class Progress {
  s: SaveData;
  tune: Tune;

  constructor(private store: Store | null, team: Team = 'garantido') {
    this.s = newSave(team);
    this.tune = tuneFor(this.s.loadout);
  }

  static peek(store: Store | null): SaveData | null {
    try {
      const d = JSON.parse(store?.getItem(KEY) ?? 'null') as SaveData | null;
      return d && d.v === 1 && d.loadout && Number.isFinite(d.money) ? d : null;
    } catch {
      return null;
    }
  }

  start(save: SaveData) {
    // Tolerate saves written by older builds.
    this.s = { ...newSave(save.team), ...save, loadout: { ...STOCK, ...save.loadout, team: save.team }, stats: { ...freshStats(), ...save.stats } };
    this.tune = tuneFor(this.s.loadout);
  }

  save() {
    try {
      this.store?.setItem(KEY, JSON.stringify(this.s));
    } catch {
      // Private browsing or full storage: play on without saving.
    }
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
