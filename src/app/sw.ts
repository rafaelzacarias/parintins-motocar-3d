/**
 * Service worker: keeps a whole copy of the game on the device, so that it opens on a plane or a riverboat. The game always
 * runs from that copy, signal or not: a weak one is worse than none. A new version is fetched completely before it can take
 * over, so files of two versions never mix. tools/offline.ts builds this file and fills in the list.
 */

/** What there is to keep: the address, the size and the checksum of every file. The list has a name of its own per version. */
declare const __COPY__: { version: string; files: [url: string, bytes: number, integrity: string][] };

/** The part of a service worker's surroundings used here; the types of the project only know pages. */
type Extendable = Event & { waitUntil(p: Promise<unknown>): void };
const sw = self as unknown as {
  registration: ServiceWorkerRegistration;
  clients: { claim(): Promise<void>; matchAll(o: { includeUncontrolled: boolean }): Promise<{ postMessage(m: unknown): void }[]> };
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', fn: (e: Extendable) => void): void;
  addEventListener(type: 'message', fn: (e: Extendable & { data: unknown }) => void): void;
  addEventListener(type: 'fetch', fn: (e: Event & { request: Request; respondWith(r: Promise<Response>): void }) => void): void;
};

const { version, files } = __COPY__;
/** Other projects share the address of this one on GitHub Pages: hands off their caches. */
const OURS = 'motocar-parintins-';
const NAME = OURS + version;
const PAGE = './';

const total = files.reduce((n, [, bytes]) => n + bytes, 0);
const kept = new Set(files.map(([url]) => new URL(url, location.href).href));

/** Tells every open page how much of the copy is there, 0..1, or -1 when it could not be completed. */
async function tell(have: number) {
  for (const page of await sw.clients.matchAll({ includeUncontrolled: true })) page.postMessage({ have });
}

async function get(address: string, integrity: string, cache: RequestCache): Promise<Response> {
  const res = await fetch(address, { integrity, cache });
  if (!res.ok) throw new Error(`${res.status} ${address}`);
  return res;
}

/** Fetches whatever the copy lacks. What is there stays, so a download that broke off goes on where it stopped. */
async function stock(report: boolean) {
  const cache = await caches.open(NAME);
  let have = 0;
  const errands = await Promise.allSettled(files.map(async ([url, bytes, integrity]) => {
    if (!(await cache.match(url))) {
      // Names change along with what is inside, so an older copy may already have the file. Only the page keeps its name: with
      // the version in its address no server in between can answer with yesterday's.
      const old = url === PAGE ? undefined : await caches.match(url), address = url === PAGE ? `${PAGE}?${version}` : url;
      // The browser has just loaded most of this for the page. What it remembers may be wrong, though, if it came by in the
      // middle of a deploy: then straight from the server.
      await cache.put(url, old ?? (await get(address, integrity, 'default').catch(() => get(address, integrity, 'reload'))));
    }
    have += bytes;
    if (report) await tell(have / total);
  }));
  const failed = errands.find((e) => e.status === 'rejected');
  if (failed) throw failed.reason;
}

// Newer versions arrive in silence: the one before them is still complete.
sw.addEventListener('install', (e) => e.waitUntil(stock(!sw.registration.active)));

sw.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(OURS) && name !== NAME) await caches.delete(name);
  await sw.clients.claim();
})()));

sw.addEventListener('message', (e) => {
  if (e.data === 'restart') e.waitUntil(sw.skipWaiting());
  // The browser may have thrown something away since last time. Better to know before take-off.
  if (e.data === 'check') e.waitUntil(stock(true).catch(() => tell(-1)));
});

sw.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  // `?lang=en` and the like are for the page to read: it is the same file.
  if (request.mode === 'navigate') url.search = url.hash = '';
  const name = url.href.replace(/\/index\.html$/, '/');
  if (request.method !== 'GET' || !kept.has(name)) return;
  e.respondWith(caches.open(NAME).then((c) => c.match(name)).then((r) => r ?? fetch(request)));
});
