/**
 * Character bench. Rows are laid out along z so one page serves every shot:
 *   z = 0    twelve different people, close together
 *   z = -12  the same cast in every animation
 *   z = -40  a stand with 1500 fans
 */
import * as THREE from 'three';
import { createPeople } from '../src/actors/people';
import type { PersonAnim, PersonHandle, PersonKind, Team } from '../src/core/contracts';
import { harness } from './harness';

harness((h) => {
  const t0 = performance.now();
  const people = createPeople(h.ctx.quality);
  const w = window as unknown as Record<string, unknown>;
  w.__buildMs = performance.now() - t0;
  h.scene.add(people.group);
  h.onTick((c) => people.update(c));

  const cast: [PersonKind, number, Team | null][] = [
    ['man', 3, null], ['woman', 5, null], ['kid', 2, null], ['elder', 4, null], ['tourist', 1, null], ['fan', 6, 'garantido'],
    ['fan', 3, 'caprichoso'], ['worker', 2, null], ['vendor', 7, null], ['woman', 12, null], ['kid', 9, null], ['man', 14, null],
  ];
  const line: PersonHandle[] = cast.map(([kind, seed, team], i) => {
    const p = people.spawn({ seed, kind, team });
    p.pos.set((i - 5.5) * 0.92, 0, 0);
    p.heading = -(i - 5.5) * 0.05;
    return p;
  });
  const ANIMS: PersonAnim[] = ['idle', 'walk', 'run', 'sit', 'hold', 'wave', 'cheer', 'dance', 'talk', 'panic', 'carry'];
  const speeds: Partial<Record<PersonAnim, number>> = { walk: 1.35, run: 3.8 };
  const rows: PersonHandle[] = [];
  ANIMS.forEach((anim, i) => {
    for (let k = 0; k < 2; k++) {
      const [kind, seed, team] = cast[(i * 5 + k * 7) % cast.length];
      const p = people.spawn({ seed: seed + 20 + k, kind, team });
      p.pos.set((i - 5) * 1.5, 0, -12 - k * 1.8);
      p.anim = anim;
      p.speed = speeds[anim] ?? 0;
      rows.push(p);
    }
  });
  Object.assign(w, {
    __people: people,
    __line: line,
    __rows: rows,
    /** Re-casts the line-up: [kind, seed, team][] */
    __cast(list: [PersonKind, number, Team | null][], anim: PersonAnim = 'idle', speed = 0, heading?: number) {
      line.forEach((p) => people.remove(p));
      line.length = 0;
      list.forEach(([kind, seed, team], i) => {
        const p = people.spawn({ seed, kind, team });
        p.pos.set((i - (list.length - 1) / 2) * 0.92, 0, 0);
        p.heading = heading ?? 0;
        p.anim = anim;
        p.speed = speed;
        line.push(p);
      });
    },
    __anim(anim: PersonAnim, speed = 0, heading?: number) {
      for (const p of line) {
        p.anim = anim;
        p.speed = speed;
        if (heading !== undefined) p.heading = heading;
      }
    },
  });
}, { ground: true });
