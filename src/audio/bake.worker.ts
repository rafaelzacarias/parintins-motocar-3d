/** Synthesises sounds off the main thread, one at a time, so that urgent requests can jump the queue. */
import { bakeSafely } from './bake';

const port = self as unknown as {
  onmessage: ((e: MessageEvent<{ ids: string[]; urgent: boolean }>) => void) | null;
  postMessage(m: unknown, transfer: Transferable[]): void;
};
const done = new Set<string>();
let queue: string[] = [];
let busy = false;

async function pump() {
  busy = true;
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    if (done.has(id)) continue;
    done.add(id);
    const sound = bakeSafely(id);
    port.postMessage({ id, sound }, sound ? sound.ch.map((c) => c.buffer as ArrayBuffer) : []);
    await new Promise((r) => setTimeout(r));
  }
  busy = false;
}

port.onmessage = (e) => {
  const { ids, urgent } = e.data;
  queue = urgent ? [...ids, ...queue] : [...queue, ...ids];
  if (!busy) void pump();
};
