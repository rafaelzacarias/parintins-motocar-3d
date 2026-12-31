import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Input } from '../src/core/input';
import { type CamMode, CameraRig } from '../src/game/camera';
import type { Physics } from '../src/physics/physics';
import type { TouchPad } from '../src/ui/contracts';
import { Thumbs, type Control } from '../src/ui/thumbs';
import type { MotocarSim } from '../src/vehicle/sim';

const blank = (): TouchPad => ({ active: true, steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false, horn: false, cruise: false, looking: false, lookX: 0, lookY: 0, action: false, phone: false, pause: false, camera: false });

describe('thumbs on the glass', () => {
  // The right-hand cluster of a phone held sideways, in pixels.
  const AT = { steer: { x: 114, y: 326, r: 69 }, throttle: { x: 786, y: 332, r: 44 }, brake: { x: 698, y: 343, r: 34 }, handbrake: { x: 714, y: 271, r: 30 }, boost: { x: 651, y: 288, r: 30 }, horn: { x: 633, y: 352, r: 25 }, travel: 60 };
  /** Where the motocar shows between the two hands. */
  const MOTOCAR = { x: 426, y: 250, r: 70 };
  let pad: TouchPad, thumbs: Thumbs;
  const hand = new Map<number, { x: number; y: number; on: Control | null }>();
  const sync = (lifted = false) => thumbs.sync([...hand].map(([id, f]) => ({ id, ...f })), lifted);
  /** Puts or moves a finger, `dx`, `dy` pixels from the middle of a control. */
  const put = (id: number, on: Exclude<Control, 'action' | 'look'>, dx = 0, dy = 0) => {
    hand.set(id, { x: AT[on].x + dx, y: AT[on].y + dy, on: hand.get(id)?.on ?? on });
    sync();
  };
  const lift = (...ids: number[]) => { for (const id of ids) hand.delete(id); sync(true); };
  const pedals = () => [pad.throttle, pad.brake];

  beforeEach(() => {
    hand.clear();
    pad = blank();
    thumbs = new Thumbs(pad, () => AT, (x, y) => Math.hypot(x - MOTOCAR.x, y - MOTOCAR.y) < MOTOCAR.r);
  });

  it.each([true, false])('leave the camera alone when they come in from the side of the screen (driving: %s)', (driving) => {
    pad.active = driving;
    thumbs = new Thumbs(pad, () => AT, () => true, () => 844);
    const drag = (x: number) => {
      hand.set(1, { x, y: 200, on: 'look' });
      sync();
      hand.set(1, { x: x + 60, y: 200, on: 'look' });
      sync();
      const { lookX } = pad;
      lift(1);
      pad.lookX = 0;
      return lookX;
    };
    expect([5, 23, 821, 840].map(drag)).toEqual([0, 0, 0, 0]);
    expect([25, 400, 819].map(drag)).toEqual([60, 60, 60]);
  });

  it('press the pedal a quick swipe ends on, not the one it left', () => {
    put(1, 'brake');
    put(1, 'throttle', 38);
    expect(pedals()).toEqual([1, 0]);
    put(1, 'brake', -28);
    expect(pedals()).toEqual([0, 1]);
    // Brushing the rim of the drift button is not leaving the brake.
    put(1, 'handbrake', 0, 26);
    expect([...pedals(), pad.handbrake]).toEqual([0, 1, false]);
    lift(1);
    expect(pedals()).toEqual([0, 0]);
  });

  it('let go when the phone forgets to say that they lifted', () => {
    put(1, 'steer', -50);
    put(2, 'brake');
    hand.delete(2);
    put(1, 'steer', -52);
    expect(pedals()).toEqual([0, 0]);
    expect(pad.steer).toBeGreaterThan(0.5);
  });

  it('give the last word to the pedal pressed last', () => {
    put(1, 'brake');
    put(2, 'throttle');
    expect(pedals()).toEqual([1, 0]);
    lift(2);
    expect(pedals()).toEqual([0, 1]);
  });

  it('keep a pedal two of them share, but not for one that never stirs again', () => {
    for (const alive of [true, false]) {
      put(1, 'throttle');
      put(2, 'throttle', 20);
      if (alive) put(1, 'throttle', 0.4);
      lift(2);
      expect(pedals()).toEqual([alive ? 1 : 0, 0]);
      lift(1);
    }
  });

  it.each([
    ['pushed up and let go', 4, -40, true],
    ['far past the padlock, in an arc', -50, -90, true],
    ['not far enough', 0, -30, false],
    ['on the way to the drift button', -50, -42, false],
  ])('lock the gas: %s', (_, dx, dy, locked) => {
    put(1, 'throttle');
    put(2, 'steer');
    put(1, 'throttle', dx, dy);
    expect([pad.throttle, pad.cruise]).toEqual([1, false]);
    // Both hands at once: that is what it is for.
    lift(2, 1);
    expect([pad.throttle, pad.cruise]).toEqual([0, locked]);
  });

  it('do not lock the gas when the phone takes them away, or when they come back down', () => {
    put(1, 'throttle');
    put(1, 'throttle', 0, -50);
    hand.clear();
    sync();
    expect(pad.cruise).toBe(false);
    put(2, 'throttle');
    put(2, 'throttle', 0, -50);
    put(2, 'throttle', 0, -10);
    lift(2);
    expect(pad.cruise).toBe(false);
  });

  it('free the gas with one touch on gas, padlock or brake, and on nothing else', () => {
    for (const [on, dy, frees] of [['throttle', 0, true], ['throttle', -60, true], ['brake', 0, true], ['handbrake', 0, false], ['boost', 0, false], ['horn', 0, false], ['steer', 0, false]] as const) {
      pad.cruise = true;
      put(1, on, 0, dy);
      lift(1);
      expect([on, pad.cruise, ...pedals()]).toEqual([on, !frees, 0, 0]);
    }
    // The same padlock locks it with a tap.
    pad.cruise = false;
    put(1, 'throttle', 0, -60);
    lift(1);
    expect(pad.cruise).toBe(true);
  });

  const drag = (x: number, y: number) => { hand.set(3, { x, y, on: 'look' }); sync(); };

  it('turn the camera by the motocar while the other hand drives', () => {
    const seen = () => { const v = [pad.lookX, pad.lookY]; pad.lookX = pad.lookY = 0; return v; };
    put(1, 'throttle');
    drag(MOTOCAR.x, MOTOCAR.y);
    // The jitter of a resting finger.
    drag(MOTOCAR.x + 4, MOTOCAR.y + 3);
    expect([pad.looking, ...seen()]).toEqual([true, 0, 0]);
    drag(MOTOCAR.x + 20, MOTOCAR.y + 3);
    drag(MOTOCAR.x + 50, MOTOCAR.y - 7);
    expect(seen()).toEqual([46, -10]);
    // Over a pedal it still turns the camera and presses nothing.
    drag(AT.brake.x, AT.brake.y);
    expect(pedals()).toEqual([1, 0]);
    lift(3);
    expect([pad.looking, ...pedals()]).toEqual([false, 1, 0]);
  });

  it('leave the camera alone when they miss the handlebar, even if they slide over the motocar', () => {
    put(1, 'throttle');
    drag(AT.steer.x + 90, AT.steer.y - 60);
    drag(MOTOCAR.x, MOTOCAR.y);
    drag(MOTOCAR.x + 50, MOTOCAR.y);
    expect([pad.looking, pad.lookX, pad.lookY, ...pedals()]).toEqual([false, 0, 0, 1, 0]);
  });

  it('turn the camera where there is nothing to drive, as in photo mode', () => {
    pad.active = false;
    hand.set(1, { x: 100, y: 100, on: 'look' });
    sync();
    hand.set(1, { x: 160, y: 100, on: 'look' });
    sync();
    expect([pad.lookX, pad.looking, pad.throttle]).toEqual([60, true, 0]);
    thumbs.release();
    expect([pad.lookX, pad.looking]).toEqual([0, false]);
  });

  it('hold nothing after a menu, even if they never left the glass', () => {
    put(1, 'throttle');
    pad.cruise = true;
    pad.active = false;
    thumbs.release();
    pad.active = true;
    put(1, 'throttle', 2);
    expect([...pedals(), pad.cruise]).toEqual([0, 0, false]);
  });
});

describe('keyboard and gamepad', () => {
  const on: Record<string, (e: object) => void> = {};
  let pad: TouchPad, input: Input;
  const press = (code: string, o = {}) => on.keydown({ code, preventDefault() {}, ...o });
  const lift = (code: string, o = {}) => on.keyup({ code, ...o });
  const drive = () => { input.update(1 / 60); return [input.drive.throttle, input.drive.brake]; };

  beforeEach(() => {
    vi.stubGlobal('addEventListener', (type: string, fn: (e: object) => void) => { on[type] = fn; });
    pad = { ...blank(), active: false };
    input = new Input({ addEventListener() {} } as unknown as HTMLElement, pad);
    // As the game does while driving.
    input.onAction = (a) => { if (a === 'cruise') input.cruise = !input.cruise; };
  });
  afterEach(() => vi.unstubAllGlobals());

  it('gives the last word to the pedal pressed last, also over a key that got stuck', () => {
    press('KeyS');
    press('KeyW');
    expect(drive()).toEqual([1, 0]);
    press('ArrowDown');
    expect(drive()).toEqual([0, 1]);
  });

  it('locks the gas until gas or brake is touched, however briefly', () => {
    for (const code of ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown']) {
      press('KeyQ');
      lift('KeyQ');
      expect(drive()).toEqual([1, 0]);
      press(code);
      lift(code);
      expect(drive()).toEqual([0, 0]);
    }
  });

  it('frees the gas when a menu opens or the window loses the driver', () => {
    press('KeyQ');
    input.menu = true;
    drive();
    input.menu = false;
    expect(drive()).toEqual([0, 0]);
    press('KeyQ');
    on.blur({});
    expect(drive()).toEqual([0, 0]);
  });

  it('locks the gas on a gamepad until a trigger is pulled again', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    const set = (i: number, value: number) => { buttons[i] = { pressed: value > 0, value }; return drive(); };
    vi.stubGlobal('navigator', { getGamepads: () => [{ connected: true, buttons, axes: [0, 0, 0, 0] }] });
    const RT = 7, LT = 6, RIGHT = 15;
    set(RT, 1);
    set(RIGHT, 1);
    set(RIGHT, 0);
    expect(set(RT, 0)).toEqual([1, 0]);
    expect(set(RT, 0.5)).toEqual([0.5, 0]);
    set(RT, 0);
    set(RIGHT, 1);
    expect(set(RIGHT, 0)).toEqual([1, 0]);
    expect(set(LT, 0.4)).toEqual([0, 0.4]);
    expect(set(LT, 0)).toEqual([0, 0]);
  });

  it('passes the drag of a finger on once, upside down when asked to', () => {
    Object.assign(pad, { looking: true, lookX: 50, lookY: 20 });
    drive();
    expect([input.looking, pad.lookX, pad.lookY]).toEqual([true, 0, 0]);
    const [x, y] = [input.lookX, input.lookY];
    expect(Math.min(x, y)).toBeGreaterThan(0);
    drive();
    expect([input.lookX, input.lookY]).toEqual([0, 0]);
    input.invertY = true;
    Object.assign(pad, { lookX: 50, lookY: 20 });
    drive();
    expect([input.lookX, input.lookY]).toEqual([x, -y]);
  });

  it('in photo mode still hears the key that leaves it, and turns the view with the right stick', () => {
    const heard: unknown[] = [];
    input.onAction = (a, inMenu) => heard.push([a, inMenu]);
    vi.stubGlobal('navigator', { getGamepads: () => [{ connected: true, buttons: [], axes: [0, 0, 1, 0] }] });
    input.menu = true;
    for (const code of ['KeyF', 'KeyC', 'KeyE', 'KeyR']) press(code);
    expect(heard).toEqual([['photo', true]]);
    drive();
    expect(input.lookX).toBe(0);
    input.framing = true;
    drive();
    expect(input.lookX).toBeGreaterThan(0);
  });

  it('forgets the keys whose release the system swallows', () => {
    press('KeyS');
    lift('MetaLeft', { key: 'Meta' });
    expect(drive()).toEqual([0, 0]);
    press('ShiftLeft', { shiftKey: true });
    press('ShiftRight', { shiftKey: true });
    lift('ShiftRight', { shiftKey: false });
    drive();
    expect(input.drive.boost).toBe(false);
  });
});

describe('looking around', () => {
  const setup = (mode: CamMode, heading = 0, pos = new THREE.Vector3()) => {
    const cam = new THREE.PerspectiveCamera(), rig = new CameraRig(cam, { sweep: () => Infinity } as unknown as Physics);
    const quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
    const sim = { pos, vel: new THREE.Vector3(0, 0, 10).applyQuaternion(quat), speed: 10, heading, pose: { steer: 0, airborne: false } } as unknown as MotocarSim;
    rig.mode = mode;
    rig.snap(sim);
    return { cam, rig, pos, quat, sim };
  };

  it.each(['chase', 'far', 'hood'] as const)('holds the view as long as the finger does, then returns to the road: %s', (mode) => {
    const { cam, rig, pos, quat, sim } = setup(mode), dir = new THREE.Vector3();
    const run = (seconds: number, held: boolean, lookX = 0) => {
      for (let t = 0; t < seconds; t += 1 / 60) rig.update(1 / 60, pos, quat, sim, lookX, 0, false, held);
      cam.getWorldDirection(dir);
      return Math.abs(Math.atan2(dir.x, dir.z));
    };
    expect(run(1, false)).toBeLessThan(0.05);
    // Almost all the way round.
    const turned = run(0.5, true, 0.1);
    expect(turned).toBeGreaterThan(1.8);
    expect(run(4, true)).toBeCloseTo(turned, 1);
    expect(run(5, false)).toBeLessThan(0.05);
  });

  it.each(['chase', 'far', 'hood'] as const)('swings around in reverse and back without cutting: %s', (mode) => {
    const { cam, rig, pos, quat, sim } = setup(mode, 0, new THREE.Vector3(0, 8, 300));
    const tick = (manual = false) => {
      rig.update(1 / 60, pos, quat, sim, 0, 0, manual);
      return cam.getWorldDirection(new THREE.Vector3());
    };
    sim.pose.brake = 1;
    for (let i = 0; i < 60; i++) tick();
    expect(tick().z).toBeGreaterThan(0.9);
    for (const [reverse, manual, degrees] of [[true, false, 100], [true, true, 180], [true, false, 100], [false, false, 0]] as const) {
      sim.speed = sim.vel.z = reverse ? -3 : 3;
      sim.pose.reverse = reverse;
      let turn = 0;
      for (let i = 0; i < 60; i++) {
        const before = cam.quaternion.clone();
        tick(manual);
        turn = Math.max(turn, before.angleTo(cam.quaternion));
        if (mode !== 'hood') expect(Math.hypot(cam.position.x - pos.x, cam.position.z - pos.z)).toBeGreaterThan(4);
      }
      expect(turn).toBeLessThan(0.2);
      const dir = tick(manual);
      expect(THREE.MathUtils.radToDeg(Math.atan2(Math.abs(dir.x), dir.z))).toBeCloseTo(degrees, 0);
    }
  });

  it('needs no motocar to hold on to once a parked driver looks past the handlebar', () => {
    for (const mode of ['chase', 'far', 'hood'] as const) for (const speed of [0, 10]) for (const [lookX, lookY] of [[1, 0], [-1, 0], [0, -0.3]]) {
      const { rig, pos, quat, sim } = setup(mode);
      sim.speed = speed;
      rig.update(1 / 60, pos, quat, sim, 0, 0, false);
      expect(rig.away).toBe(false);
      rig.update(1 / 60, pos, quat, sim, lookX, lookY, false, true);
      // From behind the motocar stays in the picture whichever way the camera swings, and on the move the view returns by itself.
      expect([mode, speed, rig.away]).toEqual([mode, speed, mode === 'hood' && speed === 0]);
    }
  });

  // Metres from between its axles: to the left, up, ahead.
  const BACK = { plate: [0, 0.5, -1.7], corner: [0.65, 0.9, -1.6], wheel: [-0.62, 0.3, -1.2], helmet: [0, 1.6, 0.25] }, FRONT = { grip: [0.42, 1.08, 0.65], tank: [0, 0.95, 0.5] };
  const ROAD = { left: [2.5, 0, 0], right: [-2.5, 0, 0], ahead: [0, 0, 30], sky: [0, 9, 30] };

  it.each([
    ['chase', BACK], ['far', BACK], ['hood', FRONT],
  ] as const)('finds the motocar where it is drawn, and nowhere else: %s', (mode, parts) => {
    const { cam, rig, pos, quat, sim } = setup(mode, 2.1, new THREE.Vector3(40, 20, -15));
    // A phone held upright, then sideways.
    for (const aspect of [0.6, 2.17]) {
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
      for (let t = 0; t < 2; t += 1 / 60) rig.update(1 / 60, pos, quat, sim, 0, 0, false);
      cam.updateMatrixWorld();
      const shows = (p: readonly number[], r = 0, load = 0) => {
        const v = new THREE.Vector3(...p).applyQuaternion(quat).add(pos).project(cam);
        return rig.shows(v.x, v.y, r, load);
      };
      for (const [name, p] of Object.entries(parts)) expect([aspect, name, shows(p)]).toEqual([aspect, name, true]);
      // From the saddle a roof overhead must not turn the whole view into motocar.
      const roof = mode === 'hood' ? 1.75 : 0;
      for (const [name, p] of Object.entries(ROAD)) expect([aspect, name, shows(p, 0.1, roof)]).toEqual([aspect, name, false]);
      if (mode === 'hood') continue;
      // A fridge is part of it as long as it rides in the bed.
      expect([shows([0.5, 2.1, -1]), shows([0.5, 2.1, -1], 0, 1.6)]).toEqual([false, true]);
      // A fingertip may stick out a little.
      expect([shows([1.05, 0.6, -1.7]), shows([1.05, 0.6, -1.7], 0.15)]).toEqual([false, true]);
    }
  });
});
