/** Motorbike and bicycle, plus the motorcycle front end shared with the motocar. All facing +z, origin on the ground between the axles. */
import { PART } from '../looks';
import { type Kit, RIG, S, type Surf, type V3 } from './kit';
import { body, head, headOf, type Pose } from './person';

const mirror = (p: V3[]): V3[] => [...p, ...p.slice(0, -1).reverse().map((q): V3 => [-q[0], q[1], q[2]])];

/** Motorcycle or car-like wheel around the x axis. */
export function moto(k: Kit, x: number, y: number, z: number, r: number, w: number, rig: number, o: { disc?: number; spokes?: number; rim?: Surf } = {}) {
  const h = w / 2;
  k.rig(rig, x, y, z);
  const at: V3 = [x, y, z];
  k.use(S.rubber).lathe('x', at, [[r - 0.074, -h * 0.72], [r - 0.046, -h], [r - 0.012, -h * 0.72], [r, 0], [r - 0.012, h * 0.72], [r - 0.046, h], [r - 0.074, h * 0.72]], 30, { crease: 1 });
  k.use(o.rim ?? S.alloy).lathe('x', at, [[r - 0.098, -h * 0.55], [r - 0.068, -h * 0.76], [r - 0.068, h * 0.76], [r - 0.098, h * 0.55], [r - 0.098, -h * 0.55]], 30, { crease: 0.8 });
  if (k.near) k.cyl('x', at, 0.042, w * 1.05, 11);
  const n = o.spokes ?? 5;
  for (let i = 0; i < n; i++) {
    k.push(x, y, z, (i / n) * Math.PI * 2);
    // Forked spokes: two blades leaning towards each other.
    for (const s of k.near ? [-1, 1] : [0]) k.box(0, (r - 0.06) / 2, s * 0.022, 0.02, r - 0.13, k.near ? 0.022 : 0.045, 0, { rx: s * 0.13 });
    k.pop();
  }
  if (o.disc && k.near) {
    const d = o.disc;
    k.use(S.steel).lathe('x', [x + d, y, z], [[0.118, -0.003], [0.118, 0.003], [0.07, 0.003]], 22, { crease: 0.3 });
  }
  k.rig(RIG.none);
}

/** Thin wheel with wire spokes. */
export function wire(k: Kit, x: number, y: number, z: number, r: number, w: number, rig: number, spokes = 18, rim: Surf = S.chrome) {
  const h = w / 2;
  k.rig(rig, x, y, z);
  const at: V3 = [x, y, z];
  k.use(S.rubber).lathe('x', at, [[r - 0.034, -h * 0.75], [r - 0.014, -h], [r, 0], [r - 0.014, h], [r - 0.034, h * 0.75]], 32, { crease: 1.4 });
  k.use(rim).lathe('x', at, [[r - 0.05, -h * 0.55], [r - 0.032, -h * 0.8], [r - 0.032, h * 0.8], [r - 0.05, h * 0.55], [r - 0.05, -h * 0.55]], 32, { crease: 0.8 });
  k.use(S.steel).cyl('x', at, 0.022, w * 1.9, 8);
  if (k.near) for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2, b = a + (i % 2 ? 0.32 : -0.32);
    const s = i % 4 < 2 ? 1 : -1;
    k.sweep([[x + s * w * 0.8, y + Math.cos(b) * 0.02, z + Math.sin(b) * 0.02], [x, y + Math.cos(a) * (r - 0.045), z + Math.sin(a) * (r - 0.045)]], 0.0022, { seg: 3, cap0: 'open', cap1: 'open' });
  } else k.use({ ...S.steel, color: 0x6f7378 }).box(x, y, z, 0.006, r * 1.8, 0.02).box(x, y, z, 0.006, 0.02, r * 1.8);
  k.rig(RIG.none);
}

/** Panel lying in the y/z plane at `x`, facing outwards; outline is [z, y][]. */
export function sidePlate(k: Kit, x: number, outline: [number, number][], thick: number, bevel?: number) {
  k.push(x, 0, 0, 0, Math.PI / 2).plate(outline.map(([z, y]): [number, number] => [-z, y]), thick, { bevel }).pop();
}

export function licencePlate(k: Kit, x: number, y: number, z: number, w = 0.18, h = 0.13, rx = 0) {
  k.push(x, y, z, rx);
  k.use(S.plate).box(0, 0, 0, w, h, 0.008, 0.003);
  if (k.near) {
    k.use({ color: 0x1b3f9c, rough: 0.5 }).box(0, h * 0.36, -0.0045, w * 0.94, h * 0.2, 0.002, 0);
    k.use({ color: 0x15161a, rough: 0.6 });
    const n = 7;
    for (let i = 0; i < n; i++) k.box((i - (n - 1) / 2) * w * 0.128, -h * 0.12, -0.0045, w * 0.075, h * (i % 3 === 1 ? 0.42 : 0.48), 0.002, 0);
  }
  k.pop();
}

/** Fork axis tilt shared by both motorcycle front ends. */
export const RAKE = 0.46;

/** Front wheel, fork, lamp, handlebar, tank and engine of a 150 cc commuter; `o` shifts it all forward. */
export function motoFront(k: Kit, o: number) {
  const z0 = 0.66 + o;
  const axle: V3 = [0, 0.3, z0];
  const up = (d: number, x = 0, f = 0): V3 => [x, 0.3 + d * Math.cos(RAKE) + f * Math.sin(RAKE), z0 - d * Math.sin(RAKE) + f * Math.cos(RAKE)];
  moto(k, 0, 0.3, z0, 0.3, 0.088, RIG.forkWheel, { disc: 0.062 });

  k.rig(RIG.fork, ...axle);
  k.sides((s) => {
    k.use(S.alloy).sweep([up(-0.035, 0.087), up(0.02, 0.087), up(0.33, 0.087)], [0.024, 0.027, 0.026], { seg: 10 });
    k.use(S.chrome).sweep([up(0.3, 0.087), up(0.72, 0.087)], 0.0165, { seg: 9 });
    if (k.near) {
      const g = Array.from({ length: 7 }, (_, i) => i);
      k.use(S.rubber).sweep(g.map((i) => up(0.335 + i * 0.02, 0.087)), g.map((i) => (i % 2 ? 0.0245 : 0.032)), { seg: 9, cap0: 'flat', cap1: 'flat' });
      k.use(S.dark).box(...up(0.13, 0.095, -0.03), 0.02, 0.07, 0.03);
    }
    // Mirror, then grip, lever, switch block, indicator.
    k.use(S.plastic).ball(0.315, 1.195, z0 - 0.37, 0.058, 0.038, 0.018, 9);
    if (k.near) {
      k.use(S.rubber).sweep([[0.245, 1.032, z0 - 0.408], [0.365, 1.016, z0 - 0.446]], 0.0185, { seg: 9 });
      k.use(S.plastic).box(0.225, 1.035, z0 - 0.4, 0.045, 0.036, 0.042, 0.008);
      k.use(S.steel).tube([[0.215, 1.03, z0 - 0.372], [0.28, 1.024, z0 - 0.372], [0.36, 1.008, z0 - 0.398]], 0.0055, { seg: 5, steps: 5 });
      k.use(S.plastic).tube([[0.2, 1.04, z0 - 0.395], [0.23, 1.12, z0 - 0.385], [0.295, 1.18, z0 - 0.375]], 0.0055, { seg: 5, steps: 6 });
      k.use(S.chrome).ball(0.315, 1.195, z0 - 0.38, 0.049, 0.03, 0.011, 8);
      k.use(S.plastic).tube([[0.08, 0.83, z0 - 0.2], [0.135, 0.835, z0 - 0.19]], 0.008, { seg: 5 });
      k.use(s > 0 ? S.blinkL : S.blinkR).ball(0.15, 0.835, z0 - 0.185, 0.026, 0.021, 0.027, 8);
    }
  });
  if (k.near) k.use(S.dark).box(0.078, 0.36, z0 - 0.07, 0.035, 0.075, 0.05, 0.01);
  for (const d of [0.55, 0.69]) k.use(S.dark).box(...up(d), 0.225, 0.034, 0.075, 0.012, { rx: -RAKE });

  // Mudguard hugging the wheel.
  k.use(S.paint).lathe('x', axle, [[0.312, -0.058], [0.336, -0.05], [0.35, 0], [0.336, 0.05], [0.312, 0.058], [0.338, 0], [0.312, -0.058]], 15, { from: -1.05, to: 0.72, crease: 1.1 });
  if (k.near) k.sides(() => k.use(S.dark).tube([up(0.02, 0.07), [0.056, 0.54, z0 - 0.2]], 0.006, { seg: 5 }));

  // Lamp with chrome ring, small screen, clocks.
  const lamp: V3 = [0, 0.872, z0 - 0.155];
  k.use(S.paint).lathe('z', lamp, [[0, -0.105], [0.05, -0.095], [0.082, -0.05], [0.094, 0.0], [0.096, 0.03]], 20);
  k.use(S.chrome).lathe('z', lamp, [[0.096, 0.03], [0.102, 0.038], [0.1, 0.048], [0.088, 0.046]], 20);
  k.use(S.headlight).lathe('z', lamp, [[0.09, 0.044], [0.07, 0.058], [0.036, 0.067], [0, 0.07]], 20);
  k.use(S.glass).patch((u, v) => {
    const x = (u - 0.5) * (0.23 - 0.07 * v);
    return [x, 0.955 + 0.135 * v, z0 - 0.13 - 0.1 * v - 3.2 * x * x];
  }, 6, 3, { double: true });
  k.use(S.plastic).box(0, 0.985, z0 - 0.265, 0.17, 0.05, 0.075, 0.016, { rx: 0.5 });
  if (k.near) k.sides(() => k.use(S.plate).push(0.042, 1.008, z0 - 0.283, -1.07).cyl('z', [0, 0, 0], 0.026, 0.006, 12).pop());
  k.use(S.chrome).tube(mirror([[0.365, 1.016, z0 - 0.446], [0.245, 1.032, z0 - 0.408], [0.15, 1.012, z0 - 0.365], [0.08, 0.968, z0 - 0.338], [0, 0.96, z0 - 0.332]]), 0.0115, { seg: 7, steps: 16 });
  k.rig(RIG.none);

  // Tank: broad shoulders, pinched where the knees go.
  k.use(S.paint).sweep(
    [[0, 0.795, 0.335 + o], [0, 0.822, 0.28 + o], [0, 0.84, 0.18 + o], [0, 0.835, 0.06 + o], [0, 0.812, -0.04 + o], [0, 0.79, -0.115 + o]],
    [[0.055, 0.05], [0.108, 0.088], [0.143, 0.108], [0.13, 0.102], [0.095, 0.078], [0.068, 0.045]],
    { seg: 18, up: [0, 1, 0], pow: 2.7 },
  );
  k.use(S.chrome).cyl('y', [0, 0.945, 0.155 + o], 0.028, 0.014, 14);
  k.sides(() => {
    k.use(S.paint);
    k.push(0.02, 0, 0, 0, 0.1);
    sidePlate(k, 0.128, [[0.37 + o, 0.8], [0.33 + o, 0.67], [0.2 + o, 0.605], [0.1 + o, 0.68], [0.08 + o, 0.77], [0.18 + o, 0.82]], 0.03, 0.01);
    k.pop();
  });

  // Engine: finned cylinder leaning forward, round side cases.
  k.use(S.engine).box(0, 0.335, 0.03 + o, 0.19, 0.19, 0.33, 0.045);
  k.sides((s) => {
    k.use(s > 0 ? S.alloy : S.engine).cyl('x', [0.112, 0.33, 0.05 + o], 0.086, 0.05, 18);
    if (k.near) k.cyl('x', [0.106, 0.345, -0.085 + o], 0.058, 0.045, 14).use(S.dark).cyl('x', [0.141, 0.33, 0.05 + o], 0.03, 0.012, 10);
  });
  k.push(0, 0.43, 0.105 + o, 0.34);
  k.use(S.dark).box(0, 0.1, 0, 0.105, 0.24, 0.105, 0.02);
  k.use(S.alloy);
  for (let i = 0; i < (k.near ? 7 : 3); i++) k.box(0, 0.025 + i * (k.near ? 0.026 : 0.06), 0, 0.165, 0.011, 0.155, 0.003);
  k.use(S.engine).box(0, 0.23, 0, 0.13, 0.065, 0.13, 0.02);
  k.pop();
  k.use(S.plastic).box(0, 0.6, -0.06 + o, 0.12, 0.11, 0.14, 0.02);
  // Frame: down tube, cradle, spine.
  k.use(S.dark).tube([[0, 0.8, 0.375 + o], [0, 0.52, 0.32 + o], [0, 0.29, 0.21 + o]], 0.019, { seg: 7 });
  if (k.near) k.sides(() => k.tube([[0.03, 0.27, 0.2 + o], [0.09, 0.225, 0.1 + o], [0.095, 0.225, -0.1 + o], [0.085, 0.36, -0.19 + o], [0.075, 0.72, -0.2 + o]], 0.013, { seg: 6 }));
}

function motorbikeBack(k: Kit) {
  moto(k, 0, 0.3, -0.66, 0.3, 0.108, RIG.wheel, {});
  if (k.near) k.rig(RIG.wheel, 0, 0.3, -0.66).use(S.steel).lathe('x', [0.07, 0.3, -0.66], [[0.05, -0.004], [0.084, -0.004], [0.084, 0.004], [0.05, 0.004], [0.05, -0.004]], 22, { crease: 0.3 }).rig(RIG.none);
  k.sides(() => {
    k.use(S.dark).box(0.092, 0.325, -0.41, 0.028, 0.046, 0.54, 0.01, { rx: -0.09 });
    // Shock absorber with a visible spring.
    const n = k.near ? 11 : 3;
    const a: V3 = [0.122, 0.34, -0.6], b: V3 = [0.108, 0.69, -0.45];
    const pt = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    if (k.near) k.use(S.steel).sweep([pt(0), pt(1)], 0.013, { seg: 7 });
    k.use(S.paint2).sweep(Array.from({ length: n }, (_, i) => pt(0.2 + (0.66 * i) / (n - 1))), Array.from({ length: n }, (_, i) => (i % 2 ? 0.019 : 0.031)), { seg: 8, cap0: 'flat', cap1: 'flat' });
    k.use(S.dark).tube([[0.045, 0.785, 0.28], [0.075, 0.755, -0.05], [0.085, 0.725, -0.35], [0.08, 0.76, -0.68]], 0.013, { seg: 6 });
    if (k.near) k.use(S.rubber).cyl('x', [0.165, 0.3, -0.03], 0.014, 0.13, 8).cyl('x', [0.15, 0.345, -0.37], 0.012, 0.09, 8);
    k.use(S.paint);
    sidePlate(k, 0.112, [[-0.09, 0.755], [-0.36, 0.755], [-0.43, 0.69], [-0.2, 0.505], [-0.1, 0.52]], 0.028, 0.01);
    if (k.near) k.use(S.plastic).tube([[0.06, 0.73, -0.79], [0.115, 0.735, -0.8]], 0.007, { seg: 5 });
  });
  k.sides((s) => k.use(s > 0 ? S.blinkL : S.blinkR).ball(0.128, 0.735, -0.8, 0.022, 0.018, 0.023, 8));

  k.use(S.seat).sweep(
    [[0, 0.8, -0.07], [0, 0.803, -0.18], [0, 0.806, -0.34], [0, 0.83, -0.45], [0, 0.846, -0.58], [0, 0.846, -0.72]],
    [[0.068, 0.03], [0.108, 0.047], [0.128, 0.048], [0.116, 0.046], [0.105, 0.043], [0.078, 0.03]],
    { seg: 14, up: [0, 1, 0], pow: 3.1 },
  );
  k.use(S.paint).sweep([[0, 0.735, -0.34], [0, 0.752, -0.52], [0, 0.782, -0.72], [0, 0.803, -0.86]], [[0.098, 0.04], [0.1, 0.05], [0.078, 0.046], [0.045, 0.026]], { seg: 12, up: [0, 1, 0], pow: 2.8 });
  k.use(S.taillight).box(0, 0.772, -0.872, 0.115, 0.05, 0.05, 0.014);
  k.use(S.alloy).tube(mirror([[0.105, 0.79, -0.45], [0.132, 0.835, -0.6], [0.115, 0.858, -0.8], [0, 0.862, -0.875]]), 0.0105, { seg: 7, steps: 16 });
  k.use(S.plastic).patch((u, v) => [(u - 0.5) * -0.13, 0.75 - 0.29 * v, -0.83 - 0.1 * v - 0.03 * Math.sin(u * Math.PI)], 4, 3, { double: true });
  licencePlate(k, 0, 0.6, -0.925, 0.18, 0.13, -0.32);

  // Exhaust on the right, chain on the left.
  k.use(S.chrome).tube([[-0.04, 0.6, 0.2], [-0.085, 0.53, 0.3], [-0.11, 0.34, 0.275], [-0.12, 0.235, 0.14], [-0.13, 0.235, -0.1], [-0.155, 0.27, -0.3]], 0.0185, { seg: 8, steps: 16 });
  k.sweep([[-0.155, 0.27, -0.29], [-0.165, 0.288, -0.38], [-0.178, 0.325, -0.6], [-0.184, 0.35, -0.8], [-0.185, 0.355, -0.84]], [0.024, 0.044, 0.05, 0.046, 0.026], { seg: 14, cap1: 'flat' });
  k.use(S.plastic).box(-0.215, 0.325, -0.55, 0.018, 0.055, 0.26, 0.007, { rx: -0.14 });
  k.use(S.plastic);
  sidePlate(k, 0.095, [[-0.7, 0.34], [-0.66, 0.395], [-0.12, 0.43], [-0.07, 0.36], [-0.12, 0.33], [-0.62, 0.3]], 0.02, 0.006);
  k.part(PART.stand).use(S.dark).tube([[0.1, 0.25, -0.12], [0.19, 0.12, -0.13], [0.235, 0.03, -0.14]], 0.01, { seg: 5 }).box(0.24, 0.028, -0.14, 0.05, 0.012, 0.035, 0);
  k.part(0);
}

const RIDER: Pose = { hip: [0, 0.885, -0.2], lean: 0.13, hands: [[0.292, 1.045, 0.205], [-0.292, 1.045, 0.205]], feet: [[0.172, 0.385, -0.045], [-0.172, 0.385, -0.045]] };
const PILLION: Pose = { hip: [0, 0.93, -0.56], lean: 0.08, hands: [[0.17, 1.06, -0.32], [-0.17, 1.06, -0.32]], feet: [[0.17, 0.43, -0.36], [-0.17, 0.43, -0.36]], shirt: S.shirt2, pants: { color: 0x35507a, rough: 0.93 }, skin: { color: 0xf0d8c4, rough: 0.6, slot: S.skin.slot }, scale: 0.95, shorts: true };

export function motorbike(k: Kit) {
  motoFront(k, 0);
  motorbikeBack(k);

  k.part(PART.driver);
  body(k, RIDER);
  k.part(PART.headA);
  head(k, headOf(RIDER), 'full');
  k.part(PART.headB);
  head(k, headOf(RIDER), 'open');
  k.part(PART.passenger);
  body(k, PILLION);
  head(k, headOf(PILLION), 'open', { shell: S.paint2, skin: PILLION.skin, scale: 0.95 });
  head(k, headOf(PILLION), 'pony', { skin: PILLION.skin, scale: 0.94 });

  k.part(PART.x1);
  fan(k);
  k.part(PART.x2);
  rack(k);
  rooster(k);
  k.part(PART.x3);
  balloons(k, [0, 1.12, -0.66]);
  k.part(PART.x4);
  rack(k);
  deliveryBox(k);
  k.part(PART.x5);
  bigFish(k);
  k.part(0);
}

function rack(k: Kit) {
  k.use(S.dark).sides(() => k.tube([[0.12, 0.87, -0.42], [0.13, 0.9, -0.55], [0.13, 0.9, -0.86]], 0.009, { seg: 5 }));
  for (const z of [-0.54, -0.7, -0.85]) k.box(0, 0.9, z, 0.27, 0.014, 0.018, 0.004);
}

/** A full-size pedestal fan on its way to somebody's living room; the wind spins it. */
function fan(k: Kit) {
  const c: V3 = [0, 1.72, -0.55];
  k.use(S.plate).cyl('y', [0, 0.895, -0.56], 0.17, 0.035, 20).cyl('y', [0, 0.93, -0.56], 0.06, 0.05, 14, 0.03);
  k.use(S.chrome).cyl('y', [0, 1.27, -0.56], 0.014, 0.68, 8);
  k.use(S.plate).sweep([[0, 1.62, -0.56], [0, 1.72, -0.6]], 0.03, { seg: 8 });
  k.sweep([[0, 1.72, -0.7], [0, 1.72, -0.65], [0, 1.72, -0.56]], [0.045, 0.062, 0.05], { seg: 12 });
  k.use(S.chrome);
  const ring = (r: number, dz: number, t: number) => k.lathe('z', [c[0], c[1], c[2] + dz], [[r - t, 0], [r, -t], [r + t, 0], [r, t], [r - t, 0]], 24, { crease: 2 });
  ring(0.245, 0, 0.007);
  for (const s of [1, -1]) {
    ring(0.15, s * 0.055, 0.0035);
    if (k.near) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
      k.sweep([[c[0] + x * 0.03, c[1] + y * 0.03, c[2] + s * 0.068], [c[0] + x * 0.15, c[1] + y * 0.15, c[2] + s * 0.055], [c[0] + x * 0.243, c[1] + y * 0.243, c[2]]], 0.0022, { seg: 3, cap0: 'open', cap1: 'open' });
    }
    k.cyl('z', [c[0], c[1], c[2] + s * 0.068], 0.036, 0.008, 12);
  }
  k.rig(RIG.fan, ...c).use({ color: 0x4fb3e0, rough: 0.25 });
  for (let i = 0; i < 3; i++) {
    const a0 = (i / 3) * Math.PI * 2;
    k.patch((u, v) => {
      const a = a0 + (u - 0.5) * (0.55 + 0.75 * Math.sin(v * 2.4)), r = 0.035 + 0.185 * v;
      return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + (u - 0.5) * 0.05];
    }, 5, 5, { double: true });
  }
  k.cyl('z', c, 0.035, 0.05, 12).rig(RIG.none);
  k.use({ color: 0xd8b04a, rough: 0.9 }).tube([[0.13, 0.82, -0.56], [0.1, 0.96, -0.5], [0, 1.0, -0.53], [-0.1, 0.96, -0.5], [-0.13, 0.82, -0.56]], 0.007, { seg: 5, steps: 10 });
}

export function rooster(k: Kit, y = 0.912, z = -0.68) {
  const w = 0.2, d = 0.17, h = 0.36;
  k.use(S.wood);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * w, y + h / 2, z + sz * d, 0.02, h, 0.02, 0.004);
  for (const yy of [0.01, h]) {
    for (const sz of [-1, 1]) k.box(0, y + yy, z + sz * d, w * 2 + 0.03, 0.018, 0.022, 0.004);
    for (const sx of [-1, 1]) k.box(sx * w, y + yy, z, 0.022, 0.018, d * 2 + 0.03, 0.004);
  }
  k.box(0, y + 0.004, z, w * 2, 0.012, d * 2, 0.002);
  if (k.near) {
    k.use(S.woodDark);
    for (let i = 1; i < 7; i++) for (const sz of [-1, 1]) k.box(-w + (i * w * 2) / 7, y + h / 2, z + sz * d, 0.008, h, 0.008, 0);
    for (let i = 1; i < 6; i++) for (const sx of [-1, 1]) k.box(sx * w, y + h / 2, z - d + (i * d * 2) / 6, 0.008, h, 0.008, 0);
  }
  // The passenger, looking over the edge.
  const f = { rough: 0.75 };
  k.use({ ...f, color: 0x8c2f16 }).sweep([[0, y + 0.13, z - 0.1], [0, y + 0.15, z - 0.02], [0, y + 0.19, z + 0.06], [0, y + 0.31, z + 0.085], [0, y + 0.42, z + 0.08]], [[0.05, 0.05], [0.082, 0.085], [0.074, 0.08], [0.042, 0.045], [0.034, 0.036]], { seg: 10 });
  k.use({ ...f, color: 0xc9762a }).sweep([[0, y + 0.29, z + 0.09], [0, y + 0.42, z + 0.082]], [0.046, 0.037], { seg: 9 }).ball(0, y + 0.455, z + 0.095, 0.034, 0.036, 0.038, 9);
  k.use({ color: 0xd6151b, rough: 0.5 });
  for (const [i, r] of [[0, 0.02], [1, 0.024], [2, 0.02], [3, 0.014]]) k.ball(0, y + 0.495 - Math.abs(i - 1) * 0.004, z + 0.122 - i * 0.02, 0.007, r, 0.013, 6);
  k.ball(0, y + 0.425, z + 0.13, 0.009, 0.02, 0.01, 6);
  k.use({ color: 0xe9a92a, rough: 0.4 }).sweep([[0, y + 0.455, z + 0.125], [0, y + 0.448, z + 0.16]], [0.013, 0.003], { seg: 5 });
  k.use({ color: 0x0c0a08, rough: 0.2 }).sides(() => k.ball(0.031, y + 0.465, z + 0.11, 0.005, 0.007, 0.007, 5));
  k.use({ color: 0x0e3a34, rough: 0.35 });
  for (const s of [-1, 0, 1]) k.sweep([[s * 0.02, y + 0.17, z - 0.1], [s * 0.035, y + 0.3, z - 0.17], [s * 0.045, y + 0.33, z - 0.24], [s * 0.05, y + 0.24, z - 0.3]], [[0.012, 0.03], [0.012, 0.034], [0.01, 0.03], [0.004, 0.01]], { seg: 6, up: [0, 1, 0] });
}

export function balloons(k: Kit, tie: V3) {
  k.rig(RIG.balloon, ...tie);
  const colors = [0xd7141a, 0x0f4fc4, 0xffc21c, 0x2fae5a, 0xf27fb0, 0xff7a2f, 0xf6f2ea, 0xd7141a, 0x0f4fc4, 0xffc21c];
  colors.forEach((c, i) => {
    const a = i * 2.4, r = i < 1 ? 0 : 0.17 + 0.15 * ((i * 0.37) % 1);
    const p: V3 = [tie[0] + Math.cos(a) * r, tie[1] + 0.98 + 0.3 * ((i * 0.61) % 1) + (i < 1 ? 0.32 : 0), tie[2] + Math.sin(a) * r];
    k.use({ color: c, rough: 0.16 }).sweep([[p[0], p[1] - 0.17, p[2]], [p[0], p[1] - 0.12, p[2]], [p[0], p[1] - 0.02, p[2]], [p[0], p[1] + 0.08, p[2]]], [0.012, 0.07, 0.125, 0.108], { seg: 11 });
    k.use(S.plate).sweep([tie, [p[0] * 0.6 + tie[0] * 0.4, p[1] - 0.42, p[2] * 0.6 + tie[2] * 0.4], [p[0], p[1] - 0.18, p[2]]], 0.002, { seg: 3, cap0: 'open', cap1: 'open' });
  });
  k.rig(RIG.none);
}

function deliveryBox(k: Kit) {
  const y = 1.12, z = -0.7;
  k.use(S.shirt2).box(0, y, z, 0.42, 0.4, 0.4, 0.035);
  k.box(0, y + 0.215, z, 0.44, 0.045, 0.42, 0.018);
  k.use(S.plate).box(0, y + 0.03, z - 0.2, 0.3, 0.17, 0.012, 0.004);
  // The brand: a smiling fish.
  k.use({ color: 0xffc21c, rough: 0.5 }).ball(0.015, y + 0.035, z - 0.207, 0.075, 0.042, 0.006, 12).ball(-0.082, y + 0.035, z - 0.207, 0.03, 0.036, 0.005, 6);
  k.use({ color: 0x15161a, rough: 0.5 }).ball(0.055, y + 0.047, z - 0.213, 0.008, 0.009, 0.004, 6);
  k.use({ color: 0xe9e4d2, rough: 0.35 }).box(0, y - 0.13, z - 0.2, 0.4, 0.022, 0.006, 0.001);
  k.sides(() => k.box(0.211, y - 0.13, z, 0.006, 0.022, 0.38, 0.001).use(S.plate).box(0.212, y + 0.03, z, 0.008, 0.15, 0.26, 0.003));
}

/** A pirarucu longer than the bike is wide. */
function bigFish(k: Kit) {
  const y = 0.985, z = -0.6;
  const spine: [number, number, number, number][] = [[0.82, 0.0, 0.04, 0.045], [0.74, 0.012, 0.075, 0.08], [0.55, 0.015, 0.1, 0.115], [0.25, 0.01, 0.11, 0.135], [-0.1, 0.0, 0.105, 0.13], [-0.45, -0.03, 0.085, 0.105], [-0.72, -0.07, 0.055, 0.075], [-0.88, -0.1, 0.03, 0.06]];
  k.use({ color: 0x4a5a4c, rough: 0.28, metal: 0.25 }).sweep(spine.slice(0, 5).map(([x, dy]): V3 => [x, y + dy, z]), spine.slice(0, 5).map(([, , a, b]): [number, number] => [a, b]), { seg: 14, up: [0, 1, 0], cap1: 'open' });
  k.use({ color: 0xa3352a, rough: 0.3, metal: 0.2 }).sweep(spine.slice(4).map(([x, dy]): V3 => [x, y + dy, z]), spine.slice(4).map(([, , a, b]): [number, number] => [a, b]), { seg: 14, up: [0, 1, 0], cap0: 'open' });
  k.use({ color: 0xd9d2bd, rough: 0.35 }).sweep([[0.7, y - 0.035, z], [0.3, y - 0.075, z], [-0.2, y - 0.07, z]], [[0.05, 0.04], [0.085, 0.065], [0.07, 0.06]], { seg: 10, up: [0, 1, 0] });
  k.use({ color: 0x7a2a24, rough: 0.45 });
  k.push(0, y, z).plate([[-0.86, -0.04], [-1.03, 0.05], [-1.08, -0.1], [-1.03, -0.25], [-0.86, -0.16]], 0.018).pop();
  k.push(0, y, z).plate([[-0.2, 0.1], [-0.42, 0.13], [-0.72, 0.03], [-0.6, -0.02], [-0.3, 0.06]], 0.014).pop();
  k.use({ color: 0xf2e9c8, rough: 0.2 }).ball(0.72, y + 0.045, z + 0.066, 0.018, 0.018, 0.01, 8).ball(0.72, y + 0.045, z - 0.066, 0.018, 0.018, 0.01, 8);
  k.use({ color: 0x0c0a08, rough: 0.1 }).ball(0.722, y + 0.045, z + 0.073, 0.009, 0.01, 0.007, 6).ball(0.722, y + 0.045, z - 0.073, 0.009, 0.01, 0.007, 6);
  k.use({ color: 0xd8b04a, rough: 0.92 });
  for (const x of [0.14, -0.14]) k.lathe('x', [x, y - 0.005, z], [[0.128, -0.009], [0.143, -0.009], [0.143, 0.009], [0.128, 0.009]], 18, { crease: 0.4 });
  k.tube([[0.14, y - 0.12, z + 0.05], [0.12, 0.8, z + 0.05]], 0.008, { seg: 5 }).tube([[-0.14, y - 0.12, z + 0.05], [-0.12, 0.8, z + 0.05]], 0.008, { seg: 5 });
}

/** Hip, thigh and shin sizes of the cyclist; the shader needs them too. */
export const CYCLIST = { leg: [0.95, -0.2, 0.42, 0.43] as [number, number, number, number], crank: [0.3, 0.02, 0.165, 0.42] as [number, number, number, number], rake: 0.36 };

export function bicycle(k: Kit) {
  const zf = 0.53, zr = -0.53, r = 0.33;
  wire(k, 0, r, zf, r, 0.042, RIG.forkWheel);
  wire(k, 0, r, zr, r, 0.046, RIG.wheel);
  const up = (d: number, x = 0): V3 => [x, r + d * Math.cos(CYCLIST.rake), zf - d * Math.sin(CYCLIST.rake)];
  k.rig(RIG.fork, 0, r, zf);
  k.sides(() => k.use(S.paint).sweep([up(0, 0.045), up(0.12, 0.05), up(0.38, 0.045)], [0.009, 0.012, 0.014], { seg: 7 }));
  k.box(...up(0.39), 0.12, 0.03, 0.03, 0.01, { rx: -CYCLIST.rake });
  k.use(S.chrome).sweep([up(0.38), up(0.7)], 0.013, { seg: 7 });
  k.tube(mirror([[0.29, 1.03, 0.14], [0.27, 1.05, 0.26], [0.16, 1.05, 0.3], [0, 0.99, 0.285]]), 0.011, { seg: 7, steps: 16 });
  k.sides(() => k.use(S.rubber).sweep([[0.292, 1.028, 0.1], [0.288, 1.036, 0.2]], 0.017, { seg: 8 }));
  k.use(S.headlight).lathe('z', [0, 0.93, 0.36], [[0.034, 0], [0.026, 0.014], [0, 0.018]], 12);
  k.use(S.chrome).lathe('z', [0, 0.93, 0.36], [[0, -0.05], [0.026, -0.035], [0.036, 0]], 12);
  k.use(S.paint).lathe('x', [0, r, zf], [[r + 0.008, -0.03], [r + 0.022, -0.02], [r + 0.026, 0], [r + 0.022, 0.02], [r + 0.008, 0.03]], 14, { from: -1.5, to: 0.55, crease: 1.2 });

  // The classic twin-bar frame.
  k.rig(RIG.none).use(S.paint);
  k.tube([[0, 0.86, 0.335], [0, 0.85, 0.05], [0, 0.72, -0.2], [0, 0.5, -0.36], [0, r, zr]], 0.015, { seg: 7, steps: 14 });
  k.tube([[0, 0.76, 0.365], [0, 0.52, 0.2], [0, 0.3, 0.02]], 0.018, { seg: 8 });
  k.tube([[0, 0.3, 0.02], [0, 0.6, -0.11], [0, 0.84, -0.205]], 0.016, { seg: 8 });
  k.sweep([[0, 0.73, 0.38], [0, 0.89, 0.325]], 0.022, { seg: 9 });
  k.sides(() => k.tube([[0.022, 0.3, 0.0], [0.05, r, zr]], 0.009, { seg: 6 }).tube([[0.02, 0.8, -0.19], [0.05, r, zr]], 0.008, { seg: 6 }));
  k.lathe('x', [0, r, zr], [[r + 0.008, -0.03], [r + 0.022, -0.02], [r + 0.026, 0], [r + 0.022, 0.02], [r + 0.008, 0.03]], 14, { from: -1.7, to: 0.95, crease: 1.2 });
  sidePlate(k, 0.062, [[0.13, 0.33], [0.1, 0.41], [0.0, 0.42], [-0.5, 0.375], [-0.56, 0.33], [-0.5, 0.285], [0.0, 0.2], [0.1, 0.22]], 0.012, 0.004);
  k.use(S.taillight).box(0, 0.63, -0.9, 0.05, 0.035, 0.02, 0.006);
  k.use(S.seat).sweep([[0, 0.905, -0.33], [0, 0.915, -0.25], [0, 0.905, -0.13], [0, 0.895, -0.05]], [[0.095, 0.022], [0.1, 0.034], [0.045, 0.027], [0.022, 0.018]], { seg: 10, up: [0, 1, 0] });
  k.use(S.dark);
  for (const x of [-0.055, 0, 0.055]) k.tube([[x, 0.725, -0.34], [x, 0.725, -0.82]], 0.0065, { seg: 5 });
  k.sides(() => k.tube([[0.06, 0.72, -0.72], [0.055, r, zr]], 0.006, { seg: 5 }));
  k.box(0, 0.725, -0.81, 0.13, 0.012, 0.014, 0.003);

  // Crank, pedals.
  const [cy, cz, cr] = CYCLIST.crank;
  k.rig(RIG.crank, 0, cy, cz).use(S.steel);
  k.cyl('x', [0.045, cy, cz], 0.075, 0.006, 18).cyl('x', [0, cy, cz], 0.022, 0.14, 8);
  k.box(0.078, cy + cr / 2, cz, 0.014, cr, 0.022, 0.004).box(-0.078, cy - cr / 2, cz, 0.014, cr, 0.022, 0.004);
  k.use(S.rubber).box(0.125, cy + cr, cz, 0.085, 0.022, 0.07, 0.006).box(-0.125, cy - cr, cz, 0.085, 0.022, 0.07, 0.006);
  k.rig(RIG.none);

  const pose: Pose = { hip: [0, 0.99, -0.2], lean: 0.2, hands: [[0.29, 1.06, 0.12], [-0.29, 1.06, 0.12]], feet: [[0, 0, 0], [0, 0, 0]], shorts: true, pedal: { thigh: CYCLIST.leg[2], shin: CYCLIST.leg[3] } };
  k.part(PART.driver);
  body(k, pose);
  k.part(PART.headA);
  head(k, headOf(pose), 'cap');
  k.part(PART.headB);
  head(k, headOf(pose), 'straw');

  k.part(PART.stand).use(S.dark).tube([[0.05, 0.3, -0.12], [0.14, 0.14, -0.13], [0.19, 0.03, -0.13]], 0.008, { seg: 5 });
  // Basket of bread and fish; or a kid holding on at the back.
  k.part(PART.x1).rig(RIG.fork, 0, r, zf);
  basket(k, 0, 0.8, 0.5);
  k.rig(RIG.none);
  k.part(PART.x2);
  const kid: Pose = { hip: [0, 0.8, -0.62], lean: 0.05, hands: [[0.14, 1.0, -0.36], [-0.14, 1.0, -0.36]], feet: [[0.16, 0.4, -0.5], [-0.16, 0.4, -0.5]], shirt: S.shirt2, pants: { color: 0xc9502a, rough: 0.9 }, shorts: true, scale: 0.72 };
  body(k, kid);
  head(k, headOf(kid), 'hair', { scale: 0.86 });
  k.part(0);
}

function basket(k: Kit, x: number, y: number, z: number) {
  const straw: Surf = { color: 0xc79a55, rough: 0.92 };
  k.use(straw);
  const wall = (rx: number, rz: number, y0: number, y1: number, grow: number) => k.patch((u, v) => {
    const a = u * Math.PI * 2, e = 1 + grow * v;
    const c = Math.cos(a), s = Math.sin(a);
    return [x + Math.sign(s) * Math.abs(s) ** 0.6 * rx * e, y0 + (y1 - y0) * v, z + Math.sign(c) * Math.abs(c) ** 0.6 * rz * e];
  }, 20, 1, { double: true });
  wall(0.15, 0.11, y, y + 0.2, 0.22);
  k.box(x, y + 0.01, z, 0.28, 0.02, 0.2, 0.004);
  k.use({ color: 0xa67a3c, rough: 0.92 });
  for (const h of [0.03, 0.115, 0.2]) wall(0.155 * (1 + h), 0.115 * (1 + h), y + h - 0.012, y + h + 0.012, 0.02);
  k.use({ color: 0xd9a55a, rough: 0.8 });
  for (let i = 0; i < 4; i++) k.sweep([[x - 0.1 + i * 0.055, y + 0.12, z - 0.03], [x - 0.1 + i * 0.066, y + 0.3, z + 0.01 - i * 0.015]], [0.027, 0.024], { seg: 7 });
  k.use({ color: 0x8b9aa0, rough: 0.25, metal: 0.4 }).sweep([[x + 0.1, y + 0.1, z + 0.03], [x + 0.13, y + 0.22, z + 0.04], [x + 0.16, y + 0.31, z + 0.05]], [[0.03, 0.045], [0.026, 0.04], [0.008, 0.02]], { seg: 8 });
}
