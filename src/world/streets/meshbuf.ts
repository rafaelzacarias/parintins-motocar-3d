/** Growable indexed vertex buffers grouped by map chunk, for geometry that needs hand-written normals, colours or alpha. */
import * as THREE from 'three';
import { packGeometry, type SoupPart, type VertexSoup } from '../../gfx/geometry';
import { prepare, SlicedMesh } from '../../gfx/slices';
import { flatColor } from '../../gfx/materials';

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

export class MeshBuf implements VertexSoup {
  nv = 0;
  ni = 0;
  pos = new Float32Array(3 * 1024);
  nor = new Float32Array(3 * 1024);
  uv = new Float32Array(2 * 1024);
  col = new Uint16Array(4 * 1024);
  idx = new Uint32Array(3 * 1024);

  /** Appends a vertex with a linear colour; returns its index. */
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, c: Rgb, a = 1): number {
    const i = this.nv++;
    if (i * 3 + 3 > this.pos.length) {
      this.pos = grow(this.pos);
      this.nor = grow(this.nor);
      this.uv = grow(this.uv);
      this.col = grow(this.col);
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
    if (this.ni + 3 > this.idx.length) this.idx = grow(this.idx);
    this.idx[this.ni++] = a;
    this.idx[this.ni++] = b;
    this.idx[this.ni++] = c;
  }

  /** Two triangles over four existing vertices given counter-clockwise. */
  q(a: number, b: number, c: number, d: number) {
    this.t(a, b, c);
    this.t(a, c, d);
  }

  /** Full-precision geometry, for shaders that keep other data than a unit vector in the normal. */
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

function grow<T extends Float32Array | Uint16Array | Uint32Array>(a: T): T {
  const b = new (a.constructor as new (n: number) => T)(a.length * 4);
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

  /** One mesh per (chunk, key), named after the key. Keys that are plain colours end up together as `flat`. */
  build(matOf: (key: string) => THREE.Material, o: { cast?: boolean; receive?: boolean } = {}): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    const add = (key: string, parts: SoupPart[]) => {
      const m = new SlicedMesh(prepare(packGeometry(parts, key !== 'flat')), matOf(key));
      m.name = key;
      m.castShadow = o.cast ?? false;
      m.receiveShadow = o.receive ?? true;
      m.matrixAutoUpdate = false;
      out.push(m);
    };
    const flat = new Map<string, SoupPart[]>();
    for (const [k, soup] of this.map) {
      if (!soup.ni) continue;
      const cut = k.indexOf('|'), chunk = k.slice(0, cut), key = k.slice(cut + 1), tint = flatColor(key);
      if (!tint) add(key, [{ soup }]);
      else if (flat.has(chunk)) flat.get(chunk)!.push({ soup, tint });
      else flat.set(chunk, [{ soup, tint }]);
    }
    for (const parts of flat.values()) add('flat', parts);
    this.map.clear();
    this.last = null;
    this.lastId = NaN;
    return out;
  }
}
