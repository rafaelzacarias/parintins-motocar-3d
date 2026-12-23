import { describe, expect, it } from 'vitest';
import { type Mood, Pacer } from '../src/core/pace';

let clock = 0;
/** Pictures per second on a screen of `hz`, where every picture keeps the phone busy for `work` ms. */
function watch(p: Pacer, hz: number, mood: Mood, work = 0) {
  const period = 1000 / hz, SECONDS = 10;
  const start = clock;
  let drawn = 0, busy = 0;
  for (let i = 0; i < hz * (SECONDS + 2); i++) {
    // Real timestamps wobble a little.
    const now = (clock = start + i * period) + (i % 3) * 0.2;
    if (now < busy) continue;
    if (!p.due(now, mood)) continue;
    busy = now + work;
    if (now - start > 2000) drawn++;
  }
  return Math.round(drawn / SECONDS);
}
const phone = (o: Partial<Pacer> = {}) => Object.assign(new Pacer(true), o);

describe('pictures per second', () => {
  it('on a phone: full pace only while driving, none once the game is frozen', () => {
    for (const hz of [60, 120]) {
      expect(watch(phone(), hz, 'action')).toBe(60);
      expect(watch(phone(), hz, 'calm')).toBe(30);
      expect(watch(phone(), hz, 'still')).toBe(0);
    }
  });

  it('divide the rate of the screen evenly', () => {
    expect(watch(phone(), 90, 'action')).toBe(45);
    expect(watch(phone(), 144, 'action')).toBe(48);
    for (const hz of [90, 144]) expect(watch(phone(), hz, 'calm')).toBeGreaterThanOrEqual(28);
    // A phone that saves energy by itself may slow its screen down to 30.
    expect(watch(phone(), 30, 'action')).toBe(30);
  });

  it('do not drop further when a picture takes longer than one refresh', () => {
    expect(watch(phone(), 120, 'action', 12)).toBe(60);
    expect(watch(phone(), 60, 'calm', 25)).toBe(30);
  });

  it('blame slow pictures on the pictures and slow screens on the screen', () => {
    // Otherwise the engine would think all is well and never lower the resolution.
    for (const work of [18, 30, 50, 70]) {
      const p = phone();
      watch(p, 60, 'action', work);
      expect(p.interval('action')).toBeCloseTo(1000 / 60, 0);
    }
    // Low-power mode on an iPhone: 30 refreshes a second, whatever the game does. And back.
    const p = phone();
    watch(p, 30, 'action', 5);
    expect(p.interval('action')).toBeCloseTo(1000 / 30, 0);
    expect(watch(p, 60, 'action')).toBe(60);
  });

  it('halve for the saver, a low battery or a phone that cannot keep up', () => {
    for (const o of [{ saver: 'on' }, { low: true }, { strained: true }] as const) expect(watch(phone(o), 60, 'action')).toBe(30);
  });

  it('are left alone on a computer, and wherever the saver is off', () => {
    for (const p of [new Pacer(false), phone({ saver: 'off', low: true })]) for (const m of ['action', 'calm', 'still'] as const) expect(watch(p, 144, m)).toBe(144);
    const laptop = new Pacer(false);
    laptop.saver = 'on';
    expect(watch(laptop, 60, 'action')).toBe(30);
  });
});

it('a battery running low turns the saver on until it is plugged in', async () => {
  const battery = Object.assign(new EventTarget(), { charging: false, level: 0.9 });
  const p = new Pacer(true);
  p.watchBattery({ getBattery: () => Promise.resolve(battery) } as never);
  await Promise.resolve();
  const tell = (e: string, o: object) => {
    Object.assign(battery, o);
    battery.dispatchEvent(new Event(e));
    return p.interval('action') > 20;
  };
  expect([p.low, tell('levelchange', { level: 0.2 }), tell('chargingchange', { charging: true })]).toEqual([false, true, false]);
});
