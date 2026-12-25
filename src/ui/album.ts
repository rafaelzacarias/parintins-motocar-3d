/**
 * Pictures taken in photo mode: where they are kept and how they leave. They stay on this device, apart from the saved
 * games: however many there are, they never take the room somebody's progress needs.
 */
import { isPhone } from '../core/pace';

export interface Photo {
  /** When it was taken, in milliseconds. Also its key, so the album is always in order. */
  at: number;
  blob: Blob;
}

const DB = 'motocar-parintins-photos';
const STORE = 'photos';
const JPEG = 'image/jpeg';

/** One errand, from opening to closing: phones cut off a connection left open in the background. */
async function ask<T>(mode: IDBTransactionMode, errand: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((done, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => void r.result.createObjectStore(STORE);
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error);
  });
  try {
    return await new Promise<T>((done, fail) => {
      const tx = db.transaction(STORE, mode), r = errand(tx.objectStore(STORE));
      // Not before this is it really on the disk.
      tx.oncomplete = () => done(r.result);
      tx.onabort = () => fail(tx.error);
    });
  } finally {
    db.close();
  }
}

export class Album {
  /** What the browser has not stored, or would not: private browsing, a full disk. These last until the game is closed. */
  private loose: Photo[] = [];

  /** Whether the picture will still be here next time. */
  async add(p: Photo): Promise<boolean> {
    this.loose.push(p);
    try {
      // Bytes rather than the blob itself, which older iPhones cannot store.
      const bytes = await p.blob.arrayBuffer();
      await ask('readwrite', (s) => s.add(bytes, p.at));
    } catch {
      return false;
    }
    this.loose = this.loose.filter((x) => x !== p);
    return true;
  }

  /** Oldest first. */
  async list(): Promise<number[]> {
    const kept = await ask('readonly', (s) => s.getAllKeys() as IDBRequest<number[]>).catch(() => []);
    return [...new Set([...kept, ...this.loose.map((p) => p.at)])].sort((a, b) => a - b);
  }

  async get(at: number): Promise<Photo | null> {
    const own = this.loose.find((p) => p.at === at);
    if (own) return own;
    const bytes = await ask('readonly', (s) => s.get(at) as IDBRequest<ArrayBuffer | undefined>).catch(() => undefined);
    return bytes ? { at, blob: new Blob([bytes], { type: JPEG }) } : null;
  }

  async newest(): Promise<Photo | null> {
    const at = (await this.list()).pop();
    return at === undefined ? null : this.get(at);
  }

  async remove(at: number): Promise<void> {
    this.loose = this.loose.filter((p) => p.at !== at);
    await ask('readwrite', (s) => s.delete(at)).catch(() => undefined);
  }
}

// ------------------------------------------------------------ on their way out

/** Named after the moment it was taken, so a gallery keeps them apart and in order. */
function fileOf({ at, blob }: Photo): File {
  const d = new Date(at), two = (n: number) => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`, time = [d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join('');
  return new File([blob], `parintins-${day}-${time}.jpg`, { type: JPEG, lastModified: at });
}

/** Whether this browser opens the share sheet for pictures. */
export const canShare = () => !!navigator.canShare?.({ files: [new File([], 'a.jpg', { type: JPEG })] });

/**
 * Whether a download is of any use. On Android it lands in the gallery, which the share sheet there does not offer. On an
 * iPhone it is the other way round: the sheet saves to Photos, and a download gets lost among the files.
 */
export const canSave = () => !(canShare() && isPhone() && /iphone|ipad|mac os/i.test(navigator.userAgent));

export function save(p: Photo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(p.blob);
  a.download = fileOf(p).name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** Opens the share sheet, or downloads the picture where there is none. Has to be called straight from the tap. */
export async function share(p: Photo): Promise<void> {
  if (!canShare()) return save(p);
  try {
    await navigator.share({ files: [fileOf(p)] });
  } catch (e) {
    // Closed without choosing anything, or still open from the tap before. Anything else means it never opened.
    if (!['AbortError', 'InvalidStateError'].includes((e as Error).name)) save(p);
  }
}
