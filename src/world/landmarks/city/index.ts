/** City landmarks: garage, gas depot, fuel stations, hospital, airport, plazas, pitch, beach, food stops, ice factory and the farming communities. */
import * as THREE from 'three';
import type { FrameCtx, Quality, WorldModule } from '../../../core/contracts';
import { CURB_H, type Layout } from '../../layout';
import { buildAirport } from './airport';
import { buildCantagalo } from './beach';
import { innerOf } from './blocks';
import { buildSaoJose } from './church';
import { decalMaterials } from './decals';
import { buildAcaiteria, buildKikao, buildPeixaria, buildTacaca } from './food';
import { buildFuel, STATIONS } from './fuel';
import { buildGarage, type GarageRig } from './garage';
import { buildGasDepot } from './gas';
import { buildHospital } from './hospital';
import { buildIceFactory } from './ice';
import { buildCampinho } from './pitch';
import { buildPracaBois, buildPracaDigital } from './plazas';
import { Site } from './site';
import { buildAninga, buildMacurany, buildParananema } from './villages';

export type { GarageRig } from './garage';

type Builder = (s: Site, layout: Layout) => void;

/** @param only restricts the build to some place ids (test benches). */
export function createCityLandmarks(layout: Layout, quality: Quality, only?: string[]): WorldModule & { garage: GarageRig } {
  const mats = decalMaterials(quality === 'low' ? 1024 : 2048);
  const group = new THREE.Group();
  group.name = 'cityLandmarks';
  const sites: Site[] = [];
  let garage: GarageRig | null = null;

  const builders: Record<string, Builder> = {
    oficina: (s) => { garage = buildGarage(s); },
    deposito_gas: buildGasDepot,
    posto_centro: (s) => buildFuel(s, STATIONS.posto_centro),
    posto_baixa: (s) => buildFuel(s, STATIONS.posto_baixa),
    posto_francesa: (s) => buildFuel(s, STATIONS.posto_francesa),
    hospital: (s, l) => buildHospital(s, innerOf(l, s)),
    aeroporto: buildAirport,
    praca_cristo: (s, l) => buildPracaDigital(s, innerOf(l, s)),
    praca_bois: (s, l) => buildPracaBois(s, innerOf(l, s)),
    campinho: (s, l) => buildCampinho(s, innerOf(l, s)),
    cantagalo: buildCantagalo,
    peixaria: buildPeixaria,
    tacaca: buildTacaca,
    acaiteria: buildAcaiteria,
    kikao: buildKikao,
    gelo: buildIceFactory,
    aninga: buildAninga,
    parananema: buildParananema,
    macurany: buildMacurany,
    sao_jose: buildSaoJose,
  };
  /** These stand on open terrain, without pavements. */
  const wild = new Set(['aeroporto', 'cantagalo', 'aninga', 'parananema', 'macurany']);

  let n = 0;
  for (const [id, build] of Object.entries(builders)) {
    n++;
    if (only && !only.includes(id)) continue;
    const s = new Site(layout.place(id), mats, layout.seed * 31 + n * 977, wild.has(id) ? 0 : CURB_H);
    build(s, layout);
    s.build();
    sites.push(s);
    group.add(s.group);
  }

  return {
    group,
    colliders: sites.flatMap((s) => s.colliders),
    garage: garage!,
    update(ctx: FrameCtx) {
      for (const s of sites) s.update(ctx);
    },
  };
}
