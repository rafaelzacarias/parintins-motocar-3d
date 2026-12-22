/** Growable indexed vertex buffers grouped by map chunk, for geometry that needs hand-written normals, colours or alpha. */
import * as THREE from 'three';

export type Rgb = readonly [number, number, number];

const tmp = new THREE.Color();
const cache = new Map<number, Rgb>();

/** sRGB hex to a linear RGB triple. */
export function rgb(hex: number): Rgb {
  let c = cache.get(hex);
  if (!c) {
    tmp.set(hex);
    cache.set(hex, (c = [tmp.r, tmp.g, tmp.b]));
  }
  return c;
}

export class MeshBuf {
  nv = 0;
  ni = 0;
  private pos = new Float32Array(3 * 256);
  private nor = new Float32Array(3 * 256);
  private uv = new Float32Array(2 * 256);
  private col = new Uint16Array(4 * 256);
  private idx = new Uint32Array(3 * 256);

  /** Appends a vertex with a linear colour; returns its index. */
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, c: Rgb, a = 1): number {
    const i = this.nv++;
    if (i * 3 + 3 > this.pos.length) {
      this.pos = double(this.pos);
      this.nor = double(this.nor);
      this.uv = double(this.uv);
      this.col = double(this.col);
    }
    const p = i * 3;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z;
    this.nor[p] = nx; this.nor[p + 1] = ny; this.nor[p + 2] = nz;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = w;
    const q = i * 4;
    this.col[q] = Math.min(1, c[0]) * 65535; this.col[q + 1] = Math.min(1, c[1]) * 65535; this.col[q + 2] = Math.min(1, c[2]) * 65535; this.col[q + 3] = a * 65535;
    return i;
  }

  t(a: number, b: number, c: number) {
    if (this.ni + 3 > this.idx.length) this.idx = double(this.idx);
    this.idx[this.ni++] = a;
    this.idx[this.ni++] = b;
    this.idx[this.ni++] = c;
  }

  /** Two triangles over four existing vertices given counter-clockwise. */
  q(a: number, b: number, c: number, d: number) {
    this.t(a, b, c);
    this.t(a, c, d);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.nv * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, this.nv * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, this.nv * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, this.nv * 4), 4, true));
    const ix = this.idx.subarray(0, this.ni);
    g.setIndex(new THREE.BufferAttribute(this.nv < 65536 ? Uint16Array.from(ix) : ix.slice(), 1));
    g.computeBoundingSphere();
    return g;
  }
}

function double<T extends Float32Array | Uint16Array | Uint32Array>(a: T): T {
  const b = new (a.constructor as new (n: number) => T)(a.length * 2);
  b.set(a);
  return b;
}

/** One MeshBuf per (chunk, key). Chunk borders are aligned to (ox, oz). */
export class ChunkSet {
  private map = new Map<string, MeshBuf>();
  private lastId = NaN;
  private lastKey = '';
  private last: MeshBuf | null = null;

  constructor(readonly size: number, private ox = 0, private oz = 0) {}

  at(key: string, x: number, z: number): MeshBuf {
    const id = Math.floor((x - this.ox) / this.size) * 4096 + Math.floor((z - this.oz) / this.size);
    if (id === this.lastId && key === this.lastKey) return this.last!;
    const k = `${id}|${key}`;
    let b = this.map.get(k);
    if (!b) this.map.set(k, (b = new MeshBuf()));
    this.lastId = id;
    this.lastKey = key;
    this.last = b;
    return b;
  }

  build(matOf: (key: string) => THREE.Material, o: { cast?: boolean; receive?: boolean } = {}): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [k, b] of this.map) {
      if (!b.ni) continue;
      const key = k.slice(k.indexOf('|') + 1);
      const m = new THREE.Mesh(b.geometry(), matOf(key));
      m.name = key;
      m.castShadow = o.cast ?? false;
      m.receiveShadow = o.receive ?? true;
      m.matrixAutoUpdate = false;
      out.push(m);
    }
    this.map.clear();
    this.last = null;
    this.lastId = NaN;
    return out;
  }
}
