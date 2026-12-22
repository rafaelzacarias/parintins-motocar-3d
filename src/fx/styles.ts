/** Art-directed looks for every kind of particle, packed into a float texture read by the vertex shader. */
import * as THREE from 'three';
import { TILE } from './atlas';

/** How the quad is oriented. */
const ORIENT = { screen: 0, streak: 1, tumble: 2, ground: 3, upright: 4, coin: 5 } as const;
/** What happens when it reaches the ground. */
const HIT = { none: 0, bounce: 1, settle: 2 } as const;

interface Style {
  tile: number;
  /** Consecutive atlas layers to pick from. */
  variants?: number;
  orient?: keyof typeof ORIENT;
  hit?: keyof typeof HIT;
  /** Seconds, [min, max]. */
  life: [number, number];
  /** Half extent at birth in metres, [min, max]. */
  size: [number, number];
  /** End size / start size. */
  grow?: number;
  /** Exponent of the growth curve: higher = faster start. */
  curve?: number;
  /** Radians per second, random sign. */
  spin?: number;
  /** m/s2, positive falls. */
  gravity?: number;
  /** 1/s. */
  drag?: number;
  /** Speed kept by a bounce. */
  bounce?: number;
  /** Extra half length per m/s (streaks). */
  stretch?: number;
  /** Life fractions of the opacity ramps. */
  fadeIn?: number;
  fadeOut?: number;
  /** 0..1: scales in with an overshoot and shrinks away instead of fading. */
  pop?: number;
  /** Turbulent drift: amplitude in metres and frequency. */
  sway?: [number, number];
  /** Share of the wind it picks up. */
  wind?: number;
  /** Metres above the ground over which it fades in (hides the intersection line). */
  soft?: number;
  /** 0 = covers, 1 = pure light. */
  add?: number;
  /** Self-illumination; multiplies the colour, above 1 blooms. */
  glow?: number;
  /** Specular strength; for unlit styles, brightness of the white-hot core. */
  gloss?: number;
  /** Light wrap 0..1; -1 = unlit. */
  wrap?: number;
  /** How far the density field eats into the sprite by the end of life. */
  erode?: number;
  /** Initial fireball temperature. */
  heat?: number;
  /** 0 = crisp outline from the distance field, 1 = soft coverage, -1 = cartoon cloud: round lobes with a clean edge. */
  soften?: number;
  /** Clear centre with bright rims. */
  glassy?: number;
  /** Colour at the low end of the sprite's ramp. Relative = multiplies the particle colour. */
  shade?: [number, number, number];
  relative?: boolean;
  /** Atlas layer and scale once it lies on the ground. */
  splat?: [number, number];
  /** 0 = flips over and over, 1 = rocks like a falling leaf. */
  rock?: number;
  /** Random flicker 0..1. */
  twinkle?: number;
}

const puff = { tile: TILE.puff, variants: 4, soften: -1, wrap: 0.55, relative: true, shade: [0.52, 0.44, 0.42] } satisfies Partial<Style>;
const light = { add: 1, wrap: -1, soften: 1 } satisfies Partial<Style>;

const TABLE = {
  // clouds
  dust: { ...puff, life: [1.1, 2.1], size: [0.26, 0.42], grow: 2.4, curve: 2.2, spin: 0.55, gravity: -0.16, drag: 2.1, wind: 0.7, sway: [0.22, 1.7], fadeIn: 0.05, fadeOut: 0.2, erode: 0.95, soft: 0.45 },
  smoke: { ...puff, life: [1.7, 2.9], size: [0.2, 0.32], grow: 5.2, curve: 1.7, spin: 0.7, gravity: -1.5, drag: 1.1, wind: 0.8, sway: [0.28, 1.5], fadeIn: 0.05, fadeOut: 0.25, erode: 0.95, soft: 0.2, shade: [0.4, 0.4, 0.44] },
  exhaust: { ...puff, life: [0.45, 0.85], size: [0.05, 0.08], grow: 5.5, curve: 1.8, spin: 1.4, gravity: -0.7, drag: 2.6, wind: 0.5, sway: [0.08, 3], fadeIn: 0.05, fadeOut: 0.1, erode: 0.8, soft: 0.1, shade: [0.6, 0.62, 0.7] },
  mist: { ...puff, life: [0.5, 1], size: [0.16, 0.3], grow: 3.6, curve: 2, spin: 0.8, gravity: 1.1, drag: 2.4, wind: 0.6, fadeIn: 0.04, fadeOut: 0.12, erode: 0.9, soft: 0.25, wrap: 0.8, shade: [0.74, 0.78, 0.84] },
  steam: { ...puff, life: [0.3, 0.62], size: [0.035, 0.06], grow: 9, curve: 1.5, spin: 2.6, gravity: -0.5, drag: 3.2, sway: [0.09, 7], fadeIn: 0.02, fadeOut: 0.1, erode: 0.85, soft: 0.1, wrap: 0.9, glow: 0.12, shade: [0.78, 0.84, 0.92] },
  chill: { ...puff, life: [0.9, 1.5], size: [0.16, 0.26], grow: 3.4, curve: 2, spin: 0.5, gravity: 0.5, drag: 2.4, wind: 0.4, fadeIn: 0.08, fadeOut: 0.15, erode: 0.9, soft: 0.3, wrap: 0.9, shade: [0.8, 0.9, 1] },
  fireball: { ...puff, life: [0.85, 1.5], size: [0.5, 0.85], grow: 2.7, curve: 3.2, spin: 1.1, gravity: -2.4, drag: 3.6, wind: 0.5, sway: [0.2, 2.4], fadeIn: 0.01, fadeOut: 0.4, erode: 0.9, heat: 1, soft: 0.7, shade: [0.34, 0.31, 0.32] },
  roller: { ...puff, life: [1.1, 1.8], size: [0.5, 0.75], grow: 2.6, curve: 3, spin: 1.2, gravity: -0.3, drag: 3, wind: 0.5, sway: [0.1, 2], fadeIn: 0.03, fadeOut: 0.18, erode: 0.95, heat: 0.34, soft: 0.65, shade: [0.42, 0.38, 0.38] },
  // light
  spark: { ...light, add: 0.7, tile: TILE.streak, orient: 'streak', hit: 'bounce', life: [0.4, 1], size: [0.018, 0.03], grow: 0.5, curve: 1, gravity: 13, bounce: 0.42, stretch: 0.045, fadeOut: 0.45, glow: 2.6, gloss: 2.4, shade: [1, 0.2, 0.012] },
  ember: { ...light, add: 0.7, tile: TILE.glow, life: [0.8, 1.7], size: [0.035, 0.075], grow: 0.4, gravity: -1.6, drag: 1.5, wind: 0.8, sway: [0.35, 3.5], fadeOut: 0.5, glow: 2.6, gloss: 1.6, twinkle: 0.7, shade: [1, 0.16, 0.01] },
  halo: { ...light, tile: TILE.glow, life: [0.2, 0.3], size: [0.9, 1.1], grow: 1.4, curve: 3, fadeOut: 0.05, glow: 1.1, relative: true, shade: [1, 0.5, 0.25] },
  pool: { ...light, tile: TILE.glow, orient: 'ground', life: [0.4, 0.55], size: [1, 1.1], grow: 1.3, fadeOut: 0.05, glow: 0.8, relative: true, shade: [1, 0.5, 0.25] },
  glint: { ...light, add: 0.8, tile: TILE.flare, life: [0.3, 0.6], size: [0.13, 0.26], grow: 1, spin: 1.5, drag: 1.5, gravity: 2, pop: 1, fadeOut: 0.5, glow: 1.5, gloss: 1.8, twinkle: 0.5, relative: true, shade: [1, 1, 1] },
  spangle: { ...light, add: 0.8, tile: TILE.flare, hit: 'bounce', life: [1, 1.7], size: [0.12, 0.22], grow: 1, spin: 2, gravity: 9.8, bounce: 0.5, fadeOut: 0.6, glow: 1.5, gloss: 1.8, twinkle: 1, relative: true, shade: [1, 1, 1] },
  flame: { ...light, add: 0.22, tile: TILE.flame, orient: 'streak', life: [0.16, 0.34], size: [0.085, 0.14], grow: 0.4, curve: 1, drag: 1.2, stretch: 0.03, fadeIn: 0.05, fadeOut: 0.25, glow: 1.25, gloss: 0.3, shade: [0.07, 0.86, 0.02] },
  boom: { ...light, add: 0, soften: 0, tile: TILE.boom, life: [0.2, 0.24], size: [0.5, 0.56], grow: 3.2, curve: 5, spin: 1.2, fadeOut: 0.6, glow: 1.9, gloss: 1.2, shade: [1, 0.2, 0.01] },
  shock: { ...light, add: 0.45, tile: TILE.ring, orient: 'ground', life: [0.45, 0.5], size: [0.5, 0.55], grow: 7, curve: 3, fadeOut: 0.1, glow: 1.2, relative: true, shade: [1, 0.72, 0.5] },
  fizz: { ...light, add: 0.6, tile: TILE.bubble, life: [0.4, 0.8], size: [0.018, 0.045], grow: 1.5, gravity: -1.6, drag: 3.4, sway: [0.06, 9], pop: 1, fadeOut: 0.8, glow: 1.2, gloss: 0.8, relative: true, shade: [0.7, 0.9, 0.5] },
  // water
  droplet: { tile: TILE.drop, orient: 'streak', life: [0.45, 0.85], size: [0.02, 0.042], grow: 0.55, curve: 1, gravity: 9.8, drag: 0.25, stretch: 0.016, fadeOut: 0.6, wrap: 0.8, gloss: 2.6, glassy: 0.4, soften: 0.35, soft: 0.04, relative: true, shade: [0.55, 0.6, 0.66] },
  crown: { tile: TILE.crown, orient: 'upright', life: [0.42, 0.52], size: [0.45, 0.55], grow: 1.9, curve: 2.4, fadeIn: 0.02, fadeOut: 0.45, wrap: 0.85, gloss: 1.8, soften: 1, relative: true, shade: [0.6, 0.66, 0.72] },
  ripple: { tile: TILE.ring, orient: 'ground', life: [0.7, 1], size: [0.22, 0.3], grow: 6, curve: 2, fadeOut: 0.1, wrap: 0.9, gloss: 1, soften: 1, relative: true, shade: [0.7, 0.75, 0.8] },
  juice: { tile: TILE.drop, orient: 'streak', hit: 'settle', life: [1.6, 2.6], size: [0.034, 0.075], gravity: 9.8, stretch: 0.014, fadeOut: 0.75, wrap: 0.45, gloss: 1.7, relative: true, shade: [0.42, 0.32, 0.45], splat: [TILE.splat, 2.6] },
  // solids
  berry: { tile: TILE.drop, hit: 'bounce', life: [1.3, 2.2], size: [0.036, 0.05], gravity: 9.8, bounce: 0.4, pop: 0.6, fadeOut: 0.85, wrap: 0.4, gloss: 1.8, relative: true, shade: [0.45, 0.4, 0.55] },
  mud: { tile: TILE.clod, hit: 'settle', orient: 'tumble', life: [1.5, 2.8], size: [0.05, 0.13], spin: 9, gravity: 9.8, fadeOut: 0.7, wrap: 0.45, gloss: 0.12, relative: true, shade: [0.5, 0.46, 0.44], splat: [TILE.splat, 1.9] },
  leaf: { tile: TILE.leaf, variants: 2, orient: 'tumble', hit: 'settle', life: [2.8, 4.8], size: [0.11, 0.19], spin: 3.4, gravity: 3.4, drag: 2.4, wind: 0.9, sway: [0.3, 2.6], fadeOut: 0.8, pop: 0.35, wrap: 0.75, gloss: 0.35, rock: 0.6, relative: true, shade: [0.72, 0.66, 0.36] },
  feather: { tile: TILE.feather, orient: 'tumble', hit: 'settle', life: [3.4, 5.4], size: [0.24, 0.36], spin: 1.6, gravity: 2.1, drag: 2.7, wind: 0.5, sway: [0.5, 1.9], fadeOut: 0.85, pop: 0.4, wrap: 0.8, gloss: 0.5, glow: 0.16, rock: 1, shade: [1, 0.62, 0.08] },
  confetti: { tile: TILE.confetti, variants: 3, orient: 'tumble', hit: 'settle', life: [2.6, 4.8], size: [0.06, 0.1], spin: 10, gravity: 3.6, drag: 2.7, wind: 0.7, sway: [0.16, 3.6], fadeOut: 0.85, pop: 0.3, wrap: 0.65, gloss: 1.8, glow: 0.16, relative: true, shade: [0.7, 0.7, 0.7] },
  heart: { tile: TILE.heart, life: [1.1, 1.8], size: [0.14, 0.23], grow: 1.15, spin: 0.35, gravity: -1.1, drag: 1.7, sway: [0.14, 3.4], pop: 1, fadeOut: 0.86, wrap: 0.5, gloss: 2.6, glow: 0.35, relative: true, shade: [0.45, 0.28, 0.34] },
  star: { tile: TILE.star, life: [0.9, 1.5], size: [0.15, 0.25], grow: 1.1, spin: 2.8, gravity: 2.2, drag: 1.7, pop: 1, fadeOut: 0.84, wrap: 0.5, gloss: 1.6, glow: 0.4, relative: true, shade: [0.95, 0.46, 0.12] },
  coin: { tile: TILE.coin, orient: 'coin', hit: 'bounce', life: [1.1, 1.8], size: [0.125, 0.16], spin: 12, gravity: 9.8, bounce: 0.5, pop: 1, fadeOut: 0.88, wrap: 0.35, gloss: 3.6, glow: 0.2, relative: true, shade: [0.7, 0.42, 0.14] },
  ice: { tile: TILE.ice, orient: 'tumble', hit: 'bounce', life: [0.9, 1.7], size: [0.045, 0.11], spin: 10, gravity: 9.8, bounce: 0.34, pop: 0.3, fadeOut: 0.8, wrap: 0.8, gloss: 4, glow: 0.18, glassy: 0.4, relative: true, shade: [0.36, 0.7, 0.95] },
  wood: { tile: TILE.wood, orient: 'tumble', hit: 'bounce', life: [1.4, 2.6], size: [0.09, 0.2], spin: 11, gravity: 9.8, bounce: 0.34, pop: 0.2, fadeOut: 0.86, wrap: 0.25, gloss: 0.25, relative: true, shade: [0.5, 0.4, 0.32] },
  card: { tile: TILE.card, orient: 'tumble', hit: 'settle', life: [1.8, 3.2], size: [0.09, 0.19], spin: 7, gravity: 6.4, drag: 1.5, wind: 0.4, fadeOut: 0.86, pop: 0.2, wrap: 0.3, gloss: 0.1, relative: true, shade: [0.62, 0.52, 0.42] },
} satisfies Record<string, Style>;

export type StyleName = keyof typeof TABLE;
const NAMES = Object.keys(TABLE) as StyleName[];
/** Style name -> row in the texture. */
export const STYLE = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<StyleName, number>;

/** Spawn-time ranges, indexed by STYLE. */
export interface SpawnRange {
  life: [number, number];
  size: [number, number];
  grow: number;
  spin: number;
}
export const SPAWN: SpawnRange[] = NAMES.map((n) => {
  const s: Style = TABLE[n];
  return { life: s.life, size: s.size, grow: s.grow ?? 1, spin: s.spin ?? 0 };
});

const TEXELS = 8;

export function createStyleTexture(): THREE.DataTexture {
  const d = new Float32Array(NAMES.length * TEXELS * 4);
  NAMES.forEach((name, i) => {
    const s: Style = TABLE[name];
    d.set([
      s.tile, s.variants ?? 1, ORIENT[s.orient ?? 'screen'], HIT[s.hit ?? 'none'],
      s.gravity ?? 0, s.drag ?? 0, s.bounce ?? 0, s.stretch ?? 0,
      s.fadeIn ?? 0, s.fadeOut ?? 0.7, s.pop ?? 0, s.curve ?? 1.5,
      s.sway?.[0] ?? 0, s.sway?.[1] ?? 0, s.wind ?? 0, s.soft ?? 0,
      s.add ?? 0, s.glow ?? 0, s.gloss ?? 0, s.wrap ?? 0,
      s.erode ?? 0, s.heat ?? 0, s.soften ?? 0, s.glassy ?? 0,
      ...(s.shade ?? [0.6, 0.6, 0.6]), s.relative ? 1 : 0,
      s.splat?.[0] ?? -1, s.splat?.[1] ?? 1, s.rock ?? 0, s.twinkle ?? 0,
    ], i * TEXELS * 4);
  });
  const t = new THREE.DataTexture(d, TEXELS, NAMES.length, THREE.RGBAFormat, THREE.FloatType);
  t.name = 'fx-styles';
  t.needsUpdate = true;
  return t;
}
