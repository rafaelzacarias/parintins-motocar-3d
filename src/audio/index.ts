/**
 * Synthesised sound and score, plus the motocar's recorded instrumental station.
 *
 *   const audio = createAudio();            // safe before any user gesture; sounds start baking in a worker
 *   addEventListener('pointerdown', () => audio.unlock());
 *   // every frame: audio.listener(...), audio.engine(...), audio.tires(...), audio.ambience(...), audio.music(track, intensity)
 */
import type * as THREE from 'three';
import type { AmbienceMix, AudioSystem, HornType, MusicTrack, SfxName, Surface } from '../core/contracts';
import { smoothstep } from '../core/math';
import { Ambience } from './ambience';
import { Bank } from './bank';
import { LOOPS } from './loops';
import { OneShots } from './oneshots';
import { type BarClock, MusicPlayer, tuneOf } from './player';
import type { LoadSong } from './radio';
import { LoopVoice, Rig } from './rig';
import { SFX } from './sfx';
import { EngineVoice, HornVoice, TyreVoice, type EngineState } from './vehicle';
import { BIRDS } from './voices';

/** Scheduler period and how far ahead notes are committed, seconds. */
const PERIOD = 0.05;
const AHEAD = 0.4;
const MAX_AHEAD = 2.5;
const REHEARSAL: BarClock = { origin: 0, seconds: 1 };

const sfxIds = (names: SfxName[]) => names.flatMap((n) => Array.from({ length: SFX[n].n }, (_, v) => `sfx:${n}:${v}`));

/** Baking order: what the title screen needs, then the road, then everything else. The other tunes follow later. */
export function bakeOrder(): string[] {
  const first: SfxName[] = ['uiMove', 'uiSelect', 'uiBack', 'uiDeny', 'cash', 'buy'];
  // The long stereo rehearsals are requested on approach, not both at boot.
  const loops = Object.keys(LOOPS).filter((id) => !id.startsWith('curral:'));
  const ids = [
    ...sfxIds(first), ...tuneOf('menu').ids, 'horn:bibi', ...loops, ...sfxIds((Object.keys(SFX) as SfxName[]).filter((n) => !first.includes(n))),
    'horn:boi', 'horn:toada', ...Array.from({ length: BIRDS }, (_, i) => `bird:${i}`), 'macaw:0', 'macaw:1', 'frog:0', 'frog:1', 'frog:2',
  ];
  return [...new Set(ids)];
}

/** Everything that makes sound, on any context. The bench drives this directly through an OfflineAudioContext. */
export class SoundStage {
  readonly rig: Rig;
  readonly shots: OneShots;
  readonly engine: EngineVoice;
  readonly tyres: TyreVoice;
  readonly horn: HornVoice;
  readonly ambience: Ambience;
  readonly music: MusicPlayer;
  private jingle: LoopVoice;
  private truck = false;
  private danceClock?: BarClock;
  private joinBeat = 0;
  private shift = 0;

  constructor(ctx: BaseAudioContext, bank: Bank, loadSong?: LoadSong) {
    this.rig = new Rig(ctx, bank);
    this.shots = new OneShots(this.rig);
    this.engine = new EngineVoice(this.rig);
    this.tyres = new TyreVoice(this.rig);
    this.horn = new HornVoice(this.rig);
    this.ambience = new Ambience(this.rig, this.shots);
    this.music = new MusicPlayer(this.rig, loadSong);
    this.jingle = new LoopVoice(this.rig, 'jingle', this.rig.world);
  }

  gasTruck(on: boolean) {
    this.truck = on;
  }

  get musicBeat() {
    const { origin, seconds } = this.danceClock ?? REHEARSAL;
    const beat = 2 * (this.rig.ctx.currentTime - origin) / seconds;
    // Keep the same foot in motion across a track change, settling onto the nearest pulse in one beat.
    return beat + this.shift + (Math.round(this.shift) - this.shift) * smoothstep(0, 1, beat - this.joinBeat);
  }

  tick(ahead = AHEAD) {
    this.rig.tick();
    this.jingle.set(this.truck ? 0.3 : 0, 1, 0.12);
    this.horn.tick();
    this.engine.tick();
    this.tyres.tick();
    this.music.pump(ahead);
    this.ambience.tick(this.music.clock);
    const clock = this.music.clock ?? this.ambience.rehearsalClock ?? REHEARSAL;
    if (clock !== this.danceClock) {
      const before = this.musicBeat;
      this.joinBeat = 2 * (this.rig.ctx.currentTime - clock.origin) / clock.seconds;
      this.shift = this.danceClock ? before - this.joinBeat : 0;
      this.danceClock = clock;
    }
    this.rig.duckFloor(this.jingle.audible ? 0.36 : 1 - 0.6 * this.ambience.bandLevel);
  }
}

type ContextCtor = new (o?: AudioContextOptions) => AudioContext;

class GameAudio implements AudioSystem {
  private make: ContextCtor;
  private bank: Bank;
  private ctx: AudioContext | null = null;
  private stage: SoundStage | null = null;
  private vol = { master: 1, music: 1, sfx: 1 };
  private track: MusicTrack = 'none';
  private intensity: number | undefined;
  private speakers = 0;
  private paused = false;
  private truck = false;

  constructor(make: ContextCtor) {
    this.make = make;
    this.bank = new Bank();
    this.bank.request(bakeOrder());
    // Writing out a tune takes a few milliseconds of main thread, so they go one at a time.
    const later = ['river', 'city', 'garage', 'race', 'festival'] as const;
    const prepare = (i: number) => {
      if (i >= later.length) return;
      this.bank.request(tuneOf(later[i]).ids);
      setTimeout(() => prepare(i + 1), 250);
    };
    setTimeout(() => prepare(0), 250);
  }

  async unlock() {
    try {
      if (!this.ctx) this.build();
      const ctx = this.ctx!;
      if (ctx.state !== 'running' && !document.hidden) await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 600))]);
    } catch {
      // No sound hardware or a blocked context: the game simply stays silent.
    }
  }

  private build() {
    const ctx = new this.make({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const stage = new SoundStage(ctx, this.bank, async (url) => {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`Radio: ${response.status}`);
      return ctx.decodeAudioData(await response.arrayBuffer());
    });
    stage.rig.volumes(this.vol.master, this.vol.music, this.vol.sfx);
    stage.rig.pause(this.paused);
    stage.gasTruck(this.truck);
    if (this.intensity !== undefined || this.track !== 'none') stage.music.set(this.track, this.intensity, this.speakers);
    void stage.engine.start();
    this.stage = stage;
    // iOS only opens the output once a source has started inside the gesture.
    const blip = ctx.createBufferSource();
    blip.buffer = ctx.createBuffer(1, 1, 22050);
    blip.connect(ctx.destination);
    blip.start();
    // A main thread that stalls (shader compilation, slow machines) earns a longer look-ahead, so the band keeps playing.
    let ahead = AHEAD, last = performance.now(), warned = false;
    setInterval(() => {
      const now = performance.now(), gap = (now - last) / 1000;
      last = now;
      ahead = Math.min(MAX_AHEAD, Math.max(AHEAD, gap * 2.5, ahead * 0.985));
      try {
        if (ctx.state === 'running') stage.tick(ahead);
      } catch (error) {
        if (!warned) console.warn('Audio scheduler missed a tick', error);
        warned = true;
      }
    }, PERIOD * 1000);
    document.addEventListener('visibilitychange', () => {
      void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => undefined);
    });
  }

  setVolumes(v: { master: number; music: number; sfx: number }) {
    this.vol = { ...v };
    try {
      this.stage?.rig.volumes(v.master, v.music, v.sfx);
    } catch { /* keep the previous levels */ }
  }

  setPaused(p: boolean) {
    this.paused = p;
    try {
      this.stage?.rig.pause(p);
    } catch { /* stays as it was */ }
  }

  listener(pos: THREE.Vector3, forward: THREE.Vector3) {
    if (!this.stage || !Number.isFinite(pos.x + pos.y + pos.z + forward.x + forward.y + forward.z)) return;
    try {
      this.stage.rig.listener(pos.x, pos.y, pos.z, forward.x, forward.y, forward.z);
    } catch { /* skip the frame */ }
  }

  engine(s: EngineState | null) {
    try {
      this.stage?.engine.set(s);
    } catch { /* skip the frame */ }
  }

  tires(slip: number, surface: Surface, speed: number, wet?: number, contact?: boolean) {
    try {
      this.stage?.tyres.set(slip, surface, speed, wet, contact);
    } catch { /* skip the frame */ }
  }

  horn(on: boolean, type: HornType) {
    try {
      this.stage?.horn.set(on, type);
    } catch { /* no horn */ }
  }

  play(name: SfxName, opts?: { pos?: THREE.Vector3; gain?: number; rate?: number }) {
    try {
      this.stage?.shots.play(name, opts?.pos, opts?.gain, opts?.rate);
    } catch { /* one lost effect */ }
  }

  get nowPlaying() {
    if (!this.vol.music || !this.vol.master || this.ctx?.state !== 'running') return null;
    return this.stage?.music.nowPlaying ?? null;
  }

  get musicBeat() {
    return this.ctx?.state === 'running' ? this.stage?.musicBeat : undefined;
  }

  music(track: MusicTrack, intensity?: number, speakers = 0) {
    this.track = track;
    this.speakers = speakers;
    if (intensity !== undefined) this.intensity = intensity;
    try {
      this.stage?.music.set(track, intensity, speakers);
    } catch { /* keep playing whatever is on */ }
  }

  gasJingle(on: boolean) {
    this.truck = on;
    this.stage?.gasTruck(on);
  }

  ambience(a: AmbienceMix) {
    try {
      this.stage?.ambience.set(a);
    } catch { /* skip the frame */ }
  }
}

const SILENT: AudioSystem = {
  nowPlaying: null,
  musicBeat: undefined,
  unlock: () => Promise.resolve(), setVolumes() {}, setPaused() {}, listener() {}, engine() {}, tires() {}, horn() {}, play() {}, music() {}, gasJingle() {}, ambience() {},
};

export function createAudio(): AudioSystem {
  const g = globalThis as unknown as { AudioContext?: ContextCtor; webkitAudioContext?: ContextCtor };
  const make = g.AudioContext ?? g.webkitAudioContext;
  if (!make || typeof document === 'undefined') return SILENT;
  try {
    return new GameAudio(make);
  } catch {
    return SILENT;
  }
}
