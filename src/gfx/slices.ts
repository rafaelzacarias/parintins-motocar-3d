/**
 * Merged city geometry comes in few, large meshes, and most of a large mesh is usually out of sight. Its triangles are sorted
 * along a curve that keeps neighbours together, so that whatever is in view lies in one short run of the index buffer. The
 * mesh then draws that run, splitting it only at gaps large enough to justify another submission.
 */
import * as THREE from 'three';
import type { Visibility } from './visibility';

/** Edge of a slice on the ground, metres. */
const CELL = 16;
/** Below this many triangles a mesh is not worth slicing. */
const MIN_TRIANGLES = 600;
/** Room for what the vertex shaders move about: flags, banners. */
const SLACK = 0.6;
const SIDE = 64;
const AREA = SIDE * SIDE;
const SLOPE = 0.12;

export interface Slices {
  /** First index of every slice, then the end of the last. */
  start: Uint32Array;
  /** Corners of every slice: min xyz, max xyz. */
  box: Float32Array;
  /** 0 for mixed directions, otherwise the signed dominant axis (1 = X, 2 = Y, 3 = Z). */
  facing?: Int8Array;
}

// Use winding rather than shading normals: bevels and smooth normals need not agree
// with the face Three will actually cull. The two minor components bound the cone.
function direction(p: Float32Array, a: number, b: number, c: number) {
  const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
  const u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
  const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  if (ay + az < SLOPE * ax) return nx > 0 ? 1 : -1;
  if (ax + az < SLOPE * ay) return ny > 0 ? 2 : -2;
  if (ax + ay < SLOPE * az) return nz > 0 ? 3 : -3;
  return 0;
}

/** Position along a Hilbert curve through a SIDE x SIDE grid. */
function hilbert(x: number, y: number): number {
  let d = 0;
  for (let s = SIDE >> 1; s > 0; s >>= 1) {
    const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (!ry) {
      if (rx) {
        x = SIDE - 1 - x;
        y = SIDE - 1 - y;
      }
      [x, y] = [y, x];
    }
  }
  return d;
}

/** Sorts the triangles of `idx` in place. Null when the mesh is too small to bother. */
export function slice(pos: Float32Array, idx: Uint16Array | Uint32Array, directional = false): Slices | null {
  const n = idx.length / 3;
  if (n < MIN_TRIANGLES) return null;
  let x0 = Infinity, z0 = Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    x0 = Math.min(x0, pos[i]);
    z0 = Math.min(z0, pos[i + 2]);
  }
  const cell = (v: number) => Math.min(SIDE - 1, Math.floor(v / CELL));
  const key = new Uint16Array(n), size = new Uint32Array(AREA * (directional ? 7 : 1));
  for (let t = 0; t < n; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    key[t] = hilbert(cell((pos[a] + pos[b] + pos[c]) / 3 - x0), cell((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 - z0));
    if (directional) key[t] += AREA * (3 + direction(pos, a, b, c));
    size[key[t]]++;
  }
  const start: number[] = [], slot = new Int32Array(size.length), next = new Uint32Array(size.length);
  const facing: number[] = [];
  let at = 0;
  for (let k = 0; k < size.length; k++) {
    if (!size[k]) continue;
    slot[k] = start.length;
    if (directional) facing.push(Math.floor(k / AREA) - 3);
    start.push(at * 3);
    next[k] = at;
    at += size[k];
  }
  if (start.length < 2) return null;
  const box = new Float32Array(start.length * 6);
  for (let i = 0; i < box.length; i++) box[i] = i % 6 < 3 ? Infinity : -Infinity;
  const from = idx.slice();
  // Within a slice the order stays as authored: of two coplanar faces the later one still wins.
  for (let t = 0; t < n; t++) {
    const to = next[key[t]]++ * 3, o = slot[key[t]] * 6;
    for (let j = 0; j < 3; j++) {
      const v = (idx[to + j] = from[t * 3 + j]) * 3;
      for (let c = 0; c < 3; c++) {
        box[o + c] = Math.min(box[o + c], pos[v + c] - SLACK);
        box[o + 3 + c] = Math.max(box[o + 3 + c], pos[v + c] + SLACK);
      }
    }
  }
  return { start: Uint32Array.from([...start, at * 3]), box, facing: directional ? Int8Array.from(facing) : undefined };
}

const planes = new Float64Array(24);
const identity = new THREE.Matrix4();
let rejected = 0;

/** The directional shadow pass draws back faces. The far plane points back
 * towards the light, so a whole cone facing that way cannot write depth. */
function lightFacing({ x, y, z }: THREE.Vector3) {
  const edge = SLOPE * Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
  const mask = (v: number, axis: number) => Math.abs(v) > edge ? 1 << (3 + (v > 0 ? axis : -axis)) : 0;
  return mask(x, 1) | mask(y, 2) | mask(z, 3);
}

/** Moves the planes of the frustum into the frame of the mesh, which is cheaper than moving every box out of it. */
function localise(f: THREE.Frustum, m: THREE.Matrix4) {
  const e = m.elements;
  for (let i = 0; i < 6; i++) {
    const { normal: n, constant } = f.planes[i];
    for (let c = 0; c < 4; c++) planes[i * 4 + c] = n.x * e[c * 4] + n.y * e[c * 4 + 1] + n.z * e[c * 4 + 2] + (c === 3 ? constant : 0);
  }
}

function seen(b: ArrayLike<number>, o: number, view?: Visibility, facing = 0): boolean {
  if (rejected & (1 << (facing + 3))) return false;
  if (facing && view && view.backFacing(b, o, facing, SLOPE)) return false;
  for (let i = 0; i < 24; i += 4) {
    const x = planes[i], y = planes[i + 1], z = planes[i + 2];
    // The corner furthest along the normal: when even that one is behind the plane, so is everything else.
    if (x * b[o + (x > 0 ? 3 : 0)] + y * b[o + (y > 0 ? 4 : 1)] + z * b[o + (z > 0 ? 5 : 2)] + planes[i + 3] < 0) return false;
  }
  return !view?.hidden(b[o], b[o + 1], b[o + 2], b[o + 3], b[o + 4], b[o + 5]);
}

interface Run {
  start: number;
  count: number;
  gaps?: number[];
}

interface MultiDraw {
  multiDrawElementsWEBGL(mode: number, counts: Int32Array, offset: number, type: number, starts: Int32Array, start: number, n: number): void;
}

/** A mesh made by `packGeometry`, drawn only as far as it is in view. Tests boxes, where three.js would test one big ball. */
export class SlicedMesh extends THREE.Mesh {
  visibility?: Visibility;
  private cameraRevision = -1;
  private cameraVisible = false;
  run: Run = { start: 0, count: Infinity };
  /** Shadows are culled after the picture but drawn before it: its run waits here in the meantime. */
  private kept: Run = { start: 0, count: Infinity };

  override intersectsFrustum(f: THREE.Frustum): boolean {
    const g = this.geometry, s = g.userData.slices as Slices | null, bounds = g.userData.bounds as number[];
    // The sun's parallel planes require their own visibility, never the camera's.
    const parallel = f.planes[0].normal.dot(f.planes[1].normal) < -0.999999;
    const world = this.visibility && this.matrixWorld.equals(identity);
    const view = world && !parallel ? this.visibility : undefined;
    if (!parallel) {
      if (view && this.cameraRevision === view.revision) return this.cameraVisible;
      this.cameraRevision = view?.revision ?? -1;
      this.cameraVisible = false;
    }
    localise(f, this.matrixWorld);
    rejected = world && parallel && s?.facing && !Array.isArray(this.material) &&
      this.material.side === THREE.FrontSide && this.material.shadowSide === null ? lightFacing(f.planes[4].normal) : 0;
    if (!seen(bounds, 0, view)) return false;
    let from = 0, to = 1;
    if (s) {
      to = s.start.length - 1;
      while (from < to && !seen(s.box, from * 6, view, s.facing?.[from])) from++;
      if (from === to) return false;
      while (!seen(s.box, (to - 1) * 6, view, s.facing?.[to - 1])) to--;
    }
    [this.run, this.kept] = [this.kept, this.run];
    if (view) this.cameraVisible = true;
    this.run.start = s ? s.start[from] : 0;
    this.run.count = s ? s.start[to] - s.start[from] : Infinity;
    if (this.run.gaps) this.run.gaps.length = 0;
    // The first and last cells are visible. A bend in the Hilbert curve can hide the middle.
    const min = 384 * 3;
    if (s && to - from > 2 && this.run.count > min) {
      for (let i = from + 1; i < to - 1;) {
        if (seen(s.box, i * 6, view, s.facing?.[i])) { i++; continue; }
        const start = s.start[i++];
        while (i < to - 1 && !seen(s.box, i * 6, view, s.facing?.[i])) i++;
        if (s.start[i] - start >= min) (this.run.gaps ??= []).push(start, s.start[i]);
      }
    }
    return true;
  }

  /** Submit disjoint ranges in the original order, for both the camera and the shadow pass. */
  static enable(renderer: THREE.WebGLRenderer) {
    const draw = renderer.renderBufferDirect;
    const gl = renderer.getContext();
    const multi: MultiDraw | null = gl.getExtension('WEBGL_multi_draw');
    let offsets = new Int32Array(32), counts = new Int32Array(32);
    renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      const run = object instanceof SlicedMesh ? object.run : null;
      if (!run?.gaps?.length || group || !object.frustumCulled || !geometry.index || (material as THREE.MeshBasicMaterial).wireframe) {
        return draw.call(this, camera, scene, geometry, material, object, group);
      }
      if (multi) {
        const bytes = geometry.userData.indexBytes;
        const n = run.gaps.length / 2 + 1;
        if (n > counts.length) {
          counts = new Int32Array(n * 2);
          offsets = new Int32Array(n * 2);
        }
        let start = run.start, total = 0;
        for (let i = 0; i < n; i++) {
          offsets[i] = start * bytes;
          counts[i] = (run.gaps[2 * i] ?? run.start + run.count) - start;
          total += counts[i];
          start = run.gaps[2 * i + 1];
        }
        // Three binds the shader, uniforms and VAO even for an empty range. Replace
        // that empty submission with one multi-draw, keeping its single call in info.
        geometry.setDrawRange(0, 0);
        draw.call(this, camera, scene, geometry, material, object, group);
        geometry.setDrawRange(run.start, run.count);
        multi.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, bytes === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, offsets, 0, n);
        this.info.render.triangles += total / 3;
        return;
      }
      let first = run.start;
      for (let i = 0; i <= run.gaps.length; i += 2) {
        if (i < run.gaps.length && run.gaps[i + 1] - run.gaps[i] < 3500 * 3) continue;
        const end = run.gaps[i] ?? run.start + run.count;
        geometry.setDrawRange(first, end - first);
        draw.call(this, camera, scene, geometry, material, object, group);
        first = run.gaps[i + 1];
      }
      geometry.setDrawRange(run.start, run.count);
    };
  }

  override onBeforeRender() {
    this.geometry.setDrawRange(this.run.start, this.run.count);
  }

  override onAfterRender() {
    this.geometry.setDrawRange(0, Infinity);
  }

  override onBeforeShadow() {
    this.onBeforeRender();
  }

  override onAfterShadow() {
    this.onAfterRender();
    [this.run, this.kept] = [this.kept, this.run];
  }
}

/** Prepares fresh geometry for a SlicedMesh. Call while its arrays are still there. */
export function prepare(g: THREE.BufferGeometry, directional = false): THREE.BufferGeometry {
  const { min, max } = g.boundingBox!;
  g.userData.indexBytes = g.index!.array.BYTES_PER_ELEMENT;
  g.userData.bounds = [min.x - SLACK, min.y - SLACK, min.z - SLACK, max.x + SLACK, max.y + SLACK, max.z + SLACK];
  g.userData.slices = slice(g.getAttribute('position').array as Float32Array, g.index!.array as Uint16Array | Uint32Array, directional);
  return g;
}
