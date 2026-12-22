/** Tiling ground surfaces painted on canvas: albedo + height and normal + roughness + occlusion, one array layer each. */
import * as THREE from 'three';
import { TAU, clamp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { leaf } from './leafPainter';

export const GROUND_LAYERS = ['grass', 'litter', 'dirt', 'sand', 'mud'] as const;

const N = 512;
type G = CanvasRenderingContext2D;
type RGB = readonly [number, number, number];

const css = (c: RGB, k = 1, a = 1) => `rgba(${clamp(c[0] * k, 0, 255) | 0},${clamp(c[1] * k, 0, 255) | 0},${clamp(c[2] * k, 0, 255) | 0},${a})`;
const blend = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Repeats a drawing across the tile borders so the texture wraps. */
function wrapped(g: G, x: number, y: number, r: number, fn: () => void) {
  for (const ox of [-N, 0, N]) {
    if (x + ox + r < 0 || x + ox - r > N) continue;
    for (const oy of [-N, 0, N]) {
      if (y + oy + r < 0 || y + oy - r > N) continue;
      g.setTransform(1, 0, 0, 1, x + ox, y + oy);
      fn();
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}

function blotches(g: G, rng: Rng, n: number, r: [number, number], cols: RGB[], a: number) {
  for (let i = 0; i < n; i++) {
    const R = rng.range(r[0], r[1]);
    const col = rng.pick(cols);
    const k = a * rng.range(0.4, 1), q = rng.range(0.55, 1), w = rng.range(0, TAU);
    wrapped(g, rng.range(0, N), rng.range(0, N), R, () => {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
      gr.addColorStop(0, css(col, 1, k));
      gr.addColorStop(1, css(col, 1, 0));
      g.rotate(w);
      g.scale(1, q);
      g.fillStyle = gr;
      g.fillRect(-R, -R, R * 2, R * 2);
    });
  }
}

function pebbles(g: G, rng: Rng, n: number, r: [number, number], cols: RGB[]) {
  for (let i = 0; i < n; i++) {
    const R = lerp(r[0], r[1], Math.pow(rng.next(), 2.6));
    const col = rng.pick(cols), w = rng.range(0, TAU), q = rng.range(0.65, 1);
    wrapped(g, rng.range(0, N), rng.range(0, N), R * 2, () => {
      g.fillStyle = 'rgba(40,22,12,0.5)';
      g.beginPath();
      g.ellipse(R * 0.3, R * 0.35, R * 1.05, R * q * 1.05, w, 0, TAU);
      g.fill();
      g.fillStyle = css(col, 0.86);
      g.beginPath();
      g.ellipse(0, 0, R, R * q, w, 0, TAU);
      g.fill();
      g.fillStyle = css(col, 1.16);
      g.beginPath();
      g.ellipse(-R * 0.22, -R * 0.24, R * 0.62, R * q * 0.58, w, 0, TAU);
      g.fill();
    });
  }
}

const painters: Record<(typeof GROUND_LAYERS)[number], (g: G, rng: Rng) => void> = {
  grass(g, rng) {
    g.fillStyle = css([50, 66, 30]);
    g.fillRect(0, 0, N, N);
    blotches(g, rng, 26, [30, 80], [[66, 58, 34], [40, 62, 26], [78, 88, 40]], 0.6);
    const tufts = 430;
    for (let i = 0; i < tufts; i++) {
      const d = i / tufts;
      const x = rng.range(0, N), y = rng.range(0, N);
      const tone = blend([52, 78, 30], [128, 154, 66], clamp(d * 0.62 + rng.range(-0.12, 0.38)));
      const n = rng.int(8, 13), turn = rng.range(0, TAU), size = rng.range(0.7, 1.25);
      // Tufts comb over in one direction; full rosettes would read as stars.
      const blades = Array.from({ length: n }, (_, k) => ({ a: turn + (k / n - 0.5) * 2.1 + rng.range(-0.35, 0.35), l: rng.range(15, 38) * size, b: rng.range(-0.35, 0.35), dry: rng.chance(0.08), k: rng.range(0.82, 1.16) }));
      wrapped(g, x, y, 52, () => {
        for (const q of blades) leaf(g, Math.sin(q.a * 7) * 7, Math.cos(q.a * 5) * 7, q.a, q.l, 1.5, q.b, q.dry ? [172, 156, 92] : blend([26, 42, 18], tone, 0.3 + 0.7 * Math.min(1, q.k)), 0, 0.2);
      });
    }
  },
  litter(g, rng) {
    g.fillStyle = css([50, 37, 25]);
    g.fillRect(0, 0, N, N);
    blotches(g, rng, 30, [30, 80], [[36, 26, 18], [66, 50, 32], [46, 50, 26]], 0.7);
    const cols: RGB[] = [[126, 88, 50], [152, 110, 62], [98, 66, 40], [174, 130, 68], [132, 70, 42], [84, 60, 40], [112, 96, 54]];
    const n = 470;
    for (let i = 0; i < n; i++) {
      const d = i / n;
      const len = rng.range(20, 46), a = rng.range(0, TAU), bend = rng.range(-0.25, 0.25), wid = len * rng.range(0.16, 0.26);
      const col = rng.chance(0.07) ? ([88, 112, 50] as RGB) : rng.pick(cols);
      wrapped(g, rng.range(0, N), rng.range(0, N), 50, () => {
        g.globalAlpha = 0.45;
        leaf(g, 2.5, 3, a, len, wid, bend, [18, 12, 8], 0, 0);
        g.globalAlpha = 1;
        leaf(g, 0, 0, a, len, wid, bend, blend([46, 32, 22], col, 0.42 + d * 0.58), 1.1, 0.22);
      });
    }
    for (let i = 0; i < 26; i++) {
      const a = rng.range(0, TAU), L = rng.range(30, 90);
      wrapped(g, rng.range(0, N), rng.range(0, N), 95, () => {
        for (const [o, c, w] of [[2, 'rgba(16,10,6,.5)', 4], [0, css([104, 84, 62]), 3]] as const) {
          g.strokeStyle = c;
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(o, o);
          g.quadraticCurveTo(Math.cos(a) * L * 0.5 + 5, Math.sin(a) * L * 0.5 - 4, Math.cos(a) * L + o, Math.sin(a) * L + o);
          g.stroke();
        }
      });
    }
  },
  dirt(g, rng) {
    g.fillStyle = css([172, 106, 64]);
    g.fillRect(0, 0, N, N);
    blotches(g, rng, 60, [20, 80], [[194, 126, 78], [146, 84, 50], [184, 116, 66], [162, 102, 70]], 0.55);
    blotches(g, rng, 220, [4, 15], [[206, 140, 92], [134, 76, 46], [188, 118, 72]], 0.5);
    pebbles(g, rng, 320, [1.2, 7.5], [[176, 116, 78], [148, 96, 66], [188, 142, 104], [128, 84, 60], [164, 148, 128]]);
    for (let i = 0; i < 26; i++) {
      const a = rng.range(0, TAU), L = rng.range(10, 24);
      wrapped(g, rng.range(0, N), rng.range(0, N), 26, () => leaf(g, 0, 0, a, L, 2.4, 0.2, rng.chance(0.4) ? [122, 128, 62] : [148, 116, 66], 0, 0.2));
    }
  },
  sand(g, rng) {
    g.fillStyle = css([208, 184, 138]);
    g.fillRect(0, 0, N, N);
    blotches(g, rng, 40, [24, 80], [[222, 200, 156], [188, 162, 118], [214, 188, 148]], 0.5);
    for (let k = 0; k < 15; k++) {
      const y = (k + 0.5) * (N / 15);
      for (const [o, c, w] of [[0, css([178, 152, 110], 1, 0.45), 9], [-7, css([236, 216, 174], 1, 0.4), 7]] as const) {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        for (let x = 0; x <= N; x += 8) {
          const yy = y + o + Math.sin((x / N) * TAU * 2 + k * 1.7) * 7 + Math.sin((x / N) * TAU * 5 + k) * 3;
          x ? g.lineTo(x, yy) : g.moveTo(x, yy);
        }
        g.stroke();
      }
    }
    pebbles(g, rng, 150, [0.9, 4], [[236, 226, 204], [160, 136, 104], [196, 170, 128], [120, 104, 86]]);
  },
  mud(g, rng) {
    g.fillStyle = css([98, 75, 52]);
    g.fillRect(0, 0, N, N);
    blotches(g, rng, 46, [18, 70], [[76, 57, 40], [118, 93, 66], [84, 69, 49], [102, 88, 58]], 0.6);
    blotches(g, rng, 160, [5, 16], [[46, 34, 24], [112, 88, 62]], 0.5);
    pebbles(g, rng, 90, [1, 5], [[104, 86, 66], [70, 54, 42]]);
  },
};

const ROUGH: Record<(typeof GROUND_LAYERS)[number], [number, number]> = { grass: [0.96, 0.86], litter: [0.95, 0.78], dirt: [0.97, 0.88], sand: [0.95, 0.88], mud: [0.38, 0.66] };
const RELIEF: Record<(typeof GROUND_LAYERS)[number], number> = { grass: 2.6, litter: 2.6, dirt: 2.4, sand: 1.8, mud: 1.6 };

export interface GroundTextures {
  albedo: THREE.DataArrayTexture;
  detail: THREE.DataArrayTexture;
  /** Mean linear colour of each layer. */
  mean: THREE.Vector3[];
  noise: THREE.DataTexture;
}

let cached: GroundTextures | null = null;

export function groundTextures(): GroundTextures {
  if (cached) return cached;
  const L = GROUND_LAYERS.length;
  const px = N * N;
  const albedo = new Uint8Array(px * 4 * L), detail = new Uint8Array(px * 4 * L);
  const mean: THREE.Vector3[] = [];
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const h = new Float32Array(px);
  const grainRng = new Rng(9);
  const grains = Float32Array.from({ length: 4099 }, () => (grainRng.next() - 0.5) * 15);
  GROUND_LAYERS.forEach((name, l) => {
    painters[name](g, new Rng(l * 77 + 11));
    const src = g.getImageData(0, 0, N, N).data;
    const base = l * px * 4;
    let lo = 255, hi = 0;
    const sum = [0, 0, 0];
    for (let i = 0, o = 0; i < px; i++, o += 4) {
      const grain = grains[(i * 31 + (i >> 9) * 7) % 4099];
      const r = src[o], gr = src[o + 1], b = src[o + 2];
      const v = r * 0.3 + gr * 0.59 + b * 0.11 + grain;
      h[i] = v;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
      albedo[base + o] = Math.max(0, Math.min(255, r + grain));
      albedo[base + o + 1] = Math.max(0, Math.min(255, gr + grain));
      albedo[base + o + 2] = Math.max(0, Math.min(255, b + grain));
      if (i % 16 === 0) for (let c = 0; c < 3; c++) sum[c] += (src[o + c] / 255) ** 2.2;
    }
    mean.push(new THREE.Vector3(sum[0], sum[1], sum[2]).multiplyScalar(16 / px));
    const span = 255 / Math.max(1, (hi - lo) * 0.82);
    const s = (RELIEF[name] / 255) * 0.9;
    const [r0, r1] = ROUGH[name];
    for (let y = 0; y < N; y++) {
      const row = y * N, down = ((y + 1) % N) * N, up = ((y + N - 1) % N) * N;
      for (let x = 0; x < N; x++) {
        const i = row + x, k = base + i * 4;
        const H = Math.min(255, (h[i] - lo) * span);
        const nx = (h[row + ((x + N - 1) & (N - 1))] - h[row + ((x + 1) & (N - 1))]) * s, ny = (h[up + x] - h[down + x]) * s;
        const il = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
        albedo[k + 3] = H;
        detail[k] = nx * il + 127.5;
        detail[k + 1] = ny * il + 127.5;
        detail[k + 2] = r0 * 255 + (r1 - r0) * H;
        detail[k + 3] = 158 + 97 * Math.min(1, (H * 1.5) / 255);
      }
    }
  });

  const array = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, N, N, L);
    t.format = THREE.RGBAFormat;
    t.type = THREE.UnsignedByteType;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  cached = { albedo: array(albedo, true), detail: array(detail, false), mean, noise: noiseTexture() };
  return cached;
}

/** Two independent channels of tiling fractal value noise. */
function noiseTexture(): THREE.DataTexture {
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  const rng = new Rng(404);
  for (let c = 0; c < 2; c++) {
    const f = new Float32Array(S * S);
    let amp = 1, total = 0;
    for (let cells = 4; cells <= 64; cells *= 2) {
      const grid = Float32Array.from({ length: cells * cells }, () => rng.next());
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x / S) * cells, v = (y / S) * cells;
        const i = Math.floor(u), j = Math.floor(v);
        const fu = u - i, fv = v - j;
        const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
        const at = (a: number, b: number) => grid[((b + cells) % cells) * cells + ((a + cells) % cells)];
        f[y * S + x] += amp * lerp(lerp(at(i, j), at(i + 1, j), su), lerp(at(i, j + 1), at(i + 1, j + 1), su), sv);
      }
      total += amp;
      amp *= 0.55;
    }
    for (let i = 0; i < S * S; i++) data[i * 4 + c] = clamp((f[i] / total - 0.5) * 1.7 + 0.5) * 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
