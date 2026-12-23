/** What each FxKind is made of: which particles, how many, how fast and in what colour. */
import * as THREE from 'three';
import type { FxKind, FxOpts, Team } from '../core/contracts';
import type { Particles } from './particles';

const GOLD = 0xffc21c;
const PARTY: Record<Team, number[]> = {
  garantido: [0xe0181c, 0xff4b3a, 0xe0181c, GOLD, 0xfff6e6],
  caprichoso: [0x1257d6, 0x3f9bff, 0x1257d6, GOLD, 0xfff6e6],
};
const PARTY_MIX = [0xe0181c, 0x1257d6, GOLD, 0x2fae4e, 0xfff6e6, 0xff7a1c, 0x3f9bff];
const FOLIAGE = [0x6aa83c, 0x9cc24a, 0x4c9444, 0xdcb440, 0xb87c48, 0x7db548];
const TIMBER = [0xb59a78, 0x957c60, 0xd2bc98, 0x7c6450];

const rnd = (a: number) => (Math.random() * 2 - 1) * a;
const between = (a: number, b: number) => a + (b - a) * Math.random();
const pick = (list: number[]) => list[(Math.random() * list.length) | 0];
/** Fractional counts are honoured on average, so thin continuous trails stay smooth. */
const count = (n: number) => Math.floor(n + Math.random());

const ZERO = new THREE.Vector3();
const axis = new THREE.Vector3();
const ray = new THREE.Vector3();

/** Random unit direction around `axis`; spread 0 = beam, 1 = about a hemisphere. */
function cone(spread: number): THREE.Vector3 {
  const z = Math.random() * 2 - 1;
  const a = Math.random() * 6.2832;
  const r = Math.sqrt(1 - z * z);
  ray.set(r * Math.cos(a), z, r * Math.sin(a)).multiplyScalar(spread).add(axis);
  return ray.normalize();
}

/**
 * Emits one burst. `density` scales counts for quality and distance; `carrier` is the velocity of the vehicle the
 * emitter is bolted to, when known.
 */
export function emitKind(p: Particles, kind: FxKind, pos: THREE.Vector3, o: FxOpts | undefined, density: number, carrier: THREE.Vector3 | null): void {
  const { x, y, z } = pos;
  const V = o?.vel ?? ZERO;
  const k = o?.size ?? 1;
  const force = Math.sqrt(k);
  const n = (standard: number) => count((o?.n ?? standard) * density);
  const tone = (standard: number) => o?.color ?? standard;
  if (o?.dir) axis.copy(o.dir).normalize();
  else axis.set(0, 1, 0);
  p.scale = k;
  p.lifeScale = 1;
  p.delay = 0;

  switch (kind) {
    case 'dust': {
      const total = n(2);
      if (total > 5 && !o?.vel && !o?.dir) {
        // A landing: the cloud is squeezed out sideways.
        for (let i = 0; i < total; i++) {
          const a = ((i + Math.random()) / total) * 6.2832, s = between(1.8, 4.6) * force;
          p.ink(tone(0xc6ab92), 0.5, 0.1);
          p.add('dust', x + Math.cos(a) * 0.5 * k, y + 0.1 * k, z + Math.sin(a) * 0.5 * k, Math.cos(a) * s, between(0.2, 0.9), Math.sin(a) * s, 1.15);
        }
        break;
      }
      for (let i = total; i > 0; i--) {
        const s = between(0.4, 1.7) * force;
        p.ink(tone(0xc6ab92), 0.5, 0.1);
        p.add('dust', x + rnd(0.14) * k, y + 0.1 * k, z + rnd(0.14) * k, V.x * 0.3 + axis.x * s + rnd(0.6), V.y * 0.2 + axis.y * s * 0.6 + between(0.1, 0.6), V.z * 0.3 + axis.z * s + rnd(0.6));
      }
      break;
    }

    case 'smoke':
      for (let i = n(1); i > 0; i--) {
        const s = between(0.4, 1.2);
        p.ink(tone(0x8f8c8c), 0.55, 0.14);
        p.add('smoke', x + rnd(0.08) * k, y, z + rnd(0.08) * k, V.x * 0.35 + axis.x * s + rnd(0.3), V.y * 0.3 + axis.y * s, V.z * 0.35 + axis.z * s + rnd(0.3));
      }
      break;

    case 'exhaust':
      if (!o?.dir) axis.set(0, 0.2, 0);
      for (let i = n(1); i > 0; i--) {
        const s = between(1.2, 2.4);
        p.ink(tone(0xa4a8b4), 0.4, 0.1);
        p.add('exhaust', x, y, z, V.x * 0.55 + axis.x * s + rnd(0.2), V.y * 0.4 + axis.y * s + rnd(0.12), V.z * 0.55 + axis.z * s + rnd(0.2));
      }
      break;

    case 'sparks': {
      const total = n(12);
      for (let i = total; i > 0; i--) {
        const s = between(2.5, 9) * force;
        const d = cone(0.8);
        p.ink(tone(0xffb648));
        p.add('spark', x, y, z, V.x * 0.55 + d.x * s, V.y * 0.4 + d.y * s, V.z * 0.55 + d.z * s, between(0.7, 1.4));
      }
      if (total >= 6) {
        p.ink(0xffa040, 0.6);
        p.add('halo', x, y, z, V.x * 0.5, 0, V.z * 0.5, 0.42);
      }
      break;
    }

    case 'splash':
      p.ink(tone(0xd8cdb4), 0.95);
      p.add('crown', x, y, z, V.x * 0.15, 0, V.z * 0.15, 1);
      p.delay = 0.05;
      p.add('crown', x + rnd(0.15) * k, y, z + rnd(0.15) * k, V.x * 0.15, 0, V.z * 0.15, 0.7);
      p.delay = 0;
      p.ink(tone(0xe6dfcc), 0.55);
      p.add('ripple', x, y, z, 0, 0, 0);
      p.delay = 0.14;
      p.add('ripple', x, y, z, 0, 0, 0, 0.7);
      p.delay = 0;
      for (let i = n(26); i > 0; i--) {
        const a = Math.random() * 6.2832;
        const out = between(0.5, 2.9) * force;
        p.ink(tone(0xe9e2d2), 0.9, 0.1);
        p.add('droplet', x + Math.cos(a) * 0.3 * k, y + 0.06, z + Math.sin(a) * 0.3 * k, V.x * 0.3 + Math.cos(a) * out, between(2, 5.4) * force, V.z * 0.3 + Math.sin(a) * out, between(0.7, 1.5));
      }
      for (let i = count(5 * density); i > 0; i--) {
        p.ink(tone(0xe6e2d8), 0.34);
        p.add('mist', x + rnd(0.3) * k, y + 0.15, z + rnd(0.3) * k, V.x * 0.25 + rnd(1.2), between(1.2, 3) * force, V.z * 0.25 + rnd(1.2), 1.2);
      }
      break;

    case 'spray': {
      const total = n(3);
      for (let i = total; i > 0; i--) {
        const s = between(1, 3.4) * force;
        const d = cone(0.45);
        p.ink(tone(0xe2e6e8), 0.75, 0.1);
        p.add('droplet', x + rnd(0.06), y + 0.05, z + rnd(0.06), V.x * 0.45 + d.x * s, V.y * 0.3 + d.y * s + 0.8, V.z * 0.45 + d.z * s, between(0.5, 1));
      }
      for (let i = count(total * 0.5); i > 0; i--) {
        p.ink(tone(0xdfe5ea), 0.24);
        p.add('mist', x, y + 0.1, z, V.x * 0.4 + axis.x * 1.8 + rnd(0.5), between(0.6, 1.5), V.z * 0.4 + axis.z * 1.8 + rnd(0.5));
      }
      break;
    }

    case 'mud': {
      const total = n(12);
      for (let i = total; i > 0; i--) {
        const s = between(1.6, 5) * force;
        const d = cone(0.6);
        p.ink(tone(0x6d5038), 1, 0.2);
        p.add(i % 3 ? 'mud' : 'juice', x, y + 0.05, z, V.x * 0.4 + d.x * s, V.y * 0.3 + Math.abs(d.y) * s + 0.8, V.z * 0.4 + d.z * s, i % 3 ? 1 : 0.8);
      }
      p.ink(tone(0x8f7a64), 0.26);
      for (let i = count(total * 0.12); i > 0; i--) p.add('mist', x, y + 0.1, z, V.x * 0.3 + axis.x, 1, V.z * 0.3 + axis.z);
      break;
    }

    case 'leaves':
      for (let i = n(10); i > 0; i--) {
        const s = between(0.8, 3.8) * force;
        const d = cone(0.9);
        p.ink(o?.color ?? pick(FOLIAGE), 1, 0.18);
        p.add('leaf', x + rnd(0.4) * k, y + between(0, 0.4) * k, z + rnd(0.4) * k, V.x * 0.4 + d.x * s, V.y * 0.3 + d.y * s, V.z * 0.4 + d.z * s);
      }
      break;

    case 'confetti': {
      const colors = o?.team ? PARTY[o.team] : PARTY_MIX;
      const total = n(90);
      for (let i = total; i > 0; i--) {
        const s = between(4, 12.5) * force;
        const d = cone(0.62);
        p.ink(o?.color !== undefined && i % 3 ? o.color : pick(colors), 1, 0.1);
        p.add('confetti', x + rnd(0.15) * k, y + rnd(0.1) * k, z + rnd(0.15) * k, V.x * 0.4 + d.x * s, V.y * 0.4 + d.y * s, V.z * 0.4 + d.z * s);
      }
      p.ink(0xffe9a8, 0.8);
      for (let i = count(total * 0.08); i > 0; i--) {
        const d = cone(0.6);
        p.add('glint', x, y, z, d.x * 5, d.y * 6, d.z * 5);
      }
      break;
    }

    case 'boost': {
      const total = n(3);
      // `dir` may be the nozzle direction or the heading: flames always leave backwards.
      const ride = carrier ?? V, hold = carrier ? 0.72 : 0.55;
      if (axis.dot(ride) > 1) axis.negate();
      for (let i = total; i > 0; i--) {
        const s = between(4, 9);
        p.ink(i % 2 ? 0xffc414 : 0xc8f032, 0.8);
        p.add('flame', x + rnd(0.035) * k, y + rnd(0.035) * k, z + rnd(0.035) * k, ride.x * hold + axis.x * s + rnd(0.5), ride.y * hold + axis.y * s + rnd(0.5), ride.z * hold + axis.z * s + rnd(0.5), between(0.75, 1.3));
      }
      if (Math.random() < total * 0.28) {
        p.ink(0xc8ff70, 0.9);
        p.add('fizz', x, y, z, ride.x * 0.6 + axis.x * 3 + rnd(1), ride.y * 0.6 + rnd(0.7), ride.z * 0.6 + axis.z * 3 + rnd(1));
      }
      if (Math.random() < total * 0.16) {
        p.ink(0xffe070, 0.8);
        p.add('glint', x, y, z, ride.x * 0.6 + axis.x * 4 + rnd(1.4), ride.y * 0.6 + rnd(1.2), ride.z * 0.6 + axis.z * 4 + rnd(1.4), 0.55);
      }
      p.lifeScale = 0.2;
      p.ink(0x5cff28, 0.22);
      p.add('halo', x, y, z, ride.x, ride.y, ride.z, 0.36);
      break;
    }

    case 'gasleak': {
      const total = n(4);
      for (let i = total; i > 0; i--) {
        const s = between(6, 11) * force;
        const d = cone(0.13);
        // A one-off burst hisses for a moment instead of puffing once.
        p.delay = total > 6 ? i * 0.03 : 0;
        p.ink(tone(0xf2f8ff), between(0.3, 0.6));
        p.add('steam', x, y, z, V.x + d.x * s, V.y + d.y * s, V.z + d.z * s, between(0.8, 1.3));
      }
      break;
    }

    case 'explosion':
      explode(p, x, y, z, k, density);
      break;

    case 'hearts': {
      const color = o?.color ?? (o?.team === 'caprichoso' ? 0x2f7dff : 0xff2f4a);
      const total = n(7);
      for (let i = total; i > 0; i--) {
        p.delay = i * 0.045;
        p.ink(color, 1, 0.12);
        p.add('heart', x + rnd(0.35) * k, y + rnd(0.15), z + rnd(0.35) * k, V.x * 0.7 + rnd(0.7), V.y * 0.5 + between(0.9, 2), V.z * 0.7 + rnd(0.7), between(0.65, 1.15));
      }
      p.ink(color, 0.8);
      for (let i = count(total * 0.6); i > 0; i--) {
        p.delay = Math.random() * 0.4;
        p.add('glint', x + rnd(0.5) * k, y + rnd(0.3), z + rnd(0.5) * k, V.x * 0.7 + rnd(0.6), between(0.8, 2.2), V.z * 0.7 + rnd(0.6), 0.6);
      }
      break;
    }

    case 'coins':
      for (let i = n(10); i > 0; i--) {
        const vx = V.x * 0.6 + rnd(1.7), vy = V.y * 0.4 + between(3, 5.6) * force, vz = V.z * 0.6 + rnd(1.7);
        p.delay = i * 0.022;
        p.ink(tone(0xffc62e), 1, 0.06);
        p.add('coin', x + rnd(0.1), y, z + rnd(0.1), vx, vy, vz);
        if (i % 2) {
          p.ink(0xffeeb0, 0.9);
          p.add('spangle', x + 0.07, y + 0.07, z, vx, vy, vz);
        }
      }
      break;

    case 'stars': {
      const total = n(9);
      for (let i = total; i > 0; i--) {
        const s = between(1.8, 5) * force;
        const d = cone(0.85);
        p.ink(tone(0xffc21c), 1, 0.08);
        p.add('star', x, y, z, V.x * 0.6 + d.x * s, V.y * 0.5 + d.y * s, V.z * 0.6 + d.z * s, between(0.55, 1.15));
      }
      p.ink(tone(0xffe08a), 0.85);
      for (let i = count(total * 0.8); i > 0; i--) {
        const d = cone(1);
        p.delay = Math.random() * 0.25;
        p.add('glint', x, y, z, V.x * 0.6 + d.x * 4, V.y * 0.5 + d.y * 4, V.z * 0.6 + d.z * 4, 0.7);
      }
      break;
    }

    case 'feathers':
      for (let i = n(7); i > 0; i--) {
        const red = o?.team ? o.team === 'garantido' : i % 2 === 0;
        p.ink(o?.color ?? (red ? 0xe31b1d : 0x1763ea), 1, 0.1);
        p.add('feather', x + rnd(0.45) * k, y + rnd(0.25) * k, z + rnd(0.45) * k, V.x * 0.35 + rnd(2), V.y * 0.3 + between(0.6, 3.6) * force, V.z * 0.35 + rnd(2));
      }
      break;

    case 'acai': {
      const total = n(20);
      for (let i = total; i > 0; i--) {
        const s = between(1.2, 4.6) * force;
        const d = cone(0.95);
        const berry = i % 4 === 0;
        p.ink(berry ? (o?.color ?? 0x4a1c5c) : tone(0x7c2f86), 1, 0.15);
        p.add(berry ? 'berry' : 'juice', x, y + 0.04, z, V.x * 0.4 + d.x * s, V.y * 0.4 + Math.abs(d.y) * s + 0.6, V.z * 0.4 + d.z * s, between(0.8, 1.35));
      }
      break;
    }

    case 'ice': {
      const total = n(16);
      for (let i = total; i > 0; i--) {
        const s = between(1.2, 4.6) * force;
        const d = cone(1);
        p.ink(tone(0xe2f6ff), 0.95, 0.08);
        p.add('ice', x, y + 0.05, z, V.x * 0.5 + d.x * s, V.y * 0.4 + Math.abs(d.y) * s + 0.5, V.z * 0.5 + d.z * s);
      }
      p.ink(0xbfe9ff, 0.8);
      for (let i = count(total * 0.45); i > 0; i--) {
        const d = cone(1);
        p.delay = Math.random() * 0.35;
        p.add('glint', x, y + 0.1, z, V.x * 0.5 + d.x * 2.4, Math.abs(d.y) * 3, V.z * 0.5 + d.z * 2.4, 0.6);
      }
      p.delay = 0;
      p.ink(0xe6f5ff, 0.16);
      for (let i = count(total * 0.14); i > 0; i--) p.add('chill', x, y + 0.1, z, V.x * 0.3 + rnd(0.9), 0.5, V.z * 0.3 + rnd(0.9));
      break;
    }

    case 'debris': {
      const total = n(13);
      for (let i = total; i > 0; i--) {
        const s = between(1.6, 6) * force;
        const d = cone(0.95);
        const card = i % 5 < 2;
        p.ink(o?.color ?? (card ? 0xc4a682 : pick(TIMBER)), 1, 0.14);
        p.add(card ? 'card' : 'wood', x + rnd(0.15) * k, y + 0.1, z + rnd(0.15) * k, V.x * 0.5 + d.x * s, V.y * 0.3 + Math.abs(d.y) * s + 0.8, V.z * 0.5 + d.z * s, between(0.6, 1.2));
      }
      p.ink(0xc6b8a4, 0.32);
      for (let i = count(total * 0.2); i > 0; i--) p.add('dust', x + rnd(0.2) * k, y + 0.15, z + rnd(0.2) * k, V.x * 0.3 + rnd(1.2), 0.5, V.z * 0.3 + rnd(1.2), 0.8);
      break;
    }
  }
}

/** Comic blast: spiky flash, fireball, smoke ring rolling over the ground, sparks, embers and splinters. */
function explode(p: Particles, x: number, y: number, z: number, k: number, density: number): void {
  const force = Math.sqrt(k);
  const cy = y + 0.75 * k;
  p.ink(0xffa850, 0.8);
  p.add('halo', x, cy, z, 0, 0, 0, 3.2);
  p.add('pool', x, y, z, 0, 0, 0, 4.4);
  p.ink(0xffdcb0, 0.7);
  p.add('shock', x, y, z, 0, 0, 0, 1.2);

  for (let i = count(20 * density); i > 0; i--) {
    const d = cone(1.25);
    const s = between(1.5, 8) * force;
    p.ink(0x7a706c, 0.95, 0.2);
    p.add('fireball', x + d.x * 0.3 * k, cy + d.y * 0.3 * k, z + d.z * 0.3 * k, d.x * s, d.y * s * 0.8 + 1, d.z * s, between(0.7, 1.2));
  }
  const ring = count(18 * density);
  for (let i = 0; i < ring; i++) {
    const a = ((i + Math.random() * 0.7) / ring) * 6.2832;
    const s = between(8, 10.5) * force;
    p.delay = 0.03;
    p.ink(0xd2b999, 0.62, 0.12);
    p.add('roller', x + Math.cos(a) * 0.6 * k, y + 0.35 * k, z + Math.sin(a) * 0.6 * k, Math.cos(a) * s, between(0.1, 0.8), Math.sin(a) * s);
  }
  for (let i = count(7 * density); i > 0; i--) {
    p.delay = between(0.3, 0.7);
    p.ink(0x6a625f, 0.6, 0.15);
    p.add('smoke', x + rnd(0.5) * k, cy + between(0, 0.8) * k, z + rnd(0.5) * k, rnd(0.6), between(2, 4) * force, rnd(0.6), 2.3);
  }
  p.delay = 0;
  axis.set(0, 0.55, 0);
  for (let i = count(38 * density); i > 0; i--) {
    const d = cone(1);
    const s = between(5, 16) * force;
    p.ink(0xffb040);
    p.add('spark', x, cy, z, d.x * s, d.y * s, d.z * s, between(1, 2.1));
  }
  p.lifeScale = 1.4;
  for (let i = count(18 * density); i > 0; i--) {
    p.ink(0xffa030);
    p.add('ember', x + rnd(0.7) * k, cy + rnd(0.6) * k, z + rnd(0.7) * k, rnd(3.4), between(0.5, 4.4), rnd(3.4));
  }
  p.lifeScale = 1;
  for (let i = count(9 * density); i > 0; i--) {
    const d = cone(1);
    const s = between(3, 9) * force;
    p.ink(0x4a382a, 1, 0.25);
    p.add('wood', x, cy, z, d.x * s, Math.abs(d.y) * s + 1.5, d.z * s, between(0.5, 1));
  }
  // Spiky two-tone star over everything for a couple of frames: the comic "BOOM".
  p.ink(0xff7a18);
  p.add('boom', x, cy, z, 0, 0, 0, 1.3);
  p.ink(0xffe04a);
  p.add('boom', x, cy, z, 0, 0, 0, 0.88);
}
