/** Boundary between game logic and the DOM interface. */
import type { HornType, MarkerSpec, SfxName, SongCredit, Team } from '../core/contracts';
import type { Line } from '../game/data';
import type { DayGoal, Difficulty, JobKind, JobOffer, Keep, LifeStats, SaveData, Settings, UpgradeId, VehicleStats } from '../game/types';
import type { AccessoryId, Loadout, PaintId } from '../vehicle/contracts';
import type { DriverLook } from '../vehicle/look';

export type DialogueVars = Record<string, string> & { team: Team };

export interface Blip {
  x: number;
  z: number;
  icon: MarkerSpec['icon'];
  color: number;
  /** Pulses and sticks to the minimap rim when out of range. */
  major?: boolean;
}

/** Where the player wants to go, as marked on the big map. */
export interface MapPin {
  x: number;
  z: number;
  label: string;
  /** The offer it stands on, which may be gone before the player gets there. */
  job?: string;
}
export const PIN_COLOR = 0x9b5de5;

export interface JobHud {
  kind: JobKind;
  icon: MarkerSpec['icon'];
  title: string;
  client: string;
  timeLeft: number;
  timeTotal: number;
  /** Money you would get right now. */
  pay: number;
  stops: { label: string; done: boolean }[];
  cargo: { total: number; aboard: number; delivered: number; /** 0..1 */ integrity: number } | null;
  /** Passenger mood 0..1 */
  mood: number | null;
  /** How much of what `keep` names is left, 0..1 */
  fresh: number | null;
  keep: Keep;
  race: { place: number; of: number; gate: number; gates: number } | null;
}

/** Snapshot pushed every frame. Treat as read-only; diff before touching the DOM. */
export interface HudState {
  visible: boolean;
  phoneHint?: boolean;
  nowPlaying?: SongCredit | null;
  pedaling?: boolean;
  money: number;
  level: number;
  title: string;
  fame: number;
  fameFrom: number;
  /** Infinity at max level. */
  fameTo: number;
  day: number;
  /** "14:35" */
  clock: string;
  /** 0..1 through the working day. */
  dayProgress: number;
  speed: number;
  /** 0..1 */
  rpm: number;
  fuel: number;
  health: number;
  boost: number;
  boosting: boolean;
  /** The gas is locked. */
  cruise: boolean;
  street: string;
  /** What to do right now, always filled in while driving. `dare`: the detail is a passenger's request, against the clock. */
  objective: { icon: MarkerSpec['icon']; color: number; title: string; detail: string; distance: number | null; dare?: boolean } | null;
  job: JobHud | null;
  /** Contextual button hint; `act` when there is something to press right now, not just advice. */
  prompt: { key: string; text: string; /** 0..1 when held / loading */ progress?: number; act?: boolean } | null;
  /** `timeLeft`: 0..1, until the points are banked. `saved`: they just were, and `points` is the total. */
  combo: { points: number; mult: number; timeLeft: number; label: string; saved?: boolean } | null;
  goals: DayGoal[];
  map: { x: number; z: number; heading: number; blips: Blip[]; route: { x: number; z: number }[] | null; pin?: MapPin | null };
  warning: 'fuel' | 'damage' | 'time' | 'wrongWay' | 'cargo' | null;
  /**
   * Somebody in the street, or in the bed (`aboard`), is talking. `x`, `y`: where their head is, as a share of the screen;
   * outside 0..1 once they are out of the picture. `name` is empty for strangers. `minor` as in toast().
   */
  speech: { id: number; name: string; text: string; color: string; x: number; y: number; aboard: boolean; minor: boolean } | null;
}

export interface JobResult {
  ok: boolean;
  kind: JobKind;
  icon: MarkerSpec['icon'];
  title: string;
  /** 0..5 */
  stars: number;
  lines: { label: string; amount: number }[];
  total: number;
  fame: number;
  comment: string;
}

export interface JobRequest {
  name: string;
  text: string;
  yes: string;
  no: string;
  bonus: number;
}

export interface ShopState {
  money: number;
  level: number;
  loadout: Loadout;
  look: DriverLook;
  ownedPaints: PaintId[];
  ownedHorns: HornType[];
  ownedAccessories: AccessoryId[];
  health: number;
  repairCost: number;
  stats: VehicleStats;
  /** Stats if the given upgrade's next tier were bought, for preview bars. */
  preview(id: UpgradeId): VehicleStats;
  canEndDay: boolean;
}

export interface DaySummary {
  day: number;
  jobs: number;
  avgStars: number;
  earned: number;
  tips: number;
  fuelCost: number;
  repairCost: number;
  upkeep: number;
  goals: DayGoal[];
  net: number;
  money: number;
  bestCombo: number;
  fameGained: number;
  headline: string;
}

/** What there is to go back to, one entry per slot. */
export interface SavedGames {
  slots: readonly (SaveData | null)[];
  /** The one to continue; -1 when there is none. */
  last: number;
}

/** The copy of the game for playing without internet, and the icon on the home screen that opens it. */
export interface Offline {
  /** `no`: this browser cannot keep one. */
  copy: 'no' | 'loading' | 'ready' | 'failed';
  /** 0..1, while loading. */
  progress: number;
  /** A newer version is complete and starts as soon as the game does. */
  update: boolean;
  /** Checking the server is independent of whether the current offline copy is complete. */
  check?: 'checking' | 'downloading' | 'current' | 'failed';
  /** Opened from its icon, not in a browser. */
  app: boolean;
  /** Who puts the icon there: the browser, once asked, or the player, through a menu or in the iPhone's three steps. `done`: it is on its way. */
  install: 'ask' | 'menu' | 'iphone' | 'done' | null;
}

export interface UiCallbacks {
  onNewGame(team: Team, look: DriverLook, slot: number, difficulty: Difficulty): void;
  onContinue(slot: number): void;
  onSisterGame(): void;
  onErase(slot: number): void;
  /** Shows a driver being made up at the mirror; null when it is put away. */
  onTryLook(look: DriverLook | null, team: Team): void;
  /** Keeps what was changed at the workshop's mirror. */
  onLook(look: DriverLook): void;
  onPause(): void;
  onResume(): void;
  onQuit(): void;
  onSettings(s: Settings): void;
  onPhone(open: boolean): void;
  onAcceptJob(id: string): void;
  onAbandonJob(): void;
  /** Marks a destination on the map, or clears it. The map of `HudState` has to be up to date when this returns. */
  onPin(pin: MapPin | null): void;
  onRescue(): void;
  onBuy(id: UpgradeId): void;
  onPaint(id: PaintId): void;
  onHorn(id: HornType): void;
  /** Buys it, puts it on or takes it off. */
  onAccessory(id: AccessoryId): void;
  onRepair(): void;
  onCloseShop(): void;
  onEndDay(): void;
  onPhotoMode(on: boolean): void;
  onRadio(): void;
  /** Takes the picture that is on screen, without the interface. Null when none came out. */
  onSnap(): Promise<Blob | null>;
  onOffline(what: 'retry' | 'install' | 'update' | 'check'): void;
  /** Only the bare title menu is safe to restart, not its save picker or driver editor. */
  onTitleScreen(visible: boolean): void;
  sfx(name: SfxName): void;
  /** Whether a finger at this point of the window, give or take `r` pixels, has hold of the motocar and may turn the camera. */
  grabs(x: number, y: number, r: number): boolean;
}

/** Virtual pad written by the on-screen controls; merged with keyboard and gamepad by src/core/input.ts */
export interface TouchPad {
  active: boolean;
  /** -1 right .. +1 left */
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  boost: boolean;
  horn: boolean;
  /** The gas is locked: full throttle until somebody touches gas or brake. Shared by every device. */
  cruise: boolean;
  /**
   * A finger holds the view, and how many pixels it dragged it since the reader last cleared them. While `active` it has to
   * come down on the motocar for that; otherwise there is nothing to drive and anywhere will do.
   */
  looking: boolean;
  lookX: number;
  lookY: number;
  /** Edge-triggered, cleared by the reader. */
  action: boolean;
  phone: boolean;
  pause: boolean;
  camera: boolean;
}

export interface GameUi {
  readonly touch: TouchPad;
  /** A full-screen or modal surface is open and the simulation should hold. */
  readonly blocking: boolean;
  /** The album hides the whole view: drawing it would only cost battery. */
  readonly covered: boolean;
  loading(progress: number, label: string): void;
  setHud(h: HudState): void;
  /** The title menu; while its list of saved games is open, that is brought up to date instead. */
  showTitle(o: SavedGames): void;
  /** How things stand with playing without internet. Until this is called the title screen does not mention it. */
  setOffline(o: Offline): void;
  /** Whoever is driving appears in every drawing of the motocar. */
  setDriver(look: DriverLook, team: Team): void;
  showPause(stats: LifeStats): void;
  hidePause(): void;
  /** The buttons of photo mode, however it was opened. A pause menu steps aside for them and comes back afterwards. */
  photoMode(on: boolean): void;
  setRadio(on: boolean): void;
  showPhone(o: { offers: JobOffer[]; active: JobHud | null; money: number }): void;
  hidePhone(): void;
  /** A message during a ride. Back, dismissal or a replacement request all mean no. */
  request(o: JobRequest): Promise<boolean>;
  hideRequest(): void;
  showShop(s: ShopState): void;
  hideShop(): void;
  /** Resolves when the player advances past the last line. */
  dialogue(lines: Line[], vars: DialogueVars): Promise<void>;
  /** Cinematic title card; resolves when it has faded. */
  chapter(kicker: string, title: string, sub?: string): Promise<void>;
  /** Non-blocking result card. */
  jobResult(r: JobResult): void;
  levelUp(o: { level: number; title: string; unlocks: string[] }): void;
  summary(s: DaySummary): Promise<void>;
  ending(o: { team: Team; look: DriverLook; stats: LifeStats; days: number }): Promise<void>;
  /** Stunt / combo pop near the vehicle: short, stacked, self-dismissing. The compact layout only keeps the money. */
  pop(text: string, tone?: 'good' | 'great' | 'bad' | 'money' | 'info'): void;
  /** `minor`: the screen already tells it some other way, so the compact layout skips it. */
  toast(text: string, icon?: string, minor?: boolean): void;
  /** A voice without a body (the radio), bottom centre. Pure flavour: the compact layout has no room for it. People use `HudState.speech`. */
  say(name: string, text: string, color?: string): void;
  /** A short, non-blocking Rádio Alvorada update, including on compact displays. */
  bulletin(text: string): void;
  countdown(n: number | 'go'): void;
  /** Full-screen fade to black (1) or back (0). */
  fade(to: 0 | 1, seconds: number): Promise<void>;
  /** Letterbox bars for cinematics; also hides the HUD. */
  cinema(on: boolean): void;
  setSettings(s: Settings): void;
  /** Keyboard / gamepad navigation inside menus. */
  nav(dir: 'up' | 'down' | 'left' | 'right' | 'ok' | 'back'): void;
}
