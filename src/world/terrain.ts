import { clamp, gauss, smoothstep } from '../core/math';

/** Water surface height of the Amazon and every connected lake. */
export const WATER_Y = 0;

/** Shared by the waterfront meshes, navigation and passengers' feet. */
export const QUAY = 1.2;
export const DOCK = { x0: -56, x1: 56, z0: -68.6, z1: -59, top: 1.25, halfRamp: 3.25 };
export const MARKET_FLOOR = 0.16;

/** Height relative to the promenade, with eased ends at the hinge and landing. */
export function gangwayY(z: number, edge: number, water: number): number {
  const z0 = edge + 0.5, z1 = DOCK.z1 - 0.7;
  const t = clamp((z0 - z) / (z0 - z1)), e = 0.09;
  const ease = t < e ? (t * t) / (2 * e) : t > 1 - e ? 1 - e - ((1 - t) * (1 - t)) / (2 * e) : t - e / 2;
  return 0.03 + (water + DOCK.top + 0.02) * ease / (1 - e);
}

/** Centre line of the riverfront avenue. */
export const orlaZ = (x: number) => 24 + 15 * Math.sin(x / 165);

/** North edge of the plateau (top of the river wall). Bulges out under the port and the market. */
export const bankZ = (x: number) => orlaZ(x) - 18 - 26 * plateauBulge(x, -170, 66) - 27 * plateauBulge(x, 84, 40);

/** West shore of the Francesa lagoon. */
export const lagoonX = (z: number) => 458 + 7 * Math.sin(z / 55 + 0.4);

const plateauBulge = (x: number, c: number, half: number) => 1 - smoothstep(half, half + 22, Math.abs(x - c));

interface Flat {
  x: number;
  z: number;
  hx: number;
  hz: number;
  feather: number;
  y: number;
}

/** Terrain pads that must be level for landmarks. Applied in order. */
export const FLATS: Flat[] = [
  { x: 0, z: 142, hx: 80, hz: 36, feather: 26, y: 9.6 },
  { x: 0, z: 494, hx: 82, hz: 72, feather: 24, y: 8.2 },
  { x: -350, z: 299, hx: 80, hz: 30, feather: 18, y: 6.4 },
  { x: 350, z: 299, hx: 80, hz: 30, feather: 18, y: 6.4 },
  { x: -210, z: 690, hx: 262, hz: 30, feather: 34, y: 6.6 },
  { x: -262, z: 634, hx: 46, hz: 28, feather: 20, y: 6.6 },
  { x: -170, z: -10, hx: 74, hz: 20, feather: 14, y: 7.2 },
  { x: 84, z: 2, hx: 46, hz: 20, feather: 14, y: 7.2 },
  { x: -306, z: 455, hx: 32, hz: 26, feather: 16, y: 7.0 },
  { x: -218, z: 455, hx: 34, hz: 28, feather: 14, y: 7.3 },
  { x: 218, z: 455, hx: 34, hz: 28, feather: 14, y: 7.3 },
  { x: 218, z: 143, hx: 34, hz: 28, feather: 14, y: 7.4 },
  { x: -218, z: 143, hx: 34, hz: 28, feather: 14, y: 5.6 },
  { x: 132, z: 377, hx: 34, hz: 28, feather: 14, y: 7.6 },
  { x: -521, z: 700, hx: 17, hz: 21, feather: 16, y: 7.2 },
  { x: -124, z: 796, hx: 21, hz: 17, feather: 16, y: 7.2 },
  { x: 137, z: 713, hx: 21, hz: 19, feather: 16, y: 7.3 },
];

/** Lake Macurany / Balneario Cantagalo, to the south-east. */
export const LAKE = { x: 330, z: 770, rx: 92, rz: 52 };

function rolling(x: number, z: number): number {
  const rural = smoothstep(585, 660, z);
  return (
    0.55 * Math.sin(x / 41 + 1.3) * Math.sin(z / 47 + 0.4) +
    0.35 * Math.sin(x / 23 - z / 31) +
    rural * (1.5 * Math.sin(x / 29 + 2) * Math.sin(z / 24) + 0.7 * Math.sin(x / 15 + z / 19))
  );
}

/** Height of the bare ground (road level in town). Smooth and cheap: everything samples it. */
export function terrainHeight(x: number, z: number): number {
  let h =
    7 +
    2.6 * gauss(x, z, 0, 150, 150, 120) -
    3.1 * gauss(x, z, -345, 150, 120, 110) -
    3.3 * gauss(x, z, 440, 130, 110, 150) +
    1.2 * gauss(x, z, 0, 490, 170, 120) +
    rolling(x, z);

  for (const f of FLATS) {
    const d = Math.max(Math.abs(x - f.x) - f.hx, Math.abs(z - f.z) - f.hz);
    if (d < f.feather) h += (f.y - h) * (1 - smoothstep(0, f.feather, d));
  }

  // Forest hills close the horizon to the west and south.
  h += 12 * smoothstep(520, 660, -x) + 11 * smoothstep(800, 930, z) * (1 - 0.6 * gauss(x, z, 330, 860, 160, 200));

  // River bank.
  const b = bankZ(x);
  if (z < b + 1) h = Math.min(h, h + (-4 - h) * smoothstep(0, 9, b - z));

  // Francesa lagoon on the eastern edge.
  if (x > 430) {
    const lx = lagoonX(z) + 60 * smoothstep(560, 640, z);
    h += (-3 - h) * smoothstep(lx, lx + 15, x);
  }

  // The bank dips under both arms of the boardwalk so planks never sink into it.
  if (x > 446 && x < 486) {
    const d = Math.min(Math.abs(z - 107), Math.abs(z - 185.5));
    if (d < 10) h = Math.min(h, h + (deckHeight(x, z) - 0.35 - h) * (1 - smoothstep(6, 10, d)));
  }

  // Lake with a sandy bowl.
  const r = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  if (r < 1.55) h += (-2.6 - h) * (1 - smoothstep(0.72, 1.5, r));
  return h;
}

export function terrainNormal(x: number, z: number): [number, number, number] {
  const e = 0.8;
  const dx = (terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e);
  const dz = (terrainHeight(x, z + e) - terrainHeight(x, z - e)) / (2 * e);
  const l = 1 / Math.hypot(dx, 1, dz);
  return [-dx * l, l, -dz * l];
}

/** Walking surface of the Francesa boardwalk: leaves the street level and runs flat over the lagoon. */
export const DECK_Y = 2.4;
export const deckHeight = (x: number, z: number) => {
  const t = smoothstep(444, 470, x);
  return terrainHeight(Math.min(x, 446), z) * (1 - t) + DECK_Y * t;
};

export const isWater = (x: number, z: number) => terrainHeight(x, z) < WATER_Y - 0.15;

/** -1 deep in Garantido (red) territory, +1 deep in Caprichoso (blue) territory. */
export const teamBias = (x: number) => clamp(x / 160, -1, 1);
