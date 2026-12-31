/** The boi with the dancer inside him: the same steps at the currais, in the street and in the Bumbódromo. */
import * as THREE from 'three';
import { danceStep } from '../actors/people/clips';
import type { Team } from '../core/contracts';
import { smoothstep, TAU } from '../core/math';
import { boiCostume, boiGeometry, boiHead, HEAD_ON_BODY, tripaLeg } from '../gfx/boi';
import { mat } from '../gfx/materials';

export interface DancingOx {
  ox: THREE.Object3D;
  dance(beat: number): { x: number; z: number };
}

export function dancingOx(team: Team): DancingOx {
  const ox = new THREE.Group(), cloth = new THREE.Group();
  ox.name = `boi-${team}`;
  const fabric = mat('matte');
  const body = new THREE.Mesh(boiGeometry(boiCostume(team, 0.06)), fabric);
  const head = new THREE.Mesh(boiGeometry(boiHead(team, 0.05)), fabric);
  const left = new THREE.Mesh(boiGeometry(tripaLeg(team, 1)), fabric);
  const right = new THREE.Mesh(boiGeometry(tripaLeg(team, -1)), fabric);
  const hip = 0.86;
  body.position.y = -hip;
  head.name = 'head';
  head.position.set(...HEAD_ON_BODY.at);
  head.position.y -= hip;
  head.scale.setScalar(HEAD_ON_BODY.scale);
  cloth.add(body, head);
  ox.add(cloth, left, right);
  ox.scale.setScalar(1.24);
  return {
    ox,
    /** Strikes the pose for this beat. Returns how far the steps have carried him, in his own space. */
    dance(beat: number) {
      const cycle = THREE.MathUtils.euclideanModulo(beat, 16);
      const step = danceStep((cycle % 4) / 4);
      const swing = Math.sin(beat * Math.PI / 2), strike = Math.cos(beat * TAU);
      // Alternate two side steps, a bow to the crowd and a full pirouette.
      const bow = smoothstep(7, 8.4, cycle) * (1 - smoothstep(8.4, 10, cycle));
      const spin = smoothstep(12, 14, cycle) * TAU;
      ox.rotation.y = swing * 0.68 + (team === 'garantido' ? spin : -spin);
      cloth.position.set(step.x * 0.32, hip - 0.04 * strike - 0.17 * bow, 0);
      cloth.rotation.set(0.07 * strike + 0.5 * bow, 0, 0.13 * Math.sin(beat * Math.PI));
      head.rotation.set(HEAD_ON_BODY.tilt + 0.13 * strike + 0.23 * bow, 0.3 * swing, -0.16 * swing);
      left.position.set(step.L - step.x - 0.19, step.left * 0.18, -0.12 + step.left * 0.15);
      right.position.set(step.R - step.x + 0.19, step.right * 0.18, 0.12 + step.right * 0.15);
      left.scale.y = 1 - step.left * 0.2;
      right.scale.y = 1 - step.right * 0.2;
      return { x: step.x * 2.8 + 0.82 * Math.sin(beat * TAU / 8), z: 0.85 * Math.sin(beat * TAU / 8) };
    },
  };
}
