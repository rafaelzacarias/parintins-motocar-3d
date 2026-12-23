import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Team } from '../src/core/contracts';
import { boiBody, boiGeometry, boiHead, type BoiPart } from '../src/gfx/boi';

const TEAMS: Team[] = ['garantido', 'caprichoso'];
const box = (p: BoiPart) => new THREE.Box3().setFromBufferAttribute(p.geo.getAttribute('position') as THREE.BufferAttribute);

describe.each(TEAMS)('%s', (team) => {
  it('stands on the two shoes of his dancer, never on legs of his own', () => {
    const parts = boiBody(team);
    const low = parts.filter((p) => box(p).min.y < 0.3);
    expect(new Set(low.map((p) => p.stuff))).toEqual(new Set(['dancer']));
    expect(Math.min(...low.map((p) => box(p).min.y))).toBeCloseTo(0, 1);
    const soles = low.filter((p) => box(p).min.y < 0.02).map((p) => Math.sign(box(p).getCenter(new THREE.Vector3()).x));
    expect(new Set(soles)).toEqual(new Set([-1, 1]));
  });

  it('shows nose and emblem to whoever faces him', () => {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const { geo } of boiHead(team).filter((p) => p.stuff === 'nose' || p.stuff === 'emblem')) {
      const P = geo.getAttribute('position') as THREE.BufferAttribute, I = geo.getIndex()!;
      let front = 0;
      for (let i = 0; i < I.count; i += 3) {
        a.fromBufferAttribute(P, I.getX(i));
        b.fromBufferAttribute(P, I.getX(i + 1)).sub(a);
        front += b.cross(c.fromBufferAttribute(P, I.getX(i + 2)).sub(a)).z;
      }
      expect(front).toBeGreaterThan(0);
    }
  });

  it('is light enough to stand all over town', () => {
    const tris = (parts: BoiPart[]) => boiGeometry(parts).getIndex()!.count / 3;
    expect(tris(boiHead(team, 0.062))).toBeLessThan(6000);
    expect(tris([...boiBody(team), ...boiHead(team)])).toBeLessThan(26000);
  });
});
