/**
 * Decides when a new picture is worth drawing. A phone pays for every frame in battery and heat, so it draws at full pace
 * only while the motocar moves, at half pace while little happens, and not at all once a menu has frozen the game.
 */

/** auto: saves on phones, and saves harder when the battery runs low. on: half pace everywhere. off: as fast as the screen. */
export type Saver = 'auto' | 'on' | 'off';

/** still: the game is frozen; calm: menus, dialogue, standing around; action: driving. */
export type Mood = 'still' | 'calm' | 'action';

/** Frames per second. */
const FULL = 60;
const HALF = 30;
/** Battery level below which `auto` goes to half pace. */
const LOW_BATTERY = 0.25;
/** Refreshes watched before judging the rhythm of the screen, and how many of them must have been idle to call it slower. */
const WATCH = 24;
const RESTS = 9;
/** Idle refreshes slipped in at a time when every picture is late, and milliseconds before asking again. */
const PROBE = 3;
const TRUST = 60_000;

/** The gap a quarter of them stay below: late refreshes stretch gaps, nothing shortens them. */
const short = (gaps: number[]) => gaps.sort((a, b) => a - b)[gaps.length >> 2];

export const isPhone = (nav: Navigator = navigator) => /android|iphone|ipad|mobile/i.test(nav.userAgent) || (nav.maxTouchPoints > 2 && /mac/i.test(nav.platform));
/** An iPad counts too: it passes itself off as a Mac. */
export const isIphone = (nav: Navigator = navigator) => isPhone(nav) && /iphone|ipad|mac os/i.test(nav.userAgent);

interface Battery extends EventTarget {
  charging: boolean;
  level: number;
}

export class Pacer {
  saver: Saver = 'auto';
  /** Unplugged and running low. */
  low = false;
  /** Not even the lowest resolution holds the full pace: an even half pace looks better than a stutter, and runs cooler. */
  strained = false;
  /** Milliseconds between two refreshes of the screen. */
  private period = 1000 / 60;
  private gaps: number[] = [];
  /** Gaps after a refresh that drew nothing. */
  private rests: number[] = [];
  private idle = false;
  private skip = 0;
  private trusted = -Infinity;
  private tick = -Infinity;
  private drawn = -Infinity;

  constructor(readonly phone: boolean) {}

  /** Chrome on Android tells how the battery is doing; elsewhere nothing happens. */
  watchBattery(nav = navigator as Navigator & { getBattery?(): Promise<Battery> }) {
    nav.getBattery?.().then((b) => {
      const read = () => (this.low = !b.charging && b.level <= LOW_BATTERY);
      read();
      for (const e of ['levelchange', 'chargingchange']) b.addEventListener(e, read);
    }).catch(() => undefined);
  }

  /** Milliseconds from one picture to the next: 0 for every refresh, Infinity for none until something changes. */
  interval(mood: Mood): number {
    if (this.saver === 'off' || (this.saver === 'auto' && !this.phone)) return 0;
    if (mood === 'still') return Infinity;
    const fps = mood === 'action' && this.saver === 'auto' && !this.low && !this.strained ? FULL : HALF;
    // Pictures shown for an equal number of refreshes look smoother than a rate the screen cannot divide: 45 on a 90 Hz screen.
    return Math.max(1, Math.ceil(1000 / fps / this.period - 0.25)) * this.period;
  }

  /** Call once per refresh with its timestamp. True when it is time for a new picture. */
  due(now: number, mood: Mood): boolean {
    const wait = this.interval(mood);
    if (wait === Infinity) {
      // Asleep: the gap until the next call says nothing about the screen.
      this.tick = -Infinity;
      return false;
    }
    this.watch(now, now - this.tick, wait > 0);
    this.tick = now;
    // Half a refresh of slack: timestamps wobble, and a late frame must not cost the next one too.
    const due = !this.skip && now - this.drawn >= wait - this.period / 2;
    if (this.skip) this.skip--;
    this.idle = !due;
    if (due) this.drawn = now;
    return due;
  }

  /**
   * Learns the rhythm of the screen. Short gaps prove a fast one, but long gaps prove nothing: the pictures may be what is
   * slow, and taking that for the screen would stop the engine from lowering the resolution. Only idle refreshes tell.
   */
  private watch(now: number, gap: number, planned: boolean) {
    if (gap < 2 || gap > 100) return;
    if (this.idle && this.rests.push(gap) === RESTS) {
      this.period = short(this.rests);
      this.rests.length = 0;
      this.trusted = now + TRUST;
    }
    if (this.gaps.push(gap) < WATCH) return;
    const beat = short(this.gaps);
    this.gaps.length = 0;
    if (beat < this.period) this.period = beat;
    else if (planned && beat > this.period * 1.5 && now > this.trusted) this.skip = PROBE;
  }
}
