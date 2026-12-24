/**
 * The driver's face, and the skull that hair and hats are fitted to. Everything about the head is authored in its own frame:
 * origin on top of the neck, +Y up, +Z ahead.
 */
import * as THREE from 'three';
import type { DriverLook } from '../look';
import { type Kit, S, type V3, oval } from './kit';

export const CY = 0.147, CZ = 0.016;
const RX = 0.087, RY = 0.102, RZ = 0.093;

/**
 * Point `t` metres off the bare skull: `a` is the azimuth (0 front, positive to the left), `p` the angle from the crown.
 * Below the widest point `hang` (a half width) makes it fall straight down instead of following the jaw.
 */
export function skull(a: number, p: number, t = 0, hang = 0): THREE.Vector3 {
  const sp = Math.sin(p), cp = Math.cos(p), sa = Math.sin(a), ca = Math.cos(a);
  let r = 1 / Math.hypot((sp * sa) / RX, cp / RY, (sp * ca) / RZ) + t;
  if (hang && p > 1.45) r = Math.max(r, hang / (Math.hypot(sa, ca * 0.9) * sp));
  return new THREE.Vector3(sp * sa * r, CY + cp * r, CZ + sp * ca * r);
}

const mix = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

/** `bare`: no helmet hides the ears. */
export function face(k: Kit, l: DriverLook, tone: number, brows: number, bare: boolean) {
  const her = l.sex === 'f', cy = CY, cz = CZ, rows = 16, cols = 24, grid: THREE.Vector3[][] = [];
  // An egg with cheeks, a firm jaw and a chin. Hers is narrower towards the chin, with a softer brow.
  for (let i = 0; i <= rows; i++) {
    const p = 0.03 + (i / rows) * (Math.PI - 0.06), sp = Math.sin(p), cp = Math.cos(p), low = Math.max(0, -cp);
    grid.push(Array.from({ length: cols }, (_, j) => {
      const a = (j / cols) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a), front = Math.max(0, sz);
      const jaw = 1 - (her ? 0.33 : 0.24) * low ** (her ? 1.4 : 1.6);
      const cheek = (her ? 0.0075 : 0.006) * Math.exp(-((cp + (her ? 0.05 : 0.12)) ** 2) / 0.05) * Math.exp(-((Math.abs(sx) - 0.55) ** 2) / 0.05) * (sz > 0 ? 1 : 0);
      const chin = (her ? 0.008 : 0.012) * Math.exp(-((cp + 0.8) ** 2) / 0.03) * front ** 4;
      const brow = (her ? 0.001 : 0.004) * Math.exp(-((cp - 0.3) ** 2) / 0.01) * front ** 2 - 0.0055 * Math.exp(-((cp - 0.12) ** 2) / 0.014) * Math.exp(-((Math.abs(sx) - 0.33) ** 2) / 0.02) * front;
      return new THREE.Vector3((RX * jaw + cheek) * sp * sx, cy + RY * cp, cz + (RZ + cheek + chin + brow) * sp * sz);
    }));
  }
  k.use(S.skin, tone).loft(grid, { cap0: true, cap1: true });
  const n = her ? 0.86 : 1;
  k.use(S.skin, tone).loft(([[0.012, 0.0075, 0.005, 0.0945], [0.0, 0.0085, 0.0075, 0.098], [-0.012, 0.0105, 0.0115, 0.101], [-0.021, 0.0125, 0.0145, 0.1015], [-0.0275, 0.0105, 0.011, 0.099], [-0.032, 0.005, 0.0045, 0.0955]] as const).map(([y, a, b, z]) => oval([0, cy + 0.006 + y * n, z + 0.004], [a * n, 0, 0], [0, 0, b * n], 12)), { cap0: true, cap1: true });
  for (const s of [1, -1]) {
    k.use(S.skin, tone).ball(s * 0.0115 * n, cy - 0.0175 * n, 0.1005, 0.0075 * n, 0.0065 * n, 0.0085 * n, { seg: 9 });
    // Eyes: bright, slightly mischievous.
    const x = s * 0.0325, y = cy + 0.014, z = 0.0915, e = her ? 1.08 : 1;
    k.use(S.lens, 0xfbf8f2).ball(x, y, z, 0.0182 * e, 0.0168 * e, 0.0108, { seg: 14 });
    k.use(S.lens, 0x3b1d0c).ball(x - s * 0.0015, y - 0.0005, z + 0.0072, 0.0094 * e, 0.0098 * e, 0.0042, { seg: 12 });
    k.use(S.gloss, 0x050505).ball(x - s * 0.0015, y - 0.0005, z + 0.0094, 0.005 * e, 0.0053 * e, 0.0025, { seg: 10 });
    k.use(S.lens, 0xffffff).ball(x + 0.0024, y + 0.004, z + 0.0116, 0.0021, 0.0022, 0.0009, { seg: 6 });
    k.use(S.skin, tone).push(x, y, z, 0.1, 0, s * -0.08).ball(0, 0, 0, 0.0196 * e, 0.0183 * e, 0.0121, { seg: 14, rows: 4, from: 0, to: her ? 0.74 : 0.86 }).pop();
    k.use(S.skin, tone).push(x, y, z).ball(0, 0, 0, 0.0192 * e, 0.0178 * e, 0.0117, { seg: 14, rows: 3, from: 2.4, to: Math.PI }).pop();
    if (her) k.use(S.cloth, 0x120c09).tube([[s * 0.0165, y + 0.0085, 0.1], [s * 0.028, y + 0.0165, 0.1015], [s * 0.043, y + 0.0135, 0.0945], [s * 0.0535, y + 0.0125, 0.0835]], (t) => 0.0016 + t * 0.0016, { sides: 4, seg: 6, caps: true });
    const b = her ? 0.0026 : 0.0043, up = her ? 0.0035 : 0;
    k.use(S.cloth, brows).tube([[s * 0.0135, cy + 0.0415 + up, 0.1015], [s * 0.031, cy + 0.0465 + up * 1.6, 0.0965], [s * 0.0505, cy + 0.0385 + up, 0.083]], (t) => b * (1 - t * 0.5), { sides: 6, seg: 7, caps: true });
    if (bare) {
      // Ears, with a shadow in the shell.
      k.push(s * 0.0845, cy - 0.003, 0.008, 0.12, s * 0.42, s * -0.06).use(S.skin, tone).ball(0, 0, 0, 0.0105, 0.0265, 0.0165, { seg: 10, rows: 6 });
      k.use(S.skin, mix(tone, 0x2a120a, 0.38)).ball(s * 0.0062, 0.0025, 0.0035, 0.0058, 0.0165, 0.0095, { seg: 7 }).pop();
      // Hers wear the seed earrings every craft stall in town sells.
      if (her) k.use(S.gold).ball(s * 0.094, cy - 0.0325, 0.009, 0.0036, 0.0036, 0.0036, { seg: 6 }).use(S.lens, 0xb3202a).ball(s * 0.0945, cy - 0.0455, 0.009, 0.0068, 0.0105, 0.0068, { seg: 8 });
    }
  }
  grin(k, her, tone);
}

/** Dark mouth, white teeth, one of his in gold. */
function grin(k: Kit, her: boolean, tone: number) {
  const w = her ? 0.026 : 0.029;
  const curve = (x: number, lift: number) => {
    const u = x / w;
    return [x * 1.12, CY - 0.0445 + lift + u * u * 0.0125, 0.1035 - u * u * 0.0145 - Math.max(0, -lift) * 0.25] as V3;
  };
  const strip = (c: number, x0: number, x1: number, top: (u: number) => number, bot: (u: number) => number, dz: number) => {
    const n = 8;
    k.use(S.lens, c);
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n;
      const f = (x: number, g: (u: number) => number) => {
        const q = curve(x, g(x / w));
        return [q[0], q[1], q[2] + dz] as V3;
      };
      k.quad(f(a, bot), f(b, bot), f(b, top), f(a, top));
    }
  };
  const lipT = (u: number) => 0.0035 * (1 - u * u), lipB = (u: number) => (her ? -0.0135 : -0.0165) * Math.sqrt(Math.max(0, 1 - u * u));
  strip(0x3a0d0c, -w, w, lipT, lipB, -0.0012);
  strip(0xfffaf0, -w * 0.915, w * 0.915, (u) => lipT(u) - 0.0004, (u) => Math.max(lipB(u) + 0.001, lipT(u) - 0.0088), 0.0004);
  if (!her) strip(0xffb21c, 0.0075, 0.0135, (u) => lipT(u) - 0.0006, (u) => lipT(u) - 0.0086, 0.0011);
  k.use(S.skin, her ? mix(tone, 0xb01838, 0.45) : mix(tone, 0x6a1f22, 0.2));
  const lip = (g: (u: number) => number, r: number) => k.tube([-1, -0.6, -0.2, 0.2, 0.6, 1].map((u) => curve(u * w * 1.017, g(u))), (t) => r * (0.45 + 0.55 * Math.sin(t * Math.PI)), { sides: 6, seg: 12 });
  lip((u) => lipT(u) + 0.0014, her ? 0.0042 : 0.0034);
  lip((u) => lipB(u) - 0.0012, her ? 0.0052 : 0.0042);
}
