/**
 * Bench for the two oxen (src/gfx/boi.ts). ?cell=0.06 meshes the heads coarser, as on the phone booths.
 *   __head(azimuth, height, distance)   both heads side by side
 *   __body(azimuth, height, distance)   the dancing oxen
 */
import * as THREE from 'three';
import type { Team } from '../src/core/contracts';
import { boiBody, boiGeometry, boiHead, HEAD_ON_BODY } from '../src/gfx/boi';
import { harness } from './harness';

harness((h) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  const heads = new THREE.Group(), bodies = new THREE.Group();
  const cell = Number(h.params.get('cell') ?? 0.04);
  const mesh = (g: THREE.BufferGeometry) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    return o;
  };
  (['garantido', 'caprichoso'] as Team[]).forEach((t, i) => {
    const x = i ? 1 : -1;
    const head = mesh(boiGeometry(boiHead(t, cell)));
    head.position.set(x, 1.2, 0);
    heads.add(head);
    const body = mesh(boiGeometry(boiBody(t))), top = mesh(boiGeometry(boiHead(t, cell)));
    top.position.set(...HEAD_ON_BODY.at);
    top.rotation.x = HEAD_ON_BODY.tilt;
    top.scale.setScalar(HEAD_ON_BODY.scale);
    body.add(top);
    body.position.x = x * 0.8;
    bodies.add(body);
  });
  h.scene.add(heads, bodies);
  const w = window as unknown as Record<string, unknown>;
  const orbit = (y: number, az: number, up: number, R: number) => {
    const a = (az * Math.PI) / 180;
    return (w.__view as (p: number[], l: number[], q: object) => unknown)([Math.sin(a) * R, y + R * up, Math.cos(a) * R], [0, y, 0], { fov: 34, shadow: 4 });
  };
  w.__head = (az = 0, up = 0.05, R = 6) => ((heads.visible = true), (bodies.visible = false), orbit(1.45, az, up, R));
  w.__body = (az = 25, up = 0.2, R = 6) => ((heads.visible = false), (bodies.visible = true), orbit(0.9, az, up, R));
}, { ground: true });
