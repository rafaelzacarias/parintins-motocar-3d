import { Matrix4, type PerspectiveCamera } from 'three';

interface Wall {
  ax: number; az: number; bx: number; bz: number;
  bottom: number; top: number;
}

// Horizontal rays are parameterised by lateral offset / forward distance. A column
// counts only if one opaque wall covers its entire width, never by sampling its centre.
const N = 256, SCALE = N / 4;
const PAD = 0.025;
const CELL = 32, REACH = 100;
const key = (x: number, z: number) => x * 1024 + z;

export class Visibility {
  private pose = new Matrix4();
  private projection = new Matrix4();
  private dirty = true;
  revision = 0;
  private cells = new Map<number, Wall[]>();
  private depth = new Float32Array(N);
  private bottom = new Float32Array(N);
  private top = new Float32Array(N);
  private x = 0;
  private y = 0;
  private z = 0;
  private fx = 0;
  private fz = 0;
  private active = false;

  /** Authored, front-facing vertical rectangles only. Never substitute a collider for a wall. */
  addWall(ax: number, az: number, bx: number, bz: number, bottom: number, top: number) {
    if (top - bottom < 1.5 || (bx - ax) ** 2 + (bz - az) ** 2 < 4) return;
    this.dirty = true;
    const wall = { ax, az, bx, bz, bottom, top };
    // Precompute the potentially visible facades for each street cell. A cell
    // straddling the plane must keep the wall, even if its centre is behind it.
    const nx = az - bz, nz = bx - ax;
    const x0 = Math.floor((Math.min(ax, bx) - REACH) / CELL), x1 = Math.floor((Math.max(ax, bx) + REACH) / CELL);
    const z0 = Math.floor((Math.min(az, bz) - REACH) / CELL), z1 = Math.floor((Math.max(az, bz) + REACH) / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const farX = (x + (nx > 0 ? 1 : 0)) * CELL, farZ = (z + (nz > 0 ? 1 : 0)) * CELL;
      if ((farX - ax) * nx + (farZ - az) * nz <= 0) continue;
      const id = key(x, z);
      let list = this.cells.get(id);
      if (!list) this.cells.set(id, list = []);
      list.push(wall);
    }
  }

  update(camera: PerspectiveCamera) {
    // Do not round the eye or FOV: even a small turn can expose a sliver of a doorway.
    if (!this.dirty && this.pose.equals(camera.matrixWorld) && this.projection.equals(camera.projectionMatrix)) return;
    this.pose.copy(camera.matrixWorld);
    this.projection.copy(camera.projectionMatrix);
    this.dirty = false;
    this.revision++;
    const m = camera.matrixWorld.elements, len = Math.hypot(m[8], m[10]);
    this.active = false;
    this.x = m[12]; this.y = m[13]; this.z = m[14];
    if (len < 0.6 || camera.near > 0.25 || m[13] > 20) return;
    const walls = this.cells.get(key(Math.floor(this.x / CELL), Math.floor(this.z / CELL)));
    if (!walls) return;
    this.fx = -m[8] / len; this.fz = -m[10] / len;
    this.depth.fill(Infinity);
    for (const w of walls) this.project(w);
  }

  private project(w: Wall) {
    const ax = w.ax - this.x, az = w.az - this.z, bx = w.bx - this.x, bz = w.bz - this.z;
    const da = ax * this.fx + az * this.fz, db = bx * this.fx + bz * this.fz;
    if (da < 1 || db < 1 || Math.min(da, db) > REACH) return;
    const a = (az * this.fx - ax * this.fz) / da, b = (bz * this.fx - bx * this.fz) / db;
    if (b <= a || b <= -2 || a >= 2) return;
    const lo = Math.max(0, Math.ceil((a + 2) * SCALE + 0.02));
    const hi = Math.min(N, Math.floor((b + 2) * SCALE - 0.02));
    if (hi <= lo) return;
    const y0 = w.bottom - this.y + PAD, y1 = w.top - this.y - PAD;
    const near = Math.min(da, db), far = Math.max(da, db);
    const floor = y0 / (y0 < 0 ? far : near), roof = y1 / (y1 > 0 ? far : near);
    if (floor >= roof) return;
    this.active = true;
    for (let i = lo; i < hi; i++) {
      if (this.depth[i] < far) continue;
      this.depth[i] = far;
      this.bottom[i] = floor;
      this.top[i] = roof;
    }
  }

  /** The most favourable corner must still face away, including the widest tilt in the cluster. */
  backFacing(b: ArrayLike<number>, o: number, axis: number, slope: number) {
    const x = this.x - b[o], y = this.y - b[o + 1], z = this.z - b[o + 2];
    const u = this.x - b[o + 3], v = this.y - b[o + 4], w = this.z - b[o + 5];
    const away = axis === 1 ? -x : axis === -1 ? u : axis === 2 ? -y : axis === -2 ? v : axis === 3 ? -z : w;
    return away > slope * Math.max(x, y, z, -u, -v, -w);
  }

  /** Project an enclosing box, rounding outwards. Uncertain edges always draw. */
  hidden(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
    if (!this.active) return false;
    const x = (x0 + x1) * 0.5 - this.x, z = (z0 + z1) * 0.5 - this.z;
    const d = x * this.fx + z * this.fz, u = z * this.fx - x * this.fz;
    const w = (x1 - x0) * 0.5, h = (z1 - z0) * 0.5;
    const rd = w * Math.abs(this.fx) + h * Math.abs(this.fz);
    const near = d - rd, far = d + rd;
    if (near < 2) return false;
    const ru = w * Math.abs(this.fz) + h * Math.abs(this.fx);
    const lo = Math.floor((2 + (u - ru) / (u < ru ? near : far)) * SCALE);
    const hi = Math.floor((2 + (u + ru) / (u > -ru ? near : far)) * SCALE);
    if (lo < 0 || hi >= N || lo > hi) return false;
    const floor = (y0 - this.y) / (y0 < this.y ? near : far);
    const roof = (y1 - this.y) / (y1 > this.y ? near : far);
    for (let i = lo; i <= hi; i++) {
      if (this.depth[i] + PAD >= near || floor <= this.bottom[i] || roof >= this.top[i]) return false;
    }
    return true;
  }
}
