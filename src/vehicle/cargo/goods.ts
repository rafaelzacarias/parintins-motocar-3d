/** Everyday deliveries: propane, water, beer, parcels, flour, medicine, luggage. */
import * as THREE from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { BRASS, CHROME, cloth, IRON, plastic, rope, RUBBER, solidOnly, STEEL, type Model } from './model';
import { curve, D, noise, Sculpt, steps, type Row, type Skin, type V2, type V3 } from './sculpt';

/** Quarter-ellipse profile rows from (r0, y0) to (r1, y1); `bulge` = 1 starts vertical, 0 starts horizontal. */
const arc = (r0: number, y0: number, r1: number, y1: number, n: number, bulge = 1): V2[] =>
  steps(n).map((t) => {
    const a = (t * Math.PI) / 2, s = Math.sin(a), c = 1 - Math.cos(a);
    return bulge ? [lerp(r0, r1, c), lerp(y0, y1, s)] : [lerp(r0, r1, s), lerp(y0, y1, c)];
  });

// ---------------------------------------------------------------- botijão

const GAS_PAINT = [0x1f63c9, 0xf26d13, 0xc3c9cf, 0x24944f];

export function botijao(v: number): Model {
  const s = new Sculpt();
  const color = GAS_PAINT[v % 4];
  const seal = [0xffd21f, 0x2f7fe8, 0xe2231a, 0xffffff][v % 4];
  const offset = v * 3.71;
  const paint: Skin = {
    color, tint: v % 4 === 2 ? 0x8a6a50 : 0xa1978c, rough: 0.34, metal: v % 4 === 2 ? 0.55 : 0.12, det: D.scuff, amt: 0.2,
    paint: (p) => {
      p.dx += offset;
      p.dy += offset * 0.7;
      const base = 1 - smoothstep(0.03, 0.12, p.y), belly = 1 - smoothstep(0.004, 0.035, Math.abs(p.y - 0.168));
      p.amt = 0.22 + 0.2 * base + 0.15 * belly + 0.22 * noise(p.x * 9 + offset, p.y * 9, p.z * 9);
      p.mix(0x4a2f1f, 0.34 * base).mul(1 - 0.1 * belly);
    },
  };
  // Foot ring with a rolled lip, then the two pressed halves and their weld bead.
  s.lathe([[0.122, 0.004], [0.13, 0], [0.138, 0.004], [0.139, 0.012], [0.131, 0.02], [0.131, 0.05], [0.14, 0.066]], 36, paint);
  s.lathe([
    [0, 0.034], ...arc(0.06, 0.036, 0.1785, 0.104, 7, 0).slice(1), [0.1785, 0.157],
    [0.1785, 0.159, 1], [0.1825, 0.162], [0.184, 0.168], [0.1825, 0.174], [0.1785, 0.177], [0.1785, 0.178, 1],
    ...arc(0.1785, 0.305, 0.035, 0.396, 9), [0, 0.398],
  ], 44, paint);

  // Collar: pressed steel wall with two hand openings and rolled edges.
  const rc = 0.099, open = (h: number) => 0.8 + 0.42 * Math.abs(2 * h - 1) ** 5;
  s.lathe([[rc + 0.004, 0.362], [rc, 0.372], [rc, 0.408]], 40, paint);
  s.lathe([[rc - 0.004, 0.408], [rc - 0.004, 0.372]], 40, paint);
  for (const c of [0, Math.PI]) {
    for (const [dr, side] of [[0, 'out'], [-0.004, 'in']] as const) {
      s.grid(steps(10, -1, 1), steps(8), (u, h, p) => {
        const a = c + u * open(h), r = rc + dr;
        p.set(Math.sin(a) * r, lerp(0.406, 0.486, h), Math.cos(a) * r);
      }, { ...paint, det: D.scuff }, side === 'out' ? 'keep' : 'in');
    }
  }
  for (const c of [Math.PI / 2, -Math.PI / 2]) {
    const rim: V3[] = [];
    for (let i = 0; i < 28; i++) {
      const t = (i / 28) * TAU, h = 0.5 + 0.5 * clamp(Math.sin(t) * 1.25, -1, 1);
      const a = c + clamp(Math.cos(t) * 1.25, -1, 1) * (Math.PI / 2 - open(0.5 + (h - 0.5) * 0.86));
      rim.push([Math.sin(a) * (rc - 0.002), lerp(0.408, 0.48, h), Math.cos(a) * (rc - 0.002)]);
    }
    s.tube(rim, 0.0042, paint, { closed: true, seg: 6, n: 56 });
  }
  const ring = (y: number): V3[] => steps(16).slice(0, 16).map((t) => [Math.sin(t * TAU) * (rc - 0.002), y, Math.cos(t * TAU) * (rc - 0.002)]);
  s.tube(ring(0.49), 0.0085, paint, { closed: true, seg: 8, n: 40 });

  // Valve: hex nut, body, side outlet, tamper seal with its tear-off tab.
  s.lathe([[0.026, 0.392], [0.026, 0.412], [0.022, 0.415], [0, 0.415]], 6, { ...BRASS, flat: true });
  s.lathe([[0.015, 0.412], [0.015, 0.43], [0.019, 0.433], [0.019, 0.446], [0, 0.447]], 14, BRASS);
  s.tube([[0.01, 0.428, 0], [0.043, 0.428, 0]], 0.0085, BRASS, { seg: 10 });
  s.tube([[-0.01, 0.426, 0], [-0.03, 0.426, 0]], 0.007, BRASS, { seg: 6 });
  s.lathe([[0.0215, 0.436], [0.0225, 0.44], [0.0215, 0.466], [0.017, 0.472], [0, 0.473]], 16, plastic(seal, 0.28));
  s.ribbon([[0.02, 0.462, 0.006], [0.038, 0.458, 0.014], [0.05, 0.436, 0.022], [0.056, 0.412, 0.03]], [0, 0.4, 1], 0.012, plastic(seal, 0.3), 6);

  for (const a of [0, Math.PI]) {
    s.decalCyl('gas', 0.1797, 0.187, 0.297, a, 0.232, { ...paint, rough: 0.5 }, 14);
    s.decalCyl('boto', 0.1797, 0.112, 0.153, a, 0.17, { ...paint, rough: 0.5 }, 10);
  }
  return solidOnly(s, { reach: 0.035 });
}

// ---------------------------------------------------------------- galão

export function galao(): Model {
  const s = new Sculpt(), c = new Sculpt();
  const rib = (y: number) => {
    return (y > 0.05 && y < 0.135) || (y > 0.265 && y < 0.35) ? 0.0065 * (0.5 - 0.5 * Math.cos((y - 0.05) * (TAU / 0.0425))) : 0;
  };
  const shell: V2[] = [
    [0, 0.012], [0.09, 0.006], ...arc(0.112, 0.002, 0.138, 0.03, 4, 0),
    ...steps(24, 0.04, 0.355).map((y): V2 => [0.138 - rib(y), y]),
    ...arc(0.138, 0.36, 0.036, 0.448, 9), [0.03, 0.458], [0.03, 0.478],
  ];
  const level = 0.402;
  const water: Row[] = [...shell.filter(([, y]) => y < level).map(([r, y]): Row => [Math.max(0, r - 0.005), y + 0.004]), [0.112, level, 1], [0, level]];
  const skin: Skin = { color: 0x5fb4f7, rough: 0.09, alpha: 0.2, sheen: 0.3, tint: 0xd8f0ff };
  const deep: Skin = { color: 0x1d78dc, rough: 0.12, alpha: 0.44, glow: 0.12, paint: (p) => p.mix(0x7fd0ff, smoothstep(0.1, 0.4, p.y) * 0.6) };
  // Painter's order inside one draw call: far shell, water, near shell.
  c.lathe(shell, 24, skin, { side: 'in' }).lathe(water, 20, deep).lathe(shell, 24, skin);

  s.lathe([[0.0375, 0.462], [0.039, 0.466], [0.039, 0.488], [0.035, 0.496], [0.02, 0.499], [0, 0.4995]], 24, plastic(0xf4f8fb, 0.3));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    s.tube([[Math.sin(a) * 0.0393, 0.467, Math.cos(a) * 0.0393], [Math.sin(a) * 0.0393, 0.486, Math.cos(a) * 0.0393]], 0.0016, plastic(0xffffff), { seg: 4 });
  }
  s.lathe([[0.034, 0.446], [0.0405, 0.45], [0.0405, 0.459], [0.036, 0.462]], 24, plastic(0x0f4fc4));
  s.ribbon([[0.04, 0.455, 0.006], [0.056, 0.448, 0.012], [0.064, 0.43, 0.016]], [0, 0.3, 1], 0.012, plastic(0x0f4fc4), 4);
  // Moulded bottom ring reads as solid blue plastic.
  s.lathe([[0.11, 0.001], [0.128, 0.001], [0.1385, 0.018], [0.1385, 0.024]], 36, plastic(0x2f7fd6, 0.2));
  for (const a of [0, Math.PI]) {
    s.decalCyl('igarape', 0.1392, 0.139, 0.262, a, 0.156, { color: 0xf4fbff, rough: 0.35 }, 12);
    s.grid(steps(10), [0, 1], (u, h, p) => {
      const t = a + ((u - 0.5) * 0.156) / 0.1385;
      p.set(Math.sin(t) * 0.1385, lerp(0.139, 0.262, h), Math.cos(t) * 0.1385);
    }, { color: 0xdfeefa, rough: 0.6 }, 'in');
  }
  return { parts: [{ geo: s.build({ reach: 0.02 }) }, { geo: c.build({ ao: 0 }), clear: true }], tied: 0.45 };
}

// ---------------------------------------------------------------- engradado

/** Two dozen in a plastic crate. Their necks stand clear of the walls: from the saddle to the pavement, everybody counts them. */
export function engradado(v: number): Model {
  const s = new Sculpt();
  const W = 0.49, Z = 0.35, H = 0.225;
  const color = [0xffb81c, 0xd7241a][v % 2];
  const shell: Skin = { ...plastic(color, 0.36), tint: 0xfff3dc, det: D.scuff, amt: 0.1, paint: (p) => p.mul(0.82 + 0.18 * smoothstep(0, 0.06, p.y)) };
  s.rbox(0, 0, 0, W - 0.02, 0.014, Z - 0.02, 0.004, shell);
  for (const x of [1, -1]) for (const z of [1, -1]) s.rbox(x * (W / 2 - 0.019), 0, z * (Z / 2 - 0.019), 0.038, H + 0.01, 0.038, 0.011, shell);
  for (const k of [1, -1]) {
    // Long walls: a solid panel for the label, barred windows either side of it.
    const z = k * (Z / 2 - 0.007);
    s.rbox(0, 0.002, z, W - 0.05, 0.036, 0.013, 0.004, shell);
    s.rbox(0, H - 0.034, z, W - 0.03, 0.036, 0.018, 0.007, shell);
    s.rbox(0, 0.03, z, 0.36, H - 0.05, 0.01, 0.003, shell);
    for (const x of [0.2, -0.2]) s.rbox(x, 0.03, z, 0.012, H - 0.05, 0.01, 0.003, shell, { round: 1 });
    s.push(0, 0.112, k * (Z / 2 - 0.0008), 0, k > 0 ? 0 : Math.PI).decal('penultima', 0.342, 0.134, { color: 0xffffff, alpha: 0, rough: 0.4 }).pop();
    // Short walls: the bar everybody lifts it by.
    const x = k * (W / 2 - 0.007);
    s.rbox(x, 0.002, 0, 0.013, 0.14, Z - 0.05, 0.004, shell);
    for (const q of [1, -1]) s.rbox(x, 0.13, q * (Z / 2 - 0.066), 0.013, H - 0.15, 0.062, 0.004, shell, { round: 1 });
    s.rbox(k * (W / 2 - 0.008), H - 0.032, 0, 0.021, 0.034, Z - 0.03, 0.01, shell);
  }
  const wall: Skin = { ...plastic(color, 0.5), paint: (p) => p.mul(0.55) };
  for (let i = 1; i < 6; i++) s.rbox((i - 3) * 0.0755, 0.014, 0, 0.004, 0.12, Z - 0.03, 0.001, wall, { round: 1 });
  for (let j = 1; j < 4; j++) s.rbox(0, 0.014, (j - 2) * 0.08, W - 0.03, 0.12, 0.004, 0.001, wall, { round: 1 });

  const amber: Skin = { color: 0x7a3a0c, tint: 0xffc06a, rough: 0.08, sheen: 0.55, paint: (p) => p.mix(0xc8701a, 0.55 * smoothstep(0.17, 0.25, p.y)) };
  const foil: Skin = { color: v % 2 ? 0xffd23c : 0xe8e2d2, rough: 0.25, metal: 0.5 };
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    s.push((i - 2.5) * 0.0755, 0, (j - 1.5) * 0.08);
    s.lathe([[0.0335, 0.1], [0.0335, 0.158], [0.0305, 0.183], [0.0195, 0.212], [0.0145, 0.236], [0.0135, 0.272]], 10, amber);
    s.lathe([[0.0212, 0.2095], [0.0156, 0.234], [0.0145, 0.246]], 10, foil);
    s.lathe([[0.0162, 0.27], [0.0172, 0.273], [0.016, 0.284], [0.0118, 0.288], [0, 0.2885]], 12, { color: (i + j) % 7 === 3 ? 0x1f63c9 : v % 2 ? 0xffc21c : 0xd7241a, rough: 0.25, metal: 0.35, flat: true });
    s.pop();
  }
  return solidOnly(s, { reach: 0.03 });
}

// ---------------------------------------------------------------- caixa

export function caixa(v: number): Model {
  const s = new Sculpt();
  const W = 0.45, H = 0.378, Z = 0.45;
  const card: Skin = { color: [0xc79a63, 0xbd8d55, 0xd0a670][v % 3], tint: 0x8f6536, rough: 0.9, det: D.grain, amt: 0.55 };
  const dent = (x: number, y: number, z: number) => 0.01 * (noise(x * 7 + v * 5, y * 7, z * 7) - 0.5);
  const shape = (p: THREE.Vector3) => {
    const bx = 1 - (p.x / (W / 2)) ** 2, by = 1 - (p.y / (H / 2)) ** 2, bz = 1 - (p.z / (Z / 2)) ** 2;
    const n = dent(p.x, p.y, p.z);
    if (Math.abs(p.z) > Z / 2 - 0.004) p.z += Math.sign(p.z) * (0.008 * bx * by + n);
    if (Math.abs(p.x) > W / 2 - 0.004) p.x += Math.sign(p.x) * (0.008 * bz * by + n);
    // One crushed lower corner.
    const k = smoothstep(0.17, 0.03, Math.hypot(p.x - W / 2, p.y + H / 2, p.z - Z / 2));
    p.x -= 0.02 * k;
    p.z -= 0.016 * k;
  };
  s.rbox(0, 0, 0, W, H, Z, 0.007, {
    ...card,
    paint: (p) => p.mix(0x7c5430, 0.45 * (1 - smoothstep(0, 0.05, p.y)) + 0.3 * smoothstep(0.55, 0.8, noise(p.x * 11, p.y * 11, p.z * 11))),
  }, { div: [8, 7, 8], round: 1, warp: shape });

  // Flaps: outer pair meets over the middle, slightly sprung; the dark gap is the box interior.
  s.rbox(0, H - 0.004, 0, W - 0.03, 0.004, 0.02, 0.001, { color: 0x3b2614, rough: 1 }, { round: 1 });
  for (const k of [1, -1]) {
    s.push(0, H + 0.001, (k * Z) / 2, k * -0.028);
    s.rbox(0, 0, (-k * (Z / 2 - 0.002)) / 2, W - 0.004, 0.0045, Z / 2 - 0.003, 0.0018, card, { round: 1, div: [4, 1, 2] });
    s.rbox(0, 0.0004, -k * (Z / 2 - 0.004), W - 0.006, 0.0038, 0.002, 0.0005, { color: 0x8a6237, rough: 1 }, { round: 1 });
    s.pop();
  }
  const top = H + 0.0125;
  const tape: Skin = { color: 0xd7a252, rough: 0.16, tint: 0xfff0cf, sheen: 0.35 };
  const strip = (w: number, along: 'x' | 'z') => {
    const half = (along === 'x' ? W : Z) / 2 + 0.0035, drop = 0.105;
    const rows: V2[] = [[-half - 0.006, top - drop], [-half - 0.0035, top - 0.03], [-half, top - 0.006], [-half + 0.008, top], [-0.1, top + 0.001], [0, top + 0.0005], [0.1, top + 0.001], [half - 0.008, top], [half, top - 0.006], [half + 0.0035, top - 0.03], [half + 0.006, top - drop]];
    s.grid([-0.5, 0, 0.5], steps(rows.length - 1), (u, _v, p, _i, j) => {
      const [a, y] = rows[j], ragged = j === 0 || j === rows.length - 1 ? 0.003 * Math.sin(u * 40) : 0;
      if (along === 'x') p.set(a, y + ragged, u * w);
      else p.set(u * w, y + ragged, a);
    }, tape);
  };
  strip(0.058, 'x');
  if (v % 3 !== 1) strip(0.05, 'z');
  else {
    const pack = rope(0.0035, 1.7);
    for (const o of [-0.1, 0.1]) {
      const h = W / 2 + 0.011, y0 = -0.001, y1 = top + 0.004;
      s.tube([[o, y0, h], [o, H / 2, h + 0.002], [o, y1, h - 0.006], [o, y1, 0], [o, y1, -h + 0.006], [o, H / 2, -h - 0.002], [o, y0, -h]], 0.0035, pack, { seg: 6, n: 36 });
    }
  }

  const print = (name: 'fragil' | 'cima' | 'envio', x: number, y: number, w: number, h: number, rot: number, on: Skin) => {
    s.push(x, y, Z / 2 + 0.0105, 0, 0, rot).decal(name, w, h, on, 3, 3).pop();
  };
  const sticker: Skin = { color: 0xffffff, rough: 0.35 };
  for (const back of [0, Math.PI]) {
    s.push(0, 0, 0, 0, back);
    s.warp = (p) => {
      p.z += 0.006 * (1 - (p.x / 0.225) ** 2) - 0.004;
    };
    if (back === 0 || v % 3 !== 2) {
      print('fragil', -0.06, 0.225, 0.232, 0.145, back ? 0.05 : -0.06, { ...sticker, color: 0xe2231a });
      print('cima', 0.138, 0.2, 0.1, 0.125, 0, card);
    } else {
      print('envio', -0.05, 0.23, 0.22, 0.138, 0.04, { ...sticker, color: 0xfffdf6 });
      print('cima', 0.138, 0.2, 0.1, 0.125, 0, card);
    }
    s.warp = null;
    s.pop();
  }
  s.push(-W / 2 - 0.0105, 0.2, 0.02, 0, -Math.PI / 2).decal('envio', 0.21, 0.132, { ...sticker, color: 0xfffdf6 }).pop();
  s.push(W / 2 + 0.0105, 0.21, 0, 0, Math.PI / 2).decal('cima', 0.12, 0.15, card).pop();
  return solidOnly(s, { reach: 0.03 });
}

// ---------------------------------------------------------------- farinha

export function farinha(v: number): Model {
  const s = new Sculpt();
  const wx = curve([0, 0.1], [0.03, 0.185], [0.12, 0.207], [0.35, 0.2], [0.55, 0.187], [0.68, 0.14], [0.76, 0.062], [0.8, 0.044], [0.84, 0.05], [0.92, 0.088], [1, 0.108]);
  const wz = curve([0, 0.08], [0.03, 0.15], [0.12, 0.175], [0.35, 0.172], [0.55, 0.156], [0.68, 0.112], [0.76, 0.056], [0.8, 0.042], [0.84, 0.047], [0.92, 0.075], [1, 0.09]);
  const H = 0.615;
  const shape = (u: number, h: number, p: THREE.Vector3, grow = 0) => {
    const a = u * TAU, sn = Math.sin(a), cs = Math.cos(a);
    const e = lerp(0.72, 1, smoothstep(0.5, 0.78, h));
    const gather = smoothstep(0.42, 0.76, h), ruff = smoothstep(0.82, 1, h);
    const pleat = 1 + 0.085 * gather * Math.cos(13 * a + 2.2 * noise(h * 4, u * 6)) * (1 - ruff * 0.2) + 0.13 * ruff * Math.sin(9 * a + 1);
    const sag = 1 + 0.045 * (noise(cs * 2.2 + 7, h * 6, sn * 2.2 + v) - 0.5) + 0.02 * Math.sin(h * 34 + sn * 3) * smoothstep(0.02, 0.1, h) * (1 - smoothstep(0.12, 0.3, h));
    p.set(Math.sign(sn) * Math.abs(sn) ** e * (wx(h) * pleat * sag + grow), h * H + 0.012 * ruff * Math.sin(4 * a), Math.sign(cs) * Math.abs(cs) ** e * (wz(h) * pleat * sag + grow));
  };
  const sack = cloth(0xf0e2c4, 0xbfa57c, 0.65);
  s.grid(steps(60), [0, 0.012, 0.03, 0.06, 0.1, 0.16, 0.24, 0.33, 0.42, 0.5, 0.57, 0.63, 0.68, 0.72, 0.755, 0.785, 0.81, 0.84, 0.88, 0.93, 1], (u, h, p) => shape(u, h, p), {
    ...sack,
    paint: (p) => p.mix(0x9a7f55, 0.4 * (1 - smoothstep(0, 0.09, p.v)) + 0.32 * smoothstep(0.62, 0.8, p.v) * (1 - smoothstep(0.82, 0.9, p.v))),
  });
  // Inside of the ruff, with golden flour showing.
  s.grid(steps(40), [0.84, 0.9, 1], (u, h, p) => { shape(u, h, p, -0.004); }, { ...sack, color: 0xcbb68f }, 'in');
  s.ell(0, H * 0.86, 0, 0.052, 0.02, 0.045, { color: 0xf0b93a, tint: 0xa86c12, rough: 1, det: D.grain, amt: 0.9 }, { seg: 14, rows: 6 });
  // Printed roundel follows the cloth on both faces.
  for (const c of [0, 0.5]) {
    s.grid(steps(16), steps(12), (u, h, p) => shape(c + (u - 0.5) * 0.27, 0.13 + h * 0.46, p, 0.0022), sack, 'keep', 'farinha');
  }
  const cord: Skin = { ...rope(0.0055, 0.3, 0xe03022, 0x6d0d0a) };
  for (const y of [0.488, 0.499]) s.tube(steps(12).slice(0, 12).map((t): V3 => [Math.sin(t * TAU) * 0.049, y + 0.003 * Math.sin(t * TAU * 2), Math.cos(t * TAU) * 0.046]), 0.0055, cord, { closed: true, seg: 7 });
  s.tube([[0, 0.494, 0.05], [0.045, 0.515, 0.074], [0.075, 0.49, 0.082], [0.03, 0.482, 0.064], [0, 0.494, 0.052], [-0.045, 0.514, 0.074], [-0.07, 0.486, 0.08], [-0.03, 0.48, 0.062], [0, 0.494, 0.05]], 0.0045, cord, { seg: 6, n: 40 });
  s.tube([[0.004, 0.49, 0.054], [0.022, 0.455, 0.092], [0.028, 0.41, 0.128]], 0.0042, cord, { seg: 6 });
  s.tube([[-0.004, 0.49, 0.054], [-0.03, 0.45, 0.088], [-0.03, 0.385, 0.137]], 0.0042, cord, { seg: 6 });
  // Bottom corners gathered like ears.
  s.twin(() => s.ell(0.176, 0.022, 0.06, 0.03, 0.02, 0.035, sack, { seg: 8 }));
  return { ...solidOnly(s, { reach: 0.035 }), tied: 0.45 };
}

// ---------------------------------------------------------------- remédio

export function remedio(): Model {
  const s = new Sculpt();
  const shell: Skin = { color: 0xf5f8f8, rough: 0.3, tint: 0xa8b2b0, det: D.scuff, amt: 0.13 };
  const green = plastic(0x0c8f49, 0.3);
  s.rbox(0, 0.008, 0, 0.4, 0.205, 0.3, 0.035, { ...shell, paint: (p) => p.mul(0.86 + 0.14 * smoothstep(0, 0.05, p.y)) }, { round: 4, div: [2, 2, 2], warp: (p) => { p.x *= 0.955 + p.y * 0.22; p.z *= 0.955 + p.y * 0.22; } });
  s.rbox(0, 0.204, 0, 0.408, 0.012, 0.308, 0.006, green, { round: 2 });
  s.rbox(0, 0.214, 0, 0.418, 0.062, 0.318, 0.026, shell, { round: 4, div: [3, 1, 3], warp: (p) => { if (p.y > 0) p.y += 0.006 * (1 - (p.x / 0.2) ** 2); } });
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) s.rbox(x * 0.15, 0, z * 0.1, 0.04, 0.014, 0.04, 0.006, RUBBER);
  // Carry handle with a soft grip, resting over the lid.
  s.twin(() => {
    s.lathe([[0.02, 0], [0.02, 0.006], [0.014, 0.011], [0, 0.011]], 16, green);
    s.push(0.207, 0.19, 0, 0, 0, -Math.PI / 2).lathe([[0.021, 0], [0.021, 0.008], [0.014, 0.013], [0, 0.013]], 16, green).pop();
  });
  s.tube([[0.214, 0.19, 0], [0.217, 0.27, 0], [0.19, 0.3, 0], [0, 0.306, 0], [-0.19, 0.3, 0], [-0.217, 0.27, 0], [-0.214, 0.19, 0]], 0.0095, green, { seg: 10, n: 40 });
  s.tube([[-0.07, 0.3055, 0], [0, 0.307, 0], [0.07, 0.3055, 0]], (t) => 0.0135 + 0.0012 * Math.cos(t * 50), RUBBER, { seg: 12, n: 24 });
  const cross = (k: number, t = 0.34): V2[] => ([[1, -t], [1, t], [t, t], [t, 1], [-t, 1], [-t, t], [-1, t], [-1, -t], [-t, -t], [-t, -1], [t, -1], [t, -t]] as V2[]).map(([x, y]) => [x * k, y * k]);
  for (const a of [0, Math.PI]) {
    s.push(0, 0, 0, 0, a);
    s.push(0, 0.215, 0.148, Math.PI / 2 - 0.02).lathe([[0.062, 0], [0.062, 0.006], [0.058, 0.009], [0, 0.009]], 32, plastic(0xffffff, 0.25)).pop();
    s.push(0, 0.215, 0.158).puff(cross(0.05), 0.008, { color: 0x0ba54f, rough: 0.22, glow: 0.12 }, { rings: 3, skirt: 0.004 }).pop();
    s.push(0, 0.079, 0.1475, -0.035).decal('remedio', 0.25, 0.078, shell).pop();
    s.pop();
  }
  s.rbox(0.135, 0.12, 0.146, 0.062, 0.036, 0.014, 0.005, plastic(0x26343a, 0.4));
  s.push(0.135, 0.138, 0.1605).decal('lcd', 0.05, 0.025, { color: 0x06281a, rough: 0.12, glow: 0.8 }).pop();
  s.twin(() => {
    s.rbox(0.125, 0.193, 0.158, 0.034, 0.044, 0.012, 0.005, { ...STEEL, rough: 0.25 });
    s.rbox(0.125, 0.19, 0.166, 0.022, 0.016, 0.008, 0.003, green);
  });
  return solidOnly(s, { reach: 0.03 });
}

// ---------------------------------------------------------------- mala

const SUITCASE = [0x13a89e, 0xe8412f, 0xf7b519, 0x3557c9];

export function mala(v: number): Model {
  const s = new Sculpt();
  const color = SUITCASE[v % 4], dark = [0x0a5d58, 0x861a12, 0x9a5f06, 0x14235e][v % 4];
  const W = 0.44, H = 0.555, Z = 0.22, y0 = 0.045;
  const hard: Skin = { color, tint: 0xeee6da, rough: 0.27, metal: 0.05, det: D.scuff, amt: 0.17, paint: (p) => { p.dx += v * 2.3; p.mul(0.84 + 0.16 * smoothstep(0.03, 0.16, p.y)); } };
  // Two ribbed shells and the zip between them.
  s.rbox(0, y0, 0, W, H, Z, 0.055, hard, {
    round: 3, div: [34, 4, 1],
    warp: (p) => {
      const rib = Math.abs(p.x) < 0.158 ? 0.5 + 0.5 * Math.cos(p.x * (TAU / 0.0395)) : 0;
      const face = smoothstep(0.075, 0.1, Math.abs(p.z)) * smoothstep(0.272, 0.225, Math.abs(p.y));
      p.z += Math.sign(p.z) * (0.0085 * rib * face + 0.004 * (1 - (p.y / (H / 2)) ** 2));
      const seam = smoothstep(0.012, 0.004, Math.abs(p.z));
      p.x *= 1 - 0.018 * seam;
      p.y *= 1 - 0.012 * seam;
    },
  });
  const loop: V3[] = [];
  const hw = W / 2 - 0.001, hh = H / 2 - 0.001, r = 0.055;
  for (const [cx, cy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 4; i++) {
    const a = ((a0 + i / 4) * Math.PI) / 2;
    loop.push([cx * (hw - r) + Math.cos(a) * r, y0 + H / 2 + cy * (hh - r) + Math.sin(a) * r, 0]);
  }
  s.tube(loop, 0.0055, { color: 0x16161a, rough: 0.6 }, { closed: true, seg: 6, n: 72 });
  s.tube(loop.map(([x, y]): V3 => [x * 1.004, y, 0]), 0.0035, { ...CHROME, det: D.rope, amt: 0.8, rep: [1, 130], cell: 0.002 }, { closed: true, seg: 6, n: 72 });
  s.push(W / 2 + 0.008, y0 + 0.4, 0, 0, 0, 0.2).rbox(0, -0.03, 0, 0.004, 0.032, 0.012, 0.002, CHROME).pop();

  // Corner guards, wheels, feet, telescopic handle.
  for (const x of [1, -1]) for (const z of [1, -1]) {
    s.ell(x * (W / 2 - 0.034), y0 + 0.034, z * (Z / 2 - 0.034), 0.041, 0.041, 0.041, plastic(dark, 0.35), { seg: 12 });
    s.rbox(x * 0.168, 0.026, z * 0.072, 0.04, 0.03, 0.04, 0.01, plastic(0x22242a));
    for (const k of [1, -1]) s.push(x * 0.168 + k * 0.009, 0.024, z * 0.072, 0, 0, Math.PI / 2).lathe([[0, -0.006], [0.02, -0.006], [0.024, -0.003], [0.024, 0.003], [0.02, 0.006], [0, 0.006]], 14, RUBBER).pop();
  }
  const zh = -0.055;
  s.twin(() => {
    s.tube([[0.07, y0 + H - 0.01, zh], [0.07, 0.655, zh]], 0.0065, CHROME, { seg: 8, caps: false });
    s.rbox(0.07, y0 + H - 0.004, zh, 0.03, 0.01, 0.026, 0.004, plastic(0x22242a));
  });
  s.rbox(0, 0.648, zh, 0.17, 0.028, 0.026, 0.0125, { ...RUBBER, rough: 0.55 }, { round: 3 });
  s.tube([[-0.055, y0 + H - 0.002, 0.045], [-0.05, y0 + H + 0.024, 0.045], [0, y0 + H + 0.03, 0.045], [0.05, y0 + H + 0.024, 0.045], [0.055, y0 + H - 0.002, 0.045]], 0.0085, plastic(dark, 0.4), { seg: 8, n: 20 });
  s.rbox(-W / 2 - 0.006, y0 + 0.3, 0, 0.012, 0.05, 0.036, 0.004, { ...CHROME, rough: 0.25 });

  // Airline tag and a well-travelled set of stickers.
  s.push(0.04, y0 + H + 0.004, 0.056, 0.5, 0.3, 0.2);
  s.ribbon([[0, 0, 0], [0.012, -0.02, 0.012], [0.02, -0.06, 0.012], [0.022, -0.12, 0.004]], [1, 0, 0.2], 0.03, plastic([0xffd23c, 0xffffff, 0xe2231a, 0xffd23c][v % 4], 0.5), 6);
  s.pop();
  const put = (name: 'stAmazonia' | 'stParintins' | 'stManaus' | 'stTucano', x: number, y: number, w: number, h: number, rot: number) => {
    s.push(x, y, Z / 2 + 0.0145, 0, 0, rot).decal(name, w, h, { alpha: 0, rough: 0.32 }).pop();
  };
  for (const a of [0, Math.PI]) {
    s.push(0, 0, 0, 0, a);
    const k = (v + (a ? 2 : 0)) % 4;
    put('stAmazonia', k % 2 ? 0.095 : -0.1, 0.46, 0.13, 0.13, 0.12 * (k - 1.5));
    put('stParintins', k % 2 ? -0.045 : 0.055, 0.31, 0.19, 0.095, k < 2 ? -0.13 : 0.1);
    put('stManaus', k < 2 ? -0.09 : 0.09, 0.185, 0.14, 0.096, k % 2 ? 0.16 : -0.09);
    put('stTucano', k < 2 ? 0.11 : -0.11, k % 2 ? 0.2 : 0.44, 0.092, 0.106, k % 2 ? -0.2 : 0.14);
    s.pop();
  }
  s.twin(() => s.rbox(0.13, y0 - 0.012, 0, 0.018, 0.014, 0.05, 0.005, IRON));
  return { ...solidOnly(s, { reach: 0.03 }), tied: 0.61 };
}
