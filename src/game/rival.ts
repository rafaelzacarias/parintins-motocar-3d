/** Tonho Trovão drives the same three-wheeled chassis as the player. */
import * as THREE from 'three';
import type { Team } from '../core/contracts';
import { angleDiff, clamp, headingOf } from '../core/math';
import { type Physics, STEP } from '../physics/physics';
import type { Loadout, MotocarModel } from '../vehicle/contracts';
import type { DriverLook } from '../vehicle/look';
import { MotocarSim } from '../vehicle/sim';
import { STOCK, tuneFor } from '../vehicle/tune';
import { type Layout, MEDIAN_W, parkingWidth } from '../world/layout';
import { oppositeTeam, TEAM_INFO } from './data';
import type { Gate } from './jobs';
import type { World } from './ports';
import { Passing } from './passing';

/** Always himself, whatever the player wears. No helmet: it would flatten the quiff. */
const TONHO: DriverLook = { sex: 'm', skin: 'p3', hair: 'curto', dye: 'preto', hat: 'nada', top: 'boi', cloth: 'boi', bottom: 'jeans' };

/** The most he speeds up to catch the player, and slows down to be caught. A clean run has to stay ahead. */
const CATCH_UP = 1.05, WAIT = 0.8;
/** Factor on his pace, by how many metres he leads. */
export const rubberBand = (lead: number, pure = false) => (pure ? 1 : clamp(1 - lead * 0.0042, WAIT, CATCH_UP));

interface Segment {
  x: number; z: number; s: number; length: number;
  dx: number; dz: number; heading: number;
  lane: number; min: number; max: number;
}

export class Rival {
  readonly sim: MotocarSim;
  readonly model: MotocarModel;
  readonly team: Team;
  readonly mapColor: number;
  readonly total: number;
  gate = 1;
  finished = false;
  started = false;
  honking = false;
  private path: Segment[] = [];
  private gateS = [0];
  private s = 0;
  private stun = 0;
  private reverse = 0;
  private stuck = 0;
  private hornCd = 0;
  private passing: Passing;
  private pace: number;

  constructor(physics: Physics, layout: Layout, private gates: Gate[], make: World['makeMotocar'], team: Team, level: number, losses: number, private parent: THREE.Object3D, pace = 1, private pure = false) {
    this.pace = (0.77 + Math.min(level, 8) * 0.008) * Math.max(0.72, pace - losses * 0.07);
    this.team = oppositeTeam(team);
    this.mapColor = parseInt(TEAM_INFO[this.team].color.slice(1), 16);
    const t = clamp(Math.floor(level / 2), 1, 3);
    const loadout: Loadout = { ...STOCK, team: this.team, engine: t, tires: t, suspension: t, brakes: t, bed: 1, guarana: 2, sound: 1, lights: 1, paint: this.team === 'garantido' ? 'vermelho' : 'azul' };
    this.model = make(loadout, TONHO, 'TROVÃO');
    parent.add(this.model.root);
    let s = 0;
    for (let i = 1; i < gates.length; i++) {
      const a = gates[i - 1], b = gates[i];
      const route = layout.route(a.x, a.z, b.x, b.z).points;
      for (let j = 1; j < route.length; j++) {
        const { x, z } = route[j - 1], u = route[j].x - x, v = route[j].z - z;
        const length = Math.hypot(u, v);
        if (length < 0.01) continue;
        const road = layout.edges[layout.nearestEdge(x + u / 2, z + v / 2).edge];
        const max = road.width / 2 - parkingWidth(road) - 1;
        const min = road.median ? MEDIAN_W / 2 + 1 : -max;
        // The runway has jumps facing both ways on its shoulders.
        const lane = road.name === 'Pista de Pouso' ? 1.4 : layout.laneOffset(road);
        this.path.push({ x, z, s, length, dx: u / length, dz: v / length, heading: headingOf(u, v), lane, min, max });
        s += length;
      }
      this.gateS.push(s);
    }
    this.total = s;
    const start = gates[0], x = start.x + Math.cos(start.heading) * 1.9, z = start.z - Math.sin(start.heading) * 1.9;
    this.sim = new MotocarSim(physics, tuneFor(loadout), 'rival');
    this.sim.teleport(x, layout.groundAt(x, z).y, z, start.heading);
    this.sim.pose.dirt = 0.2;
    this.passing = new Passing(physics);
    this.sim.events.on('impact', ({ speed }) => { if (speed > 2.6) this.bump(speed); });
    this.render(0, 0, 1);
  }

  get pos() { return this.sim.pos; }
  get vel() { return this.sim.vel; }
  get heading() { return this.sim.heading; }
  get speed() { return this.sim.speed; }
  get progress() { return this.s; }

  /** Compare only the current leg: the course may use one street more than once. */
  progressOf(x: number, z: number, gate: number): number {
    if (gate >= this.gates.length) return this.total;
    const start = this.gateS[gate - 1], end = this.gateS[gate];
    let best = Infinity, progress = start;
    for (const p of this.path) {
      if (p.s < start || p.s >= end) continue;
      const dx = x - p.x, dz = z - p.z;
      const along = clamp(dx * p.dx + dz * p.dz, 0, p.length);
      const d = (dx - along * p.dx) ** 2 + (dz - along * p.dz) ** 2;
      if (d < best) { best = d; progress = p.s + along; }
    }
    return progress;
  }

  private segment(s: number) {
    let i = 0;
    while (i + 1 < this.path.length && this.path[i + 1].s <= s) i++;
    return i;
  }

  private bump(speed: number) {
    this.stun = Math.max(this.stun, clamp(speed * 0.12, 0.2, 1.2));
  }

  /** Apply controls before the shared physics step. Never advance a vehicle by advancing a timer. */
  drive(player: MotocarSim, gate: number) {
    const sim = this.sim;
    this.honking = false;
    sim.wet = player.wet;
    sim.locked = !this.started || this.finished;
    if (sim.locked) return sim.step({ steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false });
    const mine = this.progressOf(player.pos.x, player.pos.z, gate);
    const band = rubberBand(this.s - mine, this.pure);
    let speed = player.tune.topSpeed * this.pace * band;
    this.stun = Math.max(0, this.stun - STEP);
    if (this.stun > 0) speed *= 0.35;
    const i = this.segment(this.s);
    for (let j = i + 1; j < this.path.length && this.path[j].s < this.s + 42; j++) {
      const turn = Math.abs(angleDiff(this.path[j - 1].heading, this.path[j].heading));
      if (turn < 0.4) continue;
      const corner = turn > 2.4 ? 3.5 : 6.4;
      speed = Math.min(speed, Math.sqrt(corner ** 2 + 12 * Math.max(0, this.path[j].s - this.s - 5)));
    }
    // At the apex, check the street we're turning onto, not the queue on the old street.
    const road = this.path[this.segment(this.s + 3)];
    const traffic = this.passing.plan(sim, road, speed);
    speed = Math.min(speed, traffic.speed);
    this.hornCd -= STEP;
    if (traffic.honk && this.hornCd <= 0) {
      this.honking = true;
      this.hornCd = 3;
    }
    const passing = Math.abs(traffic.lane - road.lane) > 0.3;
    const look = passing ? 2.5 + Math.max(0, sim.speed) * 0.17 : 4.5 + Math.max(0, sim.speed) * 0.28;
    const aim = Math.min(this.s + look, this.gateS[this.gate]);
    const p = this.path[this.segment(aim)];
    const lane = Math.abs(angleDiff(road.heading, p.heading)) < 0.3 ? clamp(traffic.lane, p.min, p.max) : p.lane;
    const x = p.x + p.dx * (aim - p.s) - p.dz * lane;
    const z = p.z + p.dz * (aim - p.s) + p.dx * lane;
    // Start unwinding the bars before the chassis has finished changing lanes.
    const err = angleDiff(sim.heading + (passing ? sim.body.angvel().y * 0.16 : 0), headingOf(x - sim.pos.x, z - sim.pos.z));
    speed *= 1 - 0.75 * clamp(Math.abs(err));
    this.stuck = (speed > 1 || this.passing.pinned) && Math.abs(sim.speed) < 0.65 ? this.stuck + STEP : 0;
    if (this.stuck > 1.2) {
      if (this.passing.clearBehind(sim)) this.reverse = 1;
      this.stuck = 0;
    }
    this.reverse -= STEP;
    const backing = this.reverse > 0;
    const dv = speed - sim.speed;
    sim.step({
      steer: clamp(err * (backing ? -2 : 2.2), -1, 1),
      throttle: backing ? 0 : clamp(dv * 0.8),
      brake: backing ? 0.85 : sim.speed > 0.8 ? clamp(-dv * 0.36) : 0,
      handbrake: false, boost: !backing && band >= CATCH_UP && dv > 2 && sim.speed > 8 && Math.abs(err) < 0.15,
    });
  }

  after() {
    this.sim.after();
    if (!this.started || this.finished) return;
    const { x, z } = this.pos, goal = this.gates[this.gate];
    if (Math.hypot(x - goal.x, z - goal.z) < 8.5) this.gate++;
    this.s = this.progressOf(x, z, this.gate);
    this.finished = this.gate >= this.gates.length;
  }

  render(dt: number, night: number, alpha: number) {
    const { root } = this.model, sim = this.sim;
    root.position.lerpVectors(sim.prevPos, sim.pos, alpha);
    root.quaternion.slerpQuaternions(sim.prevQuat, sim.quat, alpha);
    sim.pose.headlight = night > 0.3;
    sim.pose.horn = this.hornCd > 2.65;
    this.model.update(sim.pose, dt, night);
  }

  dispose() {
    this.sim.dispose();
    this.parent.remove(this.model.root);
    this.model.dispose();
  }
}
